(function() {
    'use strict';

    function getParam(name, allowed, fallback) {
        var value = '';
        try {
            value = new URLSearchParams(window.location.search).get(name) || '';
        } catch(e) {}
        if (allowed && allowed.length && allowed.indexOf(value) === -1) return fallback || '';
        return value || fallback || '';
    }

    function setParam(name, value, opts) {
        opts = opts || {};
        if (!name || !window.history || !window.history.replaceState) return;
        try {
            var url = new URL(window.location);
            if (value) {
                url.searchParams.set(name, value);
            } else {
                url.searchParams.delete(name);
            }
            if (opts.remove && opts.remove.length) {
                opts.remove.forEach(function(key) { url.searchParams.delete(key); });
            }
            window.history.replaceState(null, '', url.toString());
        } catch(e) {}
    }

    // Opt in only panel switches. Page links, search filters and components
    // with their own keyboard model (e.g. topic details) must not double fire.
    function setSelected(button, active) {
        button.classList.toggle('active', active);
        button.setAttribute('aria-selected', String(active));
        button.tabIndex = active ? 0 : -1;
    }

    function handleTabKey(event) {
        if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
            event.shiftKey || event.isComposing) return;
        const key = event.key;
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(key)) return;
        const current = event.target.closest('button[role="tab"]');
        const list = current && current.closest('[role="tablist"]');
        if (!list || !list.hasAttribute('data-panel-tabs')) return;
        const tabs = Array.from(list.querySelectorAll('button[role="tab"]')).filter(button =>
            button.closest('[role="tablist"]') === list && button.getClientRects().length &&
            !button.disabled && !button.hidden && button.getAttribute('aria-disabled') !== 'true');
        const i = tabs.indexOf(current);
        if (i < 0 || tabs.length < 2) return;
        const move = key === 'ArrowRight' ? 1 : -1;
        const next = key === 'Home' ? tabs[0] : key === 'End' ? tabs[tabs.length - 1]
            : tabs[(i + move + tabs.length) % tabs.length];
        event.preventDefault();
        if (next !== current) {
            next.focus({preventScroll: true});
            next.click(); // Reuse click/swipe URL, panel and lazy-load logic.
            next.scrollIntoView({block: 'nearest', inline: 'nearest'});
        }
    }
    document.addEventListener('keydown', handleTabKey);
    window.BookStarkTabs = {setSelected};

    window.BookStarkTabURL = {
        get: getParam,
        set: setParam
    };
})();
