import { $, esc } from '../../ui/dom.js';
import { TONES } from '../../platform/icons.js';
import { data, state } from '../../app/store.js';
import { renderUrlGrid } from '../navigation/board.js';

const PRESET_TAGS = ['服务器', '模型', '下载', '定时任务', '临时', '备忘'];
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
  if (fixed[tag]) return fixed[tag];
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return TONES[h % TONES.length];
}

export function parseTags(content) {
  const re = /(?:^|[\s,，;；(（\[【])#([\u4e00-\u9fa5A-Za-z0-9_./-]{1,24})/g;
  const found = [];
  const seen = new Set();
  let m;
  while ((m = re.exec(String(content || ''))) !== null) {
    const name = m[1].replace(/[.,;:!?。，；：！？]+$/, '');
    if (name && !seen.has(name)) {
      seen.add(name);
      found.push(name);
    }
  }
  return found;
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

function computeTagStats() {
  const counts = new Map();
  let totalActive = 0;
  let pinnedCount = 0;
  let archivedCount = 0;
  for (const n of data.notes) {
    if (n.archived) {
      archivedCount++;
      continue;
    }
    totalActive++;
    if (n.pinned) pinnedCount++;
    for (const tg of parseTags(n.content)) {
      counts.set(tg, (counts.get(tg) || 0) + 1);
    }
  }
  const sortedTags = Array.from(counts.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'),
  );
  return { totalActive, pinnedCount, archivedCount, sortedTags };
}

export function renderTagRail() {
  const { totalActive, pinnedCount, archivedCount, sortedTags } = computeTagStats();
  const host = $('tagRail');
  const item = (key, label, count, dotTone, iconHtml) =>
    '<button type="button" class="tag-btn' +
    (state.activeTag === key ? ' active' : '') +
    '" data-filter-tag="' +
    esc(key) +
    '">' +
    '<span class="tag-btn-left">' +
    (iconHtml || '<span class="tag-dot dot-' + esc(dotTone || 'blue') + '"></span>') +
    '<span class="tag-btn-label">' +
    esc(label) +
    '</span>' +
    '</span>' +
    '<span class="tag-count">' +
    count +
    '</span>' +
    '</button>';

  const tagButtons = sortedTags.map(([tg, c]) => item(tg, '#' + tg, c, tagTone(tg))).join('');
  host.innerHTML =
    '<div class="rail-section-label"><i class="fa-solid fa-tag"></i> 标签</div>' +
    '<div class="tag-rail-list">' +
    item('ALL', '全部记录', totalActive, 'blue') +
    tagButtons +
    item('PINNED', '已置顶', pinnedCount, '', '<i class="fa-solid fa-thumbtack fa-xs"></i>') +
    item('ARCHIVED', '已归档', archivedCount, '', '<i class="fa-solid fa-box-archive fa-xs"></i>') +
    '</div>';

  // Quick tags in composer
  const mergedQuick = Array.from(new Set([...PRESET_TAGS, ...sortedTags.map(([tg]) => tg)]));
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
    $('tagRail').querySelector('.active')?.classList.remove('active');
    btn.classList.add('active');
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
