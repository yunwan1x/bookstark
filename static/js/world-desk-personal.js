import {tr, el, button, link, read, save, icon} from './world-ui.js';
import {action, tool, group, heading, field, labeled, feedback, problem, search, modal} from './world-desk-ui.js';

function formatBytes(n) {
    const v = Number(n) || 0;
    if (v < 1024) return v + ' B';
    if (v < 1024 * 1024) return (v / 1024).toFixed(1) + ' KB';
    return (v / (1024 * 1024)).toFixed(2) + ' MB';
}
function shortDate(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
async function copyText(text) {
    try {
        if (window.BookStarkCopyText) { await window.BookStarkCopyText(text); return true; }
        await navigator.clipboard.writeText(text);
        return true;
    } catch { return false; }
}

/* ==================== IMAGES (#images) ==================== */
export function createImages({root}) {
    const filters = { keyword: '' };
    let viewMode = localStorage.getItem('images-view-mode') === 'list' ? 'list' : 'grid';

    return {
        show({surface, signal}) {
            surface.classList.add('box', 'kd-surface', 'pr-surface');
            let items = [];
            let page = 1;
            let totalPages = 1;
            let selectMode = false;
            const selected = new Set();
            let listCtl = null;

            const titleNode = heading(tr('图库管理', 'Images'));
            titleNode.prepend(icon('images'), ' ');
            const statsBadge = titleNode.querySelector('small');
            statsBadge.textContent = '0';

            const find = search('images', tr('搜索图片文件名或路径…', 'Search image filename…'), filters, () => loadImages(1));
            const gridBtn = button('', () => { viewMode = 'grid'; localStorage.setItem('images-view-mode', 'grid'); syncView(); renderItems(); }, viewMode === 'grid' ? 'on' : '', 'grip');
            const listBtn = button('', () => { viewMode = 'list'; localStorage.setItem('images-view-mode', 'list'); syncView(); renderItems(); }, viewMode === 'list' ? 'on' : '', 'list');
            gridBtn.title = tr('网格视图', 'Grid'); listBtn.title = tr('列表视图', 'List');
            const viewSeg = group('div', 'pr-seg', gridBtn, listBtn);

            const selectBtn = action('toggle-select', tr('批量选择', 'Select'), () => {
                selectMode = !selectMode;
                if (!selectMode) selected.clear();
                syncSelectUI();
                renderItems();
            }, 'secondary', 'square-check');

            const fileInput = el('input');
            fileInput.type = 'file';
            fileInput.multiple = true;
            fileInput.accept = 'image/*';
            fileInput.hidden = true;
            fileInput.onchange = () => {
                if (fileInput.files?.length) uploadFiles(fileInput.files);
                fileInput.value = '';
            };
            const uploadBtn = action('upload-img', tr('上传图片', 'Upload'), () => fileInput.click(), 'primary', 'cloud-arrow-up');
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), find, viewSeg, selectBtn, uploadBtn, fileInput);

            const body = el('div', 'pr-body');
            const dropZone = el('div', 'pr-img-drop');
            const tip = group('div', 'pr-tip info', icon('cloud-arrow-up'), el('span', '', tr('支持将图片直接拖入此书桌区域上传；点击图片可大图预览并一键复制链接或 Markdown。', 'Drag & drop images here to upload. Click any image to preview or copy URL / Markdown.')));
            const batchBar = el('div', 'pr-batch-bar');
            batchBar.hidden = true;
            const listWrap = el('div');
            const pagerWrap = el('div', 'pr-pager');

            dropZone.append(tip, batchBar, listWrap, pagerWrap);
            body.append(dropZone);
            surface.replaceChildren(bar, body);

            let dragDepth = 0;
            dropZone.ondragenter = e => { e.preventDefault(); dragDepth++; dropZone.classList.add('drag'); };
            dropZone.ondragover = e => { e.preventDefault(); };
            dropZone.ondragleave = e => { e.preventDefault(); dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) dropZone.classList.remove('drag'); };
            dropZone.ondrop = e => {
                e.preventDefault(); dragDepth = 0; dropZone.classList.remove('drag');
                if (e.dataTransfer?.files?.length) uploadFiles(e.dataTransfer.files);
            };

            function syncView() {
                gridBtn.classList.toggle('on', viewMode === 'grid');
                listBtn.classList.toggle('on', viewMode === 'list');
            }

            function syncSelectUI() {
                selectBtn.classList.toggle('on', selectMode);
                dropZone.classList.toggle('pr-select-mode', selectMode);
                batchBar.hidden = !selectMode;
                if (!selectMode) return;
                const allSel = items.length > 0 && items.every(i => selected.has(i.id));
                const delBtn = button(tr('批量删除', 'Delete selected'), confirmBatchDelete, 'pr-danger-btn', 'trash-can');
                delBtn.disabled = selected.size === 0;
                batchBar.replaceChildren(
                    el('strong', '', tr(`已选 ${selected.size} 张`, `${selected.size} selected`)),
                    action('sel-all-img', allSel ? tr('取消全选', 'Deselect all') : tr('全选本页', 'Select page'), () => {
                        if (allSel) items.forEach(i => selected.delete(i.id));
                        else items.forEach(i => selected.add(i.id));
                        syncSelectUI(); renderItems();
                    }, 'secondary kd-sm-btn'),
                    delBtn,
                    action('cancel-sel-img', tr('退出选择', 'Done'), () => {
                        selectMode = false; selected.clear(); syncSelectUI(); renderItems();
                    }, 'secondary kd-sm-btn')
                );
            }

            async function uploadFiles(fileList) {
                const imgs = Array.from(fileList).filter(f => f.type?.startsWith('image/'));
                if (!imgs.length) { feedback(tr('请选择图片文件', 'Choose image files')); return; }
                feedback(tr(`正在上传 ${imgs.length} 张图片…`, `Uploading ${imgs.length} image(s)…`));
                let ok = 0, fail = 0;
                for (const file of imgs) {
                    try {
                        const fd = new FormData();
                        fd.append('file', file);
                        const res = await window.csrfFetch('/api/uploads', { method: 'POST', body: fd, offlinePolicy: 'reject' });
                        const d = await res.json();
                        if (!res.ok || d.code !== 0) fail++;
                        else ok++;
                    } catch { fail++; }
                }
                if (ok) { feedback(tr(`成功上传 ${ok} 张图片`, `Uploaded ${ok} image(s)`)); loadImages(1); }
                if (fail) feedback(tr(`${fail} 张上传失败`, `${fail} failed`));
            }

            function confirmDeleteOne(img) {
                modal(root, tr('删除图片', 'Delete image'), [
                    el('p', 'kd-picker-hint', tr(`确定永久删除「${img.file_name}」吗？`, `Permanently delete "${img.file_name}"?`))
                ], tr('确认删除', 'Delete'), async () => {
                    await save(`/api/uploads/${img.id}`, {}, 'DELETE');
                    feedback(tr('图片已删除', 'Image deleted'));
                    loadImages(page);
                });
            }

            function confirmBatchDelete() {
                const ids = Array.from(selected);
                if (!ids.length) return;
                modal(root, tr('批量删除图片', 'Delete images'), [
                    el('p', 'kd-picker-hint', tr(`确定删除选中的 ${ids.length} 张图片吗？此操作不可恢复。`, `Permanently delete ${ids.length} selected images?`))
                ], tr('确认删除', 'Delete'), async () => {
                    let ok = 0;
                    for (const id of ids) {
                        try { await save(`/api/uploads/${id}`, {}, 'DELETE'); ok++; } catch {}
                    }
                    selected.clear(); selectMode = false; syncSelectUI();
                    feedback(tr(`已删除 ${ok} 张图片`, `Deleted ${ok} image(s)`));
                    loadImages(page);
                });
            }

            function openPreview(img) {
                const fullUrl = img.url || '';
                const absUrl = fullUrl.startsWith('/') ? location.origin + fullUrl : fullUrl;
                const im = el('img', 'pr-preview-img');
                im.src = fullUrl;
                im.alt = img.file_name || '';
                const dims = img.width && img.height ? `${img.width}×${img.height}` : '-';
                const meta = el('p', 'kd-picker-hint', `${img.file_name} · ${dims} · ${formatBytes(img.file_size)} · ${shortDate(img.create_time)}`);
                const ops = group('div', 'pr-pills',
                    action('copy-raw', tr('复制链接', 'Copy URL'), async () => {
                        if (await copyText(absUrl)) feedback(tr('已复制原图链接', 'URL copied'));
                    }, 'primary kd-sm-btn', 'copy'),
                    action('copy-md', tr('复制 Markdown', 'Copy Markdown'), async () => {
                        if (await copyText(`![${img.file_name || 'image'}](${fullUrl})`)) feedback(tr('已复制 Markdown', 'Markdown copied'));
                    }, 'secondary kd-sm-btn', 'code'),
                    button(tr('删除', 'Delete'), () => { dlg.close(); confirmDeleteOne(img); }, 'pr-danger-btn', 'trash-can')
                );
                const dlg = modal(root, tr('图片预览', 'Image preview'), [im, meta, ops]);
                dlg.classList.add('kd-modal-wide');
            }

            async function loadImages(targetPage) {
                listCtl?.abort();
                const ctl = listCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                listWrap.replaceChildren(el('p', 'empty', tr('正在加载图库…', 'Loading images…')));
                const q = new URLSearchParams({ page: String(targetPage), page_size: '20' });
                if (filters.keyword.trim()) q.set('keyword', filters.keyword.trim());
                try {
                    const res = await read('/api/uploads?' + q, ctl.signal);
                    if (ctl.signal.aborted) return;
                    items = Array.isArray(res.data) ? res.data : [];
                    page = targetPage;
                    totalPages = Math.max(1, Number(res.total_pages) || 1);
                    if (!items.length && res.total > 0 && page > totalPages) return loadImages(totalPages);
                    statsBadge.textContent = `${res.total || 0} ${tr('张', '')} · ${formatBytes(res.total_size || 0)}`;
                    renderItems();
                    renderPager();
                } catch {
                    if (!ctl.signal.aborted) problem(listWrap, () => loadImages(targetPage));
                }
            }

            function renderPager() {
                if (totalPages <= 1) { pagerWrap.replaceChildren(); return; }
                const prev = action('img-prev', tr('上一页', 'Prev'), () => loadImages(page - 1), 'secondary kd-sm-btn');
                const next = action('img-next', tr('下一页', 'Next'), () => loadImages(page + 1), 'secondary kd-sm-btn');
                prev.disabled = page <= 1;
                next.disabled = page >= totalPages;
                pagerWrap.replaceChildren(prev, el('span', '', tr(`第 ${page} / ${totalPages} 页`, `Page ${page} / ${totalPages}`)), next);
            }

            function renderItems() {
                if (!items.length) {
                    listWrap.replaceChildren(group('div', 'kd-empty-state',
                        icon('images'),
                        el('h3', '', filters.keyword.trim() ? tr('没有匹配的图片', 'No matching images') : tr('图库还是空的', 'No images yet')),
                        el('p', '', tr('点击右上角「上传图片」或直接把图片拖进来即可保存。', 'Click Upload or drag & drop images here.'))
                    ));
                    return;
                }
                if (viewMode === 'list') {
                    const wrap = el('div', 'pr-img-list');
                    for (const img of items) {
                        const sel = selectMode && selected.has(img.id);
                        const row = el('div', 'pr-img-row' + (sel ? ' sel' : ''));
                        if (selectMode) {
                            const chk = group('button', 'pr-chk' + (sel ? ' on' : ''), sel ? icon('check') : null);
                            chk.type = 'button';
                            chk.onclick = () => { sel ? selected.delete(img.id) : selected.add(img.id); syncSelectUI(); renderItems(); };
                            row.append(chk);
                        }
                        const thumb = el('img', 'pr-img-row-thumb');
                        thumb.src = img.thumb_url || img.url;
                        thumb.alt = img.file_name || '';
                        thumb.loading = 'lazy';
                        thumb.onclick = () => selectMode ? (sel ? selected.delete(img.id) : selected.add(img.id), syncSelectUI(), renderItems()) : openPreview(img);
                        const info = group('div', 'kd-res-info',
                            el('b', '', img.file_name || ''),
                            el('small', '', `${img.width && img.height ? img.width + '×' + img.height + ' · ' : ''}${formatBytes(img.file_size)} · ${shortDate(img.create_time)}`)
                        );
                        const fullUrl = (img.url || '').startsWith('/') ? location.origin + img.url : (img.url || '');
                        const copyBtn = action('copy-row', tr('复制链接', 'Copy'), async () => {
                            if (await copyText(fullUrl)) feedback(tr('链接已复制', 'URL copied'));
                        }, 'secondary kd-sm-btn', 'copy');
                        const delBtn = tool('del-row', tr('删除图片', 'Delete'), 'trash-can', () => confirmDeleteOne(img));
                        delBtn.classList.add('kd-danger-icon');
                        row.append(thumb, info, copyBtn, delBtn);
                        wrap.append(row);
                    }
                    listWrap.replaceChildren(wrap);
                    return;
                }

                const grid = el('div', 'pr-img-grid');
                for (const img of items) {
                    const sel = selectMode && selected.has(img.id);
                    const card = el('div', 'pr-img-card' + (sel ? ' sel' : ''));
                    const thumbBox = el('div', 'pr-img-thumb');
                    const im = el('img');
                    im.src = img.thumb_url || img.url;
                    im.alt = img.file_name || '';
                    im.loading = 'lazy';
                    thumbBox.append(im);
                    if (img.width && img.height) thumbBox.append(el('span', 'pr-img-dims', `${img.width}×${img.height}`));
                    const chk = group('span', 'pr-img-chk', sel ? icon('check') : null);
                    thumbBox.append(chk);
                    thumbBox.onclick = () => {
                        if (selectMode) { sel ? selected.delete(img.id) : selected.add(img.id); syncSelectUI(); renderItems(); }
                        else openPreview(img);
                    };

                    const fullUrl = (img.url || '').startsWith('/') ? location.origin + img.url : (img.url || '');
                    const copyBtn = el('button', 'copy-btn');
                    copyBtn.type = 'button';
                    const copyLbl = el('span');
                    copyLbl.append(document.createTextNode(tr('复制', 'Copy')), el('span', 'copy-long', tr('链接', ' URL')));
                    copyBtn.append(icon('copy'), copyLbl);
                    copyBtn.onclick = async () => { if (await copyText(fullUrl)) feedback(tr('链接已复制', 'URL copied')); };
                    const eyeBtn = button('', () => openPreview(img), 'eye-btn', 'eye');
                    eyeBtn.title = tr('预览', 'Preview');
                    const delBtn = button('', () => confirmDeleteOne(img), 'del-btn', 'trash-can');
                    delBtn.title = tr('删除', 'Delete');

                    const cbody = group('div', 'pr-img-body',
                        el('div', 'pr-img-name', img.file_name || ''),
                        group('div', 'pr-img-meta', el('span', '', formatBytes(img.file_size)), el('span', '', shortDate(img.create_time))),
                        group('div', 'pr-img-acts', copyBtn, eyeBtn, delBtn)
                    );
                    cbody.firstChild.title = img.file_name || '';
                    card.append(thumbBox, cbody);
                    grid.append(card);
                }
                listWrap.replaceChildren(grid);
            }

            loadImages(1);
        }
    };
}

/* ==================== TRASH (#trash) ==================== */
export function createTrash({root}) {
    const TYPE_META = {
        book:     { label: () => tr('书籍', 'Book'),     cls: 'pr-b-muted' },
        blog:     { label: () => tr('文笔', 'Note'),     cls: 'pr-b-gold' },
        bookmark: { label: () => tr('书签', 'Bookmark'), cls: 'pr-b-teal' },
        document: { label: () => tr('章节', 'Chapter'),  cls: 'pr-b-gold' },
        task:     { label: () => tr('任务', 'Task'),     cls: 'pr-b-ok' },
        topic:    { label: () => tr('专题', 'Topic'),    cls: 'pr-b-teal' }
    };

    return {
        show({surface, signal}) {
            surface.classList.add('box', 'kd-surface', 'pr-surface');
            let currentType = '';
            let page = 1;
            let totalPages = 1;
            let totalItems = 0;
            let items = [];
            const selected = new Set();
            let listCtl = null;

            const titleNode = heading(tr('回收站', 'Trash'));
            titleNode.prepend(icon('trash-can'), ' ');
            const countBadge = titleNode.querySelector('small');
            countBadge.textContent = '0';

            const purgeBtn = button(tr('清空回收站', 'Empty trash'), confirmPurge, 'pr-danger-btn', 'broom');
            purgeBtn.hidden = true;
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), purgeBtn);

            const body = el('div', 'pr-body');
            const filterWrap = el('div', 'pr-pills');
            const tip = group('div', 'pr-tip', icon('circle-info'), el('span', '', tr('回收站中的内容会保留 30 天，超期后自动永久清理；支持单条或批量恢复至原书桌。', 'Items stay in Trash for 30 days before permanent removal. Restore items individually or in batch.')));
            const batchBar = el('div', 'pr-batch-bar');
            batchBar.hidden = true;
            const listWrap = el('div', 'pr-trash-list');
            const pagerWrap = el('div', 'pr-pager');

            body.append(filterWrap, tip, batchBar, listWrap, pagerWrap);
            surface.replaceChildren(bar, body);

            const filterSpecs = [
                ['', tr('全部', 'All')],
                ['book', tr('书籍', 'Books')],
                ['blog', tr('文笔', 'Notes')],
                ['bookmark', tr('书签', 'Bookmarks')],
                ['document', tr('章节', 'Chapters')],
                ['task', tr('任务', 'Tasks')],
                ['topic', tr('专题', 'Topics')]
            ];

            function renderFilters() {
                filterWrap.replaceChildren(...filterSpecs.map(([k, lbl]) => {
                    const b = el('button', 'pr-pill' + (currentType === k ? ' on' : ''));
                    b.type = 'button';
                    b.textContent = lbl;
                    b.onclick = () => { currentType = k; selected.clear(); renderFilters(); loadTrash(1); };
                    return b;
                }));
            }

            function renderBatchBar() {
                batchBar.hidden = selected.size === 0;
                if (!selected.size) return;
                const allSel = items.length > 0 && items.every(i => selected.has(i.trash_id));
                const chk = group('button', 'pr-chk' + (allSel ? ' on' : ''), allSel ? icon('check') : null);
                chk.type = 'button';
                chk.onclick = () => {
                    if (allSel) items.forEach(i => selected.delete(i.trash_id));
                    else items.forEach(i => selected.add(i.trash_id));
                    renderBatchBar(); renderList();
                };
                batchBar.replaceChildren(
                    chk,
                    el('strong', '', tr(`已选 ${selected.size} 项`, `${selected.size} selected`)),
                    action('batch-restore', tr('批量恢复', 'Restore'), confirmBatchRestore, 'primary kd-sm-btn', 'rotate-left'),
                    button(tr('彻底删除', 'Delete forever'), confirmBatchDelete, 'pr-danger-btn', 'trash-can'),
                    action('clear-sel-trash', tr('取消选择', 'Clear'), () => { selected.clear(); renderBatchBar(); renderList(); }, 'secondary kd-sm-btn')
                );
            }

            function confirmRestore(item) {
                modal(root, tr('恢复内容', 'Restore item'), [
                    el('p', 'kd-picker-hint', tr(`确定恢复「${item.resource_name}」到原书桌吗？`, `Restore "${item.resource_name}"?`))
                ], tr('确认恢复', 'Restore'), async () => {
                    await save(`/api/trash/${item.trash_id}/restore`, {}, 'POST');
                    selected.delete(item.trash_id);
                    feedback(tr('恢复成功', 'Restored'));
                    loadTrash(page);
                });
            }

            function confirmDelete(item) {
                modal(root, tr('永久删除', 'Delete permanently'), [
                    el('p', 'kd-picker-hint', tr(`确定永久删除「${item.resource_name}」？此操作不可恢复。`, `Permanently delete "${item.resource_name}"? This cannot be undone.`))
                ], tr('永久删除', 'Delete'), async () => {
                    await save(`/api/trash/${item.trash_id}`, {}, 'DELETE');
                    selected.delete(item.trash_id);
                    feedback(tr('已永久删除', 'Deleted permanently'));
                    loadTrash(page);
                });
            }

            function confirmBatchRestore() {
                const ids = Array.from(selected);
                modal(root, tr('批量恢复', 'Restore selected'), [
                    el('p', 'kd-picker-hint', tr(`确定恢复选中的 ${ids.length} 个项目？`, `Restore ${ids.length} selected items?`))
                ], tr('确认恢复', 'Restore'), async () => {
                    await save('/api/trash/batch-restore', { ids }, 'POST');
                    selected.clear();
                    feedback(tr('批量恢复成功', 'Items restored'));
                    loadTrash(page);
                });
            }

            function confirmBatchDelete() {
                const ids = Array.from(selected);
                modal(root, tr('批量彻底删除', 'Delete permanently'), [
                    el('p', 'kd-picker-hint', tr(`确定永久删除选中的 ${ids.length} 个项目？此操作不可恢复。`, `Permanently delete ${ids.length} selected items?`))
                ], tr('永久删除', 'Delete'), async () => {
                    await save('/api/trash/batch-delete', { ids }, 'POST');
                    selected.clear();
                    feedback(tr('已永久删除选中项目', 'Deleted permanently'));
                    loadTrash(page);
                });
            }

            function confirmPurge() {
                modal(root, tr('清空回收站', 'Empty trash'), [
                    el('p', 'kd-picker-hint', tr('确定清空整个回收站？所有项目将被永久删除，此操作不可恢复。', 'Permanently delete all items in Trash? This cannot be undone.'))
                ], tr('确认清空', 'Empty trash'), async () => {
                    await save('/api/trash/purge', {}, 'DELETE');
                    selected.clear();
                    feedback(tr('回收站已清空', 'Trash emptied'));
                    loadTrash(1);
                });
            }

            async function loadTrash(targetPage) {
                listCtl?.abort();
                const ctl = listCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                listWrap.replaceChildren(el('p', 'empty', tr('正在读取回收站…', 'Loading trash…')));
                const q = new URLSearchParams({ page: String(targetPage), page_size: '20' });
                if (currentType) q.set('type', currentType);
                try {
                    const res = await read('/api/trash?' + q, ctl.signal);
                    if (ctl.signal.aborted) return;
                    items = Array.isArray(res.data) ? res.data : [];
                    totalItems = Number(res.total) || 0;
                    totalPages = Math.max(1, Number(res.total_pages) || Math.ceil(totalItems / 20));
                    page = targetPage;
                    if (!items.length && totalItems > 0 && page > totalPages) return loadTrash(totalPages);
                    countBadge.textContent = tr(`共 ${totalItems} 项`, `${totalItems}`);
                    purgeBtn.hidden = totalItems <= 0;
                    renderBatchBar();
                    renderList();
                    renderPager();
                } catch {
                    if (!ctl.signal.aborted) problem(listWrap, () => loadTrash(targetPage));
                }
            }

            function renderList() {
                if (!items.length) {
                    listWrap.replaceChildren(group('div', 'kd-empty-state',
                        icon('trash-can'),
                        el('h3', '', tr('回收站为空', 'Trash is empty')),
                        el('p', '', tr('这里暂时没有已删除的内容。', 'Deleted items will appear here for 30 days.'))
                    ));
                    return;
                }
                listWrap.replaceChildren(...items.map(item => {
                    const meta = TYPE_META[item.resource_type] || { label: () => item.resource_type, cls: 'pr-b-muted' };
                    const sel = selected.has(item.trash_id);
                    const chk = group('button', 'pr-chk' + (sel ? ' on' : ''), sel ? icon('check') : null);
                    chk.type = 'button';
                    chk.setAttribute('aria-label', tr('选择', 'Select'));
                    chk.onclick = () => { sel ? selected.delete(item.trash_id) : selected.add(item.trash_id); renderBatchBar(); renderList(); };

                    const timeStr = item.delete_time ? String(item.delete_time).slice(0, 16).replace('T', ' ') : '';
                    const info = group('div', 'kd-res-info',
                        el('b', '', item.resource_name || tr('未命名', 'Untitled')),
                        el('small', '', timeStr ? tr(`删除于 ${timeStr}`, `Deleted ${timeStr}`) : '')
                    );
                    const restoreBtn = action('restore-trash', tr('恢复', 'Restore'), () => confirmRestore(item), 'secondary kd-sm-btn', 'rotate-left');
                    const delBtn = button(tr('彻底删除', 'Delete'), () => confirmDelete(item), 'pr-danger-btn');
                    delBtn.style.height = '29px';
                    return group('div', 'pr-trash-row', chk, el('span', 'pr-badge ' + meta.cls, meta.label()), info, restoreBtn, delBtn);
                }));
            }

            function renderPager() {
                if (totalPages <= 1) { pagerWrap.replaceChildren(); return; }
                const prev = action('trash-prev', tr('上一页', 'Prev'), () => loadTrash(page - 1), 'secondary kd-sm-btn');
                const next = action('trash-next', tr('下一页', 'Next'), () => loadTrash(page + 1), 'secondary kd-sm-btn');
                prev.disabled = page <= 1;
                next.disabled = page >= totalPages;
                pagerWrap.replaceChildren(prev, el('span', '', tr(`第 ${page} / ${totalPages} 页`, `Page ${page} / ${totalPages}`)), next);
            }

            renderFilters();
            loadTrash(1);
        }
    };
}

/* ==================== PROFILE (#profile) ==================== */
export function createProfile({root}) {
    let activeTab = 'profile';
    let drawerOpen = false;
    let closeDrawer = null;

    return {
        escape() {
            if (drawerOpen && closeDrawer) { closeDrawer(); return true; }
            return false;
        },
        show({surface, signal, detail}) {
            if (detail?.tab) activeTab = detail.tab;
            const isAdmin = document.body.dataset.roomAdmin === 'true';
            surface.classList.add('box', 'kd-surface', 'pr-surface');
            const compact = matchMedia('(max-width: 900px)');

            const titleNode = heading(tr('个人设置', 'Settings'));
            titleNode.prepend(icon('sliders'), ' ');
            const accountBadge = titleNode.querySelector('small');
            accountBadge.hidden = true;

            const logoutBtn = action('logout-btn', tr('退出登录', 'Sign out'), () => {
                modal(root, tr('退出登录', 'Sign out'), [
                    el('p', 'kd-picker-hint', tr('确定退出当前账号吗？', 'Sign out of this account?'))
                ], tr('退出登录', 'Sign out'), async () => {
                    await save('/api/logout', {}, 'POST').catch(() => {});
                    await window.BookStarkPWA?.clearSessionCache();
                    location.assign('/login');
                });
            }, 'secondary', 'right-from-bracket');

            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), logoutBtn);

            const mobileToggle = action('toggle-prof-rail', tr('设置分区', 'Sections'), () => setDrawer(!drawerOpen), 'secondary kd-mobile-toggle', 'bars');
            const mobileCurrent = el('span', 'kd-mobile-current');
            const mobileBar = group('div', 'kd-mobile-bar', mobileToggle, mobileCurrent);

            const backdrop = el('div', 'rail-backdrop');
            backdrop.onclick = () => setDrawer(false);
            const rail = el('aside', 'kd-rail');
            const railHead = group('div', 'rail-head', el('strong', '', tr('设置分区', 'Settings')), tool('close-prof', tr('关闭', 'Close'), 'xmark', () => setDrawer(false)));
            const railNav = el('div', 'kd-topic-list');
            rail.append(railHead, railNav);

            const detailPane = el('div', 'kd-detail');
            const body = group('div', 'kd-body pr-profile-body', backdrop, rail, detailPane);
            surface.replaceChildren(bar, mobileBar, body);

            function setDrawer(open) {
                drawerOpen = !!open && compact.matches;
                surface.classList.toggle('drawer-open', drawerOpen);
            }
            closeDrawer = () => setDrawer(false);

            const sections = [
                { key: 'profile', icon: 'id-card', label: tr('个人资料与安全', 'Profile & Security'), group: 'main' },
                { key: 'reminders', icon: 'envelope-open-text', label: tr('任务邮件提醒', 'Task Reminders'), group: 'main' },
                { key: 'pwa', icon: 'cloud', label: tr('PWA 与离线同步', 'PWA & Offline'), group: 'main' },
                { key: 'api', icon: 'key', label: tr('API Token 与扩展', 'API Tokens'), group: 'main' }
            ];
            if (isAdmin) sections.push({ key: 'friend-links', icon: 'link', label: tr('友情链接管理', 'Friend Links'), group: 'admin' });

            function renderRail() {
                railNav.replaceChildren(el('div', 'pr-rail-sec', tr('账户与偏好', 'Account')));
                let addedAdmin = false;
                for (const s of sections) {
                    if (s.group === 'admin' && !addedAdmin) {
                        railNav.append(el('div', 'pr-rail-sec', tr('站点展示（管理员）', 'Site (Admin)')));
                        addedAdmin = true;
                    }
                    const b = el('button', 'pr-rail-nav' + (activeTab === s.key ? ' on' : ''));
                    b.type = 'button';
                    b.append(icon(s.icon), el('span', '', s.label));
                    b.onclick = () => { activeTab = s.key; setDrawer(false); renderRail(); renderSection(); };
                    railNav.append(b);
                }
                const cur = sections.find(s => s.key === activeTab) || sections[0];
                mobileCurrent.textContent = tr('当前：', 'Section: ') + cur.label;
            }

            async function renderSection() {
                if (activeTab === 'profile') return renderProfilePanel();
                if (activeTab === 'reminders') return renderRemindersPanel();
                if (activeTab === 'pwa') return renderPwaPanel();
                if (activeTab === 'api') return renderApiPanel();
                if (activeTab === 'friend-links' && isAdmin) return renderFriendLinksPanel();
                renderProfilePanel();
            }

            async function renderProfilePanel() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取个人资料…', 'Loading profile…')));
                try {
                    const res = await read('/api/profile', signal);
                    if (signal.aborted) return;
                    const p = res.data || {};
                    accountBadge.textContent = p.account || '';
                    accountBadge.hidden = !p.account;

                    const accInput = el('input'); accInput.value = p.account || ''; accInput.readOnly = true;
                    const emailInput = el('input'); emailInput.type = 'email'; emailInput.value = p.email || '';
                    const langSel = el('select');
                    langSel.append(new Option('简体中文', 'zh'), new Option('English', 'en'));
                    langSel.value = document.documentElement.lang.startsWith('en') ? 'en' : 'zh';
                    langSel.onchange = () => {
                        location.href = '/api/set-lang?lang=' + encodeURIComponent(langSel.value) + '&redirect=' + encodeURIComponent('/world#profile');
                    };

                    const themeSel = el('select');
                    for (const [v, lbl] of [
                        ['light', tr('默认清爽浅色', 'Light')], ['nvidia', 'Nvidia'], ['apple', 'Apple'],
                        ['glass', 'Glass'], ['hud', 'HUD Dark'], ['hud-light', 'HUD Light']
                    ]) themeSel.append(new Option(lbl, v));
                    if (window.BookStarkTheme?.get) themeSel.value = window.BookStarkTheme.get() || 'light';
                    themeSel.onchange = () => { window.BookStarkTheme?.set?.(themeSel.value); feedback(tr('2D 主题已切换', 'Theme updated')); };

                    const homeSel = el('select');
                    for (const [v, lbl] of [
                        ['world', tr('湖畔书房 · 3D 世界 (/world)', '3D Lakeside World')],
                        ['home', tr('个人首页 (2D)', 'Home (2D)')],
                        ['notes', tr('笔记', 'Notes')], ['tasks', tr('待办', 'Tasks')],
                        ['articles', tr('文章', 'Articles')], ['books', tr('书籍', 'Books')],
                        ['bookmarks', tr('书签', 'Bookmarks')], ['shares', tr('广场', 'Shares')], ['search', tr('搜索', 'Search')]
                    ]) homeSel.append(new Option(lbl, v));
                    homeSel.value = p.default_home || 'home';

                    const saveBtn = action('save-profile', tr('保存个人设置', 'Save profile'), async () => {
                        saveBtn.disabled = true;
                        try {
                            await save('/api/profile', { email: emailInput.value.trim(), default_home: homeSel.value }, 'PUT');
                            feedback(tr('个人设置已保存', 'Profile saved'));
                        } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                        finally { saveBtn.disabled = false; }
                    }, 'primary', 'floppy-disk');

                    const infoCard = group('div', 'pr-card',
                        group('div', 'pr-card-head', el('h2', '', tr('基本资料与默认首页', 'Account & Preferences')), el('span', 'pr-badge pr-b-ok', tr('已同步云端', 'Synced'))),
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('登录账号', 'Account')), accInput),
                            group('div', 'pr-field', el('label', '', tr('电子邮箱', 'Email')), emailInput),
                            group('div', 'pr-field', el('label', '', tr('界面语言', 'Language')), langSel),
                            group('div', 'pr-field', el('label', '', tr('2D 页面主题', '2D Theme')), themeSel)
                        ),
                        group('div', 'pr-field', el('label', '', tr('登录后默认进入', 'Default landing page')), homeSel),
                        group('div', 'kd-dossier-ops', el('span', 'kd-spacer'), saveBtn)
                    );
                    infoCard.style.display = 'flex'; infoCard.style.flexDirection = 'column'; infoCard.style.gap = '12px';

                    // Password Card
                    const oldPwd = el('input'); oldPwd.type = 'password'; oldPwd.autocomplete = 'current-password';
                    const newPwd = el('input'); newPwd.type = 'password'; newPwd.autocomplete = 'new-password'; newPwd.placeholder = tr('至少 6 位字符', 'At least 6 chars');
                    const cfmPwd = el('input'); cfmPwd.type = 'password'; cfmPwd.autocomplete = 'new-password';
                    const pwdBtn = action('change-pwd', tr('更新密码', 'Update password'), async () => {
                        if (!oldPwd.value || !newPwd.value) return feedback(tr('请填写当前密码和新密码', 'Fill in old and new password'));
                        if (newPwd.value !== cfmPwd.value) return feedback(tr('两次输入的新密码不一致', 'Passwords do not match'));
                        pwdBtn.disabled = true;
                        try {
                            await save('/api/password', { old_password: oldPwd.value, new_password: newPwd.value }, 'PUT');
                            oldPwd.value = newPwd.value = cfmPwd.value = '';
                            feedback(tr('密码修改成功', 'Password updated'));
                        } catch (e) { feedback(e.message || tr('密码修改失败', 'Failed to update password')); }
                        finally { pwdBtn.disabled = false; }
                    }, 'secondary', 'shield-halved');

                    const pwdCard = group('div', 'pr-card',
                        group('div', 'pr-card-head', el('h2', '', tr('修改登录密码', 'Change Password'))),
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('当前密码', 'Current password')), oldPwd),
                            group('div', 'pr-field', el('label', '', tr('新密码', 'New password')), newPwd),
                            group('div', 'pr-field', el('label', '', tr('确认新密码', 'Confirm password')), cfmPwd)
                        ),
                        group('div', 'kd-dossier-ops', el('span', 'kd-spacer'), pwdBtn)
                    );
                    pwdCard.style.display = 'flex'; pwdCard.style.flexDirection = 'column'; pwdCard.style.gap = '12px';

                    detailPane.replaceChildren(infoCard, pwdCard);
                } catch {
                    if (!signal.aborted) problem(detailPane, renderProfilePanel);
                }
            }

            async function renderRemindersPanel() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取提醒配置…', 'Loading reminder settings…')));
                try {
                    const res = await read('/api/profile/task-reminder', signal);
                    if (signal.aborted) return;
                    const v = res.data || {};
                    const enabledChk = el('input'); enabledChk.type = 'checkbox'; enabledChk.checked = !!v.enabled; enabledChk.disabled = !v.available;
                    const overdueChk = el('input'); overdueChk.type = 'checkbox'; overdueChk.checked = !!v.include_overdue; overdueChk.disabled = !v.available;
                    const timeInp = el('input'); timeInp.type = 'time'; timeInp.value = v.send_time || '09:00'; timeInp.disabled = !v.available;
                    const beforeSel = el('select'); beforeSel.disabled = !v.available;
                    for (const [val, lbl] of [['0', tr('当天提醒', 'Same day')], ['1', tr('提前 1 天', '1 day before')], ['3', tr('提前 3 天', '3 days before')], ['7', tr('提前 7 天', '7 days before')]]) {
                        beforeSel.append(new Option(lbl, val));
                    }
                    beforeSel.value = String(v.remind_before_days || 0);
                    const emailDisplay = el('input'); emailDisplay.readOnly = true; emailDisplay.value = v.email || tr('未设置邮箱（请先在个人资料填写）', 'No email set');

                    const testBtn = action('test-mail', tr('发送测试邮件', 'Send test'), async () => {
                        testBtn.disabled = true;
                        try { await save('/api/profile/task-reminder/test', {}, 'POST'); feedback(tr('测试邮件已发送', 'Test email sent')); }
                        catch (e) { feedback(e.message || tr('发送失败', 'Failed to send')); }
                        finally { testBtn.disabled = false; }
                    }, 'secondary', 'paper-plane');
                    const saveBtn = action('save-rem', tr('保存提醒设置', 'Save'), async () => {
                        saveBtn.disabled = true;
                        try {
                            await save('/api/profile/task-reminder', {
                                enabled: enabledChk.checked,
                                send_time: timeInp.value || '09:00',
                                remind_before_days: parseInt(beforeSel.value, 10) || 0,
                                include_overdue: overdueChk.checked
                            }, 'PUT');
                            feedback(tr('提醒设置已保存', 'Saved'));
                        } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                        finally { saveBtn.disabled = false; }
                    }, 'primary', 'floppy-disk');

                    const card = el('div', 'pr-card');
                    card.style.display = 'flex'; card.style.flexDirection = 'column'; card.style.gap = '12px';
                    card.append(group('div', 'pr-card-head', el('h2', '', tr('任务邮件提醒', 'Task Email Reminders'))));
                    if (!v.available) card.append(group('div', 'pr-tip', icon('triangle-exclamation'), el('span', '', tr('管理员尚未配置 SMTP 邮件服务，暂不可启用。', 'SMTP mail is not configured by admin yet.'))));
                    card.append(
                        group('div', 'pr-toggle-row',
                            group('div', '', el('strong', '', tr('启用每日任务提醒', 'Enable daily task reminders')), el('small', '', tr('按设定时间汇总即将到期与未完成待办', 'Receive a daily digest of upcoming tasks'))),
                            group('label', 'pr-switch', enabledChk, el('span'))
                        ),
                        group('div', 'pr-field', el('label', '', tr('接收邮箱', 'Recipient email')), emailDisplay),
                        group('div', 'pr-form-grid',
                            group('div', 'pr-field', el('label', '', tr('发送时间', 'Send time')), timeInp),
                            group('div', 'pr-field', el('label', '', tr('提前提醒天数', 'Remind before')), beforeSel)
                        ),
                        group('div', 'pr-toggle-row',
                            group('div', '', el('strong', '', tr('包含已逾期任务', 'Include overdue tasks')), el('small', '', tr('在提醒邮件中同时列出逾期未完成的任务', 'List past-due open tasks as well'))),
                            group('label', 'pr-switch', overdueChk, el('span'))
                        ),
                        el('p', 'kd-picker-hint', v.last_processed_date ? tr(`最近发送日期：${v.last_processed_date}`, `Last sent: ${v.last_processed_date}`) : tr('尚未发送过提醒邮件', 'No reminder sent yet')),
                        group('div', 'kd-dossier-ops', el('span', 'kd-spacer'), testBtn, saveBtn)
                    );
                    detailPane.replaceChildren(card);
                } catch {
                    if (!signal.aborted) problem(detailPane, renderRemindersPanel);
                }
            }

            async function renderPwaPanel() {
                const online = navigator.onLine;
                let storageText = tr('浏览器不支持容量查询', 'Storage estimate unavailable');
                try {
                    const est = await navigator.storage?.estimate?.();
                    if (est && Number.isFinite(est.usage)) {
                        storageText = `${formatBytes(est.usage)}${est.quota ? ' / ' + formatBytes(est.quota) : ''}`;
                    }
                } catch {}
                let swState = tr('未注册', 'Not registered');
                try {
                    const reg = await navigator.serviceWorker?.getRegistration?.();
                    if (reg?.active) swState = tr('运行中 (Active)', 'Active');
                    else if (reg?.installing) swState = tr('安装中', 'Installing');
                } catch {}

                const refreshSw = action('sw-update', tr('检查更新并刷新', 'Check update'), async () => {
                    try {
                        const reg = await navigator.serviceWorker?.getRegistration?.();
                        if (reg) await reg.update();
                        feedback(tr('已检查 Service Worker 更新', 'Checked for updates'));
                    } catch { feedback(tr('检查失败', 'Update check failed')); }
                }, 'secondary', 'rotate');
                const clearCache = button(tr('清理离线缓存', 'Clear caches'), async () => {
                    try {
                        const names = await caches?.keys?.() || [];
                        await Promise.all(names.map(n => caches.delete(n)));
                        feedback(tr(`已清理 ${names.length} 项缓存`, `Cleared ${names.length} cache(s)`));
                        renderPwaPanel();
                    } catch { feedback(tr('清理失败', 'Failed to clear')); }
                }, 'pr-danger-btn', 'broom');

                const card = el('div', 'pr-card');
                card.style.display = 'flex'; card.style.flexDirection = 'column'; card.style.gap = '12px';
                card.append(
                    group('div', 'pr-card-head', el('h2', '', tr('PWA 与离线状态', 'PWA & Offline Storage')), el('span', 'pr-badge ' + (online ? 'pr-b-ok' : 'pr-b-gold'), online ? tr('在线', 'Online') : tr('离线', 'Offline'))),
                    group('div', 'pr-kpi-row',
                        group('div', 'pr-kpi', el('span', '', tr('网络状态', 'Network')), el('strong', '', online ? tr('已连接', 'Online') : tr('离线', 'Offline'))),
                        group('div', 'pr-kpi', el('span', '', 'Service Worker'), el('strong', '', swState)),
                        group('div', 'pr-kpi', el('span', '', tr('本地缓存占用', 'Storage used')), el('strong', '', storageText)),
                        group('div', 'pr-kpi', el('span', '', tr('运行模式', 'Display mode')), el('strong', '', matchMedia('(display-mode: standalone)').matches ? 'PWA' : 'Web'))
                    ),
                    group('div', 'kd-dossier-ops', refreshSw, clearCache, link(tr('打开 2D 详细离线面板 ↗', 'Full 2D PWA panel ↗'), '/profile?tab=pwa', 'kd-res-open'))
                );
                detailPane.replaceChildren(card);
            }

            async function renderApiPanel() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取 API Token…', 'Loading API tokens…')));
                try {
                    const res = await read('/api/api-tokens', signal);
                    if (signal.aborted) return;
                    const tokens = Array.isArray(res.data) ? res.data : [];

                    const urlInp = el('input', 'pr-mono');
                    urlInp.readOnly = true;
                    urlInp.value = location.origin;
                    const copyUrlBtn = action('copy-ext-url', tr('复制地址', 'Copy'), async () => {
                        if (await copyText(urlInp.value)) feedback(tr('服务器地址已复制', 'URL copied'));
                    }, 'secondary', 'copy');

                    const createBtn = action('create-token', tr('新建 Token', 'New token'), () => {
                        const nameInp = field('text', tr('备注名称（如 Chrome 书签扩展）', 'Token name'), '', 'token-name');
                        modal(root, tr('新建 API Token', 'Create API Token'), [labeled(nameInp)], tr('生成', 'Create'), async () => {
                            const r = await save('/api/api-tokens', { name: nameInp.value.trim() }, 'POST');
                            const full = r?.token || '';
                            if (full) {
                                const box = el('input', 'pr-mono'); box.readOnly = true; box.value = full;
                                const cp = action('cp-tok', tr('复制完整 Token', 'Copy Token'), async () => {
                                    if (await copyText(full)) feedback(tr('Token 已复制', 'Token copied'));
                                }, 'primary', 'copy');
                                modal(root, tr('Token 已生成（仅展示一次）', 'Token created (shown once)'), [
                                    el('p', 'kd-picker-hint', tr('请立即复制保存，关闭窗口后将无法再次查看完整密钥。', 'Copy and save this token now. You will not be able to view it again.')),
                                    box, cp
                                ]);
                            }
                            renderApiPanel();
                        });
                    }, 'primary', 'plus');

                    const extCard = group('div', 'pr-card',
                        group('div', 'pr-card-head', el('h2', '', tr('书签浏览器扩展接入（Linkding 兼容）', 'Browser Extension (Linkding Compatible)')), createBtn),
                        group('div', 'kd-quick-bar', urlInp, copyUrlBtn),
                        el('p', 'kd-picker-hint', tr('在 Chrome / Firefox 的 Linkding 扩展中粘贴上方服务器地址与下方生成的 API Token 即可一键收藏书签。', 'Paste this server URL and an API Token below into the Linkding browser extension.'))
                    );
                    extCard.style.display = 'flex'; extCard.style.flexDirection = 'column'; extCard.style.gap = '10px';

                    const listCard = el('div', 'pr-card');
                    listCard.style.display = 'flex'; listCard.style.flexDirection = 'column'; listCard.style.gap = '8px';
                    listCard.append(group('div', 'pr-card-head', el('h2', '', tr('已签发 Token', 'Issued Tokens')), el('small', '', `${tokens.length}`)));
                    if (!tokens.length) {
                        listCard.append(el('p', 'kd-sec-empty', tr('尚未创建 API Token', 'No API tokens yet')));
                    } else {
                        for (const tk of tokens) {
                            const del = button(tr('吊销', 'Revoke'), () => {
                                modal(root, tr('吊销 API Token', 'Revoke token'), [
                                    el('p', 'kd-picker-hint', tr(`确定吊销「${tk.name || 'default'}」？使用该密钥的扩展将立即失效。`, `Revoke "${tk.name || 'default'}"?`))
                                ], tr('确认吊销', 'Revoke'), async () => {
                                    await save(`/api/api-tokens/${tk.token_id}`, {}, 'DELETE');
                                    feedback(tr('Token 已吊销', 'Token revoked'));
                                    renderApiPanel();
                                });
                            }, 'pr-danger-btn');
                            del.style.height = '28px';
                            listCard.append(group('div', 'pr-token-row',
                                group('div', 'kd-res-info',
                                    el('b', '', tk.name || 'default'),
                                    el('small', 'pr-mono', `${tk.masked_token || '****'} · ${shortDate(tk.create_time)}`)
                                ),
                                del
                            ));
                        }
                    }
                    detailPane.replaceChildren(extCard, listCard);
                } catch {
                    if (!signal.aborted) problem(detailPane, renderApiPanel);
                }
            }

            async function renderFriendLinksPanel() {
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取友情链接…', 'Loading friend links…')));
                try {
                    const res = await read('/api/admin/friend-links', signal);
                    if (signal.aborted) return;
                    const data = res.data || {};
                    const items = Array.isArray(data.items) ? data.items : [];
                    let simpleMode = !!data.simple_mode;
                    const groupMap = new Map();
                    for (const it of items) {
                        const gn = it.group_name || '';
                        if (!groupMap.has(gn)) groupMap.set(gn, []);
                        groupMap.get(gn).push({ link_name: it.link_name || '', link_url: it.link_url || '', description: it.description || '', qr_code: it.qr_code || '' });
                    }
                    let groups = Array.from(groupMap.entries()).map(([name, rows]) => ({ name, rows }));
                    if (!groups.length) groups = [{ name: tr('友情链接', 'Links'), rows: [] }];

                    const card = el('div', 'pr-card');
                    card.style.display = 'flex'; card.style.flexDirection = 'column'; card.style.gap = '12px';
                    const bodyBox = el('div');
                    bodyBox.style.display = 'flex'; bodyBox.style.flexDirection = 'column'; bodyBox.style.gap = '10px';

                    const simpleChk = el('input'); simpleChk.type = 'checkbox'; simpleChk.checked = simpleMode;
                    simpleChk.onchange = () => { simpleMode = simpleChk.checked; drawGroups(); };

                    const saveBtn = action('save-fl', tr('保存友链', 'Save links'), async () => {
                        saveBtn.disabled = true;
                        try {
                            const out = [];
                            groups.forEach((g, gi) => {
                                g.rows.forEach((r, ri) => {
                                    if (!r.link_name.trim() && !r.qr_code) return;
                                    out.push({
                                        group_name: simpleMode ? '' : g.name.trim(),
                                        group_order: gi,
                                        sort_weight: ri,
                                        link_name: r.link_name.trim(),
                                        link_url: r.link_url.trim(),
                                        description: r.description || '',
                                        is_enabled: 1,
                                        qr_code: r.qr_code || ''
                                    });
                                });
                            });
                            await save('/api/admin/friend-links', { items: out, simple_mode: simpleMode }, 'PUT');
                            feedback(tr('友情链接已保存', 'Friend links saved'));
                        } catch (e) { feedback(e.message || tr('保存失败', 'Save failed')); }
                        finally { saveBtn.disabled = false; }
                    }, 'primary', 'floppy-disk');

                    const addGrpBtn = action('add-fl-grp', tr('+ 新增分组', '+ Group'), () => {
                        groups.push({ name: tr('新分组', 'New group'), rows: [{ link_name: '', link_url: '', description: '', qr_code: '' }] });
                        drawGroups();
                    }, 'secondary kd-sm-btn');

                    function drawGroups() {
                        bodyBox.replaceChildren(...groups.map((g, gi) => {
                            const gBox = el('div', 'pr-fl-group');
                            if (!simpleMode) {
                                const gnInp = el('input'); gnInp.value = g.name; gnInp.placeholder = tr('分组名称', 'Group name');
                                gnInp.oninput = () => { g.name = gnInp.value; };
                                const delGrp = tool('del-grp', tr('删除分组', 'Remove group'), 'trash-can', () => { groups.splice(gi, 1); drawGroups(); });
                                gBox.append(group('div', 'pr-fl-row', gnInp, delGrp));
                            }
                            g.rows.forEach((r, ri) => {
                                const nInp = el('input'); nInp.value = r.link_name; nInp.placeholder = tr('链接名称', 'Name');
                                nInp.oninput = () => { r.link_name = nInp.value; };
                                const uInp = el('input'); uInp.value = r.link_url; uInp.placeholder = 'https://...';
                                uInp.oninput = () => { r.link_url = uInp.value; };
                                const delR = tool('del-fl-r', tr('删除', 'Remove'), 'xmark', () => { g.rows.splice(ri, 1); drawGroups(); });
                                gBox.append(group('div', 'pr-fl-row', nInp, uInp, delR));
                            });
                            const addLink = action('add-fl-r', tr('+ 添加链接', '+ Link'), () => {
                                g.rows.push({ link_name: '', link_url: '', description: '', qr_code: '' });
                                drawGroups();
                            }, 'secondary kd-sm-btn');
                            gBox.append(group('div', 'pr-fl-row', addLink));
                            return gBox;
                        }));
                    }

                    card.append(
                        group('div', 'pr-card-head', el('h2', '', tr('页脚友情链接管理', 'Footer Friend Links')), group('div', 'kd-dossier-ops', addGrpBtn, saveBtn)),
                        group('div', 'pr-toggle-row',
                            group('div', '', el('strong', '', tr('简洁单行模式', 'Simple inline mode')), el('small', '', tr('不展示分组标题，所有链接单行平铺', 'Render links in a single flat row'))),
                            group('label', 'pr-switch', simpleChk, el('span'))
                        ),
                        bodyBox
                    );
                    drawGroups();
                    detailPane.replaceChildren(card);
                } catch {
                    if (!signal.aborted) problem(detailPane, renderFriendLinksPanel);
                }
            }

            renderRail();
            renderSection();
        }
    };
}
