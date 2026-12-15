const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const script = fs.readFileSync(path.resolve(__dirname, '../../static/js/home-untagged.js'), 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
const titles = view => view.children[0].children.map(row => row.children[1].textContent);

async function setup(open = true) {
    const nodes = {}, events = {}, gets = [], timers = new Set();
    const node = () => ({
        children: [], value: 'Label', dataset: {}, contains: () => false,
        append(...rows) { this.children.push(...rows); },
        replaceChildren(...rows) { this.children = rows; },
        setAttribute(k, v) { this[k] = v; }, removeAttribute(k) { delete this[k]; },
        showModal() { this.open = true; }, close() { this.open = false; },
        reset() {}, focus() {}, closest() { return this; }, querySelector: () => get('save')
    });
    const get = id => nodes[id] ||= node();
    const preview = get('homeUntaggedPreview'), list = get('homeUntaggedList');
    const reply = data => ({ok: true, json: async () => ({code: 0, data})});
    let postResult = reply({});
    vm.runInNewContext(script, {
        document: {getElementById: get, createElement: node, documentElement: {lang:'en'}, body: {...node(),dataset:{homeMember:'7'}}},
        window: {addEventListener(k, f) { events[k] = f; }}, AbortController,
        setTimeout(f, ms) { assert.equal(ms, 15000); timers.add(f); return f; },
        clearTimeout(f) { timers.delete(f); },
        csrfFetch: async (url, options) => {
            assert.equal(options.headers['X-BookStark-Offline-Member'],'7');
            assert.equal(options.offlinePolicy,'reject');
            return postResult;
        },
        fetch(url, {cache, signal, headers, redirect}) {
            assert.equal(headers['X-BookStark-Offline-Member'],'7');
            assert.equal(redirect,'error');
            assert.equal(cache, 'no-store');
            if (url.startsWith('/api/labels?')) return Promise.resolve(reply([]));
            return new Promise((resolve, reject) => {
                signal.addEventListener('abort', () => reject(Error('timeout')));
                gets.push({signal, page: Number(url.split('page=')[1]), send(...ids) {
                    resolve(reply({items: ids.map(id => ({id, title: String(id)})), has_more: true}));
                }});
            });
        }
    });
    gets.shift().send(1, 2, 3, 4);
    await tick();
    if (open) {
        get('homeUntaggedAll').onclick();
        gets.shift().send(1, 2, 3, 4);
        await tick();
    }
    async function submit(fail = false) {
        if (fail) postResult = {ok: true, json: async () => ({code: 0, offlineQueued: true})};
        (open ? list : preview).children[0].children[0].children[2].onclick();
        const saved = get('homeLabelForm').onsubmit({preventDefault() {}});
        await tick();
        return {saved};
    }
    return {gets, list, preview, get, events, timers, submit};
}

test('A successful label save shares only that mutation’s fresh first page', async () => {
    const {gets, list, preview, submit, get} = await setup();
    const {saved} = await submit();
    assert.deepEqual(gets.map(g => g.page), [1]);
    assert.equal(list['aria-busy'], 'true');
    assert.equal(preview['aria-busy'], 'true');
    gets.shift().send(2, 3, 4, 5);
    await saved;
    assert.deepEqual(titles(preview), ['2', '3', '4']);
    assert.deepEqual(titles(list), ['2', '3', '4', '5']);
    const next = await submit();
    assert.equal(gets.length, 1);
    gets.shift().send(3);
    await next.saved;
    assert.deepEqual(titles(preview), ['3']);
    assert.deepEqual(titles(list), ['3']);
    await (await submit(true)).saved;
    assert.equal(gets.length, 0);
    assert.equal(get('homeLabelError').hidden, false);
});

test('Refreshing preview independently neither aborts the list nor lets stale data repaint preview', async () => {
    const {gets, list, preview, events, submit} = await setup();
    const {saved} = await submit();
    events['bookstark:assistant-created']();
    assert.equal(gets.length, 2);
    assert.equal(gets[0].signal.aborted, false);
    gets[1].send(9);
    await tick();
    assert.equal(preview['aria-busy'], 'false');
    assert.equal(list['aria-busy'], 'true');
    gets[0].send(4);
    await saved;
    assert.deepEqual(titles(preview), ['9']);
    assert.deepEqual(titles(list), ['4']);
});

test('A shared timeout clears both busy states and permits separate retries', async () => {
    const {gets, list, preview, timers, submit, get} = await setup();
    const {saved} = await submit();
    assert.equal(timers.size, 1);
    for (const expire of timers) expire();
    await saved;
    assert.equal(gets.shift().signal.aborted, true);
    assert.equal(get('homeUntaggedPages')['aria-busy'], undefined);
    assert.equal(get('save').disabled, false);
    for (const view of [list, preview]) {
        assert.equal(view['aria-busy'], 'false');
        view.children[1].onclick();
    }
    assert.equal(gets.length, 2);
    gets[0].send(7);
    gets[1].send(8);
    await tick();
    assert.deepEqual(titles(list), ['7']);
    assert.deepEqual(titles(preview), ['8']);
    assert.equal(timers.size, 0);
});

test('When a second page loses its last row, falling back does not request page one twice', async () => {
    const {gets, list, preview, submit, get} = await setup();
    get('homeUntaggedNext').onclick();
    gets.shift().send(21);
    await tick();
    const {saved} = await submit();
    assert.deepEqual(gets.map(g => g.page), [1, 2]);
    gets[1].send();
    await tick();
    assert.equal(gets.length, 2);
    gets[0].send(1, 2);
    await saved;
    assert.deepEqual(titles(list), titles(preview));
    assert.equal(get('homeUntaggedPage').textContent, 1);
});

test('A closed queue refreshes the preview alone', async () => {
    const {gets, list, preview, submit} = await setup(false);
    const {saved} = await submit();
    assert.deepEqual(gets.map(g => g.page), [1]);
    gets[0].send(8);
    await saved;
    assert.deepEqual(titles(preview), ['8']);
    assert.equal(list.children.length, 0);
});
