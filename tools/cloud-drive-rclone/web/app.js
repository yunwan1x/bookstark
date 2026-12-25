(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const Icons = window.CloudIcons;

  const providerMeta = {
    onedrive: { label: 'OneDrive', shortTag: '', placeholder: '例如：公司 OneDrive' },
    drive:    { label: 'Google Drive', shortTag: '', placeholder: '例如：团队 Drive' },
    alipan:   { label: '阿里云盘', shortTag: '', placeholder: '例如：我的阿里云盘' },
    baidupan: { label: '百度网盘', shortTag: '', placeholder: '例如：我的百度网盘' },
    pan115:   { label: '115 网盘', shortTag: '', placeholder: '例如：我的 115' },
    pan123:   { label: '123 云盘', shortTag: '', placeholder: '例如：我的 123 盘' },
    webdav:   { label: 'WebDAV', shortTag: 'WebDAV', placeholder: '例如：NAS WebDAV' },
    sftp:     { label: 'SFTP', shortTag: 'SFTP', placeholder: '例如：生产服务器' },
    smb:      { label: 'SMB', shortTag: 'SMB', placeholder: '例如：内网共享' },
    s3:       { label: 'S3 存储', shortTag: 'S3', placeholder: '例如：归档存储' }
  };
  const connectableTypes = ['onedrive', 'drive', 'alipan', 'baidupan', 'pan115', 'pan123', 'webdav', 'sftp', 'smb', 's3'];

  const providerModes = {
    drive: [
      { id: 'oauth', label: '自有 OAuth 授权' },
      { id: 'token', label: 'Refresh Token' }
    ],
    alipan: [
      { id: 'qr', label: '扫码登录（免密钥）' },
      { id: 'oauth', label: '自有 OAuth 授权' },
      { id: 'token', label: 'Refresh Token' }
    ],
    baidupan: [
      { id: 'oauth', label: 'OAuth 授权（直连）' },
      { id: 'token', label: 'Refresh Token' }
    ],
    pan115: [
      { id: 'qr', label: '二维码扫码' },
      { id: 'token', label: '开放平台 Token' },
      { id: 'cookie', label: 'Cookie 登录' }
    ],
    pan123: [
      { id: 'account', label: '账号密码直连' },
      { id: 'open', label: '开放平台 API' }
    ]
  };

  // [key, label, inputType, required, placeholder, fullWidth, options?]
  const fields = {
    webdav: [
      ['url', 'WebDAV 地址', 'url', true, 'https://dav.example.com/', true],
      ['user', '用户名', 'text', false, '可选', false],
      ['pass', '密码', 'password', false, '可选', false]
    ],
    s3: [
      ['endpoint', '服务端点', 'url', false, 'https://s3.example.com（AWS 可留空）', true],
      ['region', '区域', 'text', false, 'us-east-1', false],
      ['bookstark_root', '默认存储桶及路径', 'text', false, 'bucket/path', false],
      ['access_key_id', 'Access Key ID', 'text', true, '', false],
      ['secret_access_key', 'Secret Access Key', 'password', true, '', false]
    ],
    sftp: [
      ['host', '主机名或 IP', 'text', true, '192.168.1.10', false],
      ['port', '端口', 'number', false, '22', false],
      ['user', '用户名', 'text', true, 'root', false],
      ['pass', '密码', 'password', false, '使用私钥时可留空', false],
      ['bookstark_root', '默认目录', 'text', false, '/home/user', true],
      ['key_pem', 'SSH 私钥（可选）', 'textarea', false, '-----BEGIN OPENSSH PRIVATE KEY-----', true],
      ['key_file_pass', '私钥口令', 'password', false, '私钥无加密可留空', false],
      ['host_keys', '主机公钥', 'text', false, 'ssh-ed25519 AAAA…', false]
    ],
    smb: [
      ['host', '主机名或 IP', 'text', true, '192.168.1.20', false],
      ['port', '端口', 'number', false, '445', false],
      ['user', '用户名', 'text', true, '', false],
      ['pass', '密码', 'password', false, '', false],
      ['domain', '域（可选）', 'text', false, 'WORKGROUP', false],
      ['bookstark_root', '共享名及目录', 'text', false, 'share/path', false]
    ],
    'drive:oauth': [
      ['client_id', 'Client ID', 'text', true, 'Google Cloud OAuth Client ID', false],
      ['client_secret', 'Client Secret', 'password', true, 'Google Cloud OAuth Client Secret', false],
      ['redirect_uri', '回调地址（可选）', 'url', false, '默认 http://127.0.0.1:53682/（须与 GCP 重定向 URI 一致）', true],
      ['root_folder_id', '根文件夹 ID（可选）', 'text', false, '留空为我的云端硬盘根目录', false],
      ['bookstark_root', '默认子目录（可选）', 'text', false, '留空为根目录', false]
    ],
    'drive:token': [
      ['client_id', 'Client ID', 'text', true, '签发此 Token 的 Google OAuth Client ID', false],
      ['client_secret', 'Client Secret', 'password', true, '签发此 Token 的 Google OAuth Client Secret', false],
      ['refresh_token', 'Refresh Token', 'password', true, '以 1// 开头的 Google OAuth refresh_token', true],
      ['root_folder_id', '根文件夹 ID（可选）', 'text', false, '留空为我的云端硬盘根目录', false],
      ['bookstark_root', '默认子目录（可选）', 'text', false, '留空为根目录', false]
    ],
    'alipan:qr': [
      ['drive_type', '挂载空间', 'select', false, '', false, [['resource', '资源库'], ['backup', '备份盘'], ['default', '默认空间']]],
      ['bookstark_root', '默认目录（可选）', 'text', false, '留空为根目录', false]
    ],
    'alipan:oauth': [
      ['client_id', 'Client ID (AppId)', 'text', true, '阿里云盘开放平台 AppId', false],
      ['client_secret', 'Client Secret', 'password', true, '阿里云盘开放平台 AppSecret', false],
      ['drive_type', '挂载空间', 'select', false, '', false, [['resource', '资源库'], ['backup', '备份盘'], ['default', '默认空间']]],
      ['bookstark_root', '默认目录（可选）', 'text', false, '留空为根目录', false]
    ],
    'alipan:token': [
      ['refresh_token', 'Refresh Token', 'password', true, '从授权工具获取的 refresh_token', true],
      ['alipan_mode', '刷新通道', 'select', false, '', false, [['tv', '内置 TV 刷新（免密钥）'], ['online', '在线刷新 API（OpenList）'], ['oauth', '自有 OAuth 刷新']]],
      ['drive_type', '挂载空间', 'select', false, '', false, [['resource', '资源库'], ['backup', '备份盘'], ['default', '默认空间']]],
      ['oauth_token_url', '刷新接口地址（在线模式可选）', 'url', false, 'https://api.oplist.org/alicloud/renewapi', true]
    ],
    'baidupan:oauth': [
      ['client_id', 'AppKey (Client ID)', 'text', true, '百度网盘开放平台 AppKey', false],
      ['client_secret', 'SecretKey (Client Secret)', 'password', true, '百度网盘开放平台 SecretKey', false],
      ['bookstark_root', '默认目录（可选）', 'text', false, '例如：apps/应用目录（留空为根目录）', true]
    ],
    'baidupan:token': [
      ['refresh_token', 'Refresh Token', 'password', true, '粘贴 refresh_token', true],
      ['access_token', 'Access Token（可选）', 'password', false, '留空则自动通过刷新接口换取', true],
      ['oauth_token_url', '在线刷新地址（可选）', 'url', false, 'https://api.oplist.org/baiduyun/renewapi', true],
      ['client_id', 'AppKey（本地直连刷新时填写）', 'text', false, '可选', false],
      ['client_secret', 'SecretKey（本地直连刷新时填写）', 'password', false, '可选', false]
    ],
    'pan115:qr': [
      ['client_id', '开放平台 AppID（留空则原生扫码）', 'text', false, '填 AppID 走 PKCE 开放平台；留空走原生扫码', true],
      ['root_folder_id', '根文件夹 CID（可选）', 'text', false, '0（默认根目录）', false],
      ['bookstark_root', '默认子目录（可选）', 'text', false, '留空为根目录', false]
    ],
    'pan115:token': [
      ['refresh_token', 'Refresh Token', 'password', true, '115 开放平台 refresh_token（自动单次轮换持久化）', true],
      ['access_token', 'Access Token（可选）', 'password', false, '留空将自动刷新获取', true],
      ['root_folder_id', '根文件夹 CID（可选）', 'text', false, '0（默认根目录）', false]
    ],
    'pan115:cookie': [
      ['cookie', '115 会话 Cookie', 'textarea', true, 'UID=…; CID=…; SEID=…', true],
      ['root_folder_id', '根文件夹 CID（可选）', 'text', false, '0（默认根目录）', false]
    ],
    'pan123:account': [
      ['user', '手机号或邮箱', 'text', true, '123 云盘登录账号', false],
      ['pass', '登录密码', 'password', true, '自动加密保存', false],
      ['bookstark_root', '默认目录（可选）', 'text', false, '留空为根目录', true]
    ],
    'pan123:open': [
      ['client_id', 'Client ID', 'text', false, '123 开放平台 Client ID', false],
      ['client_secret', 'Client Secret', 'password', false, '123 开放平台 Client Secret', false],
      ['refresh_token', 'Refresh Token（可选，与上方二选一）', 'password', false, '使用 OpenList 刷新接口时填写', true],
      ['oauth_token_url', '在线刷新地址（可选）', 'url', false, 'https://api.oplist.org/123cloud/renewapi', true]
    ]
  };

  const trashProviders = new Set(['alipan', 'onedrive', 'drive', 'pan115', 'pan123']);
  const directLinkProviders = new Set(['alipan', 'baidupan', 'pan115', 'pan123', 'onedrive', 's3']);

  const savedConfig = 'rclone_conf_v2';
  const lastFolderKey = 'cloud-drive.last-folder.v1';
  const oauthProviders = new Set(['onedrive']);
  const state = {
    ready: false,
    remotes: [],
    view: 'browse',
    active: '',
    path: '',
    results: [],
    selected: new Map(),
    focused: null,
    inspecting: false,
    search: null,
    viewMode: 'list',
    sortBy: 'name:asc',
    browseLoading: false,
    browseLoadingText: '',
    browseError: '',
    browseDirty: false,
    quotas: new Map(),
    left: { remote: '', path: '', items: [], chosen: new Set(), loading: false, loadingText: '', error: '' },
    right: { remote: '', path: '', items: [], chosen: new Set(), loading: false, loadingText: '', error: '' },
    jobs: [],
    jobsOpen: false
  };

  let busy = false;
  let cancelled = false;
  let importPlan;
  let folderTarget;
  let uploadTarget;
  let manageTarget;
  let renameTarget = null;
  let deleteTargets = [];
  let transferCtx = { mode: 'move', items: [], completed: [], total: 0, remote: '', path: '', folders: [] };
  let previewItem = null;
  let previewBlobUrl = null;
  let previewReqSeq = 0;
  let ctxOpenedAt = 0;
  let authName;
  let currentAuthMode = '';
  let qrPollTimer = null;
  let qrPollGen = 0;
  let qrPollInFlight = false;
  let qrActiveName = '';
  let lastSaved = '';
  let persistenceFailed = false;

  function hydrateStaticIcons() {
    for (const node of document.querySelectorAll('[data-ui-icon]')) {
      node.replaceChildren(Icons.ui(node.dataset.uiIcon));
    }
  }

  function providerLabel(type) {
    return providerMeta[type]?.label || type || '未知类型';
  }

  function remoteByName(name) {
    return state.remotes.find(r => r.name === name);
  }

  let noticeTimer;
  function report(id, message, error = false, options = {}) {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.dataset.error = String(error);
    if (id === 'status') {
      const dock = document.querySelector('.status-dock');
      clearTimeout(noticeTimer);
      if (options.silent && !error) {
        dock.hidden = true;
      } else {
        dock.hidden = false;
        noticeTimer = setTimeout(() => { dock.hidden = true; }, error ? 8000 : 2200);
      }
      const dot = $('status-dot');
      const engine = $('status-label');
      if (error) {
        dot.dataset.state = 'error';
        engine.textContent = state.ready ? '操作提示' : '引擎异常';
      } else if (busy) {
        dot.dataset.state = 'busy';
        engine.textContent = 'rclone 运行中';
      } else if (state.ready) {
        dot.dataset.state = 'ready';
        engine.textContent = 'rclone 引擎就绪';
      } else {
        dot.dataset.state = 'busy';
        engine.textContent = 'rclone 引擎加载中';
      }
    }
  }

  function setProgress(opts = null) {
    const track = $('progress-track');
    const fill = $('progress-fill');
    const pct = $('progress-pct');
    const route = $('progress-route');
    if (!opts) {
      track.hidden = true;
      pct.hidden = true;
      route.hidden = true;
      fill.classList.remove('indeterminate');
      fill.style.width = '0%';
      return;
    }
    track.hidden = false;
    if (opts.route) {
      route.textContent = opts.route;
      route.hidden = false;
    } else {
      route.hidden = true;
    }
    if (typeof opts.percent === 'number') {
      const clamped = Math.max(0, Math.min(100, Math.round(opts.percent)));
      fill.classList.remove('indeterminate');
      fill.style.width = `${clamped}%`;
      pct.textContent = `${clamped}%`;
      pct.hidden = false;
    } else {
      fill.style.width = '';
      fill.classList.add('indeterminate');
      pct.hidden = true;
    }
  }

  function element(tag, text, options = {}) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    for (const [name, value] of Object.entries(options)) node.setAttribute(name, value);
    return node;
  }

  function button(label, action, options = {}) {
    const node = element('button', label, { type: 'button', ...options });
    node.addEventListener('click', action);
    return node;
  }

  function call(op, payload = {}, file = null) {
    return new Promise((resolve, reject) => {
      window.runCloudDrive(JSON.stringify({ op, ...payload }), file, (result, error) => {
        if (error) reject(new Error(error));
        else resolve(typeof result === 'string' ? JSON.parse(result) : result);
      });
    });
  }

  async function persist() {
    const conf = await call('persist');
    if (conf === lastSaved) return;
    try {
      await window.BookStark.secrets.set(savedConfig, conf);
      lastSaved = conf;
      persistenceFailed = false;
    } catch (_) {
      persistenceFailed = true;
      throw new Error('无法保存配置。请先导出 rclone.conf，再检查工具存储权限。');
    }
  }

  async function work(callback, status = 'status', canCancel = true, options = {}) {
    if (busy || !state.ready) return false;
    busy = true;
    renderControls();
    cancelled = false;
    $('cancel').hidden = !canCancel || status !== 'status';
    document.body.setAttribute('aria-busy', 'true');
    if (options.inlineLoading && status === 'status') {
      document.body.dataset.inlineLoading = 'true';
    }
    if (status === 'status') {
      $('status-dot').dataset.state = 'busy';
      $('status-label').textContent = 'rclone 运行中';
    }
    let success = false;
    try {
      await callback();
      success = true;
    } catch (error) {
      report(status, error.message, true);
    } finally {
      busy = false;
      document.body.removeAttribute('aria-busy');
      delete document.body.dataset.inlineLoading;
      $('cancel').hidden = true;
      setProgress(null);
      if (status === 'status' && $('status').dataset.error !== 'true') {
        $('status-dot').dataset.state = 'ready';
        $('status-label').textContent = 'rclone 引擎就绪';
      }
      renderControls();
    }
    return success;
  }

  async function task(options, status = 'status') {
    if (!options.remote) return false;
    const inline = status === 'status';
    return await work(async () => {
      const targetLabel = options.path ? `${options.remote} / ${base(options.path)}` : options.remote;
      report(status, `正在读取 ${targetLabel}…`, false, { silent: inline });
      if (!inline) setProgress({});
      const items = await call('list', { name: options.remote, path: options.path });
      options.set(items);
      await persist();
      document.querySelector('.status-dock').hidden = true;
    }, status, true, { inlineLoading: inline });
  }

  function available() { return state.remotes.filter(remote => remote.supported); }

  function remoteSelect(node, selected, prompt) {
    node.replaceChildren(
      element('option', prompt, { value: '' }),
      ...available().map(({ name }) => element('option', name, { value: name }))
    );
    node.value = available().some(remote => remote.name === selected) ? selected : '';
  }

  // The runner scopes localStorage to this installation. Searches and transfer panes
  // never replace the last successfully listed folder.
  function startupFolder(remotes) {
    const first = remotes.find(remote => remote.supported);
    if (!first) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(lastFolderKey));
      if (typeof saved?.path === 'string' &&
          remotes.some(r => r.supported && r.name === saved.remote && r.type === saved.type) &&
          (!saved.path || saved.path.split('/').every(part => part && part !== '.' && part !== '..'))) {
        return saved;
      }
    } catch (_) { /* Missing or unavailable preferences should not block startup. */ }
    return { remote: first.name, path: '' };
  }

  function rememberFolder(remote, path) {
    try {
      const value = JSON.stringify({ remote, type: remoteByName(remote).type, path });
      if (localStorage.getItem(lastFolderKey) !== value) localStorage.setItem(lastFolderKey, value);
    } catch (_) { /* Browsing still works without storage. */ }
  }

  async function reloadBrowse({ restoring = false } = {}) {
    if (!state.active) return search(false);
    if (busy || !state.ready) {
      if (state.browseLoading) {
        state.browseLoading = false;
        state.browseLoadingText = '';
        renderBrowse();
      }
      return;
    }
    const targetRemote = state.active;
    state.browseLoading = true;
    state.browseLoadingText = state.path ? `正在打开「${base(state.path)}」…` : `正在读取「${state.active}」…`;
    state.browseError = '';
    renderBrowse();
    try {
      const ok = await task({
        remote: state.active,
        path: state.path,
        set(items) {
          rememberFolder(targetRemote, state.path);
          state.results = items;
          state.browseError = '';
          // Reconcile selection & focused item with refreshed listing
          const byKey = new Map(items.map(it => [itemKey(it), it]));
          for (const k of [...state.selected.keys()]) {
            if (byKey.has(k)) state.selected.set(k, byKey.get(k));
            else state.selected.delete(k);
          }
          if (state.focused) {
            state.focused = byKey.get(itemKey(state.focused)) || null;
          }
        }
      });
      if (!ok && !cancelled && restoring && state.path && !persistenceFailed) {
        // Retry only this drive, once. Keep ordinary navigation errors in place.
        state.path = '';
        await reloadBrowse();
        if (!state.browseError) report('status', '上次目录无法打开，已返回该网盘根目录');
        return;
      }
      if (!ok && cancelled) state.browseError = '已取消读取，请刷新后重试';
      if (!ok && !cancelled) {
        state.browseError = $('status').textContent || '读取目录失败，请稍后重试。';
      }
    } finally {
      state.browseLoading = false;
      state.browseLoadingText = '';
      renderBrowse();
    }
    if (state.active === targetRemote && !state.quotas.has(targetRemote)) {
      loadQuotaIfNeeded(targetRemote);
    }
  }

  async function reloadPane(side) {
    const pane = state[side];
    if (!pane.remote) {
      pane.loading = false;
      pane.loadingText = '';
      pane.error = '';
      renderPane(side);
      return;
    }
    if (busy || !state.ready) {
      if (pane.loading) {
        pane.loading = false;
        pane.loadingText = '';
        renderPane(side);
      }
      return;
    }
    pane.loading = true;
    pane.loadingText = pane.path ? `正在打开「${base(pane.path)}」…` : `正在读取「${pane.remote}」…`;
    pane.error = '';
    renderPane(side);
    try {
      const ok = await task({
        remote: pane.remote,
        path: pane.path,
        set(items) {
          pane.items = items;
          pane.chosen.clear();
          pane.error = '';
        }
      });
      if (!ok && cancelled) pane.error = '已取消读取，请刷新后重试';
      if (!ok && !cancelled) {
        pane.error = $('status').textContent || '读取目录失败，请稍后重试。';
      }
    } finally {
      pane.loading = false;
      pane.loadingText = '';
      renderPane(side);
    }
  }

  function itemKey(item) {
    return `${item.remote}\0${item.path}`;
  }

  function sortItems(items) {
    const [field, dir] = (state.sortBy || 'name:asc').split(':');
    const sign = dir === 'desc' ? -1 : 1;
    return [...items].sort((a, b) => {
      if (a.dir !== b.dir) return Number(b.dir) - Number(a.dir);
      if (field === 'size') return ((a.size || 0) - (b.size || 0)) * sign || a.name.localeCompare(b.name, 'zh-CN');
      if (field === 'time') {
        const ta = a.time ? Date.parse(a.time) || 0 : 0;
        const tb = b.time ? Date.parse(b.time) || 0 : 0;
        return (ta - tb) * sign || a.name.localeCompare(b.name, 'zh-CN');
      }
      return a.name.localeCompare(b.name, 'zh-CN') * sign;
    });
  }

  function clearSelection() {
    state.selected.clear();
  }

  function selectRemote(name, path = '', restoring = false) {
    if (busy || !state.ready) return;
    closeContextMenu();
    state.browseDirty = false;
    state.search = null;
    state.active = name;
    state.path = path;
    state.results = [];
    state.selected.clear();
    state.focused = null;
    state.browseError = '';
    const willLoad = Boolean(name || available().length);
    state.browseLoading = willLoad;
    state.browseLoadingText = name
      ? (path ? `正在打开「${base(path)}」…` : `正在读取「${name}」…`)
      : '正在读取全部网盘…';
    $('query').value = '';
    setView('browse');
    $('search-drive').value = name;
    renderQuota();
    return reloadBrowse({ restoring });
  }

  async function loadQuotaIfNeeded(remoteName) {
    if (!remoteName || state.quotas.has(remoteName) || busy) return;
    try {
      const q = await call('about', { name: remoteName });
      state.quotas.set(remoteName, q || null);
      if (state.active === remoteName) renderQuota();
    } catch (_) {
      state.quotas.set(remoteName, null);
    }
  }

  function renderQuota() {
    const card = $('quota-card');
    const q = state.active ? state.quotas.get(state.active) : null;
    if (!q || !q.total || q.total <= 0) {
      card.hidden = true;
      return;
    }
    const pct = Math.max(0, Math.min(100, Math.round((q.used / q.total) * 100)));
    $('quota-title').textContent = `${state.active} 空间`;
    $('quota-pct').textContent = `${pct}%`;
    $('quota-fill').style.width = `${pct}%`;
    $('quota-used').textContent = `已用 ${size(q.used)}`;
    $('quota-total').textContent = `共 ${size(q.total)}`;
    card.hidden = false;
  }

  function parent(path) { return path.substring(0, Math.max(0, path.lastIndexOf('/'))); }
  function join(path, name) { return path ? `${path}/${name}` : name; }
  function base(path) { return path.substring(path.lastIndexOf('/') + 1); }
  function displayPath(path) { return '/' + path; }

  const number = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
  const dateFmt = new Intl.DateTimeFormat('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false
  });

  function size(bytes) {
    if (bytes === undefined || bytes === null || bytes < 0) return '—';
    const powers = ['B', 'KB', 'MB', 'GB', 'TB'];
    const index = Math.min(4, Math.floor(Math.log2(Math.max(1, bytes)) / 10));
    return `${number.format(bytes / 1024 ** index)} ${powers[index]}`;
  }

  function formatTime(value) {
    if (!value) return '—';
    const dt = new Date(value);
    if (Number.isNaN(dt.getTime()) || dt.getFullYear() < 1971) return '—';
    return dateFmt.format(dt);
  }

  function sourcePill(remoteName) {
    const info = remoteByName(remoteName);
    const type = info?.type || 'unknown';
    const pill = element('span', undefined, { class: 'source-pill', 'data-type': type, title: `${remoteName} (${providerLabel(type)})` });
    pill.append(Icons.provider(type, 'icon-provider'));
    const tag = providerMeta[type]?.shortTag;
    const text = tag && !remoteName.toLowerCase().includes(tag.toLowerCase()) ? `${remoteName} · ${tag}` : remoteName;
    pill.append(element('span', text));
    return pill;
  }

  function loadingState(text = '正在读取目录…', options = {}) {
    const { compact = false, grid = false, cancellable = false } = options;
    const box = element('div', undefined, {
      class: 'loading-state' + (compact ? ' is-compact' : ''),
      role: 'status',
      'aria-live': 'polite'
    });
    const banner = element('div', undefined, { class: 'loading-banner' });
    banner.append(
      element('span', undefined, { class: 'loading-spinner', 'aria-hidden': 'true' }),
      element('span', text, { class: 'loading-banner-text' })
    );
    if (cancellable) {
      banner.append(button('取消', () => $('cancel').click(), { class: 'loading-cancel' }));
    }
    box.append(banner);

    if (grid && !compact) {
      const skGrid = element('div', undefined, { class: 'skeleton-grid', 'aria-hidden': 'true' });
      for (let i = 0; i < 6; i++) {
        const card = element('div', undefined, { class: 'skeleton-card' });
        card.append(
          element('span', undefined, { class: 'skel skel-icon-lg' }),
          element('span', undefined, { class: 'skel skel-bar', style: `width:${60 + (i % 3) * 14}%` }),
          element('span', undefined, { class: 'skel skel-bar sm', style: 'width:44%' })
        );
        skGrid.append(card);
      }
      box.append(skGrid);
    } else {
      const skList = element('div', undefined, { class: 'skeleton-list', 'aria-hidden': 'true' });
      const widths = [58, 74, 46, 68, 52];
      const count = compact ? 4 : 5;
      for (let i = 0; i < count; i++) {
        const row = element('div', undefined, { class: 'skeleton-row' });
        row.append(
          element('span', undefined, { class: 'skel skel-icon' }),
          element('span', undefined, { class: 'skel skel-bar', style: `width:${widths[i % widths.length]}%` })
        );
        if (!compact) row.append(element('span', undefined, { class: 'skel skel-bar sm', style: 'width:76%' }));
        row.append(element('span', undefined, { class: 'skel skel-bar sm', style: 'width:100%' }));
        skList.append(row);
      }
      box.append(skList);
    }
    return box;
  }

  function errorState(message, onRetry, compact = false) {
    const box = element('div', undefined, { class: 'empty-state', role: 'alert' });
    const iconWrap = element('div', undefined, { class: 'empty-icon is-error' });
    iconWrap.append(Icons.ui('refresh'));
    box.append(iconWrap);
    box.append(element('div', '目录加载失败', { class: 'empty-title' }));
    box.append(element('p', message || '无法读取当前目录，请检查网络或网盘授权状态后重试。', { class: 'empty-desc' }));
    if (onRetry && !compact) {
      const actions = element('div', undefined, { class: 'empty-actions' });
      const retryBtn = button(undefined, onRetry, { class: 'btn-primary' });
      retryBtn.append(Icons.ui('refresh'), element('span', '重新加载'));
      actions.append(retryBtn);
      box.append(actions);
    } else if (onRetry) {
      const retryBtn = button('重新加载', onRetry, { class: 'btn-secondary btn-sm' });
      box.append(retryBtn);
    }
    return box;
  }

  function emptyState(compact = false) {
    const box = element('div', undefined, { class: 'empty-state' });
    const hasDrives = available().length > 0;
    const iconWrap = element('div', undefined, { class: 'empty-icon' });
    iconWrap.append(Icons.ui(hasDrives ? 'folderPlus' : 'grid'));
    box.append(iconWrap);
    box.append(element('div', hasDrives ? '当前目录为空' : '尚未接入任何网盘', { class: 'empty-title' }));
    box.append(element('p', hasDrives
      ? '你可以上传文件、上传整个文件夹，或新建子目录。'
      : '支持 OneDrive、Google Drive、阿里云盘、百度网盘、115、123 云盘、WebDAV、SFTP、SMB、S3，或直接导入 rclone.conf。', { class: 'empty-desc' }));
    if (!hasDrives && !compact) {
      const actions = element('div', undefined, { class: 'empty-actions' });
      const connectBtn = button(undefined, openConnect, { class: 'btn-primary' });
      connectBtn.append(Icons.ui('plus'), element('span', '接入网盘'));
      const importBtn = button(undefined, openImport, { class: 'btn-secondary' });
      importBtn.append(Icons.ui('importConf'), element('span', '导入 rclone.conf'));
      actions.append(connectBtn, importBtn);
      box.append(actions);
    }
    return box;
  }

  function fileExt(name) {
    const lower = (name || '').toLowerCase();
    return lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : '';
  }

  function previewKind(name) {
    const ext = fileExt(name);
    if (['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'avif', 'ico'].includes(ext)) return 'image';
    if (ext === 'pdf') return 'pdf';
    if (['mp4', 'webm', 'mov', 'm4v', 'ogv'].includes(ext)) return 'video';
    if (['mp3', 'wav', 'flac', 'm4a', 'ogg', 'aac'].includes(ext)) return 'audio';
    if (['md', 'txt', 'json', 'js', 'ts', 'jsx', 'tsx', 'rs', 'go', 'py', 'java', 'c', 'cpp', 'h',
         'html', 'css', 'scss', 'yaml', 'yml', 'toml', 'xml', 'ini', 'conf', 'log', 'sql', 'sh', 'csv'].includes(ext)) return 'text';
    return 'binary';
  }

  function mimeForName(name) {
    const ext = fileExt(name);
    const map = {
      png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
      webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp', avif: 'image/avif',
      pdf: 'application/pdf', mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime',
      m4v: 'video/mp4', mp3: 'audio/mpeg', wav: 'audio/wav', flac: 'audio/flac',
      m4a: 'audio/mp4', ogg: 'audio/ogg', aac: 'audio/aac',
      txt: 'text/plain;charset=utf-8', md: 'text/plain;charset=utf-8', json: 'application/json;charset=utf-8'
    };
    return map[ext] || 'application/octet-stream';
  }

  function fileTypeLabel(item) {
    if (item.dir) return '文件夹';
    const ext = fileExt(item.name);
    return ext ? `${ext.toUpperCase()} 文件` : '未知文件';
  }

  function isSelected(item) {
    return state.selected.has(itemKey(item));
  }

  function toggleItemSelected(item, checked) {
    const k = itemKey(item);
    if (checked) state.selected.set(k, item);
    else state.selected.delete(k);
    renderBatchBar();
  }

  function focusItem(item, details = false) {
    state.inspecting = details;
    state.focused = item;
    renderInspector();
    for (const el of $('browse-files').querySelectorAll('[data-item-key]')) {
      el.classList.toggle('is-focused', !!item && el.dataset.itemKey === itemKey(item));
    }
  }

  function syncSheetBackdrop() {
    const bd = $('sheet-backdrop');
    if (!bd) return;
    const isNarrow = window.innerWidth <= 960;
    const menuOpen = !$('context-menu').hidden;
    const insOpen = !$('inspector').hidden;
    bd.hidden = !(isNarrow && (menuOpen || insOpen));
  }

  function closeContextMenu() {
    const menu = $('context-menu');
    if (menu) {
      menu.hidden = true;
      menu.replaceChildren();
    }
    syncSheetBackdrop();
  }

  function moreButton(item, className) {
    const more = button(undefined, event => {
      event.stopPropagation();
      openContextMenu(item, event);
    }, { class: className, title: '更多操作', 'aria-label': `更多操作 ${item.name}`, 'aria-haspopup': 'menu' });
    more.append(Icons.ui('more'));
    return more;
  }

  function openContextMenu(item, event) {
    // Closing the inspector can resize the file list. Measure the trigger afterwards.
    toggleCreate(false);
    if (state.focused) focusItem(null);
    const menu = $('context-menu');
    const info = remoteByName(item.remote);
    const supportsLink = !item.dir && directLinkProviders.has(info?.type);
    const entries = [];
    if (mobile.matches) entries.push({ icon: 'list', label: '多选', action: () => {
      toggleItemSelected(item, true);
      renderBrowse();
    } });
    if (item.dir) {
      entries.push({ icon: 'folderPlus', label: '打开文件夹', action: () => selectRemote(item.remote, item.path) });
    } else {
      entries.push({ icon: 'eye', label: '预览文件', kbd: 'Space', action: () => openPreview(item) });
      entries.push({ icon: 'download', label: '下载到本地', action: () => downloadFile(item) });
      if (supportsLink) {
        entries.push({ icon: 'link', label: '复制直链', action: () => copyDirectLink(item) });
      }
    }
    entries.push({ sep: true });
    entries.push({ icon: 'info', label: '详情', action: () => focusItem(item, true) });
    entries.push({ icon: 'rename', label: '重命名', kbd: 'F2', action: () => openRename(item) });
    entries.push({ icon: 'move', label: '移动到…', action: () => openTransfer([item], 'move') });
    entries.push({ icon: 'copy', label: '复制到…', action: () => openTransfer([item], 'copy') });
    entries.push({ sep: true });
    entries.push({ icon: 'trash', label: '删除', kbd: 'Del', danger: true, action: () => openDelete([item]) });

    const header = element('div', item.name, { class: 'ctx-mobile-head' });
    menu.replaceChildren(header, ...entries.map(entry => {
      if (entry.sep) return element('div', undefined, { class: 'ctx-sep' });
      const btn = button(undefined, () => {
        closeContextMenu();
        if (!busy) entry.action();
      }, { class: 'ctx-item' + (entry.danger ? ' danger' : ''), role: 'menuitem' });
      btn.append(Icons.ui(entry.icon), element('span', entry.label));
      if (entry.kbd) {
        btn.dataset.shortcut = entry.kbd;
        btn.append(element('span', entry.kbd, { class: 'ctx-kbd' }));
      }
      return btn;
    }));

    ctxOpenedAt = Date.now();
    menu.hidden = false;
    if (window.innerWidth > 640) {
      const rect = menu.getBoundingClientRect();
      const anchor = event.type === 'click' ? event.currentTarget.getBoundingClientRect() : null;
      const x = anchor ? anchor.right - rect.width : event.clientX;
      const y = anchor ? anchor.bottom + 6 : event.clientY;
      const left = Math.max(8, Math.min(x, window.innerWidth - rect.width - 8));
      const top = Math.max(8, Math.min(y, window.innerHeight - rect.height - 8));
      menu.style.left = `${left}px`;
      menu.style.top = `${top}px`;
    } else {
      menu.style.left = '';
      menu.style.top = '';
    }
    syncSheetBackdrop();
  }

  function renderBatchBar() {
    const bar = $('batch-bar');
    const items = [...state.selected.values()];
    const selecting = items.length > 0 && state.view === 'browse';
    document.body.classList.toggle('selecting', selecting);
    $('selection-head').hidden = !selecting;
    $('selected-total').textContent = `已选 ${items.length} 项`;
    if (!selecting) {
      bar.hidden = true;
      return;
    }
    bar.hidden = false;
    $('batch-count').textContent = `已选 ${items.length} 项`;
    const fileCount = items.filter(it => !it.dir).length;
    $('batch-download').lastElementChild.textContent = fileCount && fileCount < items.length ? `下载(${fileCount})` : '下载';
    $('batch-download').title = fileCount < items.length ? '仅下载选中的文件，跳过文件夹' : '';
    $('batch-download').disabled = busy || !fileCount;
    $('batch-move').disabled = busy;
    $('batch-copy').disabled = busy;
    $('batch-rename').disabled = busy || items.length !== 1;
    $('batch-delete').disabled = busy;
  }

  function renderInspector() {
    const drawer = $('inspector');
    const ws = $('browse-workspace');
    const item = state.focused;
    if (!state.inspecting || !item || state.view !== 'browse') {
      drawer.hidden = true;
      ws.classList.remove('with-inspector');
      syncSheetBackdrop();
      return;
    }
    drawer.hidden = false;
    ws.classList.add('with-inspector');
    syncSheetBackdrop();

    const info = remoteByName(item.remote);
    const pType = info?.type || 'unknown';
    const supportsLink = !item.dir && directLinkProviders.has(pType);
    const body = $('inspector-body');
    body.replaceChildren();

    const previewBox = element('div', undefined, { class: 'ins-preview-box' });
    previewBox.append(
      Icons.file(item.name, item.dir, 'icon-file'),
      element('div', item.dir ? '双击或点击下方按钮打开文件夹' : '双击文件或按 Space 全屏预览', { class: 'ins-preview-hint' })
    );
    body.append(previewBox);

    const headBlock = element('div');
    headBlock.append(element('div', item.name, { class: 'ins-name' }));
    const badges = element('div', undefined, { class: 'ins-badges' });
    badges.append(sourcePill(item.remote), element('span', fileTypeLabel(item)));
    headBlock.append(badges);
    body.append(headBlock);

    const primary = element('div', undefined, { class: 'ins-primary' });
    if (item.dir) {
      const openBtn = button(undefined, () => selectRemote(item.remote, item.path), { class: 'btn-primary btn-sm' });
      openBtn.append(Icons.ui('folderPlus'), element('span', '打开目录'));
      primary.append(openBtn);
    } else {
      const pvBtn = button(undefined, () => openPreview(item), { class: 'btn-primary btn-sm' });
      pvBtn.append(Icons.ui('eye'), element('span', '全屏预览'));
      const dlBtn = button(undefined, () => downloadFile(item), { class: 'btn-secondary btn-sm' });
      dlBtn.append(Icons.ui('download'), element('span', '下载'));
      primary.append(pvBtn, dlBtn);
    }
    body.append(primary);

    const quick = element('div', undefined, { class: 'ins-quick' });
    const qDefs = [
      ['rename', '重命名', () => openRename(item), false, false],
      ['move', '移动', () => openTransfer([item], 'move'), false, false],
      supportsLink
        ? ['link', '直链', () => copyDirectLink(item), false, false]
        : ['copy', '复制', () => openTransfer([item], 'copy'), false, false],
      ['trash', '删除', () => openDelete([item]), true, false]
    ];
    for (const [icon, label, fn, danger] of qDefs) {
      const q = button(undefined, () => { if (!busy) fn(); }, { class: 'ins-qbtn' + (danger ? ' danger' : '') });
      q.append(Icons.ui(icon), element('span', label));
      quick.append(q);
    }
    body.append(quick);

    const meta = element('div', undefined, { class: 'ins-meta' });
    for (const [k, v] of [
      ['所在路径', displayPath(parent(item.path))],
      ['文件大小', item.dir ? '—' : `${size(item.size)}${item.size >= 0 ? ` (${item.size.toLocaleString('zh-CN')} B)` : ''}`],
      ['修改时间', formatTime(item.time)],
      ['网盘类型', providerLabel(pType)],
    ]) {
      const row = element('div', undefined, { class: 'ins-meta-row' });
      row.append(element('span', k, { class: 'ins-meta-k' }), element('span', v, { class: 'ins-meta-v' }));
      meta.append(row);
    }
    body.append(meta);
  }

  const mobile = matchMedia('(max-width: 960px)');

  function bindItem(node, item) {
    const ignore = e => e.target.closest('input, button:not(.file-open)');
    const open = () => item.dir ? selectRemote(item.remote, item.path) : openPreview(item);
    let timer, held = false, start;
    const cancel = () => clearTimeout(timer);
    node.addEventListener('pointerdown', e => {
      held = false;
      if (!mobile.matches || busy || ignore(e) || e.button !== 0) return;
      start = [e.clientX, e.clientY];
      timer = setTimeout(() => {
        if (busy || !node.isConnected) return;
        held = true;
        focusItem(null);
        node.querySelector('input').click();
      }, 480);
    });
    node.addEventListener('pointermove', e => {
      if (start && Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 10) cancel();
    });
    for (const event of ['pointerup', 'pointercancel', 'pointerleave']) node.addEventListener(event, cancel);
    node.addEventListener('click', e => {
      if (busy || ignore(e) || (held && e.detail)) return;
      closeContextMenu();
      if (mobile.matches && state.selected.size) node.querySelector('input').click();
      else if (mobile.matches || (item.dir && e.target.closest('.file-open')) || !e.detail) open();
      else focusItem(item);
    });
    node.addEventListener('dblclick', e => {
      if (!busy && !mobile.matches && !ignore(e)) open();
    });
    node.addEventListener('keydown', e => {
      if (e.target === node && e.key === 'Enter' && !busy) open();
    });
    node.addEventListener('contextmenu', e => {
      e.preventDefault();
      if (!busy && (!mobile.matches || e.button === 2 && e.pointerType !== 'touch')) {
        cancel();
        openContextMenu(item, e);
      }
    });
  }

  function fileGrid(items, options = {}) {
    const { global = false } = options;
    if (!items.length) return emptyState(false);
    const sorted = sortItems(items);
    const grid = element('div', undefined, { class: 'file-grid' });
    for (const item of sorted) {
      const key = itemKey(item);
      const card = element('div', undefined, { class: 'grid-item', 'data-item-key': key, tabindex: '0' });
      if (isSelected(item)) card.classList.add('is-selected');
      if (state.focused && itemKey(state.focused) === key) card.classList.add('is-focused');

      const cb = element('input', undefined, { type: 'checkbox', class: 'grid-check', 'aria-label': `选择 ${item.name}` });
      cb.checked = isSelected(item);
      cb.addEventListener('click', e => e.stopPropagation());
      cb.addEventListener('change', () => {
        toggleItemSelected(item, cb.checked);
        card.classList.toggle('is-selected', cb.checked);
      });

      card.append(
        cb,
        moreButton(item, 'grid-more'),
        Icons.file(item.name, item.dir, 'icon-file'),
        element('div', item.name, { class: 'grid-name', title: item.name }),
        element('div', item.dir ? (global ? item.remote : '文件夹') : `${size(item.size)}${global ? ' · ' + item.remote : ''}`, { class: 'grid-meta' })
      );

      bindItem(card, item);
      grid.append(card);
    }
    return grid;
  }

  function fileTable(items, onOpen, options = {}) {
    const { selection = null, global = false, compact = false, browseMode = false } = options;
    if (!items.length) return emptyState(compact);

    const sorted = browseMode
      ? sortItems(items)
      : [...items].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'zh-CN'));
    const selectableFiles = selection ? sorted : [];

    const wrapper = element('table', undefined, { class: 'files-table' });
    const head = element('tr');

    if (browseMode) {
      const thCheck = element('th', undefined, { class: 'col-check', 'aria-label': '全选' });
      const selectAll = element('input', undefined, { type: 'checkbox', 'aria-label': '全选当前列表' });
      selectAll.checked = sorted.length > 0 && sorted.every(item => isSelected(item));
      selectAll.indeterminate = !selectAll.checked && sorted.some(item => isSelected(item));
      selectAll.addEventListener('change', () => {
        if (selectAll.checked) {
          for (const item of sorted) state.selected.set(itemKey(item), item);
        } else clearSelection();
        renderBrowse();
      });
      thCheck.append(selectAll);
      head.append(thCheck);
    } else if (selection) {
      const thCheck = element('th', undefined, { class: 'col-check', 'aria-label': '全选' });
      if (selectableFiles.length) {
        const selectAll = element('input', undefined, { type: 'checkbox', 'aria-label': '全选当前文件' });
        selectAll.checked = selectableFiles.every(item => selection.has(item.path));
        selectAll.indeterminate = !selectAll.checked && selectableFiles.some(item => selection.has(item.path));
        selectAll.addEventListener('change', () => {
          for (const item of selectableFiles) {
            if (selectAll.checked) selection.add(item.path);
            else selection.delete(item.path);
          }
          renderPane('left');
        });
        thCheck.append(selectAll);
      }
      head.append(thCheck);
    }

    head.append(element('th', '名称', { scope: 'col' }));
    if (global) {
      head.append(
        element('th', '来源网盘', { scope: 'col', class: 'col-source' }),
        element('th', '路径', { scope: 'col', class: 'col-place' })
      );
    } else if (!compact) {
      head.append(element('th', '修改时间', { scope: 'col', class: 'col-time' }));
    }
    head.append(element('th', '大小', { scope: 'col', class: 'col-size' }));
    if (!compact) head.append(element('th', '操作', { scope: 'col', class: 'col-action' }));

    wrapper.createTHead().append(head);
    const body = wrapper.createTBody();

    for (const item of sorted) {
      const row = body.insertRow();
      const key = itemKey(item);
      row.dataset.itemKey = key;

      if (browseMode) {
        if (isSelected(item)) row.classList.add('is-selected');
        if (state.focused && itemKey(state.focused) === key) row.classList.add('is-focused');
        const cell = row.insertCell();
        cell.className = 'col-check';
        const control = element('input', undefined, { type: 'checkbox', 'aria-label': `选择 ${item.name}` });
        control.checked = isSelected(item);
        control.addEventListener('click', e => e.stopPropagation());
        control.addEventListener('change', () => {
          toggleItemSelected(item, control.checked);
          row.classList.toggle('is-selected', control.checked);
          // update header select-all state
          const headCb = wrapper.querySelector('thead input[type="checkbox"]');
          if (headCb) {
            headCb.checked = sorted.every(it => isSelected(it));
            headCb.indeterminate = !headCb.checked && sorted.some(it => isSelected(it));
          }
        });
        cell.append(control);
      } else if (selection) {
        if (selection.has(item.path)) row.classList.add('is-checked');
        const cell = row.insertCell();
        cell.className = 'col-check';
        row.draggable = true;
        row.addEventListener('dragstart', event => {
          if (busy) { event.preventDefault(); return; }
          if (!selection.has(item.path)) {
            selection.clear();
            selection.add(item.path);
            for (const tr of body.rows) {
              tr.classList.toggle('is-checked', tr === row);
              tr.querySelector('input').checked = tr === row;
            }
            renderControls();
          }
          event.dataTransfer.effectAllowed = 'copy';
          event.dataTransfer.setData('application/x-cloud-row', 'copy');
          $('right-pane').classList.add('dragging');
        });
        row.addEventListener('dragend', () => {
          $('right-pane').classList.remove('dragging');
          renderPane('left');
        });
        const control = element('input', undefined, { type: 'checkbox', 'aria-label': `选择 ${item.name}` });
        control.checked = selection.has(item.path);
        control.addEventListener('click', e => e.stopPropagation());
        control.addEventListener('change', () => {
          if (control.checked) selection.add(item.path);
          else selection.delete(item.path);
          row.classList.toggle('is-checked', control.checked);
          const all = head.querySelector('input');
          all.checked = selection.size === selectableFiles.length;
          all.indeterminate = !all.checked && selection.size > 0;
          renderControls();
        });
        cell.append(control);
      }

      const nameBtn = element('button', undefined, { type: 'button', class: 'file-open', title: item.name });
      if (!browseMode) nameBtn.onclick = () => onOpen(item);
      const stack = element('span', undefined, { class: 'file-name-stack' });
      stack.append(element('span', item.name, { class: 'file-label' }));
      if (!compact) {
        const subParts = [];
        if (global) subParts.push(item.remote);
        subParts.push(item.dir ? '文件夹' : size(item.size));
        const tStr = formatTime(item.time);
        if (tStr !== '—') subParts.push(tStr);
        stack.append(element('span', subParts.join(' · '), { class: 'file-sub-mobile' }));
      }
      nameBtn.append(Icons.file(item.name, item.dir, 'icon-file'), stack);
      row.insertCell().append(nameBtn);

      if (global) {
        const source = row.insertCell();
        source.className = 'source-cell';
        source.append(sourcePill(item.remote));
        const location = row.insertCell();
        location.className = 'place-cell';
        const locText = displayPath(parent(item.path));
        location.textContent = locText;
        location.title = locText;
      } else if (!compact) {
        const timeCell = row.insertCell();
        timeCell.className = 'time-cell';
        timeCell.textContent = formatTime(item.time);
      }

      const sizeCell = row.insertCell();
      sizeCell.className = 'size-cell';
      sizeCell.textContent = item.dir ? '—' : size(item.size);

      if (!compact) {
        const actionCell = row.insertCell();
        actionCell.className = 'col-action';
        const actions = element('div', undefined, { class: 'row-actions' });
        if (!item.dir) {
          const dl = button(undefined, e => { e.stopPropagation(); downloadFile(item); }, {
            class: 'row-act row-act-desktop', title: '下载到本地', 'aria-label': `下载 ${item.name}`
          });
          dl.append(Icons.ui('download'));
          actions.append(dl);
        }
        actions.append(moreButton(item, 'row-act row-act-more'));
        actionCell.append(actions);
      }

      if (browseMode) bindItem(row, item);
    }
    return wrapper;
  }

  function renderCrumbs(remoteName, currentPath) {
    const nav = $('browse-path');
    nav.replaceChildren();
    if (!remoteName) {
      nav.hidden = true;
      return;
    }
    nav.hidden = false;
    const parts = currentPath ? currentPath.split('/').filter(Boolean) : [];
    const rootBtn = button(remoteName, () => selectRemote(remoteName, ''), {
      class: 'crumb-btn' + (parts.length ? '' : ' current')
    });
    nav.append(rootBtn);
    let acc = '';
    parts.forEach((part, index) => {
      acc = acc ? `${acc}/${part}` : part;
      const targetPath = acc;
      nav.append(element('span', '/', { class: 'crumb-sep', 'aria-hidden': 'true' }));
      const isLast = index === parts.length - 1;
      nav.append(button(part, () => { if (!isLast) selectRemote(remoteName, targetPath); }, {
        class: 'crumb-btn' + (isLast ? ' current' : '')
      }));
    });
  }

  function renderBrowse() {
    const activeInfo = state.active ? remoteByName(state.active) : null;
    $('browse-title').textContent = state.search ? `搜索「${state.search.query}」` : base(state.path) || state.active || '全部网盘';
    $('browse-back').hidden = !state.active && !state.search;
    $('create').hidden = !state.active;
    $('result-label').textContent = state.browseLoading ? '' : `${state.results.length} 项`;
    $('browse').classList.toggle('nested', !!state.path);

    const meta = $('browse-meta');
    if (state.browseLoading) {
      meta.textContent = state.active
        ? `${providerLabel(activeInfo?.type)} · 正在加载…`
        : '正在加载网盘内容…';
    } else if (state.active) {
      meta.textContent = `${providerLabel(activeInfo?.type)} · ${state.results.length} 项`;
    } else {
      const count = available().length;
      meta.textContent = count ? `共 ${count} 个网盘 · ${state.results.length} 项` : '接入网盘后可跨盘搜索与统一管理';
    }
    renderCrumbs(state.active, state.path);

    $('view-list').setAttribute('aria-pressed', String(state.viewMode === 'list'));
    $('view-grid').setAttribute('aria-pressed', String(state.viewMode === 'grid'));
    $('sort-by').value = state.sortBy;
    $('single-refresh').classList.toggle('is-spinning', state.browseLoading);

    let contentNode;
    if (state.browseLoading) {
      contentNode = loadingState(state.browseLoadingText || '正在读取目录…', {
        compact: false,
        grid: state.viewMode === 'grid',
        cancellable: true
      });
    } else if (state.browseError && !state.results.length) {
      contentNode = errorState(state.browseError, () => reloadBrowse(), false);
    } else {
      if (state.search && !state.results.length) {
        contentNode = element('div', '未找到匹配的文件或文件夹', { class: 'empty-state' });
      } else contentNode = state.viewMode === 'grid'
        ? fileGrid(state.results, { global: !state.active })
        : fileTable(state.results, null, { global: !state.active, browseMode: true });
    }
    $('browse-files').replaceChildren(contentNode);
    renderBatchBar();
    renderInspector();
    renderQuota();
    renderControls();
  }

  function renderPane(side) {
    const pane = state[side];
    const container = $(`${side}-pane`);
    const header = element('div', undefined, { class: 'pane-header' });
    header.append(element('div', side === 'left' ? '源网盘' : '目标网盘', { class: 'pane-role' }));

    const selectWrap = element('div', undefined, { class: 'pane-select-wrap' });
    const remoteInfo = pane.remote ? remoteByName(pane.remote) : null;
    selectWrap.append(Icons.provider(remoteInfo?.type || 'unknown', 'icon-provider'));

    const picker = element('select', undefined, { 'aria-label': side === 'left' ? '源网盘' : '目标网盘' });
    remoteSelect(picker, pane.remote, '选择网盘…');
    picker.addEventListener('change', () => {
      if (busy) { picker.value = pane.remote; return; }
      pane.remote = picker.value;
      pane.path = '';
      pane.items = [];
      pane.chosen.clear();
      pane.error = '';
      pane.loading = Boolean(pane.remote && state.ready);
      pane.loadingText = pane.remote ? `正在读取「${pane.remote}」…` : '';
      renderPane(side);
      reloadPane(side);
    });
    selectWrap.append(picker);
    header.append(selectWrap);

    const pathLine = element('div', pane.remote ? displayPath(pane.path) : '未选择网盘', {
      class: 'pane-path',
      title: pane.remote ? displayPath(pane.path) : ''
    });
    header.append(pathLine);

    const actions = element('div', undefined, { class: 'pane-actions' });
    for (const [iconName, label, action] of [
      ['arrowLeft', '上级', () => { pane.path = parent(pane.path); pane.items = []; pane.chosen.clear(); reloadPane(side); }],
      ['folderPlus', '新建', () => openFolder(pane)],
      ['refresh', '刷新', () => reloadPane(side)]
    ]) {
      const ctrl = button(undefined, () => { if (!busy) action(); }, {
        class: 'pane-btn' + (iconName === 'refresh' && pane.loading ? ' is-spinning' : ''),
        'data-pane-action': '', title: label, 'aria-label': label
      });
      ctrl.append(Icons.ui(iconName), element('span', label));
      ctrl.disabled = !pane.remote;
      actions.append(ctrl);
    }
    header.append(actions);

    const body = element('div', undefined, { class: 'pane-body' });
    if (!pane.remote) {
      body.append(element('div', side === 'left' ? '请选择源网盘' : '请选择目标网盘', { class: 'empty-state' }));
    } else if (pane.loading) {
      body.append(loadingState(pane.loadingText || '正在读取目录…', { compact: true, cancellable: true }));
    } else if (pane.error && !pane.items.length) {
      body.append(errorState(pane.error, () => reloadPane(side), true));
    } else {
      body.append(fileTable(pane.items, item => {
        if (busy) return;
        if (!item.dir) {
          if (side === 'left') {
            if (pane.chosen.has(item.path)) pane.chosen.delete(item.path);
            else pane.chosen.add(item.path);
            renderPane('left');
          } else {
            openPreview(item);
          }
          return;
        }
        pane.path = item.path;
        pane.items = [];
        pane.chosen.clear();
        reloadPane(side);
      }, { selection: side === 'left' ? pane.chosen : null, compact: true }));
    }

    if (side === 'right' && pane.remote && !pane.loading && !pane.error) {
      const hint = element('div', undefined, { class: 'drop-hint' });
      hint.append(Icons.ui('cloud'), element('span', '拖到这里复制'));
      body.append(hint);
    }
    container.replaceChildren(header, body);
    renderControls();
  }

  function renderRemotes() {
    const previous = state.search?.scope ?? $('search-drive').value;
    remoteSelect($('search-drive'), previous, '全部网盘');

    const allNav = $('all-drives-nav');
    const allBtn = button(undefined, () => selectRemote(''), {
      class: 'nav-item',
      'aria-current': String(!state.active && state.view === 'browse')
    });
    allBtn.append(Icons.ui('grid', 'icon-ui'), element('span', '全部网盘'));
    allNav.replaceChildren(allBtn);

    const drives = $('drives');
    drives.replaceChildren();
    if (!state.remotes.length) {
      drives.append(element('div', '尚未接入网盘，点击「我的网盘」旁的 + 接入。', { class: 'drive-empty' }));
      return;
    }

    for (const remote of state.remotes) {
      const active = state.view === 'browse' && state.active === remote.name;
      const row = element('div', undefined, { class: 'drive-row' + (active ? ' is-active' : '') });
      const choose = button(undefined, () => selectRemote(remote.name), {
        class: 'drive-btn',
        title: `${remote.name} · ${providerLabel(remote.type)}`,
        'aria-current': String(active)
      });
      choose.disabled = !remote.supported;
      choose.append(Icons.provider(remote.type, 'icon-provider'), element('span', remote.name, { class: 'drive-name' }));

      const shortTag = providerMeta[remote.type]?.shortTag;
      if (!remote.supported) {
        choose.append(element('span', '仅导出', { class: 'drive-tag unsupported' }));
      } else if (shortTag && !remote.name.toLowerCase().includes(shortTag.toLowerCase())) {
        choose.append(element('span', shortTag, { class: 'drive-tag' }));
      }

      const right = element('div', undefined, { class: 'drive-right' });
      right.append(element('span', undefined, {
        class: 'drive-dot' + (remote.supported ? '' : ' offline'),
        'aria-hidden': 'true'
      }));
      const manage = button(undefined, () => {
        if (busy) return;
        manageTarget = remote.name;
        const summary = $('manage-card');
        summary.replaceChildren(
          Icons.provider(remote.type, 'icon-provider'),
          (() => {
            const box = element('div');
            box.append(
              element('div', remote.name, { class: 'manage-summary-name' }),
              element('div', providerLabel(remote.type), { class: 'manage-summary-type' })
            );
            return box;
          })()
        );
        $('manage-dialog').showModal();
      }, { class: 'drive-manage', title: '管理连接', 'aria-label': `管理连接 ${remote.name}` });
      manage.append(Icons.ui('more'));
      right.append(manage);

      row.append(choose, right);
      drives.append(row);
    }
  }

  function renderControls() {
    const blocked = !state.ready || busy;
    const active = !!state.active;
    for (const id of ['single-upload', 'single-folder', 'single-mkdir']) $(id).disabled = blocked || !active;
    $('single-refresh').disabled = blocked || !available().length;
    for (const id of ['add', 'import']) $(id).disabled = blocked;
    $('export').disabled = blocked || !state.remotes.length;
    $('search-form').querySelector('button').disabled = blocked || !available().length;

    const stacked = window.innerWidth <= 700;
    $('copy-label').textContent = stacked ? '复制到下方' : '复制到右侧';
    $('swap-label').textContent = stacked ? '交换上下' : '交换左右';
    const chosen = selectedSource();
    const chosenCount = chosen.length;
    const reason = copyProblem(chosen);
    for (const control of document.querySelectorAll('#transfer input, #transfer select')) {
      control.disabled = blocked;
    }
    $('swap').disabled = blocked;
    $('copy').disabled = blocked || !!reason;
    $('copy').title = reason;
    $('create').disabled = blocked;
    $('query').disabled = blocked;
    $('search-drive').disabled = blocked;
    const countPill = $('copy-count');
    countPill.hidden = !chosenCount;
    const total = chosen.every(it => !it.dir && it.size >= 0)
      ? ' · ' + size(chosen.reduce((sum, it) => sum + it.size, 0)) : '';
    countPill.textContent = `已选 ${chosenCount} 项${total}${reason ? ' · ' + reason : ''}`;

    $('connect-submit').disabled = blocked;
    $('oauth-generate').disabled = blocked;
    $('oauth-verify').disabled = blocked;
    $('qr-generate').disabled = blocked;
  }

  function setView(name) {
    closeContextMenu();
    focusItem(null);
    state.view = name;
    state.jobsOpen = false;
    renderJobs();
    showPage(name);
    renderBatchBar();
    $('browse').hidden = name !== 'browse';
    $('transfer').hidden = name !== 'transfer';
    for (const view of ['browse', 'transfer']) $(`${view}-tab`).setAttribute('aria-pressed', String(view === name));
    if (name === 'browse') {
      renderBrowse();
      if (state.browseDirty && !busy && !state.browseLoading) {
        state.browseDirty = false;
        reloadBrowse();
      }
    } else {
      renderPane('left');
      renderPane('right');
    }
    renderRemotes();
  }

  function normalizeRemotes(result) {
    clearSelection();
    state.remotes = result;
    const supported = available().map(remote => remote.name);
    if (!supported.includes(state.active)) {
      state.search = null;
      $('query').value = '';
      state.active = '';
      state.path = '';
      state.results = [];
    }
    for (const side of ['left', 'right']) {
      const pane = state[side];
      if (pane.remote && !supported.includes(pane.remote)) {
        pane.remote = '';
        pane.path = '';
        pane.items = [];
        pane.chosen.clear();
      }
    }
    setView(state.view);
  }

  async function search(recursive) {
    const scope = recursive ? $('search-drive').value : state.search?.scope || '';
    const query = recursive ? $('query').value.trim() : state.search?.query || '';
    if (recursive && !query) return leaveSearch();
    if (!available().length) {
      state.browseLoading = false;
      state.browseLoadingText = '';
      renderBrowse();
      return;
    }
    if (busy || !state.ready) {
      if (state.browseLoading) {
        state.browseLoading = false;
        state.browseLoadingText = '';
        renderBrowse();
      }
      return;
    }
    if (query) state.search = { scope, query, origin: state.search?.origin || activeTarget() };
    state.active = '';
    state.path = '';
    state.results = [];
    clearSelection();
    focusItem(null);
    closeContextMenu();
    state.browseLoading = true;
    state.browseLoadingText = query ? `正在搜索「${query}」…` : '正在读取全部网盘…';
    state.browseError = '';
    renderBrowse();
    try {
      const ok = await work(async () => {
        report('status', query ? `正在搜索「${query}」…` : '正在读取全部网盘…', false, { silent: true });
        const { items, limited, failed } = await call('search', { name: scope, query });
        state.results = items || [];
        await persist();
        const errors = failed?.length ? ` · 无法读取 ${failed.join('、')}` : '';
        if (!errors && !limited) document.querySelector('.status-dock').hidden = true;
        else report('status', `已找到 ${state.results.length} 项${limited ? '（达到单次上限）' : ''}${errors}`, !!errors);
      }, 'status', true, { inlineLoading: true });
      if (!ok && cancelled) state.browseError = '已取消读取，请刷新后重试';
      if (!ok && !cancelled) {
        state.browseError = $('status').textContent || '搜索失败，请稍后重试。';
      }
    } finally {
      state.browseLoading = false;
      state.browseLoadingText = '';
      renderBrowse();
      renderRemotes();
    }
  }

  function saveFile(blob, name) {
    const href = URL.createObjectURL(blob);
    const action = element('a', undefined, { href, download: name });
    document.body.append(action);
    action.click();
    action.remove();
    setTimeout(() => URL.revokeObjectURL(href), 15000);
  }

  function downloadFile(item) {
    return work(async () => {
      report('status', `正在下载 ${item.name}…`);
      setProgress({ route: item.remote });
      const blob = await call('download', { name: item.remote, path: item.path });
      saveFile(blob, item.name);
      await persist();
      updateJobs(`下载完成 · ${item.name} (${item.remote})`);
      report('status', `已开始下载 ${item.name}`);
    });
  }

  async function downloadBatch(items) {
    const files = items.filter(it => !it.dir);
    if (!files.length) return;
    if (files.length === 1) return downloadFile(files[0]);
    let count = 0;
    await work(async () => {
      for (const item of files) {
        if (cancelled) break;
        report('status', `正在下载 ${item.name} (${count + 1}/${files.length})`);
        setProgress({ percent: Math.max(5, Math.round((count / files.length) * 100)), route: item.remote });
        const blob = await call('download', { name: item.remote, path: item.path });
        saveFile(blob, item.name);
        count++;
        setProgress({ percent: Math.round((count / files.length) * 100), route: item.remote });
      }
      await persist();
      updateJobs(`批量下载 · ${count}/${files.length} 个文件`);
      report('status', cancelled ? '批量下载已取消' : `已下载 ${count} 个文件`);
    });
  }

  let activeLinkData = null;

  function shellQuote(val) {
    return `'${String(val).replace(/'/g, `'\\''`)}'`;
  }

  function sanitizeDownloadName(name) {
    return String(name || 'download.bin').replace(/[\r\n/\\]/g, '_');
  }

  function maskHeaderForDisplay(key, value) {
    if (key.toLowerCase() === 'cookie') {
      const names = String(value)
        .split(';')
        .map(s => s.trim().split('=')[0])
        .filter(Boolean);
      return names.length ? `${names.join(', ')}（敏感凭据已脱敏展示，复制命令时自动带入完整值）` : '（已脱敏，复制命令时自动带入）';
    }
    return String(value);
  }

  function buildCurlCommand(url, headers, fileName, maskSecret = false) {
    const parts = ['curl', '-L', '-o', shellQuote(sanitizeDownloadName(fileName))];
    for (const [k, v] of Object.entries(headers || {})) {
      const shown = maskSecret && k.toLowerCase() === 'cookie' ? '<SESSION_COOKIE>' : v;
      parts.push('-H', shellQuote(`${k}: ${shown}`));
    }
    parts.push(shellQuote(url));
    return parts.join(' ');
  }

  function buildAria2Command(url, headers, fileName, maskSecret = false) {
    const parts = ['aria2c', '-o', shellQuote(sanitizeDownloadName(fileName))];
    for (const [k, v] of Object.entries(headers || {})) {
      const shown = maskSecret && k.toLowerCase() === 'cookie' ? '<SESSION_COOKIE>' : v;
      parts.push(`--header=${shellQuote(`${k}: ${shown}`)}`);
    }
    parts.push(shellQuote(url));
    return parts.join(' ');
  }

  async function copyTextInContainer(text, containerEl) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    // Fallback works reliably inside open <dialog> modals where document.body is inert.
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      ta.style.top = '0';
      (containerEl || document.body).append(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return Boolean(ok);
    } catch (_) {
      return false;
    }
  }

  function flashCopyButton(btn, defaultLabel) {
    btn.textContent = '已复制 ✓';
    clearTimeout(btn.__copyTimer);
    btn.__copyTimer = setTimeout(() => { btn.textContent = defaultLabel; }, 1600);
  }

  function openLinkDialog(item, res) {
    const dlg = $('link-dialog');
    const headers = res.headers || {};
    const headerEntries = Object.entries(headers);
    const hasHeaders = headerEntries.length > 0;
    const browserDirect = res.browser_direct === true || (!hasHeaders && res.browser_direct !== false);
    const curlFull = buildCurlCommand(res.url, headers, item.name, false);
    const aria2Full = buildAria2Command(res.url, headers, item.name, false);
    const curlDisplay = buildCurlCommand(res.url, headers, item.name, true);
    const aria2Display = buildAria2Command(res.url, headers, item.name, true);

    activeLinkData = { item, url: res.url, headers, browserDirect, curlFull, aria2Full };

    $('link-remote-pill').replaceChildren(sourcePill(item.remote));
    $('link-file-name').textContent = `${item.name} · ${size(item.size)}`;

    const banner = $('link-mode-banner');
    banner.className = 'link-banner ' + (browserDirect ? 'is-direct' : 'is-headers');
    if (browserDirect) {
      banner.textContent = hasHeaders
        ? '✓ 已绑定当前浏览器 UA，可直接在当前浏览器打开；若在其他工具/终端下载，请使用下方带请求头的命令。'
        : '✓ 预签名直链，可直接粘贴到浏览器打开或交给下载器下载。';
    } else {
      banner.textContent = '⚠ 该网盘 CDN 强校验请求头，直接粘进浏览器地址栏通常会 403。请使用下方 curl / aria2c 命令，或在 PotPlayer / IDM / Aria2 中填入对应请求头。';
    }

    const mins = Math.max(1, Math.round((Number(res.expires_in) || 3600) / 60));
    $('link-expire').textContent = `有效期约 ${mins} 分钟`;
    $('link-url-input').value = res.url;

    const openBtn = $('link-open-btn');
    if (browserDirect) {
      openBtn.href = res.url;
      openBtn.hidden = false;
    } else {
      openBtn.removeAttribute('href');
      openBtn.hidden = true;
    }

    const extra = $('link-headers-section');
    extra.hidden = !hasHeaders;
    if (hasHeaders) {
      const list = $('link-headers-list');
      list.replaceChildren(...headerEntries.map(([k, v]) => {
        const li = element('li');
        li.append(
          element('code', k, { class: 'link-hdr-key' }),
          element('span', maskHeaderForDisplay(k, v), { class: 'link-hdr-val' })
        );
        return li;
      }));
      $('link-curl-code').textContent = curlDisplay;
      $('link-aria2-code').textContent = aria2Display;
    }

    report('link-status', '');
    if (!dlg.open) dlg.showModal();
  }

  async function copyDirectLink(item) {
    if (item.dir) return;
    await work(async () => {
      report('status', `正在获取 ${item.name} 的直链…`);
      setProgress({ route: item.remote });
      const res = await call('link', {
        name: item.remote,
        path: item.path,
        user_agent: navigator.userAgent || ''
      });
      await persist();
      if (!res || !res.url) throw new Error('未能获取有效直链');
      openLinkDialog(item, res);
      report('status', `已生成 ${item.name} 的直链`);
      updateJobs(`获取直链 · ${item.name} (${item.remote})`);
    });
  }

  /* ---------- In-App Previewer ---------- */
  function clearPreviewUrl() {
    if (previewBlobUrl) {
      URL.revokeObjectURL(previewBlobUrl);
      previewBlobUrl = null;
    }
  }

  function previewableSiblings() {
    return sortItems(state.view === 'transfer' ? state.right.items : state.results).filter(it => !it.dir);
  }

  function closePreview() {
    previewReqSeq++;
    clearPreviewUrl();
    previewItem = null;
    $('preview-stage').replaceChildren();
    if ($('preview-dialog').open) $('preview-dialog').close();
  }

  async function openPreview(item) {
    if (!item || item.dir) return;
    const reqId = ++previewReqSeq;
    clearPreviewUrl();
    previewItem = item;
    focusItem(item);

    const dlg = $('preview-dialog');
    $('preview-icon').replaceChildren(Icons.file(item.name, false, 'icon-file'));
    $('preview-title').textContent = item.name;
    $('preview-remote-pill').replaceChildren(sourcePill(item.remote));
    const info = remoteByName(item.remote);
    $('preview-link').hidden = !directLinkProviders.has(info?.type);

    const siblings = previewableSiblings();
    const idx = siblings.findIndex(it => itemKey(it) === itemKey(item));
    $('preview-prev').disabled = idx <= 0;
    $('preview-next').disabled = idx < 0 || idx >= siblings.length - 1;
    $('preview-meta').textContent = `${fileTypeLabel(item)} · ${size(item.size)} · 修改于 ${formatTime(item.time)}`;

    const stage = $('preview-stage');
    const kind = previewKind(item.name);

    if (kind === 'binary') {
      const box = element('div', undefined, { class: 'preview-fallback' });
      box.append(
        Icons.file(item.name, false, 'icon-file'),
        element('strong', item.name),
        element('p', `暂不支持直接预览 ${fileTypeLabel(item)}，你可以将其下载到本地打开。`, { class: 'helper-text' }),
        button('下载到本地', () => downloadFile(item), { class: 'btn-primary' })
      );
      stage.replaceChildren(box);
      if (!dlg.open) dlg.showModal();
      return;
    }

    const loadingEl = element('div', undefined, { class: 'preview-loading', role: 'status', 'aria-live': 'polite' });
    loadingEl.append(
      element('span', undefined, { class: 'loading-spinner', 'aria-hidden': 'true' }),
      element('span', `正在加载 ${item.name} 预览…`)
    );
    stage.replaceChildren(loadingEl);
    if (!dlg.open) dlg.showModal();

    if (busy) {
      stage.replaceChildren(element('div', '当前有其他操作正在进行，请稍后重试。', { class: 'preview-loading' }));
      return;
    }

    let previewError = '';
    const ok = await work(async () => {
      try {
        const canStreamDirect = (kind === 'video' || kind === 'audio')
          && item.size > 16 * 1024 * 1024
          && ['alipan', 'onedrive', 'pan123', 's3'].includes(info?.type);
        let mediaSrc = null;
        let blob = null;
        if (canStreamDirect) {
          try {
            const link = await call('link', {
              name: item.remote,
              path: item.path,
              user_agent: navigator.userAgent || ''
            });
            if (link?.url && link.browser_direct !== false) mediaSrc = link.url;
          } catch (_) {}
        }
        if (!mediaSrc) {
          const rawBlob = await call('download', { name: item.remote, path: item.path });
          blob = new Blob([rawBlob], { type: mimeForName(item.name) });
        }
        await persist();
        if (reqId !== previewReqSeq || !$('preview-dialog').open) return;

        if (kind === 'image') {
          previewBlobUrl = URL.createObjectURL(blob);
          stage.replaceChildren(element('img', undefined, { src: previewBlobUrl, alt: item.name, class: 'preview-img' }));
        } else if (kind === 'pdf') {
          previewBlobUrl = URL.createObjectURL(blob);
          stage.replaceChildren(element('iframe', undefined, { src: previewBlobUrl, title: item.name, class: 'preview-frame' }));
        } else if (kind === 'video') {
          if (!mediaSrc) {
            previewBlobUrl = URL.createObjectURL(blob);
            mediaSrc = previewBlobUrl;
          }
          const vid = element('video', undefined, { src: mediaSrc, controls: '', class: 'preview-video' });
          stage.replaceChildren(vid);
        } else if (kind === 'audio') {
          if (!mediaSrc) {
            previewBlobUrl = URL.createObjectURL(blob);
            mediaSrc = previewBlobUrl;
          }
          const card = element('div', undefined, { class: 'preview-audio-card' });
          card.append(
            Icons.file(item.name, false, 'icon-file'),
            element('strong', item.name),
            element('audio', undefined, { src: mediaSrc, controls: '' })
          );
          stage.replaceChildren(card);
        } else if (kind === 'text') {
          const maxBytes = 2 * 1024 * 1024;
          const slice = blob.size > maxBytes ? blob.slice(0, maxBytes) : blob;
          const text = await slice.text();
          const wrap = element('div', undefined, { class: 'preview-code-wrap' });
          const pre = element('pre', undefined, { class: 'preview-code' });
          pre.textContent = text + (blob.size > maxBytes ? '\n\n…（文件超过 2 MiB，仅展示前 2 MiB 内容，请下载查看完整文件）' : '');
          wrap.append(pre);
          stage.replaceChildren(wrap);
        }
        report('status', `正在预览 ${item.name}`, false, { silent: true });
      } catch (err) {
        previewError = err?.message || String(err || '预览加载失败');
        throw err;
      }
    }, 'status', true, { inlineLoading: true });
    if (!ok && reqId === previewReqSeq && $('preview-dialog').open) {
      const box = element('div', undefined, { class: 'preview-fallback preview-error' });
      const actions = element('div', undefined, { class: 'preview-error-actions' });
      actions.append(
        button('重试预览', () => openPreview(item), { class: 'btn-primary' }),
        button('下载到本地', () => downloadFile(item), { class: 'btn-secondary' })
      );
      box.append(
        Icons.file(item.name, false, 'icon-file'),
        element('strong', '预览加载失败'),
        element('p', previewError || '无法读取远端文件内容，请稍后重试。', { class: 'helper-text preview-error-msg' }),
        actions
      );
      stage.replaceChildren(box);
    }
  }

  /* ---------- Rename Dialog ---------- */
  function openRename(item) {
    if (busy || !item) return;
    renameTarget = item;
    const input = $('rename-input');
    input.value = item.name;
    report('rename-status', '');
    $('rename-dialog').showModal();
    input.focus();
    const dot = !item.dir ? item.name.lastIndexOf('.') : -1;
    if (dot > 0) input.setSelectionRange(0, dot);
    else input.select();
  }

  /* ---------- Move / Copy Directory Picker Dialog ---------- */
  function renderTransferHeader() {
    const isMove = transferCtx.mode === 'move';
    $('transfer-dialog-title').textContent = isMove ? '移动到…' : '复制到…';
    $('transfer-confirm').textContent = transferCtx.completed.length && transferCtx.items.length
      ? (isMove ? '移动剩余项目' : '复制剩余项目')
      : (isMove ? '移动到此处' : '复制到此处');
    const srcRemotes = new Set(transferCtx.items.map(it => it.remote));
    const sameRemote = srcRemotes.size === 1 && srcRemotes.has(transferCtx.remote);
    $('transfer-mode-badge').textContent = sameRemote
      ? (isMove ? '同盘移动' : '同盘服务端复制')
      : (isMove ? '跨盘移动' : '跨盘复制');
    const summary = transferCtx.items.length === 1
      ? `已选「${transferCtx.items[0].name}」 · 目标目录：${transferCtx.remote || '未选择'}${displayPath(transferCtx.path)}`
      : `已选 ${transferCtx.items.length} 个项目 · 目标目录：${transferCtx.remote || '未选择'}${displayPath(transferCtx.path)}`;
    const done = transferCtx.completed.length;
    const verb = isMove ? '移动' : '复制';
    const detail = $('transfer-summary');
    const remaining = transferCtx.items.length ? `；剩余 ${transferCtx.items.length} 项 · ${summary}` : '';
    detail.textContent = done ? `已${verb} ${done}/${transferCtx.total} 项${remaining}` : summary;
    detail.title = transferCtx.completed.map(({ item, remote, path }) =>
      `${item.name} → ${remote}${displayPath(path)}`
    ).join('\n');
  }

  function renderTransferCrumbs() {
    const nav = $('transfer-crumbs');
    nav.replaceChildren();
    const parts = transferCtx.path ? transferCtx.path.split('/').filter(Boolean) : [];
    nav.append(button('根目录', () => loadTransferDir(transferCtx.remote, ''), {
      class: 'crumb-btn' + (parts.length ? '' : ' current')
    }));
    let acc = '';
    parts.forEach((part, idx) => {
      acc = acc ? `${acc}/${part}` : part;
      const p = acc;
      nav.append(element('span', '/', { class: 'crumb-sep' }));
      const isLast = idx === parts.length - 1;
      nav.append(button(part, () => { if (!isLast) loadTransferDir(transferCtx.remote, p); }, {
        class: 'crumb-btn' + (isLast ? ' current' : '')
      }));
    });
  }

  function renderTransferFolders() {
    renderTransferHeader();
    renderTransferCrumbs();
    const box = $('transfer-list');
    box.replaceChildren();
    if (transferCtx.path) {
      const upBtn = button(undefined, () => loadTransferDir(transferCtx.remote, parent(transferCtx.path)), { class: 'transfer-row' });
      upBtn.append(Icons.ui('arrowLeft'), element('span', '返回上级目录'));
      box.append(upBtn);
    }
    if (!transferCtx.folders.length) {
      box.append(element('div', '当前目录下没有子文件夹，可直接放到此处或新建文件夹。', { class: 'transfer-empty' }));
      return;
    }
    for (const dir of transferCtx.folders) {
      const row = button(undefined, () => loadTransferDir(transferCtx.remote, dir.path), { class: 'transfer-row' });
      row.append(Icons.file(dir.name, true, 'icon-file'), element('span', dir.name));
      box.append(row);
    }
  }

  async function loadTransferDir(remoteName, path, notice = '') {
    if (busy) return;
    $('transfer-confirm').disabled = true;
    report('transfer-status', '');
    transferCtx.remote = remoteName;
    transferCtx.path = path;
    transferCtx.folders = [];
    renderTransferHeader();
    renderTransferCrumbs();
    const loadBox = element('div', undefined, { class: 'transfer-loading', role: 'status', 'aria-live': 'polite' });
    loadBox.append(element('span', undefined, { class: 'loading-spinner sm', 'aria-hidden': 'true' }), element('span', path ? `正在打开「${base(path)}」…` : '正在读取目录…'));
    $('transfer-list').replaceChildren(loadBox);
    if (!remoteName) {
      $('transfer-list').replaceChildren();
      return;
    }
    $('transfer-remote').disabled = true;
    const ok = await work(async () => {
      const items = await call('list', { name: remoteName, path });
      transferCtx.folders = items
        .filter(it => it.dir)
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
      renderTransferFolders();
      await persist();
      const reason = destinationProblem(transferCtx.items, remoteName, path, items);
      report('transfer-status', [notice, reason].filter(Boolean).join('；'), !!(notice || reason));
      $('transfer-confirm').disabled = !transferCtx.items.length || !!reason;
    }, 'transfer-status', false);
    $('transfer-remote').disabled = false;
    if (!ok) {
      $('transfer-list').replaceChildren();
      if (notice) report('transfer-status', [notice, $('transfer-status').textContent].filter(Boolean).join('；'), true);
    }
  }

  async function openTransfer(items, mode) {
    if (busy || !items || !items.length) return;
    const defaultRemote = items[0].remote || state.active || available()[0]?.name || '';
    const defaultPath = items[0].remote === defaultRemote ? parent(items[0].path) : '';
    transferCtx = { mode, items: [...items], completed: [], total: items.length, remote: defaultRemote, path: defaultPath, folders: [] };
    remoteSelect($('transfer-remote'), defaultRemote, '选择目标网盘…');
    report('transfer-status', '');
    $('transfer-dialog').showModal();
    await loadTransferDir(defaultRemote, defaultPath);
  }

  /* ---------- Delete Confirmation Dialog ---------- */
  function openDelete(items) {
    if (busy || !items || !items.length) return;
    deleteTargets = [...items];
    $('delete-title').textContent = items.length === 1 ? `确认删除「${items[0].name}」？` : `确认删除 ${items.length} 个项目？`;
    const list = $('delete-list');
    list.replaceChildren(...items.slice(0, 12).map(it => {
      const li = element('li');
      li.append(element('span', (it.dir ? '📁 ' : '') + it.name), element('span', it.dir ? '文件夹' : size(it.size), { class: 'meta-text' }));
      return li;
    }));
    if (items.length > 12) {
      list.append(element('li', `…以及另外 ${items.length - 12} 项`));
    }
    const types = [...new Set(items.map(it => remoteByName(it.remote)?.type).filter(Boolean))];
    const allTrash = types.length > 0 && types.every(t => trashProviders.has(t));
    const noneTrash = types.length > 0 && types.every(t => !trashProviders.has(t));
    $('delete-hint').textContent = allTrash
      ? '提示：所选网盘支持回收站，删除的文件/文件夹将优先移入回收站。'
      : noneTrash
        ? '警告：当前协议（WebDAV / SFTP / SMB / S3 / 百度网盘）将直接永久删除文件及子目录内容，操作不可恢复！'
        : '提示：阿里云盘 / OneDrive / Google Drive / 115 / 123 优先移入回收站；WebDAV / SFTP / SMB / S3 将永久删除。';
    report('delete-status', '');
    $('delete-dialog').showModal();
  }

  function activeTarget() { return { remote: state.active, path: state.path }; }
  function paneTarget(pane) { return { remote: pane.remote, path: pane.path }; }
  function sameTarget(pane, target) { return pane.remote === target.remote && pane.path === target.path; }

  async function reloadTarget(target) {
    if (state.view === 'browse' && sameTarget(activeTarget(), target)) await reloadBrowse();
    if (state.view === 'transfer') {
      if (sameTarget(activeTarget(), target) || !state.active) state.browseDirty = true;
      for (const side of ['left', 'right']) if (sameTarget(state[side], target)) await reloadPane(side);
    }
  }

  function renderJobs() {
    const list = $('job-list');
    if (!state.jobs.length) {
      list.replaceChildren(element('li', '暂无传输记录', { class: 'job-empty' }));
    } else {
      list.replaceChildren(...state.jobs.map(job => element('li', job)));
    }
    $('jobs').hidden = !state.jobsOpen;
    $('job-count').hidden = !state.jobs.length;
    $('job-count').textContent = state.jobs.length;
  }

  function updateJobs(label) {
    const stamp = new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    state.jobs.unshift(`${label} · ${stamp}`);
    state.jobs = state.jobs.slice(0, 20);
    renderJobs();
  }

  function selectUpload(target, folders) {
    if (busy || !target.remote) return;
    uploadTarget = paneTarget(target);
    const input = $(folders ? 'pick-directory' : 'pick-files');
    input.value = '';
    input.click();
  }

  async function upload(files, target) {
    if (!files.length || !target) return;
    let count = 0;
    await work(async () => {
      for (const file of files) {
        if (cancelled) break;
        const relative = file.webkitRelativePath || file.name;
        const pct = Math.round((count / files.length) * 100);
        report('status', `正在上传 ${relative} (${count + 1}/${files.length})`);
        setProgress({ percent: Math.max(5, pct), route: `本地 → ${target.remote}` });
        try {
          await call('upload', { name: target.remote, path: join(target.path, relative) }, file);
        } catch (error) {
          updateJobs(`上传中断 · ${relative} (${count}/${files.length})`);
          throw error;
        }
        count++;
        setProgress({ percent: Math.round((count / files.length) * 100), route: `本地 → ${target.remote}` });
      }
      await persist();
      updateJobs(`上传至 ${target.remote} · ${count}/${files.length} 项`);
      report('status', cancelled ? '上传已取消' : `已上传 ${count} 项至 ${target.remote}`);
    });
    if (count) {
      const previous = $('status').textContent;
      const error = $('status').dataset.error === 'true';
      await reloadTarget(target);
      if (error) report('status', previous, true);
    }
  }

  function openFolder(target) {
    if (busy || !target.remote) return;
    folderTarget = paneTarget(target);
    $('folder-form').reset();
    report('folder-status', '');
    $('folder-dialog').showModal();
    $('folder-name').focus();
  }

  function selectedSource() {
    return state.left.items.filter(it => state.left.chosen.has(it.path));
  }

  function destinationProblem(items, remote, path, existing) {
    if (!remote) return '请选择目标网盘';
    const names = new Set(existing.map(it => it.name));
    for (const item of items) {
      if (remote === item.remote) {
        if (path === parent(item.path)) return '请选择其他目录';
        if (item.dir && (path === item.path || path.startsWith(item.path + '/'))) return '不能放入自身或子目录';
      }
      if (names.has(item.name)) return `存在同名项目「${item.name}」`;
      names.add(item.name);
    }
    return '';
  }

  function copyProblem(items) {
    const dest = state.right;
    if (!items.length) return '请先选择文件或文件夹';
    if (state.left.error || dest.error || dest.loading || state.left.loading) return '请等待读取成功';
    return destinationProblem(items, dest.remote, dest.path, dest.items);
  }

  async function enterTransfer() {
    if (busy || !state.ready) return;
    if (state.view === 'transfer') return setView('transfer');
    const selected = [...state.selected.values()];
    if (selected.some(it => it.remote !== selected[0].remote || parent(it.path) !== parent(selected[0].path))) {
      report('status', '双栏传输需要同一目录的项目，跨目录请选择批量复制', true);
      return;
    }
    const remote = state.active || selected[0]?.remote || state.left.remote || available()[0]?.name;
    const path = state.active ? state.path : selected.length ? parent(selected[0].path) : '';
    const inherit = !!state.active && !state.browseError;
    const chosen = new Set(selected.map(it => it.path));
    Object.assign(state.left, { remote: remote || '', path, items: inherit ? state.results : [], error: '', chosen: new Set(chosen) });
    setView('transfer');
    if (!inherit && remote) {
      await reloadPane('left');
      state.left.chosen = new Set(state.left.items.filter(it => chosen.has(it.path)).map(it => it.path));
      renderPane('left');
    }
    if (state.right.remote) await reloadPane('right');
  }

  $('swap').onclick = () => {
    if (busy) return;
    [state.left, state.right] = [state.right, state.left];
    state.right.chosen.clear();
    renderPane('left');
    renderPane('right');
  };
  const destination = $('right-pane');
  destination.addEventListener('dragover', e => {
    if (!destination.classList.contains('dragging')) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = copyProblem(selectedSource()) ? 'none' : 'copy';
  });
  destination.addEventListener('drop', e => {
    e.preventDefault();
    if (!destination.classList.contains('dragging')) return;
    destination.classList.remove('dragging');
    copySelected();
  });

  async function copySelected() {
    const items = selectedSource();
    if (busy || copyProblem(items)) return;
    const src = paneTarget(state.left);
    const dest = paneTarget(state.right);
    let count = 0;
    const route = `${src.remote} → ${dest.remote}`;
    await work(async () => {
      for (const { path, dir } of items) {
        if (cancelled) break;
        const pct = Math.round((count / items.length) * 100);
        report('status', `正在复制 ${base(path)} (${count + 1}/${items.length})`);
        setProgress({ percent: Math.max(8, pct), route });
        try {
          await call('copy', { name: src.remote, path, target: dest.remote, targetDir: dest.path, dir: !!dir });
        } catch (error) {
          updateJobs(`复制中断 · ${base(path)} (${count}/${items.length})`);
          throw error;
        }
        state.left.chosen.delete(path);
        count++;
        setProgress({ percent: Math.round((count / items.length) * 100), route });
      }
      await persist();
      updateJobs(`${route} · ${count}/${items.length} 项`);
      report('status', cancelled ? '复制已取消' : `已复制 ${count} 项到 ${dest.remote}`);
    });
    if (count) {
      const previous = $('status').textContent;
      const error = $('status').dataset.error === 'true';
      state.quotas.delete(dest.remote);
      await reloadTarget(dest);
      if (error || !state.right.error) report('status', previous, error);
      renderPane('left');
    }
  }

  /* Visual Provider Picker & Connect Dialog */
  function buildProviderGrid() {
    const grid = $('provider-grid');
    const select = $('provider');
    grid.replaceChildren();
    select.replaceChildren();
    for (const type of connectableTypes) {
      select.append(element('option', providerLabel(type), { value: type }));
      const card = button(undefined, () => {
        if (busy) return;
        select.value = type;
        providerForm();
      }, { class: 'provider-card', role: 'radio', 'aria-checked': 'false', 'data-provider': type });
      const check = element('span', undefined, { class: 'provider-check', 'aria-hidden': 'true' });
      check.append(Icons.ui('check'));
      card.append(check, Icons.provider(type, 'icon-provider'), element('span', providerLabel(type), { class: 'provider-card-name' }));
      grid.append(card);
    }
    select.value = connectableTypes[0];
  }

  function stopQrPolling() {
    qrPollGen++;
    if (qrPollTimer) {
      clearTimeout(qrPollTimer);
      qrPollTimer = null;
    }
    qrActiveName = '';
    if (qrPollInFlight && !busy && window.cancelCloudDrive) {
      window.cancelCloudDrive();
    }
  }

  function resetQrUI() {
    stopQrPolling();
    const box = $('qr-box');
    const ph = element('span', undefined, { class: 'qr-placeholder' });
    ph.append('点击右侧按钮', document.createElement('br'), '生成登录二维码');
    box.replaceChildren(ph);
    $('qr-badge').hidden = true;
    $('qr-generate').textContent = '生成二维码';
  }

  function renderQrSvg(size, bits) {
    const ns = 'http://www.w3.org/2000/svg';
    const quiet = 2;
    const total = size + quiet * 2;
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${total} ${total}`);
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', '登录二维码');
    const bg = document.createElementNS(ns, 'rect');
    bg.setAttribute('width', String(total));
    bg.setAttribute('height', String(total));
    bg.setAttribute('fill', '#FFFFFF');
    svg.append(bg);

    let d = '';
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        if (bits[y * size + x] === '1') {
          d += `M${x + quiet},${y + quiet}h1v1h-1z`;
        }
      }
    }
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', d);
    path.setAttribute('fill', '#0F172A');
    svg.append(path);
    return svg;
  }

  function resetOAuthUI() {
    $('auth-link').value = '';
    $('open-link').href = '#';
    $('callback').value = '';
    $('oauth-generate-row').hidden = false;
    $('oauth-link-row').hidden = true;
    $('oauth-verify').hidden = true;
    $('connect-submit').hidden = false;
  }

  function activeUsesOAuth(type, mode) {
    return oauthProviders.has(type) || ((type === 'drive' || type === 'alipan' || type === 'baidupan') && mode === 'oauth');
  }

  function activeUsesQr(type, mode) {
    return (type === 'alipan' || type === 'pan115') && mode === 'qr';
  }

  function renderAuthModes(type) {
    const modes = providerModes[type];
    const bar = $('auth-modes');
    if (!modes) {
      bar.hidden = true;
      bar.replaceChildren();
      currentAuthMode = '';
      return;
    }
    if (!modes.some(m => m.id === currentAuthMode)) {
      currentAuthMode = modes[0].id;
    }
    bar.hidden = false;
    bar.replaceChildren(...modes.map(m => button(m.label, () => {
      if (busy || currentAuthMode === m.id) return;
      currentAuthMode = m.id;
      providerForm();
    }, { 'aria-pressed': String(m.id === currentAuthMode) })));
  }

  function providerForm() {
    const type = $('provider').value || connectableTypes[0];
    renderAuthModes(type);
    const mode = currentAuthMode;
    const isOAuth = activeUsesOAuth(type, mode);
    const isQr = activeUsesQr(type, mode);
    const builtInOAuth = oauthProviders.has(type);

    for (const card of $('provider-grid').querySelectorAll('.provider-card')) {
      card.setAttribute('aria-checked', String(card.dataset.provider === type));
    }
    $('connection-name').placeholder = providerMeta[type]?.placeholder || '例如：我的网盘';

    $('qr-card').hidden = !isQr;
    resetQrUI();
    if (isQr) {
      $('qr-title').textContent = type === 'alipan' ? '阿里云盘 App 扫码登录' : '115 App 扫码登录';
      $('qr-hint').textContent = type === 'alipan'
        ? '免开发者密钥：点击生成二维码后，使用阿里云盘手机 App 扫码确认即可自动接入并支持自动刷新令牌。'
        : '留空 AppID 时走 115 原生扫码；填写 115 开放平台 AppID 时走官方 PKCE 扫码（完整支持上传与单次轮换刷新）。';
    }

    $('oauth-card').hidden = !isOAuth;
    $('credentials').hidden = !builtInOAuth;
    for (const input of $('credentials').querySelectorAll('input')) {
      input.disabled = !builtInOAuth;
    }
    resetOAuthUI();

    if (isOAuth) {
      if (type === 'baidupan') {
        $('oauth-client-hint').textContent = '使用上方填写的百度网盘开放平台 AppKey / SecretKey';
        $('oauth-step2-label').textContent = '完成登录后，粘贴页面显示的授权码';
        $('callback').placeholder = '粘贴百度授权页展示的授权码（或完整回调 URL）';
        $('oauth-step2-hint').textContent = '百度开放平台 oob 模式会直接在网页中显示授权码，复制粘贴到此处即可完成连接';
      } else if (type === 'drive') {
        $('oauth-client-hint').textContent = '使用上方填写的自有 Google Cloud OAuth Client ID / Secret（公共客户端已被 Google 限制）';
        $('oauth-step2-label').textContent = '完成登录后，粘贴浏览器回调地址';
        $('callback').placeholder = 'http://127.0.0.1:53682/?code=…&state=…';
        $('oauth-step2-hint').textContent = 'Web 应用请在 GCP 重定向 URI 中添加 http://127.0.0.1:53682/（或填写上方自定义回调地址）；桌面应用免配。登录后即使提示无法连接本地端口，也直接复制地址栏完整 URL';
      } else if (type === 'alipan') {
        $('oauth-client-hint').textContent = '使用上方填写的阿里云盘开放平台 Client ID / Secret';
        $('oauth-step2-label').textContent = '完成登录后，粘贴浏览器回调地址';
        $('callback').placeholder = 'http://localhost:53682/?code=…';
        $('oauth-step2-hint').textContent = '请在阿里云盘开放平台将回调地址设为 http://localhost:53682/';
      } else {
        $('oauth-client-hint').textContent = '使用内置桌面客户端（也可在下方展开填写自有客户端）';
        $('oauth-step2-label').textContent = '完成登录后，粘贴浏览器回调地址';
        $('callback').placeholder = 'http://localhost:53682/?code=…';
        $('oauth-step2-hint').textContent = '即使浏览器显示无法连接本地端口，也请直接复制地址栏里的完整 URL';
      }
    }

    if (isQr) {
      $('connect-submit').hidden = true;
    } else {
      $('connect-submit').hidden = false;
      $('connect-submit').textContent = isOAuth ? '生成授权链接' : '测试并连接';
    }

    const fieldKey = mode ? `${type}:${mode}` : type;
    const group = $('fields');
    group.replaceChildren();
    for (const def of fields[fieldKey] || []) {
      const [key, label, kind = 'text', required = false, placeholder = '', full = false, selectOpts = null] = def;
      const wrap = element('label', undefined, { class: 'field-block' + (full ? ' field-full' : '') });
      wrap.append(element('span', label, { class: 'field-label' }));
      let input;
      if (kind === 'select') {
        input = element('select', undefined, { name: key });
        for (const [val, txt] of selectOpts || []) {
          input.append(element('option', txt, { value: val }));
        }
      } else {
        input = element(kind === 'textarea' ? 'textarea' : 'input', undefined, { name: key, placeholder });
        if (kind !== 'textarea') input.type = kind;
        input.autocomplete = 'off';
        if (kind === 'number') { input.min = '1'; input.max = '65535'; }
      }
      input.required = required;
      wrap.append(input);
      group.append(wrap);
    }
    if (type === 'sftp') {
      group.append(element('p', '主机公钥留空时，首次连接将自动记录并信任服务器指纹。', { class: 'fields-note' }));
    }
    report('connect-status', '');
  }

  function openConnect() {
    $('connect-form').reset();
    $('provider').value = connectableTypes[0];
    currentAuthMode = '';
    providerForm();
    $('connect-dialog').showModal();
  }

  function openImport() {
    $('import-form').reset();
    invalidateImport();
    $('import-dialog').showModal();
  }

  function formValues() {
    const values = Object.fromEntries(new FormData($('connect-form')));
    delete values.name;
    if (values.type === 'drive') {
      for (const k of ['client_id', 'client_secret', 'redirect_uri', 'refresh_token', 'root_folder_id', 'bookstark_root']) {
        if (typeof values[k] === 'string') values[k] = values[k].trim();
      }
      values.scope = 'drive';
      if (currentAuthMode === 'token') {
        const rt = values.refresh_token || '';
        values.token = JSON.stringify({
          access_token: '',
          token_type: 'Bearer',
          refresh_token: rt,
          expiry: '2000-01-01T00:00:00Z'
        });
        delete values.refresh_token;
      }
      if (!values.redirect_uri) delete values.redirect_uri;
    }
    if (values.type === 's3') {
      values.provider = values.endpoint ? 'Other' : 'AWS';
      if (values.endpoint) values.force_path_style = 'true';
    }
    if (values.type === 'sftp' && !values.host_keys) values.pin_host_key = 'true';
    return values;
  }

  async function connected(result, name) {
    normalizeRemotes(result);
    await persist();
    $('connect-dialog').close();
    report('status', `已连接 ${name}`);
  }

  function triggerOAuthGenerate() {
    const name = $('connection-name').value.trim();
    if (!name) {
      report('connect-status', '请先填写连接名称', true);
      $('connection-name').focus();
      return;
    }
    if (!$('connect-form').reportValidity()) return;
    const values = formValues();
    work(async () => {
      if (state.remotes.some(remote => remote.name === name)) throw new Error('连接名称已存在');
      report('connect-status', '正在生成授权链接…');
      const result = await call('authorize', { values });
      authName = name;
      $('auth-link').value = result.url;
      $('open-link').href = result.url;
      const redirect = new URL(result.url).searchParams.get('redirect_uri');
      $('callback').placeholder = redirect === 'oob'
        ? '粘贴页面中显示的授权码'
        : redirect + '?code=…&state=…';
      $('oauth-generate-row').hidden = true;
      $('oauth-link-row').hidden = false;
      $('connect-submit').hidden = true;
      $('oauth-verify').hidden = false;
      $('callback').value = '';
      report('connect-status', '授权链接已生成，请打开并完成登录后粘贴回调信息');
    }, 'connect-status', false);
  }

  async function startQrLogin() {
    const name = $('connection-name').value.trim();
    if (!name) {
      report('connect-status', '请先填写连接名称', true);
      $('connection-name').focus();
      return;
    }
    if (state.remotes.some(remote => remote.name === name)) {
      report('connect-status', '连接名称已存在', true);
      return;
    }
    stopQrPolling();
    const values = formValues();
    await work(async () => {
      report('connect-status', '正在获取登录二维码…');
      const res = await call('qr_start', { values });
      if (res.qr_size > 0 && res.qr_bits) {
        $('qr-box').replaceChildren(renderQrSvg(res.qr_size, res.qr_bits));
      } else {
        $('qr-box').replaceChildren(element('a', '点击打开扫码链接', { href: res.qr_url, target: '_blank', rel: 'noopener noreferrer' }));
      }
      const badge = $('qr-badge');
      badge.hidden = false;
      badge.dataset.state = 'waiting';
      badge.textContent = '等待扫码…';
      $('qr-generate').textContent = '刷新二维码';
      qrActiveName = name;
      report('connect-status', '请打开手机 App 扫描二维码并确认登录');
      scheduleQrPoll();
    }, 'connect-status', false);
  }

  function scheduleQrPoll() {
    const gen = ++qrPollGen;
    if (qrPollTimer) clearTimeout(qrPollTimer);
    const tick = async () => {
      qrPollTimer = null;
      if (gen !== qrPollGen || !qrActiveName || !$('connect-dialog').open) return;
      if (busy) {
        qrPollTimer = setTimeout(tick, 1500);
        return;
      }
      const targetName = qrActiveName;
      qrPollInFlight = true;
      try {
        const res = await call('qr_poll', { name: targetName });
        qrPollInFlight = false;
        if (gen !== qrPollGen || !qrActiveName || !$('connect-dialog').open) return;
        const badge = $('qr-badge');
        if (res.status === 'scanned') {
          badge.dataset.state = 'scanned';
          badge.textContent = '已扫码，请在手机确认';
          qrPollTimer = setTimeout(tick, 1500);
        } else if (res.status === 'expired') {
          stopQrPolling();
          badge.dataset.state = 'expired';
          badge.textContent = '二维码已过期';
          report('connect-status', '二维码已过期，请点击「刷新二维码」重新获取', true);
        } else if (res.status === 'done' && res.remotes) {
          stopQrPolling();
          await connected(res.remotes, targetName);
        } else {
          qrPollTimer = setTimeout(tick, 2000);
        }
      } catch (err) {
        qrPollInFlight = false;
        if (gen !== qrPollGen) return;
        stopQrPolling();
        report('connect-status', err.message || '扫码状态检查失败', true);
      }
    };
    qrPollTimer = setTimeout(tick, 1500);
  }

  $('qr-generate').addEventListener('click', startQrLogin);

  $('connect-form').addEventListener('submit', event => {
    event.preventDefault();
    const name = $('connection-name').value.trim();
    if (!name) return;
    const values = formValues();
    if (activeUsesQr(values.type, currentAuthMode)) {
      startQrLogin();
      return;
    }
    if (activeUsesOAuth(values.type, currentAuthMode)) {
      if (!$('oauth-verify').hidden) {
        verifyOAuth();
      } else {
        triggerOAuthGenerate();
      }
      return;
    }
    work(async () => {
      if (state.remotes.some(remote => remote.name === name)) throw new Error('连接名称已存在');
      report('connect-status', '正在测试连接…');
      await connected(await call('connect', { name, values }), name);
    }, 'connect-status', false);
  });

  $('oauth-generate').addEventListener('click', triggerOAuthGenerate);

  $('copy-link').addEventListener('click', async () => {
    const link = $('auth-link');
    if (!link.value) return;
    try {
      await navigator.clipboard.writeText(link.value);
      report('connect-status', '已复制授权链接，请在新标签页打开完成登录');
    } catch (_) {
      link.focus();
      link.select();
      report('connect-status', '已选中授权链接，请手动复制到新标签页打开');
    }
  });

  function verifyOAuth() {
    const raw = $('callback').value.trim();
    if (!raw) {
      report('connect-status', '请先粘贴浏览器回调地址', true);
      $('callback').focus();
      return;
    }
    work(async () => {
      report('connect-status', '正在验证回调并测试连接…');
      const result = await call('callback', { name: authName, raw });
      $('callback').value = '';
      await connected(result, authName);
    }, 'connect-status', false);
  }
  $('oauth-verify').addEventListener('click', verifyOAuth);

  function invalidateImport() {
    importPlan = null;
    $('apply-import').disabled = true;
    $('import-preview').replaceChildren();
    report('import-status', '');
  }

  $('import-form').addEventListener('submit', event => {
    event.preventDefault();
    invalidateImport();
    const file = $('config-file').files[0];
    const password = $('config-password').value;
    if (!file) return;
    work(async () => {
      if (file.size > 1024 * 1024) throw new Error('配置文件超过 1 MiB');
      const raw = await file.text();
      const preview = await call('preview', { raw, password });
      if (!preview.length) throw new Error('配置文件没有连接');
      importPlan = { raw, password };
      const names = new Set(state.remotes.map(remote => remote.name));
      let overlaps = false;
      $('import-preview').replaceChildren(...preview.map(remote => {
        const duplicated = names.has(remote.name);
        overlaps ||= duplicated;
        const li = element('li', undefined, { class: 'preview-item' });
        li.append(Icons.provider(remote.type, 'icon-provider'), element('strong', remote.name), element('span', providerLabel(remote.type), { class: 'meta-text' }));
        if (duplicated) {
          li.append(element('span', '名称已存在', { class: 'preview-item-flag warn' }));
        } else if (!remote.supported) {
          li.append(element('span', '仅可导出', { class: 'preview-item-flag' }));
        }
        return li;
      }));
      $('apply-import').disabled = overlaps;
      report('import-status', overlaps ? '请先在配置文件中重命名重复的连接' : `识别到 ${preview.length} 个连接`, overlaps);
    }, 'import-status', false);
  });

  $('apply-import').addEventListener('click', () => {
    if (!importPlan) return;
    const plan = importPlan;
    work(async () => {
      const result = await call('import', plan);
      normalizeRemotes(result);
      await persist();
      $('import-dialog').close();
      report('status', `配置已导入，当前共有 ${result.length} 个连接`);
    }, 'import-status', false);
  });

  $('folder-form').addEventListener('submit', async event => {
    event.preventDefault();
    const name = $('folder-name').value.trim();
    if (!name || ['.', '..'].includes(name) || /[\\/\x00]/.test(name)) {
      report('folder-status', '请输入有效的文件夹名称', true);
      return;
    }
    const target = folderTarget;
    if (await work(async () => {
      await call('mkdir', { name: target.remote, path: join(target.path, name) });
      await persist();
      $('folder-dialog').close();
    }, 'folder-status', false)) {
      if ($('transfer-dialog').open && target.remote === transferCtx.remote && target.path === transferCtx.path) {
        await loadTransferDir(transferCtx.remote, transferCtx.path);
      } else {
        await reloadTarget(target);
      }
    }
  });

  /* ---------- v4.0 Action Listeners ---------- */
  $('view-list').addEventListener('click', () => { state.viewMode = 'list'; renderBrowse(); });
  $('view-grid').addEventListener('click', () => { state.viewMode = 'grid'; renderBrowse(); });
  $('sort-by').addEventListener('change', event => { state.sortBy = event.target.value; renderBrowse(); });
  $('inspector-close').addEventListener('click', () => focusItem(null));

  $('batch-clear').addEventListener('click', () => { clearSelection(); renderBrowse(); });
  $('batch-download').addEventListener('click', () => downloadBatch([...state.selected.values()]));
  $('batch-move').addEventListener('click', () => openTransfer([...state.selected.values()], 'move'));
  $('batch-copy').addEventListener('click', () => openTransfer([...state.selected.values()], 'copy'));
  $('batch-rename').addEventListener('click', () => {
    const items = [...state.selected.values()];
    if (items.length === 1) openRename(items[0]);
  });
  $('batch-delete').addEventListener('click', () => openDelete([...state.selected.values()]));

  $('rename-form').addEventListener('submit', async event => {
    event.preventDefault();
    const newName = $('rename-input').value.trim();
    if (!newName || ['.', '..'].includes(newName) || /[\\/\x00]/.test(newName)) {
      report('rename-status', '请输入有效的新名称（不能包含 / 或 \\）', true);
      return;
    }
    const item = renameTarget;
    if (!item) return;
    if (newName === item.name) {
      $('rename-dialog').close();
      return;
    }
    const ok = await work(async () => {
      report('rename-status', '正在重命名…');
      await call('rename', { name: item.remote, path: item.path, newName, dir: !!item.dir });
      await persist();
      $('rename-dialog').close();
      updateJobs(`已重命名 · ${item.name} → ${newName}`);
      report('status', `已重命名为 ${newName}`);
    }, 'rename-status', false);
    if (ok) {
      if ($('preview-dialog').open) closePreview();
      state.selected.clear();
      state.focused = null;
      if (state.view === 'transfer') await reloadTarget(paneTarget(state.right));
      else await reloadBrowse();
    }
  });

  $('transfer-remote').addEventListener('change', event => {
    if (busy) return;
    loadTransferDir(event.target.value, '');
  });
  $('transfer-mkdir').addEventListener('click', () => {
    if (busy || !transferCtx.remote) return;
    openFolder({ remote: transferCtx.remote, path: transferCtx.path });
  });
  $('transfer-confirm').addEventListener('click', async () => {
    if (busy || $('transfer-confirm').disabled || !transferCtx.remote || !transferCtx.items.length) return;
    const ctx = transferCtx;
    const isMove = ctx.mode === 'move';
    const verb = isMove ? '移动' : '复制';
    const destRemote = ctx.remote;
    const destDir = ctx.path;
    const before = ctx.completed.length;
    const picker = $('transfer-remote');
    picker.disabled = true;
    $('transfer-confirm').disabled = true;
    const ok = await work(async () => {
      let failure = '';
      for (const it of [...ctx.items]) {
        if (cancelled) break;
        const done = ctx.completed.length;
        report('transfer-status', `正在${verb} ${it.name} (${done + 1}/${ctx.total})…`);
        setProgress({ percent: Math.max(8, Math.round((done / ctx.total) * 100)), route: `${it.remote} → ${destRemote}` });
        try {
          await call(isMove ? 'move' : 'copy', {
            name: it.remote,
            path: it.path,
            target: destRemote,
            targetDir: destDir,
            dir: !!it.dir
          });
        } catch (error) {
          failure = `${verb}「${it.name}」失败：${error.message}`;
          break;
        }
        // Only a confirmed success leaves the queue. Never submit it again on retry.
        ctx.items.shift();
        ctx.completed.push({ item: it, remote: destRemote, path: destDir });
        const key = itemKey(it);
        state.selected.delete(key);
        if (isMove) {
          state.results = state.results.filter(row => itemKey(row) !== key);
          if (state.focused && itemKey(state.focused) === key) state.focused = null;
          state.quotas.delete(it.remote);
        }
        state.quotas.delete(destRemote);
        renderTransferHeader();
      }
      try {
        await persist();
      } catch (error) {
        failure = [failure, error.message].filter(Boolean).join('；');
      }
      if (failure) throw new Error(failure);
    }, 'transfer-status', true);

    const done = ctx.completed.length;
    const advanced = done - before;
    const target = `${destRemote}${displayPath(destDir)}`;
    const complete = ok && !ctx.items.length;
    const notice = !ok ? $('transfer-status').textContent : !complete ? `已取消${verb}剩余项目` : '';
    if (advanced) updateJobs(`${verb} ${advanced} 项 → ${target} · 本批 ${done}/${ctx.total} 项`);
    if (complete) {
      $('transfer-dialog').close();
      state.selected.clear();
      state.focused = null;
    }
    await reloadBrowse();
    const browseIssue = state.browseError ? `文件列表刷新失败：${state.browseError}` : '';
    if (complete) {
      report('status', [`本次已${verb} ${advanced} 项至 ${target} · 本批 ${done}/${ctx.total} 项`, browseIssue].filter(Boolean).join('；'), !!browseIssue);
    } else if (ctx === transferCtx && $('transfer-dialog').open) {
      const detail = [notice, browseIssue].filter(Boolean).join('；');
      // Read the destination again before enabling retry; a failed call may still have left a copy.
      if (ctx.items.length) await loadTransferDir(destRemote, destDir, detail);
      else report('transfer-status', detail, !!detail);
    }
    if (ctx === transferCtx) picker.disabled = false;
  });

  $('delete-confirm').addEventListener('click', async () => {
    if (busy || !deleteTargets.length) return;
    const items = [...deleteTargets];
    let done = 0;
    const ok = await work(async () => {
      for (const it of items) {
        if (cancelled) break;
        report('delete-status', `正在删除 ${it.name} (${done + 1}/${items.length})…`);
        setProgress({ percent: Math.max(8, Math.round((done / items.length) * 100)), route: it.remote });
        await call('delete', { name: it.remote, path: it.path, dir: !!it.dir });
        done++;
      }
      await persist();
      $('delete-dialog').close();
      updateJobs(`已删除 · ${done}/${items.length} 项`);
      report('status', `已删除 ${done} 个项目`);
    }, 'delete-status', true);
    if (ok) {
      if ($('preview-dialog').open) closePreview();
      for (const it of items) state.quotas.delete(it.remote);
      state.selected.clear();
      state.focused = null;
      if (state.view === 'transfer') await reloadTarget(paneTarget(state.right));
      else await reloadBrowse();
    }
  });

  /* Preview modal actions */
  $('preview-dialog').addEventListener('close', () => {
    previewReqSeq++;
    clearPreviewUrl();
    previewItem = null;
    $('preview-stage').replaceChildren();
  });
  $('preview-prev').addEventListener('click', () => {
    if (!previewItem || busy) return;
    const sibs = previewableSiblings();
    const idx = sibs.findIndex(it => itemKey(it) === itemKey(previewItem));
    if (idx > 0) openPreview(sibs[idx - 1]);
  });
  $('preview-next').addEventListener('click', () => {
    if (!previewItem || busy) return;
    const sibs = previewableSiblings();
    const idx = sibs.findIndex(it => itemKey(it) === itemKey(previewItem));
    if (idx >= 0 && idx < sibs.length - 1) openPreview(sibs[idx + 1]);
  });
  $('preview-download').addEventListener('click', () => { if (previewItem && !busy) downloadFile(previewItem); });
  $('preview-link').addEventListener('click', () => { if (previewItem && !busy) copyDirectLink(previewItem); });
  $('preview-rename').addEventListener('click', () => { if (previewItem && !busy) openRename(previewItem); });
  $('preview-delete').addEventListener('click', () => { if (previewItem && !busy) openDelete([previewItem]); });

  /* Direct link modal actions */
  $('link-dialog').addEventListener('close', () => { activeLinkData = null; });
  $('link-url-input').addEventListener('focus', event => event.target.select());
  $('link-url-input').addEventListener('click', event => event.target.select());
  $('link-copy-url').addEventListener('click', async () => {
    if (!activeLinkData) return;
    const ok = await copyTextInContainer(activeLinkData.url, $('link-dialog'));
    if (ok) {
      flashCopyButton($('link-copy-url'), '复制直链');
      report('link-status', activeLinkData.browserDirect
        ? '已复制直链，可直接粘贴到浏览器打开。'
        : '已复制纯直链 URL（注意：该网盘需配合下方请求头或 curl/aria2c 使用）。');
    } else {
      $('link-url-input').focus();
      $('link-url-input').select();
      report('link-status', '浏览器限制了自动剪贴板，已选中直链，请按 Ctrl+C / Cmd+C 复制。', true);
    }
  });
  $('link-copy-curl').addEventListener('click', async () => {
    if (!activeLinkData) return;
    const ok = await copyTextInContainer(activeLinkData.curlFull, $('link-dialog'));
    if (ok) {
      flashCopyButton($('link-copy-curl'), '复制 curl');
      report('link-status', '已复制完整 curl 下载命令（已包含必需请求头），可直接粘贴到终端运行。');
    } else {
      report('link-status', '复制失败，请手动选中命令复制。', true);
    }
  });
  $('link-copy-aria2').addEventListener('click', async () => {
    if (!activeLinkData) return;
    const ok = await copyTextInContainer(activeLinkData.aria2Full, $('link-dialog'));
    if (ok) {
      flashCopyButton($('link-copy-aria2'), '复制 aria2c');
      report('link-status', '已复制完整 aria2c 下载命令（已包含必需请求头）。');
    } else {
      report('link-status', '复制失败，请手动选中命令复制。', true);
    }
  });

  /* Drag & Drop upload onto browse area */
  const dropZone = $('browse-files');
  dropZone.addEventListener('dragover', event => {
    if (!state.active || busy) return;
    event.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', event => {
    if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('drag-over');
  });
  dropZone.addEventListener('drop', event => {
    dropZone.classList.remove('drag-over');
    if (!state.active || busy) return;
    event.preventDefault();
    const dropped = [...(event.dataTransfer?.files || [])];
    if (dropped.length) upload(dropped, activeTarget());
  });

  /* Global click outside context menu & keyboard shortcuts */
  $('sheet-backdrop').addEventListener('click', () => {
    if (!$('context-menu').hidden) {
      closeContextMenu();
      return;
    }
    if (state.focused) focusItem(null);
  });
  document.addEventListener('click', event => {
    const menu = $('context-menu');
    if (!menu.hidden && !menu.contains(event.target)) closeContextMenu();
  });
  window.addEventListener('scroll', event => {
    if (event.target !== $('context-menu') && window.innerWidth > 640 && Date.now() - ctxOpenedAt > 200) closeContextMenu();
  }, true);
  window.addEventListener('resize', syncSheetBackdrop);
  matchMedia('(max-width: 700px)').addEventListener('change', renderControls);
  document.addEventListener('keydown', event => {
    const tag = event.target?.tagName;
    const editing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable;
    if ($('preview-dialog').open) {
      if (event.key === 'ArrowLeft') { event.preventDefault(); $('preview-prev').click(); }
      else if (event.key === 'ArrowRight') { event.preventDefault(); $('preview-next').click(); }
      else if (event.key === ' ' && !editing) { event.preventDefault(); closePreview(); }
      return;
    }
    if (editing || document.querySelector('dialog[open]')) return;
    if (!$('create-menu').hidden) {
      if (event.key === 'Escape') toggleCreate(false);
      return;
    }
    if (event.key === 'Escape') {
      if (!$('context-menu').hidden) { closeContextMenu(); return; }
      if (state.selected.size) { clearSelection(); renderBrowse(); return; }
      if (state.focused) { focusItem(null); return; }
    }
    if (document.body.dataset.page !== 'browse' || busy) return;
    // While the menu is open, shortcuts belong to its item, not the batch selection.
    if (!$('context-menu').hidden) {
      const shortcut = { ' ': 'Space', F2: 'F2', Delete: 'Del' }[event.key];
      if (shortcut && !(event.key === ' ' && event.target.closest('#context-menu button'))) {
        event.preventDefault();
        $('context-menu').querySelector(`[data-shortcut="${shortcut}"]`)?.click();
      }
      return;
    }
    if (event.key === ' ' && event.target.closest('button:not(.file-open)')) return;
    if (event.key === ' ' && state.focused && !state.focused.dir) {
      event.preventDefault();
      openPreview(state.focused);
    } else if (event.key === 'F2' && state.focused) {
      event.preventDefault();
      openRename(state.focused);
    } else if (event.key === 'Delete' && (state.selected.size || state.focused)) {
      event.preventDefault();
      openDelete(state.selected.size ? [...state.selected.values()] : [state.focused]);
    }
  });

  $('disconnect').addEventListener('click', () => work(async () => {
    normalizeRemotes(await call('disconnect', { name: manageTarget }));
    $('manage-dialog').close();
    await persist();
    report('status', `已移除连接 ${manageTarget}`);
  }));

  $('save-config').addEventListener('click', () => work(async () => {
    saveFile(new Blob([await call('export')], { type: 'text/plain;charset=utf-8' }), 'rclone.conf');
    $('export-dialog').close();
    report('status', '已导出 rclone.conf');
  }));

  $('browse-tab').addEventListener('click', () => { if (!busy) setView('browse'); });
  function showPage(page) {
    document.body.dataset.page = page;
    for (const btn of $('mobile-nav').children) btn.setAttribute('aria-pressed', String(btn.dataset.page === page));
    for (const id of ['tools-toggle', 'search-toggle']) $(id).setAttribute('aria-expanded', 'false');
    toggleCreate(false);
    window.scrollTo(0, 0);
  }

  function toggleCreate(open) {
    $('create-menu').hidden = !open;
    $('create').setAttribute('aria-expanded', String(open));
  }

  function leaveSearch() {
    const target = state.search?.origin || activeTarget();
    selectRemote(target.remote, target.path);
  }

  $('query').addEventListener('input', () => {
    if (!$('query').value && state.search && !busy) leaveSearch();
  });
  $('create').addEventListener('click', () => toggleCreate($('create-menu').hidden));
  document.addEventListener('click', e => {
    if (!e.target.closest('#create')) toggleCreate(false);
  });
  $('select-cancel').onclick = () => $('batch-clear').click();
  $('select-all').onclick = () => {
    for (const item of state.results) state.selected.set(itemKey(item), item);
    renderBrowse();
  };
  for (const id of ['tools-toggle', 'search-toggle']) $(id).onclick = () => {
    const open = $(id).getAttribute('aria-expanded') !== 'true';
    $(id).setAttribute('aria-expanded', String(open));
    if (id === 'search-toggle' && open) $('query').focus();
  };
  $('mobile-nav').onclick = e => {
    const page = e.target.closest('button')?.dataset.page;
    if (!page || busy || !state.ready) return;
    if (page === 'drives') {
      focusItem(null);
      closeContextMenu();
      showPage(page);
    } else if (page === 'transfer') enterTransfer();
    else setView('browse');
  };
  mobile.addEventListener('change', () => showPage(state.view));
  $('transfer-tab').addEventListener('click', enterTransfer);
  $('browse-back').addEventListener('click', () => {
    if (state.search) return leaveSearch();
    if (!busy) selectRemote(state.path ? state.active : '', parent(state.path));
  });
  document.querySelector('.brand').addEventListener('click', event => {
    event.preventDefault();
    if (state.ready) selectRemote('');
  });
  $('search-form').addEventListener('submit', event => { event.preventDefault(); search(true); });
  $('cancel').addEventListener('click', () => {
    cancelled = true;
    window.cancelCloudDrive();
    report('status', '正在取消操作…');
  });
  $('add').addEventListener('click', openConnect);
  $('auth-link').addEventListener('focus', event => event.target.select());
  $('connection-name').addEventListener('input', () => {
    const type = $('provider').value;
    if (activeUsesOAuth(type, currentAuthMode)) resetOAuthUI();
    if (activeUsesQr(type, currentAuthMode) && (qrPollTimer || qrPollInFlight || qrActiveName)) resetQrUI();
  });
  $('import').addEventListener('click', openImport);
  $('import-dialog').addEventListener('close', () => {
    $('import-form').reset();
    invalidateImport();
  });
  $('connect-dialog').addEventListener('close', () => {
    $('connect-form').reset();
    resetOAuthUI();
    resetQrUI();
  });
  $('config-file').addEventListener('change', invalidateImport);
  $('config-password').addEventListener('input', invalidateImport);
  $('export').addEventListener('click', () => $('export-dialog').showModal());
  $('single-upload').addEventListener('click', () => selectUpload(activeTarget(), false));
  $('single-folder').addEventListener('click', () => selectUpload(activeTarget(), true));
  $('single-mkdir').addEventListener('click', () => openFolder(activeTarget()));
  $('single-refresh').addEventListener('click', reloadBrowse);
  $('copy').addEventListener('click', copySelected);
  $('jobs-toggle').addEventListener('click', () => {
    state.jobsOpen = !state.jobsOpen;
    renderJobs();
  });
  $('jobs-close').addEventListener('click', () => {
    state.jobsOpen = false;
    renderJobs();
  });
  for (const id of ['pick-files', 'pick-directory']) {
    $(id).addEventListener('change', event => upload([...event.target.files], uploadTarget));
  }
  for (const close of document.querySelectorAll('[data-close]')) {
    close.addEventListener('click', () => { if (!busy) close.closest('dialog').close(); });
  }
  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('cancel', event => { if (busy) event.preventDefault(); });
  }
  window.addEventListener('beforeunload', event => {
    if (persistenceFailed) { event.preventDefault(); event.returnValue = ''; }
  });

  async function asset(name) {
    const response = await fetch(name);
    if (!response.ok) throw new Error('无法加载工具文件 ' + name);
    return response;
  }

  async function instantiateWasm() {
    let wasmBytes;
    if (window.fzstd) {
      const response = await asset('engine.wasm.zst');
      const compressed = new Uint8Array(await response.arrayBuffer());
      wasmBytes = window.fzstd.decompress(compressed);
    } else {
      if (!window.DecompressionStream) throw new Error('当前浏览器缺少解压支持，请使用新版浏览器。');
      const binary = await asset('engine.wasm.gz');
      const stream = binary.body.pipeThrough(new DecompressionStream('gzip'));
      wasmBytes = new Uint8Array(await new Response(stream).arrayBuffer());
    }
    await wasm_bindgen({ module_or_path: wasmBytes });
  }

  async function start() {
    hydrateStaticIcons();
    buildProviderGrid();
    renderJobs();

    if (!window.BookStark?.sockets || !window.BookStark?.secrets) {
      throw new Error('请从 BookStark 的已安装工具打开。工具需要 TCP 网络及配置存储权限。');
    }
    report('status', '正在加载云盘引擎…', false, { silent: true });
    $('browse-files').replaceChildren(loadingState('正在加载云盘引擎…', { compact: false }));

    const [roots, defaults] = await Promise.all([asset('roots.pem'), asset('oauth-defaults.json')]);
    window.cloudDriveRootCAs = await roots.text();
    window.cloudDriveOAuthDefaults = await defaults.text();

    await instantiateWasm();

    const raw = (await window.BookStark.secrets.get(savedConfig)) || '';
    lastSaved = raw;
    const config = await call('load', { raw });
    state.ready = true;
    setProgress(null);
    const folder = startupFolder(config);
    if (folder) {
      state.remotes = config;
      await selectRemote(folder.remote, folder.path, true);
    } else {
      normalizeRemotes(config);
      document.querySelector('.status-dock').hidden = true;
    }
  }

  start().catch(error => {
    setProgress(null);
    const msg = error.message || 'rclone 引擎启动失败';
    report('status', msg, true);
    $('browse-meta').textContent = '引擎未就绪';
    $('browse-files').replaceChildren(errorState(msg, null, false));
  });
})();
