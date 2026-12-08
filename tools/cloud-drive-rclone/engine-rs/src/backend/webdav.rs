use crate::config::reveal_or_plain;
use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{base_name, join_path, parse_date_to_iso, parent_path, url_encode_path};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use quick_xml::events::Event;
use quick_xml::Reader;
use std::collections::BTreeMap;
use url::Url;

use super::{Item, QuotaInfo};

const PROPFIND_BODY: &[u8] = br#"<?xml version="1.0" encoding="utf-8"?>
<D:propfind xmlns:D="DAV:">
  <D:prop>
    <D:resourcetype/>
    <D:getcontentlength/>
    <D:getlastmodified/>
  </D:prop>
</D:propfind>"#;

pub struct WebDavBackend {
    remote_name: String,
    base_url: Url,
    root_prefix: String,
    auth_header: Option<String>,
}

impl WebDavBackend {
    pub fn new(remote_name: String, values: &BTreeMap<String, String>) -> Result<Self> {
        let raw_url = values
            .get("url")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("WebDAV 缺少服务端地址"))?;
        let mut norm = raw_url.to_string();
        if !norm.ends_with('/') {
            norm.push('/');
        }
        let base_url = Url::parse(&norm).map_err(|_| EngineError::public("WebDAV 地址格式无效"))?;
        let user = values.get("user").map(|s| s.as_str()).unwrap_or("");
        let pass = values
            .get("pass")
            .map(|s| reveal_or_plain(s))
            .unwrap_or_default();
        let auth_header = if !user.is_empty() || !pass.is_empty() {
            Some(format!("Basic {}", STANDARD.encode(format!("{user}:{pass}"))))
        } else {
            None
        };
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();
        Ok(Self {
            remote_name,
            base_url,
            root_prefix,
            auth_header,
        })
    }

    fn target_url(&self, rel: &str, trailing_slash: bool) -> String {
        let combined = join_path(&self.root_prefix, rel);
        let mut s = self.base_url.as_str().to_string();
        if !s.ends_with('/') {
            s.push('/');
        }
        if !combined.is_empty() {
            s.push_str(&url_encode_path(&combined));
            if trailing_slash {
                s.push('/');
            }
        }
        s
    }

    fn base_path_decoded(&self) -> String {
        let combined_base = if self.root_prefix.is_empty() {
            self.base_url.path().to_string()
        } else {
            format!(
                "{}/{}",
                self.base_url.path().trim_end_matches('/'),
                self.root_prefix.trim_matches('/')
            )
        };
        let decoded = percent_encoding::percent_decode_str(&combined_base)
            .decode_utf8_lossy()
            .into_owned();
        let trimmed = decoded.trim_matches('/');
        if trimmed.is_empty() {
            String::new()
        } else {
            trimmed.to_string()
        }
    }

    fn add_auth<'a>(&self, req: HttpRequest<'a>) -> HttpRequest<'a> {
        if let Some(auth) = &self.auth_header {
            req.header("Authorization", auth.clone())
        } else {
            req
        }
    }

    fn check_status(status: u16) -> Result<()> {
        match status {
            200..=299 => Ok(()),
            401 => Err(EngineError::internal("401 unauthorized")),
            403 => Err(EngineError::internal("403 forbidden")),
            404 => Err(EngineError::NotFound),
            _ => Err(EngineError::internal(format!("webdav http {status}"))),
        }
    }

    pub async fn list(&self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let url = self.target_url(folder, true);
        let req = self
            .add_auth(HttpRequest::new("PROPFIND", &url))
            .header("Depth", "1")
            .header("Content-Type", "application/xml; charset=utf-8")
            .body(PROPFIND_BODY);
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)?;

        let root_base = self.base_path_decoded();
        let folder_clean = folder.trim_matches('/');
        let entries = parse_propfind(&resp.body)?;
        let mut items = Vec::new();
        for entry in entries {
            let href_path = extract_href_path(&entry.href);
            let rel_from_root = strip_prefix_path(&href_path, &root_base);
            let Some(rel_clean) = rel_from_root else {
                continue;
            };
            // Skip self directory entry
            if rel_clean == folder_clean {
                continue;
            }
            if !folder_clean.is_empty() {
                let prefix = format!("{folder_clean}/");
                if !rel_clean.starts_with(&prefix) {
                    continue;
                }
                let child = &rel_clean[prefix.len()..];
                if child.is_empty() || child.contains('/') {
                    continue;
                }
            } else if rel_clean.is_empty() || rel_clean.contains('/') {
                continue;
            }
            let name = base_name(&rel_clean).to_string();
            if name.is_empty() {
                continue;
            }
            items.push(Item {
                name,
                path: rel_clean,
                remote: self.remote_name.clone(),
                size: if entry.is_dir { -1 } else { entry.size },
                dir: entry.is_dir,
                time: parse_date_to_iso(&entry.modified),
            });
        }
        Ok(items)
    }

    pub async fn mkdir(&self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
        let mut acc = String::new();
        for part in parts {
            acc = join_path(&acc, part);
            let url = self.target_url(&acc, true);
            let req = self.add_auth(HttpRequest::new("MKCOL", &url));
            let resp = http::send(req, cancel).await?;
            // 201 Created, 405 Method Not Allowed (already exists), 301/200 OK
            if matches!(resp.status, 200..=299 | 405) {
                continue;
            }
            Self::check_status(resp.status)?;
        }
        Ok(())
    }

    pub async fn exists(&self, path: &str, cancel: &CancelToken) -> Result<bool> {
        let url = self.target_url(path, false);
        let req = self.add_auth(HttpRequest::new("HEAD", &url));
        let resp = http::send(req, cancel).await?;
        match resp.status {
            200..=299 => Ok(true),
            404 => Ok(false),
            405 => {
                // Fallback to Depth: 0 PROPFIND
                let pf = self
                    .add_auth(HttpRequest::new("PROPFIND", &url))
                    .header("Depth", "0")
                    .header("Content-Type", "application/xml; charset=utf-8")
                    .body(PROPFIND_BODY);
                let r = http::send(pf, cancel).await?;
                match r.status {
                    200..=299 => Ok(true),
                    404 => Ok(false),
                    s => {
                        Self::check_status(s)?;
                        Ok(false)
                    }
                }
            }
            s => {
                Self::check_status(s)?;
                Ok(false)
            }
        }
    }

    pub async fn upload(&self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent = parent_path(path);
        if !parent.is_empty() {
            self.mkdir(parent, cancel).await?;
        }
        if self.exists(path, cancel).await? {
            return Err(EngineError::public("目标文件已存在"));
        }
        let url = self.target_url(path, false);
        let mut headers = vec![("Content-Type".to_string(), "application/octet-stream".to_string())];
        if let Some(auth) = &self.auth_header {
            headers.push(("Authorization".to_string(), auth.clone()));
        }
        let resp = http::send_streaming("PUT", &url, headers, source, cancel).await?;
        Self::check_status(resp.status)
    }

    pub async fn download(&self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let url = self.target_url(path, false);
        let req = self.add_auth(HttpRequest::new("GET", &url));
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)?;
        Ok(resp.body)
    }

    pub async fn remove_any(&self, path: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let url = self.target_url(path, dir);
        let req = self.add_auth(HttpRequest::new("DELETE", &url));
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)
    }

    pub async fn move_path(&self, src: &str, dest: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let src_url = self.target_url(src, dir);
        let dest_url = self.target_url(dest, dir);
        let req = self
            .add_auth(HttpRequest::new("MOVE", &src_url))
            .header("Destination", dest_url)
            .header("Overwrite", "F");
        let resp = http::send(req, cancel).await?;
        if resp.status == 412 {
            return Err(EngineError::public("目标已存在同名文件或文件夹"));
        }
        Self::check_status(resp.status)
    }

    pub async fn copy_path(&self, src: &str, dest: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let src_url = self.target_url(src, dir);
        let dest_url = self.target_url(dest, dir);
        let req = self
            .add_auth(HttpRequest::new("COPY", &src_url))
            .header("Destination", dest_url)
            .header("Overwrite", "F")
            .header("Depth", "infinity");
        let resp = http::send(req, cancel).await?;
        if resp.status == 412 {
            return Err(EngineError::public("目标已存在同名文件或文件夹"));
        }
        Self::check_status(resp.status)
    }

    pub async fn about(&self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let url = self.target_url("", true);
        let body = br#"<?xml version="1.0" encoding="utf-8"?><d:propfind xmlns:d="DAV:"><d:prop><d:quota-used-bytes/><d:quota-available-bytes/></d:prop></d:propfind>"#;
        let req = self
            .add_auth(HttpRequest::new("PROPFIND", &url))
            .header("Depth", "0")
            .header("Content-Type", "application/xml; charset=utf-8")
            .body(body);
        let resp = http::send(req, cancel).await?;
        if resp.status >= 400 {
            return Ok(None);
        }
        Ok(parse_quota_xml(&resp.body))
    }
}

fn parse_quota_xml(xml: &[u8]) -> Option<QuotaInfo> {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut tag = String::new();
    let mut used: Option<i64> = None;
    let mut avail: Option<i64> = None;
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                tag = String::from_utf8_lossy(local_name(e.name().as_ref())).to_ascii_lowercase();
            }
            Ok(Event::Text(t)) => {
                let val = t.unescape().unwrap_or_default();
                if tag == "quota-used-bytes" {
                    used = val.trim().parse::<i64>().ok();
                } else if tag == "quota-available-bytes" {
                    avail = val.trim().parse::<i64>().ok();
                }
            }
            Ok(Event::End(_)) => tag.clear(),
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    match (used, avail) {
        (Some(u), Some(a)) if u >= 0 && a >= 0 && u + a > 0 => Some(QuotaInfo {
            used: u,
            free: a,
            total: u + a,
        }),
        _ => None,
    }
}

struct DavEntry {
    href: String,
    is_dir: bool,
    size: i64,
    modified: String,
}

fn local_name(bytes: &[u8]) -> &[u8] {
    match bytes.iter().rposition(|&b| b == b':') {
        Some(idx) => &bytes[idx + 1..],
        None => bytes,
    }
}

fn parse_propfind(xml: &[u8]) -> Result<Vec<DavEntry>> {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut out = Vec::new();
    let mut current: Option<DavEntry> = None;
    let mut tag_stack: Vec<String> = Vec::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(local_name(e.name().as_ref())).to_ascii_lowercase();
                if name == "response" {
                    current = Some(DavEntry {
                        href: String::new(),
                        is_dir: false,
                        size: 0,
                        modified: String::new(),
                    });
                } else if name == "collection" {
                    if let Some(cur) = current.as_mut() {
                        cur.is_dir = true;
                    }
                }
                tag_stack.push(name);
            }
            Ok(Event::Empty(e)) => {
                let name = String::from_utf8_lossy(local_name(e.name().as_ref())).to_ascii_lowercase();
                if name == "collection" {
                    if let Some(cur) = current.as_mut() {
                        cur.is_dir = true;
                    }
                }
            }
            Ok(Event::Text(t)) => {
                if let (Some(cur), Some(top)) = (current.as_mut(), tag_stack.last()) {
                    let val = t.unescape().unwrap_or_default().into_owned();
                    match top.as_str() {
                        "href" => cur.href.push_str(&val),
                        "getcontentlength" => {
                            if let Ok(sz) = val.trim().parse::<i64>() {
                                cur.size = sz;
                            }
                        }
                        "getlastmodified" => cur.modified = val,
                        _ => {}
                    }
                }
            }
            Ok(Event::End(e)) => {
                let name = String::from_utf8_lossy(local_name(e.name().as_ref())).to_ascii_lowercase();
                if name == "response" {
                    if let Some(cur) = current.take() {
                        out.push(cur);
                    }
                }
                tag_stack.pop();
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    Ok(out)
}

fn extract_href_path(href: &str) -> String {
    let raw_path = if href.starts_with("http://") || href.starts_with("https://") {
        Url::parse(href)
            .map(|u| u.path().to_string())
            .unwrap_or_else(|_| href.to_string())
    } else {
        href.split('?').next().unwrap_or(href).to_string()
    };
    percent_encoding::percent_decode_str(&raw_path)
        .decode_utf8_lossy()
        .trim_matches('/')
        .to_string()
}

fn strip_prefix_path(full: &str, base: &str) -> Option<String> {
    if base.is_empty() {
        return Some(full.to_string());
    }
    if full == base {
        return Some(String::new());
    }
    let with_slash = format!("{base}/");
    full.strip_prefix(&with_slash).map(|s| s.to_string())
}
