'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const src = process.env.NOTES_CALENDAR_SCRIPT || path.join(root, 'static/js/notes.js');
const script = new vm.Script(fs.readFileSync(src, 'utf8'), { filename: src });
const template = fs.readFileSync(path.join(root, 'templates/notes.html'), 'utf8');
const tasksScript = fs.readFileSync(path.join(root, 'static/js/tasks.js'), 'utf8');
const legacy = process.env.NOTES_CALENDAR_EXPECT_LEGACY === '1';
const next = template.match(/onclick="(notesApp\.nextMonth\(\))"/)[1];
const prev = template.match(/onclick="(notesApp\.prevMonth\(\))"/)[1];
const refresh = tasksScript.match(/return (window\.notesApp\.loadCalendarData\(\));/)[1];
const translations = {
    'note.calendar_title': '{year}-{month}', 'note.weekdays': '日,一,二,三,四,五,六',
    'note.stats.streak_days': '{n} 天',
};
const note = (date, notes, articles = 0) => ({ date, count: notes + articles, note_count: notes, article_count: articles });
const task = (date, count) => ({ date, count, done_count: 0, active_count: count });
const idle = () => new Promise(resolve => setImmediate(resolve));

function element() {
    const classes = new Set();
    let html = '', label = '';
    return {
        writes: 0, style: {},
        get innerHTML() { return html; }, set innerHTML(s) { html = s; this.writes++; },
        get textContent() { return label; }, set textContent(s) { label = s; this.writes++; },
        classList: {
            add: value => classes.add(value), remove: value => classes.delete(value),
            toggle: (value, on) => on ? classes.add(value) : classes.delete(value),
            contains: value => classes.has(value),
        },
    };
}

function setup({ year = 2026, month = 1, today = new Date(2026, 0, 6, 12), blogs = [], todos = [] } = {}) {
    const nodes = Object.fromEntries([
        'calDays', 'calTitle', 'sidebarStatsContent', 'mobileCalStrip', 'taskMobileCalStrip',
        'chipDate', 'chipDateText', 'mobileFilterBtn',
    ].map(id => [id, element()]));
    const requests = [], dateLoads = [];
    const ctx = vm.createContext({
        document: { body: { hasAttribute: () => true }, getElementById: id => nodes[id] || null },
        Date: class extends Date { constructor(...args) { super(...(args.length ? args : [+today])); } },
        __: key => translations[key] || key,
        localStorage: { getItem: () => null },
        BookStarkTasks: { setDate: (date, opts) => dateLoads.push(['tasks', date, opts.reload]) },
        fetchWithCurrentCSRF: (href, init) => {
            const url = new URL(href, 'https://synthetic.invalid');
            const kind = { '/api/blogs/daily-counts': 'blogs', '/api/tasks/daily-counts': 'tasks' }[url.pathname];
            assert.ok(kind, 'only the two actual daily-count GET endpoints are permitted');
            assert.ok(!init.method || init.method === 'GET');
            assert.equal(init.headers['X-CSRF-Token'], 'synthetic-csrf');
            return new Promise((resolve, reject) => requests.push({
                kind, year: +url.searchParams.get('year'), month: +url.searchParams.get('month'),
                send: (data, code = 0, status = 200) => resolve({
                    ok: status < 400, status, json: async () => ({ code, data }),
                }),
                reject, jsonError: () => resolve({ ok: true, json: async () => { throw new SyntaxError('synthetic invalid JSON'); } }),
                holdJSON: () => {
                    let deliver;
                    const body = new Promise(r => { deliver = r; });
                    resolve({ ok: true, json: () => body });
                    return data => deliver({ code: 0, data });
                },
            }));
        },
    });
    ctx.window = ctx;
    script.runInContext(ctx);
    const proto = ctx.NotesApp.prototype;
    // Real constructor and calendar renderers; omit unrelated editors, tabs and storage I/O.
    proto.init = function() { this.renderCalendar(); this.renderSidebarStats(); this.renderMobileStrip(); };
    proto.loadNotes = function() { dateLoads.push(['notes', this.selectedDate]); };
    proto.loadArticles = function() { dateLoads.push(['articles', this.selectedDate]); };
    const app = ctx.notesApp = new ctx.NotesApp({ csrfToken: 'synthetic-csrf', calYear: year, calMonth: month, dailyCounts: blogs, taskDailyCounts: todos });
    function click(action, y, m) {
        const start = requests.length;
        const done = vm.runInContext(action, ctx);
        const pair = requests.slice(start);
        assert.deepEqual(pair.map(r => [r.kind, r.year, r.month]), [['blogs', y, m], ['tasks', y, m]]);
        return { blogs: pair[0], tasks: pair[1], done };
    }
    function cell(id, date) {
        return nodes[id].innerHTML.split(/(?=<div class="(?:calendar-day(?: |")|strip-day(?: |")))/)
            .find(s => s.includes('data-date="' + date + '"')) || '';
    }
    function pressDate(id, date) {
        const action = cell(id, date).match(/onclick="([^"]+)"/);
        assert.ok(action, 'generated date cell has the original selection handler');
        return vm.runInContext(action[1], ctx);
    }
    const sums = () => Array.from(nodes.sidebarStatsContent.innerHTML.matchAll(/class="stats-value">([^<]+)/g), m => m[1]);
    const snapshot = () => Object.fromEntries(
        ['calTitle', 'calDays', 'sidebarStatsContent', 'mobileCalStrip', 'taskMobileCalStrip'].map(id => [id, [nodes[id].textContent, nodes[id].innerHTML, nodes[id].writes]]),
    );
    return { app, nodes, requests, dateLoads, click, cell, pressDate, sums, snapshot };
}

async function answer(pair, blogs, tasks) {
    pair.blogs.send(blogs);
    pair.tasks.send(tasks);
    await idle();
}

test('ordered navigation uses the real arrows, both GETs and existing notes/articles/tasks markers', async () => {
    const h = setup({ blogs: [note('2026-01-05', 2, 1)], todos: [task('2026-01-05', 1)] });
    assert.deepEqual(h.sums(), ['2', '1', '1', '1 / 31', '1 天']);
    for (const strip of ['mobileCalStrip', 'taskMobileCalStrip']) {
        assert.match(h.cell(strip, '2026-01-05'), /strip-dot"><\/span>.*strip-dot article.*strip-dot task/);
    }
    const dec = h.click(prev, 2025, 12);
    if (!legacy) {
        assert.equal(h.nodes.calTitle.textContent, '2025-12');
        assert.deepEqual(h.sums(), ['0', '0', '0', '0 / 31', '0 天']);
    }
    await answer(dec, [note('2025-12-31', 7)], [task('2025-12-31', 2)]);
    assert.equal(h.nodes.calTitle.textContent, '2025-12');
    assert.deepEqual(h.sums(), ['7', '0', '2', '1 / 31', '1 天']);
    assert.match(h.cell('calDays', '2025-12-31'), /heat-4/);
    await answer(h.click(next, 2026, 1), [note('2026-01-05', 2, 1)], [task('2026-01-05', 1)]);
    assert.equal(h.nodes.calTitle.textContent, '2026-1');
    assert.deepEqual(h.sums(), ['2', '1', '1', '1 / 31', '1 天']);
});

test('late December cannot overwrite already painted January or either mobile strip', async () => {
    const h = setup({ year: 2025, month: 11 });
    const dec = h.click(next, 2025, 12);
    const jan = h.click(next, 2026, 1);
    await answer(jan, [note('2026-01-05', 2)], [task('2026-01-05', 1)]);
    assert.equal(h.nodes.calTitle.textContent, '2026-1');
    assert.deepEqual(h.sums(), ['2', '0', '1', '1 / 31', '1 天']);
    const before = h.snapshot();
    await answer(dec, [note('2025-12-31', 7)], [task('2025-12-31', 2)]);
    assert.equal(h.nodes.calTitle.textContent, '2026-1');
    if (legacy) {
        assert.deepEqual(h.sums(), ['7', '0', '2', '1 / 31', '0 天']);
        assert.doesNotMatch(h.cell('calDays', '2026-01-05'), /heat-\d/);
        assert.match(h.cell('mobileCalStrip', '2025-12-31'), /strip-dot/);
    } else {
        assert.deepEqual(h.snapshot(), before, 'stale callback does not repaint');
        assert.doesNotMatch(h.cell('mobileCalStrip', '2025-12-31'), /strip-dot/);
    }
    if (process.env.NOTES_CALENDAR_PROOF_LOG) {
        console.log('January after late December: notes/articles/tasks/days/streak ' + h.sums().join(' | '));
    }
});

test('older same-month refresh cannot repaint after newer one even when its headers already arrived', { skip: legacy }, async () => {
    const h = setup();
    const first = h.click(refresh, 2026, 1), finishOld = first.blogs.holdJSON();
    first.tasks.send(undefined, 17);
    const recent = h.click(refresh, 2026, 1);
    await answer(recent, [note('2026-01-04', 3, 1)], [task('2026-01-05', 2)]);
    await recent.done;
    const before = h.snapshot();
    finishOld([note('2026-01-06', 20)]);
    await first.done;
    assert.deepEqual(h.snapshot(), before);
    assert.deepEqual(h.sums(), ['3', '1', '2', '2 / 31', '2 天']);
});

test('leaving and returning to one month rejects both earlier month instances', { skip: legacy }, async () => {
    const h = setup();
    const firstJan = h.click(refresh, 2026, 1), dec = h.click(prev, 2025, 12), latestJan = h.click(next, 2026, 1);
    await answer(dec, [note('2025-12-31', 9)], [task('2025-12-31', 5)]);
    assert.equal(h.nodes.calTitle.textContent, '2026-1');
    assert.deepEqual(h.sums(), ['0', '0', '0', '0 / 31', '0 天']);
    await answer(latestJan, [note('2026-01-06', 2)], [task('2026-01-06', 1)]);
    const before = h.snapshot();
    await answer(firstJan, [note('2026-01-05', 8)], [task('2026-01-05', 5)]);
    await firstJan.done;
    assert.deepEqual(h.snapshot(), before);
});

test('latest-month partial transport failure does not retain another month or lose the valid sibling', { skip: legacy }, async () => {
    const h = setup({ year: 2025, month: 12, blogs: [note('2025-12-31', 8)], todos: [task('2025-12-31', 7)] });
    const jan = h.click(next, 2026, 1);
    jan.tasks.send([task('2026-01-04', 4)]);
    jan.blogs.reject(new Error('synthetic transport failure'));
    await idle();
    assert.deepEqual(h.sums(), ['0', '0', '4', '1 / 31', '1 天']);
    assert.match(h.cell('mobileCalStrip', '2026-01-04'), /strip-dot task/);
    assert.doesNotMatch(h.cell('mobileCalStrip', '2025-12-31'), /strip-dot/);
});

test('same-month invalid responses keep known successful values until a valid empty replacement', { skip: legacy }, async () => {
    const h = setup({ blogs: [note('2026-01-05', 1, 2)], todos: [task('2026-01-05', 3)] });
    const failed = h.click(refresh, 2026, 1);
    failed.blogs.send([note('2026-01-04', 99)], 0, 503);
    failed.tasks.jsonError();
    await failed.done;
    assert.deepEqual(h.sums(), ['1', '2', '3', '1 / 31', '1 天']);
    const invalid = h.click(refresh, 2026, 1);
    invalid.blogs.send({ bad: 'non-array' });
    invalid.tasks.send([task('2026-01-06', 99)], 21);
    await invalid.done;
    assert.deepEqual(h.sums(), ['1', '2', '3', '1 / 31', '1 天']);
    const empty = h.click(refresh, 2026, 1);
    await answer(empty, [], null);
    assert.deepEqual(h.sums(), ['0', '0', '0', '0 / 31', '0 天']);
    assert.doesNotMatch(h.cell('taskMobileCalStrip', '2026-01-05'), /strip-dot/);
});

test('sidebar totals, streak and mobile strip only accept actual days in the selected leap month', { skip: legacy }, async () => {
    const h = setup({ year: 2024, month: 1, today: new Date(2024, 1, 3, 12) });
    await answer(h.click(next, 2024, 2), [
        note('2024-01-31', 90), note('2024-02-00', 91), note('2024-02-30', 92), note('2024-02-2 ', 93),
        note('2024-02-01', 2, 1), note('2024-02-02', 1), note('2024-02-29', 2),
    ], [
        null, task('2024-01-31', 98), task('2024-03-01', 99), task('2024-02-29', 3),
    ]);
    assert.deepEqual(h.sums(), ['5', '1', '3', '3 / 29', '2 天']);
    assert.doesNotMatch(h.cell('taskMobileCalStrip', '2024-01-31'), /strip-dot/);
    assert.match(h.cell('mobileCalStrip', '2024-02-01'), /strip-dot article/);
    assert.match(h.cell('calDays', '2024-02-29'), /heat-4/);
});

test('date cell handlers still select and clear notes, articles and tasks without a calendar fetch', () => {
    const h = setup({ blogs: [note('2026-01-05', 2)], todos: [task('2026-01-05', 1)] });
    h.app.page = h.app.articlePage = 7;
    h.pressDate('calDays', '2026-01-05');
    assert.equal(h.app.selectedDate, '2026-01-05');
    assert.equal(h.app.page, 1);
    assert.equal(h.app.articlePage, 1);
    assert.equal(h.nodes.chipDateText.textContent, '01/05');
    assert.ok(h.nodes.mobileFilterBtn.classList.contains('has-active'));
    assert.match(h.cell('mobileCalStrip', '2026-01-05'), /strip-day selected/);
    h.pressDate('mobileCalStrip', '2026-01-05');
    assert.equal(h.app.selectedDate, null);
    assert.equal(h.nodes.chipDate.style.display, 'none');
    h.app.activeTab = 'articles';
    h.pressDate('calDays', '2026-01-05');
    h.app.activeTab = 'tasks';
    h.pressDate('taskMobileCalStrip', '2026-01-05');
    assert.deepEqual(h.dateLoads, [['notes', '2026-01-05'], ['notes', null], ['articles', '2026-01-05'], ['tasks', null, true]]);
    assert.deepEqual(h.requests, []);
});
