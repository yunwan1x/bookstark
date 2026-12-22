import {tr, el, button, link, read, save, icon, byId} from './world-ui.js';
import {action, tool, group, heading, field, labeled, feedback, problem, search, modal, safeUrl, markdown, summary as excerptText} from './world-desk-ui.js';

function shortDate(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fullDateTime(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return '';
    const pad = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

const RESOURCE_META = {
    article:  { label: () => tr('文章', 'Article'),  icon: 'newspaper',   tone: '' },
    note:     { label: () => tr('笔记', 'Note'),     icon: 'pen-nib',     tone: '' },
    document: { label: () => tr('章节', 'Chapter'),  icon: 'book',        tone: 'book' },
    bookmark: { label: () => tr('书签', 'Bookmark'), icon: 'bookmark',    tone: 'bm' },
    task:     { label: () => tr('任务', 'Task'),     icon: 'list-check',  tone: 'task' }
};

export function createTopics({root, enter}) {
    const filters = { keyword: '', pinnedOnly: false, date: '' };
    let selectedId = 0;
    let activeTab = 'overview'; // overview | summaries | resources | tasks | comments
    let questionCollapsed = false;
    let drawerOpen = false;
    let closeDrawer = null;

    return {
        escape() {
            if (drawerOpen && closeDrawer) { closeDrawer(); return true; }
            return false;
        },
        show({surface, signal, detail}) {
            if (detail?.id) selectedId = Number(detail.id) || 0;
            surface.classList.add('box', 'kd-surface', 'kd-topics');
            const compact = matchMedia('(max-width: 900px)');

            let items = [];
            let totalCount = 0;
            let currentPage = 1;
            let totalPages = 1;
            let activeDetail = null;
            let activeComments = [];
            let listCtl = null;
            let detailCtl = null;
            const expandedSummaries = new Set();
            const openCommentSummaries = new Set();

            const titleNode = heading(tr('专题案卷', 'Topics'));
            const find = search('topics', tr('搜索专题、研究问题或总结…', 'Search topics, questions or summaries…'), filters, () => loadList(1));
            const mobileToggle = action('toggle-topics', tr('切换专题', 'Topics'), () => setDrawer(!drawerOpen), 'secondary kd-mobile-toggle', 'bars');
            const mobileToggleText = el('span', '', tr('切换专题', 'Topics'));
            mobileToggle.replaceChildren(icon('bars'), mobileToggleText);
            const mobileCurrent = el('span', 'kd-mobile-current', '');
            const mobileBar = group('div', 'kd-mobile-bar', mobileToggle, mobileCurrent);

            const backdrop = el('div', 'rail-backdrop');
            backdrop.onclick = () => setDrawer(false);
            const rail = el('aside', 'kd-rail');
            rail.setAttribute('aria-label', tr('专题列表', 'Topic list'));

            const railHead = group('div', 'rail-head',
                el('strong', '', tr('全部专题', 'Topics')),
                tool('close-topics', tr('关闭专题列表', 'Close'), 'xmark', () => setDrawer(false))
            );

            const allBtn = button(tr('全部', 'All'), () => {
                filters.pinnedOnly = false;
                syncFilterButtons();
                renderList();
            }, 'on');
            const pinBtn = button(tr('置顶', 'Pinned'), () => {
                filters.pinnedOnly = !filters.pinnedOnly;
                syncFilterButtons();
                renderList();
            }, '', 'thumbtack');
            const dateBtn = tool('filter-date', tr('按日期筛选', 'Filter by date'), 'calendar-days', () => {
                dateWrap.hidden = !dateWrap.hidden;
                if (!dateWrap.hidden) dateInput.focus();
            });
            dateBtn.className = 'kd-cal-btn';
            const railQuick = group('div', 'kd-rail-quick', allBtn, pinBtn, dateBtn);

            const dateInput = field('date', tr('按日期筛选', 'Filter by date'), filters.date, 'topic-date');
            dateInput.onchange = () => {
                filters.date = dateInput.value;
                dateClear.hidden = !filters.date;
                dateBtn.classList.toggle('on', Boolean(filters.date));
                loadList(1);
            };
            const dateClear = action('clear-date', tr('清除', 'Clear'), () => {
                filters.date = '';
                dateInput.value = '';
                dateClear.hidden = true;
                dateBtn.classList.remove('on');
                loadList(1);
            }, 'kd-mini-clear');
            dateClear.hidden = !filters.date;
            const dateWrap = group('div', 'kd-date-bar', dateInput, dateClear);
            dateWrap.hidden = !filters.date;

            const listWrap = el('div', 'kd-topic-list');
            const railFoot = el('div', 'kd-rail-foot');
            rail.append(railHead, railQuick, dateWrap, listWrap, railFoot);

            const detailPane = el('div', 'kd-detail');
            const body = group('div', 'kd-body', backdrop, rail, detailPane);

            surface.append(
                group('div', 'bar', titleNode, find, action('create-topic', tr('新建专题', 'New topic'), () => openTopicForm(), 'primary', 'plus')),
                mobileBar,
                body
            );

            function setDrawer(open) {
                drawerOpen = Boolean(open) && compact.matches;
                surface.classList.toggle('drawer-open', drawerOpen);
                rail.inert = compact.matches && !drawerOpen;
                detailPane.inert = drawerOpen;
            }
            function onMediaChange() { setDrawer(false); }
            compact.addEventListener('change', onMediaChange, { signal });
            onMediaChange();
            closeDrawer = () => setDrawer(false);
            signal.addEventListener('abort', () => {
                listCtl?.abort();
                detailCtl?.abort();
                drawerOpen = false;
                closeDrawer = null;
            }, { once: true });

            function syncFilterButtons() {
                allBtn.classList.toggle('on', !filters.pinnedOnly);
                pinBtn.classList.toggle('on', filters.pinnedOnly);
                dateBtn.classList.toggle('on', Boolean(filters.date));
            }

            async function loadList(page = 1, append = false) {
                listCtl?.abort();
                const ctl = listCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                if (!append) listWrap.replaceChildren(el('p', 'empty', tr('正在读取专题…', 'Loading topics…')));
                const params = new URLSearchParams({ page: String(page), page_size: '30' });
                if (filters.keyword.trim()) params.set('keyword', filters.keyword.trim());
                if (filters.date) params.set('date', filters.date);
                try {
                    const res = await read('/api/topics?' + params, ctl.signal);
                    if (ctl.signal.aborted) return;
                    const rows = Array.isArray(res.data) ? res.data : [];
                    items = append ? items.concat(rows.filter(r => !items.some(x => x.topic_id === r.topic_id))) : rows;
                    totalCount = Number(res.total) || items.length;
                    currentPage = Number(res.page) || page;
                    totalPages = Number(res.total_pages) || 1;
                    titleNode.querySelector('small').textContent = String(totalCount);
                    mobileToggleText.textContent = tr(`切换专题 (${totalCount})`, `Topics (${totalCount})`);
                    renderList();
                    const visible = visibleItems();
                    if (!selectedId || !visible.some(t => t.topic_id === selectedId)) {
                        selectedId = visible[0]?.topic_id || items[0]?.topic_id || 0;
                        renderList();
                    }
                    if (selectedId) loadDetail(selectedId);
                    else renderEmptyDetail();
                } catch {
                    if (!ctl.signal.aborted) problem(listWrap, () => loadList(1));
                }
            }

            function visibleItems() {
                return filters.pinnedOnly ? items.filter(t => t.is_pinned) : items;
            }

            function renderList() {
                const rows = visibleItems();
                if (!rows.length) {
                    listWrap.replaceChildren(el('p', 'kd-rail-empty',
                        filters.pinnedOnly ? tr('暂无置顶专题', 'No pinned topics') : tr('还没有专题，点右上角新建', 'No topics yet')));
                } else {
                    listWrap.replaceChildren(...rows.map(t => {
                        const active = t.topic_id === selectedId;
                        const btn = el('button', 'kd-topic-item' + (active ? ' active' : ''));
                        btn.type = 'button';
                        btn.dataset.topicId = String(t.topic_id);
                        const head = el('div', 'kd-topic-head');
                        if (t.is_pinned) {
                            const pinIcon = icon('thumbtack');
                            pinIcon.classList.add('kd-pin');
                            head.append(pinIcon);
                        }
                        head.append(el('span', 'kd-topic-title', t.title));
                        const desc = el('div', 'kd-topic-desc', excerptText(t.question || '') || tr('暂无研究问题描述', 'No description yet'));
                        const meta = el('div', 'kd-topic-meta');
                        meta.append(
                            el('span', '', `${t.summary_count || 0} ${tr('总结', 'notes')}`),
                            el('span', '', '·'),
                            el('span', '', `${t.resource_count || 0} ${tr('资料', 'items')}`),
                            el('span', 'kd-date', shortDate(t.modify_time || t.create_time))
                        );
                        btn.append(head, desc, meta);
                        btn.onclick = () => {
                            if (selectedId === t.topic_id && activeDetail?.topic?.topic_id === t.topic_id) {
                                setDrawer(false);
                                return;
                            }
                            selectedId = t.topic_id;
                            activeTab = 'overview';
                            expandedSummaries.clear();
                            openCommentSummaries.clear();
                            setDrawer(false);
                            renderList();
                            loadDetail(t.topic_id);
                        };
                        return btn;
                    }));
                }
                const cur = items.find(t => t.topic_id === selectedId);
                mobileCurrent.textContent = cur ? tr('当前：', 'Current: ') + cur.title : '';

                railFoot.replaceChildren();
                if (currentPage < totalPages) {
                    railFoot.append(action('more-topics', tr('加载更多专题', 'Load more'), () => loadList(currentPage + 1, true), 'secondary kd-more-btn', 'angle-down'));
                } else {
                    railFoot.append(el('span', '', tr(`共 ${rows.length} 个专题`, `${rows.length} topics`)));
                }
            }

            async function loadDetail(topicId) {
                detailCtl?.abort();
                const ctl = detailCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                detailPane.replaceChildren(el('p', 'empty', tr('正在打开案卷…', 'Opening dossier…')));
                try {
                    const [detRes, cmtRes] = await Promise.all([
                        read(`/api/topics/${topicId}`, ctl.signal),
                        read(`/api/topics/${topicId}/comments?page_size=200`, ctl.signal).catch(() => ({ data: [] }))
                    ]);
                    if (ctl.signal.aborted) return;
                    activeDetail = detRes.data;
                    activeComments = Array.isArray(cmtRes.data) ? cmtRes.data : [];
                    renderDetail();
                } catch {
                    if (!ctl.signal.aborted) problem(detailPane, () => loadDetail(topicId));
                }
            }

            function renderEmptyDetail() {
                activeDetail = null;
                activeComments = [];
                detailPane.replaceChildren(
                    group('div', 'kd-empty-state',
                        icon('layer-group'),
                        el('h3', '', tr('在 3D 书桌里建立你的第一个研究专题', 'Start your first topic dossier')),
                        el('p', '', tr('把相关的文章、笔记、书签、书籍章节与待办归入同一卷宗，沉淀阶段总结与思考。', 'Collect articles, notes, bookmarks, chapters, and tasks into one focused dossier.')),
                        action('empty-create-topic', tr('新建专题', 'Create topic'), () => openTopicForm(), 'primary', 'plus')
                    )
                );
            }

            function renderDetail() {
                if (!activeDetail?.topic) return renderEmptyDetail();
                const { topic, summaries = [], resources = [], tasks = [], stats = {} } = activeDetail;
                mobileCurrent.textContent = tr('当前：', 'Current: ') + topic.title;

                // Header
                const titleRow = group('div', 'kd-dossier-title-row',
                    el('h2', '', topic.title),
                    topic.is_pinned ? group('span', 'kd-badge-pin', icon('thumbtack'), el('span', '', tr('已置顶', 'Pinned'))) : null
                );
                const statsRow = group('div', 'kd-dossier-stats',
                    group('span', '', icon('pen-nib'), el('span', '', `${stats.summary_count ?? summaries.length} ${tr('条总结', 'summaries')}`)),
                    group('span', '', icon('paperclip'), el('span', '', `${stats.resource_count ?? resources.length} ${tr('份资料', 'resources')}`)),
                    group('span', '', icon('square-check'), el('span', '', `${stats.task_count ?? tasks.length} ${tr('项待办', 'tasks')}`)),
                    group('span', '', icon('comment-dots'), el('span', '', `${stats.comment_count ?? activeComments.length} ${tr('条批注', 'comments')}`)),
                    el('span', '', tr('更新于 ', 'Updated ') + shortDate(topic.modify_time || topic.create_time))
                );

                const ops = group('div', 'kd-dossier-ops',
                    action('edit-topic', tr('编辑', 'Edit'), () => openTopicForm(topic), 'secondary kd-sm-btn', 'pen'),
                    action('pin-topic', topic.is_pinned ? tr('取消置顶', 'Unpin') : tr('置顶', 'Pin'), () => togglePin(topic), 'secondary kd-sm-btn', 'thumbtack'),
                    tool('delete-topic', tr('删除专题', 'Delete topic'), 'trash-can', () => confirmDeleteTopic(topic))
                );
                ops.lastChild.classList.add('kd-danger-icon');
                const head = group('div', 'kd-dossier-head', group('div', 'kd-dossier-title-col', titleRow, statsRow), ops);

                // Question callout
                const qText = (topic.question || '').trim();
                const qToggle = button(questionCollapsed ? tr('展开', 'Expand') : tr('收起', 'Collapse'), () => {
                    questionCollapsed = !questionCollapsed;
                    renderDetail();
                }, 'kd-q-toggle');
                const qHead = group('div', 'kd-q-head',
                    group('span', '', icon('compass'), el('span', '', tr('研究问题与方向', 'Research question'))),
                    qText ? qToggle : action('add-question', tr('+ 补充说明', '+ Add note'), () => openTopicForm(topic), 'kd-q-toggle')
                );
                const qCard = el('section', 'kd-question-card');
                qCard.append(qHead);
                if (qText && !questionCollapsed) {
                    const qBody = markdown(qText);
                    qBody.classList.add('kd-q-body');
                    qCard.append(qBody);
                } else if (!qText) {
                    qCard.append(el('p', 'kd-q-empty', tr('点击「编辑」补充这个专题想解决的核心问题或目录框架。', 'Add the core questions or outline for this topic.')));
                }

                // Subtabs
                const tabSpecs = [
                    ['overview', tr('全部概览', 'Overview'), null],
                    ['summaries', tr('阶段总结', 'Summaries'), summaries.length],
                    ['resources', tr('关联资料', 'Resources'), resources.length],
                    ['tasks', tr('专题待办', 'Tasks'), tasks.length],
                    ['comments', tr('批注讨论', 'Comments'), activeComments.length]
                ];
                const subtabs = el('div', 'kd-subtabs');
                subtabs.setAttribute('role', 'tablist');
                for (const [k, labelText, count] of tabSpecs) {
                    const b = el('button', 'kd-subtab' + (activeTab === k ? ' on' : ''));
                    b.type = 'button';
                    b.setAttribute('role', 'tab');
                    b.setAttribute('aria-selected', String(activeTab === k));
                    b.append(el('span', '', labelText));
                    if (count !== null) b.append(el('span', 'kd-num', String(count)));
                    b.onclick = () => { activeTab = k; renderDetail(); };
                    subtabs.append(b);
                }

                const sections = [];
                if (activeTab === 'overview' || activeTab === 'summaries') {
                    sections.push(buildSummariesSection(topic, summaries, activeTab === 'overview'));
                }
                if (activeTab === 'overview' || activeTab === 'resources') {
                    sections.push(buildResourcesSection(topic, resources));
                }
                if (activeTab === 'overview' || activeTab === 'tasks') {
                    sections.push(buildTasksSection(topic, tasks));
                }
                if (activeTab === 'comments') {
                    sections.push(buildCommentsSection(topic, summaries, resources, tasks));
                }

                detailPane.replaceChildren(head, qCard, subtabs, ...sections);
            }

            function buildSummariesSection(topic, summaries, compactMode) {
                const sec = el('section', 'kd-section');
                sec.append(group('div', 'kd-sec-head',
                    group('h3', '', icon('feather-pointed'), el('span', '', tr('阶段总结', 'Summaries'))),
                    action('add-summary', tr('写一条总结', 'Add summary'), () => openSummaryForm(topic), 'secondary kd-sm-btn', 'plus')
                ));
                if (!summaries.length) {
                    sec.append(el('p', 'kd-sec-empty', tr('还没有阶段总结，记录你在本专题下的思考与结论。', 'No summaries yet.')));
                    return sec;
                }
                const list = compactMode ? summaries.slice(0, 3) : summaries;
                for (let i = 0; i < list.length; i++) {
                    const s = list[i];
                    const isExpanded = expandedSummaries.has(s.summary_id) || !compactMode;
                    const commentsForS = activeComments.filter(c => c.target_type === 'summary' && c.target_id === s.summary_id);
                    const card = el('div', 'kd-summary-card');
                    const contentEl = markdown(s.content || '');
                    contentEl.classList.add('kd-summary-body');
                    if (!isExpanded) contentEl.classList.add('clamped');

                    const topRow = group('div', 'kd-summary-top',
                        el('span', 'kd-summary-idx', `#${i + 1} / ${summaries.length}`),
                        el('span', 'kd-summary-time', fullDateTime(s.modify_time || s.create_time)),
                        group('div', 'kd-summary-ops',
                            action('edit-summary', tr('编辑', 'Edit'), () => openSummaryForm(topic, s), 'kd-inline-btn', 'pen'),
                            action('del-summary', tr('删除', 'Delete'), () => deleteSummary(topic, s), 'kd-inline-btn danger', 'trash-can')
                        )
                    );

                    const cmtOpen = openCommentSummaries.has(s.summary_id);
                    const foot = group('div', 'kd-summary-foot',
                        action('toggle-summary-cmt', tr(`批注 (${commentsForS.length})`, `Comments (${commentsForS.length})`), () => {
                            if (cmtOpen) openCommentSummaries.delete(s.summary_id);
                            else openCommentSummaries.add(s.summary_id);
                            renderDetail();
                        }, 'kd-link-btn', 'comment'),
                        compactMode ? action('expand-summary', isExpanded ? tr('收起', 'Collapse') : tr('展开全文 →', 'Expand →'), () => {
                            if (expandedSummaries.has(s.summary_id)) expandedSummaries.delete(s.summary_id);
                            else expandedSummaries.add(s.summary_id);
                            renderDetail();
                        }, 'kd-link-btn ml-auto') : null
                    );

                    card.append(topRow, contentEl, foot);

                    if (cmtOpen) {
                        card.append(buildInlineCommentThread(topic, 'summary', s.summary_id, commentsForS));
                    }
                    sec.append(card);
                }
                if (compactMode && summaries.length > 3) {
                    sec.append(action('all-summaries', tr(`查看全部 ${summaries.length} 条总结 →`, `View all ${summaries.length} summaries →`), () => {
                        activeTab = 'summaries';
                        renderDetail();
                    }, 'secondary kd-sm-btn'));
                }
                return sec;
            }

            function buildInlineCommentThread(topic, targetType, targetId, comments) {
                const wrap = el('div', 'kd-cmt-box');
                if (comments.length) {
                    for (const c of comments) {
                        const row = group('div', 'kd-cmt-row',
                            group('div', 'kd-cmt-main',
                                el('p', '', c.content),
                                el('small', '', `${c.author_name || ''} · ${fullDateTime(c.create_time)}`)
                            ),
                            tool('del-cmt', tr('删除批注', 'Delete comment'), 'xmark', async () => {
                                await save(`/api/topics/${topic.topic_id}/comments/${c.comment_id}`, {}, 'DELETE');
                                feedback(tr('已删除批注', 'Comment deleted'));
                                loadDetail(topic.topic_id);
                            })
                        );
                        wrap.append(row);
                    }
                } else {
                    wrap.append(el('p', 'kd-cmt-empty', tr('暂无批注', 'No comments yet')));
                }
                const inp = field('text', tr('写一条批注，回车发送…', 'Add a comment, press Enter…'), '');
                inp.className = 'kd-cmt-input';
                const sendBtn = action('send-cmt', tr('发送', 'Send'), async () => {
                    const text = inp.value.trim();
                    if (!text) return;
                    sendBtn.disabled = true;
                    try {
                        await save(`/api/topics/${topic.topic_id}/comments`, {
                            target_type: targetType,
                            target_id: targetId,
                            content: text
                        });
                        inp.value = '';
                        feedback(tr('批注已保存', 'Comment added'));
                        loadDetail(topic.topic_id);
                    } catch (err) {
                        feedback(err.message || tr('发送失败', 'Failed to send'));
                    } finally {
                        sendBtn.disabled = false;
                    }
                }, 'primary kd-sm-btn');
                inp.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sendBtn.click(); } };
                wrap.append(group('div', 'kd-cmt-form', inp, sendBtn));
                return wrap;
            }

            function buildResourcesSection(topic, resources) {
                const sec = el('section', 'kd-section');
                sec.append(group('div', 'kd-sec-head',
                    group('h3', '', icon('link'), el('span', '', tr('关联资料', 'Linked resources'))),
                    action('add-resource', tr('关联资料', 'Link resource'), () => openResourcePicker(topic, resources), 'secondary kd-sm-btn', 'plus')
                ));
                if (!resources.length) {
                    sec.append(el('p', 'kd-sec-empty', tr('还没有关联资料，可把站内文章、笔记、书签或书籍章节归入此专题。', 'No linked resources yet.')));
                    return sec;
                }
                const grid = el('div', 'kd-res-grid');
                for (const r of resources) {
                    const meta = RESOURCE_META[r.resource_type] || { label: () => r.resource_type, icon: 'file', tone: '' };
                    const iconBox = group('span', 'kd-res-icon ' + meta.tone, icon(meta.icon));
                    const info = group('div', 'kd-res-info',
                        el('b', '', r.title_snapshot || tr('未命名资料', 'Untitled')),
                        el('small', '', meta.label() + (r.resource_missing ? tr(' · 原内容已移除', ' · Missing') : (r.desc_snapshot ? ' · ' + r.desc_snapshot : '')))
                    );

                    let openCtrl = null;
                    if (!r.resource_missing) {
                        if (r.resource_type === 'article' || r.resource_type === 'note' || r.resource_type === 'task') {
                            const targetDesk = r.resource_type === 'article' ? 'articles' : (r.resource_type === 'note' ? 'notes' : 'tasks');
                            openCtrl = action('open-resource', r.resource_type === 'task' ? tr('查看 →', 'Open →') : tr('原地阅读 →', 'Read →'), () => {
                                enter(targetDesk, { id: r.target_id });
                            }, 'kd-res-open');
                        } else if (r.open_url) {
                            const safe = r.open_url.startsWith('/') ? r.open_url : safeUrl(r.open_url)?.href;
                            if (safe) openCtrl = link(tr('打开 ↗', 'Open ↗'), safe, 'kd-res-open');
                        }
                    }

                    const removeBtn = tool('remove-resource', tr('移出专题', 'Remove from topic'), 'xmark', async () => {
                        await save(`/api/topics/${topic.topic_id}/resources/${r.topic_resource_id}`, {}, 'DELETE');
                        feedback(tr('已移出专题', 'Removed from topic'));
                        loadDetail(topic.topic_id);
                        refreshListQuiet();
                    });
                    removeBtn.classList.add('kd-unbind-btn');

                    grid.append(group('div', 'kd-res-card', iconBox, info, openCtrl, removeBtn));
                }
                sec.append(grid);
                return sec;
            }

            function buildTasksSection(topic, tasks) {
                const sec = el('section', 'kd-section');
                sec.append(group('div', 'kd-sec-head',
                    group('h3', '', icon('list-check'), el('span', '', tr('专题待办', 'Topic tasks')))
                ));
                const quickInput = field('text', tr('为本专题添加一条待办，回车创建…', 'Add a task for this topic, press Enter…'), '');
                quickInput.className = 'kd-quick-input';
                const quickAdd = action('add-topic-task', tr('添加', 'Add'), async () => {
                    const content = quickInput.value.trim();
                    if (!content) return;
                    quickAdd.disabled = true;
                    try {
                        await save('/api/tasks', { content, topic_id: topic.topic_id });
                        quickInput.value = '';
                        feedback(tr('待办已添加到专题', 'Task added'));
                        loadDetail(topic.topic_id);
                        refreshListQuiet();
                    } catch (err) {
                        feedback(err.message || tr('添加待办失败', 'Failed to add task'));
                    } finally {
                        quickAdd.disabled = false;
                    }
                }, 'primary kd-sm-btn', 'plus');
                quickInput.onkeydown = e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); quickAdd.click(); } };
                sec.append(group('div', 'kd-quick-bar', quickInput, quickAdd));

                if (!tasks.length) {
                    sec.append(el('p', 'kd-sec-empty', tr('本专题暂无关联待办。', 'No tasks in this topic yet.')));
                    return sec;
                }
                const list = el('div', 'kd-task-list');
                for (const t of tasks) {
                    const done = Boolean(t.is_done);
                    const checkBtn = el('button', 'kd-task-check' + (done ? ' done' : ''));
                    checkBtn.type = 'button';
                    checkBtn.setAttribute('aria-pressed', String(done));
                    checkBtn.append(icon(done ? 'check' : 'circle'));
                    checkBtn.onclick = async () => {
                        try {
                            await save(`/api/tasks/${t.task_id}/done`, { is_done: !done }, 'PATCH');
                            loadDetail(topic.topic_id);
                        } catch (err) {
                            feedback(err.message || tr('更新状态失败', 'Failed to update task'));
                        }
                    };
                    const titleBtn = button(t.content || tr('未命名任务', 'Untitled task'), () => enter('tasks', { id: t.task_id }), 'kd-task-title' + (done ? ' done' : ''));
                    const due = t.due_date ? el('span', 'kd-task-due', t.due_date) : null;
                    list.append(group('div', 'kd-task-row', checkBtn, titleBtn, due));
                }
                sec.append(list);
                return sec;
            }

            function buildCommentsSection(topic, summaries, resources, tasks) {
                const sec = el('section', 'kd-section');
                sec.append(group('div', 'kd-sec-head',
                    group('h3', '', icon('comment-dots'), el('span', '', tr('全部批注与讨论', 'All comments')))
                ));
                if (!activeComments.length) {
                    sec.append(el('p', 'kd-sec-empty', tr('暂无批注，可在任意一条阶段总结下方添加批注。', 'No comments yet. Add one under any summary.')));
                    return sec;
                }
                const targetName = (type, id) => {
                    if (type === 'summary') {
                        const idx = summaries.findIndex(s => s.summary_id === id);
                        return idx >= 0 ? tr(`阶段总结 #${idx + 1}`, `Summary #${idx + 1}`) : tr('阶段总结', 'Summary');
                    }
                    if (type === 'resource') {
                        const r = resources.find(x => x.topic_resource_id === id);
                        return r ? `${tr('资料', 'Resource')} · ${r.title_snapshot}` : tr('关联资料', 'Resource');
                    }
                    const t = tasks.find(x => x.task_id === id);
                    return t ? `${tr('待办', 'Task')} · ${t.content}` : tr('待办', 'Task');
                };
                const list = el('div', 'kd-cmt-all');
                for (const c of activeComments) {
                    const card = group('div', 'kd-cmt-card',
                        group('div', 'kd-cmt-card-head',
                            el('span', 'kd-kind-pill', targetName(c.target_type, c.target_id)),
                            el('small', '', `${c.author_name || ''} · ${fullDateTime(c.create_time)}`),
                            tool('del-cmt', tr('删除批注', 'Delete comment'), 'xmark', async () => {
                                await save(`/api/topics/${topic.topic_id}/comments/${c.comment_id}`, {}, 'DELETE');
                                feedback(tr('已删除批注', 'Comment deleted'));
                                loadDetail(topic.topic_id);
                            })
                        ),
                        el('p', '', c.content)
                    );
                    list.append(card);
                }
                sec.append(list);
                return sec;
            }

            async function refreshListQuiet() {
                try {
                    const params = new URLSearchParams({ page: '1', page_size: String(Math.max(30, items.length)) });
                    if (filters.keyword.trim()) params.set('keyword', filters.keyword.trim());
                    if (filters.date) params.set('date', filters.date);
                    const res = await read('/api/topics?' + params, signal);
                    if (signal.aborted) return;
                    items = Array.isArray(res.data) ? res.data : [];
                    totalCount = Number(res.total) || items.length;
                    titleNode.querySelector('small').textContent = String(totalCount);
                    mobileToggleText.textContent = tr(`切换专题 (${totalCount})`, `Topics (${totalCount})`);
                    renderList();
                } catch {}
            }

            function openTopicForm(existing = null) {
                const titleIn = field('text', tr('专题名称，例如：股票和投资', 'Topic title'), existing?.title || '', 'topic-title');
                titleIn.required = true;
                titleIn.maxLength = 200;
                const qIn = field('textarea', tr('研究问题与方向（支持 Markdown）', 'Research question / outline (Markdown)'), existing?.question || '', 'topic-question');
                qIn.rows = 6;
                modal(root, existing ? tr('编辑专题', 'Edit topic') : tr('新建专题', 'New topic'),
                    [labeled(titleIn), labeled(qIn)],
                    existing ? tr('保存修改', 'Save') : tr('创建专题', 'Create'),
                    async data => {
                        const title = (data['topic-title'] || '').trim();
                        if (!title) throw new Error(tr('请输入专题名称', 'Please enter a title'));
                        const payload = { title, question: (data['topic-question'] || '').trim(), is_pinned: Boolean(existing?.is_pinned) };
                        if (existing) {
                            await save(`/api/topics/${existing.topic_id}`, payload, 'PUT');
                            feedback(tr('专题已更新', 'Topic updated'));
                            await Promise.all([loadDetail(existing.topic_id), refreshListQuiet()]);
                        } else {
                            const created = await save('/api/topics', payload, 'POST');
                            selectedId = created?.topic_id || selectedId;
                            activeTab = 'overview';
                            feedback(tr('专题已创建', 'Topic created'));
                            await loadList(1);
                        }
                    }
                );
            }

            async function togglePin(topic) {
                try {
                    await save(`/api/topics/${topic.topic_id}/pin`, { is_pinned: !topic.is_pinned }, 'PATCH');
                    feedback(topic.is_pinned ? tr('已取消置顶', 'Unpinned') : tr('已置顶专题', 'Pinned'));
                    await Promise.all([loadDetail(topic.topic_id), refreshListQuiet()]);
                } catch (err) {
                    feedback(err.message || tr('操作失败', 'Action failed'));
                }
            }

            function confirmDeleteTopic(topic) {
                modal(root, tr('删除专题', 'Delete topic'),
                    [el('p', '', tr(`确定删除专题「${topic.title}」吗？该操作不会删除原本的文章、笔记、书籍或书签。`, `Delete topic "${topic.title}"? Linked articles, notes, books and bookmarks will not be deleted.`))],
                    tr('确认删除', 'Delete'),
                    async () => {
                        await save(`/api/topics/${topic.topic_id}`, {}, 'DELETE');
                        feedback(tr('专题已删除', 'Topic deleted'));
                        selectedId = 0;
                        await loadList(1);
                    }
                );
            }

            function openSummaryForm(topic, existing = null) {
                const contentIn = field('textarea', tr('写下本阶段的总结、思考或结论（支持 Markdown）…', 'Write summary in Markdown…'), existing?.content || '', 'summary-content');
                contentIn.rows = 8;
                contentIn.required = true;
                modal(root, existing ? tr('编辑总结', 'Edit summary') : tr('写一条总结', 'Add summary'),
                    [labeled(contentIn)],
                    tr('保存', 'Save'),
                    async data => {
                        const content = (data['summary-content'] || '').trim();
                        if (!content) throw new Error(tr('请输入总结内容', 'Summary cannot be empty'));
                        if (existing) {
                            await save(`/api/topics/${topic.topic_id}/summaries/${existing.summary_id}`, { content, summary_type: existing.summary_type || 'manual' }, 'PUT');
                            feedback(tr('总结已更新', 'Summary updated'));
                        } else {
                            await save(`/api/topics/${topic.topic_id}/summaries`, { content, summary_type: 'manual' }, 'POST');
                            feedback(tr('总结已保存', 'Summary added'));
                        }
                        await Promise.all([loadDetail(topic.topic_id), refreshListQuiet()]);
                    }
                );
            }

            async function deleteSummary(topic, s) {
                modal(root, tr('删除总结', 'Delete summary'),
                    [el('p', '', tr('确定删除这条阶段总结吗？', 'Delete this summary?'))],
                    tr('确认删除', 'Delete'),
                    async () => {
                        await save(`/api/topics/${topic.topic_id}/summaries/${s.summary_id}`, {}, 'DELETE');
                        feedback(tr('总结已删除', 'Summary deleted'));
                        await Promise.all([loadDetail(topic.topic_id), refreshListQuiet()]);
                    }
                );
            }

            function openResourcePicker(topic, existingResources) {
                const existingKeys = new Set(existingResources.map(r => `${r.resource_type}:${r.target_id}`));
                const selected = new Map(); // key -> { resource_type, target_id, title_snapshot, desc_snapshot }
                let typeFilter = 'all';
                let kw = '';
                let pickerCtl = null;
                let timer = null;

                const tabsWrap = el('div', 'kd-picker-tabs');
                const tabList = [
                    ['all', tr('全部', 'All')],
                    ['article', tr('文章', 'Articles')],
                    ['note', tr('笔记', 'Notes')],
                    ['bookmark', tr('书签', 'Bookmarks')],
                    ['document', tr('书籍章节', 'Chapters')]
                ];
                const kwInput = field('search', tr('输入关键词搜索站内文章、笔记、书签或章节…', 'Search articles, notes, bookmarks, chapters…'), '', 'picker-kw');
                const resultBox = el('div', 'kd-picker-list');
                const pickHint = el('p', 'kd-picker-hint', tr('点击勾选要加入专题的资料', 'Select items to link'));

                function renderTabs() {
                    tabsWrap.replaceChildren(...tabList.map(([k, lbl]) => {
                        const b = button(lbl, () => { typeFilter = k; renderTabs(); runSearch(); }, 'kd-picker-tab' + (typeFilter === k ? ' on' : ''));
                        return b;
                    }));
                }

                async function runSearch() {
                    pickerCtl?.abort();
                    const ctl = pickerCtl = new AbortController();
                    resultBox.replaceChildren(el('p', 'empty', tr('正在查找…', 'Searching…')));
                    try {
                        const candidates = [];
                        if (kw.trim()) {
                            const { data } = await read('/api/search?q=' + encodeURIComponent(kw.trim()), ctl.signal);
                            for (const b of (data.blogs || [])) {
                                const rt = b.blog_type === 'note' ? 'note' : 'article';
                                candidates.push({ resource_type: rt, target_id: b.id, title_snapshot: b.title || b.snippet || tr('未命名', 'Untitled'), desc_snapshot: b.snippet || '' });
                            }
                            for (const bm of (data.bookmarks || [])) {
                                candidates.push({ resource_type: 'bookmark', target_id: bm.id, title_snapshot: bm.title || bm.url, desc_snapshot: bm.description || bm.url || '' });
                            }
                            for (const d of (data.documents || [])) {
                                candidates.push({ resource_type: 'document', target_id: d.id, title_snapshot: d.name, desc_snapshot: d.book_name || '' });
                            }
                        } else {
                            const reqs = [];
                            if (typeFilter === 'all' || typeFilter === 'article') reqs.push(read('/api/blogs?type=article&page=1&page_size=12', ctl.signal).then(r => (r.data || []).map(b => ({ resource_type: 'article', target_id: b.blog_id, title_snapshot: b.blog_title || tr('未命名文章', 'Untitled'), desc_snapshot: b.blog_desc || '' }))).catch(() => []));
                            if (typeFilter === 'all' || typeFilter === 'note') reqs.push(read('/api/blogs?type=note&page=1&page_size=12', ctl.signal).then(r => (r.data || []).map(b => ({ resource_type: 'note', target_id: b.blog_id, title_snapshot: b.blog_title || excerptText(b.blog_content || '') || tr('未命名笔记', 'Untitled'), desc_snapshot: '' }))).catch(() => []));
                            if (typeFilter === 'all' || typeFilter === 'bookmark') reqs.push(read('/api/bookmarks?scope=mine&page=1&page_size=12', ctl.signal).then(r => (r.data || []).map(bm => ({ resource_type: 'bookmark', target_id: bm.bookmark_id, title_snapshot: bm.title || bm.url, desc_snapshot: bm.description || bm.url || '' }))).catch(() => []));
                            const batches = await Promise.all(reqs);
                            for (const arr of batches) candidates.push(...arr);
                        }
                        if (ctl.signal.aborted) return;
                        const filtered = candidates.filter(c => typeFilter === 'all' || c.resource_type === typeFilter);
                        if (!filtered.length) {
                            resultBox.replaceChildren(el('p', 'empty', kw.trim() ? tr('没有匹配的资料', 'No matching items') : tr('输入关键词可检索书籍章节与更多资料', 'Type a keyword to search more items')));
                            return;
                        }
                        resultBox.replaceChildren(...filtered.slice(0, 30).map(item => {
                            const key = `${item.resource_type}:${item.target_id}`;
                            const already = existingKeys.has(key);
                            const checked = selected.has(key);
                            const row = el('button', 'kd-picker-row' + (checked ? ' checked' : '') + (already ? ' disabled' : ''));
                            row.type = 'button';
                            row.disabled = already;
                            const chk = group('span', 'kd-chk', checked || already ? icon('check') : null);
                            const meta = RESOURCE_META[item.resource_type] || { label: () => item.resource_type };
                            const info = group('div', 'kd-res-info',
                                el('b', '', item.title_snapshot),
                                el('small', '', meta.label() + (already ? tr(' · 已在专题中', ' · Already linked') : (item.desc_snapshot ? ' · ' + item.desc_snapshot : '')))
                            );
                            row.append(chk, info);
                            row.onclick = () => {
                                if (already) return;
                                if (selected.has(key)) selected.delete(key);
                                else selected.set(key, item);
                                row.classList.toggle('checked', selected.has(key));
                                chk.replaceChildren(selected.has(key) ? icon('check') : '');
                                pickHint.textContent = selected.size
                                    ? tr(`已选 ${selected.size} 项资料`, `${selected.size} selected`)
                                    : tr('点击勾选要加入专题的资料', 'Select items to link');
                            };
                            return row;
                        }));
                    } catch {
                        if (!ctl.signal.aborted) resultBox.replaceChildren(el('p', 'empty', tr('检索失败，请重试', 'Search failed')));
                    }
                }

                kwInput.oninput = () => {
                    clearTimeout(timer);
                    kw = kwInput.value;
                    timer = setTimeout(runSearch, 200);
                };
                renderTabs();
                const dlg = modal(root, tr(`关联资料到「${topic.title}」`, `Link to "${topic.title}"`),
                    [tabsWrap, kwInput, pickHint, resultBox],
                    tr('确认关联', 'Link selected'),
                    async () => {
                        if (!selected.size) throw new Error(tr('请先勾选至少一项资料', 'Please select at least one item'));
                        let added = 0;
                        for (const item of selected.values()) {
                            try {
                                await save(`/api/topics/${topic.topic_id}/resources`, item, 'POST');
                                added++;
                            } catch {}
                        }
                        feedback(tr(`已关联 ${added} 项资料`, `Linked ${added} items`));
                        await Promise.all([loadDetail(topic.topic_id), refreshListQuiet()]);
                    }
                );
                dlg.classList.add('kd-modal-wide');
                dlg.addEventListener('close', () => { clearTimeout(timer); pickerCtl?.abort(); }, { once: true });
                runSearch();
            }

            syncFilterButtons();
            loadList(1);
        }
    };
}
