use crate::error::{EngineError, Result};
use crate::util::random_bytes;
use aes::Aes256;
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;
use crypto_secretbox::aead::Aead;
use crypto_secretbox::{KeyInit, XSalsa20Poly1305};
use ctr::cipher::{KeyIvInit, StreamCipher};
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;

type Aes256Ctr = ctr::Ctr128BE<Aes256>;

const MAX_CONFIG: usize = 1 << 20;

const RCLONE_OBSCURE_KEY: [u8; 32] = [
    0x9c, 0x93, 0x5b, 0x48, 0x73, 0x0a, 0x55, 0x4d, 0x6b, 0xfd, 0x7c, 0x63, 0xc8, 0x86, 0xa9,
    0x2b, 0xd3, 0x90, 0x19, 0x8e, 0xb8, 0x12, 0x8a, 0xfb, 0xf4, 0xde, 0x16, 0x2b, 0x8b, 0x95,
    0xf6, 0x38,
];

pub const SUPPORTED_TYPES: &[&str] = &[
    "onedrive", "drive", "alipan", "baidupan", "pan115", "pan123", "webdav", "s3", "sftp", "smb",
];

#[derive(Debug, Clone, Serialize)]
pub struct RemoteInfo {
    pub name: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub supported: bool,
}

#[derive(Debug, Clone, Default)]
pub struct ConfigFile {
    /// Preserves insertion order of sections.
    pub order: Vec<String>,
    pub sections: BTreeMap<String, BTreeMap<String, String>>,
}

impl ConfigFile {
    pub fn get_section(&self, name: &str) -> Option<&BTreeMap<String, String>> {
        self.sections.get(name)
    }

    pub fn has_section(&self, name: &str) -> bool {
        self.sections.contains_key(name)
    }

    pub fn set_section(&mut self, name: String, values: BTreeMap<String, String>) {
        if !self.sections.contains_key(&name) {
            self.order.push(name.clone());
        }
        self.sections.insert(name, values);
    }

    pub fn set_value(&mut self, section: &str, key: &str, value: String) {
        if !self.sections.contains_key(section) {
            self.order.push(section.to_string());
        }
        self.sections
            .entry(section.to_string())
            .or_default()
            .insert(key.to_string(), value);
    }

    pub fn delete_section(&mut self, name: &str) {
        self.sections.remove(name);
        self.order.retain(|s| s != name);
    }

    pub fn remotes(&self) -> Vec<RemoteInfo> {
        let mut out = Vec::new();
        for name in &self.order {
            if let Some(vals) = self.sections.get(name) {
                let kind = vals.get("type").cloned().unwrap_or_default();
                let supported = compatible(name, vals).is_ok();
                out.push(RemoteInfo {
                    name: name.clone(),
                    kind,
                    supported,
                });
            }
        }
        out
    }

    pub fn serialize(&self) -> String {
        let mut out = String::new();
        for name in &self.order {
            if let Some(vals) = self.sections.get(name) {
                if !out.is_empty() {
                    out.push('\n');
                }
                out.push('[');
                out.push_str(name);
                out.push_str("]\n");
                for (k, v) in vals {
                    out.push_str(k);
                    out.push_str(" = ");
                    out.push_str(v);
                    out.push('\n');
                }
            }
        }
        out
    }
}

pub fn obscure(plain: &str) -> Result<String> {
    let iv = random_bytes(16)?;
    let mut buf = Vec::with_capacity(16 + plain.len());
    buf.extend_from_slice(&iv);
    buf.extend_from_slice(plain.as_bytes());
    let mut cipher = Aes256Ctr::new(&RCLONE_OBSCURE_KEY.into(), iv.as_slice().into());
    cipher.apply_keystream(&mut buf[16..]);
    Ok(URL_SAFE_NO_PAD.encode(&buf))
}

pub fn reveal(obscured: &str) -> Result<String> {
    let mut raw = URL_SAFE_NO_PAD
        .decode(obscured.trim())
        .map_err(|_| EngineError::public("无法解码 rclone 混淆密码"))?;
    if raw.len() < 16 {
        return Err(EngineError::public("混淆密码长度无效"));
    }
    let iv: [u8; 16] = raw[..16].try_into().unwrap();
    let mut cipher = Aes256Ctr::new(&RCLONE_OBSCURE_KEY.into(), &iv.into());
    cipher.apply_keystream(&mut raw[16..]);
    String::from_utf8(raw[16..].to_vec())
        .map_err(|_| EngineError::public("解码后的密码不是有效 UTF-8"))
}

pub fn reveal_or_plain(value: &str) -> String {
    if value.is_empty() {
        return String::new();
    }
    reveal(value).unwrap_or_else(|_| value.to_string())
}

fn decrypt_rclone_conf(raw: &str, password: &str) -> Result<String> {
    let stripped = raw.trim_start_matches('\u{feff}');
    let mut lines = stripped.lines();
    let mut encrypted = false;
    let mut rest_b64 = String::new();

    for line in &mut lines {
        let t = line.trim();
        if t.is_empty() || t.starts_with('#') || t.starts_with(';') {
            continue;
        }
        if t == "RCLONE_ENCRYPT_V0:" {
            encrypted = true;
            for l in lines {
                let s = l.trim();
                if !s.is_empty() {
                    rest_b64.push_str(s);
                }
            }
            break;
        }
        if t.starts_with("RCLONE_ENCRYPT_V") {
            return Err(EngineError::public("不支持此版本的加密 rclone.conf"));
        }
        return Ok(stripped.to_string());
    }

    if !encrypted {
        return Ok(stripped.to_string());
    }
    let pw = password.trim();
    if pw.is_empty() {
        return Err(EngineError::public("此 rclone.conf 已加密，请填写配置密码"));
    }
    let boxed = STANDARD
        .decode(rest_b64.as_bytes())
        .map_err(|_| EngineError::public("无法解密 rclone.conf，请检查文件内容"))?;
    if boxed.len() < 24 + 16 {
        return Err(EngineError::public("加密配置数据不完整"));
    }
    let mut hasher = Sha256::new();
    hasher.update(format!("[{pw}][rclone-config]").as_bytes());
    let key_bytes: [u8; 32] = hasher.finalize().into();

    let cipher = XSalsa20Poly1305::new((&key_bytes).into());
    let nonce = crypto_secretbox::Nonce::from_slice(&boxed[..24]);
    let plain = cipher
        .decrypt(nonce, &boxed[24..])
        .map_err(|_| EngineError::public("无法解密 rclone.conf，请检查配置密码"))?;
    if plain.len() > MAX_CONFIG {
        return Err(EngineError::public("配置文件超过 1 MiB"));
    }
    String::from_utf8(plain).map_err(|_| EngineError::public("解密后的配置文件编码无效"))
}

pub fn parse_config(raw: &str, password: &str) -> Result<ConfigFile> {
    if raw.len() > MAX_CONFIG {
        return Err(EngineError::public("配置文件超过 1 MiB"));
    }
    let text = decrypt_rclone_conf(raw, password)?;
    let mut cfg = ConfigFile::default();
    let mut current_section: Option<String> = None;

    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') || line.starts_with(';') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            let name = line[1..line.len() - 1].trim().to_string();
            if name.is_empty() || name.eq_ignore_ascii_case("DEFAULT") {
                return Err(EngineError::public("无法读取 rclone.conf，存在空的连接名"));
            }
            if !cfg.sections.contains_key(&name) {
                cfg.order.push(name.clone());
                cfg.sections.insert(name.clone(), BTreeMap::new());
            }
            current_section = Some(name);
            continue;
        }
        let Some(sec) = current_section.as_deref() else {
            return Err(EngineError::public("无法读取 rclone.conf，请检查 INI 格式"));
        };
        let Some((k, v)) = line.split_once('=') else {
            return Err(EngineError::public("无法读取 rclone.conf，请检查 INI 格式"));
        };
        let key = k.trim();
        if key.is_empty() {
            return Err(EngineError::public("无法读取 rclone.conf，请检查 INI 格式"));
        }
        cfg.set_value(sec, key, v.trim().to_string());
    }
    Ok(cfg)
}

pub fn valid_remote_name(name: &str) -> bool {
    if name.is_empty() || name.eq_ignore_ascii_case("DEFAULT") || name.starts_with('-') {
        return false;
    }
    if name.contains(':') || name.contains('/') || name.contains('\\') || name.contains('\0') {
        return false;
    }
    !name.chars().any(|c| c.is_control())
}

pub fn compatible(name: &str, values: &BTreeMap<String, String>) -> Result<()> {
    if !valid_remote_name(name) {
        return Err(EngineError::public("连接名称不符合 rclone 命名规则"));
    }
    let kind = values.get("type").map(|s| s.as_str()).unwrap_or("");
    if !SUPPORTED_TYPES.contains(&kind) {
        return Err(EngineError::public("此连接的 rclone 后端未编入当前版本"));
    }
    if kind == "sftp"
        && (values.get("key_file").is_some_and(|v| !v.is_empty())
            || values.get("known_hosts_file").is_some_and(|v| !v.is_empty())
            || values.get("ssh").is_some_and(|v| !v.is_empty()))
    {
        return Err(EngineError::public(
            "SFTP 配置引用了本机文件或 SSH 命令。请在表单中粘贴私钥和主机公钥",
        ));
    }
    if kind == "smb"
        && values
            .get("use_kerberos")
            .is_some_and(|v| v.eq_ignore_ascii_case("true"))
    {
        return Err(EngineError::public("浏览器版 SMB 使用用户名和密码认证"));
    }
    if kind == "drive"
        && values
            .get("service_account_file")
            .is_some_and(|v| !v.is_empty())
    {
        return Err(EngineError::public(
            "Google Drive 配置引用了本机服务账号文件。请使用内联凭据或重新授权",
        ));
    }
    Ok(())
}

pub fn encode_new_remote(
    cfg: &mut ConfigFile,
    name: &str,
    values: &BTreeMap<String, String>,
    clear_passwords: bool,
) -> Result<()> {
    compatible(name, values)?;
    if cfg.has_section(name) {
        return Err(EngineError::public("连接名称已存在"));
    }
    let mut encoded = BTreeMap::new();
    for (k, v) in values {
        if v.is_empty() {
            continue;
        }
        let mut out_val = v.clone();
        if clear_passwords && (k == "pass" || k == "key_file_pass") {
            out_val = obscure(&out_val)?;
        }
        if clear_passwords && k == "key_pem" {
            out_val = out_val.replace('\r', "").replace('\n', "\\n");
        }
        if out_val.contains('\r') || out_val.contains('\n') || out_val.contains('\0') {
            return Err(EngineError::public("配置字段含不支持的换行"));
        }
        encoded.insert(k.clone(), out_val);
    }
    cfg.set_section(name.to_string(), encoded);
    Ok(())
}
