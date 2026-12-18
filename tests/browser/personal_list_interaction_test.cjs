'use strict';

// Needs a disposable BookStark instance initialized with the fixture admin.
// Call only with a loopback origin. Test creates synthetic data in this database.
const assert = require('node:assert/strict');

module.exports = async function testPersonalLists(browser, origin, password) {
 if (!/^(?:127\.0\.0\.1|localhost)$/.test(new URL(origin).hostname)) throw Error('Disposable loopback server required');
 const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:960},locale:'zh-CN'});
 const page = await context.newPage();
 const errors = [];
 page.on('pageerror', e=>errors.push(e.message));
 try {
  const response = await context.request.post(origin+'/api/login',{data:{account:'admin',password}});
  assert.ok(response.ok());
  await context.request.get(origin+'/api/csrf-token');
  const csrf = (await context.cookies(origin)).find(x=>x.name==='csrf_token');
  assert.ok(csrf);
  async function seed(endpoint,data) {
    const response=await context.request.post(origin+endpoint,{data,headers:{'X-CSRF-Token':csrf.value}});
    assert.equal((await response.json()).code,0,endpoint);
  }
  for (const title of ['摄影工作簿','城市步行手账']) await seed('/api/books',{book_name:title});
  await seed('/api/bookmarks',{title:'MDN Web Docs',url:'https://example.test/mdn',favicon:'/static/favicon.svg'});
  await seed('/api/bookmarks',{title:'GitHub Docs',url:'https://example.test/git',favicon:'/static/favicon.svg'});
  await seed('/api/blogs',{blog_title:'浏览器回归测试笔记',blog_type:'note',blog_content:'测试',visibility:0});
  const results={};
  for(const [name,route,input,pattern,slow,fast,row,figure] of [
    ['books','/books','#book-search','/api/books','摄影','城市','.book-shelf-item','城市步行手账'],
    ['bookmarks','/bookmarks','#bm-search','/api/bookmarks','MDN','GitHub','.bm-row','GitHub Docs'],
  ]){
    await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    await page.locator(row).first().waitFor();
    const search=page.locator(input);
    // Artificial latency is confined to GET reads against this disposable app.
    let release; const delayed = new Promise(resolve=>{release=resolve;});
    let started; const handled = new Promise(resolve=>{started=resolve;});
    const h=async r=>{
      const kw=new URL(r.request().url()).searchParams.get('keyword');
      if(kw!==slow){await r.continue();return;}
      started();
      try{const response=await r.fetch();await delayed;await r.fulfill({response});}catch{}
    };
    const glob='**'+pattern+'?*';
    await page.route(glob,h);
    await search.fill(slow);await search.press('Enter');await handled;
    await search.fill(fast);await search.press('Enter');
    await page.locator(row).filter({hasText:figure}).first().waitFor({timeout:8000});
    release(); await page.waitForTimeout(500);
    results[name]={latestDisplayed:(await page.locator(row).allTextContents()).some(x=>x.includes(figure))};
    await page.unroute(glob,h);
    await search.fill('');await search.press('Enter');
    await page.locator(row).first().waitFor();
    const reject=async r=>r.abort('failed');
    await page.route(glob,reject);
    await search.fill(fast);await search.press('Enter');
    await page.waitForTimeout(350);
    await page.unroute(glob,reject);
    const retry=page.locator(name==='books'?'#book-list [data-list-retry]':'#bm-list [data-list-retry]');
    results[name].retryVisible=await retry.isVisible();
    if(results[name].retryVisible){
      await retry.click();
      await page.locator(row).filter({hasText:figure}).first().waitFor({timeout:8000});
      results[name].retryRestored=true;
    }
  }
  let releaseMeta, startMeta;
  const metaReady=new Promise(r=>{startMeta=r;});
  const metaDelay=new Promise(r=>{releaseMeta=r;});
  await page.route('**/api/bookmarks/check/?**',r=>r.fulfill({json:{}}));
  await page.route('**/api/favicon?**',r=>r.abort());
  await page.route('**/api/fetch-meta',async r=>{
    startMeta(); await metaDelay;
    await r.fulfill({json:{code:0,data:{title:'网页自动读出的标题',description:'演示简介'}}});
  });
  await page.locator('#bm-add-btn').click();
  const bmTitle=page.locator('#bm-b-title');
  const bmURL=page.locator('#bm-b-url');
  await bmURL.fill('https://example.com/bookmark-demo');
  await bmURL.focus();
  await page.waitForTimeout(160); // allow dialog setup before leaving the field
  await bmTitle.focus();
  await Promise.race([metaReady,new Promise((_,reject)=>setTimeout(()=>reject(Error('metadata lookup did not start')),4000))]);
  await bmTitle.fill('我手填的标题');
  releaseMeta(); await page.waitForTimeout(250);
  results.bookmarkForm={manualTitlePreserved:(await bmTitle.inputValue())==='我手填的标题'};
  await page.locator('#bm-form-cancel').click();
  await page.unroute('**/api/fetch-meta');
  await page.unroute('**/api/bookmarks/check/?**');
  await page.unroute('**/api/favicon?**');
  await page.setViewportSize({width:768,height:900});
  const filters=page.locator('#bm-tag-btn');
  const advanced=page.locator('#bm-drawer [aria-controls=bm-drawer-panel-adv]');
  await filters.press('Enter');
  await advanced.press('Space');
  await page.locator('#bm-drawer-panel-adv').waitFor({state:'visible'});
  assert.equal(await advanced.getAttribute('aria-pressed'),'true');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>document.activeElement.id),'bm-tag-btn');
  await filters.press('Enter');
  await page.setViewportSize({width:900,height:900});
  await page.waitForFunction(()=>!document.getElementById('bm-drawer').classList.contains('active') && !document.body.style.overflow);
  assert.equal(await filters.getAttribute('aria-controls'),'bm-sidebar');

  await page.setViewportSize({width:390,height:844});
  await page.goto(origin+'/home',{waitUntil:'domcontentloaded'});
  await page.locator('#homeGrid .home-card').first().waitFor();
  await page.locator('.home-create-inline').click();await page.locator('#homeCreate').waitFor();
  await page.keyboard.press('Escape'); await page.locator('#homeCreate').waitFor({state:'hidden'});
  await page.locator('#homeCalendarToggle').click();await page.locator('#homeCalendarDrawer').waitFor();
  await page.locator('#homeCalendarDrawer #homePrevMonth').click();
  await page.keyboard.press('Escape');await page.locator('#homeCalendarDrawer').waitFor({state:'hidden'});
  results.home={createAndCalendar:true,primary:await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-primary').trim()),background:await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim())};

  for(const name of ['books','bookmarks']) {
    assert.ok(results[name].latestDisplayed,name+': late results replaced the current filter');
    assert.ok(results[name].retryRestored,name+': retry failed to recover results');
  }
  assert.ok(results.bookmarkForm.manualTitlePreserved,'metadata must not overwrite a manually entered title');
  assert.deepEqual(errors,[]);
  console.log('PASS personal lists: last query wins, retry, metadata, mobile create/calendar',results.home);
 } finally { await context.close(); }
};
