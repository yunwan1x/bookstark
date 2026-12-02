use hmac::{Hmac, Mac};
use quick_xml::Reader;
use quick_xml::events::Event;
use serde::Deserialize;
use sha2::{Digest, Sha256};
use url::Url;

use crate::http_client::{HttpResponse, http_request};
use crate::types::{
    FsEntry, FsReq, guess_mime, join_path, normalize_path, parse_rfc3339_or_http_date,
    percent_encode_path, percent_encode_segment, sort_entries,
};

type HmacSha256 = Hmac<Sha256>;

#[derive(Deserialize, Clone)]
pub struct S3Config {
    pub endpoint: String,
    pub bucket: String,
    #[serde(default = "default_region")]
    pub region: String,
    #[serde(rename = "accessKey")]
    pub access_key: String,
    #[serde(rename = "secretKey")]
    pub secret_key: String,
    #[serde(default)]
    pub prefix: String,
    #[serde(default, rename = "pathStyle")]
    pub path_style: bool,
    #[serde(default, rename = "insecureSkipVerify")]
    pub insecure_skip_verify: bool,
}

fn default_region() -> String {
    "auto".to_string()
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> Vec<u8> {
    let mut mac = HmacSha256::new_from_slice(key).expect("hmac key");
    mac.update(data);
    mac.finalize().into_bytes().to_vec()
}

fn sha256_hex(data: &[u8]) -> String {
    let mut h = Sha256::new();
    h.update(data);
    hex::encode(h.finalize())
}

fn amz_timestamps() -> (String, String) {
    let d = js_sys::Date::new_0();
    let y = d.get_utc_full_year();
    let mo = d.get_utc_month() + 1;
    let day = d.get_utc_date();
    let hh = d.get_utc_hours();
    let mm = d.get_utc_minutes();
    let ss = d.get_utc_seconds();
    let date_stamp = format!("{:04}{:02}{:02}", y, mo, day);
    let amz_date = format!("{}T{:02}{:02}{:02}Z", date_stamp, hh, mm, ss);
    (date_stamp, amz_date)
}

fn full_key(cfg: &S3Config, rel_path: &str) -> String {
    let pref = cfg.prefix.trim().trim_matches('/');
    let rel = normalize_path(rel_path);
    let rel_clean = rel.trim_start_matches('/');
    match (pref.is_empty(), rel_clean.is_empty()) {
        (true, true) => String::new(),
        (true, false) => rel_clean.to_string(),
        (false, true) => pref.to_string(),
        (false, false) => format!("{}/{}", pref, rel_clean),
    }
}

fn build_s3_url(cfg: &S3Config, key: &str, query_pairs: &[(&str, String)]) -> Result<(String, String, String), String> {
    let raw_ep = cfg.endpoint.trim().trim_end_matches('/');
    let ep_with_scheme = if raw_ep.starts_with("http://") || raw_ep.starts_with("https://") {
        raw_ep.to_string()
    } else {
        format!("https://{}", raw_ep)
    };
    let parsed = Url::parse(&ep_with_scheme).map_err(|_| "S3 Endpoint 格式无效".to_string())?;
    let base_host = parsed
        .host_str()
        .ok_or_else(|| "S3 Endpoint 缺少主机名".to_string())?;
    let port_suffix = parsed.port().map(|p| format!(":{}", p)).unwrap_or_default();

    let (host_header, canonical_uri) = if cfg.path_style {
        let mut p = format!("/{}", percent_encode_segment(cfg.bucket.trim()));
        if !key.is_empty() {
            p.push('/');
            p.push_str(&percent_encode_path(key));
        }
        (format!("{}{}", base_host, port_suffix), p)
    } else {
        let vh = format!("{}.{}{}", cfg.bucket.trim(), base_host, port_suffix);
        let p = if key.is_empty() {
            "/".to_string()
        } else {
            format!("/{}", percent_encode_path(key))
        };
        (vh, p)
    };

    let mut sorted_q: Vec<(String, String)> = query_pairs
        .iter()
        .map(|(k, v)| (percent_encode_segment(k), percent_encode_segment(v)))
        .collect();
    sorted_q.sort();
    let canonical_query = sorted_q
        .iter()
        .map(|(k, v)| format!("{}={}", k, v))
        .collect::<Vec<_>>()
        .join("&");

    let url = if canonical_query.is_empty() {
        format!("{}://{}{}", parsed.scheme(), host_header, canonical_uri)
    } else {
        format!(
            "{}://{}{}?{}",
            parsed.scheme(),
            host_header,
            canonical_uri,
            canonical_query
        )
    };
    Ok((url, host_header, canonical_uri))
}

async fn s3_request(
    session_id: &str,
    cfg: &S3Config,
    method: &str,
    key: &str,
    query_pairs: &[(&str, String)],
    extra_headers: &[(String, String)],
    body: &[u8],
    max_body: usize,
) -> Result<HttpResponse, String> {
    let (url, host_header, canonical_uri) = build_s3_url(cfg, key, query_pairs)?;
    let (date_stamp, amz_date) = amz_timestamps();
    let payload_hash = sha256_hex(body);
    let region = if cfg.region.trim().is_empty() {
        "auto"
    } else {
        cfg.region.trim()
    };

    let mut sign_headers: Vec<(String, String)> = vec![
        ("host".to_string(), host_header.to_ascii_lowercase()),
        ("x-amz-content-sha256".to_string(), payload_hash.clone()),
        ("x-amz-date".to_string(), amz_date.clone()),
    ];
    for (k, v) in extra_headers {
        let lk = k.to_ascii_lowercase();
        if lk != "host" && lk != "x-amz-date" && lk != "x-amz-content-sha256" {
            sign_headers.push((lk, v.trim().to_string()));
        }
    }
    sign_headers.sort_by(|a, b| a.0.cmp(&b.0));

    let canonical_headers = sign_headers
        .iter()
        .map(|(k, v)| format!("{}:{}\n", k, v))
        .collect::<String>();
    let signed_headers = sign_headers
        .iter()
        .map(|(k, _)| k.as_str())
        .collect::<Vec<_>>()
        .join(";");

    let mut sorted_q: Vec<(String, String)> = query_pairs
        .iter()
        .map(|(k, v)| (percent_encode_segment(k), percent_encode_segment(v)))
        .collect();
    sorted_q.sort();
    let canonical_query = sorted_q
        .iter()
        .map(|(k, v)| format!("{}={}", k, v))
        .collect::<Vec<_>>()
        .join("&");

    let canonical_req = format!(
        "{}\n{}\n{}\n{}\n{}\n{}",
        method, canonical_uri, canonical_query, canonical_headers, signed_headers, payload_hash
    );
    let scope = format!("{}/{}/s3/aws4_request", date_stamp, region);
    let string_to_sign = format!(
        "AWS4-HMAC-SHA256\n{}\n{}\n{}",
        amz_date,
        scope,
        sha256_hex(canonical_req.as_bytes())
    );

    let k_date = hmac_sha256(
        format!("AWS4{}", cfg.secret_key.trim()).as_bytes(),
        date_stamp.as_bytes(),
    );
    let k_region = hmac_sha256(&k_date, region.as_bytes());
    let k_service = hmac_sha256(&k_region, b"s3");
    let k_signing = hmac_sha256(&k_service, b"aws4_request");
    let sig = hex::encode(hmac_sha256(&k_signing, string_to_sign.as_bytes()));

    let auth = format!(
        "AWS4-HMAC-SHA256 Credential={}/{}, SignedHeaders={}, Signature={}",
        cfg.access_key.trim(),
        scope,
        signed_headers,
        sig
    );

    let mut req_headers = extra_headers.to_vec();
    req_headers.push(("x-amz-date".to_string(), amz_date));
    req_headers.push(("x-amz-content-sha256".to_string(), payload_hash));
    req_headers.push(("Authorization".to_string(), auth));

    http_request(
        session_id,
        method,
        &url,
        &req_headers,
        body,
        cfg.insecure_skip_verify,
        max_body,
        true,
    )
    .await
}

fn parse_list_v2(xml_bytes: &[u8], base_prefix: &str, rel_dir: &str) -> Vec<FsEntry> {
    let mut reader = Reader::from_reader(xml_bytes);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut entries = Vec::new();

    let mut section = "";
    let mut cur_tag = String::new();
    let mut key = String::new();
    let mut size: u64 = 0;
    let mut mod_time: i64 = 0;
    let mut etag: Option<String> = None;

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).into_owned();
                match name.as_str() {
                    "Contents" => {
                        section = "contents";
                        key.clear();
                        size = 0;
                        mod_time = 0;
                        etag = None;
                    }
                    "CommonPrefixes" => {
                        section = "prefix";
                        key.clear();
                    }
                    _ => cur_tag = name,
                }
            }
            Ok(Event::Text(e)) => {
                let txt = e.unescape().map(|c| c.into_owned()).unwrap_or_default();
                if section == "contents" {
                    match cur_tag.as_str() {
                        "Key" => key.push_str(&txt),
                        "Size" => {
                            if let Ok(n) = txt.trim().parse::<u64>() {
                                size = n;
                            }
                        }
                        "LastModified" => {
                            let ts = parse_rfc3339_or_http_date(&txt);
                            if ts > 0 {
                                mod_time = ts;
                            }
                        }
                        "ETag" => {
                            let cleaned = txt.trim().trim_matches('"').to_string();
                            if !cleaned.is_empty() {
                                etag = Some(cleaned);
                            }
                        }
                        _ => {}
                    }
                } else if section == "prefix" && cur_tag == "Prefix" {
                    key.push_str(&txt);
                }
            }
            Ok(Event::End(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).into_owned();
                if name == "Contents" && section == "contents" {
                    section = "";
                    if key != base_prefix && !key.ends_with('/') {
                        let stripped = key.strip_prefix(base_prefix).unwrap_or(&key);
                        let item_name = stripped.trim_matches('/');
                        if !item_name.is_empty() && !item_name.contains('/') {
                            entries.push(FsEntry {
                                name: item_name.to_string(),
                                path: join_path(rel_dir, item_name),
                                is_dir: false,
                                size,
                                mod_time,
                                mime: guess_mime(item_name),
                                id: None,
                                etag: etag.clone(),
                            });
                        }
                    }
                } else if name == "CommonPrefixes" && section == "prefix" {
                    section = "";
                    let stripped = key.strip_prefix(base_prefix).unwrap_or(&key);
                    let dir_name = stripped.trim_matches('/');
                    if !dir_name.is_empty() {
                        entries.push(FsEntry {
                            name: dir_name.to_string(),
                            path: join_path(rel_dir, dir_name),
                            is_dir: true,
                            size: 0,
                            mod_time: 0,
                            mime: None,
                            id: None,
                            etag: None,
                        });
                    }
                }
                cur_tag.clear();
            }
            Ok(Event::Eof) => break,
            Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    sort_entries(&mut entries);
    entries
}

pub async fn handle_req(session_id: &str, cfg: &S3Config, req: FsReq) -> Result<serde_json::Value, String> {
    match req.op.as_str() {
        "test" | "list" => {
            let rel = normalize_path(&req.path);
            let mut pref = full_key(cfg, &rel);
            if !pref.is_empty() && !pref.ends_with('/') {
                pref.push('/');
            }
            let query = vec![
                ("list-type", "2".to_string()),
                ("delimiter", "/".to_string()),
                ("prefix", pref.clone()),
                ("max-keys", "1000".to_string()),
            ];
            let resp = s3_request(session_id, cfg, "GET", "", &query, &[], &[], 8 * 1024 * 1024).await?;
            if resp.status != 200 {
                return Err(format!(
                    "S3 列目录失败（HTTP {}）：{}",
                    resp.status,
                    resp.text().chars().take(180).collect::<String>()
                ));
            }
            let entries = parse_list_v2(&resp.body, &pref, &rel);
            Ok(serde_json::json!({ "path": rel, "entries": entries }))
        }
        "write" => {
            let rel = normalize_path(&req.path);
            let key = full_key(cfg, &rel);
            let hdrs = vec![("Content-Type".to_string(), "application/octet-stream".to_string())];
            let resp = s3_request(session_id, cfg, "PUT", &key, &[], &hdrs, &req.data, 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201 | 204) {
                return Err(format!("S3 上传失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel, "size": req.data.len() }))
        }
        "mkdir" => {
            let rel = normalize_path(&req.path);
            let mut key = full_key(cfg, &rel);
            if !key.ends_with('/') {
                key.push('/');
            }
            let resp = s3_request(session_id, cfg, "PUT", &key, &[], &[], &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201 | 204) {
                return Err(format!("S3 创建目录失败（HTTP {}）", resp.status));
            }
            Ok(serde_json::json!({ "path": rel }))
        }
        "rename" => {
            let src = normalize_path(&req.path);
            let dst = normalize_path(&req.to);
            let src_key = full_key(cfg, &src);
            let dst_key = full_key(cfg, &dst);
            let copy_src = format!(
                "/{}/{}",
                percent_encode_segment(cfg.bucket.trim()),
                percent_encode_path(&src_key)
            );
            let hdrs = vec![("x-amz-copy-source".to_string(), copy_src)];
            let resp = s3_request(session_id, cfg, "PUT", &dst_key, &[], &hdrs, &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 201) {
                return Err(format!("S3 复制对象失败（HTTP {}）", resp.status));
            }
            let _ = s3_request(session_id, cfg, "DELETE", &src_key, &[], &[], &[], 64 * 1024).await;
            Ok(serde_json::json!({ "path": dst }))
        }
        "delete" => {
            let rel = normalize_path(&req.path);
            let key = full_key(cfg, &rel);
            let resp = s3_request(session_id, cfg, "DELETE", &key, &[], &[], &[], 64 * 1024).await?;
            if !matches!(resp.status, 200 | 202 | 204 | 404) {
                return Err(format!("S3 删除失败（HTTP {}）", resp.status));
            }
            // Also try deleting folder marker if it was a virtual directory
            let marker = format!("{}/", key.trim_end_matches('/'));
            let _ = s3_request(session_id, cfg, "DELETE", &marker, &[], &[], &[], 64 * 1024).await;
            Ok(serde_json::json!({ "path": rel }))
        }
        _ => Err(format!("不支持的操作：{}", req.op)),
    }
}

pub async fn read_file(
    session_id: &str,
    cfg: &S3Config,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    let rel = normalize_path(path);
    let key = full_key(cfg, &rel);
    let resp = s3_request(session_id, cfg, "GET", &key, &[], &[], &[], max_bytes).await?;
    if !matches!(resp.status, 200 | 206) {
        return Err(format!("S3 读取失败（HTTP {}）", resp.status));
    }
    let total = resp
        .header("content-length")
        .and_then(|v| v.parse::<u64>().ok())
        .unwrap_or(resp.body.len() as u64);
    Ok((resp.body, total, resp.truncated))
}
