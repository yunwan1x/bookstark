// Run from the repository with Node + Playwright Chromium. No account or network is required.
const root = require('./repo-root.cjs');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const { chromium } = require('playwright');

const suites = ['tools_media_rounds', 'tools_work_rounds', 'tools_creator_rounds', 'tools_personal_rounds', 'tools_visual_rounds'];
const base = 'http://127.0.0.1:8719';
const fixtureRoot = process.env.BOOKSTARK_TOOLS_FIXTURES || root;

// Fulfil from source. Supply the common fonts copied by the ZIP packagers.
async function fixture(route) {
  const url = new URL(route.request().url());
  if (url.origin !== base || !url.pathname.startsWith('/tools/')) return route.abort();
  const name = decodeURIComponent(url.pathname);
  const file = path.resolve(fixtureRoot, '.' + name);
  if (!file.startsWith(path.join(fixtureRoot, 'tools') + path.sep)) return route.abort();
  if (name.endsWith('/font-awesome.css')) {
    const css = await fs.readFile(path.join(fixtureRoot, 'static/css/font-awesome.min.css'), 'utf8');
    return route.fulfill({contentType: 'text/css', body: css.replaceAll('../webfonts/', './')});
  }
  const shared = /^fa-[a-z]+-\d+\.woff2$/.test(path.basename(file));
  const source = shared ? path.join(fixtureRoot, 'static/webfonts', path.basename(file)) : file;
  try {
    await fs.access(source);
  } catch {
    return route.fulfill({status: 404, body: 'Missing test fixture'});
  }
  return route.fulfill({path: source});
}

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
      const context = await browser.newContext({locale: 'zh-CN', serviceWorkers: 'block', viewport: {width: 1280, height: 800}});
      await context.route('**/*', fixture);
      const page = await context.newPage();
      page.setDefaultTimeout(3500);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      async function run(id, title, check) {
        assert.ok(Number.isInteger(id) && id > 0 && id <= 50 && !seen.has(id), 'invalid or repeated round ' + id);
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
    if (!requested.length) assert.equal(seen.size, 50);
    console.log((seen.size - failed) + '/' + seen.size + ' passed');
    if (failed) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
