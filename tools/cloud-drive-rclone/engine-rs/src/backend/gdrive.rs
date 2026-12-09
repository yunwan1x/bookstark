use crate::error::{EngineError, Result};
use crate::net::http::{self, HttpRequest};
use crate::net::{CancelToken, DataSource};
use crate::oauth::ensure_fresh_token;
use crate::util::{base_name, join_path, parent_path, url_encode_path_segment};
use serde::Deserialize;
use std::collections::BTreeMap;

use super::{Item, QuotaInfo};

const DRIVE_API: &str = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD: &str = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME: &str = "application/vnd.google-apps.folder";

pub struct GDriveBackend {
    remote_name: String,
    access_token: String,
    pub refreshed_token: Option<String>,
    root_folder_id: String,
    root_prefix: String,
}

#[derive(Deserialize)]
struct DriveListResp {
    #[serde(default)]
    files: Vec<DriveFile>,
    #[serde(rename = "nextPageToken")]
    next_page_token: Option<String>,
}

#[derive(Deserialize)]
struct DriveFile {
    id: String,
    name: String,
    #[serde(rename = "mimeType", default)]
    mime_type: String,
    #[serde(default)]
    size: Option<String>,
    #[serde(rename = "modifiedTime", default)]
    modified_time: Option<String>,
}

impl GDriveBackend {
    pub async fn connect(
        remote_name: String,
        values: &BTreeMap<String, String>,
        cancel: &CancelToken,
    ) -> Result<Self> {
        let (access_token, refreshed_token) = ensure_fresh_token("drive", values, cancel).await?;
        let root_folder_id = values
            .get("root_folder_id")
            .map(|s| s.trim())
            .filter(|s| !s.is_empty())
            .unwrap_or("root")
            .to_string();
        let root_prefix = values
            .get("bookstark_root")
            .map(|s| s.trim_matches('/').to_string())
            .unwrap_or_default();
        Ok(Self {
            remote_name,
            access_token,
            refreshed_token,
            root_folder_id,
            root_prefix,
        })
    }

    fn check_status(status: u16) -> Result<()> {
        match status {
            200..=299 => Ok(()),
            401 => Err(EngineError::internal("401 unauthorized")),
            403 => Err(EngineError::internal("403 forbidden")),
            404 => Err(EngineError::NotFound),
            _ => Err(EngineError::internal(format!("gdrive http {status}"))),
        }
    }

    async fn find_child(
        &self,
        parent_id: &str,
        name: &str,
        dir_only: Option<bool>,
        cancel: &CancelToken,
    ) -> Result<Option<DriveFile>> {
        let escaped = name.replace('\\', "\\\\").replace('\'', "\\'");
        let mut q = format!("'{parent_id}' in parents and name = '{escaped}' and trashed = false");
        if let Some(true) = dir_only {
            q.push_str(&format!(" and mimeType = '{FOLDER_MIME}'"));
        } else if let Some(false) = dir_only {
            q.push_str(&format!(" and mimeType != '{FOLDER_MIME}'"));
        }
        let url = format!(
            "{DRIVE_API}/files?q={}&fields=files(id,name,mimeType,size,modifiedTime)&pageSize=1&supportsAllDrives=true&includeItemsFromAllDrives=true",
            url_encode_path_segment(&q)
        );
        let resp = http::send(
            HttpRequest::new("GET", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)?;
        let parsed: DriveListResp = serde_json::from_slice(&resp.body)
            .map_err(|e| EngineError::internal(format!("gdrive json: {e}")))?;
        Ok(parsed.files.into_iter().next())
    }

    async fn resolve_path(
        &self,
        rel: &str,
        dir_only: bool,
        cancel: &CancelToken,
    ) -> Result<String> {
        let full = join_path(&self.root_prefix, rel);
        if full.is_empty() {
            return Ok(self.root_folder_id.clone());
        }
        let parts: Vec<&str> = full.split('/').filter(|s| !s.is_empty()).collect();
        let mut cur_id = self.root_folder_id.clone();
        for (i, part) in parts.iter().enumerate() {
            let is_last = i + 1 == parts.len();
            let want_dir = if !is_last || dir_only { Some(true) } else { None };
            let child = self
                .find_child(&cur_id, part, want_dir, cancel)
                .await?
                .ok_or(EngineError::NotFound)?;
            cur_id = child.id;
        }
        Ok(cur_id)
    }

    async fn ensure_dir_id(&self, rel: &str, cancel: &CancelToken) -> Result<String> {
        let full = join_path(&self.root_prefix, rel);
        let mut cur_id = self.root_folder_id.clone();
        for part in full.split('/').filter(|s| !s.is_empty()) {
            if let Some(existing) = self.find_child(&cur_id, part, Some(true), cancel).await? {
                cur_id = existing.id;
                continue;
            }
            let payload = serde_json::to_vec(&serde_json::json!({
                "name": part,
                "mimeType": FOLDER_MIME,
                "parents": [cur_id]
            }))
            .unwrap();
            let resp = http::send(
                HttpRequest::new("POST", &format!("{DRIVE_API}/files?supportsAllDrives=true&fields=id"))
                    .header("Authorization", format!("Bearer {}", self.access_token))
                    .header("Content-Type", "application/json")
                    .body(&payload),
                cancel,
            )
            .await?;
            Self::check_status(resp.status)?;
            #[derive(Deserialize)]
            struct Created {
                id: String,
            }
            let created: Created = serde_json::from_slice(&resp.body)
                .map_err(|_| EngineError::internal("gdrive mkdir response parse failed"))?;
            cur_id = created.id;
        }
        Ok(cur_id)
    }

    pub async fn list(&self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        let parent_id = self.resolve_path(folder, true, cancel).await?;
        let q = format!("'{parent_id}' in parents and trashed = false");
        let q_enc = url_encode_path_segment(&q);
        let mut page_token: Option<String> = None;
        let mut items = Vec::new();

        for _page in 0..20 {
            let mut url = format!(
                "{DRIVE_API}/files?q={q_enc}&fields=nextPageToken,files(id,name,mimeType,size,modifiedTime)&pageSize=200&supportsAllDrives=true&includeItemsFromAllDrives=true"
            );
            if let Some(ref pt) = page_token {
                url.push_str("&pageToken=");
                url.push_str(&url_encode_path_segment(pt));
            }
            let resp = http::send(
                HttpRequest::new("GET", &url)
                    .header("Authorization", format!("Bearer {}", self.access_token)),
                cancel,
            )
            .await?;
            Self::check_status(resp.status)?;
            let parsed: DriveListResp = serde_json::from_slice(&resp.body)
                .map_err(|e| EngineError::internal(format!("gdrive json: {e}")))?;
            for f in parsed.files {
                let is_dir = f.mime_type == FOLDER_MIME;
                let sz = if is_dir {
                    -1
                } else {
                    f.size.as_deref().and_then(|s| s.parse::<i64>().ok()).unwrap_or(0)
                };
                items.push(Item {
                    path: join_path(folder, &f.name),
                    name: f.name,
                    remote: self.remote_name.clone(),
                    size: sz,
                    dir: is_dir,
                    time: f.modified_time.unwrap_or_default(),
                });
            }
            if let Some(pt) = parsed.next_page_token {
                page_token = Some(pt);
            } else {
                break;
            }
        }
        Ok(items)
    }

    pub async fn mkdir(&self, folder: &str, cancel: &CancelToken) -> Result<()> {
        self.ensure_dir_id(folder, cancel).await?;
        Ok(())
    }

    pub async fn upload(&self, path: &str, source: &mut DataSource, cancel: &CancelToken) -> Result<()> {
        let parent_dir = parent_path(path);
        let name = base_name(path);
        let parent_id = self.ensure_dir_id(parent_dir, cancel).await?;
        if self.find_child(&parent_id, name, None, cancel).await?.is_some() {
            return Err(EngineError::public("目标文件已存在"));
        }

        // Start a resumable upload session
        let meta = serde_json::to_vec(&serde_json::json!({
            "name": name,
            "parents": [parent_id]
        }))
        .unwrap();
        let init_url = format!("{DRIVE_UPLOAD}/files?uploadType=resumable&supportsAllDrives=true");
        let init_resp = http::send(
            HttpRequest::new("POST", &init_url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json; charset=UTF-8")
                .header("X-Upload-Content-Type", "application/octet-stream")
                .header("X-Upload-Content-Length", source.len().to_string())
                .body(&meta),
            cancel,
        )
        .await?;
        Self::check_status(init_resp.status)?;
        let upload_uri = init_resp
            .header("location")
            .ok_or_else(|| EngineError::internal("gdrive resumable session missing location"))?
            .to_string();

        let headers = vec![("Content-Type".to_string(), "application/octet-stream".to_string())];
        let resp = http::send_streaming("PUT", &upload_uri, headers, source, cancel).await?;
        Self::check_status(resp.status)
    }

    async fn resolve_file(&self, rel: &str, cancel: &CancelToken) -> Result<DriveFile> {
        let full = join_path(&self.root_prefix, rel);
        let parts: Vec<&str> = full.split('/').filter(|s| !s.is_empty()).collect();
        if parts.is_empty() {
            return Err(EngineError::NotFound);
        }
        let mut cur_id = self.root_folder_id.clone();
        for (i, part) in parts.iter().enumerate() {
            let is_last = i + 1 == parts.len();
            let want_dir = if !is_last { Some(true) } else { Some(false) };
            let child = self
                .find_child(&cur_id, part, want_dir, cancel)
                .await?
                .ok_or(EngineError::NotFound)?;
            if is_last {
                return Ok(child);
            }
            cur_id = child.id;
        }
        Err(EngineError::NotFound)
    }

    pub async fn download(&self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        let file = self.resolve_file(path, cancel).await?;
        let url = if let Some(export_mime) = google_workspace_export_mime(&file.mime_type) {
            format!(
                "{DRIVE_API}/files/{}/export?mimeType={}",
                file.id,
                url_encode_path_segment(export_mime)
            )
        } else {
            format!(
                "{DRIVE_API}/files/{}?alt=media&supportsAllDrives=true",
                file.id
            )
        };
        let resp = http::send(
            HttpRequest::new("GET", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
            cancel,
        )
        .await?;
        if resp.status >= 400 {
            return Err(http::download_http_error(
                "Google Drive",
                resp.status,
                &resp.body,
                "请检查文件共享权限或 OAuth 授权范围",
            ));
        }
        Ok(resp.body)
    }

    pub async fn remove_any(&self, path: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(path, dir, cancel).await?;
        let url = format!("{DRIVE_API}/files/{file_id}?supportsAllDrives=true");
        let body = br#"{"trashed":true}"#;
        let resp = http::send(
            HttpRequest::new("PATCH", &url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(body),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)
    }

    pub async fn rename(&self, path: &str, new_name: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(path, dir, cancel).await?;
        let url = format!("{DRIVE_API}/files/{file_id}?supportsAllDrives=true");
        let body = serde_json::to_vec(&serde_json::json!({ "name": new_name })).unwrap();
        let resp = http::send(
            HttpRequest::new("PATCH", &url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(&body),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)
    }

    pub async fn move_item(&self, src: &str, dest_dir: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(src, dir, cancel).await?;
        let old_parent = self.resolve_path(parent_path(src), true, cancel).await?;
        let new_parent = self.ensure_dir_id(dest_dir, cancel).await?;
        let url = format!(
            "{DRIVE_API}/files/{file_id}?addParents={}&removeParents={}&supportsAllDrives=true",
            url_encode_path_segment(&new_parent),
            url_encode_path_segment(&old_parent)
        );
        let resp = http::send(
            HttpRequest::new("PATCH", &url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(b"{}"),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)
    }

    pub async fn copy_file(&self, src: &str, dest_dir: &str, cancel: &CancelToken) -> Result<()> {
        let file_id = self.resolve_path(src, false, cancel).await?;
        let new_parent = self.ensure_dir_id(dest_dir, cancel).await?;
        let url = format!("{DRIVE_API}/files/{file_id}/copy?supportsAllDrives=true");
        let body = serde_json::to_vec(&serde_json::json!({
            "name": base_name(src),
            "parents": [new_parent]
        }))
        .unwrap();
        let resp = http::send(
            HttpRequest::new("POST", &url)
                .header("Authorization", format!("Bearer {}", self.access_token))
                .header("Content-Type", "application/json")
                .body(&body),
            cancel,
        )
        .await?;
        Self::check_status(resp.status)
    }

    pub async fn about(&self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        let url = format!("{DRIVE_API}/about?fields=storageQuota");
        let resp = http::send(
            HttpRequest::new("GET", &url)
                .header("Authorization", format!("Bearer {}", self.access_token)),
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
        let used = v
            .pointer("/storageQuota/usage")
            .and_then(|x| x.as_str().and_then(|s| s.parse::<i64>().ok()).or_else(|| x.as_i64()))
            .unwrap_or(0);
        let total = v
            .pointer("/storageQuota/limit")
            .and_then(|x| x.as_str().and_then(|s| s.parse::<i64>().ok()).or_else(|| x.as_i64()))
            .unwrap_or(0);
        if total > 0 {
            Ok(Some(QuotaInfo {
                used,
                total,
                free: (total - used).max(0),
            }))
        } else {
            Ok(None)
        }
    }
}

fn google_workspace_export_mime(mime_type: &str) -> Option<&'static str> {
    match mime_type {
        "application/vnd.google-apps.document"
        | "application/vnd.google-apps.presentation"
        | "application/vnd.google-apps.drawing" => Some("application/pdf"),
        "application/vnd.google-apps.spreadsheet" => {
            Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        }
        "application/vnd.google-apps.script" => Some("application/vnd.google-apps.script+json"),
        _ => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn workspace_export_mime_maps_google_docs_and_leaves_binary_alone() {
        assert_eq!(
            google_workspace_export_mime("application/vnd.google-apps.document"),
            Some("application/pdf")
        );
        assert_eq!(
            google_workspace_export_mime("application/vnd.google-apps.spreadsheet"),
            Some("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
        );
        assert_eq!(google_workspace_export_mime("application/pdf"), None);
    }
}
