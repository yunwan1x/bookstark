use crate::error::{EngineError, Result};
use crate::net::{get_global_string, BookStarkTcp, CancelToken};
use rustls::pki_types::{ServerName, UnixTime};
use rustls::time_provider::TimeProvider;
use rustls::{ClientConfig, ClientConnection, RootCertStore};
use std::collections::VecDeque;
use std::io::{BufReader, Read, Write};
use std::sync::{Arc, OnceLock};
use std::time::Duration;

#[derive(Debug)]
struct JsTimeProvider;

impl TimeProvider for JsTimeProvider {
    fn current_time(&self) -> Option<UnixTime> {
        let ms = js_sys::Date::now();
        if ms.is_nan() || ms < 0.0 {
            return None;
        }
        Some(UnixTime::since_unix_epoch(Duration::from_millis(ms as u64)))
    }
}

static TLS_CONFIG: OnceLock<std::result::Result<Arc<ClientConfig>, String>> = OnceLock::new();

fn tls_config() -> Result<Arc<ClientConfig>> {
    let res = TLS_CONFIG.get_or_init(|| {
        let mut root_store = RootCertStore::empty();
        let pem = get_global_string("cloudDriveRootCAs")
            .ok_or_else(|| "missing cloudDriveRootCAs".to_string())?;
        let mut reader = BufReader::new(pem.as_bytes());
        let mut added = 0usize;
        for cert in rustls_pemfile::certs(&mut reader) {
            if let Ok(der) = cert {
                if root_store.add(der).is_ok() {
                    added += 1;
                }
            }
        }
        if added == 0 {
            return Err("no valid CA certificates loaded".to_string());
        }
        let provider = Arc::new(rustls_rustcrypto::provider());
        let config = ClientConfig::builder_with_details(provider, Arc::new(JsTimeProvider))
            .with_safe_default_protocol_versions()
            .map_err(|e| format!("tls versions: {e}"))?
            .with_root_certificates(root_store)
            .with_no_client_auth();
        Ok(Arc::new(config))
    });
    res.clone().map_err(EngineError::internal)
}

pub struct TlsStream {
    tcp: BookStarkTcp,
    conn: ClientConnection,
    plain_buf: VecDeque<u8>,
    eof: bool,
}

impl TlsStream {
    pub async fn connect(host: &str, port: u16, cancel: &CancelToken) -> Result<Self> {
        let cfg = tls_config()?;
        let server_name = ServerName::try_from(host.to_string())
            .map_err(|_| EngineError::public("TLS 主机名无效"))?;
        let conn = ClientConnection::new(cfg, server_name)
            .map_err(|e| EngineError::internal(format!("tls init: {e}")))?;
        let tcp = BookStarkTcp::connect(host, port, cancel).await?;
        let mut stream = Self {
            tcp,
            conn,
            plain_buf: VecDeque::with_capacity(16 * 1024),
            eof: false,
        };
        stream.complete_handshake(cancel).await?;
        Ok(stream)
    }

    async fn flush_tls_out(&mut self, cancel: &CancelToken) -> Result<()> {
        let mut out = Vec::new();
        while self.conn.wants_write() {
            out.clear();
            self.conn
                .write_tls(&mut out)
                .map_err(|e| EngineError::internal(format!("tls write: {e}")))?;
            if !out.is_empty() {
                self.tcp.write_all(&out, cancel).await?;
            }
        }
        Ok(())
    }

    fn drain_plaintext(&mut self) -> Result<usize> {
        let mut total = 0usize;
        let mut plain = [0u8; 16 * 1024];
        loop {
            match self.conn.reader().read(&mut plain) {
                Ok(0) => break,
                Ok(k) => {
                    self.plain_buf.extend(&plain[..k]);
                    total += k;
                }
                Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => break,
                Err(e) if e.kind() == std::io::ErrorKind::UnexpectedEof => {
                    self.eof = true;
                    break;
                }
                Err(e) => return Err(EngineError::internal(format!("tls decrypt: {e}"))),
            }
        }
        Ok(total)
    }

    async fn feed_tls_in(&mut self, cancel: &CancelToken) -> Result<usize> {
        let mut raw = [0u8; 16 * 1024];
        let n = self.tcp.read(&mut raw, cancel).await?;
        if n == 0 {
            self.eof = true;
            self.drain_plaintext()?;
            return Ok(0);
        }
        let mut slice = &raw[..n];
        while !slice.is_empty() {
            let consumed = self
                .conn
                .read_tls(&mut slice)
                .map_err(|e| EngineError::internal(format!("tls read_tls: {e}")))?;
            let handshaking = self.conn.is_handshaking();
            let io_state = self.conn.process_new_packets().map_err(|e| {
                let tag = if handshaking { "tls handshake" } else { "tls stream" };
                EngineError::internal(format!("{tag}: {e}"))
            })?;
            let drained = self.drain_plaintext()?;
            if io_state.peer_has_closed() {
                self.eof = true;
            }
            if consumed == 0 && drained == 0 {
                if self.conn.wants_write() {
                    self.flush_tls_out(cancel).await?;
                } else {
                    break;
                }
            }
        }
        Ok(n)
    }

    async fn complete_handshake(&mut self, cancel: &CancelToken) -> Result<()> {
        while self.conn.is_handshaking() {
            cancel.check()?;
            self.flush_tls_out(cancel).await?;
            if self.conn.wants_read() {
                let n = self.feed_tls_in(cancel).await?;
                if n == 0 && self.conn.is_handshaking() {
                    return Err(EngineError::internal("tls handshake eof"));
                }
            }
        }
        self.flush_tls_out(cancel).await?;
        Ok(())
    }

    pub async fn write_all(&mut self, data: &[u8], cancel: &CancelToken) -> Result<()> {
        cancel.check()?;
        let mut written = 0;
        while written < data.len() {
            cancel.check()?;
            let n = self
                .conn
                .writer()
                .write(&data[written..])
                .map_err(|e| EngineError::internal(format!("tls writer: {e}")))?;
            written += n;
            self.flush_tls_out(cancel).await?;
        }
        Ok(())
    }

    pub async fn read(&mut self, out: &mut [u8], cancel: &CancelToken) -> Result<usize> {
        cancel.check()?;
        if out.is_empty() {
            return Ok(0);
        }
        while self.plain_buf.is_empty() {
            if self.eof {
                return Ok(0);
            }
            self.flush_tls_out(cancel).await?;
            let n = self.feed_tls_in(cancel).await?;
            if n == 0 && self.plain_buf.is_empty() {
                return Ok(0);
            }
        }
        let take = out.len().min(self.plain_buf.len());
        for b in out.iter_mut().take(take) {
            *b = self.plain_buf.pop_front().unwrap();
        }
        Ok(take)
    }

    pub fn close(&mut self) {
        self.conn.send_close_notify();
        self.tcp.close();
    }
}
