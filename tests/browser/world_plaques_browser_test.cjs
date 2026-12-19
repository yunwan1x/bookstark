// Run from source/ with Node, Playwright and Chromium. No account or live server needed.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const origin = 'http://localhost';
const shots = process.env.BOOKSTARK_WORLD_SHOTS;

async function check(browser, lang, width, height, hour) {
  const page = await browser.newPage({ viewport: { width, height }, locale: lang });
  const errors = [],
    assets = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const html = fs
    .readFileSync(path.join(root, 'templates/world.html'), 'utf8')
    .replace(/\{\{if .AIEnabled\}\}([\s\S]*?)\{\{end\}\}/g, (_, block) => block.split('{{else}}')[1] || '')
    .replace(
      /\{\{call .T "([^"]+)"\}\}/g,
      (_, key) =>
        ({
          'world.back': '返回村庄',
          'world.exit': '2D 模式',
          'world.search': '搜索笔记、书签、书籍、待办…',
        })[key] || '',
    )
    .replace('{{.Lang}}', lang)
    .replace(/\{\{assetVer [^}]+\}\}/g, 'test')
    .replace(/\{\{[^}]+\}\}/g, '');
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/world') return route.fulfill({ contentType: 'text/html', body: html });
    if (url.pathname.endsWith('.glb')) assets.push(url.pathname);
    if (url.pathname.startsWith('/static/')) return route.fulfill({ path: path.join(root, url.pathname) });
    return route.fulfill({ json: { code: 0, sections: [], tools: [] } });
  });
  await page.clock.setFixedTime(new Date(2026, 11, 19, hour));
  await page.goto(origin + '/world');
  await page.waitForSelector('#landscape[data-ready]');
  assert.deepEqual(assets, ['/static/images/world-plaques-' + lang + '.glb']);
  if (shots) await page.screenshot({ path: path.join(shots, lang + '-' + width + '.png') });
  if (width >= 1000 && lang === 'zh') {
    // Read the drawing buffer immediately after each render, before compositing.
    await page.evaluate(async () => {
      // SwiftShader may spend >100ms per frame. Give the walker a 60 Hz
      // animation clock so it cannot cross in front of the signs in six frames.
      const raf = window.requestAnimationFrame.bind(window);
      let start;
      window.requestAnimationFrame = (fn) =>
        raf((now) => {
          start ??= now;
          fn(start + ((window.framesChecked?.count || 0) * 1000) / 60);
        });
      const T = await import('/static/vendor/three/0.185.1/three.module.min.js');
      const boxes = [...document.querySelectorAll('.pin:not([hidden])')].map((pin) => ({
        key: pin.dataset.pin || pin.dataset.waypoint,
        ...pin.getBoundingClientRect().toJSON(),
      }));
      const frames = (window.framesChecked = {
        count: 0,
        changes: {},
        changed: 0,
        boxes: boxes.length,
        models: 0,
        motion: false,
      });
      let previous;
      T.Scene.prototype.onAfterRender = function (renderer) {
        if (frames.count >= 6) return;
        const gl = renderer.getContext(),
          w = gl.drawingBufferWidth,
          h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        if (!previous) {
          this.traverse((node) => {
            if (
              node.name.startsWith('plaque:') &&
              node.children[0].geometry.index &&
              !node.children[0].material.map &&
              node.children[0].material.depthWrite
            )
              frames.models++;
          });
        } else {
          frames.motion ||= pixels.some((v, i) => v !== previous[i]);
          for (const box of boxes) {
            for (let y = Math.ceil(box.top); y < box.bottom; y++) {
              const start = ((h - y - 1) * w + Math.ceil(box.left)) * 4;
              const end = start + Math.floor(box.width) * 4;
              for (let i = start; i < end; i++)
                if (pixels[i] !== previous[i]) {
                  frames.changed++;
                  frames.changes[box.key] = (frames.changes[box.key] || 0) + 1;
                }
            }
          }
        }
        previous = pixels;
        if (++frames.count === 6) window.requestAnimationFrame = raf;
      };
    });
    // Walk along the foreground paving so the avatar does not hide the AI plaque.
    await page.mouse.click(width * 0.615, height * 0.766);
    await page.waitForFunction(() => window.framesChecked.count === 6);
    const result = await page.evaluate(() => window.framesChecked);
    console.log(result);
    assert.equal(result.models, 16);
    assert.equal(result.boxes, 11);
    assert(result.motion);
    assert.equal(result.changed, 0);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.locator('[data-waypoint=plaza]').click();
  await page.waitForURL('**/world#plaza');
  if (shots) await page.screenshot({ path: path.join(shots, 'plaza-' + lang + '-' + width + '.png') });
  if (lang === 'zh') {
    await page.locator('#back').click();
    await page.locator('[data-pin=files]').click();
    await page.waitForURL('**/world#files');
    await page.locator('#back').click();
    await page.locator('[data-pin=study]').click();
    await page.waitForURL('**/world#study');
  }
  assert.deepEqual(errors, []);
  await page.close();
}

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    if (shots) fs.mkdirSync(shots, { recursive: true });
    await check(browser, 'zh', 1280, 800, 12);
    await check(browser, 'zh', 390, 844, 21);
    await check(browser, 'en', 1280, 800, 21);
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
