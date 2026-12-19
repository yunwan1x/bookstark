const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');

(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    await page.route('http://localhost/**', (route) => {
      const file = new URL(route.request().url()).pathname;
      if (file === '/')
        return route.fulfill({
          contentType: 'text/html',
          body: '<body data-plaques-zh="/static/images/world-plaques-zh.glb">',
        });
      return route.fulfill({ path: path.join(__dirname, '../..', file) });
    });
    await page.goto('http://localhost/');
    const samples = await page.evaluate(async () => {
      const T = await import('/static/vendor/three/0.185.1/three.module.min.js');
      const { buildVillage } = await import('/static/js/world-models.js');
      const { walkTo } = await import('/static/js/world-scene.js');
      const { createResidents } = await import('/static/js/world-family.js');
      const { landmarks, market, square, gardenWalk, layout, residents, person } = buildVillage(new T.Scene());
      const places = [...landmarks.values(), ...market.obstacles, ...square.obstacles],
        result = [];
      let seed = 754;
      const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (const w of [1440, 900, 390]) {
        layout(w / 900);
        market.layout({ w, h: 900, distance: 30, pitch: 0.6, fov: 32, aimY: 3.12, shiftY: 0 });
        let gap = 0,
          overlap = 0;
        const targets = new Set();
        const family = createResidents(
          residents,
          landmarks,
          square,
          (start, end, avoid) => {
            const path = walkTo(start, end, places, gardenWalk, avoid);
            if (!avoid && (end.z < -20 || (end.z < 0 && end.z > -10) || (Math.abs(end.x) > 5 && end.z > 0))) {
              gap = Math.max(gap, (path.at(-1) || start).clone().setY(0.07).distanceTo(end));
              targets.add(end.x.toFixed(1));
            }
            return path;
          },
          () => 0.07,
          person,
          random,
        );
        family.layout(w / 900);
        const dad = person.position.clone();
        const actors = residents.map((a) => a.group);
        const entries = [0, 0, 0],
          exits = [0, 0, 0];

        family.tick(0, true, false);
        for (let i = 0; i < 4000; i++) {
          const visible = actors.map((a) => a.visible);
          family.tick(0.06, true, i >= 2000);
          actors.forEach((a, j) => {
            if (!a.visible && visible[j]) entries[j]++;
            if (a.visible && !visible[j]) exits[j]++;
            if (a.visible && actors.some((b, k) => k > j && b.visible && b.position.distanceTo(a.position) < 0.5))
              overlap++;
          });
        }
        result.push({ w, entries, exits, dad: dad.equals(person.position), gap, overlap, targets: targets.size });
      }
      return result;
    });
    for (const sample of samples) {
      console.log(sample);
      assert.ok(sample.dad);
      assert.equal(sample.targets, 6);
      assert.ok(sample.gap < 0.5);
      assert.ok(sample.overlap < 40);
      assert.ok(sample.entries.every((n) => n > 3));
      assert.ok(sample.exits.every((n) => n > 3));
    }
    // Freeze ambient movement and use the actual canvas pointer handlers.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.evaluate(async () => {
      const T = await import('/static/vendor/three/0.185.1/three.module.min.js');
      const { initScene } = await import('/static/js/world-scene.js');
      const canvas = document.createElement('canvas');
      canvas.style.cssText = 'position:fixed;inset:0;width:800px;height:500px';
      document.body.append(canvas);
      window.staticPasses = 0;
      T.Scene.prototype.onAfterRender = function (renderer) {
        if (renderer.getRenderTarget()) {
          window.staticPasses++;
          return;
        }
        window.positions = ['dad', 'mom', 'girl', 'boy'].map((name) =>
          this.getObjectByName(name).position.toArray(),
        );
      };
      const pin = document.createElement('button');
      initScene({
        canvas,
        pins: { get: () => pin },
        instruments: { heights: () => [], project() {} },
        enter: (key) => {
          throw new Error('Unexpected entry ' + key);
        },
      });
    });
    await page.waitForFunction(() => window.positions);
    const before = await page.evaluate(() => window.positions);
    await page.mouse.click(492, 383);
    await page.waitForFunction((x) => window.positions[0][0] !== x, before[0][0]);
    const after = await page.evaluate(() => window.positions);
    assert.deepEqual(after.slice(1), before.slice(1));
    assert.ok(after[0][0] > before[0][0]);
    console.log('Ground click moved dad only');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.waitForFunction((x) => window.positions[1][0] !== x, after[1][0]);
    const baseline = await page.evaluate(() => ({ passes: window.staticPasses, mom: window.positions[1] }));
    assert.ok(baseline.passes > 0);
    await page.waitForFunction(
      ([x, , z]) => Math.hypot(window.positions[1][0] - x, window.positions[1][2] - z) > 0.6,
      baseline.mom,
    );
    assert.equal(await page.evaluate(() => window.staticPasses), baseline.passes);
    console.log('NPC motion reused the village backdrop');
  } finally {
    await browser.close();
  }
})();
