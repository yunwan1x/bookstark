// Run from the repository with Node + Playwright Chromium. No account or network is required.
const {base, fixture} = require('./tool_fixtures.cjs');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const suites = [
  'tools_media_rounds', 'tools_work_rounds', 'tools_creator_rounds', 'tools_personal_rounds', 'tools_visual_rounds',
  'tools_artist_rounds', 'tools_transfer_rounds', 'tools_cards_rounds', 'tools_board_rounds', 'tools_codes_rounds'
];

async function main() {
  const requested = process.argv.slice(2);
  const seen = new Set();
  let failed = 0;
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--disable-dev-shm-usage', '--renderer-process-limit=2']
  });
  try {
    for (const suite of requested.length ? requested : suites) {
      assert.ok(suites.includes(suite), 'unknown suite ' + suite);
      const context = await browser.newContext({locale: 'zh-CN', serviceWorkers: 'block', viewport: {width: 1280, height: 800}});
      await context.route('**/*', fixture);
      const page = await context.newPage();
      page.setDefaultTimeout(3500);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      async function run(id, title, check) {
        assert.ok(Number.isInteger(id) && id > 0 && id <= 100 && !seen.has(id), 'invalid or repeated round ' + id);
        seen.add(id);
        const label = String(id).padStart(2, '0') + ' ' + title;
        try {
          await check();
          assert.deepEqual(errors, [], 'Uncaught page errors: ' + errors.join(', '));
          console.log('PASS', label);
        } catch (error) {
          failed++;
          console.error('FAIL', label, error.stack || error);
        } finally {
          errors.length = 0;
        }
      }
      await require('./' + suite + '.cjs')({page, run, base, assert});
      await context.close();
    }
    if (!requested.length) assert.equal(seen.size, 100);
    console.log((seen.size - failed) + '/' + seen.size + ' passed');
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
