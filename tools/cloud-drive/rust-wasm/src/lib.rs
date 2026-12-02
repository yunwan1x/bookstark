mod alist;
mod bridge;
mod gdrive;
mod http_client;
mod onedrive;
mod s3;
mod sftp;
mod types;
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
        _ => {}
    }
}

async fn dispatch_fs(sid: &str, cfg: Arc<DriverConfig>, req: FsReq) {
    let req_id = req.req_id.clone();
    if req.op == "read" {
        let res = match cfg.as_ref() {
            DriverConfig::WebDav(c) => webdav::read_file(sid, c, &req.path, req.max_bytes).await,
            DriverConfig::S3(c) => s3::read_file(sid, c, &req.path, req.max_bytes).await,
            DriverConfig::Sftp(c) => sftp::read_file(sid, c, &req.path, req.max_bytes).await,
            DriverConfig::GDrive(c) => gdrive::read_file(sid, c, &req.path, req.max_bytes).await,
            DriverConfig::OneDrive(c) => onedrive::read_file(sid, c, &req.path, req.max_bytes).await,
            DriverConfig::Alist(c) => alist::read_file(sid, c, &req.path, req.max_bytes).await,
        };
        match res {
            Ok((bytes, size, truncated)) => emit_fs_bytes(sid, &req_id, &bytes, size, truncated),
            Err(e) => emit_fs_err(sid, &req_id, &e),
        }
        return;
    }

    let res = match cfg.as_ref() {
        DriverConfig::WebDav(c) => webdav::handle_req(sid, c, req).await,
        DriverConfig::S3(c) => s3::handle_req(sid, c, req).await,
        DriverConfig::Sftp(c) => sftp::handle_req(sid, c, req).await,
        DriverConfig::GDrive(c) => gdrive::handle_req(sid, c, req).await,
        DriverConfig::OneDrive(c) => onedrive::handle_req(sid, c, req).await,
        DriverConfig::Alist(c) => alist::handle_req(sid, c, req).await,
    };
    match res {
        Ok(val) => emit_fs_ok(sid, &req_id, val),
        Err(e) => emit_fs_err(sid, &req_id, &e),
    }
}
