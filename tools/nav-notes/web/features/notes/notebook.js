import { settled } from '../../platform/records.js';
import { hydrateImages } from './images.js';
import { outline } from '../../ui/outline.js';
import { recycle } from '../settings/trash.js';
import { confirmDelete } from '../../ui/confirm-delete.js';
import { bindItemEditing } from '../../ui/edit-mode.js';
import { bindNoteEditor, openNoteEditor, parkEditor } from './editor.js';
import { $, esc, showToast } from '../../ui/dom.js';
import { data, networks, state, commitData, viewPrefs } from '../../app/store.js';
import { copyText } from '../../platform/clipboard.js';
import { filterKey, filterName, parseTags, tagPrefix } from './syntax.js';
import { tagTone, formatTime, renderTagRail } from './tags.js';
import { renderNoteBody } from './commands.js';
import { changeFlags, bindActions, updateSelection } from './actions.js';
import { openLinkDialog } from '../navigation/link-editor.js';
import { resolveLink, safeUrl } from '../navigation/links.js';

let pageKey='', visible=30, requested;
export function revealMemo(id) {
  requested = id;
}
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
  parkEditor();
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
  const nextKey=JSON.stringify([state.activeTag,state.todoOnly,q]);
  if(nextKey!==pageKey){visible=30;pageKey=nextKey;}
  if(requested){
    const index=filtered.findIndex(item=>item.id===requested);
    visible=Math.max(visible,index+1);
    requested=null;
  }
  state.lastMemoMatchCount = filtered.length;

  $('filterHeading').textContent =
    state.todoOnly ? '待办' : state.activeTag === 'ALL'
      ? filtered.length ? dayLabel(filtered[0]) : '全部速记'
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
    if (!state.selecting) for (const card of host.querySelectorAll('article')) card.tabIndex = 0;
  updateSelection();
    return;
  }

  let lastSection = '';
  const byId = new Map(data.links.map((l) => [l.id, l]));
  host.innerHTML = filtered.slice(0,visible)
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
      const heading = section !== lastSection && (lastSection || section !== $('filterHeading').textContent) ? '<h3 class="date-heading">' + section + '</h3>' : '';
      lastSection = section;
      return (
        heading +
        '<article class="memo-card' +
        (note.pinned ? ' is-pinned' : '') +
        '" data-note-id="' +
        esc(note.id) +
        '">' +
        (state.selecting ? '<input type="checkbox" data-select-note aria-label="选择速记">' : '') +
        (state.selecting ? '' : noteMenu(note)) +
        bodyHtml + renderRelations(note, byId) +
        '<div class="memo-foot"><div class="memo-tags">' + tagsHtml + '</div><span>' +
        esc(formatTime(note.updatedAt || note.createdAt)) +
        '</span><span>' +
        (note.pinned ? '<i class="fa-solid fa-thumbtack"></i> 已置顶' : note.archived ? '已归档' : '') +
        '</span></div>' +
        '</article>'
      );
    })
    .join('');

  hydrateImages(host);
  if(filtered.length>visible){
    const more=document.createElement('button');
    more.className='btn'; more.textContent='加载更多 · '+(filtered.length-visible);
    more.onclick=()=>{visible+=30;renderMemoGrid();};
    host.append(more);
  }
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
  if (!state.selecting) for (const card of host.querySelectorAll('article')) card.tabIndex = 0;
  updateSelection();
}

export function bindNotebook() {
  bindNoteEditor();
  bindActions(renderMemoGrid);
  bindItemEditing($('memoGrid'), 'notes', (card) => openNoteEditor(card.dataset.noteId));
  $('memoGrid').onkeydown = e => {
    if (e.target.matches('article') && e.key === 'Enter') openNoteEditor(e.target.dataset.noteId);
  };
  $('memoGrid').onclick = async (e) => {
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
    if (e.target.matches('.note-more')) {
      const box = e.target.getBoundingClientRect();
      const menu = card.querySelector('.note-menu');
      menu.style.left = Math.max(4, box.right - 144) + 'px';
      menu.style.top = Math.max(4, Math.min(box.bottom, innerHeight - 200)) + 'px';
      return;
    }
    const act = e.target.dataset.act;
    if (act) {
      card.querySelector('.note-menu').hidePopover();
      const note = data.notes.find(n => n.id === id);
      const ids = new Set([id]);
      if(act==='publish'){
        try{await settled();showToast(await window.BookStark.publishNote(id))}
        catch(e){showToast(e.message)}
        return;
      }
      if (act === 'pin') await changeFlags(ids, { pinned: !note.pinned, archived:false }, note.pinned ? '已取消置顶' : '已置顶');
      if (act === 'archive') await changeFlags(ids, { archived: !note.archived, pinned:false }, note.archived ? '已恢复' : '已归档');
      if (act === 'tags') { openNoteEditor(id); $('editTags').click(); }
      if (act === 'delete' && await confirmDelete('速记')) await recycle('notes', ids);
      return;
    }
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
      const notes = data.notes.map((n) => n === note && content !== n.content ? { ...n, content, updatedAt: Date.now() } : n);
      const task = e.target;
      task.disabled = true;
      try {
        if (!(await commitData({ notes }, '清单已更新'))) task.checked = !task.checked;
        else renderMemoGrid();
      } finally { task.disabled = false; }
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
      // Like the sidebar, choosing a tag leaves the dedicated to-do view.
      state.todoOnly = false;
      renderTagRail();
      renderMemoGrid();
      return;
    }
    if (e.target.closest('button, a, label, input') || !window.getSelection().isCollapsed) return;
    openNoteEditor(id);
  };
}

function noteMenu(note) {
  return `<button class="note-more" aria-label="速记操作" popovertarget="actions-${esc(note.id)}">⋯</button>
    <div popover class="note-menu" id="actions-${esc(note.id)}">
      <button data-act="pin">${outline("pin")} ${note.pinned ? '取消置顶' : '置顶'}</button>
      <button data-act="tags">${outline("tag")} 编辑标签</button>
      ${window.BookStark?.publishNote?'<button data-act="publish"><i class="fa-regular fa-file-lines"></i> 同步为笔记</button>':''}
      <button data-act="archive">${outline("archive")} ${note.archived ? '恢复' : '归档'}</button>
      <button data-act="delete">${outline("trash")} 删除</button></div>`;
}
