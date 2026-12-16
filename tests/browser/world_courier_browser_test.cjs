// TestWorldCourierBrowser uses a local Go model fixture behind the real assistant API.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;

(async () => {
  assert.equal(new URL(origin).hostname, '127.0.0.1');
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-rasterization'] });
  const context = await browser.newContext({
    serviceWorkers: 'block', reducedMotion: 'reduce', locale: 'zh-CN', viewport: {width:1366, height:850},
  });
  const page = await context.newPage(), errors = [];
  context.setDefaultNavigationTimeout(90000);
  context.on('weberror', error => errors.push(error.error().message));
  await context.route('**/*', route => {
    const target = new URL(route.request().url());
    return target.origin === origin || ['blob:', 'data:'].includes(target.protocol) ? route.continue() : route.abort();
  });
  const courier = page.locator('#courier');
  const reply = courier.locator('#reply');
  const input = courier.locator('#text');
  const pin = page.locator('[data-pin=ai]');
  const control = key => courier.locator('[data-do="' + key + '"]:visible').first();
  const click = key => control(key).click();
  const read = async url => {
    const response = await context.request.get(origin + url);
    assert.equal(response.status(), 200, url);
    return response.json();
  };
  const session = async () => (await read('/api/ai/assistant')).session;
  const submit = async (text, shortcut = false) => {
    await input.fill(text);
    if (shortcut) await input.press('Control+Enter');
    else await courier.locator('#send').click();
  };
  const shot = async name => {
    if (!shots) return;
    await fs.mkdir(shots, {recursive:true});
    await page.mouse.move(1,1);
    await page.screenshot({timeout:90000,path:path.join(shots, 'courier-' + name + '.png')});
  };
  const resolve = async action => {
    const [response] = await Promise.all([
      page.waitForResponse(r => r.url().startsWith(origin + '/api/ai/assistant/drafts/') && r.request().method() === 'POST'),
      click(action),
    ]);
    const request = response.request().postDataJSON();
    assert.equal(request.action, action);
    assert.deepEqual(Object.keys(request).sort(), ['action','session_id']);
    const {draft} = await response.json();
    assert.equal(draft.status, action === 'confirm' ? 'done' : 'cancelled');
    if (action === 'confirm') {
      await control('record').waitFor();
      assert.equal(await control('record').getAttribute('href'), draft.url);
    }
    return draft;
  };

  try {
    const login = await context.request.post(origin + '/api/login', {data:{account:'admin', password:process.env.BOOKSTARK_TEST_PASSWORD}});
    assert.equal(login.status(), 200);
    await page.goto(origin + '/world');
    await pin.click();
    await courier.waitFor();
    assert.equal(new URL(page.url()).hash, '#ai');
    assert.equal(await page.locator('#homeAssistant[open]').count(), 0);
    await page.waitForFunction(() => !document.querySelector('#courier #send').disabled);
    await click('info');
    const dialog = courier.locator('dialog[open]');
    await dialog.getByText(/标签页/).first().waitFor();
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});

    const question = '周末去厦门，怎么安排？';
    await submit(question, true);
    const title = reply.getByText('厦门两日慢游', {exact:true});
    await title.waitFor();
    const cards = courier.locator('#letter .post');
    await cards.nth(1).waitFor();
    assert.equal(await cards.count(), 2);
    assert.match(await cards.first().textContent(), /沙坡尾散步笔记/);
    assert.match(await cards.last().textContent(), /环岛路骑行/);
    await cards.first().click();
    const href = await dialog.locator('a').getAttribute('href');
    assert.match(href, /^\/notes\?tab=notes&id=\d+$/);
    await click('follow');
    assert.match(await input.inputValue(), /沙坡尾散步笔记/);
    await input.fill('');
    const record = await read('/api/blogs/' + new URL(href, origin).searchParams.get('id'));
    assert.equal(record.data.blog_title, '沙坡尾散步笔记');
    assert.deepEqual((await session()).messages, [], 'conversation must not be stored on the server');
    assert.ok(!await page.evaluate(q => JSON.stringify(localStorage).includes(q), question));
    await page.locator('#courier.three canvas#bird').waitFor();
    assert.ok(await courier.locator('canvas#bird').evaluate(canvas => canvas.getContext('webgl2') !== null));
    await shot('reply');

    // Hold one actual request until the courier room has closed. Returning to
    // the square must not abort the request or lose the turn.
    let resume;
    const gate = new Promise(resolve => { resume = resolve; });
    await page.route('**/api/ai/assistant/chat', async route => {await gate; await route.continue();}, {times:1});
    try {
      await submit('哪里看落日？');
      await click('village');
      await page.locator('[data-pin=ai][data-mail=busy]').waitFor();
    } finally { resume(); }
    await page.locator('[data-pin=ai][data-mail=unread]').click();
    await reply.locator('strong').filter({hasText:'沙坡尾避风坞'}).waitFor();
    await click('prev');
    await title.waitFor();
    await click('next');
    await click('prev');
    await page.setViewportSize({width:390, height:844});
    await shot('mobile');
    await click('sources');
    await dialog.locator('.post').first().click();
    await dialog.locator('a[href="' + href + '"]').waitFor();
    await page.keyboard.press('Escape');
    console.log('PASS real search, sources, tab-local context, background completion and page history');

    await click('task');
    await control('confirm').waitFor();
    assert.equal((await read('/api/tasks')).total, 0);
    const draftID = await reply.getAttribute('data-draft-id');
    assert.ok(draftID);
    await shot('task');
    // Same-tab 2D navigation must keep messages and citations. A different
    // tab can review server drafts, but has no private message history.
    const open2D = async tab => {
      await tab.goto(origin + '/home');
      await tab.locator('#homeAssistantOpen').click();
      await tab.locator('#homeAssistantSend:enabled').waitFor();
    };
    await open2D(page);
    await page.locator('#homeAssistantMessages a[href="' + href + '"]').waitFor();
    const other = await context.newPage();
    await open2D(other);
    assert.equal(await other.locator('.home-assistant-message').count(), 0);
    await other.locator('#homeAssistantDrafts [data-draft-id="' + draftID + '"]').waitFor();
    await other.close();
    await page.bringToFront();
    await page.goto(origin + '/world#ai');
    await click('drafts');
    await dialog.locator('[data-draft-id="' + draftID + '"]').click();
    const task = await resolve('confirm');
    assert.equal(task.id, draftID);
    const tasks = await read('/api/tasks');
    assert.equal(tasks.total, 1);
    assert.equal(tasks.data[0].content, '周日去环岛路骑行');
    assert.equal(tasks.data[0].due_date, '2030-05-05');
    await shot('saved');
    await click('original');
    await title.waitFor();
    await click('note');
    await control('confirm').waitFor();
    const notes = async () => (await read('/api/blogs?type=note')).total;
    const before = await notes();
    await resolve('cancel');
    assert.equal(await notes(), before);
    await click('original');
    await submit('请生成笔记');
    await control('confirm').waitFor();
    assert.equal(await notes(), before);
    const note = await resolve('confirm');
    assert.equal(await notes(), before + 1);
    const saved = await read('/api/blogs/' + new URL(note.url, origin).searchParams.get('id'));
    assert.equal(saved.data.visibility, 0);
    assert.equal(saved.data.blog_title, '湖畔旅行备忘');
    await click('original');
    console.log('PASS pending drafts restored after reload, explicit confirmation and cancellation, private note and task receipts');

    await submit('先等一下');
    await reply.getByText('仍在等待').first().waitFor();
    await click('stop');
    await control('refresh').waitFor();
    assert.equal(await input.inputValue(), '先等一下');
    await click('refresh');
    await courier.locator('#send[data-do=send]:enabled').waitFor();
    await submit('模拟中断');
    await control('refresh').waitFor();
    await click('refresh');
    await click('new');
    const previous = await session();
    await click('clear');
    await dialog.waitFor({state:'hidden'});
    await page.waitForFunction(() => !document.querySelector('#courier #send').disabled);
    const next = await session();
    assert.notEqual(next.id, previous.id);
    assert.equal(next.drafts.length, 0);
    assert.ok(!await page.evaluate(q => JSON.stringify(sessionStorage).includes(q), question));
    assert.equal((await read('/api/tasks')).total, 1);
    assert.equal(await notes(), before + 1);

    await page.addInitScript(() => {
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function(type,...args) {
        return type === 'webgl2' ? null : get.call(this,type,...args);
      };
    });
    await page.setViewportSize({width:320, height:568});
    await page.reload();
    await courier.locator('#fallback').waitFor();
    await courier.locator('#send[data-do=send]:enabled').waitFor();
    await submit(question);
    await title.waitFor();
    await click('village');
    await page.locator('.flat #extraPlaces [data-key=ai]').click();
    await title.waitFor();
    // Exercise the same streaming parser from the original 2D assistant too.
    // A completed answer must be restored by the 3D room on this same tab.
    await open2D(page);
    await page.locator('#homeAssistantInput').fill('哪里看落日？');
    await page.locator('#homeAssistantSend').click();
    await page.locator('#homeAssistantMessages article:not([data-streaming]) strong')
      .filter({hasText:'沙坡尾避风坞'}).waitFor();
    await page.goto(origin + '/world#ai');
    await reply.locator('strong').filter({hasText:'沙坡尾避风坞'}).waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS stop, retry, new conversation, direct navigation, small-screen WebGL fallback');
  } catch (err) {
    console.error('Courier state at failure:', page.url(), await courier.innerText({timeout:1000}).catch(()=>''), errors);
    await shot('failure').catch(()=>{});
    throw err;
  } finally {
    await browser.close();
  }
})().catch(err => { console.error(err); process.exitCode=1; });
