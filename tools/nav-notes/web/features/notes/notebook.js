import { bindItemEditing, syncTargets } from '../../ui/edit-mode.js';
import { bindNoteEditor, openNoteEditor } from './editor.js';
import { $, esc } from '../../ui/dom.js';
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
        : '点击「新建」写下第一条速记，用 #标签 分类') +
      '</div>';
    return;
  }

  host.innerHTML = filtered
    .map((note) => {
      const tags = parseTags(note.content);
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
      const bodyHtml = '<div class="memo-body">' + renderNoteBody(body) + '</div>';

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

  syncTargets(host, 'notes');
}

export function bindNotebook() {
  bindNoteEditor(renderMemoGrid);
  bindItemEditing($('memoGrid'), 'notes', (card) => openNoteEditor(card.dataset.noteId));
  $('memoGrid').onclick = (e) => {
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
  };
}
