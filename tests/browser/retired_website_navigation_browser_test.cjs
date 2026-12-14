const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;

(async () => {
  const browser = await chromium.launch({ args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    let page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(15000);

    // Reproduce the cache a previous worker could leave behind.
    await page.goto(origin + '/static/offline.html');
    await page.evaluate(async () => {
      const cache = await caches.open('bookstark-dynamic-v1');
      for (const url of ['/nav', '/nav?view=list', '/api/bookmarks-grouped?scope=public', '/bookmarks']) {
        await cache.put(url, new Response('legacy fixture', { headers: { 'Cache-Control': 'public' } }));
      }
      await navigator.serviceWorker.register('/sw.js');
    });
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
    assert.deepEqual(await page.evaluate(async () => {
      const cache = await caches.open('bookstark-dynamic-v1');
      return (await cache.keys()).map(request => new URL(request.url).pathname);
    }), ['/bookmarks']);

    // Reload through the real server after testing the preserved cache entry.
    await page.evaluate(async () => (await caches.open('bookstark-dynamic-v1')).delete('/bookmarks'));
    await page.goto(origin + '/bookmarks');
    assert.equal(await page.locator('#main-nav a[href="/nav"], #header-assets-menu').count(), 0);
    await page.locator('[data-header-menu-id="header-collections-menu"]').press('ArrowDown');
    await page.locator('#header-collections-menu a[href="/bookmarks"]').waitFor({ state: 'visible' });

    const login = await context.request.post(origin + '/api/login', {
      data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD }
    });
    assert.equal(login.status(), 200);
    const csrf = (await context.cookies(origin)).find(cookie => cookie.name === 'csrf_token');
    const bookmark = await context.request.post(origin + '/api/bookmarks', {
      headers: { 'X-CSRF-Token': csrf.value },
      data: { title: 'Bookmark after retirement', url: 'https://example.com/bookmark', favicon: '/static/favicon.ico' }
    });
    assert.equal(bookmark.status(), 200);
    assert.equal(Object.hasOwn((await bookmark.json()).data, 'nav_visible'), false);

    for (const width of [1440, 390]) {
      const mobile = width === 390;
      if (mobile) {
        const touchContext = await browser.newContext({
          viewport: { width, height: 844 }, isMobile: true, hasTouch: true,
          storageState: await context.storageState()
        });
        page = await touchContext.newPage();
        page.on('pageerror', error => errors.push(error.message));
        page.setDefaultTimeout(15000);
      }
      await page.goto(origin + '/home');
      await page.locator('[data-home-filter=bookmarks]').waitFor();
      assert.equal(await page.locator('#main-nav a[href="/nav"], [data-home-filter=nav]').count(), 0);
      const collections = page.locator('[data-header-menu-id="header-collections-menu"]');
      if (mobile) await collections.tap();
      else await collections.press('ArrowDown');
      await page.locator('#header-collections-menu a[href="/bookmarks"]').click();
      const row = page.locator('#bm-list .bm-row').filter({ hasText: 'Bookmark after retirement' });
      await row.waitFor();
      await page.locator('#bm-edit-btn').click();
      if (mobile) await row.locator('.bm-row-title').tap();
      else await row.locator('.bm-row-checkbox').check();
      await page.locator('#bm-batch-bar button[onclick*="toggleBatchDropdown(\'manage\')"]').click();
      await page.locator('#bm-batch-dd-manage button[onclick*="batchAction(\'pin\')"]').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#bm-batch-bar button[onclick*="-nav"], .bm-row-swipe-action.nav').count(), 0);
      await page.locator('#bm-edit-btn').click();
      await page.locator('#bm-tag-btn').click();
      const sidebar = page.locator(mobile ? '#bm-drawer' : '#bm-sidebar');
      await sidebar.locator('[onclick*="switchPanelTab(\'adv\')"]').click();
      await sidebar.locator('.bm-adv-switch').first().waitFor();
      assert.equal(await sidebar.locator('.bm-adv-switch').count(), 3);
      await page.goto(origin + '/profile');
      assert.equal(await page.locator('#default-home option[value=nav]').count(), 0);
    }

    assert.equal((await context.request.get(origin + '/nav', { maxRedirects: 0 })).status(), 404);
    assert.deepEqual(errors, []);
    console.log('PASS cached retirement, guest header, desktop and mobile bookmark menus and filters, profile and old URL');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
