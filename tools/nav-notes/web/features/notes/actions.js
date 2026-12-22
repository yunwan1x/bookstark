import { $, showToast } from '../../ui/dom.js';
import { data, state, commitData } from '../../app/store.js';
import { refresh } from '../../ui/sheet.js';
import { recycle } from '../settings/trash.js';
import { parseTags, applyTags } from './syntax.js';
import { setEditing } from '../../ui/edit-mode.js';

export function stopSelection() {
  state.selecting = false;
  state.selection.clear();
}

export async function changeFlags(ids, flags, message) {
  const originals = new Map();
  const notes = data.notes.map((n) => {
    if (!ids.has(n.id)) return n;
    originals.set(n.id, { archived: !!n.archived, pinned: !!n.pinned });
    return { ...n, ...flags };
  });
  if (!(await commitData({ notes }, message))) return;
  stopSelection();
  refresh();
  showToast(message, async () => {
    const restored = data.notes.map((n) => originals.has(n.id) ? { ...n, ...originals.get(n.id) } : n);
    if (await commitData({ notes: restored }, '已撤销')) {
      refresh();
      showToast('已撤销');
    }
  });
}

export function updateSelection() {
  const cards = [...$('memoGrid').querySelectorAll('article')];
  const visible = new Set(cards.map((c) => c.dataset.noteId));
  for (const id of state.selection) if (!visible.has(id)) state.selection.delete(id);
  const count = state.selection.size;
  $('bulkBar').hidden = !state.selecting;
  $('selectNotes').textContent = state.selecting ? '取消 · 已选 ' + count : '多选';
  $('selectNotes').setAttribute('aria-pressed', String(state.selecting));
  $('checkAll').textContent = count && count === cards.length ? '全不选' : '全选';
  $('bulkArchive').textContent = state.activeTag === 'ARCHIVED' ? '恢复' : '归档';
  for (const id of ['bulkTags', 'bulkArchive', 'bulkTrash']) $(id).disabled = !count;
  for (const card of cards) {
    const check = card.querySelector('[data-select-note]');
    if (check) check.checked = state.selection.has(card.dataset.noteId);
  }
}

export function bindActions(render) {
  const grid = $('memoGrid');
  $('todoFilter').onclick = () => {
    state.todoOnly = !state.todoOnly;
    if (state.todoOnly) state.activeTag = 'ALL';
    stopSelection();
    refresh();
  };
  $('selectNotes').onclick = () => {
    setEditing('');
    if (state.selecting) stopSelection();
    else state.selecting = true;
    render();
  };
  $('checkAll').onclick = () => {
    const ids = [...grid.querySelectorAll('article')].map((c) => c.dataset.noteId);
    state.selection = new Set(ids.length === state.selection.size ? [] : ids);
    updateSelection();
  };
  $('bulkTrash').onclick = () => {
    if (confirm('将选中的 ' + state.selection.size + ' 条速记移入回收站？')) {
      recycle('notes', state.selection, stopSelection);
    }
  };
  $('bulkArchive').onclick = () => {
    const archived = state.activeTag !== 'ARCHIVED';
    changeFlags(state.selection, { archived, pinned: false }, archived ? '已归档' : '已恢复到列表');
  };
  $('bulkTags').onclick = () => {
    document.dispatchEvent(new CustomEvent('choose-batch-tags', { detail: async (tags) => {
      const notes = data.notes.map((n) => state.selection.has(n.id)
        ? { ...n, content: applyTags(n.content, new Set([...parseTags(n.content), ...tags])) } : n);
      if (!(await commitData({ notes }, '标签已添加'))) return false;
      stopSelection();
      refresh();
      return true;
    } }));
  };
  grid.addEventListener('change', (e) => {
    if (!e.target.matches('[data-select-note]')) return;
    const id = e.target.closest('article').dataset.noteId;
    if (e.target.checked) state.selection.add(id);
    else state.selection.delete(id);
    updateSelection();
  });
  let gesture;
  grid.addEventListener('touchstart', (e) => {
    reset();
    const card = e.target.closest('article');
    if (!card || e.touches.length !== 1 || state.selecting || $('appRoot').dataset.editing ||
        e.target.closest('button,a,label,code,input')) return;
    const { clientX: x, clientY: y } = e.touches[0];
    if (x > 22 && x < innerWidth - 22) gesture = { card, x, y };
  }, { passive: true });
  function reset() {
    if (gesture) {
      gesture.card.style.removeProperty('--shift');
      gesture.card.removeAttribute('data-swipe');
    }
    gesture = null;
  }
  grid.addEventListener('touchmove', (e) => {
    if (!gesture) return;
    const { card, x, y } = gesture;
    const dx = e.touches[0].clientX - x;
    if (e.touches.length !== 1 || Math.abs(e.touches[0].clientY - y) > 25) return reset();
    if (Math.abs(dx) > 14) {
      card.style.setProperty('--shift', Math.min(54, Math.max(-54, dx / 2)) + 'px');
      card.dataset.swipe = dx > 0 ? (card.classList.contains('is-pinned') ? '取消置顶' : '置顶')
        : state.activeTag === 'ARCHIVED' ? '恢复' : '归档';
    }
  }, { passive: true });
  grid.addEventListener('touchcancel', reset);
  grid.addEventListener('touchend', (e) => {
    if (!gesture) return;
    const { card, x, y } = gesture;
    const dx = e.changedTouches[0].clientX - x;
    const ok = card.dataset.swipe && Math.abs(dx) >= 72 &&
      Math.abs(e.changedTouches[0].clientY - y) < 26 && !document.querySelector('dialog:modal');
    reset();
    if (!ok) return;
    const note = data.notes.find((n) => n.id === card.dataset.noteId);
    if (!note) return;
    const flags = dx > 0 ? { pinned: !note.pinned, archived: false } : { archived: !note.archived, pinned: false };
    changeFlags(new Set([note.id]), flags, dx > 0
      ? note.pinned ? '已取消置顶' : '已置顶'
      : note.archived ? '已恢复到列表' : '已归档');
  });
}
