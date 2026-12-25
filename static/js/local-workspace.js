(function () {
  'use strict';
  const $ = id => document.getElementById('bs-'+id);
  const local = window.BookStarkLocal;
  const clearDecision = () => window.BookStarkConflict?.render($('conflict'));
  function showDecision() {
    const copy = selected?.issue === 'copied' && !selected.pending ? selected : null;
    const original = copy && rows.find(r => r.blog_id === copy.original_id && !r.pending);
    if (!original || dirty || write) { clearDecision(); return; }
    window.BookStarkConflict?.render($('conflict'), {copy,original,choose:async decision => {
      if (dirty || write || selected?.edit !== copy.edit) return false;
      const choice = choiceID, editor = editorID, input = revision;
      const row = await local.resolveConflict(copy,original,decision);
      if (choice === choiceID && editor === editorID && input === revision && selected?.key === copy.key &&
          !dirty && !write && document.body.dataset.notesState === 'ready') await choose(row.key, row);
      return true;
    }});
  }
  const text = $('content'), list = $('notes'), search = $('search');
  const retention = $('retention'), backup = $('backup'), message = $('storage-message');
  let changing = false, exporting = false;
  let rows = [], prepared = false, searchTimer, retrying = false;
  function filter() {
    const term = search.value.trim().toLowerCase();
    const matches = term ? rows.filter(r => (r.blog_title || '').toLowerCase().includes(term) ||
      r.blog_content.toLowerCase().includes(term)) : rows;
    const scroll = list.scrollTop;
    const fragment = document.createDocumentFragment();
    matches.forEach(row => {
      const button = document.createElement('button');
      button.dataset.id = row.key;
      button.textContent = (row.issue === 'blocked' ? '需处理 · ' : row.issue === 'copied' ? '冲突副本 · ' : row.pending ? '待同步 · ' : '') +
        (row.blog_content.trimStart().slice(0,160).split('\n')[0] || row.blog_title);
      button.setAttribute('aria-current',String(row.key === selected?.key));
      button.onclick = () => choose(row.key);
      fragment.append(button);
    });
    list.replaceChildren(fragment);
    list.scrollTop = scroll;
    if (!matches.length) list.textContent = term ? '没有匹配的本机速记' : prepared ? '还没有私人速记' : '等待首次同步';
  }
  search.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(filter, 95);
  });
  let selected, dirty = false, write, debounce, saveNotice, storageDisabled = false;
  let revision = 0, renderID = 0, choiceID = 0, editorID = 0, mode = 'loading';
  function status(state, message) {
    $('status').hidden = state === 'offline';
    $('status').dataset.state = state;
    $('status').textContent = message;
  }
  function view(name) {
    // A note-only opt-out must not lock independent local tasks or bookmarks.
    document.body.dataset.notesState = name;
    document.body.dataset.localState = name === 'disabled' ? 'ready' : name;
    $('work').hidden = name !== 'ready';
    $('disabled').hidden = name !== 'disabled';
    $('storage').hidden = name !== 'ready' && name !== 'disabled';
    $('local-lock').hidden = name !== 'locked';
    $('error').hidden = name !== 'error';
    if (name !== 'ready') clearDecision();
    if (name === 'locked') {
      $('storage').open = false;
      message.textContent = '';
    }
    if (name === 'locked' || name === 'disabled') {
      text.value = '';
      search.value = '';
      rows = [];
      clearTimeout(searchTimer);
      list.replaceChildren();
      selected = null;
      dirty = false;
      saveNotice = null;
      clearTimeout(debounce);
      revision++;
      editorID++;
    }
  }
  async function paint() {
    const id = ++renderID, editor = editorID;
    let data;
    try { data = await local.read(); }
    catch (error) { if (id === renderID) throw error; return; }
    if (id !== renderID) return;
    if (!data) { view('locked'); return; }
    const wasDisabled = storageDisabled;
    storageDisabled = data.disabled;
    retention.checked = !data.disabled;
    retention.disabled = changing;
    backup.disabled = exporting || data.disabled || data.auth || (!data.pending && !data.notes.some(n => n.issue));
    if (data.disabled) {
      // Another tab may have disabled storage during a keystroke. Never wipe an
      // unsaved textarea: keep it visible for copying without any further writes.
      if (!dirty && !write) { view('disabled'); return; }
      rows = [];
      list.replaceChildren();
      clearDecision();
      selected = null;
      editorID++;
      clearTimeout(debounce);
      saveNotice = ['error','本机速记已关闭，输入尚未保存。请复制正文或重新开启后另存。'];
      status(...saveNotice);
      return;
    }
    if (wasDisabled && dirty) saveNotice = ['pending','输入尚未保存，请点击“保存速记”另存。'];
    if (editor === editorID && !dirty && !write && selected) {
      selected = data.notes.find(n => n.key === selected.key);
      if (text.value !== (selected?.blog_content || '')) text.value = selected?.blog_content || '';
    }
    prepared = data.prepared;
    rows = data.notes;
    $('coverage').textContent = prepared ? '只显示已存到这台设备的私人速记，包括待同步内容；不含公开、已分享或加密速记。' :
      '首次同步尚未完成，仅显示已到本机的私人速记。';
    filter();
    showDecision();
    if (dirty && saveNotice) status(...saveNotice);
    else if (dirty) status('pending','正在保存到本机…');
    else if (data.auth) status('auth','本机已保存 · 重新登录原账号后同步');
    else if (data.notes.some(n => n.issue === 'blocked')) status('conflict','部分更改需处理，原文已保留在本机');
    else if (data.pending) status('pending','本机已保存 · '+data.pending+' 条待同步');
    else if (data.notes.some(n => n.issue === 'copied')) status('conflict','版本冲突，已另存一份并同步');
    else if (retrying || navigator.onLine === false) {
      status('offline','');
      window.BookStarkOfflineStatus?.cached?.();
    }
    else if (!data.prepared || mode === 'syncing') status('syncing','正在同步…');
    else status('synced','已同步');
    $('login').hidden = !data.auth;
    $('sync').disabled = mode === 'syncing' || data.auth;
    $('sync').textContent = mode === 'syncing' ? '正在同步…' : '立即同步';
    view('ready');
  }
  async function choose(key, resolved) {
    const choice = ++choiceID, editor = editorID, input = revision;
    if (dirty || write) {
      try { await save(); } catch (_) { return; }
    }
    // A delayed choice must not replace a newer selection or continued typing.
    if (choice !== choiceID || editor !== editorID || input !== revision || dirty || write ||
        storageDisabled || document.body.dataset.notesState !== 'ready') return;
    const row = key === null ? null : resolved || (selected?.key === key ? selected : rows.find(n => n.key === key));
    if (key !== null && !row) return; // A sync may have removed this result while we saved.
    if (key === null) search.value = '';
    clearDecision();
    editorID++;
    selected = row;
    text.value = row?.blog_content || '';
    filter();
    text.focus();
    paint().catch(failure);
  }
  function failure() {
    // A failed list refresh must not hide a draft or mask a useful write error.
    if (document.body.dataset.notesState === 'ready') {
      if (!dirty && !write) status('error','暂时无法刷新本机速记，请稍后重试。');
      return;
    }
    view('error');
  }
  function save() {
    clearTimeout(debounce);
    if (write) return write;
    if (!dirty || storageDisabled || document.body.dataset.notesState !== 'ready') return Promise.resolve();
    const editor = editorID;
    const current = () => editor === editorID && !storageDisabled && document.body.dataset.notesState === 'ready';
    saveNotice = null;
    status('pending','正在保存到本机…');
    // One writer owns the current draft. Later input uses the committed row,
    // including its new key for a first save, rather than starting another write.
    write = Promise.resolve().then(async () => {
      try {
        while (current() && dirty) {
          const localRevision = revision, value = text.value, base = selected;
          if (!value.trim()) throw Error('empty');
          const row = await local.save(value, base);
          if (!current()) return;
          selected = row;
          dirty = localRevision !== revision;
        }
        if (current()) {
          status('pending','本机已保存');
          window.BookStarkOfflineStatus?.saved?.('notes', retrying);
        }
      } catch (error) {
        if (!current()) throw error;
        clearTimeout(debounce);
        if (error.message === 'note-changed') {
          selected = null;
          filter();
          saveNotice = ['conflict','另一处已改动，原文仍在输入框。再次保存将另存为新笔记'];
        } else if (error.message === 'empty') saveNotice = ['error','请先填写正文，清空内容不会删除原笔记'];
        else if (error.message === 'too-large') saveNotice = ['error','正文超出 500 KB，请分成多条保存'];
        else saveNotice = ['error','本机保存失败，请复制内容并检查空间'];
        status(...saveNotice);
        throw error;
      }
    }).finally(() => {
      write = null;
      // Opening the next note waits only for storage, not for a list refresh.
      if (current() && !dirty) paint().catch(failure);
    });
    return write;
  }
  retention.onchange = async () => {
    const enabled = retention.checked;
    changing = retention.disabled = true;
    try {
      if (!enabled && (dirty || write)) throw Error('pending-changes');
      await local.setRetention(enabled);
      message.textContent = enabled ? '已开启，联网后自动准备本机速记。' : '已关闭并移除本账号已同步的本机速记。';
    } catch (error) {
      message.textContent = error.message === 'pending-changes' ?
        '还有未保存、待同步或冲突速记，暂不能关闭。可先备份，完成同步并处理冲突后再关闭。' : '设置未更改，请检查本机存储和账号状态。';
    } finally { changing = false; paint().catch(failure); }
  };
  backup.onclick = async () => {
    if (exporting || dirty || write) { message.textContent = '请先将输入内容保存到本机。'; return; }
    exporting = backup.disabled = true;
    try {
      const data = await local.exportPending();
      if (document.body.dataset.notesState !== 'ready') return;
      if (!data.notes.length) { message.textContent = '没有待备份的速记。'; return; }
      const blob = new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'});
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = 'BookStark-本机速记-'+new Date().toISOString().slice(0,10)+'.json';
      document.body.append(link);
      try { link.click(); } finally { link.remove(); setTimeout(() => URL.revokeObjectURL(link.href),30000); }
      message.textContent = '已请求下载 '+data.notes.length+' 条速记，请检查下载结果。清除浏览器数据会丢失尚未同步或备份的内容。';
    } catch (_) { message.textContent = '无法导出，请确认已登录原账号且本机存储可用。'; }
    finally { exporting = false; paint().catch(failure); }
  };
  text.addEventListener('input', () => {
    clearDecision();
    revision++;
    dirty = true;
    if (storageDisabled) { if (saveNotice) status(...saveNotice); return; }
    saveNotice = null;
    status('pending','正在保存到本机…');
    clearTimeout(debounce);
    debounce = setTimeout(() => save().catch(() => {}), 350);
  });
  $('save').onclick = () => save().catch(() => {});
  $('new').onclick = () => choose(null);
  $('sync').onclick = () => local.sync().catch(() => {});
  window.addEventListener('bs:local-change', e => {
    mode = e.detail.state;
    if (mode === 'retry') retrying = true;
    if (mode === 'synced' || mode === 'locked') retrying = false;
    if (mode === 'locked') { ++renderID; view('locked'); return; }
    paint().catch(failure);
  });
  window.addEventListener('offline', () => { mode = 'retry'; paint().catch(failure); });
  window.addEventListener('beforeunload', e => {
    if (dirty || write) { e.preventDefault(); e.returnValue = true; }
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && dirty) save().catch(() => {});
    else if (!document.hidden) paint().catch(failure);
  });
  if (local) local.ready.then(paint).catch(failure);
  else failure();
})();
