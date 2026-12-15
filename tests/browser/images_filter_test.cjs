'use strict';
require('./repo-root.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture(controller = AbortController) {
    const ids = {}, requests = [], timers = new Set(), events = {};
    function byId(id) {
        return ids[id] ||= {
            value: '', style: {}, textContent: '', innerHTML: '',
            setAttribute(k, v) { this[k] = v; },
            addEventListener(k, fn) { this[k] = fn; },
            classList: { add() {}, remove() {}, toggle() {} },
            querySelectorAll: () => []
        };
    }
    const ctx = {
        document: {
            getElementById: byId, querySelector: () => null,
            addEventListener(k, fn) { events[k] = fn; }
        },
        BookStarkState: { render(el, opts) { el.innerHTML = opts.type; el.retry = opts.onAction; } },
        localStorage: { getItem() {}, setItem() {} },
        BSDialog: { toast() {} }, console: { error() {} },
        AbortController: controller, escAttr: String, escHtml: String, escJs: String, __: String,
        setTimeout(fn) { timers.add(fn); return fn; },
        clearTimeout(fn) { timers.delete(fn); },
        renderPagination(id, page, pages, next) { byId(id).innerHTML = page + '/' + pages; byId(id).next = next; },
        // Even an aborted request can be simulated resolving out of order.
        csrfFetch(url, {signal} = {}) {
            return new Promise((resolve, reject) => requests.push({
                url, signal, reject, reply: (data, ok = true) => resolve({ ok, json: () => data })
            }));
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync('static/js/uploads.js', 'utf8'), ctx);
    events.DOMContentLoaded();
    return {
        ids, requests,
        type(value) { ids['img-search'].value = value; ids['img-search'].input(); },
        runTimers() { for (const fn of timers) fn(); timers.clear(); }
    };
}

function result(name) {
    return { code: 0, data: [{ id: 1, file_name: name, url: '/' + name }], total: 21, total_pages: 2 };
}

test('Images: a slow old search cannot replace the active result or layout', async () => {
    const { ids, requests, type, runTimers } = fixture();
    requests[0].reply(result('first'));
    await tick();
    type('sunset'); runTimers();
    let finish;
    requests[1].reply(new Promise(resolve => { finish = resolve; }));
    await tick();
    type('gard'); type('garden'); runTimers();
    ids['view-list'].click();
    assert.equal(requests.length, 3);
    assert.match(requests[1].url, /page=1&page_size=20&keyword=sunset/);
    assert.match(requests[2].url, /page=1&page_size=20&keyword=garden/);
    requests[2].reply(result('garden.svg'));
    await tick();
    finish(result('sunset.svg'));
    await tick();
    assert.match(ids['img-list'].innerHTML, /garden\.svg/);
    assert.match(ids['img-list'].innerHTML, /img-row-name/);
    assert.equal(ids['view-list']['aria-pressed'], 'true');
    assert.equal(ids['view-grid']['aria-pressed'], 'false');
    assert.equal(requests[1].signal.aborted, true);
});

test('Images: invalidate during debounce, discard selection and preserve retry on view switch', async () => {
    const { ids, requests, type, runTimers } = fixture(null);
    const list = ids['img-list'];
    requests[0].reply(result('first'));
    await tick();
    ids['btn-select-mode'].click();
    ids['btn-select-all'].click();
    assert.equal(ids['select-count'].textContent, 1);
    type('old'); runTimers();
    type('new text');
    requests[1].reject(new Error('stale'));
    await tick();
    ids['view-list'].click();
    assert.match(list.innerHTML, /images-skeleton-list/);
    assert.equal(list['aria-busy'], 'true');
    assert.equal(ids['btn-select-mode']['aria-pressed'], 'false');
    assert.equal(ids['btn-select-mode'].disabled, true);
    assert.equal(ids['img-stats'].textContent, '');
    assert.equal(ids['img-pagination'].innerHTML, '');
    runTimers();
    requests[2].reply({code: 1});
    await tick();
    ids['view-grid'].click();
    assert.equal(list.innerHTML, 'error');
    assert.equal(list['aria-busy'], 'false');
    list.retry();
    assert.match(requests[3].url, /page=1&page_size=20&keyword=new%20text/);
    requests[3].reply(result('ok'));
    await tick();
    assert.equal(ids['btn-select-mode'].disabled, false);
    ids['btn-select-mode'].click();
    assert.equal(ids['select-count'].textContent, 0);
    ids['img-pagination'].next(2);
    requests[4].reply(result('http-error'), false);
    await tick();
    assert.equal(list.innerHTML, 'error');
    list.retry();
    assert.match(requests[5].url, /page=2&page_size=20&keyword=new%20text/);
    requests[5].reply({code: 0, data: [], total: 0});
    await tick();
    assert.equal(ids['img-empty'].style.display, '');
    assert.equal(list['aria-busy'], 'false');
});
