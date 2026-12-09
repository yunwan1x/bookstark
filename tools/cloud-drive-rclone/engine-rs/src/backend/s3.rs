use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{
    aws_date_parts, base_name, hex_encode, join_path, parse_date_to_iso, url_encode_path,
    url_encode_path_segment,
};
use hmac::{Hmac, Mac};
use quick_xml::events::Event;
use quick_xml::Reader;
use sha2::{Digest, Sha256};
use std::collections::BTreeMap;
use url::Url;

use super::{DirectLink, Item};

type HmacSha256 = Hmac<Sha256>;

pub struct S3Backend {
    remote_name: String,
    endpoint: Url,
    region: String,
    access_key: String,
    secret_key: String,
    session_token: String,
    force_path_style: bool,
    root_bucket: String,
    root_prefix: String,
}

impl S3Backend {
    pub fn new(remote_name: String, values: &BTreeMap<String, String>) -> Result<Self> {
        let access_key = values
            .get("access_key_id")
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("S3 缺少 Access Key ID"))?;
        let secret_key = values
            .get("secret_access_key")
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("S3 缺少 Secret Access Key"))?;
        let region = values
            .get("region")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or("us-east-1")
            .to_string();
        let raw_endpoint = values
            .get("endpoint")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .map(|s| {
                if s.starts_with("http://") || s.starts_with("https://") {
                    s.to_string()
                } else {
                    format!("https://{s}")
                }
            })
            .unwrap_or_else(|| format!("https://s3.{region}.amazonaws.com"));
        let endpoint = Url::parse(&raw_endpoint).map_err(|_| EngineError::public("S3 端点地址无效"))?;
        let force_path_style = values
            .get("force_path_style")
            .map(|v| v.eq_ignore_ascii_case("true"))
            .unwrap_or_else(|| values.get("endpoint").is_some_and(|e| !e.trim().is_empty()));
        let session_token = values
            .get("session_token")
            .map(|s| s.trim().to_string())
            .unwrap_or_default();

        let root = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/'))
            .unwrap_or("");
        let (root_bucket, root_prefix) = if root.is_empty() {
            (String::new(), String::new())
        } else if let Some((b, p)) = root.split_once('/') {
            (b.to_string(), p.trim_matches('/').to_string())
        } else {
            (root.to_string(), String::new())
        };

        Ok(Self {
            remote_name,
            endpoint,
            region,
            access_key,
            secret_key,
            session_token,
            force_path_style,
            root_bucket,
            root_prefix,
        })
    }

    fn split_bucket_key(&self, rel: &str) -> Option<(String, String)> {
        if !self.root_bucket.is_empty() {
            return Some((self.root_bucket.clone(), join_path(&self.root_prefix, rel)));
        }
        let clean = rel.trim_matches('/');
        if clean.is_empty() {
            return None;
        }
        if let Some((b, rest)) = clean.split_once('/') {
            Some((b.to_string(), rest.trim_matches('/').to_string()))
        } else {
            Some((clean.to_string(), String::new()))
        }
    }

    fn build_url_and_host(&self, bucket: Option<&str>, key: &str, query: &[(&str, &str)]) -> (String, String, String, String) {
        let scheme = self.endpoint.scheme();
        let base_host = self.endpoint.host_str().unwrap_or("");
        let port = self.endpoint.port();
        let default_port = if scheme == "https" { 443 } else { 80 };
        let port_suffix = match port {
            Some(p) if p != default_port => format!(":{p}"),
            _ => String::new(),
        };

        let (host_header, canonical_uri) = match bucket {
            None => (format!("{base_host}{port_suffix}"), "/".to_string()),
            Some(b) if self.force_path_style || b.contains('.') => {
                let mut uri = format!("/{}", url_encode_path_segment(b));
                if !key.is_empty() {
                    uri.push('/');
                    uri.push_str(&url_encode_path(key));
                }
                (format!("{base_host}{port_suffix}"), uri)
            }
            Some(b) => {
                let uri = if key.is_empty() {
                    "/".to_string()
                } else {
                    format!("/{}", url_encode_path(key))
                };
                (format!("{b}.{base_host}{port_suffix}"), uri)
            }
        };

        let mut sorted_q: Vec<(String, String)> = query
            .iter()
            .map(|(k, v)| (url_encode_path_segment(k), url_encode_path_segment(v)))
            .collect();
        sorted_q.sort();
        let canonical_query = sorted_q
            .iter()
            .map(|(k, v)| format!("{k}={v}"))
            .collect::<Vec<_>>()
            .join("&");

        let full_url = if canonical_query.is_empty() {
            format!("{scheme}://{host_header}{canonical_uri}")
        } else {
            format!("{scheme}://{host_header}{canonical_uri}?{canonical_query}")
        };
        (full_url, host_header, canonical_uri, canonical_query)
    }

    fn sign_headers(
        &self,
        method: &str,
        host_header: &str,
        canonical_uri: &str,
        canonical_query: &str,
        payload_hash: &str,
        extra: &[(String, String)],
    ) -> Vec<(String, String)> {
        let (date_stamp, amz_date) = aws_date_parts();
        let mut hmap: BTreeMap<String, String> = BTreeMap::new();
        hmap.insert("host".to_string(), host_header.to_string());
        hmap.insert("x-amz-content-sha256".to_string(), payload_hash.to_string());
        hmap.insert("x-amz-date".to_string(), amz_date.clone());
        if !self.session_token.is_empty() {
            hmap.insert("x-amz-security-token".to_string(), self.session_token.clone());
        }
        for (k, v) in extra {
            hmap.insert(k.to_ascii_lowercase(), v.trim().to_string());
        }

        let mut canonical_headers = String::new();
        let mut signed_headers = Vec::new();
        for (k, v) in &hmap {
            canonical_headers.push_str(k);
            canonical_headers.push(':');
            canonical_headers.push_str(v);
            canonical_headers.push('\n');
            signed_headers.push(k.as_str());
        }
        let signed_headers_str = signed_headers.join(";");
        let canonical_req = format!(
            "{method}\n{canonical_uri}\n{canonical_query}\n{canonical_headers}\n{signed_headers_str}\n{payload_hash}"
        );
        let req_hash = hex_encode(&Sha256::digest(canonical_req.as_bytes()));
        let scope = format!("{date_stamp}/{}/s3/aws4_request", self.region);
        let string_to_sign = format!("AWS4-HMAC-SHA256\n{amz_date}\n{scope}\n{req_hash}");

        let k_date = hmac_sha256(format!("AWS4{}", self.secret_key).as_bytes(), date_stamp.as_bytes());
        let k_region = hmac_sha256(&k_date, self.region.as_bytes());
        let k_service = hmac_sha256(&k_region, b"s3");
        let k_signing = hmac_sha256(&k_service, b"aws4_request");
        let signature = hex_encode(&hmac_sha256(&k_signing, string_to_sign.as_bytes()));

        let auth = format!(
            "AWS4-HMAC-SHA256 Credential={}/{scope}, SignedHeaders={signed_headers_str}, Signature={signature}",
            self.access_key
        );

        let mut out: Vec<(String, String)> = hmap.into_iter().collect();
        out.push(("Authorization".to_string(), auth));
        out
    }

    fn check_status(status: u16) -> Result<()> {
        match status {
            200..=299 => Ok(()),
            401 => Err(EngineError::internal("401 unauthorized")),
            403 => Err(EngineError::internal("403 access denied")),
            404 => Err(EngineError::NotFound),
            _ => Err(EngineError::internal(format!("s3 http {status}"))),
        }
    }

    pub async fn list(&self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let Some((bucket, prefix_base)) = self.split_bucket_key(folder) else {
            // List buckets at root
            let (url, host, uri, query) = self.build_url_and_host(None, "", &[]);
            let empty_hash = hex_encode(&Sha256::digest(b""));
            let headers = self.sign_headers("GET", &host, &uri, &query, &empty_hash, &[]);
            let mut req = HttpRequest::new("GET", &url);
            req.headers = headers;
            let resp = http::send(req, cancel).await?;
            Self::check_status(resp.status)?;
            let buckets = parse_list_buckets(&resp.body);
            return Ok(buckets
                .into_iter()
                .map(|(name, created)| Item {
                    path: name.clone(),
                    name,
                    remote: self.remote_name.clone(),
                    size: -1,
                    dir: true,
                    time: parse_date_to_iso(&created),
                })
                .collect());
        };

        let prefix = if prefix_base.is_empty() {
            String::new()
        } else {
            format!("{prefix_base}/")
        };

        let mut items = Vec::new();
        let mut seen_dirs = std::collections::BTreeSet::new();
        let mut continuation: Option<String> = None;

        for _page in 0..20 {
            let mut q: Vec<(&str, &str)> = vec![("list-type", "2"), ("delimiter", "/")];
            if !prefix.is_empty() {
                q.push(("prefix", &prefix));
            }
            if let Some(ref tok) = continuation {
                q.push(("continuation-token", tok));
            }
            let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), "", &q);
            let empty_hash = hex_encode(&Sha256::digest(b""));
            let headers = self.sign_headers("GET", &host, &uri, &cquery, &empty_hash, &[]);
            let mut req = HttpRequest::new("GET", &url);
            req.headers = headers;
            let resp = http::send(req, cancel).await?;
            Self::check_status(resp.status)?;

            let parsed = parse_list_objects_v2(&resp.body);
            for dir_prefix in parsed.common_prefixes {
                let clean_key = dir_prefix.trim_end_matches('/');
                let rel = self.key_to_rel(&bucket, clean_key);
                let name = base_name(&rel).to_string();
                if !name.is_empty() && seen_dirs.insert(rel.clone()) {
                    items.push(Item {
                        name,
                        path: rel,
                        remote: self.remote_name.clone(),
                        size: -1,
                        dir: true,
                        time: String::new(),
                    });
                }
            }
            for obj in parsed.contents {
                if obj.key == prefix || obj.key.ends_with('/') {
                    continue;
                }
                let rel = self.key_to_rel(&bucket, &obj.key);
                let name = base_name(&rel).to_string();
                if name.is_empty() {
                    continue;
                }
                items.push(Item {
                    name,
                    path: rel,
                    remote: self.remote_name.clone(),
                    size: obj.size,
                    dir: false,
                    time: parse_date_to_iso(&obj.modified),
                });
            }
            if parsed.is_truncated && parsed.next_token.is_some() {
                continuation = parsed.next_token;
            } else {
                break;
            }
        }
        Ok(items)
    }

    fn key_to_rel(&self, bucket: &str, key: &str) -> String {
        if !self.root_bucket.is_empty() {
            if self.root_prefix.is_empty() {
                key.trim_matches('/').to_string()
            } else {
                let pfx = format!("{}/", self.root_prefix.trim_matches('/'));
                key.strip_prefix(&pfx).unwrap_or(key).trim_matches('/').to_string()
            }
        } else if key.is_empty() {
            bucket.to_string()
        } else {
            format!("{bucket}/{}", key.trim_matches('/'))
        }
    }

    pub async fn mkdir(&self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let Some((bucket, key)) = self.split_bucket_key(folder) else {
            return Err(EngineError::public("请先进入一个存储桶再新建文件夹"));
        };
        if key.is_empty() {
            // Create bucket if at bucket level
            let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), "", &[]);
            let empty_hash = hex_encode(&Sha256::digest(b""));
            let headers = self.sign_headers("PUT", &host, &uri, &cquery, &empty_hash, &[]);
            let mut req = HttpRequest::new("PUT", &url);
            req.headers = headers;
            let resp = http::send(req, cancel).await?;
            if matches!(resp.status, 200..=299 | 409) {
                return Ok(());
            }
            return Self::check_status(resp.status);
        }
        // S3 directory placeholder object `<key>/`
        let dir_key = format!("{}/", key.trim_end_matches('/'));
        let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), &dir_key, &[]);
        let empty_hash = hex_encode(&Sha256::digest(b""));
        let headers = self.sign_headers("PUT", &host, &uri, &cquery, &empty_hash, &[]);
        let mut req = HttpRequest::new("PUT", &url);
        req.headers = headers;
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)
    }

    pub async fn exists(&self, path: &str, cancel: &CancelToken) -> Result<bool> {
        let Some((bucket, key)) = self.split_bucket_key(path) else {
            return Ok(false);
        };
        if key.is_empty() {
            return Ok(false);
        }
        let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), &key, &[]);
        let empty_hash = hex_encode(&Sha256::digest(b""));
        let headers = self.sign_headers("HEAD", &host, &uri, &cquery, &empty_hash, &[]);
        let mut req = HttpRequest::new("HEAD", &url);
        req.headers = headers;
        let resp = http::send(req, cancel).await?;
        match resp.status {
            200..=299 => Ok(true),
            404 => Ok(false),
            s => {
                Self::check_status(s)?;
                Ok(false)
            }
        }
    }

    pub async fn upload(&self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let Some((bucket, key)) = self.split_bucket_key(path) else {
            return Err(EngineError::public("请先进入目标存储桶再上传"));
        };
        if key.is_empty() {
            return Err(EngineError::public("上传路径无效"));
        }
        if self.exists(path, cancel).await? {
            return Err(EngineError::public("目标文件已存在"));
        }
        // Compute streaming SHA256 so all S3-compatible servers (including strict ones that reject UNSIGNED-PAYLOAD on HTTP) accept it.
        source.reset();
        let mut hasher = Sha256::new();
        loop {
            let chunk = source.read_chunk(256 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            hasher.update(&chunk);
        }
        let payload_hash = hex_encode(&hasher.finalize());
        source.reset();

        let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), &key, &[]);
        let headers = self.sign_headers(
            "PUT",
            &host,
            &uri,
            &cquery,
            &payload_hash,
            &[("content-type".to_string(), "application/octet-stream".to_string())],
        );
        let resp = http::send_streaming("PUT", &url, headers, source, cancel).await?;
        Self::check_status(resp.status)
    }

    pub async fn download(&self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let Some((bucket, key)) = self.split_bucket_key(path) else {
            return Err(EngineError::NotFound);
        };
        let (url, host, uri, cquery) = self.build_url_and_host(Some(&bucket), &key, &[]);
        let empty_hash = hex_encode(&Sha256::digest(b""));
        let headers = self.sign_headers("GET", &host, &uri, &cquery, &empty_hash, &[]);
        let mut req = HttpRequest::new("GET", &url);
        req.headers = headers;
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)?;
        Ok(resp.body)
    }

    async fn remove_key(&self, bucket: &str, key: &str, cancel: &CancelToken) -> Result<()> {
        let (url, host, uri, cquery) = self.build_url_and_host(Some(bucket), key, &[]);
        let empty_hash = hex_encode(&Sha256::digest(b""));
        let headers = self.sign_headers("DELETE", &host, &uri, &cquery, &empty_hash, &[]);
        let mut req = HttpRequest::new("DELETE", &url);
        req.headers = headers;
        let resp = http::send(req, cancel).await?;
        if resp.status == 404 {
            return Ok(());
        }
        Self::check_status(resp.status)
    }

    async fn list_all_keys(&self, bucket: &str, prefix: &str, cancel: &CancelToken) -> Result<Vec<String>> {
        let mut keys = Vec::new();
        let mut token: Option<String> = None;
        for _ in 0..200 {
            cancel.check()?;
            let mut q: Vec<(&str, String)> = vec![
                ("list-type", "2".to_string()),
                ("max-keys", "1000".to_string()),
            ];
            if !prefix.is_empty() {
                q.push(("prefix", prefix.to_string()));
            }
            if let Some(ref t) = token {
                q.push(("continuation-token", t.clone()));
            }
            let q_refs: Vec<(&str, &str)> = q.iter().map(|(k, v)| (*k, v.as_str())).collect();
            let (url, host, uri, cquery) = self.build_url_and_host(Some(bucket), "", &q_refs);
            let empty_hash = hex_encode(&Sha256::digest(b""));
            let headers = self.sign_headers("GET", &host, &uri, &cquery, &empty_hash, &[]);
            let mut req = HttpRequest::new("GET", &url);
            req.headers = headers;
            let resp = http::send(req, cancel).await?;
            Self::check_status(resp.status)?;
            let parsed = parse_list_objects_v2(&resp.body);
            for obj in parsed.contents {
                keys.push(obj.key);
            }
            if parsed.is_truncated && parsed.next_token.is_some() {
                token = parsed.next_token;
            } else {
                break;
            }
        }
        Ok(keys)
    }

    async fn copy_single_object(
        &self,
        src_bucket: &str,
        src_key: &str,
        dst_bucket: &str,
        dst_key: &str,
        cancel: &CancelToken,
    ) -> Result<()> {
        let copy_src = format!(
            "/{}/{}",
            url_encode_path_segment(src_bucket),
            url_encode_path(src_key)
        );
        let (url, host, uri, cquery) = self.build_url_and_host(Some(dst_bucket), dst_key, &[]);
        let empty_hash = hex_encode(&Sha256::digest(b""));
        let headers = self.sign_headers(
            "PUT",
            &host,
            &uri,
            &cquery,
            &empty_hash,
            &[("x-amz-copy-source".to_string(), copy_src)],
        );
        let mut req = HttpRequest::new("PUT", &url);
        req.headers = headers;
        let resp = http::send(req, cancel).await?;
        Self::check_status(resp.status)
    }

    pub async fn remove_any(&self, path: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let Some((bucket, key)) = self.split_bucket_key(path) else {
            return Err(EngineError::NotFound);
        };
        if key.is_empty() {
            return Err(EngineError::public("不能直接删除存储桶"));
        }
        if !dir {
            return self.remove_key(&bucket, &key, cancel).await;
        }
        let prefix = format!("{}/", key.trim_end_matches('/'));
        let keys = self.list_all_keys(&bucket, &prefix, cancel).await?;
        for k in keys {
            cancel.check()?;
            self.remove_key(&bucket, &k, cancel).await?;
        }
        let _ = self.remove_key(&bucket, &prefix, cancel).await;
        Ok(())
    }

    pub async fn copy_path(&self, src: &str, dest: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let (Some((sb, sk)), Some((db, dk))) = (self.split_bucket_key(src), self.split_bucket_key(dest)) else {
            return Err(EngineError::public("请在存储桶内执行复制"));
        };
        if sk.is_empty() || dk.is_empty() {
            return Err(EngineError::public("存储桶层级不支持此操作"));
        }
        if !dir {
            if self.exists(dest, cancel).await? {
                return Err(EngineError::public("目标文件已存在"));
            }
            return self.copy_single_object(&sb, &sk, &db, &dk, cancel).await;
        }
        let src_prefix = format!("{}/", sk.trim_end_matches('/'));
        let dst_prefix = format!("{}/", dk.trim_end_matches('/'));
        let keys = self.list_all_keys(&sb, &src_prefix, cancel).await?;
        if keys.is_empty() {
            // Copy empty directory marker
            self.mkdir(dest, cancel).await?;
            return Ok(());
        }
        for k in keys {
            cancel.check()?;
            let suffix = k.strip_prefix(&src_prefix).unwrap_or(&k);
            let new_key = format!("{dst_prefix}{suffix}");
            self.copy_single_object(&sb, &k, &db, &new_key, cancel).await?;
        }
        Ok(())
    }

    pub async fn move_path(&self, src: &str, dest: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        self.copy_path(src, dest, dir, cancel).await?;
        self.remove_any(src, dir, cancel).await
    }

    pub fn direct_link(&self, path: &str) -> Result<DirectLink> {
        let Some((bucket, key)) = self.split_bucket_key(path) else {
            return Err(EngineError::NotFound);
        };
        if key.is_empty() {
            return Err(EngineError::public("请选择具体文件获取直链"));
        }
        let expires = 3600i64;
        let (date_stamp, amz_date) = aws_date_parts();
        let scope = format!("{date_stamp}/{}/s3/aws4_request", self.region);
        let credential = format!("{}/{scope}", self.access_key);
        let mut q: Vec<(&str, String)> = vec![
            ("X-Amz-Algorithm", "AWS4-HMAC-SHA256".to_string()),
            ("X-Amz-Credential", credential),
            ("X-Amz-Date", amz_date.clone()),
            ("X-Amz-Expires", expires.to_string()),
            ("X-Amz-SignedHeaders", "host".to_string()),
        ];
        if !self.session_token.is_empty() {
            q.push(("X-Amz-Security-Token", self.session_token.clone()));
        }
        let q_refs: Vec<(&str, &str)> = q.iter().map(|(k, v)| (*k, v.as_str())).collect();
        let (_, host, uri, cquery) = self.build_url_and_host(Some(&bucket), &key, &q_refs);
        let canonical_req = format!(
            "GET\n{uri}\n{cquery}\nhost:{host}\n\nhost\nUNSIGNED-PAYLOAD"
        );
        let req_hash = hex_encode(&Sha256::digest(canonical_req.as_bytes()));
        let string_to_sign = format!("AWS4-HMAC-SHA256\n{amz_date}\n{scope}\n{req_hash}");
        let k_date = hmac_sha256(format!("AWS4{}", self.secret_key).as_bytes(), date_stamp.as_bytes());
        let k_region = hmac_sha256(&k_date, self.region.as_bytes());
        let k_service = hmac_sha256(&k_region, b"s3");
        let k_signing = hmac_sha256(&k_service, b"aws4_request");
        let sig = hex_encode(&hmac_sha256(&k_signing, string_to_sign.as_bytes()));
        let scheme = self.endpoint.scheme();
        let url = format!("{scheme}://{host}{uri}?{cquery}&X-Amz-Signature={sig}");
        Ok(DirectLink {
            url,
            headers: BTreeMap::new(),
            expires_in: expires,
            browser_direct: true,
        })
    }
}

fn hmac_sha256(key: &[u8], data: &[u8]) -> [u8; 32] {
    let mut mac = HmacSha256::new_from_slice(key).expect("hmac key");
    mac.update(data);
    mac.finalize().into_bytes().into()
}

fn parse_list_buckets(xml: &[u8]) -> Vec<(String, String)> {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut out = Vec::new();
    let mut in_bucket = false;
    let mut tag = String::new();
    let mut name = String::new();
    let mut date = String::new();
    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                tag = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if tag == "Bucket" {
                    in_bucket = true;
                    name.clear();
                    date.clear();
                }
            }
            Ok(Event::Text(t)) if in_bucket => {
                let v = t.unescape().unwrap_or_default();
                if tag == "Name" {
                    name.push_str(&v);
                } else if tag == "CreationDate" {
                    date.push_str(&v);
                }
            }
            Ok(Event::End(e)) => {
                if e.name().as_ref() == b"Bucket" && in_bucket {
                    in_bucket = false;
                    if !name.is_empty() {
                        out.push((name.clone(), date.clone()));
                    }
                }
                tag.clear();
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    out
}

struct S3Obj {
    key: String,
    size: i64,
    modified: String,
}

struct S3ListResult {
    contents: Vec<S3Obj>,
    common_prefixes: Vec<String>,
    is_truncated: bool,
    next_token: Option<String>,
}

fn parse_list_objects_v2(xml: &[u8]) -> S3ListResult {
    let mut reader = Reader::from_reader(xml);
    reader.config_mut().trim_text(true);
    let mut buf = Vec::new();
    let mut res = S3ListResult {
        contents: Vec::new(),
        common_prefixes: Vec::new(),
        is_truncated: false,
        next_token: None,
    };
    let mut stack: Vec<String> = Vec::new();
    let mut cur_obj: Option<S3Obj> = None;
    let mut cur_prefix = String::new();

    loop {
        match reader.read_event_into(&mut buf) {
            Ok(Event::Start(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if name == "Contents" {
                    cur_obj = Some(S3Obj {
                        key: String::new(),
                        size: 0,
                        modified: String::new(),
                    });
                } else if name == "CommonPrefixes" {
                    cur_prefix.clear();
                }
                stack.push(name);
            }
            Ok(Event::Text(t)) => {
                let val = t.unescape().unwrap_or_default();
                let top = stack.last().map(|s| s.as_str()).unwrap_or("");
                let parent = stack.len().checked_sub(2).and_then(|i| stack.get(i)).map(|s| s.as_str()).unwrap_or("");
                if let Some(obj) = cur_obj.as_mut() {
                    match top {
                        "Key" => obj.key.push_str(&val),
                        "Size" => obj.size = val.trim().parse().unwrap_or(0),
                        "LastModified" => obj.modified.push_str(&val),
                        _ => {}
                    }
                } else if parent == "CommonPrefixes" && top == "Prefix" {
                    cur_prefix.push_str(&val);
                } else if top == "IsTruncated" {
                    res.is_truncated = val.trim().eq_ignore_ascii_case("true");
                } else if top == "NextContinuationToken" {
                    let s = val.trim().to_string();
                    if !s.is_empty() {
                        res.next_token = Some(s);
                    }
                }
            }
            Ok(Event::End(e)) => {
                let name = String::from_utf8_lossy(e.name().as_ref()).to_string();
                if name == "Contents" {
                    if let Some(o) = cur_obj.take() {
                        res.contents.push(o);
                    }
                } else if name == "CommonPrefixes" && !cur_prefix.is_empty() {
                    res.common_prefixes.push(cur_prefix.clone());
                    cur_prefix.clear();
                }
                stack.pop();
            }
            Ok(Event::Eof) | Err(_) => break,
            _ => {}
        }
        buf.clear();
    }
    res
}
