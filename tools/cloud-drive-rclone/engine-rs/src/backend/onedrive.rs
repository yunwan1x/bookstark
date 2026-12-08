use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::oauth::ensure_fresh_token;
use crate::util::{base_name, join_path, parent_path, url_encode_path};
use serde::Deserialize;
use std::collections::BTreeMap;

use super::Item;

const GRAPH: &str = "https://graph.microsoft.com/v1.0";

pub struct OneDriveBackend {
    remote_name: String,
    access_token: String,
    pub refreshed_token: Option<String>,
    drive_id: String,
    root_prefix: String,
}

#[derive(Deserialize)]
struct OdChildrenResp {
    #[serde(default)]
    value: Vec<OdItem>,
    #[serde(rename = "@odata.nextLink")]
    next_link: Option<String>,
}

#[derive(Deserialize)]
struct OdItem {
    name: Option<String>,
    size: Option<i64>,
    folder: Option<serde_json::Value>,
    #[serde(rename = "lastModifiedDateTime")]
    modified: Option<String>,
}

impl OneDriveBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let (access_token, refreshed_token) = ensure_fresh_token("onedrive", values, cancel).await?;
        let drive_id = values.get("drive_id").cloned().unwrap_or_default();
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();
        Ok(Self {
            remote_name,
            access_token,
            refreshed_token,
            drive_id,
            root_prefix,
        })
    }

    fn drive_root(&self) -> String {
        if self.drive_id.is_empty() {
            format!("{GRAPH}/me/drive")
        } else {
            format!("{GRAPH}/drives/{}", self.drive_id)
        }
    }

    fn item_endpoint(&self, rel: &str, suffix: &str) -> String {
        let full = join_path(&self.root_prefix, rel);
        let root = self.drive_root();
        if full.is_empty() {
            format!("{root}/root{suffix}")
        } else {
            format!("{root}/root:/{}:{suffix}", url_encode_path(&full))
        }
    }

    fn check_status(status: u16) -> Result<()> {
        match status {
            200..=299 => Ok(()),
            401 => Err(EngineError::internal("401 unauthorized")),
            403 => Err(EngineError::internal("403 forbidden")),
            404 => Err(EngineError::NotFound),
            _ => Err(EngineError::internal(format!("onedrive http {status}"))),
        }
    }

    pub async fn list(&self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let mut url = format!(
            "{}?$select=id,name,size,folder,lastModifiedDateTime&$top=200",
            self.item_endpoint(folder, "/children")
        );
        let mut items = Vec::new();
        for _page in 0..20 {
            let resp = http::send(
                HttpRequest::new("GET", &url)
                    .header("Authorization", format!("Bearer {}", self.access_token)),
                cancel,
            )
            .await?;
            Self::check_status(resp.status)?;
            let parsed: OdChildrenResp = serde_json::from_slice(&resp.body)
                .map_err(|e| EngineError::internal(format!("onedrive json: {e}")))?;
            for entry in parsed.value {
                let Some(name) = entry.name.filter(|s| !s.is_empty()) else {
                    continue;
                };
                let is_dir = entry.folder.is_some();
                items.push(Item {
                    path: join_path(folder, &name),
                    name,
                    remote: self.remote_name.clone(),
                    size: if is_dir { -1 } else { entry.size.unwrap_or(0) },
                    dir: is_dir,
                    time: entry.modified.unwrap_or_default(),
                });
            }
            if let Some(next) = parsed.next_link {
                url = next;
            } else {
                break;
            }
        }
        Ok(items)
    }

    pub async fn mkdir(&self, folder: &str, cancel: &CancelToken) -> Result<()> {
        let parts: Vec<&str> = folder.split('/').filter(|s| !s.is_empty()).collect();
        let mut parent = String::new();
        for part in parts {
            let url = self.item_endpoint(&parent, "/children");
            let payload = serde_json::json!({
                "name": part,
                "folder": {},
                "@microsoft.graph.conflictBehavior": "fail"
            });
            let body = serde_json::to_vec(&payload).unwrap();
            let resp = http::send(
                HttpRequest::new("POST", &url)
                    .header("Authorization", format!("Bearer {}", self.access_token))
                    .header("Content-Type", "application/json")
                    .body(&body),
                cancel,
            )
            .await?;
            // 409 Conflict means folder already exists
            if resp.status != 409 {
                Self::check_status(resp.status)?;
            }
            parent = join_path(&parent, part);
        }
        Ok(())
    }

    pub async fn exists(&self, path: &str, cancel: &CancelToken) -> Result<bool> {
        let url = format!("{}?$select=id", self.item_endpoint(path, ""));
        let resp = http::send(
            HttpRequest::new("GET", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
            cancel,
        )
        .await?;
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
        let parent = parent_path(path);
        if !parent.is_empty() {
            self.mkdir(parent, cancel).await?;
        }
        if self.exists(path, cancel).await? {
            return Err(EngineError::public("目标文件已存在"));
        }
        let total = source.len();
        if total <= 4 * 1024 * 1024 {
            let url = self.item_endpoint(path, "/content");
            let headers = vec![
                ("Authorization".to_string(), format!("Bearer {}", self.access_token)),
                ("Content-Type".to_string(), "application/octet-stream".to_string()),
            ];
            let resp = http::send_streaming("PUT", &url, headers, source, cancel).await?;
            return Self::check_status(resp.status);
        }

        // Large file upload session (> 4 MiB)
        let session_url = self.item_endpoint(path, "/createUploadSession");
        let body = serde_json::to_vec(&serde_json::json!({
            "item": {
                "@microsoft.graph.conflictBehavior": "fail",
                "name": base_name(path)
            }
        }))
        .unwrap();
        let resp = http::send(
            HttpRequest::new("POST", &session_url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(&body),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)?;
        #[derive(Deserialize)]
        struct SessionResp {
            #[serde(rename = "uploadUrl")]
            upload_url: String,
        }
        let session: SessionResp = serde_json::from_slice(&resp.body)
            .map_err(|_| EngineError::internal("onedrive upload session parse failed"))?;

        // Chunk size must be a multiple of 320 KiB (use 3.2 MiB)
        const CHUNK_SIZE: usize = 320 * 1024 * 10;
        source.reset();
        let mut offset = 0u64;
        while offset < total {
            let mut chunk = Vec::new();
            while chunk.len() < CHUNK_SIZE && offset + (chunk.len() as u64) < total {
                let need = (CHUNK_SIZE - chunk.len()).min(256 * 1024);
                let part = source.read_chunk(need, cancel).await?;
                if part.is_empty() {
                    break;
                }
                chunk.extend_from_slice(&part);
            }
            if chunk.is_empty() {
                break;
            }
            let end = offset + chunk.len() as u64 - 1;
            let put_resp = http::send(
                HttpRequest::new("PUT", &session.upload_url)
                    .header("Content-Range", format!("bytes {offset}-{end}/{total}"))
                    .body(&chunk),
                cancel,
            )
            .await?;
            Self::check_status(put_resp.status)?;
            offset = end + 1;
        }
        Ok(())
    }

    pub async fn download(&self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let url = self.item_endpoint(path, "/content");
        let resp = http::send(
            HttpRequest::new("GET", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)?;
        Ok(resp.body)
    }

    pub async fn remove(&self, path: &str, cancel: &CancelToken) -> Result<()> {
        let url = self.item_endpoint(path, "");
        let resp = http::send(
            HttpRequest::new("DELETE", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)
    }
}
