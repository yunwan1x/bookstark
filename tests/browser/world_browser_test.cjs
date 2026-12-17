const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;

(async () => {
  const browser = await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:900},reducedMotion:'reduce',locale:'zh-CN'});
  const page = await context.newPage();
  page.setDefaultTimeout(30000);
  const errors = [], requests = [];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('request',req=>{
    if (req.headers().referer === origin+'/world') requests.push(new URL(req.url()).pathname);
  });
  async function shot(name) {
    if (!shots) return;
    await fs.mkdir(shots,{recursive:true});
    await page.mouse.move(0,0);
    await page.screenshot({path:path.join(shots,name+'.png')});
  }
  async function create(url,data) {
    const csrf = (await context.cookies(origin)).find(c=>c.name==='csrf_token');
    const result = await context.request.post(origin+url,{headers:{'X-CSRF-Token':csrf.value},data});
    const json = await result.json();
    assert.equal(json.code,0,JSON.stringify(json));
    return json.data;
  }
  async function back() {
    await page.locator('#back').click();
    await page.locator('#dock').waitFor({state:'visible'});
  }
  async function closePanel() {
    await page.keyboard.press('Escape');
    await page.locator('dialog[open]').waitFor({state:'hidden'});
  }
  async function instruments() {
    const dials = page.locator('#instruments .dial:visible');
    assert.deepEqual(await dials.locator('span').allTextContents(), ['北京','伦敦','纽约']);
    for (const time of await dials.locator('time').allTextContents()) assert.match(time,/^\d\d:\d\d$/);
    await dials.first().click();
    assert.equal(await page.locator('dialog[open] .clock-row').count(),3);
    await closePanel();
    const stats = page.locator('[data-instrument=stats]');
    await stats.locator('.counts').click();
    await page.locator('dialog[open] .daily-visits').waitFor();
    assert.equal(await page.locator('dialog[open] .visit-trend li').count(),7);
    assert.equal(await page.locator('dialog[open] .daily-visits td').count(),4);
    await shot('16-visits');
    await closePanel();
    await stats.locator('.counter-switch').click();
    assert.match(await stats.locator('.counts').textContent(),/累计访问访客\d+/);
    await stats.locator('.counter-switch').click();
    const radio = page.locator('[data-instrument=radio]');
    await radio.locator('.tuner').click();
    await page.locator('dialog[open].radio-console .st-card').first().waitFor();
    await page.waitForFunction(() => document.querySelectorAll('dialog[open] .st-card').length >= 9);
    await page.locator('#vanVolume').fill('35');
    assert.equal(await page.locator('#instruments audio').evaluate(el=>el.volume),.35);
    assert.equal(await radio.locator('.radio-play').getAttribute('aria-pressed'),'false');
    assert.ok(!requests.includes('/static/tv-preview/hls.min.js'),'No radio stream before play');
    await shot('17-radio');
    await page.locator('dialog[open] [data-band=music]').click();
    await page.locator('dialog[open] .st-card').filter({ hasText: 'FIP Jazz' }).waitFor();
    await page.locator('dialog[open] .st-card').filter({ hasText: 'FIP Jazz' }).locator('.st-fav').click();
    await page.locator('dialog[open] [data-band=favorites]').click();
    await page.locator('dialog[open] .st-card').filter({ hasText: 'FIP Jazz' }).waitFor();
    await page.locator('dialog[open] [data-band=language]').click();
    await page.locator('dialog[open] .st-card').filter({ hasText: 'BBC' }).first().waitFor();
    await shot('17-radio-bands');
    await closePanel();
    await page.locator('[data-pin=ai]').click();
    await page.locator('#aiDisabled[open]').waitFor();
    await closePanel();
  }
  try {
    const login = await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});
    assert.equal(login.status(),200);
    await page.goto(origin+'/home');
    const book = await create('/api/books',{book_name:'城市慢行指南'});
    await create(`/api/books/${book.book_id}/docs`,{document_name:'环湖路线',doc_type:'markdown'});
    await create('/api/bookmarks',{title:'洱海骑行路线图',url:'https://example.com/erhai',favicon:'/static/favicon.ico'});
    await create('/api/tasks',{content:'确认周末天气预报'});
    await create('/api/tasks',{content:'打包防晒用品和水壶'});
    // Keep the clocks still while comparing mobile street pixels below the toolbar.
    await page.clock.setFixedTime(new Date('2026-12-17T14:20:00Z'));
    await page.locator('a.home-world').click();
    await page.locator('#landscape[data-ready]').waitFor();
    await page.locator('[data-pin=bookmarks]').waitFor();
    assert.equal(await page.locator('#markers button').count(),9);
    assert.equal(await page.locator('#dock [data-key]:visible').count(),7);
    assert.equal(requests.includes('/api/tool-installs'),false);
    await shot('01-village');
    assert.equal(await page.locator('#shelf').count(),0);
    // Each facade is a separate 3D target, including its raised name plate.
    for(const [key,x,y] of [['articles',275,400],['books',720,355],['notes',1165,400]]) {
      await page.locator('[data-waypoint=plaza]').click();
      await page.waitForURL(origin+'/world#plaza');
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      if(key==='books') await shot('19-plaza');
      await page.mouse.click(x,y);
      await page.waitForURL(origin+'/world#'+key);
      if(key==='books') await page.locator('.spine summary').waitFor();
      await back();
      await page.locator('[data-waypoint=topics]').waitFor();
    }
    await instruments();
    await page.keyboard.press('/');
    await page.fill('#query','洱海');
    await page.locator('#hits a[href="https://example.com/erhai"]').waitFor();
    assert.equal(await page.locator('[data-pin=bookmarks].match').count(),1);
    await shot('02-search');
    await page.keyboard.press('Escape');
    await page.fill('#query','');
    // Raycast the wooden sign itself, not its floating shortcut.
    const sign = await page.locator('[data-pin=bookmarks]').boundingBox();
    const wood = [sign.x+sign.width/2,sign.y+sign.height+35];
    assert.equal(await page.evaluate(pos=>document.elementFromPoint(...pos).id,wood),'landscape');
    await page.mouse.click(...wood);
    await page.locator('#marks .mark a[href="https://example.com/erhai"]').waitFor();
    await shot('03-bookmark');
    await page.locator('[data-action=more]').click();
    await page.locator('#desk dialog[open] [data-action=clip]').click();
    const editor = page.locator('#paperText');
    assert.equal(await page.locator('.pages a.source').getAttribute('href'),'https://example.com/erhai');
    await page.locator('#paperTitle').fill('大理周末');
    await editor.fill('查看天气预报\n\n预约两辆单车');
    await editor.evaluate(e=>e.setSelectionRange(e.value.length-6,e.value.length));
    await page.locator('[data-action=plan]').click();
    const modal = page.locator('#desk dialog[open]');
    assert.equal(await modal.locator('[name=title]').inputValue(),'预约两辆单车');
    await modal.locator('button[type=submit]').click();
    await page.locator('#notice [data-action=view-task]').click();
    await modal.locator('[data-action=close]').click();
    const done = page.getByRole('checkbox',{name:'预约两辆单车'});
    await done.waitFor();
    for (const next of [true,false]) {
      const saved = page.waitForResponse(r=>r.url().endsWith('/done') && r.request().method()==='PATCH');
      await done.click();
      assert.equal((await saved).status(),200);
      await page.locator(next?'.lane.done':'.lane.today').getByRole('checkbox',{name:'预约两辆单车'}).waitFor();
      assert.equal(await done.isChecked(),next);
      const tasks = await (await context.request.get(origin+'/api/tasks')).json();
      assert.equal(tasks.data.find(t=>t.content.startsWith('预约两辆单车\n')).done,next);
      if (next) await shot('04-tasks');
    }
    await back();
    await page.locator('[data-pin=study]').click();
    await page.locator('#studyHome').waitFor();
    assert.equal(await page.locator('#studyItems [data-shelf]:visible').count(),4);
    await shot('18-study');
    await page.locator('#studyItems [data-shelf=notes]').click();
    assert.match(await editor.inputValue(),/预约两辆单车/);
    await page.locator('[data-action=save-note]').click();
    await page.locator('#noteList .entry').filter({hasText:'大理周末'}).click();
    await page.locator('[data-action=preview]').click();
    await page.locator('.note-preview').filter({hasText:'预约两辆单车'}).waitFor();
    await shot('05-notes');
    await page.locator('#studyTabs [data-shelf=articles]').click();
    await page.locator('#headlines').waitFor();
    await page.keyboard.press('Escape');
    await page.locator('#studyHome').waitFor();
    await back();
    await page.locator('[data-key=books]').click();
    await page.locator('.spine summary').click();
    await page.locator('a.chapter').filter({hasText:'环湖路线'}).waitFor();
    await shot('11-books');
    await back();
    await page.locator('[data-key=files]').click();
    await page.locator('button.file').filter({hasText:'旅行'}).click();
    const file = page.locator('a.file[download="路线.txt"]');
    await file.waitFor();
    await shot('12-files');
    const [downloaded] = await Promise.all([page.waitForEvent('download'),file.click()]);
    assert.equal(await fs.readFile(await downloaded.path(),'utf8'),'环洱海');
    await back();
    await page.locator('[data-key=tools]').click();
    const desk = page.locator('.workbench [data-builtin]');
    assert.deepEqual(await desk.evaluateAll(items=>items.map(b=>b.dataset.builtin)), ['radio','vault','tv']);
    assert.equal(await page.locator('[data-cartridge],.machine').count(),0);
    await shot('06-workshop');
    await page.locator('.drawer-btn').click();
    const installed = page.locator('.drawer a[href="/tools/run/9010"]');
    await installed.waitFor();
    assert.equal(requests.filter(p=>p==='/api/tool-installs').length,1);
    await shot('13-drawer');
    assert.equal(await page.locator('.drawer [data-builtin]:visible').count(),3);
    await page.locator('.drawer input').fill('2FA');
    assert.equal(await page.locator('.drawer [data-builtin]:visible').count(),1);
    assert.ok(await page.locator('.drawer [data-builtin=vault]').isVisible());
    await page.locator('.drawer input').fill('不存在');
    assert.equal(await installed.count(),0);
    await page.locator('.drawer input').fill('旅途');
    assert(!requests.some(p=>p.includes('/api/tool-installs/')));
    const popup = page.waitForEvent('popup');
    await installed.click();
    const tool = await popup;
    await tool.frameLocator('#marketFrameHost iframe').locator('#fixture').waitFor({timeout:12000});
    await tool.close();
    await page.keyboard.press('Escape');
    await back();
    await page.setViewportSize({width:514,height:995});
    await page.waitForFunction(()=>document.querySelector('#landscape').width===514);
    assert.equal(await page.locator('.brand').isVisible(),false);
    assert.equal(await page.locator('#query').isVisible(),false);
    const exitRect=await page.locator('#exit').boundingBox();
    const street={clip:{x:0,y:69,width:514,height:926}};
    const closed=await page.screenshot(street);
    await page.locator('#searchOpen').click();
    assert.equal(await page.locator('#query').isVisible(),true);
    assert.deepEqual(await page.locator('#exit').boundingBox(),exitRect);
    assert.ok(closed.equals(await page.screenshot(street)), 'Mobile search must leave the street unchanged');
    await page.locator('#searchClose').click();
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.querySelector('#landscape').width===390);
    await shot('09-mobile');
    assert.equal(await page.locator('[data-instrument]:visible').count(),5);
    await page.locator('[data-pin=tasks]').click();
    await page.locator('.slip').first().waitFor();
    await shot('14-mobile-board');
    await back();
    await page.locator('[data-key=tools]').click();
    assert.equal(await page.locator('.workbench [data-builtin]:visible').count(),3);
    await shot('10-mobile-workshop');
    await back();
    await page.locator('#exit').click();
    await page.waitForURL(origin+'/home');
    await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:get.call(this,t,...args);};});
    await page.goto(origin+'/world');
    await page.waitForSelector('.flat #sceneStatus');
    const fallbackLinks = page.locator('#extraPlaces');
    await fallbackLinks.waitFor();
    assert.ok(await fallbackLinks.evaluate(nav => [...document.querySelectorAll('#instruments .instrument')].every(
      item => item.getBoundingClientRect().bottom <= nav.getBoundingClientRect().top
    )), 'Fallback study and AI shortcuts should sit below the clocks, visits and radio');
    await shot('15-fallback');
    await fallbackLinks.locator('[data-key=study]').click();
    await page.locator('#studyHome').waitFor();
    await back();
    assert.equal(await page.locator('#shelf').count(),0);
    await page.locator('#dock [data-key=tools]').click();
    await page.locator('#workshop .drawer-btn').click();
    await installed.waitFor();
    assert.equal(await page.locator('.room-card').count(),0);
    await page.keyboard.press('Escape');
    await desk.first().waitFor();
    assert.ok(!requests.some(p=>p.startsWith('/api/tool-builtins/')), 'Browsing never installs a tool');
    assert.deepEqual(errors,[]);
    console.log('PASS village, clocks, visits, radio, AI, search, signpost -> note -> task, study, chapter, files, three built-ins, tool isolation, mobile and WebGL fallback');
  } catch (error) {
    console.error(errors,await page.locator('body').innerText().catch(()=>''));
    await shot('failure');
    throw error;
  } finally {await browser.close();}
})();
