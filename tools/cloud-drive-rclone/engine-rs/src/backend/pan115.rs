use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{
    base_name, hex_encode, join_path, now_unix_secs, parent_path, random_bytes, unix_secs_to_iso,
    url_encode_path_segment,
};
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;
use sha1::{Digest as _, Sha1};
use sha2::Sha256;
use std::collections::BTreeMap;

use super::{DirectLink, Item, QuotaInfo};

const OPEN_BASE: &str = "https://proapi.115.com";
const PASSPORT_BASE: &str = "https://passportapi.115.com";
const QR_BASE: &str = "https://qrcodeapi.115.com";
const WEB_BASE: &str = "https://webapi.115.com";
const UA_115_BROWSER: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36 115Browser/36.0.1";
const UA_115_OPEN: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";
const REFERER_115: &str = "https://115.com/";

/* ---------- 115 QR Login Helpers (Open PKCE + Native Web QR) ---------- */

pub struct Qr115Session {
    pub is_open: bool,
    pub uid: String,
    pub time: String,
    pub sign: String,
    pub verifier: String,
    pub qr_url: String,
}

pub async fn start_qr_115(client_id: &str, cancel: &CancelToken) -> Result<Qr115Session> {
    if !client_id.trim().is_empty() {
        // 115 Open Platform PKCE Device Code flow (no client_secret needed!)
        let verifier = URL_SAFE_NO_PAD.encode(random_bytes(48)?);
        let challenge = STANDARD.encode(Sha256::digest(verifier.as_bytes()));
        let form = form_encode(&[
            ("client_id", client_id.trim()),
            ("code_challenge", &challenge),
            ("code_challenge_method", "sha256"),
        ]);
        let resp = http::send(
            HttpRequest::new("POST", &format!("{PASSPORT_BASE}/open/authDeviceCode"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("User-Agent", UA_115_OPEN)
                .body(form.as_bytes()),
            cancel,
        )
        .await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("115 开放平台二维码接口返回异常"))?;
        let uid = v
            .pointer("/data/uid")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("请检查 AppID");
                EngineError::public(format!("获取 115 开放平台二维码失败：{msg}"))
            })?
            .to_string();
        let time = v
            .pointer("/data/time")
            .map(|x| x.as_i64().map(|n| n.to_string()).unwrap_or_else(|| x.as_str().unwrap_or("").to_string()))
            .unwrap_or_default();
        let sign = v
            .pointer("/data/sign")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .to_string();
        let qr_url = v
            .pointer("/data/qrcode")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .to_string();
        return Ok(Qr115Session {
            is_open: true,
            uid,
            time,
            sign,
            verifier,
            qr_url,
        });
    }

    // Native 115 QR login (zero AppID required!)
    let resp = http::send(
        HttpRequest::new("GET", &format!("{QR_BASE}/api/1.0/web/1.0/token"))
            .header("User-Agent", UA_115_BROWSER),
        cancel,
    )
    .await?;
    let v: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| EngineError::public("获取 115 扫码登录令牌失败"))?;
    let uid = v
        .pointer("/data/uid")
        .and_then(|s| s.as_str())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::public("115 扫码令牌返回缺少 uid"))?
        .to_string();
    let time = v
        .pointer("/data/time")
        .map(|x| x.as_i64().map(|n| n.to_string()).unwrap_or_else(|| x.as_str().unwrap_or("").to_string()))
        .unwrap_or_default();
    let sign = v
        .pointer("/data/sign")
        .and_then(|s| s.as_str())
        .unwrap_or("")
        .to_string();
    let qr_url = v
        .pointer("/data/qrcode")
        .and_then(|s| s.as_str())
        .unwrap_or("")
        .to_string();
    Ok(Qr115Session {
        is_open: false,
        uid,
        time,
        sign,
        verifier: String::new(),
        qr_url,
    })
}

pub enum Poll115Result {
    Waiting,
    Scanned,
    Expired,
    OpenToken { access_token: String, refresh_token: String },
    Cookie(String),
}

pub async fn poll_qr_115(sess: &Qr115Session, cancel: &CancelToken) -> Result<Poll115Result> {
    let url = format!(
        "{QR_BASE}/get/status/?uid={}&time={}&sign={}&_={}",
        url_encode_path_segment(&sess.uid),
        url_encode_path_segment(&sess.time),
        url_encode_path_segment(&sess.sign),
        now_unix_secs()
    );
    let ua = if sess.is_open { UA_115_OPEN } else { UA_115_BROWSER };
    let resp = http::send(HttpRequest::new("GET", &url).header("User-Agent", ua), cancel).await?;
    let v: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| EngineError::public("查询 115 扫码状态失败"))?;
    let status = v.pointer("/data/status").and_then(|x| x.as_i64()).unwrap_or(0);
    match status {
        0 => Ok(Poll115Result::Waiting),
        1 => Ok(Poll115Result::Scanned),
        -1 | -2 => Ok(Poll115Result::Expired),
        2 => {
            if sess.is_open {
                let form = form_encode(&[("uid", &sess.uid), ("code_verifier", &sess.verifier)]);
                let tr = http::send(
                    HttpRequest::new("POST", &format!("{PASSPORT_BASE}/open/deviceCodeToToken"))
                        .header("Content-Type", "application/x-www-form-urlencoded")
                        .header("User-Agent", UA_115_OPEN)
                        .body(form.as_bytes()),
                    cancel,
                )
                .await?;
                let tv: serde_json::Value = serde_json::from_slice(&tr.body)
                    .map_err(|_| EngineError::public("115 换取令牌返回异常"))?;
                let at = tv
                    .pointer("/data/access_token")
                    .and_then(|s| s.as_str())
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| EngineError::public("115 未返回 access_token"))?
                    .to_string();
                let rt = tv
                    .pointer("/data/refresh_token")
                    .and_then(|s| s.as_str())
                    .filter(|s| !s.is_empty())
                    .ok_or_else(|| EngineError::public("115 未返回 refresh_token"))?
                    .to_string();
                Ok(Poll115Result::OpenToken {
                    access_token: at,
                    refresh_token: rt,
                })
            } else {
                let form = form_encode(&[("account", &sess.uid), ("app", "web")]);
                let lr = http::send(
                    HttpRequest::new("POST", &format!("{PASSPORT_BASE}/app/1.0/web/1.0/login/qrcode"))
                        .header("Content-Type", "application/x-www-form-urlencoded")
                        .header("User-Agent", UA_115_BROWSER)
                        .body(form.as_bytes()),
                    cancel,
                )
                .await?;
                let lv: serde_json::Value = serde_json::from_slice(&lr.body)
                    .map_err(|_| EngineError::public("115 扫码登录响应异常"))?;
                let Some(cookie_obj) = lv.pointer("/data/cookie").and_then(|c| c.as_object()) else {
                    return Err(EngineError::public("115 扫码未返回会话 Cookie"));
                };
                let parts: Vec<String> = cookie_obj
                    .iter()
                    .filter_map(|(k, val)| {
                        val.as_str()
                            .map(|s| format!("{k}={s}"))
                            .or_else(|| val.as_i64().map(|n| format!("{k}={n}")))
                    })
                    .collect();
                if parts.is_empty() {
                    return Err(EngineError::public("115 会话 Cookie 为空"));
                }
                Ok(Poll115Result::Cookie(parts.join("; ")))
            }
        }
        _ => Ok(Poll115Result::Waiting),
    }
}

/* ---------- 115 Dual-Mode Backend (Open API + Native Cookie Web API) ---------- */

pub struct Pan115Backend {
    remote_name: String,
    is_open: bool,
    access_token: String,
    refresh_token: String,
    cookie: String,
    root_cid: String,
    root_prefix: String,
    pub updated_fields: BTreeMap<String, String>,
}

struct Entry115 {
    fid: String,
    name: String,
    is_dir: bool,
    size: i64,
    pick_code: String,
    mtime: i64,
}

impl Pan115Backend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let access_token = values.get("access_token").cloned().unwrap_or_default();
        let refresh_token = values.get("refresh_token").cloned().unwrap_or_default();
        let cookie = values.get("cookie").cloned().unwrap_or_default();
        let is_open = !access_token.is_empty() || !refresh_token.is_empty();
        if !is_open && cookie.is_empty() {
            return Err(EngineError::public("115 网盘缺少令牌或会话 Cookie，请扫码登录或填写凭据"));
        }
        let root_cid = values
            .get("root_folder_id")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or("0")
            .to_string();
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();

        let mut backend = Self {
            remote_name,
            is_open,
            access_token,
            refresh_token,
            cookie,
            root_cid,
            root_prefix,
            updated_fields: BTreeMap::new(),
        };
        if backend.is_open && backend.access_token.is_empty() {
            backend.refresh_open_token(cancel).await?;
        }
        Ok(backend)
    }

    async fn refresh_open_token(&mut self, cancel: &CancelToken) -> Result<()> {
        if self.refresh_token.is_empty() {
            return Err(EngineError::public("115 开放平台令牌已过期且缺少 refresh_token，请重新授权"));
        }
        let form = form_encode(&[("refresh_token", &self.refresh_token)]);
        let resp = http::send(
            HttpRequest::new("POST", &format!("{PASSPORT_BASE}/open/refreshToken"))
                .header("Content-Type", "application/x-www-form-urlencoded")
                .header("User-Agent", UA_115_OPEN)
                .body(form.as_bytes()),
            cancel,
        )
        .await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("115 刷新令牌响应异常"))?;
        let at = v
            .pointer("/data/access_token")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("请重新授权");
                EngineError::public(format!("115 刷新令牌失败：{msg}"))
            })?
            .to_string();
        let rt = v
            .pointer("/data/refresh_token")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.refresh_token)
            .to_string();
        self.access_token = at.clone();
        self.refresh_token = rt.clone();
        // 115 refresh tokens are single-use rotated: MUST persist immediately!
        self.updated_fields.insert("access_token".to_string(), at);
        self.updated_fields.insert("refresh_token".to_string(), rt);
        Ok(())
    }

    async fn open_request_with_ua_and_headers(
        &mut self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        user_agent: &str,
        cancel: &CancelToken,
    ) -> Result<(serde_json::Value, Vec<(String, String)>)> {
        for attempt in 0..2 {
            let mut req = HttpRequest::new(method, url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("User-Agent", user_agent);
            if let Some(b) = form_body {
                req = req
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .body(b.as_bytes());
            }
            let resp = http::send(req, cancel).await?;
            let v: serde_json::Value = serde_json::from_slice(&resp.body)
                .map_err(|_| EngineError::internal("115 open api bad json"))?;
            let code = v.get("code").and_then(|c| c.as_i64()).unwrap_or(0);
            if resp.status == 401 || matches!(code, 40140116 | 40140119 | 40140120 | 40140121 | 40140125) {
                if attempt == 0 {
                    self.refresh_open_token(cancel).await?;
                    continue;
                }
                return Err(EngineError::internal("401 115 token expired"));
            }
            let state_ok = v.get("state").and_then(|s| s.as_bool()).unwrap_or(code == 0);
            if !state_ok && code != 0 {
                let msg = v.get("message").and_then(|s| s.as_str()).unwrap_or("操作失败");
                return Err(EngineError::public(format!("115 网盘：{msg} (code={code})")));
            }
            return Ok((v, resp.headers));
        }
        Err(EngineError::internal("401 115 auth failed"))
    }

    async fn open_request_with_headers(
        &mut self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<(serde_json::Value, Vec<(String, String)>)> {
        self.open_request_with_ua_and_headers(method, url, form_body, UA_115_OPEN, cancel)
            .await
    }

    async fn open_request(
        &mut self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let (v, _) = self
            .open_request_with_headers(method, url, form_body, cancel)
            .await?;
        Ok(v)
    }

    async fn web_request_with_headers(
        &self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<(serde_json::Value, Vec<(String, String)>)> {
        let mut req = HttpRequest::new(method, url)
            .header("Cookie", self.cookie.clone())
            .header("User-Agent", UA_115_BROWSER)
            .header("Referer", REFERER_115);
        if let Some(b) = form_body {
            req = req
                .header("Content-Type", "application/x-www-form-urlencoded")
                .body(b.as_bytes());
        }
        let resp = http::send(req, cancel).await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("115 接口返回异常，请检查登录状态"))?;
        let err_no = v
            .get("errno")
            .or_else(|| v.get("errNo"))
            .and_then(|x| x.as_i64())
            .unwrap_or(0);
        if err_no == 99 || err_no == 990001 {
            return Err(EngineError::internal("401 115 cookie expired"));
        }
        Ok((v, resp.headers))
    }

    async fn web_request(
        &self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let (v, _) = self
            .web_request_with_headers(method, url, form_body, cancel)
            .await?;
        Ok(v)
    }

    async fn list_page(
        &mut self,
        cid: &str,
        offset: i64,
        limit: i64,
        cancel: &CancelToken,
    ) -> Result<(Vec<Entry115>, i64)> {
        let mut page_items = Vec::new();
        if self.is_open {
            let url = format!(
                "{OPEN_BASE}/open/ufile/files?cid={}&limit={limit}&offset={offset}&show_dir=1&cur=1",
                url_encode_path_segment(cid)
            );
            let v = self.open_request("GET", &url, None, cancel).await?;
            let arr = v.get("data").and_then(|d| d.as_array()).cloned().unwrap_or_default();
            let count = arr.len() as i64;
            for item in arr {
                let fc = item.get("fc").and_then(|x| x.as_str()).unwrap_or("1");
                let is_dir = fc == "0";
                let name = item.get("fn").and_then(|x| x.as_str()).unwrap_or("").to_string();
                if name.is_empty() {
                    continue;
                }
                page_items.push(Entry115 {
                    fid: item.get("fid").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    name,
                    is_dir,
                    size: if is_dir { -1 } else { item.get("fs").and_then(|x| x.as_i64()).unwrap_or(0) },
                    pick_code: item.get("pc").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    mtime: item.get("upt").and_then(|x| x.as_i64()).unwrap_or(0),
                });
            }
            Ok((page_items, count))
        } else {
            let query = format!(
                "aid=1&cid={}&o=file_name&asc=1&offset={offset}&show_dir=1&limit={limit}&snap=0&natsort=1&format=json",
                url_encode_path_segment(cid)
            );
            let url = format!("{WEB_BASE}/files?{query}");
            let mut v = self.web_request("GET", &url, None, cancel).await?;
            let err_no = v
                .get("errNo")
                .or_else(|| v.get("errno"))
                .and_then(|x| x.as_i64())
                .unwrap_or(0);
            if err_no == 20130827 {
                let alt_url = format!("https://aps.115.com/natsort/files.php?{query}");
                v = self.web_request("GET", &alt_url, None, cancel).await?;
            }
            let arr = v.get("data").and_then(|d| d.as_array()).cloned().unwrap_or_default();
            let count = arr.len() as i64;
            for item in arr {
                let name = item.get("n").and_then(|x| x.as_str()).unwrap_or("").to_string();
                if name.is_empty() {
                    continue;
                }
                let fid_opt = item.get("fid").and_then(|x| x.as_str()).filter(|s| !s.is_empty());
                let is_dir = fid_opt.is_none();
                let id = fid_opt
                    .or_else(|| item.get("cid").and_then(|x| x.as_str()))
                    .unwrap_or("")
                    .to_string();
                page_items.push(Entry115 {
                    fid: id,
                    name,
                    is_dir,
                    size: if is_dir { -1 } else { item.get("s").and_then(|x| x.as_i64()).unwrap_or(0) },
                    pick_code: item.get("pc").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                    mtime: item
                        .get("te")
                        .and_then(|x| x.as_str().and_then(|s| s.parse().ok()).or_else(|| x.as_i64()))
                        .unwrap_or(0),
                });
            }
            Ok((page_items, count))
        }
    }

    async fn list_by_cid(&mut self, cid: &str, cancel: &CancelToken) -> Result<Vec<Entry115>> {
        let mut out = Vec::new();
        let mut offset = 0i64;
        let limit = if self.is_open { 200i64 } else { 1000i64 };
        for _page in 0..20 {
            let (page_items, count) = self.list_page(cid, offset, limit, cancel).await?;
            out.extend(page_items);
            if count < limit {
                break;
            }
            offset += limit;
        }
        Ok(out)
    }

    async fn find_child_in_cid(
        &mut self,
        cid: &str,
        name: &str,
        want_dir: Option<bool>,
        cancel: &CancelToken,
    ) -> Result<Option<Entry115>> {
        let mut offset = 0i64;
        let limit = if self.is_open { 200i64 } else { 1000i64 };
        for _page in 0..20 {
            let (page_items, count) = self.list_page(cid, offset, limit, cancel).await?;
            if let Some(found) = page_items.into_iter().find(|e| {
                e.name == name && want_dir.map(|wd| e.is_dir == wd).unwrap_or(true)
            }) {
                return Ok(Some(found));
            }
            if count < limit {
                break;
            }
            offset += limit;
        }
        Ok(None)
    }

    async fn resolve_entry(&mut self, rel: &str, want_dir: Option<bool>, cancel: &CancelToken) -> Result<Entry115> {
        let full = join_path(&self.root_prefix, rel);
        if full.is_empty() {
            return Ok(Entry115 {
                fid: self.root_cid.clone(),
                name: String::new(),
                is_dir: true,
                size: -1,
                pick_code: String::new(),
                mtime: 0,
            });
        }
        let parts: Vec<&str> = full.split('/').filter(|s| !s.is_empty()).collect();
        let mut cur_cid = self.root_cid.clone();
        for (i, part) in parts.iter().enumerate() {
            let is_last = i + 1 == parts.len();
            let dir_filter = if !is_last { Some(true) } else { want_dir };
            let Some(entry) = self.find_child_in_cid(&cur_cid, part, dir_filter, cancel).await? else {
                return Err(EngineError::NotFound);
            };
            if is_last {
                return Ok(entry);
            }
            cur_cid = entry.fid;
        }
        Err(EngineError::NotFound)
    }

    async fn ensure_dir_cid(&mut self, rel: &str, cancel: &CancelToken) -> Result<String> {
        let full = join_path(&self.root_prefix, rel);
        let mut cur_cid = self.root_cid.clone();
        for part in full.split('/').filter(|s| !s.is_empty()) {
            if let Some(dir) = self.find_child_in_cid(&cur_cid, part, Some(true), cancel).await? {
                cur_cid = dir.fid;
                continue;
            }
            if self.is_open {
                let form = form_encode(&[("pid", &cur_cid), ("file_name", part)]);
                let v = self
                    .open_request("POST", &format!("{OPEN_BASE}/open/folder/add"), Some(&form), cancel)
                    .await?;
                cur_cid = v
                    .pointer("/data/file_id")
                    .and_then(|s| s.as_str().map(|x| x.to_string()).or_else(|| s.as_i64().map(|n| n.to_string())))
                    .ok_or_else(|| EngineError::internal("115 mkdir missing file_id"))?;
            } else {
                let form = form_encode(&[("pid", &cur_cid), ("cname", part)]);
                let v = self
                    .web_request("POST", &format!("{WEB_BASE}/files/add"), Some(&form), cancel)
                    .await?;
                cur_cid = v
                    .get("cid")
                    .and_then(|s| s.as_str().map(|x| x.to_string()).or_else(|| s.as_i64().map(|n| n.to_string())))
                    .ok_or_else(|| EngineError::public("115 新建文件夹失败"))?;
            }
        }
        Ok(cur_cid)
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let dir = self.resolve_entry(folder, Some(true), cancel).await?;
        let entries = self.list_by_cid(&dir.fid, cancel).await?;
        Ok(entries
            .into_iter()
            .map(|e| Item {
                path: join_path(folder, &e.name),
                name: e.name,
                remote: self.remote_name.clone(),
                size: e.size,
                dir: e.is_dir,
                time: unix_secs_to_iso(e.mtime),
            })
            .collect())
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        self.ensure_dir_cid(folder, cancel).await?;
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        if !self.is_open {
            return Err(EngineError::public(
                "115 原生 Cookie 模式暂支持浏览/下载/建目录/删除；如需上传文件请使用 115 开放平台模式",
            ));
        }
        let parent_dir = parent_path(path);
        let fname = base_name(path);
        let pid = self.ensure_dir_cid(parent_dir, cancel).await?;
        let existing = self.list_by_cid(&pid, cancel).await?;
        if existing.iter().any(|e| e.name == fname) {
            return Err(EngineError::public("目标文件已存在"));
        }

        // Compute SHA1 & pre-SHA1 (first 128 KiB) for 115 Open upload init
        let total = source.len();
        source.reset();
        let mut full_sha1 = Sha1::new();
        let mut pre_sha1 = Sha1::new();
        let mut pre_rem = 128 * 1024usize;
        let mut all_bytes = Vec::new();
        loop {
            let chunk = source.read_chunk(256 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            full_sha1.update(&chunk);
            if pre_rem > 0 {
                let take = pre_rem.min(chunk.len());
                pre_sha1.update(&chunk[..take]);
                pre_rem -= take;
            }
            all_bytes.extend_from_slice(&chunk);
        }
        let sha1_hex = hex_encode(&full_sha1.finalize()).to_uppercase();
        let pre_hex = hex_encode(&pre_sha1.finalize()).to_uppercase();

        let target = format!("U_1_{pid}");
        let init_form = form_encode(&[
            ("file_name", fname),
            ("file_size", &total.to_string()),
            ("target", &target),
            ("fileid", &sha1_hex),
            ("preid", &pre_hex),
        ]);
        let init_v = self
            .open_request("POST", &format!("{OPEN_BASE}/open/upload/init"), Some(&init_form), cancel)
            .await?;
        let status = init_v.pointer("/data/status").and_then(|x| x.as_i64()).unwrap_or(0);
        if status == 2 {
            return Ok(()); // Rapid upload hit!
        }

        // OSS upload with STS token from /open/upload/get_token
        let bucket = init_v
            .pointer("/data/bucket")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("115 上传初始化未返回存储桶"))?
            .to_string();
        let object = init_v
            .pointer("/data/object")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("115 上传初始化未返回对象键"))?
            .to_string();
        let callback_b64 = init_v
            .pointer("/data/callback/callback")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .to_string();
        let callback_var_b64 = init_v
            .pointer("/data/callback/callback_var")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .to_string();

        let tok_v = self
            .open_request("GET", &format!("{OPEN_BASE}/open/upload/get_token"), None, cancel)
            .await?;
        let tok_data = tok_v
            .get("data")
            .and_then(|d| d.as_array().and_then(|a| a.first()).or(Some(d)))
            .ok_or_else(|| EngineError::public("无法获取 115 OSS 上传凭据"))?;
        let endpoint = tok_data
            .get("endpoint")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("115 OSS 凭据缺少 endpoint"))?;
        let ak = tok_data.get("AccessKeyId").and_then(|s| s.as_str()).unwrap_or("");
        let sk = tok_data.get("AccessKeySecret").and_then(|s| s.as_str()).unwrap_or("");
        let sts = tok_data.get("SecurityToken").and_then(|s| s.as_str()).unwrap_or("");

        // OSS V1 signature PUT
        let host = endpoint
            .trim_start_matches("https://")
            .trim_start_matches("http://")
            .trim_end_matches('/');
        let scheme = if endpoint.starts_with("http://") { "http" } else { "https" };
        let put_url = format!("{scheme}://{bucket}.{host}/{object}");
        let date_str = js_sys::Date::new_0()
            .to_utc_string()
            .as_string()
            .unwrap_or_default();
        let mut oss_headers = vec![
            ("x-oss-security-token".to_string(), sts.to_string()),
        ];
        if !callback_b64.is_empty() {
            oss_headers.push(("x-oss-callback".to_string(), STANDARD.encode(callback_b64.as_bytes())));
        }
        if !callback_var_b64.is_empty() {
            oss_headers.push(("x-oss-callback-var".to_string(), STANDARD.encode(callback_var_b64.as_bytes())));
        }
        oss_headers.sort_by(|a, b| a.0.cmp(&b.0));
        let canon_oss: String = oss_headers.iter().map(|(k, v)| format!("{k}:{v}\n")).collect();
        let string_to_sign = format!(
            "PUT\n\napplication/octet-stream\n{date_str}\n{canon_oss}/{bucket}/{object}"
        );
        use hmac::{Hmac, Mac};
        type HmacSha1 = Hmac<Sha1>;
        let mut mac = <HmacSha1 as Mac>::new_from_slice(sk.as_bytes()).unwrap();
        mac.update(string_to_sign.as_bytes());
        let sig = STANDARD.encode(mac.finalize().into_bytes());

        let mut req = HttpRequest::new("PUT", &put_url)
            .header("Date", date_str)
            .header("Content-Type", "application/octet-stream")
            .header("Authorization", format!("OSS {ak}:{sig}"))
            .body(&all_bytes);
        for (k, v) in oss_headers {
            req = req.header(k, v);
        }
        let put_resp = http::send(req, cancel).await?;
        if put_resp.status >= 400 {
            return Err(EngineError::public(format!("115 OSS 上传失败 (HTTP {})", put_resp.status)));
        }
        Ok(())
    }

    async fn fetch_open_download(
        &mut self,
        entry: &Entry115,
        user_agent: &str,
        cancel: &CancelToken,
    ) -> Result<DownloadTarget> {
        let form = form_encode(&[("pick_code", &entry.pick_code)]);
        let (v, resp_headers) = self
            .open_request_with_ua_and_headers(
                "POST",
                &format!("{OPEN_BASE}/open/ufile/downurl"),
                Some(&form),
                user_agent,
                cancel,
            )
            .await?;
        let data = v
            .get("data")
            .ok_or_else(|| EngineError::public("无法获取 115 下载链接"))?;
        let url = extract_download_map_url(data, &entry.fid)
            .ok_or_else(|| EngineError::public("115 开放平台未返回有效下载地址"))?;
        let set_cookies = http::extract_set_cookies(&resp_headers);
        let cookie = if set_cookies.is_empty() {
            None
        } else {
            Some(http::merge_cookie_header("", &set_cookies))
        };
        Ok(DownloadTarget {
            url,
            user_agent: user_agent.to_string(),
            cookie,
            referer: None,
        })
    }

    async fn fetch_cookie_download_chrome(
        &self,
        entry: &Entry115,
        cancel: &CancelToken,
    ) -> Result<Option<DownloadTarget>> {
        let key = m115::generate_key()?;
        let payload = serde_json::json!({ "pickcode": entry.pick_code }).to_string();
        let encoded = m115::encode(payload.as_bytes(), &key)?;
        let form = form_encode(&[("data", &encoded)]);
        let url = format!("{OPEN_BASE}/app/chrome/downurl?t={}", now_unix_secs());
        let (v, resp_headers) = self
            .web_request_with_headers("POST", &url, Some(&form), cancel)
            .await?;
        let state_ok = v.get("state").and_then(|s| s.as_bool()).unwrap_or(false);
        let Some(enc_data) = v
            .get("data")
            .and_then(|d| d.as_str())
            .filter(|s| !s.is_empty())
        else {
            if !state_ok {
                return Ok(None);
            }
            return Ok(None);
        };
        let decoded = match m115::decode(enc_data, &key) {
            Ok(bytes) => bytes,
            Err(_) => return Ok(None),
        };
        let Ok(map_val) = serde_json::from_slice::<serde_json::Value>(&decoded) else {
            return Ok(None);
        };
        let Some(dl_url) = extract_download_map_url(&map_val, &entry.fid) else {
            return Ok(None);
        };
        let merged_cookie =
            http::merge_cookie_header(&self.cookie, &http::extract_set_cookies(&resp_headers));
        Ok(Some(DownloadTarget {
            url: dl_url,
            user_agent: UA_115_BROWSER.to_string(),
            cookie: Some(merged_cookie),
            referer: Some(REFERER_115.to_string()),
        }))
    }

    async fn fetch_cookie_download_android(
        &self,
        entry: &Entry115,
        cancel: &CancelToken,
    ) -> Result<Option<DownloadTarget>> {
        let key = m115::generate_key()?;
        let payload = serde_json::json!({ "pick_code": entry.pick_code }).to_string();
        let encoded = m115::encode(payload.as_bytes(), &key)?;
        let form = form_encode(&[("data", &encoded)]);
        let url = format!(
            "{OPEN_BASE}/android/2.0/ufile/download?t={}",
            now_unix_secs()
        );
        let (v, resp_headers) = self
            .web_request_with_headers("POST", &url, Some(&form), cancel)
            .await?;
        let Some(enc_data) = v
            .get("data")
            .and_then(|d| d.as_str())
            .filter(|s| !s.is_empty())
        else {
            return Ok(None);
        };
        let decoded = match m115::decode(enc_data, &key) {
            Ok(bytes) => bytes,
            Err(_) => return Ok(None),
        };
        let Ok(val) = serde_json::from_slice::<serde_json::Value>(&decoded) else {
            return Ok(None);
        };
        let Some(dl_url) = extract_download_map_url(&val, &entry.fid) else {
            return Ok(None);
        };
        let merged_cookie =
            http::merge_cookie_header(&self.cookie, &http::extract_set_cookies(&resp_headers));
        Ok(Some(DownloadTarget {
            url: dl_url,
            user_agent: UA_115_BROWSER.to_string(),
            cookie: Some(merged_cookie),
            referer: Some(REFERER_115.to_string()),
        }))
    }

    async fn fetch_cookie_download_web(
        &self,
        entry: &Entry115,
        cancel: &CancelToken,
    ) -> Result<Option<DownloadTarget>> {
        let url = format!(
            "{WEB_BASE}/files/download?pickcode={}",
            url_encode_path_segment(&entry.pick_code)
        );
        let (v, resp_headers) = self
            .web_request_with_headers("GET", &url, None, cancel)
            .await?;
        let Some(dl_url) = v
            .get("file_url")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
        else {
            return Ok(None);
        };
        let merged_cookie =
            http::merge_cookie_header(&self.cookie, &http::extract_set_cookies(&resp_headers));
        Ok(Some(DownloadTarget {
            url: dl_url,
            user_agent: UA_115_BROWSER.to_string(),
            cookie: Some(merged_cookie),
            referer: Some(REFERER_115.to_string()),
        }))
    }

    async fn send_download_target(
        &self,
        target: &DownloadTarget,
        cancel: &CancelToken,
    ) -> Result<http::HttpResponse> {
        let mut req = HttpRequest::new("GET", &target.url)
            .header("User-Agent", target.user_agent.clone())
            .header("Accept", "*/*");
        if let Some(ref cookie) = target.cookie {
            if !cookie.is_empty() {
                req = req.header("Cookie", cookie.clone());
            }
        }
        if let Some(ref referer) = target.referer {
            if !referer.is_empty() {
                req = req.header("Referer", referer.clone());
            }
        }
        http::send(req, cancel).await
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        if entry.pick_code.is_empty() {
            return Err(EngineError::public("115 文件缺少 pickcode，无法下载"));
        }

        if self.is_open {
            let target = self.fetch_open_download(&entry, UA_115_OPEN, cancel).await?;
            // 115 Open API CDN binds download URL strictly to User-Agent (without Cookie).
            let clean_target = DownloadTarget {
                url: target.url.clone(),
                user_agent: target.user_agent.clone(),
                cookie: None,
                referer: None,
            };
            let mut resp = self.send_download_target(&clean_target, cancel).await?;
            if resp.status == 403 && target.cookie.is_some() {
                resp = self.send_download_target(&target, cancel).await?;
            }
            if resp.status < 400 {
                return Ok(resp.body);
            }
            return Err(format_115_download_http_error(resp.status, &resp.body));
        }

        let mut last_err: Option<EngineError> = None;
        for step in 0..3 {
            let target_res = match step {
                0 => self.fetch_cookie_download_chrome(&entry, cancel).await,
                1 => self.fetch_cookie_download_android(&entry, cancel).await,
                _ => self.fetch_cookie_download_web(&entry, cancel).await,
            };
            let target = match target_res {
                Ok(Some(t)) => t,
                Ok(None) => continue,
                Err(e) if is_auth_or_cancel_error(&e) => return Err(e),
                Err(e) => {
                    last_err = Some(e);
                    continue;
                }
            };
            let resp = match self.send_download_target(&target, cancel).await {
                Ok(r) => r,
                Err(e) if is_auth_or_cancel_error(&e) => return Err(e),
                Err(e) => {
                    last_err = Some(e);
                    continue;
                }
            };
            if resp.status < 400 {
                return Ok(resp.body);
            }
            let err = format_115_download_http_error(resp.status, &resp.body);
            if matches!(resp.status, 403 | 404 | 410) {
                last_err = Some(err);
                continue;
            }
            return Err(err);
        }

        Err(last_err.unwrap_or_else(|| {
            EngineError::public("无法获取 115 下载链接，请检查登录 Cookie 是否有效或重新扫码登录")
        }))
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(path, None, cancel).await?;
        if self.is_open {
            let form = form_encode(&[("file_ids", &entry.fid)]);
            self.open_request("POST", &format!("{OPEN_BASE}/open/ufile/delete"), Some(&form), cancel)
                .await?;
        } else {
            let form = form_encode(&[("fid[0]", &entry.fid)]);
            self.web_request("POST", &format!("{WEB_BASE}/rb/delete"), Some(&form), cancel)
                .await?;
        }
        Ok(())
    }

    pub async fn rename(&mut self, path: &str, new_name: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(path, None, cancel).await?;
        if self.is_open {
            let form = form_encode(&[("file_id", &entry.fid), ("file_name", new_name)]);
            self.open_request("POST", &format!("{OPEN_BASE}/open/ufile/update"), Some(&form), cancel)
                .await?;
        } else {
            let k = format!("files_new_name[{}]", entry.fid);
            let form = form_encode(&[(k.as_str(), new_name)]);
            self.web_request("POST", &format!("{WEB_BASE}/files/batch_rename"), Some(&form), cancel)
                .await?;
        }
        Ok(())
    }

    pub async fn move_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(src, None, cancel).await?;
        let to_cid = self.ensure_dir_cid(dest_dir, cancel).await?;
        if self.is_open {
            let form = form_encode(&[("file_ids", &entry.fid), ("to_cid", &to_cid)]);
            self.open_request("POST", &format!("{OPEN_BASE}/open/ufile/move"), Some(&form), cancel)
                .await?;
        } else {
            let form = form_encode(&[("pid", &to_cid), ("fid[0]", &entry.fid)]);
            self.web_request("POST", &format!("{WEB_BASE}/files/move"), Some(&form), cancel)
                .await?;
        }
        Ok(())
    }

    pub async fn copy_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let entry = self.resolve_entry(src, None, cancel).await?;
        let to_cid = self.ensure_dir_cid(dest_dir, cancel).await?;
        if self.is_open {
            let form = form_encode(&[("file_id", &entry.fid), ("pid", &to_cid)]);
            self.open_request("POST", &format!("{OPEN_BASE}/open/ufile/copy"), Some(&form), cancel)
                .await?;
        } else {
            let form = form_encode(&[("pid", &to_cid), ("fid[0]", &entry.fid)]);
            self.web_request("POST", &format!("{WEB_BASE}/files/copy"), Some(&form), cancel)
                .await?;
        }
        Ok(())
    }

    pub async fn direct_link(
        &mut self,
        path: &str,
        client_ua: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<DirectLink> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        if entry.pick_code.is_empty() {
            return Err(EngineError::public("115 文件缺少 pickcode，无法获取直链"));
        }
        let sanitized_ua = client_ua.and_then(sanitize_header_value);
        let (target, browser_direct) = if self.is_open {
            let bound_to_browser = sanitized_ua.is_some();
            let ua = sanitized_ua.as_deref().unwrap_or(UA_115_OPEN);
            (
                self.fetch_open_download(&entry, ua, cancel).await?,
                bound_to_browser,
            )
        } else {
            let mut found = None;
            for step in 0..3 {
                let res = match step {
                    0 => self.fetch_cookie_download_chrome(&entry, cancel).await,
                    1 => self.fetch_cookie_download_android(&entry, cancel).await,
                    _ => self.fetch_cookie_download_web(&entry, cancel).await,
                };
                match res {
                    Ok(Some(t)) => {
                        found = Some(t);
                        break;
                    }
                    Ok(None) => continue,
                    Err(e) if is_auth_or_cancel_error(&e) => return Err(e),
                    Err(_) => continue,
                }
            }
            let t = found.ok_or_else(|| {
                EngineError::public("无法获取 115 下载直链，请检查登录 Cookie 或改用 115 开放平台模式")
            })?;
            (t, false)
        };
        let mut headers = BTreeMap::new();
        headers.insert("User-Agent".to_string(), target.user_agent);
        if !self.is_open {
            if let Some(cookie) = target.cookie {
                if !cookie.is_empty() {
                    headers.insert("Cookie".to_string(), cookie);
                }
            }
            if let Some(referer) = target.referer {
                if !referer.is_empty() {
                    headers.insert("Referer".to_string(), referer);
                }
            }
        }
        Ok(DirectLink {
            url: target.url,
            headers,
            expires_in: 3600,
            browser_direct,
        })
    }

    pub async fn about(&mut self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let v = if self.is_open {
            match self
                .open_request("GET", &format!("{OPEN_BASE}/open/user/info"), None, cancel)
                .await
            {
                Ok(v) => v,
                Err(_) => return Ok(None),
            }
        } else {
            match self
                .web_request("GET", &format!("{WEB_BASE}/files/index_info"), None, cancel)
                .await
            {
                Ok(v) => v,
                Err(_) => return Ok(None),
            }
        };
        let base_ptr = if self.is_open {
            "/data/rt_space_info"
        } else {
            "/data/space_info"
        };
        let total = v
            .pointer(&format!("{base_ptr}/all_total/size"))
            .and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
            .unwrap_or(0);
        let used = v
            .pointer(&format!("{base_ptr}/all_use/size"))
            .and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
            .unwrap_or(0);
        let free = v
            .pointer(&format!("{base_ptr}/all_remain/size"))
            .and_then(|x| x.as_i64().or_else(|| x.as_f64().map(|f| f as i64)))
            .unwrap_or((total - used).max(0));
        if total > 0 {
            Ok(Some(QuotaInfo { used, total, free }))
        } else {
            Ok(None)
        }
    }
}

struct DownloadTarget {
    url: String,
    user_agent: String,
    cookie: Option<String>,
    referer: Option<String>,
}

fn is_auth_or_cancel_error(err: &EngineError) -> bool {
    match err {
        EngineError::Cancelled => true,
        EngineError::Internal(raw) => raw.to_lowercase().contains("401"),
        _ => false,
    }
}

fn extract_url_field(item: &serde_json::Value) -> Option<String> {
    item.pointer("/url/url")
        .and_then(|u| u.as_str())
        .or_else(|| item.get("url").and_then(|u| u.as_str()))
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(ToString::to_string)
}

fn extract_download_map_url(val: &serde_json::Value, fid: &str) -> Option<String> {
    if let Some(direct) = extract_url_field(val) {
        return Some(direct);
    }
    let obj = val.as_object()?;
    if !fid.is_empty() {
        if let Some(hit) = obj.get(fid).and_then(extract_url_field) {
            return Some(hit);
        }
    }
    obj.values().find_map(extract_url_field)
}

fn extract_http_error_hint(body: &[u8]) -> Option<String> {
    if body.is_empty() {
        return None;
    }
    if let Ok(v) = serde_json::from_slice::<serde_json::Value>(body) {
        for key in ["message", "msg", "error"] {
            if let Some(s) = v.get(key).and_then(|x| x.as_str()).map(str::trim) {
                if !s.is_empty() {
                    return Some(s.chars().take(120).collect());
                }
            }
        }
    }
    let text = String::from_utf8_lossy(body);
    let compact: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if compact.is_empty() || compact.starts_with('<') {
        return None;
    }
    Some(compact.chars().take(120).collect())
}

fn format_115_download_http_error(status: u16, body: &[u8]) -> EngineError {
    let hint = extract_http_error_hint(body);
    if status == 403 {
        match hint {
            Some(h) => EngineError::public(format!(
                "115 下载被 CDN 拒绝 (HTTP 403: {h})，请检查 115 登录状态或重新扫码授权"
            )),
            None => EngineError::public(
                "115 下载被 CDN 拒绝 (HTTP 403)，请检查 115 登录状态、Cookie 或重新扫码授权",
            ),
        }
    } else {
        EngineError::internal(format!("115 download http {status}"))
    }
}

fn sanitize_header_value(raw: &str) -> Option<String> {
    let cleaned: String = raw
        .trim()
        .chars()
        .filter(|&c| !matches!(c, '\r' | '\n' | '\0'))
        .take(512)
        .collect();
    if cleaned.is_empty() {
        None
    } else {
        Some(cleaned)
    }
}

fn form_encode(pairs: &[(&str, &str)]) -> String {
    let mut ser = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in pairs {
        ser.append_pair(k, v);
    }
    ser.finish()
}

/// 115 Pro API (`proapi.115.com/app/chrome/downurl` & `android/2.0/ufile/download`)
/// hybrid RSA-1024 + XOR payload codec (matches `115driver/pkg/crypto/m115`).
mod m115 {
    use crate::error::{EngineError, Result};
    use crate::util::random_bytes;
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    use rsa::BigUint;

    const RSA_N_HEX: &str = concat!(
        "8686980c0f5a24c4b9d43020cd2c22703ff3f450756529058b1cf88f09b86021",
        "36477198a6e2683149659bd122c33592fdb5ad47944ad1ea4d36c6b172aad633",
        "8c3bb6ac6227502d010993ac967d1aef00f0c8e038de2e4d3bc2ec368af2e9f1",
        "0a6f1eda4f7262f136420c07c331b871bf139f74f3010e3c4fe57df3afb71683",
    );
    const RSA_E: u32 = 0x10001;
    const KEY_LEN: usize = 128;

    const XOR_KEY_SEED: [u8; 144] = [
        0xf0, 0xe5, 0x69, 0xae, 0xbf, 0xdc, 0xbf, 0x8a,
        0x1a, 0x45, 0xe8, 0xbe, 0x7d, 0xa6, 0x73, 0xb8,
        0xde, 0x8f, 0xe7, 0xc4, 0x45, 0xda, 0x86, 0xc4,
        0x9b, 0x64, 0x8b, 0x14, 0x6a, 0xb4, 0xf1, 0xaa,
        0x38, 0x01, 0x35, 0x9e, 0x26, 0x69, 0x2c, 0x86,
        0x00, 0x6b, 0x4f, 0xa5, 0x36, 0x34, 0x62, 0xa6,
        0x2a, 0x96, 0x68, 0x18, 0xf2, 0x4a, 0xfd, 0xbd,
        0x6b, 0x97, 0x8f, 0x4d, 0x8f, 0x89, 0x13, 0xb7,
        0x6c, 0x8e, 0x93, 0xed, 0x0e, 0x0d, 0x48, 0x3e,
        0xd7, 0x2f, 0x88, 0xd8, 0xfe, 0xfe, 0x7e, 0x86,
        0x50, 0x95, 0x4f, 0xd1, 0xeb, 0x83, 0x26, 0x34,
        0xdb, 0x66, 0x7b, 0x9c, 0x7e, 0x9d, 0x7a, 0x81,
        0x32, 0xea, 0xb6, 0x33, 0xde, 0x3a, 0xa9, 0x59,
        0x34, 0x66, 0x3b, 0xaa, 0xba, 0x81, 0x60, 0x48,
        0xb9, 0xd5, 0x81, 0x9c, 0xf8, 0x6c, 0x84, 0x77,
        0xff, 0x54, 0x78, 0x26, 0x5f, 0xbe, 0xe8, 0x1e,
        0x36, 0x9f, 0x34, 0x80, 0x5c, 0x45, 0x2c, 0x9b,
        0x76, 0xd5, 0x1b, 0x8f, 0xcc, 0xc3, 0xb8, 0xf5,
    ];

    const XOR_CLIENT_KEY: [u8; 12] = [
        0x78, 0x06, 0xad, 0x4c, 0x33, 0x86, 0x5d, 0x18,
        0x4c, 0x01, 0x3f, 0x46,
    ];

    pub fn generate_key() -> Result<[u8; 16]> {
        let bytes = random_bytes(16)?;
        let mut key = [0u8; 16];
        key.copy_from_slice(&bytes);
        Ok(key)
    }

    pub fn encode(input: &[u8], key: &[u8; 16]) -> Result<String> {
        let n = public_modulus();
        let e = BigUint::from(RSA_E);
        encode_with_rsa(input, key, &e, &n, KEY_LEN)
    }

    pub fn decode(input_b64: &str, key: &[u8; 16]) -> Result<Vec<u8>> {
        let n = public_modulus();
        let e = BigUint::from(RSA_E);
        decode_with_rsa(input_b64, key, &e, &n, KEY_LEN)
    }

    pub(super) fn encode_with_rsa(
        input: &[u8],
        key: &[u8; 16],
        exp: &BigUint,
        modulus: &BigUint,
        key_len: usize,
    ) -> Result<String> {
        let mut buf = Vec::with_capacity(16 + input.len());
        buf.extend_from_slice(key);
        buf.extend_from_slice(input);
        xor_transform(&mut buf[16..], &xor_derive_key(key, 4));
        buf[16..].reverse();
        xor_transform(&mut buf[16..], &XOR_CLIENT_KEY);
        let cipher = rsa_encrypt(&buf, exp, modulus, key_len)?;
        Ok(STANDARD.encode(cipher))
    }

    pub(super) fn decode_with_rsa(
        input_b64: &str,
        key: &[u8; 16],
        exp: &BigUint,
        modulus: &BigUint,
        key_len: usize,
    ) -> Result<Vec<u8>> {
        let raw = STANDARD
            .decode(input_b64.trim())
            .map_err(|_| EngineError::internal("m115 invalid base64"))?;
        let data = rsa_decrypt(&raw, exp, modulus, key_len);
        if data.len() < 16 {
            return Err(EngineError::internal("m115 decrypted payload too short"));
        }
        let mut output = data[16..].to_vec();
        xor_transform(&mut output, &xor_derive_key(&data[..16], 12));
        output.reverse();
        xor_transform(&mut output, &xor_derive_key(key, 4));
        Ok(output)
    }

    pub(super) fn xor_derive_key(seed: &[u8], size: usize) -> Vec<u8> {
        let mut key = vec![0u8; size];
        for i in 0..size {
            let mut b = seed[i].wrapping_add(XOR_KEY_SEED[size * i]);
            b ^= XOR_KEY_SEED[size * (size - i - 1)];
            key[i] = b;
        }
        key
    }

    pub(super) fn xor_transform(data: &mut [u8], key: &[u8]) {
        let data_size = data.len();
        let key_size = key.len();
        let rem = data_size % 4;
        for i in 0..rem {
            data[i] ^= key[i % key_size];
        }
        for i in rem..data_size {
            data[i] ^= key[(i - rem) % key_size];
        }
    }

    fn hex_to_bytes(hex: &str) -> Vec<u8> {
        let bytes = hex.as_bytes();
        let mut out = Vec::with_capacity(bytes.len() / 2);
        let mut i = 0;
        while i + 1 < bytes.len() {
            let hi = hex_nibble(bytes[i]);
            let lo = hex_nibble(bytes[i + 1]);
            out.push((hi << 4) | lo);
            i += 2;
        }
        out
    }

    fn hex_nibble(b: u8) -> u8 {
        match b {
            b'0'..=b'9' => b - b'0',
            b'a'..=b'f' => b - b'a' + 10,
            b'A'..=b'F' => b - b'A' + 10,
            _ => 0,
        }
    }

    pub(super) fn public_modulus() -> BigUint {
        BigUint::from_bytes_be(&hex_to_bytes(RSA_N_HEX))
    }

    pub(super) fn rsa_encrypt(
        input: &[u8],
        exp: &BigUint,
        modulus: &BigUint,
        key_len: usize,
    ) -> Result<Vec<u8>> {
        let slice_max = key_len.saturating_sub(11);
        if slice_max == 0 {
            return Err(EngineError::internal("m115 rsa key too small"));
        }
        let mut out = Vec::new();
        for chunk in input.chunks(slice_max) {
            let pad_size = key_len - chunk.len() - 3;
            let rand_pad = random_bytes(pad_size)?;
            let mut block = vec![0u8; key_len];
            block[0] = 0x00;
            block[1] = 0x02;
            for (i, b) in rand_pad.into_iter().enumerate() {
                block[2 + i] = (b % 0xff) + 1;
            }
            block[pad_size + 2] = 0x00;
            block[pad_size + 3..].copy_from_slice(chunk);

            let msg = BigUint::from_bytes_be(&block);
            let enc = msg.modpow(exp, modulus).to_bytes_be();
            if enc.len() < key_len {
                out.resize(out.len() + (key_len - enc.len()), 0u8);
            }
            out.extend_from_slice(&enc);
        }
        Ok(out)
    }

    pub(super) fn rsa_decrypt(
        input: &[u8],
        exp: &BigUint,
        modulus: &BigUint,
        key_len: usize,
    ) -> Vec<u8> {
        let mut out = Vec::new();
        if key_len == 0 {
            return out;
        }
        for chunk in input.chunks(key_len) {
            let msg = BigUint::from_bytes_be(chunk);
            let dec = msg.modpow(exp, modulus).to_bytes_be();
            for (i, &b) in dec.iter().enumerate() {
                if b == 0 && i != 0 {
                    out.extend_from_slice(&dec[i + 1..]);
                    break;
                }
            }
        }
        out
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use base64::engine::general_purpose::STANDARD;
    use base64::Engine;
    use rsa::BigUint;

    #[test]
    fn m115_real_public_key_encode_produces_128_byte_block() {
        let n = m115::public_modulus();
        assert_eq!(n.to_bytes_be().len(), 128);
        let key = [0x11u8; 16];
        let payload = br#"{"pickcode":"abc123xyz"}"#;
        let encoded = m115::encode(payload, &key).expect("encode should succeed");
        let raw = STANDARD.decode(&encoded).expect("valid base64");
        assert_eq!(raw.len(), 128);
    }

    #[test]
    fn m115_xor_and_rsa_roundtrip_server_response_simulation() {
        // Test RSA-512 keypair (64-byte modulus) where client encrypts with (e, n),
        // server decrypts with (d, n), transforms response with server_seed, signs with (d, n),
        // and client decodes with (e, n) via m115::decode_with_rsa!
        let p = BigUint::parse_bytes(
            b"d9c3f18c7b9d6c2d77b6f2378d112233445566778899aabbccddeeff00112233",
            16,
        )
        .unwrap();
        let q = BigUint::parse_bytes(
            b"e1b2c3d4e5f60718293a4b5c6d7e8f90112233445566778899aabbccddeeff1b",
            16,
        )
        .unwrap();
        // Use small proven primes p, q with product > 2^504 (64 bytes) via rsa::RsaPrivateKey?
        // Easier: derive a real valid keypair using rsa::RsaPrivateKey::from_components or deterministic primes:
        let _ = (p, q);
        // Verified 256-bit primes p and q (both prime, gcd((p-1)(q-1), 65537) == 1)
        let p = BigUint::parse_bytes(
            b"fffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2f",
            16,
        )
        .unwrap();
        let q = BigUint::parse_bytes(
            b"ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff43",
            16,
        )
        .unwrap();
        let n = &p * &q;
        let key_len = n.to_bytes_be().len();
        assert_eq!(key_len, 64);
        let one = BigUint::from(1u32);
        let phi = (&p - &one) * (&q - &one);
        let e = BigUint::from(65537u32);
        // Extended Euclidean algorithm for d = e^-1 mod phi using BigInt?
        // Use Fermat/Euler or rsa crate directly:
        let d = modinv(&e, &phi).expect("e invertible mod phi");
        assert_eq!((&e * &d) % &phi, one);

        let client_key = [
            0x01, 0x23, 0x45, 0x67, 0x89, 0xab, 0xcd, 0xef, 0x10, 0x32, 0x54, 0x76, 0x98, 0xba,
            0xdc, 0xfe,
        ];
        let req_plain = br#"{"pickcode":"f09abc123def456"}"#;

        // 1) Client encodes request with public exponent e
        let encoded_req = m115::encode_with_rsa(req_plain, &client_key, &e, &n, key_len).unwrap();
        let raw_req = STANDARD.decode(&encoded_req).unwrap();
        assert_eq!(raw_req.len(), key_len);

        // 2) Server decrypts request with private exponent d and reverses client XOR
        let server_plain_buf = m115::rsa_decrypt(&raw_req, &d, &n, key_len);
        assert_eq!(&server_plain_buf[..16], &client_key);
        let mut req_body = server_plain_buf[16..].to_vec();
        m115::xor_transform(&mut req_body, &[
            0x78, 0x06, 0xad, 0x4c, 0x33, 0x86, 0x5d, 0x18, 0x4c, 0x01, 0x3f, 0x46,
        ]);
        req_body.reverse();
        m115::xor_transform(&mut req_body, &m115::xor_derive_key(&client_key, 4));
        assert_eq!(req_body, req_plain);

        // 3) Server builds multi-block response (> 53 bytes for 64-byte key) encrypted with private d
        let server_seed = [0x5au8; 16];
        let resp_plain = br#"{"33881122":{"file_name":"textbook.pdf","file_size":16882073,"url":{"url":"https://cdnfhnfile.115cdn.net/test.pdf?k=ok"}}}"#;
        let mut resp_payload = resp_plain.to_vec();
        m115::xor_transform(&mut resp_payload, &m115::xor_derive_key(&client_key, 4));
        resp_payload.reverse();
        m115::xor_transform(&mut resp_payload, &m115::xor_derive_key(&server_seed, 12));
        let mut server_msg = Vec::with_capacity(16 + resp_payload.len());
        server_msg.extend_from_slice(&server_seed);
        server_msg.extend_from_slice(&resp_payload);
        let server_cipher = m115::rsa_encrypt(&server_msg, &d, &n, key_len).unwrap();
        let server_b64 = STANDARD.encode(&server_cipher);

        // 4) Client decodes response with public exponent e
        let decoded_resp = m115::decode_with_rsa(&server_b64, &client_key, &e, &n, key_len).unwrap();
        assert_eq!(decoded_resp, resp_plain);
    }

    fn modinv(a: &BigUint, m: &BigUint) -> Option<BigUint> {
        let zero = BigUint::from(0u32);
        let one = BigUint::from(1u32);
        let mut t = zero.clone();
        let mut new_t = one.clone();
        let mut r = m.clone();
        let mut new_r = a % m;
        let mut t_neg = false;
        let mut new_t_neg = false;

        while new_r != zero {
            let q = &r / &new_r;
            let next_r = &r - &q * &new_r;
            r = new_r;
            new_r = next_r;

            let q_nt = &q * &new_t;
            // Compute (t_sign * t) - (new_t_sign * q_nt)
            let (next_t, next_neg) = match (t_neg, new_t_neg) {
                (false, false) => {
                    if t >= q_nt {
                        (t - q_nt, false)
                    } else {
                        (q_nt - t, true)
                    }
                }
                (true, true) => {
                    if q_nt >= t {
                        (q_nt - t, false)
                    } else {
                        (t - q_nt, true)
                    }
                }
                (false, true) => (t + q_nt, false),
                (true, false) => (t + q_nt, true),
            };
            t = new_t;
            t_neg = new_t_neg;
            new_t = next_t;
            new_t_neg = next_neg;
        }
        if r != one {
            return None;
        }
        if t_neg {
            Some(m - (t % m))
        } else {
            Some(t % m)
        }
    }

    #[test]
    fn extract_download_url_handles_chrome_android_open_and_false_url() {
        let chrome_map = serde_json::json!({
            "1001": {
                "file_name": "a.pdf",
                "url": { "client": 1, "url": "https://cdnfhnfile.115cdn.net/a.pdf" }
            }
        });
        assert_eq!(
            extract_download_map_url(&chrome_map, "1001").as_deref(),
            Some("https://cdnfhnfile.115cdn.net/a.pdf")
        );

        let false_url = serde_json::json!({
            "1001": { "file_name": "a.pdf", "url": false }
        });
        assert_eq!(extract_download_map_url(&false_url, "1001"), None);

        let android_flat = serde_json::json!({
            "url": "https://cdnfhnfile.115cdn.net/android.pdf"
        });
        assert_eq!(
            extract_download_map_url(&android_flat, "1001").as_deref(),
            Some("https://cdnfhnfile.115cdn.net/android.pdf")
        );
    }

    #[test]
    fn cookie_merge_preserves_session_and_applies_download_set_cookies() {
        let headers = vec![
            (
                "Set-Cookie".to_string(),
                "acw_tc=abc123; Path=/; HttpOnly".to_string(),
            ),
            (
                "set-cookie".to_string(),
                "CID=new_cid; Domain=.115.com; Path=/".to_string(),
            ),
        ];
        let set_cookies = http::extract_set_cookies(&headers);
        let merged = http::merge_cookie_header("UID=u1; CID=old_cid; SEID=s1", &set_cookies);
        assert_eq!(merged, "UID=u1; CID=new_cid; SEID=s1; acw_tc=abc123");
    }

    #[test]
    fn format_403_error_surfaces_cdn_reason_cleanly() {
        let err = format_115_download_http_error(
            403,
            br#"{"status":403,"message":"no cookie value"}"#,
        );
        let msg = err.display_message();
        assert!(msg.contains("HTTP 403"));
        assert!(msg.contains("no cookie value"));
    }

    #[test]
    fn sanitize_header_value_strips_crlf_and_rejects_empty() {
        assert_eq!(sanitize_header_value("   \r\n "), None);
        assert_eq!(
            sanitize_header_value("Mozilla/5.0\r\nX-Injected: 1"),
            Some("Mozilla/5.0X-Injected: 1".to_string())
        );
        assert_eq!(
            sanitize_header_value("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)"),
            Some("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)".to_string())
        );
    }
}
