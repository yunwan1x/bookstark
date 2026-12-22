const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');
const root = require('./repo-root.cjs');

const app = process.env.BOOKSTARK_PSYCHOLOGY_APP_JS || root + '/tools/psychology-cards/web/app.js';
const source = readFileSync(app, 'utf8');
const legacyKey = 'living-scenes:saved';
const legacyRaw = ' [ "sample-a" ] ';
const [A, B, C] = ['sample-a', 'sample-b', 'sample-c'];
const cards = [A, B, C].map(id => ({
  id, title: id, short: id, domain: 'habit', layout: 'flow', tags: [],
  keywords: '合成样本', nodes: [['入口','行动']], action: '模拟操作', kind: '合成'
}));

class Element {
  value = '';
  textContent = '';
  innerHTML = '';
  attributes = new Map();
  handlers = new Map();
  insertAdjacentHTML() {}
  focus() {}
  setAttribute(key, value) { this.attributes.set(key, String(value)); }
  getAttribute(key) { return this.attributes.get(key); }
  querySelector() { return new Element(); }
  addEventListener(type, handler) { this.handlers.set(type, handler); }
  click() { return this.handlers.get('click')({ target: this }); }
  clickChild(data, value) {
    assert.ok(this.innerHTML.includes('data-' + data + '="' + value + '"'));
    const button = {
      dataset: { [data]: value },
      closest(selector) { return selector === '[data-' + data + ']' ? this : null; },
      focus() {}
    };
    return this.handlers.get('click')({ target: button });
  }
}

function workspace({ snapshots = false, legacy } = {}) {
  const durable = new Map(legacy ? [[legacyKey, legacy]] : []);
  const windows = [];
  const notifications = [];
  const writes = [];
  function open({ writeDenied = false } = {}) {
    const nodes = new Map();
    const $ = id => {
      if (!nodes.has(id)) nodes.set(id, new Element());
      return nodes.get(id);
    };
    $('catalog-data').textContent = JSON.stringify({ cards, books: [], coverage: [], scenes: [], verification: [], records: [] });
    const window = new EventTarget();
    windows.push(window);
    // Installed tools have one private load-time mirror per page and forward per-key writes.
    const values = snapshots ? new Map(durable) : durable;
    const localStorage = {
      getItem(key) { return values.get(key) ?? null; },
      setItem(key, value) {
        if (writeDenied) throw new DOMException('fixture quota', 'QuotaExceededError');
        values.set(key, String(value));
        if (snapshots) writes.push([key, String(value)]);
        else for (const peer of windows.filter(other => other !== window)) notifications.push(() => {
          const event = new Event('storage');
          Object.assign(event, { key });
          peer.dispatchEvent(event);
        });
      }
    };
    vm.runInNewContext(source, {
      document: { getElementById: $ }, window, localStorage, console,
      setTimeout: () => 1, clearTimeout() {}
    }, { filename: app });
    const view = id => { if ($(id).getAttribute('aria-pressed') !== 'true') $(id).click(); };
    return {
      async bookmark(id) {
        view('scenes');
        $('results').clickChild('card', id);
        await $('detail').clickChild('action', 'save');
      },
      listed() {
        view('kit');
        return Array.from($('results').innerHTML.matchAll(/data-card="([^"]+)"/g), m => m[1]);
      },
      count() { return $('kit').textContent; },
      toast() { return $('toast').textContent; }
    };
  }
  return {
    open, durable, writes,
    dispatchStorage() { notifications.splice(0).forEach(f => f()); },
    commitAll() {
      // As on the host, complete the keyed operations without replacing the map.
      writes.splice(0).forEach(([key, value]) => durable.set(key, value));
    },
  };
}

test('one tab can still save successive cards and reload them', async () => {
  const w = workspace(), page = w.open();
  await page.bookmark(A); await page.bookmark(B);
  assert.deepEqual(w.open().listed(), [A, B]);
});

test('two cold pages saving before native storage events retain both choices on reload', async () => {
  const w = workspace(), first = w.open(), second = w.open();
  await first.bookmark(A); await second.bookmark(B);
  assert.equal(first.toast(), '已加入我的急救箱');
  assert.equal(second.toast(), '已加入我的急救箱');
  assert.deepEqual(w.open().listed(), [A, B]);
  w.dispatchStorage();
  assert.deepEqual(first.listed(), [A, B]);
  assert.deepEqual(second.listed(), [A, B]);
});

test('native storage events update both pages and a real cancellation stays removed', async () => {
  const w = workspace({ legacy: legacyRaw }), first = w.open(), second = w.open();
  assert.deepEqual(second.listed(), [A]);
  await first.bookmark(A);
  assert.equal(first.toast(), '已取消收藏');
  w.dispatchStorage();
  assert.deepEqual(second.listed(), []);
  await second.bookmark(B); w.dispatchStorage();
  assert.deepEqual(first.listed(), [B]);
  await first.bookmark(C); w.dispatchStorage();
  assert.deepEqual(second.listed(), [B, C]);
  assert.deepEqual(w.open().listed(), [B, C]);
  assert.equal(w.durable.get(legacyKey), legacyRaw);
});

test('independent installation snapshots send per-card writes without reviving a legacy favorite', async () => {
  const w = workspace({ snapshots: true, legacy: legacyRaw });
  const first = w.open(), second = w.open();
  await first.bookmark(A); // Explicitly remove a legacy favorite in the first snapshot.
  await second.bookmark(B); // The other snapshot still shows A.
  await first.bookmark(C);
  assert.equal(w.durable.get(legacyKey), legacyRaw);
  assert.deepEqual(w.writes.map(([key]) => key), [A, B, C].map(id => legacyKey + ':card:' + id));
  w.commitAll();
  const reloaded = w.open();
  assert.equal(w.durable.get(legacyKey), legacyRaw);
  assert.deepEqual(reloaded.listed(), [B, C]);
  await reloaded.bookmark(B); // Remove, then re-add the same card explicitly.
  assert.equal(reloaded.toast(), '已取消收藏');
  w.commitAll();
  assert.deepEqual(w.open().listed(), [C]);
  await reloaded.bookmark(B);
  w.commitAll();
  assert.deepEqual(w.open().listed(), [B, C]);
});

test('a failed save does not change the last successful choice or report success', async () => {
  const w = workspace({ legacy: legacyRaw }), page = w.open({ writeDenied: true });
  await page.bookmark(A);
  assert.equal(page.toast(), '保存失败，请重试');
  assert.deepEqual(page.listed(), [A]);
  assert.equal(w.durable.get(legacyKey), legacyRaw);
});
