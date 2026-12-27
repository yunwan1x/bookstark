/* BookStark QR Studio — 100% Offline QR Generator, Wi-Fi Card, Batch ZIP & Decoder */
(function () {
  "use strict";

  const $ = (id) => document.getElementById(id);
  const cardWidth = 1400, cardHeight = 1820, exportSize = 2048;

  function toast(msg, kind = "info") {
    // Stacking stale notices obscures the decoded text on narrow screens.
    $("toastRoot").textContent = "";
    const el = document.createElement("div");
    el.className = "toast " + (kind === "ok" ? "ok" : kind === "err" ? "err" : "");
    el.textContent = msg;
    $("toastRoot").appendChild(el);
    setTimeout(() => {
      el.style.opacity = "0";
      el.style.transition = "opacity .25s";
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function escapeXml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function escapeWifiField(s) {
    return String(s || "").replace(/([\\;,:"])/g, "\\$1");
  }

  function wifiFields(rawText) {
    const fields = {};
    // Only unescaped semicolons end fields. "shop:guest" is a single SSID.
    for (const field of rawText.slice(5).match(/(?:\\.|[^;\\])+/g) || []) {
      const key = field[0].toUpperCase();
      if (field[1] === ":" && "STP".includes(key)) fields[key] = field.slice(2).replace(/\\(.)/g, "$1");
    }
    return fields;
  }

  // RFC 2426 TEXT escaping applies to individual values, not structural separators.
  function escapeVCardText(value) {
    return value.replace(/[\\;,]/g, "\\$&").replace(/\r\n?|\n/g, "\\n");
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

  function loadSvgImage(svg) {
    const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml;charset=utf-8" }));
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("无法读取二维码图像"));
      img.src = url;
    }).finally(() => URL.revokeObjectURL(url));
  }

  // Built-in crisp center SVG icons
  const BUILTIN_LOGOS = {
    wifi: '<path d="M12 18.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zm-4.24-3.18a6 6 0 0 1 8.48 0l-1.41 1.41a4 4 0 0 0-5.66 0l-1.41-1.41zm-3.54-3.54a11 11 0 0 1 15.56 0l-1.42 1.42a9 9 0 0 0-12.72 0l-1.42-1.42zm-3.53-3.53a16 16 0 0 1 22.62 0l-1.41 1.41a14 14 0 0 0-19.8 0L.69 8.25z" fill="#2563eb"/>',
    star: '<path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z" fill="#f59e0b"/>',
    link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" stroke="#2563eb" stroke-width="2.2" stroke-linecap="round" fill="none"/>',
  };

  class QrStudioApp {
    constructor() {
      this.mode = "single"; // single | wifi-card | batch | decode
      this.contentType = "wifi"; // url | wifi | vcard | text | mail
      this.dotStyle = "rounded"; // square | rounded | dots
      this.eccLevel = "H";
      this.logoMode = "wifi"; // none | wifi | star | link | custom
      this.customLogoDataUrl = "";
      this.logoRequest = 0;
      this.decodeHistory = [];
      this.camStream = null;
      this.camRaf = 0;
      this.scanRequest = 0;

      this.initUI();
      this.render();
    }

    initUI() {
      // Top mode buttons
      document.querySelectorAll(".mode-btn").forEach((btn) => {
        btn.onclick = () => this.setMode(btn.dataset.mode);
      });

      // Content type pills
      document.querySelectorAll(".type-pill").forEach((btn) => {
        btn.onclick = () => this.setContentType(btn.dataset.type);
      });

      // Visual style controls
      document.querySelectorAll(".dot-opt").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll(".dot-opt").forEach((b) => b.classList.toggle("active", b === btn));
          this.dotStyle = btn.dataset.dot;
          this.render();
        };
      });
      document.querySelectorAll(".ecc-opt").forEach((btn) => {
        btn.onclick = () => {
          document.querySelectorAll(".ecc-opt").forEach((b) => b.classList.toggle("active", b === btn));
          this.eccLevel = btn.dataset.ecc;
          this.render();
        };
      });
      document.querySelectorAll(".logo-opt").forEach((btn) => {
        btn.onclick = () => {
          this.selectLogo(btn.dataset.logo);
          this.render();
        };
      });
      $("btnUploadLogo").onclick = () => $("inLogoFile").click();
      $("inLogoFile").onchange = async (e) => {
        const f = e.target.files && e.target.files[0];
        if (!f) return;
        e.target.value = "";
        const request = ++this.logoRequest;
        try {
          const data = await new Promise((resolve, reject) => {
            const r = new FileReader();
            r.onload = () => resolve(r.result);
            r.onerror = r.onabort = reject;
            r.readAsDataURL(f);
          });
          if (request !== this.logoRequest) return;
          const image = new Image();
          image.src = data;
          await image.decode();
          if (request !== this.logoRequest) return;
          this.customLogoDataUrl = data;
          this.selectLogo("custom");
          this.render();
          toast("已嵌入自定义 Logo：" + f.name, "ok");
        } catch (_) {
          if (request === this.logoRequest) toast("无法读取 Logo，请选择有效的图片", "err");
        }
      };

      // Wi-Fi password eye
      $("btnToggleWifiPw").onclick = () => {
        const inp = $("inWifiPass");
        inp.type = inp.type === "password" ? "text" : "password";
      };

      // Mail and SMS share controls but have independent, in-memory drafts.
      const drafts = new Map();
      let kind = $("inMsgKind").value || "mailto";
      const switchMessage = () => {
        const next = $("inMsgKind").value;
        if (next === kind) return;
        drafts.set(kind, {to: $("inMsgTo").value, body: $("inMsgBody").value});
        kind = next;
        const draft = drafts.get(kind);
        $("inMsgTo").value = draft?.to || "";
        $("inMsgBody").value = draft?.body || "";
        const sms = kind === "smsto";
        $("inMsgTo").inputMode = sms ? "tel" : "email";
        $("msgRecipientLabel").textContent = $("inMsgTo").placeholder = sms ? "手机号" : "收件邮箱";
        $("msgBodyLabel").textContent = sms ? "短信内容" : "邮件主题";
        this.render();
      };
      $("inMsgKind").addEventListener("input", switchMessage);
      $("inMsgKind").addEventListener("change", switchMessage);

      // Live re-render on any input change
      const liveIds = [
        "inUrl", "inUrlTitle", "inWifiSsid", "inWifiAuth", "inWifiPass", "inWifiTitle", "inWifiHidden",
        "inVcName", "inVcTitle", "inVcOrg", "inVcPhone", "inVcEmail", "inVcUrl",
        "inText", "inMsgTo", "inMsgBody",
        "inFgColor", "inBgColor", "inUseGrad", "inGradColor", "inShowCard",
      ];
      for (const id of liveIds) {
        const el = $(id);
        if (!el) continue;
        el.addEventListener("input", () => this.render());
        el.addEventListener("change", () => this.render());
      }

      // Export actions
      $("btnDownloadPng").onclick = () => this.exportPng();
      $("btnDownloadSvg").onclick = () => this.exportSvg();
      $("btnCopyPng").onclick = () => this.copyPngToClipboard();
      $("btnPrintCard").onclick = () => {
        if (this.currentSvg) window.print();
      };

      // Quick dropzone & Decode view
      const wireDrop = (zoneEl, fileInputEl) => {
        zoneEl.onclick = () => fileInputEl.click();
        fileInputEl.onchange = (e) => {
          const f = e.target.files && e.target.files[0];
          if (f) this.decodeImageFile(f);
          e.target.value = "";
        };
        zoneEl.addEventListener("dragover", (e) => { e.preventDefault(); zoneEl.classList.add("dragover"); });
        zoneEl.addEventListener("dragleave", () => zoneEl.classList.remove("dragover"));
        zoneEl.addEventListener("drop", (e) => {
          e.preventDefault();
          zoneEl.classList.remove("dragover");
          const f = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
          if (f) this.decodeImageFile(f);
        });
      };
      wireDrop($("quickDropZone"), $("quickDecodeFile"));
      wireDrop($("decodeDropArea"), $("decodeFileInput"));
      $("btnClearHistory").onclick = () => {
        this.stopCamera();
        this.decodeHistory = [];
        this.renderDecodeHistory();
        $("decodeResultBox").innerHTML = '<div class="decode-empty">已清空本次识别记录</div>';
        $("decodeDropArea").focus();
      };

      // Global Ctrl+V image paste decode
      document.addEventListener("paste", (e) => {
        const items = e.clipboardData && e.clipboardData.items;
        if (!items) return;
        for (const it of items) {
          if (it.type && it.type.startsWith("image/")) {
            const file = it.getAsFile();
            if (file) {
              e.preventDefault();
              this.decodeImageFile(file);
              return;
            }
          }
        }
      });

      // Batch controls
      $("batchInput").addEventListener("input", () => {
        $("batchGrid").innerHTML = '<div class="pop-tip">内容已更新，请重新预览。</div>';
      });
      $("btnBatchRender").onclick = () => this.renderBatch();
      $("btnBatchZip").onclick = async () => {
        const button = $("btnBatchZip");
        if (button.disabled) return;
        button.disabled = true;
        const label = button.innerHTML;
        button.textContent = "正在打包…";
        try {
          await this.downloadBatchZip();
        } catch (err) {
          toast("批量打包失败：" + err.message, "err");
        } finally {
          button.innerHTML = label;
          button.disabled = false;
        }
      };

      // Camera scan controls
      if (window.BookStarkTakePhoto) $("camLabel").textContent = "拍照识别二维码";
      $("btnStartCam").onclick = () => this.startCamera();
      $("btnStopCam").onclick = () => this.stopCamera();
      document.addEventListener("visibilitychange", () => {
        if (document.hidden && (this.camStream || $("btnStartCam").disabled)) this.stopCamera();
      });
      window.addEventListener?.("pagehide", () => this.stopCamera());
    }

    setMode(mode) {
      if (this.mode === "decode" && mode !== "decode") this.stopCamera();
      this.mode = mode;
      document.querySelectorAll(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
      const isStudio = mode === "single" || mode === "wifi-card";
      $("studioView").hidden = !isStudio;
      $("batchView").hidden = mode !== "batch";
      $("decodeView").hidden = mode !== "decode";
      if (mode === "wifi-card") {
        $("inShowCard").checked = true;
        this.setContentType("wifi");
      } else if (mode === "batch") {
        this.renderBatch();
      }
    }

    selectLogo(mode) {
      ++this.logoRequest;
      this.logoMode = mode;
      document.querySelectorAll(".logo-opt").forEach((b) => b.classList.toggle("active", b.dataset.logo === mode));
      $("btnUploadLogo").classList.toggle("active", mode === "custom");
    }

    setContentType(type) {
      this.contentType = type;
      document.querySelectorAll(".type-pill").forEach((b) => b.classList.toggle("active", b.dataset.type === type));
      document.querySelectorAll(".type-pane").forEach((el) => (el.hidden = el.dataset.tpane !== type));
      if (this.logoMode !== "custom") {
        this.selectLogo(type === "wifi" ? "wifi" : "none");
      }
      this.render();
    }

    buildPayload() {
      switch (this.contentType) {
        case "url": {
          const url = $("inUrl").value.trim();
          return {
            text: url,
            cardTitle: $("inUrlTitle").value.trim() || "扫码访问链接",
            mainLabel: url.replace(/^https?:\/\//, "").slice(0, 32),
            subLabel: "手机相机扫码即刻打开网页",
          };
        }
        case "wifi": {
          const ssid = $("inWifiSsid").value;
          const auth = $("inWifiAuth").value;
          const pass = auth === "nopass" ? "" : $("inWifiPass").value;
          const hidden = $("inWifiHidden").checked;
          const text =
            "WIFI:T:" + auth + ";S:" + escapeWifiField(ssid) +
            (pass ? ";P:" + escapeWifiField(pass) : "") +
            (hidden ? ";H:true" : "") + ";;";
          return {
            text,
            cardTitle: $("inWifiTitle").value.trim() || "欢迎连接高速 Wi-Fi",
            mainLabel: ssid,
            subLabel: "手机相机扫码即刻连网 · 无需手动输入密码",
          };
        }
        case "vcard": {
          const name = $("inVcName").value.trim() || "联系人";
          const org = $("inVcOrg").value.trim();
          const title = $("inVcTitle").value.trim();
          // TEL and URL are single-line values, not vCard TEXT properties.
          const phone = $("inVcPhone").value.replace(/[\r\n]/g, "").trim();
          const email = $("inVcEmail").value.trim();
          const url = $("inVcUrl").value.replace(/[\r\n]/g, "").trim();
          const encodedName = escapeVCardText(name);
          const lines = ["BEGIN:VCARD", "VERSION:3.0", "FN:" + encodedName, "N:;" + encodedName + ";;;"];
          if (org) lines.push("ORG:" + escapeVCardText(org));
          if (title) lines.push("TITLE:" + escapeVCardText(title));
          if (phone) lines.push("TEL;TYPE=CELL:" + phone);
          if (email) lines.push("EMAIL:" + escapeVCardText(email));
          if (url) lines.push("URL:" + url);
          lines.push("END:VCARD");
          return {
            text: lines.join("\r\n") + "\r\n",
            cardTitle: "电子名片 · 扫码保存联系人",
            mainLabel: name + (title ? " · " + title : ""),
            subLabel: [org, phone].filter(Boolean).join(" · ") || "vCard 3.0 标准名片",
          };
        }
        case "mail": {
          const kind = $("inMsgKind").value;
          const to = $("inMsgTo").value.trim();
          const body = $("inMsgBody").value.trim();
          const text = !to ? "" : kind === "mailto"
              ? "mailto:" + to + (body ? "?subject=" + encodeURIComponent(body) : "")
              : "SMSTO:" + to + ":" + body;
          return {
            text,
            cardTitle: kind === "mailto" ? "扫码发送邮件" : "扫码发送短信",
            mainLabel: to || "未填写收件人",
            subLabel: body || "手机扫码快速发送",
          };
        }
        default: {
          const t = $("inText").value;
          return {
            text: t,
            cardTitle: "扫码查看文本内容",
            mainLabel: t.split("\n")[0].slice(0, 26),
            subLabel: "100% 本地离线生成 · UTF-8",
          };
        }
      }
    }

    buildQrSvg(text, opts = {}) {
      const mat = window.QREngine.createMatrix(text, opts.ecc || this.eccLevel);
      const n = mat.size;
      const quiet = 4;
      const total = n + quiet * 2;
      const fg = opts.fg || $("inFgColor").value || "#1e3a8a";
      const bg = opts.bg || $("inBgColor").value || "#ffffff";
      const useGrad = opts.useGrad !== undefined ? opts.useGrad : $("inUseGrad").checked;
      const grad2 = opts.grad2 || $("inGradColor").value || "#2563eb";
      const style = opts.style || this.dotStyle;
      const logoMode = opts.logoMode !== undefined ? opts.logoMode : this.logoMode;

      // Fragment IDs are shared by all inline SVGs, even in hidden modes.
      const gradient = Number.isInteger(opts.row) ? "batchGrad-" + opts.row : "qrGrad";
      const fillRef = useGrad ? "url(#" + gradient + ")" : fg;
      const defs = useGrad
        ? `<defs><linearGradient id="${gradient}" x1="0%" y1="0%" x2="100%" y2="100%"><stop offset="0%" stop-color="${escapeXml(fg)}"/><stop offset="100%" stop-color="${escapeXml(grad2)}"/></linearGradient></defs>`
        : "";

      // Clear center region if logo is enabled (~18% width -> ~3.2% area, well within ECC-H 30%)
      const hasLogo = logoMode !== "none" && (logoMode !== "custom" || Boolean(this.customLogoDataUrl));
      const logoModules = hasLogo ? Math.max(5, Math.floor(n * 0.18) | 1) : 0;
      const logoStart = Math.floor((n - logoModules) / 2);
      const logoEnd = logoStart + logoModules;

      const isFinder = (r, c) =>
        (r < 7 && c < 7) || (r < 7 && c >= n - 7) || (r >= n - 7 && c < 7);

      let shapes = "";
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!mat.isDark(r, c)) continue;
          if (hasLogo && r >= logoStart && r < logoEnd && c >= logoStart && c < logoEnd) continue;
          const x = c + quiet;
          const y = r + quiet;
          if (isFinder(r, c)) {
            shapes += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fillRef}"/>`;
          } else if (style === "dots") {
            shapes += `<circle cx="${(x + 0.5).toFixed(2)}" cy="${(y + 0.5).toFixed(2)}" r="0.46" fill="${fillRef}"/>`;
          } else if (style === "rounded") {
            shapes += `<rect x="${x}" y="${y}" width="1.01" height="1.01" rx="0.2" fill="${fillRef}"/>`;
          } else {
            shapes += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${fillRef}"/>`;
          }
        }
      }

      let logoSvg = "";
      if (hasLogo) {
        const lx = logoStart + quiet;
        const ly = logoStart + quiet;
        const lw = logoModules;
        logoSvg += `<rect x="${(lx - 0.35).toFixed(2)}" y="${(ly - 0.35).toFixed(2)}" width="${(lw + 0.7).toFixed(2)}" height="${(lw + 0.7).toFixed(2)}" rx="${(lw * 0.22).toFixed(2)}" fill="${escapeXml(bg)}"/>`;
        if (logoMode === "custom" && this.customLogoDataUrl) {
          logoSvg += `<image href="${this.customLogoDataUrl}" x="${(lx + 0.2).toFixed(2)}" y="${(ly + 0.2).toFixed(2)}" width="${(lw - 0.4).toFixed(2)}" height="${(lw - 0.4).toFixed(2)}" preserveAspectRatio="xMidYMid slice"/>`;
        } else if (BUILTIN_LOGOS[logoMode]) {
          const pad = lw * 0.16;
          logoSvg += `<svg x="${(lx + pad).toFixed(2)}" y="${(ly + pad).toFixed(2)}" width="${(lw - pad * 2).toFixed(2)}" height="${(lw - pad * 2).toFixed(2)}" viewBox="0 0 24 24">${BUILTIN_LOGOS[logoMode]}</svg>`;
        }
      }

      return `<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="1120" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges">${defs}<rect width="${total}" height="${total}" fill="${escapeXml(bg)}"/>${shapes}${logoSvg}</svg>`;
    }

    render() {
      const openWifi = $("inWifiAuth").value === "nopass";
      $("wifiPasswordField").hidden = openWifi;
      if (openWifi) $("inWifiPass").type = "password";
      this.currentSvg = "";
      try {
        const payload = this.buildPayload();
        this.currentPayload = payload;
        const showCard = $("inShowCard").checked;
        if (this.mode === "wifi-card" && (!showCard || this.contentType !== "wifi")) this.setMode("single");
        $("pngSize").textContent = showCard ? cardWidth + " × " + cardHeight : exportSize + " × " + exportSize;
        $("printLabel").textContent = showCard ? "打印桌牌" : "打印二维码";
        const frame = $("printCardWrap");
        frame.classList.toggle("plain-qr", !showCard);
        $("cardHeader").hidden = !showCard;
        $("cardFooter").hidden = !showCard;
        $("cardHeader").textContent = payload.cardTitle;
        $("cardMainLabel").textContent = payload.mainLabel;
        $("cardSubLabel").textContent = payload.subLabel;

        if (!payload.text || (this.contentType === "wifi" && !payload.mainLabel)) {
          const label = {wifi: "网络名称", url: "目标网址", text: "文本内容",
            mail: $("inMsgKind").value === "smsto" ? "手机号" : "收件邮箱"}[this.contentType];
          $("qrSvgHost").textContent = "请输入" + label;
        } else {
          this.currentSvg = this.buildQrSvg(payload.text);
          $("qrSvgHost").innerHTML = this.currentSvg;
        }
      } catch (err) {
        $("qrSvgHost").innerHTML = '<div style="color:#ef4444;font-size:12px;padding:24px;">内容过长或无法编码</div>';
      }
      for (const id of ["btnDownloadPng", "btnDownloadSvg", "btnCopyPng", "btnPrintCard"]) {
        $(id).disabled = !this.currentSvg;
      }
      $("msgError").textContent = this.contentType === "mail" && !this.currentSvg ? $("qrSvgHost").textContent : "";
    }

    async renderToCanvas(size = exportSize) {
      const svg = this.currentSvg;
      if (!svg) throw new Error("请先生成有效的二维码");
      const payload = this.currentPayload;
      const showCard = $("inShowCard").checked;
      const canvas = document.createElement("canvas");
      const img = await loadSvgImage(svg);

      if (!showCard) {
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, size, size);
        return canvas;
      }

      // Render high-res print-ready Wi-Fi / Info Card
      const w = cardWidth;
      const h = cardHeight;
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);

      const grad = ctx.createLinearGradient(0, 0, 0, 260);
      grad.addColorStop(0, "#eff6ff");
      grad.addColorStop(1, "#ffffff");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, 260);

      ctx.fillStyle = "#1e293b";
      ctx.font = 'bold 56px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.textAlign = "center";
      ctx.fillText(payload.cardTitle, w / 2, 150, w - 120);

      const qrSize = 1120;
      ctx.drawImage(img, (w - qrSize) / 2, 260, qrSize, qrSize);

      ctx.fillStyle = "#0f172a";
      ctx.font = 'bold 68px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(payload.mainLabel, w / 2, 1520, w - 120);

      ctx.fillStyle = "#64748b";
      ctx.font = '40px -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif';
      ctx.fillText(payload.subLabel, w / 2, 1620, w - 120);

      return canvas;
    }

    async renderPng(size) {
      const canvas = await this.renderToCanvas(size);
      return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("无法生成 PNG")), "image/png");
      });
    }

    async exportPng(message = "已导出高清 PNG", payload = this.currentPayload, png = this.renderPng(exportSize)) {
      try {
        const name = (payload.mainLabel || "qrcode").replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "_").slice(0, 32);
        triggerDownload(await png, "qr-" + name + ".png");
        toast(message, "ok");
      } catch (err) {
        toast("PNG 导出失败：" + err.message, "err");
      }
    }

    exportSvg() {
      if (!this.currentSvg) {
        toast("请先生成有效的二维码", "err");
        return;
      }
      const blob = new Blob([this.currentSvg], { type: "image/svg+xml;charset=utf-8" });
      triggerDownload(blob, "qrcode.svg");
      toast("已导出矢量 SVG", "ok");
    }

    async copyPngToClipboard() {
      if (!this.currentSvg) {
        toast("请先生成有效的二维码", "err");
        return;
      }
      if (window.isSecureContext === false) {
        return this.exportPng("当前页面不在安全上下文，无法复制图片，已改为下载 PNG");
      }
      if (typeof navigator.clipboard?.write !== "function" || typeof ClipboardItem === "undefined") {
        return this.exportPng("当前浏览器不支持写入图片剪贴板，已改为下载 PNG");
      }
      const payload = this.currentPayload;
      const png = this.renderPng(1024);
      // Permission can be denied before ClipboardItem consumes its promise.
      png.catch(() => {});
      try {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": png })]);
        toast("已复制二维码图片到剪贴板", "ok");
      } catch (err) {
        const reason = err?.name === "NotAllowedError" ? "浏览器未允许写入图片剪贴板" : "图片复制失败";
        return this.exportPng(reason + "，已改为下载 PNG", payload, png);
      }
    }

    // =========================================================================
    // Batch Generator + Offline ZIP
    // =========================================================================
    parseBatchLines() {
      return $("batchInput")
        .value.split("\n")
        .map((l, i) => ({line: l.trim(), row: i + 1}))
        .filter(({line}) => line)
        .map(({line, row}, i) => {
          const comma = line.indexOf(",");
          // A comma inside a URI or an escaped Wi-Fi SSID is part of the payload.
          const structured = /^[a-z][a-z0-9+.-]*:/i.test(line);
          if (comma > 0 && comma < 32 && !structured) {
            return { row, name: line.slice(0, comma).trim(), content: line.slice(comma + 1).trim() };
          }
          return { row, name: "qr_" + String(i + 1).padStart(2, "0"), content: line };
        });
    }

    batchSvg(item, appearance) {
      if (!item.content) throw new Error("第 " + item.row + " 行内容为空，请填写后重试");
      try {
        return this.buildQrSvg(item.content, { ...appearance, logoMode: "none", row: item.row });
      } catch (_) {
        throw new Error("第 " + item.row + " 行内容过长或无法编码，请修改后重试");
      }
    }

    renderBatch() {
      const items = this.parseBatchLines();
      const grid = $("batchGrid");
      grid.innerHTML = "";
      for (const item of items) {
        const card = document.createElement("div");
        card.className = "batch-card";
        try {
          card.innerHTML =
            this.batchSvg(item) +
            "<strong>" + escapeXml(item.name) + "</strong>" +
            "<small>" + escapeXml(item.content.slice(0, 48)) + "</small>";
        } catch (err) {
          card.classList.add("invalid");
          card.innerHTML = "<strong>" + escapeXml(err.message) + "</strong><small>" + escapeXml(item.name) + "</small>";
        }
        grid.appendChild(card);
      }
    }

    async downloadBatchZip() {
      const items = this.parseBatchLines();
      if (!items.length) {
        toast("请先输入至少一行内容", "err");
        return;
      }
      // Keep the whole batch on the settings selected at click time. The
      // user can edit the next batch while the browser encodes these PNGs.
      const appearance = {
        ecc: this.eccLevel, style: this.dotStyle,
        fg: $("inFgColor").value, bg: $("inBgColor").value,
        useGrad: $("inUseGrad").checked, grad2: $("inGradColor").value,
      };
      const stems = items.map((item, i) =>
        item.name.replace(/[^a-zA-Z0-9\u4e00-\u9fa5_-]/g, "_") || ("qr_" + (i + 1))
      );
      // Do not overwrite another entry or take a suffix explicitly requested by a later row.
      const requested = new Set(stems.map((stem) => stem.toLowerCase()));
      const used = new Set();
      const nextSuffix = new Map();
      const files = {};
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        const svg = this.batchSvg(item, appearance);
        const img = await loadSvgImage(svg);
        const c = document.createElement("canvas");
        c.width = 1024;
        c.height = 1024;
        c.getContext("2d").drawImage(img, 0, 0, 1024, 1024);
        const pngBlob = await new Promise((resolve, reject) => c.toBlob(
          (blob) => blob ? resolve(blob) : reject(new Error("无法生成 PNG")), "image/png"
        ));
        const base = stems[i];
        const baseKey = base.toLowerCase();
        let stem = base;
        if (used.has(baseKey)) {
          let suffix = nextSuffix.get(baseKey) || 2;
          do {
            stem = base + "_" + suffix++;
          } while (used.has(stem.toLowerCase()) || requested.has(stem.toLowerCase()));
          nextSuffix.set(baseKey, suffix);
        }
        used.add(stem.toLowerCase());
        files[stem + ".png"] = new Uint8Array(await pngBlob.arrayBuffer());
      }
      const zipped = window.QREngine.zipFiles(files);
      const count = Object.keys(files).length;
      triggerDownload(new Blob([zipped], { type: "application/zip" }), "qrcodes-batch-" + count + ".zip");
      toast("已打包下载 " + count + " 张高清二维码 ZIP", "ok");
    }

    // =========================================================================
    // Offline Decoder (Image File / Paste / Camera)
    // =========================================================================
    async decodeImageFile(file) {
      this.setMode("decode");
      this.stopCamera();
      const request = this.scanRequest;
      const box = $("decodeResultBox");
      box.innerHTML = '<div class="decode-empty">正在识别图片…</div>';
      const pending = box.firstElementChild;
      const url = URL.createObjectURL(file);
      try {
        const img = await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res(im);
          im.onerror = () => rej(new Error("无法读取图片"));
          im.src = url;
        });
        if (request !== this.scanRequest) return;
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        const ctx = c.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        let decoded = window.QREngine.decodeRGBA(imgData.data, w, h);
        if (!decoded || !decoded.data) {
          // Fallback pass: boost colored/gradient QR modules to high-contrast B&W
          const d = new Uint8ClampedArray(imgData.data);
          for (let i = 0; i < d.length; i += 4) {
            const minCh = Math.min(d[i], d[i + 1], d[i + 2]);
            const v = minCh < 165 ? 0 : 255;
            d[i] = d[i + 1] = d[i + 2] = v;
            d[i + 3] = 255;
          }
          decoded = window.QREngine.decodeRGBA(d, w, h);
        }
        if (!decoded || !decoded.data) {
          toast("未能从图片中识别出二维码，请尝试更清晰的图片", "err");
          $("decodeResultBox").innerHTML = '<div class="decode-empty">未检测到有效二维码</div>';
          return;
        }
        this.showDecodedResult(decoded.data);
      } catch (err) {
        if (request !== this.scanRequest) return;
        box.innerHTML = '<div class="decode-empty">无法读取图片，请选择有效的二维码图片</div>';
        toast("解码失败：" + err.message, "err");
      } finally {
        if (request !== this.scanRequest && pending.isConnected) pending.textContent = "已取消识别";
        URL.revokeObjectURL(url);
      }
    }

    showDecodedResult(rawText) {
      if (!this.decodeHistory.includes(rawText)) {
        this.decodeHistory.unshift(rawText);
        if (this.decodeHistory.length > 20) this.decodeHistory.pop();
      }
      this.renderDecodeHistory();

      const box = $("decodeResultBox");
      let kindLabel = "纯文本";
      let structuredHtml = "";
      let extraBtn = "";

      if (/^https?:\/\//i.test(rawText)) {
        kindLabel = "网址链接";
        extraBtn = '<a class="btn btn-pri btn-xs" href="' + escapeXml(rawText) + '" target="_blank" rel="noopener"><i class="fa fa-external-link"></i> 打开链接</a>';
      } else if (/^WIFI:/i.test(rawText)) {
        kindLabel = "Wi-Fi 配置";
        const {S: ssid, P: pass, T: sec = "WPA"} = wifiFields(rawText);
        structuredHtml =
          '<div class="dec-kv">' +
          "<div><span>网络名称 (SSID)</span><strong>" + escapeXml(ssid) + "</strong></div>" +
          "<div><span>加密方式</span><strong>" + escapeXml(sec) + "</strong></div>" +
          "<div><span>Wi-Fi 密码</span><strong class=\"mono\">" + escapeXml(pass || "无密码") + "</strong></div>" +
          "</div>";
      } else if (/^BEGIN:VCARD/i.test(rawText)) {
        kindLabel = "vCard 电子名片";
      }

      box.innerHTML =
        '<span class="dec-badge"><i class="fa fa-check-circle"></i> ' + kindLabel + "</span>" +
        structuredHtml +
        '<div class="dec-raw"></div>' +
        '<div class="dec-actions">' +
        '<button type="button" class="btn btn-sec btn-xs js-copy-dec"><i class="fa fa-copy"></i> 复制内容</button>' +
        extraBtn +
        "</div>";

      const raw = box.querySelector(".dec-raw");
      raw.textContent = rawText;
      box.querySelector(".js-copy-dec").onclick = async () => {
        try {
          if (typeof navigator.clipboard?.writeText === "function") {
            await navigator.clipboard.writeText(rawText);
            if (raw.isConnected) toast("已复制识别结果", "ok");
            return;
          }
        } catch (_) {}
        if (!raw.isConnected) return;
        const range = document.createRange();
        range.selectNodeContents(raw);
        const selection = window.getSelection();
        if (selection) {
          selection.removeAllRanges();
          selection.addRange(range);
          try {
            if (document.execCommand("copy")) {
              toast("已复制识别结果", "ok");
              return;
            }
          } catch (_) {}
        }
        toast("无法自动复制，请手动选择并复制识别结果", "err");
      };
      toast("离线解码成功！", "ok");
    }

    renderDecodeHistory() {
      const host = $("decodeHistory");
      host.innerHTML = "";
      $("btnClearHistory").hidden = !this.decodeHistory.length;
      for (const item of this.decodeHistory) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "hist-item";
        const label = /^WIFI:/i.test(item) ? "Wi-Fi · " + (wifiFields(item).S || "网络配置") : item;
        el.innerHTML = "<span>" + escapeXml(label) + '</span><i class="fa fa-chevron-right"></i>';
        el.onclick = () => {
          this.stopCamera();
          this.showDecodedResult(item);
          host.children[this.decodeHistory.indexOf(item)]?.focus({preventScroll: true});
        };
        host.appendChild(el);
      }
    }

    async startCamera() {
      if ($("btnStartCam").disabled || this.camStream) return;
      const suggestImage = (reason) => toast(reason + "。可以选择二维码图片或粘贴截图识别。", "err");
      if (window.isSecureContext === false) {
        suggestImage("摄像头要求安全上下文，请通过 HTTPS 打开工作区");
        return;
      }
      const takePhoto = window.BookStarkTakePhoto;
      if (!takePhoto && typeof navigator.mediaDevices?.getUserMedia !== "function") {
        suggestImage("当前浏览器未提供摄像头 API");
        return;
      }
      if (!takePhoto && (document.permissionsPolicy || document.featurePolicy)?.allowsFeature("camera") === false) {
        suggestImage("当前工具框架的权限策略禁用了摄像头");
        return;
      }
      const request = ++this.scanRequest;
      $("btnStartCam").disabled = true;
      try {
        // The installed tool runs in an opaque frame. Only its host can open a camera there.
        if (takePhoto) {
          const photo = await takePhoto();
          if (request === this.scanRequest) await this.decodeImageFile(photo);
          return;
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "environment" },
        });
        if (request !== this.scanRequest || document.hidden) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }
        this.camStream = stream;
        stream.getVideoTracks()[0].onended = () => {
          if (request === this.scanRequest) this.stopCamera();
        };
        const video = $("camVideo");
        video.srcObject = this.camStream;
        $("camWrap").hidden = false;
        $("btnStartCam").hidden = true;
        $("btnStopCam").hidden = false;

        const c = document.createElement("canvas");
        const ctx = c.getContext("2d", { willReadFrequently: true });
        const scan = () => {
          if (request !== this.scanRequest) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            c.width = video.videoWidth;
            c.height = video.videoHeight;
            ctx.drawImage(video, 0, 0);
            const imgData = ctx.getImageData(0, 0, c.width, c.height);
            const res = window.QREngine.decodeRGBA(imgData.data, c.width, c.height);
            if (res && res.data) {
              this.showDecodedResult(res.data);
              this.stopCamera();
              return;
            }
          }
          this.camRaf = requestAnimationFrame(scan);
        };
        this.camRaf = requestAnimationFrame(scan);
      } catch (err) {
        if (request !== this.scanRequest) return;
        this.stopCamera();
        if (err?.name === "AbortError") return;
        const reasons = {
          NotAllowedError: "浏览器或系统未授权访问摄像头",
          NotFoundError: "没有检测到可用的摄像头",
          NotReadableError: "摄像头可能被占用或无法读取",
        };
        suggestImage(reasons[err?.name] || "摄像头启动失败");
      } finally {
        if (request === this.scanRequest) $("btnStartCam").disabled = false;
      }
    }

    stopCamera() {
      ++this.scanRequest;
      if (this.camRaf) cancelAnimationFrame(this.camRaf);
      this.camRaf = 0;
      if (this.camStream) {
        this.camStream.getTracks().forEach((t) => t.stop());
        this.camStream = null;
      }
      $("camWrap").hidden = true;
      $("camVideo").srcObject = null;
      $("btnStartCam").disabled = false;
      $("btnStartCam").hidden = false;
      $("btnStopCam").hidden = true;
    }
  }

  window.__qrStudioApp = new QrStudioApp();
})();
