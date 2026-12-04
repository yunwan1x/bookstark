/* Guided OAuth connection for the installed BookStark cloud drive tool. */
(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const providers = {
    onedrive: { name: "OneDrive", driver: "onedrive", icon: "fa-cloud" },
    "onedrive-china": { name: "OneDrive 世纪互联", driver: "onedrive", region: "china", icon: "fa-cloud" },
    gdrive: { name: "Google Drive", driver: "gdrive", icon: "fa-cloud" },
    "115": { name: "115 网盘", driver: "115", icon: "fa-hard-drive", readOnly: true },
    aliyun: { name: "阿里云盘", driver: "aliyun", icon: "fa-cloud", readOnly: true },
    baidu: { name: "百度网盘", driver: "baidu", icon: "fa-cloud", readOnly: true },
  };
  const messages = {
    offline: "设备处于离线状态，请联网后重试。",
    provider_disabled: "此网盘尚未开放授权，请联系管理员。",
    method_unavailable: "此授权方式暂不可用。",
    installation_changed: "请重新打开工具后再授权。",
    session_not_found: "授权请求已失效，请重试。",
    expired: "授权已过期，请重新发起。",
    cancelled: "已取消授权。",
    auth_failed: "网盘拒绝了授权，请重试。",
    directory_failed: "授权已完成，但无法读取根目录。请与管理员核对授权范围。",
    configuration_changed: "网盘配置已更新，请重新发起授权。",
    storage_failed: "无法保存授权，请重试。",
    reauthorize: "授权已失效，请重新授权。",
  };

  class CloudDriveOAuth {
    constructor(connect, manual) {
      this.dialog = $("cloudOAuthDialog");
      this.connect = connect;
      this.manual = manual;
      this.task = null;
      this.provider = "";
      this.existing = null;
      this.manualDriver = "webdav";
      this.openRequest = 0;
      $("cloudOAuthClose").onclick = $("cloudOAuthCancel").onclick = () => this.dialog.close();
      this.dialog.addEventListener("close", () => {
        if (!this.dialog.open) this.cancel();
      });
      $("cloudOAuthAdvanced").onclick = () => {
        this.dialog.close();
        this.manual(this.manualDriver);
      };
      $("cloudOAuthContinue").onclick = () => {
        if (this.task?.method === "browser" && this.task.handle) this.openBrowser(this.task);
        else this.start();
      };
    }

    async request(body) {
      if (!window.BookStark?.cloudOAuth) throw new Error("cloud_tool_only");
      return window.BookStark.cloudOAuth(body);
    }

    async open(preferred = "", existing = null, manualDriver = "webdav") {
      this.cancel();
      const request = ++this.openRequest;
      this.existing = existing;
      this.manualDriver = manualDriver;
      this.provider = "";
      this.entries = [];
      this.showChoices("正在加载可连接的网盘…");
      if (!this.dialog.open) this.dialog.showModal();
      try {
        const result = await this.request({ action: "providers" });
        if (!this.dialog.open || request !== this.openRequest) return;
        this.entries = result.providers.filter(row => providers[row.id] && (!existing || row.id === existing.oauthProvider));
        this.provider = this.entries.find(row => row.id === preferred)?.id || this.entries[0]?.id || "";
        this.showChoices(this.entries.length ? "" : "站点尚未启用此网盘的浏览器授权。");
      } catch (_) {
        if (this.dialog.open && request === this.openRequest) this.showChoices("当前工作区暂未提供浏览器授权。可以从高级设置手动连接。");
      }
    }

    showChoices(message) {
      $("cloudOAuthTitle").textContent = this.existing ? "重新授权" : "添加云盘";
      $("cloudOAuthChoices").hidden = false;
      $("cloudOAuthWaiting").hidden = true;
      $("cloudOAuthAdvanced").hidden = Boolean(this.existing);
      $("cloudOAuthStatus").textContent = message;
      const legend = $("cloudOAuthProviders").querySelector("legend");
      $("cloudOAuthProviders").replaceChildren(legend);
      for (const row of this.entries) {
        const service = providers[row.id];
        const label = document.createElement("label");
        const icon = document.createElement("i");
        icon.className = "fa " + service.icon;
        icon.setAttribute("aria-hidden", "true");
        const name = document.createElement("strong");
        name.textContent = service.name;
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = "cloudOAuthProvider";
        radio.checked = row.id === this.provider;
        radio.onchange = () => {
          this.provider = row.id;
          this.setMethod(row.qr);
        };
        label.append(icon, name, radio);
        $("cloudOAuthProviders").append(label);
      }
      this.setMethod(this.entries.find(row => row.id === this.provider)?.qr);
    }

    setMethod(qr) {
      $("cloudOAuthMethod").value = this.existing?.oauthMethod === "qr" && qr || this.provider === "115" && qr ? "qr" : "browser";
      $("cloudOAuthMethodRow").hidden = !qr;
      $("cloudOAuthContinue").disabled = !this.provider;
      $("cloudOAuthContinue").textContent = this.provider ? "连接 " + providers[this.provider].name : "连接";
    }

    async start() {
      if (!this.provider) return;
      this.cancel();
      const task = { provider: this.provider, method: $("cloudOAuthMethod").value };
      this.task = task;
      $("cloudOAuthTitle").textContent = task.method === "qr" ? providers[task.provider].name + "扫码授权" : "等待 " + providers[task.provider].name + " 授权";
      $("cloudOAuthChoices").hidden = $("cloudOAuthQR").hidden = true;
      $("cloudOAuthWaiting").hidden = false;
      $("cloudOAuthBrowserIcon").hidden = task.method !== "browser";
      $("cloudOAuthContinue").disabled = true;
      $("cloudOAuthStatus").textContent = "正在发起授权…";
      try {
        const result = await this.request({ action: "start", provider: task.provider, method: task.method });
        task.handle = result.session;
        if (this.task !== task) {
          await this.request({ action: "cancel", session: result.session }).catch(() => {});
          return;
        }
        if (task.method === "qr") {
          $("cloudOAuthQR").src = result.qr_image;
          $("cloudOAuthQR").hidden = false;
          $("cloudOAuthStatus").textContent = "使用网盘 App 扫码并确认授权。";
          $("cloudOAuthContinue").textContent = "重新生成";
        } else {
          $("cloudOAuthContinue").textContent = "打开浏览器授权";
          await this.openBrowser(task);
        }
        $("cloudOAuthContinue").disabled = false;
        while (this.task === task) {
          await new Promise(resolve => setTimeout(resolve, 1500));
          if (this.task !== task) return;
          const update = await this.request({ action: "status", session: task.handle });
          if (this.task !== task) return;
          if (update.status === "waiting" || update.status === "scanned") {
            if (update.status === "scanned") $("cloudOAuthStatus").textContent = "已扫码，等待手机确认授权。";
            continue;
          }
          if (update.status !== "passed" || !update.connection) throw new Error(update.status);
          this.task = null;
          const existing = this.existing;
          this.dialog.close();
          await this.connect(task.provider, task.method, update.connection, existing);
          return;
        }
      } catch (error) {
        if (this.task !== task) return;
        this.cancel();
        this.showChoices(messages[error.message] || "连接失败，请稍后重试。");
      }
    }

    async openBrowser(task) {
      try {
        const result = await this.request({ action: "open", session: task.handle });
        if (this.task !== task) return;
        $("cloudOAuthStatus").textContent = result.opened ? "请在浏览器登录并允许访问，完成后会自动连接。" : "浏览器未打开，请点击「打开浏览器授权」。";
        $("cloudOAuthContinue").textContent = result.opened ? "重新打开浏览器" : "打开浏览器授权";
      } catch (_) {
        if (this.task === task) $("cloudOAuthStatus").textContent = "无法打开浏览器，请重试。";
      }
    }

    cancel() {
      const task = this.task;
      this.task = null;
      $("cloudOAuthQR").removeAttribute("src");
      if (task?.handle) this.request({ action: "cancel", session: task.handle }).catch(() => {});
    }
  }

  window.CloudDriveOAuth = CloudDriveOAuth;
  window.CloudOAuthProviders = providers;
})();
