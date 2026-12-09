use crate::config::reveal_or_plain;
use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{
    base_name, hex_encode, join_path, now_unix_secs, parent_path, parse_date_to_iso, random_bytes,
    url_encode_path_segment,
};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use md5::{Digest as _, Md5};
use std::collections::BTreeMap;
use url::Url;

use super::{DirectLink, Item, QuotaInfo};

const LOGIN_API: &str = "https://login.123pan.com/api/user/sign_in";
const WEB_MAIN_API: &str = "https://yun.123pan.com/b/api";
const OPEN_API: &str = "https://open-api.123pan.com";

pub struct Pan123Backend {
    remote_name: String,
    is_open: bool,
    username: String,
    password: String,
    client_id: String,
    client_secret: String,
    access_token: String,
    refresh_token: String,
    oauth_token_url: String,
    root_id: i64,
    root_prefix: String,
    pub updated_fields: BTreeMap<String, String>,
}

struct File123 {
    id: i64,
    name: String,
    is_dir: bool,
    size: i64,
    etag: String,
    s3_key_flag: String,
    file_type: i64,
    updated_at: String,
}

impl Pan123Backend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let username = values.get("user").map(|s| s.trim().to_string()).unwrap_or_default();
        let password = values.get("pass").map(|s| reveal_or_plain(s)).unwrap_or_default();
        let client_id = values.get("client_id").map(|s| s.trim().to_string()).unwrap_or_default();
        let client_secret = values
            .get("client_secret")
            .map(|s| s.trim().to_string())
            .unwrap_or_default();
        let access_token = values.get("access_token").cloned().unwrap_or_default();
        let refresh_token = values.get("refresh_token").cloned().unwrap_or_default();
        let oauth_token_url = values.get("oauth_token_url").cloned().unwrap_or_default();

        let is_open = (!client_id.is_empty() && !client_secret.is_empty())
            || (!refresh_token.is_empty() && username.is_empty());
        if !is_open && (username.is_empty() || password.is_empty()) && access_token.is_empty() {
            return Err(EngineError::public(
                "123 云盘请填写账号与密码，或填写开放平台 Client ID / Client Secret",
            ));
        }

        let root_id: i64 = values
            .get("root_folder_id")
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(0);
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();

        let mut backend = Self {
            remote_name,
            is_open,
            username,
            password,
            client_id,
            client_secret,
            access_token,
            refresh_token,
            oauth_token_url,
            root_id,
            root_prefix,
            updated_fields: BTreeMap::new(),
        };

        if backend.access_token.is_empty() {
            backend.refresh_token_now(cancel).await?;
        }
        Ok(backend)
    }

    async fn refresh_token_now(&mut self, cancel: &CancelToken) -> Result<()> {
        if self.is_open {
            if !self.client_id.is_empty() && !self.client_secret.is_empty() {
                let body = serde_json::to_vec(&serde_json::json!({
                    "clientID": self.client_id,
                    "clientSecret": self.client_secret,
                }))
                .unwrap();
                let resp = http::send(
                    HttpRequest::new("POST", &format!("{OPEN_API}/api/v1/access_token"))
                        .header("Platform", "open_platform")
                        .header("Content-Type", "application/json")
                        .body(&body),
                    cancel,
                )
                .await?;
                let v: serde_json::Value = serde_json::from_slice(&resp.body)
                    .map_err(|_| EngineError::public("123 开放平台鉴权响应异常"))?;
                if v.get("code").and_then(|c| c.as_i64()).unwrap_or(-1) != 0 {
                    let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("鉴权失败");
                    return Err(EngineError::public(format!("123 开放平台：{msg}")));
                }
                let tok = v
                    .pointer("/data/accessToken")
                    .and_then(|s| s.as_str())
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| EngineError::public("123 开放平台未返回 accessToken"))?
                    .to_string();
                self.access_token = tok.clone();
                self.updated_fields.insert("access_token".to_string(), tok);
                return Ok(());
            }
            // Online renewapi fallback
            let base = if self.oauth_token_url.is_empty() {
                "https://api.oplist.org/123cloud/renewapi"
            } else {
                self.oauth_token_url.as_str()
            };
            let sep = if base.contains('?') { '&' } else { '?' };
            let u = format!(
                "{base}{sep}refresh_ui={}&server_use=true",
                url_encode_path_segment(&self.refresh_token)
            );
            let resp = http::send(HttpRequest::new("GET", &u), cancel).await?;
            let v: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| EngineError::public("123 刷新接口返回异常"))?;
            let tok = v
                .get("access_token")
                .and_then(|s| s.as_str())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("123 刷新令牌失败"))?
                .to_string();
            self.access_token = tok.clone();
            self.updated_fields.insert("access_token".to_string(), tok);
            if let Some(rt) = v.get("refresh_token").and_then(|s| s.as_str()).filter(|s| !s.is_empty()) {
                self.refresh_token = rt.to_string();
                self.updated_fields.insert("refresh_token".to_string(), rt.to_string());
            }
            return Ok(());
        }

        // Native Web account login (zero developer key!)
        let payload = if self.username.contains('@') {
            serde_json::json!({ "mail": self.username, "password": self.password, "type": 2 })
        } else {
            serde_json::json!({ "passport": self.username, "password": self.password, "remember": true })
        };
        let body = serde_json::to_vec(&payload).unwrap();
        let resp = http::send(
            HttpRequest::new("POST", LOGIN_API)
                .header("Origin", "https://yun.123pan.com")
                .header("Referer", "https://yun.123pan.com/")
                .header("User-Agent", "Dart/2.19(dart:io)-openlist")
                .header("platform", "web")
                .header("app-version", "3")
                .header("Content-Type", "application/json")
                .body(&body),
            cancel,
        )
        .await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("123 云盘登录返回异常"))?;
        if v.get("code").and_then(|c| c.as_i64()).unwrap_or(0) != 200 {
            let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("账号或密码错误");
            return Err(EngineError::public(format!("123 云盘登录失败：{msg}")));
        }
        let tok = v
            .pointer("/data/token")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("123 云盘登录未返回 token"))?
            .to_string();
        self.access_token = tok.clone();
        self.updated_fields.insert("access_token".to_string(), tok);
        Ok(())
    }

    async fn web_api(
        &mut self,
        method: &str,
        raw_url: &str,
        json_body: Option<&serde_json::Value>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        self.web_api_opts(method, raw_url, json_body, false, cancel).await
    }

    async fn web_api_read(
        &mut self,
        method: &str,
        raw_url: &str,
        json_body: Option<&serde_json::Value>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        self.web_api_opts(method, raw_url, json_body, true, cancel).await
    }

    async fn web_api_opts(
        &mut self,
        method: &str,
        raw_url: &str,
        json_body: Option<&serde_json::Value>,
        idempotent: bool,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let body_bytes = json_body.map(|v| serde_json::to_vec(v).unwrap());
        for attempt in 0..2 {
            let signed_url = sign_123_url(raw_url)?;
            let mut req = HttpRequest::new(method, &signed_url)
                .header("Origin", "https://yun.123pan.com")
                .header("Referer", "https://yun.123pan.com/")
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("User-Agent", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) openlist-client")
                .header("platform", "web")
                .header("app-version", "3");
            if let Some(ref b) = body_bytes {
                req = req.header("Content-Type", "application/json").body(b);
            }
            if idempotent {
                req = req.idempotent();
            }
            let resp = http::send(req, cancel).await?;
            let v: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| EngineError::internal("123 web api bad json"))?;
            let code = v.get("code").and_then(|c| c.as_i64()).unwrap_or(0);
            if resp.status == 401 || code == 401 {
                if attempt == 0 {
                    self.refresh_token_now(cancel).await?;
                    continue;
                }
                return Err(EngineError::internal("401 123pan auth failed"));
            }
            if code != 0 {
                let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("操作失败");
                return Err(EngineError::public(format!("123 云盘：{msg}")));
            }
            return Ok(v);
        }
        Err(EngineError::internal("401 123pan auth failed"))
    }

    async fn open_api(
        &mut self,
        method: &str,
        url: &str,
        json_body: Option<&serde_json::Value>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let body_bytes = json_body.map(|v| serde_json::to_vec(v).unwrap());
        for attempt in 0..2 {
            let mut req = HttpRequest::new(method, url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Platform", "open_platform")
                .header("Content-Type", "application/json");
            if let Some(ref b) = body_bytes {
                req = req.body(b);
            }
            let resp = http::send(req, cancel).await?;
            let v: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| EngineError::internal("123 open api bad json"))?;
            let code = v.get("code").and_then(|c| c.as_i64()).unwrap_or(0);
            if resp.status == 401 || code == 401 {
                if attempt == 0 {
                    self.refresh_token_now(cancel).await?;
                    continue;
                }
                return Err(EngineError::internal("401 123open auth failed"));
            }
            if code != 0 {
                let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("操作失败");
                return Err(EngineError::public(format!("123 开放平台：{msg}")));
            }
            return Ok(v);
        }
        Err(EngineError::internal("401 123open auth failed"))
    }

    async fn list_page(
        &mut self,
        parent_id: i64,
        cursor: i64,
        cancel: &CancelToken,
    ) -> Result<(Vec<File123>, Option<i64>)> {
        let mut out = Vec::new();
        if self.is_open {
            let url = format!(
                "{OPEN_API}/api/v2/file/list?parentFileId={parent_id}&limit=100&lastFileId={cursor}&trashed=false"
            );
            let v = self.open_api("GET", &url, None, cancel).await?;
            let list = v
                .pointer("/data/fileList")
                .and_then(|a| a.as_array())
                .cloned()
                .unwrap_or_default();
            for item in list {
                if item.get("trashed").and_then(|x| x.as_i64()).unwrap_or(0) != 0 {
                    continue;
                }
                let ftype = item.get("type").and_then(|x| x.as_i64()).unwrap_or(0);
                let is_dir = ftype == 1;
                out.push(File123 {
                    id: item.get("fileId").and_then(|x| x.as_i64()).unwrap_or(0),
                    name: item.get("filename").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    is_dir,
                    size: if is_dir { -1 } else { item.get("size").and_then(|x| x.as_i64()).unwrap_or(0) },
                    etag: item.get("etag").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    s3_key_flag: String::new(),
                    file_type: ftype,
                    updated_at: item.get("updateAt").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                });
            }
            let last_id = v.pointer("/data/lastFileId").and_then(|x| x.as_i64()).unwrap_or(-1);
            let next_cursor = if last_id == -1 { None } else { Some(last_id) };
            Ok((out, next_cursor))
        } else {
            let page = cursor.max(1);
            let url = format!(
                "{WEB_MAIN_API}/file/list/new?driveId=0&limit=100&next=0&orderBy=file_name&orderDirection=asc&parentFileId={parent_id}&trashed=false&SearchData=&Page={page}&OnlyLookAbnormalFile=0"
            );
            let v = self.web_api("GET", &url, None, cancel).await?;
            let list = v
                .pointer("/data/InfoList")
                .and_then(|a| a.as_array())
                .cloned()
                .unwrap_or_default();
            let count = list.len();
            for item in list {
                if item.get("Trashed").and_then(|x| x.as_i64()).unwrap_or(0) != 0 {
                    continue;
                }
                let ftype = item.get("Type").and_then(|x| x.as_i64()).unwrap_or(0);
                let is_dir = ftype == 1;
                out.push(File123 {
                    id: item.get("FileId").and_then(|x| x.as_i64()).unwrap_or(0),
                    name: item.get("FileName").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    is_dir,
                    size: if is_dir { -1 } else { item.get("Size").and_then(|x| x.as_i64()).unwrap_or(0) },
                    etag: item.get("Etag").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    s3_key_flag: item.get("S3KeyFlag").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    file_type: ftype,
                    updated_at: item.get("UpdateAt").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                });
            }
            let next = v.pointer("/data/Next").and_then(|x| x.as_str()).unwrap_or("-1");
            let next_cursor = if next == "-1" || count < 100 {
                None
            } else {
                Some(page + 1)
            };
            Ok((out, next_cursor))
        }
    }

    async fn list_by_id(&mut self, parent_id: i64, cancel: &CancelToken) -> Result<Vec<File123>> {
        let mut out = Vec::new();
        let mut cursor = if self.is_open { 0i64 } else { 1i64 };
        for _page in 0..20 {
            let (items, next_cursor) = self.list_page(parent_id, cursor, cancel).await?;
            out.extend(items);
            let Some(nc) = next_cursor else {
                break;
            };
            cursor = nc;
        }
        Ok(out)
    }

    async fn find_child_in_id(
        &mut self,
        parent_id: i64,
        name: &str,
        want_dir: Option<bool>,
        cancel: &CancelToken,
    ) -> Result<Option<File123>> {
        let mut cursor = if self.is_open { 0i64 } else { 1i64 };
        for _page in 0..20 {
            let (items, next_cursor) = self.list_page(parent_id, cursor, cancel).await?;
            if let Some(found) = items.into_iter().find(|e| {
                if e.name != name {
                    return false;
                }
                match want_dir {
                    Some(wd) => e.is_dir == wd,
                    None => true,
                }
            }) {
                return Ok(Some(found));
            }
            let Some(nc) = next_cursor else {
                break;
            };
            cursor = nc;
        }
        Ok(None)
    }

    async fn resolve_entry(&mut self, rel: &str, want_dir: Option<bool>, cancel: &CancelToken) -> Result<File123> {
        let full = join_path(&self.root_prefix, rel);
        if full.is_empty() {
            return Ok(File123 {
                id: self.root_id,
                name: String::new(),
                is_dir: true,
                size: -1,
                etag: String::new(),
                s3_key_flag: String::new(),
                file_type: 1,
                updated_at: String::new(),
            });
        }
        let parts: Vec<&str> = full.split('/').filter(|s| !s.is_empty()).collect();
        let mut cur_id = self.root_id;
        for (i, part) in parts.iter().enumerate() {
            let is_last = i + 1 == parts.len();
            let target_dir = if !is_last { Some(true) } else { want_dir };
            let Some(entry) = self.find_child_in_id(cur_id, part, target_dir, cancel).await? else {
                return Err(EngineError::NotFound);
            };
            if is_last {
                return Ok(entry);
            }
            cur_id = entry.id;
        }
        Err(EngineError::NotFound)
    }

    async fn ensure_dir_id(&mut self, rel: &str, cancel: &CancelToken) -> Result<i64> {
        let full = join_path(&self.root_prefix, rel);
        let mut cur_id = self.root_id;
        for part in full.split('/').filter(|s| !s.is_empty()) {
            if let Some(dir) = self.find_child_in_id(cur_id, part, Some(true), cancel).await? {
                cur_id = dir.id;
                continue;
            }
            if self.is_open {
                let v = self
                    .open_api(
                        "POST",
                        &format!("{OPEN_API}/upload/v1/file/mkdir"),
                        Some(&serde_json::json!({
                            "parentID": cur_id.to_string(),
                            "name": part
                        })),
                        cancel,
                    )
                    .await?;
                cur_id = v
                    .pointer("/data/dirID")
                    .and_then(|x| x.as_i64())
                    .ok_or_else(|| EngineError::public("123 开放平台建目录失败"))?;
            } else {
                let v = self
                    .web_api(
                        "POST",
                        &format!("{WEB_MAIN_API}/file/upload_request"),
                        Some(&serde_json::json!({
                            "driveId": 0,
                            "etag": "",
                            "fileName": part,
                            "parentFileId": cur_id,
                            "size": 0,
                            "type": 1
                        })),
                        cancel,
                    )
                    .await?;
                cur_id = v
                    .pointer("/data/Info/FileId")
                    .or_else(|| v.pointer("/data/FileId"))
                    .and_then(|x| x.as_i64())
                    .ok_or_else(|| EngineError::public("123 云盘建目录失败"))?;
            }
        }
        Ok(cur_id)
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let dir = self.resolve_entry(folder, Some(true), cancel).await?;
        let entries = self.list_by_id(dir.id, cancel).await?;
        Ok(entries
            .into_iter()
            .map(|e| Item {
                path: join_path(folder, &e.name),
                name: e.name,
                remote: self.remote_name.clone(),
                size: e.size,
                dir: e.is_dir,
                time: parse_date_to_iso(&e.updated_at),
            })
            .collect())
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        self.ensure_dir_id(folder, cancel).await?;
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent_dir = parent_path(path);
        let fname = base_name(path);
        let pid = self.ensure_dir_id(parent_dir, cancel).await?;
        if self.find_child_in_id(pid, fname, None, cancel).await?.is_some() {
            return Err(EngineError::public("目标文件已存在"));
        }

        // Read & compute MD5
        let total = source.len();
        source.reset();
        let mut hasher = Md5::new();
        let mut all_bytes = Vec::with_capacity(total.min(16 * 1024 * 1024) as usize);
        loop {
            let chunk = source.read_chunk(256 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            hasher.update(&chunk);
            all_bytes.extend_from_slice(&chunk);
        }
        let md5_hex = hex_encode(&hasher.finalize());

        if self.is_open {
            // 123 Open V2 upload flow
            let created = self
                .open_api(
                    "POST",
                    &format!("{OPEN_API}/upload/v2/file/create"),
                    Some(&serde_json::json!({
                        "parentFileId": pid,
                        "filename": fname,
                        "etag": md5_hex,
                        "size": total,
                        "duplicate": 1,
                        "containDir": false
                    })),
                    cancel,
                )
                .await?;
            if created.pointer("/data/reuse").and_then(|b| b.as_bool()).unwrap_or(false) {
                return Ok(());
            }
            let pre_id = created
                .pointer("/data/preuploadID")
                .and_then(|s| s.as_str())
                .ok_or_else(|| EngineError::public("123 开放平台未返回 preuploadID"))?
                .to_string();
            let slice_size = created
                .pointer("/data/sliceSize")
                .and_then(|x| x.as_u64())
                .unwrap_or(16 * 1024 * 1024) as usize;
            let server = created
                .pointer("/data/servers/0")
                .and_then(|s| s.as_str())
                .ok_or_else(|| EngineError::public("123 开放平台未返回上传节点"))?
                .trim_end_matches('/')
                .to_string();

            let boundary = "----BookStark123Boundary9c41a2";
            for (idx, chunk) in all_bytes.chunks(slice_size.max(1)).enumerate() {
                let slice_no = idx + 1;
                let slice_md5 = hex_encode(&Md5::digest(chunk));
                let mut mp = Vec::with_capacity(chunk.len() + 512);
                mp.extend_from_slice(
                    format!(
                        "--{boundary}\r\nContent-Disposition: form-data; name=\"preuploadID\"\r\n\r\n{pre_id}\r\n\
                         --{boundary}\r\nContent-Disposition: form-data; name=\"sliceNo\"\r\n\r\n{slice_no}\r\n\
                         --{boundary}\r\nContent-Disposition: form-data; name=\"sliceMD5\"\r\n\r\n{slice_md5}\r\n\
                         --{boundary}\r\nContent-Disposition: form-data; name=\"slice\"; filename=\"{fname}.part{slice_no}\"\r\nContent-Type: application/octet-stream\r\n\r\n"
                    )
                    .as_bytes(),
                );
                mp.extend_from_slice(chunk);
                mp.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
                let resp = http::send(
                    HttpRequest::new("POST", &format!("{server}/upload/v2/file/slice"))
                        .header("Authorization", format!("Bearer {}", self.access_token))
                        .header("Platform", "open_platform")
                        .header("Content-Type", format!("multipart/form-data; boundary={boundary}"))
                        .body(&mp),
                    cancel,
                )
                .await?;
                if resp.status >= 400 {
                    return Err(EngineError::public(format!("123 分片 {slice_no} 上传失败")));
                }
            }
            self.open_api(
                "POST",
                &format!("{OPEN_API}/upload/v2/file/upload_complete"),
                Some(&serde_json::json!({ "preuploadID": pre_id })),
                cancel,
            )
            .await?;
            return Ok(());
        }

        // Native Web upload_request -> pre-signed S3 PUT -> upload_complete
        let up = self
            .web_api(
                "POST",
                &format!("{WEB_MAIN_API}/file/upload_request"),
                Some(&serde_json::json!({
                    "driveId": 0,
                    "etag": md5_hex,
                    "fileName": fname,
                    "parentFileId": pid,
                    "size": total,
                    "type": 0,
                    "duplicate": 1
                })),
                cancel,
            )
            .await?;
        if up.pointer("/data/Reuse").and_then(|b| b.as_bool()).unwrap_or(false) {
            return Ok(());
        }
        let file_id = up.pointer("/data/FileId").and_then(|x| x.as_i64()).unwrap_or(0);
        let bucket = up.pointer("/data/Bucket").and_then(|s| s.as_str()).unwrap_or("");
        let key = up.pointer("/data/Key").and_then(|s| s.as_str()).unwrap_or("");
        let storage_node = up.pointer("/data/StorageNode").and_then(|s| s.as_str()).unwrap_or("");
        let upload_id = up.pointer("/data/UploadId").and_then(|s| s.as_str()).unwrap_or("");

        // Request pre-signed URL for part 1 (or single PUT)
        let pre = self
            .web_api(
                "POST",
                &format!("{WEB_MAIN_API}/file/s3_repaired_upload_urls"),
                Some(&serde_json::json!({
                    "bucket": bucket,
                    "key": key,
                    "partNumberEnd": 2,
                    "partNumberStart": 1,
                    "uploadId": upload_id,
                    "StorageNode": storage_node
                })),
                cancel,
            )
            .await;
        if let Ok(pre_v) = pre {
            if let Some(put_url) = pre_v.pointer("/data/presignedUrls/1").and_then(|s| s.as_str()) {
                let put_r = http::send(HttpRequest::new("PUT", put_url).body(&all_bytes), cancel).await?;
                if put_r.status >= 400 {
                    return Err(EngineError::public(format!("123 上传数据失败 (HTTP {})", put_r.status)));
                }
                let _ = self
                    .web_api(
                        "POST",
                        &format!("{WEB_MAIN_API}/file/s3_complete_multipart_upload"),
                        Some(&serde_json::json!({
                            "bucket": bucket,
                            "key": key,
                            "uploadId": upload_id,
                            "StorageNode": storage_node
                        })),
                        cancel,
                    )
                    .await;
            }
        }
        self.web_api(
            "POST",
            &format!("{WEB_MAIN_API}/file/upload_complete"),
            Some(&serde_json::json!({ "fileId": file_id })),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        let (dl_url, referer) = self.fetch_download_target(&entry, cancel).await?;

        let mut req = HttpRequest::new("GET", &dl_url)
            .header("User-Agent", http::BROWSER_UA)
            .header("Accept", "*/*");
        if let Some(ref r) = referer {
            req = req.header("Referer", r.clone());
        }
        let mut resp = http::send(req, cancel).await?;

        // Fallback Referer strategies if CDN node rejects initial Referer policy.
        if resp.status == 403 {
            if referer.as_deref() != Some("https://yun.123pan.com/") {
                resp = http::send(
                    HttpRequest::new("GET", &dl_url)
                        .header("User-Agent", http::BROWSER_UA)
                        .header("Accept", "*/*")
                        .header("Referer", "https://yun.123pan.com/"),
                    cancel,
                )
                .await?;
            }
            if resp.status == 403 && referer.is_some() {
                resp = http::send(
                    HttpRequest::new("GET", &dl_url)
                        .header("User-Agent", http::BROWSER_UA)
                        .header("Accept", "*/*"),
                    cancel,
                )
                .await?;
            }
        }

        if resp.status >= 400 {
            return Err(http::download_http_error(
                "123 云盘",
                resp.status,
                &resp.body,
                "请检查账号登录状态、直链流量或开放平台授权",
            ));
        }
        Ok(resp.body)
    }

    async fn fetch_download_target(
        &mut self,
        entry: &File123,
        cancel: &CancelToken,
    ) -> Result<(String, Option<String>)> {
        if self.is_open {
            let v = self
                .open_api(
                    "GET",
                    &format!("{OPEN_API}/api/v1/file/download_info?fileId={}", entry.id),
                    None,
                    cancel,
                )
                .await?;
            let url = v
                .pointer("/data/downloadUrl")
                .and_then(|s| s.as_str())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("无法获取 123 开放平台下载链接"))?
                .to_string();
            Ok((url, None))
        } else {
            let v = self
                .web_api_read(
                    "POST",
                    &format!("{WEB_MAIN_API}/file/download_info"),
                    Some(&serde_json::json!({
                        "driveId": 0,
                        "etag": entry.etag,
                        "fileId": entry.id,
                        "fileName": entry.name,
                        "s3keyFlag": entry.s3_key_flag,
                        "size": entry.size,
                        "type": entry.file_type
                    })),
                    cancel,
                )
                .await?;
            let raw = v
                .pointer("/data/DownloadUrl")
                .and_then(|s| s.as_str())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("无法获取 123 云盘下载链接"))?;
            let (resolved, referer) = resolve_123_download_url(raw, cancel).await?;
            Ok((resolved, Some(referer)))
        }
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(path, None, cancel).await?;
        if self.is_open {
            self.open_api(
                "POST",
                &format!("{OPEN_API}/api/v1/file/trash"),
                Some(&serde_json::json!({ "fileIDs": [entry.id] })),
                cancel,
            )
            .await?;
        } else {
            self.web_api(
                "POST",
                &format!("{WEB_MAIN_API}/file/trash"),
                Some(&serde_json::json!({
                    "driveId": 0,
                    "fileTrashInfoList": [{ "FileId": entry.id }],
                    "operation": true
                })),
                cancel,
            )
            .await?;
        }
        Ok(())
    }

    pub async fn rename(&mut self, path: &str, new_name: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(path, None, cancel).await?;
        if self.is_open {
            self.open_api(
                "PUT",
                &format!("{OPEN_API}/api/v1/file/name"),
                Some(&serde_json::json!({
                    "fileId": entry.id,
                    "fileName": new_name
                })),
                cancel,
            )
            .await?;
        } else {
            self.web_api(
                "POST",
                &format!("{WEB_MAIN_API}/file/rename"),
                Some(&serde_json::json!({
                    "driveId": 0,
                    "fileId": entry.id,
                    "fileName": new_name
                })),
                cancel,
            )
            .await?;
        }
        Ok(())
    }

    pub async fn move_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(src, None, cancel).await?;
        let to_id = self.ensure_dir_id(dest_dir, cancel).await?;
        if self.is_open {
            self.open_api(
                "POST",
                &format!("{OPEN_API}/api/v1/file/move"),
                Some(&serde_json::json!({
                    "fileIDs": [entry.id],
                    "toParentFileID": to_id
                })),
                cancel,
            )
            .await?;
        } else {
            self.web_api(
                "POST",
                &format!("{WEB_MAIN_API}/file/mod_pid"),
                Some(&serde_json::json!({
                    "fileIdList": [{ "FileId": entry.id }],
                    "parentFileId": to_id
                })),
                cancel,
            )
            .await?;
        }
        Ok(())
    }

    pub async fn direct_link(&mut self, path: &str, cancel: &CancelToken) -> Result<DirectLink> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        let (dl_url, referer) = self.fetch_download_target(&entry, cancel).await?;
        let mut headers = BTreeMap::new();
        headers.insert("User-Agent".to_string(), http::BROWSER_UA.to_string());
        if let Some(r) = referer {
            headers.insert("Referer".to_string(), r);
        }
        Ok(DirectLink {
            url: dl_url,
            headers,
            expires_in: 3600,
            browser_direct: self.is_open,
        })
    }

    pub async fn about(&mut self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let v = if self.is_open {
            match self
                .open_api("GET", &format!("{OPEN_API}/api/v1/user/info"), None, cancel)
                .await
            {
                Ok(v) => v,
                Err(_) => return Ok(None),
            }
        } else {
            match self
                .web_api("GET", &format!("{WEB_MAIN_API}/user/info"), None, cancel)
                .await
            {
                Ok(v) => v,
                Err(_) => return Ok(None),
            }
        };
        let used = v
            .pointer("/data/spaceUsed")
            .or_else(|| v.pointer("/data/SpaceUsed"))
            .and_then(|x| x.as_i64())
            .unwrap_or(0);
        let total = v
            .pointer("/data/spacePermanent")
            .or_else(|| v.pointer("/data/SpacePermanent"))
            .and_then(|x| x.as_i64())
            .unwrap_or(0);
        if total > 0 {
            Ok(Some(QuotaInfo {
                used,
                total,
                free: (total - used).max(0),
            }))
        } else {
            Ok(None)
        }
    }
}

fn derive_123_referer(raw: &str) -> String {
    if let Ok(parsed) = Url::parse(raw) {
        if let Some(host) = parsed.host_str() {
            return format!("{}://{host}/", parsed.scheme());
        }
    }
    "https://yun.123pan.com/".to_string()
}

fn decode_123_params_target(raw: &str) -> String {
    if let Ok(parsed) = Url::parse(raw) {
        if let Some((_, params_b64)) = parsed.query_pairs().find(|(k, _)| k == "params") {
            if let Ok(decoded) = STANDARD.decode(params_b64.as_bytes()) {
                if let Ok(s) = String::from_utf8(decoded) {
                    if s.starts_with("http://") || s.starts_with("https://") {
                        return s;
                    }
                }
            }
        }
    }
    raw.to_string()
}

async fn resolve_123_download_url(raw: &str, cancel: &CancelToken) -> Result<(String, String)> {
    let referer = derive_123_referer(raw);
    let target = decode_123_params_target(raw);
    let mut req = HttpRequest::new("GET", &target)
        .header("User-Agent", http::BROWSER_UA)
        .header("Referer", "https://yun.123pan.com/")
        .header("Accept", "*/*");
    req.follow_redirects = false;
    let resp = http::send(req, cancel).await?;
    if matches!(resp.status, 301 | 302 | 303 | 307 | 308) {
        if let Some(loc) = resp.header("location") {
            return Ok((loc.to_string(), referer));
        }
    }
    if resp.status < 300 {
        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&resp.body) {
            if let Some(u) = v.pointer("/data/redirect_url").and_then(|s| s.as_str()) {
                if !u.is_empty() {
                    return Ok((u.to_string(), referer));
                }
            }
        }
    }
    Ok((target, referer))
}

/* ---------- 123 Cloud CRC32 URL Signature (ported from OpenList drivers/123/util.go) ---------- */

fn crc32_ieee(bytes: &[u8]) -> u32 {
    let mut crc: u32 = 0xFFFF_FFFF;
    for &b in bytes {
        crc ^= b as u32;
        for _ in 0..8 {
            if crc & 1 != 0 {
                crc = (crc >> 1) ^ 0xEDB8_8320;
            } else {
                crc >>= 1;
            }
        }
    }
    !crc
}

fn sign_123_url(raw_url: &str) -> Result<String> {
    const TABLE: &[u8] = b"adefghlmyijnopkqrstubcvwsz";
    let mut u = Url::parse(raw_url).map_err(|_| EngineError::internal("bad 123 url"))?;
    let path = u.path().to_string();

    // CST (UTC+8) timestamp components
    let ts = now_unix_secs();
    let cst_ms = ((ts + 8 * 3600) as f64) * 1000.0;
    let d = js_sys::Date::new(&wasm_bindgen::JsValue::from_f64(cst_ms));
    let now_str = format!(
        "{:04}{:02}{:02}{:02}{:02}",
        d.get_utc_full_year(),
        d.get_utc_month() + 1,
        d.get_utc_date(),
        d.get_utc_hours(),
        d.get_utc_minutes()
    );
    let mapped: Vec<u8> = now_str
        .bytes()
        .map(|b| TABLE[(b.saturating_sub(b'0') as usize) % TABLE.len()])
        .collect();
    let time_sign = crc32_ieee(&mapped).to_string();
    let rnd_num = u32::from_be_bytes(random_bytes(4)?.try_into().unwrap()) % 10_000_000;
    let data = format!("{ts}|{rnd_num}|{path}|web|3|{time_sign}");
    let data_sign = crc32_ieee(data.as_bytes());
    let val = format!("{ts}-{rnd_num}-{data_sign}");
    u.query_pairs_mut().append_pair(&time_sign, &val);
    Ok(u.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn derive_123_referer_uses_origin_host_with_fallback() {
        assert_eq!(
            derive_123_referer("https://download-cdn.123pan.cn/dl?params=abc"),
            "https://download-cdn.123pan.cn/"
        );
        assert_eq!(derive_123_referer("not a url"), "https://yun.123pan.com/");
    }

    #[test]
    fn decode_123_params_target_unwraps_base64_url() {
        let inner = "https://d1.123pan.cn/file/book.pdf?auth=1";
        let raw = format!(
            "https://download-cdn.123pan.cn/dl?params={}",
            url_encode_path_segment(&STANDARD.encode(inner.as_bytes()))
        );
        assert_eq!(decode_123_params_target(&raw), inner);
    }
}
