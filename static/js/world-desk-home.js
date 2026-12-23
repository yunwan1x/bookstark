import {tr, el, button, link, read, save, icon, webLink} from './world-ui.js';
import {action, tool, group, heading, field, labeled, feedback, problem, modal} from './world-desk-ui.js';

function pad2(n) { return String(n).padStart(2, '0'); }
function dateKey(d) { return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`; }
function shortTime(raw) {
    if (!raw) return '';
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) return String(raw).slice(0, 10);
    const now = new Date();
    if (dateKey(d) === dateKey(now)) return `${tr('今天', 'Today')} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    return `${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function highlightNodes(text, keyword) {
    const frag = document.createDocumentFragment();
    const s = String(text || '');
    const kw = (keyword || '').trim();
    if (!kw) { frag.append(document.createTextNode(s)); return frag; }
    const terms = kw.split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (!terms.length) { frag.append(document.createTextNode(s)); return frag; }
    const re = new RegExp(`(${terms.join('|')})`, 'gi');
    let last = 0;
    let m;
    while ((m = re.exec(s)) !== null) {
        if (m.index > last) frag.append(document.createTextNode(s.slice(last, m.index)));
        frag.append(el('mark', '', m[0]));
        last = re.lastIndex;
        if (m[0].length === 0) break;
    }
    if (last < s.length) frag.append(document.createTextNode(s.slice(last)));
    return frag;
}

const HOME_MODULES = {
    notes:     { label: () => tr('笔记', 'Notes'),     icon: 'pen-nib',     shelf: 'notes' },
    articles:  { label: () => tr('文章', 'Articles'),  icon: 'newspaper',   shelf: 'articles' },
    tasks:     { label: () => tr('待办', 'Tasks'),     icon: 'list-check',  shelf: 'tasks' },
    bookmarks: { label: () => tr('书签', 'Bookmarks'), icon: 'bookmark',    shelf: 'bookmarks' },
    books:     { label: () => tr('书籍', 'Books'),     icon: 'book',        shelf: 'books' },
    topics:    { label: () => tr('专题', 'Topics'),    icon: 'layer-group', shelf: 'topics' }
};

function openHomeItem(enter, key, item) {
    if (key === 'notes' || key === 'articles' || key === 'tasks' || key === 'topics') {
        enter(key, item?.id ? { id: Number(item.id) } : undefined);
        return;
    }
    if (key === 'bookmarks') {
        const u = webLink(item?.url || item?.href);
        if (u) { window.open(u.href, '_blank', 'noopener,noreferrer'); return; }
        enter('bookmarks');
        return;
    }
    if (key === 'books') {
        const href = item?.url || item?.href;
        if (href && href.startsWith('/books/')) { window.open(href, '_blank', 'noopener,noreferrer'); return; }
        enter('books');
        return;
    }
    if (item?.url && item.url.startsWith('/')) window.open(item.url, '_blank', 'noopener,noreferrer');
}

function openRecentItem(enter, item) {
    const t = item?.type || '';
    const id = Number(item?.id) || 0;
    if (t === 'note') return enter('notes', id ? { id } : undefined);
    if (t === 'article') return enter('articles', id ? { id } : undefined);
    if (t === 'task') return enter('tasks', id ? { id } : undefined);
    if (t === 'topic') return enter('topics', id ? { id } : undefined);
    if (t === 'bookmark') {
        const u = webLink(item?.url);
        if (u) window.open(u.href, '_blank', 'noopener,noreferrer');
        else enter('bookmarks');
        return;
    }
    if (item?.url && item.url.startsWith('/')) window.open(item.url, '_blank', 'noopener,noreferrer');
}

export function createHome({root, enter}) {
    let sort = 'updated';
    let selectedDate = '';
    let activeMod = 'all';
    let calView = 'day';
    let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    return {
        show({surface, signal}) {
            surface.classList.add('box', 'kd-surface', 'pr-surface');
            let summaryData = null;
            let untaggedItems = [];
            let summaryCtl = null;
            let untaggedCtl = null;

            const titleNode = heading(tr('书房概览', 'Study overview'));
            titleNode.prepend(icon('house'), ' ');
            titleNode.querySelector('small').textContent = tr('个人工作台', 'Personal desk');

            const sortBtn = action('toggle-sort', tr('按更新时间', 'By updated'), () => {
                sort = sort === 'updated' ? 'created' : 'updated';
                sortBtn.replaceChildren(icon('clock-rotate-left'), el('span', '', sort === 'updated' ? tr('按更新时间', 'By updated') : tr('按创建时间', 'By created')));
                loadSummary();
            }, 'secondary', 'clock-rotate-left');
            const createBtn = action('quick-create', tr('快速新建', 'Quick create'), () => openCreateDialog(), 'primary', 'plus');
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), sortBtn, createBtn);

            const body = el('div', 'pr-body');
            const layout = el('div', 'pr-home-grid');
            const mainCol = el('div', 'pr-home-main');
            const sideCol = el('div', 'pr-home-side');

            const kpiRow = el('div', 'pr-kpi-row');
            const recentWrap = el('div');
            const dateChipWrap = el('div');
            const filterWrap = el('div', 'pr-pills');
            const cardsWrap = el('div', 'pr-home-cards');
            mainCol.append(kpiRow, recentWrap, dateChipWrap, filterWrap, cardsWrap);

            const calCard = el('div', 'pr-card');
            const untagCard = el('div', 'pr-card');
            sideCol.append(calCard, untagCard);

            layout.append(mainCol, sideCol);
            body.append(layout);
            surface.replaceChildren(bar, body);

            function openCreateDialog() {
                const choices = [
                    ['notes', 'pen-nib', tr('新建笔记', 'New note')],
                    ['articles', 'newspaper', tr('新建文章', 'New article')],
                    ['tasks', 'list-check', tr('新建待办', 'New task')],
                    ['bookmarks', 'bookmark', tr('收藏书签', 'New bookmark')],
                    ['topics', 'layer-group', tr('新建专题', 'New topic')],
                    ['books', 'book', tr('前往图书馆', 'Open library')]
                ];
                const grid = el('div', 'kd-res-grid');
                let dlg;
                for (const [k, ic, lbl] of choices) {
                    const b = group('button', 'kd-res-card',
                        group('span', 'kd-res-icon', icon(ic)),
                        group('div', 'kd-res-info', el('b', '', lbl))
                    );
                    b.type = 'button';
                    b.onclick = () => { dlg?.close(); enter(k); };
                    grid.append(b);
                }
                dlg = modal(root, tr('快速前往新建', 'Quick create'), [grid]);
            }

            async function loadSummary() {
                summaryCtl?.abort();
                const ctl = summaryCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                if (!summaryData) cardsWrap.replaceChildren(el('p', 'empty', tr('正在加载书房概览…', 'Loading overview…')));
                const q = new URLSearchParams({
                    order: sort,
                    end: selectedDate,
                    limit: '10',
                    month: dateKey(calMonth).slice(0, 7),
                    view: calView
                });
                try {
                    const data = await read('/api/home?' + q, ctl.signal);
                    if (ctl.signal.aborted) return;
                    summaryData = data;
                    renderAll();
                } catch {
                    if (!ctl.signal.aborted) problem(cardsWrap, loadSummary);
                }
            }

            async function loadUntagged() {
                untaggedCtl?.abort();
                const ctl = untaggedCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                untagCard.replaceChildren(
                    group('div', 'pr-card-head', el('h3', '', tr('待整理 · 未打标签', 'Untagged items'))),
                    el('p', 'kd-sec-empty', tr('正在读取…', 'Loading…'))
                );
                try {
                    const res = await read('/api/home/untagged?page=1', ctl.signal);
                    if (ctl.signal.aborted) return;
                    untaggedItems = res?.data?.items || [];
                    renderUntagged();
                } catch {
                    if (!ctl.signal.aborted) problem(untagCard, loadUntagged);
                }
            }

            function renderAll() {
                if (!summaryData) return;
                const st = summaryData.stats || {};
                const kpis = [
                    ['pen-nib', tr('笔记', 'Notes'), st.notes ?? 0, () => enter('notes')],
                    ['newspaper', tr('文章', 'Articles'), st.articles ?? 0, () => enter('articles')],
                    ['list-check', tr('待办中', 'Open tasks'), st.pending_tasks ?? 0, () => enter('tasks')],
                    ['seedling', tr('本周新增', 'This week'), (st.created_this_week > 0 ? '+' : '') + (st.created_this_week ?? 0), null]
                ];
                kpiRow.replaceChildren(...kpis.map(([ic, lbl, val, fn]) => {
                    const card = el(fn ? 'button' : 'div', 'pr-kpi');
                    if (fn) { card.type = 'button'; card.onclick = fn; }
                    card.append(group('span', '', icon(ic), el('span', '', lbl)), el('strong', '', String(val)));
                    return card;
                }));

                // Recent strip
                const recent = Array.isArray(summaryData.recent) ? summaryData.recent : [];
                if (recent.length) {
                    const strip = el('div', 'pr-recent');
                    strip.append(group('strong', '', icon('clock'), ' ', el('span', '', tr('最近打开', 'Recent'))));
                    for (const item of recent.slice(0, 6)) {
                        const chip = el('button', 'pr-recent-chip');
                        chip.type = 'button';
                        const ic = ({ note: 'pen-nib', article: 'newspaper', task: 'list-check', topic: 'layer-group', bookmark: 'bookmark', book: 'book' })[item.type] || 'file-lines';
                        chip.append(icon(ic), el('span', '', item.title || tr('未命名', 'Untitled')));
                        chip.title = item.title || '';
                        chip.onclick = () => openRecentItem(enter, item);
                        strip.append(chip);
                    }
                    const clr = tool('clear-recent', tr('清空最近记录', 'Clear recent'), 'trash-can', async () => {
                        try {
                            await save('/api/home/recent', {}, 'DELETE');
                            summaryData.recent = [];
                            renderAll();
                            feedback(tr('已清空最近打开记录', 'Recent history cleared'));
                        } catch { feedback(tr('清空失败', 'Failed to clear')); }
                    });
                    clr.style.marginLeft = 'auto';
                    strip.append(clr);
                    recentWrap.replaceChildren(strip);
                } else {
                    recentWrap.replaceChildren();
                }

                // Selected date pill
                if (selectedDate) {
                    dateChipWrap.replaceChildren(group('div', 'pr-tip info',
                        icon('calendar-day'),
                        el('span', '', tr(`当前仅显示截至 ${selectedDate} 的记录`, `Showing items through ${selectedDate}`)),
                        action('clear-date', tr('清除日期筛选', 'Clear date'), () => { selectedDate = ''; loadSummary(); }, 'secondary kd-sm-btn', 'xmark')
                    ));
                } else {
                    dateChipWrap.replaceChildren();
                }

                // Module filter pills
                const sections = (summaryData.sections || []).filter(s => HOME_MODULES[s.key]);
                const makePill = (key, label, cnt) => {
                    const b = el('button', 'pr-pill' + (activeMod === key ? ' on' : ''));
                    b.type = 'button';
                    b.append(el('span', '', label));
                    if (cnt != null) b.append(el('span', '', String(cnt)));
                    b.onclick = () => { activeMod = key; renderSections(); renderFiltersOnly(); };
                    return b;
                };
                function renderFiltersOnly() {
                    filterWrap.replaceChildren(
                        makePill('all', tr('全部模块', 'All'), null),
                        ...sections.map(s => makePill(s.key, HOME_MODULES[s.key].label(), s.total))
                    );
                }
                function renderSections() {
                    const list = activeMod === 'all' ? sections : sections.filter(s => s.key === activeMod);
                    cardsWrap.classList.toggle('single', activeMod !== 'all');
                    if (!list.length) {
                        cardsWrap.replaceChildren(el('p', 'kd-sec-empty', tr('暂无可展示的记录', 'No items to show')));
                        return;
                    }
                    cardsWrap.replaceChildren(...list.map(sec => {
                        const meta = HOME_MODULES[sec.key];
                        const card = el('div', 'pr-card');
                        const goAll = button(tr('进入书桌 →', 'Open desk →'), () => enter(meta.shelf), 'pr-card-link');
                        card.append(group('div', 'pr-card-head',
                            group('h3', '', icon(meta.icon), el('span', '', meta.label())),
                            goAll
                        ));
                        const items = Array.isArray(sec.items) ? sec.items.slice(0, activeMod === 'all' ? 5 : 15) : [];
                        if (!items.length) {
                            card.append(el('p', 'kd-sec-empty', tr('该时段暂无记录', 'No items in this range')));
                        } else {
                            const ul = el('div', 'pr-mini-list');
                            for (const it of items) {
                                const row = el('button', 'pr-mini-row');
                                row.type = 'button';
                                const title = (it.title || '').trim() || tr('未命名', 'Untitled');
                                row.append(el('span', '', title), el('time', '', shortTime(it.time || it.updated_at || it.created_at)));
                                row.onclick = () => openHomeItem(enter, sec.key, it);
                                ul.append(row);
                            }
                            card.append(ul);
                        }
                        return card;
                    }));
                }
                renderFiltersOnly();
                renderSections();
                renderCalendar();
            }

            function renderCalendar() {
                const activity = summaryData?.activity || {};
                const titleStr = calView === 'month'
                    ? `${calMonth.getFullYear()} ${tr('年', '')}`
                    : `${calMonth.getFullYear()}-${pad2(calMonth.getMonth() + 1)}`;
                const prev = tool('prev-cal', tr('上一周期', 'Previous'), 'chevron-left', () => {
                    calMonth = calView === 'month'
                        ? new Date(calMonth.getFullYear() - 1, 0, 1)
                        : new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
                    loadSummary();
                });
                const next = tool('next-cal', tr('下一周期', 'Next'), 'chevron-right', () => {
                    calMonth = calView === 'month'
                        ? new Date(calMonth.getFullYear() + 1, 0, 1)
                        : new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
                    loadSummary();
                });
                const head = group('div', 'pr-card-head',
                    el('h3', '', titleStr),
                    group('div', 'pr-cal-nav', prev, next)
                );

                const grid = el('div', 'pr-cal-grid' + (calView === 'day' ? '' : ' periods'));
                const todayKey = dateKey(new Date());
                if (calView === 'day') {
                    for (const wd of [tr('一','M'), tr('二','T'), tr('三','W'), tr('四','T'), tr('五','F'), tr('六','S'), tr('日','S')]) {
                        grid.append(el('span', 'pr-cal-wd', wd));
                    }
                    const first = new Date(calMonth);
                    const offset = (first.getDay() + 6) % 7;
                    first.setDate(1 - offset);
                    const daysInMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
                    const cells = Math.ceil((offset + daysInMonth) / 7) * 7;
                    for (let i = 0; i < cells; i++) {
                        const d = new Date(first);
                        d.setDate(first.getDate() + i);
                        const dk = dateKey(d);
                        const cnt = Number(activity[dk]) || 0;
                        const lv = cnt === 0 ? 0 : cnt === 1 ? 1 : cnt <= 3 ? 2 : cnt <= 7 ? 3 : 4;
                        const b = el('button', 'pr-cal-day' + (lv ? ` l${lv}` : '') + (d.getMonth() !== calMonth.getMonth() ? ' other' : '') + (dk === todayKey ? ' today' : '') + (dk === selectedDate ? ' picked' : ''));
                        b.type = 'button';
                        b.textContent = String(d.getDate());
                        b.title = `${dk} · ${cnt} ${tr('条', 'items')}`;
                        b.onclick = () => { selectedDate = selectedDate === dk ? '' : dk; loadSummary(); };
                        grid.append(b);
                    }
                } else {
                    const periods = [];
                    if (calView === 'month') {
                        for (let m = 0; m < 12; m++) {
                            const start = new Date(calMonth.getFullYear(), m, 1);
                            const end = new Date(calMonth.getFullYear(), m + 1, 0);
                            let cnt = 0;
                            for (const cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) cnt += Number(activity[dateKey(cur)]) || 0;
                            periods.push({ label: `${m + 1}${tr('月', '')}`, end: dateKey(end), cnt });
                        }
                    } else {
                        const first = new Date(calMonth);
                        const offset = (first.getDay() + 6) % 7;
                        first.setDate(1 - offset);
                        const daysInMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
                        const weeks = Math.ceil((offset + daysInMonth) / 7);
                        for (let w = 0; w < weeks; w++) {
                            const start = new Date(first); start.setDate(first.getDate() + w * 7);
                            const end = new Date(start); end.setDate(start.getDate() + 6);
                            let cnt = 0;
                            for (const cur = new Date(start); cur <= end; cur.setDate(cur.getDate() + 1)) cnt += Number(activity[dateKey(cur)]) || 0;
                            periods.push({ label: `${start.getMonth() + 1}/${start.getDate()}-${end.getMonth() + 1}/${end.getDate()}`, end: dateKey(end), cnt });
                        }
                    }
                    const max = Math.max(1, ...periods.map(p => p.cnt));
                    for (const p of periods) {
                        const lv = p.cnt ? Math.max(1, Math.ceil(p.cnt / max * 4)) : 0;
                        const b = el('button', 'pr-cal-day' + (lv ? ` l${lv}` : '') + (p.end === selectedDate ? ' picked' : ''));
                        b.type = 'button';
                        b.style.padding = '6px 4px';
                        b.append(el('span', '', p.label), el('small', '', `${p.cnt}${tr('条', '')}`));
                        b.onclick = () => { selectedDate = selectedDate === p.end ? '' : p.end; loadSummary(); };
                        grid.append(b);
                    }
                }

                const seg = el('div', 'pr-seg');
                for (const [v, lbl] of [['day', tr('日','D')], ['week', tr('周','W')], ['month', tr('月','M')]]) {
                    const b = button(lbl, () => { calView = v; loadSummary(); }, calView === v ? 'on' : '');
                    seg.append(b);
                }
                const activeDays = Object.values(activity).filter(v => v > 0).length;
                const foot = group('div', 'pr-cal-foot', el('span', '', tr(`活跃 ${activeDays} 天`, `${activeDays} active days`)), seg);
                calCard.replaceChildren(head, grid, foot);
            }

            function renderUntagged() {
                const head = group('div', 'pr-card-head',
                    el('h3', '', tr('待整理 · 未打标签', 'Untagged items')),
                    el('small', '', `${untaggedItems.length} ${tr('项', 'items')}`)
                );
                if (!untaggedItems.length) {
                    untagCard.replaceChildren(head, el('p', 'kd-sec-empty', tr('所有笔记和文章都已整理好标签', 'Everything is tagged!')));
                    return;
                }
                const list = el('div');
                for (const item of untaggedItems.slice(0, 6)) {
                    const title = (item.title || '').trim() || tr('未命名', 'Untitled');
                    const titleBtn = button(title, () => enter(item.type === 'note' ? 'notes' : 'articles', { id: Number(item.id) }), 'pr-untag-title');
                    const addBtn = action('tag-untagged', tr('+ 标签', '+ Tag'), () => openTagDialog(item), 'secondary kd-sm-btn');
                    list.append(group('div', 'pr-untag-row', titleBtn, addBtn));
                }
                untagCard.replaceChildren(head, list);
            }

            async function openTagDialog(item) {
                const input = field('text', tr('输入或选择标签名', 'Label name'), '', 'untagged-label');
                const dl = el('datalist');
                dl.id = 'pr-untag-dl';
                input.setAttribute('list', dl.id);
                read('/api/labels?sort_by=recent').then(res => {
                    dl.replaceChildren(...(res.data || []).map(l => new Option(l.label_name)));
                }).catch(() => {});
                modal(root, tr('快速打标签', 'Add label'), [
                    el('p', 'kd-picker-hint', (item.title || '').trim() || tr('未命名', 'Untitled')),
                    labeled(input),
                    dl
                ], tr('保存', 'Save'), async () => {
                    const label = input.value.trim();
                    if (!label) throw new Error(tr('请输入标签名称', 'Enter a label name'));
                    await save(`/api/home/untagged/${item.id}/label`, { label }, 'POST');
                    feedback(tr(`已添加标签 #${label}`, `Added #${label}`));
                    loadUntagged();
                });
            }

            loadSummary();
            loadUntagged();
        }
    };
}

export function createSearch({root, enter}) {
    let lastQuery = '';
    let activeTab = 'all';

    return {
        show({surface, signal, detail}) {
            if (detail?.q != null) lastQuery = String(detail.q).trim();
            surface.classList.add('box', 'kd-surface', 'pr-surface');
            let searchData = null;
            let searchCtl = null;

            const titleNode = heading(tr('全文搜索', 'Search'));
            titleNode.prepend(icon('magnifying-glass'), ' ');
            titleNode.querySelector('small').textContent = tr('站内直达阅读', 'Direct 3D reader');
            const summaryBadge = el('span', 'pr-badge pr-b-teal');
            summaryBadge.hidden = true;
            const bar = group('div', 'bar', titleNode, el('span', 'kd-spacer'), summaryBadge);

            const body = el('div', 'pr-body');
            const input = el('input');
            input.type = 'search';
            input.placeholder = tr('搜索文章、笔记、专题、书籍章节、书签、任务或标签…', 'Search articles, notes, topics, chapters, bookmarks, tasks, labels…');
            input.value = lastQuery;
            const clearBtn = tool('clear-q', tr('清空关键词', 'Clear'), 'xmark', () => {
                input.value = ''; lastQuery = ''; searchData = null;
                renderState(); input.focus();
            });
            clearBtn.hidden = !lastQuery;
            const heroBox = group('div', 'pr-search-box', icon('magnifying-glass'), input, clearBtn);
            const goBtn = action('do-search', tr('搜索全站', 'Search'), () => runSearch(input.value), 'primary');
            goBtn.style.height = '44px';
            const hero = group('div', 'pr-search-hero', heroBox, goBtn);

            const tabsWrap = el('div', 'pr-pills');
            const resultsWrap = el('div', 'pr-res-list');
            body.append(hero, tabsWrap, resultsWrap);
            surface.replaceChildren(bar, body);

            input.oninput = () => { clearBtn.hidden = !input.value.trim(); };
            input.onkeydown = e => {
                if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); runSearch(input.value); }
            };

            async function runSearch(raw) {
                const kw = String(raw || '').trim();
                lastQuery = kw;
                clearBtn.hidden = !kw;
                searchCtl?.abort();
                if (!kw) { searchData = null; renderState(); return; }
                const ctl = searchCtl = new AbortController();
                signal.addEventListener('abort', () => ctl.abort(), { once: true });
                resultsWrap.replaceChildren(el('p', 'empty', tr('正在检索全站内容…', 'Searching…')));
                const t0 = performance.now();
                try {
                    const res = await read('/api/search?q=' + encodeURIComponent(kw), ctl.signal);
                    if (ctl.signal.aborted) return;
                    searchData = res.data || res;
                    const ms = Math.max(1, Math.round(performance.now() - t0));
                    const total = countAll(searchData);
                    summaryBadge.textContent = tr(`共命中 ${total} 条 · ${ms}ms`, `${total} hits · ${ms}ms`);
                    summaryBadge.hidden = false;
                    activeTab = 'all';
                    renderState();
                } catch {
                    if (!ctl.signal.aborted) problem(resultsWrap, () => runSearch(kw));
                }
            }

            function splitData(d) {
                const blogs = d?.blogs || [];
                const notes = [], articles = [];
                for (const b of blogs) {
                    if (b.blog_type === 'note') notes.push(b);
                    else articles.push(b);
                }
                return {
                    topics: d?.topics || [],
                    articles,
                    notes,
                    documents: d?.documents || [],
                    books: d?.books || [],
                    bookmarks: d?.bookmarks || [],
                    tasks: d?.tasks || [],
                    labels: d?.labels || []
                };
            }

            function countAll(d) {
                const s = splitData(d);
                return s.topics.length + s.articles.length + s.notes.length + s.documents.length + s.books.length + s.bookmarks.length + s.tasks.length + s.labels.length;
            }

            function renderState() {
                if (!searchData) {
                    summaryBadge.hidden = true;
                    tabsWrap.replaceChildren();
                    resultsWrap.replaceChildren(group('div', 'kd-empty-state',
                        icon('magnifying-glass'),
                        el('h3', '', tr('输入关键词检索全站知识', 'Search your entire workspace')),
                        el('p', '', tr('支持专题、文章、笔记、书籍章节、书签、待办与标签，命中后可直接在 3D 书桌内打开阅读。', 'Find topics, articles, notes, chapters, bookmarks, tasks, and labels, then open them directly inside the 3D study.'))
                    ));
                    return;
                }

                const s = splitData(searchData);
                const total = countAll(searchData);
                const specs = [
                    ['all', tr('全部', 'All'), total],
                    ['topics', tr('专题', 'Topics'), s.topics.length],
                    ['articles', tr('文章', 'Articles'), s.articles.length],
                    ['notes', tr('笔记', 'Notes'), s.notes.length],
                    ['documents', tr('章节', 'Chapters'), s.documents.length],
                    ['books', tr('书籍', 'Books'), s.books.length],
                    ['bookmarks', tr('书签', 'Bookmarks'), s.bookmarks.length],
                    ['tasks', tr('任务', 'Tasks'), s.tasks.length],
                    ['labels', tr('标签', 'Labels'), s.labels.length]
                ];
                tabsWrap.replaceChildren(...specs.map(([k, lbl, cnt]) => {
                    const b = el('button', 'pr-pill' + (activeTab === k ? ' on' : ''));
                    b.type = 'button';
                    b.append(el('span', '', lbl), el('span', '', String(cnt)));
                    b.onclick = () => { activeTab = k; renderState(); };
                    return b;
                }));

                const cards = [];
                const addCard = ({ ico, icoCls, badge, badgeCls, title, snippet, meta, actionLabel, onOpen, href }) => {
                    const titleEl = el('div', 'pr-res-title');
                    titleEl.append(el('span', 'pr-badge ' + badgeCls, badge), highlightNodes(title || tr('未命名', 'Untitled'), lastQuery));
                    const main = group('div', 'pr-res-main', titleEl);
                    if (snippet) {
                        const sn = el('div', 'pr-res-snip');
                        sn.append(highlightNodes(snippet, lastQuery));
                        main.append(sn);
                    }
                    if (meta) main.append(group('div', 'pr-res-meta', el('span', '', meta)));
                    let btn;
                    if (onOpen) btn = action('open-hit', actionLabel, onOpen, 'secondary kd-sm-btn');
                    else if (href) btn = link(actionLabel, href, 'kd-res-open');
                    cards.push(group('div', 'pr-res-card', group('div', 'pr-res-ico ' + (icoCls || ''), icon(ico)), main, btn));
                };

                if (activeTab === 'all' || activeTab === 'topics') {
                    for (const t of s.topics) addCard({
                        ico: 'layer-group', icoCls: 'gold', badge: tr('专题案卷', 'Topic'), badgeCls: 'pr-b-gold',
                        title: t.title, snippet: t.snippet || t.question,
                        actionLabel: tr('在 3D 专题打开 →', 'Open topic →'),
                        onOpen: () => enter('topics', { id: Number(t.id) })
                    });
                }
                if (activeTab === 'all' || activeTab === 'articles') {
                    for (const a of s.articles) addCard({
                        ico: 'newspaper', badge: tr('文章', 'Article'), badgeCls: 'pr-b-teal',
                        title: a.title, snippet: a.snippet,
                        actionLabel: tr('在 3D 文章打开 →', 'Read article →'),
                        onOpen: () => enter('articles', { id: Number(a.id) })
                    });
                }
                if (activeTab === 'all' || activeTab === 'notes') {
                    for (const n of s.notes) addCard({
                        ico: 'pen-nib', badge: tr('笔记', 'Note'), badgeCls: 'pr-b-ok',
                        title: n.title, snippet: n.snippet,
                        actionLabel: tr('在 3D 笔记打开 →', 'Read note →'),
                        onOpen: () => enter('notes', { id: Number(n.id) })
                    });
                }
                if (activeTab === 'all' || activeTab === 'documents') {
                    for (const d of s.documents) addCard({
                        ico: 'file-lines', icoCls: 'book', badge: tr('书籍章节', 'Chapter'), badgeCls: 'pr-b-muted',
                        title: d.name, snippet: d.snippet, meta: d.book_name,
                        actionLabel: tr('打开章节 ↗', 'Open chapter ↗'),
                        href: `/books/${encodeURIComponent(d.book_identify || '')}/edit?doc=${d.id}`
                    });
                }
                if (activeTab === 'all' || activeTab === 'books') {
                    for (const bk of s.books) addCard({
                        ico: 'book', icoCls: 'book', badge: tr('书籍', 'Book'), badgeCls: 'pr-b-gold',
                        title: bk.name, snippet: bk.description, meta: bk.doc_count ? `${bk.doc_count} ${tr('篇文档', 'chapters')}` : '',
                        actionLabel: tr('打开书籍 ↗', 'Open book ↗'),
                        href: `/books/${encodeURIComponent(bk.identify || '')}/edit`
                    });
                }
                if (activeTab === 'all' || activeTab === 'bookmarks') {
                    for (const bm of s.bookmarks) {
                        const u = webLink(bm.url);
                        addCard({
                            ico: 'bookmark', badge: tr('书签', 'Bookmark'), badgeCls: 'pr-b-teal',
                            title: bm.title || bm.url, snippet: bm.description || bm.url,
                            actionLabel: u ? tr('访问网址 ↗', 'Visit ↗') : tr('前往书签 →', 'Bookmarks →'),
                            href: u ? u.href : undefined,
                            onOpen: u ? undefined : () => enter('bookmarks')
                        });
                    }
                }
                if (activeTab === 'all' || activeTab === 'tasks') {
                    for (const tk of s.tasks) addCard({
                        ico: 'list-check', badge: tr('任务', 'Task'), badgeCls: 'pr-b-ok',
                        title: tk.content,
                        actionLabel: tr('在 3D 任务打开 →', 'Open task →'),
                        onOpen: () => enter('tasks', { id: Number(tk.id) })
                    });
                }
                if (activeTab === 'all' || activeTab === 'labels') {
                    for (const lb of s.labels) addCard({
                        ico: 'tags', badge: tr('标签', 'Label'), badgeCls: 'pr-b-teal',
                        title: '# ' + (lb.name || lb.label_name || ''),
                        meta: lb.count != null ? `${lb.count} ${tr('项关联内容', 'items')}` : '',
                        actionLabel: tr('打开标签索引 →', 'Open label →'),
                        onOpen: () => enter('labels', { id: Number(lb.id || lb.label_id) })
                    });
                }

                if (!cards.length) {
                    resultsWrap.replaceChildren(el('p', 'kd-sec-empty', tr('当前分类下没有匹配结果', 'No matches in this category')));
                } else {
                    resultsWrap.replaceChildren(...cards);
                }
            }

            if (lastQuery) runSearch(lastQuery);
            else renderState();
            setTimeout(() => { if (input.isConnected && !lastQuery) input.focus({ preventScroll: true }); }, 40);
        }
    };
}
