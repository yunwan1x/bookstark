'use strict';

const REPO_ROOT = require('./repo-root.cjs');
const assert = require('node:assert/strict');
const http = require('node:http');
const zlib = require('node:zlib');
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
  const toolProbes = [];
  const assetRequests = [];
  let runtimeReads = 0, revalidatedAssets = 0;
  const pretty = JSON.stringify({ code: '  中文\n  <div>', items: Array(4096).fill(1.2301) }, null, 2);
  const compressedWrites = [];
  const kv = { doc: pretty };
  let directSecretCalls = 0;
  let toolRevision = 'rev1', toolInstance = 'inst1', toolReply = 409;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    if (mode === 'offline') { req.socket.destroy(); return; }

    if (url.pathname === '/other-member') {
      res.setHeader('Content-Type', 'text/html');
      res.end('<body data-market-workspace="member-18"><script src="/static/js/tool-market-store.js"></script>');
      return;
    }
    if (url.pathname === '/harness') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Set-Cookie', 'csrf_token=test-csrf-token; Path=/');
      res.end(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Offline Hardening Harness</title></head>
<body data-market-workspace="member-17">
  <h1>Harness Ready</h1><div id="sync-panel"></div>
  <script>
    window.__toasts = [];
    window.BSDialog = {
      toast: function(msg, type) { window.__toasts.push({ msg, type }); },
      offlineToast: function(msg, type, key) { window.__toasts.push({ msg, type, key }); }
    };
    window.__ = function(k) { return k; };
    window.__queueEvents = [];
    window.addEventListener('bs:offline-queue-change', function(e) { window.__queueEvents.push(e.detail || {}); });
  </script>
  <script src="/static/js/sw-register.js"></script>
  <script src="/static/js/utils.js"></script>
  <script src="/static/js/local-first.js" data-member="17"></script>
  <script src="/static/js/offline-queue.js"></script>
  <script src="/static/js/offline-status.js"></script>
  <script src="/static/js/tool-market-store.js"></script>
</body>
</html>`);
      return;
    }

    if (url.pathname === '/api/offline/v1/session' || url.pathname === '/api/offline/v1/notes/pull') {
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'private, no-store'});
      res.end(JSON.stringify({code:0,data:{member_id:17,notes:[],removed:[],cursor:0,has_more:false}}));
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

    const assetBase = '/api/tool-assets/inst1/ep1/';
    if (url.pathname.startsWith('/api/tool-assets/')) assetRequests.push(url.pathname);
    if (url.pathname.startsWith(assetBase) && url.pathname.endsWith('.json')) {
      const name = url.pathname.slice(assetBase.length);
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', name === 'blocked.json' ? 'private, no-store' : 'private, no-cache');
      if (req.headers['x-bookstark-offline-member'] === '17' && name !== 'private.json') {
        res.setHeader('X-BookStark-Offline-Asset', name === 'wrong.json' ? assetBase + 'other/' : assetBase);
      }
      res.setHeader('ETag', '"fixture"');
      if (req.headers['if-none-match'] === '"fixture"') {
        revalidatedAssets++;
        res.writeHead(304);
        res.end();
        return;
      }
      res.end(JSON.stringify({ channels: ['CCTV-1', 'BBC'] }));
      return;
    }
    if (url.pathname === assetBase + 'style.css') {
      res.setHeader('Content-Type', 'text/css');
      res.end('body { background: url("../other/bg.png") }');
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

    if (url.pathname === '/api/tool-installs/98/data' && req.method === 'POST') {
      const chunks = [];
      req.on('data', chunk => chunks.push(chunk));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        const gzip = req.headers['content-encoding'] === 'gzip';
        const { key, value } = JSON.parse(gzip ? zlib.gunzipSync(body) : body);
        kv[key] = value;
        compressedWrites.push({ gzip, bytes: body.length });
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
      return;
    }
    if (url.pathname === '/api/tool-installs') {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify({ tools: [
        { id: 98, revision: 'r', instance: 'i' },
        { id: 99, revision: toolRevision, instance: toolInstance }
      ] }));
      return;
    }
    if (url.pathname === '/api/tool-installs/98') {
      runtimeReads++;
      res.writeHead(200, { 'Content-Type': 'application/json', 'Content-Encoding': 'gzip' });
      res.end(zlib.gzipSync(JSON.stringify({ id: 98, revision: 'r', instance: 'i', values: kv })));
      return;
    }

    if (url.pathname === '/api/tool-installs/99/files' && req.method === 'POST') {
      // Synthetic only: no request bodies or credential material in the trace.
      directSecretCalls++;
      res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'private, no-store'});
      res.end(JSON.stringify({result:'synthetic'}));
      return;
    }

    if (url.pathname.startsWith('/api/tool-installs/99/data') && req.method === 'POST') {
      toolProbes.push(req.headers['x-bookstark-offline-member']);
      res.writeHead(toolReply, { 'Content-Type': 'application/json' });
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
        revision: toolRevision,
        instance: toolInstance,
        distribution: 'files',
        entry: 'index.html',
        asset_base: '/api/tool-assets/inst1/ep1/',
        package_files: ['lib/data.json', 'app.js'],
        permissions: {read_files:true,save_files:true},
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
<body data-market-workspace="member-17">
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
    <a id="toolRuntimeStateBack"></a>
    <button id="toolRuntimeRetry"></button>
    <div id="toolPullbar" class="bs-pullbar">
      <div class="bs-pullbar-actions">
        <a id="toolRuntimeBack" href="/market"><span>Tools</span></a>
        <button id="toolRuntimeRefresh"></button>
        <button id="toolRuntimeFullscreen"></button>
        <button id="toolRuntimeExit" hidden></button>
        <button id="toolRuntimePin" data-pullbar-pin aria-pressed="false"></button>
        <div id="toolRuntimeMore" class="bs-action-dropdown">
          <button data-bs-action-dropdown-toggle></button>
          <div id="toolRuntimeMenu" class="bs-action-dd-menu">
            <button data-runtime="refresh"></button>
            <button id="toolRuntimeInfo"></button>
            <button id="toolRuntimeExport"></button>
            <button id="toolRuntimeExportPackage"></button>
            <a id="toolRuntimeNewTab"></a>
            <button id="toolRuntimeClearData"></button>
          </div>
        </div>
      </div>
      <button type="button" class="bs-pullbar-tab" aria-expanded="false"></button>
    </div>
    <button id="toolRuntimeExportError"></button>
    <div id="toolRuntimeSaveError" hidden></div>
    <button id="toolRuntimeRetrySave"></button>
    <div id="marketFrameHost"></div>
  </div>
  <script>
    window.__ = function(k) { return k; };
    window.escAttr = function(s) { return String(s || ''); };
    window.BSDialog = {
      toast: function(msg) { window.__lastToast=msg; },
      offlineToast: function(msg, type, key) { window.__offlineToast={msg, type, key}; },
      confirm2: async function() { return true; }
    };
    window.BSActionDropdown = { close: function() {} };
    window.BookStarkToolAppearance = { html: function() { return ''; } };
    window.ToolMarketUI = { text: function(zh){return zh;}, esc: function(s) { return String(s || ''); }, marketReturn: function(u) { return u; }, errorText: function(e) { return String(e); }, modal: function() { return { open: false }; } };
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
  <script src="/static/js/pullbar.js"></script>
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
        firstBody: await r1.json(),
        s1: r1.status,
        q1: r1.headers.get('X-Offline-Queued'),
        s2: r2.status,
        uploadRejected,
        count,
        toasts: window.__toasts.filter(item => item.key === 'queued').length,
        events: window.__queueEvents.length,
      };
    });
    assert.equal(offlineResults.s1, 202);
    assert.equal(offlineResults.firstBody.offlineQueued, true);
    assert.notEqual(offlineResults.firstBody.code, 0, 'a queued operation is not a server success');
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

    // Large values survive both the runtime cache and the offline replay queue.
    assert.equal(await page.evaluate(async () => (await BookStarkMarketStore.snapshot(98)).values.doc), pretty);
    const readsBefore = runtimeReads;
    const inspectCache = () => page.evaluate(async () => {
      const store = BookStarkMarketStore;
      const tools = await store.cachedTools();
      const meta = await store.snapshot(98, { cachedOnly: true });
      return { ids: tools.map(t => t.id), offline: meta._offline,
        summaryOnly: tools.every(t => !('content' in t || 'values' in t || 'asset_base' in t)) };
    });
    assert.deepEqual(await inspectCache(), { ids: [98], offline: true, summaryOnly: true },
      'a directly opened tool is available without a previous market list');
    const otherMember = await context.newPage();
    await otherMember.goto(origin + '/other-member');
    assert.deepEqual(await otherMember.evaluate(() => BookStarkMarketStore.cachedTools()), []);
    await assert.rejects(otherMember.evaluate(() => BookStarkMarketStore.snapshot(98, { cachedOnly: true })), /offline_unavailable/);
    await otherMember.close();
    assert.equal(runtimeReads, readsBefore, 'cachedOnly must never contact the server, even while online');
    await page.evaluate(async value => {
      const s = BookStarkMarketStore;
      await s.writeData(98, 'r', 'i', 'set', 'doc', value);
      await s.writeData(98, 'r', 'i', 'set', 'tiny', 'ok');
    }, pretty + '  ');
    assert.equal(kv.doc, pretty + '  ');
    assert.equal(compressedWrites[0].gzip, true);
    assert.ok(compressedWrites[0].bytes < pretty.length / 10);
    assert.equal(compressedWrites[1].gzip, false);
    await context.setOffline(true);
    mode = 'offline';
    const cached = await page.evaluate(async value => {
      const s = BookStarkMarketStore;
      const before = (await s.snapshot(98)).values.doc;
      await s.writeData(98, 'r', 'i', 'set', 'doc', value);
      const after = (await s.snapshot(98, { cachedOnly: true })).values.doc;
      const db = await new Promise(resolve => {
        indexedDB.open('bookstark-tool-offline-v1').onsuccess = e => resolve(e.target.result);
      });
      const read = store => new Promise(resolve => {
        db.transaction(store).objectStore(store).getAll().onsuccess = e => resolve(e.target.result.find(x => x.toolId === 98));
      });
      const runtime = await read('runtimes'), pending = await read('queue');
      db.close();
      return { before, after, cacheSize: runtime.data.values.doc.byteLength, queueSize: pending.value.byteLength };
    }, pretty + '\n');
    assert.equal(cached.before, pretty + '  ');
    assert.equal(cached.after, pretty + '\n');
    assert.ok(cached.cacheSize < pretty.length / 10 && cached.queueSize < pretty.length / 10);
    mode = 'online';
    await context.setOffline(false);
    await page.evaluate(() => BookStarkMarketStore.flushOfflineQueue(98));
    assert.equal(kv.doc, pretty + '\n');
    assert.equal(compressedWrites.at(-1).gzip, true);
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount(98)), 0);

    // 4. Test AI draft confirmation & language switch & clearCaches('dynamic') DO NOT wipe tool offline queue!
    await page.evaluate(async () => {
      const cache = await caches.open('bookstark-tools-v1');
      await cache.put('/api/tool-assets/inst1/ep1/blocked.json', new Response('old copy'));
      const meta = {
        distribution: 'files',
        instance: 'inst1',
        asset_base: '/api/tool-assets/inst1/ep1/',
        entry: 'pages/index.html',
        content: '<script defer src="../app.js"></script><script src="../../other/app.js"></script><link href="../style.css">',
        package_files: ['lib/data.json', 'blocked.json', 'private.json', 'wrong.json', '../other/more.json'],
      };
      await BookStarkMarketStore.warmToolAssets(meta);
      await BookStarkMarketStore.warmToolAssets(meta);
      await BookStarkMarketStore.warmToolAssets({ ...meta, instance: 'other', package_files: ['mismatch.json'] });
    });
    const warmedKeys = await page.evaluate(async () => {
      const c = await caches.open('bookstark-tools-v1');
      return (await c.keys()).map((r) => new URL(r.url).pathname);
    });
    assert.ok(warmedKeys.includes('/api/tool-assets/inst1/ep1/lib/data.json'), 'warmToolAssets must cache package_files');
    assert.equal(revalidatedAssets, 1, 'only the owner-approved JSON copy can be revalidated');
    assert.ok(warmedKeys.includes('/api/tool-assets/inst1/ep1/app.js'), 'warmToolAssets must cache script src');
    assert.ok(warmedKeys.includes('/api/tool-assets/inst1/ep1/style.css'), 'nested entry links resolve relative to the entry');
    assert.ok(assetRequests.every(path => path.startsWith('/api/tool-assets/inst1/ep1/') && !path.endsWith('mismatch.json')),
      'scripts, CSS, and declared assets cannot warm another installation or epoch');
    assert.ok(!warmedKeys.some(path => /\/(blocked|private|wrong)\.json$/.test(path)),
      'no-store revokes old copies and private assets require the exact server grant');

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

    // Current online calls must never put credentials in IndexedDB. A pre-
    // upgrade row remains quarantined even under the same owner/revision.
    const onlineSecret = await page.evaluate(async () => {
      const s=BookStarkMarketStore;
      const invoke=(op)=>s.fileOperation(99,'rev1','inst1',{op,path:'fixture',value:'synthetic'});
      await invoke('secret_set');
      const readOK=(await invoke('secret_get'))==='synthetic';
      const stored=await new Promise((resolve,reject)=>{
        const open=indexedDB.open('bookstark-tool-offline-v1');
        open.onerror=reject;
        open.onsuccess=()=>{
          const db=open.result,tx=db.transaction(['resources','queue'],'readwrite');
          const resources=tx.objectStore('resources').count();
          tx.objectStore('queue').add({workspace:'member-17',toolId:99,kind:'file_op',revision:'rev1',instance:'inst1',operation:{op:'secret_set',path:'fixture',value:'synthetic'}});
          tx.oncomplete=()=>{db.close();resolve(resources.result);};tx.onabort=reject;
        };
      });
      await s.flushOfflineQueue(99);
      return {readOK,stored,pending:await s.pendingCount(99)};
    });
    assert.deepEqual(onlineSecret,{readOK:true,stored:0,pending:0});
    assert.equal(directSecretCalls,2,'no replay of older credential records');
    await context.setOffline(true);
    mode='offline';
    const rejected=await page.evaluate(async () => {
      const codes=[];
      for(const op of ['secret_get','secret_set','secret_remove']){
        try{await BookStarkMarketStore.fileOperation(99,'rev1','inst1',{op,path:'fixture',value:'synthetic'});}
        catch(error){codes.push(error.code);}
      }
      return codes;
    });
    assert.deepEqual(rejected,Array(3).fill('secret_online_required'));
    mode='online';
    await context.setOffline(false);

    // A reinstalled package uses the same tool ID, but neither its data nor
    // its files may inherit a previous installation's unsynced values.
    toolRevision = 'archived-revision';
    toolInstance = 'archived-installation';
    await page.evaluate(() => BookStarkMarketStore.snapshot(99));
    await context.setOffline(true);
    mode = 'offline';
    await page.evaluate(async () => {
      const s = BookStarkMarketStore;
      await s.writeData(99,'archived-revision','archived-installation','set','retired','draft');
      await s.file(99,'archived-revision','archived-installation','PUT','private.txt',new Uint8Array([1,2]).buffer);
    });
    toolReply = 202;
    mode = 'online';
    await context.setOffline(false);
    await page.evaluate(() => BookStarkMarketStore.flushOfflineQueue(99));
    assert.ok(toolProbes.length > 0 && toolProbes.every(v => v === '17'));
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount(99)),2, '202 is not a durable receipt');
    const sent = toolProbes.length;
    toolRevision = 'rev1';
    const checkReplaced = async () => {
      await page.evaluate(() => BookStarkMarketStore.list());
      assert.deepEqual((await inspectCache()).ids, [98], 'list excludes a superseded installation');
      await assert.rejects(page.evaluate(() => BookStarkMarketStore.snapshot(99, { cachedOnly: true })), /offline_unavailable/);
    };
    await checkReplaced();
    const upgraded = await page.evaluate(() => BookStarkMarketStore.snapshot(99));
    assert.equal(upgraded.values.retired,undefined,'new revision must not inherit old changes');
    toolInstance = 'inst1';
    await checkReplaced();
    toolRevision = 'archived-revision';
    const replacement = await page.evaluate(() => BookStarkMarketStore.snapshot(99));
    assert.equal(replacement.values.retired,undefined,'new installation must not inherit old changes');
    assert.equal(toolProbes.length,sent,'never replay quarantined changes at another installation');
    await context.setOffline(true);
    mode = 'offline';
    assert.equal(await page.evaluate(async () => {
      const s = BookStarkMarketStore;
      await s.writeData(99,'archived-revision','archived-installation','set','oldTab','kept');
      const values=(await s.snapshot(99)).values;
      const exists=await s.fileOperation(99,'archived-revision','inst1',{op:'exists',path:'private.txt'});
      return !exists && !values.oldTab && !values.retired;
    }),true,'stale tab cannot project old files or values onto new runtime');
    toolReply = 409;
    mode = 'online';
    await context.setOffline(false);
    await page.evaluate(() => BookStarkMarketStore.remove(99,'archived-revision','inst1',false));
    assert.equal(await page.evaluate(() => BookStarkMarketStore.pendingCount(99)),3,'removing the replacement must not delete older queued drafts');
    toolRevision = 'rev1';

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

    // 7. Session change clears secrets and locks, but cannot destroy unsynced writes/drafts.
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

    // Seed two already acknowledged, synthetic notes. Disabling this device
    // may remove only the currently unlocked owner's confirmed copies.
    await page.evaluate(() => new Promise((resolve,reject) => {
      const open = indexedDB.open('bookstark-local-v1');
      open.onerror = reject;
      open.onsuccess = () => {
        const db=open.result, tx=db.transaction('notes','readwrite');
        for (const id of [17,18]) tx.objectStore('notes').put({
          key:'n'+id, member_id:id, blog_id:id, version:1, blog_title:'fixture',
          blog_content:'confirmed note '+id, time:Date.now(), edit:'revision'
        });
        tx.oncomplete=()=>{db.close();resolve();};tx.onabort=reject;
      };
    }));
    // Retention and backup live in the precached local workspace. The /notes
    // route uses the server-rendered same-screen shell, absent from this fixture.
    const workspaceURL = origin + '/static/workspace.html';
    const settings = await context.newPage();
    await settings.goto(workspaceURL);
    await settings.locator('#bs-storage summary').click({timeout:5000});
    await settings.locator('#bs-retention').uncheck();
    await settings.locator('#bs-disabled').waitFor({state:'visible',timeout:5000});
    assert.equal(await settings.locator('body').getAttribute('data-local-state'),'ready','note opt-out should not lock tasks');
    await page.waitForFunction(async () => (await BookStarkLocal.read(true)).disabled);
    assert.equal(await page.evaluate(async () => (await BookStarkLocal.read()).notes.length),0);
    await settings.reload({waitUntil:'domcontentloaded'});
    await settings.locator('#bs-disabled').waitFor({state:'visible',timeout:5000});
    const others = await settings.evaluate(() => new Promise((resolve,reject) => {
      const open=indexedDB.open('bookstark-local-v1');
      open.onerror=reject;
      open.onsuccess=()=>{const db=open.result,read=db.transaction('notes').objectStore('notes').getAll();
        read.onsuccess=()=>{db.close();resolve(read.result.map(row=>row.member_id));};read.onerror=reject;};
    }));
    assert.deepEqual(others,[18]);
    await settings.locator('#bs-storage summary').click();
    await settings.locator('#bs-retention').check();
    await settings.locator('#bs-work').waitFor({state:'visible',timeout:5000});
    await settings.close();

    // A cache purge is not a logout. Test both the actual status center and
    // cold shell, not just a cache key: all private data comes from the outbox.
    await page.evaluate(async () => {
      await BookStarkLocal.save('local change remains after clearing cache');
      BookStarkOfflineStatus.mount('sync-panel');
      await BookStarkOfflineStatus.refresh();
    });
    await page.waitForFunction(() => document.querySelector('[data-offline-field="queueCount"]')?.textContent === '2 条');
    assert.match(await page.locator('[data-offline-field="queueList"]').innerText(), /私人速记 · 1 条待同步/);
    assert.equal(await page.locator('[data-offline-field="syncState"]').innerText(), '待同步');
    await page.evaluate(() => BookStarkPWA.clearCaches('all'));
    const cold = await context.newPage();
    await cold.goto(workspaceURL);
    await cold.locator('#bs-notes button').first().click({timeout:5000});
    assert.equal(await cold.locator('#bs-content').inputValue(), 'local change remains after clearing cache');
    assert.equal(await cold.evaluate(async () => (await BookStarkLocal.read(true)).pending), 1);
    await cold.locator('#bs-storage summary').click();
    await cold.locator('#bs-retention').click();
    await cold.waitForFunction(()=>document.querySelector('#bs-storage-message').textContent.includes('暂不能关闭'));
    assert.equal(await cold.locator('#bs-retention').isChecked(),true);
    const [backup] = await Promise.all([cold.waitForEvent('download',{timeout:5000}),cold.locator('#bs-backup').click()]);
    const content = JSON.parse(fs.readFileSync(await backup.path(),'utf8'));
    assert.deepEqual(content.notes.map(x=>x.blog_content),['local change remains after clearing cache']);
    assert(!JSON.stringify(content).includes('op_id'));
    assert.equal(await cold.evaluate(async () => (await BookStarkLocal.read(true)).pending),1);
    await cold.close();

    // Run full logout/login session cleanup
    await page.evaluate(() => window.BookStarkPWA.clearSessionCache());
    const afterSessionClear = await page.evaluate(async () => {
      const queueCount = await window.BSOfflineQueue.getQueueCount();
      const draftLS = localStorage.getItem('bookstark_draft_123');
      const pwdLS = localStorage.getItem('bookstark:blog-password:v1:123');
      const themeLS = localStorage.getItem('bookstark-theme');
      const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [];
      const raw = await new Promise((resolve,reject)=>{
        const request = indexedDB.open('bookstark-offline-queue');
        request.onsuccess=()=>{ const db=request.result, all=db.transaction('requests').objectStore('requests').getAll();
          all.onsuccess=()=>{db.close();resolve(all.result);}; all.onerror=reject; };
        request.onerror=reject;
      });
      return { queueCount, draftLS, pwdLS, themeLS, dbs, raw };
    });
    const toolQueue = await page.evaluate(() => new Promise((resolve,reject)=>{
      const open=indexedDB.open('bookstark-tool-offline-v1');
      open.onerror=reject;
      open.onsuccess=()=>{
        const db=open.result, tx=db.transaction(['runtimes','queue','resources'],'readonly');
        const requests=['runtimes','queue','resources'].map(name=>tx.objectStore(name).count());
        tx.oncomplete=()=>{db.close();resolve(requests.map(r=>r.result));};tx.onabort=reject;
      };
    }));
    assert.deepEqual(toolQueue,[0,4,0],'logout retains 3 tool drafts plus 1 quarantined credential op, without caching new credentials');
    assert.equal(directSecretCalls,2,'neither reconnect nor session maintenance replays credentials');
    assert.equal(afterSessionClear.queueCount, 0, 'locked sessions cannot read queued requests');
    assert.equal(afterSessionClear.raw.length, 1);
    assert.equal(afterSessionClear.raw[0].member_id, 17, 'preserve owner-bound work for original account');
    assert.equal(afterSessionClear.draftLS, 'secret draft', 'quarantine legacy draft rather than destroy it');
    assert.equal(afterSessionClear.pwdLS, null, 'clearSessionCache must clear remembered blog passwords');
    assert.equal(afterSessionClear.themeLS, 'dark', 'clearSessionCache must preserve non-sensitive UI theme');
    assert.ok(afterSessionClear.dbs.includes('bookstark-editor-drafts'), 'do not delete unsynced editor drafts');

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
    const pullTab = page.locator('#toolPullbar .bs-pullbar-tab');
    await pullTab.press('ArrowDown');
    await page.locator('#toolRuntimeFullscreen').click();
    assert.equal(await pullTab.getAttribute('aria-expanded'), 'false');
    await pullTab.press('Enter');
    await page.locator('#toolRuntimeExit').click();
    assert.equal(await pullTab.getAttribute('aria-expanded'), 'true');
    let mountText = '';
    for (let i = 0; i < 40; i++) {
      mountText = ((await offlineFrame.locator('#mount').textContent()) || '').trim();
      if (mountText.startsWith('{') || mountText.startsWith('ERR:')) break;
      await page.waitForTimeout(100);
    }
    const errorCode=await offlineFrame.locator('#mount').evaluate(async ()=>{
      try{await window.BookStark.secrets.set('fixture','synthetic');return 'unexpected';}
      catch(err){return err.code;}
    });
    assert.equal(errorCode,'secret_online_required');
    const notice = await page.evaluate(() => window.__offlineToast);
    assert.match(notice.msg,/凭据仅支持在线操作/);
    assert.equal(notice.type, 'warning');
    assert.equal(notice.key, 'unavailable');
    assert.equal(directSecretCalls,2,'sandbox must not replay or enqueue credential operations');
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
