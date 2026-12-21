import { $, esc } from '../../ui/dom.js';
import { TONES } from '../../platform/icons.js';
import { data, state } from '../../app/store.js';
import { renderUrlGrid } from '../navigation/board.js';
import { filterKey, filterName, parseTags } from './syntax.js';

export const PRESET_TAGS = ['服务器', '模型', '下载', '定时任务', '临时', '备忘'];
export function tagTone(tag) {
  const fixed = {
    服务器: 'blue',
    VPS: 'blue',
    内网IP: 'blue',
    模型: 'purple',
    AI: 'purple',
    下载: 'green',
    NAS: 'green',
    定时任务: 'amber',
    临时: 'amber',
    备忘: 'cyan',
  };
  if (Object.hasOwn(fixed, tag)) return fixed[tag];
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

export function formatTime(ts) {
  const d = new Date(ts || Date.now());
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) return '今天 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  return (
    pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes())
  );
}

export function computeTagStats(includeArchived = false) {
  const counts = new Map();
  let totalActive = 0;
  let pinnedCount = 0;
  let archivedCount = 0;
  let untaggedCount = 0;
  for (const n of data.notes) {
    if (n.archived) {
      archivedCount++;
      if (!includeArchived) continue;
    } else {
      totalActive++;
      if (n.pinned) pinnedCount++;
    }
    const tags = parseTags(n.content);
    if (!n.archived && !tags.length) untaggedCount++;
    for (const tg of tags) {
      counts.set(tg, (counts.get(tg) || 0) + 1);
    }
  }
  const sortedTags = Array.from(counts.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'),
  );
  return { totalActive, pinnedCount, archivedCount, untaggedCount, sortedTags };
}

export function renderTagRail() {
  const { totalActive, pinnedCount, archivedCount, sortedTags } = computeTagStats();
  const host = $('tagRailList');
  const name = filterName(state.activeTag);
  if (name && !sortedTags.some(([tag]) => tag === name)) state.activeTag = 'ALL';
  const byTag = !!filterName(state.activeTag) || state.activeTag === ':untagged';
  $('openTags').classList.toggle('active', byTag);
  $('openTags').setAttribute('aria-pressed', String(byTag));
  const item = (key, label, count, dotTone, iconHtml) =>
    '<button type="button" class="tag-btn' +
    (!state.todoOnly && state.activeTag === key ? ' active' : '') +
    (dotTone && key !== 'ALL' ? ' user-tag' : '') +
    '" aria-pressed="' + (!state.todoOnly && state.activeTag === key) + '" data-filter-tag="' +
    esc(key) +
    '">' +
    '<span class="tag-btn-left">' +
    (iconHtml || '<span class="tag-dot dot-' + esc(dotTone || 'blue') + '"></span>') +
    '<span class="tag-btn-label">' +
    (key === 'ALL' || key === 'PINNED' || key === 'ARCHIVED'
      ? '<span class="wide-label">' + label + '</span><span class="short-label">' + (key === 'ALL' ? '最近' : label.slice(1)) + '</span>'
      : esc(label)) +
    '</span>' +
    '</span>' +
    '<span class="tag-count">' +
    count +
    '</span>' +
    '</button>';

  const tagButtons = sortedTags.map(([tg, c]) => item(filterKey(tg), '#' + tg, c, tagTone(tg))).join('');
  const todo = $('todoFilter');
  const open = $('openTags');
  host.innerHTML =
    item('ALL', '全部速记', totalActive, '', '<i class="fa-solid fa-file-lines"></i>') +
    item('PINNED', '已置顶', pinnedCount, '', '<i class="fa-solid fa-thumbtack fa-xs"></i>') +
    item('ARCHIVED', '已归档', archivedCount, '', '<i class="fa-solid fa-box-archive fa-xs"></i>');

  host.children[1].after(todo);
  host.querySelector('[data-filter-tag=ARCHIVED]').after(open);
  host.insertAdjacentHTML('beforeend', tagButtons);

  // Quick tags in composer
  const mergedQuick = Array.from(new Set([...sortedTags.map(([tg]) => tg), ...PRESET_TAGS]));
  $('quickTagChips').innerHTML = mergedQuick
    .map(
      (tg, i) =>
        '<button type="button" class="qtag" ' +
        (i >= 8 ? 'data-extra="true" hidden ' : '') +
        'data-insert-tag="' +
        esc(tg) +
        '">#' +
        esc(tg) +
        '</button>',
    )
    .join('');
}

export function bindTags(renderMemoGrid, updateSearchBadges) {
  $('tagRail').onclick = (e) => {
    const btn = e.target.closest('[data-filter-tag]');
    if (!btn) return;
    state.activeTag = btn.dataset.filterTag;
    state.todoOnly = false;
    for (const entry of $('tagRail').querySelectorAll('[aria-pressed]')) {
      const active = entry === btn || (entry.id === 'openTags' && !!filterName(state.activeTag));
      entry.classList.toggle('active', active);
      entry.setAttribute('aria-pressed', String(active));
    }
    renderMemoGrid();
  };
  $('activeFilterBar').onclick = (e) => {
    if (e.target.closest('#resetFilterBtn')) {
      state.activeTag = 'ALL';
      state.searchQuery = '';
      $('globalSearch').value = '';
      renderTagRail();
      renderMemoGrid();
      renderUrlGrid();
      updateSearchBadges();
    }
  };
}
