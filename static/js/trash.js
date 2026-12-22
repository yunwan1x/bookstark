(function() {
    var currentPage = 1;
    var currentType = '';
    var totalPages = 0;
    var totalItems = 0;
    var selectedIds = [];
    var selectAllMode = false;
    var selectAllTotal = 0;
    var activeRequest = null;
    var skeletonHtml = document.getElementById('trash-loading').innerHTML;

    function tr(key, fallback, vars) {
        var msg = window.__ ? window.__(key) : key;
        if (!msg || msg === key) msg = fallback || key;
        Object.keys(vars || {}).forEach(function(name) {
            msg = msg.replace(new RegExp('\\{' + name + '\\}', 'g'), vars[name]);
        });
        return msg;
    }

    var typeLabels = {
        book: tr('trash.type.book', '书籍'),
        blog: tr('trash.type.blog', '博客'),
        bookmark: tr('trash.type.bookmark', '书签'),
        document: tr('trash.type.doc', '文档'),
        task: tr('trash.type.task', '待办'),
        topic: tr('trash.type.topic', '专题')
    };
    var typeIcons = { book: 'fa-book', blog: 'fa-pen-nib', bookmark: 'fa-bookmark', document: 'fa-file-lines', task: 'fa-list-check', topic: 'fa-folder-tree' };

    function syncFilterTabs() {
        document.querySelectorAll('.filter-tab').forEach(function(tab) {
            var active = tab.dataset.type === currentType;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-pressed', String(active));
        });
    }

    window.switchType = function(btn, type, opts) {
        if (activeRequest && currentType === type && currentPage === 1) return;
        opts = opts || {};
        currentType = type;
        if (opts.updateUrl !== false && window.BookStarkTabURL) window.BookStarkTabURL.set('tab', type || 'all');
        currentPage = 1;
        selectedIds = [];
        selectAllMode = false;
        selectAllTotal = 0;
        updateBatchBar();
        syncFilterTabs();
        loadTrash();
    };

    window.toggleSelectAll = function(checked) {
        if (checked) {
            selectAllMode = true;
            selectAllTotal = totalItems;
            var boxes = document.querySelectorAll('.trash-item-checkbox');
            boxes.forEach(function(b) {
                b.checked = true;
                var id = parseInt(b.dataset.id);
                if (selectedIds.indexOf(id) === -1) selectedIds.push(id);
            });
        } else {
            selectAllMode = false;
            selectAllTotal = 0;
            selectedIds = [];
            var boxes = document.querySelectorAll('.trash-item-checkbox');
            boxes.forEach(function(b) { b.checked = false; });
        }
        updateBatchBar();
    };

    window.toggleSelect = function(id, checked) {
        if (selectAllMode) {
            // Exit selectAllMode: keep only current page items, toggle the clicked one
            selectAllMode = false;
            selectAllTotal = 0;
            var newIds = [];
            var boxes = document.querySelectorAll('.trash-item-checkbox');
            boxes.forEach(function(b) {
                var bid = parseInt(b.dataset.id);
                if (bid !== id) newIds.push(bid);
            });
            selectedIds = newIds;
            // Update checkbox UI
            boxes.forEach(function(b) {
                var bid = parseInt(b.dataset.id);
                b.checked = bid !== id;
            });
            updateBatchBar();
            return;
        }
        if (checked) {
            if (selectedIds.indexOf(id) === -1) selectedIds.push(id);
        } else {
            selectedIds = selectedIds.filter(function(x) { return x !== id; });
        }
        updateBatchBar();
    };

    function updateBatchBar() {
        var bar = document.getElementById('batch-bar');
        var countEl = document.getElementById('selected-count');
        var selectAll = document.getElementById('select-all');
        var count = selectAllMode ? selectAllTotal : selectedIds.length;
        if (count > 0) {
            bar.classList.add('active');
            countEl.textContent = '已选 ' + count + ' 项';
            countEl.classList.toggle('trash-count-all', selectAllMode);
        } else {
            bar.classList.remove('active');
            countEl.classList.remove('trash-count-all');
        }
        var boxes = document.querySelectorAll('.trash-item-checkbox');
        if (selectAllMode) {
            selectAll.checked = true;
        } else if (boxes.length > 0) {
            var allChecked = true;
            boxes.forEach(function(b) { if (!b.checked) allChecked = false; });
            selectAll.checked = allChecked;
        } else {
            selectAll.checked = false;
        }
    }

    // Build current filter for batch-by-filter API
    function getTrashFilter() {
        var f = {};
        if (currentType) f.type = currentType;
        return f;
    }

    window.restoreItem = async function(id, name) {
        var ok = await BSDialog.confirm2('确定恢复「' + name + '」？');
        if (!ok) return;
        try {
            var r = await csrfFetch('/api/trash/' + id + '/restore', { method: 'POST' });
            var d = await r.json();
            if (d.code && d.code !== 0) { BSDialog.toast(d.message || '操作失败', 'error'); return; }
            BSDialog.toast('恢复成功', 'success');
            loadTrash();
        } catch(e) {
            BSDialog.toast('恢复失败', 'error');
        }
    };

    window.permanentDeleteItem = async function(id, name) {
        var ok = await BSDialog.confirm2('确定永久删除「' + name + '」？此操作不可恢复。');
        if (!ok) return;
        try {
            var r = await csrfFetch('/api/trash/' + id, { method: 'DELETE' });
            var d = await r.json();
            if (d.code && d.code !== 0) { BSDialog.toast(d.message || '操作失败', 'error'); return; }
            BSDialog.toast('已永久删除', 'success');
            loadTrash();
        } catch(e) {
            BSDialog.toast('删除失败', 'error');
        }
    };

    window.batchRestore = async function() {
        var count = selectAllMode ? selectAllTotal : selectedIds.length;
        if (count === 0) { BSDialog.toast('请先选择项目', 'error'); return; }
        var ok = await BSDialog.confirm2('确定恢复选中的 ' + count + ' 个项目？');
        if (!ok) return;
        var body;
        if (selectAllMode) {
            body = JSON.stringify({ filter: getTrashFilter() });
        } else {
            body = JSON.stringify({ ids: selectedIds });
        }
        try {
            var r = await csrfFetch('/api/trash/batch-restore', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: body
            });
            var d = await r.json();
            if (d.code && d.code !== 0) { BSDialog.toast(d.message || '批量恢复部分失败', 'error'); return; }
            else { BSDialog.toast('批量恢复成功', 'success'); }
            selectedIds = [];
            selectAllMode = false;
            selectAllTotal = 0;
            loadTrash();
        } catch(e) {
            BSDialog.toast('批量恢复失败', 'error');
        }
    };

    window.batchDelete = async function() {
        var count = selectAllMode ? selectAllTotal : selectedIds.length;
        if (count === 0) { BSDialog.toast('请先选择项目', 'error'); return; }
        var ok = await BSDialog.confirm2('确定永久删除选中的 ' + count + ' 个项目？此操作不可恢复。');
        if (!ok) return;
        var body;
        if (selectAllMode) {
            body = JSON.stringify({ filter: getTrashFilter() });
        } else {
            body = JSON.stringify({ ids: selectedIds });
        }
        try {
            var res = await csrfFetch('/api/trash/batch-delete', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: body
            });
            var d = await res.json();
            if (d.code && d.code !== 0) { BSDialog.toast(d.message || '操作失败', 'error'); return; }
            BSDialog.toast('已永久删除', 'success');
            selectedIds = [];
            selectAllMode = false;
            selectAllTotal = 0;
            loadTrash();
        } catch(e) {
            BSDialog.toast('批量删除失败', 'error');
        }
    };

    window.purgeTrash = async function() {
        var ok = await BSDialog.confirm2('确定清空回收站？所有项目将被永久删除，此操作不可恢复。');
        if (!ok) return;
        try {
            var r = await csrfFetch('/api/trash/purge', { method: 'DELETE' });
            var d = await r.json();
            if (d.code && d.code !== 0) { BSDialog.toast(d.message || '操作失败', 'error'); return; }
            BSDialog.toast('回收站已清空', 'success');
            selectedIds = [];
            selectAllMode = false;
            selectAllTotal = 0;
            loadTrash();
        } catch(e) {
            BSDialog.toast('清空失败', 'error');
        }
    };

    async function loadTrash() {
        // Only the latest GET may update rows, counts, actions or busy state.
        if (activeRequest && activeRequest.abort) activeRequest.abort();
        var request = activeRequest = typeof AbortController === 'function' ? new AbortController() : {};
        var listEl = document.getElementById('trash-list');
        var purgeBtn = document.getElementById('purge-btn');
        listEl.setAttribute('aria-busy', 'true');
        document.getElementById('trash-count').textContent = '';
        document.getElementById('trash-pagination').innerHTML = '';
        document.getElementById('batch-bar').classList.remove('active');
        purgeBtn.style.display = 'none';
        listEl.innerHTML = skeletonHtml;
        listEl.style.display = '';

        var page = currentPage;
        var params = 'page=' + page + '&page_size=20';
        if (currentType) params += '&type=' + currentType;

        try {
            var r = await csrfFetch('/api/trash?' + params, { signal: request.signal });
            if (request !== activeRequest) return;
            if (!r.ok) throw new Error('请求失败');
            var d = await r.json();
            if (request !== activeRequest) return;
            if (d.code !== 0 || !Array.isArray(d.data)) throw new Error('加载失败');
            var items = d.data;
            totalItems = d.total || 0;
            totalPages = Math.max(1, d.total_pages || Math.ceil(totalItems / 20));
            // Restoring or deleting the last row can remove this page, not the list.
            if (!items.length && totalItems > 0 && page > totalPages) {
                currentPage = totalPages;
                return loadTrash();
            }
            if (!totalItems) currentPage = 1;

            document.getElementById('trash-count').textContent = totalItems > 0 ? ('共 ' + totalItems + ' 项') : '';
            purgeBtn.style.display = totalItems > 0 ? '' : 'none';

            if (!items.length) {
                listEl.innerHTML = '<div class="text-center py-16 text-slate-500"><i class="fa-solid fa-trash-can text-4xl mb-4" style="display:block"></i><p class="text-lg mb-2">回收站为空</p></div>';
                return;
            }

            listEl.innerHTML = items.map(function(item) {
                var typeLabel = typeLabels[item.resource_type] || item.resource_type;
                var typeIcon = typeIcons[item.resource_type] || 'fa-file';
                var typeClass = 'trash-type-' + item.resource_type;
                var time = item.delete_time ? item.delete_time.substring(0, 16).replace('T', ' ') : '';
                var checked = selectedIds.indexOf(item.trash_id) !== -1 ? 'checked' : '';
                return '<div class="list-row" style="display:flex;align-items:center;gap:10px">' +
                    '<input type="checkbox" class="trash-checkbox trash-item-checkbox" data-id="' + item.trash_id + '" ' + checked + ' onchange="toggleSelect(' + item.trash_id + ', this.checked)" aria-label="选择">' +
                    '<span class="trash-type-badge ' + typeClass + '"><i class="fa-solid ' + typeIcon + '" style="font-size:10px"></i>' + escHtml(typeLabel) + '</span>' +
                    '<div style="flex:1;min-width:0">' +
                        (item.resource_url
                            ? '<a href="' + escAttr(item.resource_url) + '" target="_blank" rel="noopener noreferrer" class="list-row-title" style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-decoration:none">' + escHtml(item.resource_name) + '</a>'
                            : '<div class="list-row-title" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + escHtml(item.resource_name) + '</div>') +
                        '<div style="font-size:12px;color:var(--color-gray-500);margin-top:2px">' + time + '</div>' +
                    '</div>' +
                    '<div class="trash-actions">' +
                        '<button class="trash-action-btn trash-action-restore" onclick="restoreItem(' + item.trash_id + ', \'' + escAttr(item.resource_name) + '\')" aria-label="恢复">恢复</button>' +
                        '<button class="trash-action-btn trash-action-delete" onclick="permanentDeleteItem(' + item.trash_id + ', \'' + escAttr(item.resource_name) + '\')" aria-label="永久删除">删除</button>' +
                    '</div>' +
                '</div>';
            }).join('');

            renderPagination('trash-pagination', currentPage, totalPages, function(page) { currentPage = page; loadTrash(); });

            // In selectAllMode, auto-select all rows on current page
            if (selectAllMode) {
                selectedIds = [];
                items.forEach(function(item) {
                    selectedIds.push(item.trash_id);
                });
                selectAllTotal = totalItems;
                var boxes = document.querySelectorAll('.trash-item-checkbox');
                boxes.forEach(function(b) { b.checked = true; });
            }

            updateBatchBar();
        } catch(e) {
            if (request !== activeRequest) return;
            BookStarkState.render(listEl, {
                type: 'error',
                title: tr('trash.load_failed', '加载失败'),
                message: tr('trash.load_failed.hint', '请检查网络后重试'),
                actionText: tr('common.retry', '重试'),
                onAction: loadTrash
            });
        } finally {
            if (request === activeRequest) {
                activeRequest = null;
                listEl.setAttribute('aria-busy', 'false');
            }
        }
    }

    if (window.BookStarkTabURL) {
        var initialType = window.BookStarkTabURL.get('tab', ['all', 'book', 'blog', 'bookmark', 'document', 'task', 'topic'], '');
        currentType = initialType === 'all' ? '' : initialType;
    }
    syncFilterTabs();
    loadTrash();
})();
