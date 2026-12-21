import { outline } from '../../ui/outline.js';
import { bindBatch, toggleTile, syncBatch } from './batch.js';
import { bindGroups } from './groups.js';
export { renderGroupTabs } from './groups.js';
import { bundledMark } from '../../platform/brands.js';
import { bindItemEditing, syncTargets } from '../../ui/edit-mode.js';
import { $, esc } from '../../ui/dom.js';
import { TONES, faMarkup, resolveIconMeta, hydrateFavicons } from '../../platform/icons.js';
import { data, networks, state, viewPrefs, saveViewPrefs } from '../../app/store.js';
import { resolveLink } from './links.js';
import { linkMenu, recentLinks } from './link-menu.js';
import { bindTileDrag } from './organize.js';
import { openLinkDialog } from './link-editor.js';

export function renderUrlGrid() {
  const q = state.searchQuery.trim().toLowerCase();
  const recent = recentLinks();
  const list = data.links.filter((link) => {
    if (state.linkView === 'recent' && !recent.includes(link.id)) return false;
    if (state.linkView === 'pin' && !link.pinned) return false;
    const g = (link.group || '常用').trim() || '常用';
    if (state.activeGroup !== 'ALL' && g !== state.activeGroup) return false;
    if (!q) return true;
    const allUrls = [link.defaultUrl || '', ...Object.values(link.envUrls || {})]
      .join(' ')
      .toLowerCase();
    return (
      (link.title || '').toLowerCase().includes(q) ||
      (link.description || '').toLowerCase().includes(q) || g.toLowerCase().includes(q) || allUrls.includes(q)
    );
  });
  list.sort(state.linkView === 'recent'
    ? (a, b) => recent.indexOf(a.id) - recent.indexOf(b.id)
    : (a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  state.lastUrlMatchCount = list.length;

  const grid = $('urlGrid');
  const editor = $('linkDialog');
  if (grid.contains(editor)) {
    if (editor.open) grid.before(editor);
    else $('overlays').append(editor);
  }
  const label = state.activeGroup !== 'ALL' ? state.activeGroup :
    { all: '全部网址', pin: '置顶', recent: '最近访问' }[state.linkView];
  $('linkHeading').innerHTML = esc(label) + ' <small>' + list.length + '</small>';
  $('urlBoardSection').classList.toggle('blank', !data.links.length);
  const controls = document.querySelector('.board-right .edit-controls');
  if (!controls.contains($('addLinkBtn'))) controls.append($('addLinkBtn'));
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = data.links.length ? '当前筛选下没有匹配的网址' : '点击右上角的 ＋ 添加第一个网址';
    if (!q && state.linkView !== 'all') empty.textContent =
      state.linkView === 'pin' ? '长按网址即可置顶' : '打开过的网址会显示在这里';
    if (!data.links.length) {
      empty.innerHTML = `<svg viewBox="0 0 160 110" width="154" fill="none" stroke="currentColor" stroke-width="1.6">
        <path d="M9 99h142M42 62l9-51 66 6-6 43M60 24l40 4M58 32l28 3" opacity=".4"/>
        <path d="M29 95l-8-51h35l7 8h67l-8 43zM29 95l5-38h99l-11 38z" fill="var(--primary-soft)"/>
        <path d="M94 68h14v17l-7-5-7 5zM24 13v16M16 21h16M143 53v12M137 59h12"/></svg>
        <h2>还没有收藏网址</h2><button id="importEmpty">从备份导入</button>`;
      empty.lastElementChild.before($('addLinkBtn'));
      empty.lastElementChild.onclick = () => $('importJsonBtn').click();
    }
    grid.replaceChildren(empty);
    syncBatch(true);
    return;
  }

  grid.innerHTML = list
    .map((link) => {
      const res = resolveLink(link, networks, state.activeEnv);
      const target =
        res.url === '#'
          ? 'aria-disabled="true"'
          : 'href="' + esc(res.url) + '" target="_blank" rel="noopener noreferrer"';
      const tone = TONES.includes(link.color) ? link.color : 'blue';
      const iconMeta = resolveIconMeta(link, res.url);
      const mark = bundledMark(link, link.defaultUrl) || bundledMark(link, res.url);
      const favAttr =
        !mark && iconMeta.favicons.length
          ? ' data-favicons="' + esc(JSON.stringify(iconMeta.favicons)) + '"'
          : '';

      return (
        '<article class="url-tile" data-link-id="' +
        esc(link.id) +
        '">' +
        '<span class="drag-zone" aria-hidden="true"></span>' +
        (link.pinned ? '<i class="fa-solid fa-thumbtack pin-mark" aria-label="已置顶"></i>' : '') +
        '<a class="url-tile-link" ' +
        target +
        ' title="' +
        esc([link.title, link.description, res.url].filter(Boolean).join('\n')) +
        '">' +
        '<span class="u-ico tone-' +
        esc(tone) +
        '"' +
        favAttr +
        '>' +
        (mark || faMarkup(iconMeta.faIcon)) +
        '</span>' +
        '<span class="u-txt"><strong>' + esc(link.title) + '</strong>' +
        (link.description ? '<span class="intro">' + esc(link.description) + '</span>' : '') +
        '<small class="link-host">' + esc(res.url) + '</small>' +
        '</span></a>' +
        '<button class="link-more" aria-label="' + esc(link.title) + ' 的更多操作" aria-haspopup="dialog">' +
        '<i class="fa-solid fa-ellipsis" aria-hidden="true"></i></button></article>'
      );
    })
    .join('');
  if (editor.open && editor.classList.contains('inline-link')) {
    const tile = [...grid.children].find(el => el.dataset.linkId === $('linkIdInput').value);
    if (tile) tile.after(editor);
    else grid.prepend(editor);
  }
  syncTargets(grid, 'nav');
  syncBatch(true);
  hydrateFavicons(grid);
}

function applyLinkLayout() {
  const list = viewPrefs.linkLayout === 'list';
  const button = $('linkLayout');
  $('urlGrid').dataset.layout = viewPrefs.linkLayout;
  button.innerHTML = outline(list ? 'list' : 'grid');
  button.title = list ? '切换到图标模式' : '切换到列表模式';
  button.setAttribute('aria-label',button.title);
}

export function bindBoard() {
  bindBatch();
  applyLinkLayout();
  $('linkLayout').onclick = () => {
    viewPrefs.linkLayout = viewPrefs.linkLayout === 'list' ? 'grid' : 'list';
    applyLinkLayout();
    saveViewPrefs();
  };
  bindGroups(renderUrlGrid);
  // Add Link
  $('addLinkBtn').onclick = () => openLinkDialog(null);

  // URL Grid delegation
  const grid = $('urlGrid');
  bindTileDrag(grid);
  grid.addEventListener('click', (event) => {
    const more = event.target.closest('.link-more');
    if (more) linkMenu(more.closest('article').dataset.linkId);
  });
  bindItemEditing(grid, 'nav', toggleTile,
    (tile) => linkMenu(tile.dataset.linkId));
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href]');
    const id = anchor?.closest('[data-link-id]')?.dataset.linkId;
    if (!id || event.defaultPrevented) return;
    try {
      sessionStorage.setItem('nav-recent', JSON.stringify([id, ...recentLinks().filter((x) => x !== id)].slice(0, 30)));
    } catch { /* Browsing still works when device history is unavailable. */ }
  });
}
