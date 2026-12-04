use std::cell::RefCell;
use std::collections::HashMap;

use serde::Deserialize;

use crate::http_client::http_request;
use crate::types::{
    FsEntry, FsReq, guess_mime, join_path, normalize_path, now_unix_secs, parent_and_name,
    parse_rfc3339_or_http_date, percent_encode_path, percent_encode_segment, sort_entries,
};

#[derive(Deserialize, Clone)]
pub struct OneDriveConfig {
    #[serde(default, rename = "accessToken")]
    pub access_token: String,
    #[serde(default = "default_region")]
    pub region: String, // "global" | "china"
    #[serde(default = "default_tenant")]
    pub tenant: String, // "common" | "consumers" | tenant-id
    #[serde(default, rename = "clientId")]
    pub client_id: String,
    #[serde(default, rename = "clientSecret")]
    pub client_secret: String,
    #[serde(default, rename = "refreshToken")]
    pub refresh_token: String,
    #[serde(default, rename = "rootPath")]
    pub root_path: String,
    #[serde(default, rename = "graphBase")]
    pub graph_base: String,
    #[serde(default, rename = "tokenUrl")]
    pub token_url: String,
    #[serde(default, rename = "insecureSkipVerify")]
    pub insecure_skip_verify: bool,
}

fn default_region() -> String {
    "global".to_string()
}
fn default_tenant() -> String {
    "common".to_string()
}

struct CachedToken {
    access_token: String,
    expires_at: i64,
}

thread_local! {
    static OD_TOKENS: RefCell<HashMap<String, CachedToken>> = RefCell::new(HashMap::new());
}

fn graph_base(cfg: &OneDriveConfig) -> String {
    let custom = cfg.graph_base.trim().trim_end_matches('/');
    if !custom.is_empty() {
        return custom.to_string();
    }
    if cfg.region == "china" {
        "https://microsoftgraph.chinacloudapi.cn".to_string()
    } else {
        "https://graph.microsoft.com".to_string()
    }
}

fn token_url(cfg: &OneDriveConfig) -> String {
    let custom = cfg.token_url.trim();
    if !custom.is_empty() {
        return custom.to_string();
    }
    let tenant = if cfg.tenant.trim().is_empty() {
        "common"
    } else {
        cfg.tenant.trim()
    };
    if cfg.region == "china" {
        format!(
            "https://login.chinacloudapi.cn/{}/oauth2/v2.0/token",
            tenant
        )
    } else {
        format!(
            "https://login.microsoftonline.com/{}/oauth2/v2.0/token",
            tenant
        )
    }
}

async fn get_access_token(session_id: &str, cfg: &OneDriveConfig) -> Result<String, String> {
    if !cfg.access_token.is_empty() { return Ok(cfg.access_token.clone()); }
    let now = now_unix_secs();
    if let Some(tok) = OD_TOKENS.with(|m| {
        m.borrow()
            .get(session_id)
            .filter(|t| t.expires_at > now + 60)
            .map(|t| t.access_token.clone())
    }) {
        return Ok(tok);
    }
    if cfg.client_id.trim().is_empty() || cfg.refresh_token.trim().is_empty() {
        return Err("请填写 OneDrive Client ID 与 Refresh Token".to_string());
    }
    let endpoint = token_url(cfg);
    let mut form = format!(
        "client_id={}&refresh_token={}&grant_type=refresh_token&scope={}",
        percent_encode_segment(cfg.client_id.trim()),
        percent_encode_segment(cfg.refresh_token.trim()),
        percent_encode_segment("Files.ReadWrite.All offline_access"),
    );
    if !cfg.client_secret.trim().is_empty() {
        form.push_str(&format!(
            "&client_secret={}",
            percent_encode_segment(cfg.client_secret.trim())
        ));
    }
    let hdrs = vec![(
        "Content-Type".to_string(),
        "application/x-www-form-urlencoded".to_string(),
    )];
    let resp = http_request(
        session_id,
        "POST",
        &endpoint,
        &hdrs,
        form.as_bytes(),
        cfg.insecure_skip_verify,
        256 * 1024,
        true,
    )
    .await?;
    let val: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| format!("OneDrive OAuth 响应异常（HTTP {}）", resp.status))?;
    if resp.status != 200 {
        let desc = val["error_description"]
            .as_str()
            .or_else(|| val["error"].as_str())
            .unwrap_or("令牌刷新失败");
        return Err(format!("OneDrive 认证失败：{}", desc));
    }
    let tok = val["access_token"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "OneDrive OAuth 未返回 access_token".to_string())?
        .to_string();
    let expires_in = val["expires_in"].as_i64().unwrap_or(3500);
    OD_TOKENS.with(|m| {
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

fn full_od_path(cfg: &OneDriveConfig, rel_path: &str) -> String {
    let rp = cfg.root_path.trim().trim_matches('/');
    let rel = normalize_path(rel_path);
    let rc = rel.trim_start_matches('/');
    match (rp.is_empty(), rc.is_empty()) {
        (true, true) => "/".to_string(),
        (true, false) => format!("/{}", rc),
        (false, true) => format!("/{}", rp),
        (false, false) => format!("/{}/{}", rp, rc),
    }
}

fn item_endpoint(cfg: &OneDriveConfig, full_path: &str, suffix: &str) -> String {
    let base = graph_base(cfg);
    if full_path == "/" {
        format!("{}/v1.0/me/drive/root{}", base, suffix)
    } else {
        let enc = percent_encode_path(full_path.trim_start_matches('/'));
        if suffix.is_empty() {
            format!("{}/v1.0/me/drive/root:/{}", base, enc)
        } else {
            format!("{}/v1.0/me/drive/root:/{}:{}", base, enc, suffix)
        }
    }
}

pub async fn handle_req(session_id: &str, cfg: &OneDriveConfig, req: FsReq) -> Result<serde_json::Value, String> {
    let token = get_access_token(session_id, cfg).await?;
    let auth_hdr = ("Authorization".to_string(), format!("Bearer {}", token));

    match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let fp = full_od_path(cfg, &rel);
            let url = format!("{}?$top=200", item_endpoint(cfg, &fp, "/children"));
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
                return Err(format!("OneDrive 列目录失败（HTTP {}）", resp.status));
            }
            let val: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| "OneDrive 列表解析失败".to_string())?;
            let mut entries = Vec::new();
            if let Some(arr) = val["value"].as_array() {
                for item in arr {
                    let name = item["name"].as_str().unwrap_or("").to_string();
                    if name.is_empty() {
                        continue;
                    }
                    let is_dir = item.get("folder").map(|v| !v.is_null()).unwrap_or(false);
                    let size = if is_dir {
                        0
                    } else {
                        item["size"].as_u64().unwrap_or(0)
                    };
                    let mod_time = item["lastModifiedDateTime"]
                        .as_str()
                        .map(parse_rfc3339_or_http_date)
                        .unwrap_or(0);
                    let mime = if is_dir {
                        None
                    } else {
                        item["file"]["mimeType"]
                            .as_str()
                            .map(|s| s.to_string())
                            .or_else(|| guess_mime(&name))
                    };
                    entries.push(FsEntry {
                        name: name.clone(),
                        path: join_path(&rel, &name),
                        is_dir,
                        size,
                        mod_time,
                        mime,
                        id: item["id"].as_str().map(|s| s.to_string()),
                        etag: item["eTag"].as_str().map(|s| s.trim_matches('"').to_string()),
                    });
                }
            }
            sort_entries(&mut entries);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let fp = full_od_path(cfg, &rel);
            let url = item_endpoint(cfg, &fp, "/content");
            let hdrs = vec![
                auth_hdr,
                ("Content-Type".to_string(), "application/octet-stream".to_string()),
            ];
            let resp = http_request(
                session_id,
                "PUT",
                &url,
                &hdrs,
                &req.data,
                cfg.insecure_skip_verify,
                256 * 1024,
                true,
            )
            .await?;
            if !matches!(resp.status, 200 | 201) {
                return Err(format!("OneDrive 上传失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let (parent, name) = parent_and_name(&rel);
            let fp = full_od_path(cfg, &parent);
            let url = item_endpoint(cfg, &fp, "/children");
            let payload = serde_json::json!({
                "name": name,
                "folder": {},
                "@microsoft.graph.conflictBehavior": "fail"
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
                return Err(format!("OneDrive 创建目录失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            let (_, new_name) = parent_and_name(&dst);
            let fp = full_od_path(cfg, &src);
            let url = item_endpoint(cfg, &fp, "");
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
                return Err(format!("OneDrive 重命名失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let fp = full_od_path(cfg, &rel);
            let url = item_endpoint(cfg, &fp, "");
            let resp = http_request(
                session_id,
                "DELETE",
                &url,
                &[auth_hdr],
                &[],
                cfg.insecure_skip_verify,
                64 * 1024,
                true,
            )
            .await?;
            if !matches!(resp.status, 200 | 202 | 204 | 404) {
                return Err(format!("OneDrive 删除失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    }
}

pub async fn read_file(
    session_id: &str,
    cfg: &OneDriveConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let token = get_access_token(session_id, cfg).await?;
    let rel = normalize_path(path);
    let fp = full_od_path(cfg, &rel);
    let url = item_endpoint(cfg, &fp, "/content");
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
        return Err(format!("OneDrive 读取失败（HTTP {}）", resp.status));
    }
    let total = resp
        .header("content-length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(resp.body.len() as u64);
    Ok((resp.body, total, resp.truncated))
}
