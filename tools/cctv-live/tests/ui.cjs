'use strict';
// Run against the packaged article in isolated contexts. No requests leave the browser.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const html = fs.readFileSync(process.argv[2], 'utf8');
const filter = process.argv.slice(3);
const origin = 'https://tv.test';
const cases = [];
function test(name, w, h, touch, run) {
  if (!filter.length || filter.includes(name)) cases.push({ name, w, h, touch, run });
}

async function swipe(p, x1, y1, x2, y2) {
  const client = await p.context().newCDPSession(p);
  try {
    for (let i = 0; i <= 6; i++) {
      const x = Math.round(x1 + ((x2 - x1) * i) / 6),
        y = Math.round(y1 + ((y2 - y1) * i) / 6);
      await client.send('Input.dispatchTouchEvent', {
        type: i ? 'touchMove' : 'touchStart',
        touchPoints: [{ x, y }],
      });
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } finally {
    await client.detach();
  }
}
async function runCase(browser, { name, w, h, touch, run }) {
  const c = await browser.newContext({
    viewport: { width: w, height: h },
    isMobile: touch,
    hasTouch: touch,
    locale: 'zh-CN',
    serviceWorkers: 'block',
  });
  const p = await c.newPage();
  p.setDefaultTimeout(3500);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  let epg = 0;
  await c.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.origin === origin && u.pathname === '/237.html')
      return route.fulfill({ body: html, contentType: 'text/html; charset=utf-8' });
    if (u.hostname === 'api.cntv.cn' && u.pathname.includes('/epg/')) {
      if (++epg === 1) return route.abort('failed');
      const now = Math.floor(Date.now() / 1000);
      return route.fulfill({
        json: { [u.searchParams.get('c')]: { program: [{ t: '测试节目', st: now - 2, et: now + 900 }] } },
        headers: { 'Access-Control-Allow-Origin': '*' },
      });
    }
    if (name === 'slow-catalog' && u.pathname === '/api/cctv-live/channels') return;
    return route.abort();
  });
  const loc = (s) => p.locator(s).first();
  const hit = async (s) =>
    assert.equal(
      await loc(s).evaluate((el) => {
        const b = el.getBoundingClientRect();
        return (
          b.width > 0 &&
          b.height > 0 &&
          b.left >= -1 &&
          b.right <= innerWidth + 1 &&
          b.top >= -1 &&
          b.bottom <= innerHeight + 1 &&
          el.contains(document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2))
        );
      }),
      true,
      'Not reachable ' + s,
    );
  const tap = (s) => (touch ? loc(s).tap() : loc(s).click());
  const shot = async (label) => {
    if (!process.env.TV_SHOTS) return;
    fs.mkdirSync(process.env.TV_SHOTS, { recursive: true });
    await p.screenshot({ path: path.join(process.env.TV_SHOTS, name + '-' + label + '.png') });
  };
  const snap = () => p.evaluate(() => CctvWall.snapshot());
  const wait = (state) =>
    p.waitForFunction(
      (want) => CctvWall.snapshot().slots[CctvWall.snapshot().activeIndex].state === want,
      state,
    );
  try {
    await p.goto(origin + '/237.html');
    await p.waitForFunction(() => !!window.CctvWall, undefined, {
      timeout: name === 'slow-catalog' ? 1800 : 3500,
    });
    await p.evaluate(() => {
      globalThis.resolveCalls = [];
      globalThis.SuperliveResolvers = {
        ...SuperliveResolvers,
        resolve(source, { signal }) {
          resolveCalls.push(source.id);
          if (globalThis.failImmediately) return Promise.reject(Error('test'));
          return new Promise((_, reject) =>
            signal.addEventListener('abort', () => reject(new Error('cancelled')), { once: true }),
          );
        },
      };
    });
    await run({ p, loc, hit, tap, shot, snap, wait, requests: () => epg });
    assert.deepEqual(errors, []);
    console.log('PASS', name);
  } catch (e) {
    await shot('unexpected').catch(() => {});
    throw e;
  } finally {
    await c.close();
  }
}
const action = '.is-active [data-action="play"]';
test('slow-catalog', 390, 844, true, async ({ tap, snap, hit, wait }) => {
  await hit(action);
  await tap('[data-layout-count="4"]');
  await wait('loading');
  const state = await snap();
  assert.equal(state.layout, 4);
  assert.equal(new Set(state.slots.map((s) => s.channel)).size, 4);
});
test('recovery', 390, 844, true, async ({ p, loc, hit, tap, shot, wait }) => {
  await p.waitForTimeout(3400);
  await hit(action);
  await shot('idle');
  await tap(action);
  await wait('loading');
  assert.equal(await loc(action).innerText(), '取消');
  await tap(action);
  await wait('stopped');
  await p.evaluate(() => (globalThis.failImmediately = true));
  await tap(action);
  await wait('error');
  await hit(action);
  await hit('[data-action="line"]');
  assert.equal(await loc(action).innerText(), '重试');
  await shot('error');
  await tap('[data-action="line"]');
  await hit('#line-source');
  await p.evaluate(() => (globalThis.failImmediately = false));
  await loc('#line-source').selectOption({ index: 1 });
  await wait('loading');
  assert.equal(await p.evaluate(() => resolveCalls.at(-1)), await loc('#line-source').inputValue());
  await tap('#pause');
  await wait('stopped');
  assert.equal(await p.evaluate(() => CctvWall.snapshot().slots[0].connected), false);
});
for (const [width, height, touch] of [
  [820, 1080, true],
  [1024, 768, false],
  [320, 568, true],
]) {
  test('layout-' + width, width, height, touch, async ({ p, tap, hit, shot }) => {
    await tap('[data-layout-count="4"]');
    await hit('#screen-fullscreen');
    await hit(action);
    await hit('#settings-toggle');
    await tap('#settings-toggle');
    for (const id of ['#line-source', '#quality', '#settings-epg', '#settings-close']) await hit(id);
    await shot('settings');
    await tap('#settings-close');
    assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
  });
}
test('mouse-fullscreen', 1366, 768, false, async ({ p, loc, hit }) => {
  const video = loc('video');
  await video.dblclick({ position: { x: 180, y: 94 } });
  await loc('.full-view').waitFor();
  await hit('#quick-channels');
  await video.dblclick({ position: { x: 180, y: 94 } });
  await loc('.full-view').waitFor({ state: 'detached' });
});
test('touch-fallback', 375, 667, true, async ({ p, loc, tap, hit, snap }) => {
  await p.evaluate(() =>
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      value: () => Promise.reject(Error('embedded')),
    }),
  );
  await tap('[data-layout-count="2"]');
  await tap('#screen-fullscreen');
  await loc('[data-tv-landscape]').waitFor();
  assert.equal(await p.evaluate(() => !!document.fullscreenElement), false);
  await swipe(p, 285, 566, 285, 399);
  const { activeIndex, slots } = await snap();
  assert.equal(activeIndex, 1);
  assert.equal(slots[0].channel, '10001');
  assert.equal(slots[1].channel, '10003');
  await tap('#quick-channels');
  await hit('#tab-channels');
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.drawer-open').count(), 0);
  await hit('#screen-fullscreen');
  await p.keyboard.press('Escape');
  await loc('.full-view').waitFor({ state: 'detached' });
});
test('epg-retry', 1280, 780, false, async ({ tap, loc, hit, requests }) => {
  await tap('#tab-epg');
  await loc('#epg-retry').waitFor();
  await tap('#tab-channels');
  await tap('#tab-epg');
  await loc('.epg-row').waitFor();
  await hit('.epg-row');
  assert.equal(requests(), 2);
});
test('favorites', 390, 844, true, async ({ p, loc, tap, hit, shot }) => {
  await tap('#change-channel');
  await tap('[data-filter="favorites"]');
  assert.match(await loc('.empty').innerText(), /星标/);
  await shot('empty');
  await tap('[data-filter="all"]');
  await loc('#search').fill('cctv2');
  await tap('.favorite');
  await tap('[data-filter="favorites"]');
  assert.equal(await loc('#search').inputValue(), '');
  await hit('.favorite');
  assert.equal(await p.locator('.channel-row').count(), 1);
  await p.reload();
  await tap('#change-channel');
  await tap('[data-filter="favorites"]');
  assert.equal(await loc('.channel-row').getAttribute('data-channel-id'), '10002');
  await tap('.favorite');
  assert.match(await loc('.empty').innerText(), /星标/);
});
for (const [w, h, touch] of [
  [390, 844, true],
  [1280, 780, false],
]) {
  test('fullscreen-' + w, w, h, touch, async ({ p, loc, tap, hit, shot, snap }) => {
    await tap('#screen-fullscreen');
    await loc('.full-view').waitFor();
    await tap('#settings-toggle');
    await hit('#settings-epg');
    await tap('#settings-epg');
    if (!touch) {
      await loc('#epg-retry').waitFor();
      await tap('#epg-retry');
    }
    await loc('.epg-row').waitFor();
    await hit('#tab-epg');
    await hit('.epg-row');
    await shot('epg');
    await tap('#tab-channels');
    await tap('[data-channel-id="10002"] .channel-choice');
    assert.equal((await snap()).slots[0].channel, '10002');
    assert.ok(await loc('.full-view').count());
    await tap('#quick-channels');
    await hit('#close-sidebar');
    await tap('#close-sidebar');
    await tap('#screen-fullscreen');
    await loc('.full-view').waitFor({ state: 'detached' });
    assert.equal(await p.locator('.drawer-open').count(), 0);
    assert.equal(await p.locator('.app > #channel-sidebar').count(), 1);
  });
}
for (const rotate of [true, false]) {
  test(
    'gesture-' + (rotate ? 'portrait' : 'landscape'),
    rotate ? 390 : 844,
    rotate ? 844 : 390,
    true,
    async ({ p, loc, tap, hit, snap, shot }) => {
      const point = (x, y) => (rotate ? [390 - y, x] : [x, y]);
      const drag = (x, y, xx, yy) => swipe(p, ...point(x, y), ...point(xx, yy));
      await tap('#screen-fullscreen');
      await loc('.full-view').waitFor();
      await drag(475, 95, 264, 96);
      assert.equal((await snap()).slots[0].channel, '10002');
      await drag(220, 95, 389, 96);
      assert.equal((await snap()).slots[0].channel, '10001');
      await drag(653, 76, 653, 213);
      const before = await loc('video').evaluate((v) => v.volume);
      assert.ok(before < 0.8 && before > 0.3);
      await drag(653, 213, 653, 85);
      assert.ok((await loc('video').evaluate((v) => v.volume)) > before);
      await drag(820, 93, 632, 90);
      await hit('#close-sidebar');
      await shot('channels');
      await tap('#close-sidebar');
      await loc('.drawer-open').waitFor({ state: 'detached' });
      await drag(340, 89, 360, 90);
      assert.equal((await snap()).slots[0].channel, '10001');
      const doubleTap = async (x, y) => {
        await p.touchscreen.tap(x, y);
        await p.touchscreen.tap(x, y);
      };
      await doubleTap(...point(208, 86));
      await loc('.full-view').waitFor({ state: 'detached' });
      await p.waitForFunction(() => !document.fullscreenElement);
      await doubleTap(80, 118);
      await loc('.full-view').waitFor();
      await hit('#screen-fullscreen');
      await drag(820, 93, 636, 92);
      await hit('[data-channel-id="10002"] .channel-choice');
      await tap('[data-channel-id="10002"] .channel-choice');
      await p.waitForFunction(() => CctvWall.snapshot().slots[0].channel === '10002');
      assert.equal(await p.locator('.drawer-open').count(), 0);
    },
  );
}
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  let failed = 0;
  try {
    assert.ok(cases.length);
    for (const scenario of cases) {
      try {
        await runCase(b, scenario);
      } catch (e) {
        failed++;
        console.error(
          'FAIL',
          scenario.name,
          e.message.slice(0, 460),
          e.stack.split('\n').find((x) => x.includes('tests/ui.cjs')),
        );
      }
    }
  } finally {
    await b.close();
  }
  console.log(cases.length - failed + '/' + cases.length + ' passed');
  if (failed) process.exitCode = 1;
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
