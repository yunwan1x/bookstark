'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(process.env.BOOKSTARK_RICHDOC_SOURCE
  || path.join(__dirname, '../../static/js/richdoc-editor.js'), 'utf8');
const originalPaper = [794, 1123];
const pair = settings => [settings.width, settings.height];

function element(attrs = {}) {
  const events = new Map();
  const classes = new Set((attrs.class || '').split(/\s+/).filter(Boolean));
  const dataset = Object.fromEntries(Object.entries(attrs).filter(([name]) => name.startsWith('data-'))
    .map(([name, value]) => [name.slice(5).replace(/-([a-z])/g, (_, char) => char.toUpperCase()), value]));
  const node = {
    tagName: attrs.tagName || 'DIV', textContent: '', value: '', hidden: false, style: {}, dataset,
    classList: {
      contains: name => classes.has(name),
      add: name => classes.add(name),
      remove: name => classes.delete(name),
      toggle: (name, on) => on ? classes.add(name) : classes.delete(name)
    },
    setAttribute(name, value) { attrs[name] = value; },
    getAttribute(name) { return attrs[name] ?? null; },
    closest(selector) { return /^\[data-[\w-]+\]$/.test(selector) && selector.slice(1, -1) in attrs ? node : null; },
    focus() {},
    addEventListener(type, callback) { events.set(type, [...(events.get(type) || []), callback]); },
    dispatch(type, init = {}) {
      for (const cb of events.get(type) || []) cb({ target: node, preventDefault() {}, ...init });
    },
    querySelector() { return null; },
    querySelectorAll() { return []; }
  };
  return node;
}

// Run the complete RichDoc adapter; the DOM events and the canvas-editor commands are test doubles.
async function fixture() {
  const root = element();
  const outer = element();
  const canvas = element();
  const layer = element();
  const panel = element();
  const settings = element({ 'data-command': 'settings', tagName: 'BUTTON' });
  const undo = element({ 'data-command': 'undo', tagName: 'BUTTON' });
  const redo = element({ 'data-command': 'redo', tagName: 'BUTTON' });
  const form = Object.assign(element(), { reportValidity: () => true });
  const error = element();
  const reset = element();
  const writes = [];
  const historyCalls = [];
  const notifications = [];
  const stored = { width: originalPaper[0], height: originalPaper[1] };
  let html = '', tabs, fields, panes, closeButtons, field, assignments = 0;
  outer.clientWidth = 1280;
  outer.querySelector = selector => ({ '.richdoc-shell': root, '.richdoc-canvas': canvas })[selector] || null;
  root.querySelector = selector => ({ '.richdoc-settings-layer': layer })[selector] || null;
  root.querySelectorAll = selector => selector === '[data-command]' ? [settings, undo, redo] : [];
  layer.hidden = true;
  layer.querySelector = selector => selector === '.richdoc-settings-panel' ? panel : null;
  const parse = expression => [...html.matchAll(expression)].map(match => {
    const attrs = Object.fromEntries([...match[0].matchAll(/\b([\w-]+)="([^"]*)"/g)].map(part => [part[1], part[2]]));
    return element(attrs);
  });
  Object.defineProperty(panel, 'innerHTML', {
    get: () => html,
    set: markup => {
      html = markup;
      tabs = parse(/<button\b[^>]*\bdata-settings-tab="[^"]+"[^>]*>/g);
      fields = parse(/<(?:input|select) data-setting-path="[^"]+"[^>]*>/g);
      panes = parse(/<div class="richdoc-settings-pane[^"]*" data-settings-pane="[^"]+"[^>]*>/g);
      closeButtons = parse(/<button\b[^>]*\bdata-richdoc-close="settings"[^>]*>/g);
      field = element({ tagName: 'TEXTAREA' });
      let text = '';
      Object.defineProperty(field, 'value', {
        get: () => text,
        set: value => { assignments++; text = value; }
      });
      field.enterText = value => { text = value; field.dispatch('input'); };
    }
  });
  panel.querySelector = selector => ({
    form, '.richdoc-settings-error': error, '.richdoc-settings-json': field, '.richdoc-settings-reset': reset,
    '[data-settings-tab].is-active': tabs.find(tab => tab.classList.contains('is-active'))
  })[selector] || null;
  panel.querySelectorAll = selector => ({
    '[data-settings-tab]': tabs, '[data-setting-path]': fields, '[data-settings-pane]': panes
  })[selector] || [];
  const click = target => root.dispatch('click', { target });
  const document = Object.assign(element(), {
    activeElement: settings, createElement: tag => tag === 'canvas' ? { getContext: () => null } : element()
  });
  class CanvasEditor {
    constructor() {
      this.override = {};
      this.listener = {};
      this.command = {
        getWordCount: () => 0, getOptions: () => ({ ...stored }),
        getPaperMargin: () => [60, 60, 60, 60],
        getColumns: () => ({ count: 1, gap: 20, separator: false }),
        executeUpdateOptions: options => { writes.push(options); Object.assign(stored, options); },
        executeUndo: () => historyCalls.push('undo'),
        executeRedo: () => historyCalls.push('redo')
      };
    }
  }
  const context = {
    document, localStorage: { getItem: () => null }, setTimeout() {}, clearTimeout() {},
    BSDialog: { toast: (message, kind) => notifications.push([message, kind]) },
    'canvas-editor': { default: CanvasEditor, EditorZone: {}, ElementType: {},
      RowFlex: { LEFT: 'left', CENTER: 'center', RIGHT: 'right' },
      EditorMode: { EDIT: 'edit', READONLY: 'readonly' } }
  };
  context.window = context;
  vm.runInNewContext(source, context, { filename: 'richdoc-editor.js' });
  await context.BookStarkRichDoc.mount(outer, context.BookStarkRichDoc.defaultContent(), {});
  for (const command of ['settings', 'undo', 'redo']) assert.ok(outer.innerHTML.includes('data-command="' + command + '"'));
  const open = () => { click(settings); assert.equal(layer.hidden, false); assert.match(html, /高级 JSON/); };
  open();
  return {
    open, writes, stored, historyCalls, notifications,
    clickTab(name) {
      const target = tabs.find(tab => tab.dataset.settingsTab === name);
      assert.ok(target, name);
      target.dispatch('click');
    },
    activeTab: () => tabs.find(tab => tab.classList.contains('is-active')).dataset.settingsTab,
    activePane: () => panes.find(pane => pane.classList.contains('is-active')).dataset.settingsPane,
    enterText: text => field.enterText(text), text: () => field.value, assignments: () => assignments,
    setField: (name, value) => { fields.find(input => input.dataset.settingPath === name).value = String(value); },
    fieldValue: name => fields.find(input => input.dataset.settingPath === name).value,
    apply: () => form.onsubmit({ preventDefault() {} }),
    error: () => error.textContent, closed: () => layer.hidden,
    cancel: () => { assert.match(html, />取消<\/button>/); assert.equal(closeButtons.length, 2); click(closeButtons[1]); },
    escape: () => document.dispatch('keydown', { key: 'Escape' }),
    undo: () => click(undo), redo: () => click(redo)
  };
}

test('same Advanced JSON tab preserves the exact draft without reassigning the textarea', async () => {
  const editor = await fixture();
  editor.clickTab('advanced');
  assert.deepEqual(pair(JSON.parse(editor.text())), originalPaper);
  const draft = ' {\n  "width": 937,\n  "height": 1289\n} \n';
  editor.enterText(draft);
  const before = editor.assignments();
  editor.clickTab('advanced');
  editor.clickTab('advanced');
  assert.equal(editor.text(), draft);
  assert.equal(editor.assignments(), before);
  assert.equal(editor.activePane(), 'advanced');
  assert.equal(editor.writes.length, 0);
  editor.apply();
  assert.equal(editor.closed(), true);
  assert.deepEqual(pair(editor.stored), [937, 1289]);
  assert.equal(editor.writes.length, 1);
  assert.deepEqual(editor.notifications.at(-1), ['编辑器设置已应用', 'success']);
  editor.open();
  editor.clickTab('advanced');
  assert.deepEqual(pair(JSON.parse(editor.text())), [937, 1289]);
});

test('same Advanced JSON tab preserves invalid text and existing validation until corrected', async () => {
  const editor = await fixture();
  editor.clickTab('advanced');
  editor.enterText('{"height":');
  editor.clickTab('text');
  assert.equal(editor.activeTab(), 'advanced');
  const parseError = editor.error();
  assert.match(parseError, /JSON 格式错误/);
  editor.clickTab('advanced');
  assert.equal(editor.text(), '{"height":');
  assert.equal(editor.error(), parseError);
  editor.apply();
  assert.equal(editor.closed(), false);
  assert.equal(editor.writes.length, 0);
  editor.enterText('{"width":9300,"height":1297}');
  editor.apply();
  assert.match(editor.error(), /width 必须在 200–5000 之间/);
  assert.equal(editor.writes.length, 0);
  editor.enterText('{"width":909,"height":1297}');
  editor.apply();
  assert.equal(editor.closed(), true);
  assert.deepEqual(pair(editor.stored), [909, 1297]);
});

test('switching to a different tab merges valid JSON and reflects form changes on return', async () => {
  const editor = await fixture();
  assert.equal(editor.activeTab(), 'page');
  assert.equal(editor.activePane(), 'page');
  editor.setField('width', 923);
  editor.clickTab('page');
  assert.equal(editor.fieldValue('width'), '923');
  editor.clickTab('advanced');
  assert.deepEqual(pair(JSON.parse(editor.text())), [923, 1123]);
  editor.enterText('{"width":912,"height":1332,"defaultSize":22}');
  editor.clickTab('text');
  assert.equal(editor.activeTab(), 'text');
  assert.equal(editor.activePane(), 'text');
  assert.equal(editor.fieldValue('defaultSize'), '22');
  editor.setField('defaultSize', 25);
  editor.clickTab('advanced');
  assert.deepEqual(pair(JSON.parse(editor.text())), [912, 1332]);
  assert.equal(JSON.parse(editor.text()).defaultSize, 25);
  editor.apply();
  assert.equal(editor.closed(), true);
  assert.deepEqual(pair(editor.stored), [912, 1332]);
  assert.equal(editor.stored.defaultSize, 25);
});

test('Cancel and Escape never apply the draft and undo/redo still reach the editor', async () => {
  const editor = await fixture();
  for (const leave of [editor.cancel, editor.escape]) {
    editor.clickTab('advanced');
    editor.enterText('{"width":1200,"height":1400}');
    leave();
    assert.equal(editor.closed(), true);
    assert.deepEqual(pair(editor.stored), originalPaper);
    assert.equal(editor.writes.length, 0);
    editor.open();
    editor.clickTab('advanced');
    assert.deepEqual(pair(JSON.parse(editor.text())), originalPaper);
  }
  editor.cancel();
  editor.undo();
  editor.redo();
  assert.deepEqual(editor.historyCalls, ['undo', 'redo']);
  assert.equal(editor.writes.length, 0);
});

test('Advanced JSON can still apply without reselecting a tab; clean repeat does not mutate inputs', async () => {
  const editor = await fixture();
  editor.clickTab('advanced');
  const current = editor.text();
  editor.clickTab('advanced');
  assert.equal(editor.text(), current);
  editor.enterText('{"width":855,"height":1144}');
  editor.apply();
  assert.deepEqual(pair(editor.stored), [855, 1144]);
});
