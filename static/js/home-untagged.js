(function () {
    'use strict';

    const preview = document.getElementById('homeUntaggedPreview');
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
        const response = await fetch(url, {cache: 'no-store', signal});
        const payload = await response.json();
        if (!response.ok || payload.code !== 0) throw new Error();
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

    function openLabel(item) {
        if (save.disabled) return;
        activeItem = item;
        labelForm.reset();
        labelError.hidden = true;
        labelTarget.textContent = item.title;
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
            const icon = textElement('i', note ? 'fa-regular fa-note-sticky' : 'fa-regular fa-file-lines', '');
            icon.setAttribute('aria-hidden', 'true');
            const link = textElement('a', 'home-row-title', item.title);
            link.href = '/notes?tab=' + (note ? 'notes' : 'articles') + '&id=' + item.id;
            link.title = item.title;
            const add = textElement('button', 'home-untagged-action', messages.addLabel);
            add.type = 'button';
            add.setAttribute('aria-label', messages.addLabel + ' · ' + item.title);
            add.setAttribute('aria-haspopup', 'dialog');
            add.setAttribute('aria-controls', 'homeLabelDialog');
            add.onclick = () => openLabel(item);
            row.append(icon, link, add);
            rows.append(row);
        }
        container.replaceChildren(rows);
    }

    async function load(container, requestedPage = 1) {
        const isPreview = container === preview;
        requests.get(container)?.abort();
        const request = new AbortController();
        requests.set(container, request);
        const timeout = setTimeout(() => request.abort(), 15000);
        container.setAttribute('aria-busy', 'true');
        if (!isPreview) pages.hidden = true;
        try {
            const {data} = await fetchJSON('/api/home/untagged?page=' + requestedPage, request.signal);
            if (requests.get(container) !== request) return;
            if (isPreview) {
                all.hidden = data.items.length === 0;
                renderItems(container, data.items.slice(0, 3));
            } else {
                if (!data.items.length && requestedPage > 1) return load(list, requestedPage - 1);
                page = requestedPage;
                previous.disabled = page === 1;
                next.disabled = !data.has_more;
                pages.hidden = previous.disabled && next.disabled;
                pageLabel.textContent = document.documentElement.lang.startsWith('en') ? 'Page ' + page : '第 ' + page + ' 页';
                renderItems(container, data.items);
            }
        } catch (_) {
            if (requests.get(container) !== request) return;
            if (isPreview) all.hidden = true;
            const error = textElement('p', 'home-untagged-status', messages.failed);
            const retry = textElement('button', 'home-untagged-action', messages.retry);
            retry.type = 'button';
            retry.onclick = () => load(container, requestedPage);
            container.replaceChildren(error, retry);
        } finally {
            clearTimeout(timeout);
            if (requests.get(container) === request) {
                requests.delete(container);
                container.setAttribute('aria-busy', 'false');
            }
        }
    }

    all.onclick = () => {
        queue.showModal();
        load(list);
    };
    previous.onclick = () => load(list, page - 1);
    next.onclick = () => load(list, page + 1);
    labelForm.onsubmit = async (event) => {
        event.preventDefault();
        if (save.disabled || !activeItem) return;
        save.disabled = true;
        labelError.hidden = true;
        try {
            const response = await csrfFetch('/api/home/untagged/' + activeItem.id + '/label', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                offlinePolicy: 'reject',
                body: JSON.stringify({label: labelName.value.trim()})
            });
            const data = await response.json();
            if (!response.ok || data.code !== 0 || data.offlineQueued) throw new Error(data.msg || data.message);
            if (labelDialog.open) labelDialog.close();
            const refreshes = [load(preview)];
            if (queue.open) refreshes.push(load(list, page));
            await Promise.all(refreshes);
            if (document.activeElement === document.body) {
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
    window.addEventListener('pageshow', event => {
        if (event.persisted) load(preview);
    });
    window.addEventListener('bookstark:assistant-created', () => load(preview));
    load(preview);
})();
