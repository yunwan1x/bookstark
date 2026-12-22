'use strict';
require('./repo-root.cjs');
const fs = require('node:fs');
const vm = require('node:vm');
const { createHash, webcrypto } = require('node:crypto');
const assert = require('node:assert/strict');
const test = require('node:test');

const dav = fs.readFileSync(process.env.WEBDAV_SCRIPT || 'static/js/webdav.js', 'utf8');
const modal = fs.readFileSync(process.env.CODE_EDITOR_MODAL_SCRIPT || 'static/js/code-editor-modal.js', 'utf8');
const engine = fs.readFileSync('static/js/codemirror-html.min.js', 'utf8');
const sha = raw => createHash('sha256').update(raw).digest('hex');
const tick = () => new Promise(setImmediate);
async function until(predicate, description) {
  for (let i = 0; i < 100; i++) {
    if (predicate()) return;
    await new Promise(resolve => setTimeout(resolve, 5));
  }
  assert.fail(description);
}

function fixture(files, opts = {}) {
  const nodes = new Map(), put = [], reads = [], digestCalls = [];
  const records = Object.entries(files).map(([name, raw]) => {
    const bytes = Buffer.isBuffer(raw) ? raw : Buffer.from(raw);
    return [name, { bytes, etag: opts.etag ? opts.etag(sha(bytes)) : sha(bytes) }];
  });
  const values = new Map(records);
  let currentView;
  function el(tag = 'div') {
    const listeners = new Map(), attrs = new Map(), classes = new Set(), inside = new Map();
    let html = '', value = '';
    const e = {
      tag, children: [], style: {}, hidden: false, id: '', dataset: {}, textContent: '', isConnected: true,
      classList: { add: v => classes.add(v), remove: v => classes.delete(v), toggle: (v, on) => on ? classes.add(v) : classes.delete(v) },
      setAttribute: (k, v) => attrs.set(k, v), getAttribute: k => attrs.get(k), focus() {},
      addEventListener(name, cb) { listeners.set(name, [...(listeners.get(name) || []), cb]); },
      fire(name, o = {}) { for (const fn of listeners.get(name) || []) fn.call(e, { target: e, preventDefault() {}, ...o }); },
      appendChild(item) { if (item.id) nodes.set('#' + item.id, item); item.parentNode = e; e.children.push(item); return item; },
      querySelector(k) { if (!inside.has(k)) inside.set(k, el(k === 'textarea' ? k : 'div')); return inside.get(k); },
      querySelectorAll() { return [e.querySelector('[data-code-editor-save]')]; },
      remove() { if (e.parentNode) e.parentNode.children = e.parentNode.children.filter(item => item !== e); e.parentNode = null; },
      get value() { return value; },
      set value(v) { value = tag === 'textarea' ? String(v).replace(/\r\n?/g, '\n') : v; },
      get innerHTML() { return html; },
      set innerHTML(v) {
        html = v;
        for (const m of v.matchAll(/id="([^"]+)"/g)) if (!nodes.has('#' + m[1])) nodes.set('#' + m[1], el());
      },
    };
    return e;
  }
  const q = k => { if (!nodes.has(k)) nodes.set(k, el()); return nodes.get(k); };
  const body = el('body');
  const ok = data => Promise.resolve({ ok: true, status: 200, json: async () => ({ code: 0, data }) });
  const ctx = vm.createContext({
    document: {
      documentElement: el('html'), activeElement: el('a'), body, head: el('head'), querySelector: q,
      getElementById: id => nodes.get('#' + id) || null, currentScript: { dataset: { codemirrorSrc: '/fake-editor' } },
      createElement: el, addEventListener() {},
    },
    navigator: { platform: 'Linux', userAgent: 'Fixture' }, location: { search: '' }, AbortController, URLSearchParams,
    addEventListener() {}, matchMedia: () => ({ matches: false }), requestAnimationFrame() {},
    setTimeout(fn, ms) { if (ms === 0) setImmediate(fn); return 1; }, clearTimeout() {},
    fetch() { throw Error('No actual networking'); },
    csrfFetch(url, init = {}) {
      const u = new URL(url, 'https://fixture.invalid');
      const method = init.method || 'GET';
      if (u.pathname === '/api/webdav/profile') {
        reads.push('profile'); return ok({ endpoint: '/fixture', usage: {} });
      }
      if (u.pathname === '/api/webdav/files') {
        reads.push('list'); return ok([...values].map(([name, f]) => ({ name, type: 'file', mime_type: 'text/plain', size: f.bytes.length })));
      }
      assert.equal(u.pathname, '/api/webdav/files/content');
      if (method === 'GET') {
        const name = u.searchParams.get('path'), f = values.get(name);
        assert.ok(f); reads.push(name);
        return ok({ path: name, content: f.bytes.toString('utf8'), etag: f.etag });
      }
      assert.equal(method, 'PUT');
      const payload = JSON.parse(init.body);
      assert.ok(values.has(payload.path));
      assert.equal(payload.content_type, 'text/plain');
      put.push(payload);
      const bytes = Buffer.from(payload.content);
      values.set(payload.path, { bytes, etag: sha(bytes) });
      return ok({});
    },
    TextEncoder,
    crypto: opts.noCrypto ? undefined : { subtle: {
      digest(algorithm, bytes) {
        digestCalls.push({ algorithm, bytes: Buffer.from(bytes) });
        assert.equal(algorithm, 'SHA-256');
        return (opts.digest || webcrypto.subtle.digest.bind(webcrypto.subtle))(algorithm, bytes);
      },
    } },
  });
  ctx.window = ctx;
  vm.runInContext(engine, ctx, { filename: 'repository-codemirror-html.min.js' });
  const original = ctx.CMHtml;
  assert.ok(original.EditorState.lineSeparator && original.EditorView.clipboardInputFilter);
  class View {
    constructor({ state }) { this.state = state; currentView = this; }
    focus() {} destroy() {}
  }
  View.theme = original.EditorView.theme;
  View.lineWrapping = original.EditorView.lineWrapping;
  View.clipboardInputFilter = original.EditorView.clipboardInputFilter;
  ctx.CMHtml = { ...original, EditorView: View };
  vm.runInContext(modal, ctx, { filename: 'code-editor-modal.js' });
  vm.runInContext(dav, ctx, { filename: 'webdav.js' });
  const api = ctx.BookStarkCodeEditorModal;
  const toast = () => q('#davToast').textContent;
  async function open(name) {
    await tick();
    const row = el('article'), trigger = row.querySelector('.dav-row-menu').querySelector('[data-menu]');
    row.querySelector('[data-open]').textContent = name;
    q('#davFileList').fire('click', { target: { closest: s => s === '.dav-file-row' ? row : s === '[data-menu]' ? trigger : null } });
    await tick();
    const menu = body.children.find(x => x.className === 'dav-menu');
    assert.ok(menu && menu.innerHTML.includes('data-action="edit"'));
    menu.fire('click', { target: { closest: s => s === '[data-action]' ? { dataset: { action: 'edit' } } : null } });
    await tick();
    assert.ok(api.isOpen());
    assert.ok(currentView);
  }
  const save = () => q('#sharedCodeEditorModal').fire('click', { target: { closest: s => s === '[data-code-editor-save]' ? {} : null } });
  const edit = (from, to, insert) => { currentView.state = currentView.state.update({ changes: { from, to, insert } }).state; };
  const append = s => edit(currentView.state.doc.length, currentView.state.doc.length, s);
  const serialized = () => api.getValue();
  const state = () => currentView.state;
  return { ctx, api, put, reads, values, digestCalls, open, save, edit, append, serialized, state, toast, el };
}

test('untouched CRLF and edits reversed to the original do not issue a PUT or refresh', async () => {
  const raw = '\uFEFF甲行\r\n\r\n末行\r\n';
  const f = fixture({ 'a.txt': raw });
  await f.open('a.txt');
  assert.equal(f.state().lineBreak, '\r\n'); assert.equal(f.serialized(), raw);
  const count = f.reads.length;
  f.append('x'); f.edit(f.state().doc.length-1, f.state().doc.length, '');
  f.save(); await until(() => !f.api.isOpen(), 'no-op close');
  assert.deepEqual(f.put, []);
  assert.equal(f.reads.length, count); assert.equal(f.toast(), '文件未修改');
  assert.equal(f.values.get('a.txt').bytes.toString(), raw);
});

test('edited CRLF preserves BOM, blank lines and lack of final newline, including pasted LF', async () => {
  const start = '\uFEFFa\r\n\r\n最后';
  const f = fixture({ 'b.txt': start });
  await f.open('b.txt');
  const s = f.state(), filters = s.facet(f.ctx.CMHtml.EditorView.clipboardInputFilter);
  assert.equal(filters.length, 1);
  const x = filters.reduce((text, fn) => fn(text, s), 'B\nC');
  assert.equal(x, 'B\r\nC');
  f.edit(1, 2, x);
  const want = '\uFEFFB\r\nC\r\n\r\n最后';
  assert.equal(f.state().doc.lines, 4);
  assert.equal(f.serialized(), want);
  f.save(); await until(() => !f.api.isOpen(), 'saved CRLF');
  assert.deepEqual(f.put, [{ path: 'b.txt', content: want, content_type: 'text/plain' }]);
  assert.equal(f.toast(), '文件已保存');
  await f.open('b.txt'); assert.equal(f.serialized(), want);
  f.api.close();
});

test('LF and plain one-line documents retain ordinary editing and explicit trailing-newline removal', async () => {
  const f = fixture({ 'base.txt': 'line1\nline2\n', 'single.txt': 'one' });
  await f.open('base.txt');
  f.edit(0, 5, 'first');
  f.save(); await until(() => !f.api.isOpen(), 'saved LF');
  assert.equal(f.put[0].content, 'first\nline2\n');
  await f.open('base.txt');
  f.edit(f.state().doc.length - 1, f.state().doc.length, '');
  f.save(); await until(() => !f.api.isOpen(), 'saved deliberate removal');
  assert.equal(f.put[1].content, 'first\nline2');
  await f.open('single.txt');
  f.append('\nmore');
  f.save(); await until(() => !f.api.isOpen(), 'saved first newline');
  assert.equal(f.put[2].content, 'one\nmore');
});

test('unchanged or edited mixed terminators do not overwrite raw bytes; only edited documents warn', async () => {
  const raw = 'a\r\nb\nc\r';
  const f = fixture({ 'mixed.txt': raw });
  await f.open('mixed.txt'); f.save();
  await until(() => !f.api.isOpen(), 'unchanged mixed file can close');
  assert.deepEqual(f.put, []);
  assert.equal(f.toast(), '文件未修改');
  await f.open('mixed.txt'); f.edit(0, 1, 'A'); f.save();
  await until(() => f.toast().includes('混用'), 'explicit mixed-format warning');
  assert.ok(f.api.isOpen()); assert.deepEqual(f.put, []);
  assert.equal(f.values.get('mixed.txt').bytes.toString(), raw);
  f.edit(0, 1, 'a'); f.save();
  await until(() => !f.api.isOpen(), 'reverted mixed text can close');
  assert.deepEqual(f.put, []);
});

test('actual UTF-8 U+FFFD and NUL are editable after the same content GET verifies original bytes', async () => {
  const raw = 'α\uFFFD\u0000\r\nab\r\n';
  const f = fixture({ 'literal.txt': raw }, { etag: h => h.toUpperCase() });
  await f.open('literal.txt'); f.save();
  await until(() => !f.api.isOpen(), 'unchanged original allowed');
  assert.deepEqual(f.digestCalls, []); assert.deepEqual(f.put, []);
  await f.open('literal.txt');
  f.edit(0, 1, 'β'); f.save();
  await until(() => !f.api.isOpen(), 'valid literal replacement character allowed');
  assert.deepEqual(f.digestCalls, [{ algorithm: 'SHA-256', bytes: Buffer.from(raw) }]);
  assert.equal(f.put[0].content, 'β\uFFFD\u0000\r\nab\r\n');
});

test('lossy JSON representation and unverifiable original SHA never cause a blind PUT', async () => {
  const invalid = Buffer.from([0x61, 0xff, 0x0d, 0x0a, 0x62]);
  const f = fixture({ 'not-utf8.txt': invalid });
  await f.open('not-utf8.txt'); f.save();
  await until(() => !f.api.isOpen(), 'unchanged non-UTF8 closes safely');
  assert.deepEqual(f.put, []);
  await f.open('not-utf8.txt'); f.append('!'); f.save();
  await until(() => f.toast().includes('无法确认'), 'different original SHA warns');
  assert.ok(f.api.isOpen()); assert.deepEqual(f.put, []);
  assert.deepEqual(f.values.get('not-utf8.txt').bytes, invalid);
  const noETag = fixture({ 'suspect.txt': 'a\uFFFD\n', 'normal.txt': 'n\n' }, { etag: () => undefined, noCrypto: true });
  await noETag.open('suspect.txt'); noETag.append('changed'); noETag.save();
  await until(() => noETag.toast().includes('无法确认'), 'unavailable original SHA warns');
  assert.ok(noETag.api.isOpen()); assert.deepEqual(noETag.put, []);
  await noETag.open('normal.txt'); noETag.append('m'); noETag.save();
  await until(() => !noETag.api.isOpen(), 'ordinary older response does not need SHA verification');
  assert.equal(noETag.put[0].content, 'n\nm');
});

test('late checksum completion after switching to a different editor is ignored', async () => {
  let respond;
  const f = fixture({ 'first.txt': 'a\uFFFD\r\nb', 'other.txt': 'second\n' }, {
    digest: (a, b) => new Promise(resolve => { respond = () => resolve(webcrypto.subtle.digest(a, b)); }),
  });
  await f.open('first.txt'); f.append('changed'); f.save();
  await until(() => typeof respond === 'function', 'checksum in progress');
  await f.open('other.txt');
  respond(); await tick(); await new Promise(resolve => setTimeout(resolve, 30));
  assert.deepEqual(f.put, []); assert.ok(f.api.isOpen()); assert.equal(f.serialized(), 'second\n');
  f.edit(0, 6, 'SECOND'); f.save();
  await until(() => !f.api.isOpen(), 'current editor can save');
  assert.deepEqual(f.put, [{ path: 'other.txt', content: 'SECOND\n', content_type: 'text/plain' }]);
});

test('unopted shared CodeMirror callers keep default serialization and in-flight save locking', async () => {
  const f = fixture({});
  let finish;
  const captured = [];
  f.api.open({ content: 'a\r\nb', onSave(v) {
    captured.push(v);
    return new Promise(resolve => { finish = resolve; });
  } });
  assert.equal(f.state().lineBreak, '\n'); assert.equal(f.serialized(), 'a\nb');
  f.save(); f.append('x'); f.save();
  assert.deepEqual(captured, ['a\nb']);
  finish(); await tick();
  assert.ok(f.api.isOpen()); assert.equal(f.serialized(), 'a\nbx');
  f.save(); assert.deepEqual(captured, ['a\nb', 'a\nbx']); finish(); await tick();
  f.api.close();
});

test('the shared textarea fallback only opts in when a separator is explicitly provided', () => {
  const f = fixture({});
  f.ctx.CMHtml = undefined;
  f.api.open({ loading: true }); f.api.setContent('c\r\nd\r\n', 'test.txt', '\r\n');
  assert.equal(f.serialized(), 'c\r\nd\r\n');
  f.api.close();
  f.api.open({ content: 'c\r\nd\r\n' }); assert.equal(f.serialized(), 'c\nd\n');
  f.api.close();
});

function heldChecks() {
  const pending = [];
  return {
    pending,
    digest(algorithm, data) {
      return new Promise((resolve, reject) => {
        pending.push({
          async accept() { resolve(await webcrypto.subtle.digest(algorithm, data)); },
          reject() { reject(new Error('synthetic checksum failure')); },
        });
      });
    },
  };
}

test('a change while original bytes are being verified never sends a stale PUT or closes over newer text', async () => {
  const held = heldChecks(), raw = 'B\uFFFD\r\n\r\nend';
  const f = fixture({ '待保存.txt': raw }, { digest: held.digest });
  await f.open('待保存.txt');
  f.edit(0, 1, 'First'); f.save();
  assert.equal(held.pending.length, 1);
  assert.ok(!f.state().facet(f.ctx.CMHtml.EditorState.readOnly), 'the editor remains usable during verification');
  f.edit(0, 0, 'Second·'); f.save(); f.save();
  assert.equal(held.pending.length, 1, 'repeat clicks cannot stack attempts while checking');
  const next = 'Second·First\uFFFD\r\n\r\nend';
  assert.equal(f.serialized(), next);
  assert.deepEqual(f.put, []);
  await held.pending[0].accept();
  await until(() => f.toast().includes('请重新保存'), 'the stale request should be cancelled with retry guidance');
  assert.ok(f.api.isOpen()); assert.equal(f.serialized(), next);
  assert.equal(f.values.get('待保存.txt').bytes.toString(), raw);
  assert.deepEqual(f.put, []);
  assert.equal(f.reads.filter(x => x === '待保存.txt').length, 1, 'do not reload over the newer draft');
  await tick();

  f.save(); f.save();
  assert.equal(held.pending.length, 2);
  assert.deepEqual(f.put, []);
  await held.pending[1].accept();
  await until(() => !f.api.isOpen(), 'an explicit save of the newest snapshot succeeds');
  assert.deepEqual(f.put, [{ path: '待保存.txt', content: next, content_type: 'text/plain' }]);
  assert.equal(f.values.get('待保存.txt').bytes.toString(), next);
  assert.equal(f.toast(), '文件已保存');
});

test('editing and restoring the exact requested snapshot still permits a single verified save', async () => {
  const held = heldChecks();
  const f = fixture({ 'keep.txt': '\uFFFD\r\nx' }, { digest: held.digest });
  await f.open('keep.txt');
  f.edit(0, 0, 'save·'); f.save();
  const snapshot = f.serialized();
  f.append('transient');
  f.edit(f.state().doc.length - 9, f.state().doc.length, '');
  assert.equal(f.serialized(), snapshot);
  f.save(); assert.equal(held.pending.length, 1);
  await held.pending[0].accept();
  await until(() => !f.api.isOpen(), 'the current buffer exactly matches the requested snapshot');
  assert.deepEqual(f.put, [{ path: 'keep.txt', content: 'save·\uFFFD\r\nx', content_type: 'text/plain' }]);
});

test('closing while a checksum is held yields no write, success notice or editor reopen', async () => {
  const held = heldChecks(), initial = 'before\uFFFD\r\nfile';
  const f = fixture({ 'close.txt': initial }, { digest: held.digest });
  await f.open('close.txt'); f.append(' changed'); f.save();
  assert.equal(held.pending.length, 1);
  f.api.close(); const beforeToast = f.toast();
  await held.pending[0].accept(); await tick();
  assert.ok(!f.api.isOpen());
  assert.deepEqual(f.put, []);
  assert.equal(f.values.get('close.txt').bytes.toString(), initial);
  assert.equal(f.toast(), beforeToast);
});

test('a stale check resolving after close and reopen of the same path does not write or unlock the newer attempt', async () => {
  const held = heldChecks();
  const f = fixture({ 'same.txt': 'initial\uFFFD\r\nbase' }, { digest: held.digest });
  await f.open('same.txt'); f.append(' first'); f.save();
  f.api.close();
  await f.open('same.txt'); f.append(' second'); f.save();
  assert.equal(held.pending.length, 2);
  const snapshot = f.serialized();
  await held.pending[0].accept(); await tick();
  assert.deepEqual(f.put, []); assert.ok(f.api.isOpen()); assert.equal(f.serialized(), snapshot);
  f.save(); assert.equal(held.pending.length, 2);
  await held.pending[1].accept();
  await until(() => !f.api.isOpen(), 'only the newly opened document can save');
  assert.deepEqual(f.put, [{ path: 'same.txt', content: snapshot, content_type: 'text/plain' }]);
});

test('late failed verification does not affect the new file, and later edits survive a valid current editor save retry', async () => {
  const held = heldChecks();
  const f = fixture({ 'stale.txt': 'old\uFFFD\r\nfile', 'next.txt': 'new\uFFFD\r\nfile' }, { digest: held.digest });
  await f.open('stale.txt'); f.append(' first'); f.save();
  await f.open('next.txt'); f.append(' second'); f.save();
  assert.equal(held.pending.length, 2);
  const snapshot = f.serialized();
  const notice = f.toast();
  held.pending[0].reject(); await tick();
  assert.ok(f.api.isOpen()); assert.equal(f.serialized(), snapshot); assert.equal(f.toast(), notice);
  assert.deepEqual(f.put, []);
  f.append(' third');
  await held.pending[1].accept();
  await until(() => f.toast().includes('请重新保存'), 'only the live editor sees the stale-text warning');
  assert.ok(f.api.isOpen()); assert.deepEqual(f.put, []);
  await tick();
  f.save();
  assert.equal(held.pending.length, 3);
  await held.pending[2].accept();
  await until(() => !f.api.isOpen(), 'explicit retry saves the active file');
  assert.deepEqual(f.put, [{ path: 'next.txt', content: snapshot + ' third', content_type: 'text/plain' }]);
});
