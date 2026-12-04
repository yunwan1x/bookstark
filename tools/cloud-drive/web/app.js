/* BookStark Cloud Drive — Serverless Multi-Cloud Aggregator Application */
(function () {
  "use strict";

  const SOURCES_KEY = "bookstark.cloudDrive.sources.v1";
  const VAULTS_KEY = "bookstark.cloudDrive.vaults.v1";
  const FAVS_KEY = "bookstark.cloudDrive.favs.v1";
  const PREVIEW_LIMIT = 4 * 1024 * 1024; // 4 MiB for instant preview

  const DRIVER_META = {
    webdav: { label: "WebDAV", badge: "WebDAV", cls: "drv-webdav" },
    s3: { label: "S3 / R2", badge: "S3", cls: "drv-s3" },
    sftp: { label: "SFTP", badge: "SFTP", cls: "drv-sftp" },
    gdrive: { label: "Google Drive", badge: "GDrive", cls: "drv-gdrive" },
    onedrive: { label: "OneDrive", badge: "OneDrive", cls: "drv-onedrive" },
    "115": { label: "115 网盘", badge: "115", cls: "drv-onedrive" },
    aliyun: { label: "阿里云盘", badge: "阿里云盘", cls: "drv-s3" },
    baidu: { label: "百度网盘", badge: "百度网盘", cls: "drv-webdav" },
    alist: { label: "Alist", badge: "Alist", cls: "drv-alist" },
  };

  const $ = (id) => document.getElementById(id);

  function uid() {
    return "cd_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatBytes(n) {
    const num = Number(n) || 0;
    if (num < 1024) return num + " B";
    if (num < 1024 * 1024) return (num / 1024).toFixed(1) + " KB";
    if (num < 1024 * 1024 * 1024) return (num / (1024 * 1024)).toFixed(1) + " MB";
    return (num / (1024 * 1024 * 1024)).toFixed(2) + " GB";
  }

  function formatTime(sec) {
    if (!sec) return "—";
    const d = new Date(sec * 1000);
    if (isNaN(d.getTime())) return "—";
    const pad = (x) => String(x).padStart(2, "0");
    return (
      d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()) +
      " " + pad(d.getHours()) + ":" + pad(d.getMinutes())
    );
  }

  function toast(msg, kind = "info") {
    const el = document.createElement("div");
    el.className = "toast " + (kind === "ok" ? "ok" : kind === "err" ? "err" : "");
    el.textContent = msg;
    $("toastRoot").appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity .25s";
      setTimeout(() => el.remove(), 260);
    }, 3200);
  }

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  async function secretSet(name, value) {
    if (window.BookStark && window.BookStark.secrets) {
      return window.BookStark.secrets.set(name, String(value));
    }
    sessionStorage.setItem("cd_sec_" + name, String(value));
  }

  async function secretGet(name) {
    if (window.BookStark && window.BookStark.secrets) {
      try {
        const v = await window.BookStark.secrets.get(name);
        return typeof v === "string" ? v : "";
      } catch (_) {
        return "";
      }
    }
    return sessionStorage.getItem("cd_sec_" + name) || "";
  }

  async function secretRemove(name) {
    if (window.BookStark && window.BookStark.secrets) {
      try { await window.BookStark.secrets.remove(name); } catch (_) {}
    }
    sessionStorage.removeItem("cd_sec_" + name);
  }

  function fileIconInfo(entry) {
    if (entry.isDir) return { cls: "ico-dir", fa: "fa-folder" };
    const m = (entry.mime || "").toLowerCase();
    const n = (entry.name || "").toLowerCase();
    if (m.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/.test(n)) return { cls: "ico-img", fa: "fa-image" };
    if (m.startsWith("video/") || /\.(mp4|webm|mkv|mov|m4v)$/.test(n)) return { cls: "ico-vid", fa: "fa-film" };
    if (m.startsWith("audio/") || /\.(mp3|wav|flac|ogg|m4a)$/.test(n)) return { cls: "ico-vid", fa: "fa-music" };
    if (m === "application/pdf" || /\.pdf$/.test(n)) return { cls: "ico-pdf", fa: "fa-file-pdf" };
    if (/\.(zip|gz|tgz|tar|7z|rar)$/.test(n)) return { cls: "ico-zip", fa: "fa-file-zipper" };
    if (m.startsWith("text/") || m === "application/json" || /\.(md|txt|json|ya?ml|toml|js|ts|rs|go|py|sh|html|css|xml|sql|log|env|ini|conf)$/.test(n)) {
      return { cls: "ico-code", fa: "fa-file-code" };
    }
    return { cls: "ico-file", fa: "fa-file" };
  }

  function isTextPreviewable(entry) {
    const m = (entry.mime || "").toLowerCase();
    const n = (entry.name || "").toLowerCase();
    return (
      m.startsWith("text/") ||
      m === "application/json" ||
      m === "application/xml" ||
      /\.(md|markdown|txt|json|ya?ml|toml|js|mjs|ts|tsx|jsx|rs|go|py|sh|bash|html|css|xml|sql|log|env|ini|conf|cfg)$/.test(n)
    );
  }

  function joinPath(dir, name) {
    const d = (dir || "/").replace(/\/+$/, "") || "/";
    const n = String(name || "").replace(/^\/+/, "");
    return d === "/" ? "/" + n : d + "/" + n;
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  // =========================================================================
  // Cloud Drive Application Controller
  // =========================================================================
  class CloudDriveApp {
    constructor() {
      this.sources = loadJson(SOURCES_KEY, []);
      this.vaults = loadJson(VAULTS_KEY, []);
      this.favs = loadJson(FAVS_KEY, []);
      this.unlockedVaults = new Set();
      this.vaultRawCipherView = false;
      this.vaultUnlockTarget = null;
      this.vaultUnlockMode = "pw"; // "pw" | "qa"
      this.vaultCreateMode = "create"; // "create" | "attach"
      this.lastActivityAt = Date.now();
      this.viewMode = "list"; // "list" | "grid"
      this.dualPane = false;
      this.paneA = { sourceId: null, path: "/", entries: [], loading: false, query: "", selected: null };
      this.paneB = { sourceId: null, path: "/", entries: [], loading: false };
      this.mountedSignatures = new Map();
      this.cloudAccessExpiry = new Map();
      this.expiredSources = new Set();
      this.sourceRuntimeProxy = new Map(); // sourceId -> resolved proxyCfg with secrets
      this.queue = []; // { id, label, pct, status, speedText, error }
      this.previewBlobUrl = null;
      this.previewEntry = null;
      this.copyPending = null;
      this.hostKeyResolve = null;

      // Worker + dial state
      this.worker = null;
      this.reqSeq = 0;
      this.pendingReqs = new Map();
      this.dials = new Map();
      this.oauth = new window.CloudDriveOAuth(
        (provider, method, connection, existing) => this.connectAuthorizedSource(provider, method, connection, existing),
        driver => this.openSourceModal(null, driver),
      );

      this.initWorker();
      this.initUI();
      this.renderVaults();
      this.renderSources();
      this.renderFavs();
      this.startAutoLockWatcher();
      if (this.sources.length > 0) {
        this.selectSourceA(this.sources[0].id, "/");
      }
    }

    isVaultId(id) {
      return this.vaults.some((v) => v.id === id);
    }

    getVault(id) {
      return this.vaults.find((v) => v.id === id) || null;
    }

    getEntityName(id) {
      const v = this.getVault(id);
      if (v) return "🔒 " + v.name;
      const s = this.sources.find((x) => x.id === id);
      return s ? s.name : "";
    }

    startAutoLockWatcher() {
      const touch = () => { this.lastActivityAt = Date.now(); };
      document.addEventListener("pointerdown", touch, { passive: true });
      document.addEventListener("keydown", touch, { passive: true });
      setInterval(() => {
        const idleMins = (Date.now() - this.lastActivityAt) / 60000;
        for (const v of this.vaults) {
          const limit = Number(v.autoLockMins || 0);
          if (limit > 0 && this.unlockedVaults.has(v.id) && idleMins >= limit) {
            this.lockVault(v.id, true);
          }
        }
      }, 20000);
    }

    initWorker() {
      this.worker = new Worker("cloud-worker.js");
      this.worker.onmessage = async (ev) => {
        const msg = ev.data;
        if (!msg) return;
        if (msg.type === "ready") return;
        if (msg.type === "fatal") {
          toast(msg.reason || "云盘 WASM 引擎异常", "err");
          return;
        }
        // SSH tunnel messages handled by CloudTransport
        if (
          msg.id &&
          msg.id.startsWith("ctun_") &&
          window.CloudTransport.handleTunnelWorkerMsg(msg, this.worker, (info) => this.promptHostKey(info))
        ) {
          return;
        }

        if (msg.type === "dial-socket") {
          this.handleDialSocket(msg);
          return;
        }
        if (msg.type === "dial-write") {
          const d = this.dials.get(msg.dialId);
          if (!d) {
            this.worker.postMessage({ type: "dial-write-ack", dialId: msg.dialId, ok: false });
            return;
          }
          d.sock.send(msg.data).then(
            () => this.worker.postMessage({ type: "dial-write-ack", dialId: msg.dialId, ok: true }),
            () => this.worker.postMessage({ type: "dial-write-ack", dialId: msg.dialId, ok: false })
          );
          return;
        }
        if (msg.type === "dial-close") {
          const d = this.dials.get(msg.dialId);
          if (d) {
            this.dials.delete(msg.dialId);
            try { d.sock.close(); } catch (_) {}
          }
          return;
        }
        if (msg.type === "host-key") {
          const keyId = msg.host + ":" + msg.port;
          const saved = window.CloudTransport.loadTrustMap()[keyId];
          if (saved && saved.fingerprint === msg.fingerprint && saved.key === msg.key) {
            this.worker.postMessage({ type: "trust", id: msg.id, accept: true });
            return;
          }
          const dec = await this.promptHostKey({
            ...msg,
            changed: Boolean(saved && saved.fingerprint !== msg.fingerprint),
          });
          if (dec && dec.trusted && dec.save) {
            window.CloudTransport.saveTrustEntry(keyId, {
              algorithm: msg.algorithm,
              fingerprint: msg.fingerprint,
              key: msg.key,
            });
          }
          this.worker.postMessage({ type: "trust", id: msg.id, accept: Boolean(dec && dec.trusted) });
          return;
        }
        if (msg.type === "fs-res") {
          const job = this.pendingReqs.get(msg.reqId);
          if (!job) return;
          this.pendingReqs.delete(msg.reqId);
          if (msg.ok) job.resolve(msg);
          else job.reject(new Error(msg.error || "操作失败"));
        }
      };
    }

    async handleDialSocket(msg) {
      const { dialId, host, port, id: sourceId } = msg;
      try {
        if (!window.BookStark || !window.BookStark.sockets) {
          throw new Error("当前环境未提供 BookStark.sockets TCP 能力");
        }
        const proxyCfg = this.sourceRuntimeProxy.get(sourceId) || { proxyType: "direct" };
        const sock = await window.CloudTransport.dial(
          this.worker,
          proxyCfg,
          host,
          port,
          (info) => this.promptHostKey(info)
        );
        this.dials.set(dialId, { sock });
        sock.binaryType = "arraybuffer";
        sock.onmessage = (ev) => {
          const data = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : new Uint8Array(ev.data);
          this.worker.postMessage({ type: "dial-data", dialId, data });
        };
        sock.onerror = () => {
          this.dials.delete(dialId);
          this.worker.postMessage({ type: "dial-close", dialId });
        };
        sock.onclose = () => {
          this.dials.delete(dialId);
          this.worker.postMessage({ type: "dial-close", dialId });
        };
        this.worker.postMessage({ type: "dial-open", dialId, ok: true });
      } catch (err) {
        this.worker.postMessage({
          type: "dial-open",
          dialId,
          ok: false,
          error: (err && (err.message || err.code)) || String(err),
        });
      }
    }

    sendWorkerReq(payload) {
      const reqId = "r_" + (++this.reqSeq);
      return new Promise((resolve, reject) => {
        this.pendingReqs.set(reqId, { resolve, reject });
        this.worker.postMessage({ ...payload, reqId });
      });
    }

    async buildRuntimeConfig(source, overrideSecrets = null) {
      const getSec = async (suffix, overrideKey) => {
        if (overrideSecrets && overrideSecrets[overrideKey] !== undefined && overrideSecrets[overrideKey] !== null && overrideSecrets[overrideKey] !== "") {
          return overrideSecrets[overrideKey];
        }
        return secretGet("cd_" + source.id + "_" + suffix);
      };

      const proxyCfg = {
        proxyType: source.proxyType || "direct",
        proxyHost: source.proxyHost || "",
        proxyPort: Number(source.proxyPort) || 1080,
        proxyUser: source.proxyUser || "",
        proxyPassword: source.proxyType === "socks5" ? await getSec("proxy_pw", "proxyPassword") : "",
        sshHost: source.sshHost || "",
        sshPort: Number(source.sshPort) || 22,
        sshUser: source.sshUser || "",
        sshAuth: source.sshAuth || "password",
        sshPassword: source.proxyType === "ssh" && source.sshAuth !== "key" ? await getSec("jump_pw", "sshPassword") : "",
        sshKey: source.proxyType === "ssh" && source.sshAuth === "key" ? await getSec("jump_key", "sshKey") : "",
        sshPassphrase: source.proxyType === "ssh" && source.sshAuth === "key" ? await getSec("jump_pass", "sshPassphrase") : "",
      };

      const drv = source.driver;
      let driverCfg = { driver: drv };
      if (source.oauthConnection) return { driverCfg: { driver: drv, region: source.region }, proxyCfg };
      if (drv === "webdav") {
        driverCfg = {
          driver: "webdav",
          url: source.url || "",
          user: source.user || "",
          password: await getSec("pass", "password"),
          basePath: source.basePath || "",
          insecureSkipVerify: !!source.insecureSkipVerify,
        };
      } else if (drv === "s3") {
        driverCfg = {
          driver: "s3",
          endpoint: source.endpoint || "",
          bucket: source.bucket || "",
          region: source.region || "auto",
          accessKey: source.accessKey || "",
          secretKey: await getSec("s3_sk", "secretKey"),
          prefix: source.prefix || "",
          pathStyle: source.pathStyle !== false,
          insecureSkipVerify: !!source.insecureSkipVerify,
        };
      } else if (drv === "sftp") {
        driverCfg = {
          driver: "sftp",
          host: source.host || "",
          port: Number(source.port) || 22,
          user: source.user || "",
          auth: source.auth || "password",
          password: source.auth !== "key" ? await getSec("pass", "password") : "",
          key: source.auth === "key" ? await getSec("sftp_key", "key") : "",
          passphrase: source.auth === "key" ? await getSec("sftp_passphrase", "passphrase") : "",
          basePath: source.basePath || "/",
        };
      } else if (drv === "gdrive") {
        driverCfg = {
          driver: "gdrive",
          authMode: source.authMode || "oauth",
          clientId: source.clientId || "",
          clientSecret: await getSec("gd_secret", "clientSecret"),
          refreshToken: await getSec("gd_rt", "refreshToken"),
          serviceAccountJson: await getSec("gd_sa", "serviceAccountJson"),
          rootFolderId: source.rootFolderId || "",
          apiBase: source.apiBase || "",
          tokenUrl: source.tokenUrl || "",
          insecureSkipVerify: !!source.insecureSkipVerify,
        };
      } else if (drv === "onedrive") {
        driverCfg = {
          driver: "onedrive",
          region: source.region || "global",
          tenant: source.tenant || "common",
          clientId: source.clientId || "",
          clientSecret: await getSec("od_secret", "clientSecret"),
          refreshToken: await getSec("od_rt", "refreshToken"),
          rootPath: source.rootPath || "",
          graphBase: source.graphBase || "",
          tokenUrl: source.tokenUrl || "",
          insecureSkipVerify: !!source.insecureSkipVerify,
        };
      } else if (drv === "alist") {
        driverCfg = {
          driver: "alist",
          url: source.url || "",
          user: source.user || "",
          password: await getSec("pass", "password"),
          basePath: source.basePath || "",
          insecureSkipVerify: !!source.insecureSkipVerify,
        };
      }
      return { driverCfg, proxyCfg };
    }

    async ensureMounted(sourceId, force = false) {
      const source = this.sources.find((s) => s.id === sourceId);
      if (!source) throw new Error("存储源不存在");
      const sig = String(source.updatedAt || 0);
      if (!force && this.mountedSignatures.get(sourceId) === sig &&
          (!source.oauthConnection || this.cloudAccessExpiry.get(sourceId) > Date.now() + 60_000)) return;
      const { driverCfg, proxyCfg } = await this.buildRuntimeConfig(source);
      if (source.oauthConnection) {
        const credential = await this.oauth.request({ action: "access", connection: source.oauthConnection });
        driverCfg.accessToken = credential.access;
        this.cloudAccessExpiry.set(sourceId, credential.expires_at * 1000);
      }
      this.sourceRuntimeProxy.set(sourceId, proxyCfg);
      await this.sendWorkerReq({ type: "source-mount", id: sourceId, ...driverCfg });
      this.mountedSignatures.set(sourceId, sig);
    }

    async fsCall(sourceId, op, params = {}) {
      const v = this.getVault(sourceId);
      if (v) {
        if (!this.unlockedVaults.has(v.id)) {
          throw new Error("保险柜已锁定，请先输入主密码解锁");
        }
        await this.ensureMounted(v.baseSourceId);
        return this.sendWorkerReq({
          type: "vault-fs-req",
          id: v.id,
          op,
          showRaw: op === "list" && this.vaultRawCipherView && this.paneA.sourceId === v.id,
          ...params,
        });
      }
      const source = this.sources.find(s => s.id === sourceId);
      if (this.isReadOnlyCloud(sourceId)) {
        const connection = source.oauthConnection;
        if (op === "test" || op === "list") return this.oauth.request({ action: "list", connection, path: params.path || "/" });
        if (op === "read") {
          const file = await this.oauth.request({ action: "download", connection, path: params.path });
          return this.sendWorkerReq({ type: "managed-download", id: sourceId, provider: source.oauthProvider, url: file.url, maxBytes: params.maxBytes || 0 });
        }
        throw new Error("当前网盘授权仅提供浏览和下载");
      }
      await this.ensureMounted(sourceId);
      return this.sendWorkerReq({ type: "fs-req", id: sourceId, op, ...params });
    }

    isReadOnlyCloud(id) {
      const source = this.sources.find(item => item.id === id);
      return Boolean(source?.oauthConnection && window.CloudOAuthProviders[source.oauthProvider]?.readOnly);
    }

    addCloudSource(driver = "webdav") {
      if (!window.BookStark?.cloudOAuth) return this.openSourceModal(null, driver);
      this.oauth.open(driver === "gdrive" || driver === "onedrive" ? driver : "", null, driver);
    }

    async connectAuthorizedSource(provider, method, connection, existing) {
      const service = window.CloudOAuthProviders[provider];
      const source = {
        ...(existing || {}), id: existing?.id || uid(), name: existing?.name || service.name,
        driver: service.driver, region: service.region || "global", proxyType: "direct",
        oauthProvider: provider, oauthMethod: method, oauthConnection: connection, updatedAt: Date.now(),
      };
      const path = existing && this.paneA.sourceId === existing.id ? this.paneA.path : "/";
      if (existing) this.sources = this.sources.map(item => item.id === existing.id ? source : item);
      else this.sources.push(source);
      saveJson(SOURCES_KEY, this.sources);
      this.mountedSignatures.delete(source.id);
      this.cloudAccessExpiry.delete(source.id);
      this.expiredSources.delete(source.id);
      if (existing?.oauthConnection) this.oauth.request({ action: "disconnect", connection: existing.oauthConnection }).catch(() => {});
      this.renderSources();
      await this.selectSourceA(source.id, path);
      if (!this.expiredSources.has(source.id)) toast(source.name + " 已连接", "ok");
    }

    // =========================================================================
    // UI Wiring
    // =========================================================================
    initUI() {
      $("btnAddSource").onclick = () => this.addCloudSource();
      $("btnAddVault").onclick = () => this.openVaultCreateModal();
      $("btnCloseVaultCreate").onclick = () => ($("vaultCreateModal").hidden = true);
      $("btnCancelVaultCreate").onclick = () => ($("vaultCreateModal").hidden = true);
      document.querySelectorAll(".vmode-opt").forEach((b) => {
        b.onclick = () => this.setVaultCreateMode(b.dataset.vmode || "create");
      });
      $("vaultCreateForm").onsubmit = (e) => {
        e.preventDefault();
        this.submitVaultCreate();
      };

      $("btnCloseVaultUnlock").onclick = () => ($("vaultUnlockModal").hidden = true);
      $("btnCancelVaultUnlock").onclick = () => ($("vaultUnlockModal").hidden = true);
      $("btnForgotVaultPw").onclick = () => this.switchVaultUnlockToQa();
      $("btnBackToUnlockPw").onclick = () => this.setVaultUnlockMode("pw");
      $("vaultUnlockForm").onsubmit = (e) => {
        e.preventDefault();
        this.submitVaultUnlockOrReset();
      };

      $("chkRawCipherView").onchange = (e) => {
        this.vaultRawCipherView = e.target.checked;
        if (this.isVaultId(this.paneA.sourceId)) {
          this.loadDir("A", this.paneA.path);
        }
      };
      $("btnVaultLockNow").onclick = () => {
        if (this.isVaultId(this.paneA.sourceId)) this.lockVault(this.paneA.sourceId, false);
      };
      $("btnVaultChangePw").onclick = () => {
        if (!this.isVaultId(this.paneA.sourceId)) return;
        $("vcOldPw").value = "";
        $("vcNewPw").value = "";
        $("vaultChangePwModal").hidden = false;
        $("vcOldPw").focus();
      };
      $("btnCloseVaultChPw").onclick = () => ($("vaultChangePwModal").hidden = true);
      $("btnCancelVaultChPw").onclick = () => ($("vaultChangePwModal").hidden = true);
      $("vaultChangePwForm").onsubmit = (e) => {
        e.preventDefault();
        this.submitVaultChangePassword();
      };
      $("btnMobileAdd").onclick = () => this.addCloudSource();
      $("btnMobileMenu").onclick = () => this.toggleMobileSidebar();
      $("sidebarBackdrop").onclick = () => this.toggleMobileSidebar(false);
      $("btnMobileSearch").onclick = () => {
        $("searchInputA").focus();
      };

      document.querySelectorAll(".js-quick-add").forEach((btn) => {
        btn.onclick = () => ["gdrive", "onedrive"].includes(btn.dataset.driver)
          ? this.addCloudSource(btn.dataset.driver) : this.openSourceModal(null, btn.dataset.driver);
      });

      // Source Modal
      $("btnCloseSourceModal").onclick = () => ($("sourceModal").hidden = true);
      $("btnCancelSource").onclick = () => ($("sourceModal").hidden = true);
      document.querySelectorAll(".driver-opt").forEach((b) => {
        b.onclick = () => this.setModalDriver(b.dataset.driver);
      });
      document.querySelectorAll(".channel-opt").forEach((b) => {
        b.onclick = () => this.setModalChannel(b.dataset.channel);
      });
      $("fSftpAuth").onchange = () => this.syncSubFields();
      $("fGdAuthMode").onchange = () => this.syncSubFields();
      $("fJumpAuth").onchange = () => this.syncSubFields();
      $("btnImportSftpKey").onclick = () => $("fSftpKeyFile").click();
      $("fSftpKeyFile").onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) $("fSftpKey").value = (await f.text()).trim();
        e.target.value = "";
      };
      $("btnImportGdSa").onclick = () => $("fGdSaFile").click();
      $("fGdSaFile").onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (f) $("fGdSaJson").value = (await f.text()).trim();
        e.target.value = "";
      };
      $("btnTestSource").onclick = () => this.testSourceFromModal();
      $("sourceForm").onsubmit = (e) => {
        e.preventDefault();
        this.saveSourceFromModal();
      };

      // Explorer A controls
      $("searchInputA").oninput = (e) => {
        this.paneA.query = e.target.value.trim().toLowerCase();
        this.renderPane("A");
      };
      $("btnUploadA").onclick = () => $("fileInputA").click();
      $("fileInputA").onchange = (e) => {
        if (e.target.files && e.target.files.length) {
          this.uploadFiles(this.paneA.sourceId, this.paneA.path, e.target.files);
        }
        e.target.value = "";
      };
      $("btnMkdirA").onclick = () => this.promptMkdir("A");
      $("btnStarA").onclick = () => this.toggleFavoriteCurrent();
      $("btnRefreshA").onclick = () => this.loadDir("A", this.paneA.path);
      $("btnViewList").onclick = () => this.setViewMode("list");
      $("btnViewGrid").onclick = () => this.setViewMode("grid");
      $("btnDualPane").onclick = () => this.toggleDualPane();
      $("btnClosePaneB").onclick = () => this.toggleDualPane(false);
      $("btnRefreshB").onclick = () => this.loadDir("B", this.paneB.path);
      $("paneBSourceSelect").onchange = (e) => {
        this.paneB.sourceId = e.target.value;
        this.loadDir("B", "/");
      };

      // Drag & Drop upload on Pane A
      const bodyA = $("paneBodyA");
      let dragDepth = 0;
      bodyA.addEventListener("dragenter", (e) => {
        if (!this.paneA.sourceId) return;
        e.preventDefault();
        dragDepth++;
        $("dropHintA").hidden = false;
      });
      bodyA.addEventListener("dragover", (e) => {
        if (!$("dropHintA").hidden) e.preventDefault();
      });
      bodyA.addEventListener("dragleave", () => {
        if (dragDepth > 0) dragDepth--;
        if (dragDepth === 0) $("dropHintA").hidden = true;
      });
      bodyA.addEventListener("drop", (e) => {
        e.preventDefault();
        dragDepth = 0;
        $("dropHintA").hidden = true;
        if (this.paneA.sourceId && e.dataTransfer && e.dataTransfer.files.length) {
          this.uploadFiles(this.paneA.sourceId, this.paneA.path, e.dataTransfer.files);
        }
      });

      // Inspector
      $("btnCloseInspector").onclick = () => this.closeInspector();
      $("btnInspDownload").onclick = () => {
        if (this.previewEntry) this.downloadFile(this.paneA.sourceId, this.previewEntry);
      };
      $("btnInspCopy").onclick = () => {
        if (this.previewEntry) this.openCopyModal(this.paneA.sourceId, this.previewEntry);
      };
      $("btnInspRename").onclick = () => {
        if (this.previewEntry) this.promptRename(this.paneA.sourceId, this.previewEntry);
      };
      $("btnInspDelete").onclick = () => {
        if (this.previewEntry) this.confirmDelete(this.paneA.sourceId, this.previewEntry);
      };
      $("btnSaveText").onclick = () => this.savePreviewText();

      // Copy Modal
      $("btnCloseCopyModal").onclick = () => ($("copyModal").hidden = true);
      $("btnCancelCopy").onclick = () => ($("copyModal").hidden = true);
      $("copyForm").onsubmit = (e) => {
        e.preventDefault();
        this.submitCrossCopy();
      };

      // Queue Modal
      $("btnOpenQueue").onclick = () => this.openQueueModal();
      $("btnCloseQueue").onclick = () => ($("queueModal").hidden = true);
      $("btnClearQueue").onclick = () => {
        this.queue = this.queue.filter((q) => q.status === "running");
        this.renderQueue();
      };

      // Host Key Modal
      $("btnHkReject").onclick = () => this.resolveHostKey(false, false);
      $("btnHkOnce").onclick = () => this.resolveHostKey(true, false);
      $("btnHkSave").onclick = () => this.resolveHostKey(true, true);

      // Mobile Bottom Nav
      $("mobileNav").querySelectorAll(".mnav-btn").forEach((btn) => {
        btn.onclick = () => {
          const tab = btn.dataset.tab;
          $("mobileNav").querySelectorAll(".mnav-btn").forEach((b) => b.classList.toggle("active", b === btn));
          if (tab === "sources" || tab === "favs") {
            this.toggleMobileSidebar(true);
          } else if (tab === "transfers") {
            this.toggleMobileSidebar(false);
            this.openQueueModal();
          } else {
            this.toggleMobileSidebar(false);
          }
        };
      });
    }

    toggleMobileSidebar(force) {
      const sb = $("sidebar");
      const open = typeof force === "boolean" ? force : !sb.classList.contains("mobile-open");
      sb.classList.toggle("mobile-open", open);
      $("sidebarBackdrop").hidden = !open;
    }

    // =========================================================================
    // Sources CRUD & Rendering
    // =========================================================================
    renderSources() {
      $("sourceCount").textContent = String(this.sources.length);
      const list = $("sourceList");
      const mpills = $("mobilePills");
      list.innerHTML = "";
      mpills.innerHTML = "";

      if (!this.sources.length) {
        list.innerHTML = '<div class="empty-state" style="padding:24px 8px;">暂无挂载源<br>点击上方「+ 添加源」开始</div>';
        $("welcomeView").hidden = false;
        $("explorerStage").hidden = true;
        return;
      }

      for (const s of this.sources) {
        const meta = DRIVER_META[s.driver] || { badge: s.driver, cls: "drv-webdav" };
        const isActive = this.paneA.sourceId === s.id;
        const chTag =
          s.proxyType === "socks5"
            ? '<span class="ch-tag">SOCKS5</span>'
            : s.proxyType === "ssh"
            ? '<span class="ch-tag">SSH</span>'
            : "";

        const card = document.createElement("div");
        card.className = "source-card" + (isActive ? " active" : "");
        const sub =
          s.driver === "s3"
            ? s.bucket || s.endpoint
            : s.driver === "sftp"
            ? (s.user ? s.user + "@" : "") + s.host
            : s.driver === "gdrive"
            ? s.authMode === "service_account"
              ? "Service Account"
              : "Google Drive API v3"
            : s.driver === "onedrive"
            ? s.region === "china"
              ? "世纪互联 21Vianet"
              : "Microsoft Graph"
            : s.url || "";

        card.innerHTML =
          '<div class="sc-top">' +
          '<div class="sc-name"><span class="status-dot"></span><span>' + escapeHtml(s.name) + "</span></div>" +
          '<div class="sc-tags">' + chTag + '<span class="proto-tag ' + meta.cls + '">' + meta.badge + "</span></div>" +
          "</div>" +
          '<div class="sc-foot">' +
          '<span class="sc-sub">' + escapeHtml(sub) + "</span>" +
          '<div class="sc-acts">' +
          '<button type="button" class="sc-act-btn js-edit" title="' + (s.oauthConnection ? "重新授权" : "编辑") + '"><i class="fa ' + (s.oauthConnection ? "fa-key" : "fa-pencil") + '"></i></button>' +
          '<button type="button" class="sc-act-btn del js-del" title="删除"><i class="fa fa-trash"></i></button>' +
          "</div></div>";

        card.onclick = (e) => {
          if (e.target.closest(".js-edit")) {
            if (s.oauthConnection) this.oauth.open(s.oauthProvider, s, s.driver);
            else this.openSourceModal(s);
            return;
          }
          if (e.target.closest(".js-del")) {
            this.deleteSource(s.id);
            return;
          }
          this.selectSourceA(s.id, "/");
          this.toggleMobileSidebar(false);
        };
        list.appendChild(card);

        // Mobile quick-switch pill
        const pill = document.createElement("button");
        pill.type = "button";
        pill.className = "mpill" + (isActive ? " active" : "");
        pill.textContent = s.name;
        pill.onclick = () => this.selectSourceA(s.id, "/");
        mpills.appendChild(pill);
      }

      // Sync Pane B source selector (includes normal sources + unlocked vaults)
      const selB = $("paneBSourceSelect");
      const curB = this.paneB.sourceId;
      const bOptions = [
        ...this.sources.map((s) => ({ id: s.id, label: s.name })),
        ...this.vaults
          .filter((v) => this.unlockedVaults.has(v.id))
          .map((v) => ({ id: v.id, label: "🔒 " + v.name })),
      ];
      selB.innerHTML = bOptions
        .map((o) => '<option value="' + escapeHtml(o.id) + '">' + escapeHtml(o.label) + "</option>")
        .join("");
      if (curB && bOptions.some((o) => o.id === curB)) {
        selB.value = curB;
      } else if (bOptions.length > 0) {
        this.paneB.sourceId = bOptions[Math.min(1, bOptions.length - 1)].id;
        selB.value = this.paneB.sourceId;
      }
    }

    // =========================================================================
    // Zero-Knowledge Encrypted Vaults
    // =========================================================================
    renderVaults() {
      $("vaultCount").textContent = String(this.vaults.length);
      const list = $("vaultList");
      list.innerHTML = "";
      if (!this.vaults.length) {
        list.innerHTML = '<div style="font-size:11px;color:#64748b;padding:4px 6px;">可将 Alist / 网盘目录加密为零知识保险柜</div>';
        return;
      }
      for (const v of this.vaults) {
        const unlocked = this.unlockedVaults.has(v.id);
        const active = this.paneA.sourceId === v.id;
        const base = this.sources.find((s) => s.id === v.baseSourceId);
        const baseMeta = base ? DRIVER_META[base.driver] || { badge: base.driver, cls: "drv-webdav" } : { badge: "已删", cls: "drv-webdav" };

        const card = document.createElement("div");
        card.className = "vault-card" + (active ? " active" : "");
        card.innerHTML =
          '<div class="sc-top">' +
          '<div class="sc-name"><i class="fa ' + (unlocked ? "fa-unlock" : "fa-lock") + '" style="color:' + (unlocked ? "#fbbf24" : "#94a3b8") + ';"></i><span>' + escapeHtml(v.name) + "</span></div>" +
          '<div class="sc-tags"><span class="proto-tag ' + baseMeta.cls + '">' + baseMeta.badge + '</span><span class="' + (unlocked ? "vault-badge-open" : "vault-badge-lock") + '">' + (unlocked ? "已解锁" : "已锁定") + "</span></div>" +
          "</div>" +
          '<div class="sc-foot">' +
          '<span class="sc-sub">' + escapeHtml((base ? base.name : "未知源") + " · " + v.rootPath) + "</span>" +
          '<div class="sc-acts">' +
          (unlocked ? '<button type="button" class="sc-act-btn js-vlock" title="上锁"><i class="fa fa-lock"></i></button>' : "") +
          '<button type="button" class="sc-act-btn del js-vdel" title="移除保险柜配置"><i class="fa fa-trash"></i></button>' +
          "</div></div>";

        card.onclick = (e) => {
          if (e.target.closest(".js-vlock")) {
            this.lockVault(v.id, false);
            return;
          }
          if (e.target.closest(".js-vdel")) {
            this.deleteVault(v.id);
            return;
          }
          this.openOrUnlockVault(v);
          this.toggleMobileSidebar(false);
        };
        list.appendChild(card);
      }
    }

    setVaultCreateMode(mode) {
      this.vaultCreateMode = mode === "attach" ? "attach" : "create";
      document.querySelectorAll(".vmode-opt").forEach((b) => b.classList.toggle("active", b.dataset.vmode === this.vaultCreateMode));
      $("vCreateOnlyOpts").hidden = this.vaultCreateMode !== "create";
      $("btnSubmitVaultCreate").textContent =
        this.vaultCreateMode === "create" ? "创建并初始化保险柜" : "验证口令并挂载";
    }

    openVaultCreateModal() {
      const writable = this.sources.filter(source => !this.isReadOnlyCloud(source.id));
      if (!writable.length) {
        toast("请先至少添加一个底层云盘存储源（如 Alist / Google Drive / WebDAV）", "err");
        return;
      }
      this.setVaultCreateMode("create");
      $("vName").value = "";
      $("vRootPath").value = "/vault";
      $("vPassword").value = "";
      $("vA1").value = "";
      $("vA2").value = "";
      $("vA3").value = "";
      $("vEncryptNames").checked = true;
      $("vRememberPw").checked = false;
      $("vBaseSource").innerHTML = writable
        .map((s) => '<option value="' + escapeHtml(s.id) + '">' + escapeHtml(s.name + " (" + (DRIVER_META[s.driver]?.badge || s.driver) + ")") + "</option>")
        .join("");
      if (writable.some(source => source.id === this.paneA.sourceId)) {
        $("vBaseSource").value = this.paneA.sourceId;
      }
      $("vaultCreateModal").hidden = false;
      $("vName").focus();
    }

    async submitVaultCreate() {
      const btn = $("btnSubmitVaultCreate");
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "处理中…";
      try {
        const name = $("vName").value.trim() || "加密保险柜";
        const baseSourceId = $("vBaseSource").value;
        const rootPath = $("vRootPath").value.trim() || "/vault";
        const password = $("vPassword").value;
        const autoLockMins = Number($("vAutoLock").value || 15);
        const rememberPw = $("vRememberPw").checked;
        const id = "v_" + uid();

        await this.ensureMounted(baseSourceId);

        if (this.vaultCreateMode === "create") {
          const encryptNames = $("vEncryptNames").checked;
          const qaRaw = [
            [$("vQ1").value.trim(), $("vA1").value.trim()],
            [$("vQ2").value.trim(), $("vA2").value.trim()],
            [$("vQ3").value.trim(), $("vA3").value.trim()],
          ];
          const filled = qaRaw.filter(([, a]) => a.length > 0);
          if (filled.length > 0 && filled.length < 3) {
            throw new Error("如需启用安全问题找回，请完整填写全部 3 个问题的答案（或全部留空）");
          }
          const questions = filled.map(([q]) => q);
          const answers = filled.map(([, a]) => a);

          await this.sendWorkerReq({
            type: "vault-init",
            id,
            baseSourceId,
            rootPath,
            password,
            encryptNames,
            questions,
            answers,
          });
        } else {
          await this.sendWorkerReq({
            type: "vault-unlock",
            id,
            baseSourceId,
            rootPath,
            password,
          });
        }

        if (rememberPw) {
          await secretSet("cd_vault_pw_" + id, password);
        }

        const vaultObj = {
          id,
          name,
          baseSourceId,
          rootPath,
          autoLockMins,
          rememberPw,
          createdAt: Date.now(),
        };
        this.vaults.push(vaultObj);
        saveJson(VAULTS_KEY, this.vaults);
        this.unlockedVaults.add(id);
        $("vaultCreateModal").hidden = true;
        this.renderVaults();
        this.renderSources();
        toast("加密保险柜已就绪：" + name, "ok");
        await this.selectSourceA(id, "/");
      } catch (err) {
        toast((err && err.message) || String(err), "err");
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    }

    async openOrUnlockVault(vault) {
      if (this.unlockedVaults.has(vault.id)) {
        await this.selectSourceA(vault.id, "/");
        return;
      }
      if (vault.rememberPw) {
        const savedPw = await secretGet("cd_vault_pw_" + vault.id);
        if (savedPw) {
          try {
            await this.ensureMounted(vault.baseSourceId);
            await this.sendWorkerReq({
              type: "vault-unlock",
              id: vault.id,
              baseSourceId: vault.baseSourceId,
              rootPath: vault.rootPath,
              password: savedPw,
            });
            this.unlockedVaults.add(vault.id);
            this.renderVaults();
            this.renderSources();
            await this.selectSourceA(vault.id, "/");
            return;
          } catch (_) {}
        }
      }
      this.vaultUnlockTarget = vault;
      const base = this.sources.find((s) => s.id === vault.baseSourceId);
      $("vuVaultLabel").textContent = "🔒 " + vault.name + " · 底层：" + (base ? base.name : "") + " (" + vault.rootPath + ")";
      $("vuPassword").value = "";
      $("vuNewPassword").value = "";
      this.setVaultUnlockMode("pw");
      $("vaultUnlockModal").hidden = false;
      $("vuPassword").focus();
    }

    setVaultUnlockMode(mode) {
      this.vaultUnlockMode = mode === "qa" ? "qa" : "pw";
      $("vuPasswordPane").hidden = this.vaultUnlockMode !== "pw";
      $("vuQaPane").hidden = this.vaultUnlockMode !== "qa";
      $("vaultUnlockTitle").innerHTML =
        this.vaultUnlockMode === "qa"
          ? '<i class="fa fa-question-circle" style="color:#60a5fa;"></i> 安全问题重置主密码'
          : '<i class="fa fa-lock" style="color:#fbbf24;"></i> 解锁加密保险柜';
      $("btnSubmitVaultUnlock").textContent =
        this.vaultUnlockMode === "qa" ? "验证答案并重置主密码" : "解锁保险柜";
    }

    async switchVaultUnlockToQa() {
      const v = this.vaultUnlockTarget;
      if (!v) return;
      try {
        await this.ensureMounted(v.baseSourceId);
        const res = await this.sendWorkerReq({
          type: "vault-probe",
          id: v.id,
          baseSourceId: v.baseSourceId,
          rootPath: v.rootPath,
        });
        if (!res.hasQa || !Array.isArray(res.questions) || !res.questions.length) {
          toast("该保险柜未设置安全问题，无法通过安全问题重置", "err");
          return;
        }
        const host = $("vuQaFields");
        host.innerHTML = "";
        res.questions.forEach((q, idx) => {
          const wrap = document.createElement("div");
          wrap.className = "form-field";
          wrap.innerHTML =
            '<label for="vuAns_' + idx + '">' + escapeHtml((idx + 1) + ". " + q) + "</label>" +
            '<input id="vuAns_' + idx + '" class="js-vu-ans" type="text" placeholder="请输入答案" autocomplete="off">';
          host.appendChild(wrap);
        });
        this.setVaultUnlockMode("qa");
      } catch (err) {
        toast("读取保险柜安全问题失败：" + ((err && err.message) || err), "err");
      }
    }

    async submitVaultUnlockOrReset() {
      const v = this.vaultUnlockTarget;
      if (!v) return;
      const btn = $("btnSubmitVaultUnlock");
      const orig = btn.textContent;
      btn.disabled = true;
      btn.textContent = "验证中…";
      try {
        await this.ensureMounted(v.baseSourceId);
        if (this.vaultUnlockMode === "pw") {
          const pw = $("vuPassword").value;
          if (!pw) throw new Error("请输入主密码");
          await this.sendWorkerReq({
            type: "vault-unlock",
            id: v.id,
            baseSourceId: v.baseSourceId,
            rootPath: v.rootPath,
            password: pw,
          });
          if (v.rememberPw) await secretSet("cd_vault_pw_" + v.id, pw);
          toast("保险柜已解锁：" + v.name, "ok");
        } else {
          const answers = Array.from(document.querySelectorAll(".js-vu-ans")).map((el) => el.value);
          const newPassword = $("vuNewPassword").value;
          if (!newPassword) throw new Error("请输入新的主密码");
          await this.sendWorkerReq({
            type: "vault-reset-qa",
            id: v.id,
            baseSourceId: v.baseSourceId,
            rootPath: v.rootPath,
            answers,
            newPassword,
          });
          if (v.rememberPw) await secretSet("cd_vault_pw_" + v.id, newPassword);
          toast("安全问题验证通过！主密码已重置，所有历史加密文件无缝保留", "ok");
        }
        this.unlockedVaults.add(v.id);
        $("vaultUnlockModal").hidden = true;
        this.renderVaults();
        this.renderSources();
        await this.selectSourceA(v.id, "/");
      } catch (err) {
        toast((err && err.message) || String(err), "err");
      } finally {
        btn.disabled = false;
        btn.textContent = orig;
      }
    }

    async submitVaultChangePassword() {
      const vaultId = this.paneA.sourceId;
      const v = this.getVault(vaultId);
      if (!v) return;
      const oldPassword = $("vcOldPw").value;
      const newPassword = $("vcNewPw").value;
      try {
        await this.ensureMounted(v.baseSourceId);
        await this.sendWorkerReq({
          type: "vault-change-password",
          id: v.id,
          oldPassword,
          newPassword,
        });
        if (v.rememberPw) await secretSet("cd_vault_pw_" + v.id, newPassword);
        $("vaultChangePwModal").hidden = true;
        toast("主密码已更新！已有加密文件无需重加密", "ok");
      } catch (err) {
        toast((err && err.message) || String(err), "err");
      }
    }

    lockVault(vaultId, isAuto) {
      if (!this.unlockedVaults.has(vaultId)) return;
      this.unlockedVaults.delete(vaultId);
      this.worker.postMessage({ type: "vault-lock", id: vaultId });
      this.renderVaults();
      this.renderSources();
      if (this.paneA.sourceId === vaultId) {
        this.closeInspector();
        this.paneA.sourceId = this.sources[0] ? this.sources[0].id : null;
        if (this.paneA.sourceId) this.selectSourceA(this.paneA.sourceId, "/");
        else {
          $("welcomeView").hidden = false;
          $("explorerStage").hidden = true;
        }
      }
      toast(isAuto ? "保险柜因闲置已自动上锁并清零内存密钥" : "保险柜已上锁并清零内存密钥", "ok");
    }

    async deleteVault(vaultId) {
      if (!confirm("仅移除本地保险柜快捷配置，不会删除云端加密文件。确定移除？")) return;
      this.lockVault(vaultId, false);
      this.vaults = this.vaults.filter((v) => v.id !== vaultId);
      saveJson(VAULTS_KEY, this.vaults);
      await secretRemove("cd_vault_pw_" + vaultId);
      this.renderVaults();
      this.renderSources();
      toast("已移除保险柜配置");
    }

    renderFavs() {
      const sec = $("favSection");
      const list = $("favList");
      if (!this.favs.length) {
        sec.hidden = true;
        return;
      }
      sec.hidden = false;
      list.innerHTML = "";
      for (const fav of this.favs) {
        const src = this.sources.find((s) => s.id === fav.sourceId);
        if (!src) continue;
        const el = document.createElement("div");
        el.className = "fav-item";
        el.innerHTML =
          '<span><i class="fa fa-star" style="color:#fbbf24;margin-right:5px;"></i>' +
          escapeHtml(src.name + " · " + fav.path) +
          '</span><button type="button" class="sc-act-btn js-rm-fav" title="移除">×</button>';
        el.onclick = (e) => {
          if (e.target.closest(".js-rm-fav")) {
            this.favs = this.favs.filter((f) => !(f.sourceId === fav.sourceId && f.path === fav.path));
            saveJson(FAVS_KEY, this.favs);
            this.renderFavs();
            return;
          }
          this.selectSourceA(fav.sourceId, fav.path);
          this.toggleMobileSidebar(false);
        };
        list.appendChild(el);
      }
    }

    toggleFavoriteCurrent() {
      if (!this.paneA.sourceId) return;
      const idx = this.favs.findIndex((f) => f.sourceId === this.paneA.sourceId && f.path === this.paneA.path);
      if (idx >= 0) {
        this.favs.splice(idx, 1);
        toast("已取消收藏该目录");
      } else {
        this.favs.unshift({ sourceId: this.paneA.sourceId, path: this.paneA.path });
        toast("已收藏当前目录", "ok");
      }
      saveJson(FAVS_KEY, this.favs);
      this.renderFavs();
    }

    setModalDriver(drv) {
      document.querySelectorAll(".driver-opt").forEach((b) => b.classList.toggle("active", b.dataset.driver === drv));
      document.querySelectorAll(".drv-pane").forEach((el) => {
        el.hidden = el.dataset.drv !== drv;
      });
      this.syncSubFields();
    }

    setModalChannel(ch) {
      const norm = ch === "socks5" || ch === "ssh" ? ch : "direct";
      document.querySelectorAll(".channel-opt").forEach((b) => b.classList.toggle("active", b.dataset.channel === norm));
      $("chSocks5Pane").hidden = norm !== "socks5";
      $("chSshPane").hidden = norm !== "ssh";
      this.syncSubFields();
    }

    syncSubFields() {
      const drv = document.querySelector(".driver-opt.active")?.dataset.driver || "webdav";
      if (drv === "sftp") {
        const isKey = $("fSftpAuth").value === "key";
        document.querySelectorAll(".sftp-pass-only").forEach((el) => (el.hidden = isKey));
        document.querySelectorAll(".sftp-key-only").forEach((el) => (el.hidden = !isKey));
      }
      if (drv === "gdrive") {
        const isSa = $("fGdAuthMode").value === "service_account";
        document.querySelectorAll(".gd-oauth-only").forEach((el) => (el.hidden = isSa));
        document.querySelectorAll(".gd-sa-only").forEach((el) => (el.hidden = !isSa));
      }
      const isJumpKey = $("fJumpAuth").value === "key";
      document.querySelectorAll(".jump-pass-only").forEach((el) => (el.hidden = isJumpKey));
      document.querySelectorAll(".jump-key-only").forEach((el) => (el.hidden = !isJumpKey));
    }

    openSourceModal(source, defaultDriver = "webdav") {
      $("sourceModalTitle").innerHTML =
        '<i class="fa fa-cloud"></i> ' + (source ? "编辑云盘存储源" : "添加云盘存储源");
      $("sId").value = source ? source.id : "";
      $("sName").value = source ? source.name : "";
      const drv = source ? source.driver : defaultDriver;
      this.setModalDriver(drv);

      // Clear secret inputs
      ["fDavPass", "fS3Sk", "fSftpPass", "fSftpKey", "fSftpPassphrase", "fGdClientSecret", "fGdRefreshToken", "fGdSaJson", "fOdClientSecret", "fOdRefreshToken", "fAlistPass", "fProxyPass", "fJumpPass", "fJumpKey", "fJumpPassphrase"].forEach((id) => {
        const el = $(id);
        if (el) {
          el.value = "";
          if (source) el.placeholder = "已加密保存（留空保持不变）";
        }
      });

      // Populate non-secret fields
      $("fDavUrl").value = source && drv === "webdav" ? source.url || "" : "";
      $("fDavUser").value = source && drv === "webdav" ? source.user || "" : "";
      $("fDavBase").value = source && drv === "webdav" ? source.basePath || "" : "";
      $("fDavInsecure").checked = !!(source && drv === "webdav" && source.insecureSkipVerify);

      $("fS3Endpoint").value = source && drv === "s3" ? source.endpoint || "" : "";
      $("fS3Bucket").value = source && drv === "s3" ? source.bucket || "" : "";
      $("fS3Region").value = source && drv === "s3" ? source.region || "auto" : "auto";
      $("fS3Prefix").value = source && drv === "s3" ? source.prefix || "" : "";
      $("fS3Ak").value = source && drv === "s3" ? source.accessKey || "" : "";
      $("fS3PathStyle").checked = source && drv === "s3" ? source.pathStyle !== false : true;
      $("fS3Insecure").checked = !!(source && drv === "s3" && source.insecureSkipVerify);

      $("fSftpHost").value = source && drv === "sftp" ? source.host || "" : "";
      $("fSftpPort").value = source && drv === "sftp" ? source.port || 22 : 22;
      $("fSftpUser").value = source && drv === "sftp" ? source.user || "" : "";
      $("fSftpAuth").value = source && drv === "sftp" ? source.auth || "password" : "password";
      $("fSftpBase").value = source && drv === "sftp" ? source.basePath || "/" : "/";

      $("fGdAuthMode").value = source && drv === "gdrive" ? source.authMode || "oauth" : "oauth";
      $("fGdRootId").value = source && drv === "gdrive" ? source.rootFolderId || "" : "";
      $("fGdClientId").value = source && drv === "gdrive" ? source.clientId || "" : "";

      $("fOdRegion").value = source && drv === "onedrive" ? source.region || "global" : "global";
      $("fOdTenant").value = source && drv === "onedrive" ? source.tenant || "common" : "common";
      $("fOdClientId").value = source && drv === "onedrive" ? source.clientId || "" : "";
      $("fOdRootPath").value = source && drv === "onedrive" ? source.rootPath || "" : "";

      $("fAlistUrl").value = source && drv === "alist" ? source.url || "" : "";
      $("fAlistUser").value = source && drv === "alist" ? source.user || "" : "";
      $("fAlistBase").value = source && drv === "alist" ? source.basePath || "" : "";
      $("fAlistInsecure").checked = !!(source && drv === "alist" && source.insecureSkipVerify);

      // Channel
      this.setModalChannel(source ? source.proxyType || "direct" : "direct");
      $("fProxyHost").value = source ? source.proxyHost || "" : "";
      $("fProxyPort").value = source ? source.proxyPort || 1080 : 1080;
      $("fProxyUser").value = source ? source.proxyUser || "" : "";
      $("fJumpHost").value = source ? source.sshHost || "" : "";
      $("fJumpPort").value = source ? source.sshPort || 22 : 22;
      $("fJumpUser").value = source ? source.sshUser || "" : "";
      $("fJumpAuth").value = source ? source.sshAuth || "password" : "password";
      this.syncSubFields();

      $("sourceModal").hidden = false;
      $("sName").focus();
    }

    collectModalForm() {
      const driver = document.querySelector(".driver-opt.active")?.dataset.driver || "webdav";
      const proxyType = document.querySelector(".channel-opt.active")?.dataset.channel || "direct";
      const existingId = $("sId").value;
      const existing = this.sources.find((s) => s.id === existingId);
      const id = existing ? existing.id : uid();
      const name = $("sName").value.trim() || (DRIVER_META[driver]?.label || driver);

      const source = {
        id,
        driver,
        name,
        proxyType,
        proxyHost: proxyType === "socks5" ? $("fProxyHost").value.trim() : "",
        proxyPort: proxyType === "socks5" ? Number($("fProxyPort").value) || 1080 : 1080,
        proxyUser: proxyType === "socks5" ? $("fProxyUser").value.trim() : "",
        sshHost: proxyType === "ssh" ? $("fJumpHost").value.trim() : "",
        sshPort: proxyType === "ssh" ? Number($("fJumpPort").value) || 22 : 22,
        sshUser: proxyType === "ssh" ? $("fJumpUser").value.trim() : "",
        sshAuth: proxyType === "ssh" ? $("fJumpAuth").value : "password",
        updatedAt: Date.now(),
      };

      const secrets = {
        proxyPassword: $("fProxyPass").value,
        sshPassword: $("fJumpPass").value,
        sshKey: $("fJumpKey").value.trim(),
        sshPassphrase: $("fJumpPassphrase").value,
      };

      if (driver === "webdav") {
        source.url = $("fDavUrl").value.trim();
        source.user = $("fDavUser").value.trim();
        source.basePath = $("fDavBase").value.trim();
        source.insecureSkipVerify = $("fDavInsecure").checked;
        secrets.password = $("fDavPass").value;
      } else if (driver === "s3") {
        source.endpoint = $("fS3Endpoint").value.trim();
        source.bucket = $("fS3Bucket").value.trim();
        source.region = $("fS3Region").value.trim() || "auto";
        source.prefix = $("fS3Prefix").value.trim();
        source.accessKey = $("fS3Ak").value.trim();
        source.pathStyle = $("fS3PathStyle").checked;
        source.insecureSkipVerify = $("fS3Insecure").checked;
        secrets.secretKey = $("fS3Sk").value;
      } else if (driver === "sftp") {
        source.host = $("fSftpHost").value.trim();
        source.port = Number($("fSftpPort").value) || 22;
        source.user = $("fSftpUser").value.trim();
        source.auth = $("fSftpAuth").value;
        source.basePath = $("fSftpBase").value.trim() || "/";
        secrets.password = $("fSftpPass").value;
        secrets.key = $("fSftpKey").value.trim();
        secrets.passphrase = $("fSftpPassphrase").value;
      } else if (driver === "gdrive") {
        source.authMode = $("fGdAuthMode").value;
        source.rootFolderId = $("fGdRootId").value.trim();
        source.clientId = $("fGdClientId").value.trim();
        if (existing) {
          source.apiBase = existing.apiBase || "";
          source.tokenUrl = existing.tokenUrl || "";
          source.insecureSkipVerify = !!existing.insecureSkipVerify;
        }
        secrets.clientSecret = $("fGdClientSecret").value.trim();
        secrets.refreshToken = $("fGdRefreshToken").value.trim();
        secrets.serviceAccountJson = $("fGdSaJson").value.trim();
      } else if (driver === "onedrive") {
        source.region = $("fOdRegion").value;
        source.tenant = $("fOdTenant").value.trim() || "common";
        source.clientId = $("fOdClientId").value.trim();
        source.rootPath = $("fOdRootPath").value.trim();
        if (existing) {
          source.graphBase = existing.graphBase || "";
          source.tokenUrl = existing.tokenUrl || "";
          source.insecureSkipVerify = !!existing.insecureSkipVerify;
        }
        secrets.clientSecret = $("fOdClientSecret").value.trim();
        secrets.refreshToken = $("fOdRefreshToken").value.trim();
      } else if (driver === "alist") {
        source.url = $("fAlistUrl").value.trim();
        source.user = $("fAlistUser").value.trim();
        source.basePath = $("fAlistBase").value.trim();
        source.insecureSkipVerify = $("fAlistInsecure").checked;
        secrets.password = $("fAlistPass").value;
      }

      return { source, secrets, existing };
    }

    async persistSourceSecrets(id, secrets) {
      const pairs = [
        ["pass", secrets.password],
        ["s3_sk", secrets.secretKey],
        ["sftp_key", secrets.key],
        ["sftp_passphrase", secrets.passphrase],
        ["gd_secret", secrets.clientSecret],
        ["gd_rt", secrets.refreshToken],
        ["gd_sa", secrets.serviceAccountJson],
        ["od_secret", secrets.clientSecret],
        ["od_rt", secrets.refreshToken],
        ["proxy_pw", secrets.proxyPassword],
        ["jump_pw", secrets.sshPassword],
        ["jump_key", secrets.sshKey],
        ["jump_pass", secrets.sshPassphrase],
      ];
      for (const [k, v] of pairs) {
        if (typeof v === "string" && v.length > 0) {
          await secretSet("cd_" + id + "_" + k, v);
        }
      }
    }

    async testSourceFromModal() {
      const btn = $("btnTestSource");
      const orig = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = '<i class="fa fa-spinner fa-spin"></i> 测试中…';
      try {
        const { source, secrets } = this.collectModalForm();
        const testId = "test_" + uid();
        const { driverCfg, proxyCfg } = await this.buildRuntimeConfig(source, secrets);
        this.sourceRuntimeProxy.set(testId, proxyCfg);
        await this.sendWorkerReq({ type: "source-mount", id: testId, ...driverCfg });
        const res = await this.sendWorkerReq({ type: "fs-req", id: testId, op: "test", path: "/" });
        this.worker.postMessage({ type: "source-unmount", id: testId });
        this.sourceRuntimeProxy.delete(testId);
        const count = Array.isArray(res.entries) ? res.entries.length : 0;
        toast("连接成功！根目录发现 " + count + " 项", "ok");
      } catch (err) {
        toast("连接测试失败：" + ((err && err.message) || err), "err");
      } finally {
        btn.disabled = false;
        btn.innerHTML = orig;
      }
    }

    async saveSourceFromModal() {
      const { source, secrets, existing } = this.collectModalForm();
      await this.persistSourceSecrets(source.id, secrets);
      if (existing) {
        const idx = this.sources.indexOf(existing);
        this.sources[idx] = source;
      } else {
        this.sources.push(source);
      }
      saveJson(SOURCES_KEY, this.sources);
      this.mountedSignatures.delete(source.id);
      $("sourceModal").hidden = true;
      this.renderSources();
      toast("已挂载存储源：" + source.name, "ok");
      await this.selectSourceA(source.id, "/");
    }

    async deleteSource(id) {
      if (!confirm("确定移除该存储源配置及加密凭据？")) return;
      const source = this.sources.find(item => item.id === id);
      if (source?.oauthConnection) {
        try {
          await this.oauth.request({ action: "disconnect", connection: source.oauthConnection });
        } catch (_) {
          toast("无法移除网盘授权，请联网后重试", "err");
          return;
        }
      }
      this.sources = this.sources.filter((s) => s.id !== id);
      this.favs = this.favs.filter((f) => f.sourceId !== id);
      saveJson(SOURCES_KEY, this.sources);
      saveJson(FAVS_KEY, this.favs);
      this.worker.postMessage({ type: "source-unmount", id });
      this.mountedSignatures.delete(id);
      this.cloudAccessExpiry.delete(id);
      this.expiredSources.delete(id);
      for (const k of ["pass", "s3_sk", "sftp_key", "sftp_passphrase", "gd_secret", "gd_rt", "gd_sa", "od_secret", "od_rt", "proxy_pw", "jump_pw", "jump_key", "jump_pass"]) {
        await secretRemove("cd_" + id + "_" + k);
      }
      if (this.paneA.sourceId === id) {
        this.paneA.sourceId = this.sources[0] ? this.sources[0].id : null;
        this.closeInspector();
      }
      this.renderSources();
      this.renderFavs();
      if (this.paneA.sourceId) this.loadDir("A", "/");
      toast("已移除存储源");
    }

    // =========================================================================
    // Directory Listing & Dual Pane
    // =========================================================================
    async selectSourceA(sourceId, path = "/") {
      this.paneA.sourceId = sourceId;
      this.paneA.query = "";
      $("searchInputA").value = "";
      $("welcomeView").hidden = false;
      $("welcomeView").hidden = true;
      $("explorerStage").hidden = false;
      this.closeInspector();
      this.renderVaults();
      this.renderSources();

      const v = this.getVault(sourceId);
      const src = v ? this.sources.find((s) => s.id === v.baseSourceId) : this.sources.find((s) => s.id === sourceId);
      $("vaultBanner").hidden = !v;
      if (v) {
        $("vaultBannerText").textContent =
          "零知识加密空间 · ChaCha20-Poly1305 · 底层：" + (src ? src.name : "") + " (" + v.rootPath + ")";
        $("chkRawCipherView").checked = this.vaultRawCipherView;
        $("mhTitle").textContent = "🔒 " + v.name;
        const mp = $("mhProto");
        mp.textContent = "保险柜";
        mp.className = "vault-badge-open";
        mp.hidden = false;
        $("paneChannelBadgeA").innerHTML = '<span class="dot-ok"></span> 仅内存明文 · 零知识';
      } else if (src) {
        const meta = DRIVER_META[src.driver] || { badge: src.driver, cls: "drv-webdav" };
        $("mhTitle").textContent = src.name;
        const mp = $("mhProto");
        mp.textContent = meta.badge;
        mp.className = "proto-tag " + meta.cls;
        mp.hidden = false;
        const chTxt = src.oauthConnection
          ? this.isReadOnlyCloud(src.id) ? "账号授权 · 浏览和下载" : "账号授权"
          : src.proxyType === "socks5"
            ? "SOCKS5 代理 · Rust WASM"
            : src.proxyType === "ssh"
            ? "SSH 跳板 · Rust WASM"
            : "Rust WASM 零网关直连";
        $("paneChannelBadgeA").innerHTML = '<span class="dot-ok"></span> ' + chTxt;
      }
      await this.loadDir("A", path);
    }

    async loadDir(paneKey, path) {
      const pane = paneKey === "B" ? this.paneB : this.paneA;
      if (!pane.sourceId) return;
      pane.path = path || "/";
      pane.loading = true;
      this.renderBreadcrumb(paneKey);
      this.renderPane(paneKey);
      try {
        const res = await this.fsCall(pane.sourceId, "list", { path: pane.path });
        pane.path = res.path || pane.path;
        pane.entries = Array.isArray(res.entries) ? res.entries : [];
      } catch (err) {
        pane.entries = [];
        const source = this.sources.find(item => item.id === pane.sourceId);
        if (source?.oauthConnection && /reauthorize|HTTP 401/.test(err.message || "")) this.expiredSources.add(source.id);
        else toast("加载目录失败：" + (err.message === "cloud_request_failed" ? "网盘请求失败，请重试" : err.message || err), "err");
      } finally {
        pane.loading = false;
        this.renderBreadcrumb(paneKey);
        this.renderPane(paneKey);
      }
    }

    renderBreadcrumb(paneKey) {
      const pane = paneKey === "B" ? this.paneB : this.paneA;
      const el = $(paneKey === "B" ? "breadcrumbB" : "breadcrumbA");
      const rootLabel = paneKey === "B" ? "根目录" : (this.getEntityName(pane.sourceId) || "根目录");
      const parts = (pane.path || "/").split("/").filter(Boolean);
      el.innerHTML = "";

      const addSeg = (label, targetPath, isLast) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "bc-seg" + (isLast ? " current" : "");
        btn.textContent = label;
        btn.onclick = () => this.loadDir(paneKey, targetPath);
        el.appendChild(btn);
      };
      addSeg(rootLabel, "/", parts.length === 0);
      let acc = "";
      parts.forEach((p, i) => {
        const sep = document.createElement("span");
        sep.textContent = "/";
        el.appendChild(sep);
        acc += "/" + p;
        addSeg(p, acc, i === parts.length - 1);
      });
    }

    setViewMode(mode) {
      this.viewMode = mode;
      $("btnViewList").classList.toggle("active", mode === "list");
      $("btnViewGrid").classList.toggle("active", mode === "grid");
      this.renderPane("A");
    }

    toggleDualPane(force) {
      this.dualPane = typeof force === "boolean" ? force : !this.dualPane;
      $("paneB").hidden = !this.dualPane;
      $("btnDualPane").classList.toggle("active", this.dualPane);
      if (this.dualPane) {
        if (!this.paneB.sourceId && this.sources.length) {
          this.paneB.sourceId = this.sources[Math.min(1, this.sources.length - 1)].id;
        }
        $("paneBSourceSelect").value = this.paneB.sourceId || "";
        this.loadDir("B", this.paneB.path || "/");
      }
    }

    renderPane(paneKey) {
      const pane = paneKey === "B" ? this.paneB : this.paneA;
      const host = $(paneKey === "B" ? "fileListB" : "fileListA");
      const readOnly = this.isReadOnlyCloud(pane.sourceId);
      const expired = this.expiredSources.has(pane.sourceId);
      if (paneKey === "A") {
        $("btnUploadA").hidden = $("btnMkdirA").hidden = readOnly || expired;
      }
      if (pane.loading) {
        host.innerHTML = '<div class="empty-state"><div class="spinner"></div><span>正在读取云盘目录…</span></div>';
        return;
      }
      if (expired) {
        const row = document.createElement("div");
        row.className = "oauth-expired";
        row.append("授权已失效，重新授权后即可访问文件。");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "btn btn-pri";
        button.textContent = "重新授权";
        button.onclick = () => {
          const source = this.sources.find(item => item.id === pane.sourceId);
          if (source) this.oauth.open(source.oauthProvider, source, source.driver);
        };
        row.append(button);
        host.replaceChildren(row);
        return;
      }
      const query = paneKey === "A" ? pane.query : "";
      const items = query
        ? pane.entries.filter((e) => e.name.toLowerCase().includes(query))
        : pane.entries;

      if (!items.length) {
        host.innerHTML = '<div class="empty-state"><i class="fa fa-folder-open"></i><span>当前目录为空</span></div>';
        return;
      }

      if (paneKey === "A" && this.viewMode === "grid") {
        const grid = document.createElement("div");
        grid.className = "file-grid";
        for (const item of items) {
          const ico = fileIconInfo(item);
          const card = document.createElement("div");
          card.className = "grid-card" + (pane.selected && pane.selected.path === item.path ? " selected" : "");
          card.innerHTML =
            '<div class="f-ico ' + ico.cls + '"><i class="fa ' + ico.fa + '"></i></div>' +
            '<div class="fn-text" title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + "</div>" +
            '<div class="gc-meta">' + (item.isDir ? "文件夹" : formatBytes(item.size)) + "</div>";
          card.onclick = () => this.onItemClick("A", item);
          grid.appendChild(card);
        }
        host.innerHTML = "";
        host.appendChild(grid);
        return;
      }

      const table = document.createElement("table");
      table.className = "file-table";
      table.innerHTML =
        '<thead><tr><th>名称</th><th>大小</th><th class="col-time">修改时间</th><th class="col-acts" style="text-align:right;">操作</th></tr></thead><tbody></tbody>';
      const tbody = table.querySelector("tbody");
      const other = paneKey === "A" ? this.paneB : this.paneA;
      const quickCopy = this.dualPane && other.sourceId && !this.isReadOnlyCloud(other.sourceId);
      const hasWritableSource = this.sources.some(source => !this.isReadOnlyCloud(source.id));

      for (const item of items) {
        const ico = fileIconInfo(item);
        const tr = document.createElement("tr");
        tr.className = "file-row" + (paneKey === "A" && pane.selected && pane.selected.path === item.path ? " selected" : "");
        const copyQuickBtn =
          !item.isDir && quickCopy
            ? '<button type="button" class="icon-btn js-copy-other" title="直传到另一栏"><i class="fa fa-exchange"></i></button>'
            : !item.isDir && hasWritableSource
            ? '<button type="button" class="icon-btn js-copy" title="跨源复制"><i class="fa fa-exchange"></i></button>'
            : "";
        tr.innerHTML =
          '<td><div class="fn-cell"><div class="f-ico ' + ico.cls + '"><i class="fa ' + ico.fa + '"></i></div>' +
          '<span class="fn-text" title="' + escapeHtml(item.name) + '">' + escapeHtml(item.name) + "</span></div></td>" +
          '<td class="meta-cell">' + (item.isDir ? "文件夹" : formatBytes(item.size)) + "</td>" +
          '<td class="meta-cell col-time">' + formatTime(item.modTime) + "</td>" +
          '<td class="col-acts"><div class="row-acts">' +
          (!item.isDir ? '<button type="button" class="icon-btn js-dl" title="下载"><i class="fa fa-download"></i></button>' : "") +
          copyQuickBtn +
          (readOnly ? "" : '<button type="button" class="icon-btn js-ren" title="重命名"><i class="fa fa-pencil"></i></button>' +
          '<button type="button" class="icon-btn js-del" title="删除"><i class="fa fa-trash"></i></button>') +
          "</div></td>";

        tr.onclick = (e) => {
          if (e.target.closest(".js-dl")) {
            this.downloadFile(pane.sourceId, item);
            return;
          }
          if (e.target.closest(".js-copy-other")) {
            const other = paneKey === "A" ? this.paneB : this.paneA;
            this.runCrossSourceCopy(pane.sourceId, item, other.sourceId, other.path);
            return;
          }
          if (e.target.closest(".js-copy")) {
            this.openCopyModal(pane.sourceId, item);
            return;
          }
          if (e.target.closest(".js-ren")) {
            this.promptRename(pane.sourceId, item, paneKey);
            return;
          }
          if (e.target.closest(".js-del")) {
            this.confirmDelete(pane.sourceId, item, paneKey);
            return;
          }
          this.onItemClick(paneKey, item);
        };
        tbody.appendChild(tr);
      }
      host.innerHTML = "";
      host.appendChild(table);
    }

    onItemClick(paneKey, item) {
      if (item.isDir) {
        this.loadDir(paneKey, item.path);
        return;
      }
      if (paneKey === "A") {
        this.paneA.selected = item;
        this.renderPane("A");
        this.openInspector(this.paneA.sourceId, item);
      } else {
        this.openInspector(this.paneB.sourceId, item);
      }
    }

    // =========================================================================
    // Right Preview & Inspector
    // =========================================================================
    closeInspector() {
      $("inspector").hidden = true;
      if (this.previewBlobUrl) {
        URL.revokeObjectURL(this.previewBlobUrl);
        this.previewBlobUrl = null;
      }
      this.previewEntry = null;
    }

    async openInspector(sourceId, entry) {
      this.closeInspector();
      this.previewEntry = { ...entry, _sourceId: sourceId };
      $("inspector").hidden = false;
      $("inspFileName").textContent = entry.name;
      $("inspEditorBar").hidden = true;
      $("inspPreviewBox").innerHTML = '<div class="spinner"></div>';

      const v = this.getVault(sourceId);
      const src = v ? this.sources.find((s) => s.id === v.baseSourceId) : this.sources.find((s) => s.id === sourceId);
      const drvLabel = src ? (DRIVER_META[src.driver]?.badge || src.driver) : "";
      $("inspZkCard").hidden = !v;
      if (v) {
        $("zkCloudName").textContent = entry.cloudName || entry.name;
      }
      $("inspMeta").innerHTML =
        '<div class="meta-row"><span>协议通道</span><strong>' + escapeHtml((v ? "🔒 零知识保险柜 · " : "") + drvLabel + " · Rust WASM") + "</strong></div>" +
        '<div class="meta-row"><span>大小</span><strong class="mono">' + formatBytes(entry.size) + "</strong></div>" +
        '<div class="meta-row"><span>类型</span><strong>' + escapeHtml(entry.mime || "未知文件") + "</strong></div>" +
        '<div class="meta-row"><span>修改时间</span><strong class="mono">' + formatTime(entry.modTime) + "</strong></div>" +
        '<div class="meta-row"><span>路径</span><strong class="mono">' + escapeHtml(entry.path) + "</strong></div>";

      try {
        const res = await this.fsCall(sourceId, "read", { path: entry.path, maxBytes: PREVIEW_LIMIT });
        if (!this.previewEntry || this.previewEntry.path !== entry.path) return;
        const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data || []);
        const mime = entry.mime || "application/octet-stream";

        if (isTextPreviewable(entry)) {
          const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
          $("inspPreviewBox").innerHTML = '<textarea id="inspTextEditor" class="insp-text-editor"></textarea>';
          $("inspTextEditor").value = text;
          $("inspEditorBar").hidden = this.isReadOnlyCloud(sourceId);
          $("inspTruncatedNote").hidden = !res.truncated;
        } else if (mime.startsWith("image/") || /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(entry.name)) {
          this.previewBlobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
          $("inspPreviewBox").innerHTML = '<img src="' + this.previewBlobUrl + '" alt="preview">';
        } else if (mime.startsWith("video/") || /\.(mp4|webm|mov|m4v)$/i.test(entry.name)) {
          this.previewBlobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
          $("inspPreviewBox").innerHTML = '<video controls playsinline src="' + this.previewBlobUrl + '"></video>';
        } else if (mime.startsWith("audio/") || /\.(mp3|wav|flac|ogg|m4a)$/i.test(entry.name)) {
          this.previewBlobUrl = URL.createObjectURL(new Blob([bytes], { type: mime }));
          $("inspPreviewBox").innerHTML = '<audio controls src="' + this.previewBlobUrl + '"></audio>';
        } else if (mime === "application/pdf" || /\.pdf$/i.test(entry.name)) {
          this.previewBlobUrl = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
          $("inspPreviewBox").innerHTML = '<iframe src="' + this.previewBlobUrl + '"></iframe>';
        } else {
          $("inspPreviewBox").innerHTML =
            '<div class="empty-state" style="padding:20px;"><i class="fa fa-file"></i><span>暂不支持直接预览此格式，请点击下载</span></div>';
        }
      } catch (err) {
        $("inspPreviewBox").innerHTML =
          '<div class="empty-state" style="padding:20px;"><i class="fa fa-exclamation-triangle"></i><span>' +
          escapeHtml((err && err.message) || err) +
          "</span></div>";
      }
    }

    async savePreviewText() {
      const editor = $("inspTextEditor");
      if (!editor || !this.previewEntry) return;
      const sourceId = this.previewEntry._sourceId || this.paneA.sourceId;
      const bytes = new TextEncoder().encode(editor.value);
      try {
        await this.fsCall(sourceId, "write", { path: this.previewEntry.path, data: bytes });
        toast("已保存修改到云盘：" + this.previewEntry.name, "ok");
        this.loadDir("A", this.paneA.path);
      } catch (err) {
        toast("保存失败：" + ((err && err.message) || err), "err");
      }
    }

    // =========================================================================
    // File Operations & Cross-Source Transfer Queue
    // =========================================================================
    addQueueJob(label) {
      const job = { id: uid(), label, pct: 10, status: "running", detail: "准备传输…" };
      this.queue.unshift(job);
      this.renderQueue();
      return job;
    }

    updateQueueJob(job, patch) {
      Object.assign(job, patch);
      this.renderQueue();
    }

    renderQueue() {
      const running = this.queue.filter((q) => q.status === "running");
      const badge = $("queueCountBadge");
      badge.textContent = String(running.length);
      badge.hidden = running.length === 0;
      $("mnavQueueCnt").textContent = running.length ? "(" + running.length + ")" : "";

      const ft = $("floatingTransfer");
      if (running.length > 0) {
        const cur = running[0];
        ft.hidden = false;
        $("ftLabel").textContent = cur.label + (cur.detail ? " · " + cur.detail : "");
        $("ftPct").textContent = Math.round(cur.pct) + "%";
        $("ftFill").style.width = Math.min(100, Math.round(cur.pct)) + "%";
      } else {
        ft.hidden = true;
      }

      const list = $("queueList");
      if (!this.queue.length) {
        list.innerHTML = '<div class="empty-state" style="padding:24px;">暂无传输任务</div>';
        return;
      }
      list.innerHTML = this.queue
        .map((q) => {
          const stText = q.status === "done" ? "已完成" : q.status === "err" ? "失败" : Math.round(q.pct) + "%";
          return (
            '<div class="q-item">' +
            '<div class="q-top"><span>' + escapeHtml(q.label) + "</span><span>" + stText + "</span></div>" +
            '<div class="ft-bar"><div class="ft-fill" style="width:' + (q.status === "done" ? 100 : q.pct) + '%"></div></div>' +
            '<div class="q-sub"><span>' + escapeHtml(q.detail || "") + "</span></div>" +
            "</div>"
          );
        })
        .join("");
    }

    openQueueModal() {
      this.renderQueue();
      $("queueModal").hidden = false;
    }

    async uploadFiles(sourceId, dirPath, fileList) {
      for (const file of Array.from(fileList)) {
        const job = this.addQueueJob("上传：" + file.name);
        try {
          const t0 = performance.now();
          const bytes = new Uint8Array(await file.arrayBuffer());
          this.updateQueueJob(job, { pct: 45, detail: formatBytes(bytes.byteLength) });
          await this.fsCall(sourceId, "write", { path: joinPath(dirPath, file.name), data: bytes });
          const sec = Math.max(0.05, (performance.now() - t0) / 1000);
          this.updateQueueJob(job, {
            pct: 100,
            status: "done",
            detail: formatBytes(bytes.byteLength) + " · " + formatBytes(bytes.byteLength / sec) + "/s",
          });
          toast("已上传：" + file.name, "ok");
        } catch (err) {
          this.updateQueueJob(job, { status: "err", detail: (err && err.message) || String(err) });
          toast("上传失败：" + ((err && err.message) || err), "err");
        }
      }
      this.loadDir("A", this.paneA.path);
    }

    async downloadFile(sourceId, entry) {
      const job = this.addQueueJob("下载：" + entry.name);
      try {
        const t0 = performance.now();
        this.updateQueueJob(job, { pct: 35, detail: "Rust WASM 直连读取中…" });
        const res = await this.fsCall(sourceId, "read", { path: entry.path, maxBytes: 0 });
        const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data || []);
        const sec = Math.max(0.05, (performance.now() - t0) / 1000);
        triggerDownload(new Blob([bytes], { type: entry.mime || "application/octet-stream" }), entry.name);
        this.updateQueueJob(job, {
          pct: 100,
          status: "done",
          detail: formatBytes(bytes.byteLength) + " · " + formatBytes(bytes.byteLength / sec) + "/s",
        });
        toast("已下载：" + entry.name, "ok");
      } catch (err) {
        this.updateQueueJob(job, { status: "err", detail: (err && err.message) || String(err) });
        toast("下载失败：" + ((err && err.message) || err), "err");
      }
    }

    openCopyModal(srcSourceId, entry) {
      this.copyPending = { srcSourceId, entry };
      $("copySrcLabel").textContent = this.getEntityName(srcSourceId) + " : " + entry.path;
      const allTargets = [
        ...this.sources.filter(s => !this.isReadOnlyCloud(s.id)).map((s) => ({ id: s.id, label: s.name })),
        ...this.vaults
          .filter((v) => this.unlockedVaults.has(v.id))
          .map((v) => ({ id: v.id, label: "🔒 " + v.name + "（自动加密）" })),
      ];
      if (!allTargets.length) {
        toast("请添加一个可写入的目标云盘", "err");
        return;
      }
      const sel = $("copyDstSource");
      sel.innerHTML = allTargets
        .map((t) => '<option value="' + escapeHtml(t.id) + '">' + escapeHtml(t.label) + "</option>")
        .join("");
      const other = allTargets.find((t) => t.id !== srcSourceId);
      if (other) sel.value = other.id;
      $("copyDstDir").value = "/";
      $("copyModal").hidden = false;
    }

    async submitCrossCopy() {
      if (!this.copyPending) return;
      const { srcSourceId, entry } = this.copyPending;
      const dstSourceId = $("copyDstSource").value;
      const dstDir = $("copyDstDir").value.trim() || "/";
      $("copyModal").hidden = true;
      await this.runCrossSourceCopy(srcSourceId, entry, dstSourceId, dstDir);
    }

    async runCrossSourceCopy(srcSourceId, entry, dstSourceId, dstDir) {
      const label = "跨源流式直传：" + this.getEntityName(srcSourceId) + " → " + this.getEntityName(dstSourceId) + " (" + entry.name + ")";
      const job = this.addQueueJob(label);
      try {
        const t0 = performance.now();
        this.updateQueueJob(job, { pct: 25, detail: "读取源端数据…" });
        const res = await this.fsCall(srcSourceId, "read", { path: entry.path, maxBytes: 0 });
        const bytes = res.data instanceof Uint8Array ? res.data : new Uint8Array(res.data || []);
        this.updateQueueJob(job, { pct: 68, detail: "写入目标云盘 (" + formatBytes(bytes.byteLength) + ")…" });
        await this.fsCall(dstSourceId, "write", { path: joinPath(dstDir, entry.name), data: bytes });
        const sec = Math.max(0.05, (performance.now() - t0) / 1000);
        this.updateQueueJob(job, {
          pct: 100,
          status: "done",
          detail: formatBytes(bytes.byteLength) + " · " + formatBytes(bytes.byteLength / sec) + "/s · 零服务端",
        });
        toast("跨源直传完成：" + entry.name, "ok");
        if (this.dualPane && this.paneB.sourceId === dstSourceId) this.loadDir("B", this.paneB.path);
        if (this.paneA.sourceId === dstSourceId) this.loadDir("A", this.paneA.path);
      } catch (err) {
        this.updateQueueJob(job, { status: "err", detail: (err && err.message) || String(err) });
        toast("跨源直传失败：" + ((err && err.message) || err), "err");
      }
    }

    async promptMkdir(paneKey) {
      const pane = paneKey === "B" ? this.paneB : this.paneA;
      if (!pane.sourceId) return;
      const name = prompt("新建文件夹名称：");
      if (!name || !name.trim()) return;
      try {
        await this.fsCall(pane.sourceId, "mkdir", { path: joinPath(pane.path, name.trim()) });
        toast("已创建文件夹：" + name.trim(), "ok");
        this.loadDir(paneKey, pane.path);
      } catch (err) {
        toast("创建失败：" + ((err && err.message) || err), "err");
      }
    }

    async promptRename(sourceId, entry, paneKey = "A") {
      const newName = prompt("输入新名称：", entry.name);
      if (!newName || !newName.trim() || newName.trim() === entry.name) return;
      const parent = entry.path.slice(0, entry.path.lastIndexOf("/")) || "/";
      const dst = joinPath(parent, newName.trim());
      try {
        await this.fsCall(sourceId, "rename", { path: entry.path, to: dst });
        toast("已重命名为：" + newName.trim(), "ok");
        this.closeInspector();
        this.loadDir(paneKey, paneKey === "B" ? this.paneB.path : this.paneA.path);
      } catch (err) {
        toast("重命名失败：" + ((err && err.message) || err), "err");
      }
    }

    async confirmDelete(sourceId, entry, paneKey = "A") {
      if (!confirm("确定删除「" + entry.name + "」？")) return;
      try {
        await this.fsCall(sourceId, "delete", { path: entry.path });
        toast("已删除：" + entry.name, "ok");
        this.closeInspector();
        this.loadDir(paneKey, paneKey === "B" ? this.paneB.path : this.paneA.path);
      } catch (err) {
        toast("删除失败：" + ((err && err.message) || err), "err");
      }
    }

    // =========================================================================
    // SSH Host Key Verification Modal
    // =========================================================================
    promptHostKey(info) {
      return new Promise((resolve) => {
        this.hostKeyResolve = resolve;
        $("hkHost").textContent = info.host + ":" + info.port;
        $("hkAlg").textContent = info.algorithm || "ssh";
        $("hkFp").textContent = info.fingerprint || "";
        $("hkWarnTitle").textContent = info.changed
          ? "⚠️ 警告：主机密钥指纹已变更，请核实后再继续"
          : "首次连接该主机，请核对 SSH 密钥指纹";
        $("hostKeyModal").hidden = false;
      });
    }

    resolveHostKey(trusted, save) {
      $("hostKeyModal").hidden = true;
      const r = this.hostKeyResolve;
      this.hostKeyResolve = null;
      if (r) r({ trusted, save });
    }
  }

  window.__cloudDriveApp = new CloudDriveApp();
})();
