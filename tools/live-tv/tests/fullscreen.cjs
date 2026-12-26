// node tools/live-tv/tests/fullscreen.cjs [directory containing 237.html and 239.html]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const web = path.resolve(__dirname, '../web');
const players = [['index.html', '#video-stage', '#btn-fullscreen']];
if (process.argv[2]) players.push(
  ['237.html', '#player-wall', '#screen-fullscreen'],
  ['239.html', '#player', '#world-fullscreen']
);

function mockFullscreen(mode) {
  const calls = window.tvCalls = [];
  let target = null;
  const native = mode !== 'unavailable';
  const change = el => {
    target = el;
    document.dispatchEvent(new Event('fullscreenchange'));
  };
  Object.defineProperties(document, {
    fullscreenElement: { get: () => target },
    fullscreenEnabled: { value: native }
  });
  Element.prototype.webkitRequestFullscreen = undefined;
  Element.prototype.requestFullscreen = !native ? undefined : async function () {
    if (mode === 'rejected') throw new DOMException('Denied', 'NotAllowedError');
    change(this);
  };
  document.exitFullscreen = async () => change(null);
  screen.orientation.lock = async direction => {
    calls.push(direction);
    if (mode !== 'granted') throw new DOMException('Unavailable', 'NotSupportedError');
  };
  screen.orientation.unlock = () => calls.push('unlock');
}

async function exercise(browser, [file, stage, button], mode) {
  const phone = mode !== 'desktop';
  const page = await browser.newPage({
    viewport: phone ? { width: 390, height: 844 } : { width: 1280, height: 720 },
    hasTouch: phone, isMobile: phone, serviceWorkers: 'block'
  });
  page.setDefaultTimeout(4000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const { origin, pathname } = new URL(route.request().url());
    if (origin !== 'http://localhost' || route.request().resourceType() === 'media') return route.abort();
    const dir = file !== 'index.html' && pathname === '/' + file ? process.argv[2] : web;
    const asset = path.join(dir, pathname);
    return fs.existsSync(asset) && fs.statSync(asset).isFile() ? route.fulfill({ path: asset }) : route.abort();
  });
  await page.addInitScript(mockFullscreen, mode);
  await page.goto('http://localhost/' + file);
  const toggle = async () => {
    const control = page.locator(button);
    if (phone && file === '237.html' && await control.evaluate(el => getComputedStyle(el).pointerEvents === 'none')) {
      await page.locator('.screen').first().tap();
    }
    if (phone) await control.tap();
    else await control.evaluate(el => el.click());
  };
  const active = page.locator(stage + '[data-tv-landscape]');
  const geometry = () => page.locator(stage).evaluate(el => {
    const { x, y, width, height } = el.getBoundingClientRect();
    return [el.clientWidth, el.clientHeight, x, y, width, height].map(Math.round);
  });

  if (!phone) {
    if (file === '239.html') {
      assert.ok(await page.locator(button).isHidden());
      assert.equal(await page.locator('#video').getAttribute('controlslist'), null);
    } else {
      await toggle();
      assert.equal(await page.evaluate(() => '#' + document.fullscreenElement?.id), stage);
    }
    assert.deepEqual(await page.evaluate(() => tvCalls), []);
  } else {
    const split = mode === 'denied' && file !== '239.html';
    if (split) {
      const layout = file === '237.html' ? '[data-layout-count="2"]' : '.layout-btn[data-layout="2"]';
      await page.locator(layout).evaluate(el => el.click());
    }
    await toggle();
    await active.waitFor({ state: 'attached' });
    if (split) {
      const sizes = await active.locator('.player-tile video').evaluateAll(els => els.map(el => [el.clientWidth, el.clientHeight]));
      assert.deepEqual(sizes, [[421, 390], [421, 390]]);
    }
    assert.deepEqual(await geometry(), [844, 390, 0, 0, 390, 844]);
    if (mode !== 'unavailable' && mode !== 'rejected') {
      await page.waitForFunction(() => tvCalls.includes('landscape'));
      assert.equal(await page.evaluate(() => !!document.fullscreenElement), true);
    }
    await page.setViewportSize({ width: 844, height: 390 });
    assert.deepEqual(await geometry(), [844, 390, 0, 0, 844, 390]);
    if (mode === 'granted') {
      await page.evaluate(() => document.exitFullscreen()); // System back gesture.
      await page.waitForFunction(() => tvCalls.includes('unlock'));
    } else {
      await toggle();
    }
    await active.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok((await geometry())[1] < 844);
  }
  assert.equal(await active.count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
  console.log(file, mode, 'OK');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const player of players) {
      for (const mode of ['unavailable', 'rejected', 'denied', 'granted', 'desktop']) {
        await exercise(browser, player, mode);
      }
    }
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode = 1; });
