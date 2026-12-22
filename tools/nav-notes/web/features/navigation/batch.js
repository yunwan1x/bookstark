import { $, showToast } from '../../ui/dom.js';
import { options } from '../../ui/sheet.js';
import { recycle } from '../settings/trash.js';
import { orderedGroups, changeGroup } from './organize.js';
import { setEditing } from '../../ui/edit-mode.js';

const selected = new Set();
const tiles = () => [...$('urlGrid').querySelectorAll('[data-link-id]')];

export function syncBatch(rebuild = false) {
  const active = $('appRoot').dataset.editing === 'nav';
  const cards = tiles();
  const visible = new Set(cards.map(c => c.dataset.linkId));
  for (const id of selected) if (!active || !visible.has(id)) selected.delete(id);
  $('selectedCount').hidden = $('linkBatch').hidden = $('selectLinks').hidden = !active;
  $('linkMode').textContent = active ? '完成' : '整理';
  $('linkMode').parentElement.setAttribute('aria-label',$('linkMode').textContent);
  $('linkMode').parentElement.title = $('linkMode').textContent;
  const all = cards.length > 0 && selected.size === cards.length;
  $('selectLinks').setAttribute('aria-pressed',String(all));
  $('selectLinks').disabled = !cards.length;
  $('selectLinks').textContent = all ? '全不选' : '全选';
  $('selectedCount').textContent = '已选 ' + selected.size + ' 项';
  $('batchGroup').disabled = $('batchDelete').disabled = !selected.size;
  if (active && rebuild) {
    $('batchGroup').innerHTML = '<option value="">移动到分组</option>' +
      options(orderedGroups().map(name => ({id:name, name}))) + '<option value="">＋ 新建分组</option>';
  }
  for (const card of cards) {
    if (active) card.setAttribute('aria-pressed', selected.has(card.dataset.linkId));
    else card.removeAttribute('aria-pressed');
  }
}

export function toggleTile(tile) {
  const id = tile.dataset.linkId;
  if (selected.has(id)) selected.delete(id);
  else selected.add(id);
  syncBatch();
}

export function bindBatch() {
  document.addEventListener('edit-mode-change', () => syncBatch(true));
  $('selectLinks').onclick = () => {
    const cards = tiles();
    if (cards.length === selected.size) selected.clear();
    else for (const card of cards) selected.add(card.dataset.linkId);
    syncBatch();
  };
  $('batchGroup').onchange = async ({ target }) => {
    if (!target.selectedIndex) return;
    const group = target.value || prompt('新分组名称');
    target.selectedIndex = 0;
    const count = selected.size;
    if (group && await changeGroup(selected, group)) {
      setEditing('');
      showToast('已移动 ' + count + ' 个网址');
    }
  };
  $('batchDelete').onclick = () => {
    if (selected.size && confirm('将选中的 ' + selected.size + ' 个网址移入回收站？'))
      recycle('links', selected, () => setEditing(''));
  };
}
