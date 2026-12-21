// Run against the built ZIP contents, without contacting any external service.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const pkg = process.env.PHOTO_PACKAGE || path.resolve(__dirname, '../../../../artifacts/id-photo-studio/package');

async function open(t, mobile = false) {
  const browser = await chromium.launch();
  t.after(() => browser.close());
  const page = await browser.newPage(
    mobile
      ? { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }
      : { viewport: { width: 1440, height: 900 } },
  );
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  t.after(() => assert.deepEqual(errors, []));
  await page.route('**/*', (r) => r.fulfill({ path: path.join(pkg, new URL(r.request().url()).pathname) }));
  await page.goto('https://test.local/index.html');
  await page.click('#btnRetouch');
  return page;
}
const canvasBox = (p) => p.locator('#rtCanvas').boundingBox();
const waitFrame = (p) =>
  p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))));
async function photo(p) {
  await waitFrame(p);
  return p.evaluate(() => document.getElementById('rtPreview').toDataURL());
}

test('independent zoom, editable brush, undo, redo, cancel, commit and exports', async (t) => {
  const p = await open(t);
  const original = await photo(p);
  const framing = await p.inputValue('#rangeZoom');
  const { x, y, width, height } = await canvasBox(p);
  const center = [x + width / 2, y + height / 2];
  await p.mouse.move(...center);
  for (let i = 0; i < 18; i++) await p.mouse.wheel(0, -180);
  await p.locator('#rtScale').filter({ hasText: '3200%' }).waitFor();
  assert.equal((await photo(p)) === original, true);
  await p.click('#rtFit');
  await p.click('[data-tool=erase]');
  const size = p.locator('#rtBrush input[type=number]').first();
  await size.fill('120');
  await size.press('Tab');
  await p.mouse.click(...center);
  const changed = await photo(p);
  assert.ok(changed !== original);
  await p.click('#rtUndo');
  assert.ok((await photo(p)) === original);
  await p.click('#rtRedo');
  assert.ok((await photo(p)) === changed);
  await p.click('#rtCancel');
  await p.click('#btnRetouch');
  assert.ok((await photo(p)) === original);
  await p.click('[data-tool=erase]');
  await p.mouse.click(...center);
  await p.click('#rtDone');
  assert.equal(await p.inputValue('#rangeZoom'), framing);
  await p.click('#btnRetouch');
  assert.ok((await photo(p)) === changed);
  await p.click('#rtDone');
  async function file(button) {
    const [download] = await Promise.all([p.waitForEvent('download'), p.click(button)]);
    return require('node:fs').readFileSync(await download.path());
  }
  assert.equal((await file('#btnDownloadSingle')).readUInt16BE(0), 0xffd8);
  await p.click('[data-mode=print]');
  assert.equal((await file('#btnExportPrintPdf')).subarray(0, 4).toString(), '%PDF');
  await p.click('[data-mode=compress]');
  const png = await file('#btnDownloadPng');
  const stats = await p.evaluate(async (b) => {
    const img = await createImageBitmap(new Blob([b], { type: 'image/png' }));
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const pixels = ctx.getImageData(0, 0, c.width, c.height).data;
    let count = 0,
      holes = 0;
    for (let y = 0; y < c.height; y++)
      for (let x = 0; x < c.width; x++) {
        const a = pixels[(y * c.width + x) * 4 + 3];
        if (a > 200) count++;
        if (x > c.width * 0.44 && x < c.width * 0.56 && y > c.height * 0.35 && y < c.height * 0.68 && a < 30) holes++;
      }
    return { count, holes };
  }, new Uint8Array(png));
  assert.ok(stats.count > 10000 && stats.holes > 100, JSON.stringify(stats));
});

test('curves, split, inverse, feather, multiple paths and re-editing', async (t) => {
  const p = await open(t);
  await p.click('[data-tool=pen]');
  const { x, y, width, height } = await canvasBox(p);
  const cx = x + width / 2,
    cy = y + height / 2;
  const click = (a, b) => p.mouse.click(cx + a, cy + b);
  await click(-90, -80);
  await click(90, -80);
  await p.mouse.move(cx + 90, cy + 80);
  await p.mouse.down();
  await p.mouse.move(cx + 50, cy + 110, { steps: 5 });
  await p.mouse.up();
  await click(-90, 80);
  await click(0, -80);
  await p.click('#rtRemove');
  await p.click('#rtClose');
  await p.click('#rtInvert');
  assert.equal(await p.innerText('#rtErase'), '擦除外部');
  await p.click('#rtErase');
  const result = await photo(p);
  await click(-30, -20);
  await click(40, 0);
  await click(0, 50);
  await p.click('#rtClose');
  await p.click('#rtErase');
  assert.ok((await photo(p)) !== result);
  await p.click('#rtDone');
  await p.click('#btnRetouch');
  await p.click('[data-tool=pen]');
  assert.equal(await p.locator('#rtPaths option').count(), 3);
  await p.selectOption('#rtPaths', '1');
  await p.click('#rtDeletePath');
  assert.ok((await photo(p)) === result);
  await p.selectOption('#rtPaths', '0');
  await p.click('#rtSmooth');
  await p.click('#rtDone');
  assert.ok(await p.isVisible('#rtNotice'));
  await p.click('#rtErase');
  await p.click('#rtDone');
  assert.ok(!(await p.isVisible('#retouch')));
});

test('mobile loupe and two-finger zoom leave no stray marks', async (t) => {
  const p = await open(t, true);
  await p.click('[data-tool=erase]');
  await p.click('#rtShow');
  const initial = await photo(p);
  const cdp = await p.context().newCDPSession(p);
  const touch = (type, points) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
  await touch('touchStart', [[160, 270]]);
  await p.waitForSelector('#rtLoupe');
  await touch('touchStart', [
    [160, 270],
    [220, 270],
  ]);
  await touch('touchMove', [
    [100, 270],
    [280, 270],
  ]);
  await touch('touchEnd', []);
  assert.ok((await photo(p)) === initial);
  assert.ok(await p.isDisabled('#rtUndo'));
  assert.ok(parseInt(await p.innerText('#rtScale')) > 90);
  await p.click('[data-tool=pen]');
  for (const [width, height] of [
    [320, 640],
    [390, 844],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await waitFrame(p);
    assert.ok(
      await p.evaluate(() => {
        const d = document.querySelector('#retouch');
        return (
          d.scrollWidth <= innerWidth &&
          d.scrollHeight <= innerHeight + 1 &&
          [...d.querySelectorAll('button,select')]
            .filter((e) => e.offsetWidth)
            .every((e) => e.getBoundingClientRect().right <= innerWidth + 1)
        );
      }),
      String(width),
    );
  }
});

test('local color refinement preserves partial alpha and avoids changing flat colors', async (t) => {
  const p = await open(t);
  const output = await p.evaluate(async () => {
    const { autoMatte, createMatte } = await import('./matte.js');
    const src = document.createElement('canvas');
    src.width = 51;
    src.height = 20;
    const ctx = src.getContext('2d');
    const prior = new Float32Array(1020);
    for (let x = 0; x < 51; x++) {
      const value = x < 25 ? 0 : x === 25 ? 64 : 255;
      ctx.fillStyle = 'rgb(' + value + ',' + value + ',' + value + ')';
      ctx.fillRect(x, 0, 1, 20);
      for (let y = 0; y < 20; y++) prior[y * 51 + x] = x < 25 ? 0 : x === 25 ? 0.5 : 1;
    }
    const base = autoMatte(src, prior, 35);
    const m = createMatte(src, base);
    m.replay([{ mode: 'edge', size: 20, hardness: 100, opacity: 100, points: [{ x: 25, y: 10 }] }]);
    const edge = m.alpha[535];
    m.replay([
      {
        mode: 'erase',
        size: 14,
        hardness: 100,
        opacity: 50,
        points: [
          { x: 43, y: 10 },
          { x: 44, y: 10 },
        ],
      },
    ]);
    return [base[535], edge, m.alpha[553], m.alpha[0]];
  });
  assert.ok(output[0] > 64 && output[0] < 140);
  assert.deepEqual(output.slice(1), [64, 128, 0]);
});
