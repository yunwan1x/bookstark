// One toolbar per page. Keep the gesture surface on its tab, never the reader
// or an embedded tool, where the same drag should scroll, select or pan.
function BSPullbar(root) {
    'use strict';
    const actions = root.querySelector('.bs-pullbar-actions');
    const tab = root.querySelector('.bs-pullbar-tab');
    const pin = actions.querySelector('[data-pullbar-pin]');
    let hideTimer, hoverTimer, drag, suppressClick = false;
    let hovering = false;

    const isOpen = () => !root.hidden && !actions.hidden;
    const pinned = () => pin?.getAttribute('aria-pressed') === 'true';
    const menuOpen = () => actions.querySelector('.bs-action-dropdown.open');
    function cancel() {
        clearTimeout(hoverTimer);
        clearTimeout(hideTimer);
    }
    function schedule() {
        clearTimeout(hideTimer);
        if (!isOpen() || drag || pinned() || hovering || menuOpen() || root.querySelector(':focus-visible')) return;
        hideTimer = setTimeout(close, 2500);
    }
    function close() {
        cancel();
        const dropdown = menuOpen();
        if (dropdown) window.BSActionDropdown?.close(dropdown);
        if (!root.hidden && actions.contains(document.activeElement)) tab.focus({preventScroll:true});
        actions.inert = true;
        actions.hidden = true;
        tab.setAttribute('aria-expanded','false');
        pin?.setAttribute('aria-pressed','false');
        root.classList.remove('is-open');
        hovering = false;
    }
    function dismiss() {
        const dropdown = menuOpen();
        if (dropdown) window.BSActionDropdown?.close(dropdown);
        if (!pinned()) close();
    }
    function open() {
        if (root.hidden) return;
        clearTimeout(hoverTimer);
        actions.hidden = false;
        actions.inert = false;
        root.classList.add('is-open');
        tab.setAttribute('aria-expanded','true');
        schedule();
    }
    function enable(enabled) {
        if (enabled && !root.hidden) return;
        root.hidden = !enabled;
        close();
    }
    function firstAction() {
        open();
        const target = [...actions.querySelectorAll('a[href],button:not(:disabled)')].find(el => el.getClientRects().length);
        target?.focus({preventScroll:true});
    }
    tab.addEventListener('click', event => {
        if (event.detail && suppressClick) { suppressClick = false; return; }
        if (isOpen()) close();
        else if (event.detail === 0) firstAction();
        else open();
    });
    tab.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown') { event.preventDefault(); firstAction(); }
        if (event.key === 'ArrowUp') { event.preventDefault(); close(); }
    });
    tab.addEventListener('pointerdown', event => {
        if (event.button !== 0 || !event.isPrimary) return;
        cancel();
        drag = {id:event.pointerId, y:event.clientY};
        suppressClick = false;
        tab.setPointerCapture(event.pointerId);
    });
    function finish(event) {
        if (!drag || drag.id !== event.pointerId) return;
        const dy = event.clientY - drag.y;
        drag = null;
        if (event.type === 'pointerup' && Math.abs(dy) > 7) {
            suppressClick = true;
            if (dy > 0) open();
            else close();
        }
        schedule();
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) tab.addEventListener(type, finish);
    root.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'mouse') return;
        hovering = true;
        cancel();
        // Allow a quick click to beat hover. Never move the tab under a pressed finger.
        if (!isOpen() && !drag && !event.buttons) hoverTimer = setTimeout(open, 240);
    });
    root.addEventListener('pointerleave', event => {
        if (event.pointerType !== 'mouse') return;
        hovering = false;
        clearTimeout(hoverTimer);
        schedule();
    });
    pin?.addEventListener('click', () => {
        pin.setAttribute('aria-pressed', String(!pinned()));
        schedule();
    });
    root.addEventListener('focusin', schedule);
    root.addEventListener('focusout', () => queueMicrotask(schedule));
    root.addEventListener('click', () => queueMicrotask(schedule));
    document.addEventListener('pointerdown', event => {
        if (isOpen() && !root.contains(event.target)) dismiss();
    }, true);
    // Menu keyboard navigation may end without another click on the bar.
    if (actions.querySelector('.bs-action-dropdown')) {
        new MutationObserver(schedule).observe(actions,{subtree:true,attributeFilter:['aria-expanded']});
    }
    close();
    return { enable, open, close, dismiss, isOpen };
}
