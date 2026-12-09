use crate::error::{EngineError, Result};
use crate::net::{BookStarkTcp, CancelToken, DataSource, Transport, MAX_BROWSER_DOWNLOAD};
use url::Url;

pub const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36";

pub fn extract_error_hint(body: &[u8]) -> Option<String> {
    if body.is_empty() {
        return None;
    }
    if let Ok(v) = serde_json::from_slice::<serde_json::Value>(body) {
        for ptr in [
            "/message",
            "/msg",
            "/error_msg",
            "/errmsg",
            "/error/message",
            "/error",
        ] {
            if let Some(s) = v.pointer(ptr).and_then(|x| x.as_str()).map(str::trim) {
                if !s.is_empty() {
                    return Some(s.chars().take(120).collect());
                }
            }
        }
    }
    let text = String::from_utf8_lossy(body);
    if let Some(start) = text.find("<Message>") {
        let rest = &text[start + "<Message>".len()..];
        if let Some(end) = rest.find("</Message>") {
            let msg = rest[..end].trim();
            if !msg.is_empty() {
                return Some(msg.chars().take(120).collect());
            }
        }
    }
    let compact: String = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if compact.is_empty() || compact.starts_with('<') {
        return None;
    }
    Some(compact.chars().take(120).collect())
}

pub fn download_http_error(provider: &str, status: u16, body: &[u8], advice: &str) -> EngineError {
    let hint = extract_error_hint(body);
    if status == 403 {
        match hint {
            Some(h) => EngineError::public(format!("{provider} 下载被拒绝 (HTTP 403: {h})，{advice}")),
            None => EngineError::public(format!("{provider} 下载被拒绝 (HTTP 403)，{advice}")),
        }
    } else if status == 401 {
        EngineError::internal(format!("401 {provider} download unauthorized"))
    } else if status == 404 {
        EngineError::NotFound
    } else {
        match hint {
            Some(h) => EngineError::public(format!("{provider} 下载失败 (HTTP {status}: {h})")),
            None => EngineError::internal(format!("{provider} download http {status}")),
        }
    }
}

pub struct HttpResponse {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: Vec<u8>,
}

impl HttpResponse {
    pub fn header(&self, name: &str) -> Option<&str> {
        self.headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case(name))
            .map(|(_, v)| v.as_str())
    }
}

pub struct HttpRequest<'a> {
    pub method: &'a str,
    pub url: &'a str,
    pub headers: Vec<(String, String)>,
    pub body: Option<&'a [u8]>,
    pub follow_redirects: bool,
    pub idempotent: bool,
}

impl<'a> HttpRequest<'a> {
    pub fn new(method: &'a str, url: &'a str) -> Self {
        Self {
            method,
            url,
            headers: Vec::new(),
            body: None,
            follow_redirects: true,
            idempotent: false,
        }
    }

    pub fn header(mut self, k: impl Into<String>, v: impl Into<String>) -> Self {
        self.headers.push((k.into(), v.into()));
        self
    }

    pub fn body(mut self, b: &'a [u8]) -> Self {
        self.body = Some(b);
        self
    }

    pub fn idempotent(mut self) -> Self {
        self.idempotent = true;
        self
    }
}

async fn open_transport(url: &Url, cancel: &CancelToken) -> Result<(Transport, String)> {
    let scheme = url.scheme();
    let host = url
        .host_str()
        .ok_or_else(|| EngineError::public("请求地址缺少主机名"))?;
    let default_port = match scheme {
        "https" => 443,
        "http" => 80,
        _ => return Err(EngineError::public("仅支持 http 或 https 协议")),
    };
    let port = url.port().unwrap_or(default_port);
    let host_header = if url.port().is_some() && port != default_port {
        format!("{host}:{port}")
    } else {
        host.to_string()
    };
    let transport = if scheme == "https" {
        Transport::Tls(Box::new(crate::net::tls::TlsStream::connect(host, port, cancel).await?))
    } else {
        Transport::Plain(BookStarkTcp::connect(host, port, cancel).await?)
    };
    Ok((transport, host_header))
}

fn build_request_head(
    method: &str,
    url: &Url,
    host_header: &str,
    headers: &[(String, String)],
    content_length: Option<u64>,
) -> Vec<u8> {
    let mut path = url.path().to_string();
    if path.is_empty() {
        path.push('/');
    }
    if let Some(q) = url.query() {
        path.push('?');
        path.push_str(q);
    }
    let mut head = format!("{method} {path} HTTP/1.1\r\n");
    let has_host = headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("host"));
    if !has_host {
        head.push_str(&format!("Host: {host_header}\r\n"));
    }
    let has_ua = headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("user-agent"));
    if !has_ua {
        head.push_str("User-Agent: BookStark-CloudDrive/3.0\r\n");
    }
    let has_conn = headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("connection"));
    if !has_conn {
        head.push_str("Connection: close\r\n");
    }
    let has_cl = headers
        .iter()
        .any(|(k, _)| k.eq_ignore_ascii_case("content-length"));
    if !has_cl {
        if let Some(cl) = content_length {
            head.push_str(&format!("Content-Length: {cl}\r\n"));
        }
    }
    for (k, v) in headers {
        head.push_str(&format!("{k}: {v}\r\n"));
    }
    head.push_str("\r\n");
    head.into_bytes()
}

struct RespReader<'a> {
    transport: &'a mut Transport,
    buf: Vec<u8>,
    pos: usize,
}

impl<'a> RespReader<'a> {
    fn new(transport: &'a mut Transport) -> Self {
        Self {
            transport,
            buf: Vec::with_capacity(8192),
            pos: 0,
        }
    }

    async fn read_more(&mut self, cancel: &CancelToken) -> Result<usize> {
        let mut tmp = [0u8; 16 * 1024];
        let n = self.transport.read(&mut tmp, cancel).await?;
        if n > 0 {
            self.buf.extend_from_slice(&tmp[..n]);
        }
        Ok(n)
    }

    fn available(&self) -> &[u8] {
        &self.buf[self.pos..]
    }

    fn consume(&mut self, n: usize) {
        self.pos += n;
        if self.pos >= 64 * 1024 && self.pos == self.buf.len() {
            self.buf.clear();
            self.pos = 0;
        }
    }

    async fn read_head(&mut self, cancel: &CancelToken) -> Result<(u16, Vec<(String, String)>)> {
        loop {
            if let Some(idx) = find_subslice(self.available(), b"\r\n\r\n") {
                let raw = self.available()[..idx].to_vec();
                self.consume(idx + 4);
                return parse_head(&raw);
            }
            if self.available().len() > 128 * 1024 {
                return Err(EngineError::internal("http response headers too large"));
            }
            let n = self.read_more(cancel).await?;
            if n == 0 {
                return Err(EngineError::internal("http response eof before headers"));
            }
        }
    }

    async fn read_line(&mut self, cancel: &CancelToken) -> Result<String> {
        loop {
            if let Some(idx) = find_subslice(self.available(), b"\r\n") {
                let line = String::from_utf8_lossy(&self.available()[..idx]).to_string();
                self.consume(idx + 2);
                return Ok(line);
            }
            let n = self.read_more(cancel).await?;
            if n == 0 {
                return Err(EngineError::internal("http unexpected eof in chunked line"));
            }
        }
    }

    async fn read_exact_to(
        &mut self,
        mut remaining: usize,
        out: &mut Vec<u8>,
        max_bytes: usize,
        cancel: &CancelToken,
    ) -> Result<()> {
        if out.len() + remaining > max_bytes {
            return Err(EngineError::public("响应体积超过 128 MiB 上限"));
        }
        while remaining > 0 {
            if !self.available().is_empty() {
                let take = remaining.min(self.available().len());
                out.extend_from_slice(&self.available()[..take]);
                self.consume(take);
                remaining -= take;
                continue;
            }
            let n = self.read_more(cancel).await?;
            if n == 0 {
                return Err(EngineError::internal("http body truncated"));
            }
        }
        Ok(())
    }

    async fn read_body(
        &mut self,
        method: &str,
        status: u16,
        headers: &[(String, String)],
        max_bytes: usize,
        cancel: &CancelToken,
    ) -> Result<Vec<u8>> {
        if method.eq_ignore_ascii_case("HEAD")
            || status == 204
            || status == 304
            || (100..200).contains(&status)
        {
            return Ok(Vec::new());
        }
        let is_chunked = headers.iter().any(|(k, v)| {
            k.eq_ignore_ascii_case("transfer-encoding") && v.to_lowercase().contains("chunked")
        });
        let content_len = headers
            .iter()
            .find(|(k, _)| k.eq_ignore_ascii_case("content-length"))
            .and_then(|(_, v)| v.trim().parse::<usize>().ok());

        let mut body = Vec::new();
        if is_chunked {
            loop {
                let line = self.read_line(cancel).await?;
                let size_str = line.split(';').next().unwrap_or("").trim();
                let chunk_len = usize::from_str_radix(size_str, 16)
                    .map_err(|_| EngineError::internal("invalid http chunk length"))?;
                if chunk_len == 0 {
                    // consume trailing CRLF / trailers
                    let _ = self.read_line(cancel).await;
                    break;
                }
                self.read_exact_to(chunk_len, &mut body, max_bytes, cancel)
                    .await?;
                let _ = self.read_line(cancel).await?;
            }
            return Ok(body);
        }
        if let Some(cl) = content_len {
            if cl > max_bytes {
                return Err(EngineError::public("响应体积超过 128 MiB 上限"));
            }
            body.reserve(cl.min(1024 * 1024));
            self.read_exact_to(cl, &mut body, max_bytes, cancel).await?;
            return Ok(body);
        }
        // Read until EOF
        loop {
            if !self.available().is_empty() {
                if body.len() + self.available().len() > max_bytes {
                    return Err(EngineError::public("响应体积超过 128 MiB 上限"));
                }
                body.extend_from_slice(self.available());
                let len = self.available().len();
                self.consume(len);
            }
            let n = self.read_more(cancel).await?;
            if n == 0 {
                break;
            }
        }
        Ok(body)
    }
}

fn find_subslice(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack.windows(needle.len()).position(|w| w == needle)
}

fn parse_head(raw: &[u8]) -> Result<(u16, Vec<(String, String)>)> {
    let text = String::from_utf8_lossy(raw);
    let mut lines = text.split("\r\n");
    let status_line = lines
        .next()
        .ok_or_else(|| EngineError::internal("empty http status line"))?;
    let mut parts = status_line.split_whitespace();
    let _proto = parts.next();
    let status: u16 = parts
        .next()
        .and_then(|s| s.parse().ok())
        .ok_or_else(|| EngineError::internal(format!("invalid http status line: {status_line}")))?;
    let mut headers = Vec::new();
    for line in lines {
        if let Some((k, v)) = line.split_once(':') {
            headers.push((k.trim().to_string(), v.trim().to_string()));
        }
    }
    Ok((status, headers))
}

fn is_transient_retryable(err: &EngineError) -> bool {
    match err {
        EngineError::Internal(raw) => {
            let l = raw.to_lowercase();
            // Never retry real certificate verification errors
            if l.contains("invalidcertificate")
                || l.contains("invalid certificate")
                || l.contains("unknownissuer")
                || l.contains("notvalidforname")
                || l.contains("certificate")
                || l.contains("x509")
            {
                return false;
            }
            l.contains("tls handshake eof")
                || l.contains("http response eof before headers")
                || l.contains("http body truncated")
                || l.contains("unexpected eof")
                || l.contains("tls stream")
        }
        _ => false,
    }
}

pub async fn send(req: HttpRequest<'_>, cancel: &CancelToken) -> Result<HttpResponse> {
    let can_retry = req.idempotent
        || req.method.eq_ignore_ascii_case("GET")
        || req.method.eq_ignore_ascii_case("HEAD")
        || req.method.eq_ignore_ascii_case("PROPFIND");
    let max_attempts = if can_retry { 3 } else { 1 };
    for attempt in 0..max_attempts {
        let req_try = HttpRequest {
            method: req.method,
            url: req.url,
            headers: req.headers.clone(),
            body: req.body,
            follow_redirects: req.follow_redirects,
            idempotent: req.idempotent,
        };
        match send_once(req_try, cancel).await {
            Ok(resp) => return Ok(resp),
            Err(err) if attempt + 1 < max_attempts && is_transient_retryable(&err) => {
                cancel.check()?;
                continue;
            }
            Err(err) => return Err(err),
        }
    }
    unreachable!()
}

pub fn extract_set_cookies(headers: &[(String, String)]) -> Vec<(String, String)> {
    let mut out = Vec::new();
    for (k, v) in headers {
        if !k.eq_ignore_ascii_case("set-cookie") {
            continue;
        }
        let pair = v.split(';').next().unwrap_or("").trim();
        if let Some((name, val)) = pair.split_once('=') {
            let name = name.trim();
            if !name.is_empty() {
                out.push((name.to_string(), val.trim().to_string()));
            }
        }
    }
    out
}

pub fn merge_cookie_header(existing: &str, set_cookies: &[(String, String)]) -> String {
    let mut pairs: Vec<(String, String)> = Vec::new();
    for raw in existing.split(';') {
        let part = raw.trim();
        if let Some((name, val)) = part.split_once('=') {
            let name = name.trim();
            if name.is_empty() {
                continue;
            }
            if let Some(slot) = pairs.iter_mut().find(|(k, _)| k == name) {
                slot.1 = val.trim().to_string();
            } else {
                pairs.push((name.to_string(), val.trim().to_string()));
            }
        }
    }
    for (name, val) in set_cookies {
        if name.is_empty() {
            continue;
        }
        if let Some(slot) = pairs.iter_mut().find(|(k, _)| k == name) {
            slot.1 = val.clone();
        } else {
            pairs.push((name.clone(), val.clone()));
        }
    }
    pairs
        .into_iter()
        .map(|(k, v)| format!("{k}={v}"))
        .collect::<Vec<_>>()
        .join("; ")
}

fn same_cookie_scope(a: Option<&str>, b: Option<&str>) -> bool {
    let (Some(a), Some(b)) = (a, b) else {
        return false;
    };
    if a.eq_ignore_ascii_case(b) {
        return true;
    }
    let a_parts: Vec<&str> = a.rsplit('.').collect();
    let b_parts: Vec<&str> = b.rsplit('.').collect();
    a_parts.len() >= 2
        && b_parts.len() >= 2
        && a_parts[0].eq_ignore_ascii_case(b_parts[0])
        && a_parts[1].eq_ignore_ascii_case(b_parts[1])
}

async fn send_once(req: HttpRequest<'_>, cancel: &CancelToken) -> Result<HttpResponse> {
    let mut current_url =
        Url::parse(req.url).map_err(|_| EngineError::public("无效的请求地址"))?;
    let mut method = req.method.to_string();
    let mut headers = req.headers;
    let mut body = req.body;

    for _redirect in 0..8 {
        cancel.check()?;
        let (mut transport, host_header) = open_transport(&current_url, cancel).await?;
        let cl = body.map(|b| b.len() as u64).or_else(|| {
            if matches!(method.as_str(), "POST" | "PUT" | "PATCH") {
                Some(0)
            } else {
                None
            }
        });
        let head = build_request_head(&method, &current_url, &host_header, &headers, cl);
        transport.write_all(&head, cancel).await?;
        if let Some(b) = body {
            if !b.is_empty() {
                transport.write_all(b, cancel).await?;
            }
        }
        let mut reader = RespReader::new(&mut transport);
        let (status, resp_headers) = reader.read_head(cancel).await?;

        if req.follow_redirects && matches!(status, 301 | 302 | 303 | 307 | 308) {
            if let Some(loc) = resp_headers
                .iter()
                .find(|(k, _)| k.eq_ignore_ascii_case("location"))
                .map(|(_, v)| v.clone())
            {
                transport.close();
                let next_url = current_url
                    .join(&loc)
                    .map_err(|_| EngineError::internal("invalid redirect url"))?;
                if next_url.host_str() != current_url.host_str()
                    || next_url.port_or_known_default() != current_url.port_or_known_default()
                {
                    headers.retain(|(k, _)| !k.eq_ignore_ascii_case("authorization"));
                }
                let set_cookies = extract_set_cookies(&resp_headers);
                let has_cookie = headers.iter().any(|(k, _)| k.eq_ignore_ascii_case("cookie"));
                if !set_cookies.is_empty()
                    && (has_cookie || same_cookie_scope(current_url.host_str(), next_url.host_str()))
                {
                    let existing = headers
                        .iter()
                        .find(|(k, _)| k.eq_ignore_ascii_case("cookie"))
                        .map(|(_, v)| v.as_str())
                        .unwrap_or("");
                    let merged = merge_cookie_header(existing, &set_cookies);
                    headers.retain(|(k, _)| !k.eq_ignore_ascii_case("cookie"));
                    if !merged.is_empty() {
                        headers.push(("Cookie".to_string(), merged));
                    }
                }
                if status == 303 || ((status == 301 || status == 302) && method == "POST") {
                    method = "GET".to_string();
                    body = None;
                }
                current_url = next_url;
                continue;
            }
        }

        let resp_body = reader
            .read_body(&method, status, &resp_headers, MAX_BROWSER_DOWNLOAD, cancel)
            .await?;
        transport.close();
        return Ok(HttpResponse {
            status,
            headers: resp_headers,
            body: resp_body,
        });
    }
    Err(EngineError::internal("too many http redirects"))
}

/// Stream a `DataSource` directly into an HTTP request body (PUT/POST) without loading entire file into RAM.
pub async fn send_streaming(
    method: &str,
    url_str: &str,
    headers: Vec<(String, String)>,
    source: &mut DataSource,
    cancel: &CancelToken,
) -> Result<HttpResponse> {
    cancel.check()?;
    let url = Url::parse(url_str).map_err(|_| EngineError::public("无效的请求地址"))?;
    let (mut transport, host_header) = open_transport(&url, cancel).await?;
    let total = source.len();
    let head = build_request_head(method, &url, &host_header, &headers, Some(total));
    transport.write_all(&head, cancel).await?;
    source.reset();
    let mut sent = 0u64;
    while sent < total {
        let chunk = source.read_chunk(256 * 1024, cancel).await?;
        if chunk.is_empty() {
            break;
        }
        transport.write_all(&chunk, cancel).await?;
        sent += chunk.len() as u64;
    }
    let mut reader = RespReader::new(&mut transport);
    let (status, resp_headers) = reader.read_head(cancel).await?;
    let resp_body = reader
        .read_body(method, status, &resp_headers, 16 * 1024 * 1024, cancel)
        .await?;
    transport.close();
    Ok(HttpResponse {
        status,
        headers: resp_headers,
        body: resp_body,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn extract_error_hint_reads_json_nested_xml_and_plain() {
        assert_eq!(
            extract_error_hint(br#"{"error":{"message":"File not downloadable"}}"#).as_deref(),
            Some("File not downloadable")
        );
        assert_eq!(
            extract_error_hint(b"<Error><Code>AccessDenied</Code><Message>Request has expired.</Message></Error>").as_deref(),
            Some("Request has expired.")
        );
        assert_eq!(
            extract_error_hint(br#"{"status":403,"message":"invalid referer"}"#).as_deref(),
            Some("invalid referer")
        );
        assert_eq!(extract_error_hint(b"<html><body>403 Forbidden</body></html>"), None);
    }

    #[test]
    fn download_http_error_formats_403_with_provider_and_hint() {
        let err = download_http_error(
            "123 云盘",
            403,
            br#"{"message":"forbidden ua"}"#,
            "请检查账号状态",
        );
        let msg = err.display_message();
        assert!(msg.contains("123 云盘"));
        assert!(msg.contains("HTTP 403: forbidden ua"));
        assert!(msg.contains("请检查账号状态"));
    }
}
