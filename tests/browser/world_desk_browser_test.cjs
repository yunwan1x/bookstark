// Run via TestWorldDeskBrowser against an isolated Go database. This suite
// exercises the real list, receipt, version conflict, task and bookmark APIs.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const path = require('node:path');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;

(async () => {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const browser = await chromium.launch({ headless: true, args: ['--disable-webgl'] });
  const page = await browser.newPage({ viewport: { width: 1366, height: 850 }, locale: 'zh-CN',
    serviceWorkers: 'block', reducedMotion: 'reduce' });
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  const request = page.request;
  const shot = async name => {
    if (shots) await page.screenshot({ path: path.join(shots, 'study-' + name + '.png') });
  };
  const action = key => page.locator(`[data-action="${key}"]`);
  const jump = key => page.locator(`#studyTabs [data-shelf="${key}"]`).click();
  const form = page.locator('#desk dialog[open]');
  const submit = async () => {
    await form.locator('button[type=submit]').click();
    await form.waitFor({ state: 'hidden' });
  };
  const push = '/api/offline/v1/notes/push';
  const save = async (route, fn, method = 'POST') => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url() === origin + route && r.request().method() === method),
      fn(),
    ]);
    assert.ok(response.ok(), `${route} ${response.status()}`);
    return (await response.json()).data;
  };
  try {
    await page.route('**/*', route => {
      const url = new URL(route.request().url());
      return url.origin === origin || ['blob:', 'data:'].includes(url.protocol) ? route.continue() : route.abort();
    });
    const login = await request.post(origin + '/api/login', { data: { account: 'admin', password: process.env.BOOKSTARK_TEST_PASSWORD } });
    assert.ok(login.ok());
    const headers = { Origin: origin, 'X-CSRF-Token': (await (await request.get(origin + '/api/csrf-token')).json()).csrf_token };
    const api = async (route, data, method = data ? 'POST' : 'GET') => {
      const res = await request.fetch(origin + route, { headers, data, method });
      const body = await res.json();
      assert.equal(body.code, 0, route + ' ' + body.message);
      return body.data;
    };
    const seed = String(Date.now()).slice(-7);
    const articleTitle = '沿着旧铁轨去看海 ' + seed;
    const paragraph = '桥下几条渔船挤在一起，船身漆得很鲜亮，倒影却被水纹揉成一块块碎玻璃。';
    const article = await api('/api/blogs', { blog_type: 'article', blog_title: articleTitle, editor_type: 'markdown',
      labels: '游记/海边,随笔',
      blog_content: '早班车在小站只停两分钟。我们拎着背包下车，站台上除了两排蓝椅子，还有一只在长椅底下打盹的黄狗。\n\n' +
        '## 站前的早点铺\n\n' + (paragraph + '\n\n').repeat(32) });
    const otherArticle = await api('/api/blogs', { blog_type: 'article', blog_title: '山谷日志 ' + seed, editor_type: 'markdown',
      labels: '技术/前端',
      blog_content: '山谷里的晨雾很快散去，远处是整齐的梯田。' });
    await page.goto(origin + '/world#study');
    await page.click('#studyItems [data-shelf=articles]');
    const lead = page.locator(`[data-article="${article.blog_id}"]`);
    const otherLead = page.locator(`[data-article="${otherArticle.blog_id}"]`);
    await lead.waitFor();
    await otherLead.waitFor();
    // Filter articles by hierarchical parent group "游记" and verify tag pills.
    await page.locator('.art-rail [data-group="游记"]').click();
    await page.locator('.bm-active-bar .bm-chip').filter({ hasText: '游记' }).waitFor();
    await lead.waitFor();
    assert.equal(await otherLead.count(), 0);
    await shot('articles');
    await page.locator('.bm-active-bar .bm-chip').first().click();
    await otherLead.waitFor();
    await page.fill('#desk-articles', seed);
    await lead.locator('[data-pick-tag="游记/海边"]').click();
    await page.waitForFunction(() => document.querySelectorAll('[data-article]').length === 1);
    await lead.click();
    const reading = page.locator('#reading');
    await page.locator('#reading .page-tags [data-action="add-tag"]').click();
    await page.locator('#reading .page-tag-input').fill('精选');
    await page.locator('#reading .page-tag-input').press('Enter');
    await page.locator('#reading .page-tag-pill').filter({ hasText: '精选' }).waitFor();
    assert.ok((await api('/api/blogs/' + article.blog_id)).labels.includes('精选'));
    await action('size').click();
    await reading.evaluate(el => el.scrollTop = (el.scrollHeight - el.clientHeight) * .4);
    await page.waitForFunction(() => document.querySelector('#readPct').textContent.includes('40%'));
    await action('rack').click();
    assert.match(await lead.textContent(), /40%/);
    await lead.click();
    assert.ok(await reading.evaluate(el => el.scrollTop > 0));
    await action('focus').click();
    await action('quote').nth(12).click();
    await shot('reading');
    const note = await save(push, () => action('clip').click());
    const body = page.locator('#paperText');
    assert.equal(await body.inputValue(), paragraph);
    const articleLink = `/notes?id=${article.blog_id}&tab=articles#paragraph-12`;
    const notesPath = '/api/blogs/' + note.blog_id;
    assert.ok((await api(notesPath)).blog_content.includes(articleLink));
    const noteTitle = '周日去海边 ' + seed;
    const taskTitle = '确认周日回程车次 ' + seed;
    await page.fill('#paperTitle', noteTitle);
    await body.fill(paragraph + '\n' + taskTitle);
    await save(push, () => action('save-note').click());
    const updated = await api(notesPath);
    assert.equal(updated.blog_title, noteTitle);
    assert.equal(updated.visibility, 0);
    assert.ok(updated.blog_content.includes(articleLink));
    await action('pin-note').click();
    await page.waitForSelector('[data-action=pin-note][aria-pressed=true]');
    // Add tag inline on the right notebook page and filter via permanent desktop left tag rail.
    await page.locator('.pages .page-tags [data-action="add-tag"]').click();
    await page.locator('.pages .page-tag-input').fill('灵感/海边');
    await page.locator('.pages .page-tag-input').press('Enter');
    await page.locator('.pages .page-tag-pill').filter({ hasText: '灵感/海边' }).waitFor();
    assert.ok((await api(notesPath)).labels.includes('灵感/海边'));
    await page.locator('.note-rail [data-label="灵感/海边"]').click();
    await page.locator('.index .bm-active-bar .bm-chip').filter({ hasText: '灵感/海边' }).waitFor();
    await page.locator('.entry').filter({ hasText: noteTitle }).waitFor();
    await shot('notebook');
    await page.locator('.index .bm-active-bar .bm-chip').click();

    await body.evaluate(el => el.setSelectionRange(el.value.indexOf('\n') + 1, el.value.length));
    await action('plan').click();
    assert.equal(await form.locator('[name=title]').inputValue(), taskTitle);
    const task = await save('/api/tasks', submit);
    const taskPath = '/api/tasks/' + task.task_id;
    const row = `[data-task="${task.task_id}"]`;
    assert.ok((await api(taskPath)).content.includes('/notes?id=' + note.blog_id));
    await action('view-task').click();
    await form.locator('button.source').click();
    assert.equal(await page.inputValue('#paperTitle'), noteTitle);
    await page.click('.pages .source');
    assert.equal(await page.textContent('#reading .quoted'), paragraph);
    await jump('tasks');
    await page.click(row + ' .taskTitle');
    await form.locator('[name=detail]').fill('记得带相机');
    await save(taskPath, submit, 'PUT');
    assert.ok((await api(taskPath)).content.includes('记得带相机'));
    await page.locator('.today ' + row).dragTo(page.locator('.lane.later h2'));
    await page.waitForSelector('.later ' + row);
    assert.notEqual((await api(taskPath)).due_date, task.due_date);
    await shot('board');
    await page.click(row + ' input');
    await page.waitForSelector('.done ' + row);
    await action('undo').click();
    await page.waitForSelector('.later ' + row);
    assert.equal((await api(taskPath)).done, false);

    // A newer edit in a second client must survive autosave and an explicit retry.
    await jump('notes');
    assert.equal(await page.inputValue('#paperTitle'), noteTitle);
    await api(notesPath, { blog_title: noteTitle, blog_content: '另一台设备已修改' }, 'PUT');
    await body.fill('保留我的草稿');
    await page.waitForSelector('.note-error');
    assert.equal(await body.inputValue(), '保留我的草稿');
    assert.equal((await api(notesPath)).blog_content, '另一台设备已修改');
    const copy = await save(push, () => action('save-copy').click());
    assert.notEqual(copy.blog_id, note.blog_id);
    assert.ok((await api('/api/blogs/' + copy.blog_id)).blog_content.startsWith('保留我的草稿'));

    // Desktop bookmarks: favicon + fallback, description, left tag tree, and click-icon site filter.
    await page.route(origin + '/api/favicon*', route => {
      const target = new URL(route.request().url()).searchParams.get('url') || '';
      if (target.includes('alpha.invalid')) {
        return route.fulfill({
          status: 200,
          contentType: 'image/svg+xml',
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><rect width="24" height="24" rx="5" fill="#105e52"/><circle cx="12" cy="12" r="5" fill="#efc476"/></svg>',
        });
      }
      return route.fulfill({ status: 404, body: '' });
    });
    await api('/api/bookmarks', {
      title: 'Alpha 首页 ' + seed,
      url: 'https://alpha.invalid',
      description: '验证根域名点击图标搜整站与真实图标显示。',
      favicon: 'https://alpha.invalid/favicon.svg',
      labels: '开发/前端',
      is_public: false,
    });
    await api('/api/bookmarks', {
      title: 'Alpha 文档 ' + seed,
      url: 'https://alpha.invalid/docs/' + seed,
      description: '同一个站点的子页面，用于验证整站筛选。',
      favicon: 'https://alpha.invalid/favicon.svg',
      labels: '开发/Go',
      is_public: false,
    });
    await api('/api/bookmarks', {
      title: 'Beta 笔记 ' + seed,
      url: 'https://beta.invalid/item/' + seed,
      description: '',
      favicon: 'https://beta.invalid/missing.ico',
      labels: '独立标签',
      is_public: false,
    });

    const longTitle='从洱海骑到喜洲，一路看山也看水的周末慢行指南 · '+seed;
    const longDesc='沿着湖边的小路慢慢骑，路上有旧码头、稻田和咖啡馆。日落前别忘了去海舌公园看看。'.repeat(5);
    await api('/api/bookmarks', {
      title:longTitle, url:'https://travel.invalid/'+seed, description:longDesc, is_public:false,
    });

    await jump('bookmarks');
    const alphaRoot = page.locator('.mark').filter({ hasText: 'Alpha 首页 ' + seed });
    const alphaDocs = page.locator('.mark').filter({ hasText: 'Alpha 文档 ' + seed });
    const betaRow = page.locator('.mark').filter({ hasText: 'Beta 笔记 ' + seed });
    await alphaRoot.waitFor();
    await alphaRoot.locator('.stamp.has-icon').waitFor();
    assert.match(await alphaRoot.locator('.desc-2').textContent(), /真实图标显示/);
    assert.equal(await alphaRoot.locator('.host-tag').textContent(), 'alpha.invalid');
    assert.equal(await betaRow.locator('.host-fallback').textContent(), 'beta.invalid');
    // Failed favicon gracefully keeps letter stamp without has-icon.
    await page.waitForFunction((text) => {
      const row = Array.from(document.querySelectorAll('.mark')).find(el => el.textContent.includes(text));
      return row && !row.querySelector('.stamp').classList.contains('has-icon') && !row.querySelector('.stamp img');
    }, 'Beta 笔记 ' + seed);

    // Filter by hierarchical parent group "开发" (OR across 开发/前端 and 开发/Go).
    await page.locator('.bm-rail [data-group="开发"]').click();
    await alphaDocs.waitFor();
    assert.equal(await betaRow.count(), 0);
    await page.locator('.bm-active-bar .bm-chip').first().click();
    await betaRow.waitFor();

    // Filter tag list locally via sidebar tag search.
    await page.fill('#desk-bookmark-tags', '独立');
    assert.equal(await page.locator('.bm-rail [data-label="独立标签"]').count(), 1);
    assert.equal(await page.locator('.bm-rail [data-group="开发"]').count(), 0);
    await page.fill('#desk-bookmark-tags', '');

    // Click site icon to search the whole site (matches both root URL and subpath).
    await alphaRoot.locator('[data-action="site-filter"]').click();
    await page.locator('.bm-active-bar .bm-chip').filter({ hasText: 'alpha.invalid' }).waitFor();
    await alphaRoot.waitFor();
    await alphaDocs.waitFor();
    assert.equal(await betaRow.count(), 0);
    await shot('desktop-marks-site');
    await page.locator('.bm-active-bar .bm-chip').filter({ hasText: 'alpha.invalid' }).click();
    await betaRow.waitFor();
    await shot('desktop-marks');

    // A small tablet used to show the tag rail and two narrow bookmark columns.
    const longRow=page.locator('.mark').filter({hasText:longTitle});
    const expand=longRow.locator('[data-action=expand-description]');
    assert.equal(await page.locator('#marks').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length),2);
    await page.setViewportSize({width:1024,height:768});
    await action('toggle-tags').waitFor();
    assert.equal(await page.locator('.bm-rail').evaluate(n=>n.inert),true);
    assert.equal(await page.locator('#marks').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length),1);
    await action('toggle-tags').click();
    await page.locator('.box.drawer-open .bm-rail [data-group="开发"]').waitFor();
    await page.keyboard.press('Escape');
    assert.equal(await action('toggle-tags').getAttribute('aria-expanded'),'false');
    await shot('tablet-marks');
    for(const width of [320,390]) {
      await page.setViewportSize({width,height:844});
      await expand.waitFor();
      await longRow.scrollIntoViewIfNeeded();
      const measure=()=>longRow.evaluate(row=>{
        const rect=s=>row.querySelector(s).getBoundingClientRect();
        const title=rect('.title-line b'),desc=rect('.desc-2'),bounds=row.getBoundingClientRect();
        return {height:bounds.height,lines:title.height/parseFloat(getComputedStyle(row.querySelector('b')).lineHeight),
          copyWidth:desc.width,rowWidth:bounds.width,clipped:row.querySelector('.desc-2').scrollHeight>desc.height+1,
          footerFits:rect('[data-action=star]').bottom<=bounds.bottom && rect('.mark-domain').top>=desc.bottom,
          overflow:row.scrollWidth>row.clientWidth+1};
      });
      const short=await measure();
      assert.ok(short.lines>1 && short.clipped && short.footerFits && !short.overflow);
      assert.ok(short.copyWidth>=short.rowWidth-2);
      assert.equal(await alphaRoot.locator('.mark-expand').isVisible(),false);
      assert.equal(await betaRow.locator('.mark-domain').innerText(),'beta.invalid');
      assert.equal(await longRow.locator('.mark-domain').innerText(),'travel.invalid');
      assert.equal(await longRow.locator('.mark-star-label').isVisible(),true);
      await expand.click();
      assert.equal(await expand.getAttribute('aria-expanded'),'true');
      const open=await measure();
      assert.ok(open.height>short.height+25 && !open.clipped && open.footerFits && !open.overflow);
      assert.equal(await longRow.locator('.desc-2').textContent(),longDesc);
      if(width===390)await shot('mobile-marks-expanded');
      await expand.click();
      assert.equal(await expand.getAttribute('aria-expanded'),'false');
      assert.equal((await measure()).height,short.height);
    }
    await shot('mobile-marks-list');
    const url = 'https://example.invalid/travel/' + seed;
    const desc = '沿着旧铁轨坐早班车去看海的路线备忘。';
    await action('add-bookmark').click();
    await form.locator('[name=url]').fill(url);
    await form.locator('[name=title]').fill('海边游记 ' + seed);
    await form.locator('[name=description]').fill(desc);
    await form.locator('[name=labels]').fill('出行/火车，海边');
    await submit();
    await action('toggle-tags').click();
    await page.locator('.box.drawer-open .bm-rail [data-label="出行/火车"]').click();
    await page.fill('#desk-bookmarks', seed);
    const mark = page.locator('.mark').filter({ hasText: seed });
    assert.equal(await mark.locator('a').getAttribute('href'), url);
    assert.equal(await mark.locator('.desc-2').textContent(), desc);
    await mark.locator('[data-action=star]').click();
    await mark.locator('[data-action=star][aria-pressed=true]').waitFor();
    await action('toggle-tags').click();
    await page.locator('.box.drawer-open .bm-rail [data-filter="pinned"]').click();
    await mark.waitFor();
    await shot('mobile-marks');
    await mark.locator('[data-action=more]').click();
    const clip = await save(push, () => action('clip').click());
    assert.equal(await page.locator('.pages a.source').getAttribute('href'), url);
    assert.ok((await api('/api/blogs/' + clip.blog_id)).blog_content.includes(url));
    await body.fill('下个月再去一趟。');
    await shot('mobile-note');
    await save(push, () => action('save-note').click());
    await page.locator('.entry').filter({ hasText: '海边游记 ' + seed }).waitFor();
    await shot('mobile-index');
    // Mobile notebook tag drawer matches bookmarks and articles.
    await page.locator('.index [data-action="toggle-tags"]').click();
    await page.locator('.journal.drawer-open .note-rail [data-label="灵感/海边"]').waitFor();
    await shot('mobile-note-drawer');
    await page.locator('.journal.drawer-open .note-rail [data-label="灵感/海边"]').click();
    await page.locator('.index .bm-active-bar .bm-chip').filter({ hasText: '灵感/海边' }).waitFor();
    await page.locator('.entry').filter({ hasText: noteTitle }).waitFor();
    await page.locator('.index .bm-active-bar .bm-chip').click();
    await jump('tasks');
    await page.fill('#quickTitle', '手机端新任务 ' + seed);
    const quick = await save('/api/tasks', () => page.press('#quickTitle', 'Enter'));
    await page.waitForSelector(`[data-task="${quick.task_id}"]`);
    await shot('mobile-board');
    assert.deepEqual(errors, []);
  } catch (error) {
    await shot('failed');
    console.error(errors);
    throw error;
  } finally {
    await browser.close();
  }
})().catch(e => { console.error(e); process.exitCode = 1; });
