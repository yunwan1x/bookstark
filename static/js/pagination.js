/* Shared, numbered client pagination. Server links and unknown totals use
 * the same .bs-pager primitives without inventing page numbers or URLs. */
(function () {
    'use strict';

    const pending = new WeakMap();

    function pageRange(page, total, max) {
        if (total <= max) return Array.from({ length: total }, (_, i) => i + 1);
        // Always reserve both ends. Even the three-button variant must include
        // the current page (e.g. 3 and 18 of 20).
        const count = max - 2;
        const start = Math.max(2, Math.min(total - count, page - Math.floor(count / 2)));
        return [1, ...Array.from({ length: count }, (_, i) => start + i), total];
    }

    window.renderPagination = function renderPagination(containerId, currentPage, totalPages, onPageClick, opts = {}) {
        const host = document.getElementById(containerId);
        if (!host) return;
        const request = pending.get(host);
        pending.delete(host);
        const total = Math.floor(Number(totalPages));
        if (!Number.isSafeInteger(total) || total < 2) {
            host.replaceChildren();
            return;
        }

        const page = Math.max(1, Math.min(total, Math.floor(Number(currentPage)) || 1));
        const limit = Math.max(3, Math.min(11, Math.floor(Number(opts.maxVisible)) || (opts.compact ? 3 : 5)));
        const zh = document.documentElement.lang.startsWith('zh');
        host.classList.add('bs-pager');
        if (host.tagName !== 'NAV') host.setAttribute('role', 'navigation');
        if (!host.hasAttribute('aria-label') && !host.hasAttribute('aria-labelledby')) {
            host.setAttribute('aria-label', zh ? '分页' : 'Pagination');
        }
        const nodes = [];
        function button(value, action) {
            const el = document.createElement('button');
            el.type = 'button';
            el.className = 'page-btn' + (opts.compact ? ' page-btn-compact' : '');
            el.dataset.page = value;
            if (action) {
                const prev = action === 'prev';
                el.dataset.step = action;
                el.disabled = value < 1 || value > total;
                el.setAttribute('aria-label', prev ? (zh ? '上一页' : 'Previous') : (zh ? '下一页' : 'Next'));
                const icon = document.createElement('i');
                icon.className = 'fa-solid fa-chevron-' + (prev ? 'left' : 'right');
                icon.setAttribute('aria-hidden', 'true');
                el.append(icon);
            } else {
                el.textContent = value;
                el.setAttribute('aria-label', zh ? '第' + value + '页' : 'Page ' + value);
                if (value === page) {
                    el.classList.add('active');
                    el.setAttribute('aria-current', 'page');
                }
            }
            el.onclick = () => {
                if (el.disabled || value === page) return;
                if (document.activeElement === el) pending.set(host, { value, action });
                onPageClick(value);
            };
            nodes.push(el);
            return el;
        }

        const prev = button(page - 1, 'prev');
        let last = 0, current;
        for (const n of pageRange(page, total, limit)) {
            if (n > last + 1) {
                const gap = document.createElement('span');
                gap.className = 'page-ellipsis';
                gap.setAttribute('aria-hidden', 'true');
                gap.textContent = '…';
                nodes.push(gap);
            }
            const number = button(n);
            if (n === page) current = number;
            last = n;
        }
        const next = button(page + 1, 'next');
        if (opts.showCount && Number.isSafeInteger(opts.totalItems)) {
            const count = document.createElement('span');
            count.className = 'page-btn-info';
            count.textContent = zh ? '共 ' + opts.totalItems + ' 项' : opts.totalItems + ' items total';
            nodes.push(count);
        }
        host.replaceChildren(...nodes);

        // Some callers temporarily hide the pager during fetch. Wait for them
        // to reveal it and respect explicit focus moves (e.g. first tool card).
        if (request && request.value === page) {
            const step = request.action === 'prev' ? prev : request.action === 'next' ? next : null;
            requestAnimationFrame(() => {
                if (document.activeElement === document.body && current.isConnected) {
                    (step && !step.disabled ? step : current).focus({ preventScroll: true });
                }
            });
        }
    };
})();
