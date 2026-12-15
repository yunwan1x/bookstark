const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_WORLD_SHOTS;

(async () => {
  const browser = await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-gpu-rasterization']});
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:900},reducedMotion:'reduce'});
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
  async function exportImage(id) {
    const [download] = await Promise.all([page.waitForEvent('download'),page.locator('.print').click()]);
    assert.equal(download.suggestedFilename(),`BookStark-${id}.png`);
    const png = await fs.readFile(await download.path());
    assert.equal(png.toString('ascii',1,4),'PNG');
    const size = [png.readUInt32BE(16),png.readUInt32BE(20)];
    assert.deepEqual(size,await page.locator('.proof').evaluate(c=>[c.width,c.height]));
    if (shots) await fs.writeFile(path.join(shots,id+'.png'),png);
    await page.locator('.paper').waitFor({state:'visible'});
    return size;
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
    await page.locator('a.home-world').click();
    await page.locator('#landscape[data-ready]').waitFor();
    await page.locator('[data-pin=notes]').waitFor();
    assert.equal(await page.locator('#markers button:visible').count(),6);
    assert.equal(requests.includes('/api/tool-installs'),false);
    await shot('01-village');
    await page.keyboard.press('/');
    await page.fill('#query','洱海');
    await page.locator('#hits a[href="https://example.com/erhai"]').waitFor();
    assert.equal(await page.locator('[data-pin=bookmarks].match').count(),1);
    await shot('02-search');
    await page.keyboard.press('Escape');
    await page.fill('#query','');
    // Raycast the wooden sign itself, not its floating shortcut.
    await page.mouse.click(662,588);
    await page.locator('.postcard h3').waitFor();
    await shot('03-bookmark');
    await page.locator('.postcard button').click();
    const editor = page.locator('.desk textarea');
    assert.match(await editor.inputValue(),/example\.com\/erhai/);
    await page.locator('.desk input').fill('大理周末');
    await editor.fill((await editor.inputValue())+'\n\n预约两辆单车');
    await editor.evaluate(e=>e.setSelectionRange(e.value.length-6,e.value.length));
    await page.locator('.desk .small').click();
    assert.equal(await page.locator('.new-task input').inputValue(),'预约两辆单车');
    await page.locator('.new-task .primary').click();
    const done = page.getByRole('checkbox',{name:'预约两辆单车'});
    await done.waitFor();
    for (const next of [true,false]) {
      const saved = page.waitForResponse(r=>r.url().endsWith('/done') && r.request().method()==='PATCH');
      // The first 3D slip and the accessible checkbox share one action.
      if (next) {
        await page.evaluate(()=>new Promise(requestAnimationFrame));
        await page.mouse.move(323,438);
        await page.waitForFunction(()=>document.querySelector('#landscape').style.cursor==='pointer');
        await page.mouse.click(323,438);
      } else await done.click();
      assert.equal((await saved).status(),200);
      await page.waitForFunction(()=>!document.querySelector('.slip input:disabled'));
      assert.equal(await done.isChecked(),next);
      const tasks = await (await context.request.get(origin+'/api/tasks')).json();
      assert.equal(tasks.data.find(t=>t.content==='预约两辆单车').done,next);
      if (next) await shot('04-tasks');
    }
    await back();
    await page.locator('[data-key=notes]').click();
    assert.match(await editor.inputValue(),/预约两辆单车/);
    await page.locator('.desk .primary').click();
    await page.locator('.page summary').filter({hasText:'大理周末'}).click();
    await page.locator('.extract').filter({hasText:'预约两辆单车'}).waitFor();
    await shot('05-notes');
    await page.keyboard.press('Escape');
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
    const url = 'https://example.com/洱海';
    await page.locator('.source input').fill(url);
    await page.locator('.variants button').last().click();
    await page.locator('.swatch').nth(1).click();
    // Keep PNG readback independent of queued SwiftShader village frames.
    assert.equal(await page.locator('.proof').evaluate(c=>c.getContext('2d').getContextAttributes().willReadFrequently),true);
    await exportImage('qr');
    await shot('06-qr');
    await page.locator('.rack [data-cartridge=photo]').click();
    await page.locator('.variants button').last().click();
    await page.locator('.swatch').nth(2).click();
    await shot('07-photo');
    const local = await page.evaluate(()=>{
      const c=document.createElement('canvas'), ctx=c.getContext('2d',{willReadFrequently:true});
      ctx.fillStyle='white'; ctx.fillRect(0,0,300,150); ctx.fillStyle='black'; ctx.fillRect(135,45,30,90);
      return c.toDataURL().split(',')[1];
    });
    await page.locator('.source input').setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from(local,'base64')});
    await page.waitForFunction(()=>!document.querySelector('.source button').disabled);
    assert.deepEqual(await exportImage('photo'),[413,579]);
    assert.deepEqual(await page.locator('.proof').evaluate(c=>[...c.getContext('2d').getImageData(0,0,1,1).data]),[220,56,47,255]);
    await page.locator('.rack [data-cartridge=card]').click();
    await page.locator('.variants button').last().click();
    assert.deepEqual(await exportImage('card'),[1080,1080]);
    await shot('08-card');
    await page.locator('.rack [data-cartridge=qr]').click();
    assert.equal(await page.locator('.source input').inputValue(),url);
    assert.equal(await page.locator('.swatch').nth(1).getAttribute('aria-pressed'),'true');
    await page.locator('.drawer-btn').click();
    const installed = page.locator('.drawer a[href="/tools/run/9010"]');
    await installed.waitFor();
    assert.equal(requests.filter(p=>p==='/api/tool-installs').length,1);
    await shot('13-drawer');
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
    await page.setViewportSize({width:390,height:844});
    await page.waitForFunction(()=>document.querySelector('#landscape').width===390);
    await shot('09-mobile');
    await page.locator('[data-pin=tasks]').click();
    await page.locator('.slip').first().waitFor();
    await shot('14-mobile-board');
    await back();
    await page.locator('[data-key=tools]').click();
    assert.equal(await page.locator('.source input').inputValue(),url);
    await shot('10-mobile-press');
    await back();
    await page.locator('#exit').click();
    await page.waitForURL(origin+'/home');
    await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){return t==='webgl2'?null:get.call(this,t,...args);};});
    await page.goto(origin+'/world');
    await page.waitForSelector('.flat #sceneStatus');
    await shot('15-fallback');
    await page.locator('#shelf').click();
    await installed.waitFor();
    assert.equal(await page.locator('.room-card').count(),0);
    await page.keyboard.press('Escape');
    await page.locator('.proof').waitFor();
    assert.deepEqual(errors,[]);
    console.log('PASS village, search, bookmark -> draft -> task, save, chapter, files, three PNG exports, tool isolation, mobile and WebGL fallback');
  } catch (error) {
    console.error(errors,await page.locator('body').innerText().catch(()=>''));
    await shot('failure');
    throw error;
  } finally {await browser.close();}
})();
