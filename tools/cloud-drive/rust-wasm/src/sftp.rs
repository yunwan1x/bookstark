use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::Arc;

use base64::Engine;
use russh::ChannelMsg;
use russh::client::{self, AuthResult, KeyboardInteractiveAuthResponse};
use russh::keys::{self, HashAlg, PrivateKeyWithHashAlg, PublicKeyBase64, PublicKeyOrCertificate};
use russh_sftp::client::SftpSession;
use russh_sftp::protocol::OpenFlags;
use serde::Deserialize;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::{mpsc, oneshot};

use crate::bridge::{
    BridgeHandle, BridgeKind, create_bridge, register_ssh_write_ack, remove_ssh_write_ack,
};
use crate::http_client::{close_dial, dial_tcp};
use crate::types::{FsEntry, FsReq, guess_mime, join_path, normalize_path, sort_entries};
use crate::{emit_bytes, emit_json};

#[derive(Deserialize, Clone)]
pub struct SftpConfig {
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub user: String,
    #[serde(default)]
    pub auth: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub passphrase: String,
    #[serde(default, rename = "basePath")]
    pub base_path: String,
}

#[derive(Deserialize)]
pub struct SshTunnelConfig {
    pub host: String,
    #[serde(default = "default_ssh_port")]
    pub port: u16,
    pub user: String,
    #[serde(default)]
    pub auth: String,
    #[serde(default)]
    pub password: String,
    #[serde(default)]
    pub key: String,
    #[serde(default)]
    pub passphrase: String,
    #[serde(rename = "targetHost")]
    pub target_host: String,
    #[serde(rename = "targetPort")]
    pub target_port: u16,
}

fn default_ssh_port() -> u16 {
    22
}

pub enum TunnelCmd {
    Input(Vec<u8>),
    Close(String),
}

struct TunnelSlot {
    bridge: BridgeHandle,
    cmd_tx: mpsc::UnboundedSender<TunnelCmd>,
    trust_tx: Option<oneshot::Sender<bool>>,
}

struct SftpConnSlot {
    sftp: Arc<SftpSession>,
    dial_id: String,
}

thread_local! {
    static TUNNELS: RefCell<HashMap<String, TunnelSlot>> = RefCell::new(HashMap::new());
    static SFTP_CONNS: RefCell<HashMap<String, SftpConnSlot>> = RefCell::new(HashMap::new());
    static SFTP_TRUST: RefCell<HashMap<String, oneshot::Sender<bool>>> = RefCell::new(HashMap::new());
}

struct ClientHandler {
    id: String,
    host: String,
    port: u16,
    is_tunnel: bool,
}

impl client::Handler for ClientHandler {
    type Error = russh::Error;

    async fn check_server_key(
        &mut self,
        server_public_key: &PublicKeyOrCertificate,
    ) -> Result<bool, Self::Error> {
        let pk = match server_public_key {
            PublicKeyOrCertificate::PublicKey { key, .. } => key.clone(),
            PublicKeyOrCertificate::Certificate(cert) => cert.public_key().clone().into(),
        };
        let raw_bytes = pk.public_key_bytes();
        let b64 = base64::engine::general_purpose::STANDARD.encode(&raw_bytes);
        let fp = pk.fingerprint(HashAlg::Sha256).to_string();
        let alg = pk.algorithm().as_str().to_string();

        let (tx, rx) = oneshot::channel();
        if self.is_tunnel {
            TUNNELS.with(|m| {
                if let Some(slot) = m.borrow_mut().get_mut(&self.id) {
                    slot.trust_tx = Some(tx);
                }
            });
        } else {
            SFTP_TRUST.with(|m| {
                m.borrow_mut().insert(self.id.clone(), tx);
            });
        }

        emit_json(
            &self.id,
            "host-key",
            serde_json::json!({
                "host": self.host,
                "port": self.port,
                "algorithm": alg,
                "fingerprint": fp,
                "key": b64,
            }),
        );
        Ok(matches!(rx.await, Ok(true)))
    }
}

pub fn handle_ssh_trust(id: &str, accept: bool) {
    let mut handled = false;
    TUNNELS.with(|m| {
        if let Some(slot) = m.borrow_mut().get_mut(id) {
            if let Some(tx) = slot.trust_tx.take() {
                let _ = tx.send(accept);
                handled = true;
            }
        }
    });
    if !handled {
        SFTP_TRUST.with(|m| {
            if let Some(tx) = m.borrow_mut().remove(id) {
                let _ = tx.send(accept);
            }
        });
    }
}

pub fn close_sftp_session(session_id: &str) {
    let removed = SFTP_CONNS.with(|m| m.borrow_mut().remove(session_id));
    if let Some(slot) = removed {
        close_dial(&slot.dial_id);
    }
}

async fn authenticate_handle(
    handle: &mut client::Handle<ClientHandler>,
    user: &str,
    auth: &str,
    password: &str,
    key: &str,
    passphrase: &str,
) -> Result<(), String> {
    let authed = if auth == "key" {
        let pass = if passphrase.is_empty() {
            None
        } else {
            Some(passphrase)
        };
        let key_pair = keys::decode_secret_key(key, pass)
            .map_err(|_| "无法解析 SSH 私钥，请检查格式和口令".to_string())?;
        let best_hash = handle
            .best_supported_rsa_hash()
            .await
            .ok()
            .flatten()
            .flatten();
        let priv_with_hash = PrivateKeyWithHashAlg::new(Arc::new(key_pair), best_hash);
        match handle.authenticate_publickey(user, priv_with_hash).await {
            Ok(AuthResult::Success) => true,
            Ok(_) => false,
            Err(err) => return Err(format!("SSH 认证失败：{}", err)),
        }
    } else {
        match handle.authenticate_password(user, password).await {
            Ok(AuthResult::Success) => true,
            Ok(_) => match handle.authenticate_keyboard_interactive_start(user, None).await {
                Ok(KeyboardInteractiveAuthResponse::Success) => true,
                Ok(KeyboardInteractiveAuthResponse::InfoRequest { prompts, .. })
                    if prompts.len() == 1 && !prompts[0].echo =>
                {
                    matches!(
                        handle
                            .authenticate_keyboard_interactive_respond(vec![password.to_string()])
                            .await,
                        Ok(KeyboardInteractiveAuthResponse::Success)
                    )
                }
                _ => false,
            },
            Err(err) => return Err(format!("SSH 认证失败：{}", err)),
        }
    };
    if !authed {
        return Err("SSH 认证被拒绝，请检查用户名、密码或私钥".to_string());
    }
    Ok(())
}

async fn ensure_sftp(session_id: &str, cfg: &SftpConfig) -> Result<Arc<SftpSession>, String> {
    if let Some(existing) = SFTP_CONNS.with(|m| m.borrow().get(session_id).map(|s| s.sftp.clone())) {
        return Ok(existing);
    }
    let (dial_id, stream) = dial_tcp(session_id, cfg.host.trim(), cfg.port).await?;
    let mut russh_cfg = client::Config::default();
    russh_cfg.keepalive_interval = None;
    russh_cfg.inactivity_timeout = None;

    let handler = ClientHandler {
        id: session_id.to_string(),
        host: cfg.host.trim().to_string(),
        port: cfg.port,
        is_tunnel: false,
    };

    let mut handle = match client::connect_stream(Arc::new(russh_cfg), stream, handler).await {
        Ok(h) => h,
        Err(err) => {
            close_dial(&dial_id);
            let msg = err.to_string();
            if msg.contains("UnknownKey") || msg.contains("unknown") {
                return Err("SFTP 主机密钥未确认".to_string());
            }
            return Err(format!("SFTP 握手失败：{}", msg));
        }
    };

    if let Err(e) = authenticate_handle(
        &mut handle,
        &cfg.user,
        &cfg.auth,
        &cfg.password,
        &cfg.key,
        &cfg.passphrase,
    )
    .await
    {
        close_dial(&dial_id);
        return Err(e);
    }

    let channel = match handle.channel_open_session().await {
        Ok(ch) => ch,
        Err(err) => {
            close_dial(&dial_id);
            return Err(format!("无法打开 SFTP 通道：{}", err));
        }
    };
    if let Err(err) = channel.request_subsystem(true, "sftp").await {
        close_dial(&dial_id);
        return Err(format!("服务器不支持 SFTP 子系统：{}", err));
    }
    let sftp = match SftpSession::new(channel.into_stream()).await {
        Ok(s) => Arc::new(s),
        Err(err) => {
            close_dial(&dial_id);
            return Err(format!("初始化 SFTP 会话失败：{}", err));
        }
    };

    // Keep handle alive by spawning a lightweight holder until dial closes
    let _handle_guard = Arc::new(handle);
    SFTP_CONNS.with(|m| {
        m.borrow_mut().insert(
            session_id.to_string(),
            SftpConnSlot {
                sftp: sftp.clone(),
                dial_id,
            },
        );
    });
    Ok(sftp)
}

fn sftp_full_path(cfg: &SftpConfig, rel_path: &str) -> String {
    let bp = cfg.base_path.trim();
    let base = if bp.is_empty() { "/" } else { bp };
    let rel = normalize_path(rel_path);
    if rel == "/" {
        normalize_path(base)
    } else if base == "/" {
        rel
    } else {
        normalize_path(&format!("{}/{}", base.trim_end_matches('/'), rel.trim_start_matches('/')))
    }
}

pub async fn handle_req(session_id: &str, cfg: &SftpConfig, req: FsReq) -> Result<serde_json::Value, String> {
    let sftp = ensure_sftp(session_id, cfg).await?;
    let res = match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let target = sftp_full_path(cfg, &rel);
            let dir = sftp
                .read_dir(&target)
                .await
                .map_err(|e| format!("SFTP 列目录失败：{}", e))?;
            let mut entries = Vec::new();
            for item in dir {
                let name = item.file_name();
                if name == "." || name == ".." {
                    continue;
                }
                let meta = item.metadata();
                let is_dir = meta.is_dir();
                let size = if is_dir { 0 } else { meta.size.unwrap_or(0) };
                let mod_time = meta.mtime.unwrap_or(0) as i64;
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
            sort_entries(&mut entries);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let target = sftp_full_path(cfg, &rel);
            let mut f = sftp
                .open_with_flags(
                    &target,
                    OpenFlags::CREATE | OpenFlags::TRUNCATE | OpenFlags::WRITE,
                )
                .await
                .map_err(|e| format!("SFTP 打开写入失败：{}", e))?;
            f.write_all(&req.data)
                .await
                .map_err(|e| format!("SFTP 写入失败：{}", e))?;
            let _ = f.shutdown().await;
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let target = sftp_full_path(cfg, &rel);
            sftp.create_dir(&target)
                .await
                .map_err(|e| format!("SFTP 创建目录失败：{}", e))?;
            Ok(serde_json::json!({ "path": rel }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            sftp.rename(sftp_full_path(cfg, &src), sftp_full_path(cfg, &dst))
                .await
                .map_err(|e| format!("SFTP 重命名失败：{}", e))?;
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let target = sftp_full_path(cfg, &rel);
            if sftp.remove_file(&target).await.is_err() {
                sftp.remove_dir(&target)
                    .await
                    .map_err(|e| format!("SFTP 删除失败：{}", e))?;
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    };
    if res.is_err() {
        // Drop broken connection so next call reconnects cleanly
        if matches!(&res, Err(m) if m.contains("closed") || m.contains("EOF") || m.contains("Broken")) {
            close_sftp_session(session_id);
        }
    }
    res
}

pub async fn read_file(
    session_id: &str,
    cfg: &SftpConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let sftp = ensure_sftp(session_id, cfg).await?;
    let rel = normalize_path(path);
    let target = sftp_full_path(cfg, &rel);
    let total = sftp
        .metadata(&target)
        .await
        .ok()
        .and_then(|m| m.size)
        .unwrap_or(0);
    let mut f = sftp
        .open(&target)
        .await
        .map_err(|e| format!("SFTP 打开文件失败：{}", e))?;
    let limit = if max_bytes == 0 { usize::MAX } else { max_bytes };
    let mut out = Vec::new();
    let mut tmp = vec![0u8; 32 * 1024];
    let mut truncated = false;
    loop {
        let n = f
            .read(&mut tmp)
            .await
            .map_err(|e| format!("SFTP 读取失败：{}", e))?;
        if n == 0 {
            break;
        }
        if out.len() + n > limit {
            let take = limit.saturating_sub(out.len());
            out.extend_from_slice(&tmp[..take]);
            truncated = true;
            break;
        }
        out.extend_from_slice(&tmp[..n]);
    }
    let final_total = if total > 0 { total } else { out.len() as u64 };
    Ok((out, final_total, truncated))
}

// =========================================================================
// SSH Jump Tunnel (direct-tcpip) for SOCKS/SSH proxy transport layer
// =========================================================================
pub fn start_ssh_tunnel(id: String, cfg: SshTunnelConfig) {
    let exists = TUNNELS.with(|m| m.borrow().contains_key(&id));
    if exists {
        return;
    }
    register_ssh_write_ack(&id);
    let (bridge_handle, stream) = create_bridge(BridgeKind::Ssh {
        session_id: id.clone(),
    });
    let (cmd_tx, cmd_rx) = mpsc::unbounded_channel();
    TUNNELS.with(|m| {
        m.borrow_mut().insert(
            id.clone(),
            TunnelSlot {
                bridge: bridge_handle,
                cmd_tx,
                trust_tx: None,
            },
        );
    });
    wasm_bindgen_futures::spawn_local(async move {
        let reason = run_ssh_tunnel(id.clone(), cfg, stream, cmd_rx).await;
        cleanup_tunnel(&id, &reason);
    });
}

fn cleanup_tunnel(id: &str, reason: &str) {
    let removed = TUNNELS.with(|m| m.borrow_mut().remove(id));
    if let Some(slot) = removed {
        slot.bridge.close();
        remove_ssh_write_ack(id);
        emit_json(id, "closed", serde_json::json!({ "reason": reason }));
    }
}

pub fn push_tunnel_data(id: &str, data: Vec<u8>) {
    TUNNELS.with(|m| {
        if let Some(slot) = m.borrow().get(id) {
            slot.bridge.push_inbound(data);
        }
    });
}

pub fn send_tunnel_cmd(id: &str, cmd: TunnelCmd) {
    TUNNELS.with(|m| {
        if let Some(slot) = m.borrow().get(id) {
            let _ = slot.cmd_tx.send(cmd);
        }
    });
}

async fn run_ssh_tunnel(
    id: String,
    cfg: SshTunnelConfig,
    stream: crate::bridge::BridgeStream,
    mut cmd_rx: mpsc::UnboundedReceiver<TunnelCmd>,
) -> String {
    if cfg.target_host.trim().is_empty() || cfg.target_port == 0 {
        return "SSH 隧道目标地址无效".to_string();
    }
    let mut russh_cfg = client::Config::default();
    russh_cfg.keepalive_interval = None;
    russh_cfg.inactivity_timeout = None;
    let handler = ClientHandler {
        id: id.clone(),
        host: cfg.host.clone(),
        port: cfg.port,
        is_tunnel: true,
    };
    let mut handle = match client::connect_stream(Arc::new(russh_cfg), stream, handler).await {
        Ok(h) => h,
        Err(err) => {
            let msg = err.to_string();
            if msg.contains("UnknownKey") || msg.contains("unknown") {
                return "SSH 跳板主机密钥未确认".to_string();
            }
            return format!("SSH 跳板握手失败：{}", msg);
        }
    };
    if let Err(e) = authenticate_handle(
        &mut handle,
        &cfg.user,
        &cfg.auth,
        &cfg.password,
        &cfg.key,
        &cfg.passphrase,
    )
    .await
    {
        return e;
    }

    let mut channel = match handle
        .channel_open_direct_tcpip(
            cfg.target_host.clone(),
            cfg.target_port as u32,
            "127.0.0.1".to_string(),
            0,
        )
        .await
    {
        Ok(ch) => ch,
        Err(err) => {
            return format!(
                "SSH 跳板无法转发到 {}:{}（{}）",
                cfg.target_host, cfg.target_port, err
            );
        }
    };
    emit_json(&id, "tunnel-connected", serde_json::json!({}));

    loop {
        tokio::select! {
            msg = channel.wait() => {
                match msg {
                    Some(ChannelMsg::Data { data }) => {
                        if !data.is_empty() {
                            emit_bytes(&id, "tunnel-output", &data);
                        }
                    }
                    Some(ChannelMsg::Eof) | Some(ChannelMsg::Close) | None => {
                        let _ = handle.disconnect(russh::Disconnect::ByApplication, "", "en").await;
                        return "SSH 转发通道已关闭".to_string();
                    }
                    _ => {}
                }
            }
            cmd = cmd_rx.recv() => {
                match cmd {
                    Some(TunnelCmd::Input(bytes)) => {
                        if !bytes.is_empty() && channel.data(&bytes[..]).await.is_err() {
                            let _ = handle.disconnect(russh::Disconnect::ByApplication, "", "en").await;
                            return "SSH 转发写入失败".to_string();
                        }
                        emit_json(&id, "input-ack", serde_json::json!({}));
                    }
                    Some(TunnelCmd::Close(reason)) => {
                        let _ = channel.eof().await;
                        let _ = handle.disconnect(russh::Disconnect::ByApplication, "", "en").await;
                        return reason;
                    }
                    None => {
                        let _ = handle.disconnect(russh::Disconnect::ByApplication, "", "en").await;
                        return "SSH 转发连接已断开".to_string();
                    }
                }
            }
        }
    }
}
