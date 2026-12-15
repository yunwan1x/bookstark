const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

test('no style rewrite for viewport scroll unless available height changed', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../static/js/mobile-ui.js'), 'utf8');
  const writes = [];
  const events = {};
  const viewportEvents = {};
  const visualViewport = {height: 800, addEventListener(type, fn) { viewportEvents[type] = fn; }};
  const window = {innerHeight: 810, visualViewport, addEventListener(type, fn) { events[type] = fn; }};
  const document = {
    readyState: 'complete',
    documentElement: {style: {setProperty(key, value) { writes.push([key, value]); }}},
    querySelectorAll() { return []; }
  };
  vm.runInNewContext(source, {window, document});
  for (let i = 0; i < 100; i++) viewportEvents.scroll();
  assert.deepEqual(writes, [['--bs-vvh', '800px']]);
  visualViewport.height = 590.5;
  viewportEvents.resize();
  viewportEvents.scroll();
  visualViewport.height = 800;
  viewportEvents.resize();
  events.resize();
  window.visualViewport = null;
  events.resize();
  assert.deepEqual(writes.map(([, height]) => height), ['800px', '590.5px', '800px', '810px']);
});
