import { test } from 'node:test';
import assert from 'node:assert/strict';

import { FontStudioController } from '../web/font-studio.js';
import { LATIN_PACK, ZH_TOP100_PACK } from '../web/font-packs.js';
import { parseTtfCmap } from '../web/ttf-cmap.js';
import { compileTtfBuffer, vectorizeGlyphMask } from '../web/vectorize.js';
import {
  CANONICAL_MARKERS, CELLS_PER_PAGE, GRID_LEFT, GRID_RIGHT, GRID_TOP, GRID_BOTTOM,
  SHEET_W, SHEET_H, TEMPLATE_COLS, TEMPLATE_ROWS,
} from '../web/template-scan.js';
import * as opentype from '../vendor/opentype/opentype.module.js';

// In-memory Canvas/image-decode boundaries only. The controller binds real events and runs
// real corner detection, perspective warp, slicing, contour extraction and TTF compilation.
function paper(width, height, shape) {
  const rgba = new Uint8ClampedArray(width * height * 4).fill(255);
  const paint = (x0, y0, x1, y1, color) => {
    for (let y = Math.floor(y0 * height / SHEET_H); y < Math.ceil(y1 * height / SHEET_H); y++) {
      for (let x = Math.floor(x0 * width / SHEET_W); x < Math.ceil(x1 * width / SHEET_W); x++) {
        const off = (y * width + x) * 4;
        rgba[off] = rgba[off + 1] = rgba[off + 2] = color;
      }
    }
  };
  for (const [x, y] of CANONICAL_MARKERS) {
    paint(x - 27, y - 27, x + 27, y + 27, 0);
    paint(x - 17, y - 17, x + 17, y + 17, 255);
    paint(x - 9, y - 9, x + 9, y + 9, 0);
  }
  const x = GRID_LEFT + (GRID_RIGHT - GRID_LEFT) / TEMPLATE_COLS / 2;
  const y = GRID_TOP + (GRID_BOTTOM - GRID_TOP) / TEMPLATE_ROWS / 2;
  const [dx, dy] = shape === 'vertical' ? [13, 63] : [60, 14];
  paint(x - dx, y - dy, x + dx, y + dy, 22);
  return rgba;
}

function deferred() {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}

class LocalElement {
  constructor(dataset = {}) {
    this.dataset = dataset;
    this.children = [];
    this.style = {};
    this.events = new Map();
    this.value = '';
    this.disabled = false;
    this.hidden = false;
    const classes = new Set();
    this.classList = {
      add: (...names) => names.forEach((name) => classes.add(name)),
      remove: (...names) => names.forEach((name) => classes.delete(name)),
      contains: (name) => classes.has(name),
      toggle: (name, on = !classes.has(name)) => on ? (classes.add(name), true) : (classes.delete(name), false),
    };
  }

  get lastElementChild() { return this.children.at(-1); }
  set innerHTML(value) { this._html = value; this.children = []; }
  get innerHTML() { return this._html; }
  setAttribute() {}
  appendChild(node) { this.children.push(node); }
  insertBefore(node) { this.children.unshift(node); }
  addEventListener(type, callback) {
    if (!this.events.has(type)) this.events.set(type, []);
    this.events.get(type).push(callback);
  }
  emit(type) {
    for (const callback of this.events.get(type) || []) callback({ target: this });
  }

  getContext() {
    if (this.ctx) return this.ctx;
    const owner = this;
    this.ctx = new Proxy({
      drawImage(source) {
        if (source.fixtureBitmap) {
          source.draws++;
          if (source.failDraw) throw new Error('合成画布绘制失败');
          owner.photo = source;
        } else if (source.photo) owner.photo = source.photo;
      },
      getImageData(x, y, w, h) {
        if (owner.photo?.failRead) throw new Error('合成画布读取失败');
        return { data: paper(w, h, owner.photo?.shape || 'horizontal') };
      },
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }),
      createLinearGradient: () => ({ addColorStop() {} }),
    }, {
      get: (target, key) => key in target ? target[key] : () => {},
    });
    return this.ctx;
  }
}

function fixture(t) {
  // No real localStorage, filesystem, fonts, camera, or network I/O.
  const docBefore = globalThis.document;
  const bitmapBefore = globalThis.createImageBitmap;
  const fontBefore = globalThis.FontFace;
  const nodes = new Map();
  const el = (id) => {
    if (!nodes.has(id)) nodes.set(id, new LocalElement());
    return nodes.get(id);
  };
  const packs = new Map(['doc', 'latin', 'zh100', 'signature'].map((id) => [id, new LocalElement({ pack: id })]));
  const channels = new Map(['scan', 'pad'].map((id) => [id, new LocalElement({ studioChannel: id })]));
  const font = deferred();
  globalThis.document = {
    getElementById: el,
    createElement: () => new LocalElement(),
    fonts: { add() {} },
    querySelectorAll: (selector) => selector === '[data-pack]' ? [...packs.values()] : [...channels.values()],
  };
  globalThis.FontFace = class { load() { return font.promise; } };
  globalThis.createImageBitmap = (file) => file.decode.promise;
  t.after(() => {
    globalThis.document = docBefore;
    globalThis.createImageBitmap = bitmapBefore;
    globalThis.FontFace = fontBefore;
  });

  let text = '甲乙丙丁';
  const existing = { contours: [[[1, 1], [1, 9], [9, 9]]], advanceWidth: 600, source: 'pad' };
  const store = {
    glyphs: new Map([['稿', existing]]),
    customChars: [],
    normalizeSize: true,
    profileName: '测试字体',
    saves: 0,
    getCollectedSet() { return new Set(this.glyphs.keys()); },
    getStats() { return { total: this.glyphs.size, zh: this.glyphs.size, latin: 0 }; },
    hasAnyGlyphs() { return this.glyphs.size > 0; },
    setGlyph(ch, data) { this.glyphs.set(ch, data); },
    saveLocal() { this.saves++; },
    async registerDocumentPreviewFont() {},
    compileEphemeralTtf(glyphMap, familyName) { return compileTtfBuffer(opentype, { glyphMap, familyName }); },
  };
  const toasts = [];
  const downloads = [];
  const controller = new FontStudioController({
    store,
    getDocText: () => text,
    getLang: () => 'zh',
    showToast: (msg) => toasts.push(msg),
    onFontApplied() {},
    onSwitchToPreview() {},
    triggerDownload: (blob, name) => downloads.push({ blob, name }),
  });
  let last;
  for (const method of ['loadScanImageFile', 'loadSimulatedDemoPhoto', 'commitScannedGlyphs']) {
    const run = controller[method].bind(controller);
    controller[method] = (...args) => (last = run(...args));
  }
  const open = (channel) => channels.get(channel).emit('click');
  open('scan');

  return {
    controller, store, toasts, downloads, el, font, open,
    pack(id) { packs.get(id).emit('click'); },
    text(value) { text = value; controller.refresh(); },
    next() { el('btnScanNextPage').emit('click'); },
    prev() { el('btnScanPrevPage').emit('click'); },
    select(name, shape = 'horizontal', errorBoundary = '') {
      const decode = deferred();
      const file = { name, decode };
      const bmp = {
        fixtureBitmap: true, name, shape, width: 350, height: 495,
        closes: 0, draws: 0,
        failDraw: errorBoundary === 'draw', failRead: errorBoundary === 'read',
        close() { this.closes++; },
      };
      const node = el('scanFileInput');
      node.files = [file];
      node.value = name;
      node.emit('change');
      assert.equal(node.value, '', 'the file picker clears its input so the same file can be selected again');
      const finished = last;
      return {
        bmp,
        async accept() { decode.resolve(bmp); await finished; },
        async fail() { decode.reject(new Error('合成照片解码失败')); await finished; },
      };
    },
    demo() { el('btnLoadDemoScan').emit('click'); return last; },
    commit() { el('btnScanCommitAll').emit('click'); return last; },
    export() { el('btnScanExportPageTtf').emit('click'); },
    photo() { return controller.scanSourceImg?.canvas?.photo?.name ?? null; },
    shape() {
      const item = controller.scanExtracted[0];
      if (!item) return null;
      let l = item.width, r = 0, b = 0, u = item.height;
      for (let i = 0; i < item.mask.length; i++) {
        if (!item.mask[i]) continue;
        const x = i % item.width, y = Math.floor(i / item.width);
        l = Math.min(l, x); r = Math.max(r, x); u = Math.min(u, y); b = Math.max(b, y);
      }
      return (r - l) > (b - u) ? 'horizontal' : 'vertical';
    },
    glyph() { return controller.scanExtracted[0]?.ch; },
  };
}

test('late page-one photo is cached for page one; the unopened page cannot be merged', async (t) => {
  const q = fixture(t);
  q.pack('latin');
  const a = q.select('page-one', 'vertical');
  q.next();
  await a.accept();
  assert.equal(a.bmp.closes, 1);
  assert.equal(q.photo(), null);
  assert.equal(q.el('btnScanCommitAll').disabled, true);
  await q.commit();
  assert.deepEqual([...q.store.glyphs.keys()], ['稿']);
  q.prev();
  assert.equal(q.photo(), 'page-one');
  assert.equal(q.controller.scanDetectedCount, 4);
  assert.equal(q.shape(), 'vertical');
  assert.equal(q.glyph(), LATIN_PACK[0]);
});

test('page B can finish before page A without replacing B or merging A under B’s label', async (t) => {
  const q = fixture(t);
  q.pack('latin');
  const a = q.select('page-one', 'vertical');
  q.next();
  const b = q.select('page-two', 'horizontal');
  await b.accept();
  assert.equal(q.photo(), 'page-two');
  assert.equal(q.glyph(), LATIN_PACK[CELLS_PER_PAGE]);
  assert.equal(q.shape(), 'horizontal');
  const n = q.toasts.length;
  const glyph = q.controller.scanExtracted[0];
  const expected = vectorizeGlyphMask(glyph.mask, glyph.width, glyph.height, glyph.ch, true);
  assert.ok(expected.contours.length);
  await a.accept();
  assert.equal(q.photo(), 'page-two');
  assert.equal(q.toasts.length, n);
  await q.commit();
  assert.deepEqual(q.store.glyphs.get(glyph.ch)?.contours, expected.contours);
  assert.deepEqual([...q.store.glyphs.keys()].sort(), ['稿', glyph.ch].sort());
  q.prev();
  assert.equal(q.photo(), 'page-one');
  assert.equal(q.shape(), 'vertical');
});

test('switching templates keeps both original page-zero photos separate', async (t) => {
  const q = fixture(t);
  q.pack('latin');
  const latin = q.select('latin-only', 'vertical');
  q.pack('zh100');
  const chinese = q.select('chinese-only');
  await chinese.accept();
  await latin.accept();
  assert.equal(q.photo(), 'chinese-only');
  assert.equal(q.glyph(), ZH_TOP100_PACK[0]);
  q.pack('latin');
  assert.equal(q.photo(), 'latin-only');
  assert.equal(q.glyph(), LATIN_PACK[0]);
});

test('same template and page with changed character table does not adopt the old scan', async (t) => {
  const q = fixture(t);
  q.text('甲甲乙');
  const old = q.select('old-signature', 'vertical');
  q.text('丁丁戊');
  const fresh = q.select('new-signature');
  await old.accept();
  assert.equal(q.photo(), null);
  assert.equal(q.el('btnScanCommitAll').disabled, true);
  await fresh.accept();
  assert.equal(q.photo(), 'new-signature');
  assert.equal(q.glyph(), '丁');
  q.text('甲甲乙');
  assert.equal(q.photo(), 'old-signature');
  assert.equal(q.glyph(), '甲');
});

test('same-page rapid reselection ignores the late previous bitmap and closes both', async (t) => {
  const q = fixture(t);
  const first = q.select('old', 'vertical');
  const newest = q.select('new');
  await newest.accept();
  const n = q.toasts.length;
  await first.accept();
  assert.equal(q.photo(), 'new');
  assert.equal(q.shape(), 'horizontal');
  assert.equal(q.toasts.length, n);
  assert.equal(first.bmp.draws, 0);
  assert.equal(first.bmp.closes, 1);
  assert.equal(newest.bmp.closes, 1);
});

test('latest reject keeps the last good scan, gates both output actions until settled', async (t) => {
  const q = fixture(t);
  const stable = q.select('existing');
  await stable.accept();
  const older = q.select('old pending', 'vertical');
  const newest = q.select('new pending');
  assert.equal(q.photo(), 'existing');
  assert.equal(q.el('btnScanCommitAll').disabled, true);
  assert.equal(q.el('btnScanExportPageTtf').disabled, true);
  await q.commit();
  q.export();
  assert.equal(q.store.saves, 0);
  assert.equal(q.downloads.length, 0);
  await newest.fail();
  assert.equal(q.photo(), 'existing');
  assert.equal(q.el('btnScanCommitAll').disabled, false);
  assert.equal(q.el('btnScanExportPageTtf').disabled, false);
  assert.match(q.toasts.at(-1), /合成照片解码失败/);
  const n = q.toasts.length;
  await older.accept();
  assert.equal(q.photo(), 'existing');
  assert.equal(older.bmp.closes, 1);
  assert.equal(newest.bmp.closes, 0, 'rejected decoding produced no bitmap');
  assert.equal(q.toasts.length, n);
});

test('late decoding failures from a superseded request or a different active page do not show errors', async (t) => {
  const q = fixture(t);
  q.pack('latin');
  const stale = q.select('first');
  const newer = q.select('second');
  await newer.accept();
  const n = q.toasts.length;
  await stale.fail();
  assert.equal(q.toasts.length, n);
  const other = q.select('first-page');
  q.next();
  await other.fail();
  assert.equal(q.toasts.length, n);
  assert.equal(q.photo(), null);
  assert.equal(q.el('btnScanCommitAll').disabled, true);
});

test('bitmap is released on both canvas draw and pixel-read errors; the previous scan is kept', async (t) => {
  const q = fixture(t);
  await q.select('existing').accept();
  for (const step of ['draw', 'read']) {
    const broken = q.select('broken-' + step, 'vertical', step);
    await broken.accept();
    assert.equal(broken.bmp.closes, 1);
    assert.equal(q.photo(), 'existing');
    assert.equal(q.el('btnScanCommitAll').disabled, false);
    assert.match(q.toasts.at(-1), /合成画布(绘制|读取)失败/);
  }
});

test('a delayed demo cannot replace a newer same-page upload', async (t) => {
  const q = fixture(t);
  const demo = q.demo();
  const uploaded = q.select('my-upload', 'vertical');
  await uploaded.accept();
  const n = q.toasts.length;
  q.font.resolve();
  await demo;
  assert.equal(q.photo(), 'my-upload');
  assert.equal(q.toasts.length, n);
});

test('switching to handwriting pad while decoding keeps the upload for return to scan', async (t) => {
  const q = fixture(t);
  await q.select('old', 'vertical').accept();
  const newer = q.select('new');
  q.open('pad');
  const n = q.toasts.length;
  await newer.accept();
  assert.equal(q.photo(), 'old');
  assert.equal(q.toasts.length, n);
  q.open('scan');
  assert.equal(q.photo(), 'new');
  assert.equal(q.shape(), 'horizontal');
});

test('normal switching still restores cached photo and real page TTF export is read-only', async (t) => {
  const q = fixture(t);
  q.pack('latin');
  await q.select('control', 'vertical').accept();
  const glyph = q.controller.scanExtracted[0];
  const fakeExisting = { contours: [[[0, 0], [0, 80], [60, 0]]], advanceWidth: 600, source: 'pad' };
  q.store.glyphs.set(glyph.ch, fakeExisting);
  q.export();
  const f = q.downloads[0];
  assert.equal(f.name, 'handwrite-latin-page1.ttf');
  assert.equal(f.blob.type, 'font/ttf');
  assert.ok(parseTtfCmap(new Uint8Array(await f.blob.arrayBuffer())).has(glyph.ch.codePointAt(0)));
  assert.equal(q.store.glyphs.get(glyph.ch), fakeExisting);
  assert.equal(q.store.saves, 0);
  q.next();
  assert.equal(q.photo(), null);
  assert.equal(q.el('btnScanCommitAll').disabled, true);
  q.prev();
  assert.equal(q.photo(), 'control');
  assert.equal(q.shape(), 'vertical');
});
