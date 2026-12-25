(function () {
    'use strict';

    const owner = document.body.dataset.homeMember;
    const preview = document.getElementById('homeUntaggedPreview');
    if (!preview) return;
    let paused = false, previewKey, pendingLabel;
    const visible = () => !paused && preview.isConnected !== false && window.BookStarkNavigation?.active('home') !== false;
    const messages = preview.closest('section').dataset;
    const all = document.getElementById('homeUntaggedAll');
    const queue = document.getElementById('homeUntaggedDialog');
    const list = document.getElementById('homeUntaggedList');
    const pages = document.getElementById('homeUntaggedPages');
    const previous = document.getElementById('homeUntaggedPrev');
    const next = document.getElementById('homeUntaggedNext');
    const pageLabel = document.getElementById('homeUntaggedPage');
    const labelDialog = document.getElementById('homeLabelDialog');
    const labelForm = document.getElementById('homeLabelForm');
    const labelName = document.getElementById('homeLabelName');
    const labelTarget = document.getElementById('homeLabelTarget');
    const labelOptions = document.getElementById('homeLabelOptions');
    const labelError = document.getElementById('homeLabelError');
    const save = labelForm.querySelector('[type=submit]');
    const requests = new Map();
    let activeItem;
    let page = 1;

    function textElement(tag, className, text) {
        const node = document.createElement(tag);
        node.className = className;
        node.textContent = text;
        return node;
    }

    async function fetchJSON(url, signal) {
        const response = await fetch(url, {cache: 'no-store', redirect:'error', headers:{'X-BookStark-Offline-Member':owner}, signal});
        if (!response.ok) throw Object.assign(new Error(), {status:response.status});
        const payload = await response.json();
        if (payload.code !== 0) throw new Error();
        return payload;
    }

    async function suggestLabels() {
        try {
            const payload = await fetchJSON('/api/labels?sort_by=recent');
            labelOptions.replaceChildren(...(payload.data || []).map(label => new Option(label.label_name)));
        } catch (_) {
            // An existing tag can also be entered by name.
        }
    }

    function safeThumbUrl(raw) {
        if (typeof raw !== 'string') return '';
        const s = raw.trim();
        if (!s || /[\s"'<>]/.test(s)) return '';
        if (s.startsWith('/upload-files/')) return (s.startsWith('//') || s.includes('..') || s.includes('\\')) ? '' : s;
        try {
            const u = new URL(s);
            if ((u.protocol === 'http:' || u.protocol === 'https:') && !u.username && !u.password) return u.href;
        } catch (_) {}
        return '';
    }

    function displayTitle(item) {
        const raw = typeof item.title === 'string' ? item.title.trim() : '';
        const en = document.documentElement.lang.startsWith('en');
        if (!raw || raw === '图片笔记') return item.image_count > 0 || raw === '图片笔记' ? (en ? 'Image note' : '图片笔记') : (en ? 'Untitled' : '未命名');
        return raw;
    }

    function openLabel(item) {
        if (save.disabled) return;
        if (pendingLabel?.id !== item.id || pendingLabel?.type !== item.type) labelForm.reset();
        pendingLabel = null;
        activeItem = item;
        labelError.hidden = true;
        labelTarget.textContent = displayTitle(item);
        labelDialog.showModal();
        suggestLabels();
    }

    function renderItems(container, items) {
        if (!items.length) {
            container.replaceChildren(textElement('p', 'home-untagged-status', messages.empty));
            return;
        }
        const rows = document.createElement('ul');
        rows.className = 'home-untagged-list';
        for (const item of items) {
            const note = item.type === 'note';
            const row = document.createElement('li');
            const makeIcon = () => {
                const icon = textElement('i', note ? 'fa-regular fa-note-sticky' : 'fa-regular fa-file-lines', '');
                icon.setAttribute('aria-hidden', 'true');
                return icon;
            };
            const thumbUrl = note ? safeThumbUrl(item.thumb) : '';
            let leading;
            if (thumbUrl) {
                const img = document.createElement('img');
                img.className = 'home-row-thumb';
                img.src = thumbUrl;
                img.alt = '';
                img.loading = 'lazy';
                img.decoding = 'async';
                img.onerror = () => img.replaceWith(makeIcon());
                leading = img;
            } else {
                leading = makeIcon();
            }
            const titleText = displayTitle(item);
            const link = textElement('a', 'home-row-title', titleText);
            link.href = '/notes?tab=' + (note ? 'notes' : 'articles') + '&id=' + item.id;
            link.title = titleText;
            const add = textElement('button', 'home-untagged-action', messages.addLabel);
            add.type = 'button';
            add.setAttribute('aria-label', messages.addLabel + ' · ' + titleText);
            add.setAttribute('aria-haspopup', 'dialog');
            add.setAttribute('aria-controls', 'homeLabelDialog');
            add.onclick = () => openLabel(item);
            row.append(leading, link, add);
            rows.append(row);
        }
        container.replaceChildren(rows);
    }

    function readPage(number, request = new AbortController()) {
        const timeout = setTimeout(() => request.abort(), 15000);
        return fetchJSON('/api/home/untagged?page=' + number, request.signal)
            .finally(() => clearTimeout(timeout));
    }

    async function load(container, requestedPage = 1, firstPage, background = false) {
        if (!visible()) return;
        const isPreview = container === preview;
        const origin = document.activeElement;
        const fromPager = !isPreview && (pages.contains(origin) || list.contains(origin));
        requests.get(container)?.abort();
        const request = new AbortController();
        requests.set(container, request);
        container.setAttribute('aria-busy', 'true');
        if (!isPreview) pages.setAttribute('aria-busy', 'true');
        try {
            const {data} = await (requestedPage === 1 && firstPage ? firstPage : readPage(requestedPage, request));
            if (requests.get(container) !== request) return;
            if (isPreview) {
                all.hidden = data.items.length === 0;
                const items = data.items.slice(0, 3), key = JSON.stringify(items);
                if (key !== previewKey) renderItems(container, items);
                previewKey = key;
            } else {
                if (!data.items.length && requestedPage > 1) return load(list, requestedPage - 1, firstPage);
                page = requestedPage;
                const retain = fromPager && document.activeElement === origin;
                previous.disabled = page === 1;
                next.disabled = !data.has_more;
                pages.hidden = previous.disabled && next.disabled;
                pageLabel.textContent = page;
                pageLabel.setAttribute('aria-label', document.documentElement.lang.startsWith('en') ? 'Page ' + page : '第 ' + page + ' 页');
                renderItems(container, data.items);
                if (retain && queue.open) {
                    const fallback = previous.disabled ? next : previous;
                    const target = pages.hidden ? document.getElementById('homeUntaggedDialogTitle')
                        : pages.contains(origin) && !origin.disabled ? origin : fallback;
                    target.focus({preventScroll: true});
                }
            }
        } catch (errorResponse) {
            if (requests.get(container) !== request) return;
            if (background && previewKey && ![401, 403].includes(errorResponse.status)) return;
            if (isPreview) previewKey = undefined;
            const retain = fromPager && document.activeElement === origin;
            if (isPreview) all.hidden = true;
            else pages.hidden = true;
            const error = textElement('p', 'home-untagged-status', messages.failed);
            const retry = textElement('button', 'home-untagged-action', messages.retry);
            retry.type = 'button';
            retry.onclick = () => load(container, requestedPage);
            container.replaceChildren(error, retry);
            if (retain && queue.open) retry.focus({preventScroll: true});
        } finally {
            if (requests.get(container) === request) {
                if (!isPreview) pages.removeAttribute('aria-busy');
                requests.delete(container);
                container.setAttribute('aria-busy', 'false');
            }
        }
    }

    all.onclick = () => {
        queue.showModal();
        load(list);
    };
    previous.onclick = () => { if (!requests.has(list)) load(list, page - 1); };
    next.onclick = () => { if (!requests.has(list)) load(list, page + 1); };
    labelForm.onsubmit = async (event) => {
        event.preventDefault();
        if (save.disabled || !activeItem) return;
        save.disabled = true;
        labelError.hidden = true;
        try {
            const response = await csrfFetch('/api/home/untagged/' + activeItem.id + '/label', {
                method: 'POST',
                headers: {'Content-Type': 'application/json', 'X-BookStark-Offline-Member':owner},
                offlinePolicy: 'reject',
                body: JSON.stringify({label: labelName.value.trim()})
            });
            const data = await response.json();
            if (!response.ok || data.code !== 0 || data.offlineQueued) throw new Error(data.msg || data.message);
            pendingLabel = null;
            if (!visible()) return;
            if (labelDialog.open) labelDialog.close();
            // One fresh read per save, also used if an empty second page falls back to page 1.
            // A newer request in one view must not cancel the other view's read.
            const firstPage = queue.open ? readPage(1) : null;
            const refreshes = [load(preview, 1, firstPage)];
            if (queue.open) refreshes.push(load(list, page, firstPage));
            await Promise.all(refreshes);
            if (visible() && document.activeElement === document.body) {
                const heading = document.getElementById(queue.open ? 'homeUntaggedDialogTitle' : 'homeUntaggedTitle');
                heading.focus({preventScroll: true});
            }
        } catch (error) {
            labelError.textContent = error.message || messages.saveError;
            labelError.hidden = false;
        } finally {
            save.disabled = false;
        }
    };
    window.addEventListener('bs:view-pause', event => {
        if (event.detail?.view !== 'home') return;
        paused = true;
        for (const [container, request] of requests) {
            request.abort();
            container.setAttribute('aria-busy', 'false');
        }
        requests.clear();
        pages.removeAttribute('aria-busy');
        if (labelDialog.open) { pendingLabel = activeItem; labelDialog.close(); }
        if (queue.open) queue.close();
    });
    window.addEventListener('bs:view-resume', event => {
        if (event.detail?.view !== 'home') return;
        paused = false;
        load(preview, 1, null, true);
    });
    window.addEventListener('pageshow', event => {
        if (event.persisted) load(preview);
    });
    window.addEventListener('bookstark:assistant-created', () => load(preview));
    load(preview);
})();
