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

  const savedConfig = 'rclone_conf_v2';
  const oauthProviders = new Set(['drive', 'onedrive']);
  const state = {
    ready: false,
    remotes: [],
    view: 'browse',
    active: '',
    path: '',
    results: [],
    left: { remote: '', path: '', items: [], chosen: new Set() },
    right: { remote: '', path: '', items: [], chosen: new Set() },
    jobs: [],
    jobsOpen: false
  };

  let busy = false;
  let cancelled = false;
  let importPlan;
  let folderTarget;
  let uploadTarget;
  let manageTarget;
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

  function report(id, message, error = false) {
    const node = $(id);
    if (!node) return;
    node.textContent = message;
    node.dataset.error = String(error);
    if (id === 'status') {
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

  async function work(callback, status = 'status', canCancel = true) {
    if (busy || !state.ready) return false;
    busy = true;
    cancelled = false;
    $('cancel').hidden = !canCancel || status !== 'status';
    document.body.setAttribute('aria-busy', 'true');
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
    if (!options.remote) return;
    await work(async () => {
      report(status, `正在读取 ${options.remote}…`);
      setProgress({});
      const items = await call('list', { name: options.remote, path: options.path });
      options.set(items);
      await persist();
      report(status, `${options.remote} · ${items.length} 项`);
    }, status);
  }

  function available() { return state.remotes.filter(remote => remote.supported); }

  function remoteSelect(node, selected, prompt) {
    node.replaceChildren(
      element('option', prompt, { value: '' }),
      ...available().map(({ name }) => element('option', name, { value: name }))
    );
    node.value = available().some(remote => remote.name === selected) ? selected : '';
  }

  function reloadBrowse() {
    if (!state.active) return search(false);
    return task({
      remote: state.active,
      path: state.path,
      set(items) {
        state.results = items;
        renderBrowse();
      }
    });
  }

  function reloadPane(side) {
    const pane = state[side];
    return task({
      remote: pane.remote,
      path: pane.path,
      set(items) {
        pane.items = items;
        pane.chosen.clear();
        renderPane(side);
      }
    });
  }

  function selectRemote(name, path = '') {
    if (busy) return;
    state.active = name;
    state.path = path;
    state.results = [];
    $('query').value = '';
    setView('browse');
    $('search-drive').value = name;
    reloadBrowse();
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

  function fileTable(items, onOpen, options = {}) {
    const { selection = null, global = false, compact = false } = options;
    if (!items.length) return emptyState(compact);

    const sorted = [...items].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name, 'zh-CN'));
    const selectableFiles = selection ? sorted.filter(item => !item.dir) : [];

    const wrapper = element('table', undefined, { class: 'files-table' });
    const head = element('tr');

    if (selection) {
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
    if (!compact) head.append(element('th', '', { scope: 'col', class: 'col-action', 'aria-label': '操作' }));

    wrapper.createTHead().append(head);
    const body = wrapper.createTBody();

    for (const item of sorted) {
      const row = body.insertRow();
      if (selection && selection.has(item.path)) row.classList.add('is-checked');

      if (selection) {
        const cell = row.insertCell();
        cell.className = 'col-check';
        if (!item.dir) {
          const control = element('input', undefined, { type: 'checkbox', 'aria-label': `选择 ${item.name}` });
          control.checked = selection.has(item.path);
          control.addEventListener('change', () => {
            if (control.checked) selection.add(item.path);
            else selection.delete(item.path);
            row.classList.toggle('is-checked', control.checked);
            renderControls();
          });
          cell.append(control);
        }
      }

      const nameBtn = button(undefined, () => onOpen(item), { class: 'file-open', title: item.name });
      nameBtn.append(Icons.file(item.name, item.dir, 'icon-file'), element('span', item.name, { class: 'file-label' }));
      row.insertCell().append(nameBtn);

      if (global) {
        row.insertCell().append(sourcePill(item.remote));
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
        if (!item.dir) {
          const dl = button(undefined, () => downloadFile(item), {
            class: 'row-download',
            title: `下载 ${item.name}`,
            'aria-label': `下载 ${item.name}`
          });
          dl.append(Icons.ui('download'));
          actionCell.append(dl);
        }
      }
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
    const rootBtn = button('根目录', () => selectRemote(remoteName, ''), {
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
    $('browse-title').textContent = state.active || '全部文件';
    $('browse-back').hidden = !state.active;

    const meta = $('browse-meta');
    if (state.active) {
      meta.textContent = `${providerLabel(activeInfo?.type)} · ${state.results.length} 项`;
    } else {
      const count = available().length;
      meta.textContent = count ? `共 ${count} 个网盘 · ${state.results.length} 项` : '接入网盘后可跨盘搜索与统一管理';
    }
    renderCrumbs(state.active, state.path);

    $('browse-files').replaceChildren(fileTable(state.results, item => {
      if (item.dir) selectRemote(item.remote, item.path);
      else downloadFile(item);
    }, { global: !state.active }));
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
      ['arrowLeft', '上级', () => { pane.path = parent(pane.path); reloadPane(side); }],
      ['upload', '上传文件', () => selectUpload(pane, false)],
      ['folderUp', '上传目录', () => selectUpload(pane, true)],
      ['folderPlus', '新建', () => openFolder(pane)],
      ['refresh', '刷新', () => reloadPane(side)]
    ]) {
      const ctrl = button(undefined, () => { if (!busy) action(); }, { class: 'pane-btn', 'data-pane-action': '' });
      ctrl.append(Icons.ui(iconName), element('span', label));
      ctrl.disabled = !pane.remote;
      actions.append(ctrl);
    }
    header.append(actions);

    const body = element('div', undefined, { class: 'pane-body' });
    body.append(fileTable(pane.items, item => {
      if (busy) return;
      if (!item.dir) { downloadFile(item); return; }
      pane.path = item.path;
      reloadPane(side);
    }, { selection: side === 'left' ? pane.chosen : null, compact: true }));

    container.replaceChildren(header, body);
    renderControls();
  }

  function renderRemotes() {
    const previous = $('search-drive').value;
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
      drives.append(element('div', '尚未接入网盘，点击右上角「接入网盘」开始。', { class: 'drive-empty' }));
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

    const chosenCount = state.left.chosen.size;
    $('copy').disabled = blocked || !state.right.remote || !chosenCount;
    const countPill = $('copy-count');
    countPill.hidden = !chosenCount;
    countPill.textContent = `已选 ${chosenCount} 项`;

    $('connect-submit').disabled = blocked;
    $('oauth-generate').disabled = blocked;
    $('oauth-verify').disabled = blocked;
    $('qr-generate').disabled = blocked;
    $('jobs-toggle').textContent = `传输记录 (${state.jobs.length})`;
  }

  function setView(name) {
    state.view = name;
    $('browse').hidden = name !== 'browse';
    $('transfer').hidden = name !== 'transfer';
    for (const view of ['browse', 'transfer']) $(`${view}-tab`).setAttribute('aria-pressed', String(view === name));
    if (name === 'browse') {
      renderBrowse();
    } else {
      renderPane('left');
      renderPane('right');
    }
    renderRemotes();
  }

  function normalizeRemotes(result) {
    state.remotes = result;
    const supported = available().map(remote => remote.name);
    if (!supported.includes(state.active)) {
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
    const scope = $('search-drive').value;
    const query = recursive ? $('query').value.trim() : '';
    if (!available().length) { renderBrowse(); return; }
    await work(async () => {
      report('status', query ? `正在搜索「${query}」…` : '正在读取全部网盘…');
      setProgress({});
      const { items, limited, failed } = await call('search', { name: scope, query });
      state.active = '';
      state.path = '';
      state.results = items || [];
      renderBrowse();
      renderRemotes();
      await persist();
      const errors = failed?.length ? ` · 无法读取 ${failed.join('、')}` : '';
      report('status', `已找到 ${state.results.length} 项${limited ? '（达到单次上限）' : ''}${errors}`, !!errors);
    });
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

  function activeTarget() { return { remote: state.active, path: state.path }; }
  function paneTarget(pane) { return { remote: pane.remote, path: pane.path }; }
  function sameTarget(pane, target) { return pane.remote === target.remote && pane.path === target.path; }

  async function reloadTarget(target) {
    if (state.view === 'browse' && sameTarget(activeTarget(), target)) await reloadBrowse();
    if (state.view === 'transfer') {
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
    $('jobs-toggle').textContent = `传输记录 (${state.jobs.length})`;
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

  async function copySelected() {
    const src = paneTarget(state.left);
    const dest = paneTarget(state.right);
    const paths = [...state.left.chosen];
    let count = 0;
    const route = `${src.remote} → ${dest.remote}`;
    await work(async () => {
      for (const path of paths) {
        if (cancelled) break;
        const pct = Math.round((count / paths.length) * 100);
        report('status', `正在复制 ${base(path)} (${count + 1}/${paths.length})`);
        setProgress({ percent: Math.max(8, pct), route });
        try {
          await call('copy', { name: src.remote, path, target: dest.remote, targetPath: join(dest.path, base(path)) });
        } catch (error) {
          updateJobs(`复制中断 · ${base(path)} (${count}/${paths.length})`);
          throw error;
        }
        state.left.chosen.delete(path);
        count++;
        setProgress({ percent: Math.round((count / paths.length) * 100), route });
      }
      await persist();
      updateJobs(`${route} · ${count}/${paths.length} 项`);
      report('status', cancelled ? '复制已取消' : `已复制 ${count} 项到 ${dest.remote}`);
    });
    if (count) {
      const previous = $('status').textContent;
      const error = $('status').dataset.error === 'true';
      await reloadTarget(dest);
      if (error) report('status', previous, true);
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
    return oauthProviders.has(type) || ((type === 'alipan' || type === 'baidupan') && mode === 'oauth');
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
    }, 'folder-status', false)) await reloadTarget(target);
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
  $('transfer-tab').addEventListener('click', () => { if (!busy) setView('transfer'); });
  $('browse-back').addEventListener('click', () => {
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
    report('status', '正在加载云盘引擎…');
    setProgress({});

    const [roots, defaults] = await Promise.all([asset('roots.pem'), asset('oauth-defaults.json')]);
    window.cloudDriveRootCAs = await roots.text();
    window.cloudDriveOAuthDefaults = await defaults.text();

    await instantiateWasm();

    const raw = (await window.BookStark.secrets.get(savedConfig)) || '';
    lastSaved = raw;
    const config = await call('load', { raw });
    state.ready = true;
    setProgress(null);
    normalizeRemotes(config);
    report('status', config.length ? '请选择网盘，或直接搜索全盘文件' : '尚未接入网盘，点击右上角接入或导入 rclone.conf');
  }

  start().catch(error => {
    setProgress(null);
    report('status', error.message || 'rclone 引擎启动失败', true);
  });
})();
