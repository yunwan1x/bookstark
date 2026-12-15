const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { chromium } = require('playwright');

const WEB_DIR = path.resolve(__dirname, '../../tools/live-tv/web');
const OUT_DIR = process.env.LIVE_TV_SHOTS || path.resolve(__dirname, '../../../artifacts/live-tv/e2e');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.webp': 'image/webp'
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      if (urlPath === '/api/cctv-live/resolve') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ url: 'https://example.invalid/mock-live.m3u8' }));
        return;
      }
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(WEB_DIR, rel);
      if (!full.startsWith(WEB_DIR) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function run() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });

  try {
    // Helper: create context with clean mock Hls/resolvers
    const createTestPage = async (viewport) => {
      const context = await browser.newContext({ viewport, deviceScaleFactor: 2 });
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (err) => errors.push(err.message));

      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith('http://127.0.0.1:') || url.startsWith('data:') || url.startsWith('blob:')) {
          if (url.endsWith('/lib/hls.min.js')) {
            // Serve our lightweight synthetic Hls mock so 4 streams paint real live frames instantly in headless Chromium
            return route.fulfill({
              status: 200,
              contentType: 'application/javascript',
              body: `
                (function () {
                  const PALETTES = [
                    ['#0d2247', '#1d4ed8'],
                    ['#0f2d2e', '#0d9488'],
                    ['#3b1224', '#dc2626'],
                    ['#291d0e', '#d97706'],
                    ['#1f1646', '#7c3aed'],
                    ['#0e2b1d', '#059669']
                  ];
                  let seq = 0;
                  function makeStream(label) {
                    const c = document.createElement('canvas');
                    c.width = 640; c.height = 360;
                    const ctx = c.getContext('2d');
                    const [c1, c2] = PALETTES[seq++ % PALETTES.length];
                    let frame = 0;
                    const paint = () => {
                      const g = ctx.createLinearGradient(0, 0, 640, 360);
                      g.addColorStop(0, c1); g.addColorStop(1, c2);
                      ctx.fillStyle = g; ctx.fillRect(0, 0, 640, 360);
                      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
                      for (let x = 0; x < 640; x += 64) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 360); ctx.stroke(); }
                      for (let y = 0; y < 360; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(640, y); ctx.stroke(); }
                      ctx.fillStyle = 'rgba(0,0,0,0.36)';
                      ctx.fillRect(60, 130, 520, 100);
                      ctx.fillStyle = '#fff';
                      ctx.font = 'bold 28px sans-serif';
                      ctx.textAlign = 'center';
                      ctx.fillText(label, 320, 178);
                      ctx.fillStyle = '#bfdbfe';
                      ctx.font = '15px monospace';
                      ctx.fillText('1080P · 50FPS · BROADCAST STREAM', 320, 210);
                      frame++;
                    };
                    paint();
                    const timer = setInterval(paint, 300);
                    const s = c.captureStream(8);
                    s._stop = () => clearInterval(timer);
                    return s;
                  }
                  class MockHls {
                    constructor() {
                      this._ev = {};
                      this.levels = [{ height: 1080, bitrate: 4800000 }, { height: 720, bitrate: 2400000 }];
                      this.autoLevelEnabled = true;
                      this.currentLevel = -1;
                    }
                    static isSupported() { return true; }
                    on(e, fn) { (this._ev[e] ||= []).push(fn); }
                    emit(e, d) { (this._ev[e] || []).forEach(fn => fn(e, d)); }
                    loadSource(u) { this._url = u; }
                    attachMedia(video) {
                      this._video = video;
                      const label = video.closest('.player-tile')?.querySelector('.tile-name')?.textContent || 'CCTV LIVE';
                      this._stream = makeStream(label);
                      video.srcObject = this._stream;
                      setTimeout(() => {
                        this.emit(MockHls.Events.MANIFEST_PARSED, { levels: this.levels });
                        this.emit(MockHls.Events.LEVEL_SWITCHED, { level: 0 });
                      }, 30);
                    }
                    destroy() {
                      if (this._stream) {
                        this._stream._stop?.();
                        this._stream.getTracks().forEach(t => t.stop());
                        this._stream = null;
                      }
                      if (this._video) this._video.srcObject = null;
                    }
                  }
                  MockHls.Events = { MANIFEST_PARSED: 'mp', LEVEL_SWITCHED: 'ls', ERROR: 'err' };
                  MockHls.ErrorTypes = { MEDIA_ERROR: 'mediaError', NETWORK_ERROR: 'networkError' };
                  window.Hls = MockHls;
                })();
              `
            });
          }
          if (url.endsWith('/lib/cctv-resolver.js')) {
            return route.fulfill({
              status: 200,
              contentType: 'application/javascript',
              body: `window.SuperliveCctv = { canResolve: (u) => String(u).startsWith('cctv://'), resolve: async (u) => ({ url: 'https://mock.local/' + encodeURIComponent(u) + '.m3u8', transform: null }) };`
            });
          }
          return route.continue();
        }
        if (url.includes('api.cntv.cn/epg/epginfo')) {
          const u = new URL(url);
          const code = u.searchParams.get('c') || 'cctv1';
          const nowSec = Math.floor(Date.now() / 1000);
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              [code]: {
                program: [
                  { t: '朝闻天下', st: nowSec - 3600, et: nowSec - 1800, showTime: '07:00' },
                  { t: `高清直播演播室 (${code.toUpperCase()})`, st: nowSec - 1000, et: nowSec + 2600, showTime: '09:00' },
                  { t: '新闻30分', st: nowSec + 2600, et: nowSec + 5400, showTime: '12:00' }
                ]
              }
            })
          });
        }
        return route.abort();
      });

      await page.goto(baseUrl, { waitUntil: 'networkidle' });
      await page.waitForFunction(() => window.LiveTVWall && window.LiveTVWall.getState().slots.length === 1);
      await page.waitForTimeout(350);
      return { context, page, errors };
    };

    /* ==================== 1. DESKTOP 1440x900 ==================== */
    console.log('Testing Desktop 1440x900...');
    {
      const { context, page, errors } = await createTestPage({ width: 1440, height: 900 });

      // Initial 1-view assertions
      const s1 = await page.evaluate(() => ({
        wall: window.LiveTVWall.getState(),
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        multiAudioHidden: document.getElementById('btn-multi-audio').hidden,
        pipTopVisible: !document.getElementById('btn-pip-top').hidden,
        pipHudVisible: !document.getElementById('btn-pip').hidden,
        tileCount: document.querySelectorAll('.player-tile').length
      }));
      assert.equal(s1.wall.layout, 1);
      assert.equal(s1.tileCount, 1);
      assert.equal(s1.overflow, false, 'Desktop 1-view should have no horizontal overflow');
      assert.equal(s1.multiAudioHidden, true, 'Multi-audio button hidden in 1-view');
      assert.equal(s1.pipTopVisible, true);
      assert.equal(s1.pipHudVisible, true);

      await page.screenshot({ path: path.join(OUT_DIR, '01_desktop_single.png') });

      // Switch to 2-view
      await page.click('#layout-controls button[data-layout="2"]');
      await page.waitForTimeout(450);

      const s2 = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.player-tile')].map(el => el.getBoundingClientRect());
        return {
          wall: window.LiveTVWall.getState(),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          multiAudioHidden: document.getElementById('btn-multi-audio').hidden,
          multiAudioCount: document.getElementById('multi-audio-count').textContent,
          hudSlotTag: document.getElementById('hud-slot-tag').textContent,
          tiles
        };
      });
      assert.equal(s2.wall.layout, 2);
      assert.equal(s2.wall.slots.length, 2);
      assert.notEqual(s2.wall.slots[0].channelId, s2.wall.slots[1].channelId, '2-view loads distinct channels');
      assert.equal(s2.multiAudioHidden, false, 'Multi-audio button visible in 2-view');
      assert.equal(s2.multiAudioCount, '1');
      assert.equal(s2.hudSlotTag, '画面 1');
      assert.equal(s2.overflow, false);
      assert.ok(s2.tiles[1].x > s2.tiles[0].x + 100, 'Desktop 2-view renders side-by-side');
      assert.ok(Math.abs(s2.tiles[1].y - s2.tiles[0].y) < 4, 'Desktop 2-view tiles aligned on same row');
      assert.equal(s2.wall.slots[1].muted, true, 'Non-focused tile starts muted in single-audio mode');

      await page.screenshot({ path: path.join(OUT_DIR, '02_desktop_2view.png') });

      // Focus tile 2 and switch its channel independently
      await page.click('.player-tile[data-slot="1"]');
      await page.waitForTimeout(250);
      const afterFocus2 = await page.evaluate(() => ({
        wall: window.LiveTVWall.getState(),
        hudSlotTag: document.getElementById('hud-slot-tag').textContent,
        stageTitle: document.getElementById('stage-channel-name').textContent
      }));
      assert.equal(afterFocus2.wall.activeSlot, 1);
      assert.equal(afterFocus2.hudSlotTag, '画面 2');
      assert.ok(afterFocus2.stageTitle.startsWith('[画面 2]'));

      // Toggle multi-audio ON (+) and verify both tiles unmuted
      await page.click('#btn-multi-audio');
      await page.waitForTimeout(150);
      const afterMultiOn = await page.evaluate(() => ({
        wall: window.LiveTVWall.getState(),
        count: document.getElementById('multi-audio-count').textContent
      }));
      assert.equal(afterMultiOn.wall.multiSound, true);
      assert.equal(afterMultiOn.count, '+');
      assert.equal(afterMultiOn.wall.slots[0].muted, false);
      assert.equal(afterMultiOn.wall.slots[1].muted, false);

      // Toggle individual tile 1 audio mute while multi-audio is ON
      await page.click('.player-tile[data-slot="0"] .tile-audio-btn');
      await page.waitForTimeout(100);
      const afterSoloMute = await page.evaluate(() => window.LiveTVWall.getState());
      assert.equal(afterSoloMute.slots[0].muted, true);
      assert.equal(afterSoloMute.slots[1].muted, false);

      // Toggle multi-audio back to single (1)
      await page.click('#btn-multi-audio');
      await page.waitForTimeout(100);
      const afterMultiOff = await page.evaluate(() => ({
        wall: window.LiveTVWall.getState(),
        count: document.getElementById('multi-audio-count').textContent
      }));
      assert.equal(afterMultiOff.wall.multiSound, false);
      assert.equal(afterMultiOff.count, '1');

      // Switch to 4-view
      await page.click('#layout-controls button[data-layout="4"]');
      await page.waitForTimeout(500);
      const s4 = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.player-tile')].map(el => el.getBoundingClientRect());
        return {
          wall: window.LiveTVWall.getState(),
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          slotPills: document.querySelectorAll('.ch-slot-pill').length,
          tiles
        };
      });
      assert.equal(s4.wall.layout, 4);
      assert.equal(s4.wall.slots.length, 4);
      assert.equal(new Set(s4.wall.slots.map(s => s.channelId)).size, 4, '4-view opens 4 distinct channels');
      assert.equal(s4.overflow, false);
      assert.ok(s4.slotPills >= 4, 'Sidebar shows slot pills for open wall channels');
      assert.ok(s4.tiles[1].x > s4.tiles[0].x + 100 && s4.tiles[2].y > s4.tiles[0].y + 80, '4-view forms 2x2 grid');

      // Focus tile 4 (index 3) and capture desktop 4-view screenshot
      await page.click('.player-tile[data-slot="3"]');
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(OUT_DIR, '03_desktop_4view.png') });

      // Test Document PiP (simulated top-level documentPictureInPicture API)
      const docPipResult = await page.evaluate(async () => {
        const fakePipDoc = document.implementation.createHTMLDocument('PiP');
        const listeners = {};
        const fakePipWin = {
          document: fakePipDoc,
          closed: false,
          addEventListener(ev, fn) { (listeners[ev] ||= []).push(fn); },
          close() {
            if (this.closed) return;
            this.closed = true;
            (listeners.pagehide || []).forEach(fn => fn());
          }
        };
        Object.defineProperty(window, 'documentPictureInPicture', {
          configurable: true,
          value: { requestWindow: async () => fakePipWin }
        });
        await window.LiveTVWall.togglePip();
        const inPip = {
          pipActive: window.LiveTVWall.getState().pipActive,
          docPipOpen: window.LiveTVWall.getState().docPipOpen,
          hasPlaceholder: Boolean(document.querySelector('.pip-placeholder')),
          placeholderHeading: document.querySelector('.pip-placeholder h3')?.textContent || '',
          gridInPip: Boolean(fakePipDoc.querySelector('#player-grid')),
          btnPressed: document.getElementById('btn-pip-top').getAttribute('aria-pressed')
        };
        return inPip;
      });
      assert.equal(docPipResult.pipActive, true);
      assert.equal(docPipResult.docPipOpen, true);
      assert.equal(docPipResult.hasPlaceholder, true);
      assert.ok(docPipResult.placeholderHeading.includes('4 画面'));
      assert.equal(docPipResult.gridInPip, true);
      assert.equal(docPipResult.btnPressed, 'true');

      await page.screenshot({ path: path.join(OUT_DIR, '04_desktop_pip_placeholder.png') });

      // Return from Document PiP by clicking placeholder button
      await page.click('.pip-placeholder .primary-btn');
      await page.waitForTimeout(200);
      const afterDocPipExit = await page.evaluate(() => ({
        pipActive: window.LiveTVWall.getState().pipActive,
        docPipOpen: window.LiveTVWall.getState().docPipOpen,
        gridRestored: Boolean(document.querySelector('#video-stage #player-grid')),
        btnPressed: document.getElementById('btn-pip-top').getAttribute('aria-pressed')
      }));
      assert.equal(afterDocPipExit.pipActive, false);
      assert.equal(afterDocPipExit.gridRestored, true);
      assert.equal(afterDocPipExit.btnPressed, 'false');

      // Test Video PiP fallback (when documentPictureInPicture unavailable/throws)
      const videoPipResult = await page.evaluate(async () => {
        Object.defineProperty(window, 'documentPictureInPicture', {
          configurable: true,
          value: { requestWindow: async () => { throw new Error('Not top-level'); } }
        });
        const activeVideo = document.querySelector('.player-tile.is-active video');
        let requested = false;
        let fakePipEl = null;
        Object.defineProperty(document, 'pictureInPictureEnabled', { configurable: true, get: () => true });
        Object.defineProperty(document, 'pictureInPictureElement', { configurable: true, get: () => fakePipEl });
        document.exitPictureInPicture = async () => {
          const prev = fakePipEl;
          fakePipEl = null;
          prev?.dispatchEvent(new Event('leavepictureinpicture'));
        };
        activeVideo.requestPictureInPicture = async () => {
          requested = true;
          fakePipEl = activeVideo;
          activeVideo.dispatchEvent(new Event('enterpictureinpicture'));
        };
        await window.LiveTVWall.togglePip();
        const entered = {
          requested,
          pipActive: window.LiveTVWall.getState().pipActive,
          btnPressed: document.getElementById('btn-pip').getAttribute('aria-pressed')
        };
        await window.LiveTVWall.togglePip();
        const exited = {
          pipActive: window.LiveTVWall.getState().pipActive,
          btnPressed: document.getElementById('btn-pip').getAttribute('aria-pressed')
        };
        return { entered, exited };
      });
      assert.equal(videoPipResult.entered.requested, true);
      assert.equal(videoPipResult.entered.pipActive, true);
      assert.equal(videoPipResult.entered.btnPressed, 'true');
      assert.equal(videoPipResult.exited.pipActive, false);
      assert.equal(videoPipResult.exited.btnPressed, 'false');

      // Verify shrinking 4 -> 1 while focused on slot 3 preserves slot 3's channel!
      const focusedChBeforeShrink = await page.evaluate(() => {
        const st = window.LiveTVWall.getState();
        return st.slots[st.activeSlot].channelId;
      });
      await page.click('#layout-controls button[data-layout="1"]');
      await page.waitForTimeout(250);
      const afterShrink = await page.evaluate(() => window.LiveTVWall.getState());
      assert.equal(afterShrink.layout, 1);
      assert.equal(afterShrink.slots.length, 1);
      assert.equal(afterShrink.slots[0].channelId, focusedChBeforeShrink, 'Shrinking to 1-view keeps focused slot channel');

      // Verify Management Studio pauses all mounted slots cleanly
      await page.click('#layout-controls button[data-layout="2"]');
      await page.waitForTimeout(300);
      await page.click('#btn-open-manage');
      await page.waitForTimeout(200);
      const pausedInManage = await page.evaluate(() => ({
        manageVisible: !document.getElementById('view-manage').hidden,
        allPaused: window.LiveTVWall.getState().slots.every(s => s.paused)
      }));
      assert.equal(pausedInManage.manageVisible, true);
      assert.equal(pausedInManage.allPaused, true);
      await page.click('#btn-manage-back');

      assert.deepEqual(errors, [], `Desktop uncaught errors: ${errors.join('; ')}`);
      await context.close();
    }

    /* ==================== 2. MOBILE PORTRAIT 390x844 ==================== */
    console.log('Testing Mobile Portrait 390x844...');
    {
      const { context, page, errors } = await createTestPage({ width: 390, height: 844 });

      const m1 = await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > window.innerWidth,
        topbarOverflow: document.querySelector('.topbar').scrollWidth > window.innerWidth,
        layoutVisible: document.getElementById('layout-controls').getBoundingClientRect().width > 40,
        pipVisible: document.getElementById('btn-pip-top').getBoundingClientRect().width > 20
      }));
      assert.equal(m1.overflow, false, 'Mobile 1-view 0 horizontal overflow');
      assert.equal(m1.topbarOverflow, false, 'Mobile topbar fits cleanly at 390px');
      assert.equal(m1.layoutVisible, true);
      assert.equal(m1.pipVisible, true);

      // Mobile 2-view -> vertical stack
      await page.click('#layout-controls button[data-layout="2"]');
      await page.waitForTimeout(450);
      const m2 = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.player-tile')].map(el => el.getBoundingClientRect());
        const activeBtnBg = getComputedStyle(document.querySelector('#layout-controls button[data-layout="2"]')).backgroundColor;
        const hud = document.getElementById('player-hud');
        const hudRect = hud.getBoundingClientRect();
        const fsRect = document.getElementById('btn-fullscreen').getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          topbarOverflow: document.querySelector('.topbar').scrollWidth > window.innerWidth,
          hudOverflow: hud.scrollWidth > hud.clientWidth + 1,
          fsFitsInsideHud: fsRect.right <= hudRect.right + 1,
          stageTitle: document.getElementById('stage-channel-name').textContent,
          tiles,
          activeBtnBg
        };
      });
      assert.equal(m2.overflow, false, 'Mobile 2-view 0 horizontal overflow');
      assert.equal(m2.topbarOverflow, false, 'Mobile 2-view topbar fits with multi-audio button');
      assert.equal(m2.hudOverflow, false, 'Mobile 2-view HUD fits cleanly inside 390px without clipping');
      assert.equal(m2.fsFitsInsideHud, true, 'Mobile 2-view fullscreen button stays inside HUD');
      assert.ok(m2.stageTitle.startsWith('[画面 1]'), 'Footer immediately shows focused slot prefix on 2-view');
      assert.ok(m2.tiles[1].y > m2.tiles[0].y + 80, 'Mobile portrait 2-view stacks vertically');
      assert.ok(Math.abs(m2.tiles[1].x - m2.tiles[0].x) < 4, 'Mobile portrait 2-view aligned left');
      assert.equal(m2.activeBtnBg, 'rgb(59, 130, 246)', 'Active pill retains accent blue even while hovered');

      await page.screenshot({ path: path.join(OUT_DIR, '05_mobile_portrait_2view.png') });

      // Mobile 4-view -> 2x2 grid
      await page.click('#layout-controls button[data-layout="4"]');
      await page.waitForTimeout(450);
      await page.click('.player-tile[data-slot="1"]');
      await page.waitForTimeout(200);
      const m4 = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.player-tile')].map(el => el.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          activeSlot: window.LiveTVWall.getState().activeSlot,
          tiles
        };
      });
      assert.equal(m4.overflow, false, 'Mobile 4-view 0 horizontal overflow');
      assert.equal(m4.activeSlot, 1);
      assert.ok(m4.tiles[1].x > m4.tiles[0].x + 80 && m4.tiles[2].y > m4.tiles[0].y + 50, 'Mobile 4-view renders 2x2 grid');

      await page.screenshot({ path: path.join(OUT_DIR, '06_mobile_portrait_4view.png') });

      assert.deepEqual(errors, [], `Mobile portrait uncaught errors: ${errors.join('; ')}`);
      await context.close();
    }

    /* ==================== 3. MOBILE LANDSCAPE 844x390 ==================== */
    console.log('Testing Mobile Landscape 844x390...');
    {
      const { context, page, errors } = await createTestPage({ width: 844, height: 390 });
      await page.click('#layout-controls button[data-layout="2"]');
      await page.waitForTimeout(450);
      const ml2 = await page.evaluate(() => {
        const tiles = [...document.querySelectorAll('.player-tile')].map(el => el.getBoundingClientRect());
        return {
          overflow: document.documentElement.scrollWidth > window.innerWidth,
          tiles
        };
      });
      assert.equal(ml2.overflow, false, 'Mobile landscape 2-view 0 horizontal overflow');
      assert.ok(ml2.tiles[1].x > ml2.tiles[0].x + 120, 'Mobile landscape 2-view renders side-by-side');
      assert.ok(Math.abs(ml2.tiles[1].y - ml2.tiles[0].y) < 4, 'Mobile landscape 2-view tiles on same row');

      await page.screenshot({ path: path.join(OUT_DIR, '07_mobile_landscape_2view.png') });
      assert.deepEqual(errors, [], `Mobile landscape uncaught errors: ${errors.join('; ')}`);
      await context.close();
    }

    console.log('Testing the TV room with synthetic live frames...');
    {
      const {context,page,errors} = await createTestPage({width:1440,height:900});
      page.setDefaultTimeout(6500);
      const shot = async file => {
        await page.mouse.move(0,0);
        await page.waitForTimeout(170);
        await page.screenshot({path:path.join(OUT_DIR, 'room-' + file + '.png'),scale:'css'});
      };
      const wall = () => page.evaluate(() => LiveTVWall.getState());
      const first = (await wall()).slots[0].channelId;
      const video = await page.locator('video').first().elementHandle();
      await page.click('#btn-room');
      await page.waitForSelector('html[data-voxel] #room-remote');
      assert.equal(await video.evaluate(el=>el.isConnected && !el.paused), true);
      const box = await page.locator('#video-stage').boundingBox();
      assert.ok(Math.abs(box.width / box.height - 16 / 9) < .005);
      assert.equal(await video.evaluate(el=>getComputedStyle(el).objectFit), 'contain');
      assert.ok(await page.locator('#player-hud').evaluate(el=>el.scrollWidth <= el.clientWidth + 1));
      await shot('01-set');
      await page.click('#room-remote');
      await page.click('#room-down');
      const next = await page.getAttribute('.channel-row.cued','data-channel');
      assert.notEqual(next, first);
      assert.equal((await wall()).slots[0].channelId, first, 'Tuning alone must not request the next stream');
      await shot('02-handset');
      await page.click('#room-ok');
      await page.waitForFunction(id=>LiveTVWall.getState().slots[0].channelId===id, next);
      await page.click('#room-remote');
      await page.click('#room-star');
      assert.equal(await page.getAttribute('#btn-fav','aria-pressed'),'true');
      await page.click('#room-louder');
      await page.click('#room-mute');
      assert.equal((await wall()).slots[0].muted,true);
      await page.click('#room-louder');
      assert.equal((await wall()).slots[0].muted,false);
      await page.fill('#channel-search','No matches xyz');
      assert.equal(await page.isDisabled('#room-ok'),true);
      await page.fill('#channel-search','');
      await page.keyboard.press('Escape');
      await page.click('#room-guide');
      await page.waitForSelector('#epg-body .epg-item.current');
      await shot('03-paper');
      await page.click('#btn-epg-close');
      await page.keyboard.press('r');
      await page.keyboard.press('ArrowUp');
      await page.keyboard.press('Enter');
      assert.equal((await wall()).slots[0].channelId, first);
      await page.click('#room-globe');
      await page.waitForSelector('#channel-list .empty-tip');
      assert.equal(await page.isDisabled('#room-ok'),true);
      await page.click('[data-scope=cctv]');
      await page.click('#room-close');
      await page.keyboard.press('4');
      await page.waitForFunction(()=>LiveTVWall.getState().slots.every(s=>!s.paused));
      await shot('04-wall');
      await page.click('#btn-room');
      assert.equal((await wall()).slots.length,4);
      assert.equal(await page.isVisible('.topbar #desktop-scope-tabs'),true);
      await page.click('#btn-room');
      await page.keyboard.press('1');
      for (const [width,height] of [[390,844],[320,568],[844,390],[1024,768]]) {
        await page.setViewportSize({width,height});
        await shot(String(width));
        assert.ok(await page.locator('#player-hud').evaluate(el=>el.scrollWidth <= el.clientWidth + 1), 'Player controls fit ' + width);
        assert.equal(await page.evaluate(()=>document.querySelector('.topbar').scrollWidth <= innerWidth),true);
        await page.click('#room-remote');
        await page.locator('#room-ok').scrollIntoViewIfNeeded();
        await shot(width + '-remote');
        await page.keyboard.press('Escape');
      }
      assert.deepEqual(errors, []);
      await context.close();
    }
    console.log('ALL LIVE-TV MULTI-VIEW & PIP BROWSER TESTS PASSED!');
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
