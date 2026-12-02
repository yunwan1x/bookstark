use std::cell::RefCell;
use std::collections::HashMap;

use argon2::{Algorithm, Argon2, Params, Version};
use base64::Engine;
use hmac::{Hmac, Mac};
use ring::aead::{Aad, CHACHA20_POLY1305, LessSafeKey, Nonce, UnboundKey};
use ring::rand::{SecureRandom, SystemRandom};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use zeroize::Zeroize;

use crate::types::{FsEntry, normalize_path};

type HmacSha256 = Hmac<Sha256>;

const VAULT_HEADER_FILE: &str = "vault.bsvault";
const CHUNK_SIZE: usize = 64 * 1024;
const MAGIC_BSV1: &[u8; 4] = b"BSV1";
const MAGIC_BSE1: &[u8; 4] = b"BSE1";
const TAG_LEN: usize = 16;

const KDF_M_COST: u32 = 19456; // 19 MiB (OWASP recommended, fast in WASM)
const KDF_T_COST: u32 = 2;
const KDF_P_COST: u32 = 1;

#[derive(Serialize, Deserialize, Clone)]
pub struct KdfParams {
    pub alg: String,
    pub m_cost: u32,
    pub t_cost: u32,
    pub p_cost: u32,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct PasswordSlot {
    pub salt: String,
    pub nonce: String,
    #[serde(rename = "wrappedKey")]
    pub wrapped_key: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct QaSlot {
    pub questions: Vec<String>,
    pub salt: String,
    pub nonce: String,
    #[serde(rename = "wrappedKey")]
    pub wrapped_key: String,
}

#[derive(Serialize, Deserialize, Clone)]
pub struct VaultMetadata {
    pub format: String,
    #[serde(rename = "encryptNames")]
    pub encrypt_names: bool,
    pub kdf: KdfParams,
    #[serde(rename = "passwordSlot")]
    pub password_slot: PasswordSlot,
    #[serde(rename = "qaSlot", skip_serializing_if = "Option::is_none")]
    pub qa_slot: Option<QaSlot>,
}

pub struct UnlockedVault {
    pub master_key: [u8; 32],
    pub file_key: [u8; 32],
    pub name_key: [u8; 32],
    pub name_iv_key: [u8; 32],
    pub encrypt_names: bool,
    pub base_source_id: String,
    pub root_path: String,
    pub metadata: VaultMetadata,
}

impl Drop for UnlockedVault {
    fn drop(&mut self) {
        self.master_key.zeroize();
        self.file_key.zeroize();
        self.name_key.zeroize();
        self.name_iv_key.zeroize();
    }
}

thread_local! {
    static VAULTS: RefCell<HashMap<String, UnlockedVault>> = RefCell::new(HashMap::new());
}

pub fn vault_header_path(root_path: &str) -> String {
    let r = normalize_path(root_path);
    if r == "/" {
        format!("/{}", VAULT_HEADER_FILE)
    } else {
        format!("{}/{}", r, VAULT_HEADER_FILE)
    }
}

fn rand_bytes(out: &mut [u8]) -> Result<(), String> {
    SystemRandom::new()
        .fill(out)
        .map_err(|_| "随机数生成失败".to_string())
}

fn derive_kek(secret: &[u8], salt: &[u8], kdf: &KdfParams) -> Result<[u8; 32], String> {
    let params = Params::new(kdf.m_cost, kdf.t_cost, kdf.p_cost, Some(32))
        .map_err(|e| format!("Argon2 参数无效：{}", e))?;
    let argon2 = Argon2::new(Algorithm::Argon2id, Version::V0x13, params);
    let mut out = [0u8; 32];
    argon2
        .hash_password_into(secret, salt, &mut out)
        .map_err(|e| format!("密钥派生失败：{}", e))?;
    Ok(out)
}

fn hmac_derive(mk: &[u8; 32], info: &[u8]) -> [u8; 32] {
    let mut mac = HmacSha256::new_from_slice(mk).expect("hmac");
    mac.update(info);
    let bytes = mac.finalize().into_bytes();
    let mut out = [0u8; 32];
    out.copy_from_slice(&bytes);
    out
}

fn aead_seal(key: &[u8; 32], nonce_bytes: &[u8; 12], aad: &[u8], plain: &[u8]) -> Result<Vec<u8>, String> {
    let uk = UnboundKey::new(&CHACHA20_POLY1305, key).map_err(|_| "无效的加密密钥".to_string())?;
    let lsk = LessSafeKey::new(uk);
    let mut buf = plain.to_vec();
    lsk.seal_in_place_append_tag(
        Nonce::assume_unique_for_key(*nonce_bytes),
        Aad::from(aad),
        &mut buf,
    )
    .map_err(|_| "ChaCha20-Poly1305 加密失败".to_string())?;
    Ok(buf)
}

fn aead_open(key: &[u8; 32], nonce_bytes: &[u8; 12], aad: &[u8], cipher: &[u8]) -> Result<Vec<u8>, String> {
    let uk = UnboundKey::new(&CHACHA20_POLY1305, key).map_err(|_| "无效的解密密钥".to_string())?;
    let lsk = LessSafeKey::new(uk);
    let mut buf = cipher.to_vec();
    let plain = lsk
        .open_in_place(
            Nonce::assume_unique_for_key(*nonce_bytes),
            Aad::from(aad),
            &mut buf,
        )
        .map_err(|_| "认证解密失败（口令错误或数据已被篡改）".to_string())?;
    Ok(plain.to_vec())
}

pub fn normalize_answers(answers: &[String]) -> Vec<u8> {
    answers
        .iter()
        .map(|a| {
            a.split_whitespace()
                .collect::<Vec<_>>()
                .join(" ")
                .to_lowercase()
        })
        .collect::<Vec<_>>()
        .join("\x1f")
        .into_bytes()
}

fn wrap_master_key(secret: &[u8], mk: &[u8; 32], kdf: &KdfParams, aad: &[u8]) -> Result<(String, String, String), String> {
    let mut salt = [0u8; 16];
    let mut nonce = [0u8; 12];
    rand_bytes(&mut salt)?;
    rand_bytes(&mut nonce)?;
    let mut kek = derive_kek(secret, &salt, kdf)?;
    let wrapped = aead_seal(&kek, &nonce, aad, mk)?;
    kek.zeroize();
    let b64 = base64::engine::general_purpose::STANDARD;
    Ok((b64.encode(salt), b64.encode(nonce), b64.encode(wrapped)))
}

fn unwrap_master_key(
    secret: &[u8],
    salt_b64: &str,
    nonce_b64: &str,
    wrapped_b64: &str,
    kdf: &KdfParams,
    aad: &[u8],
) -> Result<[u8; 32], String> {
    let b64 = base64::engine::general_purpose::STANDARD;
    let salt = b64.decode(salt_b64).map_err(|_| "盐值格式无效".to_string())?;
    let nonce_vec = b64.decode(nonce_b64).map_err(|_| "Nonce 格式无效".to_string())?;
    let wrapped = b64.decode(wrapped_b64).map_err(|_| "密文密钥格式无效".to_string())?;
    if nonce_vec.len() != 12 {
        return Err("Nonce 长度无效".to_string());
    }
    let mut nonce = [0u8; 12];
    nonce.copy_from_slice(&nonce_vec);
    let mut kek = derive_kek(secret, &salt, kdf)?;
    let plain = aead_open(&kek, &nonce, aad, &wrapped)?;
    kek.zeroize();
    if plain.len() != 32 {
        return Err("主密钥长度异常".to_string());
    }
    let mut mk = [0u8; 32];
    mk.copy_from_slice(&plain);
    Ok(mk)
}

pub fn create_vault_metadata(
    password: &str,
    encrypt_names: bool,
    questions: Vec<String>,
    answers: Vec<String>,
) -> Result<([u8; 32], VaultMetadata), String> {
    if password.is_empty() {
        return Err("保险柜主密码不能为空".to_string());
    }
    let kdf = KdfParams {
        alg: "argon2id".to_string(),
        m_cost: KDF_M_COST,
        t_cost: KDF_T_COST,
        p_cost: KDF_P_COST,
    };
    let mut mk = [0u8; 32];
    rand_bytes(&mut mk)?;
    let (salt, nonce, wrapped_key) = wrap_master_key(password.as_bytes(), &mk, &kdf, b"BSV1-PW")?;

    let qa_slot = if !questions.is_empty() && questions.len() == answers.len() {
        let mut norm_ans = normalize_answers(&answers);
        let (q_salt, q_nonce, q_wrapped) = wrap_master_key(&norm_ans, &mk, &kdf, b"BSV1-QA")?;
        norm_ans.zeroize();
        Some(QaSlot {
            questions,
            salt: q_salt,
            nonce: q_nonce,
            wrapped_key: q_wrapped,
        })
    } else {
        None
    };

    let meta = VaultMetadata {
        format: "bookstark-vault-v1".to_string(),
        encrypt_names,
        kdf,
        password_slot: PasswordSlot {
            salt,
            nonce,
            wrapped_key,
        },
        qa_slot,
    };
    Ok((mk, meta))
}

pub fn unlock_with_password(
    vault_id: &str,
    base_source_id: &str,
    root_path: &str,
    meta: VaultMetadata,
    password: &str,
) -> Result<(), String> {
    if meta.format != "bookstark-vault-v1" {
        return Err("不支持的保险柜格式版本".to_string());
    }
    let mk = unwrap_master_key(
        password.as_bytes(),
        &meta.password_slot.salt,
        &meta.password_slot.nonce,
        &meta.password_slot.wrapped_key,
        &meta.kdf,
        b"BSV1-PW",
    )
    .map_err(|_| "主密码错误，无法解锁保险柜".to_string())?;
    store_unlocked(vault_id, base_source_id, root_path, mk, meta);
    Ok(())
}

pub fn reset_password_with_qa(
    vault_id: &str,
    base_source_id: &str,
    root_path: &str,
    mut meta: VaultMetadata,
    answers: &[String],
    new_password: &str,
) -> Result<VaultMetadata, String> {
    if new_password.is_empty() {
        return Err("新主密码不能为空".to_string());
    }
    let qa = meta
        .qa_slot
        .as_ref()
        .ok_or_else(|| "该保险柜未设置安全问题，无法重置主密码".to_string())?;
    if answers.len() != qa.questions.len() {
        return Err("请完整回答全部安全问题".to_string());
    }
    let mut norm_ans = normalize_answers(answers);
    let mk = unwrap_master_key(
        &norm_ans,
        &qa.salt,
        &qa.nonce,
        &qa.wrapped_key,
        &meta.kdf,
        b"BSV1-QA",
    )
    .map_err(|_| "安全问题回答有误，请检查后重试".to_string())?;
    norm_ans.zeroize();

    let (salt, nonce, wrapped_key) =
        wrap_master_key(new_password.as_bytes(), &mk, &meta.kdf, b"BSV1-PW")?;
    meta.password_slot = PasswordSlot {
        salt,
        nonce,
        wrapped_key,
    };
    store_unlocked(vault_id, base_source_id, root_path, mk, meta.clone());
    Ok(meta)
}

pub fn change_password_with_old(
    vault_id: &str,
    old_password: &str,
    new_password: &str,
) -> Result<(String, String, VaultMetadata), String> {
    if new_password.is_empty() {
        return Err("新主密码不能为空".to_string());
    }
    VAULTS.with(|m| {
        let mut map = m.borrow_mut();
        let v = map
            .get_mut(vault_id)
            .ok_or_else(|| "保险柜未解锁".to_string())?;
        // Verify old password against current passwordSlot
        let _ = unwrap_master_key(
            old_password.as_bytes(),
            &v.metadata.password_slot.salt,
            &v.metadata.password_slot.nonce,
            &v.metadata.password_slot.wrapped_key,
            &v.metadata.kdf,
            b"BSV1-PW",
        )
        .map_err(|_| "当前主密码输入错误".to_string())?;

        let (salt, nonce, wrapped_key) =
            wrap_master_key(new_password.as_bytes(), &v.master_key, &v.metadata.kdf, b"BSV1-PW")?;
        v.metadata.password_slot = PasswordSlot {
            salt,
            nonce,
            wrapped_key,
        };
        Ok((
            v.base_source_id.clone(),
            v.root_path.clone(),
            v.metadata.clone(),
        ))
    })
}

pub fn store_unlocked(
    vault_id: &str,
    base_source_id: &str,
    root_path: &str,
    master_key: [u8; 32],
    metadata: VaultMetadata,
) {
    let file_key = hmac_derive(&master_key, b"bookstark-vault-file-v1");
    let name_key = hmac_derive(&master_key, b"bookstark-vault-name-v1");
    let name_iv_key = hmac_derive(&master_key, b"bookstark-vault-name-iv-v1");
    let unlocked = UnlockedVault {
        master_key,
        file_key,
        name_key,
        name_iv_key,
        encrypt_names: metadata.encrypt_names,
        base_source_id: base_source_id.to_string(),
        root_path: normalize_path(root_path),
        metadata,
    };
    VAULTS.with(|m| {
        m.borrow_mut().insert(vault_id.to_string(), unlocked);
    });
}

pub fn lock_vault(vault_id: &str) {
    VAULTS.with(|m| {
        m.borrow_mut().remove(vault_id);
    });
}

pub fn with_vault<T, F: FnOnce(&UnlockedVault) -> Result<T, String>>(
    vault_id: &str,
    f: F,
) -> Result<T, String> {
    VAULTS.with(|m| {
        let map = m.borrow();
        let v = map
            .get(vault_id)
            .ok_or_else(|| "保险柜已锁定，请先输入主密码解锁".to_string())?;
        f(v)
    })
}

// =========================================================================
// Filename & Path Transparent Encryption
// =========================================================================
impl UnlockedVault {
    pub fn encrypt_segment(&self, plain_name: &str) -> Result<String, String> {
        if !self.encrypt_names {
            return Ok(plain_name.to_string());
        }
        let mac_full = hmac_derive(&self.name_iv_key, plain_name.as_bytes());
        let mut nonce = [0u8; 12];
        nonce.copy_from_slice(&mac_full[..12]);
        let ct = aead_seal(&self.name_key, &nonce, b"BSV1-NAME", plain_name.as_bytes())?;
        let mut combined = Vec::with_capacity(12 + ct.len());
        combined.extend_from_slice(&nonce);
        combined.extend_from_slice(&ct);
        let b64 = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(&combined);
        Ok(format!("enc_{}", b64))
    }

    pub fn decrypt_segment(&self, cloud_name: &str) -> Option<String> {
        if !self.encrypt_names {
            return Some(cloud_name.to_string());
        }
        let encoded = cloud_name.strip_prefix("enc_")?;
        let raw = base64::engine::general_purpose::URL_SAFE_NO_PAD
            .decode(encoded.as_bytes())
            .ok()?;
        if raw.len() < 12 + TAG_LEN {
            return None;
        }
        let mut nonce = [0u8; 12];
        nonce.copy_from_slice(&raw[..12]);
        let plain = aead_open(&self.name_key, &nonce, b"BSV1-NAME", &raw[12..]).ok()?;
        String::from_utf8(plain).ok()
    }

    pub fn map_path_to_cloud(&self, rel_path: &str) -> Result<String, String> {
        let norm = normalize_path(rel_path);
        if norm == "/" {
            return Ok(self.root_path.clone());
        }
        let mut cloud_segs = Vec::new();
        for seg in norm.trim_start_matches('/').split('/') {
            cloud_segs.push(self.encrypt_segment(seg)?);
        }
        let joined = cloud_segs.join("/");
        if self.root_path == "/" {
            Ok(format!("/{}", joined))
        } else {
            Ok(format!("{}/{}", self.root_path, joined))
        }
    }

    pub fn encrypt_bytes(&self, plain: &[u8]) -> Result<Vec<u8>, String> {
        encrypt_chunked(&self.file_key, plain)
    }

    pub fn decrypt_bytes(&self, cipher: &[u8]) -> Result<Vec<u8>, String> {
        decrypt_chunked(&self.file_key, cipher)
    }

    pub fn decrypted_size(cipher_size: u64) -> u64 {
        if cipher_size <= 16 + TAG_LEN as u64 {
            return 0;
        }
        let body = cipher_size - 16;
        let full_chunk = (CHUNK_SIZE + TAG_LEN) as u64;
        let chunks = (body + full_chunk - 1) / full_chunk;
        body.saturating_sub(chunks * TAG_LEN as u64)
    }
}

pub fn encrypt_chunked(key: &[u8; 32], plain: &[u8]) -> Result<Vec<u8>, String> {
    let mut prefix = [0u8; 8];
    rand_bytes(&mut prefix)?;
    let num_chunks = if plain.is_empty() {
        1
    } else {
        (plain.len() + CHUNK_SIZE - 1) / CHUNK_SIZE
    };
    let mut out = Vec::with_capacity(16 + plain.len() + num_chunks * TAG_LEN);
    out.extend_from_slice(MAGIC_BSV1);
    out.extend_from_slice(&(CHUNK_SIZE as u32).to_le_bytes());
    out.extend_from_slice(&prefix);

    for idx in 0..num_chunks {
        let start = idx * CHUNK_SIZE;
        let end = ((idx + 1) * CHUNK_SIZE).min(plain.len());
        let slice = if plain.is_empty() { &[][..] } else { &plain[start..end] };
        let is_last: u8 = if idx + 1 == num_chunks { 1 } else { 0 };
        let mut nonce = [0u8; 12];
        nonce[..8].copy_from_slice(&prefix);
        nonce[8..12].copy_from_slice(&(idx as u32).to_le_bytes());
        let mut aad = [0u8; 9];
        aad[..4].copy_from_slice(MAGIC_BSV1);
        aad[4..8].copy_from_slice(&(idx as u32).to_le_bytes());
        aad[8] = is_last;
        let ct = aead_seal(key, &nonce, &aad, slice)?;
        out.extend_from_slice(&ct);
    }
    Ok(out)
}

pub fn decrypt_chunked(key: &[u8; 32], cipher: &[u8]) -> Result<Vec<u8>, String> {
    if cipher.len() < 16 + TAG_LEN || &cipher[..4] != MAGIC_BSV1 {
        return Err("无效的加密文件头（不是 BSV1 格式）".to_string());
    }
    let chunk_size = u32::from_le_bytes([cipher[4], cipher[5], cipher[6], cipher[7]]) as usize;
    if chunk_size == 0 || chunk_size > 4 * 1024 * 1024 {
        return Err("加密块大小异常".to_string());
    }
    let mut prefix = [0u8; 8];
    prefix.copy_from_slice(&cipher[8..16]);

    let body = &cipher[16..];
    let enc_chunk_len = chunk_size + TAG_LEN;
    let num_chunks = (body.len() + enc_chunk_len - 1) / enc_chunk_len;
    let mut out = Vec::with_capacity(body.len().saturating_sub(num_chunks * TAG_LEN));

    for idx in 0..num_chunks {
        let start = idx * enc_chunk_len;
        let end = ((idx + 1) * enc_chunk_len).min(body.len());
        let slice = &body[start..end];
        let is_last: u8 = if idx + 1 == num_chunks { 1 } else { 0 };
        let mut nonce = [0u8; 12];
        nonce[..8].copy_from_slice(&prefix);
        nonce[8..12].copy_from_slice(&(idx as u32).to_le_bytes());
        let mut aad = [0u8; 9];
        aad[..4].copy_from_slice(MAGIC_BSV1);
        aad[4..8].copy_from_slice(&(idx as u32).to_le_bytes());
        aad[8] = is_last;
        let pt = aead_open(key, &nonce, &aad, slice)?;
        out.extend_from_slice(&pt);
    }
    Ok(out)
}

// Portable single-file .bsenc encrypt / decrypt
pub fn bsenc_encrypt(password: &str, plain: &[u8]) -> Result<Vec<u8>, String> {
    if password.is_empty() {
        return Err("加密口令不能为空".to_string());
    }
    let kdf = KdfParams {
        alg: "argon2id".to_string(),
        m_cost: KDF_M_COST,
        t_cost: KDF_T_COST,
        p_cost: KDF_P_COST,
    };
    let mut salt = [0u8; 16];
    rand_bytes(&mut salt)?;
    let mut key = derive_kek(password.as_bytes(), &salt, &kdf)?;
    let body = encrypt_chunked(&key, plain)?;
    key.zeroize();
    let mut out = Vec::with_capacity(4 + 16 + body.len());
    out.extend_from_slice(MAGIC_BSE1);
    out.extend_from_slice(&salt);
    out.extend_from_slice(&body);
    Ok(out)
}

pub fn bsenc_decrypt(password: &str, cipher: &[u8]) -> Result<Vec<u8>, String> {
    if cipher.len() < 4 + 16 + 16 + TAG_LEN || &cipher[..4] != MAGIC_BSE1 {
        return Err("不是有效的 .bsenc 加密文件".to_string());
    }
    let kdf = KdfParams {
        alg: "argon2id".to_string(),
        m_cost: KDF_M_COST,
        t_cost: KDF_T_COST,
        p_cost: KDF_P_COST,
    };
    let salt = &cipher[4..20];
    let mut key = derive_kek(password.as_bytes(), salt, &kdf)?;
    let res = decrypt_chunked(&key, &cipher[20..]);
    key.zeroize();
    res
}

pub fn transform_listing(
    vault: &UnlockedVault,
    rel_dir: &str,
    raw_entries: Vec<FsEntry>,
    show_raw: bool,
) -> Vec<serde_json::Value> {
    let mut out = Vec::new();
    for entry in raw_entries {
        if entry.name == VAULT_HEADER_FILE && !show_raw {
            continue;
        }
        if show_raw {
            out.push(serde_json::json!({
                "name": entry.name,
                "cloudName": entry.name,
                "path": crate::types::join_path(rel_dir, &entry.name),
                "isDir": entry.is_dir,
                "size": entry.size,
                "modTime": entry.mod_time,
                "mime": "application/octet-stream",
                "isRawCipher": true,
            }));
            continue;
        }
        let Some(plain_name) = vault.decrypt_segment(&entry.name) else {
            continue;
        };
        let dec_size = if entry.is_dir {
            0
        } else {
            UnlockedVault::decrypted_size(entry.size)
        };
        let mime = if entry.is_dir {
            None
        } else {
            crate::types::guess_mime(&plain_name)
        };
        out.push(serde_json::json!({
            "name": plain_name,
            "cloudName": entry.name,
            "path": crate::types::join_path(rel_dir, &plain_name),
            "isDir": entry.is_dir,
            "size": dec_size,
            "cloudSize": entry.size,
            "modTime": entry.mod_time,
            "mime": mime,
            "encrypted": true,
        }));
    }
    out.sort_by(|a, b| {
        let ad = a["isDir"].as_bool().unwrap_or(false);
        let bd = b["isDir"].as_bool().unwrap_or(false);
        bd.cmp(&ad).then_with(|| {
            a["name"]
                .as_str()
                .unwrap_or("")
                .to_lowercase()
                .cmp(&b["name"].as_str().unwrap_or("").to_lowercase())
        })
    });
    out
}
