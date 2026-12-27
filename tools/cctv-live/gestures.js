function setupGestures() {
  const grid = $('player-grid');
  const excluded = 'button,input,select,a,.shared-controls,.settings-panel,.tile-actions';
  const contacts = new Set();
  let drag = null;
  let lastTap = null;
  let suppressClick = false;
  let lastTouch = -Infinity;

  // The first compatibility click after a swipe can be suppressed. Handle
  // a stationary tap on a player or drawer button exactly once, leaving scrolling,
  // search focus, mouse clicks and keyboard activation to the browser.
  let afterSwipe = false;
  let buttonTap = null;
  app.addEventListener(
    'touchstart',
    (e) => {
      const button = afterSwipe && isFull() && e.target.closest('button');
      afterSwipe = false;
      buttonTap = button && e.touches.length === 1 ? { button, start: e.touches[0] } : null;
    },
    { passive: true },
  );
  app.addEventListener(
    'touchmove',
    (e) => {
      const t = e.touches[0],
        start = buttonTap?.start;
      if (start && Math.hypot(t.clientX - start.clientX, t.clientY - start.clientY) > 10) buttonTap = null;
    },
    { passive: true },
  );
  app.addEventListener('touchcancel', () => (buttonTap = null));
  app.addEventListener(
    'touchend',
    (e) => {
      const tap = buttonTap;
      buttonTap = null;
      if (!tap || !e.cancelable || e.touches.length) return;
      const { button, start } = tap,
        t = e.changedTouches[0];
      if (
        start.identifier !== t.identifier ||
        Math.hypot(t.clientX - start.clientX, t.clientY - start.clientY) > 10
      )
        return;
      if (!button.contains(document.elementFromPoint(t.clientX, t.clientY))) return;
      e.preventDefault();
      button.click();
    },
    { passive: false },
  );

  function screenAt(target) {
    if (!grid.contains(target) || target.closest(excluded)) return null;
    return target.closest('.screen');
  }

  function reset() {
    drag = lastTap = null;
    afterSwipe = false;
    contacts.clear();
  }

  function start(e) {
    suppressClick = false;
    if (e.pointerType !== 'touch') {
      lastTap = null;
      lastTouch = -Infinity;
      return;
    }
    contacts.add(e.pointerId);
    const screen = screenAt(e.target);
    if (contacts.size > 1 || !screen || !settingsPanel.hidden) {
      suppressClick = contacts.size > 1;
      drag = lastTap = null;
      return;
    }

    // The phone fallback rotates the wall clockwise in portrait. Measure
    // gestures in the viewer's coordinates, relative to the touched tile.
    const rotated =
      $('player-wall').hasAttribute('data-tv-landscape') && matchMedia('(orientation: portrait)').matches;
    const tile = screen.getBoundingClientRect();
    const wall = grid.getBoundingClientRect();
    const fromRight = rotated ? wall.bottom - e.clientY : wall.right - e.clientX;
    drag = {
      id: e.pointerId,
      index: Number(screen.closest('.player-tile').dataset.slot),
      screen,
      rotated,
      full: isFull(),
      x: e.clientX,
      y: e.clientY,
      at: e.timeStamp,
      height: rotated ? tile.width : tile.height,
      width: rotated ? tile.height : tile.width,
      rightHalf: rotated ? e.clientY >= tile.top + tile.height / 2 : e.clientX >= tile.left + tile.width / 2,
      edge: fromRight <= 44,
    };
  }

  function adjustVolume(d, dy) {
    if (d.unavailable) return;
    if (d.startVolume === undefined) {
      selectPlayer(d.index);
      const video = active().video;
      d.startVolume = video.muted ? 0 : video.volume;
    }
    const value = Math.max(0, Math.min(1, d.startVolume - dy / Math.max(120, d.height * 0.8)));
    if (d.value === value) return;
    d.value = value;
    if (!setVolume(d.index, value)) {
      d.unavailable = true;
      showToast('请用设备音量键调节声音');
      return;
    }
    showControls();
    showToast(value === 0 ? '已静音' : '音量 ' + Math.round(value * 100) + '%');
  }

  function track(e) {
    const d = drag;
    if (!d || d.id !== e.pointerId) return;
    const end = e.type === 'pointerup';
    if (end) drag = null;
    if (d.full !== isFull() || players[d.index]?.screen !== d.screen) {
      drag = lastTap = null;
      return;
    }
    const dx = d.rotated ? e.clientY - d.y : e.clientX - d.x;
    const dy = d.rotated ? d.x - e.clientX : e.clientY - d.y;
    const x = Math.abs(dx),
      y = Math.abs(dy);
    if (d.moved || Math.hypot(x, y) > 12) {
      d.moved = true;
      lastTap = null;
      if (!d.full) return;
      suppressClick = true;
      if (end) afterSwipe = true;
      if (!d.axis) {
        if (x > y * 1.3) d.axis = 'horizontal';
        if (y > x * 1.3) d.axis = 'vertical';
      }
      if (d.axis === 'vertical' && d.rightHalf) adjustVolume(d, dy);
      if (end && d.axis === 'horizontal' && x >= Math.min(72, Math.max(44, d.width * 0.12)) && x > y * 1.2) {
        if (d.edge && dx < 0) {
          openSidebar('channels');
        } else {
          selectPlayer(d.index);
          stepChannel(dx < 0 ? 1 : -1);
        }
      }
      return;
    }
    if (!end) return;
    const now = e.timeStamp;
    if (now - d.at > 350) {
      lastTap = null;
    } else if (
      lastTap?.screen === d.screen &&
      lastTap.full === d.full &&
      now - lastTap.at < 320 &&
      Math.hypot(d.x - lastTap.x, d.y - lastTap.y) < 35
    ) {
      lastTap = null;
      suppressClick = true;
      toggleFullscreen();
    } else {
      lastTap = { screen: d.screen, full: d.full, x: d.x, y: d.y, at: now };
    }
  }

  document.addEventListener('pointerdown', start, true);
  document.addEventListener('pointermove', track, true);
  document.addEventListener(
    'pointerup',
    (e) => {
      if (!contacts.delete(e.pointerId)) return;
      lastTouch = performance.now();
      track(e);
    },
    true,
  );
  document.addEventListener(
    'pointercancel',
    (e) => {
      if (contacts.delete(e.pointerId)) drag = lastTap = null;
    },
    true,
  );
  // A native fullscreen event may arrive after the first tap in the new layout.
  // track() already rejects gestures that began in another fullscreen state.
  window.addEventListener('resize', reset);
  window.addEventListener('pagehide', reset);

  // Some browsers emit both mouse events and a double click after touch.
  grid.addEventListener(
    'click',
    (e) => {
      if (suppressClick && e.detail && performance.now() - lastTouch < 650) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  grid.addEventListener('dblclick', (e) => {
    if (!screenAt(e.target) || performance.now() - lastTouch < 650) return;
    toggleFullscreen();
  });
}
