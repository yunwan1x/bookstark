// Synthetic canvas geometry and export guards; no camera, model or browser needed.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(process.env.PHOTO_APP_JS || path.join(__dirname, '../web/app.js'), 'utf8')
  .split('// ---------- Boot ----------')[0].replace(/^import .*;\r?\n/gm, '')
  .replaceAll('import.meta.url', "'https://test.local/app.js'");
const printButtons = ['btnDownloadSheetQuick', 'btnExportPrintJpg', 'btnExportPrintPdf', 'btnExportZipAll'];
function open() {
  function canvas() {
    const result = { draws: [] };
    const ctx = {
      fillRect() { result.draws.length = 0; },
      save() {}, restore() {}, translate() {}, rotate() {}, strokeRect() {},
      drawImage(tile, x, y, w, h) { result.draws.push({ color: tile.color, x, y, w, h }); },
    };
    result.getContext = () => ctx;
    return result;
  }
  const nodes = new Map();
  const el = id => {
    if (!nodes.has(id)) nodes.set(id, canvas());
    return nodes.get(id);
  };
  const encodes = [];
  const downloads = [];
  const messages = [];
  const app = vm.runInNewContext(source + `
    renderGuides = renderRulers = () => {};
    renderIdPhotoToCanvas = (tile, color) => { tile.color = color; };
    encodeJpeg = c => { encodes.push(c); return new Blob([new Uint8Array([255, 216, 255, 217])]); };
    downloadBlob = (blob, name) => downloads.push(name);
    showToast = text => messages.push(text);
    ({ state, computePrintLayout, renderAll, exportSingleJpg, exportPrintJpg, exportPrintPdf, exportZipBundle });
  `, { document: { getElementById: el, createElement: canvas }, Blob, TextEncoder, encodes, downloads, messages });
  app.state.cropMarks = false;
  app.state.mode = 'print';
  return { ...app, el, encodes, downloads, messages };
}

test('oversize is a blank 0-count preview and never yields an incomplete print export', async () => {
  const app = open();
  app.state.spec = { id: 'custom', wMm: 200, hMm: 200 };
  app.renderAll();
  assert.equal(app.computePrintLayout().count, 0);
  assert.equal(app.el('printCountLabel').textContent, '0 张');
  assert.match(app.el('miniPrintMeta').textContent, /放不下完整照片/);
  assert.match(app.el('fullPrintCaption').textContent, /放不下完整照片/);
  assert.deepEqual(app.el('fullPrintCanvas').draws, []);
  assert.deepEqual(app.el('miniPrintCanvas').draws, []);
  for (const id of [...printButtons, 'btnQuickExport']) assert.equal(app.el(id).disabled, true);

  await app.exportPrintJpg();
  await app.exportPrintPdf();
  await app.exportZipBundle();
  assert.equal(app.messages.length, 3);
  assert.equal(app.encodes.length, 0);
  assert.deepEqual(app.downloads, []);

  app.state.mode = 'edit';
  app.renderAll();
  assert.equal(app.el('btnQuickExport').disabled, false);
  await app.exportSingleJpg();
  assert.deepEqual(app.downloads, ['id-photo-custom-300dpi.jpg']);

  app.state.mode = 'print';
  app.state.paper = 'a4';
  app.renderAll();
  assert.equal(app.computePrintLayout().count, 1);
  for (const id of [...printButtons, 'btnQuickExport']) assert.equal(app.el(id).disabled, false);
  await app.exportPrintJpg();
  await app.exportPrintPdf();
  await app.exportZipBundle();
  assert.deepEqual(app.downloads.slice(1), [
    'id-print-a4-custom-300dpi.jpg', 'id-print-a4-210x297mm.pdf', 'id-photo-pack-custom.zip',
  ]);
});

test('safe margins count and rotation alone can fit a complete portrait', () => {
  const app = open();
  app.state.spec = { id: 'custom', wMm: 145, hMm: 90 };
  assert.equal(app.computePrintLayout().count, 0); // Paper 152 mm wide, usable width 144 mm.
  app.state.spec = { id: 'custom', wMm: 92, hMm: 120 };
  const layout = app.computePrintLayout();
  assert.equal(layout.count, 1);
  assert.equal(layout.rotated, true);
});

test('one row splits across columns; normal rows stay grouped; one slot is not called mixed', () => {
  const app = open();
  app.state.mixColor = true;
  app.state.paper = '5inch';
  app.state.spec = { id: 'visa-us', name: '美国签证', wMm: 51, hMm: 51 };
  app.renderAll();
  const colors = () => app.el('fullPrintCanvas').draws.map(x => x.color);
  assert.deepEqual(colors(), ['#438EDB', '#FFFFFF']);
  assert.equal(app.computePrintLayout().rows, 1);

  app.state.paper = '6inch';
  app.state.spec = { id: '1inch', name: '一寸', wMm: 25, hMm: 35 };
  app.renderAll();
  assert.deepEqual(colors(), [...Array(5).fill('#438EDB'), ...Array(5).fill('#FFFFFF')]);
  assert.equal(app.computePrintLayout().rows, 2);

  app.state.spec = { id: 'custom', name: '自定义', wMm: 92, hMm: 120 };
  app.renderAll();
  assert.deepEqual(colors(), ['#438EDB']);
  assert.match(app.el('fullPrintCaption').textContent, /未混排/);
});
