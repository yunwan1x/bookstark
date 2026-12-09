use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::util::{
    base_name, hex_encode, join_path, parent_path, unix_secs_to_iso, url_encode_path_segment,
};
use md5::{Digest as _, Md5};
use serde::Deserialize;
use std::collections::BTreeMap;

use super::{DirectLink, Item, QuotaInfo};

const BAIDU_API: &str = "https://pan.baidu.com/rest/2.0";
const BAIDU_UPLOAD: &str = "https://d.pcs.baidu.com/rest/2.0/pcs/superfile2";
const BAIDU_UA: &str = "pan.baidu.com";

pub struct BaiduBackend {
    remote_name: String,
    access_token: String,
    refresh_token: String,
    client_id: String,
    client_secret: String,
    oauth_token_url: String,
    root_prefix: String,
    pub updated_fields: BTreeMap<String, String>,
}

#[derive(Deserialize)]
struct BaiduFile {
    fs_id: u64,
    #[serde(default)]
    server_filename: String,
    #[serde(default)]
    size: i64,
    #[serde(default)]
    isdir: i32,
    #[serde(default)]
    server_mtime: i64,
}

#[derive(Deserialize)]
struct BaiduListResp {
    #[serde(default)]
    list: Vec<BaiduFile>,
}

impl BaiduBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let access_token = values.get("access_token").cloned().unwrap_or_default();
        let refresh_token = values.get("refresh_token").cloned().unwrap_or_default();
        if access_token.is_empty() && refresh_token.is_empty() {
            return Err(EngineError::public("百度网盘缺少访问令牌，请先完成授权或填写 Refresh Token"));
        }
        let client_id = values.get("client_id").cloned().unwrap_or_default();
        let client_secret = values.get("client_secret").cloned().unwrap_or_default();
        let oauth_token_url = values.get("oauth_token_url").cloned().unwrap_or_default();
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();

        let mut backend = Self {
            remote_name,
            access_token,
            refresh_token,
            client_id,
            client_secret,
            oauth_token_url,
            root_prefix,
            updated_fields: BTreeMap::new(),
        };
        if backend.access_token.is_empty() {
            backend.refresh_access_token(cancel).await?;
        }
        Ok(backend)
    }

    fn remote_path(&self, rel: &str) -> String {
        let combined = join_path(&self.root_prefix, rel);
        if combined.is_empty() {
            "/".to_string()
        } else {
            format!("/{combined}")
        }
    }

    async fn refresh_access_token(&mut self, cancel: &CancelToken) -> Result<()> {
        if self.refresh_token.is_empty() {
            return Err(EngineError::public("百度网盘访问令牌已过期，请重新授权"));
        }
        let url = if !self.client_id.is_empty() && !self.client_secret.is_empty() {
            format!(
                "https://openapi.baidu.com/oauth/2.0/token?grant_type=refresh_token&refresh_token={}&client_id={}&client_secret={}",
                url_encode_path_segment(&self.refresh_token),
                url_encode_path_segment(&self.client_id),
                url_encode_path_segment(&self.client_secret),
            )
        } else {
            let base = if self.oauth_token_url.is_empty() {
                "https://api.oplist.org/baiduyun/renewapi"
            } else {
                self.oauth_token_url.as_str()
            };
            let sep = if base.contains('?') { '&' } else { '?' };
            format!(
                "{base}{sep}refresh_ui={}&server_use=true&driver_txt=baiduyun_go",
                url_encode_path_segment(&self.refresh_token)
            )
        };
        let resp = http::send(HttpRequest::new("GET", &url), cancel).await?;
        let v: serde_json::Value = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::public("百度网盘刷新令牌返回格式异常"))?;
        let at = v
            .get("access_token")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| {
                let msg = v
                    .get("error_description")
                    .or_else(|| v.get("text"))
                    .and_then(|s| s.as_str())
                    .unwrap_or("请重新授权");
                EngineError::public(format!("百度网盘刷新令牌失败：{msg}"))
            })?
            .to_string();
        let rt = v
            .get("refresh_token")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .unwrap_or(&self.refresh_token)
            .to_string();
        self.access_token = at.clone();
        self.refresh_token = rt.clone();
        self.updated_fields.insert("access_token".to_string(), at);
        self.updated_fields.insert("refresh_token".to_string(), rt);
        Ok(())
    }

    async fn api_request(
        &mut self,
        pathname: &str,
        method: &str,
        query: &[(&str, String)],
        form: Option<&[(&str, String)]>,
        cancel: &CancelToken,
    ) -> Result<Vec<u8>> {
        for attempt in 0..2 {
            let mut q = url::form_urlencoded::Serializer::new(String::new());
            q.append_pair("access_token", &self.access_token);
            for (k, v) in query {
                q.append_pair(k, v);
            }
            let full_url = format!("{BAIDU_API}{pathname}?{}", q.finish());
            let body_bytes = form.map(|pairs| {
                let mut s = url::form_urlencoded::Serializer::new(String::new());
                for (k, v) in pairs {
                    s.append_pair(k, v);
                }
                s.finish().into_bytes()
            });
            let mut req = HttpRequest::new(method, &full_url).header("User-Agent", BAIDU_UA);
            if let Some(ref b) = body_bytes {
                req = req
                    .header("Content-Type", "application/x-www-form-urlencoded")
                    .body(b);
            }
            let resp = http::send(req, cancel).await?;
            let errno = serde_json::from_slice::<serde_json::Value>(&resp.body)
                .ok()
                .and_then(|v| v.get("errno").and_then(|e| e.as_i64()))
                .unwrap_or(0);
            if matches!(errno, 111 | -6 | 20016 | 20017) {
                if attempt == 0 {
                    self.refresh_access_token(cancel).await?;
                    continue;
                }
                return Err(EngineError::internal("401 baidu token invalid"));
            }
            if errno == -9 {
                return Err(EngineError::NotFound);
            }
            if errno != 0 {
                return Err(EngineError::public(format!("百度网盘接口错误 (errno={errno})")));
            }
            return Ok(resp.body);
        }
        Err(EngineError::internal("401 baidu auth failed"))
    }

    async fn list_raw(&mut self, dir: &str, cancel: &CancelToken) -> Result<Vec<BaiduFile>> {
        let remote_dir = self.remote_path(dir);
        let mut start = 0usize;
        let limit = 1000usize;
        let mut out = Vec::new();
        for _page in 0..10 {
            let body = self
                .api_request(
                    "/xpan/file",
                    "GET",
                    &[
                        ("method", "list".to_string()),
                        ("dir", remote_dir.clone()),
                        ("web", "web".to_string()),
                        ("order", "name".to_string()),
                        ("start", start.to_string()),
                        ("limit", limit.to_string()),
                    ],
                    None,
                    cancel,
                )
                .await?;
            let parsed: BaiduListResp = serde_json::from_slice(&body)
                .map_err(|e| EngineError::internal(format!("baidu list parse: {e}")))?;
            let count = parsed.list.len();
            out.extend(parsed.list);
            if count < limit {
                break;
            }
            start += limit;
        }
        Ok(out)
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let files = self.list_raw(folder, cancel).await?;
        Ok(files
            .into_iter()
            .map(|f| {
                let is_dir = f.isdir != 0;
                Item {
                    path: join_path(folder, &f.server_filename),
                    name: f.server_filename,
                    remote: self.remote_name.clone(),
                    size: if is_dir { -1 } else { f.size },
                    dir: is_dir,
                    time: unix_secs_to_iso(f.server_mtime),
                }
            })
            .collect())
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
        let mut acc = String::new();
        for part in parts {
            acc = join_path(&acc, part);
            let target = self.remote_path(&acc);
            let _ = self
                .api_request(
                    "/xpan/file",
                    "POST",
                    &[("method", "create".to_string())],
                    Some(&[
                        ("path", target),
                        ("size", "0".to_string()),
                        ("isdir", "1".to_string()),
                        ("rtype", "3".to_string()),
                    ]),
                    cancel,
                )
                .await?;
        }
        Ok(())
    }

    pub async fn upload(&mut self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let total = source.len();
        if total == 0 {
            return Err(EngineError::public("百度网盘不支持上传 0 字节空文件"));
        }
        let parent = parent_path(path);
        if !parent.is_empty() {
            self.mkdir(parent, cancel).await?;
        }
        // Check if file already exists
        let siblings = self.list_raw(parent, cancel).await?;
        let fname = base_name(path);
        if siblings.iter().any(|f| f.server_filename == fname) {
            return Err(EngineError::public("目标文件已存在"));
        }

        // Compute 4 MiB block MD5 list, full MD5, and first 256 KiB slice MD5
        const SLICE_SIZE: usize = 4 * 1024 * 1024;
        let mut blocks: Vec<Vec<u8>> = Vec::new();
        let mut block_md5s: Vec<String> = Vec::new();
        let mut full_hasher = Md5::new();
        let mut head_hasher = Md5::new();
        let mut head_rem = 256 * 1024usize;

        source.reset();
        loop {
            let mut blk = Vec::new();
            while blk.len() < SLICE_SIZE {
                let need = (SLICE_SIZE - blk.len()).min(256 * 1024);
                let part = source.read_chunk(need, cancel).await?;
                if part.is_empty() {
                    break;
                }
                full_hasher.update(&part);
                if head_rem > 0 {
                    let take = head_rem.min(part.len());
                    head_hasher.update(&part[..take]);
                    head_rem -= take;
                }
                blk.extend_from_slice(&part);
            }
            if blk.is_empty() {
                break;
            }
            block_md5s.push(hex_encode(&Md5::digest(&blk)));
            blocks.push(blk);
        }
        let content_md5 = hex_encode(&full_hasher.finalize());
        let slice_md5 = hex_encode(&head_hasher.finalize());
        let block_list_json = serde_json::to_string(&block_md5s).unwrap();
        let remote_file = self.remote_path(path);

        // 1. Precreate
        let pre_body = self
            .api_request(
                "/xpan/file",
                "POST",
                &[("method", "precreate".to_string())],
                Some(&[
                    ("path", remote_file.clone()),
                    ("size", total.to_string()),
                    ("isdir", "0".to_string()),
                    ("autoinit", "1".to_string()),
                    ("rtype", "3".to_string()),
                    ("block_list", block_list_json.clone()),
                    ("content-md5", content_md5),
                    ("slice-md5", slice_md5),
                ]),
                cancel,
            )
            .await?;
        let pre: serde_json::Value = serde_json::from_slice(&pre_body)
            .map_err(|_| EngineError::internal("baidu precreate parse failed"))?;
        if pre.get("return_type").and_then(|v| v.as_i64()) == Some(2) {
            return Ok(()); // Rapid upload hit!
        }
        let uploadid = pre
            .get("uploadid")
            .and_then(|s| s.as_str())
            .ok_or_else(|| EngineError::public("百度网盘预上传未返回 uploadid"))?
            .to_string();

        // 2. Upload parts via multipart/form-data
        let boundary = "----BookStarkBaiduBoundary7f3e9a";
        for (seq, blk) in blocks.iter().enumerate() {
            let mut q = url::form_urlencoded::Serializer::new(String::new());
            q.append_pair("method", "upload");
            q.append_pair("access_token", &self.access_token);
            q.append_pair("type", "tmpfile");
            q.append_pair("path", &remote_file);
            q.append_pair("uploadid", &uploadid);
            q.append_pair("partseq", &seq.to_string());
            let up_url = format!("{BAIDU_UPLOAD}?{}", q.finish());

            let mut mp = Vec::with_capacity(blk.len() + 256);
            mp.extend_from_slice(
                format!(
                    "--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"part\"\r\nContent-Type: application/octet-stream\r\n\r\n"
                )
                .as_bytes(),
            );
            mp.extend_from_slice(blk);
            mp.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());

            let resp = http::send(
                HttpRequest::new("POST", &up_url)
                    .header("User-Agent", BAIDU_UA)
                    .header("Content-Type", format!("multipart/form-data; boundary={boundary}"))
                    .body(&mp),
                cancel,
            )
            .await?;
            if resp.status >= 400 {
                return Err(EngineError::public(format!(
                    "百度网盘分片 {seq} 上传失败 (HTTP {})",
                    resp.status
                )));
            }
        }

        // 3. Create (commit file)
        self.api_request(
            "/xpan/file",
            "POST",
            &[("method", "create".to_string())],
            Some(&[
                ("path", remote_file),
                ("size", total.to_string()),
                ("isdir", "0".to_string()),
                ("rtype", "3".to_string()),
                ("uploadid", uploadid),
                ("block_list", block_list_json),
            ]),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let parent = parent_path(path);
        let fname = base_name(path);
        let files = self.list_raw(parent, cancel).await?;
        let target = files
            .into_iter()
            .find(|f| f.server_filename == fname && f.isdir == 0)
            .ok_or(EngineError::NotFound)?;

        let meta_body = self
            .api_request(
                "/xpan/multimedia",
                "GET",
                &[
                    ("method", "filemetas".to_string()),
                    ("fsids", format!("[{}]", target.fs_id)),
                    ("dlink", "1".to_string()),
                ],
                None,
                cancel,
            )
            .await?;
        let meta: serde_json::Value = serde_json::from_slice(&meta_body)
            .map_err(|_| EngineError::internal("baidu filemetas parse"))?;
        let dlink = meta
            .pointer("/list/0/dlink")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("无法获取百度网盘下载链接"))?;

        let dl_url = format!(
            "{dlink}&access_token={}",
            url_encode_path_segment(&self.access_token)
        );
        // Must send User-Agent: pan.baidu.com across redirects!
        let resp = http::send(
            HttpRequest::new("GET", &dl_url)
                .header("User-Agent", BAIDU_UA)
                .header("Accept", "*/*"),
            cancel,
        )
        .await?;
        if resp.status >= 400 {
            return Err(http::download_http_error(
                "百度网盘",
                resp.status,
                &resp.body,
                "请检查授权令牌或百度网盘单文件下载限制",
            ));
        }
        Ok(resp.body)
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        let remote_file = self.remote_path(path);
        let filelist = serde_json::to_string(&[remote_file]).unwrap();
        self.api_request(
            "/xpan/file",
            "POST",
            &[
                ("method", "filemanager".to_string()),
                ("opera", "delete".to_string()),
            ],
            Some(&[
                ("async", "0".to_string()),
                ("filelist", filelist),
                ("ondup", "fail".to_string()),
            ]),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn rename(&mut self, path: &str, new_name: &str, cancel: &CancelToken) -> Result<()> {
        let remote_file = self.remote_path(path);
        let filelist = serde_json::to_string(&[serde_json::json!({
            "path": remote_file,
            "newname": new_name
        })])
        .unwrap();
        self.api_request(
            "/xpan/file",
            "POST",
            &[
                ("method", "filemanager".to_string()),
                ("opera", "rename".to_string()),
            ],
            Some(&[
                ("async", "0".to_string()),
                ("filelist", filelist),
                ("ondup", "fail".to_string()),
            ]),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn move_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let remote_src = self.remote_path(src);
        let remote_dest = self.remote_path(dest_dir);
        let filelist = serde_json::to_string(&[serde_json::json!({
            "path": remote_src,
            "dest": remote_dest,
            "newname": base_name(src),
            "ondup": "fail"
        })])
        .unwrap();
        self.api_request(
            "/xpan/file",
            "POST",
            &[
                ("method", "filemanager".to_string()),
                ("opera", "move".to_string()),
            ],
            Some(&[
                ("async", "0".to_string()),
                ("filelist", filelist),
                ("ondup", "fail".to_string()),
            ]),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn copy_item(&mut self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let remote_src = self.remote_path(src);
        let remote_dest = self.remote_path(dest_dir);
        let filelist = serde_json::to_string(&[serde_json::json!({
            "path": remote_src,
            "dest": remote_dest,
            "newname": base_name(src),
            "ondup": "newcopy"
        })])
        .unwrap();
        self.api_request(
            "/xpan/file",
            "POST",
            &[
                ("method", "filemanager".to_string()),
                ("opera", "copy".to_string()),
            ],
            Some(&[
                ("async", "0".to_string()),
                ("filelist", filelist),
                ("ondup", "newcopy".to_string()),
            ]),
            cancel,
        )
        .await?;
        Ok(())
    }

    pub async fn direct_link(&mut self, path: &str, cancel: &CancelToken) -> Result<DirectLink> {
        let parent = parent_path(path);
        let fname = base_name(path);
        let files = self.list_raw(parent, cancel).await?;
        let target = files
            .into_iter()
            .find(|f| f.server_filename == fname && f.isdir == 0)
            .ok_or(EngineError::NotFound)?;
        let meta_body = self
            .api_request(
                "/xpan/multimedia",
                "GET",
                &[
                    ("method", "filemetas".to_string()),
                    ("fsids", format!("[{}]", target.fs_id)),
                    ("dlink", "1".to_string()),
                ],
                None,
                cancel,
            )
            .await?;
        let meta: serde_json::Value = serde_json::from_slice(&meta_body)
            .map_err(|_| EngineError::internal("baidu filemetas parse"))?;
        let dlink = meta
            .pointer("/list/0/dlink")
            .and_then(|s| s.as_str())
            .filter(|s| !s.is_empty())
            .ok_or_else(|| EngineError::public("无法获取百度网盘下载链接"))?;
        let dl_url = format!(
            "{dlink}&access_token={}",
            url_encode_path_segment(&self.access_token)
        );
        // Resolve the 302 CDN target via HEAD so the returned direct link does not expose access_token.
        let mut head_req = HttpRequest::new("HEAD", &dl_url).header("User-Agent", BAIDU_UA);
        head_req.follow_redirects = false;
        let final_url = match http::send(head_req, cancel).await {
            Ok(resp) if matches!(resp.status, 301 | 302 | 303 | 307 | 308) => resp
                .header("location")
                .filter(|s| !s.is_empty())
                .map(ToString::to_string)
                .unwrap_or(dl_url),
            _ => dl_url,
        };
        let mut headers = BTreeMap::new();
        headers.insert("User-Agent".to_string(), BAIDU_UA.to_string());
        Ok(DirectLink {
            url: final_url,
            headers,
            expires_in: 3600,
            browser_direct: false,
        })
    }

    pub async fn about(&mut self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let url = format!(
            "https://pan.baidu.com/api/quota?checkfree=1&checkexpire=1&access_token={}",
            url_encode_path_segment(&self.access_token)
        );
        let resp = http::send(
            HttpRequest::new("GET", &url).header("User-Agent", BAIDU_UA),
            cancel,
        )
        .await?;
        if resp.status >= 400 {
            return Ok(None);
        }
        let v: serde_json::Value = match serde_json::from_slice(&resp.body) {
            Ok(v) => v,
            Err(_) => return Ok(None),
        };
        let total = v.get("total").and_then(|x| x.as_i64()).unwrap_or(0);
        let used = v.get("used").and_then(|x| x.as_i64()).unwrap_or(0);
        let free = v
            .get("free")
            .and_then(|x| x.as_i64())
            .unwrap_or((total - used).max(0));
        if total > 0 {
            Ok(Some(QuotaInfo { used, total, free }))
        } else {
            Ok(None)
        }
    }
}
