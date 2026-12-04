use std::cell::RefCell;
use std::collections::HashMap;

use base64::Engine;
use ring::rand::SystemRandom;
use ring::signature::{RSA_PKCS1_SHA256, RsaKeyPair};
use serde::Deserialize;

use crate::http_client::http_request;
use crate::types::{
    FsEntry, FsReq, guess_mime, join_path, normalize_path, now_unix_secs, parent_and_name,
    parse_rfc3339_or_http_date, percent_encode_segment, sort_entries,
};

#[derive(Deserialize, Clone)]
pub struct GDriveConfig {
    #[serde(default, rename = "accessToken")]
    pub access_token: String,
    #[serde(default = "default_gd_auth", rename = "authMode")]
    pub auth_mode: String, // "oauth" | "service_account"
    #[serde(default, rename = "clientId")]
    pub client_id: String,
    #[serde(default, rename = "clientSecret")]
    pub client_secret: String,
    #[serde(default, rename = "refreshToken")]
    pub refresh_token: String,
    #[serde(default, rename = "serviceAccountJson")]
    pub service_account_json: String,
    #[serde(default, rename = "rootFolderId")]
    pub root_folder_id: String,
    #[serde(default, rename = "apiBase")]
    pub api_base: String,
    #[serde(default, rename = "tokenUrl")]
    pub token_url: String,
    #[serde(default, rename = "insecureSkipVerify")]
    pub insecure_skip_verify: bool,
}

fn default_gd_auth() -> String {
    "oauth".to_string()
}

struct CachedToken {
    access_token: String,
    expires_at: i64,
}

thread_local! {
    static GD_TOKENS: RefCell<HashMap<String, CachedToken>> = RefCell::new(HashMap::new());
}

fn api_base(cfg: &GDriveConfig) -> String {
    let b = cfg.api_base.trim().trim_end_matches('/');
    if b.is_empty() {
        "https://www.googleapis.com".to_string()
    } else {
        b.to_string()
    }
}

fn token_endpoint(cfg: &GDriveConfig) -> String {
    let u = cfg.token_url.trim();
    if u.is_empty() {
        "https://oauth2.googleapis.com/token".to_string()
    } else {
        u.to_string()
    }
}

fn root_id(cfg: &GDriveConfig) -> String {
    let r = cfg.root_folder_id.trim();
    if r.is_empty() {
        "root".to_string()
    } else {
        r.to_string()
    }
}

fn decode_pem_pkcs8(pem: &str) -> Result<Vec<u8>, String> {
    let mut b64 = String::new();
    let mut in_block = false;
    for line in pem.lines() {
        let l = line.trim();
        if l.starts_with("-----BEGIN") {
            in_block = true;
            continue;
        }
        if l.starts_with("-----END") {
            break;
        }
        if in_block {
            b64.push_str(l);
        }
    }
    base64::engine::general_purpose::STANDARD
        .decode(b64.as_bytes())
        .map_err(|_| "Service Account 私钥 PEM 格式无效".to_string())
}

fn build_sa_jwt(sa_json: &str, token_uri: &str) -> Result<String, String> {
    let v: serde_json::Value =
        serde_json::from_str(sa_json).map_err(|_| "Service Account JSON 格式无效".to_string())?;
    let email = v["client_email"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Service Account JSON 缺少 client_email".to_string())?;
    let priv_pem = v["private_key"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Service Account JSON 缺少 private_key".to_string())?;
    let aud = v["token_uri"]
        .as_str()
        .filter(|s| !s.is_empty())
        .unwrap_or(token_uri);

    let der = decode_pem_pkcs8(priv_pem)?;
    let key_pair =
        RsaKeyPair::from_pkcs8(&der).map_err(|_| "无法解析 Service Account RSA 私钥".to_string())?;

    let now = now_unix_secs();
    let header_b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD
        .encode(br#"{"alg":"RS256","typ":"JWT"}"#);
    let claims = serde_json::json!({
        "iss": email,
        "scope": "https://www.googleapis.com/auth/drive",
        "aud": aud,
        "iat": now,
        "exp": now + 3600
    })
    .to_string();
    let claims_b64 =
        base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(claims.as_bytes());
    let signing_input = format!("{}.{}", header_b64, claims_b64);

    let rng = SystemRandom::new();
    let mut sig = vec![0u8; key_pair.public().modulus_len()];
    key_pair
        .sign(&RSA_PKCS1_SHA256, &rng, signing_input.as_bytes(), &mut sig)
        .map_err(|_| "Service Account JWT 签名失败".to_string())?;
    let sig_b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&sig);
    Ok(format!("{}.{}", signing_input, sig_b64))
}

async fn get_access_token(session_id: &str, cfg: &GDriveConfig) -> Result<String, String> {
    if !cfg.access_token.is_empty() { return Ok(cfg.access_token.clone()); }
    let now = now_unix_secs();
    if let Some(tok) = GD_TOKENS.with(|m| {
        m.borrow()
            .get(session_id)
            .filter(|t| t.expires_at > now + 60)
            .map(|t| t.access_token.clone())
    }) {
        return Ok(tok);
    }

    let endpoint = token_endpoint(cfg);
    let form_body = if cfg.auth_mode == "service_account" {
        let jwt = build_sa_jwt(&cfg.service_account_json, &endpoint)?;
        format!(
            "grant_type={}&assertion={}",
            percent_encode_segment("urn:ietf:params:oauth:grant-type:jwt-bearer"),
            percent_encode_segment(&jwt)
        )
    } else {
        if cfg.client_id.trim().is_empty() || cfg.refresh_token.trim().is_empty() {
            return Err("请填写 Google Drive Client ID 与 Refresh Token".to_string());
        }
        format!(
            "client_id={}&client_secret={}&refresh_token={}&grant_type=refresh_token",
            percent_encode_segment(cfg.client_id.trim()),
            percent_encode_segment(cfg.client_secret.trim()),
            percent_encode_segment(cfg.refresh_token.trim()),
        )
    };

    let hdrs = vec![(
        "Content-Type".to_string(),
        "application/x-www-form-urlencoded".to_string(),
    )];
    let resp = http_request(
        session_id,
        "POST",
        &endpoint,
        &hdrs,
        form_body.as_bytes(),
        cfg.insecure_skip_verify,
        256 * 1024,
        true,
    )
    .await?;
    let val: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| format!("Google OAuth 响应异常（HTTP {}）", resp.status))?;
    if resp.status != 200 {
        let desc = val["error_description"]
            .as_str()
            .or_else(|| val["error"].as_str())
            .unwrap_or("令牌刷新失败");
        return Err(format!("Google Drive 认证失败：{}", desc));
    }
    let tok = val["access_token"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Google OAuth 未返回 access_token".to_string())?
        .to_string();
    let expires_in = val["expires_in"].as_i64().unwrap_or(3500);
    GD_TOKENS.with(|m| {
        m.borrow_mut().insert(
            session_id.to_string(),
            CachedToken {
                access_token: tok.clone(),
                expires_at: now + expires_in,
            },
        );
    });
    Ok(tok)
}

fn escape_q(s: &str) -> String {
    s.replace('\\', "\\\\").replace('\'', "\\'")
}

async fn resolve_path_item(
    session_id: &str,
    cfg: &GDriveConfig,
    token: &str,
    rel_path: &str,
) -> Result<(String, String, bool), String> {
    let norm = normalize_path(rel_path);
    let mut cur_id = root_id(cfg);
    let mut cur_mime = "application/vnd.google-apps.folder".to_string();
    let mut cur_is_dir = true;
    if norm == "/" {
        return Ok((cur_id, cur_mime, cur_is_dir));
    }

    let base = api_base(cfg);
    for seg in norm.trim_start_matches('/').split('/') {
        let q = format!(
            "'{}' in parents and name = '{}' and trashed = false",
            escape_q(&cur_id),
            escape_q(seg)
        );
        let url = format!(
            "{}/drive/v3/files?q={}&fields=files(id,name,mimeType)&pageSize=5&supportsAllDrives=true&includeItemsFromAllDrives=true",
            base,
            percent_encode_segment(&q)
        );
        let hdrs = vec![("Authorization".to_string(), format!("Bearer {}", token))];
        let resp = http_request(
            session_id,
            "GET",
            &url,
            &hdrs,
            &[],
            cfg.insecure_skip_verify,
            512 * 1024,
            true,
        )
        .await?;
        if resp.status != 200 {
            return Err(format!("Google Drive 查找路径失败（HTTP {}）", resp.status));
        }
        let val: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| "Google Drive JSON 解析失败".to_string())?;
        let item = val["files"]
            .as_array()
            .and_then(|arr| arr.first())
            .ok_or_else(|| format!("找不到路径：{}", norm))?;
        cur_id = item["id"].as_str().unwrap_or("").to_string();
        cur_mime = item["mimeType"].as_str().unwrap_or("").to_string();
        cur_is_dir = cur_mime == "application/vnd.google-apps.folder";
    }
    Ok((cur_id, cur_mime, cur_is_dir))
}

pub async fn handle_req(session_id: &str, cfg: &GDriveConfig, req: FsReq) -> Result<serde_json::Value, String> {
    let token = get_access_token(session_id, cfg).await?;
    let base = api_base(cfg);
    let auth_hdr = ("Authorization".to_string(), format!("Bearer {}", token));

    match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let (folder_id, _, _) = resolve_path_item(session_id, cfg, &token, &rel).await?;
            let q = format!("'{}' in parents and trashed = false", escape_q(&folder_id));
            let url = format!(
                "{}/drive/v3/files?q={}&fields=files(id,name,mimeType,size,modifiedTime)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true&orderBy=folder,name",
                base,
                percent_encode_segment(&q)
            );
            let resp = http_request(
                session_id,
                "GET",
                &url,
                &[auth_hdr],
                &[],
                cfg.insecure_skip_verify,
                8 * 1024 * 1024,
                true,
            )
            .await?;
            if resp.status != 200 {
                return Err(format!("Google Drive 列目录失败（HTTP {}）", resp.status));
            }
            let val: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| "Google Drive 列表解析失败".to_string())?;
            let mut entries = Vec::new();
            if let Some(arr) = val["files"].as_array() {
                for f in arr {
                    let name = f["name"].as_str().unwrap_or("").to_string();
                    if name.is_empty() {
                        continue;
                    }
                    let mime_raw = f["mimeType"].as_str().unwrap_or("");
                    let is_dir = mime_raw == "application/vnd.google-apps.folder";
                    let size = if is_dir {
                        0
                    } else {
                        f["size"]
                            .as_str()
                            .and_then(|s| s.parse::<u64>().ok())
                            .or_else(|| f["size"].as_u64())
                            .unwrap_or(0)
                    };
                    let mod_time = f["modifiedTime"]
                        .as_str()
                        .map(parse_rfc3339_or_http_date)
                        .unwrap_or(0);
                    entries.push(FsEntry {
                        name: name.clone(),
                        path: join_path(&rel, &name),
                        is_dir,
                        size,
                        mod_time,
                        mime: if is_dir {
                            None
                        } else if !mime_raw.is_empty() {
                            Some(mime_raw.to_string())
                        } else {
                            guess_mime(&name)
                        },
                        id: f["id"].as_str().map(|s| s.to_string()),
                        etag: None,
                    });
                }
            }
            sort_entries(&mut entries);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let (parent, name) = parent_and_name(&rel);
            let (parent_id, _, _) = resolve_path_item(session_id, cfg, &token, &parent).await?;
            let url = format!("{}/drive/v3/files?supportsAllDrives=true", base);
            let payload = serde_json::json!({
                "name": name,
                "mimeType": "application/vnd.google-apps.folder",
                "parents": [parent_id]
            })
            .to_string();
            let hdrs = vec![
                auth_hdr,
                ("Content-Type".to_string(), "application/json".to_string()),
            ];
            let resp = http_request(
                session_id,
                "POST",
                &url,
                &hdrs,
                payload.as_bytes(),
                cfg.insecure_skip_verify,
                256 * 1024,
                true,
            )
            .await?;
            if !matches!(resp.status, 200 | 201) {
                return Err(format!("Google Drive 创建目录失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let (parent, name) = parent_and_name(&rel);
            let (parent_id, _, _) = resolve_path_item(session_id, cfg, &token, &parent).await?;
            let existing = resolve_path_item(session_id, cfg, &token, &rel).await.ok();
            let boundary = "bookstark_gd_boundary_7f3a";
            let meta = if existing.is_some() {
                serde_json::json!({ "name": name }).to_string()
            } else {
                serde_json::json!({ "name": name, "parents": [parent_id] }).to_string()
            };
            let mut body = Vec::with_capacity(req.data.len() + 512);
            body.extend_from_slice(
                format!(
                    "--{b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{m}\r\n--{b}\r\nContent-Type: application/octet-stream\r\n\r\n",
                    b = boundary,
                    m = meta
                )
                .as_bytes(),
            );
            body.extend_from_slice(&req.data);
            body.extend_from_slice(format!("\r\n--{}--\r\n", boundary).as_bytes());

            let (method, url) = if let Some((fid, _, _)) = existing {
                (
                    "PATCH",
                    format!(
                        "{}/upload/drive/v3/files/{}?uploadType=multipart&supportsAllDrives=true",
                        base, fid
                    ),
                )
            } else {
                (
                    "POST",
                    format!(
                        "{}/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true",
                        base
                    ),
                )
            };
            let hdrs = vec![
                auth_hdr,
                (
                    "Content-Type".to_string(),
                    format!("multipart/related; boundary={}", boundary),
                ),
            ];
            let resp = http_request(
                session_id,
                method,
                &url,
                &hdrs,
                &body,
                cfg.insecure_skip_verify,
                256 * 1024,
                true,
            )
            .await?;
            if !matches!(resp.status, 200 | 201) {
                return Err(format!("Google Drive 上传失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            let (fid, _, _) = resolve_path_item(session_id, cfg, &token, &src).await?;
            let (_, new_name) = parent_and_name(&dst);
            let url = format!("{}/drive/v3/files/{}?supportsAllDrives=true", base, fid);
            let payload = serde_json::json!({ "name": new_name }).to_string();
            let hdrs = vec![
                auth_hdr,
                ("Content-Type".to_string(), "application/json".to_string()),
            ];
            let resp = http_request(
                session_id,
                "PATCH",
                &url,
                &hdrs,
                payload.as_bytes(),
                cfg.insecure_skip_verify,
                256 * 1024,
                true,
            )
            .await?;
            if resp.status != 200 {
                return Err(format!("Google Drive 重命名失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let (fid, _, _) = resolve_path_item(session_id, cfg, &token, &rel).await?;
            // Move to trash safely
            let url = format!("{}/drive/v3/files/{}?supportsAllDrives=true", base, fid);
            let payload = serde_json::json!({ "trashed": true }).to_string();
            let hdrs = vec![
                auth_hdr,
                ("Content-Type".to_string(), "application/json".to_string()),
            ];
            let resp = http_request(
                session_id,
                "PATCH",
                &url,
                &hdrs,
                payload.as_bytes(),
                cfg.insecure_skip_verify,
                256 * 1024,
                true,
            )
            .await?;
            if !matches!(resp.status, 200 | 204) {
                return Err(format!("Google Drive 删除失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    }
}

pub async fn read_file(
    session_id: &str,
    cfg: &GDriveConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let token = get_access_token(session_id, cfg).await?;
    let base = api_base(cfg);
    let (fid, mime, _) = resolve_path_item(session_id, cfg, &token, path).await?;

    let url = if mime.starts_with("application/vnd.google-apps.") {
        let export_mime = match mime.as_str() {
            "application/vnd.google-apps.spreadsheet" => {
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            }
            "application/vnd.google-apps.presentation" => "application/pdf",
            _ => "application/pdf",
        };
        format!(
            "{}/drive/v3/files/{}/export?mimeType={}",
            base,
            fid,
            percent_encode_segment(export_mime)
        )
    } else {
        format!("{}/drive/v3/files/{}?alt=media&supportsAllDrives=true", base, fid)
    };

    let hdrs = vec![("Authorization".to_string(), format!("Bearer {}", token))];
    let resp = http_request(
        session_id,
        "GET",
        &url,
        &hdrs,
        &[],
        cfg.insecure_skip_verify,
        max_bytes,
        true,
    )
    .await?;
    if !matches!(resp.status, 200 | 206) {
        return Err(format!("Google Drive 读取失败（HTTP {}）", resp.status));
    }
    let total = resp
        .header("content-length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(resp.body.len() as u64);
    Ok((resp.body, total, resp.truncated))
}
