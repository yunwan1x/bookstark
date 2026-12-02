use std::sync::atomic::{AtomicU32, Ordering};

use base64::Engine;
use md5::{Digest as Md5Digest, Md5};
use quick_xml::Reader;
use quick_xml::events::Event;
use serde::Deserialize;
use url::Url;

use crate::http_client::{HttpResponse, http_request};
use crate::types::{
    FsEntry, FsReq, guess_mime, join_path, normalize_path, parse_rfc3339_or_http_date,
    percent_decode, percent_encode_path, sort_entries,
};

static DIGEST_NC: AtomicU32 = AtomicU32::new(1);

#[derive(Deserialize, Clone)]
pub struct WebDavConfig {
    pub url: String,
    #[serde(default)]
    pub user: String,
    #[serde(default)]
    pub password: String,
    #[serde(default, rename = "basePath")]
    pub base_path: String,
    #[serde(default, rename = "insecureSkipVerify")]
    pub insecure_skip_verify: bool,
}

fn build_target_url(cfg: &WebDavConfig, rel_path: &str, trailing_slash: bool) -> Result<String, String> {
    let base = Url::parse(cfg.url.trim()).map_err(|_| "WebDAV 地址格式无效".to_string())?;
    let mut combined = String::new();
    let root_p = base.path().trim_end_matches('/');
    if !root_p.is_empty() {
        combined.push_str(root_p);
    }
    let bp = cfg.base_path.trim().trim_matches('/');
    if !bp.is_empty() {
        combined.push('/');
        combined.push_str(&percent_encode_path(bp));
    }
    let rp = normalize_path(rel_path);
    if rp != "/" {
        combined.push('/');
        combined.push_str(&percent_encode_path(rp.trim_start_matches('/')));
    }
    if combined.is_empty() {
        combined.push('/');
    }
    if trailing_slash && !combined.ends_with('/') {
        combined.push('/');
    }
    let mut u = base.clone();
    u.set_path(&combined);
    u.set_query(None);
    Ok(u.to_string())
}

fn basic_auth_header(user: &str, pass: &str) -> String {
    let cred = base64::engine::general_purpose::STANDARD.encode(format!("{}:{}", user, pass));
    format!("Basic {}", cred)
}

fn build_digest_header(
    www_auth: &str,
    method: &str,
    uri: &str,
    user: &str,
    pass: &str,
) -> Option<String> {
    let params = parse_digest_params(www_auth);
    let realm = params.get("realm")?;
    let nonce = params.get("nonce")?;
    let qop = params.get("qop").map(|s| s.as_str()).unwrap_or("");
    let opaque = params.get("opaque");

    let md5_hex = |s: &str| {
        let mut h = Md5::new();
        h.update(s.as_bytes());
        hex::encode(h.finalize())
    };
    let ha1 = md5_hex(&format!("{}:{}:{}", user, realm, pass));
    let ha2 = md5_hex(&format!("{}:{}", method, uri));
    let nc = format!("{:08x}", DIGEST_NC.fetch_add(1, Ordering::Relaxed));
    let cnonce = format!("{:08x}", (js_sys::Math::random() * 4294967295.0) as u32);

    let (response, qop_part) = if qop.contains("auth") {
        let resp = md5_hex(&format!("{}:{}:{}:{}:auth:{}", ha1, nonce, nc, cnonce, ha2));
        (resp, format!(", qop=auth, nc={}, cnonce=\"{}\"", nc, cnonce))
    } else {
        let resp = md5_hex(&format!("{}:{}:{}", ha1, nonce, ha2));
        (resp, String::new())
    };

    let mut hdr = format!(
        "Digest username=\"{}\", realm=\"{}\", nonce=\"{}\", uri=\"{}\", response=\"{}\"{}",
        user, realm, nonce, uri, response, qop_part
    );
    if let Some(op) = opaque {
        hdr.push_str(&format!(", opaque=\"{}\"", op));
    }
    Some(hdr)
}

fn parse_digest_params(s: &str) -> std::collections::HashMap<String, String> {
    let mut map = std::collections::HashMap::new();
    let rest = s
        .trim()
        .strip_prefix("Digest")
        .or_else(|| s.trim().strip_prefix("digest"))
        .unwrap_or(s)
        .trim();
    let mut chars = rest.chars().peekable();
    while chars.peek().is_some() {
        while matches!(chars.peek(), Some(' ' | ',' | '\t')) {
            chars.next();
        }
        let mut key = String::new();
        while let Some(&c) = chars.peek() {
            if c == '=' || c == ',' {
                break;
            }
            key.push(c);
            chars.next();
        }
        if chars.peek() == Some(&'=') {
            chars.next();
        }
        let mut val = String::new();
        if chars.peek() == Some(&'"') {
            chars.next();
            while let Some(c) = chars.next() {
                if c == '"' {
                    break;
                }
                val.push(c);
            }
        } else {
            while let Some(&c) = chars.peek() {
                if c == ',' {
                    break;
                }
                val.push(c);
                chars.next();
            }
        }
        if !key.trim().is_empty() {
            map.insert(key.trim().to_ascii_lowercase(), val);
        }
    }
    map
}

async fn dav_request(
    session_id: &str,
    cfg: &WebDavConfig,
    method: &str,
    url: &str,
    extra_headers: &[(String, String)],
    body: &[u8],
    max_body: usize,
) -> Result<HttpResponse, String> {
    let mut hdrs = extra_headers.to_vec();
    if !cfg.user.is_empty() || !cfg.password.is_empty() {
        hdrs.push((
            "Authorization".to_string(),
            basic_auth_header(&cfg.user, &cfg.password),
        ));
    }
    let resp = http_request(
        session_id,
        method,
        url,
        &hdrs,
        body,
        cfg.insecure_skip_verify,
        max_body,
        true,
    )
    .await?;

    if resp.status == 401 {
        if let Some(www) = resp.header("www-authenticate") {
            if www.to_ascii_lowercase().starts_with("digest") {
                let uri = Url::parse(url)
                    .map(|u| u.path().to_string())
                    .unwrap_or_else(|_| "/".to_string());
                if let Some(digest) =
                    build_digest_header(www, method, &uri, &cfg.user, &cfg.password)
                {
                    let mut hdrs2 = extra_headers.to_vec();
                    hdrs2.push(("Authorization".to_string(), digest));
                    return http_request(
                        session_id,
                        method,
                        url,
                        &hdrs2,
                        body,
                        cfg.insecure_skip_verify,
                        max_body,
                        true,
                    )
                    .await;
                }
            }
        }
    }
    Ok(resp)
}

fn local_name(raw: &[u8]) -> String {
    let s = String::from_utf8_lossy(raw);
    s.rsplit(':').next().unwrap_or(&s).to_ascii_lowercase()
}

fn parse_propfind(xml_bytes: &[u8], req_url: &str, req_rel_path: &str) -> Vec<FsEntry> {
    let req_decoded_path = Url::parse(req_url)
        .map(|u| percent_decode(u.path()).trim_end_matches('/').to_string())
        .unwrap_or_default();

    let mut reader = Reader::from_reader(xml_bytes);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut entries = Vec::new();

    let mut in_response = false;
    let mut cur_tag = String::new();
    let mut href = String::new();
    let mut is_dir = false;
    let mut size: u64 = 0;
    let mut mod_time: i64 = 0;
    let mut etag: Option<String> = None;
    let mut mime: Option<String> = None;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = local_name(e.name().as_ref());
                if name == "response" {
                    in_response = true;
                    href.clear();
                    is_dir = false;
                    size = 0;
                    mod_time = 0;
                    etag = None;
                    mime = None;
                } else if in_response {
                    if name == "collection" {
                        is_dir = true;
                    }
                    cur_tag = name;
                }
            }
            Ok(Event::Empty(e)) => {
                if in_response && local_name(e.name().as_ref()) == "collection" {
                    is_dir = true;
                }
            }
            Ok(Event::Text(e)) => {
                if in_response {
                    let txt = e.unescape().map(|c| c.into_owned()).unwrap_or_default();
                    match cur_tag.as_str() {
                        "href" => href.push_str(&txt),
                        "getcontentlength" => {
                            if let Ok(n) = txt.trim().parse::<u64>() {
                                size = n;
                            }
                        }
                        "getlastmodified" => {
                            let ts = parse_rfc3339_or_http_date(&txt);
                            if ts > 0 {
                                mod_time = ts;
                            }
                        }
                        "getetag" => {
                            let cleaned = txt.trim().trim_matches('"').to_string();
                            if !cleaned.is_empty() {
                                etag = Some(cleaned);
                            }
                        }
                        "getcontenttype" => {
                            let ct = txt.split(';').next().unwrap_or("").trim().to_string();
                            if !ct.is_empty() && !ct.contains("directory") {
                                mime = Some(ct);
                            }
                        }
                        _ => {}
                    }
                }
            }
            Ok(Event::End(e)) => {
                let name = local_name(e.name().as_ref());
                if name == "response" && in_response {
                    in_response = false;
                    let item_path_raw = if href.starts_with("http://") || href.starts_with("https://") {
                        Url::parse(&href)
                            .map(|u| u.path().to_string())
                            .unwrap_or_else(|_| href.clone())
                    } else {
                        href.clone()
                    };
                    let decoded = percent_decode(&item_path_raw);
                    let trimmed = decoded.trim_end_matches('/');
                    if trimmed != req_decoded_path {
                        if let Some(item_name) = trimmed.rsplit('/').next() {
                            if !item_name.is_empty() {
                                let full_rel = join_path(req_rel_path, item_name);
                                let final_mime = if is_dir {
                                    None
                                } else {
                                    mime.clone().or_else(|| guess_mime(item_name))
                                };
                                entries.push(FsEntry {
                                    name: item_name.to_string(),
                                    path: full_rel,
                                    is_dir,
                                    size: if is_dir { 0 } else { size },
                                    mod_time,
                                    mime: final_mime,
                                    id: None,
                                    etag: etag.clone(),
                                });
                            }
                        }
                    }
                }
                cur_tag.clear();
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }

    sort_entries(&mut entries);
    entries
}

pub async fn handle_req(session_id: &str, cfg: &WebDavConfig, req: FsReq) -> Result<serde_json::Value, String> {
    match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let url = build_target_url(cfg, &rel, true)?;
            let body = b"<?xml version=\"1.0\" encoding=\"utf-8\"?><d:propfind xmlns:d=\"DAV:\"><d:prop><d:resourcetype/><d:getcontentlength/><d:getlastmodified/><d:getetag/><d:getcontenttype/></d:prop></d:propfind>";
            let hdrs = vec![
                ("Depth".to_string(), "1".to_string()),
                ("Content-Type".to_string(), "application/xml; charset=utf-8".to_string()),
            ];
            let resp = dav_request(session_id, cfg, "PROPFIND", &url, &hdrs, body, 8 * 1024 * 1024).await?;
            if !matches!(resp.status, 200 | 207) {
                return Err(format!("WebDAV 列目录失败（HTTP {}）", resp.status));
            }
            let entries = parse_propfind(&resp.body, &url, &rel);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let url = build_target_url(cfg, &rel, false)?;
            let hdrs = vec![("Content-Type".to_string(), "application/octet-stream".to_string())];
            let resp = dav_request(session_id, cfg, "PUT", &url, &hdrs, &req.data, 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201 | 204) {
                return Err(format!("WebDAV 上传失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let url = build_target_url(cfg, &rel, true)?;
            let resp = dav_request(session_id, cfg, "MKCOL", &url, &[], &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201 | 204) {
                return Err(format!("WebDAV 创建目录失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            let src_url = build_target_url(cfg, &src, false)?;
            let dst_url = build_target_url(cfg, &dst, false)?;
            let hdrs = vec![
                ("Destination".to_string(), dst_url),
                ("Overwrite".to_string(), "T".to_string()),
            ];
            let resp = dav_request(session_id, cfg, "MOVE", &src_url, &hdrs, &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201 | 204) {
                return Err(format!("WebDAV 重命名/移动失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let url = build_target_url(cfg, &rel, false)?;
            let resp = dav_request(session_id, cfg, "DELETE", &url, &[], &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 202 | 204 | 404) {
                return Err(format!("WebDAV 删除失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    }
}

pub async fn read_file(
    session_id: &str,
    cfg: &WebDavConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let rel = normalize_path(path);
    let url = build_target_url(cfg, &rel, false)?;
    let resp = dav_request(session_id, cfg, "GET", &url, &[], &[], max_bytes).await?;
    if !matches!(resp.status, 200 | 206) {
        return Err(format!("WebDAV 读取失败（HTTP {}）", resp.status));
    }
    let total = resp
        .header("content-length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(resp.body.len() as u64);
    Ok((resp.body, total, resp.truncated))
}
