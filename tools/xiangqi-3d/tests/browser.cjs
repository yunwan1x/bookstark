'use strict';

// Run with Playwright and the directory containing the unpacked tool, including xiangqi.wasm.
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const web = path.resolve(process.argv[2] || path.join(__dirname, '../web'));
const origin = 'http://127.0.0.1:8153';
const out = process.env.XIANGQI_EVIDENCE;
const cases = [];
function test(name, run, width = 390, height = 844) {
  cases.push({ name, run, width, height });
}
const square = (page, index) => page.locator('.flat-square').nth(index);
const saved = (page, key) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem('xiangqi-3d.v2.' + k)), key);
async function shot(page, name) {
  if (out) await page.screenshot({ path: path.join(out, name + '.png') });
}
async function start(page, mode = 'local') {
  await page.goto(origin + '/index.html?mode=' + mode);
  await page.waitForSelector('main[aria-busy=false]');
  await page.evaluate(() => document.fonts.ready);
}
async function move(page, from, to) {
  await square(page, from).click();
  assert.ok(await square(page, to).evaluate((el) => el.classList.contains('target')), from + ' -> ' + to);
  await square(page, to).click();
}
async function seed(page, settings) {
  await page.addInitScript((data) => {
    if (sessionStorage.getItem('seeded')) return;
    for (const [key, value] of Object.entries(data))
      localStorage.setItem('xiangqi-3d.v2.' + key, JSON.stringify(value));
    sessionStorage.setItem('seeded', '1');
  }, settings);
}

for (const [w, h] of [
  [600, 1024],
  [820, 1080],
  [390, 844],
  [320, 568],
  [844, 390],
  [1366, 860],
]) {
  test(
    'layout-' + w,
    async ({ page, context }) => {
      await start(page);
      await shot(page, 'opening-' + w);
      const dimensions = await page.evaluate(() => {
        const area = document.querySelector('.table-area').getBoundingClientRect();
        const squares = [...document.querySelectorAll('.flat-square')];
        return {
          count: squares.length,
          width: squares[0].offsetWidth,
          clipped: squares.filter((el) => {
            const r = el.getBoundingClientRect();
            return r.top < area.top || r.left < area.left || r.right > area.right || r.bottom > area.bottom;
          }).length,
          undo: document.querySelector('#undo').getBoundingClientRect().bottom,
          overflow: document.documentElement.scrollWidth - innerWidth,
        };
      });
      console.log(w, JSON.stringify(dimensions));
      assert.equal(dimensions.count, 90);
      assert.equal(dimensions.clipped, 0);
      assert.equal(dimensions.overflow, 0);
      assert.ok(dimensions.width >= 28);
      if (w <= 560) assert.ok(dimensions.undo <= h);
      await context.setOffline(true);
      await move(page, 81, 72);
      await move(page, 8, 17);
      await page.click('#flip');
      await move(page, 0, 9);
      assert.deepEqual(await saved(page, 'game.local'), [81 * 90 + 72, 8 * 90 + 17, 89 * 90 + 80]);
      await page.click('#undo');
      assert.equal((await saved(page, 'game.local')).length, 2);
      await context.setOffline(false);
      await page.reload();
      await page.waitForSelector('main[aria-busy=false]');
      assert.equal(await page.locator('#moves button').count(), 2);
    },
    w,
    h,
  );
}

test('repetition-review', async ({ page }) => {
  await start(page);
  for (let round = 0; round < 2; round++) {
    for (const [a, b] of [
      [82, 65],
      [1, 20],
      [65, 82],
      [20, 1],
    ])
      await move(page, a, b);
  }
  await page.waitForSelector('#result-overlay');
  assert.match(await page.textContent('#result-detail'), /局面三次重复.*4 回合/);
  assert.equal(await page.textContent('#round'), '第 4 回合');
  assert.equal(await page.evaluate(() => document.activeElement.id), 'result-primary');
  await page.evaluate(() =>
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented) window.exited = true;
    }),
  );
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#result-overlay'));
  assert.ok(!(await page.evaluate(() => window.exited)));
  await page.click('#replay-back');
  assert.match(await page.textContent('#status'), /复盘第 7 手/);
  assert.equal(await page.textContent('#black-state'), '走棋');
  await page.click('#replay-live');
  await page.click('#undo');
  assert.equal((await saved(page, 'game.local')).length, 7);
  await page.click('#restart');
  await page.click('#restart-dialog [value=cancel]');
  assert.equal(await page.locator('#moves button').count(), 7);
  await page.click('#restart');
  await page.click('#restart-dialog [value=restart]');
  await page.waitForFunction(() => !document.querySelector('#moves button'));
  assert.deepEqual(await saved(page, 'game.local'), []);
});

test('retry-after-review', async ({ page, context }) => {
  await seed(page, { 'preference.level': 0 });
  await page.addInitScript(() => {
    const RealWorker = window.Worker;
    // Fail only the first AI request. The hint and retry run the actual WASM worker.
    window.Worker = class {
      constructor() {
        window.Worker = RealWorker;
      }
      postMessage() {
        queueMicrotask(() => this.onmessage({ data: { kind: 'error' } }));
      }
      terminate() {}
    };
  });
  await start(page, 'ai');
  await context.setOffline(true);
  await move(page, 54, 45);
  await page.locator('#hint').filter({ hasText: '重试走棋' }).waitFor();
  await page.click('#replay-back');
  await page.click('#hint');
  await page.locator('.flat-square.hint').first().waitFor({ timeout: 24000 });
  await page.click('#replay-live');
  assert.ok(await page.isEnabled('#hint'));
  assert.equal(await page.textContent('#hint'), '重试走棋');
  await page.click('#hint');
  await page.locator('#moves button').nth(1).waitFor({ timeout: 18000 });
  await page.click('#undo');
  assert.deepEqual(await saved(page, 'game.ai:1'), []);
  await context.setOffline(false);
});

test('pause-on-review', async ({ page }) => {
  await start(page, 'ai');
  // Open replay during the short delay before a book reply.
  await page.evaluate(() => {
    const squares = document.querySelectorAll('.flat-square');
    squares[64].click();
    squares[67].click();
    document.querySelector('#replay-back').click();
  });
  assert.match(await page.textContent('#status'), /复盘/);
  await page.selectOption('#strength', '2');
  await page.waitForTimeout(400);
  assert.equal(await page.locator('#moves button').count(), 1);
  assert.match(await page.textContent('#status'), /复盘/);
  await page.click('#replay-live');
  await page.locator('#moves button').nth(1).waitFor();
  assert.equal(await page.locator('#moves button').count(), 2);
});

test('notice-and-escape', async ({ page }) => {
  await start(page);
  await square(page, 81).click();
  await square(page, 71).click();
  assert.match(await page.textContent('#status'), /不能走/);
  await square(page, 82).click();
  assert.doesNotMatch(await page.textContent('#status'), /不能走/);
  assert.ok(await page.locator('.flat-square.target').count());
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('.selected').count(), 0);
  assert.equal(await page.locator('.flat-square.target').count(), 0);
  await square(page, 85).focus();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('Enter');
  assert.equal(await square(page, 84).getAttribute('aria-pressed'), 'true');
});

test('storage-retry', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k, v) {
      if (k.startsWith('xiangqi-3d.')) throw new DOMException('quota', 'QuotaExceededError');
      set.call(this, k, v);
    };
    window.resume = () => {
      Storage.prototype.setItem = set;
    };
  });
  await move(page, 54, 45);
  await move(page, 27, 36);
  await page.click('#sound');
  assert.match(await page.textContent('#status'), /保存失败/);
  assert.ok(await page.isVisible('#retry-save'));
  await page.click('#retry-save');
  assert.ok(await page.isVisible('#retry-save'));
  await page.evaluate(() => resume());
  await page.click('#retry-save');
  assert.ok(await page.isHidden('#retry-save'));
  await page.reload();
  await page.waitForSelector('main[aria-busy=false]');
  assert.equal(await page.locator('#moves button').count(), 2);
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false');
});

test('puzzles-offline', async ({ page, context }) => {
  await start(page, 'puzzle');
  assert.equal(await page.locator('#stage-list button').count(), 30);
  await context.setOffline(true);
  for (let i = 0; i < 3; i++) {
    await page.click('#hint');
    await page.waitForSelector('.hint-destination', { timeout: 20000 });
    assert.match(await page.textContent('#status'), /建议/);
    assert.ok(await page.isVisible('#hint-line'));
    const hint = () =>
      page.evaluate(() => {
        const list = [...document.querySelectorAll('.flat-square')];
        return [
          list.findIndex((el) => el.matches('.hint:not(.hint-destination)')),
          list.findIndex((el) => el.matches('.hint-destination')),
        ];
      });
    if (!i) {
      const first = await hint();
      await shot(page, 'puzzle-hint');
      await page.click('#flip');
      assert.deepEqual(
        await hint(),
        first.map((s) => 89 - s),
      );
      await page.click('#flip');
    }
    await move(page, ...(await hint()));
    assert.ok(await page.isHidden('#hint-line'));
    await page.waitForFunction(
      () => !document.querySelector('#result-overlay').hidden || !document.querySelector('#hint').disabled,
      null,
      { timeout: 25000 },
    );
    if (await page.isVisible('#result-overlay')) break;
  }
  assert.match(await page.textContent('#result-title'), /闯关成功/);
  assert.equal(await saved(page, 'cleared.sq-013'), true);
  await shot(page, 'puzzle-clear');
  await page.click('#result-primary');
  assert.equal(await page.getAttribute('#stage-list [aria-current]', 'data-stage'), '1');
  await context.setOffline(false);
  await page.reload();
  await page.waitForSelector('main[aria-busy=false]');
  assert.equal(await page.textContent('#stage-progress'), '1 / 30');
  assert.equal(await page.getAttribute('#stage-list [aria-current]', 'data-stage'), '1');
});

test(
  'play-black',
  async ({ page, context }) => {
    await start(page, 'ai');
    await context.setOffline(true);
    await page.selectOption('#side-select', '-1');
    await page.waitForSelector('#moves button');
    assert.equal(await page.textContent('#black-role'), '你');
    assert.ok(await page.isDisabled('#undo'));
    await move(page, 54, 45);
    await page.locator('#moves button').nth(2).waitFor({ timeout: 15000 });
    await page.click('#undo');
    assert.equal((await saved(page, 'game.ai:-1')).length, 1);
    await page.selectOption('#side-select', '1');
    assert.equal(await page.locator('#moves button').count(), 0);
    await page.selectOption('#side-select', '-1');
    assert.equal(await page.locator('#moves button').count(), 1);
    await context.setOffline(false);
  },
  844,
  390,
);

test(
  'review-scroll',
  async ({ page }) => {
    await start(page, 'local');
    await page.evaluate(async () => {
      const { createEngine, loadEngineBytes, INITIAL } = await import('./engine.js');
      const { Game } = await import('./game.js');
      const game = new Game(createEngine(await WebAssembly.compile(await loadEngineBytes())), INITIAL);
      while (!game.result && game.ply < 68) game.move(game.legal[(game.ply * 37 + 4) % game.legal.length]);
      localStorage.setItem('xiangqi-3d.v2.game.local', JSON.stringify(game.savedMoves));
    });
    await page.reload();
    await page.waitForSelector('main[aria-busy=false]');
    assert.ok((await page.locator('#moves button').count()) >= 38);
    await page.evaluate(() => {
      const back = document.querySelector('#replay-back');
      for (let i = 0; i < 36; i++) back.click();
    });
    const currentVisible = () =>
      page.evaluate(() => {
        const selected = document.querySelector('#moves [aria-current]').getBoundingClientRect();
        const box = document.querySelector('#moves').getBoundingClientRect();
        return selected.top >= box.top - 1 && selected.bottom <= box.bottom + 1;
      });
    assert.ok(await currentVisible());
    await page.click('#replay-live');
    assert.ok(await currentVisible());
  },
  1366,
  860,
);

test('stage-and-guard-review', async ({ page }) => {
  await start(page, 'puzzle');
  await page.evaluate(async () => {
    const { createEngine, loadEngineBytes } = await import('./engine.js');
    const { Game } = await import('./game.js');
    const { STAGES } = await import('./stages.js');
    const game = new Game(createEngine(await WebAssembly.compile(await loadEngineBytes())), STAGES[26].fen);
    for (let n = 0; n < 2; n++) game.move(game.legal[0]);
    localStorage.setItem('xiangqi-3d.v2.game.bj-1', JSON.stringify(game.savedMoves));
  });
  await page.reload();
  await page.click('[data-stage="26"]');
  assert.equal(await page.textContent('#history-title'), '七星聚会');
  assert.match(await page.textContent('#objective'), /当前 1 回合/);
  assert.ok(await page.locator('#flat-board').evaluate((board) => board.getBoundingClientRect().top >= -1));
  await page.click('#replay-back');
  assert.match(await page.textContent('#objective'), /当前 0 回合/);
  await page.click('#replay-back');
  assert.match(await page.textContent('#status'), /初始局面/);
  await page.keyboard.press('Escape');
  assert.match(await page.textContent('#objective'), /当前 1 回合/);
  assert.equal((await saved(page, 'game.bj-1')).length, 2);
});

test('cancel-hint', async ({ page }) => {
  await start(page, 'ai');
  await page.evaluate(() => {
    document.querySelector('#hint').click();
    document.querySelectorAll('.flat-square')[82].click();
  });
  assert.ok(await page.isEnabled('#hint'));
  assert.ok(await page.isHidden('#hint-line'));
  assert.equal(await square(page, 82).getAttribute('aria-pressed'), 'true');
  await square(page, 65).click();
  await page.waitForSelector('[data-ply="2"]', { timeout: 15000 });
  assert.equal(await page.locator('#moves button').count(), 2);
  assert.ok(await page.isHidden('#hint-line'));
  await shot(page, 'phone-play');
});

test(
  'hint-recovery',
  async ({ page }) => {
    await page.addInitScript(() => {
      const WorkerClass = window.Worker;
      window.Worker = class {
        constructor() {
          window.Worker = WorkerClass;
          throw Error('worker unavailable');
        }
      };
    });
    await start(page);
    await page.click('#hint');
    assert.match(await page.textContent('#status'), /支招失败/);
    assert.equal(await page.textContent('#hint'), 'AI 支招');
    await page.click('#hint');
    await page.waitForSelector('.hint-destination', { timeout: 18000 });
    await page.keyboard.press('Escape');
    assert.ok(await page.isHidden('#hint-line'));
    assert.equal(await page.locator('#moves button').count(), 0);
  },
  600,
  1024,
);

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const requested = process.argv.slice(3);
  const selected = cases.filter((c) => !requested.length || requested.includes(c.name));
  let passed = 0;
  try {
    assert.ok(selected.length);
    for (const { name, run, width, height } of selected) {
      const touch = width <= 1080;
      const context = await browser.newContext({
        viewport: { width, height },
        locale: 'zh-CN',
        hasTouch: touch,
        isMobile: touch,
        serviceWorkers: 'block',
      });
      const errors = [];
      await context.route('**/*', (route) => {
        const url = new URL(route.request().url());
        const file = path.resolve(web, '.' + url.pathname);
        if (url.origin !== origin || !file.startsWith(web + path.sep)) return route.abort();
        return route.fulfill({ path: file });
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => errors.push(error.message));
      page.setDefaultTimeout(4500);
      try {
        await run({ page, context });
        assert.deepEqual(errors, []);
        console.log('PASS', name);
        passed++;
      } catch (error) {
        console.error('FAIL', name, error.stack, errors);
        await shot(page, 'failure-' + name).catch(() => {});
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(passed + '/' + selected.length + ' passed');
  if (passed !== selected.length) process.exitCode = 1;
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
