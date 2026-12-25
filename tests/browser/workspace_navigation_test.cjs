'use strict';
// Run against an isolated BookStark instance. This test uses disposable login
// state, writes an unsent draft and locks the test browser's local account.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const password = process.env.BOOKSTARK_TEST_PASSWORD;
assert(password && new URL(origin).hostname === '127.0.0.1');

async function run(browser, mobile) {
  const context = await browser.newContext({
    viewport:mobile ? {width:390,height:844} : {width:1280,height:740},
    isMobile:mobile, hasTouch:mobile, serviceWorkers:mobile ? 'allow' : 'block'
  });
  const response = await context.request.post(origin + '/api/login', {data:{account:'admin',password}});
  assert.equal((await response.json()).code, 0);
  const page = await context.newPage();
  const errors = [], documents = [], fetches = [];
  page.setDefaultTimeout(12000);
  page.on('pageerror', e => {errors.push(e.message); console.error(e.message);});
  page.on('request', req => {
    if (req.isNavigationRequest()) documents.push(new URL(req.url()).pathname);
    if (req.headers()['x-bookstark-navigation']) fetches.push(new URL(req.url()).pathname);
  });
  async function check(view, tab) {
    await page.waitForFunction(({view,tab}) => window.BookStarkNavigation?.active(view) &&
      !document.body.hasAttribute('data-workspace-loading') &&
      (view !== 'notes' || window.notesApp?.activeTab === tab), {view, tab});
    assert.equal(await page.locator('[data-workspace-view]:not([hidden])').count(), 1);
    assert.equal(await page.locator('[data-workspace-view]:not([hidden]) main').isVisible(), true);
    assert.equal(await page.evaluate(() => window.firstHeader === document.querySelector('body > header')), true);
  }
  async function click(path) {
    if (path === '/home') return page.locator(mobile ? 'header .header-brand' : '#main-nav .header-home-link').click();
    const menu = path === '/bookmarks' ? 'header-collections-menu' : 'header-knowledge-menu';
    const trigger = page.locator('[data-header-menu-id="'+menu+'"]');
    if (!mobile) await trigger.hover();
    if (!await page.locator('#'+menu).isVisible()) await trigger.click();
    await page.locator('#'+menu+' a[href="'+path+'"]').click();
  }
  await page.goto(origin + (mobile ? '/' : '/notes'));
  await page.evaluate(() => { window.firstHeader = document.querySelector('body > header'); });
  if (mobile) {
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    await page.locator('.home-stat[href="/notes"]').click();
  }
  await check('notes', 'notes');
  await page.waitForFunction(() => window.notesApp?.composeComposer);
  await page.evaluate(() => {
    notesApp.composeComposer.setValue('local unsent draft');
    document.getElementById('noteSearchInput').value = 'unsent search';
    window.scrollTo(0, 210);
    window.notesY = scrollY;
    window.firstNotes = notesApp;
  });
  if (!mobile) {
    // A delayed cold response must not overtake a newer click.
    await page.route('**/bookmarks', async route => {
      await new Promise(done => setTimeout(done, 550));
      await route.continue().catch(() => {});
    }, {times:1});
    await click('/bookmarks');
    await page.waitForFunction(() => document.body.hasAttribute('data-workspace-loading'));
  }
  await click('/home');
  await check('home');
  await page.waitForFunction(() => document.getElementById('homeGrid').getAttribute('aria-busy') === 'false');
  await click('/bookmarks');
  await check('bookmarks');
  await page.locator('#bm-search').fill('unsubmitted');
  await click('/notes?tab=tasks');
  await check('notes','tasks');
  await page.locator('#taskKeyword').fill('keep me');
  const refresh = page.waitForRequest(req => new URL(req.url()).pathname === '/api/bookmarks');
  await page.goBack();
  await check('bookmarks');
  assert.equal(await page.locator('#bm-search').inputValue(), 'unsubmitted');
  assert.equal(new URL((await refresh).url()).searchParams.has('keyword'), false);
  await page.goForward();
  await check('notes','tasks');
  assert.equal(await page.locator('#taskKeyword').inputValue(), 'keep me');
  await click('/notes?tab=articles');
  await check('notes','articles');
  await click('/notes');
  await check('notes','notes');
  assert.equal(await page.evaluate(() => window.firstNotes === window.notesApp &&
    notesApp.composeComposer.getValue().trim() === 'local unsent draft' &&
    Math.abs(scrollY - window.notesY) < 3), true);
  assert.equal(await page.locator('#noteSearchInput').inputValue(), 'unsent search');
  assert.equal(await page.locator('[data-workspace-view]').count(), 3);
  assert.equal(await page.locator('script[src*="/local-first.js"]').count(), 1);
  assert.equal(await page.locator('script[src*="/tag-input.js"]').count(), 1);
  const count = fetches.length;
  const timings = await page.evaluate(async () => {
    const results = [];
    for (const path of ['/home','/bookmarks','/notes','/home','/notes']) {
      const start = performance.now();
      await new Promise((resolve,reject) => {
        const deadline = setTimeout(() => reject(Error('Missing resident view ' + path)), 4000);
        window.addEventListener('bs:view-shown', () => {
          clearTimeout(deadline);
          requestAnimationFrame(resolve);
        }, {once:true});
        if (!BookStarkNavigation.visit(path)) reject(Error('Not a resident route'));
      });
      results.push(Math.round(performance.now()-start));
    }
    return results;
  });
  await context.setOffline(true);
  await click('/bookmarks');
  await check('bookmarks');
  await click('/notes');
  await check('notes','notes');
  assert.equal(await page.evaluate(() => notesApp.composeComposer.getValue().trim()), 'local unsent draft');
  assert.equal(fetches.length, count);
  assert.equal(documents.length, 1, JSON.stringify(documents));
  assert.deepEqual(errors, []);
  await context.setOffline(false);
  await page.evaluate(() => window.BookStarkLocal.lock().catch(() => {})).catch(() => {});
  await page.waitForURL('**/login*');
  assert.equal(await page.locator('[data-workspace-view]').count(), 0);
  console.log(mobile ? 'Mobile' : 'Desktop', 'warm switches to first animation frame (ms)', timings, 'documents before lock', documents.length-1);
  await context.close();
}
(async () => {
  const browser = await chromium.launch({headless:true, args:['--no-sandbox']});
  try { await run(browser, false); await run(browser, true); }
  finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
