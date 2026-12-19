import { bindGroups } from './groups.js';
export { renderGroupTabs } from './groups.js';
import { bundledMark } from '../../platform/brands.js';
import { bindItemEditing, syncTargets } from '../../ui/edit-mode.js';
import { $, esc } from '../../ui/dom.js';
import { TONES, resolveIconMeta, hydrateFavicons } from '../../platform/icons.js';
import { data, state } from '../../app/store.js';
import { displayHost, resolveLink, listLinkEndpoints } from './links.js';
import { openEnvPopover } from './quick-menu.js';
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
      (link.title || '').toLowerCase().includes(q) || g.toLowerCase().includes(q) || allUrls.includes(q)
    );
  });
  list.sort(state.linkView === 'recent'
    ? (a, b) => recent.indexOf(a.id) - recent.indexOf(b.id)
    : (a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  state.lastUrlMatchCount = list.length;

  const grid = $('urlGrid');
  if (!list.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = data.links.length ? '当前筛选下没有匹配的网址' : '还没有网址';
    if (!q && state.linkView !== 'all') empty.textContent =
      state.linkView === 'pin' ? '长按网址即可置顶' : '打开过的网址会显示在这里';
    grid.replaceChildren(empty);
    return;
  }

  grid.innerHTML = list
    .map((link) => {
      const res = resolveLink(link, data.envs, state.activeEnv);
      const target =
        res.url === '#'
          ? 'aria-disabled="true"'
          : 'href="' + esc(res.url) + '" target="_blank" rel="noopener noreferrer"';
      const endpoints = listLinkEndpoints(link, data.envs, state.activeEnv);
      const multi = endpoints.length > 1;
      const tone = TONES.includes(link.color) ? link.color : 'blue';
      const iconMeta = resolveIconMeta(link, res.url);
      const envTone = res.matched ? res.envColor : 'slate';
      const chipLabel = multi ? res.envName + ' ▾' : res.envName;
      const mark = bundledMark(link, link.defaultUrl) || bundledMark(link, res.url);
      const favAttr =
        !mark && iconMeta.favicons.length
          ? ' data-favicons="' + esc(JSON.stringify(iconMeta.favicons)) + '"'
          : '';

      return (
        '<article class="url-tile' +
        (multi ? ' multi-endpoint' : '') +
        (res.matched ? ' env-matched tone-' + esc(envTone) : '') +
        '" data-link-id="' +
        esc(link.id) +
        '">' +
        (link.pinned ? '<i class="fa-solid fa-thumbtack pin-mark" aria-label="已置顶"></i>' : '') +
        '<a class="url-tile-link" ' +
        target +
        ' title="' +
        esc(link.title + ' · ' + res.url) +
        '">' +
        '<span class="u-ico tone-' +
        esc(tone) +
        '"' +
        favAttr +
        '>' +
        (mark || '<i class="fa-solid fa-' + esc(iconMeta.faIcon) + '" aria-hidden="true"></i>') +
        '</span>' +
        '<span class="u-txt"><strong class="' +
        (link.title.length > 10 ? 'wide-title' : '') +
        '">' +
        esc(link.title) +
        '</strong><span class="u-host">' +
        esc(displayHost(res.url)) +
        '</span></span>' +
        '</a>' +
        '<div class="u-right">' +
        (multi
          ? '<button type="button" class="env-chip clickable tone-' +
            esc(envTone) +
            '" data-open-env-pop="' +
            esc(link.id) +
            '" title="点击直开其他环境">' +
            esc(chipLabel) +
            '</button>'
          : '<span class="env-chip tone-' + esc(envTone) + '">' + esc(chipLabel) + '</span>') +
        '</div>' +
        '</article>'
      );
    })
    .join('');
  if (!q)
    grid.insertAdjacentHTML(
      'beforeend',
      '<button class="add-key" title="添加网址" aria-label="添加网址"><i class="fa-solid fa-plus"></i></button>',
    );
  syncTargets(grid, 'nav');
  hydrateFavicons(grid);
}

export function bindBoard() {
  bindGroups(renderUrlGrid);
  // Add Link
  $('addLinkBtn').onclick = () => openLinkDialog(null);

  // URL Grid delegation
  const grid = $('urlGrid');
  bindTileDrag(grid);
  bindItemEditing(grid, 'nav', (tile) => openLinkDialog(tile.dataset.linkId),
    (tile) => linkMenu(tile.dataset.linkId));
  document.addEventListener('click', (event) => {
    const anchor = event.target.closest('a[href]');
    const id = anchor?.closest('[data-link-id]')?.dataset.linkId;
    if (!id || event.defaultPrevented) return;
    try {
      sessionStorage.setItem('nav-recent', JSON.stringify([id, ...recentLinks().filter((x) => x !== id)].slice(0, 30)));
    } catch { /* Browsing still works when device history is unavailable. */ }
  });
  $('urlGrid').onclick = (e) => {
    if (e.target.closest('.add-key')) return openLinkDialog(null);
    const popBtn = e.target.closest('[data-open-env-pop]');
    if (popBtn) {
      e.preventDefault();
      e.stopPropagation();
      openEnvPopover(popBtn.dataset.openEnvPop, popBtn);
      return;
    }
  };
}
