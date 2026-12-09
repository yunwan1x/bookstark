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

async function waitForStatus(locator, expected, timeoutMs = 12000) {
  const deadline = Date.now() + timeoutMs;
  let last = '';
  while (Date.now() < deadline) {
    last = ((await locator.textContent()) || '').trim();
    if (last === expected) return last;
    if (last === '无法播放') throw new Error('Playback failed while waiting for ' + expected);
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error('Timed out waiting for ' + expected + '; last=' + JSON.stringify(last));
}

(async () => {
  const radioDir = path.join(REPO_ROOT, 'tools/radio/web');
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/host') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      const html = fs.readFileSync(path.join(radioDir, 'index.html'), 'utf8');
      const safeJson = JSON.stringify(html).replace(/</g, '\\u003c');
      // Seed legacy ngcdn001.cnr.cn URLs into a virtual localStorage proxy (just like tool-runner.js!)
      const legacyBootstrap = `
        (function() {
          const store = {
            bs_radio_state_v1: JSON.stringify({
              presets: [{
                id: 'cnr:zgzs', source: 'chinese', name: 'CNR 中国之声', codec: 'HLS',
                streams: ['https://ngcdn001.cnr.cn/live/zgzs/index.m3u8']
              }, null, null, null, null, null]
            }),
            bs_radio_cache_v1: JSON.stringify({
              chinese: [
                { id: 'cnr:zgzs', source: 'chinese', name: 'CNR 中国之声', codec: 'HLS', streams: ['https://ngcdn001.cnr.cn/live/zgzs/index.m3u8'] },
                { id: 'xm:blocked', source: 'chinese', name: 'Blocked Ximalaya', codec: 'HLS', streams: ['https://live.xmcdn.com/live/764/64.m3u8'] }
              ]
            })
          };
          Object.defineProperty(window, 'localStorage', {
            value: {
              getItem: k => Object.hasOwn(store, k) ? store[k] : null,
              setItem: (k, v) => { store[k] = String(v); },
              removeItem: k => { delete store[k]; },
              clear: () => { for (const k of Object.keys(store)) delete store[k]; }
            }
          });
        })();
      `;
      res.end(`<!doctype html><html><body>
        <iframe id="f" sandbox="allow-scripts allow-forms allow-downloads" style="width:1280px;height:800px"></iframe>
        <script>
          const origin = location.origin;
          const base = origin + '/assets/';
          const doc = new DOMParser().parseFromString(${safeJson}, 'text/html');
          const policy = doc.createElement('meta');
          policy.httpEquiv = 'Content-Security-Policy';
          policy.content = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob: " + base + " http: https: ws: wss:; style-src 'unsafe-inline' " + base + " http: https: ws: wss:; img-src data: blob: " + base + " http: https: ws: wss:; font-src data: " + base + " http: https: ws: wss:; media-src blob: data: " + base + " http: https: ws: wss:; connect-src " + base + " http: https: ws: wss:; form-action http: https:; frame-src 'none'; object-src 'none'";
          doc.head.prepend(policy);
          const boot = doc.createElement('script');
          boot.textContent = ${JSON.stringify(legacyBootstrap).replace(/</g, '\\u003c')};
          doc.head.insertBefore(boot, policy.nextSibling);
          const b = doc.createElement('base');
          b.href = base;
          doc.head.prepend(b);
          document.getElementById('f').srcdoc = '<!doctype html>' + doc.documentElement.outerHTML;
        </script>
      </body></html>`);
      return;
    }
    if (u.pathname.startsWith('/assets/')) {
      const fp = path.join(radioDir, u.pathname.slice('/assets/'.length));
      if (!fs.existsSync(fp)) { res.writeHead(404); res.end(); return; }
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Content-Type', fp.endsWith('.js') ? 'application/javascript' : fp.endsWith('.css') ? 'text/css' : 'text/html');
      fs.createReadStream(fp).pipe(res);
      return;
    }
    res.writeHead(404); res.end();
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });
  const page = await browser.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(e.message));

  try {
    await page.goto(origin + '/host', { waitUntil: 'networkidle' });
    const frame = page.frameLocator('#f');
    await frame.locator('.station-card').first().waitFor({ state: 'visible', timeout: 10000 });
    const iframe = page.frames()[1];

    // 1. Unit assertions on RadioSources normalization, migration, and blocked-host filtering
    const unitCheck = await iframe.evaluate(() => {
      const RS = window.RadioSources;
      const migrated = RS.normalizeStreamUrl('https://ngcdn001.cnr.cn/live/yyzs/index.m3u8');
      const blockedXm = RS.isKnownBlockedHlsUrl('https://live.xmcdn.com/live/764/64.m3u8');
      const blockedNg = RS.isKnownBlockedHlsUrl('https://ngcdn001.cnr.cn/live/unknownslug/index.m3u8');
      const allowedSat = RS.isKnownBlockedHlsUrl('https://satellitepull.cnr.cn/live/wxzgzs/playlist.m3u8');
      const evergreenHasNg = RS.CNR_EVERGREEN.some((s) => s.streams.some((u) => /ngcdn/i.test(u)));
      const savedState = JSON.parse(localStorage.getItem('bs_radio_state_v1') || '{}');
      return {
        migrated,
        blockedXm,
        blockedNg,
        allowedSat,
        evergreenHasNg,
        evergreenCount: RS.CNR_EVERGREEN.length,
        origin: location.origin,
      };
    });
    assert.equal(unitCheck.origin, 'null', 'must execute inside opaque BookStark sandbox iframe');
    assert.equal(unitCheck.migrated, 'https://satellitepull.cnr.cn/live/wxyyzs/playlist.m3u8');
    assert.equal(unitCheck.blockedXm, true);
    assert.equal(unitCheck.blockedNg, true);
    assert.equal(unitCheck.allowedSat, false);
    assert.equal(unitCheck.evergreenHasNg, false, 'CNR_EVERGREEN must not contain CORS-blocked ngcdn URLs');
    assert.ok(unitCheck.evergreenCount >= 11);

    // 2. Click Preset 1 (migrated from legacy ngcdn001.cnr.cn -> satellitepull.cnr.cn) -> must reach ON AIR!
    await frame.locator('.preset-slot').first().click();
    await waitForStatus(frame.locator('#tuner-status-text'), 'ON AIR');
    const cnr1Health = await frame.locator('#stream-health-text').textContent();
    console.log('Preset 1 (migrated CNR-1) -> ON AIR |', cnr1Health);

    // 3. Click CNR-2 经济之声 and CNR-3 音乐之声 and CRI 环球资讯 from grid -> all ON AIR!
    for (const name of ['CNR 经济之声', 'CNR 音乐之声', 'CRI 环球资讯广播']) {
      await frame.locator('.station-card', { hasText: name }).first().click();
      await waitForStatus(frame.locator('#tuner-status-text'), 'ON AIR');
      console.log(name, '-> ON AIR');
    }

    // 4. Switch to Language Learning -> RTHK 1 (HLS) & BBC World Service (MP3 CORS) -> ON AIR!
    await frame.locator('[data-view="language"]').first().click();
    await frame.locator('.station-card', { hasText: 'RTHK 1' }).first().waitFor({ state: 'visible', timeout: 10000 });
    await frame.locator('.station-card', { hasText: 'RTHK 1' }).first().click();
    await waitForStatus(frame.locator('#tuner-status-text'), 'ON AIR');
    console.log('RTHK 1 (HLS) -> ON AIR');

    await frame.locator('.station-card', { hasText: 'BBC World Service' }).first().click();
    await waitForStatus(frame.locator('#tuner-status-text'), 'ON AIR');
    console.log('BBC World Service (MP3 Hi-Fi) -> ON AIR');

    assert.equal(pageErrors.length, 0, 'unexpected page errors: ' + pageErrors.join('; '));
    console.log('PASS radio_hls_browser_test: legacy migration + CNR/CRI/RTHK HLS + BBC MP3 all playing in sandbox iframe.');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
