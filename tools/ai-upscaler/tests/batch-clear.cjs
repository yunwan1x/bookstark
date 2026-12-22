// Exercise the real file input and clear handlers with controllable image completions.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(process.env.UPSCALE_APP_JS || path.join(__dirname, '../web/app.js'), 'utf8')
  .split('// ---------- Boot ----------')[0].replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', "'https://test.local/app.js'");

function open() {
  const images = [];
  const revoked = [];
  let nextURL = 0;
  class Image {
    constructor() {
      this.naturalWidth = this.naturalHeight = 10;
      images.push(this);
    }
    removeAttribute(name) { delete this[name]; }
  }
  const nodes = new Map();
  function element() {
    const events = {};
    return {
      events, style: {}, addEventListener(type, fn) { events[type] = fn; },
      getContext() { return { drawImage() {} }; }, appendChild() {}, querySelector() { return null; },
    };
  }
  const el = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const state = vm.runInNewContext(source + '\nbindEvents();\nstate;', {
    Image,
    window: { addEventListener() {} },
    document: { getElementById: el, querySelectorAll: () => [], createElement: element },
    ort: { env: { wasm: {} } },
    URL: class extends URL {
      static createObjectURL(file) { return 'blob:' + (++nextURL) + '/' + file.name; }
      static revokeObjectURL(url) { revoked.push(url); }
    },
    clearTimeout() {}, setTimeout() {},
  });
  return {
    images, revoked, el,
    add: (...names) => el('batchFileInput').events.change({ target: { files: names.map(name => ({ name, type: 'image/png' })) } }),
    clear: () => el('btnClearBatch').events.click(),
    names: () => Array.from(state.batchItems, item => item.name),
  };
}

test('clearing ready and decoding images revokes both, and stale callbacks cannot resurrect files', () => {
  const app = open();
  app.add('A.png', 'B.png');
  const [ready, pending] = app.images;
  const pendingURL = pending.src;
  ready.onload();
  const complete = pending.onload;
  const fail = pending.onerror;
  assert.deepEqual(app.names(), ['A.png']);
  app.clear();
  assert.deepEqual(app.names(), []);
  app.add('B.png'); // A new request may use the same filename.
  const next = app.images[2];
  assert.notEqual(next.src, pendingURL);
  complete();
  fail();
  assert.deepEqual(app.names(), []);
  next.onload();

  assert.deepEqual(app.names(), ['B.png']);
  assert.equal(app.el('batchTotalNum').textContent, '1');
  assert.equal(pending.onload, null);
  assert.equal(pending.onerror, null);
  assert.equal(pending.src, undefined);
  assert.deepEqual(app.revoked.slice().sort(), ['blob:1/A.png', 'blob:2/B.png']);

  app.clear();
  app.clear();
  assert.deepEqual(app.revoked.slice().sort(), ['blob:1/A.png', 'blob:2/B.png', 'blob:3/B.png']);
});

test('a decode error releases its URL; an unchanged batch still loads normally', () => {
  const app = open();
  app.add('ok.png', 'broken.png');
  app.images[1].onerror();
  app.images[0].onload();
  assert.deepEqual(app.names(), ['ok.png']);
  assert.deepEqual(app.revoked, ['blob:2/broken.png']);
  assert.match(app.el('toast').textContent, /broken\.png/);
  app.clear();
  assert.deepEqual(app.revoked.slice().sort(), ['blob:1/ok.png', 'blob:2/broken.png']);
});
