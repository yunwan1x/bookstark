// Run the renderer edge cases against server-rendered shares in a disposable
// workspace. Keep the standalone invocation without relying on /tmp snapshots.
const root = require('./repo-root.cjs');
const {spawnSync} = require('node:child_process');
const assert = require('node:assert/strict');
const {chromium} = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
if (!origin) {
  const run = spawnSync('go', ['test', '.', '-count=1', '-v', '-run', '^TestShareReaderBrowser$'], {
    cwd:root, stdio:'inherit', env:{...process.env, BOOKSTARK_BROWSER_TEST:'1'}
  });
  if (run.error) throw run.error;
  process.exit(run.status ?? 1);
}
assert.equal(new URL(origin).hostname,'127.0.0.1');
const tools = ['html','richdoc','spreadsheet','presentation','drawing','mindmap'];
const url = kind => origin + '/shares/' + (kind === 'book' ? process.env.BOOKSTARK_READER_BOOK : 'reader-'+kind);
const tab = '#sharePullbar .bs-pullbar-tab';
const full = page => page.evaluate(()=>document.body.classList.contains('share-reader-fullscreen'));

async function firstPaint(browser) {
  const ctx = await browser.newContext({javaScriptEnabled:false,serviceWorkers:'block'});
  try {
    await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const page = await ctx.newPage();
    for (const kind of [...tools, 'markdown', 'book']) {
      // Validate both translations of every inline script, before browser execution.
      for (const lang of ['zh','en']) {
        const response = await ctx.request.get(url(kind), {headers:{Cookie:'lang='+lang}});
        assert.ok(response.ok(),kind);
        const html = await response.text();
        for (const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)) new Function(match[1]);
      }
      for (const width of [1440,390]) {
        await page.setViewportSize({width,height:900});
        await page.goto(url(kind));
        assert.equal(await full(page),tools.includes(kind),kind+' first paint');
        if (tools.includes(kind)) {
          assert.equal(await page.isVisible(tab),false,'No menu flash');
          assert.equal(await page.locator('#sidebar').evaluate(n=>getComputedStyle(n).width),'0px');
          assert.equal(await page.locator('.share-topbar').evaluate(n=>getComputedStyle(n).height),'0px');
          assert.equal(await page.locator('.share-topbar').evaluate(n=>getComputedStyle(n).transitionProperty),'none');
          assert.equal(await page.locator('#preview-wrap').evaluate(n=>getComputedStyle(n).padding),'0px');
        }
      }
    }
    console.log('PASS desktop/mobile first paint and translated reader scripts');
  } finally { await ctx.close(); }
}

// Only replace the editor for these transitions, so we can complete a slow
// Markdown callback *after* a different tool has taken over the same page.
async function controlRenderer(page) {
  await page.evaluate(()=>{
    window.delayed = [];
    BookStarkEditor.renderContent = (id, content, type, opts) => {
      document.getElementById(id).innerHTML = type==='markdown'
        ? '<div class="cherry-previewer">'+content+'</div>' : '<div>Embedded tool</div>';
      if (type==='markdown') delayed.push(opts.onTocReady);
      else if (opts.onFullpage) opts.onFullpage();
    };
  });
}

async function capabilities(browser, width) {
  const ctx = await browser.newContext({viewport:{width,height:900}, serviceWorkers:'block'});
  await ctx.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const page = await ctx.newPage();
  page.setDefaultTimeout(15000);
  page.setDefaultNavigationTimeout(45000);
  const errors = [];
  page.on('pageerror',e=>errors.push(e.message));
  try {
    await page.addInitScript(()=>localStorage.setItem('bookstark:share-view-layout:v1',JSON.stringify({readerFullscreen:true})));
    await page.goto(url('markdown'),{waitUntil:'domcontentloaded'});
    await page.locator('.outline-item').nth(2).waitFor({state:'attached'});
    await controlRenderer(page);
    assert.equal(await full(page),false,'Ignore legacy global fullscreen');
    assert.ok(await page.isVisible('#share-reader-fullscreen-btn'));
    assert.equal(await page.locator('#share-reader-comments').count(),0,'No comments action when disabled');
    await page.evaluate(()=>{
      renderShareContent('<h1>First</h1><h2>Second</h2>','markdown');
      delayed.shift()();
    });
    assert.equal(await page.locator('.outline-item').count(),2);
    await page.click('#share-reader-fullscreen-btn');
    await page.waitForSelector(tab);
    await page.setViewportSize({width:320,height:500});
    await page.click(tab);
    await page.waitForSelector(tab+'[aria-expanded=true]');
    const rect = await page.locator('#sharePullbar .bs-pullbar-actions').boundingBox();
    assert.ok(rect.x>=0 && rect.x+rect.width<=320,'Toolbar fits narrow viewport');
    await page.click('#share-reader-exit-btn');
    assert.equal(await full(page),false);
    await page.setViewportSize({width,height:900});

    await page.evaluate(()=>{
      enterShareReaderFullscreen();
      window.articleA = shareIdentify;
      shareIdentify = 'article-b';
      renderShareContent('No headings','markdown');
      delayed.shift()();
    });
    assert.equal(await full(page),false,'No fullscreen inherited across articles');
    assert.equal(await page.locator('#share-tab-outline').evaluate(el=>el.hidden),true);
    assert.ok(await page.isVisible('#share-reader-fullscreen-btn'),'Headingless Markdown still supports reading');
    await page.evaluate(()=>{
      shareIdentify = window.articleA;
      renderShareContent('<h1>Heading</h1>','markdown');
      delayed.shift()();
    });
    assert.ok(await full(page),'Restore only this article preference');
    for (const type of tools) {
      await page.evaluate(type=>renderShareContent('Tool',type),type);
      assert.ok(await full(page),type+' defaults to immersive');
      assert.equal(await page.isVisible('#share-reader-fullscreen-btn'),false);
      assert.equal(await page.locator('#share-tab-outline').evaluate(el=>el.hidden),true);
      await page.waitForSelector(tab);
      await page.locator(tab).press('ArrowDown');
      assert.equal(await page.isVisible('#share-reader-exit-btn'),false,'Immersive tool cannot exit to nonexistent layout');
      assert.ok(await page.isVisible('#sharePullbar a[href="/shares"]:focus'),'Keyboard focus reaches the return link');
      await page.keyboard.press('Escape');
      assert.ok(await full(page),type+' remains immersive on Escape');
      await page.evaluate(()=>setShareReaderType(''));
      assert.equal(await full(page),false,'Loading/editing clears immersive mode');
    }
    await page.evaluate(()=>switchShareTab('outline'));
    assert.ok(await page.locator('#share-panel-meta').evaluate(n=>n.classList.contains('active')),'Invalid article outline falls back to info');

    await page.goto(url('book'),{waitUntil:'domcontentloaded'});
    await controlRenderer(page);
    for (const type of tools) {
      await page.evaluate(type=>{
        renderShareContent('<h1>Not an outer heading</h1>',type);
        switchBookTab('outline');
        enterShareReaderFullscreen();
      },type);
      assert.equal(await page.isVisible('#share-reader-fullscreen-btn'),false);
      assert.equal(await full(page),false,type+' book chapter exits inherited fullscreen');
      assert.equal(await page.isVisible(tab),false);
      assert.equal(await page.locator('#share-tab-outline').evaluate(el=>el.hidden),true);
      assert.equal(await page.isVisible('#share-panel-outline'),false);
      assert.ok(await page.locator('#share-panel-tree').evaluate(n=>n.classList.contains('active')),'Chapter panel active');
    }
    await page.evaluate(()=>{
      renderShareContent('<h1>Valid</h1>','markdown');
      delayed.shift()();
      switchBookTab('outline');
    });
    assert.equal(await page.locator('#share-tab-outline').evaluate(el=>el.hidden),false,'Return to Markdown restores outline');
    assert.equal(await page.locator('.outline-item').count(),1);
    await page.evaluate(()=>{
      renderShareContent('<h1>Stale</h1>','markdown');
      renderShareContent('Tool','html');
      delayed.shift()();
    });
    assert.equal(await page.locator('#share-tab-outline').evaluate(el=>el.hidden),true);
    assert.equal(await page.locator('.outline-item').count(),0,'A stale callback cannot restore the outline');
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'chapter and article capabilities, fullscreen storage and stale callbacks');
  } finally { await ctx.close(); }
}
(async()=>{
  const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
  try {
    await firstPaint(browser);
    for (const width of [1440,390]) await capabilities(browser,width);
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
