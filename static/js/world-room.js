// The shared desk surrounds the real page. The original forms, page
// controllers, file pickers and permission checks remain the single owners.
(() => {
    'use strict';
    const root = document.documentElement;
    const page = root.dataset.worldRoom;
    if (!page) return;

    const byId = id => document.getElementById(id);
    const main = document.querySelector('body > main');
    const rail = byId('roomRail'), drawer = byId('roomDrawer');
    const menu = byId('roomMenu'), heading = document.querySelector('.room-heading');
    const book = document.createElement('div'), paper = document.createElement('div');
    const lamp = byId('roomLamp'), flat = byId('roomFlat');
    const routes = new Set(['/home', '/profile', '/images', '/trash', '/topics', '/search', '/labels',
        '/admin/system', '/admin/dashboard', '/admin/tool-market']);
    const english = document.documentElement.lang.startsWith('en');
    const isDesk = page === '/home';
    const tabs = page === '/admin/system' || page === '/profile';
    const links = [...byId('roomLinks').querySelectorAll('a')];

    function destination(raw, type) {
        if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return raw;
        const url = new URL(raw, location.origin);
        if (url.origin !== location.origin) return raw;
        const params = url.searchParams;
        if (routes.has(url.pathname)) {
            params.set('view', 'voxel');
            return url.pathname + url.search + url.hash;
        }
        if (url.pathname === '/notes' && !params.has('command') && !url.hash) {
            const tab = params.get('tab');
            const shelf = tab === 'tasks' ? 'tasks' : tab === 'articles' || type === 'article' ? 'articles' : 'notes';
            const id = params.get(shelf === 'tasks' ? 'task_id' : 'id');
            return '/world' + (id && /^\d+$/.test(id) ? '?item=' + id : '') + '#' + shelf;
        }
        return ({'/bookmarks': '/world#bookmarks', '/books': '/world#books', '/webdav': '/world#files'})[raw] || raw;
    }
    window.BookStarkRoom = { destination };
    book.className = 'room-book';
    paper.className = 'room-paper';
    main.before(book);
    book.append(rail, paper);
    paper.append(heading, main);
    root.classList.add('room-ready');

    // Tabs already implement validation, lazy loading and URL replacement.
    // Mirror their actual selected state, including when opened via a deep link.
    const strip = tabs && main.querySelector('.admin-tabs');
    function updatePage() {
        const selected = strip && strip.querySelector('[aria-selected=true]');
        let current;
        for (const a of links) {
            const key = new URL(a.href).searchParams.get('tab');
            if (a.pathname === page && (!key || selected?.id === 'tab-' + key)) {
                a.setAttribute('aria-current','page');
                current = a;
            } else a.removeAttribute('aria-current');
        }
        byId('roomTitle').textContent = current?.textContent.trim() || selected?.textContent.trim() ||
            document.title.split(' - ')[0];
        syncFlat();
    }
    function syncFlat() {
        const url = new URL(location.href);
        url.searchParams.delete('view');
        flat.href = url.pathname + url.search + url.hash;
    }
    for (const event of ['focus','pointerdown','click','contextmenu']) flat.addEventListener(event,syncFlat);
    if (strip) {
        new MutationObserver(updatePage).observe(strip,{subtree:true,attributeFilter:['aria-selected'],childList:true});
        for (const a of links) {
            if (a.pathname !== page) continue;
            const key = new URL(a.href).searchParams.get('tab');
            a.addEventListener('click', e => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                const tab = byId('tab-' + key);
                if (!tab) return;
                e.preventDefault();
                if (drawer.open) drawer.close();
                if (tab.getAttribute('aria-selected') !== 'true') tab.click();
                updatePage();
                window.scrollTo({top:0,behavior:'instant'});
            });
        }
    }
    updatePage();
    document.addEventListener('DOMContentLoaded',updatePage);
    menu.onclick = () => {
        drawer.append(rail);
        drawer.showModal();
        byId('roomClose').focus({preventScroll:true});
        rail.querySelector('[aria-current]')?.scrollIntoView({block:'nearest'});
    };
    drawer.addEventListener('close', () => {
        book.prepend(rail);
        menu.focus({preventScroll:true});
    });
    drawer.onclick = e => { if (e.target === drawer) drawer.close(); };
    byId('roomClose').onclick = () => drawer.close();
    window.addEventListener('pageshow', () => {
        if (drawer.open) drawer.close();
        updatePage();
    });
    function illuminate() {
        const dark = root.dataset.roomLight === 'dark';
        lamp.querySelector('i').className = 'fa-solid fa-' + (dark ? 'sun' : 'moon');
        lamp.setAttribute('aria-pressed',String(dark));
        root.dataset.theme = root.dataset.roomLight;
        root.dataset.themeStyle = 'voxel';
    }
    illuminate();
    lamp.onclick = () => {
        root.dataset.roomLight = root.dataset.roomLight === 'dark' ? 'light' : 'dark';
        try { localStorage.setItem('bookstark:world:lighting',root.dataset.roomLight); } catch {}
        illuminate();
        window.BookStarkTheme?.apply(window.BookStarkTheme.get());
    };

    // Dynamic lists are replaced after loading. Only touch site-generated
    // navigation, never links in authored HTML or external bookmarks.
    if (isDesk || page === '/labels' || page === '/topics') {
        const anchors = isDesk ? 'a.home-stat, a.home-row, a.home-card-all, .home-untagged a, #homeUntaggedDialog a' :
            page === '/labels' ? '.item-title a' : '.topic-resource-item-title a, .topic-expand-item a, a.topic-search-result-link';
        const project = a => {
            const value = a.getAttribute('href');
            if (!value || !value.startsWith('/')) return;
            const next = destination(value);
            if (next !== value) {
                a.setAttribute('href',next);
                a.removeAttribute('target');
            }
        };
        document.querySelectorAll(anchors).forEach(project);
        new MutationObserver(records => {
            for (const record of records) for (const node of record.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches(anchors)) project(node);
                node.querySelectorAll(anchors).forEach(project);
            }
        }).observe(document.body,{childList:true,subtree:true});
    }
    // Record overlays before a page's Escape handler can close them. Hidden
    // forms inside an inactive modal must not block the keyboard shortcuts.
    const overlayKeys = new WeakSet();
    window.addEventListener('keydown', e => {
        if (e.key !== 'Escape' && e.key !== '/') return;
        const layers = document.querySelectorAll('dialog[open], [role=dialog], .bs-dialog-overlay, .topic-mobile-rail-open, .modal-overlay');
        for (const layer of layers) {
            if (layer.closest('[aria-hidden=true]') || !layer.getClientRects().length || getComputedStyle(layer).visibility === 'hidden') continue;
            overlayKeys.add(e);
            break;
        }
    }, true);
    window.addEventListener('keydown', e => {
        if (e.defaultPrevented || e.isComposing || e.ctrlKey || e.altKey || e.metaKey || overlayKeys.has(e) ||
            e.target.closest('input,textarea,select,[contenteditable]')) return;
        if (e.key === '/') {
            e.preventDefault();
            if (page === '/search') byId('search-page-input').focus();
            else byId('roomSearch').click();
        } else if (e.key === 'Escape' && !e.repeat) {
            byId('roomBack').click();
        }
    });
})();
