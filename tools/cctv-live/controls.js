// The drawer and popover live outside the individual video tiles.
const app = document.querySelector('.app');
const wall = $('player-wall');
const sidebar = $('channel-sidebar');
const backdrop = $('sheet-backdrop');
let toastTimer;
function showToast(text) {
  const toast = $('toast');
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (toast.hidden = true), 1800);
}

function syncFullscreen() {
  const full = isFull();
  if (full !== wall.classList.contains('full-view')) {
    closeSidebar();
    closeSettings();
    wall.classList.toggle('full-view', full);
    if (full && isTVPhone() && !storage.get('swipeHint', false)) {
      showToast('左右滑换台 · 右侧上下滑调音量');
      storage.set('swipeHint', true);
    } else if (!full) $('toast').hidden = true;
    // Only descendants of the native fullscreen element are visible.
    if (full) wall.append(backdrop, sidebar);
    else wall.before(backdrop, sidebar);
    updateSheetPosition();
    showControls();
  }
  for (const id of ['wall-fullscreen', 'screen-fullscreen']) {
    const control = $(id);
    control.setAttribute('aria-pressed', String(full));
    control.title = full ? '退出全屏' : '全屏';
    control.setAttribute('aria-label', control.title);
  }
  updateSidebarButton();
}

function closeSettings() {
  settingsPanel.hidden = true;
  $('settings-toggle').setAttribute('aria-expanded', 'false');
  for (const p of players) p.tile.classList.remove('settings-open');
}
function openSettings() {
  closeSidebar();
  settingsPanel.hidden = false;
  active().tile.classList.add('settings-open');
  $('settings-toggle').setAttribute('aria-expanded', 'true');
  positionSettings();
  showControls();
}
function positionSettings() {
  if (settingsPanel.hidden || compactScreen() || isFull()) return;
  const anchor = $('settings-toggle').getBoundingClientRect();
  const { width, height } = settingsPanel.getBoundingClientRect();
  settingsPanel.style.setProperty(
    '--x',
    Math.max(10, Math.min(innerWidth - width - 10, anchor.right - width)) + 'px',
  );
  const top = anchor.top - height - 10;
  settingsPanel.style.setProperty(
    '--y',
    Math.max(10, Math.min(innerHeight - height - 10, top < 10 ? anchor.bottom + 8 : top)) + 'px',
  );
}
function showControls() {
  if (!compactReady) return;
  for (const p of players) p.tile.classList.toggle('controls-visible', p.index === activeIndex);
  clearTimeout(controlsTimer);
  controlsTimer = setTimeout(() => {
    if (settingsPanel.hidden && !compactControls.querySelector(':focus-visible'))
      active()?.tile.classList.remove('controls-visible');
  }, 3200);
}
function syncCompactControls() {
  if (!compactReady || !active()) return;
  const parent = pipWindow ? wall : active().screen;
  if (compactControls.parentElement !== parent) {
    closeSettings();
    parent.append(compactControls);
  }
  updateSheetPosition();
}
function updateSheetPosition() {
  if (isFull() || pipWindow || !compactScreen()) return;
  const bottom = $('player-grid').getBoundingClientRect().bottom;
  document.documentElement.style.setProperty(
    '--sheet-top',
    Math.max(52, Math.min(bottom, Math.round(innerHeight * 0.44), innerHeight - 280)) + 'px',
  );
}
function updateSidebarButton() {
  const visible =
    compactScreen() || isFull()
      ? app.classList.contains('drawer-open')
      : !app.classList.contains('sidebar-collapsed');
  $('sidebar-toggle').setAttribute('aria-expanded', String(visible));
  $('sidebar-toggle').title = visible ? '收起频道栏' : '展开频道栏';
  $('quick-channels').setAttribute('aria-expanded', String(visible));
}
function openSidebar(next = 'channels') {
  drawerReturn = settingsPanel.contains(document.activeElement)
    ? $('settings-toggle')
    : document.activeElement;
  closeSettings();
  if (compactScreen() || isFull()) {
    app.classList.add('drawer-open');
    sidebar.setAttribute('role', 'dialog');
    sidebar.setAttribute('aria-modal', 'true');
    updateSheetPosition();
    $('close-sidebar').focus({ preventScroll: true });
  } else app.classList.remove('sidebar-collapsed');
  setTab(next);
  if (next === 'channels') revealSelectedChannel();
  updateSidebarButton();
}
function closeSidebar() {
  if (!app.classList.contains('drawer-open')) return;
  app.classList.remove('drawer-open');
  sidebar.removeAttribute('role');
  sidebar.removeAttribute('aria-modal');
  if (drawerReturn?.isConnected) drawerReturn.focus({ preventScroll: true });
  drawerReturn = null;
  showControls();
  updateSidebarButton();
}
function syncSmallScreenLayout() {
  if (!compactScreen() && !isFull()) closeSidebar();
  positionSettings();
  updateSheetPosition();
  updateSidebarButton();
}
function revealSelectedChannel() {
  const list = $('channel-list'),
    row = list.querySelector('.selected');
  if (!row || !list.clientHeight) return;
  const offset = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  if (offset < 0 || offset + row.offsetHeight > list.clientHeight)
    list.scrollTop += offset - (list.clientHeight - row.offsetHeight) / 2;
}
function stepChannel(delta) {
  // Stay in the visible list, skipping channels that require leaving the viewer.
  const list = visibleChannels().filter((c) => !c.externalOnly && c.sources.some(canResolve));
  const i = list.findIndex((c) => c.id === active().channel.id);
  if (!list.length || (list.length === 1 && i === 0)) {
    showToast('当前列表没有其他可播放频道');
    return;
  }
  const next = i === -1 ? (delta > 0 ? 0 : list.length - 1) : (i + delta + list.length) % list.length;
  active().load(list[next]);
  showToast(list[next].name);
  showControls();
}
function togglePlay(p) {
  if (p.state === 'loading' || p.state === 'buffering') p.cancel();
  else if (p.state === 'playing') p.pause();
  else if (p.state === 'error' || p.state === 'stopped') p.retry();
  else p.play();
  showControls();
}
function renderTileActions(p) {
  if (!p.actions) {
    const node = $('tile-actions').content.firstElementChild.cloneNode(true);
    p.screen.append(node);
    p.actions = node;
    node.addEventListener('click', (e) => {
      const action = e.target.closest('[data-action]')?.dataset.action;
      if (!action) return;
      selectPlayer(p.index);
      if (action === 'play') togglePlay(p);
      if (action === 'line') {
        openSettings();
        $('line-source').focus({ preventScroll: true });
      }
      if (action === 'channels') openSidebar();
    });
  }
  const node = p.actions;
  node.hidden = p.state === 'playing';
  if (node.hidden) return;
  const official = p.channel.externalOnly;
  const waiting = ['loading', 'buffering'].includes(p.state);
  const error = p.state === 'error';
  const label = waiting ? '取消' : error ? '重试' : p.state === 'paused' ? '继续播放' : '播放';
  const play = node.querySelector('[data-action="play"]');
  play.hidden = !!official;
  play.querySelector('svg').toggleAttribute('hidden', waiting);
  play.querySelector('span').textContent = label;
  play.setAttribute('aria-label', label + ' · ' + p.channel.name);
  const link = node.querySelector('a');
  link.hidden = !official;
  if (official) link.href = p.channel.officialUrl;
  const lines = p.channel.sources.filter(canResolve).length;
  node.querySelector('[data-action="line"]').hidden = !error || lines < 2;
  node.querySelector('[data-action="channels"]').hidden = !error || lines >= 2;
  const status = node.querySelector('.action-status');
  status.textContent = official
    ? '此频道需要前往官网观看'
    : error || waiting
      ? p.message || statuses[p.state]
      : p.state === 'stopped'
        ? '已停止播放'
        : p.state === 'paused'
          ? '已暂停'
          : p.channel.name;
  status.title = status.textContent;
}
function renderSummary() {
  if (!compactReady || !active()) return;
  $('summary-retry').hidden = !programmeFailed || programmeChannel !== active().channel.id;
  const ch = active().channel,
    badge = $('summary-badge');
  if (badge) {
    badge.textContent = ch.groupIds.includes('satellite') ? '卫视' : ch.shortCode;
  }
  $('summary-channel').textContent = ch.groupIds.includes('satellite') ? ch.name : ch.displayName;
  const valid = programmeChannel === ch.id,
    items = valid ? programmeItems : [],
    now = Date.now() / 1000,
    current = items.find((p) => p.start <= now && p.end > now),
    next = items.find((p) => p.start > now);
  $('now-programme').textContent =
    current?.title || (valid ? programmeMessage : '正在获取节目单…') || '当前时段暂无节目预告';
  $('programme-time').textContent = current ? timeText(current.start) + ' — ' + timeText(current.end) : '';
  const progWrap = $('programme-progress'),
    progBar = $('programme-progress-bar');
  if (progWrap && progBar) {
    if (current && current.end > current.start) {
      const pct = Math.max(
        4,
        Math.min(100, Math.round(((now - current.start) / (current.end - current.start)) * 100)),
      );
      progWrap.hidden = false;
      progBar.style.width = pct + '%';
    } else {
      progWrap.hidden = true;
      progBar.style.width = '0%';
    }
  }
  $('next-programme').textContent = next ? '接下来  ' + timeText(next.start) + '  ' + next.title : '';
  $('next-programme').hidden = !next;
}

function setupCompact() {
  compactReady = true;
  $('sidebar-toggle').onclick = () => {
    if (compactScreen()) return openSidebar();
    app.classList.toggle('sidebar-collapsed');
    updateSidebarButton();
  };
  $('close-sidebar').onclick = closeSidebar;
  backdrop.onclick = closeSidebar;
  $('change-channel').onclick = $('quick-channels').onclick = () => openSidebar();
  $('summary-epg').onclick = $('settings-epg').onclick = () => openSidebar('epg');
  $('summary-retry').onclick = () => loadProgramme(active().channel);
  $('screen-fullscreen').onclick = toggleFullscreen;
  $('settings-close').onclick = () => {
    closeSettings();
    $('settings-toggle').focus({ preventScroll: true });
    showControls();
  };
  $('settings-toggle').onclick = () => (settingsPanel.hidden ? openSettings() : closeSettings());
  for (const b of document.querySelectorAll('[data-filter]')) {
    b.onclick = () => {
      if (channelFilter !== b.dataset.filter) $('search').value = '';
      channelFilter = b.dataset.filter;
      for (const x of document.querySelectorAll('[data-filter]'))
        x.setAttribute('aria-pressed', String(x === b));
      renderChannels();
      $('channel-list').scrollTop = 0;
    };
  }
  const grid = $('player-grid');
  let pointerSelected = null;
  grid.addEventListener('pointerdown', () => (pointerSelected = activeIndex), { capture: true });
  grid.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'touch' && e.target.closest('.player-tile') === active()?.tile) showControls();
  });
  grid.addEventListener('click', (e) => {
    if (e.target.closest('button,input,select,a,.tile-actions,.settings-panel,.shared-controls')) return;
    const tile = e.target.closest('.player-tile');
    if (!tile) return;
    const index = Number(tile.dataset.slot);
    selectPlayer(index);
    if (['idle', 'stopped'].includes(active().state)) {
      togglePlay(active());
    } else if (
      e.pointerType === 'touch' &&
      pointerSelected === index &&
      tile.classList.contains('controls-visible') &&
      settingsPanel.hidden
    ) {
      tile.classList.remove('controls-visible');
      clearTimeout(controlsTimer);
    } else showControls();
  });
  document.addEventListener('pointerdown', (e) => {
    if (
      !settingsPanel.hidden &&
      !settingsPanel.contains(e.target) &&
      !$('settings-toggle').contains(e.target)
    )
      closeSettings();
  });
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'Escape' && (!settingsPanel.hidden || app.classList.contains('drawer-open'))) {
        e.preventDefault();
        if (!settingsPanel.hidden) $('settings-close').click();
        else closeSidebar();
      }
      if (e.key === 'Tab' && app.classList.contains('drawer-open')) {
        const focusable = [...sidebar.querySelectorAll('button,input,select,[tabindex="0"]')].filter(
          (el) => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length,
        );
        if (!focusable.length) return;
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    },
    true,
  );
  window.addEventListener('resize', () => {
    syncSmallScreenLayout();
    if (compactScreen()) ensureProgramme();
  });
  window.addEventListener('scroll', positionSettings, { passive: true });
  window.addEventListener('pagehide', () => {
    clearTimeout(controlsTimer);
    clearTimeout(toastTimer);
    $('toast').hidden = true;
  });
  syncCompactControls();
  showControls();
}
