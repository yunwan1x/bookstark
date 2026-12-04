(() => {
  'use strict';
  const section = document.getElementById('cloud-drive');
  const $ = id => document.getElementById('cloud-' + id);
  const endpoint = '/api/admin/cloud-drive';
  const providers = {
    onedrive: {name:'OneDrive', icon:'fa-solid fa-cloud', label:'Client ID', portal:'https://entra.microsoft.com/'},
    'onedrive-china': {name:'OneDrive 世纪互联', icon:'fa-solid fa-cloud', label:'Client ID', portal:'https://portal.azure.cn/'},
    gdrive: {name:'Google Drive', icon:'fa-solid fa-folder', label:'Client ID', portal:'https://console.cloud.google.com/auth/overview'},
    '115': {name:'115 网盘', icon:'fa-solid fa-hard-drive', label:'应用 ID', portal:'https://open.115.com/', qr:true},
    aliyun: {name:'阿里云盘', icon:'fa-solid fa-cloud', label:'应用 ID', portal:'https://www.alipan.com/developer', qr:true},
    baidu: {name:'百度网盘', icon:'fa-solid fa-paw', label:'App Key', portal:'https://pan.baidu.com/union/console/applist'},
  };
  const regionIDs = {one:'onedrive', 'one-cn':'onedrive-china'};
  const errors = {
    invalid_credentials_or_callback:'请核对应用 ID、密钥、租户和 HTTPS 回调地址。',
    test_required:'请先完成连接测试。',
    method_unavailable:'当前配置未启用这种授权方式。',
    configuration_changed:'配置已变化，请重新测试。',
    session_not_found:'授权请求已失效，请重试。',
    cloud_request_failed:'网盘暂时无法连接，请核对配置后重试。',
    auth_failed:'授权失败，请核对应用凭据和网盘平台登记的回调地址。',
    directory_failed:'授权通过，但根目录读取失败。请检查应用的文件读取权限。',
    cancelled:'授权已取消。',
    expired:'授权请求已过期，请重新发起测试。',
  };
  let records = {};
  let active = '115';
  let oneRegion = 'onedrive';
  let session = null;
  let pending = false;
  let loading = false;
  let toastTimer;
  const dialog = $('actionDialog');
  const guides = section.querySelectorAll('[data-cloud-guide]');

  async function request(body) {
    const options = {cache:'no-store'};
    if (body) {
      options.method = 'POST';
      options.headers = {'Content-Type':'application/json'};
      options.body = JSON.stringify(body);
    }
    const response = await fetchWithCurrentCSRF(endpoint, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw Error(errors[data.error] || '网盘授权请求失败，请重试。');
    return data;
  }

  function text(el, value, tone = '') {
    const badge = {ok:'badge-green', pending:'badge-amber', error:'badge-red'};
    el.className = 'badge ' + (badge[tone] || 'badge-gray');
    el.textContent = value;
  }

  function state(record) {
    if (!record?.configured) return ['未配置'];
    if (['directory_failed','auth_failed'].includes(record.test) || record.qr && ['directory_failed','auth_failed'].includes(record.qr_test)) return ['需检查','error'];
    if (record.enabled && !record.changed) return ['已启用','ok'];
    if (ready(record)) return [record.enabled ? '待生效' : '可启用','ok'];
    return ['待测试','pending'];
  }

  function ready(record) {
    return record?.test === 'passed' && (!record.qr || record.qr_test === 'passed');
  }

  function drawProviders() {
    const ids = [oneRegion,'gdrive','115','aliyun','baidu'];
    const list = $('providerList');
    const restoreFocus = list.contains(document.activeElement);
    list.replaceChildren(...ids.map(id => {
      const p = providers[id];
      const button = document.createElement('button');
      button.type = 'button'; button.className = 'cloud-provider';
      button.setAttribute('aria-pressed', String(id === active));
      const icon = document.createElement('i');
      icon.className = p.icon + ' fa-fw';
      icon.setAttribute('aria-hidden','true');
      const label = document.createElement('strong');
      label.textContent = id === oneRegion ? 'OneDrive' : p.name;
      const badge = document.createElement('span');
      text(badge,...state(records[id]));
      button.append(icon,label,badge);
      button.onclick = () => selectProvider(id);
      return button;
    }));
    if (restoreFocus) list.querySelector('[aria-pressed="true"]').focus({preventScroll:true});
    const select = $('providerSelect');
    select.replaceChildren(...ids.map(id => new Option(providers[id].name, id)));
    select.value = active;
  }

  function dirty() {
    const record = records[active];
    return !!record && ($('appID').value.trim() !== (record.app_id || '') ||
      $('tenant').value.trim() !== (record.tenant || '') || $('credential').value !== '' ||
      $('allowQR').checked !== Boolean(record.qr));
  }

  function drawActions() {
    const record = records[active];
    const modified = dirty();
    $('save').disabled = pending || !modified;
    $('test').disabled = pending || !record?.configured || modified;
    $('enable').disabled = pending || !record?.configured || modified || (!record.enabled || record.changed) && !ready(record);
    $('enable').textContent = record?.enabled ? record.changed ? '更新生效配置' : '暂停向用户开放' : '向用户启用';
    $('formStatus').textContent = modified ? '配置有更改，保存后可以测试。' : '';
  }

  function render() {
    const provider = providers[active], record = records[active];
    drawProviders();
    $('providerTitle').textContent = provider.name;
    text($('providerState'),...state(record));
    $('portal').href = provider.portal;
    for (const guide of guides) guide.hidden = guide.dataset.cloudGuide !== active;
    $('fields').disabled = !record;
    $('regionRow').hidden = active !== oneRegion;
    $('tenantRow').hidden = active !== oneRegion;
    $('region').value = oneRegion === 'onedrive-china' ? 'one-cn' : 'one';
    $('qrRow').hidden = !provider.qr;
    $('callback').value = record?.callback || '';
    $('appIDLabel').textContent = provider.label;
    $('appID').value = record?.app_id || '';
    $('tenant').value = record?.tenant || '';
    $('allowQR').checked = Boolean(record?.qr);
    $('credential').value = '';
    $('credential').readOnly = Boolean(record?.configured);
    $('credential').placeholder = record?.configured ? '已保存' : '输入应用密钥';
    $('replaceSecret').hidden = !record?.configured;
    $('replaceSecret').textContent = '更换密钥';
    $('liveNotice').hidden = !record?.enabled || !record.changed;
    $('liveNotice').textContent = '用户仍使用当前配置。测试通过后，可以更新生效配置。';
    const test = record?.test;
    text($('authStatus'),test === 'auth_failed' ? '未通过' : test === 'passed' || test === 'directory_failed' ? '已通过' : '待测试',test === 'auth_failed' ? 'error' : test ? 'ok' : 'pending');
    text($('folderStatus'),test === 'passed' ? '已通过' : test === 'directory_failed' ? '未通过' : '待测试',test === 'passed' ? 'ok' : test === 'directory_failed' ? 'error' : 'pending');
    $('qrTestRow').hidden = !record?.qr;
    const qrTest = record?.qr_test;
    const qrFailed = ['directory_failed','auth_failed'].includes(qrTest);
    text($('qrStatus'),qrTest === 'passed' ? '已通过' : qrFailed ? '未通过' : '待测试',qrTest === 'passed' ? 'ok' : qrFailed ? 'error' : 'pending');
    $('testDetail').textContent = errors[test] || (qrFailed ? errors[qrTest] : ready(record) ? '已验证授权和目录读取。' : '');
    drawActions();
  }

  function selectProvider(id) {
    if (id === active || pending) return;
    if (dirty() && !window.confirm('放弃当前未保存的配置？')) return;
    active = id;
    if (id.startsWith('onedrive')) oneRegion = id;
    render();
  }

  function feedback(message, failed = false) {
    const notice = $('toast');
    notice.classList.toggle('error-note',failed);
    notice.textContent = message;
    notice.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { notice.hidden = true; },3500);
  }

  async function mutate(body) {
    pending = true;
    drawActions();
    try {
      const data = await request({provider:active,...body});
      records[active] = data;
      render();
    } catch (error) {
      feedback(error.message,true);
    } finally {
      pending = false;
      drawActions();
    }
  }

  function prepareDialog(title,message) {
    $('dialogTitle').textContent = title;
    $('dialogText').textContent = message;
    $('dialogHint').hidden = true;
    $('testQR').hidden = true;
    $('testQR').removeAttribute('src');
    if (!dialog.open) dialog.showModal();
  }

  async function start(method) {
    const popup = method === 'browser' ? window.open('about:blank','_blank') : null;
    if (popup) popup.opener = null;
    const test = {handle:null};
    session = test;
    $('confirm').disabled = $('testAgain').disabled = true;
    $('dialogText').textContent = '正在发起授权…';
    try {
      const data = await request({action:'start',provider:active,method});
      if (session !== test) {
        popup?.close();
        await request({action:'cancel',session:data.session}).catch(() => {});
        return;
      }
      test.handle = data.session;
      if (data.authorize_url) {
        if (popup && !popup.closed) popup.location.replace(data.authorize_url);
        else {
          const link = document.createElement('a');
          link.href = data.authorize_url; link.target = '_blank'; link.rel = 'noopener noreferrer';
          link.textContent = '打开网盘授权页';
          $('dialogHint').replaceChildren(link);
          $('dialogHint').hidden = false;
        }
      } else if (data.qr_image) {
        $('testQR').src = data.qr_image;
        $('testQR').hidden = false;
      }
      $('dialogText').textContent = method === 'qr' ? '请使用网盘 App 扫码并确认。' : '请在浏览器中用测试账号授权。';
      while (session === test) {
        await new Promise(resolve => setTimeout(resolve,1500));
        if (session !== test) break;
        const result = await request({action:'status',session:test.handle});
        if (session !== test) break;
        if (result.status === 'waiting' || result.status === 'scanned') {
          if (result.status === 'scanned') $('dialogText').textContent = '已扫码，等待手机确认。';
          continue;
        }
        session = null;
        const updated = await request();
        records = Object.fromEntries(updated.providers.map(item => [item.id,item]));
        dialog.close();
        render();
        feedback(result.status === 'passed' ? '连接测试通过' : errors[result.status] || '连接测试未通过',result.status !== 'passed');
        return;
      }
    } catch (error) {
      if (session !== test) return;
      session = null;
      popup?.close();
      $('dialogText').textContent = error.message;
    } finally {
      $('confirm').disabled = $('testAgain').disabled = false;
    }
  }

  $('configuration').onsubmit = event => {
    event.preventDefault();
    if ($('save').disabled) return;
    mutate({action:'save',app_id:$('appID').value.trim(),secret:$('credential').value,tenant:$('tenant').value.trim(),qr:$('allowQR').checked});
  };
  $('copy').onclick = async () => {
    const input = $('callback');
    try { await navigator.clipboard.writeText(input.value); feedback('已复制回调地址'); }
    catch (_) { input.focus(); input.select(); feedback('已选中回调地址，可以手动复制'); }
  };
  $('replaceSecret').onclick = () => {
    const input = $('credential');
    input.readOnly = !input.readOnly;
    input.value = '';
    input.placeholder = input.readOnly ? '已保存' : '输入新的应用密钥';
    $('replaceSecret').textContent = input.readOnly ? '更换密钥' : '保留原密钥';
    if (!input.readOnly) input.focus();
    drawActions();
  };
  $('appID').oninput = $('tenant').oninput = $('credential').oninput = $('allowQR').onchange = drawActions;
  $('region').onchange = event => {
    const id = regionIDs[event.target.value];
    event.target.value = oneRegion === 'onedrive-china' ? 'one-cn' : 'one';
    selectProvider(id);
  };
  $('providerSelect').onchange = event => {
    const id = event.target.value;
    event.target.value = active;
    selectProvider(id);
  };
  $('test').onclick = () => {
    prepareDialog('测试 ' + providers[active].name + ' 授权','使用测试账号完成授权和根目录验证。');
    $('confirm').textContent = '打开浏览器授权';
    $('confirm').onclick = () => start('browser');
    $('testAgain').hidden = !records[active].qr;
    $('testAgain').onclick = () => start('qr');
  };
  $('enable').onclick = () => {
    const record = records[active];
    const disable = record.enabled && !record.changed;
    prepareDialog(disable ? '暂停新授权' : '启用网盘授权',disable ? '已连接的存储保持可用，用户暂时不能新建连接。' : '启用后，用户可以从云盘聚合发起授权。');
    $('confirm').textContent = disable ? '确认暂停' : '确认启用';
    $('testAgain').hidden = true;
    $('confirm').onclick = () => {
      dialog.close();
      mutate({action:disable?'disable':'enable'});
    };
  };
  $('cancel').onclick = () => dialog.close();
  dialog.addEventListener('close',() => {
    const test = session;
    session = null;
    if (test?.handle) request({action:'cancel',session:test.handle}).catch(() => {});
  });
  async function loadSettings() {
    if (!section.open || loading || Object.keys(records).length) return;
    loading = true;
    try {
      const data = await request();
      records = Object.fromEntries(data.providers.map(item => [item.id,item]));
      render();
    } catch (error) {
      feedback(error.message,true);
    } finally {
      loading = false;
    }
  }
  render();
  section.addEventListener('toggle', loadSettings);
  loadSettings();
})();
