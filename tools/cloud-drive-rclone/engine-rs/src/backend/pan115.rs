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
const UA_115: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 BookStark/3.0";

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
                .header("User-Agent", UA_115)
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
            .header("User-Agent", UA_115),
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
    let resp = http::send(HttpRequest::new("GET", &url).header("User-Agent", UA_115), cancel).await?;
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
                        .header("User-Agent", UA_115)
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
                        .header("User-Agent", UA_115)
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
                    .filter_map(|(k, val)| val.as_str().map(|s| format!("{k}={s}")))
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
                .header("User-Agent", UA_115)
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

    async fn open_request(
        &mut self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        for attempt in 0..2 {
            let mut req = HttpRequest::new(method, url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("User-Agent", UA_115);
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
            return Ok(v);
        }
        Err(EngineError::internal("401 115 auth failed"))
    }

    async fn web_request(
        &self,
        method: &str,
        url: &str,
        form_body: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let mut req = HttpRequest::new(method, url)
            .header("Cookie", self.cookie.clone())
            .header("User-Agent", UA_115)
            .header("Referer", "https://115.com/");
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

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        let dl_url = if self.is_open {
            let form = form_encode(&[("pick_code", &entry.pick_code)]);
            let v = self
                .open_request("POST", &format!("{OPEN_BASE}/open/ufile/downurl"), Some(&form), cancel)
                .await?;
            let data = v
                .get("data")
                .and_then(|d| d.as_object())
                .ok_or_else(|| EngineError::public("无法获取 115 下载链接"))?;
            data.values()
                .find_map(|item| item.pointer("/url/url").and_then(|u| u.as_str()))
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("115 未返回有效下载地址"))?
                .to_string()
        } else {
            let url = format!(
                "{WEB_BASE}/files/download?pickcode={}",
                url_encode_path_segment(&entry.pick_code)
            );
            let v = self.web_request("GET", &url, None, cancel).await?;
            v.get("file_url")
                .and_then(|s| s.as_str())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("115 Web 接口未返回直链，建议使用 115 开放平台模式"))?
                .to_string()
        };

        let mut req = HttpRequest::new("GET", &dl_url).header("User-Agent", UA_115);
        if !self.is_open {
            req = req.header("Cookie", self.cookie.clone());
        }
        let resp = http::send(req, cancel).await?;
        if resp.status >= 400 {
            return Err(EngineError::internal(format!("115 download http {}", resp.status)));
        }
        Ok(resp.body)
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

    pub async fn direct_link(&mut self, path: &str, cancel: &CancelToken) -> Result<DirectLink> {
        let entry = self.resolve_entry(path, Some(false), cancel).await?;
        let dl_url = if self.is_open {
            let form = form_encode(&[("pick_code", &entry.pick_code)]);
            let v = self
                .open_request("POST", &format!("{OPEN_BASE}/open/ufile/downurl"), Some(&form), cancel)
                .await?;
            let data = v
                .get("data")
                .and_then(|d| d.as_object())
                .ok_or_else(|| EngineError::public("无法获取 115 下载链接"))?;
            data.values()
                .find_map(|item| item.pointer("/url/url").and_then(|u| u.as_str()))
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("115 未返回有效下载地址"))?
                .to_string()
        } else {
            let url = format!(
                "{WEB_BASE}/files/download?pickcode={}",
                url_encode_path_segment(&entry.pick_code)
            );
            let v = self.web_request("GET", &url, None, cancel).await?;
            v.get("file_url")
                .and_then(|s| s.as_str())
                .filter(|s| !s.is_empty())
                .ok_or_else(|| EngineError::public("115 Web 接口未返回直链，建议使用 115 开放平台模式"))?
                .to_string()
        };
        let mut headers = BTreeMap::new();
        headers.insert("User-Agent".to_string(), UA_115.to_string());
        Ok(DirectLink {
            url: dl_url,
            headers,
            expires_in: 3600,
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

fn form_encode(pairs: &[(&str, &str)]) -> String {
    let mut ser = url::form_urlencoded::Serializer::new(String::new());
    for (k, v) in pairs {
        ser.append_pair(k, v);
    }
    ser.finish()
}
