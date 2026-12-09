use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{base_name, hex_encode, join_path, now_unix_secs, parent_path, random_bytes};
use aes::cipher::{block_padding::Pkcs7, BlockDecryptMut, BlockEncryptMut, KeyIvInit};
use aes::Aes256;
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use md5::{Digest as _, Md5};
use serde::Deserialize;
use sha2::Sha256;
use std::collections::{BTreeMap, HashSet};

use super::{DirectLink, Item, QuotaInfo};

type Aes256CbcEnc = cbc::Encryptor<Aes256>;
type Aes256CbcDec = cbc::Decryptor<Aes256>;

const API_URL: &str = "https://openapi.alipan.com";
const EXTSCREEN_BASE: &str = "https://api.extscreen.com";

/* ---------- Aliyun Drive TV QR & Token Client (ported from OpenList-APIPages alicloud_tv.ts) ---------- */

pub struct AliTvClient {
    timestamp: String,
    unique_id: String,
    wifimac: String,
    model: &'static str,
    brand: &'static str,
    akv: &'static str,
    apv: &'static str,
}

impl AliTvClient {
    pub fn new() -> Result<Self> {
        let uid = hex_encode(&random_bytes(16)?);
        let mac_num = u64::from_be_bytes(random_bytes(8)?.try_into().unwrap());
        let wifimac = format!("{:012}", 100_000_000_000u64 + (mac_num % 899_999_999_999u64));
        Ok(Self {
            timestamp: now_unix_secs().to_string(),
            unique_id: uid,
            wifimac,
            model: "SM-S908E",
            brand: "samsung",
            akv: "2.6.1143",
            apv: "1.4.0.2",
        })
    }

    async fn sync_timestamp(&mut self, cancel: &CancelToken) {
        if let Ok(resp) = http::send(
            HttpRequest::new("GET", "http://api.extscreen.com/timestamp"),
            cancel,
        )
        .await
        {
            if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&resp.body) {
                if let Some(ts) = v.pointer("/data/timestamp").and_then(|x| x.as_i64()) {
                    self.timestamp = ts.to_string();
                }
            }
        }
    }

    fn transform_h(chars: &str, modifier: &str) -> String {
        let mut seen = HashSet::new();
        let mut unique = Vec::new();
        for ch in chars.chars() {
            if seen.insert(ch) {
                unique.push(ch);
            }
        }
        let num_mod: i64 = if modifier.len() > 7 {
            modifier[7..].parse().unwrap_or(0)
        } else {
            0
        };
        let mod_val = num_mod % 127;
        let mut out = String::with_capacity(unique.len());
        for c in unique {
            let mut code = (c as i64 - mod_val - 1).abs();
            if code < 33 {
                code += 33;
            }
            if let Some(ch) = char::from_u32(code as u32) {
                out.push(ch);
            }
        }
        out
    }

    fn generate_key_with_t(&self, t: &str) -> String {
        // Sorted keys excluding 't': akv, apv, b, d, m, mac, n, wifiMac
        let concat = format!(
            "{}{}{}{}{}{}{}{}",
            self.akv, self.apv, self.brand, self.unique_id, self.model, "", self.model, self.wifimac
        );
        let transformed = Self::transform_h(&concat, t);
        hex_encode(&Md5::digest(transformed.as_bytes()))
    }

    fn compute_sign(&self, method: &str, api_path: &str) -> String {
        let key = self.generate_key_with_t(&self.timestamp);
        let content = format!(
            "{method}-/api{api_path}-{}-{}-{key}",
            self.timestamp, self.unique_id
        );
        hex_encode(&Sha256::digest(content.as_bytes()))
    }

    fn encrypt_json(&self, plain_json: &str) -> Result<(String, String)> {
        const CHARS: &[u8] = b"abcdefghijklmnopqrstuvwxyz0123456789";
        let rnd = random_bytes(16)?;
        let iv_str: String = rnd.iter().map(|&b| CHARS[(b as usize) % CHARS.len()] as char).collect();
        let key_str = self.generate_key_with_t(&self.timestamp);
        let key_bytes: [u8; 32] = key_str
            .as_bytes()
            .try_into()
            .map_err(|_| EngineError::internal("alipan tv key len"))?;
        let iv_bytes: [u8; 16] = iv_str.as_bytes().try_into().unwrap();
        let plain = plain_json.replace([' ', '\n', '\r', '\t'], "");
        let ct = Aes256CbcEnc::new(&key_bytes.into(), &iv_bytes.into())
            .encrypt_padded_vec_mut::<Pkcs7>(plain.as_bytes());
        Ok((iv_str, STANDARD.encode(ct)))
    }

    fn decrypt_json(&self, ciphertext_b64: &str, iv_hex: &str, t: &str) -> Result<String> {
        let key_str = self.generate_key_with_t(t);
        let key_bytes: [u8; 32] = key_str
            .as_bytes()
            .try_into()
            .map_err(|_| EngineError::internal("alipan tv key len"))?;
        let ct = STANDARD
            .decode(ciphertext_b64.trim())
            .map_err(|_| EngineError::internal("alipan tv b64 decode"))?;
        let iv_vec = decode_hex(iv_hex)?;
        if iv_vec.len() != 16 {
            return Err(EngineError::internal("alipan tv iv len"));
        }
        let iv_bytes: [u8; 16] = iv_vec.try_into().unwrap();
        let plain = Aes256CbcDec::new(&key_bytes.into(), &iv_bytes.into())
            .decrypt_padded_vec_mut::<Pkcs7>(&ct)
            .map_err(|_| EngineError::internal("alipan tv aes decrypt failed"))?;
        String::from_utf8(plain).map_err(|_| EngineError::internal("alipan tv utf8 failed"))
    }

    async fn post_encrypted(&mut self, path: &str, payload: &serde_json::Value, cancel: &CancelToken) -> Result<serde_json::Value> {
        self.sync_timestamp(cancel).await;
        let plain = serde_json::to_string(payload).unwrap();
        let (iv, ct) = self.encrypt_json(&plain)?;
        let sign = self.compute_sign("POST", path);
        let body = serde_json::to_vec(&serde_json::json!({ "iv": iv, "ciphertext": ct })).unwrap();
        let url = format!("{EXTSCREEN_BASE}/aliyundrive{path}");
        let resp = http::send(
            HttpRequest::new("POST", &url)
                .header(
                    "User-Agent",
                    "Mozilla/5.0 (Linux; U; Android 15; zh-cn; SM-S908E Build/UKQ1.231108.001) AppleWebKit/533.1 (KHTML, like Gecko) Mobile Safari/533.1",
                )
                .header("Content-Type", "application/json;")
                .header("akv", self.akv)
                .header("apv", self.apv)
                .header("b", self.brand)
                .header("d", self.unique_id.clone())
                .header("m", self.model)
                .header("n", self.model)
                .header("t", self.timestamp.clone())
                .header("wifiMac", self.wifimac.clone())
                .header("sign", sign)
                .body(&body),
            cancel,
        )
        .await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("阿里云盘 TV 接口返回异常"))?;
        if let Some(code) = v.get("code").and_then(|c| c.as_i64()) {
            if code != 200 {
                let msg = v.get("message").and_then(|m| m.as_str()).unwrap_or("接口拒绝");
                return Err(EngineError::public(format!("阿里云盘 TV 授权失败：{msg}")));
            }
        }
        let ct_out = v
            .pointer("/data/ciphertext")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("阿里云盘 TV 响应缺少数据"))?;
        let iv_out = v
            .pointer("/data/iv")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("阿里云盘 TV 响应缺少 IV"))?;
        let t_out = v
            .get("t")
            .and_then(|x| x.as_str().map(|s| s.to_string()).or_else(|| x.as_i64().map(|n| n.to_string())))
            .unwrap_or_else(|| self.timestamp.clone());
        let decrypted = self.decrypt_json(ct_out, iv_out, &t_out)?;
        serde_json::from_str(&decrypted)
            .map_err(|_| EngineError::public("阿里云盘 TV 响应解析失败"))
    }

    pub async fn get_qrcode(&mut self, cancel: &CancelToken) -> Result<(String, String)> {
        let data = self
            .post_encrypted(
                "/v2/qrcode",
                &serde_json::json!({ "scopes": "user:base,file:all:read,file:all:write" }),
                cancel,
            )
            .await?;
        let sid = data
            .get("sid")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("无法获取阿里云盘扫码会话"))?
            .to_string();
        let qr_url = data
            .get("qrCodeUrl")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .map(|s| s.to_string())
            .unwrap_or_else(|| format!("https://www.alipan.com/o/oauth/authorize?sid={sid}"));
        Ok((qr_url, sid))
    }

    pub async fn exchange_code(&mut self, auth_code: &str, cancel: &CancelToken) -> Result<(String, String)> {
        let data = self
            .post_encrypted("/v4/token", &serde_json::json!({ "code": auth_code }), cancel)
            .await?;
        extract_token_pair(&data)
    }

    pub async fn refresh_token(&mut self, refresh_token: &str, cancel: &CancelToken) -> Result<(String, String)> {
        let data = self
            .post_encrypted(
                "/v4/token",
                &serde_json::json!({ "refresh_token": refresh_token }),
                cancel,
            )
            .await?;
        extract_token_pair(&data)
    }
}

pub async fn check_qr_status(sid: &str, cancel: &CancelToken) -> Result<(String, Option<String>)> {
    let url = format!("{API_URL}/oauth/qrcode/{sid}/status");
    let resp = http::send(HttpRequest::new("GET", &url), cancel).await?;
    let v: serde_json::Value = serde_json::from_slice(&resp.body)
        .map_err(|_| EngineError::public("查询阿里云盘扫码状态失败"))?;
    let status = v
        .get("status")
        .and_then(|s| s.as_str())
        .unwrap_or("WaitLogin")
        .to_string();
    let code = v
        .get("authCode")
        .and_then(|s| s.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());
    Ok((status, code))
}

fn extract_token_pair(v: &serde_json::Value) -> Result<(String, String)> {
    let at = v
        .get("access_token")
        .and_then(|s| s.as_str())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::public("阿里云盘未返回 access_token"))?;
    let rt = v
        .get("refresh_token")
        .and_then(|s| s.as_str())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| EngineError::public("阿里云盘未返回 refresh_token"))?;
    Ok((at.to_string(), rt.to_string()))
}

fn decode_hex(s: &str) -> Result<Vec<u8>> {
    let b = s.trim().as_bytes();
    if b.len() % 2 != 0 {
        return Err(EngineError::internal("invalid hex length"));
    }
    let mut out = Vec::with_capacity(b.len() / 2);
    for pair in b.chunks_exact(2) {
        let hex_str = std::str::from_utf8(pair).map_err(|_| EngineError::internal("bad hex"))?;
        let val = u8::from_str_radix(hex_str, 16).map_err(|_| EngineError::internal("bad hex"))?;
        out.push(val);
    }
    Ok(out)
}

/* ---------- Aliyun Drive OpenAPI Backend ---------- */

pub struct AlipanBackend {
    remote_name: String,
    access_token: String,
    refresh_token: String,
    drive_id: String,
    drive_type: String,
    root_prefix: String,
    mode: String, // "tv" | "oauth" | "online"
    client_id: String,
    client_secret: String,
    oauth_token_url: String,
    pub updated_fields: BTreeMap<String, String>,
}

#[derive(Deserialize)]
struct AliFile {
    file_id: String,
    name: String,
    #[serde(rename = "type", default)]
    kind: String,
    #[serde(default)]
    size: Option<i64>,
    #[serde(default)]
    updated_at: Option<String>,
}

#[derive(Deserialize)]
struct AliListResp {
    #[serde(default)]
    items: Vec<AliFile>,
    #[serde(default)]
    next_marker: String,
}

impl AlipanBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let access_token = values.get("access_token").cloned().unwrap_or_default();
        let refresh_token = values.get("refresh_token").cloned().unwrap_or_default();
        if access_token.is_empty() && refresh_token.is_empty() {
            return Err(EngineError::public("阿里云盘缺少令牌，请重新扫码或授权"));
        }
        let drive_id = values.get("drive_id").cloned().unwrap_or_default();
        let drive_type = values
            .get("drive_type")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or("resource")
            .to_string();
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();
        let client_id = values.get("client_id").cloned().unwrap_or_default();
        let client_secret = values.get("client_secret").cloned().unwrap_or_default();
        let oauth_token_url = values.get("oauth_token_url").cloned().unwrap_or_default();
        let mode = values
            .get("alipan_mode")
            .cloned()
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| {
                if !client_id.is_empty() && !client_secret.is_empty() {
                    "oauth".to_string()
                } else if !oauth_token_url.is_empty() {
                    "online".to_string()
                } else {
                    "tv".to_string()
                }
            });

        let mut backend = Self {
            remote_name,
            access_token,
            refresh_token,
            drive_id,
            drive_type,
            root_prefix,
            mode,
            client_id,
            client_secret,
            oauth_token_url,
            updated_fields: BTreeMap::new(),
        };

        if backend.access_token.is_empty() {
            backend.refresh_access_token(cancel).await?;
        }
        if backend.drive_id.is_empty() {
            backend.init_drive_id(cancel).await?;
        }
        Ok(backend)
    }

    async fn refresh_access_token(&mut self, cancel: &CancelToken) -> Result<()> {
        if self.refresh_token.is_empty() {
            return Err(EngineError::public("阿里云盘访问令牌已过期且缺少 refresh_token，请重新授权"));
        }
        let (new_at, new_rt) = match self.mode.as_str() {
            "oauth" => {
                if self.client_id.is_empty() || self.client_secret.is_empty() {
                    return Err(EngineError::public("自有 OAuth 模式缺少 Client ID 或 Client Secret"));
                }
                let body = serde_json::to_vec(&serde_json::json!({
                    "client_id": self.client_id,
                    "client_secret": self.client_secret,
                    "grant_type": "refresh_token",
                    "refresh_token": self.refresh_token,
                }))
                .unwrap();
                let resp = http::send(
                    HttpRequest::new("POST", &format!("{API_URL}/oauth/access_token"))
                        .header("Content-Type", "application/json")
                        .body(&body),
                    cancel,
                )
                .await?;
                let v: serde_json::Value = serde_json::from_slice(&resp.body)
                    .map_err(|_| EngineError::public("阿里云盘令牌刷新返回格式异常"))?;
                extract_token_pair(&v)?
            }
            "online" => {
                let base_u = if self.oauth_token_url.is_empty() {
                    "https://api.oplist.org/alicloud/renewapi"
                } else {
                    self.oauth_token_url.as_str()
                };
                let sep = if base_u.contains('?') { '&' } else { '?' };
                let u = format!(
                    "{base_u}{sep}refresh_ui={}&server_use=true&driver_txt=alicloud_qr",
                    crate::util::url_encode_path_segment(&self.refresh_token)
                );
                let resp = http::send(HttpRequest::new("GET", &u), cancel).await?;
                let v: serde_json::Value = serde_json::from_slice(&resp.body)
                    .map_err(|_| EngineError::public("在线刷新接口返回格式异常"))?;
                extract_token_pair(&v)?
            }
            _ => {
                let mut tv = AliTvClient::new()?;
                tv.refresh_token(&self.refresh_token, cancel).await?
            }
        };
        self.access_token = new_at.clone();
        self.refresh_token = new_rt.clone();
        self.updated_fields.insert("access_token".to_string(), new_at);
        self.updated_fields.insert("refresh_token".to_string(), new_rt);
        Ok(())
    }

    async fn api_post(&mut self, uri: &str, body: &serde_json::Value, cancel: &CancelToken) -> Result<serde_json::Value> {
        self.api_post_opts(uri, body, false, cancel).await
    }

    async fn api_post_read(&mut self, uri: &str, body: &serde_json::Value, cancel: &CancelToken) -> Result<serde_json::Value> {
        self.api_post_opts(uri, body, true, cancel).await
    }

    async fn api_post_opts(
        &mut self,
        uri: &str,
        body: &serde_json::Value,
        idempotent: bool,
        cancel: &CancelToken,
    ) -> Result<serde_json::Value> {
        let payload = serde_json::to_vec(body).unwrap();
        let url = format!("{API_URL}{uri}");
        for attempt in 0..2 {
            let mut req = HttpRequest::new("POST", &url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(&payload);
            if idempotent {
                req = req.idempotent();
            }
            let resp = http::send(req, cancel).await?;
            let parsed: serde_json::Value = serde_json::from_slice(&resp.body).unwrap_or(serde_json::Value::Null);
            let err_code = parsed.get("code").and_then(|c| c.as_str()).unwrap_or("");
            if resp.status == 401
                || matches!(err_code, "AccessTokenInvalid" | "AccessTokenExpired" | "I400JD")
            {
                if attempt == 0 {
                    self.refresh_access_token(cancel).await?;
                    continue;
                }
                return Err(EngineError::internal("401 alipan token expired"));
            }
            if !err_code.is_empty() {
                if err_code.contains("NotFound") {
                    return Err(EngineError::NotFound);
                }
                let msg = parsed.get("message").and_then(|m| m.as_str()).unwrap_or(err_code);
                return Err(EngineError::public(format!("阿里云盘：{msg}")));
            }
            if resp.status >= 400 {
                return Err(EngineError::internal(format!("alipan http {}", resp.status)));
            }
            return Ok(parsed);
        }
        Err(EngineError::internal("401 alipan auth failed"))
    }

    async fn init_drive_id(&mut self, cancel: &CancelToken) -> Result<()> {
        let v = self
            .api_post_read("/adrive/v1.0/user/getDriveInfo", &serde_json::json!({}), cancel)
            .await?;
        let key = format!("{}_drive_id", self.drive_type);
        let id = v
            .get(&key)
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .or_else(|| v.get("resource_drive_id").and_then(|s| s.as_str()).filter(|s| !s.is_empty()))
            .or_else(|| v.get("default_drive_id").and_then(|s| s.as_str()).filter(|s| !s.is_empty()))
            .ok_or_else(|| EngineError::public("无法获取阿里云盘空间 ID"))?
            .to_string();
        self.drive_id = id.clone();
        self.updated_fields.insert("drive_id".to_string(), id);
        Ok(())
    }

    async fn list_page(
        &mut self,
        parent_id: &str,
        marker: &str,
        cancel: &CancelToken,
    ) -> Result<(Vec<AliFile>, String)> {
        let v = self
            .api_post_read(
                "/adrive/v1.0/openFile/list",
                &serde_json::json!({
                    "drive_id": self.drive_id,
                    "parent_file_id": parent_id,
                    "limit": 200,
                    "marker": marker,
                    "order_by": "name",
                    "order_direction": "ASC"
                }),
                cancel,
            )
            .await?;
        let parsed: AliListResp = serde_json::from_value(v)
            .map_err(|e| EngineError::internal(format!("alipan list parse: {e}")))?;
        Ok((parsed.items, parsed.next_marker))
    }

    async fn list_by_id(&mut self, parent_id: &str, cancel: &CancelToken) -> Result<Vec<AliFile>> {
        let mut marker = String::new();
        let mut out = Vec::new();
        for _page in 0..25 {
            let (items, next_marker) = self.list_page(parent_id, &marker, cancel).await?;
            out.extend(items);
            if next_marker.is_empty() {
                break;
            }
            marker = next_marker;
        }
        Ok(out)
    }

    async fn find_child_in_id(
        &mut self,
        parent_id: &str,
        name: &str,
        want_dir: Option<bool>,
        cancel: &CancelToken,
    ) -> Result<Option<AliFile>> {
        let mut marker = String::new();
        for _page in 0..25 {
            let (items, next_marker) = self.list_page(parent_id, &marker, cancel).await?;
            if let Some(found) = items.into_iter().find(|f| {
                if f.name != name {
                    return false;
                }
                let is_dir = f.kind == "folder";
                match want_dir {
                    Some(wd) => is_dir == wd,
                    None => true,
                }
            }) {
                return Ok(Some(found));
            }
            if next_marker.is_empty() {
                break;
            }
            marker = next_marker;
        }
        Ok(None)
    }

    async fn resolve_path(&mut self, rel: &str, want_dir: Option<bool>, cancel: &CancelToken) -> Result<String> {
        let full = join_path(&self.root_prefix, rel);
        if full.is_empty() {
            return Ok("root".to_string());
        }
        let parts: Vec<&str> = full.split('/').filter(|s| !s.is_empty()).collect();
        let mut cur = "root".to_string();
        for (i, part) in parts.iter().enumerate() {
            let is_last = i + 1 == parts.len();
            let target_dir = if !is_last { Some(true) } else { want_dir };
            let Some(item) = self.find_child_in_id(&cur, part, target_dir, cancel).await? else {
                return Err(EngineError::NotFound);
            };
            cur = item.file_id;
        }
        Ok(cur)
    }

    async fn ensure_dir_id(&mut self, rel: &str, cancel: &CancelToken) -> Result<String> {
        let full = join_path(&self.root_prefix, rel);
        let mut cur = "root".to_string();
        for part in full.split('/').filter(|s| !s.is_empty()) {
            if let Some(dir) = self.find_child_in_id(&cur, part, Some(true), cancel).await? {
                cur = dir.file_id;
                continue;
            }
            let v = self
                .api_post(
                    "/adrive/v1.0/openFile/create",
                    &serde_json::json!({
                        "drive_id": self.drive_id,
                        "parent_file_id": cur,
                        "name": part,
                        "type": "folder",
                        "check_name_mode": "refuse"
                    }),
                    cancel,
                )
                .await?;
            let fid = v
                .get("file_id")
                .and_then(|s| s.as_str())
                .ok_or_else(|| EngineError::internal("alipan mkdir missing file_id"))?
                .to_string();
            cur = fid;
        }
        Ok(cur)
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let pid = self.resolve_path(folder, Some(true), cancel).await?;
        let files = self.list_by_id(&pid, cancel).await?;
        Ok(files
            .into_iter()
            .map(|f| {
                let is_dir = f.kind == "folder";
                Item {
                    path: join_path(folder, &f.name),
                    name: f.name,
                    remote: self.remote_name.clone(),
                    size: if is_dir { -1 } else { f.size.unwrap_or(0) },
                    dir: is_dir,
                    time: f.updated_at.unwrap_or_default(),
                }
            })
            .collect())
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        self.ensure_dir_id(folder, cancel).await?;
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent_dir = parent_path(path);
        let name = base_name(path);
        let parent_id = self.ensure_dir_id(parent_dir, cancel).await?;
        if self.find_child_in_id(&parent_id, name, None, cancel).await?.is_some() {
            return Err(EngineError::public("目标文件已存在"));
        }

        let total = source.len();
        const PART_SIZE: u64 = 10 * 1024 * 1024;
        let part_count = ((total.max(1) + PART_SIZE - 1) / PART_SIZE) as usize;
        let part_info_list: Vec<serde_json::Value> = (1..=part_count)
            .map(|i| serde_json::json!({ "part_number": i }))
            .collect();

        let created = self
            .api_post(
                "/adrive/v1.0/openFile/create",
                &serde_json::json!({
                    "drive_id": self.drive_id,
                    "parent_file_id": parent_id,
                    "name": name,
                    "type": "file",
                    "check_name_mode": "refuse",
                    "size": total,
                    "part_info_list": part_info_list
                }),
                cancel,
            )
            .await?;

        let file_id = created
            .get("file_id")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::internal("alipan create missing file_id"))?
            .to_string();
        let upload_id = created
            .get("upload_id")
            .and_then(|s| s.as_str())
            .unwrap_or("")
            .to_string();
        if created.get("rapid_upload").and_then(|b| b.as_bool()).unwrap_or(false) {
            return Ok(());
        }
        let parts = created
            .get("part_info_list")
            .and_then(|a| a.as_array())
            .cloned()
            .unwrap_or_default();

        source.reset();
        for p in parts {
            let Some(up_url) = p.get("upload_url").and_then(|s| s.as_str()) else {
                continue;
            };
            let mut chunk = Vec::new();
            while (chunk.len() as u64) < PART_SIZE {
                let need = ((PART_SIZE as usize) - chunk.len()).min(256 * 1024);
                let slice = source.read_chunk(need, cancel).await?;
                if slice.is_empty() {
                    break;
                }
                chunk.extend_from_slice(&slice);
            }
            let put_resp = http::send(HttpRequest::new("PUT", up_url).body(&chunk), cancel).await?;
            if put_resp.status >= 400 && put_resp.status != 409 {
                return Err(EngineError::internal(format!("alipan upload part http {}", put_resp.status)));
            }
        }

        self.api_post(
            "/adrive/v1.0/openFile/complete",
            &serde_json::json!({
                "drive_id": self.drive_id,
                "file_id": file_id,
                "upload_id": upload_id
            }),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let file_id = self.resolve_path(path, Some(false), cancel).await?;
        let v = self
            .api_post_read(
                "/adrive/v1.0/openFile/getDownloadUrl",
                &serde_json::json!({
                    "drive_id": self.drive_id,
                    "file_id": file_id,
                    "expire_sec": 3600
                }),
                cancel,
            )
            .await?;
        let url = extract_alipan_download_url(&v)
            .ok_or_else(|| EngineError::public("无法获取阿里云盘下载链接"))?;
        let mut resp = http::send(
            HttpRequest::new("GET", &url)
                .header("User-Agent", http::BROWSER_UA)
                .header("Accept", "*/*"),
            cancel,
        )
        .await?;
        if resp.status == 403 {
            resp = http::send(
                HttpRequest::new("GET", &url)
                    .header("User-Agent", http::BROWSER_UA)
                    .header("Referer", "https://www.alipan.com/")
                    .header("Accept", "*/*"),
                cancel,
            )
            .await?;
        }
        if resp.status >= 400 {
            return Err(http::download_http_error(
                "阿里云盘",
                resp.status,
                &resp.body,
                "请检查授权状态或三方应用权益限制",
            ));
        }
        Ok(resp.body)
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(path, None, cancel).await?;
        self.api_post(
            "/adrive/v1.0/openFile/recyclebin/trash",
            &serde_json::json!({
                "drive_id": self.drive_id,
                "file_id": file_id
            }),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn rename(&mut self, path: &str, new_name: &str, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(path, None, cancel).await?;
        self.api_post(
            "/adrive/v1.0/openFile/update",
            &serde_json::json!({
                "drive_id": self.drive_id,
                "file_id": file_id,
                "name": new_name,
                "check_name_mode": "refuse"
            }),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn move_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(src, None, cancel).await?;
        let to_parent_id = self.ensure_dir_id(dest_dir, cancel).await?;
        self.api_post(
            "/adrive/v1.0/openFile/move",
            &serde_json::json!({
                "drive_id": self.drive_id,
                "file_id": file_id,
                "to_parent_file_id": to_parent_id,
                "check_name_mode": "refuse"
            }),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn copy_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(src, None, cancel).await?;
        let to_parent_id = self.ensure_dir_id(dest_dir, cancel).await?;
        self.api_post(
            "/adrive/v1.0/openFile/copy",
            &serde_json::json!({
                "drive_id": self.drive_id,
                "file_id": file_id,
                "to_drive_id": self.drive_id,
                "to_parent_file_id": to_parent_id,
                "auto_rename": true
            }),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn direct_link(&mut self, path: &str, cancel: &CancelToken) -> Result<DirectLink> {
        let file_id = self.resolve_path(path, Some(false), cancel).await?;
        let v = self
            .api_post_read(
                "/adrive/v1.0/openFile/getDownloadUrl",
                &serde_json::json!({
                    "drive_id": self.drive_id,
                    "file_id": file_id,
                    "expire_sec": 3600
                }),
                cancel,
            )
            .await?;
        let url = extract_alipan_download_url(&v)
            .ok_or_else(|| EngineError::public("无法获取阿里云盘下载链接"))?;
        Ok(DirectLink {
            url,
            headers: BTreeMap::new(),
            expires_in: 3600,
            browser_direct: true,
        })
    }

    pub async fn about(&mut self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let v = match self
            .api_post_read("/adrive/v1.0/user/getSpaceInfo", &serde_json::json!({}), cancel)
            .await
        {
            Ok(v) => v,
            Err(_) => return Ok(None),
        };
        let used = v
            .pointer("/personal_space_info/used_size")
            .and_then(|x| x.as_i64())
            .unwrap_or(0);
        let total = v
            .pointer("/personal_space_info/total_size")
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

fn extract_alipan_download_url(v: &serde_json::Value) -> Option<String> {
    if let Some(u) = v
        .get("url")
        .and_then(|s| s.as_str())
        .map(str::trim)
        .filter(|s| !s.is_empty())
    {
        return Some(u.to_string());
    }
    // Live Photo (.livp) files return download URLs under streams_url / streamsUrl.
    for key in ["streams_url", "streamsUrl"] {
        if let Some(obj) = v.get(key).and_then(|x| x.as_object()) {
            for pref in ["mov", "heic", "jpeg", "jpg"] {
                if let Some(u) = obj
                    .get(pref)
                    .and_then(|s| s.as_str())
                    .map(str::trim)
                    .filter(|s| !s.is_empty())
                {
                    return Some(u.to_string());
                }
            }
            if let Some(u) = obj
                .values()
                .find_map(|s| s.as_str().map(str::trim).filter(|x| !x.is_empty()))
            {
                return Some(u.to_string());
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_alipan_download_url_supports_regular_and_livp_streams() {
        let regular = serde_json::json!({ "url": "https://cn-beijing-data.aliyundrive.net/file.pdf" });
        assert_eq!(
            extract_alipan_download_url(&regular).as_deref(),
            Some("https://cn-beijing-data.aliyundrive.net/file.pdf")
        );

        let livp = serde_json::json!({
            "url": "",
            "streamsUrl": {
                "jpeg": "https://oss.example/photo.jpg",
                "mov": "https://oss.example/photo.mov"
            }
        });
        assert_eq!(
            extract_alipan_download_url(&livp).as_deref(),
            Some("https://oss.example/photo.mov")
        );
    }
}
