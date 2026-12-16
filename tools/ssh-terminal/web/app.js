/* Standalone BookStark SSH terminal. No administration endpoints or credentials. */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id),
    e = escHtml;
  const isTouchDevice = () =>
    Boolean(
      window.matchMedia?.("(pointer: coarse)")?.matches ||
        "ontouchstart" in window ||
        navigator.maxTouchPoints > 0,
    );
  let lastViewportWidth = window.innerWidth;
  let maxViewportHeight = window.visualViewport?.height || window.innerHeight;
  let keyboardWasOpen = false;
  function isSoftKeyboardOpen() {
    const h = window.visualViewport?.height || window.innerHeight;
    return maxViewportHeight - h >= 120;
  }
  function lockTerminalKeyboard(term, locked) {
    const ta = term?.textarea;
    if (!ta) return;
    if (locked) {
      ta.readOnly = true;
      ta.setAttribute("inputmode", "none");
      ta.setAttribute("aria-readonly", "true");
    } else {
      ta.readOnly = false;
      ta.removeAttribute("inputmode");
      ta.removeAttribute("aria-readonly");
    }
  }
  const labels = {
    shell: ["Shell 程序", "Shell program"],
    defaultShell: ["服务器账户默认 Shell", "Account default shell"],
    customShell: ["自定义路径", "Custom path"],
    shellPath: ["Shell 程序路径", "Shell program path"],
    invalidShell: [
      "请输入 Shell 程序名或绝对路径，不要附加参数。",
      "Choose a shell program or enter an absolute path without arguments.",
    ],
    connections: ["SSH 连接", "SSH Connections"],
    roomTitle: ["SSH 机房", "SSH room"],
    rack: ["连接架", "Host rack"],
    memory: ["内存", "Memory"],
    containerTerminal: ["进容器终端", "Shell"],
    mountDirectory: ["打开挂载目录", "Open mount"],
    restart: ["重启", "Restart"],
    liveLog: ["实时日志", "Live logs"],
    containerConfig: ["环境变量 & 配置", "Environment & config"],
    mounts: ["挂载卷", "Mounts"],
    netPorts: ["网络 & 端口", "Network & ports"],
    resumeEditor: ["继续编辑", "Resume editing"],
    searchHosts: ["搜索 SSH 主机…", "Search SSH hosts…"],
    savedLocally: ["加密保存于当前工具", "Saved locally"],
    newConnection: ["新建连接", "New connection"],
    editConnection: ["编辑连接", "Edit connection"],
    connectHint: [
      "连接你的服务器，同连接复用终端、SFTP 文件与 Docker 面板。",
      "Connect to your server for multiplexed terminal, SFTP files, and Docker.",
    ],
    modeTerminal: ["终端", "Terminal"],
    modeSplit: ["分屏", "Split"],
    modeFiles: ["文件", "Files"],
    upload: ["上传", "Upload"],
    mkdir: ["新建", "New folder"],
    newFile: ["新文件", "New file"],
    followCwd: ["跟随终端目录", "Follow terminal CWD"],
    showHidden: ["隐藏文件", "Hidden"],
    loadingDir: ["正在读取目录…", "Loading directory…"],
    emptyDir: [
      "当前目录为空，可拖拽本地文件到此上传",
      "Directory is empty. Drag & drop files here to upload.",
    ],
    colName: ["名称", "Name"],
    colSize: ["大小", "Size"],
    colMode: ["权限", "Mode"],
    colTime: ["修改时间", "Modified"],
    colAct: ["操作", "Actions"],
    saveRemote: ["保存", "Save"],
    download: ["下载", "Download"],
    deleteItem: ["删除", "Delete"],
    keyClear: ["清屏", "Clear"],
    keyCopy: ["复制", "Copy"],
    keyPaste: ["粘贴", "Paste"],
    name: ["连接名称", "Connection name"],
    host: ["主机地址", "Host"],
    port: ["端口", "Port"],
    user: ["用户名", "Username"],
    authentication: ["登录凭据", "Authentication"],
    passwordAuth: ["密码", "Password"],
    keyAuth: ["私钥", "Private key"],
    noneAuth: ["免密", "No auth"],
    noneHint: [
      "使用 SSH none 免密认证（适用于用户名已含令牌或免密沙箱主机）。",
      "Use SSH none authentication (for token-in-username or passwordless hosts).",
    ],
    password: ["密码", "Password"],
    privateKey: ["私钥文件（PEM / OpenSSH）", "Private key (PEM / OpenSSH)"],
    passphrase: ["私钥口令（可选）", "Passphrase (optional)"],
    secretHint: [
      "勾选后加密保存，下次打开自动填充；导出工具包不含登录凭据。",
      "When checked, credentials are encrypted and filled next time. Exported tool packages contain no credentials.",
    ],
    remember: ["记住登录凭据", "Remember credentials"],
    secretFailed: ["凭据保存或读取失败，请检查工具文件权限后重试。", "Could not save or load credentials. Check tool file permissions and retry."],
    savedKey: ["已保存：", "Saved: "],
    delete: ["删除连接", "Delete connection"],
    save: ["保存连接", "Save connection"],
    connect: ["连接", "Connect"],
    disconnect: ["断开", "Disconnect"],
    zenMode: ["专注模式（最大化终端）", "Focus mode (maximize terminal)"],
    exitZen: ["退出专注", "Exit focus"],
    scrollBottom: ["回到底部", "Jump to bottom"],
    moreActions: ["更多操作", "More actions"],
    search: ["搜索", "Search"],
    terminalTheme: ["终端主题", "Terminal theme"],
    defaultTheme: ["BookStark 默认", "BookStark default"],
    darkThemes: ["深色", "Dark"],
    lightThemes: ["浅色", "Light"],
    next: ["下一处", "Next"],
    reconnect: ["重新连接", "Reconnect"],
    connecting: ["正在连接…", "Connecting…"],
    connected: ["已连接", "Connected"],
    closed: ["已断开", "Disconnected"],
    saved: ["连接已保存", "Connection saved"],
    deleted: ["连接已删除", "Connection deleted"],
    editHost: ["编辑", "Edit"],
    deleteHostShort: ["删除", "Delete"],
    noHosts: ["暂无连接，点击 ＋ 新建", "No connections. Select + to add one."],
    noMatches: ["未找到连接", "No matching connections"],
    cancel: ["取消", "Cancel"],
    close: ["关闭", "Close"],
    confirmHost: ["确认主机密钥", "Verify host key"],
    changedHost: ["主机密钥已变化", "Host key changed"],
    hostWarning: [
      "请通过可信渠道核对服务器指纹后再连接。",
      "Verify the fingerprint through a trusted channel before connecting.",
    ],
    changedWarning: [
      "此主机的密钥与已保存记录不同。请核实服务器是否更换密钥。",
      "This host key differs from the saved key. Verify the change before connecting.",
    ],
    algorithm: ["算法", "Algorithm"],
    fingerprint: ["SHA256 指纹", "SHA256 fingerprint"],
    oldFingerprint: ["原指纹", "Previous fingerprint"],
    once: ["仅此一次", "Connect once"],
    trust: ["保存信任并连接", "Trust and connect"],
    confirmDelete: [
      "删除这个连接？已打开的会话不受影响。",
      "Delete this saved connection? Open sessions will continue.",
    ],
    confirmDisconnect: [
      "断开当前 SSH 会话？远端正在运行的进程可能会结束。",
      "Disconnect this SSH session? Remote processes may terminate.",
    ],
    confirmClose: [
      "关闭此会话？连接将断开。",
      "Close this session and disconnect?",
    ],
    keyRequired: ["请选择私钥文件", "Choose a private key file"],
    keyTooLarge: ["私钥文件不能超过 1 MB", "Private key must be under 1 MB"],
    bridgeMissing: [
      "当前运行环境未提供 TCP 桥接，请更新客户端。",
      "TCP bridge is unavailable. Update the client.",
    ],
    proxyDisabled: [
      "服务器未开启工具 TCP 代理，请在工具市场设置中开启。",
      "Tool TCP proxy is disabled. Enable it in market settings.",
    ],
    permissionDenied: [
      "此工具没有 TCP 连接权限，请重新安装并授权。",
      "TCP permission is missing. Reinstall and grant it.",
    ],
    connectFailed: [
      "无法连接目标主机，请检查地址、端口和服务器 TCP 代理设置。",
      "Cannot connect. Check the host, port and server TCP proxy settings.",
    ],
    moduleFailed: [
      "SSH 模块加载失败，请刷新或重新安装工具。",
      "SSH module failed to load. Reload or reinstall the tool.",
    ],
    copyHint: [
      "请先选中终端文本。也可以使用 Ctrl/Cmd + Shift + C 复制。",
      "Select terminal text first. You can also use Ctrl/Cmd + Shift + C.",
    ],
    copyFallback: [
      "浏览器未允许复制，请使用键盘快捷键复制选中文本。",
      "Clipboard unavailable. Use the keyboard shortcut to copy selected text.",
    ],
    copied: ["已复制", "Copied"],
    paste: ["粘贴到终端", "Paste into terminal"],
    pasteHint: [
      "在这里粘贴文本，确认后发送到当前终端。",
      "Paste text here, then confirm to send it to the terminal.",
    ],
    send: ["发送", "Send"],
    pasteWarning: [
      "文本含有换行，发送可能立即执行命令。确认发送？",
      "Text contains newlines and may execute commands immediately. Send it?",
    ],
    noResult: ["没有匹配", "No matches"],
    reconnectHint: [
      "连接已断开，输出已保留。可以重新连接。",
      "Disconnected. Output is retained. You can reconnect.",
    ],
    invalidHost: [
      "请输入有效主机名或 IP，不包含协议、路径或端口。",
      "Enter a hostname or IP without a protocol, path or port.",
    ],
    storageError: [
      "无法保存配置，请检查工具存储空间。",
      "Cannot save configuration. Check tool storage.",
    ],
  };
  let lang =
    localStorage.getItem("ssh.language") ||
    ((navigator.language || "").startsWith("zh") ? "zh" : "en");
  const t = (k) => labels[k]?.[lang === "zh" ? 0 : 1] || k;
  window.__ = (key) =>
    key === "dialog.cancel"
      ? t("cancel")
      : key === "dialog.confirm"
        ? lang === "zh"
          ? "确认"
          : "Confirm"
        : "";
  function read(key, fallback) {
    try {
      return JSON.parse(localStorage.getItem(key)) || fallback;
    } catch (_) {
      return fallback;
    }
  }
  let hosts = read("ssh.hosts", []);
  if (!Array.isArray(hosts)) hosts = [];
  hosts = hosts
    .filter((h) => h && h.protocol !== "webdav" && typeof h.host === "string" && h.host.trim())
    .slice(0, 100);
  let known = read("ssh.known-hosts", {});
  if (!known || typeof known !== "object" || Array.isArray(known)) known = {};
  const sessions = new Map();
  const terminalThemes = window.sshTerminalThemes;
  let terminalTheme = read("ssh.terminal-theme", "default");
  if (!terminalThemes.has(terminalTheme)) terminalTheme = "default";
  let active = null,
    editorMode = true,
    reconnectTarget = null,
    keyText = "",
    keyName = "",
    editorVersion = 0,
    secretLoading = false,
    secretSaving = false,
    restoredCredentials = false,
    fontSize = Number(localStorage.getItem("ssh.font-size")) || 13;
  fontSize = Math.max(10, Math.min(24, fontSize));
  let worker = null,
    engine = null,
    resolveEngine,
    rejectEngine,
    engineTimer,
    trustQueue = Promise.resolve();
  const encoder = new TextEncoder();
  let dockerWB = null;
  const filesWB = window.createFileWorkbench({
    getActiveSession: () => sessions.get(active) || null,
    getWorker: () => worker,
    ensureEngine: () => ensureEngine(),
    getLang: () => lang,
    fitActive: () => fitActive(),
    sendTerminalCommand: (text) => sendInput(sessions.get(active), text),
    onDockerShow: (s) => dockerWB?.onShow(s),
    onDockerHide: (s) => dockerWB?.onHide(s),
    onViewModeApplied: () => updateSession(),
  });
  dockerWB = window.createDockerWorkbench({
    getActiveSession: () => sessions.get(active) || null,
    getWorker: () => worker,
    getLang: () => lang,
    fsRpc: (runId, op, params) => filesWB.rpc(runId, op, params),
    setViewMode: (mode) => filesWB.setViewMode(mode),
    sendTerminalCommand: (text) => sendInput(sessions.get(active), text),
    openFilesAt: (s, dirPath) => {
      if (!s) return;
      s.viewMode = "files";
      filesWB.applyViewMode(s);
      filesWB.loadDir(s, dirPath);
    },
  });
  function persist(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (_) {
      BSDialog.toast(t("storageError"), "error");
      return false;
    }
  }
  function translate() {
    const a = lang === "zh";
    for (const [id, zh, en] of [
      ["sidebarToggle", "切换连接列表", "Toggle connections"],
      ["mobileToggle", "展开连接列表", "Open connections"],
      ["addHost", "新建连接", "New connection"],
      ["railAdd", "新建连接", "New connection"],
      ["newConnection", "新建连接", "New connection"],
      ["fsLayout", "列表视图", "List view"],
      ["dkLayout", "列表视图", "List view"],
      ["cargoPrev", "上一组容器", "Previous containers"],
      ["cargoNext", "下一组容器", "Next containers"],
      ["dkDrExec", "进容器终端", "Container shell"],
      ["dkDrMount", "打开挂载目录", "Open mount"],
      ["dkDrRemove", "删除容器", "Delete container"],
      ["dkDrawerClose", "关闭详情", "Close details"],
      ["showPassword", "显示或隐藏密码", "Show or hide password"],
      ["searchTerminal", "搜索终端", "Search terminal"],
      ["copyTerminal", "复制选中内容", "Copy selected text"],
      ["pasteTerminal", "粘贴", "Paste"],
      ["smallerFont", "减小字号", "Smaller font"],
      ["largerFont", "增大字号", "Larger font"],
      ["terminalThemeButton", "终端主题", "Terminal theme"],
      ["mobileTerminalThemeButton", "终端主题", "Terminal theme"],
      ["sidebarThemeBtn", "切换工作台主题", "Switch workbench theme"],
      ["statusThemeChip", "切换工作台主题", "Switch workbench theme"],
      ["zenToggle", "专注模式（最大化终端）", "Focus mode (maximize terminal)"],
      ["zenExit", "退出专注模式", "Exit focus mode"],
      ["mobileMore", "更多操作", "More actions"],
      ["disconnect", "断开连接", "Disconnect"],
      ["closeSearch", "关闭搜索", "Close search"],
      ["sidebarShade", "关闭连接列表", "Close connections"],
    ]) {
      $(id).setAttribute("aria-label", a ? zh : en);
      $(id).title = a ? zh : en;
    }
    document.documentElement.lang = lang === "zh" ? "zh-CN" : "en";
    document
      .querySelectorAll("[data-i18n]")
      .forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $("copyTerminal").dataset.keyLabel = a ? "复制" : "Copy";
    $("pasteTerminal").dataset.keyLabel = a ? "粘贴" : "Paste";
    $("searchTerminal").dataset.keyLabel = t("search");
    $("language").textContent = lang === "zh" ? "EN" : "中";
    $("hostSearch").placeholder = t("searchHosts");
    $("hostName").placeholder =
      lang === "zh" ? "例如：生产服务器" : "e.g. Production";
    $("terminalQuery").placeholder = t("search");
    $("formTitle").textContent = t(
      $("hostID").value ? "editConnection" : "newConnection",
    );
    renderHosts();
    renderTabs();
    updateSession();
    syncThemeChipLabel();
    filesWB.onLanguageChange();
  }
  $("language").onclick = () => {
    lang = lang === "zh" ? "en" : "zh";
    localStorage.setItem("ssh.language", lang);
    translate();
  };
  // The rack reuses the host list. It never connects on selection, changes
  // authentication or remounts xterm. ResizeObserver refits a visible PTY.
  const roomSwitches = document.querySelectorAll(".room-toggle");
  // Move the real controls, retaining keyboard, clipboard and transfer handlers.
  const desktop = matchMedia("(min-width: 641px)");
  const termKeys = ["searchTerminal", "copyTerminal", "pasteTerminal", "smallerFont", "largerFont"].map($);
  const fileKeys = ["fsUploadBtn", "fsBatchDownload", "fsMkdirBtn", "fsNewFileBtn"].map($);
  function dockKeys() {
    const voxel = document.documentElement.hasAttribute("data-voxel");
    if (voxel && desktop.matches) {
      $("consoleKeys").append(...termKeys);
    } else {
      $("terminalActions").prepend(termKeys[0]);
      $("actionCluster").prepend(...termKeys.slice(1));
    }
    if (voxel) {
      $("cabinetKeys").append(...fileKeys);
      $("cabinetKeys").before($("transferCard"));
    } else {
      $("fsSplitOrient").before($("fsUploadBtn"), $("fsMkdirBtn"), $("fsNewFileBtn"));
      $("fsBatchDelete").before($("fsBatchDownload"));
      $("fileWorkbench").append($("transferCard"));
    }
  }
  desktop.addEventListener("change", dockKeys);
  function syncCasing() {
    const on = document.documentElement.hasAttribute("data-voxel");
    roomSwitches.forEach(btn => { btn.textContent = on ? "2D" : "3D"; });
    dockKeys();
    if (!editorMode) {
      if ($("app").classList.contains("mobile-open")) mobile(false);
      filesWB.syncLayout();
      dockerWB.onLayoutChange();
      requestAnimationFrame(fitActive);
    }
    positionTerminalThemeMenu();
  }
  roomSwitches.forEach(btn => {
    btn.onclick = () => {
      document.documentElement.toggleAttribute("data-voxel");
      syncCasing();
    };
  });
  function showForm() {
    $("app").classList.remove("rack-overview");
  }
  $("connectionForm").addEventListener("input", showForm);
  $("rackBack").onclick = () => {
    $("app").classList.add("rack-overview");
    $("rackResume").hidden = false;
    $("rackResume").focus();
  };
  $("rackResume").onclick = () => {
    showForm();
    $("host").focus();
  };
  $("rackPick").onclick = () => mobile(true);
  function collapse(value) {
    $("app").classList.toggle("collapsed", value);
    $("sidebarToggle").setAttribute("aria-expanded", String(!value));
    localStorage.setItem("ssh.sidebar-collapsed", String(value));
    setTimeout(fitActive, 180);
  }
  function mobile(open) {
    $("app").classList.toggle("mobile-open", open);
    $("sidebarShade").hidden = !open;
    $("mobileToggle").setAttribute("aria-expanded", String(open));
    if (!open) $("mobileToggle").focus();
  }
  $("sidebarToggle").onclick = () => {
    if (!desktop.matches || $("app").classList.contains("mobile-open")) mobile(false);
    else collapse(!$("app").classList.contains("collapsed"));
  };
  $("mobileToggle").onclick = () =>
    mobile(!$("app").classList.contains("mobile-open"));
  $("sidebarShade").onclick = () => mobile(false);
  collapse(localStorage.getItem("ssh.sidebar-collapsed") === "true");
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && $("app").classList.contains("mobile-open")) {
      mobile(false);
      event.preventDefault();
    }
  });
  function hostConfig() {
    return {
      id: $("hostID").value || crypto.randomUUID?.() || "host-" + Date.now(),
      protocol: "ssh",
      name: $("hostName").value.trim(),
      host: $("host")
        .value.trim()
        .replace(/^\[|\]$/g, ""),
      port: Number($("port").value),
      user: $("username").value.trim(),
      shell:
        $("shell").value === "custom"
          ? $("customShell").value.trim()
          : $("shell").value,
      auth: document.querySelector("[name=auth]:checked").value,
    };
  }
  function validConfig(cfg) {
    if (!$("connectionForm").reportValidity()) return false;
    if (
      cfg.shell &&
      !["sh", "bash", "zsh", "fish"].includes(cfg.shell) &&
      (!cfg.shell.startsWith("/") || /[\x00\r\n]/.test(cfg.shell))
    ) {
      showError(t("invalidShell"));
      return false;
    }
    if (!cfg.host || /[\s/?#@\\]/.test(cfg.host) || cfg.host.includes("://")) {
      showError(t("invalidHost"));
      return false;
    }
    return true;
  }
  function showError(message) {
    $("formError").textContent = message;
    $("formError").hidden = false;
  }
  function shellFields() {
    const custom = $("shell").value === "custom";
    $("customShellField").hidden = !custom;
    $("customShell").required = custom;
  }
  $("shell").onchange = shellFields;
  function authFields() {
    const mode = document.querySelector("[name=auth]:checked").value;
    $("keyFields").hidden = mode !== "key";
    $("passwordFields").hidden = mode !== "password";
    if ($("noneFields")) $("noneFields").hidden = mode !== "none";
  }
  document
    .querySelectorAll("[name=auth]")
    .forEach((el) => (el.onchange = authFields));
  $("showPassword").onclick = () => {
    const show = $("password").type === "password";
    $("password").type = show ? "text" : "password";
    $("showPassword").setAttribute("aria-pressed", String(show));
  };
  $("privateKey").onchange = async () => {
    const version = editorVersion;
    keyText = "";
    keyName = "";
    const file = $("privateKey").files[0];
    $("keyName").textContent = "";
    if (!file) return;
    if (file.size > 1024 * 1024) {
      showError(t("keyTooLarge"));
      $("privateKey").value = "";
      return;
    }
    const text = await file.text();
    if (version !== editorVersion || $("privateKey").files[0] !== file) return;
    keyText = text;
    keyName = file.name;
    $("keyName").textContent = keyName;
  };
  function openEditor(cfg = null, target = null) {
    closeTerminalThemeMenu();
    if (secretSaving) return;
    showForm();
    const version = ++editorVersion;
    secretLoading = false;
    restoredCredentials = false;
    editorMode = true;
    reconnectTarget = target;
    $("connectionForm").reset();
    keyText = "";
    keyName = "";
    $("rememberCredentials").checked = cfg?.remember === true;
    setSecretBusy(false);
    $("keyName").textContent = "";
    $("password").type = "password";
    $("showPassword").setAttribute("aria-pressed", "false");
    $("hostID").value = cfg?.id || "";
    $("hostName").value = cfg?.name || "";
    $("host").value = cfg?.host || "";
    $("port").value = cfg?.port || 22;
    $("username").value = cfg?.user || "";
    const authMode = cfg?.auth === "key" ? "key" : cfg?.auth === "none" ? "none" : "password";
    document.querySelector(
      '[name=auth][value="' + authMode + '"]',
    ).checked = true;
    $("shell").value = cfg?.shell
      ? ["sh", "bash", "zsh", "fish"].includes(cfg.shell)
        ? cfg.shell
        : "custom"
      : "";
    $("customShell").value = $("shell").value === "custom" ? cfg.shell : "";
    shellFields();
    authFields();
    $("deleteHost").hidden = !hosts.some((h) => h.id === cfg?.id);
    $("formTitle").textContent = t(cfg ? "editConnection" : "newConnection");
    $("formError").hidden = true;
    $("editor").hidden = false;
    $("terminalWorkspace").hidden = true;
    $("terminalActions").hidden = true;
    $("viewModeSwitch").hidden = true;
    $("mobileModeGroup").hidden = true;
    $("app").classList.remove("in-terminal", "zen-mode", "in-files", "in-docker");
    $("zenExit").hidden = true;
    $("zenToggle").setAttribute("aria-pressed", "false");
    $("moreWrap").classList.remove("open");
    $("mobileMore").setAttribute("aria-expanded", "false");
    mobile(false);
    renderTabs();
    renderHosts();
    if (!isTouchDevice()) $("host").focus();
    if (cfg?.remember) {
      secretLoading = true;
      setSecretBusy(true);
      Promise.resolve().then(() => secretAPI().get(secretName(cfg.id))).then(raw => {
        if (version !== editorVersion || !raw) return;
        const value = JSON.parse(raw);
        if (value.target !== credentialTarget(cfg)) throw Error("credential_target_changed");
        $("password").value = value.password || "";
        $("passphrase").value = value.passphrase || "";
        keyText = value.key || "";
        keyName = value.keyName || "private-key";
        $("keyName").textContent = keyText ? t("savedKey") + keyName : "";
        restoredCredentials = true;
      }).catch(() => {if (version === editorVersion) showError(t("secretFailed"));})
        .finally(() => {if (version === editorVersion) {secretLoading = false;setSecretBusy(false);}});
    }
  }
  function secretAPI() {
    if (!window.BookStark?.secrets) throw Error("secret_bridge_missing");
    return window.BookStark.secrets;
  }
  function secretName(id) { return "ssh-" + id; }
  function credentialTarget(cfg) {
    return JSON.stringify([cfg.host, cfg.port, cfg.user, cfg.auth]);
  }
  function setSecretBusy(busy) {
    for (const id of ["saveHost", "connect", "deleteHost", "rememberCredentials", "password", "privateKey", "passphrase", ...(secretSaving ? ["host", "port", "username", "hostName", "shell", "customShell"] : [])])
      $(id).disabled = busy;
    document.querySelectorAll("[name=auth]").forEach(input => input.disabled = busy && secretSaving);
    if (!busy) for (const id of ["host", "port", "username", "hostName", "shell", "customShell"]) $(id).disabled = false;
  }
  function clearRestoredCredentials() {
    ++editorVersion;
    secretLoading = false;
    if (!secretSaving) setSecretBusy(false);
    if (!restoredCredentials) return;
    restoredCredentials = false;
    $("password").value = $("passphrase").value = $("privateKey").value = "";
    keyText = keyName = "";
    $("keyName").textContent = "";
  }
  for (const id of ["host", "port", "username"])
    $(id).addEventListener("input", clearRestoredCredentials);
  document.querySelectorAll("[name=auth]").forEach(input => input.addEventListener("change", clearRestoredCredentials));
  async function saveCredentials(cfg) {
    const remember = cfg.auth !== "none" && $("rememberCredentials").checked;
    if (remember && cfg.auth === "key" && !keyText) throw Error("missing_key");
    const previous = hosts.find(h => h.id === cfg.id);
    if (remember) {
      await secretAPI().set(secretName(cfg.id), JSON.stringify({
        target: credentialTarget(cfg), password: cfg.auth === "password" ? $("password").value : "",
        key: cfg.auth === "key" ? keyText : "", passphrase: cfg.auth === "key" ? $("passphrase").value : "", keyName
      }));
    } else if (previous?.remember) await secretAPI().remove(secretName(cfg.id));
    cfg.remember = remember;
  }
  for (const id of ["addHost", "railAdd", "newConnection", "rackNew"])
    $(id).onclick = () => openEditor();
  function saveHost(cfg) {
    cfg = {
      id: cfg.id,
      protocol: "ssh",
      name: cfg.name || cfg.host,
      host: cfg.host,
      port: cfg.port,
      user: cfg.user,
      auth: cfg.auth,
      shell: cfg.shell,
      remember: cfg.remember === true,
    };
    const list = hosts.filter((h) => h.id !== cfg.id);
    if (list.length >= 100) {
      showError(
        lang === "zh" ? "最多保存 100 个连接" : "Up to 100 saved connections",
      );
      return false;
    }
    list.push(cfg);
    if (!persist("ssh.hosts", list)) return false;
    hosts = list;
    $("hostID").value = cfg.id;
    $("deleteHost").hidden = false;
    $("formTitle").textContent = t("editConnection");
    renderHosts();
    return true;
  }
  $("saveHost").onclick = async () => {
    if (secretLoading || secretSaving) return;
    const cfg = hostConfig();
    if (!validConfig(cfg)) return;
    secretSaving = true;
    setSecretBusy(true);
    try {
      await saveCredentials(cfg);
      if (saveHost(cfg)) BSDialog.toast(t("saved"), "success");
    } catch (_) { showError(t("secretFailed")); }
    finally {secretSaving = false;setSecretBusy(false);}
  };
  async function deleteHostById(id, fromEditor = false) {
    if (!id || secretLoading || secretSaving) return;
    const version = editorVersion;
    const target = hosts.find((h) => h.id === id);
    if (!target) return;
    if (!(await BSDialog.confirm2(t("confirmDelete")))) return;
    if (fromEditor && version !== editorVersion) return;
    secretSaving = true;
    setSecretBusy(true);
    try {
      if (target.remember) await secretAPI().remove(secretName(id));
      const list = hosts.filter((h) => h.id !== id);
      if (persist("ssh.hosts", list)) {
        hosts = list;
        secretSaving = false;
        setSecretBusy(false);
        BSDialog.toast(t("deleted"), "success");
        if (editorMode && $("hostID").value === id) {
          openEditor();
        } else {
          renderHosts();
        }
      }
    } catch (_) {
      showError(t("secretFailed"));
    } finally {
      secretSaving = false;
      setSecretBusy(false);
    }
  }
  $("deleteHost").onclick = () => deleteHostById($("hostID").value, true);
  $("rememberCredentials").onchange = async () => {
    const cfg = hosts.find(h => h.id === $("hostID").value);
    if ($("rememberCredentials").checked || !cfg?.remember) return;
    secretSaving = true;
    setSecretBusy(true);
    try {
      await secretAPI().remove(secretName(cfg.id));
      saveHost({...cfg, remember:false});
    } catch (_) {$("rememberCredentials").checked = true;showError(t("secretFailed"));}
    finally {secretSaving = false;setSecretBusy(false);}
  };
  function renderHosts() {
    const q = $("hostSearch").value.trim().toLowerCase();
    $("hostList").replaceChildren();
    const items = hosts.filter((h) =>
      [h.name, h.host, h.user].join(" ").toLowerCase().includes(q),
    );
    const liveIds = new Set(
      [...sessions.values()]
        .filter((s) => s.state === "connected" && s.cfg?.id)
        .map((s) => s.cfg.id),
    );
    $("rackStatus").textContent = lang === "zh"
      ? `${hosts.length} 台已保存主机 · ${liveIds.size} 台已连接`
      : `${hosts.length} saved hosts · ${liveIds.size} connected`;
    for (const cfg of items) {
      const wrap = document.createElement("div");
      const isSelected = editorMode && $("hostID").value === cfg.id;
      const isLive = liveIds.has(cfg.id);
      wrap.className = "host-item" + (isSelected ? " selected" : "") + (isLive ? " is-live" : "");
      wrap.dataset.hostId = cfg.id;

      const b = document.createElement("button");
      b.type = "button";
      b.className = "host-row" + (isSelected ? " selected" : "");
      const sub = e(cfg.user) + "@" + e(cfg.host) + ":" + e(cfg.port);
      b.innerHTML =
        '<span class="host-glyph" aria-hidden="true">›_</span>' +
        '<span class="host-text"><strong>' +
        '<span class="host-name-text">' + e(cfg.name || cfg.host) + "</span>" +
        (isLive ? '<span class="dot online host-live-dot" aria-hidden="true"></span>' : "") +
        "</strong><small>" + sub + "</small></span>";
      b.onclick = () => openEditor(cfg);

      const acts = document.createElement("div");
      acts.className = "host-row-actions";

      const editBtn = document.createElement("button");
      editBtn.type = "button";
      editBtn.className = "host-row-act";
      editBtn.title = t("editHost");
      editBtn.setAttribute("aria-label", t("editConnection"));
      editBtn.innerHTML = '<i class="fa-solid fa-pen" aria-hidden="true"></i>';
      editBtn.onclick = (ev) => {
        ev.stopPropagation();
        openEditor(cfg);
      };

      const delBtn = document.createElement("button");
      delBtn.type = "button";
      delBtn.className = "host-row-act danger";
      delBtn.title = t("delete");
      delBtn.setAttribute("aria-label", t("delete"));
      delBtn.innerHTML = '<i class="fa-solid fa-trash-can" aria-hidden="true"></i>';
      delBtn.onclick = (ev) => {
        ev.stopPropagation();
        deleteHostById(cfg.id, false);
      };

      acts.append(editBtn, delBtn);
      wrap.append(b, acts);
      $("hostList").appendChild(wrap);
    }
    if (!items.length) {
      const p = document.createElement("p");
      p.className = "hint sidebar-empty";
      p.textContent = t(hosts.length ? "noMatches" : "noHosts");
      $("hostList").appendChild(p);
    }
  }
  $("hostSearch").oninput = renderHosts;
  function renderTabs() {
    const container = $("sessions");
    container.replaceChildren();
    for (const s of sessions.values()) {
      const el = document.createElement("div");
      el.className = "tab" + (!editorMode && active === s.id ? " active" : "");
      el.title = s.cfg.user + "@" + s.cfg.host + ":" + s.cfg.port;
      const dotClass = s.state === "connected" ? "online" : s.state === "connecting" ? "connecting" : "";
      el.innerHTML =
        '<span class="dot ' +
        dotClass +
        '" aria-hidden="true"></span><button type="button" role="tab" aria-selected="' +
        (!editorMode && active === s.id) +
        '">' +
        e(s.cfg.name || s.cfg.host) +
        '</button><button type="button" class="close-tab" aria-label="' +
        e(t("close")) +
        '">×</button>';
      el.querySelector("[role=tab]").onclick = () => activate(s.id);
      el.querySelector(".close-tab").onclick = () => closeSession(s);
      container.appendChild(el);
      if (!editorMode && active === s.id) {
        el.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    }
  }
  function activate(id) {
    if (!sessions.has(id)) return;
    closeTerminalThemeMenu();
    showForm();
    active = id;
    editorMode = false;
    reconnectTarget = null;
    $("editor").hidden = true;
    $("terminalWorkspace").hidden = false;
    $("terminalActions").hidden = false;
    $("app").classList.add("in-terminal");
    for (const s of sessions.values()) {
      if (s.el) s.el.hidden = s.id !== id;
    }
    mobile(false);
    renderTabs();
    const cur = sessions.get(id);
    filesWB.applyViewMode(cur);
    updateSession();
    syncScrollBottom(cur);
    requestAnimationFrame(() => {
      fitActive();
      if (cur?.viewMode !== "files" && cur?.viewMode !== "docker") {
        if (isTouchDevice()) {
          lockTerminalKeyboard(cur.term, true);
          if (document.activeElement === cur.term?.textarea)
            cur.term.textarea.blur();
        } else {
          cur?.term?.focus();
        }
      }
    });
  }
  const reasonLabels = {
    "Shell 程序无效，请使用程序名或绝对路径":
      "Invalid shell program. Choose a program or absolute path.",
    "连接超时，请重试": "Connection timed out. Try again.",
    "无法解析私钥，请检查格式和口令":
      "Cannot parse the private key. Check its format and passphrase.",
    "SSH 连接失败：": "SSH connection failed: ",
    "无法创建 SSH 会话：": "Cannot create an SSH session: ",
    "服务器拒绝 PTY：": "Server rejected PTY: ",
    无法打开标准输入: "Cannot open standard input.",
    "Shell 已退出：": "Shell exited: ",
    "无法启动 Shell：": "Cannot start a shell: ",
    连接已断开: "Disconnected.",
    会话已结束: "Session ended.",
    输入失败: "Input failed.",
    输入队列已满: "Input queue is full.",
    接收队列已满: "Receive queue is full.",
    "TCP 写入失败": "TCP write failed.",
    主机密钥未确认: "Host key was not accepted.",
  };
  function reasonText(reason) {
    if (lang === "zh") return reason;
    for (const [zh, en] of Object.entries(reasonLabels))
      reason = reason.replaceAll(zh, en);
    return reason;
  }
  function updateSession() {
    const s = sessions.get(active);
    if (!s) return;
    $("sessionHost").textContent =
      s.cfg.user +
      "@" +
      s.cfg.host +
      ":" +
      s.cfg.port +
      " · " +
      (s.cfg.shell || t("defaultShell"));
    $("sessionStatus").textContent = t(s.state);
    $("statusDot").classList.toggle("online", s.state === "connected");
    $("statusDot").classList.toggle("connecting", s.state === "connecting");
    const badge = $("statusProtoBadge");
    badge.hidden = s.viewMode === "terminal";
    badge.className = "status-badge";
    badge.textContent = s.viewMode === "docker"
      ? (lang === "zh" ? "SSH Exec + SFTP 复用" : "SSH Exec + SFTP")
      : (lang === "zh" ? "SFTP 通道已复用" : "SFTP Multiplexed");
    $("dimensions").textContent = s.term ? s.term.cols + " × " + s.term.rows : "";
    $("statusMeta").textContent = s.viewMode === "docker"
      ? "SSH + Docker · UTF-8"
      : s.viewMode === "terminal"
        ? "SSH · UTF-8"
        : "SSH + SFTP · UTF-8";
    $("disconnect").disabled = s.state === "closed";
    $("connectionBanner").hidden = s.state === "connected";
    $("connectionMessage").textContent =
      s.state === "connecting"
        ? t("connecting")
        : reasonText(s.reason) || t("reconnectHint");
    $("reconnect").hidden = s.state !== "closed";
  }
  async function closeSession(s) {
    if (s.state !== "closed" && !(await BSDialog.confirm2(t("confirmClose"))))
      return;
    stop(s);
    filesWB.onSessionClosed(s);
    dockerWB?.onSessionClosed(s);
    s.term?.dispose();
    s.el?.remove();
    sessions.delete(s.id);
    if (active === s.id) {
      const last = [...sessions.keys()].pop();
      if (last) activate(last);
      else {
        active = null;
        openEditor();
      }
    }
    renderTabs();
  }
  function stop(s) {
    s.state = "closed";
    s.trustDialog?.close();
    s.socket?.close();
    s.readAck?.();
    s.readAck = null;
    s.inputAck?.();
    s.inputAck = null;
    if (worker) {
      worker.postMessage({
        type: "close",
        id: s.run,
      });
    }
    updateSession();
    renderTabs();
    renderHosts();
  }
  function ensureEngine() {
    if (engine) return engine;
    engine = new Promise((resolve, reject) => {
      resolveEngine = resolve;
      rejectEngine = reject;
      engineTimer = setTimeout(() => reject(Error(t("moduleFailed"))), 30000);
      worker = new Worker("ssh-worker.js");
      worker.onmessage = onWorker;
      worker.onerror = () => {
        clearTimeout(engineTimer);
        reject(Error(t("moduleFailed")));
        for (const s of sessions.values()) finish(s, t("moduleFailed"));
      };
    });
    return engine;
  }
  function finish(s, reason) {
    s.trustDialog?.close();
    s.state = "closed";
    s.reason = reason || t("reconnectHint");
    s.socket?.close();
    s.readAck?.();
    s.readAck = null;
    s.inputAck?.();
    s.inputAck = null;
    renderTabs();
    renderHosts();
    updateSession();
  }
  function onWorker(event) {
    const m = event.data;
    if (m.type === "ready") {
      clearTimeout(engineTimer);
      resolveEngine();
      return;
    }
    if (m.type === "fatal") {
      clearTimeout(engineTimer);
      rejectEngine(Error(t("moduleFailed")));
      for (const s of sessions.values()) finish(s, t("moduleFailed"));
      return;
    }
    if (filesWB.handleWorkerMessage(m)) return;
    if (dockerWB?.handleWorkerMessage(m)) return;
    const s = [...sessions.values()].find((item) => item.run === m.id);
    if (!s) return;
    switch (m.type) {
      case "transport-write": {
        const socket = s.socket;
        Promise.resolve()
          .then(() => socket.send(m.data))
          .then(() =>
            worker.postMessage({ type: "write-ack", id: s.run, ok: true }),
          )
          .catch(() =>
            worker.postMessage({ type: "write-ack", id: s.run, ok: false }),
          );
        break;
      }
      case "read-ack":
        s.readAck?.();
        s.readAck = null;
        break;
      case "host-key":
        trustQueue = trustQueue.then(() => confirmKey(s, m)).catch(() => {});
        break;
      case "connected":
        s.state = "connected";
        s.reason = "";
        renderTabs();
        renderHosts();
        updateSession();
        dockerWB?.onConnected(s);
        fitActive();
        worker.postMessage({
          type: "resize",
          id: s.run,
          cols: s.term.cols,
          rows: s.term.rows,
        });
        if (isTouchDevice()) {
          lockTerminalKeyboard(s.term, true);
          if (document.activeElement === s.term?.textarea)
            s.term.textarea.blur();
        } else {
          s.term.focus();
        }
        break;
      case "output":
        filesWB.onTerminalOutput(s, m.data);
        s.term.write(m.data, () =>
          worker?.postMessage({ type: "output-ack", id: s.run }),
        );
        break;
      case "input-ack":
        s.inputAck?.();
        s.inputAck = null;
        break;
      case "closed":
        finish(s, m.reason);
        break;
    }
  }
  async function confirmKey(s, key) {
    if (s.state === "closed") return;
    const name = JSON.stringify([s.cfg.host.toLowerCase(), s.cfg.port]),
      old = known[name];
    if (old?.key === key.key) {
      worker.postMessage({ type: "trust", id: s.run, accept: true });
      return;
    }
    const changed = Boolean(old);
    const body =
      '<p class="' +
      (changed ? "changed-key" : "hint") +
      '">' +
      e(t(changed ? "changedWarning" : "hostWarning")) +
      '</p><dl class="key-info"><dt>' +
      e(t("host")) +
      "</dt><dd>" +
      e(key.host) +
      ":" +
      e(key.port) +
      "</dd><dt>" +
      e(t("algorithm")) +
      "</dt><dd>" +
      e(key.algorithm) +
      "</dd><dt>" +
      e(t("fingerprint")) +
      '</dt><dd id="hostFingerprint">' +
      e(key.fingerprint) +
      "</dd>" +
      (changed
        ? "<dt>" +
          e(t("oldFingerprint")) +
          "</dt><dd>" +
          e(old.fingerprint) +
          "</dd>"
        : "") +
      '</dl><div class="dialog-actions"><button data-trust="cancel">' +
      e(t("cancel")) +
      '</button><button data-trust="once">' +
      e(t("once")) +
      '</button><button data-trust="save" class="primary">' +
      e(t("trust")) +
      "</button></div>";
    const dialog = createBSDialog(
      t(changed ? "changedHost" : "confirmHost"),
      body,
      t("close"),
    );
    const result = await new Promise((resolve) => {
      dialog.addEventListener("close", () => resolve("cancel"), { once: true });
      for (const b of dialog.querySelectorAll("[data-trust]"))
        b.onclick = () => {
          resolve(b.dataset.trust);
          dialog.close();
        };
      s.trustDialog = dialog;
    });
    s.trustDialog = null;
    if (s.state === "closed") return;
    if (result === "save") {
      const next = {
        ...known,
        [name]: {
          key: key.key,
          fingerprint: key.fingerprint,
          algorithm: key.algorithm,
        },
      };
      if (!persist("ssh.known-hosts", next)) {
        worker.postMessage({ type: "trust", id: s.run, accept: false });
        return;
      }
      known = next;
    }
    worker.postMessage({
      type: "trust",
      id: s.run,
      accept: result !== "cancel",
    });
  }
  function createSession(cfg) {
    const id = "ssh-" + Date.now() + "-" + Math.random().toString(36).slice(2);
    const el = document.createElement("div");
    el.className = "terminal-panel";
    const mount = document.createElement("div");
    mount.className = "terminal-mount";
    el.appendChild(mount);
    $("terminalStack").appendChild(el);
    const term = new Terminal({
      fontSize,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
      cursorBlink: true,
      convertEol: true,
      scrollback: 5000,
      theme: terminalThemes.get(terminalTheme).colors,
      allowProposedApi: false,
    });
    const fit = new FitAddon.FitAddon();
    term.loadAddon(fit);
    term.open(mount);
    if (isTouchDevice()) {
      lockTerminalKeyboard(term, true);
      term.textarea?.addEventListener("blur", () => {
        lockTerminalKeyboard(term, true);
      });
      let tapX = 0,
        tapY = 0,
        tapMoved = false,
        lastTouchY = 0,
        lastTouchT = 0,
        scrollAccum = 0,
        velY = 0,
        inertiaRaf = 0;
      const cellHeight = () =>
        Math.max(
          12,
          term._core?._renderService?.dimensions?.css?.cell?.height ||
            fontSize * 1.35,
        );
      const stopInertia = () => {
        if (inertiaRaf) {
          cancelAnimationFrame(inertiaRaf);
          inertiaRaf = 0;
        }
      };
      mount._stopInertia = stopInertia;
      mount.addEventListener(
        "touchstart",
        (event) => {
          stopInertia();
          if (event.touches.length !== 1) {
            tapMoved = true;
            return;
          }
          const touch = event.touches[0];
          tapX = touch.clientX;
          tapY = lastTouchY = touch.clientY;
          lastTouchT = performance.now();
          tapMoved = false;
          scrollAccum = 0;
          velY = 0;
        },
        { passive: true },
      );
      mount.addEventListener(
        "touchmove",
        (event) => {
          if (event.touches.length !== 1) return;
          const touch = event.touches[0];
          const now = performance.now();
          const dy = lastTouchY - touch.clientY;
          const dt = Math.max(1, now - lastTouchT);
          lastTouchY = touch.clientY;
          lastTouchT = now;
          if (
            !tapMoved &&
            Math.hypot(touch.clientX - tapX, touch.clientY - tapY) > 6
          ) {
            tapMoved = true;
          }
          if (tapMoved) {
            event.preventDefault();
            velY = velY * 0.4 + (dy / dt) * 0.6;
            scrollAccum += dy;
            const ch = cellHeight();
            const lines = Math.trunc(scrollAccum / ch);
            if (lines !== 0) {
              scrollAccum -= lines * ch;
              term.scrollLines(lines);
              if (active === id) syncScrollBottom(sessions.get(id));
            }
          }
        },
        { passive: false },
      );
      mount.addEventListener(
        "touchend",
        () => {
          if (!tapMoved) {
            lockTerminalKeyboard(term, false);
            term.focus();
            return;
          }
          if (Math.abs(velY) > 0.15) {
            let v = velY;
            let acc = scrollAccum;
            let prev = performance.now();
            const step = (now) => {
              const dt = Math.min(32, Math.max(1, now - prev));
              prev = now;
              acc += v * dt;
              const ch = cellHeight();
              const lines = Math.trunc(acc / ch);
              if (lines !== 0) {
                acc -= lines * ch;
                term.scrollLines(lines);
                if (active === id) syncScrollBottom(sessions.get(id));
              }
              v *= Math.pow(0.92, dt / 16);
              if (Math.abs(v) > 0.04) {
                inertiaRaf = requestAnimationFrame(step);
              } else {
                inertiaRaf = 0;
              }
            };
            inertiaRaf = requestAnimationFrame(step);
          }
        },
        { passive: true },
      );
      mount.addEventListener("touchcancel", () => {
        stopInertia();
        tapMoved = true;
      });
      mount.addEventListener("pointerdown", (event) => {
        if (event.pointerType && event.pointerType !== "touch") {
          lockTerminalKeyboard(term, false);
        }
      });
    }
    const s = {
      id,
      run: id + "-run-1",
      cfg,
      term,
      fit,
      el,
      viewMode: "terminal",
      fs: { cwd: "", entries: [], loaded: false, loading: false, error: "", cwdTimer: null },
      state: "connecting",
      reason: "",
      socket: null,
      readAck: null,
      inputAck: null,
      inputChain: Promise.resolve(),
    };
    sessions.set(id, s);
    term.onScroll(() => {
      if (active === id) syncScrollBottom(sessions.get(id));
    });
    term.onWriteParsed(() => {
      if (active === id) syncScrollBottom(sessions.get(id));
    });
    term.onData((text) => sendInput(sessions.get(id), text));
    term.onResize(({ cols, rows }) => {
      const current = sessions.get(id);
      if (current?.state === "connected")
        worker.postMessage({ type: "resize", id: current.run, cols, rows });
      if (active === id)
        $("dimensions").textContent = cols + " × " + rows;
    });
    return s;
  }
  let ctrl = false,
    alt = false,
    shift = false;
  const shiftCharMap = {
    "/": "?",
    "-": "_",
    "=": "+",
    "\\": "|",
    "`": "~",
    "[": "{",
    "]": "}",
    ";": ":",
    "'": '"',
    ",": "<",
    ".": ">",
  };
  function clearModifiers() {
    ctrl = alt = shift = false;
    document
      .querySelectorAll("[data-key=ctrl],[data-key=alt],[data-key=shift]")
      .forEach((el) => el.setAttribute("aria-pressed", "false"));
  }
  function sendRawInput(s, text) {
    if (s?.state !== "connected") return;
    const bytes = encoder.encode(text);
    if (bytes.length > 1024 * 1024) {
      BSDialog.toast(
        lang === "zh" ? "单次输入不能超过 1 MB" : "Input must be under 1 MB",
        "error",
      );
      return;
    }
    s.inputChain = s.inputChain
      .then(async () => {
        for (
          let offset = 0;
          offset < bytes.length && s.state === "connected";
          offset += 32768
        ) {
          await new Promise((resolve) => {
            s.inputAck = resolve;
            worker.postMessage({
              type: "input",
              id: s.run,
              data: bytes.slice(offset, offset + 32768),
            });
          });
        }
      })
      .catch(() => {});
  }
  function sendInput(s, text) {
    if (s?.state !== "connected") return;
    if (shift && text.length === 1) {
      if (text >= "a" && text <= "z") text = text.toUpperCase();
      else if (shiftCharMap[text]) text = shiftCharMap[text];
    }
    if (ctrl && text.length === 1) {
      const code = text.toUpperCase().charCodeAt(0);
      if (code >= 64 && code <= 95) text = String.fromCharCode(code - 64);
    }
    if (alt) text = "\x1b" + text;
    clearModifiers();
    sendRawInput(s, text);
  }
  function friendlyError(error) {
    const code = error?.code || error?.message || "";
    return /socket_proxy_disabled/.test(code)
      ? t("proxyDisabled")
      : /permission_denied/.test(code)
        ? t("permissionDenied")
        : t("connectFailed");
  }
  $("connectionForm").onsubmit = async (event) => {
    event.preventDefault();
    if (secretLoading || secretSaving) return;
    const cfg = hostConfig();
    if (!validConfig(cfg)) return;
    if (cfg.auth === "key" && !keyText) {
      showError(t("keyRequired"));
      return;
    }
    if (!window.BookStark?.sockets?.connect) {
      showError(t("bridgeMissing"));
      return;
    }
    if (
      [...sessions.values()].filter((s) => s.state !== "closed").length >= 8
    ) {
      showError(
        lang === "zh" ? "最多同时连接 8 个会话" : "Up to 8 live sessions",
      );
      return;
    }
    if ($("rememberCredentials").checked || hosts.find(h => h.id === cfg.id)?.remember) {
      secretSaving = true;
      setSecretBusy(true);
      try {await saveCredentials(cfg);if (!saveHost(cfg)) return;}
      catch (_) {showError(t("secretFailed"));return;}
      finally {secretSaving = false;setSecretBusy(false);}
    }
    const credentials = {
      password: $("password").value,
      key: keyText,
      passphrase: $("passphrase").value,
    };
    $("password").value = "";
    $("passphrase").value = "";
    $("privateKey").value = "";
    keyText = "";
    $("keyName").textContent = "";
    $("connect").disabled = true;
    let s = reconnectTarget && sessions.get(reconnectTarget);
    if (!s || s.state !== "closed") s = createSession(cfg);
    else {
      const previous = s;
      s = {
        ...previous,
        cfg,
        run: previous.id + "-run-" + Date.now(),
        fs: { cwd: "", entries: [], loaded: false, loading: false, error: "", cwdTimer: null },
        state: "connecting",
        reason: "",
        socket: null,
        readAck: null,
        inputAck: null,
        inputChain: Promise.resolve(),
        trustDialog: null,
      };
      sessions.set(s.id, s);
      s.term?.writeln("\r\n\x1b[90m— " + t("reconnect") + " —\x1b[0m");
    }
    activate(s.id);
    $("connect").disabled = false;
    const current = () => sessions.get(s.id) === s && s.state !== "closed";
    try {
      await ensureEngine();
      if (!current()) return;
      const transport = await BookStark.sockets.connect({
        host: cfg.host,
        port: cfg.port,
      });
      if (!current()) {
        transport.close();
        return;
      }
      s.socket = transport;
      worker.postMessage({
        ...cfg,
        ...credentials,
        type: "connect",
        id: s.run,
        cols: s.term.cols,
        rows: s.term.rows,
      });
      credentials.password = credentials.key = credentials.passphrase = "";
      const socket = s.socket;
      socket.closed.then(() => {
        if (current() && s.socket === socket) {
          worker.postMessage({ type: "close", id: s.run });
          finish(s, t("reconnectHint"));
        }
      });
      const reader = socket.readable.getReader();
      (async () => {
        try {
          while (current()) {
            const { value, done } = await reader.read();
            if (done || !current()) break;
            await new Promise((resolve) => {
              s.readAck = resolve;
              worker.postMessage({ type: "data", id: s.run, data: value });
            });
          }
        } catch (_) {
          if (s.state !== "closed") stop(s);
        } finally {
          reader.releaseLock();
        }
      })();
    } catch (error) {
      if (current())
        finish(
          s,
          error.message === t("moduleFailed")
            ? t("moduleFailed")
            : friendlyError(error),
        );
    } finally {
      credentials.password = credentials.key = credentials.passphrase = "";
      $("connect").disabled = false;
    }
  };
  function fitActive() {
    const s = sessions.get(active);
    if (s && !editorMode && s.term && s.viewMode !== "files" && s.viewMode !== "docker") {
      const buf = s.term.buffer?.active;
      const wasAtBottom = !buf || buf.viewportY >= buf.baseY - 1;
      try {
        s.fit.fit();
      } catch (_) {}
      if (wasAtBottom) s.term.scrollToBottom();
      updateSession();
      syncScrollBottom(s);
    }
  }
  new ResizeObserver(() => {
    fitActive();
    positionTerminalThemeMenu();
  }).observe($("terminalStack"));
  if (window.visualViewport) {
    const syncViewport = () => {
      const vv = window.visualViewport;
      const appEl = $("app");
      const docH = document.documentElement.clientHeight;
      if (vv && vv.height > 120 && vv.height < docH - 20) {
        appEl.style.height = Math.round(vv.height) + "px";
        appEl.style.top = Math.round(vv.offsetTop) + "px";
        appEl.style.bottom = "auto";
      } else {
        appEl.style.height = "";
        appEl.style.top = "";
        appEl.style.bottom = "";
      }
      fitActive();
      positionTerminalThemeMenu();
    };
    window.visualViewport.addEventListener("resize", syncViewport);
    window.visualViewport.addEventListener("scroll", syncViewport);
  }
  $("disconnect").onclick = async () => {
    const s = sessions.get(active);
    if (s && (await BSDialog.confirm2(t("confirmDisconnect")))) stop(s);
  };
  $("reconnect").onclick = () => {
    const s = sessions.get(active);
    if (s) openEditor(s.cfg, s.id);
  };
  function setFont(delta) {
    fontSize = Math.max(10, Math.min(24, fontSize + delta));
    localStorage.setItem("ssh.font-size", String(fontSize));
    for (const s of sessions.values()) {
      if (s.term) s.term.options.fontSize = fontSize;
    }
    fitActive();
  }
  $("smallerFont").onclick = () => setFont(-1);
  $("largerFont").onclick = () => setFont(1);
  const themeMenu = $("terminalThemeMenu");
  const themeOptions = $("terminalThemeOptions");
  let themeTrigger = null;
  function renderTerminalThemeOptions() {
    const defaultAccents = { blue: "#3465a4", red: "#cc0000", green: "#4e9a06", yellow: "#c4a000" };
    for (const [id, { label, group, colors }] of terminalThemes) {
      const option = document.createElement("button");
      option.type = "button";
      option.className = "terminal-theme-option";
      option.tabIndex = -1;
      option.dataset.theme = id;
      option.setAttribute("role", "menuitemradio");

      const swatch = document.createElement("span");
      swatch.className = "terminal-theme-swatch";
      swatch.setAttribute("aria-hidden", "true");
      swatch.style.backgroundColor = colors.background;
      for (const [key, fallback] of Object.entries(defaultAccents)) {
        const chip = document.createElement("span");
        chip.style.backgroundColor = colors[key] || fallback;
        swatch.append(chip);
      }
      const name = document.createElement("span");
      name.textContent = t(label);
      if (id === "default") name.dataset.i18n = label;
      const check = document.createElement("i");
      check.className = "fa-solid fa-check terminal-theme-check";
      check.setAttribute("aria-hidden", "true");
      option.append(swatch, name, check);
      $("terminal-theme-" + group).append(option);
    }
  }
  function syncThemeChipLabel() {
    const entry = terminalThemes.get(terminalTheme);
    if (!entry) return;
    const nameEl = $("statusThemeName");
    if (nameEl) nameEl.textContent = t(entry.label);
  }
  function applyTerminalTheme() {
    const { colors } = terminalThemes.get(terminalTheme);
    const chrome = window.sshTerminalThemeChrome(terminalTheme);
    const root = document.documentElement;
    root.dataset.theme = terminalTheme;
    root.dataset.themeMode = chrome.isLight ? "light" : "dark";
    for (const [prop, val] of Object.entries(chrome.vars)) {
      root.style.setProperty(prop, val);
    }
    $("terminalStack").style.setProperty("--terminal-bg", colors.background);
    const dots = $("statusThemeDots")?.querySelectorAll("span");
    if (dots) {
      chrome.swatches.slice(0, dots.length).forEach((color, idx) => {
        dots[idx].style.backgroundColor = color;
      });
    }
    syncThemeChipLabel();
    for (const option of themeOptions.querySelectorAll("[data-theme]")) {
      option.setAttribute("aria-checked", String(option.dataset.theme === terminalTheme));
    }
    for (const s of sessions.values()) {
      if (s.term) s.term.options.theme = colors;
    }
  }
  function closeTerminalThemeMenu(restoreFocus = false) {
    if (!themeTrigger) return;
    const button = themeTrigger;
    themeTrigger = null;
    themeMenu.hidden = true;
    themeMenu.classList.remove("from-bottom");
    button.setAttribute("aria-expanded", "false");
    if (restoreFocus) button.focus({ preventScroll: true });
  }
  function positionTerminalThemeMenu() {
    if (!themeTrigger) return;
    const anchor = themeTrigger.getBoundingClientRect();
    if (!anchor.width) {
      closeTerminalThemeMenu();
      return;
    }
    const inset = 8;
    const width = themeMenu.offsetWidth;
    const maxLeft = window.innerWidth - width - inset;
    const isBottomTrigger =
      themeTrigger.id === "statusThemeChip" || themeTrigger.id === "sidebarThemeBtn";
    themeMenu.classList.toggle("from-bottom", isBottomTrigger);

    if (isBottomTrigger) {
      const left =
        themeTrigger.id === "sidebarThemeBtn"
          ? Math.min(Math.max(inset, anchor.left - width + anchor.width), maxLeft)
          : Math.max(inset, Math.min(anchor.right - width, maxLeft));
      const maxH = Math.max(120, anchor.top - inset * 2 - 7);
      themeMenu.style.maxHeight = `${Math.min(460, maxH)}px`;
      const menuH = themeMenu.offsetHeight;
      const top = Math.max(inset, anchor.top - menuH - 7);
      themeMenu.style.left = `${left}px`;
      themeMenu.style.top = `${top}px`;
      themeMenu.style.setProperty("--theme-menu-caret", `${Math.max(14, Math.min(width - 14, anchor.left + anchor.width / 2 - left))}px`);
      return;
    }

    const isMobile = themeTrigger.id === "mobileTerminalThemeButton";
    const left = Math.max(inset, isMobile ? maxLeft : Math.min(anchor.right - width, maxLeft));
    const top = anchor.bottom + 7;
    const termRect = $("terminalStack").getBoundingClientRect();
    const splitRect = $("workspaceSplit").getBoundingClientRect();
    const bottom = termRect.height > 0 ? termRect.bottom : (splitRect.bottom || window.innerHeight - 28);
    themeMenu.style.left = `${left}px`;
    themeMenu.style.top = `${top}px`;
    themeMenu.style.maxHeight = `${Math.max(0, bottom - top - inset)}px`;
    themeMenu.style.setProperty("--theme-menu-caret", `${Math.max(14, Math.min(width - 14, anchor.left + anchor.width / 2 - left))}px`);
  }
  function openTerminalThemeMenu(button) {
    if (themeTrigger === button) return;
    closeTerminalThemeMenu();
    themeTrigger = button;
    themeMenu.hidden = false;
    button.setAttribute("aria-expanded", "true");
    positionTerminalThemeMenu();
    themeOptions.querySelector('[aria-checked="true"]')?.focus();
  }
  for (const button of [
    ...$("terminalActions").querySelectorAll(".terminal-theme-trigger"),
    $("statusThemeChip"),
    $("sidebarThemeBtn"),
  ].filter(Boolean)) {
    button.onclick = () => {
      if (themeTrigger === button) closeTerminalThemeMenu(true);
      else openTerminalThemeMenu(button);
    };
    button.onkeydown = (event) => {
      if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
      event.preventDefault();
      openTerminalThemeMenu(button);
    };
  }
  themeOptions.onclick = (event) => {
    const option = event.target.closest("[data-theme]");
    if (!option) return;
    terminalTheme = option.dataset.theme;
    applyTerminalTheme();
    persist("ssh.terminal-theme", terminalTheme);
    closeTerminalThemeMenu(true);
  };
  themeOptions.onkeydown = (event) => {
    if (event.key === "Tab" || event.key === "Escape") {
      if (event.key === "Escape") event.preventDefault();
      closeTerminalThemeMenu(true);
      return;
    }
    const options = [...themeOptions.querySelectorAll("[data-theme]")];
    const current = options.indexOf(document.activeElement);
    const next = {
      ArrowDown: (current + 1) % options.length,
      ArrowUp: (current - 1 + options.length) % options.length,
      Home: 0,
      End: options.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    options[next].focus();
  };
  const dismissTerminalThemeMenu = (event) => {
    if (themeTrigger && !themeTrigger.contains(event.target) && !themeMenu.contains(event.target)) {
      closeTerminalThemeMenu();
    }
  };
  document.addEventListener("pointerdown", dismissTerminalThemeMenu, true);
  document.addEventListener("focusin", dismissTerminalThemeMenu);
  renderTerminalThemeOptions();
  applyTerminalTheme();
  function setZen(on) {
    closeTerminalThemeMenu();
    const enabled = Boolean(on) && !editorMode;
    $("app").classList.toggle("zen-mode", enabled);
    $("zenExit").hidden = !enabled;
    $("zenToggle").setAttribute("aria-pressed", String(enabled));
    $("moreWrap").classList.remove("open");
    $("mobileMore").setAttribute("aria-expanded", "false");
    requestAnimationFrame(() => {
      fitActive();
      const s = sessions.get(active);
      if (s?.term && s.viewMode !== "files" && s.viewMode !== "docker" && !isTouchDevice()) s.term.focus();
    });
  }
  function syncScrollBottom(s) {
    const btn = $("scrollBottomBtn");
    if (!btn) return;
    if (!s?.term || s.viewMode === "files" || s.viewMode === "docker") {
      btn.hidden = true;
      return;
    }
    const buf = s.term.buffer.active;
    btn.hidden = buf.baseY <= 0 || buf.viewportY >= buf.baseY;
  }
  const scrollBottomBtn = $("scrollBottomBtn");
  const jumpToBottom = (event) => {
    event.preventDefault();
    event.stopPropagation();
    const s = sessions.get(active);
    if (!s?.term) return;
    s.el?.querySelector(".terminal-mount")?._stopInertia?.();
    s.term.scrollToBottom();
    syncScrollBottom(s);
    requestAnimationFrame(() => syncScrollBottom(s));
  };
  scrollBottomBtn.tabIndex = -1;
  scrollBottomBtn.addEventListener("touchstart", (event) => {
    event.preventDefault();
    event.stopPropagation();
  }, { passive: false });
  scrollBottomBtn.addEventListener("touchend", jumpToBottom, { passive: false });
  scrollBottomBtn.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    event.stopPropagation();
  });
  scrollBottomBtn.addEventListener("click", jumpToBottom);
  $("zenToggle").onclick = () =>
    setZen(!$("app").classList.contains("zen-mode"));
  $("zenExit").onclick = () => setZen(false);
  $("mobileMore").onclick = (event) => {
    event.stopPropagation();
    const open = !$("moreWrap").classList.contains("open");
    $("moreWrap").classList.toggle("open", open);
    $("mobileMore").setAttribute("aria-expanded", String(open));
  };
  document.addEventListener("click", (event) => {
    if (!event.target.closest("#moreWrap")) {
      $("moreWrap").classList.remove("open");
      $("mobileMore").setAttribute("aria-expanded", "false");
    }
  });
  $("searchTerminal").onclick = () => {
    $("searchBar").hidden = !$("searchBar").hidden;
    if (!$("searchBar").hidden) $("terminalQuery").focus();
    fitActive();
  };
  $("closeSearch").onclick = () => {
    $("searchBar").hidden = true;
    fitActive();
    if (!isTouchDevice()) sessions.get(active)?.term.focus();
  };
  function findNext() {
    const s = sessions.get(active),
      q = $("terminalQuery").value.toLowerCase();
    if (!s || !q) return;
    const buffer = s.term.buffer.active,
      matches = [];
    for (let y = 0; y < buffer.length; y++) {
      const line = buffer.getLine(y),
        columns = [];
      let text = "";
      for (let x = 0; x < line.length; x++) {
        const cell = line.getCell(x),
          width = cell.getWidth();
        if (!width) continue;
        const chars = cell.getChars() || " ";
        text += chars;
        for (let n = 0; n < chars.length; n++)
          columns.push({ start: x, end: x + width });
      }
      const lower = text.toLowerCase();
      for (
        let at = lower.indexOf(q);
        at >= 0;
        at = lower.indexOf(q, at + Math.max(q.length, 1))
      ) {
        const start = columns[at],
          end = columns[at + q.length - 1];
        if (start && end)
          matches.push({ x: start.start, y, length: end.end - start.start });
      }
    }
    if (!matches.length) {
      $("searchResult").textContent = t("noResult");
      return;
    }
    if (s.searchKey !== q) {
      s.searchKey = q;
      s.searchAfter = null;
    }
    let index = s.searchAfter
      ? matches.findIndex(
          (m) =>
            m.y > s.searchAfter.y ||
            (m.y === s.searchAfter.y && m.x > s.searchAfter.x),
        )
      : 0;
    if (index < 0) index = 0;
    const match = matches[index];
    s.term.select(match.x, match.y, match.length);
    s.term.scrollToLine(Math.max(0, match.y - 2));
    s.searchAfter = match;
    $("searchResult").textContent = index + 1 + " / " + matches.length;
  }
  $("findNext").onclick = findNext;
  $("terminalQuery").onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      findNext();
    }
  };
  $("copyTerminal").onclick = async () => {
    const s = sessions.get(active),
      text = s?.term.getSelection();
    if (!text) {
      BSDialog.toast(t("copyHint"));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      BSDialog.toast(t("copied"), "success");
    } catch (_) {
      BSDialog.toast(t("copyFallback"));
    }
  };
  async function pasteText(text, refocus = true) {
    const s = sessions.get(active);
    if (s?.state !== "connected" || !text) return;
    if (/[\r\n]/.test(text) && !(await BSDialog.confirm2(t("pasteWarning"))))
      return;
    s.term.paste(text);
    if (refocus && !isTouchDevice()) s.term.focus();
  }
  async function triggerPaste(refocus = true) {
    try {
      const text = await navigator.clipboard.readText();
      await pasteText(text, refocus);
      return;
    } catch (_) {}
    const dialog = createBSDialog(
      t("paste"),
      '<p class="hint">' +
        e(t("pasteHint")) +
        '</p><label class="sr-only" for="pasteText">' +
        e(t("paste")) +
        '</label><textarea id="pasteText" spellcheck="false"></textarea><div class="dialog-actions"><button id="cancelPaste">' +
        e(t("cancel")) +
        '</button><button id="sendPaste" class="primary">' +
        e(t("send")) +
        "</button></div>",
      t("close"),
    );
    $("cancelPaste").onclick = () => dialog.close();
    $("sendPaste").onclick = () => {
      const text = $("pasteText").value;
      dialog.close();
      pasteText(text, refocus);
    };
    if (!isTouchDevice()) $("pasteText").focus();
  }
  $("pasteTerminal").onclick = () => triggerPaste(true);
  const keys = {
    esc: "\x1b",
    tab: "\t",
    del: "\x1b[3~",
    left: "\x1b[D",
    down: "\x1b[B",
    up: "\x1b[A",
    right: "\x1b[C",
    home: "\x1b[H",
    end: "\x1b[F",
    pgup: "\x1b[5~",
    pgdn: "\x1b[6~",
    "ctrl-c": "\x03",
    "ctrl-l": "\x0c",
    slash: "/",
    dash: "-",
    pipe: "|",
    tilde: "~",
    backslash: "\\",
    underscore: "_",
    equal: "=",
    dollar: "$",
    amp: "&",
    backtick: "`",
    lbrace: "{",
    rbrace: "}",
    lbracket: "[",
    rbracket: "]",
    lt: "<",
    gt: ">",
    star: "*",
  };
  const csiLetterKeys = { up: "A", down: "B", right: "C", left: "D", home: "H", end: "F" };
  const csiTildeKeys = { del: "3", pgup: "5", pgdn: "6" };
  function sendExtraKey(s, key) {
    if (s?.state !== "connected") return;
    if (key === "ctrl-c" || key === "ctrl-l") {
      clearModifiers();
      sendRawInput(s, keys[key]);
      return;
    }
    const mod = 1 + (shift ? 1 : 0) + (alt ? 2 : 0) + (ctrl ? 4 : 0);
    if (key === "tab" && shift && !ctrl && !alt) {
      clearModifiers();
      sendRawInput(s, "\x1b[Z");
      return;
    }
    if (mod > 1 && csiLetterKeys[key]) {
      clearModifiers();
      sendRawInput(s, `\x1b[1;${mod}${csiLetterKeys[key]}`);
      return;
    }
    if (mod > 1 && csiTildeKeys[key]) {
      clearModifiers();
      sendRawInput(s, `\x1b[${csiTildeKeys[key]};${mod}~`);
      return;
    }
    sendInput(s, keys[key]);
  }
  function updateViewportMetrics() {
    const w = window.innerWidth;
    const h = window.visualViewport?.height || window.innerHeight;
    if (Math.abs(w - lastViewportWidth) > 80) {
      lastViewportWidth = w;
      maxViewportHeight = h;
      keyboardWasOpen = false;
      return;
    }
    if (h > maxViewportHeight) maxViewportHeight = h;
    if (!isTouchDevice()) return;
    if (maxViewportHeight - h >= 120) {
      keyboardWasOpen = true;
    } else if (keyboardWasOpen && maxViewportHeight - h < 80) {
      keyboardWasOpen = false;
      const cur = sessions.get(active);
      if (cur?.term) {
        if (document.activeElement === cur.term.textarea)
          cur.term.textarea.blur();
        lockTerminalKeyboard(cur.term, true);
      }
    }
  }
  window.addEventListener("resize", updateViewportMetrics);
  window.visualViewport?.addEventListener("resize", updateViewportMetrics);
  const extraKeysEl = $("extraKeys");
  const preventExtraFocus = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  extraKeysEl.addEventListener("touchstart", preventExtraFocus, {
    passive: false,
  });
  extraKeysEl.addEventListener("pointerdown", preventExtraFocus);
  extraKeysEl.addEventListener("mousedown", preventExtraFocus);
  let lastExtraTouchAt = 0;
  function ensureExtraKeyNoKeyboard() {
    if (!isTouchDevice()) return;
    const s = sessions.get(active);
    const ta = s?.term?.textarea;
    if (!ta) return;
    if (!isSoftKeyboardOpen()) {
      lockTerminalKeyboard(s.term, true);
      if (document.activeElement === ta) ta.blur();
    }
  }
  let keysPage = 1;
  function setKeysPage(page) {
    keysPage = page;
    extraKeysEl.querySelectorAll(".extra-keys-page").forEach((el) => {
      el.hidden = Number(el.dataset.keysPage) !== keysPage;
    });
  }
  function triggerExtraKey(b) {
    ensureExtraKeyNoKeyboard();
    const action = b.dataset.action;
    if (action === "keys-page") {
      setKeysPage(keysPage === 1 ? 2 : 1);
      return;
    }
    if (action === "copy") {
      $("copyTerminal").click();
      return;
    }
    if (action === "paste") {
      triggerPaste(false);
      return;
    }
    const key = b.dataset.key;
    if (key === "ctrl" || key === "alt" || key === "shift") {
      if (key === "ctrl") ctrl = !ctrl;
      else if (key === "alt") alt = !alt;
      else shift = !shift;
      const on = key === "ctrl" ? ctrl : key === "alt" ? alt : shift;
      b.setAttribute("aria-pressed", String(on));
    } else if (keys[key]) {
      sendExtraKey(sessions.get(active), key);
    }
  }
  for (const b of extraKeysEl.querySelectorAll("button")) {
    b.type = "button";
    b.tabIndex = -1;
    let touchActive = false;
    let touchX = 0;
    let touchY = 0;
    b.addEventListener(
      "touchstart",
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        ensureExtraKeyNoKeyboard();
        const touch = event.changedTouches[0];
        if (touch) {
          touchX = touch.clientX;
          touchY = touch.clientY;
        }
        touchActive = true;
        b.classList.add("pressed");
      },
      { passive: false },
    );
    b.addEventListener(
      "touchend",
      (event) => {
        event.preventDefault();
        event.stopPropagation();
        b.classList.remove("pressed");
        if (!touchActive) return;
        touchActive = false;
        const touch = event.changedTouches[0];
        const dx = touch ? touch.clientX - touchX : 0;
        const dy = touch ? touch.clientY - touchY : 0;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) {
          lastExtraTouchAt = Date.now();
          setKeysPage(dx < 0 ? 2 : 1);
          return;
        }
        const moved = Math.hypot(dx, dy) > 28;
        if (!moved) {
          lastExtraTouchAt = Date.now();
          triggerExtraKey(b);
        }
      },
      { passive: false },
    );
    b.addEventListener("touchcancel", () => {
      touchActive = false;
      b.classList.remove("pressed");
    });
    b.addEventListener("pointerdown", preventExtraFocus);
    b.addEventListener("mousedown", preventExtraFocus);
    b.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (Date.now() - lastExtraTouchAt < 500) return;
      triggerExtraKey(b);
    });
  }
  window.addEventListener("beforeunload", (event) => {
    if ([...sessions.values()].some((s) => s.state !== "closed")) {
      event.preventDefault();
      event.returnValue = "";
    }
  });
  window.addEventListener("pagehide", () => {
    for (const s of sessions.values()) s.socket?.close();
    worker?.terminate();
  });
  syncCasing();
  translate();
  authFields();
})();
