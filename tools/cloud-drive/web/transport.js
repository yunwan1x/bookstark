/* BookStark Cloud Drive — 3-Channel TCP Transport (Direct / SOCKS5 / SSH direct-tcpip) */
(function () {
  "use strict";

  const SSH_TRUST_KEY = "bookstark.cloudDrive.sshTrust.v1";

  const SOCKS5_ERRORS = {
    0x01: "SOCKS5 代理服务器内部错误",
    0x02: "SOCKS5 代理规则拒绝访问",
    0x03: "目标网络不可达",
    0x04: "目标主机不可达",
    0x05: "目标端口连接被拒绝",
    0x06: "连接超时",
    0x07: "代理不支持 CONNECT 命令",
    0x08: "代理不支持该目标地址类型",
  };

  function toUint8Array(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (typeof data === "string") return new TextEncoder().encode(data);
    throw new TypeError("Expected binary data");
  }

  function toExactArrayBuffer(data) {
    if (data instanceof ArrayBuffer) return data;
    const u8 = toUint8Array(data);
    if (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength) return u8.buffer;
    return u8.slice().buffer;
  }

  function loadTrustMap() {
    try {
      const raw = localStorage.getItem(SSH_TRUST_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveTrustEntry(hostPort, entry) {
    try {
      const map = loadTrustMap();
      map[hostPort] = entry;
      localStorage.setItem(SSH_TRUST_KEY, JSON.stringify(map));
    } catch (_) {}
  }

  class VirtualSocket extends EventTarget {
    constructor(sendFn, closeFn) {
      super();
      this.readyState = 1;
      this.binaryType = "arraybuffer";
      this._sendFn = sendFn;
      this._closeFn = closeFn;
      this._chain = Promise.resolve();
      this._rxQueue = [];
      this._draining = false;
      this._onmessage = null;
      this._onerror = null;
      this._onclose = null;
      this._pendingError = false;
      this._pendingClose = null;
      this._closedEmitted = false;
    }

    get onmessage() { return this._onmessage; }
    set onmessage(fn) {
      this._onmessage = typeof fn === "function" ? fn : null;
      if (this._onmessage && (this._rxQueue.length || this._pendingClose || this._pendingError)) {
        this._scheduleDrain();
      }
    }
    get onerror() { return this._onerror; }
    set onerror(fn) {
      this._onerror = typeof fn === "function" ? fn : null;
      if (this._onerror && this._pendingError) this._scheduleDrain();
    }
    get onclose() { return this._onclose; }
    set onclose(fn) {
      this._onclose = typeof fn === "function" ? fn : null;
      if (this._onclose && this._pendingClose && !this._closedEmitted) this._scheduleDrain();
    }

    _scheduleDrain() {
      if (this._draining) return;
      this._draining = true;
      queueMicrotask(() => {
        this._draining = false;
        while (this._onmessage && this._rxQueue.length > 0) {
          const buf = this._rxQueue.shift();
          const ev = new MessageEvent("message", { data: buf });
          this.dispatchEvent(ev);
          if (this._onmessage) this._onmessage(ev);
        }
        if (this._rxQueue.length === 0) {
          if (this._pendingError) {
            this._pendingError = false;
            const ev = new Event("error");
            this.dispatchEvent(ev);
            if (this._onerror) this._onerror(ev);
          }
          if (this._pendingClose && !this._closedEmitted) {
            this._closedEmitted = true;
            const info = this._pendingClose;
            const ev = new CloseEvent("close", { code: info.code, reason: info.reason, wasClean: info.code === 1000 });
            this.dispatchEvent(ev);
            if (this._onclose) this._onclose(ev);
          }
        }
      });
    }

    _pushData(data) {
      if (this.readyState >= 2) return;
      const buf = toExactArrayBuffer(data);
      if (!buf.byteLength) return;
      if (this._onmessage && !this._draining && this._rxQueue.length === 0) {
        const ev = new MessageEvent("message", { data: buf });
        this.dispatchEvent(ev);
        if (this._onmessage) this._onmessage(ev);
      } else {
        this._rxQueue.push(buf);
        if (this._onmessage) this._scheduleDrain();
      }
    }

    _finish(code, reason, isError) {
      if (this.readyState === 3) return;
      this.readyState = 3;
      if (isError) this._pendingError = true;
      this._pendingClose = { code: code || 1000, reason: reason || "" };
      if (this._onmessage || this._onclose || this._onerror || this._rxQueue.length === 0) {
        this._scheduleDrain();
      }
    }

    send(data) {
      const task = this._chain.then(async () => {
        if (this.readyState !== 1) throw new Error("socket_closed");
        const bytes = toUint8Array(data);
        if (!bytes.byteLength) return;
        await this._sendFn(bytes);
      });
      this._chain = task.catch(() => {});
      return task;
    }

    close() {
      if (this.readyState >= 2) return;
      this.readyState = 2;
      try { this._closeFn(); } catch (_) {}
      this._finish(1000, "", false);
    }
  }

  function parseIpv4(host) {
    const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
    if (!m) return null;
    const out = new Uint8Array(4);
    for (let i = 0; i < 4; i++) {
      const n = Number(m[i + 1]);
      if (n < 0 || n > 255) return null;
      out[i] = n;
    }
    return out;
  }

  function buildSocks5ConnectPacket(targetHost, targetPort) {
    const cleanHost = String(targetHost || "").trim();
    const ipv4 = parseIpv4(cleanHost);
    let atyp, addrBytes;
    if (ipv4) {
      atyp = 0x01;
      addrBytes = ipv4;
    } else {
      atyp = 0x03;
      const dom = new TextEncoder().encode(cleanHost);
      addrBytes = new Uint8Array(1 + dom.length);
      addrBytes[0] = dom.length;
      addrBytes.set(dom, 1);
    }
    const pkt = new Uint8Array(4 + addrBytes.length + 2);
    pkt[0] = 0x05;
    pkt[1] = 0x01;
    pkt[2] = 0x00;
    pkt[3] = atyp;
    pkt.set(addrBytes, 4);
    pkt[4 + addrBytes.length] = (targetPort >> 8) & 0xff;
    pkt[5 + addrBytes.length] = targetPort & 0xff;
    return pkt;
  }

  function createHandshakeReader(rawSock) {
    const chunks = [];
    let totalLen = 0;
    let closedErr = null;
    let waiter = null;

    const notify = () => {
      if (!waiter) return;
      if (totalLen >= waiter.need) {
        const w = waiter;
        waiter = null;
        clearTimeout(w.timer);
        w.resolve(consume(w.need));
      } else if (closedErr) {
        const w = waiter;
        waiter = null;
        clearTimeout(w.timer);
        w.reject(closedErr);
      }
    };

    const consume = (n) => {
      const out = new Uint8Array(n);
      let off = 0;
      while (off < n) {
        const head = chunks[0];
        const take = Math.min(head.byteLength, n - off);
        out.set(head.subarray(0, take), off);
        off += take;
        totalLen -= take;
        if (take === head.byteLength) chunks.shift();
        else chunks[0] = head.subarray(take);
      }
      return out;
    };

    rawSock.binaryType = "arraybuffer";
    rawSock.onmessage = (ev) => {
      const u8 = toUint8Array(ev.data);
      if (u8.byteLength) {
        chunks.push(u8);
        totalLen += u8.byteLength;
        notify();
      }
    };
    rawSock.onerror = () => { closedErr = new Error("SOCKS5 代理通信错误"); notify(); };
    rawSock.onclose = () => { if (!closedErr) closedErr = new Error("SOCKS5 代理提前断开"); notify(); };

    return {
      readExact(n, timeoutMs = 15000) {
        if (n === 0) return Promise.resolve(new Uint8Array(0));
        if (totalLen >= n) return Promise.resolve(consume(n));
        if (closedErr) return Promise.reject(closedErr);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => { waiter = null; reject(new Error("SOCKS5 握手超时")); }, timeoutMs);
          waiter = { need: n, resolve, reject, timer };
        });
      },
      drainRemaining() { return totalLen === 0 ? null : consume(totalLen); },
    };
  }

  async function dialSocks5(cfg, targetHost, targetPort) {
    const proxyHost = String(cfg.proxyHost || "").trim();
    const proxyPort = Number(cfg.proxyPort) || 1080;
    const proxyUser = String(cfg.proxyUser || "");
    const proxyPass = String(cfg.proxyPassword || "");
    const raw = await window.BookStark.sockets.connect(proxyHost, proxyPort);
    const reader = createHandshakeReader(raw);
    try {
      const hasAuth = Boolean(proxyUser || proxyPass);
      await raw.send(hasAuth ? new Uint8Array([0x05, 0x02, 0x00, 0x02]) : new Uint8Array([0x05, 0x01, 0x00]));
      const methodResp = await reader.readExact(2);
      if (methodResp[0] !== 0x05) throw new Error("目标代理不是 SOCKS5 服务");
      if (methodResp[1] === 0xff) throw new Error("SOCKS5 代理拒绝认证方式");
      if (methodResp[1] === 0x02) {
        const ub = new TextEncoder().encode(proxyUser);
        const pb = new TextEncoder().encode(proxyPass);
        const pkt = new Uint8Array(3 + ub.length + pb.length);
        pkt[0] = 0x01;
        pkt[1] = ub.length;
        pkt.set(ub, 2);
        pkt[2 + ub.length] = pb.length;
        pkt.set(pb, 3 + ub.length);
        await raw.send(pkt);
        const ar = await reader.readExact(2);
        if (ar[1] !== 0x00) throw new Error("SOCKS5 用户名或密码认证失败");
      }
      await raw.send(buildSocks5ConnectPacket(targetHost, targetPort));
      const hdr = await reader.readExact(4);
      if (hdr[0] !== 0x05 || hdr[1] !== 0x00) {
        throw new Error(SOCKS5_ERRORS[hdr[1]] || "SOCKS5 连接失败");
      }
      const atyp = hdr[3];
      if (atyp === 0x01) await reader.readExact(6);
      else if (atyp === 0x03) {
        const l = await reader.readExact(1);
        await reader.readExact(l[0] + 2);
      } else if (atyp === 0x04) await reader.readExact(18);

      const leftover = reader.drainRemaining();
      const vsock = new VirtualSocket(
        (bytes) => raw.send(bytes),
        () => { try { raw.close(); } catch (_) {} }
      );
      if (leftover && leftover.byteLength) vsock._pushData(leftover);
      raw.onmessage = (ev) => vsock._pushData(ev.data);
      raw.onerror = () => vsock._finish(1006, "SOCKS5 连接错误", true);
      raw.onclose = (ev) => vsock._finish((ev && ev.code) || 1000, (ev && ev.reason) || "", false);
      return vsock;
    } catch (err) {
      try { raw.close(); } catch (_) {}
      throw err;
    }
  }

  let tunnelSeq = 0;
  const activeTunnels = new Map();

  function handleTunnelWorkerMsg(msg, worker, onHostKey) {
    const t = activeTunnels.get(msg.id);
    if (!t) return false;
    t.onWorkerMessage(msg, worker, onHostKey);
    return true;
  }

  async function dialSshJump(worker, cfg, targetHost, targetPort, onHostKey) {
    const sshHost = String(cfg.sshHost || "").trim();
    const sshPort = Number(cfg.sshPort) || 22;
    const raw = await window.BookStark.sockets.connect(sshHost, sshPort);
    const id = "ctun_" + Date.now().toString(36) + "_" + (++tunnelSeq);

    return new Promise((resolve, reject) => {
      let settled = false;
      let vsock = null;
      const ackQueue = [];

      const cleanup = (reason, isErr) => {
        activeTunnels.delete(id);
        while (ackQueue.length) ackQueue.shift().reject(new Error(reason || "SSH 隧道已关闭"));
        try { raw.close(); } catch (_) {}
        if (!settled) {
          settled = true;
          reject(new Error(reason || "SSH 跳板连接失败"));
        } else if (vsock) {
          vsock._finish(isErr ? 1006 : 1000, reason || "", !!isErr);
        }
      };

      vsock = new VirtualSocket(
        (bytes) =>
          new Promise((resSend, rejSend) => {
            const sendAll = async () => {
              for (let off = 0; off < bytes.byteLength; off += 32768) {
                const slice = bytes.slice(off, off + 32768);
                await new Promise((rA, jA) => {
                  if (!activeTunnels.has(id)) return jA(new Error("SSH 隧道已关闭"));
                  ackQueue.push({ resolve: rA, reject: jA });
                  worker.postMessage({ type: "input", id, data: slice });
                });
              }
            };
            sendAll().then(resSend, rejSend);
          }),
        () => {
          if (activeTunnels.has(id)) worker.postMessage({ type: "close", id });
          try { raw.close(); } catch (_) {}
        }
      );

      activeTunnels.set(id, {
        async onWorkerMessage(msg) {
          if (msg.type === "transport-write") {
            raw.send(toUint8Array(msg.data)).then(
              () => activeTunnels.has(id) && worker.postMessage({ type: "write-ack", id, ok: true }),
              () => activeTunnels.has(id) && worker.postMessage({ type: "write-ack", id, ok: false })
            );
          } else if (msg.type === "host-key") {
            const keyId = msg.host + ":" + msg.port;
            const saved = loadTrustMap()[keyId];
            if (saved && saved.fingerprint === msg.fingerprint && saved.key === msg.key) {
              worker.postMessage({ type: "trust", id, accept: true });
              return;
            }
            let dec = { trusted: false, save: false };
            if (typeof onHostKey === "function") {
              dec = await onHostKey({
                ...msg,
                changed: Boolean(saved && saved.fingerprint !== msg.fingerprint),
                previousFingerprint: saved ? saved.fingerprint : "",
              });
            }
            if (dec && dec.trusted && dec.save) {
              saveTrustEntry(keyId, {
                algorithm: msg.algorithm,
                fingerprint: msg.fingerprint,
                key: msg.key,
              });
            }
            if (activeTunnels.has(id)) {
              worker.postMessage({ type: "trust", id, accept: Boolean(dec && dec.trusted) });
            }
          } else if (msg.type === "tunnel-connected") {
            if (!settled) {
              settled = true;
              resolve(vsock);
            }
          } else if (msg.type === "tunnel-output") {
            if (msg.data) vsock._pushData(msg.data);
          } else if (msg.type === "input-ack") {
            const w = ackQueue.shift();
            if (w) w.resolve();
          } else if (msg.type === "closed") {
            cleanup(msg.reason || "SSH 隧道已关闭", !settled);
          }
        },
      });

      raw.binaryType = "arraybuffer";
      raw.onmessage = (ev) => {
        if (!activeTunnels.has(id)) return;
        worker.postMessage({ type: "data", id, data: new Uint8Array(toExactArrayBuffer(ev.data)) });
      };
      raw.onerror = () => cleanup("SSH 跳板连接错误", true);
      raw.onclose = () => cleanup("SSH 跳板连接关闭", !settled);

      worker.postMessage({
        type: "tunnel-connect",
        id,
        host: sshHost,
        port: sshPort,
        user: String(cfg.sshUser || ""),
        auth: cfg.sshAuth === "key" ? "key" : "password",
        password: String(cfg.sshPassword || ""),
        key: String(cfg.sshKey || ""),
        passphrase: String(cfg.sshPassphrase || ""),
        targetHost,
        targetPort: Number(targetPort),
      });
    });
  }

  window.CloudTransport = {
    SSH_TRUST_KEY,
    loadTrustMap,
    saveTrustEntry,
    handleTunnelWorkerMsg,
    async dial(worker, proxyCfg, targetHost, targetPort, onHostKey) {
      const ptype = proxyCfg && (proxyCfg.proxyType === "socks5" || proxyCfg.proxyType === "ssh")
        ? proxyCfg.proxyType
        : "direct";
      if (ptype === "socks5") {
        return dialSocks5(proxyCfg, targetHost, Number(targetPort));
      }
      if (ptype === "ssh") {
        return dialSshJump(worker, proxyCfg, targetHost, Number(targetPort), onHostKey);
      }
      return window.BookStark.sockets.connect(targetHost, Number(targetPort));
    },
  };
})();
