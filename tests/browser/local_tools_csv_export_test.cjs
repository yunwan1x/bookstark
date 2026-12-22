'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const code = fs.readFileSync(process.env.BOOKSTARK_LOCAL_TOOLS_SOURCE
  || path.join(__dirname, '../../static/js/local-tools.js'), 'utf8');
const timing = () => new Promise(setImmediate);
const nativeHint = '表格范围较大，请使用 BookStark 工程格式。';
const cell = v => ({ v, t: typeof v === 'number' ? 2 : 1 });
const types = ['markdown', 'richdoc', 'spreadsheet', 'drawing', 'mindmap', 'presentation'];

function worksheet(id, cells, rowCount, columnCount) {
  return { id, name: id, rowCount, columnCount, cellData: cells, mergeData: [], rowData: {}, columnData: {} };
}

function project(cells, rowCount, columnCount) {
  return {
    id: 'synthetic-workbook', name: 'Regression', appVersion: '1.6.2', locale: 'zhCN', styles: {},
    sheetOrder: ['first', 'chosen'],
    sheets: {
      first: worksheet('first', { 0: { 0: cell('首个但不活动') } }, 10, 10),
      chosen: worksheet('chosen', cells, rowCount, columnCount)
    }
  };
}

// The real local-tools script owns import, current sheet selection, validation, CSV and download.
// Replace only the document, its draft store, and the Univer renderer that provides the workbook.
async function openTools(records, search, activeId) {
  const nodes = new Map(), urls = new Map(), messages = [], downloads = [];
  let totalUrls = 0, openedContent = null, importedId = null;
  function element(type = 'div') {
    const nested = new Map(), classes = new Set();
    const node = {
      type, children: [], style: {}, dataset: {}, hidden: false,
      append(...children) { this.children.push(...children); },
      replaceChildren(...children) { this.children = children; },
      classList: {
        contains: value => classes.has(value),
        add: value => classes.add(value),
        remove: value => classes.delete(value),
        toggle: (value, on) => on ? classes.add(value) : classes.delete(value)
      },
      setAttribute() {}, removeAttribute() {}, focus() {},
      querySelector(selector) {
        if (!nested.has(selector)) nested.set(selector, element());
        return nested.get(selector);
      },
      querySelectorAll() { return []; },
      click() {
        if (type === 'a' && node.download) {
          downloads.push({ name: node.download, blob: urls.get(node.href) });
          return;
        }
        return this.onclick?.({ target: node });
      }
    };
    return node;
  }
  const get = id => {
    if (!nodes.has(id)) nodes.set(id, element());
    return nodes.get(id);
  };
  const location = { search, href: '/tools' + search };
  const context = {
    location,
    document: {
      getElementById: get, createElement: element, createDocumentFragment: () => element('fragment'),
      body: element('body'), documentElement: { lang: 'zh' }, querySelectorAll: () => [], addEventListener() {}
    },
    BookStarkLocalDrafts: {
      types, async list() { return [...records.values()]; },
      async get(id) { return records.get(id); },
      async save(draft) {
        importedId = draft.id;
        const saved = { ...draft, revision: 1, updated: 1700000000000, bytes: Buffer.byteLength(draft.content) };
        records.set(saved.id, saved);
        return saved;
      }
    },
    BookStarkEditor: {
      loadUniverAssets(done) { done(); },
      initUniver(id, content) {
        assert.equal(id, 'univer-sheet');
        openedContent = content;
        return { getActiveSheet: () => activeId ? { getSheetId: () => activeId } : null };
      },
      getSpreadsheetContent() { return openedContent; }, isSpreadsheetDirty() { return false; }
    },
    localStorage: { getItem: () => null },
    __: key => ({ 'tools.csv': '导出 CSV', 'tools.native_hint': nativeHint })[key] ?? key,
    BSDialog: { toast: (message, type) => messages.push({ message, type }) },
    history: { replaceState() {} },
    matchMedia: () => ({ matches: false, addEventListener() {} }), addEventListener() {},
    URLSearchParams, Blob, crypto: { randomUUID: () => 'synthetic-import' },
    URL: {
      createObjectURL(blob) { const url = 'blob:csv-' + ++totalUrls; urls.set(url, blob); return url; },
      revokeObjectURL(url) { urls.delete(url); }
    },
    setTimeout: () => 1, clearTimeout() {},
    setInterval(callback, delay) { if (delay === 100) queueMicrotask(callback); return 1; }, clearInterval() {}
  };
  context.window = context;
  vm.runInNewContext(code, context, { filename: 'local-tools.js' });
  await timing();
  return { get, downloads, messages, location, importedId: () => importedId, content: () => openedContent };
}

async function exportCsv(cells, rowCount, columnCount, activeId = 'chosen') {
  const records = new Map();
  const importer = await openTools(records, '');
  const content = JSON.stringify(project(cells, rowCount, columnCount));
  const archive = JSON.stringify({
    schema: 'bookstark-local-draft', version: 1, type: 'spreadsheet', title: '本地合成表', content
  });
  const size = Buffer.byteLength(archive);
  assert.ok(size < 30 * 1024 * 1024, 'fixture fits the native import size limit');
  const input = importer.get('toolsImportFile');
  let opened = false;
  input.onclick = () => { opened = true; };
  importer.get('toolsImport').click();
  assert.equal(opened, true);
  await input.onchange({ target: { files: [{ size, text: async () => archive }], value: 'synthetic.bookstark.json' } });
  assert.deepEqual(importer.messages, []);
  assert.equal(importer.location.href, '/tools?draft=' + importer.importedId());

  const page = await openTools(records, '?draft=' + importer.importedId(), activeId);
  assert.ok(page.content() === content, 'editor mounted the complete imported workbook');
  const csv = page.get('toolsExportMenu').children.find(button => button.textContent === '导出 CSV');
  assert.ok(csv, 'normal Export CSV menu item exists');
  await csv.click();
  const download = page.downloads[0];
  if (!download) return { messages: page.messages, size };
  assert.equal(page.downloads.length, 1);
  assert.equal(download.name, '本地合成表.csv');
  assert.equal(download.blob.type, 'text/csv;charset=utf-8');
  assert.deepEqual(page.messages, []);
  const bytes = Buffer.from(await download.blob.arrayBuffer());
  assert.deepEqual(bytes.subarray(0, 3), Buffer.from([0xef, 0xbb, 0xbf]));
  return { csv: bytes.toString('utf8', 3), bytes: bytes.length, size };
}

test('exports 150000 populated rows in one column without exceeding function argument limits', async () => {
  const count = 150000, cells = {};
  for (let row = 0; row < count; row++) cells[row] = { 0: cell('item' + row) };
  const result = await exportCsv(cells, count, 20);
  assert.ok(result.csv, result.messages?.[0]?.message);
  const rows = result.csv.split('\r\n');
  assert.equal(rows.length, count);
  for (let row = 0; row < count; row++) assert.equal(rows[row], '"item' + row + '"');
});

test('iterates populated columns without passing a wide row as function arguments', async () => {
  const count = 150000, columns = {};
  for (let col = 0; col < count; col++) columns[col] = cell(col);
  const result = await exportCsv({ 0: columns }, 1, count);
  assert.ok(result.csv, result.messages?.[0]?.message);
  const fields = result.csv.split(',');
  assert.equal(fields.length, count);
  assert.equal(fields[0], '"0"');
  assert.equal(fields.at(-1), '"149999"');
});

test('exports sparse used bounds including blanks, CSV punctuation and line endings', async () => {
  const cells = {
    0: { 0: cell('梁,"一"\n复核'), 2: cell('+区号') },
    3: { 2: cell(-8) }
  };
  const { csv } = await exportCsv(cells, 160000, 26);
  assert.equal(csv, '"梁,""一""\n复核","","\'+区号"\r\n"","",""\r\n"","",""\r\n"","","-8"');
});

test('ignores non-coordinate keys without dropping the valid first and last cells', async () => {
  const cells = {
    0: { 0: cell('首'), '1.5': cell('不是坐标'), '03': cell('不是坐标'), annotation: cell('不导出') },
    '3': { 1: cell('末') }, '1.25': { 0: cell('不是坐标') }, '-1': { 0: cell('不是坐标') },
    metadata: { size: 2 }
  };
  const { csv } = await exportCsv(cells, 4, 2);
  assert.equal(csv, '"首",""\r\n"",""\r\n"",""\r\n"","末"');
});

test('retains the one-million cell boundary and a sparse last row/column', async () => {
  const allowed = await exportCsv({ 0: { 0: cell('首') }, 999: { 999: cell('末') } }, 1000, 1000);
  const rows = allowed.csv.split('\r\n');
  assert.equal(rows.length, 1000);
  assert.equal(rows[0].split(',').length, 1000);
  assert.equal(rows[0].split(',')[0], '"首"');
  assert.equal(rows.at(-1).split(',').at(-1), '"末"');

  const rejected = await exportCsv({ 1000: { 999: cell('超范围') } }, 1001, 1000);
  assert.equal(rejected.csv, undefined);
  assert.deepEqual(rejected.messages, [{ message: nativeHint, type: 'error' }]);
});

test('keeps the empty sheet and the active-sheet fallback behavior', async () => {
  const empty = await exportCsv({}, 100, 26);
  assert.deepEqual([empty.csv, empty.bytes], ['', 3]);
  const blankRows = await exportCsv({ 3: {} }, 10, 10);
  assert.equal(blankRows.csv, '\r\n\r\n\r\n');
  const fallback = await exportCsv({}, 100, 26, null);
  assert.equal(fallback.csv, '"首个但不活动"');
});

test('bounded empty-row gaps have the existing large-range result instead of building a huge CSV', async () => {
  const { csv, messages } = await exportCsv({ 1000000: {} }, 1000001, 1);
  assert.equal(csv, undefined);
  assert.deepEqual(messages, [{ message: nativeHint, type: 'error' }]);
});
