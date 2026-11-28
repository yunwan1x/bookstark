/* BookStark Remote Desktop — Unified 3-Channel TCP Transport (Direct / SOCKS5 / SSH direct-tcpip) */
(function () {
  "use strict";

  const SSH_TRUST_KEY = "bookstark.remoteDesktop.sshTrust.v1";

  const SOCKS5_ERRORS = {
    0x01: "SOCKS5 代理服务器内部错误",
    0x02: "SOCKS5 代理规则拒绝访问该目标",
    0x03: "目标网络不可达",
    0x04: "目标主机不可达",
    0x05: "目标端口连接被拒绝",
    0x06: "连接 TTL 超时",
    0x07: "代理不支持 CONNECT 命令",
    0x08: "代理不支持该目标地址类型",
  };

  function toUint8Array(data) {
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) {
      return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    }
    if (typeof data === "string") {
      return new TextEncoder().encode(data);
    }
    throw new TypeError("Expected string, ArrayBuffer, or TypedArray");
  }

  function toExactArrayBuffer(data) {
    if (data instanceof ArrayBuffer) return data;
    const u8 = toUint8Array(data);
    if (u8.byteOffset === 0 && u8.byteLength === u8.buffer.byteLength) {
      return u8.buffer;
    }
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

  // =========================================================================
  // VirtualToolSocket — 100% compatible with BookStark ToolSocket
  // Buffers early incoming bytes until consumer assigns .onmessage,
  // ensuring zero dropped handshake bytes (e.g. VNC RFB banner).
  // =========================================================================
  class VirtualToolSocket extends EventTarget {
    constructor(sendFn, closeFn) {
      super();
      this.readyState = 1; // OPEN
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
      this.closed = new Promise((resolve) => {
        this._resolveClosed = resolve;
      });
    }

    get onmessage() {
      return this._onmessage;
    }
    set onmessage(fn) {
      this._onmessage = typeof fn === "function" ? fn : null;
      if (this._onmessage && (this._rxQueue.length > 0 || this._pendingClose || this._pendingError)) {
        this._scheduleDrain();
      }
    }

    get onerror() {
      return this._onerror;
    }
    set onerror(fn) {
      this._onerror = typeof fn === "function" ? fn : null;
      if (this._onerror && this._pendingError) {
        this._scheduleDrain();
      }
    }

    get onclose() {
      return this._onclose;
    }
    set onclose(fn) {
      this._onclose = typeof fn === "function" ? fn : null;
      if (this._onclose && this._pendingClose && !this._closedEmitted) {
        this._scheduleDrain();
      }
    }

    _scheduleDrain() {
      if (this._draining) return;
      this._draining = true;
      queueMicrotask(() => {
        this._draining = false;
        while (this._onmessage && this._rxQueue.length > 0) {
          const buf = this._rxQueue.shift();
          const ev = new MessageEvent("message", {
            data: this.binaryType === "blob" ? new Blob([buf]) : buf,
          });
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
            const ev = new CloseEvent("close", {
              code: info.code,
              reason: info.reason,
              wasClean: info.code === 1000,
            });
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
        const ev = new MessageEvent("message", {
          data: this.binaryType === "blob" ? new Blob([buf]) : buf,
        });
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
      this._resolveClosed({ code: code || 1000, reason: reason || "" });
      if (isError) this._pendingError = true;
      this._pendingClose = { code: code || 1000, reason: reason || "" };
      if (this._onmessage || this._onclose || this._onerror || this._rxQueue.length === 0) {
        this._scheduleDrain();
      }
    }

    send(data) {
      const task = this._chain.then(async () => {
        if (this.readyState !== 1) {
          throw Object.assign(new Error("socket_closed"), { code: "socket_closed" });
        }
        const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : toUint8Array(data);
        if (!bytes.byteLength) return;
        await this._sendFn(bytes);
      });
      this._chain = task.catch(() => {});
      return task;
    }

    close() {
      if (this.readyState >= 2) return;
      this.readyState = 2;
      try {
        this._closeFn();
      } catch (_) {}
      this._finish(1000, "", false);
    }
  }

  // =========================================================================
  // SOCKS5 Handshake (RFC 1928 + RFC 1929 Username/Password Auth)
  // =========================================================================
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

  function parseIpv6(rawHost) {
    const host = rawHost.replace(/^\[|\]$/g, "");
    if (!host.includes(":")) return null;
    const parts = host.split("::");
    if (parts.length > 2) return null;
    const left = parts[0] ? parts[0].split(":") : [];
    const right = parts.length === 2 && parts[1] ? parts[1].split(":") : [];
    if (parts.length === 1 && left.length !== 8) return null;
    const missing = 8 - (left.length + right.length);
    if (missing < 0) return null;
    const groups = [...left, ...Array(missing).fill("0"), ...right];
    if (groups.length !== 8) return null;
    const out = new Uint8Array(16);
    for (let i = 0; i < 8; i++) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(groups[i])) return null;
      const val = parseInt(groups[i], 16);
      out[i * 2] = (val >> 8) & 0xff;
      out[i * 2 + 1] = val & 0xff;
    }
    return out;
  }

  function buildSocks5ConnectPacket(targetHost, targetPort) {
    const cleanHost = String(targetHost || "").trim();
    const ipv4 = parseIpv4(cleanHost);
    const ipv6 = ipv4 ? null : parseIpv6(cleanHost);
    let addrBytes;
    let atyp;
    if (ipv4) {
      atyp = 0x01;
      addrBytes = ipv4;
    } else if (ipv6) {
      atyp = 0x04;
      addrBytes = ipv6;
    } else {
      atyp = 0x03;
      const dom = new TextEncoder().encode(cleanHost);
      if (!dom.length || dom.length > 255) {
        throw new Error("目标主机名长度无效");
      }
      addrBytes = new Uint8Array(1 + dom.length);
      addrBytes[0] = dom.length;
      addrBytes.set(dom, 1);
    }
    const pkt = new Uint8Array(4 + addrBytes.length + 2);
    pkt[0] = 0x05; // VER
    pkt[1] = 0x01; // CMD = CONNECT
    pkt[2] = 0x00; // RSV
    pkt[3] = atyp;
    pkt.set(addrBytes, 4);
    pkt[4 + addrBytes.length] = (targetPort >> 8) & 0xff;
    pkt[5 + addrBytes.length] = targetPort & 0xff;
    return pkt;
  }

  function createHandshakeReader(rawSock) {
    let chunks = [];
    let totalLen = 0;
    let closedErr = null;
    let waiter = null;

    function notify() {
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
    }

    function consume(n) {
      const out = new Uint8Array(n);
      let off = 0;
      while (off < n) {
        const head = chunks[0];
        const take = Math.min(head.byteLength, n - off);
        out.set(head.subarray(0, take), off);
        off += take;
        totalLen -= take;
        if (take === head.byteLength) {
          chunks.shift();
        } else {
          chunks[0] = head.subarray(take);
        }
      }
      return out;
    }

    rawSock.binaryType = "arraybuffer";
    rawSock.onmessage = (ev) => {
      const u8 = toUint8Array(ev.data);
      if (u8.byteLength) {
        chunks.push(u8);
        totalLen += u8.byteLength;
        notify();
      }
    };
    rawSock.onerror = () => {
      closedErr = new Error("SOCKS5 代理 TCP 通信错误");
      notify();
    };
    rawSock.onclose = (ev) => {
      if (!closedErr) {
        closedErr = new Error("SOCKS5 代理连接提前断开" + (ev && ev.reason ? "（" + ev.reason + "）" : ""));
      }
      notify();
    };

    return {
      readExact(n, timeoutMs = 15000) {
        if (n === 0) return Promise.resolve(new Uint8Array(0));
        if (totalLen >= n) return Promise.resolve(consume(n));
        if (closedErr) return Promise.reject(closedErr);
        return new Promise((resolve, reject) => {
          const timer = setTimeout(() => {
            waiter = null;
            reject(new Error("SOCKS5 代理握手超时"));
          }, timeoutMs);
          waiter = { need: n, resolve, reject, timer };
        });
      },
      drainRemaining() {
        if (totalLen === 0) return null;
        return consume(totalLen);
      },
    };
  }

  async function connectViaSocks5(cfg, targetHost, targetPort, onStatus) {
    const proxyHost = String(cfg.proxyHost || "").trim();
    const proxyPort = Number(cfg.proxyPort) || 1080;
    const proxyUser = String(cfg.proxyUser || "");
    const proxyPass = String(cfg.proxyPassword || "");
    if (!proxyHost || proxyPort < 1 || proxyPort > 65535) {
      throw new Error("请填写有效的 SOCKS5 代理地址和端口");
    }

    onStatus("正在连接 SOCKS5 代理 " + proxyHost + ":" + proxyPort + "…");
    const raw = await window.BookStark.sockets.connect(proxyHost, proxyPort);
    const reader = createHandshakeReader(raw);

    try {
      // 1. Greeting
      const hasAuth = Boolean(proxyUser || proxyPass);
      const greeting = hasAuth
        ? new Uint8Array([0x05, 0x02, 0x00, 0x02])
        : new Uint8Array([0x05, 0x01, 0x00]);
      await raw.send(greeting);

      const methodResp = await reader.readExact(2);
      if (methodResp[0] !== 0x05) {
        throw new Error("目标代理不是有效的 SOCKS5 服务（版本 " + methodResp[0] + "）");
      }
      const chosen = methodResp[1];
      if (chosen === 0xff) {
        throw new Error(
          hasAuth
            ? "SOCKS5 代理拒绝当前认证方式"
            : "SOCKS5 代理需要用户名/密码认证，请在连接配置中填写"
        );
      }

      // 2. Optional RFC 1929 Username/Password Sub-negotiation
      if (chosen === 0x02) {
        const uBytes = new TextEncoder().encode(proxyUser);
        const pBytes = new TextEncoder().encode(proxyPass);
        if (uBytes.length > 255 || pBytes.length > 255) {
          throw new Error("SOCKS5 用户名或密码超过 255 字节限制");
        }
        const authPkt = new Uint8Array(3 + uBytes.length + pBytes.length);
        authPkt[0] = 0x01;
        authPkt[1] = uBytes.length;
        authPkt.set(uBytes, 2);
        authPkt[2 + uBytes.length] = pBytes.length;
        authPkt.set(pBytes, 3 + uBytes.length);
        await raw.send(authPkt);

        const authResp = await reader.readExact(2);
        if (authResp[1] !== 0x00) {
          throw new Error("SOCKS5 代理用户名或密码认证失败");
        }
      } else if (chosen !== 0x00) {
        throw new Error("SOCKS5 代理选择了不支持的认证方式 (" + chosen + ")");
      }

      // 3. CONNECT request
      onStatus("正在通过 SOCKS5 代理连接 " + targetHost + ":" + targetPort + "…");
      await raw.send(buildSocks5ConnectPacket(targetHost, targetPort));

      const hdr = await reader.readExact(4);
      if (hdr[0] !== 0x05) {
        throw new Error("SOCKS5 代理响应格式错误");
      }
      if (hdr[1] !== 0x00) {
        throw new Error(SOCKS5_ERRORS[hdr[1]] || "SOCKS5 连接目标失败 (REP=" + hdr[1] + ")");
      }

      // Consume BND.ADDR + BND.PORT
      const atyp = hdr[3];
      if (atyp === 0x01) {
        await reader.readExact(4 + 2);
      } else if (atyp === 0x03) {
        const lenBuf = await reader.readExact(1);
        await reader.readExact(lenBuf[0] + 2);
      } else if (atyp === 0x04) {
        await reader.readExact(16 + 2);
      } else {
        throw new Error("SOCKS5 代理返回未知地址类型 (" + atyp + ")");
      }

      // 4. Hand off raw socket to VirtualToolSocket without losing buffered bytes
      const leftover = reader.drainRemaining();
      const vsock = new VirtualToolSocket(
        (bytes) => raw.send(bytes),
        () => {
          try { raw.close(); } catch (_) {}
        }
      );

      if (leftover && leftover.byteLength > 0) {
        vsock._pushData(leftover);
      }

      raw.onmessage = (ev) => {
        vsock._pushData(ev.data);
      };
      raw.onerror = () => {
        vsock._finish(1006, "SOCKS5 代理连接错误", true);
      };
      raw.onclose = (ev) => {
        vsock._finish((ev && ev.code) || 1000, (ev && ev.reason) || "SOCKS5 代理连接已关闭", false);
      };

      return vsock;
    } catch (err) {
      try { raw.close(); } catch (_) {}
      throw err;
    }
  }

  // =========================================================================
  // SSH Jump Tunnel (Rust russh WASM direct-tcpip)
  // =========================================================================
  let sshWorker = null;
  let tunnelSeq = 0;
  const activeTunnels = new Map();

  function ensureSshWorker() {
    if (sshWorker) return sshWorker;
    sshWorker = new Worker("ssh-tunnel-worker.js");
    sshWorker.onmessage = (ev) => {
      const msg = ev.data;
      if (!msg) return;
      if (msg.type === "ready") return;
      if (msg.type === "fatal") {
        const reason = msg.reason || "SSH 跳板引擎异常";
        for (const t of Array.from(activeTunnels.values())) {
          t.fail(reason);
        }
        sshWorker = null;
        return;
      }
      const tunnel = activeTunnels.get(msg.id);
      if (tunnel) tunnel.onWorkerMessage(msg);
    };
    sshWorker.onerror = (err) => {
      const reason = "SSH 跳板 Worker 异常：" + ((err && err.message) || "unknown");
      for (const t of Array.from(activeTunnels.values())) {
        t.fail(reason);
      }
      sshWorker = null;
    };
    return sshWorker;
  }

  async function connectViaSsh(cfg, targetHost, targetPort, onStatus, onHostKey) {
    const sshHost = String(cfg.sshHost || "").trim();
    const sshPort = Number(cfg.sshPort) || 22;
    const sshUser = String(cfg.sshUser || "").trim();
    const sshAuth = cfg.sshAuth === "key" ? "key" : "password";
    const sshPassword = String(cfg.sshPassword || "");
    const sshKey = String(cfg.sshKey || "");
    const sshPassphrase = String(cfg.sshPassphrase || "");

    if (!sshHost || sshPort < 1 || sshPort > 65535) {
      throw new Error("请填写有效的 SSH 跳板机地址和端口");
    }
    if (!sshUser) {
      throw new Error("请填写 SSH 跳板机用户名");
    }
    if (sshAuth === "key" && !sshKey.trim()) {
      throw new Error("请提供 SSH 跳板机私钥");
    }

    onStatus("正在连接 SSH 跳板机 " + sshHost + ":" + sshPort + "…");
    const raw = await window.BookStark.sockets.connect(sshHost, sshPort);
    const worker = ensureSshWorker();
    const id = "tun_" + Date.now().toString(36) + "_" + (++tunnelSeq);

    return new Promise((resolve, reject) => {
      let settled = false;
      let vsock = null;
      const inputAckQueue = [];

      const rejectAllAcks = (reason) => {
        while (inputAckQueue.length) {
          const w = inputAckQueue.shift();
          w.reject(new Error(reason || "SSH 隧道已关闭"));
        }
      };

      const cleanup = (reason, isError) => {
        activeTunnels.delete(id);
        rejectAllAcks(reason);
        try { raw.close(); } catch (_) {}
        if (!settled) {
          settled = true;
          reject(new Error(reason || "SSH 跳板隧道建立失败"));
        } else if (vsock) {
          vsock._finish(isError ? 1006 : 1000, reason || "SSH 隧道已关闭", !!isError);
        }
      };

      vsock = new VirtualToolSocket(
        (bytes) => {
          return new Promise((resSend, rejSend) => {
            if (!activeTunnels.has(id)) {
              rejSend(new Error("SSH 隧道已关闭"));
              return;
            }
            const sendChunks = async () => {
              for (let off = 0; off < bytes.byteLength; off += 32768) {
                const slice = bytes.slice(off, off + 32768);
                await new Promise((rAck, jAck) => {
                  if (!activeTunnels.has(id)) {
                    jAck(new Error("SSH 隧道已关闭"));
                    return;
                  }
                  inputAckQueue.push({ resolve: rAck, reject: jAck });
                  worker.postMessage({ type: "input", id, data: slice });
                });
              }
            };
            sendChunks().then(resSend, rejSend);
          });
        },
        () => {
          if (activeTunnels.has(id)) {
            worker.postMessage({ type: "close", id });
          }
          try { raw.close(); } catch (_) {}
        }
      );

      const tunnelCtrl = {
        fail(reason) {
          cleanup(reason, true);
        },
        async onWorkerMessage(msg) {
          switch (msg.type) {
            case "transport-write": {
              const bytes = toUint8Array(msg.data);
              raw.send(bytes).then(
                () => {
                  if (activeTunnels.has(id)) {
                    worker.postMessage({ type: "write-ack", id, ok: true });
                  }
                },
                () => {
                  if (activeTunnels.has(id)) {
                    worker.postMessage({ type: "write-ack", id, ok: false });
                  }
                }
              );
              break;
            }
            case "host-key": {
              const keyId = msg.host + ":" + msg.port;
              const saved = loadTrustMap()[keyId];
              if (saved && saved.fingerprint === msg.fingerprint && saved.key === msg.key) {
                worker.postMessage({ type: "trust", id, accept: true });
                onStatus("正在通过 SSH 跳板认证并打开转发隧道…");
                break;
              }
              const changed = Boolean(saved && (saved.fingerprint !== msg.fingerprint || saved.key !== msg.key));
              let decision = { trusted: false, save: false };
              if (typeof onHostKey === "function") {
                try {
                  decision = await onHostKey({
                    host: msg.host,
                    port: msg.port,
                    algorithm: msg.algorithm,
                    fingerprint: msg.fingerprint,
                    key: msg.key,
                    changed,
                    previousFingerprint: saved ? saved.fingerprint : "",
                  });
                } catch (_) {
                  decision = { trusted: false, save: false };
                }
              }
              if (decision && decision.trusted && decision.save) {
                saveTrustEntry(keyId, {
                  algorithm: msg.algorithm,
                  fingerprint: msg.fingerprint,
                  key: msg.key,
                  savedAt: Date.now(),
                });
              }
              if (activeTunnels.has(id)) {
                worker.postMessage({ type: "trust", id, accept: Boolean(decision && decision.trusted) });
                if (decision && decision.trusted) {
                  onStatus("正在通过 SSH 跳板认证并打开转发隧道…");
                }
              }
              break;
            }
            case "tunnel-connected": {
              if (!settled) {
                settled = true;
                resolve(vsock);
              }
              break;
            }
            case "tunnel-output": {
              if (msg.data) {
                vsock._pushData(msg.data);
              }
              break;
            }
            case "input-ack": {
              const w = inputAckQueue.shift();
              if (w) w.resolve();
              break;
            }
            case "closed": {
              cleanup(msg.reason || "SSH 跳板隧道已关闭", !settled);
              break;
            }
            default:
              break;
          }
        },
      };

      activeTunnels.set(id, tunnelCtrl);

      raw.binaryType = "arraybuffer";
      raw.onmessage = (ev) => {
        if (!activeTunnels.has(id)) return;
        const u8 = new Uint8Array(toExactArrayBuffer(ev.data));
        worker.postMessage({ type: "data", id, data: u8 });
      };
      raw.onerror = () => {
        if (activeTunnels.has(id)) {
          worker.postMessage({ type: "close", id });
        }
        cleanup("SSH 跳板 TCP 连接异常", true);
      };
      raw.onclose = (ev) => {
        if (activeTunnels.has(id)) {
          worker.postMessage({ type: "close", id });
        }
        cleanup((ev && ev.reason) || "SSH 跳板 TCP 连接已断开", !settled);
      };

      onStatus("正在进行 SSH 跳板握手与认证…");
      worker.postMessage({
        type: "tunnel-connect",
        id,
        host: sshHost,
        port: sshPort,
        user: sshUser,
        auth: sshAuth,
        password: sshPassword,
        key: sshKey,
        passphrase: sshPassphrase,
        targetHost,
        targetPort: Number(targetPort),
      });
    });
  }

  // =========================================================================
  // Public API
  // =========================================================================
  function normalizeProxyConfig(profile) {
    const type = profile && (profile.proxyType === "socks5" || profile.proxyType === "ssh")
      ? profile.proxyType
      : "direct";
    return {
      proxyType: type,
      proxyHost: (profile && profile.proxyHost) || "",
      proxyPort: Number(profile && profile.proxyPort) || 1080,
      proxyUser: (profile && profile.proxyUser) || "",
      sshHost: (profile && profile.sshHost) || "",
      sshPort: Number(profile && profile.sshPort) || 22,
      sshUser: (profile && profile.sshUser) || "",
      sshAuth: profile && profile.sshAuth === "key" ? "key" : "password",
    };
  }

  function describeChannel(profile) {
    const cfg = normalizeProxyConfig(profile);
    if (cfg.proxyType === "socks5") {
      return {
        type: "socks5",
        badge: "SOCKS5",
        label: "SOCKS5 " + cfg.proxyHost + ":" + cfg.proxyPort,
      };
    }
    if (cfg.proxyType === "ssh") {
      return {
        type: "ssh",
        badge: "SSH跳板",
        label: "SSH " + (cfg.sshUser ? cfg.sshUser + "@" : "") + cfg.sshHost + ":" + cfg.sshPort,
      };
    }
    return { type: "direct", badge: "", label: "直连" };
  }

  async function connect(profile, tunnelCreds, targetHost, targetPort, opts = {}) {
    const onStatus = typeof opts.onStatus === "function" ? opts.onStatus : () => {};
    const onHostKey = typeof opts.onHostKey === "function" ? opts.onHostKey : null;
    const cfg = normalizeProxyConfig(profile);
    const port = Number(targetPort);

    if (cfg.proxyType === "socks5") {
      return connectViaSocks5(
        {
          ...cfg,
          proxyPassword: (tunnelCreds && tunnelCreds.proxyPassword) || "",
        },
        targetHost,
        port,
        onStatus
      );
    }

    if (cfg.proxyType === "ssh") {
      return connectViaSsh(
        {
          ...cfg,
          sshPassword: (tunnelCreds && tunnelCreds.sshPassword) || "",
          sshKey: (tunnelCreds && tunnelCreds.sshKey) || "",
          sshPassphrase: (tunnelCreds && tunnelCreds.sshPassphrase) || "",
        },
        targetHost,
        port,
        onStatus,
        onHostKey
      );
    }

    onStatus("正在建立 BookStark TCP 直连隧道…");
    return window.BookStark.sockets.connect(targetHost, port);
  }

  window.RemoteDesktopTunnel = {
    SSH_TRUST_KEY,
    VirtualToolSocket,
    normalizeProxyConfig,
    describeChannel,
    connect,
  };
})();
