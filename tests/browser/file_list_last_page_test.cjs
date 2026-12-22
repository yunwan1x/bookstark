'use strict';

// Drive the real buttons/list scripts with disposable records and a synthetic HTTP
// boundary. No network, signed-in account, persistent store, or browser is used.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '../..');
const assetDir = process.argv[2] || path.join(root, 'static/js');
const files = Object.fromEntries(['uploads', 'trash', 'pagination'].map(name =>
  [name, new vm.Script(fs.readFileSync(path.join(assetDir, name + '.js'), 'utf8'), { filename: name + '.js' })]));
const templates = Object.fromEntries(['images', 'trash'].map(name =>
  [name, fs.readFileSync(path.join(root, 'templates', name + '.html'), 'utf8')]));
const settle = () => new Promise(resolve => setImmediate(resolve));

function fixture(surface, count) {
  const image = surface === 'images', template = templates[surface];
  const pathBase = image ? '/api/uploads' : '/api/trash';
  const listId = image ? 'img-list' : 'trash-list';
  const pagerId = image ? 'img-pagination' : 'trash-pagination';
  let records = Array.from({length: count}, (_, i) => ({
    id: i + 1, file_name: 'iris-' + (i + 1) + '.png', resource_type: 'document'
  }));
  const requests = [], toasts = [], confirmations = [], pendingTimeouts = new Map();
  const nextReads = [], responseGates = [], nextFailures = [];
  let clearAfterMutation = false, timeoutId = 0, retry = null;
  const documentListeners = new Map();

  function element(tag = 'div') {
    const attr = new Map(), classes = new Set(), listeners = new Map();
    let html = '', children = [];
    return {
      tagName: tag.toUpperCase(), style: {}, dataset: {}, disabled: false, isConnected: true, value: '', textContent: '',
      get children() { return children; },
      get innerHTML() { return html; },
      set innerHTML(value) { html = value; children = []; },
      classList: {
        add: name => classes.add(name), remove: name => classes.delete(name),
        toggle(name, yes) { if (yes === undefined) yes = !classes.has(name); if (yes) classes.add(name); else classes.delete(name); }
      },
      setAttribute: (name, value) => attr.set(name, String(value)),
      getAttribute: name => attr.get(name), hasAttribute: name => attr.has(name),
      querySelectorAll: () => [],
      append(item) { children.push(item); },
      replaceChildren(...items) { children = items; },
      addEventListener: (name, fn) => listeners.set(name, fn),
      dispatchEvent(event) { return listeners.get(event.type)(event); },
      click() { assert.ok(!this.disabled, 'clicked a disabled control'); return (this.onclick || listeners.get('click'))(); }
    };
  }

  const nodes = new Map(Array.from(template.matchAll(/<([a-z0-9]+)[^<>]*\sid="([a-z0-9-]+)"/gi),
    match => [match[2], element(match[1])]));
  const tabs = Array.from(template.matchAll(/<button class="filter-tab[^"]*" data-type="([^"]*)" onclick="([^"]+)"/g),
    match => Object.assign(element('button'), {dataset: {type: match[1]}, inlineClick: match[2]}));
  const el = id => {
    assert.ok(nodes.has(id), 'expected element ' + id + ' in the production template');
    return nodes.get(id);
  };
  function take(entries, page, filter) {
    const index = entries.findIndex(entry => entry.page === page && entry.filter === filter);
    return index < 0 ? null : entries.splice(index, 1)[0];
  }
  function asRow(record) {
    return image ? {
      id: record.id, file_name: record.file_name, width: 5, height: 4,
      url: '/synthetic/' + record.id + '.png', file_size: 150, create_time: '2026-12-15 07:00'
    } : {
      trash_id: record.id, resource_type: record.resource_type,
      resource_name: 'Dummy doc ' + record.id, resource_url: '', delete_time: '2026-12-15T07:00'
    };
  }
  const ctx = vm.createContext({
    document: {
      body: element('body'), documentElement: {lang:'zh-CN'}, activeElement: null,
      getElementById: el, createElement: element,
      querySelector: () => null,
      querySelectorAll: selector => selector === '.filter-tab' ? tabs : [],
      addEventListener: (name, fn) => documentListeners.set(name, fn)
    },
    localStorage: {getItem: () => null, setItem: () => {}},
    AbortController, event: {stopPropagation() {}},
    clearTimeout: id => pendingTimeouts.delete(id),
    setTimeout(fn, delay) { const id = ++timeoutId; pendingTimeouts.set(id, {fn, delay}); return id; },
    requestAnimationFrame: fn => queueMicrotask(fn),
    escHtml: x => String(x ?? ''), escAttr: x => String(x ?? ''), escJs: x => String(x ?? ''),
    __: key => key,
    BSDialog: {
      confirm2: async message => { confirmations.push(message); return true; },
      toast: (...args) => toasts.push(args)
    },
    BookStarkState: {
      render(host, options) {
        assert.equal(options.type, 'error'); host.innerHTML = '<error-state>';
        retry = options.onAction;
      }
    },
    async csrfFetch(uri, options = {}) {
      const url = new URL(uri, 'https://synthetic.invalid');
      const method = options.method || 'GET';
      if (url.pathname === pathBase && method === 'GET') {
        const page = Number(url.searchParams.get('page'));
        const pageSize = Number(url.searchParams.get('page_size'));
        const filter = url.searchParams.get(image ? 'keyword' : 'type') || '';
        assert.equal(pageSize, 20);
        requests.push({method, page, filter, signal: options.signal});
        const nextRead = take(nextReads, page, filter);
        if (nextRead) nextRead.fn();
        if (take(nextFailures, page, filter)) return {ok: false, status: 503};
        const filtered = filter ? records.filter(r =>
          image ? r.file_name.includes(filter) : r.resource_type === filter) : records;
        const payload = {
          code: 0, data: filtered.slice((page - 1) * pageSize, page * pageSize).map(asRow),
          total: filtered.length, total_pages: Math.max(1, Math.ceil(filtered.length / pageSize)),
          page, page_size: pageSize, total_size: records.length * 150
        };
        const gate = take(responseGates, page, filter);
        return {ok: true, status: 200, async json() {
          if (gate) {
            gate.started = true;
            gate.signal = options.signal;
            // Deliberately allow a JSON body already in progress to finish after abort.
            await gate.result;
          }
          return payload;
        }};
      }
      const match = url.pathname.match(/^\/api\/(?:uploads|trash)\/(\d+)(\/restore)?$/);
      assert.ok(match && (method === (match[2] ? 'POST' : 'DELETE')), 'unexpected synthetic request: ' + uri);
      const id = Number(match[1]);
      requests.push({method, id});
      const existing = records.findIndex(r => r.id === id);
      assert.ok(existing >= 0, 'attempted to mutate a stale record');
      records.splice(existing, 1);
      if (clearAfterMutation) { records = []; clearAfterMutation = false; }
      return {ok: true, status: 200, json: async () => ({code: 0})};
    }
  });
  ctx.window = ctx;
  files.pagination.runInContext(ctx);
  files[image ? 'uploads' : 'trash'].runInContext(ctx);
  if (image) documentListeners.get('DOMContentLoaded')();

  function runTimers() {
    for (const [id, {fn, delay}] of pendingTimeouts) {
      if (delay === 300) { pendingTimeouts.delete(id); fn(); }
    }
  }
  return {
    requests, toasts, confirmations, runTimers,
    addOther() { records.push({id: 900, file_name: 'violet.png', resource_type:'book'}); },
    shrinkOn(page, filter, length) { nextReads.push({page, filter, fn: () => { records.length = length; }}); },
    deleteInOtherTabAfterNextMutation() { clearAfterMutation = true; },
    failNext(page, filter) { nextFailures.push({page, filter}); },
    retry() { assert.equal(typeof retry, 'function', 'missing corrective-read retry'); retry(); },
    delayNext(page, filter) {
      const gate = {page, filter, started: false};
      gate.result = new Promise(resolve => { gate.release = resolve; });
      responseGates.push(gate);
      return gate;
    },
    async page(page) {
      const button = el(pagerId).children.find(b => b.tagName === 'BUTTON' && b.dataset.page === page && !b.dataset.step);
      assert.ok(button, 'actual shared pager should include page ' + page);
      button.click(); await settle();
    },
    async filter(filter, runSearch = true) {
      if (image) {
        const search = el('img-search');
        search.value = filter;
        search.dispatchEvent({type:'input'});
        if (runSearch) runTimers();
      } else {
        const tab = tabs.find(t => t.dataset.type === filter);
        assert.ok(tab, 'actual trash tab for ' + filter);
        ctx.chosenTab = tab;
        vm.runInContext('(function(){' + tab.inlineClick + '}).call(chosenTab)', ctx);
      }
      await settle();
    },
    async remove(action) {
      if (image) el('view-list').click();
      const html = el(listId).innerHTML;
      const normalClick = image ? /onclick="([^"]*ImagesPage\.deleteImage\([^"]+)" title="删除"/ :
        action === 'restore' ? /onclick="(restoreItem\([^"]+)" aria-label="恢复"/ :
        /onclick="(permanentDeleteItem\([^"]+)" aria-label="永久删除"/;
      const match = html.match(normalClick);
      assert.ok(match, 'expected real list action for ' + action);
      await vm.runInContext(match[1], ctx); await settle();
    },
    async deleteImageBatch() {
      el('btn-select-mode').click();
      el('btn-select-all').click();
      el('btn-batch-del').click();
      await settle();
    },
    view() {
      const html = el(listId).innerHTML;
      return {
        rows: Array.from(html.matchAll(image ? /(?:img-card|img-row)" data-id="(\d+)"/g :
          /data-id="(\d+)" [^>]*onchange="toggleSelect/g), m => Number(m[1])),
        empty: image ? el('img-empty').style.display !== 'none' : html.includes('回收站为空'),
        error: html === '<error-state>',
        busy: el(listId).getAttribute('aria-busy') === 'true',
        stats: el(image ? 'img-stats' : 'trash-count').textContent,
        current: el(pagerId).children.find(b => b.getAttribute('aria-current') === 'page')?.dataset.page,
        pages: requests.filter(x => x.method === 'GET').map(x => x.page),
        filteredPages: requests.filter(x => x.method === 'GET').map(x => [x.page, x.filter]),
        mutations: requests.filter(x => x.method !== 'GET').map(x => x.id)
      };
    }
  };
}

const cases = [];
function test(name, body) { cases.push({name, body}); }
function assertRows(result, count) {
  assert.equal(result.rows.length, count, 'remaining records must render instead of a false empty list');
  assert.equal(result.empty, count === 0);
  assert.equal(result.busy, false);
}
for (const [surface, action] of [['images', 'delete'], ['trash', 'delete'], ['trash', 'restore']]) {
  for (const size of [21, 41, 22, 42, 1]) {
    test(surface + ' ' + action + ' ' + size + ' to ' + (size - 1), async () => {
      const f = fixture(surface, size);
      await settle();
      const last = Math.ceil(size / 20);
      if (last > 1) await f.page(last);
      await f.remove(action);
      const result = f.view(), removed = (last - 1) * 20 + 1;
      const fellBack = size === 21 || size === 41;
      assertRows(result, fellBack ? 20 : size === 1 ? 0 : 1);
      if (size > 1) assert.match(result.stats, new RegExp('共 ' + (size - 1) + ' [张项]'));
      assert.deepEqual(result.pages, size === 1 ? [1, 1] : [1, last, last, ...(fellBack ? [last - 1] : [])]);
      assert.deepEqual(result.mutations, [removed]);
      assert.ok(f.confirmations.length === 1 && f.toasts.some(x => x[1] === 'success'));
      if (size > 21) assert.equal(result.current, fellBack ? last - 1 : last);
      if (result.rows.length) assert.ok(!result.rows.includes(removed));
    });
  }
  test(surface + ' ' + action + ' guarded true-empty beyond page 1', async () => {
    const f = fixture(surface, 21);
    await settle(); await f.page(2);
    f.deleteInOtherTabAfterNextMutation(); await f.remove(action);
    const result = f.view();
    assertRows(result, 0);
    assert.deepEqual(result.pages, [1, 2, 2]);
  });
}

test('images multi-select last two, one corrective GET after both succeed', async () => {
  const f = fixture('images', 42);
  await settle(); await f.page(3);
  await f.deleteImageBatch();
  const result = f.view();
  assertRows(result, 20);
  assert.equal(result.current, 2);
  assert.deepEqual(result.pages, [1, 3, 3, 2]);
  assert.deepEqual(result.mutations, [41, 42]);
});

for (const [surface, action, prior, next] of [['images', 'delete', 'iris', 'violet'], ['trash', 'restore', 'document', 'book']]) {
  test(surface + ' repair retains active filter and uses one fallback', async () => {
    const f = fixture(surface, 21); f.addOther(); await settle();
    await f.filter(prior); await f.page(2);
    const gate = f.delayNext(1, prior);
    await f.remove(action);
    assert.equal(gate.started, true, 'fallback must use the original filter');
    assert.equal(f.view().empty, false, 'the initial out-of-range response must not show a false empty state');
    assert.equal(f.view().busy, true);
    gate.release(); await settle();
    const result = f.view();
    assertRows(result, 20);
    assert.equal(result.rows.includes(900), false);
    assert.deepEqual(result.filteredPages, [[1, ''],[1, prior],[2, prior],[2, prior],[1, prior]]);
  });

  test(surface + ' outdated empty body may not issue fallback behind newer filter', async () => {
    const f = fixture(surface, 21); f.addOther(); await settle();
    await f.filter(prior); await f.page(2);
    const gate = f.delayNext(2, prior);
    await f.remove(action);
    assert.equal(gate.started, true);
    await f.filter(next, false);
    assert.equal(gate.signal.aborted, true);
    gate.release(); await settle();
    if (surface === 'images') {
      // The old body finished while the new input was still debouncing.
      assert.deepEqual(f.view().filteredPages, [[1,''],[1,prior],[2,prior],[2,prior]]);
      f.runTimers();
      await settle();
    }
    const result = f.view();
    assertRows(result, 1);
    assert.deepEqual(result.rows, [900]);
    assert.deepEqual(result.filteredPages, [[1, ''],[1, prior],[2, prior],[2, prior],[1, next]]);
  });

  test(surface + ' outstanding fallback cannot overwrite new filter', async () => {
    const f = fixture(surface, 21); f.addOther(); await settle();
    await f.filter(prior); await f.page(2);
    const gate = f.delayNext(1, prior);
    await f.remove(action);
    assert.equal(gate.started, true);
    await f.filter(next);
    assert.equal(gate.signal.aborted, true);
    gate.release(); await settle();
    const result = f.view();
    assertRows(result, 1);
    assert.deepEqual(result.rows, [900]);
    assert.deepEqual(result.filteredPages, [[1, ''],[1, prior],[2, prior],[2, prior],[1, prior],[1, next]]);
  });

  test(surface + ' failed correction shows an error and retries the corrected page', async () => {
    const f = fixture(surface, 21); await settle();
    await f.page(2);
    f.failNext(1, '');
    await f.remove(action);
    assert.equal(f.view().error, true);
    assert.equal(f.view().empty, false);
    assert.equal(f.view().busy, false);
    f.retry(); await settle();
    const result = f.view();
    assertRows(result, 20);
    assert.deepEqual(result.pages, [1, 2, 2, 1, 1]);
  });

  test(surface + ' concurrent second shrink only visits strictly decreasing pages', async () => {
    const f = fixture(surface, 41); await settle();
    await f.page(3);
    f.shrinkOn(2, '', 20);
    await f.remove(action);
    const result = f.view();
    assertRows(result, 20);
    assert.deepEqual(result.pages, [1, 3, 3, 2, 1]);
  });
}

(async () => {
  let failed = 0;
  for (const {name, body} of cases) {
    try { await body(); console.log('PASS', name); }
    catch (error) { failed++; console.error('FAIL', name, error.message); }
  }
  console.log((cases.length - failed) + '/' + cases.length + ' passed');
  if (failed) process.exitCode = 1;
})();
