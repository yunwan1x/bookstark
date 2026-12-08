mod backend;
mod config;
mod error;
mod net;
mod oauth;
mod util;

use backend::alipan::{check_qr_status, AliTvClient};
use backend::pan115::{poll_qr_115, start_qr_115, Poll115Result, Qr115Session};
use backend::{Backend, Item};
use config::{encode_new_remote, parse_config, ConfigFile};
use error::{EngineError, Result};
use js_sys::{Function, Reflect};
use net::{bytes_to_blob, CancelToken, DataSource};
use oauth::{begin_oauth, complete_oauth, OAuthAttempt};
use serde::{Deserialize, Serialize};
use std::cell::RefCell;
use std::collections::{BTreeMap, VecDeque};
use util::safe_path;
use wasm_bindgen::prelude::*;
use wasm_bindgen::JsCast;
use wasm_bindgen_futures::spawn_local;
use web_sys::Blob;

enum PendingQr {
    Alipan {
        sid: String,
        values: BTreeMap<String, String>,
    },
    Pan115 {
        session: Qr115Session,
        values: BTreeMap<String, String>,
    },
}

thread_local! {
    static STORE: RefCell<ConfigFile> = RefCell::new(ConfigFile::default());
    static PENDING_OAUTH: RefCell<Option<OAuthAttempt>> = const { RefCell::new(None) };
    static PENDING_QR: RefCell<Option<PendingQr>> = const { RefCell::new(None) };
    static ACTIVE_CANCEL: RefCell<Option<CancelToken>> = const { RefCell::new(None) };
    static QR_POLL_CANCEL: RefCell<Option<(u64, CancelToken)>> = const { RefCell::new(None) };
    static QR_POLL_SEQ: RefCell<u64> = const { RefCell::new(0) };
}

fn cancel_qr_poll() {
    QR_POLL_CANCEL.with(|c| {
        if let Some((_, tok)) = c.borrow_mut().take() {
            tok.cancel();
        }
    });
}

#[derive(Deserialize)]
struct Request {
    op: String,
    #[serde(default)]
    name: String,
    #[serde(default)]
    path: String,
    #[serde(default)]
    target: String,
    #[serde(default, rename = "targetPath")]
    target_path: String,
    #[serde(default)]
    query: String,
    #[serde(default)]
    raw: String,
    #[serde(default)]
    password: String,
    #[serde(default)]
    values: BTreeMap<String, String>,
}

enum OpOutput {
    Json(String),
    Blob(JsValue),
}

#[wasm_bindgen(start)]
pub fn start_engine() {
    let global = js_sys::global();

    let run_cb = Closure::wrap(Box::new(|payload: String, binary: JsValue, callback: Function| {
        let req = match serde_json::from_str::<Request>(&payload) {
            Ok(r) => r,
            Err(_) => {
                let _ = callback.call2(
                    &JsValue::NULL,
                    &JsValue::from_str(""),
                    &JsValue::from_str("远端操作失败：invalid_request_json"),
                );
                return;
            }
        };

        if req.op == "qr_poll" {
            cancel_qr_poll();
            let seq = QR_POLL_SEQ.with(|s| {
                let mut v = s.borrow_mut();
                *v = v.wrapping_add(1);
                *v
            });
            let token = CancelToken::new();
            QR_POLL_CANCEL.with(|c| *c.borrow_mut() = Some((seq, token.clone())));
            spawn_local(async move {
                let result = handle(req, binary, &token).await;
                QR_POLL_CANCEL.with(|c| {
                    if c.borrow().as_ref().map(|(id, _)| *id) == Some(seq) {
                        *c.borrow_mut() = None;
                    }
                });
                match result {
                    Ok(OpOutput::Json(s)) => {
                        let _ = callback.call2(&JsValue::NULL, &JsValue::from_str(&s), &JsValue::from_str(""));
                    }
                    Ok(OpOutput::Blob(blob)) => {
                        let _ = callback.call2(&JsValue::NULL, &blob, &JsValue::from_str(""));
                    }
                    Err(err) => {
                        let _ = callback.call2(
                            &JsValue::NULL,
                            &JsValue::from_str(""),
                            &JsValue::from_str(&err.display_message()),
                        );
                    }
                }
            });
            return;
        }

        // Any foreground action cancels background QR polling immediately.
        cancel_qr_poll();

        let already_busy = ACTIVE_CANCEL.with(|c| c.borrow().is_some());
        if already_busy {
            let _ = callback.call2(
                &JsValue::NULL,
                &JsValue::from_str(""),
                &JsValue::from_str("另一项操作正在运行"),
            );
            return;
        }
        let token = CancelToken::new();
        ACTIVE_CANCEL.with(|c| *c.borrow_mut() = Some(token.clone()));

        spawn_local(async move {
            let result = handle(req, binary, &token).await;
            ACTIVE_CANCEL.with(|c| *c.borrow_mut() = None);
            match result {
                Ok(OpOutput::Json(s)) => {
                    let _ = callback.call2(&JsValue::NULL, &JsValue::from_str(&s), &JsValue::from_str(""));
                }
                Ok(OpOutput::Blob(blob)) => {
                    let _ = callback.call2(&JsValue::NULL, &blob, &JsValue::from_str(""));
                }
                Err(err) => {
                    let _ = callback.call2(
                        &JsValue::NULL,
                        &JsValue::from_str(""),
                        &JsValue::from_str(&err.display_message()),
                    );
                }
            }
        });
    }) as Box<dyn FnMut(String, JsValue, Function)>);

    let cancel_cb = Closure::wrap(Box::new(|| {
        cancel_qr_poll();
        ACTIVE_CANCEL.with(|c| {
            if let Some(tok) = c.borrow().as_ref() {
                tok.cancel();
            }
        });
    }) as Box<dyn FnMut()>);

    let _ = Reflect::set(&global, &JsValue::from_str("runCloudDrive"), run_cb.as_ref());
    let _ = Reflect::set(&global, &JsValue::from_str("cancelCloudDrive"), cancel_cb.as_ref());
    run_cb.forget();
    cancel_cb.forget();
}

fn to_json<T: Serialize>(val: &T) -> Result<OpOutput> {
    serde_json::to_string(val)
        .map(OpOutput::Json)
        .map_err(|e| EngineError::internal(e.to_string()))
}

fn apply_store_updates(name: &str, fields: BTreeMap<String, String>, clear_keys: &[String]) {
    if fields.is_empty() && clear_keys.is_empty() {
        return;
    }
    STORE.with(|s| {
        let mut cfg = s.borrow_mut();
        if cfg.has_section(name) {
            for (k, v) in fields {
                cfg.set_value(name, &k, v);
            }
            if let Some(sec) = cfg.sections.get_mut(name) {
                for k in clear_keys {
                    sec.remove(k);
                }
            }
        }
    });
}

async fn open_and_persist_updates(name: &str, cancel: &CancelToken) -> Result<Backend> {
    let snapshot = STORE.with(|s| s.borrow().clone());
    let opened = Backend::open(name, &snapshot, cancel).await?;
    apply_store_updates(name, opened.updated_fields, &opened.clear_keys);
    Ok(opened.backend)
}

async fn close_and_flush(name: &str, backend: &mut Backend, cancel: &CancelToken) {
    let updates = backend.take_updated_fields();
    apply_store_updates(name, updates, &[]);
    backend.close(cancel).await;
}

async fn connect_remote(
    name: &str,
    values: &BTreeMap<String, String>,
    cancel: &CancelToken,
) -> Result<()> {
    STORE.with(|s| encode_new_remote(&mut s.borrow_mut(), name, values, true))?;
    let test_res = async {
        let mut backend = open_and_persist_updates(name, cancel).await?;
        let res = backend.list("", cancel).await;
        close_and_flush(name, &mut backend, cancel).await;
        res
    }
    .await;
    if let Err(err) = test_res {
        STORE.with(|s| s.borrow_mut().delete_section(name));
        return Err(err);
    }
    Ok(())
}

async fn search_all(scope: &str, query: &str, cancel: &CancelToken) -> Result<OpOutput> {
    let remotes = STORE.with(|s| s.borrow().remotes());
    let q_lower = query.to_lowercase();
    let mut hits: Vec<Item> = Vec::new();
    let mut failed: Vec<String> = Vec::new();
    let mut limit = 600usize;

    for r in remotes {
        if !r.supported || (!scope.is_empty() && r.name != scope) {
            continue;
        }
        cancel.check()?;
        let mut backend = match open_and_persist_updates(&r.name, cancel).await {
            Ok(b) => b,
            Err(EngineError::Cancelled) => return Err(EngineError::Cancelled),
            Err(_) => {
                failed.push(r.name);
                continue;
            }
        };
        let mut queue = VecDeque::new();
        queue.push_back(String::new());
        while let Some(dir) = queue.pop_front() {
            if limit == 0 || hits.len() >= 300 {
                break;
            }
            if let Err(e) = cancel.check() {
                close_and_flush(&r.name, &mut backend, cancel).await;
                return Err(e);
            }
            limit -= 1;
            let entries = match backend.list(&dir, cancel).await {
                Ok(list) => list,
                Err(EngineError::Cancelled) => {
                    close_and_flush(&r.name, &mut backend, cancel).await;
                    return Err(EngineError::Cancelled);
                }
                Err(_) => {
                    failed.push(r.name.clone());
                    break;
                }
            };
            for entry in entries {
                if entry.dir && !q_lower.is_empty() {
                    queue.push_back(entry.path.clone());
                }
                if entry.name.to_lowercase().contains(&q_lower) {
                    hits.push(entry);
                    if hits.len() >= 300 {
                        break;
                    }
                }
            }
        }
        close_and_flush(&r.name, &mut backend, cancel).await;
        if limit == 0 || hits.len() >= 300 {
            break;
        }
    }

    #[derive(Serialize)]
    struct SearchResp {
        items: Vec<Item>,
        failed: Vec<String>,
        limited: bool,
    }
    to_json(&SearchResp {
        limited: limit == 0 || hits.len() >= 300,
        items: hits,
        failed,
    })
}

fn encode_qr_matrix(url: &str) -> (usize, String) {
    match qrcode::QrCode::new(url.as_bytes()) {
        Ok(code) => {
            let width = code.width();
            let bits: String = code
                .to_colors()
                .into_iter()
                .map(|c| if c == qrcode::Color::Dark { '1' } else { '0' })
                .collect();
            (width, bits)
        }
        Err(_) => (0, String::new()),
    }
}

async fn handle_qr_start(req: Request, cancel: &CancelToken) -> Result<OpOutput> {
    PENDING_QR.with(|p| *p.borrow_mut() = None);
    let kind = req.values.get("type").map(|s| s.as_str()).unwrap_or("");
    #[derive(Serialize)]
    struct QrStartResp {
        qr_url: String,
        qr_size: usize,
        qr_bits: String,
    }
    match kind {
        "alipan" => {
            let mut tv = AliTvClient::new()?;
            let (qr_url, sid) = tv.get_qrcode(cancel).await?;
            let (qr_size, qr_bits) = encode_qr_matrix(&qr_url);
            let mut values = req.values;
            values.insert("alipan_mode".to_string(), "tv".to_string());
            PENDING_QR.with(|p| *p.borrow_mut() = Some(PendingQr::Alipan { sid, values }));
            to_json(&QrStartResp {
                qr_url,
                qr_size,
                qr_bits,
            })
        }
        "pan115" => {
            let cid = req.values.get("client_id").map(|s| s.as_str()).unwrap_or("");
            let sess = start_qr_115(cid, cancel).await?;
            let qr_url = sess.qr_url.clone();
            let (qr_size, qr_bits) = encode_qr_matrix(&qr_url);
            PENDING_QR.with(|p| {
                *p.borrow_mut() = Some(PendingQr::Pan115 {
                    session: sess,
                    values: req.values,
                })
            });
            to_json(&QrStartResp {
                qr_url,
                qr_size,
                qr_bits,
            })
        }
        _ => Err(EngineError::public("该网盘类型不支持二维码扫码登录")),
    }
}

async fn handle_qr_poll(req: Request, cancel: &CancelToken) -> Result<OpOutput> {
    let pending = PENDING_QR
        .with(|p| p.borrow_mut().take())
        .ok_or_else(|| EngineError::public("二维码会话已失效，请重新生成"))?;

    #[derive(Serialize)]
    struct QrPollResp {
        status: String,
        #[serde(skip_serializing_if = "Option::is_none")]
        remotes: Option<Vec<config::RemoteInfo>>,
    }

    match pending {
        PendingQr::Alipan { sid, mut values } => {
            let (st, code_opt) = check_qr_status(&sid, cancel).await?;
            if st == "LoginSuccess" {
                let code = code_opt.ok_or_else(|| EngineError::public("扫码成功但缺少授权码"))?;
                let mut tv = AliTvClient::new()?;
                let (at, rt) = tv.exchange_code(&code, cancel).await?;
                values.insert("access_token".to_string(), at);
                values.insert("refresh_token".to_string(), rt);
                values.insert("alipan_mode".to_string(), "tv".to_string());
                connect_remote(&req.name, &values, cancel).await?;
                let list = STORE.with(|s| s.borrow().remotes());
                return to_json(&QrPollResp {
                    status: "done".to_string(),
                    remotes: Some(list),
                });
            }
            if st == "QRCodeExpired" {
                return to_json(&QrPollResp {
                    status: "expired".to_string(),
                    remotes: None,
                });
            }
            let mapped = if st == "ScanSuccess" { "scanned" } else { "waiting" };
            PENDING_QR.with(|p| *p.borrow_mut() = Some(PendingQr::Alipan { sid, values }));
            to_json(&QrPollResp {
                status: mapped.to_string(),
                remotes: None,
            })
        }
        PendingQr::Pan115 { session, mut values } => match poll_qr_115(&session, cancel).await? {
            Poll115Result::Waiting => {
                PENDING_QR.with(|p| *p.borrow_mut() = Some(PendingQr::Pan115 { session, values }));
                to_json(&QrPollResp {
                    status: "waiting".to_string(),
                    remotes: None,
                })
            }
            Poll115Result::Scanned => {
                PENDING_QR.with(|p| *p.borrow_mut() = Some(PendingQr::Pan115 { session, values }));
                to_json(&QrPollResp {
                    status: "scanned".to_string(),
                    remotes: None,
                })
            }
            Poll115Result::Expired => to_json(&QrPollResp {
                status: "expired".to_string(),
                remotes: None,
            }),
            Poll115Result::OpenToken {
                access_token,
                refresh_token,
            } => {
                values.insert("access_token".to_string(), access_token);
                values.insert("refresh_token".to_string(), refresh_token);
                connect_remote(&req.name, &values, cancel).await?;
                let list = STORE.with(|s| s.borrow().remotes());
                to_json(&QrPollResp {
                    status: "done".to_string(),
                    remotes: Some(list),
                })
            }
            Poll115Result::Cookie(cookie) => {
                values.insert("cookie".to_string(), cookie);
                connect_remote(&req.name, &values, cancel).await?;
                let list = STORE.with(|s| s.borrow().remotes());
                to_json(&QrPollResp {
                    status: "done".to_string(),
                    remotes: Some(list),
                })
            }
        },
    }
}

async fn handle(req: Request, binary: JsValue, cancel: &CancelToken) -> Result<OpOutput> {
    match req.op.as_str() {
        "load" => {
            let parsed = parse_config(&req.raw, &req.password)?;
            let list = parsed.remotes();
            STORE.with(|s| *s.borrow_mut() = parsed);
            to_json(&list)
        }
        "preview" => {
            let parsed = parse_config(&req.raw, &req.password)?;
            to_json(&parsed.remotes())
        }
        "import" => {
            let parsed = parse_config(&req.raw, &req.password)?;
            let updated_list = STORE.with(|s| -> Result<_> {
                let mut cur = s.borrow_mut();
                for name in &parsed.order {
                    if cur.has_section(name) {
                        return Err(EngineError::public(format!(
                            "连接 \"{name}\" 已存在，请在配置文件中更名"
                        )));
                    }
                }
                for name in &parsed.order {
                    if let Some(sec) = parsed.get_section(name) {
                        cur.set_section(name.clone(), sec.clone());
                    }
                }
                Ok(cur.remotes())
            })?;
            to_json(&updated_list)
        }
        "export" | "persist" => {
            let serialized = STORE.with(|s| s.borrow().serialize());
            to_json(&serialized)
        }
        "connect" => {
            connect_remote(&req.name, &req.values, cancel).await?;
            let list = STORE.with(|s| s.borrow().remotes());
            to_json(&list)
        }
        "disconnect" => {
            let list = STORE.with(|s| {
                let mut cfg = s.borrow_mut();
                cfg.delete_section(&req.name);
                cfg.remotes()
            });
            to_json(&list)
        }
        "authorize" => {
            PENDING_OAUTH.with(|p| *p.borrow_mut() = None);
            let (url, attempt) = begin_oauth(req.values)?;
            PENDING_OAUTH.with(|p| *p.borrow_mut() = Some(attempt));
            #[derive(Serialize)]
            struct AuthOut {
                url: String,
            }
            to_json(&AuthOut { url })
        }
        "callback" => {
            let attempt = PENDING_OAUTH
                .with(|p| p.borrow_mut().take())
                .ok_or_else(|| EngineError::public("请生成新的授权链接"))?;
            let values = complete_oauth(attempt, &req.raw, cancel).await?;
            connect_remote(&req.name, &values, cancel).await?;
            let list = STORE.with(|s| s.borrow().remotes());
            to_json(&list)
        }
        "qr_start" => handle_qr_start(req, cancel).await,
        "qr_poll" => handle_qr_poll(req, cancel).await,
        "search" => search_all(&req.name, &req.query, cancel).await,
        "list" | "mkdir" | "upload" | "download" | "copy" | "remove" => {
            let target = safe_path(&req.path)?;
            let mut backend = open_and_persist_updates(&req.name, cancel).await?;
            let out = match req.op.as_str() {
                "list" => {
                    let items = backend.list(&target, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    to_json(&items?)
                }
                "mkdir" => {
                    if target.is_empty() {
                        close_and_flush(&req.name, &mut backend, cancel).await;
                        return Err(EngineError::public("请输入文件夹名称"));
                    }
                    let r = backend.mkdir(&target, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    r?;
                    to_json(&serde_json::Value::Null)
                }
                "upload" => {
                    if target.is_empty() {
                        close_and_flush(&req.name, &mut backend, cancel).await;
                        return Err(EngineError::public("上传路径不能为空"));
                    }
                    let blob: Blob = binary
                        .dyn_into()
                        .map_err(|_| EngineError::public("缺少上传文件数据"))?;
                    let mut src = DataSource::from_blob(blob);
                    let r = backend.upload(&target, &mut src, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    r?;
                    to_json(&serde_json::Value::Null)
                }
                "download" => {
                    let data = backend.download(&target, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    let bytes = data?;
                    Ok(OpOutput::Blob(bytes_to_blob(&[bytes])?))
                }
                "remove" => {
                    let r = backend.remove(&target, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    r?;
                    to_json(&serde_json::Value::Null)
                }
                "copy" => {
                    let dest_path = safe_path(&req.target_path)?;
                    if dest_path.is_empty() {
                        close_and_flush(&req.name, &mut backend, cancel).await;
                        return Err(EngineError::public("复制目标路径无效"));
                    }
                    if req.name == req.target && target == dest_path {
                        close_and_flush(&req.name, &mut backend, cancel).await;
                        return Err(EngineError::public("源文件和目标文件相同"));
                    }
                    let data = backend.download(&target, cancel).await;
                    close_and_flush(&req.name, &mut backend, cancel).await;
                    let bytes = data?;
                    let mut dest = open_and_persist_updates(&req.target, cancel).await?;
                    let mut src = DataSource::from_bytes(bytes);
                    let r = dest.upload(&dest_path, &mut src, cancel).await;
                    close_and_flush(&req.target, &mut dest, cancel).await;
                    r?;
                    to_json(&serde_json::Value::Null)
                }
                _ => unreachable!(),
            };
            out
        }
        _ => Err(EngineError::internal("unknown_operation")),
    }
}
