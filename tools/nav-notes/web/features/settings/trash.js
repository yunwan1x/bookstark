import { outline } from '../../ui/outline.js';
import { shortcutMark } from '../../platform/brands.js';
import { esc, genId, showToast } from '../../ui/dom.js';
import { data, commitData } from '../../app/store.js';
import { refresh, sheet, button } from '../../ui/sheet.js';

export function recycle(kind, ids, onSuccess) {
  const entries = [];
  const kept = data[kind].filter((item, index) => {
    if (!ids.has(item.id)) return true;
    entries.push({ id: genId(), kind, index, item, deletedAt: Date.now() });
    return false;
  });
  if (!entries.length || !commitData({
    [kind]: kept, trash: [...entries, ...(data.trash || [])],
  }, '已移入回收站')) return false;
  onSuccess?.();
  refresh();
  showToast('已移入回收站 · ' + entries.length + ' 项', () => recover(entries.map((x) => x.id)));
  return true;
}

function recover(ids) {
  const targets = new Set(ids);
  const entries = (data.trash || []).filter((entry) => targets.has(entry.id));
  if (!entries.length) return false;
  const patch = { links: [...data.links], notes: [...data.notes],
    trash: data.trash.filter((x) => !targets.has(x.id)) };
  for (const { kind, item, index } of entries.sort((a, b) => a.index - b.index)) {
    if (patch[kind].some((x) => x.id === item.id)) {
      showToast('已有相同编号的记录，未覆盖');
      return false;
    }
    patch[kind].splice(index, 0, item);
  }
  if (!commitData(patch, '已恢复')) return false;
  refresh();
  showToast('已恢复 ' + entries.length + ' 项');
  return true;
}

export function openTrash() {
  const dialog = sheet('trashDialog', '回收站',
    `<div class="desk-tabs"><button data-type="">全部</button><button data-type="links">网址</button>
      <button data-type="notes">速记</button><button id="pickTrash">多选</button></div>
      <div id="trashRows"></div>`,
    button('emptyTrash', '清空回收站', 'btn-danger-ghost') + button('recoverAll', '全部恢复', 'btn-primary'));
  const selected = new Set();
  let kind = '', picking = false;
  const visible = () => (data.trash || []).filter(item => !kind || item.kind === kind);
  function draw() {
    const rows = visible();
    for (const tab of dialog.querySelectorAll('[data-type]')) tab.setAttribute('aria-pressed', tab.dataset.type === kind);
    dialog.querySelector('#pickTrash').textContent = picking ? '取消' : '多选';
    dialog.querySelector('#trashRows').innerHTML = rows.map(({ id, item, deletedAt, kind }) =>
      `<div class="desk-row"><span class="trash-icon">${kind === 'links' ? shortcutMark(item) : outline('note')}</span><div><strong>${esc((item.title || item.content || '').slice(0, 76))}</strong>
      <small>${kind === 'links' ? '网址' : '速记'} · ${new Date(deletedAt).toLocaleDateString()}</small></div>
      ${picking ? `<input type="checkbox" aria-label="选择记录" value="${esc(id)}">` :
        `<button class="text-action" data-recover="${esc(id)}">恢复</button>`}</div>`,
    ).join('') || '<p class="quiet">暂无删除的记录</p>';
    dialog.querySelector('.modal-foot').hidden = !rows.length;
    dialog.querySelector('#emptyTrash').hidden = !!kind || picking;
    dialog.querySelector('#recoverAll').textContent = picking ? '恢复所选' : kind ? '恢复本类' : '全部恢复';
    dialog.querySelector('#recoverAll').disabled = picking;
    selected.clear();
  }
  dialog.onchange = ({target}) => {
    if (target.checked) selected.add(target.value);
    else selected.delete(target.value);
    dialog.querySelector('#recoverAll').disabled = !selected.size;
  };
  dialog.onclick = (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.hasAttribute('data-type')) {
      kind = btn.dataset.type;
      picking = false;
      draw();
    } else if (btn.id === 'pickTrash') {
      picking = !picking;
      draw();
    } else if (btn.dataset.recover && recover([btn.dataset.recover])) draw();
    else if (btn.id === 'recoverAll' && recover(picking ? selected : visible().map(x => x.id))) {
      picking = false;
      draw();
    } else if (btn.id === 'emptyTrash' && confirm('永久删除回收站中的 ' + data.trash.length + ' 项？此操作不可撤销。') &&
        commitData({ trash: [] }, '已清空回收站')) draw();
  };
  draw();
}
