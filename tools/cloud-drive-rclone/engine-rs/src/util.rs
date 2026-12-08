use crate::error::{EngineError, Result};
use getrandom::getrandom;
use js_sys::Date;

pub fn now_unix_millis() -> i64 {
    Date::now() as i64
}

pub fn now_unix_secs() -> i64 {
    (Date::now() / 1000.0) as i64
}

pub fn random_bytes(len: usize) -> Result<Vec<u8>> {
    let mut buf = vec![0u8; len];
    getrandom(&mut buf).map_err(|e| EngineError::internal(format!("rng failed: {e}")))?;
    Ok(buf)
}

pub fn hex_encode(bytes: &[u8]) -> String {
    const HEX: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for &b in bytes {
        out.push(HEX[(b >> 4) as usize] as char);
        out.push(HEX[(b & 0x0f) as usize] as char);
    }
    out
}

pub fn unix_secs_to_iso(secs: i64) -> String {
    if secs <= 0 {
        return String::new();
    }
    let d = Date::new(&wasm_bindgen::JsValue::from_f64((secs as f64) * 1000.0));
    d.to_iso_string().as_string().unwrap_or_default()
}

pub fn parse_date_to_iso(raw: &str) -> String {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return String::new();
    }
    let ms = Date::parse(trimmed);
    if ms.is_nan() || ms <= 0.0 {
        return String::new();
    }
    let d = Date::new(&wasm_bindgen::JsValue::from_f64(ms));
    d.to_iso_string().as_string().unwrap_or_default()
}

pub fn parse_date_to_unix_secs(raw: &str) -> Option<i64> {
    let ms = Date::parse(raw.trim());
    if ms.is_nan() {
        None
    } else {
        Some((ms / 1000.0) as i64)
    }
}

/// Format UTC timestamp for AWS SigV4: (YYYYMMDD, YYYYMMDDTHHMMSSZ)
pub fn aws_date_parts() -> (String, String) {
    let d = Date::new_0();
    let y = d.get_utc_full_year();
    let m = d.get_utc_month() + 1;
    let day = d.get_utc_date();
    let hh = d.get_utc_hours();
    let mm = d.get_utc_minutes();
    let ss = d.get_utc_seconds();
    let date = format!("{y:04}{m:02}{day:02}");
    let amz = format!("{date}T{hh:02}{mm:02}{ss:02}Z");
    (date, amz)
}

pub fn safe_path(raw: &str) -> Result<String> {
    if raw.is_empty() {
        return Ok(String::new());
    }
    if raw.len() > 4096
        || raw.starts_with('/')
        || raw.contains('\\')
        || raw.contains('\0')
        || raw == "."
        || raw == ".."
    {
        return Err(EngineError::public("文件路径无效"));
    }
    let parts: Vec<&str> = raw.split('/').collect();
    for p in &parts {
        if p.is_empty() || *p == "." || *p == ".." {
            return Err(EngineError::public("文件路径无效"));
        }
    }
    Ok(parts.join("/"))
}

pub fn join_path(base: &str, name: &str) -> String {
    let b = base.trim_matches('/');
    let n = name.trim_matches('/');
    if b.is_empty() {
        n.to_string()
    } else if n.is_empty() {
        b.to_string()
    } else {
        format!("{b}/{n}")
    }
}

pub fn parent_path(path: &str) -> &str {
    let trimmed = path.trim_matches('/');
    match trimmed.rfind('/') {
        Some(idx) => &trimmed[..idx],
        None => "",
    }
}

pub fn base_name(path: &str) -> &str {
    let trimmed = path.trim_matches('/');
    match trimmed.rfind('/') {
        Some(idx) => &trimmed[idx + 1..],
        None => trimmed,
    }
}

pub fn url_encode_path_segment(seg: &str) -> String {
    use percent_encoding::{utf8_percent_encode, AsciiSet, NON_ALPHANUMERIC};
    const SET: &AsciiSet = &NON_ALPHANUMERIC
        .remove(b'-')
        .remove(b'_')
        .remove(b'.')
        .remove(b'~');
    utf8_percent_encode(seg, SET).to_string()
}

pub fn url_encode_path(path: &str) -> String {
    path.split('/')
        .filter(|s| !s.is_empty())
        .map(url_encode_path_segment)
        .collect::<Vec<_>>()
        .join("/")
}
