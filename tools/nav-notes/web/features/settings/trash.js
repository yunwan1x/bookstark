import { outline } from '../../ui/outline.js';
import { shortcutMark } from '../../platform/brands.js';
import { $, esc, genId, showToast } from '../../ui/dom.js';
import { data, commitData } from '../../app/store.js';
import { refresh } from '../../ui/sheet.js';

export async function recycle(kind, ids, onSuccess) {
  const entries = [];
  const kept = data[kind].filter((item, index) => {
    if (!ids.has(item.id)) return true;
    entries.push({ id: genId(), kind, index, item, deletedAt: Date.now() });
    return false;
  });
  if (
    !entries.length ||
    !(await commitData(
      {
        [kind]: kept,
        trash: [...entries, ...(data.trash || [])],
      },
      '已移入回收站',
    ))
  )
    return false;
  updateCount();
  onSuccess?.();
  refresh();
  showToast('已移入回收站 · ' + entries.length + ' 项', () => recover(entries.map((x) => x.id)));
  return true;
}

async function recover(ids) {
  const targets = new Set(ids);
  const entries = (data.trash || []).filter((entry) => targets.has(entry.id));
  if (!entries.length) return false;
  const patch = {
    links: [...data.links],
    notes: [...data.notes],
    trash: data.trash.filter((x) => !targets.has(x.id)),
  };
  for (const { kind, item, index } of entries.sort((a, b) => a.index - b.index)) {
    if (patch[kind].some((x) => x.id === item.id)) {
      showToast('已有相同编号的记录，未覆盖');
      return false;
    }
    patch[kind].splice(index, 0, item);
  }
  if (!(await commitData(patch, '已恢复'))) return false;
  updateCount();
  refresh();
  showToast('已恢复 ' + entries.length + ' 项');
  return true;
}

let kind = '',
  picking = false,
  purge = [];
const selected = new Set();
const visible = () => (data.trash || []).filter((entry) => !kind || entry.kind === kind);

function updateCount() {
  const count = data.trash?.length || 0;
  $('trashCount').hidden = !count;
  $('trashCount').textContent = count > 99 ? '99+' : String(count);
  $('trashBtn').title = '回收站（' + count + '）';
}

export function refreshTrash() {
  updateCount();
  kind = '';
  picking = false;
  cancelPurge();
  if (!$('trashPanel').hidden) {
    draw();
    $('trashRows').scrollTop = 0;
  }
}

function draw() {
  const rows = visible();
  selected.clear();
  if (!rows.length) picking = false;
  for (const tab of $('trashPanel').querySelectorAll('[data-type]'))
    tab.setAttribute('aria-pressed', tab.dataset.type === kind);
  $('pickTrash').textContent = picking ? '取消' : '多选';
  $('pickTrash').disabled = !rows.length;
  $('trashRows').innerHTML =
    rows
      .map(({ id, item, deletedAt, kind, reason }) => {
        const link = kind === 'links';
        const title = (link ? item.title : item.content) || '';
        const tag = reason === 'dedup' ? '<span class="trash-tag">同步去重</span>' : '';
        return `<div class="desk-row">
      <span class="trash-icon">${link ? shortcutMark(item) : outline('note')}</span>
      <div><strong>${esc(title.slice(0, 120))}</strong>
      <small>${link ? '网址' : '速记'} · ${new Date(deletedAt).toLocaleDateString('zh-CN')} ${tag}</small></div>
      ${
        picking
          ? `<input type="checkbox" aria-label="选择记录" value="${esc(id)}">`
          : `<button data-recover="${esc(id)}">恢复</button>
         <button data-purge="${esc(id)}" title="永久删除" aria-label="永久删除">${outline('trash')}</button>`
      }
    </div>`;
      })
      .join('') ||
    `<div class="trash-empty">${outline('trash')}<p>${kind ? '该分类暂无记录' : '回收站为空'}</p></div>`;
  $('trashActions').hidden = !rows.length;
  $('emptyTrash').hidden = !!kind || picking;
  $('recoverAll').textContent = picking ? '恢复所选' : kind ? '恢复本类' : '全部恢复';
  $('recoverAll').disabled = picking;
}

function cancelPurge() {
  if (!purge.length) return false;
  purge = [];
  $('trashConfirm').hidden = true;
  $('trashActions').hidden = false;
  return true;
}

export function bindTrash() {
  const panel = $('trashPanel');
  panel.onchange = ({ target }) => {
    if (!target.matches('input[type=checkbox]')) return;
    if (target.checked) selected.add(target.value);
    else selected.delete(target.value);
    $('recoverAll').disabled = !selected.size;
    $('recoverAll').textContent = selected.size ? '恢复所选（' + selected.size + '）' : '恢复所选';
  };
  panel.onclick = async (event) => {
    const btn = event.target.closest('button');
    if (!btn) return;
    if (btn.id === 'confirmPurge' && purge.length) {
      const ids = new Set(purge);
      if (!(await commitData({ trash: data.trash.filter((row) => !ids.has(row.id)) }, '已永久删除'))) return;
      updateCount();
      showToast('已永久删除 ' + ids.size + ' 项');
    }
    cancelPurge();
    if (btn.id === 'cancelPurge') return;
    if (btn.hasAttribute('data-type')) {
      kind = btn.dataset.type;
      $('trashRows').scrollTop = 0;
      picking = false;
    } else if (btn.id === 'pickTrash') {
      picking = !picking;
    } else if (btn.dataset.purge || btn.id === 'emptyTrash') {
      const items = btn.dataset.purge ? data.trash.filter((r) => r.id === btn.dataset.purge) : data.trash;
      if (!items.length) return;
      purge = items.map((r) => r.id);
      const label = btn.dataset.purge
        ? '「' + (items[0].item.title || items[0].item.content || '').slice(0, 30) + '」'
        : '全部 ' + items.length + ' 项';
      $('trashWarning').textContent = '永久删除' + label + '？此操作不可撤销。';
      $('trashActions').hidden = true;
      $('trashConfirm').hidden = false;
      $('cancelPurge').focus();
      return;
    } else if (btn.dataset.recover || btn.id === 'recoverAll') {
      const ids = btn.dataset.recover
        ? [btn.dataset.recover]
        : picking
          ? selected
          : visible().map((x) => x.id);
      if (!(await recover(ids))) return;
      picking = false;
    }
    draw();
  };
  return cancelPurge;
}
