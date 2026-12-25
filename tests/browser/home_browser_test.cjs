const REPO_ROOT = require('./repo-root.cjs');
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const origin = process.env.BOOKSTARK_TEST_ORIGIN;
(async () => {
  const browser = await chromium.launch({headless:true,args:['--no-sandbox']});
  const context = await browser.newContext({serviceWorkers:'block',viewport:{width:1440,height:1000}});
  const page = await context.newPage();
  if (process.env.BOOKSTARK_TEST_LOCAL_HOME === '1') await page.route('**/static/js/home.js*',route=>route.fulfill({path:require('node:path').join(REPO_ROOT,'static/js/home.js'),contentType:'application/javascript'}));
  page.setDefaultTimeout(30000);
  page.setDefaultNavigationTimeout(30000);
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  async function api(path,body) {
    const c=(await context.cookies(origin)).find(c=>c.name==='csrf_token');
    const r=await context.request.post(origin+path,{headers:{'X-CSRF-Token':c?.value||''},data:body});
    const data=await r.json(); assert.equal(data.code,0,JSON.stringify(data)); return data.data;
  }
  try {
    const r=await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});assert.equal(r.status(),200);
    if(process.env.BOOKSTARK_HOME_RETRY_ONLY==='1') {
      let calls=0;
      await page.route('**/api/home?*',route=>++calls===1?route.abort('failed'):route.continue());
      await page.goto(origin+'/',{waitUntil:'domcontentloaded'});await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');assert.equal(calls,2,'network failure retries exactly once');
      await page.unroute('**/api/home?*');calls=0;
      await page.route('**/api/home?*',route=>{calls++;return route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({code:500,message:'server error'})});});
      await page.locator('#homeSortToggle').click();await page.locator('#homeRetry').waitFor({state:'visible'});assert.equal(calls,1,'HTTP errors do not auto retry');
      await page.unroute('**/api/home?*');calls=0;
      await page.route('**/api/home?*',route=>{calls++;return route.abort('failed');});
      await page.locator('#homeRetry').click();await page.locator('#homeRetry').waitFor({state:'visible'});assert.equal(calls,2,'persistent network error stops after two attempts');
      await page.unroute('**/api/home?*');
      // A cached card can appear while the retry is still in flight. Expire
      // the session only after this request has restored the online overview.
      const refreshed=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/home'&&r.status()===200);
      await page.locator('#homeRetry').click();
      await refreshed;
      await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
      await page.waitForFunction(()=>document.querySelectorAll('[data-home-filter]').length===7);
      await context.clearCookies();await page.locator('#homeSortToggle').click();await page.waitForURL('**/login');
      assert.deepEqual(errors,[]);console.log('PASS read-only retry limit, HTTP errors, manual retry and session expiry');return;
    }
    await page.goto(origin+'/');
    await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    assert.equal(await page.locator('.home-card').count(),1);
    assert.equal(await page.locator('[data-home-filter]').count(),7);
    assert.equal(await page.locator('#homeFilters.main-tabs .main-tab.active').getAttribute('data-home-filter'),'notes');
    const sort = page.locator('#homeSortToggle');
    assert.equal(await sort.getAttribute('aria-pressed'),'false');
    assert.equal(await sort.locator('.fa-clock-rotate-left').count(),1);
    const createdRequest = page.waitForRequest(req=>new URL(req.url()).searchParams.get('order')==='created');
    await sort.click();await createdRequest;await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    assert.equal(await sort.getAttribute('aria-pressed'),'true');
    assert.equal(await sort.locator('.fa-file-circle-plus').count(),1);
    const updatedRequest = page.waitForRequest(req=>new URL(req.url()).searchParams.get('order')==='updated');
    await sort.press('Space');await updatedRequest;await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    assert.equal(await sort.getAttribute('aria-pressed'),'false');
    assert.equal(await page.locator('[data-home-filter=all], #homeCustomize, [data-home-dialog=homeCustomize]').count(),0);
    assert.equal(await page.locator('#homeGrid .home-empty').count(),1);
    for(let i=0;i<12;i++) await api('/api/blogs',{blog_title:'首页测试笔记 '+i+' <img src=x onerror=alert(1)>',blog_type:'note',blog_content:'首页测试正文',visibility:0});
    const taskImage='/upload-files/note/2026/11/09/1794201363103-853921.webp';
    await page.route('**'+taskImage,r=>r.fulfill({path:require.resolve('../../static/favicon.svg'),contentType:'image/svg+xml'}));
    const task=await api('/api/tasks',{content:'抖音![1000116776]('+taskImage+')上的名师。'});
    const article=await api('/api/blogs',{blog_title:'首页测试文章',blog_type:'article',blog_content:'文章内容',visibility:0});
    const book=await api('/api/books',{book_name:'首页测试书籍'});
    const topic=await api('/api/topics',{title:'首页测试专题'});
    const bookmark=await api('/api/bookmarks',{title:'首页测试书签',url:'https://example.com',favicon:'/static/favicon.ico'});
    await page.reload();
    await page.waitForSelector('[data-section=notes] .home-row');
    const queuePreview = page.locator('#homeUntaggedPreview');
    const queueRows = queuePreview.locator('li');
    await queueRows.first().waitFor();
    assert.equal(await queueRows.count(),3);
    assert.equal(await queuePreview.locator('img').count(),0);
    await page.locator('#homeUntaggedAll').click();
    const queue = page.locator('#homeUntaggedDialog');
    await queue.locator('li').first().waitFor();
    assert.equal(await queue.locator('li').count(),13);
    const articleRow = queue.locator('li').filter({hasText:'首页测试文章'});
    await articleRow.getByRole('button',{name:/加标签/}).click();
    const labelDialog = page.locator('#homeLabelDialog');
    await labelDialog.locator('#homeLabelName').fill('首页整理测试');
    await labelDialog.getByRole('button',{name:'保存',exact:true}).click();
    await labelDialog.waitFor({state:'hidden'});
    await articleRow.waitFor({state:'detached'});
    await queueRows.filter({hasText:'首页测试文章'}).waitFor({state:'detached'});
    assert.equal(await queue.locator('li').count(),12);
    await queue.getByRole('button',{name:'关闭',exact:true}).click();
    assert.equal(await page.locator('[data-section=notes] .home-row').count(),10);
    assert.equal(await page.locator('[data-section=notes] img').count(),0);
    assert.equal(await page.locator('[data-home-stat=notes]').innerText(),'12');
    assert.equal(await page.locator('[data-home-stat=pending_tasks]').innerText(),'1');
    await page.locator('[data-home-filter=tasks]').click();
    assert.equal(await page.locator('#homeGrid .home-card').count(),1);
    assert.equal(await page.locator('#homeGrid .home-card').getAttribute('data-section'),'tasks');
    await page.waitForFunction(()=>document.querySelector('[data-section=tasks] img.home-row-thumb')?.naturalWidth>0);
    assert.equal(await page.locator('[data-section=tasks] .home-row-title').textContent(),'抖音 上的名师。');
    for (const tab of await page.locator('[data-home-filter]').all()) {
      const key=await tab.getAttribute('data-home-filter');await tab.click();
      assert.equal(await page.locator('#homeGrid .home-card').count(),1);
      assert.equal(await page.locator('#homeGrid .home-card').getAttribute('data-section'),key);
    }
    await page.locator('[data-home-filter=tasks]').click();
    await page.locator('#homeLimit').selectOption('5');await page.waitForSelector('#homeGrid[aria-busy=false]');
    assert.equal(await page.locator('#homeGrid .home-card').getAttribute('data-section'),'tasks','selection survives reload');
    await page.locator('#homeLimit').selectOption('10');await page.waitForSelector('#homeGrid[aria-busy=false]');
    await page.locator('[data-home-filter=notes]').click();
    assert.equal(await page.locator('.home-welcome,.home-search,#homeToday').count(),0);
    assert.equal(await page.locator('#searchTrigger').count(),1);
    await page.goto(origin+'/home'); await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    for(const id of [1,2,3,4]) assert.equal((await context.request.get(origin+'/api/blogs/'+id)).status(),200);
    await page.reload();await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    assert.equal(await page.locator('#homeRecentList a:visible').count(),3);
    const columns=()=>page.locator('#homeGrid').evaluate(n=>getComputedStyle(n).gridTemplateColumns.split(' ').length);
    assert.equal(await columns(),1);
    await page.locator('#main-nav a[href="/home"]').waitFor({state:'visible'});
    console.log('PASS desktop data and columns');
    await page.screenshot({path:'/tmp/bookstark-home-desktop-test.png',fullPage:true});
    await page.setViewportSize({width:820,height:1180});assert.equal(await columns(),1);
    for(const width of [320,375,390,640]) {
      await page.setViewportSize({width,height:844});assert.equal(await columns(),1);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+width);
      assert.equal(await page.locator('[data-section=notes] li:visible').count(),10);
    }
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.locator('.home-expand').count(),0);
    assert.equal(await page.locator('.home-bottom-nav,#homeMore').count(),0);
    const controls = await page.locator('.home-content-panel > .home-content-heading').evaluate(heading=>{
      const [title,calendar,sort,limit]=[...heading.querySelectorAll('h2,button,select')].map(n=>n.getBoundingClientRect());
      const strip=document.querySelector('.home-filter-strip');
      const tabs=document.querySelector('#homeFilters');
      return {aligned:title.right<calendar.left && calendar.right<sort.left && sort.right<limit.left && calendar.top===sort.top && sort.top===limit.top,scrollable:strip.scrollWidth>strip.clientWidth,tabRows:new Set([...tabs.children].map(n=>n.getBoundingClientRect().top)).size};
    });
    assert.deepEqual(controls,{aligned:true,scrollable:true,tabRows:1});
    const calendarToggle = page.locator('#homeCalendarToggle');
    const drawer = page.locator('#homeCalendarDrawer');
    const sidebarCalendar = page.locator('#homeCalendarSidebar #homeCalendar');
    const loadedCalendar = drawer.locator('#homeCalendar[aria-busy=false]');
    const rows = page.locator('#homeGrid .home-row');
    assert.equal(await sidebarCalendar.count(),0);
    assert.equal(await page.locator('#homeCalendar').isVisible(),false);
    await calendarToggle.click();
    await loadedCalendar.waitFor({state:'visible'});
    assert.equal(await calendarToggle.getAttribute('aria-expanded'),'true');
    assert.equal(await drawer.locator('.home-calendar-legend [data-level]').count(),5);
    assert.equal(await page.locator('#homeCreateFab').count(),0);
    assert.ok(await drawer.locator('#homeCalendarDays [data-level]:not([data-level="0"])').count());
    assert.equal(await drawer.getByRole('button',{name:/应用筛选|清除日期筛选/}).count(),0);
    assert.equal(await page.locator('.home-date-summary').isVisible(),false);
    await page.keyboard.press('Escape');
    await drawer.waitFor({state:'hidden'});
    await calendarToggle.click();
    assert.equal(await drawer.locator('#homeCalendarDays [aria-pressed=true]').count(),0,'closing leaves the date filter alone');
    const originalRow = await rows.first().elementHandle();
    for (const view of ['week','month','day']) {
      await drawer.locator('[data-home-view='+view+']').click();
      await loadedCalendar.waitFor({state:'visible'});
      assert.equal(await drawer.locator('#homeCalendarDays').getAttribute('data-view'),view);
      assert.ok(await originalRow.evaluate(el=>el.isConnected),'heatmap refresh reuses the visible list');
    }
    await drawer.locator('#homePrevMonth').click();
    await loadedCalendar.waitFor({state:'visible'});
    const lastMonth = drawer.locator('#homeCalendarDays [data-date]:not(.other-month)').last();
    const cutoff = await lastMonth.getAttribute('data-date');
    assert.equal(await rows.count(),10);
    const cutoffRequest = page.waitForRequest(req=>new URL(req.url()).searchParams.get('end')===cutoff);
    await lastMonth.click();
    await cutoffRequest;
    await drawer.waitFor({state:'hidden'});
    await page.waitForSelector('#homeGrid[aria-busy=false] .home-empty');
    assert.equal(await rows.count(),0);
    assert.equal(await calendarToggle.getAttribute('data-filtered'),'true');
    assert.equal(await page.locator('.home-date-summary').isVisible(),true);
    await calendarToggle.click();
    assert.equal(await drawer.locator('.calendar-day[aria-pressed=true]').getAttribute('data-date'),cutoff);
    await page.keyboard.press('Escape');
    await page.locator('#homeClearDate').click();
    await page.waitForSelector('#homeGrid[aria-busy=false] .home-row');
    assert.equal(await page.locator('.home-date-summary').isVisible(),false);
    await page.setViewportSize({width:320,height:410});
    await calendarToggle.click();
    const dialogBox = await drawer.boundingBox();
    assert.ok(dialogBox && dialogBox.y >= 0 && dialogBox.y + dialogBox.height <= 410,'drawer fits in a short mobile viewport');
    await drawer.locator('[data-home-view=month]').scrollIntoViewIfNeeded();
    const calendarNode = await drawer.locator('#homeCalendar').elementHandle();
    await page.setViewportSize({width:820,height:1100});
    await drawer.waitFor({state:'hidden'});
    await sidebarCalendar.waitFor({state:'visible'});
    assert.ok(await calendarNode.evaluate(el=>el.parentElement.id==='homeCalendarSidebar'),'one calendar moves between layouts');
    assert.equal(await calendarToggle.isVisible(),false);
    await page.setViewportSize({width:390,height:844});
    await page.screenshot({path:'/tmp/bookstark-home-mobile-test.png',fullPage:true});
    await page.evaluate(()=>document.documentElement.setAttribute('data-theme','dark'));
    await page.screenshot({path:'/tmp/bookstark-home-dark-test.png',fullPage:true});
    await page.evaluate(()=>document.documentElement.setAttribute('data-theme','light'));
    await page.locator('.home-create-inline').click();
    await page.locator('#homeCreate a[href="/notes?command=new-note"]').waitFor({state:'visible'});await page.keyboard.press('Escape');
    const noteID=new URL(await page.locator('[data-section=notes] .home-row').first().getAttribute('href'),origin).searchParams.get('id');
    console.log('Opening note',noteID);
    await page.locator('[data-section=notes] .home-row').first().click({noWaitAfter:true});await page.waitForSelector('.note-card[data-id="'+noteID+'"]');
    console.log('PASS responsive layout, dialogs, tab switching and note deep link');
    await page.goto(origin+'/home');await page.locator('[data-home-filter=tasks]').click();await page.waitForSelector('[data-section=tasks] .home-row');
    assert.ok((await page.locator('[data-section=tasks] .home-row').first().getAttribute('href')).includes('task_id='+task.task_id));
    await page.locator('[data-section=tasks] .home-row').first().click();await page.waitForSelector('[data-task-id="'+task.task_id+'"]');
    const contentMenu=page.locator('[data-header-menu-id=header-knowledge-menu]');
    assert.equal(await page.locator('#header-assets-menu,a[href="/admin/assets"]').count(),0);
    assert.ok(await contentMenu.evaluate(link=>link.classList.contains('active')));
    for (const tab of ['articles','notes','tasks']) {
      await page.locator('#mainTabs [data-tab='+tab+']').click();
      assert.equal(await page.locator('#header-knowledge-menu [data-notes-tab='+tab+'].active').count(),1);
      assert.ok(await contentMenu.evaluate(link=>link.classList.contains('active')));
    }
    await page.goto(origin+'/books');
    assert.ok(await contentMenu.evaluate(link=>link.classList.contains('active')));
    assert.equal(await page.locator('#header-knowledge-menu a[href="/books"][aria-current="page"]').count(),1);
    await page.goto(origin+'/home');await page.locator('[data-home-filter=articles]').click();await page.waitForSelector('[data-section=articles] .home-row');await page.locator('[data-section=articles] .home-row').first().click();await page.waitForSelector('.article-card');
    for (const section of ['books','topics','bookmarks']) {
      await page.goto(origin+'/home');await page.locator('[data-home-filter='+section+']').click();await page.waitForSelector('[data-section='+section+'] .home-row');
      const href=await page.locator('[data-section='+section+'] .home-row').first().getAttribute('href');
      if(section==='bookmarks') assert.equal(href,'https://example.com');
      else assert.equal((await context.request.get(origin+href)).status(),200,'record destination '+section);
    }
    await page.goto(origin+'/home');await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    for(const lang of ['zh','en']) {
      await context.addCookies([{name:'lang',value:lang,url:origin}]);
      await page.goto(origin+'/home');await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('.home-welcome,.home-search').count(),0);
      for(const theme of ['light','nvidia','apple']) {
        await page.evaluate(theme=>window.BookStarkTheme.apply(theme),theme);
        await page.waitForTimeout(150);
        assert.equal(await page.locator('html').getAttribute('data-theme-style'),theme);
        for(const width of [320,390,820,1440]) {
          await page.setViewportSize({width,height:1000});
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+lang+' '+theme+' '+width);
          assert.ok(await page.locator('.home-workspace').evaluate(n=>n.getBoundingClientRect().right<=innerWidth));
        }
        await page.screenshot({path:'/tmp/bookstark-white-'+lang+'-'+theme+'.png',fullPage:true});
        await page.setViewportSize({width:390,height:844});
        await page.screenshot({path:'/tmp/bookstark-white-'+lang+'-'+theme+'-mobile.png',fullPage:true});
      }
      await page.setViewportSize({width:1440,height:1000});
      await page.locator('[data-home-view=week]').scrollIntoViewIfNeeded();
      await page.screenshot({path:'/tmp/bookstark-white-calendar-'+lang+'.png'});
      await page.locator('[data-home-view=week]').click();await page.waitForSelector('#homeGrid[aria-busy=false]');
      assert.equal(await page.locator('#homeCalendarDays').getAttribute('data-view'),'week');
      await page.locator('[data-home-view=month]').click();await page.waitForSelector('#homeGrid[aria-busy=false]');
      assert.equal(await page.locator('#homeCalendarDays button').count(),12);
      await page.locator('[data-home-view=day]').click();await page.waitForSelector('#homeGrid[aria-busy=false]');
      await page.locator('#homeCalendarDays [data-date]').first().click();await page.waitForSelector('#homeGrid[aria-busy=false]');
      assert.equal(await page.locator('[data-home-stat=notes]').innerText(),'12','date cutoff must not change totals');
      assert.equal(await page.locator('#homeClearDate .fa-xmark').isVisible(),true);
      await page.locator('#homeClearDate').click();await page.waitForSelector('#homeGrid[aria-busy=false]');
      assert.equal(await page.locator('.home-date-summary').isVisible(),false);
    }
    await context.addCookies([{name:'lang',value:'zh',url:origin}]);
    await page.goto(origin+'/home');await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    console.log('PASS real statistics, compact header-free workspace, module filters, date views, two languages and three themes at 320/390/820/1440px');
    await page.route('**/api/home?*',route=>route.fulfill({status:500,contentType:'application/json',body:JSON.stringify({code:500,message:'测试加载错误'})}));
    await page.locator('#homeSortToggle').click();await page.locator('#homeRetry').waitFor({state:'visible'});assert.equal(await page.locator('.home-card').count(),0);
    assert.ok((await page.locator('#homeStatus').innerText()).includes('首页加载失败'));
    await page.unroute('**/api/home?*');await page.locator('#homeRetry').click();await page.waitForSelector('#homeGrid[aria-busy=false] .home-card');
    await context.clearCookies();await page.locator('#homeSortToggle').click();await page.waitForURL('**/login');
    assert.deepEqual(errors,[]);
    console.log('PASS: home auth, empty state, sorting, full selected limits, responsive 320–1440, always-expanded content, tab switching, XSS, record links, error/retry and session expiry');
  } catch(e) { console.error('Browser test failed at',page.url(),e); throw e; }
  finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
