/* Rust WASM Multi-Cloud Storage Engine Worker (WebDAV / S3 / SFTP / Google Drive / OneDrive / Alist) */
importScripts("cloud_wasm.js");

const pending = [];
let ready = false;

self.onmessage = (event) => {
  if (ready) wasm_bindgen.dispatch_message(event.data);
  else pending.push(event.data);
};

(async () => {
  const response = await fetch("cloud_wasm_bg.wasm");
  if (!response.ok) throw new Error("Cannot load Cloud Drive WASM (" + response.status + ")");
  await wasm_bindgen({ module_or_path: await response.arrayBuffer() });
  ready = true;
  wasm_bindgen.init_engine();
  for (const item of pending.splice(0)) wasm_bindgen.dispatch_message(item);
})().catch((err) => {
  console.error("Cloud Drive WASM init failed:", err);
  postMessage({ type: "fatal", reason: "云盘引擎加载失败：" + (err && err.message ? err.message : err) });
});
