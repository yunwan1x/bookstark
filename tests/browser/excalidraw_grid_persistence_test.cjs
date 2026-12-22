'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const sourcePath = process.env.BOOKSTARK_GRID_ADAPTER ||
  path.join(__dirname, '../../static/js/excalidraw/bookstark-adapter.js');
const adapter = fs.readFileSync(sourcePath, 'utf8').replace(/^import .*;\r?\n/gm, '');
const defaults = { gridModeEnabled: false, gridSize: 20, gridStep: 5,
  viewBackgroundColor: '#ffffff', theme: 'light', exportBackground: true };
const shape = { id: 'synthetic-rectangle', type: 'rectangle', x: 15, y: 25, width: 120, height: 65 };
const file = { id: 'synthetic-image', mimeType: 'image/png', dataURL: 'data:image/png;base64,iVBORw0KGgo=' };
const plain = value => JSON.parse(JSON.stringify(value));
const grid = ({ gridModeEnabled, gridSize, gridStep }) => ({ gridModeEnabled, gridSize, gridStep });

async function open(data = {}, preview = false) {
  let props, state, events = 0;
  const Excalidraw = Symbol('canvas component');
  const scope = vm.createContext({
    window: { BookStarkLocalFile() {} },
    document: {
      getElementById: () => ({}),
      documentElement: { getAttribute: () => 'light' },
    },
    Excalidraw, setTimeout, clearTimeout,
    React: {
      useState: x => [x, () => {}],
      createElement: (component, attrs) => component !== Excalidraw ? component() : (props = attrs),
    },
    ReactDOM: { createRoot: () => ({ render() {}, unmount() {} }) },
  });
  vm.runInContext(adapter, scope, { filename: sourcePath });
  const bridge = scope.window.BookStarkExcalidraw;
  if (preview) bridge.initExcalidrawPreview('synthetic-host', JSON.stringify(data));
  else bridge.initExcalidraw('synthetic-host', JSON.stringify(data), () => { events++; });
  const raw = plain(await props.initialData);
  state = { ...defaults, ...raw.appState };
  props.excalidrawAPI({
    getSceneElements: () => raw.elements,
    getAppState: () => state,
    getFiles: () => raw.files,
  });
  return {
    raw, get state() { return state; }, get events() { return events; },
    get readOnly() { return props.viewModeEnabled === true; },
    set(settings) { state = { ...state, ...settings }; },
    change(settings) {
      state = { ...state, ...settings };
      props.onChange(raw.elements, state, raw.files);
    },
    save() { return JSON.parse(bridge.getExcalidrawData()); },
  };
}

test('grid on and off survive serialize, reopen and another save without changing drawing data', async () => {
  const original = await open({ elements: [shape], files: { [file.id]: file },
    appState: { viewBackgroundColor: '#faf1db', exportBackground: false } });
  original.set({ gridModeEnabled: true, gridSize: 32, gridStep: 4,
    zoom: { value: 2 }, selectedElementIds: { [shape.id]: true } });
  const saved = original.save();
  assert.deepEqual(grid(saved.appState), { gridModeEnabled: true, gridSize: 32, gridStep: 4 });
  assert.deepEqual(saved.elements, [shape]);
  assert.deepEqual(saved.files, { [file.id]: file });
  assert.equal(saved.appState.viewBackgroundColor, '#faf1db');
  assert.equal(saved.appState.exportBackground, false);
  assert.equal('zoom' in saved.appState, false);
  assert.equal('selectedElementIds' in saved.appState, false);
  const reopened = await open(saved);
  assert.deepEqual(reopened.save(), saved);
  reopened.set({ gridModeEnabled: false });
  const disabled = await open(reopened.save());
  assert.deepEqual(grid(disabled.state), { gridModeEnabled: false, gridSize: 32, gridStep: 4 });
  assert.deepEqual(disabled.save().elements, [shape]);
});

test('missing, legacy, and current booleans are handled independently, including read-only previews', async () => {
  const rows = [
    [{}, false],
    [{ gridMode: true }, true],
    [{ gridMode: false }, false],
    [{ gridMode: 'true' }, false],
    [{ gridMode: true, gridModeEnabled: false }, false],
    [{ gridMode: false, gridModeEnabled: true }, true],
    [{ gridMode: true, gridModeEnabled: null }, true],
    [{ gridModeEnabled: 1 }, false],
  ];
  for (const [appState, wanted] of rows) {
    for (const preview of [false, true]) {
      const mounted = await open({ appState }, preview);
      assert.equal(mounted.readOnly, preview);
      assert.equal(mounted.state.gridModeEnabled, wanted, JSON.stringify({ appState, preview }));
      assert.equal('gridMode' in mounted.raw.appState, false);
      assert.equal('gridMode' in mounted.save().appState, false);
    }
  }
  for (const appState of [null, undefined]) {
    const empty = await open({ appState });
    assert.deepEqual(grid(empty.state), grid(defaults));
  }
});

test('normalizes finite sizes like the engine, and ignores invalid and missing sizes instead of overwriting defaults', async () => {
  const restored = await open({ appState: { gridModeEnabled: true, gridSize: 34.6, gridStep: 0 } });
  assert.deepEqual(grid(restored.state), { gridModeEnabled: true, gridSize: 35, gridStep: 1 });
  restored.set({ gridSize: 101.75, gridStep: 6.25 });
  assert.deepEqual(grid(restored.save().appState), { gridModeEnabled: true, gridSize: 100, gridStep: 6 });
  const invalid = await open({ appState: { gridSize: null, gridStep: '5' } });
  assert.deepEqual(grid(invalid.state), grid(defaults));
  invalid.set({ gridSize: NaN, gridStep: Infinity });
  const output = invalid.save();
  assert.equal('gridSize' in output.appState, false);
  assert.equal('gridStep' in output.appState, false);
  assert.deepEqual(grid((await open(output)).state), grid(defaults));
});

test('grid UI changes continue to notify the host on its existing debounce', async () => {
  const mounted = await open({ elements: [shape] });
  mounted.change({ gridModeEnabled: true });
  mounted.change({ gridStep: 6 });
  await new Promise(resolve => setTimeout(resolve, 580));
  assert.equal(mounted.events, 1);
  assert.deepEqual(grid(mounted.save().appState), { gridModeEnabled: true, gridSize: 20, gridStep: 6 });
});
