// A single authenticated document, at most three views. SSR stays in memory.
// Keep the shared header, account, sync workers and listeners mounted once.
(function () {
  'use strict';
  const initial = document.querySelector('body > [data-workspace-view]');
  const binding = 'script[data-member][src^="/static/js/local-first.js"]';
  const member = Number(document.querySelector(binding)?.dataset.member);
  const build = document.currentScript.dataset.workspaceBuild;
  const local = window.BookStarkLocal;
  if (!initial || !local || !member || window.top !== window || window.BookStarkRoom) return;

  const first = initial.dataset.workspaceView;
  const views = new Map([[first, {root:initial, title:document.title}]]);
  const positions = new Map();
  let rootHome = first === 'home' && location.pathname === '/';
  let current = first, stopped = false, unavailable = false, pending, mounting, activation = 0;
  const owner = local.ready.then(async id => {
    const active = await local.active();
    return id === member && active?.member_id === member && active.epoch || null;
  }).catch(() => null);

  // IDs, commands, public pages, login, tools and editor URLs retain normal
  // server navigation. "/" can also be a public feed, never assume it's home.
  function route(href) {
    const url = new URL(href, location.href);
    if (url.origin !== location.origin || url.username || url.password || url.hash) return;
    const path = url.pathname;
    if ((path === '/home' || path === '/') && !url.search)
      return {view:'home', url};
    if (path === '/bookmarks' && (!url.search || /^\?panel=(adv|tags)$/.test(url.search)))
      return {view:'bookmarks', url};
    if (path === '/notes' && (!url.search || /^\?tab=(notes|tasks|articles)$/.test(url.search)))
      return {view:'notes', tab:url.searchParams.get('tab') || 'notes', url};
  }
  if (!route(location.href)) return;

  function stop() {
    stopped = true;
    pending?.abort();
    for (const view of views.values()) view.root.hidden = true;
    views.clear();
  }
  function retire() {
    if (stopped) return;
    stop();
    location.replace('/login');
  }
  async function sameOwner() {
    const epoch = await owner;
    if (!epoch || stopped) return false;
    const active = await local.active();
    if (active?.member_id !== member || active.epoch !== epoch) {
      retire();
      return false;
    }
    return !stopped;
  }
  window.addEventListener('bs:local-change', event => {
    const state = event.detail?.state;
    if (state === 'locked') retire();
    if (state === 'auth') unavailable = true;
    if (state === 'synced') unavailable = false;
  });
  // A different tab may switch accounts while this one is in the BFCache.
  function veil() { document.body.setAttribute('data-checking-workspace', ''); }
  async function reveal() {
    if (document.hidden || stopped || !document.body.hasAttribute('data-checking-workspace')) return;
    try {
      if (await owner && !await sameOwner()) return;
      if (!stopped && !document.hidden) document.body.removeAttribute('data-checking-workspace');
    } catch (_) { retire(); }
  }
  window.addEventListener('pagehide', () => {
    pending?.abort();
    pending = null;
    document.body.removeAttribute('data-workspace-loading');
    veil();
  });
  window.addEventListener('pageshow', event => {
    if (stopped && event.persisted) location.replace('/login');
    else reveal();
  });
  document.addEventListener('visibilitychange', () => document.hidden ? veil() : reveal());

  const styles = new Map(Array.from(document.querySelectorAll('link[rel="stylesheet"]'), el => [el.href, Promise.resolve()]));
  const scripts = new Set(Array.from(document.scripts, el => el.src));
  function load(element) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Workspace asset timeout')), 4500);
      element.onload = () => { clearTimeout(timer); resolve(); };
      element.onerror = () => { clearTimeout(timer); reject(Error('Workspace asset unavailable')); };
      document.head.append(element);
    });
  }
  async function prepare(dest, signal) {
    const response = await fetch(dest.url, {
      signal, cache:'no-store', redirect:'error', credentials:'same-origin',
      headers:{'X-BookStark-Navigation':'view'}
    });
    if (!response.ok || response.url !== dest.url.href ||
        response.headers.get('X-BookStark-View') !== dest.view + '-v1' ||
        !response.headers.get('Content-Type')?.startsWith('text/html')) throw Error('Unexpected page');
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const root = doc.querySelector('body > [data-workspace-view]');
    if (!root || root.dataset.workspaceView !== dest.view ||
        doc.documentElement.lang !== document.documentElement.lang ||
        doc.querySelector('script[data-workspace-build]')?.dataset.workspaceBuild !== build ||
        Number(doc.querySelector(binding)?.dataset.member) !== member) throw Error('Page context changed');
    // The brand goes to the account's configured start page. Reuse /home for
    // it only once the server has actually resolved "/" to a personal home.
    if (dest.url.pathname === '/') rootHome = true;
    const deps = [], css = [], inline = [];
    for (const asset of doc.querySelectorAll('[data-workspace-asset]')) {
      if (asset.matches('style')) {
        inline.push(asset);
        continue;
      }
      const url = new URL(asset.getAttribute('src') || asset.getAttribute('href'), location.origin);
      if (url.origin !== location.origin) throw Error('Unexpected asset origin');
      if (asset.matches('link[rel=stylesheet]') && url.pathname.startsWith('/static/css/')) {
        if (!styles.has(url.href)) {
          const link = document.createElement('link');
          link.href = url.href;
          link.rel = 'stylesheet';
          styles.set(url.href, load(link));
        }
        css.push(styles.get(url.href));
      } else if (asset.matches('script[src]') && url.pathname.startsWith('/static/js/')) {
        if (!scripts.has(url.href)) deps.push(url.href);
      } else throw Error('Unexpected asset');
    }
    // Assistant assets can be inside the view. Only inert configuration belongs
    // in the live subtree. Never evaluate inline scripts from a fetched page.
    root.querySelectorAll('script:not([type="application/json"]), link, style').forEach(el => el.remove());
    await Promise.all(css);
    return {root, title:doc.title, deps, inline};
  }
  async function mount(view) {
    for (const style of view.inline) document.head.append(style);
    // Parallel downloads with ordered execution.
    await Promise.all(view.deps.map(src => {
      const script = document.createElement('script');
      script.async = false;
      script.src = src;
      scripts.add(src);
      return load(script);
    }));
    window.BookStarkMobileUI?.autoEnhanceSheets(view.root);
    window.BookStarkMobileUI?.autoEnhanceSwipeNavs(view.root);
  }
  function selectNavigation(dest) {
    for (const item of document.querySelectorAll('#main-nav a')) {
      const selected = item.dataset.notesTab ? item.dataset.notesTab === dest.tab :
        item.dataset.headerMenuId === 'header-collections-menu' ? dest.view === 'bookmarks' :
        item.pathname === '/' + dest.view;
      item.classList.toggle('active', selected);
      if (selected) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    }
  }
  function emit(type, view, tab) {
    window.dispatchEvent(new CustomEvent('bs:view-' + type, {detail:{view, tab}}));
  }
  function show(dest, view, warm, pop) {
    const ticket = ++activation;
    const previous = views.get(current);
    positions.set(current === 'notes' ? window.notesApp?.activeTab : current, window.scrollY);
    window.BookStarkHeaderMenus?.closeAll();
    if (current !== dest.view) {
      emit('pause', current);
      previous.root.inert = true;
      previous.root.hidden = true;
    }
    if (!pop && location.href !== dest.url.href) {
      history.scrollRestoration = 'manual';
      history.pushState(null, '', dest.url);
    }
    current = dest.view;
    document.title = view.title;
    const home = current === 'home';
    document.body.classList.toggle('home-body', home);
    document.body.classList.toggle('bg-slate-50', !home);
    if (home) document.body.dataset.homeMember = member;
    else delete document.body.dataset.homeMember;
    if (!warm) {
      views.set(current, view);
      initial.after(view.root);
    }
    view.root.inert = false;
    view.root.hidden = false;
    selectNavigation(dest);
    if (warm) emit('resume', current, dest.tab);
    const main = view.root.querySelector('main');
    main.tabIndex = -1;
    main.focus({preventScroll:true});
    window.scrollTo({top:positions.get(dest.tab || current) || 0, behavior:'instant'});
    emit('shown', current, dest.tab);
    // Let the restored view paint first. Rapid switches should not start a
    // new set of list/calendar requests for each intermediate screen.
    if (warm) requestAnimationFrame(() => setTimeout(() => {
      if (ticket === activation && !stopped && !unavailable)
        emit('refresh', current, dest.tab);
    }, 0));
  }
  async function navigate(dest, pop) {
    pending?.abort();
    const job = pending = new AbortController();
    const timeout = setTimeout(() => job.abort(), 4500);
    try {
      if (mounting) await mounting;
      if (pending !== job || stopped) return;
      const warm = views.has(dest.view);
      const probeRoot = dest.url.pathname === '/' && !rootHome;
      if (!warm || probeRoot) document.body.setAttribute('data-workspace-loading', '');
      const fresh = (!warm || probeRoot) && await prepare(dest, job.signal);
      if (!await sameOwner()) throw Error('No local session');
      if (job.signal.aborted || unavailable) throw Error('Cancelled navigation');
      const view = views.get(dest.view) || fresh;
      show(dest, view, warm, pop);
      if (!warm) {
        mounting = mount(view);
        await mounting;
        mounting = null;
      }
    } catch (_) {
      // Standard navigation retains redirects, anonymous offline shells and a
      // clean document after a deployment or asset failure.
      if (pending === job && !stopped) {
        if (pop || location.href === dest.url.href) location.replace(dest.url);
        else location.assign(dest.url);
      }
    } finally {
      clearTimeout(timeout);
      if (pending === job) {
        pending = null;
        document.body.removeAttribute('data-workspace-loading');
      }
    }
  }
  function visit(href) {
    const dest = route(href);
    if (!dest || stopped || unavailable || (dest.view === 'bookmarks' && dest.url.search)) return false;
    if ((!views.has(dest.view) || (dest.url.pathname === '/' && !rootHome)) && navigator.onLine === false) return false;
    navigate(dest, false);
    return true;
  }
  window.BookStarkNavigation = {visit, stop, active:view => current === view && !stopped};
  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey ||
        event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.hasAttribute('download') || link.hasAttribute('onclick') ||
        link.hasAttribute('data-header-menu-trigger') || (link.target && link.target !== '_self')) return;
    if (visit(link.href)) event.preventDefault();
  });
  window.addEventListener('popstate', () => {
    const dest = route(location.href);
    if (stopped || location.hash) return;
    if (!dest || unavailable) location.reload();
    else navigate(dest, true);
  });
})();
