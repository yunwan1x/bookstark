import {tr, el, button, link, read, save, icon} from './world-ui.js';
import {action, tool, group, heading, field, labeled, feedback, problem, search, modal, safeUrl} from './world-desk-ui.js';

export function createLabels({root, enter}) {
    const isAdmin = document.body.dataset.roomAdmin === 'true';
    const filters = { keyword: '', sortBy: 'total', sortOrder: 'desc' };
    let selectedId = 0;
    let itemTab = 'all'; // all | book | blog | bookmark
    let mergeMode = false;
    const mergePicked = new Set();
    let drawerOpen = false;
    let closeDrawer = null;

    return {
        escape() {
            if (mergeMode) { mergeMode = false; mergePicked.clear(); return false; }
            if (drawerOpen && closeDrawer) { closeDrawer(); return true; }
            return false;
        },
        show({surface, signal, detail}) {
            if (detail?.id) selectedId = Number(detail.id) || 0;
            surface.classList.add('box', 'kd-surface', 'kd-labels');
            const compact = matchMedia('(max-width: 900px)');

            let labels = [];
            let totalCount = 0;
            let usedCount = 0;
            let unusedCount = 0;
            let page = 1;
            let totalPages = 1;
            let activeDetail = null;
            let listCtl = null;
            let detailCtl = null;

            const titleNode = heading(tr('标签索引', 'Labels'));
            const find = search('labels', tr('搜索标签名称…', 'Search labels…'), filters, () => loadLabels(1));

            const mergeBtn = isAdmin ? action('merge-mode', tr('合并标签', 'Merge'), () => {
                mergeMode = !mergeMode;
                mergePicked.clear();
                syncMergeUI();
                renderList();
            }, 'secondary kd-desk-only', 'code-merge') : null;

            const strategyBtn = isAdmin ? action('tag-strategy', tr('推荐策略', 'Recommend'), () => openStrategyModal(), 'secondary kd-desk-only', 'sliders') : null;
            const createBtn = action('create-label', tr('新建标签', 'New tag'), () => openCreateModal(), 'primary', 'plus');

            const mobileToggle = action('toggle-labels', tr('切换标签', 'Labels'), () => setDrawer(!drawerOpen), 'secondary kd-mobile-toggle', 'tags');
            const mobileToggleText = el('span', '', tr('切换标签', 'Labels'));
            mobileToggle.replaceChildren(icon('tags'), mobileToggleText);
            const mobileCurrent = el('span', 'kd-mobile-current', '');
            const mobileMergeBtn = isAdmin ? action('mobile-merge', tr('合并', 'Merge'), () => {
                mergeMode = !mergeMode;
                mergePicked.clear();
                syncMergeUI();
                renderList();
                if (mergeMode) setDrawer(true);
            }, 'secondary kd-sm-btn', 'code-merge') : null;
            const mobileBar = group('div', 'kd-mobile-bar', mobileToggle, mobileCurrent, mobileMergeBtn);

            const backdrop = el('div', 'rail-backdrop');
            backdrop.onclick = () => setDrawer(false);
            const rail = el('aside', 'kd-rail kd-label-rail');
            rail.setAttribute('aria-label', tr('标签目录', 'Label directory'));

            const railHead = group('div', 'rail-head',
                el('strong', '', tr('标签目录', 'Labels')),
                tool('close-labels', tr('关闭标签列表', 'Close'), 'xmark', () => setDrawer(false))
            );

            const usedStat = el('b', '', '0');
            const unusedStat = el('b', '', '0');
            const clearUnusedBtn = isAdmin ? action('clear-unused', tr('清理', 'Clean'), () => confirmClearUnused(), 'kd-danger-soft', 'broom') : null;
            if (clearUnusedBtn) clearUnusedBtn.disabled = true;
            const railStats = group('div', 'kd-label-stats',
                group('span', '', el('i', 'kd-dot used'), usedStat, document.createTextNode(' ' + tr('使用中', 'used'))),
                group('span', '', el('i', 'kd-dot unused'), unusedStat, document.createTextNode(' ' + tr('未使用', 'unused'))),
                el('span', 'kd-spacer'),
                clearUnusedBtn
            );

            const sortHead = el('div', 'kd-sort-head');
            const sortCols = [
                ['name', tr('名称', 'Name'), '', false],
                ['book', tr('书籍', 'Books'), 'book', true],
                ['blog', tr('文章与笔记', 'Notes'), 'pen-nib', true],
                ['bookmark', tr('书签', 'Bookmarks'), 'bookmark', true],
                ['total', tr('总数', 'Total'), '', true]
            ];
            function renderSortHead() {
                sortHead.replaceChildren();
                for (let i = 0; i < sortCols.length; i++) {
                    const [col, lbl, sym, isNum] = sortCols[i];
                    if (i === 1) sortHead.append(el('span', 'kd-spacer'));
                    const active = filters.sortBy === col;
                    const b = el('button', 'kd-sort-col' + (isNum ? ' num' : '') + (active ? ' active' : ''));
                    b.type = 'button';
                    b.title = lbl;
                    b.setAttribute('aria-pressed', String(active));
                    if (sym) b.append(icon(sym));
                    else b.append(el('span', '', col === 'total' ? '#' : lbl));
                    if (active) b.append(el('span', 'kd-sort-arrow', filters.sortOrder === 'asc' ? '↑' : '↓'));
                    b.onclick = () => {
                        if (filters.sortBy === col) filters.sortOrder = filters.sortOrder === 'asc' ? 'desc' : 'asc';
                        else { filters.sortBy = col; filters.sortOrder = col === 'name' ? 'asc' : 'desc'; }
                        renderSortHead();
                        loadLabels(1);
                    };
                    sortHead.append(b);
                }
            }

            const listWrap = el('div', 'kd-tag-list');

            const mergeInfo = el('span', '', '');
            const mergeCancel = button(tr('取消', 'Cancel'), () => {
                mergeMode = false;
                mergePicked.clear();
                syncMergeUI();
                renderList();
            }, 'kd-merge-cancel');
            const mergeConfirm = button(tr('合并至目标 →', 'Merge →'), () => {
                if (!mergePicked.size) { feedback(tr('请先勾选至少一个标签', 'Select at least one label')); return; }
                openMergeModal([...mergePicked]);
            }, 'kd-merge-go');
            const mergeBar = group('div', 'kd-merge-bar', mergeInfo, group('div', 'kd-merge-btns', mergeCancel, mergeConfirm));
            mergeBar.hidden = true;

            const pageInfo = el('span', '', '');
            const prevBtn = button('‹ ' + tr('上一页', 'Prev'), () => { if (page > 1) loadLabels(page - 1); }, 'kd-page-btn');
            const nextBtn = button(tr('下一页', 'Next') + ' ›', () => { if (page < totalPages) loadLabels(page + 1); }, 'kd-page-btn');
            const railFoot = group('div', 'kd-rail-foot', pageInfo, group('div', 'kd-pager', prevBtn, nextBtn));

            rail.append(railHead, railStats, sortHead, listWrap, mergeBar, railFoot);

            const detailPane = el('div', 'kd-detail');
            const body = group('div', 'kd-body kd-labels-body', backdrop, rail, detailPane);

            surface.append(
                group('div', 'bar', titleNode, find, mergeBtn, strategyBtn, createBtn),
                mobileBar,
                body
            );

            function setDrawer(open) {
                drawerOpen = Boolean(open) && compact.matches;
                surface.classList.toggle('drawer-open', drawerOpen);
                rail.inert = compact.matches && !drawerOpen;
                detailPane.inert = drawerOpen;
            }
            compact.addEventListener('change', () => setDrawer(false), { signal });
            setDrawer(false);
            closeDrawer = () => setDrawer(false);
            signal.addEventListener('abort', () => {
                listCtl?.abort();
                detailCtl?.abort();
                mergeMode = false;
                mergePicked.clear();
                drawerOpen = false;
                closeDrawer = null;
            }, { once: true });

            function syncMergeUI() {
                surface.classList.toggle('kd-merge-mode', mergeMode);
                mergeBtn?.classList.toggle('on', mergeMode);
                mobileMergeBtn?.classList.toggle('on', mergeMode);
                mergeBar.hidden = !mergeMode;
                railFoot.hidden = mergeMode;
                mergeInfo.textContent = tr(`已选 ${mergePicked.size} 个标签`, `${mergePicked.size} selected`);
            }

            async function loadLabels(targetPage = 1) {
                listCtl?.abort();
                const ctl = listCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                listWrap.replaceChildren(el('p', 'empty', tr('正在读取标签…', 'Loading labels…')));
                const params = new URLSearchParams({
                    page: String(targetPage),
                    page_size: '30',
                    sort_by: filters.sortBy,
                    sort_order: filters.sortOrder
                });
                if (filters.keyword.trim()) params.set('keyword', filters.keyword.trim());
                try {
                    const res = await read('/api/labels?' + params, ctl.signal);
                    if (ctl.signal.aborted) return;
                    labels = Array.isArray(res.data) ? res.data : [];
                    totalCount = Number(res.total) || 0;
                    usedCount = Number(res.used_count) || 0;
                    unusedCount = Number(res.unused_count) || 0;
                    page = Number(res.page) || targetPage;
                    totalPages = Math.max(1, Number(res.total_pages) || 1);

                    titleNode.querySelector('small').textContent = String(totalCount);
                    mobileToggleText.textContent = tr(`切换标签 (${totalCount})`, `Labels (${totalCount})`);
                    usedStat.textContent = String(usedCount);
                    unusedStat.textContent = String(unusedCount);
                    if (clearUnusedBtn) clearUnusedBtn.disabled = unusedCount <= 0;

                    pageInfo.textContent = tr(`第 ${page} / ${totalPages} 页`, `Page ${page} / ${totalPages}`);
                    prevBtn.disabled = page <= 1;
                    nextBtn.disabled = page >= totalPages;

                    if (!selectedId || (!activeDetail && !labels.some(l => l.label_id === selectedId))) {
                        selectedId = labels[0]?.label_id || 0;
                    }
                    renderList();
                    if (selectedId) loadDetail(selectedId);
                    else renderEmptyDetail();
                } catch {
                    if (!ctl.signal.aborted) problem(listWrap, () => loadLabels(targetPage));
                }
            }

            function renderList() {
                if (!labels.length) {
                    listWrap.replaceChildren(el('p', 'kd-rail-empty', filters.keyword.trim() ? tr('没有匹配的标签', 'No matching labels') : tr('暂无标签', 'No labels yet')));
                    return;
                }
                listWrap.replaceChildren(...labels.map(l => {
                    const total = (l.book_count || 0) + (l.blog_count || 0) + (l.bookmark_count || 0);
                    const active = !mergeMode && l.label_id === selectedId;
                    const picked = mergeMode && mergePicked.has(l.label_id);
                    const row = el('button', 'kd-tag-row' + (active ? ' active' : '') + (picked ? ' picked' : ''));
                    row.type = 'button';
                    row.dataset.labelId = String(l.label_id);
                    const chk = group('span', 'kd-chk', picked ? icon('check') : null);
                    const num = (v, isTotal = false) => el('span', 'kd-tag-num' + (!v ? ' zero' : '') + (isTotal ? ' total' : ''), String(v || 0));
                    row.append(
                        chk,
                        el('span', 'kd-tag-hash', '#'),
                        el('span', 'kd-tag-name', l.label_name),
                        num(l.book_count),
                        num(l.blog_count),
                        num(l.bookmark_count),
                        num(total, true)
                    );
                    row.onclick = () => {
                        if (mergeMode) {
                            if (mergePicked.has(l.label_id)) mergePicked.delete(l.label_id);
                            else mergePicked.add(l.label_id);
                            syncMergeUI();
                            renderList();
                            return;
                        }
                        selectedId = l.label_id;
                        itemTab = 'all';
                        setDrawer(false);
                        renderList();
                        loadDetail(l.label_id);
                    };
                    return row;
                }));
            }

            async function loadDetail(labelId) {
                detailCtl?.abort();
                const ctl = detailCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                detailPane.replaceChildren(el('p', 'empty', tr('正在读取关联内容…', 'Loading tagged items…')));
                try {
                    const res = await read(`/api/labels/${labelId}/detail`, ctl.signal);
                    if (ctl.signal.aborted) return;
                    activeDetail = res.data;
                    renderDetail();
                } catch {
                    if (!ctl.signal.aborted) problem(detailPane, () => loadDetail(labelId));
                }
            }

            function renderEmptyDetail() {
                activeDetail = null;
                mobileCurrent.textContent = '';
                detailPane.replaceChildren(
                    group('div', 'kd-empty-state',
                        icon('tags'),
                        el('h3', '', tr('选择一个标签查看关联内容', 'Select a label to inspect items')),
                        el('p', '', tr('这里汇聚了全站书籍、文章、笔记与书签的标签索引，支持在 3D 书桌内直接阅读与整理。', 'Browse books, articles, notes, and bookmarks across your workspace.'))
                    )
                );
            }

            function renderDetail() {
                if (!activeDetail) return renderEmptyDetail();
                const d = activeDetail;
                const items = Array.isArray(d.items) ? d.items : [];
                const total = items.length;
                mobileCurrent.textContent = tr('当前：# ', 'Current: # ') + d.label_name;

                const titleRow = group('div', 'kd-dossier-title-row',
                    group('span', 'kd-tag-badge-lg', icon('hashtag')),
                    el('h2', '', d.label_name)
                );
                const metaRow = group('div', 'kd-dossier-stats',
                    group('span', '', icon('book'), el('span', '', `${d.book_count || 0} ${tr('本书籍', 'books')}`)),
                    group('span', '', icon('pen-nib'), el('span', '', `${d.blog_count || 0} ${tr('篇文笔', 'notes')}`)),
                    group('span', '', icon('bookmark'), el('span', '', `${d.bookmark_count || 0} ${tr('个书签', 'bookmarks')}`)),
                    el('span', '', tr(`共 ${total} 项关联内容`, `${total} total`))
                );
                const ops = isAdmin ? group('div', 'kd-dossier-ops',
                    action('rename-label', tr('重命名', 'Rename'), () => openRenameModal(d), 'secondary kd-sm-btn', 'pen'),
                    action('merge-this', tr('合并', 'Merge'), () => openMergeModal([d.label_id]), 'secondary kd-sm-btn', 'code-merge'),
                    tool('delete-label', tr('删除标签', 'Delete label'), 'trash-can', () => confirmDeleteLabel(d))
                ) : null;
                if (ops) ops.lastChild.classList.add('kd-danger-icon');

                const head = group('div', 'kd-dossier-head', group('div', 'kd-dossier-title-col', titleRow, metaRow), ops);

                const tabSpecs = [
                    ['all', tr('全部', 'All'), total],
                    ['book', tr('书籍', 'Books'), d.book_count || 0],
                    ['blog', tr('文章与笔记', 'Articles & notes'), d.blog_count || 0],
                    ['bookmark', tr('书签', 'Bookmarks'), d.bookmark_count || 0]
                ];
                const subtabs = el('div', 'kd-subtabs');
                subtabs.setAttribute('role', 'tablist');
                for (const [k, lbl, cnt] of tabSpecs) {
                    const b = el('button', 'kd-subtab' + (itemTab === k ? ' on' : ''));
                    b.type = 'button';
                    b.setAttribute('role', 'tab');
                    b.setAttribute('aria-selected', String(itemTab === k));
                    b.append(el('span', '', lbl), el('span', 'kd-num', String(cnt)));
                    b.onclick = () => { itemTab = k; renderDetail(); };
                    subtabs.append(b);
                }
                const bindBtn = action('bind-resources', tr('批量打标签', 'Tag items'), () => openBindModal(d, items), 'secondary kd-sm-btn kd-subtab-act', 'plus');
                subtabs.append(bindBtn);

                const visible = itemTab === 'all' ? items : items.filter(it => it.relation_type === itemTab);
                const list = el('div', 'kd-items-list');
                if (!visible.length) {
                    list.append(el('p', 'kd-sec-empty', tr('当前分类下暂无关联内容。', 'No items in this category.')));
                } else {
                    for (const it of visible) {
                        const isBook = it.relation_type === 'book';
                        const isBlog = it.relation_type === 'blog';
                        const isBm = it.relation_type === 'bookmark';
                        const isNote = isBlog && String(it.identify || '').startsWith('note-');

                        const iconCls = isBook ? 'book' : (isBm ? 'bm' : '');
                        const iconSym = isBook ? 'book' : (isBm ? 'bookmark' : (isNote ? 'pen-nib' : 'newspaper'));
                        const kindLabel = isBook ? tr('书籍', 'Book') : (isBm ? tr('书签', 'Bookmark') : (isNote ? tr('笔记', 'Note') : tr('文章', 'Article')));

                        const info = group('div', 'kd-res-info',
                            el('b', '', it.title || it.identify || tr('未命名', 'Untitled')),
                            group('div', 'kd-item-sub',
                                el('span', 'kd-kind-pill', kindLabel),
                                el('span', '', it.identify || '')
                            )
                        );

                        let openCtrl = null;
                        if (isBlog) {
                            openCtrl = action('open-item', tr('原地阅读 →', 'Read →'), () => {
                                enter(isNote ? 'notes' : 'articles', { id: it.resource_id });
                            }, 'kd-res-open');
                        } else if (isBook) {
                            openCtrl = link(tr('在书房打开 ↗', 'Open book ↗'), `/books/${encodeURIComponent(it.identify || '')}/edit`, 'kd-res-open');
                        } else if (isBm) {
                            const safe = safeUrl(it.identify);
                            if (safe) openCtrl = link(tr('访问网址 ↗', 'Visit ↗'), safe.href, 'kd-res-open');
                            else openCtrl = action('open-bm', tr('去书签 →', 'Bookmarks →'), () => enter('bookmarks'), 'kd-res-open');
                        }

                        const unbindBtn = tool('unbind-item', tr('移出此标签', 'Remove tag'), 'xmark', async () => {
                            try {
                                await save('/api/labels/bindlist', {
                                    label_id: d.label_id,
                                    resource_ids: [it.resource_id],
                                    relation_type: it.relation_type
                                }, 'DELETE');
                                feedback(tr('已移出标签', 'Tag removed'));
                                await Promise.all([loadDetail(d.label_id), loadLabels(page)]);
                            } catch (err) {
                                feedback(err.message || tr('移出失败', 'Failed to remove tag'));
                            }
                        });
                        unbindBtn.classList.add('kd-unbind-btn');

                        list.append(group('div', 'kd-item-card',
                            group('span', 'kd-res-icon ' + iconCls, icon(iconSym)),
                            info,
                            group('div', 'kd-item-ops', openCtrl, unbindBtn)
                        ));
                    }
                }

                detailPane.replaceChildren(head, subtabs, list);
            }

            function openCreateModal() {
                const nameIn = field('text', tr('输入新标签名称，例如：AI / 设计', 'New label name'), '', 'label-name');
                nameIn.required = true;
                nameIn.maxLength = 100;
                modal(root, tr('新建标签', 'New label'), [labeled(nameIn)], tr('创建', 'Create'), async data => {
                    const name = (data['label-name'] || '').trim();
                    if (!name) throw new Error(tr('请输入标签名称', 'Enter a label name'));
                    const created = await save('/api/labels', { label_name: name }, 'POST');
                    selectedId = created?.label_id || selectedId;
                    feedback(tr('标签已创建', 'Label created'));
                    await loadLabels(1);
                });
            }

            function openRenameModal(d) {
                const nameIn = field('text', tr('新的标签名称', 'New label name'), d.label_name, 'label-name');
                nameIn.required = true;
                nameIn.maxLength = 100;
                modal(root, tr('重命名标签', 'Rename label'), [labeled(nameIn)], tr('保存', 'Save'), async data => {
                    const name = (data['label-name'] || '').trim();
                    if (!name) throw new Error(tr('请输入标签名称', 'Enter a label name'));
                    await save(`/api/labels/${d.label_id}`, { label_name: name }, 'PUT');
                    feedback(tr('标签已重命名', 'Label renamed'));
                    await Promise.all([loadDetail(d.label_id), loadLabels(page)]);
                });
            }

            function confirmDeleteLabel(d) {
                modal(root, tr('删除标签', 'Delete label'),
                    [el('p', '', tr(`确定删除标签「# ${d.label_name}」吗？关联的书籍、文章与书签本身不会被删除。`, `Delete label "# ${d.label_name}"? Tagged items will remain intact.`))],
                    tr('确认删除', 'Delete'),
                    async () => {
                        await save(`/api/labels/${d.label_id}`, {}, 'DELETE');
                        feedback(tr('标签已删除', 'Label deleted'));
                        selectedId = 0;
                        await loadLabels(page);
                    }
                );
            }

            function confirmClearUnused() {
                modal(root, tr('清理未使用标签', 'Clean unused labels'),
                    [el('p', '', tr(`确定清理全部 ${unusedCount} 个未关联任何内容的标签吗？`, `Delete all ${unusedCount} unused labels?`))],
                    tr('确认清理', 'Clean'),
                    async () => {
                        const res = await save('/api/labels/unused', {}, 'DELETE');
                        feedback(tr(`已清理 ${res?.deleted ?? unusedCount} 个未使用标签`, `Cleaned ${res?.deleted ?? unusedCount} unused labels`));
                        selectedId = 0;
                        await loadLabels(1);
                    }
                );
            }

            async function openMergeModal(sourceIds) {
                let allLabels = labels;
                try {
                    const res = await read('/api/labels?page=1&page_size=200&sort_by=total&sort_order=desc', signal);
                    if (Array.isArray(res.data) && res.data.length) allLabels = res.data;
                } catch {}
                const sourceSet = new Set(sourceIds);
                const sources = allLabels.filter(l => sourceSet.has(l.label_id));
                const targets = allLabels.filter(l => !sourceSet.has(l.label_id));
                if (!targets.length) {
                    feedback(tr('至少需要保留一个目标标签', 'Need at least one target label'));
                    return;
                }

                const chips = group('div', 'kd-merge-chips', ...sources.map(s => {
                    const cnt = (s.book_count || 0) + (s.blog_count || 0) + (s.bookmark_count || 0);
                    return el('span', 'kd-merge-chip', `# ${s.label_name} (${cnt})`);
                }));
                const select = el('select');
                select.name = 'target_id';
                select.id = 'desk-merge-target';
                select.setAttribute('aria-label', tr('合并到目标标签', 'Target label'));
                for (const t of targets) {
                    const cnt = (t.book_count || 0) + (t.blog_count || 0) + (t.bookmark_count || 0);
                    select.add(new Option(`# ${t.label_name} (${cnt})`, String(t.label_id)));
                }
                const hint = el('p', 'kd-merge-hint', tr('合并后，所选来源标签下的全部书籍、文章/笔记和书签将自动迁移至目标标签（自动去重），来源标签将被移除。', 'All tagged items from the source labels will move to the target label and duplicates will be merged.'));

                modal(root, tr(`合并选中的 ${sources.length} 个标签`, `Merge ${sources.length} labels`),
                    [el('div', 'kd-field-label', tr('将被合并的来源标签：', 'Source labels:')), chips, labeled(select), hint],
                    tr('确认合并', 'Confirm merge'),
                    async data => {
                        const targetId = Number(data.target_id);
                        if (!targetId) throw new Error(tr('请选择目标标签', 'Choose a target label'));
                        await save('/api/labels/merge', { target_id: targetId, source_ids: sourceIds }, 'POST');
                        mergeMode = false;
                        mergePicked.clear();
                        syncMergeUI();
                        selectedId = targetId;
                        feedback(tr('标签合并完成', 'Labels merged'));
                        await loadLabels(1);
                    }
                );
            }

            async function openStrategyModal() {
                let current = { strategy: 'hot', manual_labels: [], page_size: 10 };
                try {
                    const res = await read('/api/labels/recommendation-settings', signal);
                    if (res.data) current = { ...current, ...res.data };
                } catch {}
                const sel = el('select');
                sel.name = 'strategy';
                sel.id = 'desk-tag-strategy';
                sel.setAttribute('aria-label', tr('推荐策略', 'Recommendation strategy'));
                for (const [v, lbl] of [['hot', tr('热门优先（按使用频次）', 'Most used')], ['recent', tr('最近使用优先', 'Recently used')], ['manual', tr('手动指定推荐标签', 'Manual list')]]) {
                    sel.add(new Option(lbl, v, false, current.strategy === v));
                }
                const manualIn = field('text', tr('手动推荐标签（逗号分隔，仅手动模式生效）', 'Comma-separated labels'), Array.isArray(current.manual_labels) ? current.manual_labels.join(', ') : '', 'manual_labels');
                modal(root, tr('标签推荐策略', 'Tag recommendation settings'),
                    [labeled(sel), labeled(manualIn)],
                    tr('保存设置', 'Save'),
                    async data => {
                        const manualList = (data.manual_labels || '').split(/[,，]/).map(s => s.trim()).filter(Boolean);
                        await save('/api/labels/recommendation-settings', {
                            strategy: data.strategy || 'hot',
                            manual_labels: manualList
                        }, 'PUT');
                        feedback(tr('推荐策略已保存', 'Settings saved'));
                    }
                );
            }

            function openBindModal(d, existingItems) {
                const existingKeys = new Set(existingItems.map(i => `${i.relation_type}:${i.resource_id}`));
                const picked = new Map(); // key -> { relation_type, resource_id }
                let relType = 'blog';
                let kw = '';
                let ctl = null;
                let timer = null;

                const tabsWrap = el('div', 'kd-picker-tabs');
                const kwInput = field('search', tr('搜索要打上此标签的文章、书籍或书签…', 'Search items to tag…'), '', 'bind-kw');
                const hint = el('p', 'kd-picker-hint', tr('点击勾选要批量打标签的内容', 'Select items to tag'));
                const resBox = el('div', 'kd-picker-list');

                function renderTabs() {
                    tabsWrap.replaceChildren(...[['blog', tr('文章与笔记', 'Articles & notes')], ['book', tr('书籍', 'Books')], ['bookmark', tr('书签', 'Bookmarks')]].map(([k, lbl]) =>
                        button(lbl, () => { relType = k; renderTabs(); loadCandidates(); }, 'kd-picker-tab' + (relType === k ? ' on' : ''))
                    ));
                }

                async function loadCandidates() {
                    ctl?.abort();
                    const localCtl = ctl = new AbortController();
                    resBox.replaceChildren(el('p', 'empty', tr('正在读取…', 'Loading…')));
                    try {
                        let rows = [];
                        const q = encodeURIComponent(kw.trim());
                        if (relType === 'blog') {
                            const r = await read(`/api/blogs?page=1&page_size=20&keyword=${q}`, localCtl.signal);
                            rows = (r.data || []).map(b => ({ relation_type: 'blog', resource_id: b.blog_id, title: b.blog_title || tr('未命名', 'Untitled'), sub: b.blog_type === 'note' ? tr('笔记', 'Note') : tr('文章', 'Article') }));
                        } else if (relType === 'book') {
                            const r = await read(`/api/books?page=1&page_size=20&keyword=${q}`, localCtl.signal);
                            rows = (r.data || []).map(b => ({ relation_type: 'book', resource_id: b.book_id, title: b.book_name, sub: b.identify || '' }));
                        } else {
                            const r = await read(`/api/bookmarks?scope=mine&page=1&page_size=20&keyword=${q}`, localCtl.signal);
                            rows = (r.data || []).map(bm => ({ relation_type: 'bookmark', resource_id: bm.bookmark_id, title: bm.title || bm.url, sub: bm.url || '' }));
                        }
                        if (localCtl.signal.aborted) return;
                        if (!rows.length) { resBox.replaceChildren(el('p', 'empty', tr('没有可添加的内容', 'No matching items'))); return; }
                        resBox.replaceChildren(...rows.map(item => {
                            const key = `${item.relation_type}:${item.resource_id}`;
                            const already = existingKeys.has(key);
                            const checked = picked.has(key);
                            const row = el('button', 'kd-picker-row' + (checked ? ' checked' : '') + (already ? ' disabled' : ''));
                            row.type = 'button';
                            row.disabled = already;
                            const chk = group('span', 'kd-chk', checked || already ? icon('check') : null);
                            row.append(chk, group('div', 'kd-res-info',
                                el('b', '', item.title),
                                el('small', '', item.sub + (already ? tr(' · 已打此标签', ' · Already tagged') : ''))
                            ));
                            row.onclick = () => {
                                if (already) return;
                                if (picked.has(key)) picked.delete(key);
                                else picked.set(key, item);
                                row.classList.toggle('checked', picked.has(key));
                                chk.replaceChildren(picked.has(key) ? icon('check') : '');
                                hint.textContent = picked.size ? tr(`已选 ${picked.size} 项`, `${picked.size} selected`) : tr('点击勾选要批量打标签的内容', 'Select items to tag');
                            };
                            return row;
                        }));
                    } catch {
                        if (!localCtl.signal.aborted) resBox.replaceChildren(el('p', 'empty', tr('读取失败', 'Load failed')));
                    }
                }

                kwInput.oninput = () => { clearTimeout(timer); kw = kwInput.value; timer = setTimeout(loadCandidates, 200); };
                renderTabs();
                const dlg = modal(root, tr(`批量添加到「# ${d.label_name}」`, `Tag items with "# ${d.label_name}"`),
                    [tabsWrap, kwInput, hint, resBox],
                    tr('确认添加', 'Apply tag'),
                    async () => {
                        if (!picked.size) throw new Error(tr('请先勾选至少一项内容', 'Select at least one item'));
                        const byType = new Map();
                        for (const it of picked.values()) {
                            if (!byType.has(it.relation_type)) byType.set(it.relation_type, []);
                            byType.get(it.relation_type).push(it.resource_id);
                        }
                        for (const [rt, ids] of byType) {
                            await save('/api/labels/bindlist', { label_id: d.label_id, resource_ids: ids, relation_type: rt }, 'POST');
                        }
                        feedback(tr(`已为 ${picked.size} 项内容添加标签`, `Tagged ${picked.size} items`));
                        await Promise.all([loadDetail(d.label_id), loadLabels(page)]);
                    }
                );
                dlg.classList.add('kd-modal-wide');
                dlg.addEventListener('close', () => { clearTimeout(timer); ctl?.abort(); }, { once: true });
                loadCandidates();
            }

            renderSortHead();
            syncMergeUI();
            loadLabels(1);
        }
    };
}
