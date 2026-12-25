// Used by both the direct /notes page and a lazily mounted workspace view.
(function() {
    'use strict';
    const node = document.getElementById('notesConfig');
    if (!node || window.notesApp) return;
    const config = JSON.parse(node.textContent);
    const shell = document.body.hasAttribute('data-notes-shell');

    function start(memberID) {
        if (window.notesApp) return;
        window.AI_ENABLED = config.aiEnabled;
        window.AI_SYSTEM_PROMPT_MD = config.aiSystemPromptMD || '';
        window.NOTE_AI_ACTIONS_RAW = config.noteActions;
        window.TASK_AI_ACTIONS_RAW = config.taskActions;
        const app = window.notesApp = new NotesApp({...config, memberID});
        window.dispatchEvent(new CustomEvent(node.dataset.readyEvent));

        window.addEventListener('bs:view-pause', function(event) {
            if (event.detail?.view === 'notes') app.pauseView();
        });
        window.addEventListener('bs:view-resume', function(event) {
            if (event.detail?.view !== 'notes' || window.BookStarkNavigation?.active('notes') === false || app._surface.locked) return;
            const tab = event.detail.tab;
            app.resumeView(['notes','tasks','articles'].includes(tab) ? tab : app.activeTab);
        });
        window.addEventListener('bs:view-refresh', function(event) {
            if (event.detail?.view === 'notes') app.refreshView(event.detail.tab);
        });

        // Creation commands are consumed once, never replayed on a normal resume.
        try {
            const params = new URLSearchParams(window.location.search);
            if (params.get('command') === 'new-note' || sessionStorage.getItem('bookstark:open-new-note') === '1') {
                sessionStorage.removeItem('bookstark:open-new-note');
                if (params.get('command') === 'new-note') history.replaceState(history.state, '', '/notes');
                setTimeout(function() {
                    if (!notesViewActive() || app._surface.locked) return;
                    app.switchTab('notes', {updateUrl:false});
                    app.handleFab();
                }, 120);
            } else if (params.get('command') === 'new-article') {
                history.replaceState(history.state, '', '/notes?tab=articles');
                setTimeout(function() {
                    if (!notesViewActive() || app._surface.locked) return;
                    app.switchTab('articles', {updateUrl:false});
                    app.openArticleSettingModal(null);
                }, 120);
            }
        } catch (_) {}
    }

    if (!shell) {
        start(config.memberID);
        return;
    }
    const local = window.BookStarkLocal;
    function lock() { document.body.dataset.localState = 'locked'; }
    if (location.pathname !== '/notes' || !local) { lock(); return; }
    local.ready.then(async function(owner) {
        if (!Number.isSafeInteger(owner) || owner <= 0) return lock();
        const before = await local.active();
        const state = await local.read(true);
        const current = await local.active();
        if (state?.member_id !== owner || current?.member_id !== owner ||
            !current.epoch || current.epoch !== before?.epoch || document.body.dataset.localState !== 'loading') return lock();
        document.querySelector('script[data-member][src^="/static/js/local-first.js"]').dataset.member = String(owner);
        document.body.dataset.localState = 'ready';
        start(owner);
    }).catch(lock);
})();
