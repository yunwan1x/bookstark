/* Rust SSH (russh) direct-tcpip tunnel worker for BookStark Remote Desktop */
importScripts("ssh_wasm.js");

const pending = [];
let ready = false;

self.onmessage = (event) => {
  if (ready) wasm_bindgen.dispatch_message(event.data);
  else pending.push(event.data);
};

(async () => {
  const response = await fetch("ssh_wasm_bg.wasm");
  if (!response.ok) throw new Error("Cannot load SSH WASM module (" + response.status + ")");
  await wasm_bindgen({ module_or_path: await response.arrayBuffer() });
  ready = true;
  wasm_bindgen.init_engine();
  for (const item of pending.splice(0)) wasm_bindgen.dispatch_message(item);
})().catch((err) => {
  console.error("SSH Tunnel WASM init failed:", err);
  postMessage({ type: "fatal", reason: "SSH 跳板模块加载失败：" + (err && err.message ? err.message : err) });
});
