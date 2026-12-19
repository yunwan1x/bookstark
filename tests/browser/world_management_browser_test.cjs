// Run via TestWorldManagementBrowser. All mutations stay in its temporary database.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;

(async () => {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const browser = await chromium.launch({args:['--disable-webgl']});
  const errors = [];
  async function login(account, width) {
    const page = await browser.newPage({ viewport: {width, height:800}, locale:'zh-CN',
      reducedMotion:'reduce', serviceWorkers:'block' });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => errors.push(e.message));
    const response = await page.request.post(origin + '/api/login',
      {data:{account, password:process.env.BOOKSTARK_TEST_PASSWORD}});
    assert.equal(response.status(), 200);
    await page.route('**/*', r => r.request().url().startsWith(origin) ? r.continue() : r.abort());
    return page;
  }
  try {
    const p = await login('admin', 390);
    const visit = async path => {
      const response = await p.goto(origin + path + '?view=voxel', {waitUntil:'domcontentloaded'});
      assert.equal(response.status(), 200);
      await p.waitForSelector('.room-book main');
      assert.equal(await p.locator('html').getAttribute('data-world-room'), path);
      assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), path);
    };
    const directory = async tab => {
      if (await p.locator('#roomMenu').isVisible()) await p.click('#roomMenu');
      await p.click(`#roomLinks a[href*="tab=${tab}"]`);
      await p.waitForSelector(`#panel-${tab}`);
      assert.equal(await p.locator(`#tab-${tab}`).getAttribute('aria-selected'), 'true');
      assert.equal(new URL(p.url()).searchParams.get('view'), 'voxel');
      assert.equal(await p.locator('#roomDrawer').isVisible(), false);
    };
    await p.goto(origin + '/world#study');
    await p.waitForSelector('body[data-place=study]');
    await p.click('#worldAccount summary');
    await p.click('#worldAccount .hall-link');
    await p.waitForSelector('#member-list details');
    assert.equal(await p.locator('#roomPendingCount').innerText(), '1');
    await p.click('#roomPending');
    await p.waitForFunction(() => document.querySelectorAll('#member-list .member-card').length === 1);
    const row = p.locator('#member-list .member-card');
    assert.match(await row.innerText(), /shen/);
    assert.equal(await row.locator('.member-actions').isVisible(), false);
    await row.locator('summary').click();
    await row.locator('button[onclick^="approveMember"]').waitFor();
    await p.click('#roomPending');
    await p.fill('#roomAccount', 'STAFF');
    await p.waitForSelector('#member-list summary:has-text("staff"):only-of-type');
    await p.waitForFunction(() => document.querySelectorAll('#member-list .member-card').length === 1);
    assert.match(await row.innerText(), /staff/);
    const filtered = await (await p.request.get(origin+'/api/admin/members?pageSize=1&keyword=STAFF')).json();
    assert.equal(filtered.total, 1);
    assert.equal(filtered.data[0].account, 'staff');
    await directory('comments');
    await p.reload();
    await p.waitForSelector('#panel-comments');
    assert.equal(new URL(await p.locator('#roomFlat').getAttribute('href'), origin).searchParams.get('tab'), 'comments');
    for (const tab of ['settings','news','ai','data','members']) await directory(tab);
    await p.click('#roomMenu');
    await p.keyboard.press('Escape');
    await p.waitForSelector('#roomDrawer', {state:'hidden'});
    assert.equal(new URL(p.url()).pathname, '/admin/system');
    for (const path of ['/admin/dashboard','/admin/tool-market','/images','/trash','/labels','/home']) await visit(path);
    assert.equal(await p.locator('.home-stat').first().getAttribute('href'), '/world#notes');
    await visit('/profile');
    assert.equal(await p.locator('#default-home option[value=world]').count(), 1);
    const theme = await p.inputValue('#profile-theme');
    const lamp = await p.locator('html').getAttribute('data-theme');
    await p.click('#roomLamp');
    const changed = await p.locator('html').getAttribute('data-theme');
    assert.notEqual(changed, lamp);
    assert.equal(await p.inputValue('#profile-theme'), theme);
    await p.setViewportSize({width:1360,height:820});
    for (const tab of ['reminders','pwa','api','friend-links','profile']) await directory(tab);
    await p.setViewportSize({width:320,height:700});
    await visit('/topics');
    assert.equal(await p.locator('html').getAttribute('data-theme'), changed);
    await p.click('#topicFabBtn');
    await p.fill('#newTopicTitle', '湖边的计划');
    await Promise.all([
      p.waitForResponse(r => r.request().method() === 'POST' && r.url().endsWith('/api/topics') && r.ok()),
      p.click('#topicCreateForm button[type=submit]')
    ]);
    await p.waitForSelector('#topicCreateModal[aria-hidden=true]', {state:'attached'});
    await visit('/search');
    await p.fill('#search-page-input','湖边的计划');
    await p.press('#search-page-input','Enter');
    const result = p.locator('.search-item[href^="/topics"]').first();
    await result.waitFor();
    assert.equal(new URL(p.url()).searchParams.get('view'), 'voxel');
    await result.click();
    await p.waitForSelector('html[data-world-room="/topics"] .room-book');
    assert.ok(new URL(p.url()).searchParams.has('id'));
    await p.click('#roomFlat');
    await p.waitForURL(url => url.pathname === '/topics' && !url.searchParams.has('view'));
    assert.equal(await p.locator('#roomRail').count(), 0);
    await p.goto(origin+'/admin/system');
    await p.waitForSelector('#member-list .member-card');
    assert.equal(await p.locator('#roomAccount, #roomRail, .room-book').count(), 0);

    const user = await login('staff', 320);
    await user.goto(origin+'/world');
    await user.click('#worldAccount summary');
    assert.equal(await user.locator('#worldAccount a[href^="/admin/"]').count(), 0);
    await user.click('#worldAccount a[href^="/profile"]');
    await user.waitForSelector('.room-book');
    assert.equal(await user.locator('.room-top a[href^="/admin/"], #roomLinks a[href*="friend-links"]').count(), 0);
    for (const path of ['/admin/system','/admin/dashboard','/admin/tool-market']) {
      const response = await user.request.get(origin+path+'?view=voxel', {maxRedirects:0});
      assert.equal(response.status(), 302, path);
    }
    assert.equal((await user.request.get(origin+'/api/admin/members')).status(), 403);
    assert.deepEqual(errors, []);
    console.log('PASS village and study menus, desk and hall, member filtering, tabs, topics, search, 2D and role boundaries');
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
