'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const TOOL_MARKET_JS = fs.readFileSync(path.join(ROOT, 'static/js/tool-market.js'), 'utf8');
const TOOL_MARKET_CSS = fs.readFileSync(path.join(ROOT, 'static/css/tool-market.css'), 'utf8');

function buildHarnessHTML(lang) {
  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<style>${TOOL_MARKET_CSS}</style>
</head>
<body>
<main id="marketMain">
  <nav class="public-nav"><a href="/shares?type=tool" aria-current="page">Tools</a></nav>
  <div id="marketCategories"><div></div></div>
  <form id="marketSearch"><input id="marketQuery" type="search"></form>
  <select id="marketState"></select>
  <select id="marketSort"></select>
  <button id="marketGridView" type="button"></button>
  <button id="marketListView" type="button"></button>
  <button id="marketCheck" type="button"></button>
  <div id="marketFilterControl">
    <button id="marketFilterToggle" type="button"><span class="market-filter-dot" hidden></span></button>
    <div id="marketFilterPanel"></div>
  </div>
  <div id="marketResultCount"></div>
  <div id="marketPagePosition" hidden></div>
  <div id="marketStatus" hidden></div>
  <section id="marketDetail" class="market-detail" hidden tabindex="-1"></section>
  <div id="marketItems" class="market-grid"></div>
  <div id="marketPagination"></div>
</main>
<script>
window.BookStarkPublicFeed = { updateURL() {} };
window.BookStarkToolAppearance = { html: () => '<span class="market-icon"></span>' };
window.BookStarkToolPermissions = { list: () => '<ul></ul>' };
window.BSActionDropdown = { close() {} };
window.renderPagination = () => {};
window.BookStarkMarketStore = {
  authenticated: true,
  async list() { return window.__fixtureInstalled || []; },
  toolUsage(id) { return (window.__fixtureUsage || {})[id] || { pinned: false, opened: 0 }; },
  setPinned() {}
};
window.ToolMarketUI = {
  text: (zh, en) => document.documentElement.lang.startsWith('zh') ? zh : en,
  esc: s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])),
  toolURL: id => '/tools/run/' + id,
  publicationChoiceURL: () => '/market/publish',
  rememberMarketPosition() {},
  restoreMarketPosition() {},
  size: n => (n / 1024).toFixed(1) + ' KB',
  errorText: e => String(e?.message || e || 'error'),
  button: (label, primary) => '<button type="button" class="' + (primary ? 'bs-btn-primary' : 'bs-btn-cancel') + '">' + label + '</button>',
  async config() { return { url: location.origin + '/market', public_market_origin: location.origin }; },
  async api(url) {
    if (url === '/api/tool-market') return { tools: window.__fixtureCatalog || [] };
    if (url.endsWith('/history')) return { versions: window.__fixtureHistory || [] };
    throw new Error('unexpected api: ' + url);
  },
  modal(title, body) {
    const d = document.createElement('dialog');
    d.className = 'market-dialog';
    d.innerHTML = '<div class="bs-form-dialog-head"><h3>' + title + '</h3><button type="button">x</button></div>' + body;
    document.body.appendChild(d);
    d.showModal();
    return d;
  }
};
</script>
<script>${TOOL_MARKET_JS}</script>
</body>
</html>`;
}

test('installed tools preview the active account while checking installations and catalog', async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    const page = await browser.newPage();
    await page.route('https://market.example/shares**', route => route.fulfill({
      contentType: 'text/html', body: buildHarnessHTML('en')
    }));
    await page.goto('https://market.example/shares?type=tool&status=installed&layout=list&sort=name');
    await page.evaluate(() => {
      document.body.dataset.marketWorkspace = 'member-17';
      window.BookStarkPublicFeed.updateURL = url => history.replaceState(null, '', url);
      window.BookStarkLocal = { ready: Promise.resolve(17), read: async () => ({ member_id: 18 }) };
      window.kept = { id: 17, title: 'Local tool', version: '1', revision: 'r1', instance: 'a' };
      window.fetchWithCurrentCSRF = async () => Response.json({ tools: [
        kept, { ...kept, id: -18, instance: 'b', title: 'Local removed' }
      ] });
    });
    await page.addScriptTag({ path: path.join(ROOT, 'static/js/tool-market-store.js') });
    const blocked = await page.evaluate(async () => {
      await BookStarkMarketStore.list();
      const wrongMember = await BookStarkMarketStore.cachedList();
      BookStarkLocal.read = async () => ({ member_id: 17, auth: true });
      const expired = await BookStarkMarketStore.cachedList();
      BookStarkLocal.read = async () => ({ member_id: 17 });
      window.fetchWithCurrentCSRF = () => new Promise(resolve => {
        window.releaseList = () => resolve(Response.json({ tools: [kept] }));
      });
      ToolMarketUI.api = () => new Promise(resolve => {
        window.releaseCatalog = () => resolve({ tools: [{ ...kept, revision: 'r2', version: '2' }] });
      });
      BookStarkToolMarket.mount(document.getElementById('marketMain'));
      return [wrongMember, expired];
    });
    assert.deepEqual(blocked, [null, null]);
    const open = page.locator('[data-tool-open="17"]');
    await open.waitFor();
    assert.equal(await open.getAttribute('href'), '/tools/run/17');
    assert.equal(await page.locator('.market-card').count(), 2);
    assert.equal(await page.locator('.market-card [data-market-action], .market-card [data-tool-pin]').count(), 0);
    await page.locator('#marketQuery').fill('Local');
    await open.focus();
    await page.evaluate(() => releaseList());
    await page.waitForFunction(() => !!window.releaseCatalog);
    assert.equal(await page.locator('.market-card').count(), 1, 'removed before catalog resolves');
    assert.equal(await page.locator('.has-update').count(), 0);
    await page.evaluate(() => releaseCatalog());
    await page.locator('#marketItems[aria-busy="false"] .has-update').waitFor();
    assert.equal(await open.evaluate(el => el === document.activeElement), true);
    assert.equal(await page.locator('.market-card').count(), 1);
    const params = new URL(page.url()).searchParams;
    assert.deepEqual(['status', 'layout', 'sort', 'q'].map(key => params.get(key)), ['installed', 'list', 'name', 'Local']);
    await page.evaluate(() => {
      window.fetchWithCurrentCSRF = async () => Response.json({}, { status: 403 });
      document.getElementById('marketCheck').click();
    });
    await page.locator('#marketStatus').waitFor();
    assert.equal(await page.locator('.market-card').count(), 0);
    assert.deepEqual(await page.evaluate(() => BookStarkMarketStore.cachedList()), []);
  } finally {
    await browser.close();
  }
});

test('tool market renders updated time on cards, detail panel, and release history modal', async () => {
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  try {
    for (const lang of ['zh-CN', 'en']) {
      const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
      const now = Date.now();
      const updatedMs = now - 5 * 60 * 1000;
      const openedMs = now - 60 * 60 * 1000;
      const olderMs = now - 400 * 24 * 60 * 60 * 1000;

      await page.route('https://market.example/shares**', route => route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: buildHarnessHTML(lang)
      }));
      await page.goto('https://market.example/shares?type=tool', { waitUntil: 'domcontentloaded' });
      await page.evaluate(({ updatedMs, openedMs, olderMs }) => {
        window.__fixtureCatalog = [
          {
            id: 302,
            title: 'Live TV',
            description: 'Live TV tool',
            version: '1.1.3',
            revision: 'rev-113',
            category: 'media',
            author: 'admin',
            size: 907166,
            asset_count: 14,
            access: 'public',
            permissions: { schema: 1, network: true },
            notes: 'Updated CCTV channels',
            updated: updatedMs
          },
          {
            id: 303,
            title: 'Legacy Tool',
            description: 'No valid timestamp',
            version: '1.0.0',
            revision: 'rev-100',
            category: 'other',
            author: 'admin',
            size: 1024,
            asset_count: 1,
            access: 'public',
            permissions: {},
            updated: 0
          },
          {
            id: 304,
            title: 'Older Tool',
            description: 'Different year timestamp',
            version: '0.9.0',
            revision: 'rev-090',
            category: 'other',
            author: 'admin',
            size: 2048,
            asset_count: 2,
            access: 'public',
            permissions: {},
            updated: olderMs
          }
        ];
        window.__fixtureInstalled = [
          { id: 302, revision: 'rev-113', version: '1.1.3', title: 'Live TV' }
        ];
        window.__fixtureUsage = {
          302: { pinned: false, opened: openedMs }
        };
        window.__fixtureHistory = [
          { version: '1.1.3', created: updatedMs, notes: 'Latest release', size: 907166 },
          { version: '1.1.2', created: olderMs, notes: 'Older release', size: 800000 }
        ];
        window.BookStarkToolMarket.mount(document.getElementById('marketMain'));
      }, { updatedMs, openedMs, olderMs });

      await page.locator('#marketItems[aria-busy="false"] .market-card').first().waitFor();

      // 1. Card shows clearly labeled updated time and opened time
      const card302 = page.locator('[data-tool-id="302"]');
      const updatedEl = card302.locator('.market-tool-updated');
      assert.equal(await updatedEl.count(), 1);
      assert.equal(await updatedEl.getAttribute('datetime'), new Date(updatedMs).toISOString());
      const updatedText = await updatedEl.textContent();
      assert.ok(updatedText.includes(lang.startsWith('zh') ? '更新于' : 'Updated'), `unexpected updatedText: ${updatedText}`);

      const openedEl = card302.locator('.market-tool-opened');
      assert.equal(await openedEl.count(), 1);
      const openedText = await openedEl.textContent();
      assert.ok(openedText.includes(lang.startsWith('zh') ? '上次打开' : 'Opened'), `unexpected openedText: ${openedText}`);

      // Card with updated=0 omits updated time cleanly (no 1970)
      assert.equal(await page.locator('[data-tool-id="303"] .market-tool-updated').count(), 0);

      // Card with older year timestamp still renders cleanly
      const olderText = await page.locator('[data-tool-id="304"] .market-tool-updated').textContent();
      assert.ok(olderText.includes(String(new Date(olderMs).getFullYear())));

      // Switch sort to 'updated': updated time stays visible while lastOpened hides
      await page.locator('#marketSort').selectOption('updated');
      assert.equal(await card302.locator('.market-tool-updated').count(), 1);
      assert.equal(await card302.locator('.market-tool-opened').count(), 0);

      // 2. Detail panel renders updated row with <time>
      await card302.locator('[data-market-action="details"]').click();
      const detail = page.locator('#marketDetail');
      await detail.waitFor({ state: 'visible' });
      const detailText = await detail.textContent();
      assert.ok(detailText.includes(lang.startsWith('zh') ? '更新时间' : 'Updated'));
      assert.equal(await detail.locator('dl dd time').getAttribute('datetime'), new Date(updatedMs).toISOString());

      // 3. Release history modal renders each version's created time
      await detail.getByRole('button', { name: lang.startsWith('zh') ? '更新记录' : 'Release history' }).click();
      const reviewTimes = page.locator('dialog[open] .market-review-time');
      await reviewTimes.first().waitFor();
      assert.equal(await reviewTimes.count(), 2);
      assert.equal(await reviewTimes.nth(0).getAttribute('datetime'), new Date(updatedMs).toISOString());
      assert.equal(await reviewTimes.nth(1).getAttribute('datetime'), new Date(olderMs).toISOString());

      await page.close();
    }
  } finally {
    await browser.close();
  }
});
