import { bundledMark } from '../../platform/brands.js';
import { $, esc } from '../../ui/dom.js';
import { TONES, resolveIconMeta, hydrateFavicons } from '../../platform/icons.js';
import { data, state } from '../../app/store.js';
import { displayHost, resolveLink, listLinkEndpoints } from './links.js';
import { openEnvPopover } from './quick-menu.js';
import { openLinkDialog } from './link-editor.js';

export function renderGroupTabs() {
  const groups = [];
  const seen = new Set();
  for (const l of data.links) {
    const g = (l.group || '常用').trim() || '常用';
    if (!seen.has(g)) {
      seen.add(g);
      groups.push(g);
    }
  }
  if (state.activeGroup !== 'ALL' && !seen.has(state.activeGroup)) state.activeGroup = 'ALL';
  const host = $('groupTabs');
  host.hidden = data.links.length === 0;
  host.innerHTML =
    '<button type="button" class="group-tab' +
    (state.activeGroup === 'ALL' ? ' active' : '') +
    '" data-group="ALL">全部 (' +
    data.links.length +
    ')</button>' +
    groups
      .map(
        (g) =>
          '<button type="button" class="group-tab' +
          (state.activeGroup === g ? ' active' : '') +
          '" data-group="' +
          esc(g) +
          '">' +
          esc(g) +
          '</button>',
      )
      .join('');

  const dl = $('groupSuggestions');
  if (dl) {
    const defaults = ['常用', '自托管', 'AI / 模型', '开发', '金融', '下载'];
    const merged = Array.from(new Set([...defaults, ...groups]));
    dl.innerHTML = merged.map((g) => '<option value="' + esc(g) + '"></option>').join('');
  }
}

export function renderUrlGrid() {
  const q = state.searchQuery.trim().toLowerCase();
  const list = data.links.filter((link) => {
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
  state.lastUrlMatchCount = list.length;

  const grid = $('urlGrid');
  if (!list.length) {
    grid.innerHTML = data.links.length
      ? '<div class="empty-state">当前筛选下没有匹配的网址</div>'
      : '<button class="add-key">＋ 添加网址</button>';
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
        '<button type="button" class="u-edit-btn" data-edit-link="' +
        esc(link.id) +
        '" title="编辑网址" aria-label="编辑网址"><i class="fa-solid fa-pen"></i></button>' +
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
  hydrateFavicons(grid);
}

export function bindBoard() {
  const face = document.querySelector('.clock-face');
  face.onclick = () => {
    const open = $('urlBoardSection').classList.toggle('show-tools');
    face.setAttribute('aria-expanded', String(open));
    if (!open && state.boardCollapsed) $('toggleBoardBtn').click();
  };
  // Board Collapse (only active when both modules are shown together)
  $('toggleBoardBtn').onclick = () => {
    if (state.activeView !== 'all') return;
    state.boardCollapsed = !state.boardCollapsed;
    $('toggleBoardBtn').setAttribute('aria-expanded', String(!state.boardCollapsed));
    $('urlBoardBody').hidden = state.boardCollapsed;
  };

  // Group Tabs
  $('groupTabs').onclick = (e) => {
    const btn = e.target.closest('[data-group]');
    if (!btn) return;
    state.activeGroup = btn.dataset.group;
    renderGroupTabs();
    renderUrlGrid();
  };
  // Add Link
  $('addLinkBtn').onclick = () => openLinkDialog(null);

  // URL Grid delegation
  const grid = $('urlGrid');
  function reveal(tile) {
    openEnvPopover(tile.dataset.linkId, tile);
  }
  grid.oncontextmenu = (e) => {
    const tile = e.target.closest('.url-tile');
    if (tile) {
      e.preventDefault();
      reveal(tile);
    }
  };
  let hold, held;
  grid.onpointerdown = (e) => {
    const tile = e.target.closest('.url-tile');
    held = false;
    if (!tile || e.button !== 0) return;
    hold = setTimeout(() => {
      held = true;
      reveal(tile);
    }, 550);
  };
  grid.onpointerup = grid.onpointercancel = grid.onpointerleave = () => clearTimeout(hold);
  grid.addEventListener(
    'click',
    (e) => {
      if (held) {
        e.preventDefault();
        e.stopImmediatePropagation();
        held = false;
      }
    },
    true,
  );
  $('urlGrid').onclick = (e) => {
    if (e.target.closest('.add-key')) return openLinkDialog(null);
    const popBtn = e.target.closest('[data-open-env-pop]');
    if (popBtn) {
      e.preventDefault();
      e.stopPropagation();
      openEnvPopover(popBtn.dataset.openEnvPop, popBtn);
      return;
    }
    const editBtn = e.target.closest('[data-edit-link]');
    if (editBtn) {
      e.preventDefault();
      e.stopPropagation();
      openLinkDialog(editBtn.dataset.editLink);
    }
  };
}
