mod alist;
mod bridge;
mod gdrive;
mod http_client;
mod managed_download;
mod onedrive;
mod s3;
mod sftp;
mod types;
mod vault;
mod webdav;

use std::cell::RefCell;
use std::collections::HashMap;
use std::sync::Arc;

use js_sys::{JSON, Object, Reflect, Uint8Array};
use serde::Deserialize;
use wasm_bindgen::prelude::*;

use alist::AlistConfig;
use bridge::{notify_dial_write_ack, notify_ssh_write_ack};
use gdrive::GDriveConfig;
use http_client::{handle_dial_close, handle_dial_data, handle_dial_open};
use onedrive::OneDriveConfig;
use s3::S3Config;
use sftp::{
    SftpConfig, SshTunnelConfig, TunnelCmd, close_sftp_session, handle_ssh_trust,
    push_tunnel_data, send_tunnel_cmd, start_ssh_tunnel,
};
use types::FsReq;
use webdav::WebDavConfig;

#[wasm_bindgen]
extern "C" {
    #[wasm_bindgen(js_name = postMessage)]
    fn worker_post_message(val: &JsValue);
}

#[derive(Deserialize, Clone)]
#[serde(tag = "driver")]
enum DriverConfig {
    #[serde(rename = "webdav")]
    WebDav(WebDavConfig),
    #[serde(rename = "s3")]
    S3(S3Config),
    #[serde(rename = "sftp")]
    Sftp(SftpConfig),
    #[serde(rename = "gdrive")]
    GDrive(GDriveConfig),
    #[serde(rename = "onedrive")]
    OneDrive(OneDriveConfig),
    #[serde(rename = "alist")]
    Alist(AlistConfig),
}

thread_local! {
    static SOURCES: RefCell<HashMap<String, Arc<DriverConfig>>> = RefCell::new(HashMap::new());
}

fn get_str(obj: &JsValue, key: &str) -> String {
    Reflect::get(obj, &JsValue::from_str(key))
        .ok()
        .and_then(|v| v.as_string())
        .unwrap_or_default()
}

fn get_bool(obj: &JsValue, key: &str) -> bool {
    Reflect::get(obj, &JsValue::from_str(key))
        .ok()
        .and_then(|v| v.as_bool())
        .unwrap_or(false)
}

fn get_u32(obj: &JsValue, key: &str) -> u32 {
    Reflect::get(obj, &JsValue::from_str(key))
        .ok()
        .and_then(|v| v.as_f64())
        .map(|n| n.max(0.0) as u32)
        .unwrap_or(0)
}

fn get_bytes(obj: &JsValue, key: &str) -> Vec<u8> {
    Reflect::get(obj, &JsValue::from_str(key))
        .ok()
        .filter(|v| !v.is_undefined() && !v.is_null())
        .map(|v| Uint8Array::new(&v).to_vec())
        .unwrap_or_default()
}

pub fn emit_json(id: &str, kind: &str, mut val: serde_json::Value) {
    if let Some(map) = val.as_object_mut() {
        map.insert("id".into(), serde_json::Value::String(id.into()));
        map.insert("type".into(), serde_json::Value::String(kind.into()));
    }
    if let Ok(s) = serde_json::to_string(&val) {
        if let Ok(js_val) = JSON::parse(&s) {
            worker_post_message(&js_val);
        }
    }
}

pub fn emit_bytes(id: &str, kind: &str, data: &[u8]) {
    let obj = Object::new();
    let _ = Reflect::set(&obj, &JsValue::from_str("id"), &JsValue::from_str(id));
    let _ = Reflect::set(&obj, &JsValue::from_str("type"), &JsValue::from_str(kind));
    let arr = Uint8Array::from(data);
    let _ = Reflect::set(&obj, &JsValue::from_str("data"), &arr);
    worker_post_message(&obj.into());
}

pub fn emit_dial_write(dial_id: &str, data: &[u8]) {
    let obj = Object::new();
    let _ = Reflect::set(&obj, &JsValue::from_str("type"), &JsValue::from_str("dial-write"));
    let _ = Reflect::set(&obj, &JsValue::from_str("dialId"), &JsValue::from_str(dial_id));
    let arr = Uint8Array::from(data);
    let _ = Reflect::set(&obj, &JsValue::from_str("data"), &arr);
    worker_post_message(&obj.into());
}

fn emit_fs_ok(id: &str, req_id: &str, mut payload: serde_json::Value) {
    if let Some(map) = payload.as_object_mut() {
        map.insert("reqId".into(), serde_json::Value::String(req_id.into()));
        map.insert("ok".into(), serde_json::Value::Bool(true));
    }
    emit_json(id, "fs-res", payload);
}

fn emit_fs_err(id: &str, req_id: &str, msg: &str) {
    emit_json(
        id,
        "fs-res",
        serde_json::json!({ "reqId": req_id, "ok": false, "error": msg }),
    );
}

fn emit_fs_bytes(id: &str, req_id: &str, data: &[u8], size: u64, truncated: bool) {
    let obj = Object::new();
    let _ = Reflect::set(&obj, &JsValue::from_str("id"), &JsValue::from_str(id));
    let _ = Reflect::set(&obj, &JsValue::from_str("type"), &JsValue::from_str("fs-res"));
    let _ = Reflect::set(&obj, &JsValue::from_str("reqId"), &JsValue::from_str(req_id));
    let _ = Reflect::set(&obj, &JsValue::from_str("ok"), &JsValue::from_bool(true));
    let _ = Reflect::set(&obj, &JsValue::from_str("data"), &Uint8Array::from(data));
    let _ = Reflect::set(&obj, &JsValue::from_str("size"), &JsValue::from_f64(size as f64));
    let _ = Reflect::set(&obj, &JsValue::from_str("truncated"), &JsValue::from_bool(truncated));
    worker_post_message(&obj.into());
}

#[wasm_bindgen]
pub fn init_engine() {
    emit_json("", "ready", serde_json::json!({}));
}

#[wasm_bindgen]
pub fn dispatch_message(m: JsValue) {
    let kind = get_str(&m, "type");
    match kind.as_str() {
        "dial-open" => {
            handle_dial_open(&get_str(&m, "dialId"), get_bool(&m, "ok"), get_str(&m, "error"));
            return;
        }
        "dial-data" => {
            handle_dial_data(&get_str(&m, "dialId"), get_bytes(&m, "data"));
            return;
        }
        "dial-write-ack" => {
            notify_dial_write_ack(&get_str(&m, "dialId"), get_bool(&m, "ok"));
            return;
        }
        "dial-close" => {
            handle_dial_close(&get_str(&m, "dialId"));
            return;
        }
        _ => {}
    }

    let id = get_str(&m, "id");
    match kind.as_str() {
        "tunnel-connect" => {
            if let Ok(s) = JSON::stringify(&m) {
                if let Ok(cfg) = serde_json::from_str::<SshTunnelConfig>(&s.as_string().unwrap_or_default()) {
                    start_ssh_tunnel(id, cfg);
                    return;
                }
            }
            emit_json(&id, "closed", serde_json::json!({ "reason": "无效的 SSH 隧道配置" }));
        }
        "data" => push_tunnel_data(&id, get_bytes(&m, "data")),
        "write-ack" => notify_ssh_write_ack(&id, get_bool(&m, "ok")),
        "trust" => handle_ssh_trust(&id, get_bool(&m, "accept")),
        "input" => send_tunnel_cmd(&id, TunnelCmd::Input(get_bytes(&m, "data"))),
        "close" => send_tunnel_cmd(&id, TunnelCmd::Close("连接已断开".into())),

        "source-mount" => {
            let req_id = get_str(&m, "reqId");
            if let Ok(s) = JSON::stringify(&m) {
                if let Ok(cfg) = serde_json::from_str::<DriverConfig>(&s.as_string().unwrap_or_default()) {
                    close_sftp_session(&id);
                    SOURCES.with(|map| {
                        map.borrow_mut().insert(id.clone(), Arc::new(cfg));
                    });
                    emit_fs_ok(&id, &req_id, serde_json::json!({ "mounted": true }));
                    return;
                }
            }
            emit_fs_err(&id, &req_id, "存储源配置格式无效");
        }
        "source-unmount" => {
            close_sftp_session(&id);
            SOURCES.with(|map| {
                map.borrow_mut().remove(&id);
            });
        }
        "managed-download" => {
            let req_id = get_str(&m, "reqId");
            let url = get_str(&m, "url");
            let provider = get_str(&m, "provider");
            let max = get_u32(&m, "maxBytes") as usize;
            wasm_bindgen_futures::spawn_local(async move {
                match managed_download::read(&id, &provider, &url, max).await {
                    Ok(bytes) => emit_fs_bytes(&id, &req_id, &bytes, bytes.len() as u64, max > 0 && bytes.len() >= max),
                    Err(err) => emit_fs_err(&id, &req_id, &err),
                }
            });
        }
        "fs-req" => {
            let req = FsReq {
                req_id: get_str(&m, "reqId"),
                op: get_str(&m, "op"),
                path: get_str(&m, "path"),
                to: get_str(&m, "to"),
                max_bytes: get_u32(&m, "maxBytes") as usize,
                data: get_bytes(&m, "data"),
            };
            let cfg_opt = SOURCES.with(|map| map.borrow().get(&id).cloned());
            let Some(cfg) = cfg_opt else {
                emit_fs_err(&id, &req.req_id, "存储源尚未初始化");
                return;
            };
            let sid = id.clone();
            wasm_bindgen_futures::spawn_local(async move {
                dispatch_fs(&sid, cfg, req).await;
            });
        }
        "vault-init" => {
            let req_id = get_str(&m, "reqId");
            let base_id = get_str(&m, "baseSourceId");
            let root_path = get_str(&m, "rootPath");
            let password = get_str(&m, "password");
            let encrypt_names = get_bool(&m, "encryptNames");
            let questions: Vec<String> = JSON::stringify(&m)
                .ok()
                .and_then(|s| s.as_string())
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                .and_then(|v| v["questions"].as_array().cloned())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.trim().to_string())).filter(|s| !s.is_empty()).collect())
                .unwrap_or_default();
            let answers: Vec<String> = JSON::stringify(&m)
                .ok()
                .and_then(|s| s.as_string())
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                .and_then(|v| v["answers"].as_array().cloned())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
            let Some(cfg) = cfg_opt else {
                emit_fs_err(&id, &req_id, "底层存储源尚未初始化");
                return;
            };
            wasm_bindgen_futures::spawn_local(async move {
                handle_vault_init(&id, &req_id, &base_id, cfg, &root_path, &password, encrypt_names, questions, answers).await;
            });
        }
        "vault-probe" => {
            let req_id = get_str(&m, "reqId");
            let base_id = get_str(&m, "baseSourceId");
            let root_path = get_str(&m, "rootPath");
            let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
            let Some(cfg) = cfg_opt else {
                emit_fs_err(&id, &req_id, "底层存储源尚未初始化");
                return;
            };
            wasm_bindgen_futures::spawn_local(async move {
                let hdr_path = vault::vault_header_path(&root_path);
                match driver_read(&base_id, &cfg, &hdr_path, 64 * 1024).await {
                    Ok((bytes, _, _)) => match serde_json::from_slice::<vault::VaultMetadata>(&bytes) {
                        Ok(meta) => {
                            let questions = meta.qa_slot.as_ref().map(|q| q.questions.clone()).unwrap_or_default();
                            emit_fs_ok(&id, &req_id, serde_json::json!({
                                "exists": true,
                                "encryptNames": meta.encrypt_names,
                                "hasQa": !questions.is_empty(),
                                "questions": questions,
                            }));
                        }
                        Err(_) => emit_fs_err(&id, &req_id, "vault.bsvault 文件已损坏"),
                    },
                    Err(e) => emit_fs_err(&id, &req_id, &format!("未找到保险柜元数据（{}）", e)),
                }
            });
        }
        "vault-unlock" => {
            let req_id = get_str(&m, "reqId");
            let base_id = get_str(&m, "baseSourceId");
            let root_path = get_str(&m, "rootPath");
            let password = get_str(&m, "password");
            let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
            let Some(cfg) = cfg_opt else {
                emit_fs_err(&id, &req_id, "底层存储源尚未初始化");
                return;
            };
            wasm_bindgen_futures::spawn_local(async move {
                let hdr_path = vault::vault_header_path(&root_path);
                match driver_read(&base_id, &cfg, &hdr_path, 64 * 1024).await {
                    Ok((bytes, _, _)) => match serde_json::from_slice::<vault::VaultMetadata>(&bytes) {
                        Ok(meta) => {
                            let has_qa = meta.qa_slot.is_some();
                            let encrypt_names = meta.encrypt_names;
                            match vault::unlock_with_password(&id, &base_id, &root_path, meta, &password) {
                                Ok(()) => emit_fs_ok(&id, &req_id, serde_json::json!({
                                    "unlocked": true,
                                    "encryptNames": encrypt_names,
                                    "hasQa": has_qa,
                                })),
                                Err(e) => emit_fs_err(&id, &req_id, &e),
                            }
                        }
                        Err(_) => emit_fs_err(&id, &req_id, "vault.bsvault 格式无效"),
                    },
                    Err(e) => emit_fs_err(&id, &req_id, &format!("读取保险柜配置失败：{}", e)),
                }
            });
        }
        "vault-lock" => {
            vault::lock_vault(&id);
        }
        "vault-change-password" => {
            let req_id = get_str(&m, "reqId");
            let old_pw = get_str(&m, "oldPassword");
            let new_pw = get_str(&m, "newPassword");
            match vault::change_password_with_old(&id, &old_pw, &new_pw) {
                Ok((base_id, root_path, meta)) => {
                    let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
                    let Some(cfg) = cfg_opt else {
                        emit_fs_err(&id, &req_id, "底层存储源尚未初始化");
                        return;
                    };
                    wasm_bindgen_futures::spawn_local(async move {
                        let hdr_path = vault::vault_header_path(&root_path);
                        let bytes = serde_json::to_vec_pretty(&meta).unwrap_or_default();
                        let wreq = FsReq { req_id: String::new(), op: "write".into(), path: hdr_path, to: String::new(), max_bytes: 0, data: bytes };
                        match driver_handle(&base_id, &cfg, wreq).await {
                            Ok(_) => emit_fs_ok(&id, &req_id, serde_json::json!({ "changed": true })),
                            Err(e) => emit_fs_err(&id, &req_id, &format!("更新云端 vault.bsvault 失败：{}", e)),
                        }
                    });
                }
                Err(e) => emit_fs_err(&id, &req_id, &e),
            }
        }
        "vault-reset-qa" => {
            let req_id = get_str(&m, "reqId");
            let base_id = get_str(&m, "baseSourceId");
            let root_path = get_str(&m, "rootPath");
            let new_pw = get_str(&m, "newPassword");
            let answers: Vec<String> = JSON::stringify(&m)
                .ok()
                .and_then(|s| s.as_string())
                .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                .and_then(|v| v["answers"].as_array().cloned())
                .map(|arr| arr.iter().filter_map(|x| x.as_str().map(|s| s.to_string())).collect())
                .unwrap_or_default();
            let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
            let Some(cfg) = cfg_opt else {
                emit_fs_err(&id, &req_id, "底层存储源尚未初始化");
                return;
            };
            wasm_bindgen_futures::spawn_local(async move {
                let hdr_path = vault::vault_header_path(&root_path);
                let Ok((bytes, _, _)) = driver_read(&base_id, &cfg, &hdr_path, 64 * 1024).await else {
                    emit_fs_err(&id, &req_id, "读取云端 vault.bsvault 失败");
                    return;
                };
                let Ok(meta) = serde_json::from_slice::<vault::VaultMetadata>(&bytes) else {
                    emit_fs_err(&id, &req_id, "vault.bsvault 格式无效");
                    return;
                };
                match vault::reset_password_with_qa(&id, &base_id, &root_path, meta, &answers, &new_pw) {
                    Ok(new_meta) => {
                        let out_bytes = serde_json::to_vec_pretty(&new_meta).unwrap_or_default();
                        let wreq = FsReq { req_id: String::new(), op: "write".into(), path: hdr_path, to: String::new(), max_bytes: 0, data: out_bytes };
                        match driver_handle(&base_id, &cfg, wreq).await {
                            Ok(_) => emit_fs_ok(&id, &req_id, serde_json::json!({ "reset": true, "unlocked": true })),
                            Err(e) => emit_fs_err(&id, &req_id, &format!("写回新密钥头失败：{}", e)),
                        }
                    }
                    Err(e) => emit_fs_err(&id, &req_id, &e),
                }
            });
        }
        "vault-fs-req" => {
            let req = FsReq {
                req_id: get_str(&m, "reqId"),
                op: get_str(&m, "op"),
                path: get_str(&m, "path"),
                to: get_str(&m, "to"),
                max_bytes: get_u32(&m, "maxBytes") as usize,
                data: get_bytes(&m, "data"),
            };
            let show_raw = get_bool(&m, "showRaw");
            let sid = id.clone();
            wasm_bindgen_futures::spawn_local(async move {
                dispatch_vault_fs(&sid, req, show_raw).await;
            });
        }
        "bsenc-encrypt" => {
            let req_id = get_str(&m, "reqId");
            let pw = get_str(&m, "password");
            let data = get_bytes(&m, "data");
            match vault::bsenc_encrypt(&pw, &data) {
                Ok(out) => emit_fs_bytes(&id, &req_id, &out, out.len() as u64, false),
                Err(e) => emit_fs_err(&id, &req_id, &e),
            }
        }
        "bsenc-decrypt" => {
            let req_id = get_str(&m, "reqId");
            let pw = get_str(&m, "password");
            let data = get_bytes(&m, "data");
            match vault::bsenc_decrypt(&pw, &data) {
                Ok(out) => emit_fs_bytes(&id, &req_id, &out, out.len() as u64, false),
                Err(e) => emit_fs_err(&id, &req_id, &e),
            }
        }
        _ => {}
    }
}

async fn driver_read(
    sid: &str,
    cfg: &DriverConfig,
    path: &str,
    max_bytes: usize,
) -> Result<(Vec<u8>, u64, bool), String> {
    match cfg {
        DriverConfig::WebDav(c) => webdav::read_file(sid, c, path, max_bytes).await,
        DriverConfig::S3(c) => s3::read_file(sid, c, path, max_bytes).await,
        DriverConfig::Sftp(c) => sftp::read_file(sid, c, path, max_bytes).await,
        DriverConfig::GDrive(c) => gdrive::read_file(sid, c, path, max_bytes).await,
        DriverConfig::OneDrive(c) => onedrive::read_file(sid, c, path, max_bytes).await,
        DriverConfig::Alist(c) => alist::read_file(sid, c, path, max_bytes).await,
    }
}

async fn driver_handle(
    sid: &str,
    cfg: &DriverConfig,
    req: FsReq,
) -> Result<serde_json::Value, String> {
    match cfg {
        DriverConfig::WebDav(c) => webdav::handle_req(sid, c, req).await,
        DriverConfig::S3(c) => s3::handle_req(sid, c, req).await,
        DriverConfig::Sftp(c) => sftp::handle_req(sid, c, req).await,
        DriverConfig::GDrive(c) => gdrive::handle_req(sid, c, req).await,
        DriverConfig::OneDrive(c) => onedrive::handle_req(sid, c, req).await,
        DriverConfig::Alist(c) => alist::handle_req(sid, c, req).await,
    }
}

async fn dispatch_fs(sid: &str, cfg: Arc<DriverConfig>, req: FsReq) {
    let req_id = req.req_id.clone();
    if req.op == "read" {
        match driver_read(sid, &cfg, &req.path, req.max_bytes).await {
            Ok((bytes, size, truncated)) => emit_fs_bytes(sid, &req_id, &bytes, size, truncated),
            Err(e) => emit_fs_err(sid, &req_id, &e),
        }
        return;
    }
    match driver_handle(sid, &cfg, req).await {
        Ok(val) => emit_fs_ok(sid, &req_id, val),
        Err(e) => emit_fs_err(sid, &req_id, &e),
    }
}

async fn handle_vault_init(
    vault_id: &str,
    req_id: &str,
    base_id: &str,
    cfg: Arc<DriverConfig>,
    root_path: &str,
    password: &str,
    encrypt_names: bool,
    questions: Vec<String>,
    answers: Vec<String>,
) {
    let norm_root = types::normalize_path(root_path);
    if norm_root != "/" {
        let mk_req = FsReq {
            req_id: String::new(),
            op: "mkdir".into(),
            path: norm_root.clone(),
            to: String::new(),
            max_bytes: 0,
            data: Vec::new(),
        };
        let _ = driver_handle(base_id, &cfg, mk_req).await;
    }
    let (mk, meta) = match vault::create_vault_metadata(password, encrypt_names, questions, answers) {
        Ok(pair) => pair,
        Err(e) => {
            emit_fs_err(vault_id, req_id, &e);
            return;
        }
    };
    let has_qa = meta.qa_slot.is_some();
    let hdr_path = vault::vault_header_path(&norm_root);
    let hdr_bytes = serde_json::to_vec_pretty(&meta).unwrap_or_default();
    let wreq = FsReq {
        req_id: String::new(),
        op: "write".into(),
        path: hdr_path,
        to: String::new(),
        max_bytes: 0,
        data: hdr_bytes,
    };
    if let Err(e) = driver_handle(base_id, &cfg, wreq).await {
        emit_fs_err(vault_id, req_id, &format!("初始化云端保险柜失败：{}", e));
        return;
    }
    vault::store_unlocked(vault_id, base_id, &norm_root, mk, meta);
    emit_fs_ok(
        vault_id,
        req_id,
        serde_json::json!({ "initialized": true, "unlocked": true, "hasQa": has_qa }),
    );
}

async fn dispatch_vault_fs(vault_id: &str, req: FsReq, show_raw: bool) {
    let req_id = req.req_id.clone();
    let info = vault::with_vault(vault_id, |v| {
        Ok((
            v.base_source_id.clone(),
            v.map_path_to_cloud(&req.path)?,
            if req.to.is_empty() {
                String::new()
            } else {
                v.map_path_to_cloud(&req.to)?
            },
        ))
    });
    let Ok((base_id, cloud_path, cloud_to)) = info else {
        emit_fs_err(vault_id, &req_id, &info.unwrap_err());
        return;
    };
    let cfg_opt = SOURCES.with(|map| map.borrow().get(&base_id).cloned());
    let Some(cfg) = cfg_opt else {
        emit_fs_err(vault_id, &req_id, "底层存储源尚未初始化");
        return;
    };

    match req.op.as_str() {
        "list" => {
            let rel_dir = types::normalize_path(&req.path);
            let lreq = FsReq {
                req_id: String::new(),
                op: "list".into(),
                path: cloud_path,
                to: String::new(),
                max_bytes: 0,
                data: Vec::new(),
            };
            match driver_handle(&base_id, &cfg, lreq).await {
                Ok(val) => {
                    let raw_entries: Vec<types::FsEntry> = val["entries"]
                        .as_array()
                        .map(|arr| {
                            arr.iter()
                                .map(|item| types::FsEntry {
                                    name: item["name"].as_str().unwrap_or("").to_string(),
                                    path: item["path"].as_str().unwrap_or("").to_string(),
                                    is_dir: item["isDir"].as_bool().unwrap_or(false),
                                    size: item["size"].as_u64().unwrap_or(0),
                                    mod_time: item["modTime"].as_i64().unwrap_or(0),
                                    mime: item["mime"].as_str().map(|s| s.to_string()),
                                    id: item["id"].as_str().map(|s| s.to_string()),
                                    etag: item["etag"].as_str().map(|s| s.to_string()),
                                })
                                .collect()
                        })
                        .unwrap_or_default();
                    let entries = vault::with_vault(vault_id, |v| {
                        Ok(vault::transform_listing(v, &rel_dir, raw_entries, show_raw))
                    });
                    match entries {
                        Ok(list) => emit_fs_ok(vault_id, &req_id, serde_json::json!({ "path": rel_dir, "entries": list })),
                        Err(e) => emit_fs_err(vault_id, &req_id, &e),
                    }
                }
                Err(e) => emit_fs_err(vault_id, &req_id, &e),
            }
        }
        "read" => {
            // For encrypted files we fetch full ciphertext so AEAD tag verifies cleanly
            match driver_read(&base_id, &cfg, &cloud_path, 0).await {
                Ok((cipher, _, _)) => {
                    let dec = vault::with_vault(vault_id, |v| v.decrypt_bytes(&cipher));
                    match dec {
                        Ok(mut plain) => {
                            let full_size = plain.len() as u64;
                            let mut truncated = false;
                            if req.max_bytes > 0 && plain.len() > req.max_bytes {
                                plain.truncate(req.max_bytes);
                                truncated = true;
                            }
                            emit_fs_bytes(vault_id, &req_id, &plain, full_size, truncated);
                        }
                        Err(e) => emit_fs_err(vault_id, &req_id, &e),
                    }
                }
                Err(e) => emit_fs_err(vault_id, &req_id, &e),
            }
        }
        "write" => {
            let enc = vault::with_vault(vault_id, |v| v.encrypt_bytes(&req.data));
            let Ok(cipher) = enc else {
                emit_fs_err(vault_id, &req_id, &enc.unwrap_err());
                return;
            };
            let wreq = FsReq {
                req_id: String::new(),
                op: "write".into(),
                path: cloud_path,
                to: String::new(),
                max_bytes: 0,
                data: cipher,
            };
            match driver_handle(&base_id, &cfg, wreq).await {
                Ok(_) => emit_fs_ok(vault_id, &req_id, serde_json::json!({ "path": req.path, "size": req.data.len() })),
                Err(e) => emit_fs_err(vault_id, &req_id, &e),
            }
        }
        "mkdir" | "rename" | "delete" => {
            let oreq = FsReq {
                req_id: String::new(),
                op: req.op.clone(),
                path: cloud_path,
                to: cloud_to,
                max_bytes: 0,
                data: Vec::new(),
            };
            match driver_handle(&base_id, &cfg, oreq).await {
                Ok(_) => emit_fs_ok(vault_id, &req_id, serde_json::json!({ "path": if req.op == "rename" { req.to } else { req.path } })),
                Err(e) => emit_fs_err(vault_id, &req_id, &e),
            }
        }
        _ => emit_fs_err(vault_id, &req_id, "不支持的保险柜操作"),
    }
}
