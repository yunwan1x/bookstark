import { refreshTrash } from './trash.js';
import { $, showToast } from '../../ui/dom.js';
import { data, state } from '../../app/store.js';
import { settled, refreshSynced } from '../../platform/records.js';
import { renderAll } from '../../app/layout.js';

export function bindSync() {
  if (!window.BookStark?.syncNotes) return;
  const panel = $('crossSite'),
    summary = $('syncSummary'),
    primary = $('syncNotesBtn');
  const hint = summary.textContent;
  let status = {},
    running = false,
    timer,
    queued = false,
    failed = false,
    error = '',
    refresh = false;
  panel.hidden = false;
  const idle = () =>
    !document.querySelector('#editNoteForm[data-inline],dialog[open]:not(#settingsMenu),.cm-focused') &&
    !state.selecting;
  function render() {
    const bound = !!status.origin;
    primary.textContent = bound ? '立即同步' : '绑定远端';
    $('peerName').hidden = !bound;
    $('peerName').textContent = status.origin || '';
    $('syncModeRow').hidden = $('unbindSite').hidden = !bound;
    $('syncMode').value = status.mode || 'manual';
    $('syncHint').hidden = !['15', '60'].includes(status.mode);
    $('issueToken').textContent = status.granted ? '重新生成令牌' : '生成本站令牌';
    $('revokeToken').hidden = !status.granted;
    $('syncConflicts').hidden = !status.conflicts;
    $('syncConflicts').textContent = '冲突中心 · ' + status.conflicts + ' 条待处理';
    summary.toggleAttribute('data-error', !!error);
    const info = [
      status.last ? '上次同步 ' + new Date(status.last).toLocaleString('zh-CN') : '尚未同步',
      '本地待同步 ' + (status.pending || 0) + ' 条',
    ];
    if (status.last)
      info.push(
        '发送 ' + status.sent + ' 条，接收 ' + status.received + ' 条，去重 ' + status.duplicates + ' 条',
      );
    summary.textContent = (error ? error + ' · ' : '') + (bound ? info.join(' · ') : hint);
  }
  function schedule() {
    clearInterval(timer);
    if (status.origin && ['15', '60'].includes(status.mode))
      timer = setInterval(auto, Number(status.mode) * 60000);
  }
  function auto() {
    if (document.hidden || !navigator.onLine || !idle() || running) {
      queued = true;
      return;
    }
    queued = false;
    run('auto');
  }
  async function run(action) {
    if (running) return;
    const syncing = ['auto', 'sync', 'resolve'].includes(action);
    if (syncing && !idle()) return showToast('请先收起编辑器再同步');
    running = true;
    const controls = panel.querySelectorAll('button,select');
    controls.forEach((el) => (el.disabled = true));
    if (syncing) summary.textContent = '正在对比两端速记…';
    try {
      await settled();
      const next = await window.BookStark.syncNotes(action, $('syncMode').value);
      if (!next || typeof next !== 'object') throw Error('请先升级 BookStark 宿主');
      status = next;
      if (action !== 'status') error = '';
      if (status.completed) {
        failed = false;
        refresh ||= status.received > 0;
        if (status.conflicts) showToast('有 ' + status.conflicts + ' 条冲突，请到数据与备份处理');
        else if (action !== 'auto') showToast('同步完成，合并重复速记 ' + status.duplicates + ' 条');
      }
      if (refresh && idle() && (await refreshSynced(data, idle))) {
        refresh = false;
        renderAll();
        refreshTrash();
      }
      if (['mode', 'init', 'bind', 'unbind'].includes(action)) {
        queued = false;
        if (action === 'unbind' || action === 'bind') failed = false;
        schedule();
      }
    } catch (e) {
      error = e.message || '同步失败';
      if (syncing && !/令牌无效|已撤销/.test(error)) failed = true;
      if (syncing && action !== 'auto') showToast(error);
    } finally {
      controls.forEach((el) => (el.disabled = false));
      running = false;
      render();
    }
  }
  primary.onclick = () => run(status.origin ? 'sync' : 'bind');
  $('syncConflicts').onclick = () => run('resolve');
  $('issueToken').onclick = () => run('issue');
  $('revokeToken').onclick = () => run('revoke');
  $('unbindSite').onclick = () => run('unbind');
  $('syncMode').onchange = () => run('mode');
  document.addEventListener('sync-status', () => run('status'));
  setInterval(() => {
    if (document.hidden || running || !idle() || !navigator.onLine) return;
    if (queued) auto();
    else if (refresh) run('status');
  }, 5000);
  async function init() {
    await run('init');
    if (status.mode === 'open') auto();
  }
  function catchUp() {
    if (!status.origin || status.mode === 'manual') return;
    if (queued || failed || (status.pending || 0) > 0) auto();
  }
  window.addEventListener('online', () => {
    if (!status.origin) {
      if (!running) init();
      return;
    }
    catchUp();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && navigator.onLine) catchUp();
  });
  init();
}
