// Shared by Live TV and the two standalone HTML television tools.
function isTVPhone() {
  return Math.min(innerWidth, innerHeight) <= 760 &&
    (navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches);
}

function phoneFullscreen(stage, button, changed = () => {}) {
  const root = document.documentElement;
  const nativeElement = () => document.fullscreenElement || document.webkitFullscreenElement;
  const originalLabel = button.getAttribute('aria-label') || '全屏';
  const originalTitle = button.title || originalLabel;
  let session = null;

  function paint(active) {
    root.classList.toggle('tv-watching', active);
    stage.toggleAttribute('data-tv-landscape', active);
    button.title = active ? '退出全屏' : originalTitle;
    button.setAttribute('aria-label', active ? '退出全屏' : originalLabel);
    button.setAttribute('aria-pressed', String(active));
    changed(active);
  }
  function exitNative() {
    if (nativeElement() !== root) return;
    const exit = document.exitFullscreen || document.webkitExitFullscreen;
    try { exit?.call(document)?.catch(() => {}); } catch {}
  }
  function leave() {
    const current = session;
    if (!current) return;
    session = null;
    paint(false);
    if (current.locked) {
      try { screen.orientation.unlock(); } catch {}
    }
    if (current.requested) exitNative();
  }
  async function lock(current) {
    if (!screen.orientation?.lock || current.attempted) return;
    current.attempted = true;
    try {
      await screen.orientation.lock('landscape');
      if (session === current) current.locked = true;
      else if (!session) screen.orientation.unlock();
    } catch { /* Portrait CSS also covers orientation locks denied in a sandbox. */ }
  }
  function sync() {
    if (!session) return;
    if (nativeElement() === root) {
      session.native = true;
      lock(session);
    } else if (session.native) leave();
  }
  async function enter(current) {
    // Fullscreen elements cannot themselves be rotated. Keep the video, its
    // controls and multi-view grid together inside the fullscreen root.
    const request = root.requestFullscreen || root.webkitRequestFullscreen;
    if (request && !nativeElement()) {
      current.requested = true;
      try { await request.call(root); } catch { /* Keep in-page mode. */ }
    }
    if (session !== current) {
      if (!session && current.requested) exitNative();
      return;
    }
    sync();
    if (session === current) lock(current);
  }
  for (const event of ['fullscreenchange', 'webkitfullscreenchange']) {
    document.addEventListener(event, sync);
  }
  window.addEventListener('pagehide', leave);
  document.addEventListener('keydown', event => {
    if (session && event.key === 'Escape' && !event.defaultPrevented) {
      event.preventDefault();
      leave();
    }
  });
  return function toggle() {
    if (session) leave();
    else {
      if (!isTVPhone() || nativeElement() === stage) return false;
      session = {};
      paint(true);
      enter(session);
    }
    return true;
  };
}
