use std::cell::RefCell;
use std::collections::HashMap;

use serde::Deserialize;

use crate::http_client::http_request;
use crate::types::{
    FsEntry, FsReq, guess_mime, join_path, normalize_path, parent_and_name,
    parse_rfc3339_or_http_date, percent_encode_path, sort_entries,
};

#[derive(Deserialize, Clone)]
pub struct AlistConfig {
    pub url: String,
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub token: String,
    #[serde(default, rename = "basePath")]
    pub base_path: String,
    #[serde(default, rename = "dirPassword")]
    pub dir_password: String,
    #[serde(default, rename = "insecureSkipVerify")]
    pub insecure_skip_verify: bool,
}

thread_local! {
    static ALIST_TOKENS: RefCell<HashMap<String, String>> = RefCell::new(HashMap::new());
}

fn base_url(cfg: &AlistConfig) -> String {
    cfg.url.trim().trim_end_matches('/').to_string()
}

fn full_alist_path(cfg: &AlistConfig, rel_path: &str) -> String {
    let bp = cfg.base_path.trim();
    let rel = normalize_path(rel_path);
    if bp.is_empty() || bp == "/" {
        rel
    } else if rel == "/" {
        normalize_path(bp)
    } else {
        normalize_path(&format!(
            "{}/{}",
            bp.trim_end_matches('/'),
            rel.trim_start_matches('/')
        ))
    }
}

async fn get_token(session_id: &str, cfg: &AlistConfig) -> Result<String, String> {
    if !cfg.token.trim().is_empty() {
        return Ok(cfg.token.trim().to_string());
    }
    if let Some(cached) = ALIST_TOKENS.with(|m| m.borrow().get(session_id).cloned()) {
        return Ok(cached);
    }
    if cfg.user.trim().is_empty() {
        return Ok(String::new());
    }
    let url = format!("{}/api/auth/login", base_url(cfg));
    let payload = serde_json::json!({
        "username": cfg.user.trim(),
        "password": cfg.password,
    })
    .to_string();
    let hdrs = vec![("Content-Type".to_string(), "application/json".to_string())];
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
    let val: serde_json::Value =
        serde_json::from_slice(&resp.body).map_err(|_| format!("Alist 登录响应异常（HTTP {}）", resp.status))?;
    if val["code"].as_i64() != Some(200) {
        return Err(format!(
            "Alist 登录失败：{}",
            val["message"].as_str().unwrap_or("未知错误")
        ));
    }
    let tok = val["data"]["token"].as_str().unwrap_or("").to_string();
    if !tok.is_empty() {
        ALIST_TOKENS.with(|m| {
            m.borrow_mut().insert(session_id.to_string(), tok.clone());
        });
    }
    Ok(tok)
}

async fn alist_post(
    session_id: &str,
    cfg: &AlistConfig,
    endpoint: &str,
    body: serde_json::Value,
) -> Result<serde_json::Value, String> {
    let tok = get_token(session_id, cfg).await?;
    let url = format!("{}{}", base_url(cfg), endpoint);
    let mut hdrs = vec![("Content-Type".to_string(), "application/json".to_string())];
    if !tok.is_empty() {
        hdrs.push(("Authorization".to_string(), tok));
    }
    let payload = body.to_string();
    let resp = http_request(
        session_id,
        "POST",
        &url,
        &hdrs,
        payload.as_bytes(),
        cfg.insecure_skip_verify,
        8 * 1024 * 1024,
        true,
    )
    .await?;
    let val: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| format!("Alist 响应解析失败（HTTP {}）", resp.status))?;
    if val["code"].as_i64() == Some(401) {
        ALIST_TOKENS.with(|m| m.borrow_mut().remove(session_id));
    }
    if val["code"].as_i64() != Some(200) {
        return Err(format!(
            "Alist 操作失败：{}",
            val["message"].as_str().unwrap_or("未知错误")
        ));
    }
    Ok(val)
}

pub async fn handle_req(session_id: &str, cfg: &AlistConfig, req: FsReq) -> Result<serde_json::Value, String> {
    match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let target = full_alist_path(cfg, &rel);
            let val = alist_post(
                session_id,
                cfg,
                "/api/fs/list",
                serde_json::json!({
                    "path": target,
                    "password": cfg.dir_password,
                    "page": 1,
                    "per_page": 0,
                    "refresh": false
                }),
            )
            .await?;
            let mut entries = Vec::new();
            if let Some(arr) = val["data"]["content"].as_array() {
                for item in arr {
                    let name = item["name"].as_str().unwrap_or("").to_string();
                    if name.is_empty() {
                        continue;
                    }
                    let is_dir = item["is_dir"].as_bool().unwrap_or(false);
                    let size = if is_dir {
                        0
                    } else {
                        item["size"].as_u64().unwrap_or(0)
                    };
                    let mod_time = item["modified"]
                        .as_str()
                        .map(parse_rfc3339_or_http_date)
                        .unwrap_or(0);
                    entries.push(FsEntry {
                        name: name.clone(),
                        path: join_path(&rel, &name),
                        is_dir,
                        size,
                        mod_time,
                        mime: if is_dir { None } else { guess_mime(&name) },
                        id: None,
                        etag: None,
                    });
                }
            }
            sort_entries(&mut entries);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let target = full_alist_path(cfg, &rel);
            let tok = get_token(session_id, cfg).await?;
            let url = format!("{}/api/fs/put", base_url(cfg));
            let mut hdrs = vec![
                ("File-Path".to_string(), percent_encode_path(&target)),
                ("Content-Type".to_string(), "application/octet-stream".to_string()),
            ];
            if !tok.is_empty() {
                hdrs.push(("Authorization".to_string(), tok));
            }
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
            let val: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| format!("Alist 上传失败（HTTP {}）", resp.status))?;
            if val["code"].as_i64() != Some(200) {
                return Err(format!(
                    "Alist 上传失败：{}",
                    val["message"].as_str().unwrap_or("未知错误")
                ));
            }
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let target = full_alist_path(cfg, &rel);
            alist_post(session_id, cfg, "/api/fs/mkdir", serde_json::json!({ "path": target })).await?;
            Ok(serde_json::json!({ "path": rel }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            let (_, new_name) = parent_and_name(&dst);
            alist_post(
                session_id,
                cfg,
                "/api/fs/rename",
                serde_json::json!({
                    "path": full_alist_path(cfg, &src),
                    "name": new_name,
                }),
            )
            .await?;
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let target = full_alist_path(cfg, &rel);
            let (dir, name) = parent_and_name(&target);
            alist_post(
                session_id,
                cfg,
                "/api/fs/remove",
                serde_json::json!({ "dir": dir, "names": [name] }),
            )
            .await?;
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    }
}

pub async fn read_file(
    session_id: &str,
    cfg: &AlistConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let rel = normalize_path(path);
    let target = full_alist_path(cfg, &rel);
    let val = alist_post(
        session_id,
        cfg,
        "/api/fs/get",
        serde_json::json!({ "path": target, "password": cfg.dir_password }),
    )
    .await?;
    let raw_url = val["data"]["raw_url"]
        .as_str()
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "Alist 未返回文件直链 raw_url".to_string())?;
    let resp = http_request(
        session_id,
        "GET",
        raw_url,
        &[],
        &[],
        cfg.insecure_skip_verify,
        max_bytes,
        true,
    )
    .await?;
    if !matches!(resp.status, 200 | 206) {
        return Err(format!("Alist 下载文件失败（HTTP {}）", resp.status));
    }
    let total = val["data"]["size"]
        .as_u64()
        .filter(|&n| n > 0)
        .unwrap_or(resp.body.len() as u64);
    Ok((resp.body, total, resp.truncated))
}
