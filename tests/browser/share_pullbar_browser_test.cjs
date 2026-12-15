// Run via TestSharePullbarBrowser. Shares, chapters and comment storage are local fixtures.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
const shots = process.env.BOOKSTARK_READER_SHOTS;
assert.equal(new URL(origin).hostname, '127.0.0.1');

async function testReader(browser, mobile) {
  const context = await browser.newContext({
    viewport: mobile ? {width:390, height:844} : {width:1440, height:900},
    locale:'zh-CN', isMobile:mobile, hasTouch:mobile, serviceWorkers:'block'
  });
  await context.route('**/*', route => new URL(route.request().url()).origin === origin
    ? route.continue() : route.abort());
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  page.on('pageerror', e => errors.push(e.message));
  const click = sel => mobile ? page.tap(sel) : page.click(sel);
  const tab = '#sharePullbar .bs-pullbar-tab';
  const drawer = '#sidebar.reader-drawer-open';
  const inReader = () => page.locator('body.share-reader-fullscreen').count();
  const open = async () => {
    if (await page.getAttribute(tab,'aria-expanded') !== 'true') await click(tab);
    await page.waitForSelector(tab+'[aria-expanded="true"]');
  };
  const scroll = () => page.locator('#content-scroll').evaluate(e=>e.scrollTop);
  const shot = async name => {
    if (!shots) return;
    await fs.mkdir(shots,{recursive:true});
    await page.mouse.move(1,1);
    await page.waitForTimeout(260);
    await page.screenshot({path:path.join(shots,(mobile?'mobile-':'desktop-')+name+'.png')});
  };
  try {
    const article = origin+'/shares/reader-markdown';
    await page.goto(article,{waitUntil:'domcontentloaded'});
    await page.locator('.outline-item').nth(2).waitFor({state:'attached'});
    assert.equal(await page.isVisible(tab),false);
    await click('#share-reader-fullscreen-btn');
    await page.waitForSelector(tab+'[aria-expanded="false"]');
    await page.waitForTimeout(300); // Let the original sidebar finish its width transition.
    assert.equal(await inReader(),1);
    assert.equal(await page.isVisible('#share-reader-exit-btn'),false);
    assert.equal(await page.locator('.share-reader-exit-btn').count(),0);
    await shot('article');
    const before = await page.locator('#content-scroll').boundingBox();
    if (mobile) {
      await open();
    } else {
      const rect = await page.locator(tab).boundingBox();
      const x = rect.x+rect.width/2;
      await page.mouse.move(x,rect.y+6);
      await page.mouse.down();
      await page.mouse.move(x,rect.y+65,{steps:5});
      await page.mouse.up();
      await page.waitForSelector(tab+'[aria-expanded="true"]');
    }
    await shot('article-menu');
    assert.deepEqual(await page.locator('#content-scroll').boundingBox(),before,'No reflow on reveal');
    const theme = await page.getAttribute('html','data-theme');
    await click('#share-reader-theme');
    await page.waitForFunction(old => document.documentElement.getAttribute('data-theme') !== old,theme);
    await open();
    await click('#share-reader-comments');
    await page.waitForSelector('#share-comments:visible');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#share-comments',{state:'hidden'});
    assert.equal(await inReader(),1,'Escape dismisses comments before fullscreen');

    await open();
    await click('#share-reader-more');
    await page.waitForSelector(drawer+' #share-panel-meta.active');
    await page.keyboard.press('Escape');
    await page.waitForSelector(drawer,{state:'detached'});
    assert.equal(await inReader(),1,'Escape dismisses article details first');
    await open();
    await click('#share-reader-contents');
    await page.waitForSelector(drawer+' #outline-content .outline-item');
    await shot('outline');
    await click('#outline-content .outline-item:last-child');
    await page.waitForSelector(drawer,{state:'detached'});
    await page.waitForFunction(()=>document.getElementById('content-scroll').scrollTop>100);
    await page.waitForSelector(tab+'[aria-expanded="false"]');
    await page.mouse.move(mobile?160:500,350);
    await page.mouse.wheel(0,320);
    await page.waitForTimeout(500);
    assert.equal(await page.getAttribute(tab,'aria-expanded'),'false','Ordinary scrolling cannot open the menu');
    const top = await scroll();
    await open();
    await page.mouse.move(10,350);
    await page.waitForSelector(tab+'[aria-expanded="false"]',{timeout:5000});
    assert.equal(await scroll(),top,'Auto-hide preserves reading position');

    await page.reload({waitUntil:'domcontentloaded'});
    await page.waitForSelector(tab+'[aria-expanded="false"]');
    assert.equal(await inReader(),1,'Remember this article fullscreen preference');
    await open();
    await click('#share-reader-exit-btn');
    await page.waitForSelector(tab,{state:'hidden'});
    assert.equal(new URL(page.url()).pathname,new URL(article).pathname,'Exit retains the article');
    assert.equal(await inReader(),0);

    const book = origin+'/shares/'+process.env.BOOKSTARK_READER_BOOK;
    await page.goto(book,{waitUntil:'domcontentloaded'});
    if (mobile) await click('.share-topbar .hamburger-btn');
    await click('#share-book-tree [data-identify="pier"]');
    await page.locator('#preview-area h1').filter({hasText:'码头的清晨'}).first().waitFor();
    await click('#share-reader-fullscreen-btn');
    await open();
    await click('#share-reader-contents');
    await page.waitForSelector(drawer+' #share-book-tree');
    await shot('chapters');
    await click('#share-book-tree [data-identify="light"]');
    await page.locator('#preview-area h1').filter({hasText:'灯塔亮起的时候'}).first().waitFor();
    await page.waitForSelector(drawer,{state:'detached'});
    await page.waitForSelector(tab);
    assert.equal(await inReader(),1,'Changing chapters retains fullscreen');
    await open();
    await shot('book-menu');
    await click('#share-reader-more');
    await page.waitForSelector(drawer+' #outline-content .outline-item');
    await page.keyboard.press('Escape');
    await page.waitForSelector(drawer,{state:'detached'});
    await open();
    await click('#share-reader-exit-btn');
    assert.equal(new URL(page.url()).pathname,new URL(book).pathname);
    assert.equal(await inReader(),0);
    assert.equal(await page.isVisible('#preview-area h1'),true,'Chapter remains visible after exit');
    await click('#share-reader-fullscreen-btn');
    await page.keyboard.press('Escape');
    assert.equal(await inReader(),0,'Escape restores the reader chrome');
    if (mobile) {
      await context.addCookies([{url:origin,name:'lang',value:'en'}]);
      await page.setViewportSize({width:320,height:640});
      await page.goto(article,{waitUntil:'domcontentloaded'});
      assert.equal(await page.getAttribute('html','lang'),'en');
      await page.locator('.outline-item').nth(2).waitFor({state:'attached'});
      // Cherry must render translated actions even when their labels contain spaces.
      assert.equal(await page.getAttribute('.cherry-toolbar-aiAct3','title'),'Translate to English');
      await page.locator('#share-reader-fullscreen-btn').press('Enter');
      await page.keyboard.press('ArrowDown');
      await page.waitForSelector('#sharePullbar a[href="/shares"]:focus');
      await shot('english-keyboard');
      const fits = await page.locator('#sharePullbar :is(a,button):visible').evaluateAll(nodes =>
        nodes.every(node => {
          const rect = node.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth;
        }));
      assert.ok(fits,'English controls fit a 320px viewport');
      await page.keyboard.press('Escape');
      assert.equal(await inReader(),0);
      console.log('PASS 320px English toolbar and keyboard navigation');
    }
    assert.deepEqual(errors,[]);
    console.log('PASS',mobile?'mobile':'desktop','article, book, outline, comments, theme, auto-hide and chapter switching');
  } catch(err) {
    console.error(page.url(),errors);
    await shot('failure');
    throw err;
  } finally { await context.close(); }
}

(async()=>{
  const browser = await chromium.launch();
  try {
    await testReader(browser,false);
    await testReader(browser,true);
  } finally { await browser.close(); }
})();
