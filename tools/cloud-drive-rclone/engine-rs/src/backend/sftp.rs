use crate::config::reveal_or_plain;
use crate::error::{EngineError, Result};
use crate::net::{BookStarkTcp, CancelToken, DataSource, MAX_BROWSER_DOWNLOAD};
use crate::util::{join_path, parent_path, random_bytes, unix_secs_to_iso};
use aes::{Aes128, Aes256};
use base64::engine::general_purpose::STANDARD;
use base64::Engine;
use ctr::cipher::{KeyIvInit, StreamCipher};
use ed25519_dalek::{Signature as EdSig, Signer as _, VerifyingKey as EdVerifyingKey};
use hmac::{Hmac, Mac};
use p256::ecdsa::{Signature as P256Sig, SigningKey as P256SigningKey, VerifyingKey as P256VerifyingKey};
use rsa::pkcs1v15::{Signature as RsaSig, SigningKey as RsaSigningKey, VerifyingKey as RsaVerifyingKey};
use rsa::{BigUint, RsaPublicKey};
use sha2::{Digest, Sha256, Sha512};
use signature::Verifier;
use ssh_key::private::KeypairData;
use ssh_key::{PrivateKey, PublicKey};
use std::collections::BTreeMap;
use x25519_dalek::{EphemeralSecret, PublicKey as X25519Public};

use super::Item;

type Aes128Ctr = ctr::Ctr128BE<Aes128>;
type Aes256Ctr = ctr::Ctr128BE<Aes256>;
type HmacSha256 = Hmac<Sha256>;
type HmacSha512 = Hmac<Sha512>;

// SSH message numbers
const SSH_MSG_DISCONNECT: u8 = 1;
const SSH_MSG_IGNORE: u8 = 2;
const SSH_MSG_DEBUG: u8 = 4;
const SSH_MSG_SERVICE_REQUEST: u8 = 5;
const SSH_MSG_SERVICE_ACCEPT: u8 = 6;
const SSH_MSG_EXT_INFO: u8 = 7;
const SSH_MSG_KEXINIT: u8 = 20;
const SSH_MSG_NEWKEYS: u8 = 21;
const SSH_MSG_KEX_ECDH_INIT: u8 = 30;
const SSH_MSG_KEX_ECDH_REPLY: u8 = 31;
const SSH_MSG_USERAUTH_REQUEST: u8 = 50;
const SSH_MSG_USERAUTH_FAILURE: u8 = 51;
const SSH_MSG_USERAUTH_SUCCESS: u8 = 52;
const SSH_MSG_USERAUTH_BANNER: u8 = 53;
const SSH_MSG_GLOBAL_REQUEST: u8 = 80;
const SSH_MSG_REQUEST_FAILURE: u8 = 82;
const SSH_MSG_CHANNEL_OPEN: u8 = 90;
const SSH_MSG_CHANNEL_OPEN_CONFIRMATION: u8 = 91;
const SSH_MSG_CHANNEL_OPEN_FAILURE: u8 = 92;
const SSH_MSG_CHANNEL_WINDOW_ADJUST: u8 = 93;
const SSH_MSG_CHANNEL_DATA: u8 = 94;
const SSH_MSG_CHANNEL_EXTENDED_DATA: u8 = 95;
const SSH_MSG_CHANNEL_EOF: u8 = 96;
const SSH_MSG_CHANNEL_CLOSE: u8 = 97;
const SSH_MSG_CHANNEL_REQUEST: u8 = 98;
const SSH_MSG_CHANNEL_SUCCESS: u8 = 99;
const SSH_MSG_CHANNEL_FAILURE: u8 = 100;

// SFTP v3 packet types
const SSH_FXP_INIT: u8 = 1;
const SSH_FXP_VERSION: u8 = 2;
const SSH_FXP_OPEN: u8 = 3;
const SSH_FXP_CLOSE: u8 = 4;
const SSH_FXP_READ: u8 = 5;
const SSH_FXP_WRITE: u8 = 6;
const SSH_FXP_OPENDIR: u8 = 11;
const SSH_FXP_READDIR: u8 = 12;
const SSH_FXP_REMOVE: u8 = 13;
const SSH_FXP_MKDIR: u8 = 14;
const SSH_FXP_RMDIR: u8 = 15;
const SSH_FXP_REALPATH: u8 = 16;
const SSH_FXP_STAT: u8 = 17;
const SSH_FXP_RENAME: u8 = 18;
const SSH_FXP_STATUS: u8 = 101;
const SSH_FXP_HANDLE: u8 = 102;
const SSH_FXP_DATA: u8 = 103;
const SSH_FXP_NAME: u8 = 104;
const SSH_FXP_ATTRS: u8 = 105;

const SSH_FX_OK: u32 = 0;
const SSH_FX_EOF: u32 = 1;
const SSH_FX_NO_SUCH_FILE: u32 = 2;
const SSH_FX_PERMISSION_DENIED: u32 = 3;

const SSH_FXF_READ: u32 = 0x01;
const SSH_FXF_WRITE: u32 = 0x02;
const SSH_FXF_CREAT: u32 = 0x08;
const SSH_FXF_TRUNC: u32 = 0x10;
const SSH_FXF_EXCL: u32 = 0x20;

const CLIENT_IDENT: &str = "SSH-2.0-BookStarkCloudDrive_3.0";

enum CipherState {
    None,
    Aes256Ctr(Aes256Ctr),
    Aes128Ctr(Aes128Ctr),
}

impl CipherState {
    fn apply(&mut self, data: &mut [u8]) {
        match self {
            Self::None => {}
            Self::Aes256Ctr(c) => c.apply_keystream(data),
            Self::Aes128Ctr(c) => c.apply_keystream(data),
        }
    }
    fn block_size(&self) -> usize {
        match self {
            Self::None => 8,
            Self::Aes256Ctr(_) | Self::Aes128Ctr(_) => 16,
        }
    }
}

enum MacState {
    None,
    HmacSha256([u8; 32]),
    HmacSha512([u8; 64]),
}

impl MacState {
    fn mac_len(&self) -> usize {
        match self {
            Self::None => 0,
            Self::HmacSha256(_) => 32,
            Self::HmacSha512(_) => 64,
        }
    }

    fn compute(&self, seq: u32, packet: &[u8]) -> Vec<u8> {
        match self {
            Self::None => Vec::new(),
            Self::HmacSha256(key) => {
                let mut m = HmacSha256::new_from_slice(key).unwrap();
                m.update(&seq.to_be_bytes());
                m.update(packet);
                m.finalize().into_bytes().to_vec()
            }
            Self::HmacSha512(key) => {
                let mut m = HmacSha512::new_from_slice(key).unwrap();
                m.update(&seq.to_be_bytes());
                m.update(packet);
                m.finalize().into_bytes().to_vec()
            }
        }
    }
}

pub struct SftpBackend {
    remote_name: String,
    tcp: BookStarkTcp,
    c2s_cipher: CipherState,
    s2c_cipher: CipherState,
    c2s_mac: MacState,
    s2c_mac: MacState,
    c2s_seq: u32,
    s2c_seq: u32,
    remote_channel: u32,
    remote_window: u32,
    remote_max_pkt: u32,
    local_window: u32,
    sftp_buf: Vec<u8>,
    req_id: u32,
    base_dir: String,
    pub pinned_host_key: Option<String>,
}

impl SftpBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let host = values
            .get("host")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("SFTP 缺少主机地址"))?;
        let port: u16 = values
            .get("port")
            .and_then(|s| s.trim().parse().ok())
            .unwrap_or(22);
        let user = values
            .get("user")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("SFTP 缺少用户名"))?;
        let pass = values
            .get("pass")
            .map(|s| reveal_or_plain(s))
            .unwrap_or_default();
        let key_pem = values
            .get("key_pem")
            .map(|s| s.replace("\\n", "\n"))
            .unwrap_or_default();
        let key_pass = values
            .get("key_file_pass")
            .map(|s| reveal_or_plain(s))
            .unwrap_or_default();
        let host_keys = values.get("host_keys").cloned().unwrap_or_default();
        let pin_host_key = values
            .get("pin_host_key")
            .is_some_and(|v| v.eq_ignore_ascii_case("true"));
        let root_opt = values
            .get("bookstark_root")
            .map(|s| s.trim().to_string())
            .unwrap_or_default();

        let tcp = BookStarkTcp::connect(host, port, cancel).await?;
        let mut sftp = Self {
            remote_name,
            tcp,
            c2s_cipher: CipherState::None,
            s2c_cipher: CipherState::None,
            c2s_mac: MacState::None,
            s2c_mac: MacState::None,
            c2s_seq: 0,
            s2c_seq: 0,
            remote_channel: 0,
            remote_window: 0,
            remote_max_pkt: 32768,
            local_window: 2 * 1024 * 1024,
            sftp_buf: Vec::new(),
            req_id: 1,
            base_dir: String::new(),
            pinned_host_key: None,
        };

        let session_id = sftp.handshake(&host_keys, pin_host_key, cancel).await?;
        sftp.authenticate(&session_id, user, &pass, &key_pem, &key_pass, cancel)
            .await?;
        sftp.open_sftp_subsystem(cancel).await?;

        // Resolve root path
        let resolved_home = sftp.realpath(".", cancel).await.unwrap_or_else(|_| "/".to_string());
        sftp.base_dir = if root_opt.is_empty() {
            resolved_home
        } else if root_opt.starts_with('/') {
            root_opt.trim_end_matches('/').to_string()
        } else {
            format!("{}/{}", resolved_home.trim_end_matches('/'), root_opt.trim_matches('/'))
        };
        if sftp.base_dir.is_empty() {
            sftp.base_dir = "/".to_string();
        }
        Ok(sftp)
    }

    fn remote_path(&self, rel: &str) -> String {
        let clean = rel.trim_matches('/');
        if clean.is_empty() {
            self.base_dir.clone()
        } else if self.base_dir == "/" {
            format!("/{clean}")
        } else {
            format!("{}/{clean}", self.base_dir.trim_end_matches('/'))
        }
    }

    async fn read_ident(&mut self, cancel: &CancelToken) -> Result<String> {
        let mut line = Vec::new();
        for _ in 0..64 {
            line.clear();
            loop {
                let mut b = [0u8; 1];
                self.tcp.read_exact(&mut b, cancel).await?;
                if b[0] == b'\n' {
                    break;
                }
                if b[0] != b'\r' {
                    line.push(b[0]);
                }
                if line.len() > 512 {
                    return Err(EngineError::internal("ssh ident line too long"));
                }
            }
            let s = String::from_utf8_lossy(&line).to_string();
            if s.starts_with("SSH-") {
                return Ok(s);
            }
        }
        Err(EngineError::internal("missing ssh server identification"))
    }

    async fn send_packet(&mut self, payload: &[u8], cancel: &CancelToken) -> Result<()> {
        let block = self.c2s_cipher.block_size();
        let min_len = 4 + 1 + payload.len() + 4;
        let pad_extra = (block - (min_len % block)) % block;
        let pad_len = (4 + pad_extra) as u8;
        let pkt_len = (1 + payload.len() + pad_len as usize) as u32;

        let mut raw = Vec::with_capacity(4 + pkt_len as usize);
        raw.extend_from_slice(&pkt_len.to_be_bytes());
        raw.push(pad_len);
        raw.extend_from_slice(payload);
        let pad = random_bytes(pad_len as usize)?;
        raw.extend_from_slice(&pad);

        let mac = self.c2s_mac.compute(self.c2s_seq, &raw);
        self.c2s_seq = self.c2s_seq.wrapping_add(1);
        self.c2s_cipher.apply(&mut raw);
        raw.extend_from_slice(&mac);
        self.tcp.write_all(&raw, cancel).await
    }

    async fn recv_packet(&mut self, cancel: &CancelToken) -> Result<Vec<u8>> {
        let block = self.s2c_cipher.block_size();
        let mut first = vec![0u8; block];
        self.tcp.read_exact(&mut first, cancel).await?;
        self.s2c_cipher.apply(&mut first);

        let pkt_len = u32::from_be_bytes(first[0..4].try_into().unwrap()) as usize;
        if pkt_len < 2 || pkt_len > 1024 * 1024 {
            return Err(EngineError::internal("ssh invalid packet length"));
        }
        let total = 4 + pkt_len;
        let mut full = Vec::with_capacity(total);
        full.extend_from_slice(&first);
        if total > block {
            let mut rest = vec![0u8; total - block];
            self.tcp.read_exact(&mut rest, cancel).await?;
            self.s2c_cipher.apply(&mut rest);
            full.extend_from_slice(&rest);
        }
        let mac_len = self.s2c_mac.mac_len();
        if mac_len > 0 {
            let mut got_mac = vec![0u8; mac_len];
            self.tcp.read_exact(&mut got_mac, cancel).await?;
            let expect = self.s2c_mac.compute(self.s2c_seq, &full);
            if !ct_eq(&got_mac, &expect) {
                return Err(EngineError::internal("ssh mac verification failed"));
            }
        }
        self.s2c_seq = self.s2c_seq.wrapping_add(1);

        let pad_len = full[4] as usize;
        if 5 + pad_len > full.len() {
            return Err(EngineError::internal("ssh invalid padding"));
        }
        Ok(full[5..full.len() - pad_len].to_vec())
    }

    async fn recv_app_packet(&mut self, cancel: &CancelToken) -> Result<Vec<u8>> {
        loop {
            let pkt = self.recv_packet(cancel).await?;
            if pkt.is_empty() {
                continue;
            }
            match pkt[0] {
                SSH_MSG_IGNORE | SSH_MSG_DEBUG | SSH_MSG_EXT_INFO | SSH_MSG_USERAUTH_BANNER => {
                    continue
                }
                SSH_MSG_GLOBAL_REQUEST => {
                    // Reply failure if want_reply=true
                    let mut r = SshReader::new(&pkt[1..]);
                    let _ = r.read_bytes();
                    if r.read_u8().unwrap_or(0) != 0 {
                        let _ = self.send_packet(&[SSH_MSG_REQUEST_FAILURE], cancel).await;
                    }
                    continue;
                }
                SSH_MSG_DISCONNECT => {
                    return Err(EngineError::internal("ssh disconnected by server"));
                }
                _ => return Ok(pkt),
            }
        }
    }

    async fn handshake(
        &mut self,
        expected_host_keys: &str,
        pin_host_key: bool,
        cancel: &CancelToken,
    ) -> Result<[u8; 32]> {
        self.tcp
            .write_all(format!("{CLIENT_IDENT}\r\n").as_bytes(), cancel)
            .await?;
        let server_ident = self.read_ident(cancel).await?;

        // Build client KEXINIT
        let cookie = random_bytes(16)?;
        let mut c_kex = SshWriter::new();
        c_kex.write_u8(SSH_MSG_KEXINIT);
        c_kex.write_raw(&cookie);
        c_kex.write_str("curve25519-sha256,curve25519-sha256@libssh.org");
        c_kex.write_str("ssh-ed25519,rsa-sha2-512,rsa-sha2-256,ecdsa-sha2-nistp256");
        c_kex.write_str("aes256-ctr,aes128-ctr");
        c_kex.write_str("aes256-ctr,aes128-ctr");
        c_kex.write_str("hmac-sha2-256,hmac-sha2-512");
        c_kex.write_str("hmac-sha2-256,hmac-sha2-512");
        c_kex.write_str("none");
        c_kex.write_str("none");
        c_kex.write_str("");
        c_kex.write_str("");
        c_kex.write_u8(0); // first_kex_packet_follows
        c_kex.write_u32(0);
        let client_kexinit = c_kex.into_bytes();
        self.send_packet(&client_kexinit, cancel).await?;

        // Receive server KEXINIT
        let server_kexinit = self.recv_app_packet(cancel).await?;
        if server_kexinit.first() != Some(&SSH_MSG_KEXINIT) {
            return Err(EngineError::internal("ssh expected kexinit"));
        }
        let mut sr = SshReader::new(&server_kexinit[17..]);
        let s_kex = sr.read_str()?;
        let s_host_algs = sr.read_str()?;
        let s_enc_c2s = sr.read_str()?;
        let s_enc_s2c = sr.read_str()?;
        let s_mac_c2s = sr.read_str()?;
        let s_mac_s2c = sr.read_str()?;

        let _kex_alg = negotiate(
            &["curve25519-sha256", "curve25519-sha256@libssh.org"],
            &s_kex,
        )
        .ok_or_else(|| EngineError::public("SFTP 服务器不支持 curve25519-sha256 密钥交换"))?;
        let _host_alg = negotiate(
            &[
                "ssh-ed25519",
                "rsa-sha2-512",
                "rsa-sha2-256",
                "ecdsa-sha2-nistp256",
            ],
            &s_host_algs,
        )
        .ok_or_else(|| EngineError::public("SFTP 服务器不支持常见主机公钥算法"))?;
        let enc_c2s = negotiate(&["aes256-ctr", "aes128-ctr"], &s_enc_c2s)
            .ok_or_else(|| EngineError::public("SFTP 服务器不支持 AES-CTR 加密"))?;
        let enc_s2c = negotiate(&["aes256-ctr", "aes128-ctr"], &s_enc_s2c)
            .ok_or_else(|| EngineError::public("SFTP 服务器不支持 AES-CTR 加密"))?;
        let mac_c2s = negotiate(&["hmac-sha2-256", "hmac-sha2-512"], &s_mac_c2s)
            .ok_or_else(|| EngineError::public("SFTP 服务器不支持 HMAC-SHA2"))?;
        let mac_s2c = negotiate(&["hmac-sha2-256", "hmac-sha2-512"], &s_mac_s2c)
            .ok_or_else(|| EngineError::public("SFTP 服务器不支持 HMAC-SHA2"))?;

        // Ephemeral X25519
        let client_secret = EphemeralSecret::random_from_rng(rand_core::OsRng);
        let client_pub = X25519Public::from(&client_secret);
        let q_c = client_pub.as_bytes();

        let mut init_pkt = SshWriter::new();
        init_pkt.write_u8(SSH_MSG_KEX_ECDH_INIT);
        init_pkt.write_bytes(q_c);
        self.send_packet(&init_pkt.into_bytes(), cancel).await?;

        let reply = self.recv_app_packet(cancel).await?;
        if reply.first() != Some(&SSH_MSG_KEX_ECDH_REPLY) {
            return Err(EngineError::internal("ssh expected kex reply"));
        }
        let mut rr = SshReader::new(&reply[1..]);
        let k_s = rr.read_bytes()?;
        let q_s = rr.read_bytes()?;
        let sig_blob = rr.read_bytes()?;
        if q_s.len() != 32 {
            return Err(EngineError::internal("ssh invalid server ecdh pubkey"));
        }
        let server_pub_arr: [u8; 32] = q_s.as_slice().try_into().unwrap();
        let shared = client_secret.diffie_hellman(&X25519Public::from(server_pub_arr));
        let k_mpint = encode_mpint(shared.as_bytes());

        // Exchange hash H
        let mut hw = SshWriter::new();
        hw.write_str(CLIENT_IDENT);
        hw.write_str(&server_ident);
        hw.write_bytes(&client_kexinit);
        hw.write_bytes(&server_kexinit);
        hw.write_bytes(&k_s);
        hw.write_bytes(q_c);
        hw.write_bytes(&q_s);
        hw.write_raw(&k_mpint);
        let exchange_hash: [u8; 32] = Sha256::digest(&hw.into_bytes()).into();

        // Verify host key & signature
        verify_host_key_and_sig(&k_s, &sig_blob, &exchange_hash, expected_host_keys, pin_host_key, &mut self.pinned_host_key)?;

        // Exchange NEWKEYS
        self.send_packet(&[SSH_MSG_NEWKEYS], cancel).await?;
        let nk = self.recv_app_packet(cancel).await?;
        if nk.first() != Some(&SSH_MSG_NEWKEYS) {
            return Err(EngineError::internal("ssh expected newkeys"));
        }

        // Derive session keys (RFC 4253 Section 7.2)
        let c2s_iv = derive_key(&k_mpint, &exchange_hash, b'A', &exchange_hash, 16);
        let s2c_iv = derive_key(&k_mpint, &exchange_hash, b'B', &exchange_hash, 16);
        let c2s_key_len = if enc_c2s == "aes256-ctr" { 32 } else { 16 };
        let s2c_key_len = if enc_s2c == "aes256-ctr" { 32 } else { 16 };
        let c2s_enc_key = derive_key(&k_mpint, &exchange_hash, b'C', &exchange_hash, c2s_key_len);
        let s2c_enc_key = derive_key(&k_mpint, &exchange_hash, b'D', &exchange_hash, s2c_key_len);
        let c2s_mac_len = if mac_c2s == "hmac-sha2-512" { 64 } else { 32 };
        let s2c_mac_len = if mac_s2c == "hmac-sha2-512" { 64 } else { 32 };
        let c2s_mac_key = derive_key(&k_mpint, &exchange_hash, b'E', &exchange_hash, c2s_mac_len);
        let s2c_mac_key = derive_key(&k_mpint, &exchange_hash, b'F', &exchange_hash, s2c_mac_len);

        self.c2s_cipher = if enc_c2s == "aes256-ctr" {
            CipherState::Aes256Ctr(Aes256Ctr::new(c2s_enc_key.as_slice().into(), c2s_iv.as_slice().into()))
        } else {
            CipherState::Aes128Ctr(Aes128Ctr::new(c2s_enc_key.as_slice().into(), c2s_iv.as_slice().into()))
        };
        self.s2c_cipher = if enc_s2c == "aes256-ctr" {
            CipherState::Aes256Ctr(Aes256Ctr::new(s2c_enc_key.as_slice().into(), s2c_iv.as_slice().into()))
        } else {
            CipherState::Aes128Ctr(Aes128Ctr::new(s2c_enc_key.as_slice().into(), s2c_iv.as_slice().into()))
        };
        self.c2s_mac = if mac_c2s == "hmac-sha2-512" {
            MacState::HmacSha512(c2s_mac_key.try_into().unwrap())
        } else {
            MacState::HmacSha256(c2s_mac_key.try_into().unwrap())
        };
        self.s2c_mac = if mac_s2c == "hmac-sha2-512" {
            MacState::HmacSha512(s2c_mac_key.try_into().unwrap())
        } else {
            MacState::HmacSha256(s2c_mac_key.try_into().unwrap())
        };

        Ok(exchange_hash)
    }

    async fn authenticate(
        &mut self,
        session_id: &[u8; 32],
        user: &str,
        pass: &str,
        key_pem: &str,
        key_pass: &str,
        cancel: &CancelToken,
    ) -> Result<()> {
        let mut req = SshWriter::new();
        req.write_u8(SSH_MSG_SERVICE_REQUEST);
        req.write_str("ssh-userauth");
        self.send_packet(&req.into_bytes(), cancel).await?;
        let resp = self.recv_app_packet(cancel).await?;
        if resp.first() != Some(&SSH_MSG_SERVICE_ACCEPT) {
            return Err(EngineError::internal("ssh userauth service rejected"));
        }

        if !key_pem.trim().is_empty() {
            if self.try_publickey_auth(session_id, user, key_pem, key_pass, cancel).await? {
                return Ok(());
            }
        }

        if !pass.is_empty() {
            let mut pw = SshWriter::new();
            pw.write_u8(SSH_MSG_USERAUTH_REQUEST);
            pw.write_str(user);
            pw.write_str("ssh-connection");
            pw.write_str("password");
            pw.write_u8(0);
            pw.write_str(pass);
            self.send_packet(&pw.into_bytes(), cancel).await?;
            let r = self.recv_app_packet(cancel).await?;
            if r.first() == Some(&SSH_MSG_USERAUTH_SUCCESS) {
                return Ok(());
            }
        }

        Err(EngineError::internal("401 ssh authentication failed"))
    }

    async fn try_publickey_auth(
        &mut self,
        session_id: &[u8; 32],
        user: &str,
        key_pem: &str,
        key_pass: &str,
        cancel: &CancelToken,
    ) -> Result<bool> {
        let mut pk = PrivateKey::from_openssh(key_pem.trim())
            .map_err(|_| EngineError::public("无法解析 SSH 私钥，请确认使用 OpenSSH 格式"))?;
        if pk.is_encrypted() {
            if key_pass.is_empty() {
                return Err(EngineError::public("SSH 私钥已加密，请填写私钥口令"));
            }
            pk = pk
                .decrypt(key_pass)
                .map_err(|_| EngineError::public("SSH 私钥口令错误"))?;
        }

        let pub_blob = pk
            .public_key()
            .to_bytes()
            .map_err(|e| EngineError::internal(format!("ssh pubkey encode: {e}")))?;

        let (sig_alg, sig_bytes) = sign_userauth(&pk, session_id, user, &pub_blob)?;

        let mut req = SshWriter::new();
        req.write_u8(SSH_MSG_USERAUTH_REQUEST);
        req.write_str(user);
        req.write_str("ssh-connection");
        req.write_str("publickey");
        req.write_u8(1);
        req.write_str(sig_alg);
        req.write_bytes(&pub_blob);
        req.write_bytes(&sig_bytes);
        self.send_packet(&req.into_bytes(), cancel).await?;

        let r = self.recv_app_packet(cancel).await?;
        match r.first() {
            Some(&SSH_MSG_USERAUTH_SUCCESS) => Ok(true),
            Some(&SSH_MSG_USERAUTH_FAILURE) => Ok(false),
            _ => Err(EngineError::internal("ssh unexpected userauth response")),
        }
    }

    async fn open_sftp_subsystem(&mut self, cancel: &CancelToken) -> Result<()> {
        let mut open = SshWriter::new();
        open.write_u8(SSH_MSG_CHANNEL_OPEN);
        open.write_str("session");
        open.write_u32(0); // sender channel
        open.write_u32(self.local_window);
        open.write_u32(32768);
        self.send_packet(&open.into_bytes(), cancel).await?;

        let resp = self.recv_app_packet(cancel).await?;
        match resp.first() {
            Some(&SSH_MSG_CHANNEL_OPEN_CONFIRMATION) => {
                let mut r = SshReader::new(&resp[1..]);
                let _rec = r.read_u32()?;
                self.remote_channel = r.read_u32()?;
                self.remote_window = r.read_u32()?;
                self.remote_max_pkt = r.read_u32()?.clamp(4096, 32768);
            }
            Some(&SSH_MSG_CHANNEL_OPEN_FAILURE) => {
                return Err(EngineError::internal("ssh channel open rejected"));
            }
            _ => return Err(EngineError::internal("ssh unexpected channel open response")),
        }

        let mut sub = SshWriter::new();
        sub.write_u8(SSH_MSG_CHANNEL_REQUEST);
        sub.write_u32(self.remote_channel);
        sub.write_str("subsystem");
        sub.write_u8(1); // want reply
        sub.write_str("sftp");
        self.send_packet(&sub.into_bytes(), cancel).await?;

        loop {
            let r = self.recv_app_packet(cancel).await?;
            match r.first() {
                Some(&SSH_MSG_CHANNEL_SUCCESS) => break,
                Some(&SSH_MSG_CHANNEL_FAILURE) => {
                    return Err(EngineError::public("服务器未启用 SFTP 子系统"));
                }
                Some(&SSH_MSG_CHANNEL_WINDOW_ADJUST) => {
                    let mut rd = SshReader::new(&r[1..]);
                    let _ = rd.read_u32();
                    if let Ok(add) = rd.read_u32() {
                        self.remote_window = self.remote_window.saturating_add(add);
                    }
                }
                _ => {}
            }
        }

        // Send SSH_FXP_INIT (version 3)
        let mut init = SshWriter::new();
        init.write_u8(SSH_FXP_INIT);
        init.write_u32(3);
        self.sftp_send(&init.into_bytes(), cancel).await?;
        let ver = self.sftp_recv(cancel).await?;
        if ver.first() != Some(&SSH_FXP_VERSION) {
            return Err(EngineError::internal("sftp expected version reply"));
        }
        Ok(())
    }

    async fn channel_send(&mut self, data: &[u8], cancel: &CancelToken) -> Result<()> {
        let mut offset = 0;
        while offset < data.len() {
            while self.remote_window == 0 {
                self.pump_channel_once(cancel).await?;
            }
            let max = (self.remote_max_pkt as usize).min(self.remote_window as usize);
            let n = (data.len() - offset).min(max);
            let mut pkt = SshWriter::new();
            pkt.write_u8(SSH_MSG_CHANNEL_DATA);
            pkt.write_u32(self.remote_channel);
            pkt.write_bytes(&data[offset..offset + n]);
            self.send_packet(&pkt.into_bytes(), cancel).await?;
            self.remote_window -= n as u32;
            offset += n;
        }
        Ok(())
    }

    async fn pump_channel_once(&mut self, cancel: &CancelToken) -> Result<()> {
        let pkt = self.recv_app_packet(cancel).await?;
        match pkt.first() {
            Some(&SSH_MSG_CHANNEL_DATA) => {
                let mut r = SshReader::new(&pkt[1..]);
                let _chan = r.read_u32()?;
                let payload = r.read_bytes()?;
                self.local_window = self.local_window.saturating_sub(payload.len() as u32);
                self.sftp_buf.extend_from_slice(&payload);
                if self.local_window < 1024 * 1024 {
                    let add = 2 * 1024 * 1024 - self.local_window;
                    let mut adj = SshWriter::new();
                    adj.write_u8(SSH_MSG_CHANNEL_WINDOW_ADJUST);
                    adj.write_u32(self.remote_channel);
                    adj.write_u32(add);
                    self.send_packet(&adj.into_bytes(), cancel).await?;
                    self.local_window += add;
                }
            }
            Some(&SSH_MSG_CHANNEL_WINDOW_ADJUST) => {
                let mut r = SshReader::new(&pkt[1..]);
                let _ = r.read_u32();
                if let Ok(add) = r.read_u32() {
                    self.remote_window = self.remote_window.saturating_add(add);
                }
            }
            Some(&SSH_MSG_CHANNEL_EXTENDED_DATA) => {}
            Some(&SSH_MSG_CHANNEL_EOF) | Some(&SSH_MSG_CHANNEL_CLOSE) => {
                return Err(EngineError::internal("sftp channel closed"));
            }
            _ => {}
        }
        Ok(())
    }

    async fn sftp_send(&mut self, body: &[u8], cancel: &CancelToken) -> Result<()> {
        let mut framed = Vec::with_capacity(4 + body.len());
        framed.extend_from_slice(&(body.len() as u32).to_be_bytes());
        framed.extend_from_slice(body);
        self.channel_send(&framed, cancel).await
    }

    async fn sftp_recv(&mut self, cancel: &CancelToken) -> Result<Vec<u8>> {
        while self.sftp_buf.len() < 4 {
            self.pump_channel_once(cancel).await?;
        }
        let len = u32::from_be_bytes(self.sftp_buf[0..4].try_into().unwrap()) as usize;
        if len == 0 || len > 4 * 1024 * 1024 {
            return Err(EngineError::internal("sftp invalid frame length"));
        }
        while self.sftp_buf.len() < 4 + len {
            self.pump_channel_once(cancel).await?;
        }
        let out = self.sftp_buf[4..4 + len].to_vec();
        self.sftp_buf.drain(0..4 + len);
        Ok(out)
    }

    fn next_id(&mut self) -> u32 {
        let id = self.req_id;
        self.req_id = self.req_id.wrapping_add(1);
        id
    }

    async fn realpath(&mut self, path: &str, cancel: &CancelToken) -> Result<String> {
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_REALPATH);
        w.write_u32(id);
        w.write_str(path);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let resp = self.sftp_recv(cancel).await?;
        if resp.first() == Some(&SSH_FXP_NAME) {
            let mut r = SshReader::new(&resp[1..]);
            let _rid = r.read_u32()?;
            let count = r.read_u32()?;
            if count > 0 {
                return r.read_str();
            }
        }
        Err(parse_sftp_status(&resp))
    }

    async fn close_handle(&mut self, handle: &[u8], cancel: &CancelToken) {
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_CLOSE);
        w.write_u32(id);
        w.write_bytes(handle);
        if self.sftp_send(&w.into_bytes(), cancel).await.is_ok() {
            let _ = self.sftp_recv(cancel).await;
        }
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let target = self.remote_path(folder);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_OPENDIR);
        w.write_u32(id);
        w.write_str(&target);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let resp = self.sftp_recv(cancel).await?;
        if resp.first() != Some(&SSH_FXP_HANDLE) {
            return Err(parse_sftp_status(&resp));
        }
        let mut hr = SshReader::new(&resp[1..]);
        let _ = hr.read_u32()?;
        let handle = hr.read_bytes()?;

        let mut items = Vec::new();
        loop {
            let rid = self.next_id();
            let mut rw = SshWriter::new();
            rw.write_u8(SSH_FXP_READDIR);
            rw.write_u32(rid);
            rw.write_bytes(&handle);
            self.sftp_send(&rw.into_bytes(), cancel).await?;
            let r = self.sftp_recv(cancel).await?;
            if r.first() == Some(&SSH_FXP_STATUS) {
                let code = status_code(&r);
                if code == SSH_FX_EOF {
                    break;
                }
                self.close_handle(&handle, cancel).await;
                return Err(parse_sftp_status(&r));
            }
            if r.first() != Some(&SSH_FXP_NAME) {
                break;
            }
            let mut nr = SshReader::new(&r[1..]);
            let _ = nr.read_u32()?;
            let count = nr.read_u32()?;
            for _ in 0..count {
                let filename = nr.read_str()?;
                let _longname = nr.read_str()?;
                let attrs = read_attrs(&mut nr)?;
                if filename == "." || filename == ".." {
                    continue;
                }
                let is_dir = (attrs.perm & 0o170000) == 0o040000;
                items.push(Item {
                    path: join_path(folder, &filename),
                    name: filename,
                    remote: self.remote_name.clone(),
                    size: if is_dir { -1 } else { attrs.size as i64 },
                    dir: is_dir,
                    time: unix_secs_to_iso(attrs.mtime as i64),
                });
            }
        }
        self.close_handle(&handle, cancel).await;
        Ok(items)
    }

    pub async fn stat_exists(&mut self, path: &str, cancel: &CancelToken) -> Result<bool> {
        let target = self.remote_path(path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_STAT);
        w.write_u32(id);
        w.write_str(&target);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        match r.first() {
            Some(&SSH_FXP_ATTRS) => Ok(true),
            Some(&SSH_FXP_STATUS) if status_code(&r) == SSH_FX_NO_SUCH_FILE => Ok(false),
            _ => Err(parse_sftp_status(&r)),
        }
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
        let mut acc = String::new();
        for part in parts {
            acc = join_path(&acc, part);
            if self.stat_exists(&acc, cancel).await? {
                continue;
            }
            let target = self.remote_path(&acc);
            let id = self.next_id();
            let mut w = SshWriter::new();
            w.write_u8(SSH_FXP_MKDIR);
            w.write_u32(id);
            w.write_str(&target);
            w.write_u32(0); // empty attrs
            self.sftp_send(&w.into_bytes(), cancel).await?;
            let r = self.sftp_recv(cancel).await?;
            if status_code(&r) != SSH_FX_OK {
                return Err(parse_sftp_status(&r));
            }
        }
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent = parent_path(path);
        if !parent.is_empty() {
            self.mkdir(parent, cancel).await?;
        }
        if self.stat_exists(path, cancel).await? {
            return Err(EngineError::public("目标文件已存在"));
        }
        let target = self.remote_path(path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_OPEN);
        w.write_u32(id);
        w.write_str(&target);
        w.write_u32(SSH_FXF_WRITE | SSH_FXF_CREAT | SSH_FXF_TRUNC | SSH_FXF_EXCL);
        w.write_u32(0);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        if r.first() != Some(&SSH_FXP_HANDLE) {
            return Err(parse_sftp_status(&r));
        }
        let mut hr = SshReader::new(&r[1..]);
        let _ = hr.read_u32()?;
        let handle = hr.read_bytes()?;

        source.reset();
        let mut offset = 0u64;
        loop {
            let chunk = source.read_chunk(32 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            let wid = self.next_id();
            let mut ww = SshWriter::new();
            ww.write_u8(SSH_FXP_WRITE);
            ww.write_u32(wid);
            ww.write_bytes(&handle);
            ww.write_u64(offset);
            ww.write_bytes(&chunk);
            self.sftp_send(&ww.into_bytes(), cancel).await?;
            let wr = self.sftp_recv(cancel).await?;
            if status_code(&wr) != SSH_FX_OK {
                self.close_handle(&handle, cancel).await;
                return Err(parse_sftp_status(&wr));
            }
            offset += chunk.len() as u64;
        }
        self.close_handle(&handle, cancel).await;
        Ok(())
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let target = self.remote_path(path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_OPEN);
        w.write_u32(id);
        w.write_str(&target);
        w.write_u32(SSH_FXF_READ);
        w.write_u32(0);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        if r.first() != Some(&SSH_FXP_HANDLE) {
            return Err(parse_sftp_status(&r));
        }
        let mut hr = SshReader::new(&r[1..]);
        let _ = hr.read_u32()?;
        let handle = hr.read_bytes()?;

        let mut out = Vec::new();
        let mut offset = 0u64;
        loop {
            let rid = self.next_id();
            let mut rw = SshWriter::new();
            rw.write_u8(SSH_FXP_READ);
            rw.write_u32(rid);
            rw.write_bytes(&handle);
            rw.write_u64(offset);
            rw.write_u32(32 * 1024);
            self.sftp_send(&rw.into_bytes(), cancel).await?;
            let dr = self.sftp_recv(cancel).await?;
            match dr.first() {
                Some(&SSH_FXP_DATA) => {
                    let mut rr = SshReader::new(&dr[1..]);
                    let _ = rr.read_u32()?;
                    let data = rr.read_bytes()?;
                    if data.is_empty() {
                        break;
                    }
                    if out.len() + data.len() > MAX_BROWSER_DOWNLOAD {
                        self.close_handle(&handle, cancel).await;
                        return Err(EngineError::public("浏览器单次下载限 128 MiB"));
                    }
                    offset += data.len() as u64;
                    out.extend_from_slice(&data);
                }
                Some(&SSH_FXP_STATUS) if status_code(&dr) == SSH_FX_EOF => break,
                _ => {
                    self.close_handle(&handle, cancel).await;
                    return Err(parse_sftp_status(&dr));
                }
            }
        }
        self.close_handle(&handle, cancel).await;
        Ok(out)
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let target = self.remote_path(path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_REMOVE);
        w.write_u32(id);
        w.write_str(&target);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        if status_code(&r) != SSH_FX_OK {
            return Err(parse_sftp_status(&r));
        }
        Ok(())
    }

    pub async fn rmdir(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let target = self.remote_path(path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_RMDIR);
        w.write_u32(id);
        w.write_str(&target);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        if status_code(&r) != SSH_FX_OK {
            return Err(parse_sftp_status(&r));
        }
        Ok(())
    }

    pub async fn rename_path(&mut self, old_path: &str, new_path: &str, cancel: &CancelToken) -> Result<()> {
        if self.stat_exists(new_path, cancel).await? {
            return Err(EngineError::public("目标已存在同名文件或文件夹"));
        }
        let old_target = self.remote_path(old_path);
        let new_target = self.remote_path(new_path);
        let id = self.next_id();
        let mut w = SshWriter::new();
        w.write_u8(SSH_FXP_RENAME);
        w.write_u32(id);
        w.write_str(&old_target);
        w.write_str(&new_target);
        self.sftp_send(&w.into_bytes(), cancel).await?;
        let r = self.sftp_recv(cancel).await?;
        if status_code(&r) != SSH_FX_OK {
            return Err(parse_sftp_status(&r));
        }
        Ok(())
    }

    pub fn close(&mut self) {
        self.tcp.close();
    }
}

struct SftpAttrs {
    size: u64,
    perm: u32,
    mtime: u32,
}

fn read_attrs(r: &mut SshReader<'_>) -> Result<SftpAttrs> {
    let flags = r.read_u32()?;
    let mut attrs = SftpAttrs {
        size: 0,
        perm: 0,
        mtime: 0,
    };
    if flags & 0x01 != 0 {
        attrs.size = r.read_u64()?;
    }
    if flags & 0x02 != 0 {
        let _uid = r.read_u32()?;
        let _gid = r.read_u32()?;
    }
    if flags & 0x04 != 0 {
        attrs.perm = r.read_u32()?;
    }
    if flags & 0x08 != 0 {
        let _atime = r.read_u32()?;
        attrs.mtime = r.read_u32()?;
    }
    if flags & 0x80000000 != 0 {
        let ext_count = r.read_u32()?;
        for _ in 0..ext_count {
            let _ = r.read_bytes()?;
            let _ = r.read_bytes()?;
        }
    }
    Ok(attrs)
}

fn status_code(resp: &[u8]) -> u32 {
    if resp.len() >= 9 && resp[0] == SSH_FXP_STATUS {
        u32::from_be_bytes(resp[5..9].try_into().unwrap())
    } else {
        99
    }
}

fn parse_sftp_status(resp: &[u8]) -> EngineError {
    match status_code(resp) {
        SSH_FX_NO_SUCH_FILE => EngineError::NotFound,
        SSH_FX_PERMISSION_DENIED => EngineError::internal("403 permission denied"),
        c => EngineError::internal(format!("sftp status {c}")),
    }
}

fn verify_host_key_and_sig(
    key_blob: &[u8],
    sig_blob: &[u8],
    exchange_hash: &[u8; 32],
    expected_host_keys: &str,
    pin_host_key: bool,
    pinned_out: &mut Option<String>,
) -> Result<()> {
    let mut kr = SshReader::new(key_blob);
    let key_type = kr.read_str()?;

    // Verify signature on exchange_hash
    let mut sr = SshReader::new(sig_blob);
    let sig_alg = sr.read_str()?;
    let sig_raw = sr.read_bytes()?;

    match sig_alg.as_str() {
        "ssh-ed25519" => {
            let pk_bytes = kr.read_bytes()?;
            let vk = EdVerifyingKey::from_bytes(
                &pk_bytes
                    .as_slice()
                    .try_into()
                    .map_err(|_| EngineError::internal("host key bad ed25519 len"))?,
            )
            .map_err(|_| EngineError::internal("host key bad ed25519"))?;
            let sig = EdSig::from_slice(&sig_raw)
                .map_err(|_| EngineError::internal("host key bad ed25519 sig"))?;
            vk.verify(exchange_hash, &sig)
                .map_err(|_| EngineError::internal("host key ed25519 verify failed"))?;
        }
        "rsa-sha2-256" | "rsa-sha2-512" => {
            let e_bytes = kr.read_bytes()?;
            let n_bytes = kr.read_bytes()?;
            let pubkey = RsaPublicKey::new(
                BigUint::from_bytes_be(&n_bytes),
                BigUint::from_bytes_be(&e_bytes),
            )
            .map_err(|_| EngineError::internal("host key bad rsa"))?;
            let sig = RsaSig::try_from(sig_raw.as_slice())
                .map_err(|_| EngineError::internal("host key bad rsa sig"))?;
            if sig_alg == "rsa-sha2-256" {
                RsaVerifyingKey::<Sha256>::new(pubkey)
                    .verify(exchange_hash, &sig)
                    .map_err(|_| EngineError::internal("host key rsa256 verify failed"))?;
            } else {
                RsaVerifyingKey::<Sha512>::new(pubkey)
                    .verify(exchange_hash, &sig)
                    .map_err(|_| EngineError::internal("host key rsa512 verify failed"))?;
            }
        }
        "ecdsa-sha2-nistp256" => {
            let _curve = kr.read_str()?;
            let q = kr.read_bytes()?;
            let vk = P256VerifyingKey::from_sec1_bytes(&q)
                .map_err(|_| EngineError::internal("host key bad p256"))?;
            let mut sig_r = SshReader::new(&sig_raw);
            let r_bytes = sig_r.read_bytes()?;
            let s_bytes = sig_r.read_bytes()?;
            let r_raw = trim_mpint(&r_bytes);
            let s_raw = trim_mpint(&s_bytes);
            let mut fixed = [0u8; 64];
            copy_right_aligned(r_raw, &mut fixed[..32])?;
            copy_right_aligned(s_raw, &mut fixed[32..])?;
            let sig = P256Sig::from_slice(&fixed)
                .map_err(|_| EngineError::internal("host key bad p256 sig"))?;
            vk.verify(exchange_hash, &sig)
                .map_err(|_| EngineError::internal("host key p256 verify failed"))?;
        }
        _ => return Err(EngineError::internal(format!("unsupported host key sig {sig_alg}"))),
    }

    let formatted = format!("{key_type} {}", STANDARD.encode(key_blob));
    let configured = expected_host_keys.trim();
    if configured.is_empty() {
        if pin_host_key {
            *pinned_out = Some(formatted);
        }
        return Ok(());
    }

    // Match against any configured public key line/entry
    for token in configured.split(|c| c == '\n' || c == ';') {
        let line = token.trim();
        if line.is_empty() {
            continue;
        }
        if let Ok(pk) = PublicKey::from_openssh(line) {
            if let Ok(bytes) = pk.to_bytes() {
                if bytes == key_blob {
                    return Ok(());
                }
            }
        }
        // Also compare raw `type base64`
        let mut parts = line.split_whitespace();
        if let (Some(t), Some(b64)) = (parts.next(), parts.next()) {
            if t == key_type && STANDARD.decode(b64).ok().as_deref() == Some(key_blob) {
                return Ok(());
            }
        }
    }
    Err(EngineError::internal("host key mismatch"))
}

fn sign_userauth(
    pk: &PrivateKey,
    session_id: &[u8; 32],
    user: &str,
    pub_blob: &[u8],
) -> Result<(&'static str, Vec<u8>)> {
    let alg: &'static str = match pk.key_data() {
        KeypairData::Ed25519(_) => "ssh-ed25519",
        KeypairData::Rsa(_) => "rsa-sha2-512",
        KeypairData::Ecdsa(_) => "ecdsa-sha2-nistp256",
        _ => return Err(EngineError::public("暂不支持该类型的 SSH 私钥，请使用 Ed25519 / RSA / ECDSA P-256")),
    };

    let mut msg = SshWriter::new();
    msg.write_bytes(session_id);
    msg.write_u8(SSH_MSG_USERAUTH_REQUEST);
    msg.write_str(user);
    msg.write_str("ssh-connection");
    msg.write_str("publickey");
    msg.write_u8(1);
    msg.write_str(alg);
    msg.write_bytes(pub_blob);
    let to_sign = msg.into_bytes();

    let sig_raw = match pk.key_data() {
        KeypairData::Ed25519(kp) => {
            let signing = ed25519_dalek::SigningKey::from_bytes(kp.private.as_ref());
            signing.sign(&to_sign).to_bytes().to_vec()
        }
        KeypairData::Rsa(kp) => {
            let rsa_priv = rsa::RsaPrivateKey::try_from(kp)
                .map_err(|_| EngineError::public("无法加载 RSA 私钥"))?;
            let signing = RsaSigningKey::<Sha512>::new(rsa_priv);
            use signature::SignatureEncoding;
            signing.sign(&to_sign).to_vec()
        }
        KeypairData::Ecdsa(ssh_key::private::EcdsaKeypair::NistP256 { private, .. }) => {
            let signing = P256SigningKey::from_bytes(private.as_slice().into())
                .map_err(|_| EngineError::public("无法加载 ECDSA P-256 私钥"))?;
            let sig: P256Sig = signing.sign(&to_sign);
            let bytes = sig.to_bytes();
            let mut sw = SshWriter::new();
            sw.write_raw(&encode_mpint(&bytes[..32]));
            sw.write_raw(&encode_mpint(&bytes[32..]));
            sw.into_bytes()
        }
        _ => return Err(EngineError::public("暂不支持该 SSH 私钥曲线")),
    };

    let mut sw = SshWriter::new();
    sw.write_str(alg);
    sw.write_bytes(&sig_raw);
    Ok((alg, sw.into_bytes()))
}

fn negotiate<'a>(ours: &[&'a str], server_list: &str) -> Option<&'a str> {
    let server: Vec<&str> = server_list.split(',').collect();
    ours.iter().copied().find(|alg| server.contains(alg))
}

fn derive_key(k_mpint: &[u8], h: &[u8], letter: u8, session_id: &[u8], needed: usize) -> Vec<u8> {
    let mut out = Vec::new();
    let mut d = Sha256::new();
    d.update(k_mpint);
    d.update(h);
    d.update([letter]);
    d.update(session_id);
    out.extend_from_slice(&d.finalize());
    while out.len() < needed {
        let mut d2 = Sha256::new();
        d2.update(k_mpint);
        d2.update(h);
        d2.update(&out);
        out.extend_from_slice(&d2.finalize());
    }
    out.truncate(needed);
    out
}

fn encode_mpint(bytes: &[u8]) -> Vec<u8> {
    let stripped = trim_mpint(bytes);
    if stripped.is_empty() {
        return 0u32.to_be_bytes().to_vec();
    }
    let need_zero = (stripped[0] & 0x80) != 0;
    let len = stripped.len() + usize::from(need_zero);
    let mut out = Vec::with_capacity(4 + len);
    out.extend_from_slice(&(len as u32).to_be_bytes());
    if need_zero {
        out.push(0);
    }
    out.extend_from_slice(stripped);
    out
}

fn trim_mpint(bytes: &[u8]) -> &[u8] {
    let mut i = 0;
    while i < bytes.len() && bytes[i] == 0 {
        i += 1;
    }
    &bytes[i..]
}

fn copy_right_aligned(src: &[u8], dst: &mut [u8]) -> Result<()> {
    if src.len() > dst.len() {
        return Err(EngineError::internal("mpint overflow"));
    }
    let offset = dst.len() - src.len();
    dst[offset..].copy_from_slice(src);
    Ok(())
}

fn ct_eq(a: &[u8], b: &[u8]) -> bool {
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for (x, y) in a.iter().zip(b.iter()) {
        diff |= x ^ y;
    }
    diff == 0
}

struct SshWriter {
    buf: Vec<u8>,
}

impl SshWriter {
    fn new() -> Self {
        Self { buf: Vec::new() }
    }
    fn write_u8(&mut self, v: u8) {
        self.buf.push(v);
    }
    fn write_u32(&mut self, v: u32) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }
    fn write_u64(&mut self, v: u64) {
        self.buf.extend_from_slice(&v.to_be_bytes());
    }
    fn write_raw(&mut self, b: &[u8]) {
        self.buf.extend_from_slice(b);
    }
    fn write_bytes(&mut self, b: &[u8]) {
        self.write_u32(b.len() as u32);
        self.buf.extend_from_slice(b);
    }
    fn write_str(&mut self, s: &str) {
        self.write_bytes(s.as_bytes());
    }
    fn into_bytes(self) -> Vec<u8> {
        self.buf
    }
}

struct SshReader<'a> {
    data: &'a [u8],
    pos: usize,
}

impl<'a> SshReader<'a> {
    fn new(data: &'a [u8]) -> Self {
        Self { data, pos: 0 }
    }
    fn read_u8(&mut self) -> Result<u8> {
        if self.pos + 1 > self.data.len() {
            return Err(EngineError::internal("ssh truncated u8"));
        }
        let v = self.data[self.pos];
        self.pos += 1;
        Ok(v)
    }
    fn read_u32(&mut self) -> Result<u32> {
        if self.pos + 4 > self.data.len() {
            return Err(EngineError::internal("ssh truncated u32"));
        }
        let v = u32::from_be_bytes(self.data[self.pos..self.pos + 4].try_into().unwrap());
        self.pos += 4;
        Ok(v)
    }
    fn read_u64(&mut self) -> Result<u64> {
        if self.pos + 8 > self.data.len() {
            return Err(EngineError::internal("ssh truncated u64"));
        }
        let v = u64::from_be_bytes(self.data[self.pos..self.pos + 8].try_into().unwrap());
        self.pos += 8;
        Ok(v)
    }
    fn read_bytes(&mut self) -> Result<Vec<u8>> {
        let len = self.read_u32()? as usize;
        if self.pos + len > self.data.len() {
            return Err(EngineError::internal("ssh truncated bytes"));
        }
        let out = self.data[self.pos..self.pos + len].to_vec();
        self.pos += len;
        Ok(out)
    }
    fn read_str(&mut self) -> Result<String> {
        let b = self.read_bytes()?;
        Ok(String::from_utf8_lossy(&b).into_owned())
    }
}
