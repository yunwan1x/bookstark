'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(process.env.BOOKSTARK_EDITOR_COMMON ||
  path.resolve(__dirname, '../../static/js/editor-common.js'), 'utf8');
const A = '# Synthetic A\n\nThe last confirmed text.\n';
const B = '# Synthetic B\n\nA temporary sentence.\n';
const C = '# Synthetic C\n\nThe latest different edit.\n';
const key = 'bookstark:editor:v2:fixture:doc:17';
const flush = () => new Promise(resolve => setImmediate(resolve));

function browser({stock = new Map(), remote = {text: A}, initial = remote.text, storageKey = key} = {}) {
  let text = initial;
  let guard;
  let timerId = 0;
  let shutdown = false;
  const timers = new Map();
  const windowEvents = new Map();
  const docEvents = new Map();
  const jobs = [];
  const manualCalls = [];
  const statuses = [];
  const statusNode = {textContent: ''};
  const window = {
    addEventListener: (key, handler) => windowEvents.set(key, handler),
    BookStarkNativeGuards: {add: handler => { guard = handler; }}
  };
  const context = vm.createContext({
    window, BookStarkNativeGuards: window.BookStarkNativeGuards,
    BookStarkErrors: {message: (error, fallback) => error.message || fallback},
    document: {
      getElementById: id => id === 'save-status' ? statusNode : null,
      addEventListener: (key, handler) => docEvents.set(key, handler),
    },
    localStorage: {
      getItem: id => stock.get(id) ?? null,
      setItem: (id, value) => stock.set(id, value),
      removeItem: id => stock.delete(id),
    },
    setTimeout: callback => { timers.set(++timerId, callback); return timerId; },
    clearTimeout: id => timers.delete(id),
  });
  const editor = vm.runInContext(source + '\n;BookStarkEditor;', context);
  const manager = editor.setupAutoSave({
    draftKey: storageKey,
    getContent() {
      assert.equal(shutdown, false, 'a destroyed manager must not read a different document');
      return text;
    },
    onStatusChange(status, error) {
      assert.equal(shutdown, false, 'a destroyed manager must not update another document’s UI');
      statuses.push(status);
      editor.updateSaveStatus(status, error);
    },
    saveFn(content) {
      assert.equal(shutdown, false, 'a destroyed manager must not start another write');
      assert.ok(jobs.every(job => job.finished), 'save requests must be serialized');
      return new Promise((resolve, reject) => {
        const job = {
          content, finished: false,
          commit() { remote.text = content; },
          acknowledge() { job.finished = true; resolve({id: jobs.indexOf(job)}); },
          reject(error) { job.finished = true; reject(error); },
        };
        jobs.push(job);
      });
    },
  });
  manager.setLastSaved(initial);
  editor.setupKeyboardShortcuts(() => {
    const promise = manager.manualSave();
    manualCalls.push(promise);
    // A production click attaches an error handler. Keep individual assertions below.
    promise.catch(() => {});
  });
  editor.setupUnloadWarning(() => ['unsaved', 'saving'].includes(manager.getSaveStatus()), manager.manualSave);
  return {
    manager, stock, remote, jobs, statuses, timers,
    change(next, input = true) { text = next; if (input) manager.onContentChange(); },
    save() {
      let prevented = false;
      docEvents.get('keydown')({ctrlKey: true, key: 's', preventDefault() { prevented = true; }});
      assert.ok(prevented);
      return manualCalls.at(-1);
    },
    assertLabel(word) { assert.ok(statusNode.textContent.includes(word), statusNode.textContent); },
    draft() { return stock.get(storageKey); },
    beforeUnload() {
      let prevented = false;
      const event = {preventDefault() { prevented = true; }};
      windowEvents.get('beforeunload')(event);
      return prevented;
    },
    close: () => guard(),
    fireTimer() {
      assert.equal(timers.size, 1);
      const [[id, callback]] = timers;
      timers.delete(id);
      callback();
    },
    destroy() { manager.destroy(); shutdown = true; },
  };
}

test('Undo to the confirmed A during a slow B save keeps A until its second acknowledgement', async () => {
  const f = browser();
  f.change(B);
  const firstSave = f.save();
  await flush();
  assert.equal(f.jobs.length, 1);
  f.jobs[0].commit(); // The server applied B, but its response is still outstanding.
  f.change(A);
  const undoSave = f.save();
  let completed = false;
  undoSave.then(() => { completed = true; });
  await flush();
  assert.equal(completed, false);
  assert.equal(f.jobs.length, 1);
  f.assertLabel('未保存');
  assert.equal(f.beforeUnload(), true);
  assert.equal(f.draft(), A);
  const reopen = browser({stock: f.stock, remote: f.remote});
  const recovery = await reopen.manager.loadDraft(B);
  assert.equal(recovery.hasDraft, true);
  assert.equal(recovery.content, B, 'recovery does not automatically apply the draft');
  assert.equal(recovery.draftContent, A);
  f.jobs[0].acknowledge();
  await firstSave;
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.assertLabel('保存中');
  assert.equal(f.draft(), A);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await undoSave;
  assert.equal(f.remote.text, A);
  f.assertLabel('已保存');
  assert.equal(f.beforeUnload(), false);
  assert.equal(f.draft(), undefined);
});

test('a later C supersedes a queued undo and duplicate manual saves cannot reorder content', async () => {
  const f = browser();
  f.change(B);
  const b = f.save();
  await flush();
  f.change(A);
  const undo = f.save();
  f.change(C);
  const c = f.save();
  await flush();
  assert.equal(f.draft(), C);
  assert.deepEqual(f.jobs.map(job => job.content), [B]);
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await b;
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, C]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await Promise.all([undo, c]);
  assert.equal(f.remote.text, C);
  assert.equal(f.draft(), undefined);
  f.assertLabel('已保存');
});

test('automatic save alone queues the reverted A after the older acknowledgement', async () => {
  const f = browser();
  f.change(B);
  f.fireTimer();
  await flush();
  f.jobs[0].commit();
  f.change(A);
  await flush();
  assert.equal(f.draft(), A);
  f.assertLabel('未保存');
  f.jobs[0].acknowledge();
  await flush();
  f.fireTimer();
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await flush();
  f.assertLabel('已保存');
  assert.equal(f.remote.text, A);
});

test('if the old request failed ambiguously after writing B, automatic retry still sends A', async () => {
  const f = browser();
  f.change(B);
  const first = f.save();
  await flush();
  f.jobs[0].commit();
  f.change(A);
  f.jobs[0].reject(new Error('reply interrupted'));
  await assert.rejects(first, /reply interrupted/);
  await flush();
  f.assertLabel('reply interrupted');
  assert.equal(f.beforeUnload(), true);
  assert.equal(f.draft(), A);
  f.fireTimer();
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await flush();
  f.assertLabel('已保存');
  assert.equal(f.remote.text, A);
  assert.equal(f.draft(), undefined);
});

test('a failed undo write retains its draft and can be recovered with a fresh manager', async () => {
  const f = browser();
  f.change(B);
  const first = f.save();
  await flush();
  f.change(A);
  const undo = f.save();
  await flush();
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await first;
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].reject(new Error('restore offline'));
  await assert.rejects(undo, /restore offline/);
  await flush();
  const g = browser({stock: f.stock, remote: f.remote});
  const draft = await g.manager.loadDraft(B);
  assert.equal(draft.draftContent, A);
  assert.equal(draft.hasDraft, true);
  f.assertLabel('未保存');
});

test('a native close waits when an undo needs to be written, even if it is the old confirmed text', async () => {
  const f = browser();
  f.change(B);
  const b = f.save();
  await flush();
  f.change(A);
  let exited = false;
  const closing = f.close().then(allowed => { exited = allowed; return allowed; });
  await flush();
  assert.equal(exited, false);
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await b;
  await flush();
  assert.equal(exited, false, 'cannot leave until the second response confirms A');
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  assert.equal(await closing, true);
});

test('manual save captures a reverted A even if its editor change callback was delayed', async () => {
  const f = browser();
  f.change(B);
  const b = f.save();
  await flush();
  f.change(A, false);
  const a = f.save();
  await flush();
  assert.equal(f.draft(), A);
  f.assertLabel('未保存');
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await b;
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await a;
  assert.equal(f.remote.text, A);
});

test('destroyed old manager cannot clobber the retained draft with the next document’s text', async () => {
  const old = browser();
  old.change(B);
  const b = old.save();
  await flush();
  old.jobs[0].commit();
  old.change(A);
  await flush();
  assert.equal(old.draft(), A);
  const lastStatus = old.statuses.length;
  old.destroy();
  // Page-level getContent would now point at another document; the harness fails if it is read again.
  old.change('another document');
  const next = browser({stock: old.stock, initial: C, storageKey: key + ':other'});
  old.jobs[0].acknowledge();
  await b;
  await flush();
  assert.equal(old.statuses.length, lastStatus);
  assert.equal(next.draft(), undefined);
  const reopen = browser({stock: old.stock, remote: old.remote});
  assert.equal((await reopen.manager.loadDraft(B)).draftContent, A);
  assert.equal(old.timers.size, 0);
});

test('the ordinary save / confirmed undo and repeated Save remain no-op when previously confirmed', async () => {
  const f = browser();
  f.change(A);
  assert.equal((await f.save()).skipped, true);
  await flush();
  assert.equal(f.jobs.length, 0);
  assert.equal(f.draft(), undefined);
  f.assertLabel('已保存');
  f.change(B);
  const b = f.save();
  await flush();
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await b;
  f.change(A);
  const a = f.save();
  await flush();
  assert.deepEqual(f.jobs.map(job => job.content), [B, A]);
  f.jobs[1].commit();
  f.jobs[1].acknowledge();
  await a;
  assert.equal(f.remote.text, A);
  assert.equal((await f.save()).skipped, true);
  assert.equal(f.jobs.length, 2);
});

test('when B remains the latest edit, its confirmation is sufficient and duplicate Save does not resend', async () => {
  const f = browser();
  f.change(B);
  const one = f.save();
  await flush();
  const two = f.save();
  await flush();
  assert.equal(f.jobs.length, 1);
  f.jobs[0].commit();
  f.jobs[0].acknowledge();
  await one;
  assert.equal((await two).skipped, true);
  assert.equal(f.jobs.length, 1);
  assert.equal(f.draft(), undefined);
  f.assertLabel('已保存');
});
