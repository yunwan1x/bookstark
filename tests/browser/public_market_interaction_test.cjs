'use strict';
// Run against an isolated BookStark server: BOOKSTARK_TEST_ORIGIN=http://127.0.0.1:18281 node tests/browser/public_market_interaction_test.cjs
// Guest journeys use real partial responses. Only the public catalog and one failed language change are simulated.
const assert = require('node:assert/strict');

async function run(browser, origin) {
  const endpoint = new URL(origin);
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(endpoint.hostname), 'local test server required');
  const tools = Array.from({length: 26}, (_, i) => ({
    id: 1000 + i, title: 'Tool ' + i, description: 'Interaction fixture', version: '1.0.0',
    category: i % 2 ? 'image' : 'document', author: 'QA', size: 2048, permissions: {}, updated: i
  }));
  for (const [width, lang] of [[1280, 'zh'], [390, 'en']]) {
    const mobile = width < 640;
    const context = await browser.newContext({viewport: {width, height: 760}, hasTouch: mobile, serviceWorkers: 'block'});
    try {
      await context.addCookies([{name: 'lang', value: lang, url: origin}]);
      const page = await context.newPage();
      page.setDefaultTimeout(7000);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      let failLanguage = true;
      await page.route('**/*', route => {
        const req = route.request(), url = new URL(req.url());
        if (url.origin !== endpoint.origin) return route.abort();
        if (url.pathname === '/api/tool-market') return route.fulfill({json: {tools}});
        if (failLanguage && url.pathname === '/shares' && url.searchParams.get('language') === 'en' &&
            req.headers()['x-bookstark-feed'] === 'content') {
          failLanguage = false;
          return route.fulfill({status: 503, body: 'temporary error'});
        }
        return route.continue();
      });
      const find = selector => page.locator(selector);
      const activate = target => mobile ? target.tap() : target.click();
      const param = key => new URL(page.url()).searchParams.get(key);
      const verifyFocus = async target => assert.ok(await target.evaluate(el => {
        const bounds = el.getBoundingClientRect(), header = document.querySelector('header').getBoundingClientRect();
        return document.activeElement === el && bounds.top >= header.bottom - 1 && bounds.top < innerHeight;
      }), 'focus must be visible below the sticky header');

      await page.goto(origin + '/shares?type=news&language=zh');
      const language = find('#newsLanguage');
      await language.selectOption('en');
      await find('.public-load-status:visible').waitFor();
      assert.equal(param('language'), 'zh');
      assert.equal(await language.inputValue(), 'zh', 'failed navigation rolls the selector back');
      await language.selectOption('en');
      await find('#publicSearch input[name="language"][value="en"]').waitFor({state: 'attached'});
      assert.equal(param('language'), 'en');

      const widgets = await find('.public-info').elementHandle();
      await activate(find('.public-nav a[href*="type=article"]'));
      await find('.public-items-article').waitFor();
      await find('#publicSearch [name="keyword"]').fill('__no_matching_article_4071__');
      await activate(find('.public-search-submit'));
      await activate(find('.public-empty .public-read-link'));
      await page.waitForFunction(() => !new URL(location.href).searchParams.has('keyword'));
      assert.equal(await find('#publicSearch [name="keyword"]').inputValue(), '');

      await activate(find('.public-nav a[href="/shares?type=tool"]'));
      await find('#marketItems[aria-busy="false"] .market-card').first().waitFor();
      assert.ok(await widgets.evaluate(el => el === document.querySelector('.public-info')), 'AJAX preserves the widget rail');
      const titles = find('#marketItems [data-market-action="details"]'), detail = find('#marketDetail');
      assert.equal(await titles.count(), 12);
      const last = titles.last(), id = await last.getAttribute('data-id');
      await activate(last);
      assert.equal(param('selected'), id);
      assert.equal(await last.getAttribute('aria-expanded'), 'true');
      await verifyFocus(detail);
      await activate(detail.locator('[data-close]'));
      assert.equal(param('selected'), null);
      await verifyFocus(last);
      await page.keyboard.press('Enter');
      await verifyFocus(detail);
      await page.keyboard.press('Escape');
      await verifyFocus(last);

      await activate(last);
      await find('#marketQuery').fill('__no_matching_tool__');
      assert.equal(await detail.isVisible(), false, 'no install panel for excluded results');
      assert.equal(param('selected'), null);
      assert.equal(await titles.count(), 0);
      await find('#marketQuery').fill('');
      await activate(titles.first());
      await activate(find('#marketPagination [data-page="2"]').first());
      assert.equal(param('page'), '2');
      assert.equal(param('selected'), null);
      assert.equal(await detail.isVisible(), false);
      await verifyFocus(titles.first());
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), 'no horizontal overflow');
      assert.deepEqual(errors, []);
      console.log('PASS', width, lang, 'language retry, search reset, tool detail, keyboard, search, pagination');
    } finally {
      await context.close();
    }
  }
}

module.exports = run;
if (require.main === module) {
  (async () => {
    const browser = await require('playwright').chromium.launch();
    try { await run(browser, process.env.BOOKSTARK_TEST_ORIGIN || 'http://127.0.0.1:18281'); }
    finally { await browser.close(); }
  })().catch(error => { console.error(error); process.exitCode = 1; });
}
