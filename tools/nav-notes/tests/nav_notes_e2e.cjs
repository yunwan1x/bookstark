#!/usr/bin/env node
const typeNote = require('./type-note.cjs');
'use strict';

const assert = require('assert');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || '/root/.npm/_npx/f15a2c6009a805b8/node_modules/playwright');

const PKG_DIR = process.env.NAV_PACKAGE || path.resolve(__dirname, '../../../../artifacts/nav-notes/package');
const SHOT_DIR = process.env.NAV_SHOTS || path.resolve(__dirname, '../../../../artifacts/nav-notes');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};

function startStaticServer(root) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const clean = decodeURIComponent((req.url || '/').split('?')[0]);
      if (clean === '/favicon.ico') {
        res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
        res.end('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="8" fill="#2563eb"/><circle cx="16" cy="16" r="8" fill="#fff"/></svg>');
        return;
      }
      const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
      const full = path.join(root, rel);
      if (!full.startsWith(root) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: 'http://127.0.0.1:' + server.address().port });
    });
  });
}

(async () => {
  const { server, url } = await startStaticServer(PKG_DIR);
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || '/root/.cache/ms-playwright/chromium-1228/chrome-linux64/chrome',
    // Allow the loopback favicon fixture without sending requests to sample sites.
    args: ['--no-sandbox', '--enable-unsafe-swiftshader', '--proxy-server=http://127.0.0.1:1'],
  });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1360, height: 900 }, deviceScaleFactor: 2 });
    const page = await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror', (err) => errors.push('pageerror: ' + err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error' && !/Failed to load resource:/.test(msg.text())) {
        errors.push('console: ' + msg.text());
      }
    });

    const legacy = (await import('./fixtures/legacy.mjs')).defaultData();
    await page.goto(url + '/tool.json');
    await page.evaluate(data => {
      localStorage.setItem('bookstark_nav_notes_v1',JSON.stringify(data));
      sessionStorage.setItem('bookstark_nav_notes_device_env', 'test');
      localStorage.setItem('bookstark_nav_notes_view_prefs_v1',JSON.stringify({defaultView:'all',lastView:'all'}));
    },legacy);
    await page.goto(url, { waitUntil: 'networkidle' });
    // Force light theme first via unified settings dropdown
    if ((await page.locator('html').getAttribute('data-theme')) === 'dark') {
      await page.click('#settingsMenuBtn');
      await page.click('#themeLightBtn');
      await page.keyboard.press('Escape');
    }

    // 1. Initial sample data & default single-tab view (导航 only, 随记 hidden!)
    assert.strictEqual((await page.locator('h1').textContent()).trim(), '极简导航 & 随记', 'brand renamed to 极简导航 & 随记');
    assert(await page.locator('.brand img').evaluate(async img => { await img.decode(); return img.naturalWidth > 0; }), 'Local logo loaded');
    assert.equal(await page.locator('#viewSeg button svg').count(),2, 'Both view tabs have icons');
    assert.strictEqual(await page.locator('.brand-sub').count(), 0, 'no subtitle in header');
    assert.strictEqual(await page.locator('#urlBoardSection').isVisible(), true, 'URL board visible by default');
    assert.strictEqual(await page.locator('#notesSection').isVisible(), false, 'Notes hidden on default Nav tab');
    assert.strictEqual(await page.locator('#viewSeg').isVisible(), true, 'View segmented tab switcher visible');
    assert.strictEqual(await page.locator('.url-tile').count(), 5, '5 default URLs');
    assert.strictEqual(await page.locator('.url-tile .u-ico :is(i.fa-solid,.mark)').count(), 5, 'every URL has a local icon');

    // Cross-module search badge test: searching ComfyUI on Nav tab lights up badge on 随记 tab!
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', 'ComfyUI');
    assert.strictEqual(await page.locator('.url-tile').count(), 1);
    assert.strictEqual(await page.locator('#notesSearchBadge').isVisible(), true, 'notes search badge visible');
    assert.strictEqual((await page.locator('#notesSearchBadge').textContent()).trim(), '1');
    await page.click('[data-view-tab="notes"]');
    assert.strictEqual(await page.locator('#urlBoardSection').isVisible(), false, 'URL board hidden on Notes tab');
    assert.strictEqual(await page.locator('#notesSection').isVisible(), true, 'Notes visible on Notes tab');
    assert.strictEqual(await page.locator('.memo-card').count(), 1);
    assert.strictEqual(await page.locator('#navSearchBadge').isVisible(), true, 'nav search badge visible');
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', '');
    await page.click('[data-view-tab="nav"]');

    // 2. Switch environment: 公网 -> 内网
    assert.deepStrictEqual(await page.locator('#envBar [role=radio]').allInnerTexts(), ['公网','内网','测试']);
    assert.strictEqual(await page.locator('#envBar [aria-checked=true]').getAttribute('data-env-id'), 'test');
    const bsLink = page.locator('.url-tile', { hasText: 'BookStark 云市场' }).locator('a.url-tile-link');
    assert.strictEqual(await bsLink.getAttribute('href'), 'https://cloud.vs2010wy.top/');
    await page.click('#envTrigger');
    await page.click('.env-pill[data-env-id="lan"]');
    assert.strictEqual(await bsLink.getAttribute('href'), 'http://192.168.10.10:8089/');
    // Fallback URL (GitHub has no LAN url) still works with default URL
    const ghLink = page.locator('.url-tile', { hasText: 'GitHub' }).locator('a.url-tile-link');
    assert.strictEqual(await ghLink.getAttribute('href'), 'https://github.com/');

    // 3. Keep tile faces clear. Alternate addresses are available through long press/right click.
    assert.strictEqual(await page.locator('#urlGrid .env-chip, #urlGrid [data-open-env-pop]').count(), 0);
    const comfy = page.locator('.url-tile', { hasText: 'ComfyUI 出图台' });
    assert.strictEqual(await comfy.innerText(), 'ComfyUI 出图台');
    await comfy.click({ button: 'right' });
    assert.deepStrictEqual(await page.locator('#linkActions .destinations strong').allInnerTexts(), ['公网', '内网 · 当前', '测试']);
    assert.strictEqual(await page.locator('#linkActions .destinations a').nth(1).getAttribute('href'), 'http://192.168.10.25:8188/');

    // 4. Existing custom addresses survive editing another environment.
    await page.click('#quickLinkEdit');
    assert.strictEqual(await page.inputValue('#linkDefaultUrlInput'), 'https://comfy.example.com/');
    assert.strictEqual(await page.inputValue('#linkLanUrlInput'), 'http://192.168.10.25:8188/');
    await page.fill('#linkLanUrlInput', 'http://192.168.10.26:8188');
    await page.click('#linkForm [type=submit]');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('bookstark_nav_notes_v1')));
    assert.deepStrictEqual(saved.envs, legacy.envs);
    assert.strictEqual(saved.links[1].envUrls.test, legacy.links[1].envUrls.test);
    assert.strictEqual(saved.links[1].envUrls.lan, 'http://192.168.10.26:8188/');

    // 5. A new URL can leave custom environments empty.
    await page.click('#addLinkBtn');
    await page.fill('#linkTitleInput', 'NAS 管理');
    await page.fill('#linkGroupInput', '自托管');
    await page.fill('#linkDefaultUrlInput', url);
    const intro = '每周维护 <磁盘> & 快照';
    await page.fill('#linkDescriptionInput', intro);
    await page.fill('#linkLanUrlInput', 'http://192.168.10.10:5000');
    await page.click('#linkForm button[type="submit"]');

    assert.strictEqual(await page.locator('.url-tile').count(), 6, '6 URLs after add');
    const nasTile = page.locator('.url-tile', { hasText: 'NAS 管理' });
    const nasLink = nasTile.locator('a.url-tile-link');
    assert.equal(await nasTile.locator('.intro').textContent(), intro);
    await nasTile.click({ button: 'right' });
    assert.equal(await page.textContent('#linkActions .link-intro'), intro);
    await page.keyboard.press('Escape');
    assert.strictEqual(await nasLink.getAttribute('href'), 'http://192.168.10.10:5000/');
    await page.click('#envTrigger');
    await page.click('.env-pill[data-env-id="public"]');
    assert.strictEqual(await nasLink.getAttribute('href'), url + '/');
    // Real favicon loaded on local test server!
    await nasTile.locator('.u-ico.has-favicon img.u-favicon').waitFor({ state: 'visible', timeout: 5000 });

    // Edit NAS 管理 to test manual FA icon picker (choose fa-rocket in custom icon mode)
    await nasTile.click({button:'right'}); await page.click('#quickLinkEdit');
    await page.click('#iconOptions summary');
    await page.click('[data-icon-mode="icon"]');
    await page.click('[data-pick-icon="rocket"]');
    await page.screenshot({ path: path.join(SHOT_DIR, 'live-e2e-icon-picker.png') });
    await page.click('#linkForm button[type="submit"]');
    assert.strictEqual(await nasTile.locator('.u-ico i.fa-rocket').count(), 1, 'custom FA rocket icon applied');
    assert.strictEqual(await nasTile.locator('.u-ico.has-favicon').count(), 0, 'custom icon mode disables favicon overlay');

    // Switch NAS 管理 back to auto favicon for clean light screenshot
    await nasTile.click({button:'right'}); await page.click('#quickLinkEdit');
    await page.click('#iconOptions summary');
    await page.click('[data-icon-mode="auto"]');
    await page.click('#linkForm button[type="submit"]');
    await nasTile.locator('.u-ico.has-favicon img.u-favicon').waitFor({ state: 'visible', timeout: 5000 });

    // 6. Switch to Notes tab and add tag + content scratchpad note with auto-detected path
    await page.click('[data-view-tab="notes"]');
    assert.strictEqual(await page.locator('.memo-card').count(), 4, '4 default memos');
    await page.click("#write");
    await typeNote(page, '#noteInput', '#模型 #新卡 DeepSeek-R1 量化权重\n/data/models/deepseek-r1-32b.gguf');
    await page.click('#submitNoteBtn');
    assert.strictEqual(await page.locator('.memo-card').count(), 5, '5 memos after add');
    const newCard = page.locator('.memo-card', { hasText: 'DeepSeek-R1' });
    assert.strictEqual(await newCard.locator('.code-chip-row code').textContent(), '/data/models/deepseek-r1-32b.gguf');

    // 7. Filter by tag #新卡 and then reset
    await page.locator('#tagRail [data-filter-tag="新卡"]').click();
    assert.strictEqual(await page.locator('.memo-card').count(), 1, 'filtered to 1 memo');
    await page.click('#resetFilterBtn');
    assert.strictEqual(await page.locator('.memo-card').count(), 5, 'reset back to 5 memos');

    // 8. Edit a note inline
    await newCard.click();
    await typeNote(page, '#editNoteText', '#模型 #新卡 DeepSeek-R1 32B 已校验\n/data/models/deepseek-r1-32b.gguf');
    await page.click('#editNoteForm [type=submit]');
    assert.ok((await newCard.textContent()).includes('已校验'));

    // 9. Global search filters both modules but only one panel is visible
    await page.click('[data-view-tab="nav"]');
    assert.strictEqual(await page.locator('#urlBoardSection').isVisible(), true);
    assert.strictEqual(await page.locator('#notesSection').isVisible(), false);
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', '每周维护');
    assert.equal(await page.locator('.url-tile').count(), 1);
    assert(await nasTile.isVisible());
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', 'ComfyUI');
    assert.strictEqual(await page.locator('.url-tile').count(), 1);
    assert.strictEqual(await page.locator('.memo-card').count(), 1);
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', '');

    // 9b. Unified Settings dropdown: module checkboxes hide #viewSeg when only 1 module enabled
    await page.click('#settingsMenuBtn');
    await page.locator('#settingsMenu').waitFor({ state: 'visible' });
    await page.uncheck('#modNotesCheck');
    assert.strictEqual(await page.locator('#viewSeg').isVisible(), false, 'Tab switcher auto-hides with single module');
    assert.strictEqual(await page.locator('#notesSection').isVisible(), false);
    assert.strictEqual(await page.locator('#urlBoardSection').isVisible(), true);
    // Attempting to uncheck the last remaining module keeps it checked
    await page.click('#modNavCheck');
    assert.strictEqual(await page.locator('#modNavCheck').isChecked(), true, 'at least 1 module stays enabled');
    // Re-enable notes module -> tab switcher returns
    await page.check('#modNotesCheck');
    assert.strictEqual(await page.locator('#viewSeg').isVisible(), true, 'Tab switcher restored');
    await page.click('[data-default-view="nav"]');

    // Capture live light screenshot (Nav tab with settings dropdown visible)
    await page.click('#closeSettings');
    await page.click('#settingsMenuBtn');
    await page.screenshot({ path: path.join(SHOT_DIR, 'live-e2e-light.png'), fullPage: true });

    // 10. Dark theme via unified settings dropdown + reload persistence check
    await page.click('#themeDarkBtn');
    await page.keyboard.press('Escape');
    assert.strictEqual(await page.locator('html').getAttribute('data-theme'), 'dark');
    await page.screenshot({ path: path.join(SHOT_DIR, 'live-e2e-dark.png'), fullPage: true });

    await page.reload({ waitUntil: 'networkidle' });
    assert.strictEqual(await page.locator('#urlBoardSection').isVisible(), true, 'defaultView=nav respected on reload');
    assert.strictEqual(await page.locator('#notesSection').isVisible(), false, 'notes hidden on reload');
    assert.strictEqual(await page.locator('.url-tile').count(), 6, 'links persisted');
    assert.equal(await nasTile.locator('.intro').textContent(), intro);
    await page.keyboard.press('Control+k');
    await page.fill('.palette input', '每周维护');
    assert.equal(await page.locator('.palette .result small').first().textContent(), intro);
    await page.keyboard.press('Escape');
    await page.click('[data-view-tab="notes"]');
    assert.strictEqual(await page.locator('.memo-card').count(), 5, 'notes persisted');

    // 11. Mobile 390px single-row tabs, search and settings topbar & zero overflow check
    await page.click('[data-view-tab="nav"]');
    await page.setViewportSize({ width: 390, height: 844 });
    const mob = await page.evaluate(() => {
      const controls = document.querySelectorAll('.view-seg, #openSearch');
      const gear = document.querySelector('#settingsMenuBtn').getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth > window.innerWidth + 1,
        sameRow: [...controls].every(el => Math.abs(el.getBoundingClientRect().top - gear.top) < 6),
        brandHidden: !document.querySelector('.brand').getClientRects().length,
      };
    });
    assert.strictEqual(mob.overflow, false, 'no horizontal overflow at 390px');
    assert(mob.brandHidden && mob.sameRow, 'Mobile toolbar fits on one row without branding');
    await page.click("#openSearch");
    assert(await page.locator(".palette").isVisible());
    await page.keyboard.press("Escape");
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', '每周维护');
    assert.equal(await page.locator('.url-tile').count(), 1);
    assert(await nasTile.isVisible());
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', 'ComfyUI');
    assert.strictEqual(await page.locator('.url-tile').count(), 1);
    await page.focus('#globalSearch');
    await page.fill('#globalSearch', '');
    await page.locator('#globalSearch').blur();
    assert(await page.locator('#viewSeg').isVisible());
    await page.waitForTimeout(500);
    await page.screenshot({ path: path.join(SHOT_DIR, 'live-e2e-mobile.png'), fullPage: true });

    await require('./edit_mode.cjs')({browser, url, errors});
    await require('./notes_tags.cjs')({browser, url, errors});
    await require('./workflows.cjs')({browser, url, errors});
    await require('./gestures.cjs')({browser, url, errors});
    await require('./desk.cjs')({browser, url, shots: SHOT_DIR, errors});
    await require('./modern.cjs')({browser, url, errors});
    await require('./toolbar.cjs')({browser, url, errors});
    await require('./icons.cjs')({browser, url, errors, shots:SHOT_DIR});
    await require('./inline.cjs')({browser, url, errors});
    await require("./live.cjs")({browser,url,errors});
    await require("./blocks.cjs")({browser,url,errors});
    await require('./exit-block.cjs')({browser,url,errors});
    await require('./replace-markdown.cjs')({browser,url,errors});
    await require("./unified.cjs")({browser, url, errors});
    assert.deepStrictEqual(errors, [], 'no console or page errors: ' + errors.join('; '));
    console.log('PASS: NavNotes E2E (two separate tabs, cross-search badge, unified settings dropdown, module toggles, default view, dark mode, 390px compact topbar)');
  } finally {
    await browser.close();
    server.close();
  }
})();
