pub mod alipan;
pub mod baidupan;
pub mod gdrive;
pub mod onedrive;
pub mod pan115;
pub mod pan123;
pub mod s3;
pub mod sftp;
pub mod smb;
pub mod webdav;

use crate::config::{compatible, ConfigFile};
use crate::error::{EngineError, Result};
use crate::net::{CancelToken, DataSource};
use serde::Serialize;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize)]
pub struct Item {
    pub name: String,
    pub path: String,
    pub remote: String,
    pub size: i64,
    pub dir: bool,
    pub time: String,
}

pub enum Backend {
    WebDav(webdav::WebDavBackend),
    S3(s3::S3Backend),
    OneDrive(onedrive::OneDriveBackend),
    GDrive(gdrive::GDriveBackend),
    Alipan(Box<alipan::AlipanBackend>),
    Baidu(Box<baidupan::BaiduBackend>),
    Pan115(Box<pan115::Pan115Backend>),
    Pan123(Box<pan123::Pan123Backend>),
    Sftp(Box<sftp::SftpBackend>),
    Smb(Box<smb::SmbBackend>),
}

pub struct OpenResult {
    pub backend: Backend,
    pub updated_fields: BTreeMap<String, String>,
    pub clear_keys: Vec<String>,
}

impl Backend {
    pub async fn open(
        name: &str,
        cfg: &ConfigFile,
        cancel: &CancelToken,
    ) -> Result<OpenResult> {
        let values: BTreeMap<String, String> = cfg
            .get_section(name)
            .cloned()
            .ok_or_else(|| EngineError::public("找不到连接"))?;
        compatible(name, &values)?;
        let kind = values.get("type").map(|s| s.as_str()).unwrap_or("");
        let mut updated_fields = BTreeMap::new();
        let mut clear_keys = Vec::new();
        let backend = match kind {
            "webdav" => Backend::WebDav(webdav::WebDavBackend::new(name.to_string(), &values)?),
            "s3" => Backend::S3(s3::S3Backend::new(name.to_string(), &values)?),
            "onedrive" => {
                let mut b = onedrive::OneDriveBackend::connect(name.to_string(), &values, cancel).await?;
                if let Some(tok) = b.refreshed_token.take() {
                    updated_fields.insert("token".to_string(), tok);
                }
                Backend::OneDrive(b)
            }
            "drive" => {
                let mut b = gdrive::GDriveBackend::connect(name.to_string(), &values, cancel).await?;
                if let Some(tok) = b.refreshed_token.take() {
                    updated_fields.insert("token".to_string(), tok);
                }
                Backend::GDrive(b)
            }
            "alipan" => {
                let mut b = alipan::AlipanBackend::connect(name.to_string(), &values, cancel).await?;
                updated_fields.append(&mut b.updated_fields);
                Backend::Alipan(Box::new(b))
            }
            "baidupan" => {
                let mut b = baidupan::BaiduBackend::connect(name.to_string(), &values, cancel).await?;
                updated_fields.append(&mut b.updated_fields);
                Backend::Baidu(Box::new(b))
            }
            "pan115" => {
                let mut b = pan115::Pan115Backend::connect(name.to_string(), &values, cancel).await?;
                updated_fields.append(&mut b.updated_fields);
                Backend::Pan115(Box::new(b))
            }
            "pan123" => {
                let mut b = pan123::Pan123Backend::connect(name.to_string(), &values, cancel).await?;
                updated_fields.append(&mut b.updated_fields);
                Backend::Pan123(Box::new(b))
            }
            "sftp" => {
                let mut b = sftp::SftpBackend::connect(name.to_string(), &values, cancel).await?;
                if let Some(hk) = b.pinned_host_key.take() {
                    updated_fields.insert("host_keys".to_string(), hk);
                    clear_keys.push("pin_host_key".to_string());
                }
                Backend::Sftp(Box::new(b))
            }
            "smb" => {
                let b = smb::SmbBackend::connect(name.to_string(), &values, cancel).await?;
                Backend::Smb(Box::new(b))
            }
            _ => return Err(EngineError::public("此连接的后端未编入当前版本")),
        };
        Ok(OpenResult {
            backend,
            updated_fields,
            clear_keys,
        })
    }

    pub fn take_updated_fields(&mut self) -> BTreeMap<String, String> {
        match self {
            Self::Alipan(b) => std::mem::take(&mut b.updated_fields),
            Self::Baidu(b) => std::mem::take(&mut b.updated_fields),
            Self::Pan115(b) => std::mem::take(&mut b.updated_fields),
            Self::Pan123(b) => std::mem::take(&mut b.updated_fields),
            _ => BTreeMap::new(),
        }
    }

    pub async fn list(&mut self, folder: &str, cancel: &CancelToken) -> Result<Vec<Item>> {
        match self {
            Self::WebDav(b) => b.list(folder, cancel).await,
            Self::S3(b) => b.list(folder, cancel).await,
            Self::OneDrive(b) => b.list(folder, cancel).await,
            Self::GDrive(b) => b.list(folder, cancel).await,
            Self::Alipan(b) => b.list(folder, cancel).await,
            Self::Baidu(b) => b.list(folder, cancel).await,
            Self::Pan115(b) => b.list(folder, cancel).await,
            Self::Pan123(b) => b.list(folder, cancel).await,
            Self::Sftp(b) => b.list(folder, cancel).await,
            Self::Smb(b) => b.list(folder, cancel).await,
        }
    }

    pub async fn mkdir(&mut self, folder: &str, cancel: &CancelToken) -> Result<()> {
        match self {
            Self::WebDav(b) => b.mkdir(folder, cancel).await,
            Self::S3(b) => b.mkdir(folder, cancel).await,
            Self::OneDrive(b) => b.mkdir(folder, cancel).await,
            Self::GDrive(b) => b.mkdir(folder, cancel).await,
            Self::Alipan(b) => b.mkdir(folder, cancel).await,
            Self::Baidu(b) => b.mkdir(folder, cancel).await,
            Self::Pan115(b) => b.mkdir(folder, cancel).await,
            Self::Pan123(b) => b.mkdir(folder, cancel).await,
            Self::Sftp(b) => b.mkdir(folder, cancel).await,
            Self::Smb(b) => b.mkdir(folder, cancel).await,
        }
    }

    pub async fn upload(
        &mut self,
        path: &str,
        source: &mut DataSource,
        cancel: &CancelToken,
    ) -> Result<()> {
        match self {
            Self::WebDav(b) => b.upload(path, source, cancel).await,
            Self::S3(b) => b.upload(path, source, cancel).await,
            Self::OneDrive(b) => b.upload(path, source, cancel).await,
            Self::GDrive(b) => b.upload(path, source, cancel).await,
            Self::Alipan(b) => b.upload(path, source, cancel).await,
            Self::Baidu(b) => b.upload(path, source, cancel).await,
            Self::Pan115(b) => b.upload(path, source, cancel).await,
            Self::Pan123(b) => b.upload(path, source, cancel).await,
            Self::Sftp(b) => b.upload(path, source, cancel).await,
            Self::Smb(b) => b.upload(path, source, cancel).await,
        }
    }

    pub async fn download(&mut self, path: &str, cancel: &CancelToken) -> Result<Vec<u8>> {
        match self {
            Self::WebDav(b) => b.download(path, cancel).await,
            Self::S3(b) => b.download(path, cancel).await,
            Self::OneDrive(b) => b.download(path, cancel).await,
            Self::GDrive(b) => b.download(path, cancel).await,
            Self::Alipan(b) => b.download(path, cancel).await,
            Self::Baidu(b) => b.download(path, cancel).await,
            Self::Pan115(b) => b.download(path, cancel).await,
            Self::Pan123(b) => b.download(path, cancel).await,
            Self::Sftp(b) => b.download(path, cancel).await,
            Self::Smb(b) => b.download(path, cancel).await,
        }
    }

    pub async fn remove(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        match self {
            Self::WebDav(b) => b.remove(path, cancel).await,
            Self::S3(b) => b.remove(path, cancel).await,
            Self::OneDrive(b) => b.remove(path, cancel).await,
            Self::GDrive(b) => b.remove(path, cancel).await,
            Self::Alipan(b) => b.remove(path, cancel).await,
            Self::Baidu(b) => b.remove(path, cancel).await,
            Self::Pan115(b) => b.remove(path, cancel).await,
            Self::Pan123(b) => b.remove(path, cancel).await,
            Self::Sftp(b) => b.remove(path, cancel).await,
            Self::Smb(b) => b.remove(path, cancel).await,
        }
    }

    pub async fn close(&mut self, cancel: &CancelToken) {
        match self {
            Self::Sftp(b) => b.close(),
            Self::Smb(b) => b.shutdown(cancel).await,
            _ => {}
        }
    }
}
