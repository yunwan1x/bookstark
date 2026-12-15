const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const cctvResolverSrc = fs.readFileSync(
  path.join(__dirname, '../../tools/live-tv/web/lib/cctv-resolver.js'),
  'utf8'
);
const transformLoaderSrc = fs.readFileSync(
  path.join(__dirname, '../../tools/live-tv/web/lib/live-transform-loader.js'),
  'utf8'
);

function encryptEmas(plain, dk, t) {
  const key = Buffer.from(dk.slice(0, 8) + t.slice(-8));
  const iv = Buffer.from(dk.slice(-8) + t.slice(0, 8));
  const cipher = crypto.createCipheriv('aes-128-cbc', key, iv);
  return Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]).toString('base64');
}

test('SuperliveCctv sends cache: no-store and decrypts primary + demote_urls fallbacks', async () => {
  const fetchCalls = [];
  const mbd = 'https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_mbd.m3u8?auth_key=1-mbd';
  const mhd = 'https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_mhd.m3u8?auth_key=1-mhd';
  const mud = 'https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_mud.m3u8?auth_key=1-mud';
  const dk = '17973195473196899';

  const context = vm.createContext({
    TextEncoder,
    TextDecoder,
    URL,
    AbortSignal,
    atob: s => Buffer.from(s, 'base64').toString('binary'),
    crypto: globalThis.crypto,
    fetch: async (url, init) => {
      fetchCalls.push({ url, init });
      const t = init.headers['x-emas-gw-t'];
      const payload = {
        data: {
          dk,
          live_room: {
            liveCameraList: [{
              pullUrlList: [{
                authResultUrl: [{
                  authUrl: encryptEmas(mbd, dk, t),
                  demote_urls: [
                    { authUrl: encryptEmas(mhd, dk, t) },
                    { authUrl: encryptEmas(mud, dk, t) },
                    { authUrl: encryptEmas('http://insecure.example/live.m3u8', dk, t) }
                  ]
                }]
              }]
            }]
          }
        }
      };
      return {
        ok: true,
        status: 200,
        json: async () => ({
          code: 0,
          response: Buffer.from(JSON.stringify(payload), 'utf8').toString('base64')
        })
      };
    }
  });
  vm.runInContext(cctvResolverSrc, context);

  const res = await context.SuperliveCctv.resolve('cctv://cctv1');
  assert.equal(fetchCalls.length, 1);
  assert.equal(fetchCalls[0].init.cache, 'no-store');
  assert.equal(res.url, mbd);
  assert.deepEqual(Array.from(res.fallbacks), [mhd, mud]);
  assert.equal(res.transform, null);
});

test('createRefreshingPlaylistLoader rotates auth_key proactively and recovers in-place on 403', async () => {
  let now = 1000;
  const loadedUrls = [];
  const nextResponses = [];

  class FakeBaseLoader {
    constructor() { this._used = false; }
    load(context, _config, callbacks) {
      if (this._used) throw new Error('Loader can only be used once.');
      this._used = true;
      loadedUrls.push(context.url);
      const outcome = nextResponses.shift() || { ok: true };
      queueMicrotask(() => {
        if (outcome.ok) {
          callbacks.onSuccess({ url: context.url, data: '#EXTM3U\n' }, {}, context, null);
        } else {
          callbacks.onError({ code: outcome.code, text: 'Forbidden' }, context, null, {});
        }
      });
    }
    abort() {}
    destroy() {}
  }

  const context = vm.createContext({
    URL,
    performance: { now: () => now }
  });
  vm.runInContext(transformLoaderSrc, context);

  const Hls = { DefaultConfig: { loader: FakeBaseLoader } };
  let tokenSeq = 1;
  const mkUrl = (variant, seq) =>
    `https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_${variant}.m3u8?auth_key=${seq}`;

  const refreshed = [];
  const PLoader = context.SuperliveTransforms.createRefreshingPlaylistLoader(Hls, {
    initialUrl: mkUrl('mbd', 1),
    refreshMs: 75000,
    resolveFresh: async () => {
      tokenSeq++;
      return {
        url: mkUrl('mbd', tokenSeq),
        fallbacks: [mkUrl('mhd', tokenSeq)]
      };
    },
    onRefresh: u => refreshed.push(u)
  });

  const runLoad = (url) => new Promise((resolve, reject) => {
    const loader = new PLoader({});
    loader.load(
      { type: 'level', url },
      {},
      {
        onSuccess: (res) => resolve(res.url),
        onError: (err) => reject(err)
      }
    );
  });

  // 1. Initial load uses token 1
  assert.equal(await runLoad(mkUrl('mbd', 1)), mkUrl('mbd', 1));

  // 2. Proactive background refresh triggers at +75s; next poll seamlessly uses token 2
  now += 76000;
  assert.equal(await runLoad(mkUrl('mbd', 1)), mkUrl('mbd', 1));
  await new Promise(r => setTimeout(r, 10));
  assert.equal(refreshed.length, 1);
  assert.equal(refreshed[0], mkUrl('mbd', 2));
  assert.equal(await runLoad(mkUrl('mbd', 1)), mkUrl('mbd', 2));

  // 3. Reactive 403 triggers immediate refresh to token 3 and succeeds in-place without error
  nextResponses.push({ ok: false, code: 403 }, { ok: true });
  const recoveredUrl = await runLoad(mkUrl('mbd', 1));
  assert.equal(recoveredUrl, mkUrl('mbd', 3));
  assert.equal(loadedUrls.at(-2), mkUrl('mbd', 2));
  assert.equal(loadedUrls.at(-1), mkUrl('mbd', 3));
});

test('createRefreshingPlaylistLoader propagates 403 when upstream returns same cached auth_key', async () => {
  const sameUrl = 'https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_mbd.m3u8?auth_key=cached';
  class FakeBaseLoader {
    load(context, _config, callbacks) {
      queueMicrotask(() => callbacks.onError({ code: 403, text: 'Forbidden' }, context, null, {}));
    }
    abort() {}
    destroy() {}
  }
  const context = vm.createContext({ URL, performance: { now: () => 0 } });
  vm.runInContext(transformLoaderSrc, context);
  const PLoader = context.SuperliveTransforms.createRefreshingPlaylistLoader(
    { DefaultConfig: { loader: FakeBaseLoader } },
    {
      initialUrl: sameUrl,
      resolveFresh: async () => ({
        url: sameUrl,
        fallbacks: ['https://live-play-hls.cctvnews.cctv.com/CCTVChannel/channel_cctv1_mhd.m3u8?auth_key=cached']
      })
    }
  );
  const loader = new PLoader({});
  const err = await new Promise((resolve) => {
    loader.load({ type: 'level', url: sameUrl }, {}, {
      onSuccess: () => resolve(null),
      onError: (response) => resolve(response)
    });
  });
  assert.equal(err?.code, 403);
});

test('createRefreshingPlaylistLoader with matchAnyPath rotates Yangshipin pathname tokens proactively and on 403', async () => {
  let now = 5000;
  const loadedUrls = [];
  const nextResponses = [];
  class FakeBaseLoader {
    constructor() { this._used = false; }
    load(context, _config, callbacks) {
      if (this._used) throw new Error('Loader can only be used once.');
      this._used = true;
      loadedUrls.push(context.url);
      const outcome = nextResponses.shift() || { ok: true };
      queueMicrotask(() => {
        if (outcome.ok) callbacks.onSuccess({ url: context.url, data: '#EXTM3U\n' }, {}, context, null);
        else callbacks.onError({ code: outcome.code, text: 'Forbidden' }, context, null, {});
      });
    }
    abort() {}
    destroy() {}
  }

  const context = vm.createContext({ URL, performance: { now: () => now } });
  vm.runInContext(transformLoaderSrc, context);

  const mkYsp = (tok, host = 'live-dtocnc-cdn.ysp.cctv.cn') =>
    `https://${host}/${tok}/2024078203_web.m3u8?from=player&guid=g_${tok}`;
  let seq = 1;
  const PLoader = context.SuperliveTransforms.createRefreshingPlaylistLoader(
    { DefaultConfig: { loader: FakeBaseLoader } },
    {
      initialUrl: mkYsp('TOK1'),
      refreshMs: 600000,
      matchAnyPath: true,
      resolveFresh: async () => {
        seq++;
        return { url: mkYsp(`TOK${seq}`, seq % 2 ? 'live-dtocnc-cdn.ysp.cctv.cn' : 'hlsliveali-cdn.ysp.cctv.cn') };
      }
    }
  );

  const runLoad = (url) => new Promise((resolve, reject) => {
    const loader = new PLoader({});
    loader.load({ type: 'level', url }, {}, { onSuccess: r => resolve(r.url), onError: reject });
  });

  assert.equal(await runLoad(mkYsp('TOK1')), mkYsp('TOK1'));
  now += 601000;
  assert.equal(await runLoad(mkYsp('TOK1')), mkYsp('TOK1'));
  await new Promise(r => setTimeout(r, 10));
  // Next poll uses rotated pathname + CDN host
  assert.equal(await runLoad(mkYsp('TOK1')), mkYsp('TOK2', 'hlsliveali-cdn.ysp.cctv.cn'));

  // Reactive 403 rotates again even when called with the previously rotated URL
  nextResponses.push({ ok: false, code: 403 }, { ok: true });
  assert.equal(await runLoad(mkYsp('TOK2', 'hlsliveali-cdn.ysp.cctv.cn')), mkYsp('TOK3', 'live-dtocnc-cdn.ysp.cctv.cn'));
});

test('all 19 CCTV channels prefer Yangshipin official primary and contain no dead CDN lines', () => {
  const catalog = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../tools/live-tv/web/lib/default-channels.json'), 'utf8')
  );
  const cctvIds = [
    '10001','10002','10003','10004','10005','10261','10006','10007','10008',
    '10009','10010','10011','10012','10013','10014','10015','10016','10017','10105'
  ];
  for (const id of cctvIds) {
    const ch = catalog.channels.find(c => c.id === id);
    assert.ok(ch, `missing channel ${id}`);
    assert.equal(ch.preferredSourceId, `${id}-ysp-official`, `${id} must prefer Yangshipin official`);
    assert.equal(ch.sources[0].id, `${id}-ysp-official`);
    for (const s of ch.sources) {
      const raw = String(s.url || s.original || '').toLowerCase();
      assert.ok(!/cdrmld|wscdns|volcfcdn|bdydns|kcdnvip/.test(raw), `${id} contains dead source ${raw}`);
    }
  }
});

test('Tool 302 app.js recovers in-place from HLS <video> MEDIA_ERR_DECODE without silent pause freeze', async () => {
  const { chromium } = require('playwright');
  const http = require('node:http');
  const webDir = path.join(__dirname, '../../tools/live-tv/web');
  const mime = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1');
    if (u.pathname === '/api/cctv-live/resolve') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ url: 'https://live.example.test/TOK1/cctv1_web.m3u8', fallbacks: [] }));
      return;
    }
    if (u.pathname === '/api/cctv-live/channels') {
      res.writeHead(200, { 'content-type': 'application/json' });
      fs.createReadStream(path.join(webDir, 'lib/default-channels.json')).pipe(res);
      return;
    }
    const rel = u.pathname === '/' ? 'index.html' : u.pathname.replace(/^\/+/, '');
    const fp = path.join(webDir, rel);
    if (!fs.existsSync(fp) || fs.statSync(fp).isDirectory()) { res.writeHead(404); res.end('404'); return; }
    res.writeHead(200, { 'content-type': mime[path.extname(fp)] || 'application/octet-stream' });
    fs.createReadStream(fp).pipe(res);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext();
    await context.addInitScript(() => {
      window.__mockLog = [];
      class MockHls {
        static isSupported() { return true; }
        static DefaultConfig = { loader: class { load() {} abort() {} destroy() {} } };
        static Events = {
          MANIFEST_PARSED: 'mp', LEVEL_SWITCHED: 'ls', LEVEL_LOADED: 'll', ERROR: 'err'
        };
        static ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
        constructor() { this.handlers = {}; this.levels = []; this.liveSyncPosition = 120; }
        on(ev, fn) { (this.handlers[ev] ||= []).push(fn); }
        emit(ev, data) { (this.handlers[ev] || []).forEach(fn => fn(ev, data)); }
        loadSource(url) { window.__mockLog.push(['loadSource', url]); }
        attachMedia(video) {
          this.video = video;
          window.__mockLog.push(['attachMedia']);
          setTimeout(() => {
            this.emit('mp', { levels: [{ height: 1080 }] });
            this.emit('ll', { details: { live: true } });
            video.dispatchEvent(new Event('playing'));
          }, 20);
        }
        recoverMediaError() {
          window.__mockLog.push(['recoverMediaError']);
          setTimeout(() => {
            this.video.dispatchEvent(new Event('canplay'));
          }, 20);
        }
        startLoad(pos, skip) { window.__mockLog.push(['startLoad', pos, Boolean(skip)]); }
        swapAudioCodec() { window.__mockLog.push(['swapAudioCodec']); }
        destroy() { window.__mockLog.push(['destroy']); }
      }
      Object.defineProperty(window, 'Hls', { configurable: true, get: () => MockHls, set: () => {} });
    });
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${srv.address().port}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__mockLog.some(x => x[0] === 'attachMedia'), { timeout: 10000 });
    await page.waitForTimeout(80);

    const res = await page.evaluate(async () => {
      const v = document.querySelector('video');
      let playCalls = 0;
      let isPaused = false;
      Object.defineProperty(v, 'paused', { configurable: true, get: () => isPaused });
      v.play = () => { playCalls++; isPaused = false; v.dispatchEvent(new Event('playing')); return Promise.resolve(); };
      // Simulate Chromium asynchronous MEDIA_ERR_DECODE pausing <video> and firing 'error' without Hls.Events.ERROR
      isPaused = true;
      Object.defineProperty(v, 'error', { configurable: true, get: () => ({ code: 3, message: 'PIPELINE_ERROR_DECODE' }) });
      v.dispatchEvent(new Event('error'));
      await new Promise(r => setTimeout(r, 120));
      return { playCalls, isPaused, log: window.__mockLog };
    });

    assert.ok(res.log.some(x => x[0] === 'recoverMediaError'), 'Must call hls.recoverMediaError() on <video> error');
    assert.ok(res.log.some(x => x[0] === 'startLoad' && x[1] === 120), 'Must jump live stream past bad packet');
    assert.ok(res.playCalls >= 1, 'Must call video.play() after canplay to resume playback');
    assert.equal(res.isPaused, false, 'Video must not stay silently paused after MEDIA_ERR_DECODE');
    assert.equal(res.log.filter(x => x[0] === 'destroy').length, 0, 'Must recover in-place without tearing down HLS');
  } finally {
    await browser.close();
    srv.close();
  }
});
