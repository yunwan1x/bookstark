pub mod http;
pub mod tls;

use crate::error::{EngineError, Result};
use js_sys::{Array, ArrayBuffer, Function, Object, Promise, Reflect, Uint8Array};
use std::cell::{Cell, RefCell};
use std::collections::VecDeque;
use std::rc::Rc;
use wasm_bindgen::JsCast;
use wasm_bindgen::JsValue;
use wasm_bindgen_futures::JsFuture;
use web_sys::Blob;

pub const MAX_BROWSER_DOWNLOAD: usize = 128 << 20;

#[derive(Clone, Default)]
pub struct CancelToken {
    flag: Rc<Cell<bool>>,
    handles: Rc<RefCell<Vec<(JsValue, JsValue)>>>,
}

impl CancelToken {
    pub fn new() -> Self {
        Self {
            flag: Rc::new(Cell::new(false)),
            handles: Rc::new(RefCell::new(Vec::new())),
        }
    }
    pub fn register(&self, socket: &JsValue, reader: &JsValue) {
        if self.is_cancelled() {
            cancel_js_reader(reader);
            close_js_socket(socket);
            return;
        }
        self.handles
            .borrow_mut()
            .push((socket.clone(), reader.clone()));
    }
    pub fn cancel(&self) {
        self.flag.set(true);
        let handles = std::mem::take(&mut *self.handles.borrow_mut());
        for (socket, reader) in handles {
            cancel_js_reader(&reader);
            close_js_socket(&socket);
        }
    }
    pub fn is_cancelled(&self) -> bool {
        self.flag.get()
    }
    pub fn check(&self) -> Result<()> {
        if self.is_cancelled() {
            Err(EngineError::Cancelled)
        } else {
            Ok(())
        }
    }
}

/// Async TCP stream backed by `window.BookStark.sockets.connect(host, port)`.
pub struct BookStarkTcp {
    socket: JsValue,
    reader: JsValue,
    buf: VecDeque<u8>,
    eof: bool,
    closed: bool,
}

impl BookStarkTcp {
    pub async fn connect(host: &str, port: u16, cancel: &CancelToken) -> Result<Self> {
        cancel.check()?;
        let global = js_sys::global();
        let bs = Reflect::get(&global, &JsValue::from_str("BookStark"))
            .map_err(|_| EngineError::internal("bookstark_socket_unavailable"))?;
        if !bs.is_object() {
            return Err(EngineError::internal("bookstark_socket_unavailable"));
        }
        let sockets = Reflect::get(&bs, &JsValue::from_str("sockets"))
            .map_err(|_| EngineError::internal("bookstark_socket_unavailable"))?;
        if !sockets.is_object() {
            return Err(EngineError::internal("bookstark_socket_unavailable"));
        }
        let connect_fn: Function = Reflect::get(&sockets, &JsValue::from_str("connect"))
            .map_err(|_| EngineError::internal("bookstark_socket_unavailable"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_unavailable"))?;

        let promise: Promise = connect_fn
            .call2(&sockets, &JsValue::from_str(host), &JsValue::from_f64(port as f64))
            .map_err(|_| EngineError::internal("bookstark_socket_connect_failed"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_connect_failed"))?;

        let socket = JsFuture::from(promise)
            .await
            .map_err(|e| EngineError::internal(format!("bookstark_socket_failed: {:?}", e)))?;

        if cancel.is_cancelled() {
            close_js_socket(&socket);
            return Err(EngineError::Cancelled);
        }

        let readable = Reflect::get(&socket, &JsValue::from_str("readable"))
            .map_err(|_| EngineError::internal("bookstark_socket_no_readable"))?;
        let get_reader: Function = Reflect::get(&readable, &JsValue::from_str("getReader"))
            .map_err(|_| EngineError::internal("bookstark_socket_no_reader"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_no_reader"))?;
        let reader = get_reader
            .call0(&readable)
            .map_err(|_| EngineError::internal("bookstark_socket_get_reader_failed"))?;

        cancel.register(&socket, &reader);
        cancel.check()?;

        Ok(Self {
            socket,
            reader,
            buf: VecDeque::with_capacity(16 * 1024),
            eof: false,
            closed: false,
        })
    }

    async fn pump_once(&mut self, cancel: &CancelToken) -> Result<usize> {
        cancel.check()?;
        if self.eof {
            return Ok(0);
        }
        let read_fn: Function = Reflect::get(&self.reader, &JsValue::from_str("read"))
            .map_err(|_| EngineError::internal("bookstark_socket_read_fn"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_read_fn"))?;
        let promise: Promise = read_fn
            .call0(&self.reader)
            .map_err(|_| EngineError::internal("bookstark_socket_read_call"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_read_call"))?;
        let chunk = match JsFuture::from(promise).await {
            Ok(c) => c,
            Err(e) => {
                cancel.check()?;
                return Err(EngineError::internal(format!("bookstark_socket_read_err: {:?}", e)));
            }
        };
        cancel.check()?;
        let done = Reflect::get(&chunk, &JsValue::from_str("done"))
            .ok()
            .and_then(|v| v.as_bool())
            .unwrap_or(false);
        if done {
            self.eof = true;
            return Ok(0);
        }
        let val = Reflect::get(&chunk, &JsValue::from_str("value"))
            .map_err(|_| EngineError::internal("bookstark_socket_read_value"))?;
        if val.is_undefined() || val.is_null() {
            self.eof = true;
            return Ok(0);
        }
        let arr = Uint8Array::new(&val);
        let len = arr.length() as usize;
        if len == 0 {
            return Ok(0);
        }
        let mut tmp = vec![0u8; len];
        arr.copy_to(&mut tmp);
        self.buf.extend(tmp);
        Ok(len)
    }

    pub async fn read(&mut self, out: &mut [u8], cancel: &CancelToken) -> Result<usize> {
        cancel.check()?;
        if out.is_empty() {
            return Ok(0);
        }
        while self.buf.is_empty() {
            if self.eof {
                return Ok(0);
            }
            let n = self.pump_once(cancel).await?;
            if n == 0 && self.eof {
                return Ok(0);
            }
        }
        let take = out.len().min(self.buf.len());
        for byte in out.iter_mut().take(take) {
            *byte = self.buf.pop_front().unwrap();
        }
        Ok(take)
    }

    pub async fn read_exact(&mut self, out: &mut [u8], cancel: &CancelToken) -> Result<()> {
        let mut filled = 0;
        while filled < out.len() {
            let n = self.read(&mut out[filled..], cancel).await?;
            if n == 0 {
                return Err(EngineError::internal("unexpected eof on tcp stream"));
            }
            filled += n;
        }
        Ok(())
    }

    pub async fn write_all(&mut self, data: &[u8], cancel: &CancelToken) -> Result<()> {
        cancel.check()?;
        if data.is_empty() {
            return Ok(());
        }
        let send_fn: Function = Reflect::get(&self.socket, &JsValue::from_str("send"))
            .map_err(|_| EngineError::internal("bookstark_socket_send_fn"))?
            .dyn_into()
            .map_err(|_| EngineError::internal("bookstark_socket_send_fn"))?;

        // Send in <= 64 KiB chunks so the bridge stays responsive to cancellation.
        for chunk in data.chunks(64 * 1024) {
            cancel.check()?;
            let arr = Uint8Array::from(chunk);
            let res = send_fn
                .call1(&self.socket, &arr.into())
                .map_err(|e| EngineError::internal(format!("bookstark_socket_send_err: {:?}", e)))?;
            if let Ok(promise) = res.dyn_into::<Promise>() {
                JsFuture::from(promise)
                    .await
                    .map_err(|e| EngineError::internal(format!("bookstark_socket_send_await: {:?}", e)))?;
            }
        }
        Ok(())
    }

    pub fn close(&mut self) {
        if !self.closed {
            self.closed = true;
            close_js_socket(&self.socket);
        }
    }
}

impl Drop for BookStarkTcp {
    fn drop(&mut self) {
        self.close();
    }
}

fn cancel_js_reader(reader: &JsValue) {
    if let Ok(cancel_val) = Reflect::get(reader, &JsValue::from_str("cancel")) {
        if let Ok(cancel_fn) = cancel_val.dyn_into::<Function>() {
            let _ = cancel_fn.call0(reader);
        }
    }
}

fn close_js_socket(socket: &JsValue) {
    if let Ok(close_val) = Reflect::get(socket, &JsValue::from_str("close")) {
        if let Ok(close_fn) = close_val.dyn_into::<Function>() {
            let _ = close_fn.call0(socket);
        }
    }
}

/// Unified plain TCP or TLS transport.
pub enum Transport {
    Plain(BookStarkTcp),
    Tls(Box<tls::TlsStream>),
}

impl Transport {
    pub async fn read(&mut self, out: &mut [u8], cancel: &CancelToken) -> Result<usize> {
        match self {
            Self::Plain(s) => s.read(out, cancel).await,
            Self::Tls(s) => s.read(out, cancel).await,
        }
    }

    pub async fn write_all(&mut self, data: &[u8], cancel: &CancelToken) -> Result<()> {
        match self {
            Self::Plain(s) => s.write_all(data, cancel).await,
            Self::Tls(s) => s.write_all(data, cancel).await,
        }
    }

    pub fn close(&mut self) {
        match self {
            Self::Plain(s) => s.close(),
            Self::Tls(s) => s.close(),
        }
    }
}

/// Streaming reader over a browser `File`/`Blob` or in-memory bytes.
pub enum DataSource {
    Bytes { data: Vec<u8>, offset: usize },
    Blob { blob: Blob, size: u64, offset: u64 },
}

impl DataSource {
    pub fn from_bytes(data: Vec<u8>) -> Self {
        Self::Bytes { data, offset: 0 }
    }

    pub fn from_blob(blob: Blob) -> Self {
        let size = blob.size() as u64;
        Self::Blob {
            blob,
            size,
            offset: 0,
        }
    }

    pub fn len(&self) -> u64 {
        match self {
            Self::Bytes { data, .. } => data.len() as u64,
            Self::Blob { size, .. } => *size,
        }
    }

    pub fn reset(&mut self) {
        match self {
            Self::Bytes { offset, .. } => *offset = 0,
            Self::Blob { offset, .. } => *offset = 0,
        }
    }

    pub async fn read_chunk(&mut self, max_len: usize, cancel: &CancelToken) -> Result<Vec<u8>> {
        cancel.check()?;
        match self {
            Self::Bytes { data, offset } => {
                if *offset >= data.len() {
                    return Ok(Vec::new());
                }
                let end = (*offset + max_len).min(data.len());
                let out = data[*offset..end].to_vec();
                *offset = end;
                Ok(out)
            }
            Self::Blob { blob, size, offset } => {
                if *offset >= *size {
                    return Ok(Vec::new());
                }
                let end = (*offset + max_len as u64).min(*size);
                let slice = blob
                    .slice_with_f64_and_f64(*offset as f64, end as f64)
                    .map_err(|_| EngineError::public("无法读取本地文件内容"))?;
                let promise = slice.array_buffer();
                let ab_val = JsFuture::from(promise)
                    .await
                    .map_err(|_| EngineError::public("无法读取本地文件内容"))?;
                cancel.check()?;
                let ab: ArrayBuffer = ab_val
                    .dyn_into()
                    .map_err(|_| EngineError::public("无法读取本地文件内容"))?;
                let arr = Uint8Array::new(&ab);
                let mut out = vec![0u8; arr.length() as usize];
                arr.copy_to(&mut out);
                *offset = end;
                Ok(out)
            }
        }
    }

    #[allow(dead_code)]
    pub async fn read_all(&mut self, cancel: &CancelToken) -> Result<Vec<u8>> {
        self.reset();
        let total = self.len();
        if total > MAX_BROWSER_DOWNLOAD as u64 {
            return Err(EngineError::public("单次读取数据超过 128 MiB 上限"));
        }
        let mut out = Vec::with_capacity(total as usize);
        loop {
            let chunk = self.read_chunk(256 * 1024, cancel).await?;
            if chunk.is_empty() {
                break;
            }
            out.extend_from_slice(&chunk);
        }
        Ok(out)
    }
}

pub fn bytes_to_blob(chunks: &[Vec<u8>]) -> Result<JsValue> {
    let parts = Array::new();
    for c in chunks {
        let arr = Uint8Array::from(c.as_slice());
        parts.push(&arr.into());
    }
    let blob = Blob::new_with_u8_array_sequence(&parts)
        .map_err(|_| EngineError::internal("failed to construct Blob"))?;
    Ok(blob.into())
}

pub fn get_global_string(name: &str) -> Option<String> {
    let g: Object = js_sys::global().dyn_into().ok()?;
    Reflect::get(&g, &JsValue::from_str(name))
        .ok()
        .and_then(|v| v.as_string())
}
