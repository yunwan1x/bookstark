const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');

test('3D world-stations.js enters nested WebDAV directories and navigates back to root without 404', async () => {
  const mime = { '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };
  const requestedPaths = [];
  // Matches models.ListDAVNodes: NormalizeDAVPath trims leading slashes and returns relative row.path values.
  const tree = {
    '': [
      { name: 'docs', path: 'docs', type: 'dir' },
      { name: 'root.txt', path: 'root.txt', type: 'file' },
      { name: 'window & lake.webp', path: 'window & lake.webp', type:'file', mime_type:'image/webp', size:200000 },
      { name: 'archive.zip', path:'archive.zip', type:'file', mime_type:'application/zip' },
    ],
    docs: [
      { name: 'sub', path: 'docs/sub', type: 'dir' },
      { name: 'guide.md', path: 'docs/guide.md', type: 'file' },
    ],
    'docs/sub': [
      { name: 'deep.txt', path: 'docs/sub/deep.txt', type: 'file' },
    ],
  };

  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/test.html') {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      res.end(`<!doctype html><html lang="zh-CN"><head><link rel="stylesheet" href="/static/css/world.css"><link rel="stylesheet" href="/static/css/world-study.css"><link rel="stylesheet" href="/static/css/world-desk.css"><link rel="stylesheet" href="/static/css/world-stations.css"></head>
        <body data-member="1"><div id="notice" hidden></div><div id="desk"><section class="surface"></section></div>
        <script type="module">
          import { createStation } from '/static/js/world-stations.js';
          const st = createStation('files',document.querySelector('#desk'));
          window.__ready = st.show({surface:document.querySelector('.surface'),signal:new AbortController().signal});
        </script></body></html>`);
      return;
    }
    if (u.pathname === '/api/webdav/files/preview' && u.searchParams.get('path')==='window & lake.webp') {
      res.writeHead(200, { 'content-type': 'image/webp' });
      fs.createReadStream(path.join(ROOT,'static/images/world-attic.webp')).pipe(res);
      return;
    }
    if (u.pathname === '/api/webdav/files/content') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 0, data: { content: '<b>'+u.searchParams.get('path')+'</b>' } }));
      return;
    }
    if (u.pathname === '/api/webdav/files') {
      const rawPath = u.searchParams.get('path') || '';
      requestedPaths.push(rawPath);
      const normalized = rawPath.replace(/^\/+|\/+$/g, '');
      if (!(normalized in tree)) {
        res.writeHead(404, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ code: 404, message: `path not found: ${rawPath}` }));
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ code: 0, data: tree[normalized] }));
      return;
    }
    const fp = path.join(ROOT, u.pathname.replace(/^\/+/, ''));
    if (!fs.existsSync(fp)) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.goto(`http://127.0.0.1:${server.address().port}/test.html`);
    await page.evaluate(() => window.__ready);

    // Root directory shows docs and root.txt, with no level-up button.
    await page.waitForSelector('button.listItem:has-text("docs")');
    assert.equal(await page.locator('[data-action=up-folder]').count(), 0);

    await page.click('.listItem:has-text("window & lake.webp")');
    await page.waitForFunction(()=>document.querySelector('.file-preview img')?.naturalWidth>0);
    await page.click('[data-action=expand-file]');
    await page.locator('dialog[open] .file-preview img').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('.folio .file-preview img').waitFor();
    assert.equal(await page.locator('a[download]').getAttribute('href'),'/api/webdav/files/download?path=window%20%26%20lake.webp');
    await page.click('.listItem:has-text("archive.zip")');
    assert.ok(await page.locator('[data-action=expand-file]').isHidden());
    assert.equal(await page.locator('a[download]').getAttribute('download'),'archive.zip');

    // Enter first-level subdirectory "docs".
    await page.click('button.listItem:has-text("docs")');
    await page.waitForSelector('button.listItem:has-text("sub")');
    assert.equal(await page.locator('[data-action=up-folder]').count(), 1);

    // Enter second-level subdirectory "docs/sub".
    await page.click('button.listItem:has-text("sub")');
    await page.waitForSelector('button.listItem:has-text("deep.txt")');

    await page.locator('.previewText').filter({hasText:'<b>docs/sub/deep.txt</b>'}).waitFor();
    assert.equal(await page.locator('.previewText b').count(),0);
    assert.equal(await page.locator('a[download]').getAttribute('download'),'deep.txt');
    await page.fill('#desk-filter-files','no match');
    await page.locator('.station-list .empty').waitFor();
    assert.equal(await page.locator('a[download]').count(),0);
    await page.fill('#desk-filter-files','DEEP');
    await page.locator('.listItem.on').waitFor();
    // Return to "docs".
    await page.locator('[data-action=up-folder]').click();
    await page.waitForSelector('button.listItem:has-text("sub")');

    // Return from "docs" to root "/". Before the fix, this requested path="doc" and 404ed.
    await page.locator('[data-action=up-folder]').click();
    await page.waitForSelector('button.listItem:has-text("docs")');
    await page.waitForSelector('button.listItem:has-text("root.txt")');
    assert.equal(await page.locator('[data-action=up-folder]').count(), 0);
    assert.equal(await page.locator('.error').count(), 0);
    assert.deepEqual(requestedPaths, ['/', 'docs', 'docs/sub', 'docs', '/']);
  } finally {
    await browser.close();
    server.close();
  }
});
