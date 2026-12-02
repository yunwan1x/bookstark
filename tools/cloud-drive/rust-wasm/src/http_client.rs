use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::{AtomicU64, Ordering};

use rustls::client::UnbufferedClientConnection;
use rustls::client::danger::{HandshakeSignatureValid, ServerCertVerified, ServerCertVerifier};
use rustls::unbuffered::{ConnectionState, EncodeError, EncryptError, UnbufferedStatus};
use rustls::{ClientConfig, DigitallySignedStruct, RootCertStore, SignatureScheme};
use rustls_pki_types::{CertificateDer, ServerName, UnixTime};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::sync::oneshot;
use url::Url;

use crate::bridge::{
    BridgeHandle, BridgeKind, BridgeStream, create_bridge, register_dial_write_ack,
    remove_dial_write_ack,
};
use crate::emit_json;

struct DialSlot {
    bridge: BridgeHandle,
    open_tx: Option<oneshot::Sender<Result<(), String>>>,
}

static DIAL_SEQ: AtomicU64 = AtomicU64::new(1);

thread_local! {
    static DIALS: RefCell<HashMap<String, DialSlot>> = RefCell::new(HashMap::new());
}

pub fn handle_dial_open(dial_id: &str, ok: bool, err: String) {
    DIALS.with(|m| {
        if let Some(slot) = m.borrow_mut().get_mut(dial_id) {
            if let Some(tx) = slot.open_tx.take() {
                let _ = tx.send(if ok { Ok(()) } else { Err(err) });
            }
        }
    });
}

pub fn handle_dial_data(dial_id: &str, data: Vec<u8>) {
    DIALS.with(|m| {
        if let Some(slot) = m.borrow().get(dial_id) {
            slot.bridge.push_inbound(data);
        }
    });
}

pub fn handle_dial_close(dial_id: &str) {
    let removed = DIALS.with(|m| m.borrow_mut().remove(dial_id));
    if let Some(slot) = removed {
        if let Some(tx) = slot.open_tx {
            let _ = tx.send(Err("TCP 连接已关闭".to_string()));
        }
        slot.bridge.close();
        remove_dial_write_ack(dial_id);
    }
}

pub async fn dial_tcp(
    session_id: &str,
    host: &str,
    port: u16,
) -> Result<(String, BridgeStream), String> {
    let dial_id = format!("d-{}", DIAL_SEQ.fetch_add(1, Ordering::Relaxed));
    register_dial_write_ack(&dial_id);
    let (bridge_handle, stream) = create_bridge(BridgeKind::Dial {
        dial_id: dial_id.clone(),
    });
    let (tx, rx) = oneshot::channel();
    DIALS.with(|m| {
        m.borrow_mut().insert(
            dial_id.clone(),
            DialSlot {
                bridge: bridge_handle,
                open_tx: Some(tx),
            },
        );
    });
    emit_json(
        session_id,
        "dial-socket",
        serde_json::json!({ "dialId": dial_id, "host": host, "port": port }),
    );
    match rx.await {
        Ok(Ok(())) => Ok((dial_id, stream)),
        Ok(Err(e)) => {
            close_dial(&dial_id);
            Err(if e.is_empty() {
                "无法建立 TCP 连接".into()
            } else {
                e
            })
        }
        Err(_) => {
            close_dial(&dial_id);
            Err("TCP 连接失败".into())
        }
    }
}

pub fn close_dial(dial_id: &str) {
    handle_dial_close(dial_id);
    emit_json("", "dial-close", serde_json::json!({ "dialId": dial_id }));
}

#[derive(Debug)]
struct NoCertVerify;

impl ServerCertVerifier for NoCertVerify {
    fn verify_server_cert(
        &self,
        _end_entity: &CertificateDer<'_>,
        _intermediates: &[CertificateDer<'_>],
        _server_name: &ServerName<'_>,
        _ocsp: &[u8],
        _now: UnixTime,
    ) -> Result<ServerCertVerified, rustls::Error> {
        Ok(ServerCertVerified::assertion())
    }
    fn verify_tls12_signature(
        &self,
        _message: &[u8],
        _cert: &CertificateDer<'_>,
        _dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        Ok(HandshakeSignatureValid::assertion())
    }
    fn verify_tls13_signature(
        &self,
        _message: &[u8],
        _cert: &CertificateDer<'_>,
        _dss: &DigitallySignedStruct,
    ) -> Result<HandshakeSignatureValid, rustls::Error> {
        Ok(HandshakeSignatureValid::assertion())
    }
    fn supported_verify_schemes(&self) -> Vec<SignatureScheme> {
        rustls::crypto::ring::default_provider()
            .signature_verification_algorithms
            .supported_schemes()
    }
}

#[derive(Debug)]
struct JsTimeProvider;

impl rustls::time_provider::TimeProvider for JsTimeProvider {
    fn current_time(&self) -> Option<UnixTime> {
        let secs = (js_sys::Date::now() / 1000.0).max(0.0) as u64;
        Some(UnixTime::since_unix_epoch(std::time::Duration::from_secs(
            secs,
        )))
    }
}

fn build_tls_config(insecure: bool) -> Arc<ClientConfig> {
    let provider = Arc::new(rustls::crypto::ring::default_provider());
    let builder = ClientConfig::builder_with_details(provider, Arc::new(JsTimeProvider))
        .with_safe_default_protocol_versions()
        .expect("tls versions");
    let mut cfg = if insecure {
        builder
            .dangerous()
            .with_custom_certificate_verifier(Arc::new(NoCertVerify))
            .with_no_client_auth()
    } else {
        let roots = RootCertStore {
            roots: webpki_roots::TLS_SERVER_ROOTS.to_vec(),
        };
        builder.with_root_certificates(roots).with_no_client_auth()
    };
    cfg.alpn_protocols = vec![b"http/1.1".to_vec()];
    Arc::new(cfg)
}

enum Transport {
    Plain(BridgeStream),
    Tls {
        stream: BridgeStream,
        conn: UnbufferedClientConnection,
        in_buf: Vec<u8>,
        plain_out: Vec<u8>,
        eof: bool,
    },
}

impl Transport {
    async fn connect(
        session_id: &str,
        host: &str,
        port: u16,
        use_tls: bool,
        insecure: bool,
    ) -> Result<(String, Self), String> {
        let (dial_id, stream) = dial_tcp(session_id, host, port).await?;
        if !use_tls {
            return Ok((dial_id, Transport::Plain(stream)));
        }
        let server_name = ServerName::try_from(host.to_string())
            .map_err(|_| format!("无效的 TLS 主机名：{}", host))?;
        let conn = UnbufferedClientConnection::new(build_tls_config(insecure), server_name)
            .map_err(|e| format!("TLS 初始化失败：{}", e))?;
        let mut t = Transport::Tls {
            stream,
            conn,
            in_buf: Vec::with_capacity(32 * 1024),
            plain_out: Vec::new(),
            eof: false,
        };
        if let Err(e) = t.handshake().await {
            close_dial(&dial_id);
            return Err(e);
        }
        Ok((dial_id, t))
    }

    async fn handshake(&mut self) -> Result<(), String> {
        let Transport::Tls {
            stream,
            conn,
            in_buf,
            plain_out,
            eof,
        } = self
        else {
            return Ok(());
        };
        let mut out_buf = vec![0u8; 32 * 1024];
        loop {
            let UnbufferedStatus { discard, state } = conn.process_tls_records(in_buf);
            let action = match state.map_err(|e| format!("TLS 握手失败：{}", e))? {
                ConnectionState::EncodeTlsData(mut enc) => {
                    let n = match enc.encode(&mut out_buf) {
                        Ok(n) => n,
                        Err(EncodeError::InsufficientSize(req)) => {
                            out_buf.resize(req.required_size, 0);
                            enc.encode(&mut out_buf)
                                .map_err(|e| format!("TLS 编码失败：{:?}", e))?
                        }
                        Err(e) => return Err(format!("TLS 编码失败：{:?}", e)),
                    };
                    stream
                        .write_all(&out_buf[..n])
                        .await
                        .map_err(|e| format!("TLS 写入失败：{}", e))?;
                    stream
                        .flush()
                        .await
                        .map_err(|e| format!("TLS 刷新失败：{}", e))?;
                    0
                }
                ConnectionState::TransmitTlsData(tx) => {
                    tx.done();
                    0
                }
                ConnectionState::BlockedHandshake => 1,
                ConnectionState::WriteTraffic(_) => 2,
                ConnectionState::ReadTraffic(mut rd) => {
                    while let Some(rec) = rd.next_record() {
                        let rec = rec.map_err(|e| format!("TLS 读取失败：{}", e))?;
                        plain_out.extend_from_slice(rec.payload);
                    }
                    2
                }
                ConnectionState::Closed => {
                    *eof = true;
                    return Err("TLS 连接在握手阶段被关闭".to_string());
                }
                _ => 0,
            };
            if discard > 0 {
                in_buf.drain(..discard);
            }
            if action == 2 {
                return Ok(());
            }
            if action == 1 {
                let mut tmp = [0u8; 16 * 1024];
                let n = stream
                    .read(&mut tmp)
                    .await
                    .map_err(|e| format!("TLS 读取失败：{}", e))?;
                if n == 0 {
                    *eof = true;
                    return Err("TLS 握手中断（远端关闭连接）".to_string());
                }
                in_buf.extend_from_slice(&tmp[..n]);
            }
        }
    }

    async fn write_all(&mut self, data: &[u8]) -> Result<(), String> {
        match self {
            Transport::Plain(stream) => {
                stream
                    .write_all(data)
                    .await
                    .map_err(|e| format!("发送请求失败：{}", e))?;
                stream
                    .flush()
                    .await
                    .map_err(|e| format!("发送请求失败：{}", e))?;
                Ok(())
            }
            Transport::Tls {
                stream,
                conn,
                in_buf,
                plain_out,
                eof,
            } => {
                let mut offset = 0;
                let mut out_buf = vec![0u8; 32 * 1024];
                while offset < data.len() {
                    let UnbufferedStatus { discard, state } = conn.process_tls_records(in_buf);
                    let mut need_read = false;
                    match state.map_err(|e| format!("TLS 写入状态错误：{}", e))? {
                        ConnectionState::WriteTraffic(mut wt) => {
                            let chunk_end = (offset + 16 * 1024).min(data.len());
                            let chunk = &data[offset..chunk_end];
                            let n = match wt.encrypt(chunk, &mut out_buf) {
                                Ok(n) => n,
                                Err(EncryptError::InsufficientSize(req)) => {
                                    out_buf.resize(req.required_size, 0);
                                    wt.encrypt(chunk, &mut out_buf)
                                        .map_err(|e| format!("TLS 加密失败：{:?}", e))?
                                }
                                Err(e) => return Err(format!("TLS 加密失败：{:?}", e)),
                            };
                            stream
                                .write_all(&out_buf[..n])
                                .await
                                .map_err(|e| format!("TLS 发送失败：{}", e))?;
                            offset = chunk_end;
                        }
                        ConnectionState::EncodeTlsData(mut enc) => {
                            let n = enc
                                .encode(&mut out_buf)
                                .map_err(|e| format!("TLS 编码失败：{:?}", e))?;
                            stream
                                .write_all(&out_buf[..n])
                                .await
                                .map_err(|e| format!("TLS 发送失败：{}", e))?;
                        }
                        ConnectionState::TransmitTlsData(tx) => tx.done(),
                        ConnectionState::ReadTraffic(mut rd) => {
                            while let Some(rec) = rd.next_record() {
                                let rec = rec.map_err(|e| format!("TLS 读取失败：{}", e))?;
                                plain_out.extend_from_slice(rec.payload);
                            }
                        }
                        ConnectionState::Closed => {
                            *eof = true;
                            return Err("TLS 连接已关闭".to_string());
                        }
                        _ => {
                            need_read = true;
                        }
                    }
                    if discard > 0 {
                        in_buf.drain(..discard);
                    }
                    if need_read {
                        let mut tmp = [0u8; 8192];
                        let n = stream
                            .read(&mut tmp)
                            .await
                            .map_err(|e| format!("TLS 读取失败：{}", e))?;
                        if n == 0 {
                            *eof = true;
                            return Err("TLS 连接已关闭".to_string());
                        }
                        in_buf.extend_from_slice(&tmp[..n]);
                    }
                }
                stream
                    .flush()
                    .await
                    .map_err(|e| format!("TLS 刷新失败：{}", e))?;
                Ok(())
            }
        }
    }

    async fn read_chunk(&mut self) -> Result<Vec<u8>, String> {
        match self {
            Transport::Plain(stream) => {
                let mut tmp = vec![0u8; 32 * 1024];
                let n = stream
                    .read(&mut tmp)
                    .await
                    .map_err(|e| format!("读取响应失败：{}", e))?;
                tmp.truncate(n);
                Ok(tmp)
            }
            Transport::Tls {
                stream,
                conn,
                in_buf,
                plain_out,
                eof,
            } => {
                if !plain_out.is_empty() {
                    return Ok(std::mem::take(plain_out));
                }
                if *eof {
                    return Ok(Vec::new());
                }
                let mut out_buf = vec![0u8; 16 * 1024];
                loop {
                    let UnbufferedStatus { discard, state } = conn.process_tls_records(in_buf);
                    let mut need_more = false;
                    let mut got_close = false;
                    match state.map_err(|e| format!("TLS 解密失败：{}", e))? {
                        ConnectionState::ReadTraffic(mut rd) => {
                            while let Some(rec) = rd.next_record() {
                                let rec = rec.map_err(|e| format!("TLS 记录错误：{}", e))?;
                                plain_out.extend_from_slice(rec.payload);
                            }
                        }
                        ConnectionState::EncodeTlsData(mut enc) => {
                            if let Ok(n) = enc.encode(&mut out_buf) {
                                let _ = stream.write_all(&out_buf[..n]).await;
                                let _ = stream.flush().await;
                            }
                        }
                        ConnectionState::TransmitTlsData(tx) => tx.done(),
                        ConnectionState::Closed => {
                            *eof = true;
                            got_close = true;
                        }
                        _ => {
                            need_more = true;
                        }
                    }
                    if discard > 0 {
                        in_buf.drain(..discard);
                    }
                    if !plain_out.is_empty() {
                        return Ok(std::mem::take(plain_out));
                    }
                    if got_close {
                        return Ok(Vec::new());
                    }
                    if need_more || in_buf.is_empty() {
                        let mut tmp = [0u8; 32 * 1024];
                        let n = stream
                            .read(&mut tmp)
                            .await
                            .map_err(|e| format!("TLS 读取失败：{}", e))?;
                        if n == 0 {
                            *eof = true;
                            return Ok(Vec::new());
                        }
                        in_buf.extend_from_slice(&tmp[..n]);
                    }
                }
            }
        }
    }
}

pub struct HttpResponse {
    pub status: u16,
    pub headers: HashMap<String, String>,
    pub body: Vec<u8>,
    pub truncated: bool,
}

impl HttpResponse {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers.get(&name.to_ascii_lowercase()).map(|s| s.as_str())
    }
    pub fn text(&self) -> String {
        String::from_utf8_lossy(&self.body).into_owned()
    }
}

pub async fn http_request(
    session_id: &str,
    method: &str,
    url_str: &str,
    headers: &[(String, String)],
    body: &[u8],
    insecure: bool,
    max_body_bytes: usize,
    follow_redirects: bool,
) -> Result<HttpResponse, String> {
    let mut current_url = url_str.to_string();
    let mut current_method = method.to_string();
    let mut current_body = body.to_vec();
    let mut current_headers = headers.to_vec();

    for _redirect in 0..6 {
        let parsed = Url::parse(&current_url).map_err(|e| format!("URL 解析失败：{}", e))?;
        let use_tls = match parsed.scheme() {
            "https" => true,
            "http" => false,
            s => return Err(format!("不支持的协议：{}", s)),
        };
        let host = parsed
            .host_str()
            .ok_or_else(|| "URL 缺少主机名".to_string())?
            .to_string();
        let port = parsed.port_or_known_default().unwrap_or(if use_tls { 443 } else { 80 });
        let host_header = match parsed.port() {
            Some(p) => format!("{}:{}", host, p),
            None => host.clone(),
        };
        let mut req_target = parsed.path().to_string();
        if req_target.is_empty() {
            req_target = "/".to_string();
        }
        if let Some(q) = parsed.query() {
            req_target.push('?');
            req_target.push_str(q);
        }

        let (dial_id, mut transport) =
            Transport::connect(session_id, &host, port, use_tls, insecure).await?;

        let res = send_and_recv(
            &mut transport,
            &current_method,
            &req_target,
            &host_header,
            &current_headers,
            &current_body,
            max_body_bytes,
        )
        .await;
        close_dial(&dial_id);

        let resp = res?;
        if follow_redirects && matches!(resp.status, 301 | 302 | 303 | 307 | 308) {
            if let Some(loc) = resp.header("location") {
                let next = parsed
                    .join(loc)
                    .map_err(|e| format!("重定向地址无效：{}", e))?;
                // Drop Authorization header when crossing hosts (e.g. Graph -> SharePoint pre-signed CDN)
                if next.host_str() != parsed.host_str() {
                    current_headers.retain(|(k, _)| !k.eq_ignore_ascii_case("authorization"));
                }
                if resp.status == 303 {
                    current_method = "GET".to_string();
                    current_body.clear();
                }
                current_url = next.to_string();
                continue;
            }
        }
        return Ok(resp);
    }

    Err("HTTP 重定向次数过多".to_string())
}

async fn send_and_recv(
    transport: &mut Transport,
    method: &str,
    target: &str,
    host_header: &str,
    headers: &[(String, String)],
    body: &[u8],
    max_body_bytes: usize,
) -> Result<HttpResponse, String> {
    let mut head = format!(
        "{} {} HTTP/1.1\r\nHost: {}\r\nConnection: close\r\nAccept-Encoding: identity\r\n",
        method, target, host_header
    );
    let mut has_ua = false;
    let mut has_cl = false;
    for (k, v) in headers {
        if k.eq_ignore_ascii_case("host") || k.eq_ignore_ascii_case("connection") {
            continue;
        }
        if k.eq_ignore_ascii_case("user-agent") {
            has_ua = true;
        }
        if k.eq_ignore_ascii_case("content-length") {
            has_cl = true;
        }
        head.push_str(k);
        head.push_str(": ");
        head.push_str(v);
        head.push_str("\r\n");
    }
    if !has_ua {
        head.push_str("User-Agent: BookStark-CloudDrive/1.0\r\n");
    }
    if !has_cl && (!body.is_empty() || matches!(method, "POST" | "PUT" | "PATCH")) {
        head.push_str(&format!("Content-Length: {}\r\n", body.len()));
    }
    head.push_str("\r\n");

    transport.write_all(head.as_bytes()).await?;
    if !body.is_empty() {
        transport.write_all(body).await?;
    }

    // Read response header
    let mut raw = Vec::with_capacity(8192);
    let header_end;
    loop {
        if let Some(pos) = find_crlfcrlf(&raw) {
            header_end = pos;
            break;
        }
        if raw.len() > 128 * 1024 {
            return Err("HTTP 响应头过大".to_string());
        }
        let chunk = transport.read_chunk().await?;
        if chunk.is_empty() {
            return Err("服务器提前关闭连接（未返回完整响应头）".to_string());
        }
        raw.extend_from_slice(&chunk);
    }

    let head_str = String::from_utf8_lossy(&raw[..header_end]);
    let mut lines = head_str.split("\r\n");
    let status_line = lines.next().unwrap_or("");
    let status = status_line
        .split_whitespace()
        .nth(1)
        .and_then(|s| s.parse::<u16>().ok())
        .ok_or_else(|| format!("无效的 HTTP 状态行：{}", status_line))?;

    let mut resp_headers = HashMap::new();
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            resp_headers.insert(k.trim().to_ascii_lowercase(), v.trim().to_string());
        }
    }

    let leftover = raw[header_end + 4..].to_vec();
    if method == "HEAD" || matches!(status, 204 | 304) {
        return Ok(HttpResponse {
            status,
            headers: resp_headers,
            body: Vec::new(),
            truncated: false,
        });
    }

    let is_chunked = resp_headers
        .get("transfer-encoding")
        .map(|v| v.to_ascii_lowercase().contains("chunked"))
        .unwrap_or(false);
    let content_len = resp_headers
        .get("content-length")
        .and_then(|v| v.parse::<usize>().ok());

    let limit = if max_body_bytes == 0 {
        usize::MAX
    } else {
        max_body_bytes
    };

    if is_chunked {
        let (decoded, truncated) = read_chunked_body(transport, leftover, limit).await?;
        Ok(HttpResponse {
            status,
            headers: resp_headers,
            body: decoded,
            truncated,
        })
    } else {
        let mut body_out = Vec::new();
        let mut truncated = false;
        append_limited(&mut body_out, &leftover, limit, &mut truncated);
        let mut total_read = leftover.len();
        while !truncated {
            if let Some(cl) = content_len {
                if total_read >= cl {
                    break;
                }
            }
            let chunk = transport.read_chunk().await?;
            if chunk.is_empty() {
                break;
            }
            total_read += chunk.len();
            append_limited(&mut body_out, &chunk, limit, &mut truncated);
        }
        if let Some(cl) = content_len {
            if cl > body_out.len() && body_out.len() >= limit {
                truncated = true;
            }
        }
        Ok(HttpResponse {
            status,
            headers: resp_headers,
            body: body_out,
            truncated,
        })
    }
}

async fn read_chunked_body(
    transport: &mut Transport,
    mut buf: Vec<u8>,
    limit: usize,
) -> Result<(Vec<u8>, bool), String> {
    let mut out = Vec::new();
    let mut truncated = false;

    loop {
        // Ensure we have the chunk size line
        let line_end = loop {
            if let Some(pos) = find_crlf(&buf) {
                break pos;
            }
            let chunk = transport.read_chunk().await?;
            if chunk.is_empty() {
                return Ok((out, truncated));
            }
            buf.extend_from_slice(&chunk);
        };
        let size_str = String::from_utf8_lossy(&buf[..line_end]);
        let size_hex = size_str.split(';').next().unwrap_or("").trim();
        let chunk_size = usize::from_str_radix(size_hex, 16)
            .map_err(|_| format!("无效的 chunked 块大小：{}", size_hex))?;
        buf.drain(..line_end + 2);
        if chunk_size == 0 {
            return Ok((out, truncated));
        }

        // Read chunk_size + 2 (trailing CRLF)
        let need = chunk_size + 2;
        while buf.len() < need {
            let chunk = transport.read_chunk().await?;
            if chunk.is_empty() {
                let take = buf.len().min(chunk_size);
                append_limited(&mut out, &buf[..take], limit, &mut truncated);
                return Ok((out, truncated));
            }
            buf.extend_from_slice(&chunk);
        }
        append_limited(&mut out, &buf[..chunk_size], limit, &mut truncated);
        buf.drain(..need);
        if truncated {
            return Ok((out, true));
        }
    }
}

fn append_limited(out: &mut Vec<u8>, slice: &[u8], limit: usize, truncated: &mut bool) {
    if out.len() >= limit {
        if !slice.is_empty() {
            *truncated = true;
        }
        return;
    }
    let avail = limit - out.len();
    if slice.len() > avail {
        out.extend_from_slice(&slice[..avail]);
        *truncated = true;
    } else {
        out.extend_from_slice(slice);
    }
}

fn find_crlf(buf: &[u8]) -> Option<usize> {
    buf.windows(2).position(|w| w == b"\r\n")
}

fn find_crlfcrlf(buf: &[u8]) -> Option<usize> {
    buf.windows(4).position(|w| w == b"\r\n\r\n")
}
