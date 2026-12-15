'use strict';
require('./repo-root.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');
const assert = require('node:assert/strict');
const tick = () => new Promise(resolve => setImmediate(resolve));

function fixture(initialType = '', controller = AbortController) {
    const ids = {}, requests = [];
    function element(type) {
        const classes = new Set();
        return {
            dataset: { type }, style: {}, textContent: '', innerHTML: '',
            setAttribute(k, v) { this[k] = v; },
            classList: {
                add(k) { classes.add(k); }, remove(k) { classes.delete(k); },
                toggle(k, on) { if (on) classes.add(k); else classes.delete(k); }
            }
        };
    }
    const tabs = ['', 'book', 'topic'].map(element);
    const byId = id => ids[id] ||= element('');
    byId('trash-loading').innerHTML = 'skeleton';
    const ctx = {
        document: {
            getElementById: byId,
            querySelectorAll: selector => selector === '.filter-tab' ? tabs : [],
            querySelector: selector => tabs.find(t => selector.includes('"' + t.dataset.type + '"'))
        },
        BookStarkTabURL: { get: () => initialType, set() {} },
        BookStarkState: { render(el, opts) { el.innerHTML = opts.type; el.retry = opts.onAction; } },
        AbortController: controller, escAttr: String, escHtml: String,
        renderPagination(id, page, pages, next) { byId(id).innerHTML = page + '/' + pages; byId(id).next = next; },
        // Intentionally ignore abort to exercise late body delivery and late failures.
        csrfFetch(url, {signal} = {}) {
            return new Promise((resolve, reject) => requests.push({
                url, signal, reject, reply: data => resolve({ ok: true, json: () => data })
            }));
        }
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync('static/js/trash.js', 'utf8'), ctx);
    return { ids, requests, tabs, click: i => ctx.switchType(tabs[i], tabs[i].dataset.type) };
}

function result(name, total = 1) {
    return { code: 0, data: [{ trash_id: 1, resource_name: name, resource_type: 'topic' }], total };
}

test('Trash: a late JSON body cannot overwrite the new filter, counts or paging', async () => {
    const { ids, requests, click, tabs } = fixture('book');
    const list = ids['trash-list'];
    assert.match(requests[0].url, /type=book/);
    let finish;
    requests[0].reply(new Promise(resolve => { finish = resolve; }));
    await tick();
    click(2);
    assert.match(requests[1].url, /type=topic/);
    requests[1].reply(result('new topic'));
    await tick();
    finish(result('stale book', 55));
    await tick();
    assert.match(list.innerHTML, /new topic/);
    assert.equal(ids['trash-count'].textContent, '共 1 项');
    assert.equal(ids['trash-pagination'].innerHTML, '1/1');
    assert.equal(tabs[2]['aria-pressed'], 'true');
    assert.equal(tabs[1]['aria-pressed'], 'false');
    assert.equal(requests[0].signal.aborted, true);
});

test('Trash: dedupe pending filter, ignore old error, hide actions and retry the same page', async () => {
    const { ids, requests, tabs, click } = fixture('topic', null);
    const list = ids['trash-list'];
    assert.equal(tabs[2]['aria-pressed'], 'true');
    click(1); click(1);
    assert.equal(requests.length, 2);
    requests[0].reject(new Error('stale'));
    await tick();
    assert.equal(list.innerHTML, 'skeleton');
    assert.equal(list['aria-busy'], 'true');
    requests[1].reply(result('book', 25));
    await tick();
    ids['trash-pagination'].next(2);
    assert.equal(ids['trash-count'].textContent, '');
    assert.equal(ids['purge-btn'].style.display, 'none');
    assert.equal(ids['trash-pagination'].innerHTML, '');
    requests[2].reply({ code: 1 });
    await tick();
    assert.equal(list.innerHTML, 'error');
    assert.equal(list['aria-busy'], 'false');
    list.retry();
    assert.match(requests[3].url, /page=2&page_size=20&type=book/);
    requests[3].reply({ code: 0, data: [], total: 0 });
    await tick();
    assert.match(list.innerHTML, /回收站为空/);
    assert.equal(list['aria-busy'], 'false');
});
