import { $ } from '../../ui/dom.js';
import { readSnapshot } from '../../platform/snapshots.js';

let generation = 0;
export async function refreshSnapshots() {
  const request = ++generation;
  const connected = !!window.BookStark?.files;
  $('workspaceStatus').textContent = connected ? '已连接工作区' : '本地模式 · 可用 JSON 备份';
  $('workspaceStatus').classList.toggle('connected', connected);
  if (!connected) $('saveSnapshotBtn').disabled = true;
  const rows = [...$('snapshotRows').children];
  for (const row of rows) row.hidden = true;
  const hint = $('snapshotHint');
  hint.textContent = connected ? '正在读取工作区快照…' : '连接工作区后可保存和恢复快照';
  if (!connected) return;
  const snapshots = await Promise.allSettled(rows.map((_, slot) => readSnapshot(slot)));
  if (request !== generation) return;
  hint.textContent = snapshots.some((x) => x.status === 'fulfilled') ? '' : '暂无可用快照';
  snapshots.forEach((result, slot) => {
    if (result.status !== 'fulfilled') return;
    const time = new Date(result.value.time);
    rows[slot].querySelector('time').textContent = Number.isFinite(time.getTime())
      ? time.toLocaleString('zh-CN', {
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hourCycle: 'h23',
        })
      : slot
        ? '上一份快照'
        : '最近快照';
    rows[slot].hidden = false;
  });
}
