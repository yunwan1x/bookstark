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
      res.end(`<!doctype html><html lang="zh-CN"><head><link rel="stylesheet" href="/static/css/world.css"></head>
        <body data-member="1"><div id="notice" hidden></div><div id="stationBody"></div>
        <script type="module">
          import { createStations } from '/static/js/world-stations.js';
          const st = createStations(() => {}, () => {});
          window.__ready = st.show('files');
        </script></body></html>`);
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
    await page.waitForSelector('button.file:has-text("docs")');
    assert.equal(await page.locator('.fa-level-up-alt').count(), 0);

    // Enter first-level subdirectory "docs".
    await page.click('button.file:has-text("docs")');
    await page.waitForSelector('button.file:has-text("sub")');
    assert.equal(await page.locator('.fa-level-up-alt').count(), 1);

    // Enter second-level subdirectory "docs/sub".
    await page.click('button.file:has-text("sub")');
    await page.waitForSelector('a.file:has-text("deep.txt")');

    // Return to "docs".
    await page.locator('button.file:has(.fa-level-up-alt)').click();
    await page.waitForSelector('button.file:has-text("sub")');

    // Return from "docs" to root "/". Before the fix, this requested path="doc" and 404ed.
    await page.locator('button.file:has(.fa-level-up-alt)').click();
    await page.waitForSelector('button.file:has-text("docs")');
    await page.waitForSelector('a.file:has-text("root.txt")');
    assert.equal(await page.locator('.fa-level-up-alt').count(), 0);
    assert.equal(await page.locator('.error').count(), 0);
    assert.deepEqual(requestedPaths, ['/', 'docs', 'docs/sub', 'docs', '/']);
  } finally {
    await browser.close();
    server.close();
  }
});
