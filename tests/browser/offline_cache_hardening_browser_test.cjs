'use strict';

const REPO_ROOT = require('./repo-root.cjs');
const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

function loadPlaywright() {
  for (const candidate of [
    'playwright',
    '/root/.agents/skills/gstack/node_modules/playwright',
  ]) {
    try {
      return require(candidate);
    } catch (_) {}
  }
  throw new Error('Playwright not found');
}

const { chromium } = loadPlaywright();

(async () => {
  let mode = 'online';
  let replayFirstFail = false;
  const receivedMutations = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (mode === 'offline') { req.socket.destroy(); return; }

    if (url.pathname === '/harness') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Set-Cookie', 'csrf_token=test-csrf-token; Path=/');
      res.end(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Offline Hardening Harness</title></head>
<body data-market-workspace="user-a">
  <h1>Harness Ready</h1>
  <script>
    window.__toasts = [];
    window.BSDialog = { toast: function(msg, type) { window.__toasts.push({ msg, type }); } };
    window.__ = function(k) { return k; };
    window.__queueEvents = [];
    window.addEventListener('bs:offline-queue-change', function(e) { window.__queueEvents.push(e.detail || {}); });
  </script>
  <script src="/static/js/sw-register.js"></script>
  <script src="/static/js/utils.js"></script>
  <script src="/static/js/offline-queue.js"></script>
  <script src="/static/js/tool-market-store.js"></script>
</body>
</html>`);
      return;
    }

    if (url.pathname === '/api/csrf-token') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Set-Cookie', 'csrf_token=test-csrf-token; Path=/');
      res.end(JSON.stringify({ code: 0, csrf_token: 'test-csrf-token' }));
      return;
    }

    if (url.pathname === '/api/blogs' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 0, data: [{ id: 1, title: 'Cached Blog' }] }));
      return;
    }

    if (url.pathname === '/api/admin/settings' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 0, secret: 'admin-only' }));
      return;
    }

    if (url.pathname === '/api/no-store-test' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'private, no-store');
      res.end(JSON.stringify({ code: 0, secret: 'never-cache' }));
      return;
    }

    if (url.pathname === '/api/lang/bundle' && req.method === 'GET') {
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ lang: 'zh' }));
      return;
    }

    if (url.pathname === '/api/ai/assistant/chat/drafts/42' && req.method === 'POST') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ code: 0, confirmed: true }));
      return;
    }

    if (url.pathname === '/notes' && req.method === 'GET') {
      if (mode === 'expired-session') {
        res.writeHead(302, { Location: '/login' });
        res.end();
        return;
      }
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><h1>Notes OK</h1>');
      return;
    }

    if (url.pathname === '/login' && req.method === 'GET') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.end('<!doctype html><meta charset="utf-8"><h1>Login Page</h1>');
      return;
    }

    if (url.pathname.startsWith('/api/blogs') && (req.method === 'POST' || req.method === 'PUT' || req.method === 'DELETE')) {
      let body = '';
      req.on('data', (chunk) => { body += chunk; });
      req.on('end', () => {
        if (replayFirstFail && url.pathname === '/api/blogs/order-1') {
          replayFirstFail = false;
          res.writeHead(503, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ code: 503, message: 'transient' }));
          return;
        }
        receivedMutations.push({ method: req.method, path: url.pathname, body });
        res.setHeader('Content-Type', 'application/json');
        res.end(JSON.stringify({ code: 0, ok: true }));
      });
      return;
    }

    if (url.pathname === '/api/tool-assets/inst1/ep1/lib/data.json') {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(JSON.stringify({ channels: ['CCTV-1', 'BBC'] }));
      return;
    }

    if (url.pathname === '/api/tool-assets/inst1/ep1/app.js') {
      res.setHeader('Content-Type', 'application/javascript');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.end(`
        (async function() {
          var mount = document.getElementById('mount');
          var hadMountAtDeferRun = !!mount;
          try {
            var res = await fetch('lib/data.json');
            var data = await res.json();
            mount.textContent = JSON.stringify({ hadMountAtDeferRun: hadMountAtDeferRun, channels: data.channels });
          } catch (err) {
            if (mount) mount.textContent = 'ERR:' + String(err);
          }
        })();
      `);
      return;
    }

    if (url.pathname.startsWith('/api/tool-installs/99/data') && req.method === 'POST') {
      // Return 409 so queued tool ops stay pending while we test AI draft / language switch / clearCaches('dynamic')
      res.writeHead(409, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'conflict' }));
      return;
    }

    if (url.pathname.startsWith('/api/tool-installs/99') && req.method === 'DELETE') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    if (url.pathname === '/api/tool-installs/99' && req.method === 'GET') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({
        id: 99,
        title: 'Offline Package Tool',
        version: '1.0.0',
        revision: 'rev1',
        instance: 'inst1',
        distribution: 'files',
        entry: 'index.html',
        asset_base: '/api/tool-assets/inst1/ep1/',
        package_files: ['lib/data.json', 'app.js'],
        permissions: {},
        values: {},
        content: '<!doctype html><html><head><script defer src="app.js"></script></head><body><div id="mount">mounted</div></body></html>',
      }));
      return;
    }

    if (url.pathname === '/tool-runner-harness') {
      // This synthetic runner shell is fixed and has no per-session HTML or credentials.
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.end(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Tool Runner Offline Harness</title></head>
<body data-market-workspace="user-a">
  <div id="toolRuntime" data-tool-id="99">
    <div id="toolRuntimeIdentity"></div>
    <div id="toolRuntimeTitle"></div>
    <div id="toolRuntimeIcon"></div>
    <div id="toolRuntimeLaunchIcon"></div>
    <div id="toolRuntimeCapabilities"></div>
    <div id="toolRuntimeAnnouncement"></div>
    <div id="toolRuntimeState"></div>
    <div id="toolRuntimeMessage"></div>
    <div id="toolRuntimeHint"></div>
    <div id="toolRuntimeStateActions"></div>
    <a id="toolRuntimeBack"></a>
    <a id="toolRuntimeStateBack"></a>
    <a id="toolRuntimeNewTab"></a>
    <button id="toolRuntimeRetry"></button>
    <button id="toolRuntimeRefresh"></button>
    <button data-runtime="refresh"></button>
    <button id="toolRuntimeFullscreen"></button>
    <button id="toolRuntimeExit"></button>
    <button id="toolRuntimeMore"></button>
    <button id="toolRuntimeInfo"></button>
    <button id="toolRuntimeExport"></button>
    <button id="toolRuntimeExportError"></button>
    <button id="toolRuntimeExportPackage"></button>
    <button id="toolRuntimeClearData"></button>
    <div id="toolRuntimeSaveError" hidden></div>
    <button id="toolRuntimeRetrySave"></button>
    <div id="marketFrameHost"></div>
  </div>
  <script>
    window.__ = function(k) { return k; };
    window.escAttr = function(s) { return String(s || ''); };
    window.BSDialog = { toast: function() {}, confirm2: async function() { return true; } };
    window.BSActionDropdown = { close: function() {} };
    window.BSFloatingHandle = function() { return { clamp: function() {} }; };
    window.BookStarkToolAppearance = { html: function() { return ''; } };
    window.ToolMarketUI = { esc: function(s) { return String(s || ''); }, marketReturn: function(u) { return u; }, errorText: function(e) { return String(e); }, modal: function() { return { open: false }; } };
    window.BookStarkToolPermissions = {
      effective: function() { return { network: false, forms: false }; },
      sandbox: function() { return 'allow-scripts'; },
      allow: function() { return ''; },
      list: function() { return ''; },
    };
  </script>
  <script src="/static/js/sw-register.js"></script>
  <script src="/static/js/utils.js"></script>
  <script src="/static/js/tool-market-store.js"></script>
  <script src="/static/js/tool-runner.js"></script>
</body>
</html>`);
      return;
    }

    if (url.pathname.startsWith('/api/tool-installs/99/files') && req.method === 'PUT') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ ok: true }));
      return;
    }

    const rel = url.pathname === '/sw.js' ? 'static/sw.js' : url.pathname.slice(1);
    if (!rel.startsWith('static/') || rel.includes('..')) {
      res.writeHead(404);
      res.end();
      return;
    }
    const file = path.join(REPO_ROOT, rel);
    if (!fs.existsSync(file)) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.setHeader(
      'Content-Type',
      rel.endsWith('.js')
        ? 'application/javascript'
        : rel.endsWith('.css')
        ? 'text/css'
        : rel.endsWith('.html')
        ? 'text/html; charset=utf-8'
        : 'application/octet-stream'
    );
    fs.createReadStream(file).pipe(res);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ serviceWorkers: 'allow' });
  const page = await context.newPage();
  page.setDefaultTimeout(15000);

  try {
    await page.goto(origin + '/harness', { waitUntil: 'networkidle' });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => !!navigator.serviceWorker.controller);

    // 1. Test Cache-Control: no-store & /api/admin/* exclusion vs normal /api/blogs caching
    await page.evaluate(async () => {
      await fetch('/api/blogs');
      await fetch('/api/admin/settings');
      await fetch('/api/no-store-test');
      await fetch('/api/lang/bundle');
    });
    await page.waitForTimeout(200);
    const dynamicPaths = await page.evaluate(async () => {
      const c = await caches.open('bookstark-dynamic-v1');
      return (await c.keys()).map((r) => new URL(r.url).pathname);
    });
    assert.ok(dynamicPaths.includes('/api/blogs'), 'normal /api/blogs should be cached');
    assert.ok(!dynamicPaths.includes('/api/admin/settings'), '/api/admin/* must never be cached');
    assert.ok(!dynamicPaths.includes('/api/no-store-test'), 'Cache-Control: no-store API must never be cached');

    // 2. Test SW-intercepted offline mutation notifies toast + bs:offline-queue-change + count
    //    AND FormData upload rejects cleanly without entering queue
    await context.setOffline(true);
    mode = 'offline';
    const offlineResults = await page.evaluate(async () => {
      window.__toasts.length = 0;
      window.__queueEvents.length = 0;
      const r1 = await csrfFetch('/api/blogs/order-1', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 1 }),
      });
      const r2 = await csrfFetch('/api/blogs/order-2', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ step: 2 }),
      });
      let uploadRejected = false;
      try {
        const fd = new FormData();
        fd.append('file', new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0xff, 0xfe])], { type: 'image/png' }), 'pic.png');
        await csrfFetch('/api/uploads', { method: 'POST', body: fd });
      } catch (_) {
        uploadRejected = true;
      }
      const count = await window.BSOfflineQueue.getQueueCount();
      return {
        s1: r1.status,
        q1: r1.headers.get('X-Offline-Queued'),
        s2: r2.status,
        uploadRejected,
        count,
        toasts: window.__toasts.length,
        events: window.__queueEvents.length,
      };
    });
    assert.equal(offlineResults.s1, 202);
    assert.equal(offlineResults.q1, 'true');
    assert.equal(offlineResults.s2, 202);
    assert.equal(offlineResults.uploadRejected, true, 'FormData upload must reject offline');
    assert.equal(offlineResults.count, 2, 'only the 2 JSON mutations should be queued');
    assert.ok(offlineResults.toasts >= 2, 'SW-queued csrfFetch must trigger offline toast');
    assert.ok(offlineResults.events >= 2, 'SW-queued csrfFetch must dispatch bs:offline-queue-change');

    // 3. Test FIFO causal ordering on transient 503 failure during replay!
    mode = 'online';
    await context.setOffline(false);
    replayFirstFail = true;
    await page.evaluate(() => window.BSOfflineQueue.replayQueue());
    assert.equal(receivedMutations.length, 0, 'record #2 MUST NOT run when record #1 fails with 503');
    assert.equal(await page.evaluate(() => window.BSOfflineQueue.getQueueCount()), 2, 'both records remain queued');

    // Second replay succeeds in exact FIFO order: order-1 then order-2
    await page.evaluate(() => window.BSOfflineQueue.replayQueue());
    assert.deepEqual(
      receivedMutations.map((m) => m.path),
      ['/api/blogs/order-1', '/api/blogs/order-2'],
      'replay must execute in strict FIFO order'
    );
    assert.equal(await page.evaluate(() => window.BSOfflineQueue.getQueueCount()), 0);

    // 4. Test AI draft confirmation & language switch & clearCaches('dynamic') DO NOT wipe tool offline queue!
    await page.evaluate(async () => {
      // Seed package assets via warmToolAssets with meta.package_files
      await window.BookStarkMarketStore.warmToolAssets({
        distribution: 'files',
        asset_base: '/api/tool-assets/inst1/ep1/',
        entry: 'index.html',
        content: '<!doctype html><html><head><script defer src="app.js"></script></head><body></body></html>',
        package_files: ['lib/data.json', 'app.js'],
      });
    });
    const warmedKeys = await page.evaluate(async () => {
      const c = await caches.open('bookstark-tools-v1');
      return (await c.keys()).map((r) => new URL(r.url).pathname);
    });
    assert.ok(warmedKeys.includes('/api/tool-assets/inst1/ep1/lib/data.json'), 'warmToolAssets must cache package_files');
    assert.ok(warmedKeys.includes('/api/tool-assets/inst1/ep1/app.js'), 'warmToolAssets must cache script src');

    // Queue an offline tool write & offline file PUT, check exists/stat/list consistency!
    await context.setOffline(true);
    mode = 'offline';
    const toolOfflineCheck = await page.evaluate(async () => {
      await window.BookStarkMarketStore.writeData(99, 'rev1', 'inst1', 'set', 'k1', 'v1');
      const payload = new TextEncoder().encode('hello-offline').buffer;
      await window.BookStarkMarketStore.file(99, 'rev1', 'inst1', 'PUT', 'notes/demo.txt', payload);
      const existsFile = await window.BookStarkMarketStore.fileOperation(99, 'rev1', 'inst1', { op: 'exists', path: 'notes/demo.txt' });
      const statFile = await window.BookStarkMarketStore.fileOperation(99, 'rev1', 'inst1', { op: 'stat', path: 'notes/demo.txt' });
      const listDir = await window.BookStarkMarketStore.fileOperation(99, 'rev1', 'inst1', { op: 'list', path: 'notes' });
      const pending = await window.BookStarkMarketStore.pendingCount(99);
      return { existsFile, statSize: statFile && statFile.size, listNames: listDir.map((x) => x.name), pending };
    });
    assert.equal(toolOfflineCheck.existsFile, true, 'offline PUT must immediately make exists() return true');
    assert.equal(toolOfflineCheck.statSize, 13, 'offline PUT must immediately update stat()');
    assert.ok(toolOfflineCheck.listNames.includes('demo.txt'), 'offline PUT must show up in list()');
    assert.equal(toolOfflineCheck.pending, 2);

    // Go back online (suppress auto-flush by keeping tool 99 queued via direct check):
    // First test AI draft confirm & language clearPageCache preserve tool cache and queue!
    mode = 'online';
    await context.setOffline(false);
    await page.evaluate(async () => {
      await fetch('/api/ai/assistant/chat/drafts/42', { method: 'POST' });
      await window.BookStarkPWA.clearPageCache({ includeTools: false, clearLangBundle: true });
    });
    await page.waitForTimeout(200);
    const afterLangAndAI = await page.evaluate(async () => {
      const toolsCache = await caches.open('bookstark-tools-v1');
      const toolKeys = (await toolsCache.keys()).map((r) => new URL(r.url).pathname);
      const dyn = await caches.open('bookstark-dynamic-v1');
      const dynKeys = (await dyn.keys()).map((r) => new URL(r.url).pathname);
      const pending = await window.BookStarkMarketStore.pendingCount(99);
      return { toolKeys, dynKeys, pending };
    });
    assert.ok(afterLangAndAI.toolKeys.includes('/api/tool-assets/inst1/ep1/lib/data.json'), 'AI draft & language switch must NOT wipe bookstark-tools-v1');
    assert.ok(!afterLangAndAI.dynKeys.includes('/api/blogs'), 'AI draft confirmation must invalidate cached /api/blogs');
    assert.ok(!afterLangAndAI.dynKeys.includes('/api/lang/bundle'), 'language switch must invalidate cached /api/lang/bundle');
    assert.equal(afterLangAndAI.pending, 2, 'AI draft & language switch must NOT wipe unsynced tool queue');

    // Clear dynamic caches must also preserve unsynced tool queue!
    await page.evaluate(() => window.BookStarkPWA.clearCaches('dynamic'));
    assert.equal(await page.evaluate(() => window.BookStarkMarketStore.pendingCount(99)), 2, 'clearCaches(dynamic) must preserve unsynced tool queue');

    // 5. Test tool remove() cleans runtimes, resources, queue, and bookstark-tools-v1!
    await page.evaluate(async () => {
      const c = await caches.open('bookstark-tools-v1');
      await c.put('/api/tool-assets/inst1/ep1/lib/data.json', new Response('{"ok":1}'));
      await window.BookStarkMarketStore.remove(99, 'rev1', 'inst1', false);
    });
    const afterRemove = await page.evaluate(async () => {
      const pending = await window.BookStarkMarketStore.pendingCount(99);
      const c = await caches.open('bookstark-tools-v1');
      const remainingAssets = (await c.keys()).filter((r) => new URL(r.url).pathname.startsWith('/api/tool-assets/inst1/')).length;
      return { pending, remainingAssets };
    });
    assert.equal(afterRemove.pending, 0, 'remove() must clear tool queue');
    assert.equal(afterRemove.remainingAssets, 0, 'remove() must purge tool assets from bookstark-tools-v1');

    // 6. Test expired-session /notes 302 -> /login is NEVER cached under /notes!
    mode = 'expired-session';
    await page.evaluate(() => fetch('/notes', { headers: { Accept: 'text/html' } }));
    await page.waitForTimeout(200);
    const notesRedirectCached = await page.evaluate(async () => {
      const c = await caches.open('bookstark-dynamic-v1');
      const keys = (await c.keys()).map((r) => new URL(r.url).pathname);
      return { hasNotes: keys.includes('/notes'), hasLogin: keys.includes('/login') };
    });
    assert.equal(notesRedirectCached.hasNotes, false, 'redirected /notes -> /login must never cache under /notes');
    assert.equal(notesRedirectCached.hasLogin, false, 'auth redirect to /login must not cache /login');

    // 7. Test clearSessionCache() wipes offline queue, drafts, vault, localStorage drafts/passwords, API & page cache!
    await context.setOffline(true);
    mode = 'offline';
    await page.evaluate(async () => {
      localStorage.setItem('bookstark_draft_123', 'secret draft');
      localStorage.setItem('bookstark:blog-password:v1:123', 'secret-pwd');
      localStorage.setItem('bookstark-theme', 'dark');
      await csrfFetch('/api/blogs/user-a-only', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner: 'A' }),
      });
      await new Promise((resolve) => {
        const req = indexedDB.open('bookstark-editor-drafts', 1);
        req.onupgradeneeded = (e) => e.target.result.createObjectStore('drafts', { keyPath: 'key' });
        req.onsuccess = (e) => {
          const db = e.target.result;
          const tx = db.transaction('drafts', 'readwrite');
          tx.objectStore('drafts').put({ key: 'bookstark_draft_123', content: 'secret' });
          tx.oncomplete = () => { db.close(); resolve(); };
        };
      });
    });
    assert.equal(await page.evaluate(() => window.BSOfflineQueue.getQueueCount()), 1);

    // Run full logout/login session cleanup
    await page.evaluate(() => window.BookStarkPWA.clearSessionCache());
    const afterSessionClear = await page.evaluate(async () => {
      const queueCount = await window.BSOfflineQueue.getQueueCount();
      const draftLS = localStorage.getItem('bookstark_draft_123');
      const pwdLS = localStorage.getItem('bookstark:blog-password:v1:123');
      const themeLS = localStorage.getItem('bookstark-theme');
      const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [];
      return { queueCount, draftLS, pwdLS, themeLS, dbs };
    });
    assert.equal(afterSessionClear.queueCount, 0, 'clearSessionCache must clear bookstark-offline-queue');
    assert.equal(afterSessionClear.draftLS, null, 'clearSessionCache must clear localStorage drafts');
    assert.equal(afterSessionClear.pwdLS, null, 'clearSessionCache must clear remembered blog passwords');
    assert.equal(afterSessionClear.themeLS, 'dark', 'clearSessionCache must preserve non-sensitive UI theme');
    assert.ok(!afterSessionClear.dbs.includes('bookstark-editor-drafts'), 'clearSessionCache must delete bookstark-editor-drafts');

    // 8. Test tool-runner offline launch: <script defer> sees DOM + fetch('lib/data.json') works via parent bridge!
    mode = 'online';
    await context.setOffline(false);
    await page.goto(origin + '/tool-runner-harness', { waitUntil: 'networkidle' });
    await page.locator('#marketFrameHost iframe').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForTimeout(500);

    // Go 100% offline and reload the tool runner harness!
    mode = 'offline';
    await context.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.locator('#marketFrameHost iframe').waitFor({ state: 'visible', timeout: 10000 });
    const offlineFrame = page.frameLocator('#marketFrameHost iframe');
    await offlineFrame.locator('#mount').waitFor({ state: 'visible', timeout: 10000 });
    let mountText = '';
    for (let i = 0; i < 40; i++) {
      mountText = ((await offlineFrame.locator('#mount').textContent()) || '').trim();
      if (mountText.startsWith('{') || mountText.startsWith('ERR:')) break;
      await page.waitForTimeout(100);
    }
    const parsedMount = JSON.parse(mountText);
    assert.equal(parsedMount.hadMountAtDeferRun, true, 'offline inlined <script defer> must run after DOM is parsed');
    assert.deepEqual(parsedMount.channels, ['CCTV-1', 'BBC'], 'offline srcdoc iframe fetch() must read package asset from bookstark-tools-v1 via parent bridge');

    console.log('PASS offline_cache_hardening_browser_test: all 10 offline cache bug fixes verified in real Chromium.');
  } finally {
    await browser.close();
    server.closeAllConnections();
    await new Promise((resolve) => server.close(resolve));
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
