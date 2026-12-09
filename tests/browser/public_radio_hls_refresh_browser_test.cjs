const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const REPO_ROOT = require('./repo-root.cjs');
const OUT_DIR = path.resolve(REPO_ROOT, '../artifacts/public-radio');

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      srv.close(() => resolve(port));
    });
    srv.on('error', reject);
  });
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await new Promise(r => setTimeout(r, 150));
  }
  throw new Error('Server did not start in time: ' + url);
}

function makeSilentWav(seconds = 3) {
  const sampleRate = 8000;
  const numBytes = sampleRate * 2 * seconds;
  const wav = Buffer.alloc(44 + numBytes);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(sampleRate, 24);
  wav.writeUInt32LE(sampleRate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(numBytes, 40);
  return wav;
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bs-public-radio-'));
  const binPath = path.join(tmpDir, 'bookstark-test');
  const dbPath = path.join(tmpDir, 'test.db');
  const port = await getFreePort();
  const origin = `http://127.0.0.1:${port}`;

  console.log('Building dev test binary...');
  execFileSync('go', ['build', '-tags', 'dev', '-o', binPath, '.'], { cwd: REPO_ROOT, stdio: 'inherit' });

  const proc = spawn(binPath, [dbPath], {
    cwd: REPO_ROOT,
    env: { ...process.env, PORT: String(port), BOOKSTARK_PORT: String(port), DB_PATH: dbPath, GIN_MODE: 'release' },
    stdio: ['ignore', 'pipe', 'pipe']
  });
  let logs = '';
  proc.stdout.on('data', d => { logs += d.toString(); });
  proc.stderr.on('data', d => { logs += d.toString(); });

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    await waitForServer(`${origin}/shares`);
    const wav = makeSilentWav(4);

    const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1440, height: 960 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));

    let hlsScriptLoads = 0;
    const byUuidCalls = [];
    const searchCalls = [];

    // Intercept hls.min.js with a clean MSE/audio mock so HLS playback is verified deterministically
    await page.route('**/static/tv-preview/hls.min.js*', route => {
      hlsScriptLoads++;
      return route.fulfill({
        status: 200,
        contentType: 'application/javascript',
        body: `
          window.__hlsLog = window.__hlsLog || [];
          class MockHls {
            constructor(cfg) { this.cfg = cfg; this._ev = {}; this._url = ''; this._audio = null; }
            static isSupported() { return true; }
            on(ev, fn) { (this._ev[ev] ||= []).push(fn); }
            emit(ev, data) { (this._ev[ev] || []).forEach(fn => fn(ev, data)); }
            loadSource(url) {
              this._url = url;
              window.__hlsLog.push({ op: 'loadSource', url });
            }
            attachMedia(el) {
              this._audio = el;
              window.__hlsLog.push({ op: 'attachMedia', url: this._url });
              if (this._url.includes('dead-hls.example')) {
                setTimeout(() => this.emit(MockHls.Events.ERROR, { fatal: true, type: MockHls.ErrorTypes.NETWORK_ERROR }), 30);
                return;
              }
              el.src = 'https://mock-audio.example/hls-decoded.wav';
              setTimeout(() => this.emit(MockHls.Events.MANIFEST_PARSED, {}), 30);
            }
            recoverMediaError() { window.__hlsLog.push({ op: 'recoverMediaError', url: this._url }); }
            destroy() { window.__hlsLog.push({ op: 'destroy', url: this._url }); }
          }
          MockHls.Events = { MANIFEST_PARSED: 'hlsManifestParsed', ERROR: 'hlsError' };
          MockHls.ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
          window.Hls = MockHls;
        `
      });
    });

    await page.route('https://mock-audio.example/**', route => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));
    await page.route('https://fresh-radio.example/**', route => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));
    await page.route('https://stale-radio.example/**', route => route.fulfill({ status: 404, body: 'gone' }));
    await page.route('https://stream.srg-ssr.ch/**', route => route.fulfill({ status: 200, contentType: 'audio/wav', body: wav }));

    await page.route('https://*.api.radio-browser.info/**', route => {
      const u = new URL(route.request().url());
      if (u.pathname.includes('/json/stations/byuuid')) {
        const uuid = u.searchParams.get('uuids');
        byUuidCalls.push(uuid);
        if (uuid === 'uuid-stale-mp3') {
          return route.fulfill({
            json: [{
              stationuuid: 'uuid-stale-mp3',
              name: 'Auto Heal FM',
              url_resolved: 'https://fresh-radio.example/healed.mp3',
              countrycode: 'CN',
              tags: 'news',
              codec: 'MP3',
              hls: 0
            }]
          });
        }
        return route.fulfill({ json: [] });
      }
      if (u.pathname.includes('/json/stations/search')) {
        searchCalls.push(u.search);
        const name = u.searchParams.get('name') || '';
        if (name.includes('Legacy Saved FM')) {
          return route.fulfill({
            json: [{
              stationuuid: 'uuid-legacy-recovered',
              name: 'Legacy Saved FM',
              url_resolved: 'https://fresh-radio.example/legacy-healed.mp3',
              countrycode: 'CN',
              tags: 'pop',
              codec: 'MP3',
              hls: 0
            }]
          });
        }
        if (name.includes('CNR')) {
          return route.fulfill({
            json: [
              // Legacy ngcdn slug should normalize to satellitepull + match preset
              { stationuuid: 'u-cnr1', name: 'CNR1 Legacy', url_resolved: 'https://ngcdn001.cnr.cn/live/zgzs/index.m3u8', countrycode: 'CN', tags: 'news', codec: 'HLS', hls: 1 },
              // Valid third-party HLS station must NOT be dropped
              { stationuuid: 'u-hls1', name: 'Shanghai News HLS', url_resolved: 'https://fresh-radio.example/shanghai.m3u8', countrycode: 'CN', tags: 'news', codec: 'AAC', hls: 1 },
              // Blocked Ximalaya hotlink HLS must be filtered out
              { stationuuid: 'u-xm1', name: 'Blocked Ximalaya', url_resolved: 'https://live.xmcdn.com/live/123/64.m3u8', countrycode: 'CN', tags: 'talk', codec: 'HLS', hls: 1 },
              // Unmapped ngcdn host must be filtered out
              { stationuuid: 'u-ng2', name: 'Blocked Unmapped NGCDN', url_resolved: 'https://ngcdn001.cnr.cn/live/unknownslug/index.m3u8', countrycode: 'CN', tags: 'news', codec: 'HLS', hls: 1 }
            ]
          });
        }
        return route.fulfill({ json: [] });
      }
      return route.fulfill({ json: [] });
    });

    // 1. Load public plaza page & verify defaults + lazy loading + no full-radio footer link
    await page.goto(`${origin}/shares`, { waitUntil: 'networkidle' });
    assert.equal(hlsScriptLoads, 0, 'hls.min.js must NOT be loaded before clicking Play');
    assert.equal(await page.locator('.public-radio-footer').count(), 0, 'Full radio footer link must be removed');
    assert.equal(await page.locator('#publicRadioCurrent').textContent(), 'CNR 中国之声', 'Default station should be CNR 中国之声');

    await page.locator('#publicRadioNameTab').click();
    const presetTexts = await page.locator('#publicRadioPresets .list-row-title').allTextContents();
    assert.deepEqual(presetTexts, [
      'CNR 中国之声',
      'CNR 音乐之声',
      'CNR 经济之声',
      'CRI 环球资讯',
      'Swiss Classic',
      'Swiss Jazz',
      'Swiss Pop'
    ]);

    // 2. Click Play on default Chinese HLS station -> lazy loads hls.min.js and plays!
    await page.locator('#publicRadioPlay').click();
    await page.waitForFunction(() => document.getElementById('publicRadioStatus').textContent.includes('正在播放'));
    assert.equal(hlsScriptLoads, 1, 'hls.min.js loaded on demand once');
    const hlsLog = await page.evaluate(() => window.__hlsLog);
    assert.ok(hlsLog.some(e => e.op === 'loadSource' && e.url === 'https://satellitepull.cnr.cn/live/wxzgzs/playlist.m3u8'));

    // Capture desktop screenshot of right-side radio panel playing CNR 中国之声
    await page.locator('.public-radio').screenshot({ path: path.join(OUT_DIR, '01_desktop_radio_panel_cnr.png') });

    // Pause -> destroys HLS cleanly
    await page.locator('#publicRadioPlay').click();
    await page.waitForFunction(() => document.getElementById('publicRadioPlay').getAttribute('aria-pressed') === 'false');
    const hlsLogAfterStop = await page.evaluate(() => window.__hlsLog);
    assert.ok(hlsLogAfterStop.some(e => e.op === 'destroy'), 'Stopping HLS station destroys hls.js instance');

    // 3. Search Radio Browser for HLS stations: verify HLS accepted, legacy ngcdn migrated, blocked hosts filtered
    await page.locator('#publicRadioQuery').fill('CNR');
    await page.locator('#publicRadioQuery').press('Enter');
    await page.locator('#publicRadioResults .public-radio-result').first().waitFor({ state: 'visible' });
    const searchResultNames = await page.locator('#publicRadioResults .list-row-title').allTextContents();
    assert.ok(searchResultNames.includes('Shanghai News HLS'), 'Desktop Chrome accepts Radio Browser HLS stations');
    assert.ok(!searchResultNames.includes('Blocked Ximalaya'), 'Blocked Ximalaya HLS host is filtered');
    assert.ok(!searchResultNames.includes('Blocked Unmapped NGCDN'), 'Unmapped ngcdn host is filtered');
    assert.ok(searchResultNames.includes('CNR 中国之声'), 'Legacy ngcdn zgzs normalized to canonical CNR 中国之声 preset');

    // 4. Stale favorite auto-refresh by stationuuid
    await page.evaluate(() => {
      const stale = {
        id: 'catalog:https://stale-radio.example/dead.mp3',
        uuid: 'uuid-stale-mp3',
        name: 'Auto Heal FM',
        url: 'https://stale-radio.example/dead.mp3',
        country: 'CN',
        tags: 'news',
        hls: false,
        codec: 'MP3'
      };
      localStorage.setItem('bookstark:radio-favorites:v1', JSON.stringify({ version: 1, stations: [stale] }));
      localStorage.setItem('bookstark:public-radio', JSON.stringify({ station: stale.id, selected: stale, volume: 0.5 }));
    });
    await page.reload({ waitUntil: 'networkidle' });
    assert.equal(await page.locator('#publicRadioCurrent').textContent(), 'Auto Heal FM');
    assert.equal(await page.locator('#publicRadioFavoriteCount').textContent(), '1');

    await page.locator('#publicRadioPlay').click();
    await page.waitForFunction(() => document.getElementById('publicRadioStatus').textContent.includes('正在播放'), { timeout: 8000 });
    assert.deepEqual(byUuidCalls, ['uuid-stale-mp3'], 'Failed favorite queried Radio Browser by stationuuid');

    const healedState = await page.evaluate(() => ({
      audioSrc: document.getElementById('publicRadioAudio').src,
      favs: JSON.parse(localStorage.getItem('bookstark:radio-favorites:v1')),
      saved: JSON.parse(localStorage.getItem('bookstark:public-radio'))
    }));
    assert.equal(healedState.audioSrc, 'https://fresh-radio.example/healed.mp3');
    assert.equal(healedState.favs.stations.length, 1);
    assert.equal(healedState.favs.stations[0].url, 'https://fresh-radio.example/healed.mp3', 'Favorite URL updated in localStorage');
    assert.equal(healedState.saved.selected.url, 'https://fresh-radio.example/healed.mp3', 'Last played URL updated in localStorage');

    // Stop before next test
    await page.locator('#publicRadioPlay').click();

    // 5. Legacy favorite (saved BEFORE uuid existed) auto-refresh by name
    await page.evaluate(() => {
      const legacy = {
        id: 'catalog:https://stale-radio.example/legacy.mp3',
        name: 'Legacy Saved FM',
        url: 'https://stale-radio.example/legacy.mp3',
        country: 'CN',
        tags: 'pop'
      };
      localStorage.setItem('bookstark:radio-favorites:v1', JSON.stringify({ version: 1, stations: [legacy] }));
      localStorage.setItem('bookstark:public-radio', JSON.stringify({ station: legacy.id, selected: legacy, volume: 0.5 }));
    });
    await page.reload({ waitUntil: 'networkidle' });
    await page.locator('#publicRadioPlay').click();
    await page.waitForFunction(() => document.getElementById('publicRadioStatus').textContent.includes('正在播放'), { timeout: 8000 });

    const legacyHealed = await page.evaluate(() => ({
      audioSrc: document.getElementById('publicRadioAudio').src,
      favs: JSON.parse(localStorage.getItem('bookstark:radio-favorites:v1'))
    }));
    assert.equal(legacyHealed.audioSrc, 'https://fresh-radio.example/legacy-healed.mp3');
    assert.equal(legacyHealed.favs.stations[0].url, 'https://fresh-radio.example/legacy-healed.mp3');
    assert.equal(legacyHealed.favs.stations[0].uuid, 'uuid-legacy-recovered', 'Recovered stationuuid backfilled into favorite');
    await page.locator('#publicRadioPlay').click();

    // 6. Mobile 390px visual check (0 overflow)
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('#publicRadioNameTab').click();
    const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    assert.equal(mobileOverflow, false, 'Mobile 390px has zero horizontal overflow');
    await page.locator('.public-radio').screenshot({ path: path.join(OUT_DIR, '02_mobile_radio_panel_presets.png') });

    assert.deepEqual(errors, [], `Uncaught page errors: ${errors.join('; ')}`);
    await context.close();
    console.log('ALL PUBLIC RADIO HLS & AUTO-REFRESH BROWSER TESTS PASSED!');
  } catch (err) {
    console.error('Server logs:\n', logs);
    throw err;
  } finally {
    await browser.close();
    proc.kill('SIGTERM');
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch(err => {
  console.error(err);
  process.exit(1);
});
