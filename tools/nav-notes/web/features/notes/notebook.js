import { $, esc, showToast } from '../../ui/dom.js';
import { data, state, saveData } from '../../app/store.js';
import { copyText } from '../../platform/clipboard.js';
import { tagTone, parseTags, formatTime, renderTagRail } from './tags.js';
import { renderNoteBody } from './commands.js';

export function renderMemoGrid() {
  const q = state.searchQuery.trim().toLowerCase();
  const filtered = data.notes
    .filter((note) => {
      if (state.activeTag === 'ARCHIVED') {
        if (!note.archived) return false;
      } else {
        if (note.archived) return false;
        if (state.activeTag === 'PINNED' && !note.pinned) return false;
        if (state.activeTag !== 'ALL' && state.activeTag !== 'PINNED') {
          if (!parseTags(note.content).includes(state.activeTag)) return false;
        }
      }
      if (!q) return true;
      return (note.content || '').toLowerCase().includes(q);
    })
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.updatedAt || 0) - (a.updatedAt || 0));
  state.lastMemoMatchCount = filtered.length;

  $('filterHeading').textContent =
    state.activeTag === 'ALL'
      ? '全部记录'
      : state.activeTag === 'PINNED'
        ? '已置顶'
        : state.activeTag === 'ARCHIVED'
          ? '已归档'
          : '#' + state.activeTag;
  const filterBar = $('activeFilterBar');
  if (state.activeTag !== 'ALL' || q) {
    filterBar.classList.toggle('tag-only', !q);
    const parts = [];
    if (state.activeTag === 'PINNED') parts.push('视图：已置顶');
    else if (state.activeTag === 'ARCHIVED') parts.push('视图：已归档');
    else if (state.activeTag !== 'ALL') parts.push('标签：#' + state.activeTag);
    if (q) parts.push('搜索：“' + q + '”');
    filterBar.innerHTML =
      '<span>' +
      esc(parts.join(' · ')) +
      '（共 ' +
      filtered.length +
      ' 条）</span><button type="button" id="resetFilterBtn">清除筛选</button>';
    filterBar.hidden = false;
  } else {
    filterBar.hidden = true;
  }

  const host = $('memoGrid');
  if (!filtered.length) {
    host.innerHTML =
      '<div class="empty-state">' +
      (q || state.activeTag !== 'ALL'
        ? '没有匹配的随手记，换个标签或关键词试试'
        : '在上方输入框随手写一句，打上 #标签 即可快速归档') +
      '</div>';
    return;
  }

  host.innerHTML = filtered
    .map((note) => {
      const tags = parseTags(note.content);
      const isEditing = state.editingNoteId === note.id;
      const tagsHtml = tags.length
        ? tags
            .map(
              (tg) =>
                '<button type="button" class="mtag tone-' +
                esc(tagTone(tg)) +
                '" data-filter-tag="' +
                esc(tg) +
                '">#' +
                esc(tg) +
                '</button>',
            )
            .join('')
        : '<span class="mtag tone-slate">#未分类</span>';

      const prefix =
        note.content.match(/^(?:#[\u4e00-\u9fa5A-Za-z0-9_./-]{1,24}(?:[ \t]+|(?=\r?\n|$)))+/)?.[0] || '';
      const body = prefix ? note.content.slice(prefix.length).trimStart() : note.content;
      const bodyHtml = isEditing
        ? '<div class="inline-editor" data-edit-box="' +
          esc(note.id) +
          '">' +
          '<textarea id="inlineEditArea">' +
          esc(note.content) +
          '</textarea>' +
          '<div class="inline-editor-actions">' +
          '<button type="button" class="btn btn-ghost btn-xs" data-cancel-edit>取消</button>' +
          '<button type="button" class="btn btn-dark btn-xs" data-save-edit="' +
          esc(note.id) +
          '">保存 ⌘↵</button>' +
          '</div></div>'
        : '<div class="memo-body">' + renderNoteBody(body) + '</div>';

      return (
        '<article class="memo-card' +
        (note.pinned ? ' is-pinned' : '') +
        '" data-note-id="' +
        esc(note.id) +
        '">' +
        '<div class="memo-head">' +
        '<div class="memo-tags' +
        (tags.length === 1 && tags[0] === state.activeTag && body ? ' same-tag' : '') +
        '">' +
        tagsHtml +
        '</div>' +
        '<div class="memo-ops">' +
        '<button type="button" class="memo-op-btn' +
        (note.pinned ? ' is-active' : '') +
        '" data-pin-note="' +
        esc(note.id) +
        '" title="' +
        (note.pinned ? '取消置顶' : '置顶') +
        '"><i class="fa-solid fa-thumbtack"></i></button>' +
        '<button type="button" class="memo-more memo-op-btn" aria-label="更多操作" aria-expanded="false"><i class="fa-solid fa-ellipsis"></i></button>' +
        '<div class="memo-actions">' +
        `<button type="button" class="memo-op-btn menu-pin" data-pin-note="${esc(note.id)}" title="${note.pinned ? '取消置顶' : '置顶'}"><i class="fa-solid fa-thumbtack"></i></button>` +
        '<button type="button" class="memo-op-btn" data-edit-note="' +
        esc(note.id) +
        '" title="编辑"><i class="fa-solid fa-pen"></i></button>' +
        '<button type="button" class="memo-op-btn" data-archive-note="' +
        esc(note.id) +
        '" title="' +
        (note.archived ? '恢复到列表' : '归档') +
        '"><i class="fa-solid ' +
        (note.archived ? 'fa-rotate-left' : 'fa-box-archive') +
        '"></i></button>' +
        '<button type="button" class="memo-op-btn is-danger" data-delete-note="' +
        esc(note.id) +
        '" title="删除"><i class="fa-solid fa-trash"></i></button></div>' +
        '</div>' +
        '</div>' +
        bodyHtml +
        '<div class="memo-foot"><span>' +
        esc(formatTime(note.updatedAt || note.createdAt)) +
        '</span><span>' +
        (note.pinned ? '📌 已置顶' : note.archived ? '已归档' : '') +
        '</span></div>' +
        '</article>'
      );
    })
    .join('');

  if (state.editingNoteId) {
    const ta = $('inlineEditArea');
    if (ta) {
      ta.focus();
      ta.setSelectionRange(ta.value.length, ta.value.length);
    }
  }
}

export function bindNotebook() {
  function closeActions() {
    const open = $('memoGrid').querySelector('.memo-more[aria-expanded=true]');
    open?.setAttribute('aria-expanded', 'false');
    return open;
  }
  document.addEventListener(
    'click',
    (e) => {
      if (!e.target.closest('.memo-more,.memo-actions')) closeActions();
    },
    true,
  );
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeActions()?.focus();
  });
  $('memoGrid').onclick = (e) => {
    const more = e.target.closest('.memo-more');
    if (more) {
      if (closeActions() !== more) more.setAttribute('aria-expanded', 'true');
      return;
    }
    if (e.target.matches('[data-task-line]')) {
      const note = data.notes.find((x) => x.id === e.target.closest('[data-note-id]').dataset.noteId);
      const tasks = [...e.target.closest('.memo-body').querySelectorAll('[data-task-line]')];
      let index = 0;
      note.content = note.content.replace(/^(- )\[[ xX]\](?= )/gm, (token) =>
        tasks[index++] === e.target ? (e.target.checked ? '- [x]' : '- [ ]') : token,
      );
      saveData('清单已更新');
      return;
    }
    const copyBtn = e.target.closest('[data-copy]');
    if (copyBtn) {
      copyText(copyBtn.dataset.copy, copyBtn);
      return;
    }

    const tagBtn = e.target.closest('[data-filter-tag]');
    if (tagBtn) {
      state.activeTag = tagBtn.dataset.filterTag;
      renderTagRail();
      renderMemoGrid();
      return;
    }

    const pinBtn = e.target.closest('[data-pin-note]');
    if (pinBtn) {
      const n = data.notes.find((x) => x.id === pinBtn.dataset.pinNote);
      if (n) {
        n.pinned = !n.pinned;
        saveData(n.pinned ? '已置顶' : '已取消置顶');
        renderTagRail();
        renderMemoGrid();
      }
      return;
    }

    const editBtn = e.target.closest('[data-edit-note]');
    if (editBtn) {
      state.editingNoteId = editBtn.dataset.editNote;
      renderMemoGrid();
      return;
    }

    if (e.target.closest('[data-cancel-edit]')) {
      state.editingNoteId = null;
      renderMemoGrid();
      return;
    }

    const saveBtn = e.target.closest('[data-save-edit]');
    if (saveBtn) {
      const ta = $('inlineEditArea');
      const nextContent = (ta ? ta.value : '').trim();
      if (!nextContent) {
        showToast('内容不能为空');
        return;
      }
      const n = data.notes.find((x) => x.id === saveBtn.dataset.saveEdit);
      if (n) {
        n.content = nextContent;
        n.updatedAt = Date.now();
      }
      state.editingNoteId = null;
      saveData('修改已保存');
      renderTagRail();
      renderMemoGrid();
      showToast('已更新');
      return;
    }

    const archBtn = e.target.closest('[data-archive-note]');
    if (archBtn) {
      const n = data.notes.find((x) => x.id === archBtn.dataset.archiveNote);
      if (n) {
        n.archived = !n.archived;
        if (n.archived) n.pinned = false;
        saveData(n.archived ? '已归档' : '已恢复');
        renderTagRail();
        renderMemoGrid();
        showToast(n.archived ? '已移入归档' : '已恢复到列表');
      }
      return;
    }

    const delBtn = e.target.closest('[data-delete-note]');
    if (delBtn) {
      const id = delBtn.dataset.deleteNote;
      if (!confirm('删除这条随记？')) return;
      data.notes = data.notes.filter((x) => x.id !== id);
      if (state.editingNoteId === id) state.editingNoteId = null;
      saveData('已删除');
      renderTagRail();
      renderMemoGrid();
      showToast('已删除该条记录');
    }
  };

  $('memoGrid').addEventListener('keydown', (e) => {
    if (e.target && e.target.id === 'inlineEditArea' && (e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      const btn = $('memoGrid').querySelector('[data-save-edit]');
      if (btn) btn.click();
    }
  });
}
