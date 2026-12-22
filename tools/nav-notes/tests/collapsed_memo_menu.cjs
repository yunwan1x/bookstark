'use strict';

// The visual hit test needs a real browser. This unit regression pins the
// narrow stacking rule against the original markup and exercises that markup's
// real Notebook dispatch; it neither fakes z-order nor touches saved notes.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const test = require('node:test');

const web = process.env.NAV_NOTES_WEB || path.join(__dirname, '../web');
const read = (name) => fs.readFileSync(path.join(web, name), 'utf8');
const css = (value) => value.replace(/\/\*[\s\S]*?\*\//g, '');
function declarations(file, selector) {
  const rules = [...css(read(file)).matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  return rules.filter(([, key]) => key.trim() === selector)
    .flatMap(([,, body]) => body.split(';').filter((line) => line.trim()))
    .reduce((result, line) => {
      const index = line.indexOf(':');
      result[line.slice(0, index).trim()] = line.slice(index + 1).trim();
      return result;
    }, {});
}
const actionsCSS = 'features/notes/actions.css';
const workspaceCSS = 'styles/workspace.css';

test('Only the collapsed card menu button is explicitly stacked above the masked body', () => {
  const fade = declarations(actionsCSS, '#memoGrid .memo-body.collapsed');
  assert.match(fade['mask-image'], /linear-gradient\(black 78%, transparent\)/);
  assert.equal(fade.overflow, 'hidden');
  assert.equal(fade['pointer-events'], undefined);
  const baseButton = declarations(workspaceCSS, '.note-more');
  assert.equal(baseButton.position, 'absolute');
  assert.equal(baseButton['z-index'], undefined, 'short and expanded cards keep their original button layering');
  const scoped = declarations(actionsCSS, '#memoGrid .memo-card:has(> .memo-body.collapsed) > .note-more');
  assert.deepEqual(scoped, {'z-index': '1'});
  assert.equal(declarations(actionsCSS, '.memo-card:has([data-select-note]) > :not([data-select-note])')['pointer-events'], 'none');
});

function notebook() {
  const calls = [];
  const ids = {};
  const grid = {
    innerHTML: '',
    querySelectorAll() { return []; },
  };
  const $ = (name) => (name === 'memoGrid' ? grid :
    ids[name] || (ids[name] = {textContent: '', setAttribute() {},
      click() { calls.push(['button', name]); }}));
  const state = {searchQuery: '', activeTag: 'ALL', todoOnly: false, selecting: false};
  const data = {
    links: [],
    notes: [
      {id: 'long', content: Array.from({length: 7}, (_, i) => '清单第 ' + (i+1) + ' 行').join('\n'), updatedAt: 2},
      {id: 'short', content: '短速记', updatedAt: 1},
    ],
  };
  const esc = (value) => String(value).replace(/[<>&"']/g, '');
  let isCollapsed = true;
  const ctx = vm.createContext({
    $, esc, state, data, viewPrefs: {showNav: false}, window: {getSelection: () => ({isCollapsed})},
    innerHeight: 500, bindNoteEditor() {}, parkEditor() {}, bindActions() {}, updateSelection() {}, bindItemEditing() {}, hydrateImages() {},
    openNoteEditor: (id) => calls.push(['edit', id]),
    changeFlags: (set, flags, text) => calls.push(['flags', [...set], {...flags}, text]),
    renderNoteBody: (value) => '<p>' + esc(value) + '</p>', tagPrefix: () => '',
    filterName: (name) => name, parseTags: () => [], outline: () => '', formatTime: () => '12:00',
  });
  const source = read('features/notes/notebook.js')
    .replace(/^import .*;$/gm, '')
    .replace(/^export /gm, '');
  vm.runInContext(source, ctx, {filename: 'notebook.js'});
  ctx.bindNotebook();
  ctx.renderMemoGrid();

  function mockCard(id, collapse) {
    const body = {collapsed: collapse, classList: {toggle(key, flag) {
      assert.equal(key, 'collapsed');
      body.collapsed = flag;
    }}};
    const pop = {style: {}, hidePopover() { calls.push(['popover-closed', id]); }};
    const card = {dataset: {noteId: id}, querySelector(key) {
      if (key === '.memo-body') return body;
      if (key === '.note-menu') return pop;
      if (key === '[data-select-note]') return {click: () => calls.push(['checkbox', id])};
      throw Error('Unexpected selector ' + key);
    } };
    function elem(matches, {button = false, dataset = {}} = {}) {
      return {
        dataset, textContent: '',
        matches: (key) => key === matches,
        getBoundingClientRect: () => ({right: 220, bottom: 360}),
        closest(key) { if (key === 'article') return card; return key === 'button, a, label, input' && button ? this : null; },
      };
    }
    async function click(button) {
      let defaultPrevented = false;
      await grid.onclick({target: button, preventDefault() { defaultPrevented = true; }});
      return defaultPrevented;
    }
    return {body, pop, elem, click};
  }
  return {calls, grid, state, ctx, mockCard, selectedText(flag) { isCollapsed = !flag; }};
}

test('Normal seven-line click target comes before the masked body; short cards stay unmasked', () => {
  const w = notebook();
  const [long, short] = w.grid.innerHTML.match(/<article.*?<\/article>/gs);
  assert.match(long, /data-note-id="long"/);
  assert.match(long, /class="note-more" aria-label="速记操作" popovertarget="actions-long"/);
  assert.match(long, /<div popover class="note-menu" id="actions-long"/);
  assert(long.indexOf('class="note-more"') < long.indexOf('class="memo-body collapsed"'));
  assert.match(long, /data-expand class="text-action">展开全文/);
  assert.match(short, /class="memo-body"/);
  assert.doesNotMatch(short, /body collapsed|data-expand/);
});

test('The actual menu click positions the native popover and does not invoke editing', async () => {
  const w = notebook();
  for (const [name, collapsed] of [['long',true],['short',false]]) {
    const {click, elem, pop} = w.mockCard(name, collapsed);
    assert.equal(await click(elem('.note-more', {button: true})), false);
    assert.deepEqual(pop.style, {left: '76px', top: '300px'});
  }
  assert.deepEqual(w.calls, []);
});

test('The body remains directly editable; a text selection does not trigger editing', async () => {
  const w = notebook();
  const {click, elem} = w.mockCard('long', true);
  await click(elem('.memo-body'));
  w.selectedText(true);
  await click(elem('.memo-body'));
  assert.deepEqual(w.calls, [['edit','long']]);
});

test('Expand, fold and re-open the existing menu do not edit a card', async () => {
  const w = notebook();
  const {click, elem, body, pop} = w.mockCard('long', true);
  const expand = elem('[data-expand]', {button: true});
  await click(expand);
  assert.equal(body.collapsed, false);
  assert.equal(expand.textContent, '收起');
  await click(elem('.note-more', {button: true}));
  assert.equal(pop.style.top, '300px');
  await click(expand);
  assert.equal(body.collapsed, true);
  assert.equal(expand.textContent, '展开全文');
  assert.deepEqual(w.calls, []);
});

test('The menu actions still apply to the correct memo; multi-select uses the original checkbox', async () => {
  const w = notebook();
  const {click, elem} = w.mockCard('long', true);
  await click(elem('button', {button:true, dataset:{act:'pin'}}));
  assert.deepEqual(w.calls, [['popover-closed','long'],['flags',['long'],{pinned:true,archived:false},'已置顶']]);
  w.state.selecting = true;
  w.ctx.renderMemoGrid();
  assert.match(w.grid.innerHTML, /data-select-note/);
  assert.doesNotMatch(w.grid.innerHTML, /class="note-more"/);
  assert.equal(await click(elem('.memo-body')), true);
  assert.deepEqual(w.calls.at(-1), ['checkbox','long']);
});
