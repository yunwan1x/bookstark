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
use crate::util::{base_name, join_path, parent_path};
use serde::Serialize;
use std::collections::{BTreeMap, VecDeque};

#[derive(Debug, Clone, Serialize)]
pub struct Item {
    pub name: String,
    pub path: String,
    pub remote: String,
    pub size: i64,
    pub dir: bool,
    pub time: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct QuotaInfo {
    pub used: i64,
    pub total: i64,
    pub free: i64,
}

#[derive(Debug, Clone, Serialize)]
pub struct DirectLink {
    pub url: String,
    pub headers: BTreeMap<String, String>,
    pub expires_in: i64,
    pub browser_direct: bool,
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

    pub async fn remove_any(&mut self, path: &str, dir: bool, cancel: &CancelToken) -> Result<()> {
        if path.trim().is_empty() {
            return Err(EngineError::public("无法删除根目录"));
        }
        match self {
            Self::WebDav(b) => b.remove_any(path, dir, cancel).await,
            Self::S3(b) => b.remove_any(path, dir, cancel).await,
            Self::OneDrive(b) => b.remove(path, cancel).await,
            Self::GDrive(b) => b.remove_any(path, dir, cancel).await,
            Self::Alipan(b) => b.remove(path, cancel).await,
            Self::Baidu(b) => b.remove(path, cancel).await,
            Self::Pan115(b) => b.remove(path, cancel).await,
            Self::Pan123(b) => b.remove(path, cancel).await,
            Self::Sftp(_) | Self::Smb(_) => {
                if !dir {
                    return self.remove_single_file(path, cancel).await;
                }
                self.remove_dir_recursive(path, cancel).await
            }
        }
    }

    async fn remove_single_file(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        match self {
            Self::Sftp(b) => b.remove(path, cancel).await,
            Self::Smb(b) => b.remove(path, cancel).await,
            _ => unreachable!(),
        }
    }

    async fn remove_empty_dir(&mut self, path: &str, cancel: &CancelToken) -> Result<()> {
        match self {
            Self::Sftp(b) => b.rmdir(path, cancel).await,
            Self::Smb(b) => b.remove_dir(path, cancel).await,
            _ => unreachable!(),
        }
    }

    async fn remove_dir_recursive(&mut self, root: &str, cancel: &CancelToken) -> Result<()> {
        let mut queue = VecDeque::new();
        let mut dirs = Vec::new();
        let mut files = Vec::new();
        queue.push_back(root.to_string());
        dirs.push(root.to_string());

        while let Some(cur) = queue.pop_front() {
            cancel.check()?;
            let entries = self.list(&cur, cancel).await?;
            for entry in entries {
                if entry.dir {
                    queue.push_back(entry.path.clone());
                    dirs.push(entry.path);
                } else {
                    files.push(entry.path);
                }
            }
        }
        for f in files {
            cancel.check()?;
            self.remove_single_file(&f, cancel).await?;
        }
        for d in dirs.into_iter().rev() {
            cancel.check()?;
            self.remove_empty_dir(&d, cancel).await?;
        }
        Ok(())
    }

    pub async fn rename(
        &mut self,
        path: &str,
        new_name: &str,
        dir: bool,
        cancel: &CancelToken,
    ) -> Result<()> {
        let clean = validate_new_name(new_name)?;
        if path.trim().is_empty() {
            return Err(EngineError::public("无法重命名根目录"));
        }
        if base_name(path) == clean {
            return Ok(());
        }
        let dest = join_path(parent_path(path), clean);
        match self {
            Self::WebDav(b) => b.move_path(path, &dest, dir, cancel).await,
            Self::S3(b) => b.move_path(path, &dest, dir, cancel).await,
            Self::OneDrive(b) => b.rename(path, clean, cancel).await,
            Self::GDrive(b) => b.rename(path, clean, dir, cancel).await,
            Self::Alipan(b) => b.rename(path, clean, cancel).await,
            Self::Baidu(b) => b.rename(path, clean, cancel).await,
            Self::Pan115(b) => b.rename(path, clean, cancel).await,
            Self::Pan123(b) => b.rename(path, clean, cancel).await,
            Self::Sftp(b) => b.rename_path(path, &dest, cancel).await,
            Self::Smb(b) => b.rename_path(path, &dest, dir, cancel).await,
        }
    }

    pub async fn move_item(
        &mut self,
        src: &str,
        dest_dir: &str,
        dir: bool,
        cancel: &CancelToken,
    ) -> Result<()> {
        if src.trim().is_empty() {
            return Err(EngineError::public("源路径无效"));
        }
        let dest_dir = dest_dir.trim_matches('/');
        if parent_path(src) == dest_dir {
            return Ok(());
        }
        if dir && (dest_dir == src || dest_dir.starts_with(&format!("{src}/"))) {
            return Err(EngineError::public("不能将文件夹移动到自身或其子目录中"));
        }
        let dest = join_path(dest_dir, base_name(src));
        match self {
            Self::WebDav(b) => b.move_path(src, &dest, dir, cancel).await,
            Self::S3(b) => b.move_path(src, &dest, dir, cancel).await,
            Self::OneDrive(b) => b.move_item(src, dest_dir, cancel).await,
            Self::GDrive(b) => b.move_item(src, dest_dir, dir, cancel).await,
            Self::Alipan(b) => b.move_item(src, dest_dir, cancel).await,
            Self::Baidu(b) => b.move_item(src, dest_dir, cancel).await,
            Self::Pan115(b) => b.move_item(src, dest_dir, cancel).await,
            Self::Pan123(b) => b.move_item(src, dest_dir, cancel).await,
            Self::Sftp(b) => b.rename_path(src, &dest, cancel).await,
            Self::Smb(b) => b.rename_path(src, &dest, dir, cancel).await,
        }
    }

    pub async fn copy_same(
        &mut self,
        src: &str,
        dest_dir: &str,
        dir: bool,
        cancel: &CancelToken,
    ) -> Result<()> {
        if src.trim().is_empty() {
            return Err(EngineError::public("源路径无效"));
        }
        let dest_dir = dest_dir.trim_matches('/');
        if dir && (dest_dir == src || dest_dir.starts_with(&format!("{src}/"))) {
            return Err(EngineError::public("不能将文件夹复制到自身或其子目录中"));
        }
        let dest = join_path(dest_dir, base_name(src));
        if dest == src {
            return Err(EngineError::public("目标目录与当前目录相同"));
        }
        match self {
            Self::WebDav(b) => b.copy_path(src, &dest, dir, cancel).await,
            Self::S3(b) => b.copy_path(src, &dest, dir, cancel).await,
            Self::OneDrive(b) => b.copy_item(src, dest_dir, cancel).await,
            Self::GDrive(b) if !dir => b.copy_file(src, dest_dir, cancel).await,
            Self::Alipan(b) => b.copy_item(src, dest_dir, cancel).await,
            Self::Baidu(b) => b.copy_item(src, dest_dir, cancel).await,
            Self::Pan115(b) => b.copy_item(src, dest_dir, cancel).await,
            _ => {
                // Streaming fallback (SFTP, SMB, 123 Cloud, GDrive folder)
                if !dir {
                    let bytes = self.download(src, cancel).await?;
                    let mut source = DataSource::from_bytes(bytes);
                    return self.upload(&dest, &mut source, cancel).await;
                }
                self.mkdir(&dest, cancel).await?;
                let mut queue = VecDeque::new();
                queue.push_back((src.to_string(), dest));
                while let Some((cur_src, cur_dst)) = queue.pop_front() {
                    cancel.check()?;
                    let entries = self.list(&cur_src, cancel).await?;
                    for entry in entries {
                        let next_dst = join_path(&cur_dst, &entry.name);
                        if entry.dir {
                            self.mkdir(&next_dst, cancel).await?;
                            queue.push_back((entry.path, next_dst));
                        } else {
                            let bytes = self.download(&entry.path, cancel).await?;
                            let mut source = DataSource::from_bytes(bytes);
                            self.upload(&next_dst, &mut source, cancel).await?;
                        }
                    }
                }
                Ok(())
            }
        }
    }

    pub async fn direct_link(
        &mut self,
        path: &str,
        client_ua: Option<&str>,
        cancel: &CancelToken,
    ) -> Result<DirectLink> {
        if path.trim().is_empty() {
            return Err(EngineError::public("请选择具体文件获取直链"));
        }
        match self {
            Self::Alipan(b) => b.direct_link(path, cancel).await,
            Self::Baidu(b) => b.direct_link(path, cancel).await,
            Self::Pan115(b) => b.direct_link(path, client_ua, cancel).await,
            Self::Pan123(b) => b.direct_link(path, cancel).await,
            Self::OneDrive(b) => b.direct_link(path, cancel).await,
            Self::S3(b) => b.direct_link(path),
            _ => Err(EngineError::public(
                "当前协议不提供公开直链，可直接使用应用内预览或下载",
            )),
        }
    }

    pub async fn about(&mut self, cancel: &CancelToken) -> Result<Option<QuotaInfo>> {
        match self {
            Self::Alipan(b) => b.about(cancel).await,
            Self::Baidu(b) => b.about(cancel).await,
            Self::Pan115(b) => b.about(cancel).await,
            Self::Pan123(b) => b.about(cancel).await,
            Self::OneDrive(b) => b.about(cancel).await,
            Self::GDrive(b) => b.about(cancel).await,
            Self::WebDav(b) => b.about(cancel).await,
            _ => Ok(None),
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

fn validate_new_name(raw: &str) -> Result<&str> {
    let name = raw.trim();
    if name.is_empty() || name == "." || name == ".." || name.contains('/') || name.contains('\\') {
        return Err(EngineError::public("文件名无效，不能包含 / 或 \\"));
    }
    Ok(name)
}
