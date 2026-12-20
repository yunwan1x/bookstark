import { bindItemEditing, syncTargets } from '../../ui/edit-mode.js';
import { bindNoteEditor, openNoteEditor } from './editor.js';
import { $, esc } from '../../ui/dom.js';
import { data, networks, state, commitData, viewPrefs } from '../../app/store.js';
import { copyText } from '../../platform/clipboard.js';
import { filterKey, filterName, parseTags, tagPrefix } from './syntax.js';
import { tagTone, formatTime, renderTagRail } from './tags.js';
import { renderNoteBody } from './commands.js';
import { bindActions, updateSelection } from './actions.js';
import { openLinkDialog } from '../navigation/link-editor.js';
import { resolveLink, safeUrl } from '../navigation/links.js';

const expanded = new Set();

function splitNote(note) {
  const body = note.content.slice(tagPrefix(note.content).length);
  const text = body.trimStart();
  return { text, offset: note.content.length - text.length };
}

function dayLabel(note) {
  if (note.pinned) return '置顶';
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const time = note.updatedAt || note.createdAt;
  if (time >= today.getTime()) return '今天';
  today.setDate(today.getDate() - 1);
  return time >= today.getTime() ? '昨天' : '更早';
}

function renderRelations(note, byId) {
  if (!viewPrefs.showNav) return '';
  const link = byId.get(note.linkId);
  if (link) {
    const target = resolveLink(link, networks, state.activeEnv);
    return '<a class="relation" target="_blank" rel="noopener noreferrer" data-link-id="' +
      esc(link.id) + '" href="' + esc(target.url) + '"><i class="fa-solid fa-link"></i> ' +
      esc(link.title) + ' · ' + esc(target.envName) + '</a>';
  }
  return '';
}

export function matchesView(note, key) {
  if (key === 'ARCHIVED') return !!note.archived;
  if (note.archived) return false;
  if (key === 'ALL') return true;
  if (key === 'PINNED') return !!note.pinned;
  const tags = parseTags(note.content);
  return key === ':untagged' ? !tags.length : tags.includes(filterName(key));
}

export function renderMemoGrid() {
  const q = state.searchQuery.trim().toLowerCase();
  const name = filterName(state.activeTag);
  const tasks = new Map();
  let count = 0;
  for (const note of data.notes) {
    if (note.archived || !note.content.includes('- [ ] ')) continue;
    const html = renderNoteBody(splitNote(note).text, true);
    if (html) {
      tasks.set(note.id, html);
      count += html.split('data-task-line=').length - 1;
    }
  }
  if (state.activeTag === 'ARCHIVED') state.todoOnly = false;
  $('todoCount').textContent = String(count);
  $('todoFilter').setAttribute('aria-pressed', String(state.todoOnly));
  const filtered = data.notes
    .filter((note) => {
      if (state.todoOnly && !tasks.has(note.id)) return false;
      if (!matchesView(note, state.activeTag)) return false;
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
          : name ? '#' + name : '未分类';
  const filterBar = $('activeFilterBar');
  if (state.activeTag !== 'ALL' || q) {
    filterBar.classList.toggle('tag-only', !q);
    const parts = [];
    if (state.activeTag === 'PINNED') parts.push('视图：已置顶');
    else if (state.activeTag === 'ARCHIVED') parts.push('视图：已归档');
    else if (state.activeTag === ':untagged') parts.push('未分类');
    else if (name) parts.push('标签：#' + name);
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
      (state.todoOnly ? '没有匹配的未完成待办' : q || state.activeTag !== 'ALL'
        ? '没有匹配的随手记，换个标签或关键词试试'
        : '点击「新建」写下第一条速记，用 #标签 分类') +
      '</div>';
    updateSelection();
    return;
  }

  let lastSection = '';
  const byId = new Map(data.links.map((l) => [l.id, l]));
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
                esc(filterKey(tg)) +
                '">#' +
                esc(tg) +
                '</button>',
            )
            .join('')
        : '<button type="button" class="mtag tone-slate" data-filter-tag=":untagged">未分类</button>';

      const { text: body } = splitNote(note);
      const long = !state.todoOnly && (body.length > 180 || body.split('\n').length > 6);
      const isOpen = expanded.has(note.id);
      const bodyHtml = '<div class="memo-body' + (long && !isOpen ? ' collapsed' : '') + '">' +
        (state.todoOnly ? tasks.get(note.id) : renderNoteBody(body)) + '</div>' +
        (long ? '<button data-expand class="text-action">' + (isOpen ? '收起' : '展开全文') + '</button>' : '');
      const section = dayLabel(note);
      const heading = section !== lastSection ? '<h3 class="date-heading">' + section + '</h3>' : '';
      lastSection = section;
      return (
        heading +
        '<article class="memo-card' +
        (note.pinned ? ' is-pinned' : '') +
        '" data-note-id="' +
        esc(note.id) +
        '">' +
        (state.selecting ? '<input type="checkbox" data-select-note aria-label="选择速记">' : '') +
        '<div class="memo-head">' +
        '<div class="memo-tags' +
        (tags.length === 1 && tags[0] === name && body ? ' same-tag' : '') +
        '">' +
        tagsHtml +
        '</div>' +
        '</div>' +
        bodyHtml + renderRelations(note, byId) +
        '<div class="memo-foot"><span>' +
        esc(formatTime(note.updatedAt || note.createdAt)) +
        '</span><span>' +
        (note.pinned ? '<i class="fa-solid fa-thumbtack"></i> 已置顶' : note.archived ? '已归档' : '') +
        '</span></div>' +
        '</article>'
      );
    })
    .join('');

  if (viewPrefs.showNav) {
    const urls = host.querySelectorAll('.memo-ext-link');
    const existing = new Set();
    if (urls.length) for (const link of data.links) {
      existing.add(safeUrl(link.defaultUrl));
      for (const url of Object.values(link.envUrls || {})) existing.add(safeUrl(url));
    }
    for (const a of urls) {
      if (existing.has(a.href)) continue;
      const save = document.createElement('button');
      save.className = 'save-url';
      save.dataset.saveUrl = a.href;
      save.textContent = '＋ 收藏';
      a.after(save);
    }
  }
  syncTargets(host, 'notes');
  updateSelection();
}

export function bindNotebook() {
  bindNoteEditor();
  bindActions(renderMemoGrid);
  bindItemEditing($('memoGrid'), 'notes', (card) => openNoteEditor(card.dataset.noteId));
  $('memoGrid').onclick = (e) => {
    const card = e.target.closest('article');
    if (!card) return;
    if (state.selecting) {
      if (!e.target.matches('[data-select-note]')) {
        e.preventDefault();
        card.querySelector('[data-select-note]').click();
      }
      return;
    }
    const id = card.dataset.noteId;
    if (e.target.matches('[data-expand]')) {
      if (expanded.has(id)) expanded.delete(id);
      else expanded.add(id);
      card.querySelector('.memo-body').classList.toggle('collapsed', !expanded.has(id));
      e.target.textContent = expanded.has(id) ? '收起' : '展开全文';
      return;
    }
    if (e.target.matches('[data-save-url]')) {
      const url = safeUrl(e.target.dataset.saveUrl);
      if (url) openLinkDialog(null, { url, title: new URL(url).hostname, noteId: id });
      return;
    }
    if (e.target.matches('[data-task-line]')) {
      const note = data.notes.find((n) => n.id === id);
      const index = splitNote(note).offset + Number(e.target.dataset.taskLine);
      const content = note.content.slice(0, index) + (e.target.checked ? 'x' : ' ') + note.content.slice(index + 1);
      const notes = data.notes.map((n) => n === note ? { ...n, content } : n);
      if (!commitData({ notes }, '清单已更新')) e.target.checked = !e.target.checked;
      else renderMemoGrid();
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
