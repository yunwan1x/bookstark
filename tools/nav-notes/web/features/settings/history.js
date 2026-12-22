import { $ } from '../../ui/dom.js';
import { availableSnapshots, saveWorkspaceSnapshot } from '../../platform/snapshots.js';
import { data, viewPrefs } from '../../app/store.js';

let generation = 0;
let timer, pending = false, writing = false;
const period = 30 * 60 * 1000;
const lastKey = 'bookstark_nav_notes_last_auto';
const pendingKey = 'bookstark_nav_notes_pending_auto';
let lastError = '';

export function resumeSnapshots() {
  try {
    if (localStorage.getItem(pendingKey)) scheduleSnapshot();
  } catch {}
}

export function scheduleSnapshot() {
  if (!viewPrefs.autoSnapshot || !window.BookStark?.files) return;
  if (!pending) {
    try { localStorage.setItem(pendingKey, '1'); } catch {}
  }
  pending = true;
  if (writing || timer) return;
  let last = 0;
  try { last = Number(localStorage.getItem(lastKey)) || 0; } catch {}
  timer = setTimeout(async () => {
    timer = null;
    if (!pending || !viewPrefs.autoSnapshot || !window.BookStark?.files) return;
    pending = false;
    writing = true;
    try {
      const saved = await saveWorkspaceSnapshot(data, true);
      lastError = saved?.cleanupPending ? '自动快照已保存，旧文件将在下次安全整理' : '';
      try {
        localStorage.setItem(lastKey, String(Date.now()));
        if (!pending) localStorage.removeItem(pendingKey);
      } catch {}
      $('snapshotHint').textContent = lastError || '自动快照已写入工作区';
      if (!$('settingsMenu').hidden && !$('backup').hidden) refreshSnapshots();
    } catch {
      lastError = '自动快照失败，请检查工作区空间或导出 ZIP';
      $('snapshotHint').textContent = lastError;
      pending = true;
      timer = setTimeout(() => { timer = null; scheduleSnapshot(); }, period);
    } finally {
      writing = false;
      if (pending) scheduleSnapshot();
    }
  }, Math.max(5000, Math.min(period, last + period - Date.now())));
}

export async function refreshSnapshots() {
  const request = ++generation;
  const connected = !!window.BookStark?.files;
  $('workspaceStatus').textContent = connected ? '已连接工作区 · 使用数据由宿主同步' : '本地模式 · 可用 ZIP 备份';
  $('workspaceStatus').classList.toggle('connected', connected);
  $('saveSnapshotBtn').disabled = !connected;
  $('autoSnapshot').disabled = !connected;
  $('autoSnapshot').checked = viewPrefs.autoSnapshot;
  const host = $('snapshotRows');
  host.replaceChildren();
  const hint = $('snapshotHint');
  hint.textContent = connected ? '正在读取工作区快照…' : '连接工作区后可保存和恢复快照';
  if (!connected) return;
  const versions = await availableSnapshots();
  if (request !== generation) return;
  hint.textContent = lastError || (versions.partial ? '自动快照历史暂不可读，请稍后重试' : versions.length ? '' : '暂无可用快照');
  for (const { slot, time, counts } of versions) {
    const row = document.createElement('div');
    const id = slot === 0 ? 'loadSnapshotBtn' : slot === 1 ? 'loadPreviousBtn' : 'loadAuto' + slot;
    const stamp = new Date(time);
    const when = Number.isFinite(stamp.getTime()) ? stamp.toLocaleString('zh-CN', {
      month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }) : '历史版本';
    row.innerHTML = `<i class="fa-solid fa-file-lines"></i><time>${slot < 2 ? '手动' : '自动'} · ${when}
      <small>${counts.links} 个网址 · ${counts.notes} 条速记</small></time>
      <button id="${id}" data-slot="${slot}">预览</button>`;
    host.append(row);
  }
}
