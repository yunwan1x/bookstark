const {chromium}=require('playwright');const assert=require('node:assert/strict');const fs=require('node:fs');
(async()=>{
 const browser=await chromium.launch({args:['--no-sandbox']});const origin=process.env.BOOKSTARK_TEST_ORIGIN,out=process.env.BOOKSTARK_SCREENSHOT_DIR||'/tmp/bookstark-market-aligned';fs.mkdirSync(out,{recursive:true});
 const context=await browser.newContext({viewport:{width:1440,height:1050},permissions:['clipboard-read','clipboard-write']});
 await context.addInitScript(()=>{if(window===top&&navigator.serviceWorker)navigator.serviceWorker.register=()=>new Promise(()=>{});});
 await context.addCookies([{name:'lang',value:'zh',url:origin}]);const page=await context.newPage(),errors=[];page.on('pageerror',err=>errors.push(err.message));
 const api=async(path,method='GET',data)=>{const csrf=(await(await context.request.get(origin+'/api/csrf-token')).json()).csrf_token;const response=await context.request.fetch(origin+path,{method,headers:{'X-CSRF-Token':csrf},data});assert.equal(response.ok(),true,await response.text());return response.json();};
 async function until(fn){const deadline=Date.now()+20000;while(!await fn()){if(Date.now()>deadline)throw Error('Timed out waiting for persisted tool state');await new Promise(resolve=>setTimeout(resolve,80));}}
 async function manage(selector){
  const target=page.locator(selector);
  if(!await target.isVisible()){await page.locator('#marketActions>.market-actions-toggle').click();await target.waitFor({state:'visible'});}
  await target.click();
 }
 const pullTab=target=>target.locator('#toolPullbar .bs-pullbar-tab');
 async function revealControls(target=page){
  await pullTab(target).press('ArrowDown');
  await target.locator('#toolPullbar .bs-pullbar-actions').waitFor();
 }
 async function openRuntimeMenu(){
  await revealControls();
  await page.locator('#toolRuntimeMore>.bs-action-dd-btn').click();
  await page.locator('#toolRuntimeMenu').waitFor();
 }
 async function checkPullbarTimer(target){
  // This probe has a Playwright clock installed. No real-time sleeps for idle,
  // keyboard focus, pinning or waiting with an action menu open.
  const tab=pullTab(target),actions=target.locator('#toolPullbar .bs-pullbar-actions');
  const field=target.frameLocator('#marketFrameHost iframe').locator('#value');
  const pin=target.locator('#toolRuntimePin');
  const idle=async()=>{await target.mouse.move(5,400);await target.clock.fastForward(3000);};
  const expanded=async expected=>{
   assert.equal(await tab.getAttribute('aria-expanded'),String(expected));
   assert.equal(await actions.isVisible(),expected);
   assert.equal(await actions.evaluate(el=>el.inert),!expected);
  };
  await idle();
  await expanded(false);
  await tab.click();
  await expanded(true);
  await idle();
  await expanded(false);
  await tab.press('Enter');
  assert.equal(await actions.evaluate(el=>el.contains(document.activeElement)),true);
  await idle();
  await expanded(true);
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'),'true');
  await field.click();
  await idle();
  await expanded(true);
  await pin.click();
  assert.equal(await pin.getAttribute('aria-pressed'),'false');
  await target.locator('#toolRuntimeMore>.bs-action-dd-btn').click();
  await idle();
  await expanded(true);
  await target.locator('#toolRuntimeMenu').waitFor();
  await field.click();
  await actions.waitFor({state:'hidden',timeout:1800});
  await expanded(false);
  assert.equal(await target.locator('#toolRuntimeMenu').isVisible(),false);
 }
 async function toolbarLayout(target=page){
  const layout=await target.evaluate(()=>{
   const compact=innerWidth<=1024;
   const ids=compact?['marketSearch','marketFilterToggle']:['marketSearch','marketState','marketSort','marketSettings','marketPublish'];
   const entries=ids.map(id=>[id,document.getElementById(id)]).filter(([,el])=>el);
   if(compact){const toggle=document.querySelector('#marketActions>.market-actions-toggle');if(toggle)entries.push(['marketActionsToggle',toggle]);}
   const rects=Object.fromEntries(entries.map(([id,el])=>{const r=el.getBoundingClientRect();return[id,{left:r.left,right:r.right,cy:r.top+r.height/2}];}));
   return {width:innerWidth,compact,rects,rows:new Set(Object.values(rects).map(r=>Math.round(r.cy))).size,overflow:document.documentElement.scrollWidth>innerWidth+1};
  });
  assert.equal(layout.overflow,false,'toolbar fits '+layout.width);
  assert.equal(layout.rows,1,'toolbar occupies a single row at all widths: '+JSON.stringify(layout));
  const r=layout.rects;
  if(layout.compact){
   assert.ok(r.marketFilterToggle.left>=r.marketSearch.right,'filter toggle sits beside search');
   if(r.marketActionsToggle)assert.ok(r.marketActionsToggle.left>=r.marketFilterToggle.right,'actions toggle sits beside filter toggle');
  }else{
   assert.ok(Math.abs(r.marketState.cy-r.marketSort.cy)<2,'state and sorting share a row');
   assert.ok(Math.abs((r.marketState.right-r.marketState.left)-(r.marketSort.right-r.marketSort.left))<1,'state and sorting have equal widths');
   const actions=[r.marketSettings,r.marketPublish].filter(Boolean);
   if(actions.length){assert.ok(actions[0].left>=r.marketSort.right&&actions[0].left-r.marketSort.right<=12,'action group directly follows sorting');for(const a of actions)assert.ok(Math.abs(a.cy-r.marketSort.cy)<2,'actions remain on the sorting row');}
  }
  assert.equal(await target.locator('#marketCategory,#marketPageSize').count(),0,'replaced controls are removed');
  assert.equal(await target.locator('#marketCategories a[aria-current]').count(),1,'category tags have one active filter');
  assert.equal(await target.locator('#marketCategories a').count(),7);
  assert.equal(await target.locator('.public-layout>.public-info .local-tool-grid a').count(),6,'same creation tools as the other plaza tabs');
  const shell=await target.evaluate(()=>{const c=document.querySelector('.market-content').getBoundingClientRect(),s=document.querySelector('.public-layout>.public-info').getBoundingClientRect(),n=document.getElementById('marketCategories');return {content:{left:c.left,right:c.right,bottom:c.bottom},sidebar:{left:s.left,top:s.top,width:s.width},tagsFit:n.scrollWidth<=n.clientWidth+1};});
  assert.equal(shell.tagsFit,true,'category strip scrolls within the content width');
  if(layout.width>640)assert.ok(shell.sidebar.left>=shell.content.right,'shared sidebar sits to the right');else assert.ok(shell.sidebar.top>=shell.content.bottom,'mobile sidebar follows all tool results');
 }
 async function footerAtBottom(target=page){
  const box=await target.evaluate(()=>{const footer=document.querySelector('.site-footer').getBoundingClientRect(),main=document.getElementById('marketMain').getBoundingClientRect();return {bottom:footer.bottom+scrollY,top:footer.top+scrollY,mainBottom:main.bottom+scrollY,height:innerHeight,pageHeight:document.documentElement.scrollHeight,width:innerWidth,theme:document.documentElement.dataset.themeStyle};});
  assert.ok(Math.abs(box.bottom-Math.max(box.height,box.pageHeight))<2,'footer follows the shared sidebar and stays at the page bottom: '+JSON.stringify(box));
  assert.ok(box.top>=box.mainBottom-1,'footer never overlaps tools');
  assert.equal(await target.locator('.site-footer-bottom').evaluate(el=>getComputedStyle(el).borderTopWidth),'0px','empty friend links do not leave an inner separator');
 }
 const act=(a,id)=>page.locator(`[data-market-action="${a}"][data-id="${id}"]:visible`).first();
 try{
  let releaseCatalog;const catalogGate=new Promise(resolve=>releaseCatalog=resolve);
  await page.route(origin+'/api/tool-market',async route=>{await catalogGate;await route.continue();});
  await page.goto(origin+'/market');await page.locator('#marketItems[aria-busy=true] .market-card-placeholder').first().waitFor();assert.equal(await page.locator('.market-card-placeholder').count(),6);assert.equal(new URL(await page.locator('.public-login').getAttribute('href'),origin).searchParams.get('next'),'/shares?type=tool');assert.equal(await page.locator('#marketCategories [data-category=all][aria-current]').count(),1,'active category is ready before the catalog');await footerAtBottom();await page.locator('#marketQuery').fill('loading filter');assert.equal(await page.locator('.market-card-placeholder').count(),6,'filtering must not erase an in-flight skeleton');await page.locator('#marketQuery').fill('');await page.screenshot({path:out+'/tools-loading-initial.png',fullPage:true,animations:'disabled'});releaseCatalog();await page.locator('.market-empty').waitFor();assert.equal(await page.locator('.market-card-placeholder').count(),0);await page.unroute(origin+'/api/tool-market');
  assert.equal(await page.locator('#marketSource').count(),0,'obsolete source form removed');
  assert.equal(await page.locator('#marketMore,#marketPublish,#marketSettings,#marketCatalogTab,#marketInstalledTab,.market-switch').count(),0,'guest and nested controls must be absent');
  assert.equal(await page.locator('#marketIntro,#marketHeading').count(),0,'redundant heading and market attribution are removed');
  await toolbarLayout();await footerAtBottom();
  const shellBox=target=>target.evaluate(()=>{const m=document.querySelector('.public-layout'),c=m.querySelector('.public-content').getBoundingClientRect(),s=m.querySelector('.public-info').getBoundingClientRect();return {main:Math.round(m.getBoundingClientRect().width),left:Math.round(c.left),content:Math.round(c.width),sidebar:Math.round(s.left),sidebarWidth:Math.round(s.width),tools:[...m.querySelectorAll('.local-tool-grid a')].map(a=>a.getAttribute('href'))};});
  const marketShell=await shellBox(page),sibling=await context.newPage();for(const type of ['bookmark','news']){await sibling.goto(origin+'/shares?type='+type);assert.deepEqual(await shellBox(sibling),marketShell,'tool layout matches '+type);}
  await sibling.close();
  await page.locator('#publicRadioBrowseTab').click();await page.locator('#publicRadioRegionOpen').click();await page.locator('#publicRadioRegionDialog[open] #publicRadioCountry input').waitFor();await page.locator('#publicRadioRegionClose').click();
  for(const [width,lang]of [[320,'en'],[390,'zh'],[768,'en']]){await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:950});await page.reload();await page.locator('.market-empty').waitFor();await toolbarLayout();await footerAtBottom();}
  await context.addCookies([{name:'lang',value:'en',url:origin}]);await page.setViewportSize({width:320,height:950});await page.goto(origin+'/market?category=other');await page.locator('#marketItems[aria-busy=false]').waitFor();
  const activeTag=page.locator('#marketCategories [aria-current]');assert.equal(await activeTag.getAttribute('data-category'),'other');assert.equal(await activeTag.evaluate(el=>{const a=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return a.left>=p.left-1&&a.right<=p.right+1;}),true,'deep-linked tag scrolls into view');
  await page.locator('#marketCategories [data-category=document]').focus();await page.keyboard.press('Enter');assert.equal(new URL(page.url()).searchParams.get('category'),'document','keyboard selection uses the same category filter');
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1050});await page.goto(origin+'/market');await page.locator('.market-empty').waitFor();
  assert.equal(await page.locator('#marketMain>.public-nav').count(),1);assert.equal(await page.locator('#marketMain>.public-nav a[aria-current]').textContent().then(x=>x.trim()),'工具');
  const signedIn=await context.request.post(origin+'/api/login',{data:{account:'admin',password:process.env.BOOKSTARK_TEST_PASSWORD}});assert.equal(signedIn.status(),200);
  const defaults=await api('/api/tool-market/client');assert.equal(defaults.url,'https://cloud.vs2010wy.top/market');assert.equal(defaults.configured,false);
  await api('/api/tool-market/client','PUT',{url:origin+'/market',check_updates:true,auto_update:false});
  async function adminFooter(){assert.equal(await page.evaluate(()=>{const f=document.querySelector('.site-footer').getBoundingClientRect(),m=document.getElementById('marketAdminPage').getBoundingClientRect();return f.bottom>=innerHeight-1&&f.top>=m.bottom-1;}),true,'admin footer follows reserved loading/content height');const tab=await page.locator('#marketAdminTab').boundingBox(),bar=await page.locator('.market-admin-tabs').boundingBox();assert.ok(tab.width<220&&Math.abs(tab.x-bar.x-4)<2,'single marketplace tab is compact and left-aligned within the shared admin tab bar: '+JSON.stringify({tab:tab.width,bar:bar.width}));}
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'en','glass']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await page.setViewportSize({width,height:950});
   let releaseSettings,releaseReviews;const settingsGate=new Promise(resolve=>releaseSettings=resolve),reviewGate=new Promise(resolve=>releaseReviews=resolve);
   await page.route(origin+'/api/tool-market/settings',async route=>{if(route.request().method()==='GET')await settingsGate;await route.continue();});
   await page.route(origin+'/api/tool-market/reviews',async route=>{if(route.request().method()==='GET')await reviewGate;await route.continue();});
   await page.goto(origin+'/admin/tool-market');await page.locator('#marketAdminForm[aria-busy=true] .market-admin-placeholder').waitFor();assert.equal(await page.locator('.market-admin-placeholder').count(),3);assert.equal(await page.locator('#marketAdminPage [role=tab]').count(),1);assert.equal(await page.locator('#marketAdminPage .market-nav,#marketAdminPage h1:not(.sr-only)').count(),0);await adminFooter();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.screenshot({path:out+`/admin-skeleton-${width}-${lang}.png`,fullPage:true,animations:'disabled'});
   await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.market-admin-placeholder').first().evaluate(el=>getComputedStyle(el,'::after').display),'none');await page.emulateMedia({reducedMotion:'no-preference'});
   releaseSettings();await page.locator('#marketAdminForm[aria-busy=false] input[name=name]').waitFor();await page.locator('#marketSharing[aria-busy=false] h2').waitFor();assert.equal(await page.locator('#marketReviewQueue[aria-busy=true] .market-admin-placeholder').count(),1,'reviews keep their own skeleton after settings are ready');await adminFooter();releaseReviews();await page.locator('#marketReviewQueue[aria-busy=false]').waitFor();assert.equal(await page.locator('.market-admin-placeholder').count(),0);await page.unroute(origin+'/api/tool-market/settings');await page.unroute(origin+'/api/tool-market/reviews');
  }
  await page.route(origin+'/api/tool-market/settings',route=>route.fulfill({status:500,json:{error:'failed'}}));await page.reload();await page.locator('#marketAdminRetry:visible').waitFor();assert.equal(await page.locator('.market-admin-placeholder,[aria-busy=true]').count(),0,'failed loading removes all skeletons');await adminFooter();await page.unroute(origin+'/api/tool-market/settings');await page.locator('#marketAdminRetry').click();await page.locator('#marketAdminForm input[name=name]').waitFor();await page.locator('#marketReviewQueue[aria-busy=false]').waitFor();
  await page.route(origin+'/api/tool-market/reviews',route=>route.fulfill({status:500,json:{error:'failed'}}));await page.reload();await page.locator('#marketReviewQueue [role=alert]').waitFor();await page.locator('#marketAdminForm input[name=name]').waitFor();assert.equal(await page.locator('.market-admin-placeholder').count(),0,'review failure must not replace the loaded settings form');await page.unroute(origin+'/api/tool-market/reviews');await page.locator('#marketReviewQueue button').click();await page.locator('#marketReviewQueue[aria-busy=false]').waitFor();assert.equal(await page.locator('#marketReviewQueue [role=alert]').count(),0);
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1050});await page.evaluate(()=>localStorage.setItem('bookstark-theme','light'));await page.goto(origin+'/admin/system');await page.locator('.admin-tabs').waitFor();assert.equal(await page.locator('main a[href="/admin/tool-market"]').count(),0,'system page has no extra marketplace button');
  const tabStyle=el=>{const s=getComputedStyle(el);return Object.fromEntries(['fontSize','fontWeight','padding','borderRadius','backgroundColor','color','boxShadow'].map(k=>[k,s[k]]));},systemTabStyle=await page.locator('.admin-tabs .tab-btn.active').evaluate(tabStyle);
  await page.goto(origin+'/admin/tool-market');await page.locator('#marketAdminForm input[name="name"]').waitFor();assert.deepEqual(await page.locator('#marketAdminTab').evaluate(tabStyle),systemTabStyle,'market tab reuses the exact System Management tab appearance');
  await page.locator('input[name="name"]').fill('我的工具市场');await page.locator('#marketAdminForm button[type="submit"]').click();await page.getByText('设置已保存',{exact:true}).waitFor();
  await page.getByRole('button',{name:'复制市场地址',exact:true}).click();assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),origin+'/market');
  await page.screenshot({path:out+'/01-server-market.png',fullPage:true});
  async function sourceFooter(){
   const box=await page.evaluate(()=>{const f=document.querySelector('.site-footer').getBoundingClientRect(),m=document.getElementById('toolPublishSelection').getBoundingClientRect();return {bottom:f.bottom+scrollY,top:f.top+scrollY,main:m.bottom+scrollY,height:innerHeight,page:document.documentElement.scrollHeight};});
   assert.ok(Math.abs(box.bottom-Math.max(box.height,box.page))<2,'source page footer stays at the document bottom: '+JSON.stringify(box));assert.ok(box.top>=box.main-1,'footer follows source actions');
  }
  const articleRequest=url=>url.pathname==='/api/tool-market/articles';
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'zh','light'],[320,'en','glass']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await page.setViewportSize({width,height:950});
   let release;const gate=new Promise(resolve=>release=resolve);await page.route(articleRequest,async route=>{await gate;await route.continue();});
   await page.goto(origin+'/market/publish');await page.locator('#toolPublishSelection[aria-busy=true] .publish-source-placeholder').first().waitFor();assert.equal(await page.locator('.publish-source-placeholder').count(),6);assert.equal(await page.locator('#publishSourceList').evaluate(el=>el.disabled),true);assert.equal(await page.locator('#publishSourceNext').isDisabled(),true);await sourceFooter();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.locator('.publish-source-placeholder').first().evaluate(el=>getComputedStyle(el,'::after').display),'none');await page.emulateMedia({reducedMotion:'no-preference'});
   await page.screenshot({path:out+`/source-loading-${width}-${lang}.png`,fullPage:true,animations:'disabled'});release();await page.locator('#toolPublishSelection:not([aria-busy])').waitFor();assert.equal(await page.locator('.publish-source-placeholder').count(),0);await page.unroute(articleRequest);
   await page.locator('#publishSourceQuery').fill('no-source-matches-this-query');await page.locator('#publishSourceEmpty').waitFor();assert.equal(await page.locator('.publish-source-placeholder').count(),0);await sourceFooter();
   let releaseFilter;const filterGate=new Promise(resolve=>releaseFilter=resolve);await page.route(articleRequest,async route=>{await filterGate;await route.continue();});await page.locator('#publishSourceState').selectOption('unpublished');await page.locator('.publish-source-placeholder').first().waitFor();assert.equal(await page.locator('#publishSourceEmpty').isVisible(),false,'new search replaces the old empty state with skeletons');await sourceFooter();releaseFilter();await page.locator('#publishSourceEmpty').waitFor();await page.unroute(articleRequest);
   await page.route(articleRequest,route=>route.fulfill({status:500,json:{error:'failed'}}));await page.goto(origin+'/market/publish');await page.locator('#publishSourceRetry').waitFor();assert.equal(await page.locator('.publish-source-placeholder').count(),0);assert.equal(await page.locator('#publishSourceList').isVisible(),false);await sourceFooter();await page.unroute(articleRequest);await page.locator('#publishSourceRetry').click();await page.locator('.publish-source-row').first().waitFor();assert.equal(await page.locator('.publish-source-placeholder').count(),0);
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.evaluate(()=>localStorage.setItem('bookstark-theme','light'));await page.setViewportSize({width:1440,height:1050});
  const temporarySources=[];
  for(let i=0;i<15;i++){const result=await api('/api/blogs','POST',{blog_title:'示例工具 '+String(i+1).padStart(2,'0'),blog_type:'article',editor_type:'html',blog_desc:'可发布的 HTML 文章',blog_content:'<h1>Example source</h1>'});temporarySources.push(result.data.blog_id);}
  await page.goto(origin+'/market?sort=name&layout=list');await manage('#marketPublish');await page.locator('#toolPublishSelection').waitFor();assert.equal(await page.locator('dialog[open]').count(),0,'publishing opens a page, not a modal');assert.equal(await page.locator('#publishSourceTake,label[for="publishSourceTake"]').count(),0,'article selection omits the per-page dropdown');assert.equal(await page.locator('#publishSourceNext').isDisabled(),true);
  await until(async()=>await page.locator('.publish-source-row').count()===10);await page.locator('#publishSourcePagination [data-page="2"]').first().click();await until(async()=>new URL(page.url()).searchParams.get('page')==='2');
  const candidates=await api('/api/tool-market/articles?q=Craft');const id=candidates.articles.find(x=>x.title==='Craft 白板').id;
  await page.locator('input[name=publish_source][value="'+id+'"]').check();assert.equal(await page.locator('#publishSourceRows .market-icon,#publishSourceRows img').count(),0,'source articles have no invented tool icons');
  await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:out+'/publish-02-article-picker.png',fullPage:true,animations:'disabled'});
  for(const [width,lang]of [[390,'zh'],[320,'en']]){await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:844});await page.reload();await page.locator('input[name=publish_source][value="'+id+'"]').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'source selection '+width+'/'+lang);assert.equal(await page.locator('input[name=publish_source][value="'+id+'"]').isChecked(),true);await page.screenshot({path:out+`/source-selection-${width}-${lang}.png`,animations:'disabled'});}
  let metadataRequests=0;
  const metadataURL=url=>url.pathname==='/api/blogs/'+id+'/tool';
  await page.route(metadataURL,route=>{if(route.request().method()==='GET'){metadataRequests++;return route.abort();}return route.continue();});
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'zh','light'],[320,'en','hud']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await page.setViewportSize({width,height:950});
   let release;const scriptGate=new Promise(resolve=>release=resolve);const publishScript=url=>url.pathname==='/static/js/tool-publish.js';await page.route(publishScript,async route=>{await scriptGate;await route.continue();});
   await page.goto(origin+'/market/publish/'+id,{waitUntil:'commit'});await page.locator('#publishNotes').waitFor();
   assert.equal(await page.locator('#publishTitle').inputValue(),'Craft 白板','initial HTML includes the source title');assert.equal(await page.locator('#publishVersion').inputValue(),'1.0.0');assert.equal(await page.locator('#toolPublishFields').evaluate(el=>el.disabled),true);assert.equal(await page.locator('#toolAppearancePlaceholder').count(),1);assert.equal(await page.locator('#toolPublishForm button[type=submit]').isDisabled(),true);
   assert.equal(await page.evaluate(()=>{const f=document.querySelector('.site-footer').getBoundingClientRect(),m=document.getElementById('toolPublishPage').getBoundingClientRect();return f.top>=m.bottom-1&&Math.abs(f.bottom+scrollY-Math.max(innerHeight,document.documentElement.scrollHeight))<2;}),true,'footer stays at document bottom while initialization is delayed');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
   await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:out+`/publish-initial-form-${width}-${lang}.png`,fullPage:true,animations:'disabled'});release();await page.waitForLoadState('load');await page.locator('#toolPublishForm:not([aria-busy])').waitFor();await page.unroute(publishScript);
   assert.equal(await page.locator('#toolAppearancePlaceholder').count(),0);assert.equal(await page.locator('#toolPublishFields').evaluate(el=>el.disabled),false);assert.equal(await page.locator('#toolPublishBack').count(),1);assert.equal(await page.locator('#toolPublishRetry').isVisible(),false);
  }
  assert.equal(metadataRequests,0,'initial form never waits for a second metadata request');await page.unroute(metadataURL);
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.evaluate(()=>localStorage.setItem('bookstark-theme','light'));await page.setViewportSize({width:1440,height:1050});await page.goto(origin+'/market/publish/'+id+'?selection='+encodeURIComponent('/market/publish?page=2&selected='+id+'&return='+encodeURIComponent('/market?sort=name&layout=list')));await page.locator('#toolPublishForm:not([aria-busy])').waitFor();await page.locator('#toolPublishForm input[name="title"]').fill('按文章保留的草稿 A');
  await page.locator('#toolPublishBack').click();await page.locator('#publishSourceNext:not([disabled])').waitFor();assert.equal(new URL(page.url()).searchParams.get('page'),'2');assert.equal(new URL(page.url()).searchParams.get('selected'),String(id));assert.equal(new URL(page.url()).searchParams.get('return'),'/shares?sort=name&layout=list&type=tool');
  await page.locator('#publishSourceQuery').fill('世界电视');await until(async()=>await page.locator('.publish-source-row').count()===1);await page.locator('input[name=publish_source]').check();await page.locator('#publishSourceNext').click();await page.locator('#toolPublishForm input[name="title"]').waitFor();assert.equal(await page.locator('input[name=title]').inputValue(),'世界电视','another article must not inherit the first draft');
  await page.locator('input[name=title]').fill('按文章保留的草稿 B');await page.locator('#toolPublishBack').click();await page.locator('#publishSourceNext:not([disabled])').waitFor();assert.equal(await page.locator('#publishSourceQuery').inputValue(),'世界电视');
  await page.locator('#publishSourceQuery').fill('Craft');await until(async()=>await page.locator('.publish-source-row').count()===1);await page.locator('input[name=publish_source][value="'+id+'"]').check();await page.locator('#publishSourceNext').click();await page.waitForURL(url=>url.pathname==='/market/publish/'+id);await page.locator('input[name=title]').waitFor();assert.equal(await page.locator('input[name=title]').inputValue(),'按文章保留的草稿 A','returning restores the correct article draft');
  await page.locator('input[name="title"]').fill('PDF 工具箱');await page.locator('select[name="category"]').selectOption('document');await page.locator('textarea[name="notes"]').fill('首次发布，原始资源在安装时下载。');
  await page.locator('select[name="access"]').selectOption('members');await page.locator('input[name="members"]').fill('admin');
  async function colorsAligned(){
   const boxes=await page.locator('.market-color-settings').evaluate(el=>{const swatches=[...el.querySelectorAll('[data-tool-color]')].map(b=>b.getBoundingClientRect().bottom),c=el.querySelector('[name=icon_color]').getBoundingClientRect(),r=el.querySelector('[data-tool-reset]').getBoundingClientRect();return {width:innerWidth,preset:Math.max(...swatches),color:c.bottom,reset:r.bottom};});
   assert.ok(Math.abs(boxes.color-boxes.reset)<2,'custom color and reset align at the bottom: '+JSON.stringify(boxes));if(boxes.width>640)assert.ok(Math.abs(boxes.preset-boxes.color)<2,'preset colors share the same bottom: '+JSON.stringify(boxes));
  }
  await colorsAligned();await page.locator('.market-color-settings').screenshot({path:out+'/colors-bottom-desktop.png'});
  await page.locator('.market-icon-choice:has(input[value="solid:palette"])').click();await page.getByRole('button',{name:'紫色',exact:true}).click();
  await page.locator('#toolAppearancePreview .fa-palette').waitFor();assert.equal(await page.locator('#toolAppearancePreview .market-icon').evaluate(el=>el.style.getPropertyValue('--tool-icon-color')),'#7c3aed');
  await page.getByRole('button',{name:'恢复默认',exact:true}).click();assert.equal(await page.locator('input[id="toolIconAutomatic"]').isChecked(),true);await page.locator('#toolAppearancePreview .fa-file-pdf').waitFor();
  await page.locator('.market-icon-choice:has(input[value="solid:palette"])').click();await page.locator('input[name="icon_color"]').evaluate(el=>{el.value='#4f46e5';el.dispatchEvent(new Event('input',{bubbles:true}));});
  await page.getByRole('button',{name:'保存草稿',exact:true}).click();await page.reload();await page.locator('#toolAppearancePreview .fa-palette').waitFor();assert.equal(await page.locator('input[name="icon_color"]').inputValue(),'#4f46e5','draft restores appearance');
  await page.locator('#toolIconPagination [data-page="2"]').first().click();assert.equal((await api('/api/blogs/'+id+'/tool')).published,false,'icon pagination must not submit the publication form');assert.equal(await page.locator('input[name=icon]').inputValue(),'palette','pagination preserves selection');
  await page.locator('#toolIconStyle').selectOption('brands');assert.match(await page.locator('#toolIconCount').textContent(),/484/);await page.locator('#toolIconPageSize').selectOption('96');await page.locator('.market-appearance').screenshot({path:out+'/appearance-05-brand-gallery.png',animations:'disabled',style:'header{visibility:hidden!important}'});await page.locator('#toolIconQuery').fill('github');await page.locator('.market-icon-choice:has(input[value="brands:github"])').click();await page.locator('#toolAppearancePreview .fa-brands.fa-github').waitFor();
  await page.locator('.market-appearance').screenshot({path:out+'/appearance-04-brand-search.png',animations:'disabled',style:'header{visibility:hidden!important}'});
  await page.locator('#toolIconQuery').fill('no-icon-matches-this-phrase');assert.equal(await page.locator('.market-icon-choice').count(),0);assert.equal(await page.locator('input[name=icon]').inputValue(),'github');
  await page.locator('#toolIconQuery').fill('');await page.locator('#toolIconStyle').selectOption('all');await page.locator('.market-icon-choice:has(input[value="solid:palette"])').click();
  await page.locator('.market-appearance').screenshot({path:out+'/appearance-01-publisher.png',animations:'disabled',style:'header{visibility:hidden!important}'});await page.locator('#toolIconStyle').selectOption('brands');await page.locator('#toolIconQuery').fill('github');await page.locator('.market-icon-choice:has(input[value="brands:github"])').click();await page.getByRole('button',{name:'保存草稿',exact:true}).click();
  for(const [width,lang]of [[390,'zh'],[320,'en']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:950});await page.reload();await page.locator('#toolAppearancePreview .fa-brands.fa-github').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'appearance editor fits '+width+'/'+lang);await colorsAligned();await page.locator('.market-color-settings').screenshot({path:out+`/colors-bottom-${width}-${lang}.png`});await page.locator('.market-appearance').screenshot({path:out+`/appearance-02-${width}-${lang}.png`,animations:'disabled',style:'header{visibility:hidden!important}'});
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1050});await page.reload();await page.locator('#toolAppearancePreview .fa-brands.fa-github').waitFor();

  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/02-publish-article.png',fullPage:true});
  await page.getByRole('button',{name:'检查资源',exact:true}).click();await page.getByRole('heading',{name:'资源检查结果',exact:true}).waitFor();
  const expectedResources=['market-fixture.js','market-fixture.css','market-module.js','market-dep.js'].map(name=>origin+'/dav-public/admin/'+name).sort();
  assert.deepEqual((await page.locator('.market-resource-list .market-resource-url').allTextContents()).sort(),expectedResources,'report includes original URLs and recursive module dependencies');
  assert.equal(await page.locator('.market-resource-list li .tag-badge').filter({hasText:'WebDAV 公开文件'}).count(),4);assert.equal(await page.locator('.market-resource-list li').filter({hasText:'admin · /market-dep.js'}).count(),1);
  for(const link of await page.locator('.market-resource-url').all()){assert.equal(await link.getAttribute('href'),await link.textContent());assert.equal(await link.getAttribute('rel'),'noopener noreferrer');}
  await page.screenshot({path:out+'/publish-04-resource-check.png'});await page.getByRole('button',{name:'关闭',exact:true}).click();
  for(const [width,lang]of [[390,'zh'],[320,'en']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.setViewportSize({width,height:950});await page.reload();await page.locator('#toolAppearancePreview .market-icon').waitFor();await page.getByRole('button',{name:lang==='zh'?'检查资源':'Check resources',exact:true}).click();await page.locator('.market-resource-url').first().waitFor();assert.equal(await page.locator('.market-resource-url').count(),4);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'resource URLs fit '+width+'/'+lang);assert.equal(await page.locator('dialog').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);await page.screenshot({path:out+`/resource-check-${width}-${lang}.png`});await page.getByRole('button',{name:lang==='zh'?'关闭':'Close',exact:true}).click();
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1050});await page.reload();await page.locator('#toolAppearancePreview .market-icon').waitFor();
  await page.locator('#toolPublishForm button[type="submit"]').click();await page.locator('#publishStatus').filter({hasText:'发布成功'}).waitFor();
  await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:out+'/publish-05-success.png',fullPage:true});
  const catalog=(await api('/api/tool-market')).tools;const tool=catalog.find(x=>x.id===id);assert.equal(tool.version,'1.0.0');assert.equal(tool.asset_count,4);assert.equal(tool.permissions.network,true);assert.equal(tool.offline,false);assert.equal(tool.icon,'github');assert.equal(tool.icon_style,'brands');assert.equal(tool.icon_color,'#4f46e5');for(const temporaryID of temporarySources)await api('/api/blogs/'+temporaryID,'DELETE');
  await page.goto(origin+'/market/publish?selected='+id);await page.locator('.publish-source-row .is-published').waitFor();assert.equal((await page.locator('.publish-source-row .is-published').textContent()).trim(),'工具');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:out+'/source-selection-published.png',fullPage:true,animations:'disabled'});
  await page.locator('#publishSourceState').selectOption('published');await until(async()=>await page.locator('.publish-source-row').count()===1);assert.equal(await page.locator('input[name=publish_source][value="'+id+'"]').isChecked(),true);
  await page.locator('#publishSourceQuery').fill('没有这篇文章');await page.locator('#publishSourceEmpty').waitFor();assert.equal(await page.locator('#publishSourceRows .market-icon,#publishSourceRows img').count(),0);assert.equal(await page.locator('#publishSourceNext').isDisabled(),false,'filtering preserves the selected source');

  assert.equal((await context.request.get(origin+'/api/tool-market/'+id)).status(),200);
  const guest=await browser.newContext();assert.equal((await guest.request.get(origin+'/api/tool-market/'+id)).status(),401);await guest.close();
  await page.goto(origin+'/market?selected='+id);await page.locator('.market-card').waitFor();await page.locator('#marketDetail .market-install').waitFor();await page.locator('#marketDetail .market-icon .fa-brands.fa-github').waitFor();assert.equal(await page.locator('#marketDetail .market-icon').evaluate(el=>el.style.getPropertyValue('--tool-icon-color')),'#4f46e5');await page.screenshot({path:out+'/03-market-and-detail.png',fullPage:true});
  await act('install',id).click();
  const installDialog=page.locator('dialog[open]');
  await installDialog.waitFor();assert.match(await installDialog.textContent(),/需要使用的能力/);
  let resumeInstall;
  const installPending=new Promise(resolve=>{resumeInstall=resolve;});
  const installURL=origin+'/api/tool-installs/'+id;
  await page.route(installURL,async route=>{
   if(route.request().method()!=='PUT')return route.continue();
   assert.equal(route.request().headers().accept,'application/x-ndjson');
   await installPending;
   await route.continue();
  });
  await installDialog.getByRole('button',{name:/^确认安装/}).click();
  const installProgress=installDialog.getByRole('progressbar');
  await installProgress.waitFor();assert.equal(await installProgress.getAttribute('value'),null);
  await page.keyboard.press('Escape');assert.equal(await installDialog.isVisible(),true);
  resumeInstall();
  await installDialog.waitFor({state:'hidden'});
  await page.unroute(installURL);
  const appearanceInstall=(await api('/api/tool-installs')).tools[0];assert.equal(appearanceInstall.icon,'github');assert.equal(appearanceInstall.icon_style,'brands');assert.equal(appearanceInstall.icon_color,'#4f46e5');
  // Loading uses real installed identity before JavaScript, then a small launch state.
  const runtimePath='/tools/run/'+id+'?return='+encodeURIComponent('/market?status=installed&q=PDF');
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'zh','glass'],[320,'en','hud']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);const probe=await context.newPage();probe.on('pageerror',err=>errors.push(err.message));await probe.setViewportSize({width,height:950});await probe.goto(origin+'/market');await probe.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);
   await probe.route('**/static/js/tool-runner.js*',route=>route.abort());await probe.goto(origin+runtimePath);await probe.locator('#toolRuntimeState').waitFor();
   assert.equal(await probe.locator('#toolRuntimeTitle').textContent(),tool.title,'real installed name is present before runner JavaScript');assert.equal(await probe.locator('#toolRuntimeIcon .fa-brands.fa-github').count(),1);assert.equal(await probe.locator('#toolRuntimeLaunchIcon .fa-brands.fa-github').count(),1);assert.equal(await probe.locator('#toolRuntimeIcon .market-icon').evaluate(el=>el.style.getPropertyValue('--tool-icon-color')),'#4f46e5');
   assert.equal(await probe.locator('#toolRuntimeMessage').textContent(),lang==='zh'?'正在打开'+tool.title+'…':'Opening '+tool.title+'…');assert.equal(await probe.locator('#toolRuntimeSkeleton,.tool-runtime-state .skeleton-card,.tool-runtime-title.is-pending').count(),0);
   assert.equal(await probe.evaluate(()=>{const s=document.querySelector('#toolRuntimeState').getBoundingClientRect(),m=document.querySelector('.tool-runtime-launch-mark').getBoundingClientRect();return document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1&&m.width<=88&&m.height<=88&&m.left>=s.left&&m.right<=s.right;}),true,'compact loading state fills the remaining viewport without overflow');
   await probe.screenshot({path:out+`/runtime-loading-${width}-${lang}.png`,animations:'disabled'});await probe.unroute('**/static/js/tool-runner.js*');
   if(width===1440){
    let release;const gate=new Promise(resolve=>release=resolve);await probe.route(origin+'/api/tool-installs/'+id+'?part=runtime',async route=>{await gate;await route.continue();});await probe.clock.install();await probe.reload();await probe.locator('#toolRuntimeState[data-phase=loading]').waitFor();await probe.clock.fastForward(8100);await probe.locator('#toolRuntimeState[data-phase=slow]').waitFor();assert.equal(await probe.locator('#marketFrameHost').getAttribute('aria-busy'),'true');await probe.locator('#toolRuntimeHint').waitFor();await probe.locator('#toolRuntimeRetry').waitFor();assert.equal(await probe.locator('#toolRuntimeRetry').evaluate(el=>{const s=getComputedStyle(el);return s.backgroundColor!=='rgba(0, 0, 0, 0)'&&parseFloat(s.paddingLeft)>=16&&el.getBoundingClientRect().height>=28;}),true,'slow-state actions use shared button styling');assert.equal(new URL(await probe.locator('#toolRuntimeStateBack').getAttribute('href'),origin).searchParams.get('q'),'PDF');await probe.screenshot({path:out+'/runtime-loading-slow.png',animations:'disabled'});
    release();await probe.frameLocator('#marketFrameHost iframe').locator('#value').waitFor();await probe.locator('#toolRuntimeState').waitFor({state:'hidden'});await probe.clock.fastForward(10000);assert.equal(await probe.locator('#toolRuntimeState').isVisible(),false,'completed startup cannot be replaced by a stale slow timer');await probe.unroute(origin+'/api/tool-installs/'+id+'?part=runtime');
    await checkPullbarTimer(probe);
    await probe.route(origin+'/api/tool-installs/'+id+'?part=runtime',route=>route.fulfill({status:503,json:{error:'storage'}}));await probe.reload();await probe.locator('#toolRuntimeState[data-phase=error]').waitFor();assert.equal(await probe.locator('#toolRuntimeLaunchMark').evaluate(el=>getComputedStyle(el,'::before').display),'none');await probe.screenshot({path:out+'/runtime-loading-error.png',animations:'disabled'});await probe.unroute(origin+'/api/tool-installs/'+id+'?part=runtime');await probe.locator('#toolRuntimeRetry').click();await probe.frameLocator('#marketFrameHost iframe').locator('#value').waitFor();await probe.locator('#toolRuntimeState').waitFor({state:'hidden'});
    await probe.route('**/api/tool-assets/**',route=>route.request().resourceType()==='script'?route.fulfill({status:404,body:'',contentType:'text/javascript'}):route.continue());await probe.reload();await probe.locator('#toolRuntimeState[data-phase=error]').waitFor();assert.equal(await probe.locator('#toolRuntimeMessage').textContent(),'工具资源加载失败，请重新加载。');assert.equal(await probe.locator('#marketFrameHost iframe').count(),0);await probe.unroute('**/api/tool-assets/**');await probe.locator('#toolRuntimeRetry').click();await probe.frameLocator('#marketFrameHost iframe').locator('#value').waitFor();await probe.locator('#toolRuntimeState').waitFor({state:'hidden'});
   }
   if(width===320){
    await probe.emulateMedia({reducedMotion:'reduce'});const missing='/api/tool-installs/-888888?part=runtime';let release;const gate=new Promise(resolve=>release=resolve);await probe.route(origin+missing,async route=>{await gate;await route.fulfill({status:404,json:{error:'not_found'}});});await probe.goto(origin+'/tools/run/-888888');
    // Pending tool identity is available in More while the launch screen is shown.
    await revealControls(probe);
    await probe.locator('#toolRuntimeMore>.bs-action-dd-btn').click();
    await probe.locator('#toolRuntimeIdentity.is-pending .tool-runtime-name-skeleton').waitFor();assert.equal(await probe.locator('#toolRuntimeLaunchMark').evaluate(el=>getComputedStyle(el,'::before').animationName),'none');await probe.screenshot({path:out+'/runtime-loading-unknown-title.png',animations:'disabled'});await probe.keyboard.press('Escape');release();await probe.locator('#toolRuntimeState[data-phase=error]').waitFor();assert.equal(await probe.locator('#toolRuntimeRetry').isVisible(),false);await probe.locator('#toolRuntimeStateBack').waitFor();
   }
   await probe.evaluate(()=>localStorage.setItem('bookstark-theme','light'));await probe.close();
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);
  // Installed card menus use the same focus/dismissal rules as the runtime menu.
  async function cardMenu(target,width,lang){
   await target.route(origin+'/api/tool-installs',route=>route.fulfill({json:{tools:[appearanceInstall,{...appearanceInstall,id:-90001,title:'Second installed tool'}]}}));await target.setViewportSize({width,height:950});await target.goto(origin+'/market?status=installed');await target.locator('.market-card').first().waitFor();
   const card=target.locator('.market-card').first(),trigger=card.locator('.market-card-menu>.bs-action-dd-btn'),panel=card.locator('.market-card-menu>.bs-action-dd-menu'),first=card.locator('[data-market-action=update]'),last=panel.locator('[role=menuitem]').last();
   const focused=locator=>locator.evaluate(el=>el===document.activeElement);
   const closed=async()=>{await panel.waitFor({state:'hidden'});assert.equal(await trigger.getAttribute('aria-expanded'),'false');};
   assert.equal(await target.locator('.market-card details,.market-card .public-manage').count(),0,'old card menu is removed');
   await trigger.click();await until(()=>focused(first));
   const bounds=await panel.boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=width+1,'card menu stays within the viewport');
   assert.equal(await first.evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'card menu is not covered by adjacent cards');
   await target.screenshot({path:out+`/card-menu-${width}-${lang}.png`,animations:'disabled'});
   for(let index=1;index<await panel.locator('[role=menuitem]').count();index++)await target.keyboard.press('Tab');assert.equal(await focused(last),true);assert.equal(await panel.isVisible(),true);
   await target.locator('#marketQuery').focus();await closed();
   await trigger.click();await until(()=>focused(first));await target.mouse.click(4,250);await closed();
   await trigger.focus();await target.keyboard.press('ArrowUp');await until(()=>focused(last));await target.keyboard.press('Escape');await closed();assert.equal(await focused(trigger),true);
   await trigger.click();await until(()=>focused(first));await trigger.click();await closed();
   await trigger.click();await until(()=>focused(first));const other=target.locator('.market-card').nth(1);await other.locator('.bs-action-dd-btn').click();await closed();assert.equal(await other.locator('.bs-action-dd-menu').isVisible(),true,'opening another card closes the previous menu');await target.keyboard.press('Escape');await target.unroute(origin+'/api/tool-installs');
  }
  await cardMenu(page,1440,'zh');
  await page.goto(origin+'/shares?type=blog');await page.locator('.public-info').waitFor();assert.equal(await page.locator('#marketShortcuts,script[src*="tool-market-shortcuts"]').count(),0,'plaza omits the removed My tools card and script');await page.locator('#publicLocalDrafts,#publicRadioHeading').first().waitFor();await page.locator('.public-info').screenshot({path:out+'/plaza-sidebar-without-my-tools.png',animations:'disabled'});
  await page.goto(origin+'/market?status=installed&layout=list&sort=name&q=PDF');await page.locator('.market-card').waitFor();await page.locator('#marketQuery').fill('PD');assert.equal(new URL(await page.locator('[data-tool-open]').getAttribute('href'),origin).searchParams.get('return'),new URL(page.url()).pathname+new URL(page.url()).search,'open preserves filters changed without reloading');await page.evaluate(()=>scrollTo(0,200));const runtimeReturnURL=page.url(),runtimeReturnY=await page.evaluate(()=>scrollY);const openHref=await page.locator('[data-tool-open]').getAttribute('href');assert.equal(new URL(openHref,origin).pathname,'/tools/run/'+id);await page.locator('[data-tool-open]').evaluate(link=>link.click());await page.waitForURL(url=>url.pathname==='/tools/run/'+id);const frame=page.frameLocator('#marketFrameHost iframe');await frame.locator('#value').waitFor();await frame.locator('#value').fill('keep this');await frame.locator('#save').click();
  await page.waitForFunction(toolID=>BookStarkMarketStore.toolUsage(toolID).opened>0,id);
  await until(async()=>(await api('/api/tool-installs/'+id+'?part=data')).values.value==='keep this');
  async function runtimeLayout(){
   assert.equal(await page.locator('#marketMain,.public-info,.site-footer,header,#marketSaveStatus,#marketRunner').count(),0,'runtime is standalone and has no permanent saved indicator');
   assert.equal(await page.evaluate(()=>{
    const f=document.querySelector('#marketFrameHost iframe').getBoundingClientRect();
    const bar=document.querySelector('#toolPullbar').getBoundingClientRect();
    return document.documentElement.scrollWidth<=innerWidth+1&&document.documentElement.scrollHeight<=innerHeight+1&&
     Math.abs(f.top)<2&&Math.abs(f.bottom-innerHeight)<2&&f.width>=innerWidth-1&&bar.left>=-1&&bar.right<=innerWidth+1;
   }),true,'the iframe fills the viewport while the pullbar overlays it');
  }
  await runtimeLayout();assert.equal(await page.locator('#toolRuntimeSaveError').isVisible(),false);
  await openRuntimeMenu();const [runtimePopup]=await Promise.all([context.waitForEvent('page'),page.locator('#toolRuntimeNewTab').click()]);await runtimePopup.frameLocator('#marketFrameHost iframe').locator('#value').waitFor();assert.equal(await runtimePopup.evaluate(()=>opener===null),true);assert.equal(new URL(runtimePopup.url()).pathname,'/tools/run/'+id);await runtimePopup.close();await page.keyboard.press('Escape');
  await openRuntimeMenu();await page.locator('#toolRuntimeInfo').click();await page.getByRole('heading',{name:'工具信息',exact:true}).waitFor();assert.match(await page.locator('dialog').textContent(),/v1.0.0/);assert.doesNotMatch(await page.locator('dialog').textContent(),/网络接口请求受限/);await page.locator('dialog [data-info-install-path] a').waitFor();assert.match(await page.locator('dialog [data-info-install-path]').textContent(),/\/BookStark\/tools\/[a-f0-9]{32}/);assert.equal(await page.locator('dialog [data-info-webdav-url]').count(),0);const [davPopup]=await Promise.all([context.waitForEvent('page'),page.locator('dialog [data-info-install-path] a').click()]);await davPopup.locator('#davBreadcrumbs').waitFor();await until(async()=>/BookStark/.test(await davPopup.locator('#davBreadcrumbs').textContent()));await davPopup.close();await page.getByRole('button',{name:'关闭',exact:true}).click();
  const tab=pullTab(page),actions=page.locator('#toolPullbar .bs-pullbar-actions');
  const enterFullscreen=page.locator('#toolRuntimeFullscreen'),exitFullscreen=page.locator('#toolRuntimeExit');
  await revealControls();
  await enterFullscreen.click();
  assert.equal(await tab.getAttribute('aria-expanded'),'false');
  assert.equal(await actions.isVisible(),false,'entering fullscreen tucks away the whole toolbar');
  assert.equal(await exitFullscreen.isVisible(),false,'no separate floating exit button');
  await runtimeLayout();
  const handle=await tab.boundingBox();
  await page.mouse.move(handle.x+handle.width/2,handle.y+handle.height/2);
  await page.mouse.down();await page.mouse.move(handle.x+handle.width/2,handle.y+75,{steps:6});await page.mouse.up();
  await exitFullscreen.waitFor();
  assert.equal(await enterFullscreen.isVisible(),false);
  assert.equal(await actions.locator('#toolRuntimeExit').count(),1);
  await runtimeLayout();
  await exitFullscreen.click();
  await enterFullscreen.waitFor();
  assert.equal(await tab.getAttribute('aria-expanded'),'true');
  await enterFullscreen.click();
  await frame.locator('#value').press('Escape');
  await enterFullscreen.waitFor();
  assert.equal(await tab.getAttribute('aria-expanded'),'true');
  assert.equal(await frame.locator('#value').inputValue(),'keep this','fullscreen changes preserve the current tool');
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'zh','glass'],[320,'en','hud'],[640,'en','light']]){await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await page.setViewportSize({width,height:950});await page.reload();await frame.locator('#value').waitFor();await revealControls();await runtimeLayout();await page.screenshot({path:out+`/runtime-${width}-${lang}.png`,animations:'disabled'});if(width<=640){assert.equal(await page.locator('#toolRuntimeRefresh').isVisible(),false);await openRuntimeMenu();assert.equal(await page.locator('[data-runtime=refresh]').isVisible(),true);await page.keyboard.press('Escape');}}
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.evaluate(()=>localStorage.setItem('bookstark-theme','light'));await page.setViewportSize({width:1440,height:1050});await page.reload();await frame.locator('#value').waitFor();
  await page.route(origin+'/api/tool-installs/'+id+'/data',route=>route.fulfill({status:503,json:{error:'storage_failed'}}));await frame.locator('body').evaluate(()=>localStorage.setItem('failed-save','retained'));await page.locator('#toolRuntimeSaveError').waitFor();
  const [failedExport]=await Promise.all([page.waitForEvent('download'),page.locator('#toolRuntimeExportError').click()]);assert.equal(JSON.parse(fs.readFileSync(await failedExport.path(),'utf8')).values['failed-save'],'retained','failed writes can be exported');
  await revealControls();await page.locator('#toolRuntimeRefresh').click();await page.locator('#bs-confirm-cancel').click();assert.equal(new URL(page.url()).pathname,'/tools/run/'+id,'cancel keeps the live tool');assert.equal(await frame.locator('body').evaluate(()=>localStorage.getItem('failed-save')),'retained');
  await page.unroute(origin+'/api/tool-installs/'+id+'/data');await page.locator('#toolRuntimeRetrySave').click();await until(async()=>(await api('/api/tool-installs/'+id+'?part=data')).values['failed-save']==='retained');await page.locator('#toolRuntimeSaveError').waitFor({state:'hidden'});await revealControls();await page.locator('#toolRuntimeRefresh').click();await frame.locator('#value').waitFor();assert.equal(await frame.locator('body').evaluate(()=>localStorage.getItem('failed-save')),'retained');
  await revealControls();await page.locator('#toolRuntimeBack').click();await page.waitForURL(runtimeReturnURL);await page.locator('.market-card').waitFor();await until(async()=>Math.abs((await page.evaluate(()=>scrollY))-runtimeReturnY)<3);await page.locator('[data-tool-open]').click();await frame.locator('#value').waitFor();
  assert.equal(await frame.locator('body').evaluate(()=>{try{return parent.document.body.tagName;}catch(_){return 'isolated';}}),'isolated');
  assert.equal(await frame.locator('body').evaluate(async(_element,workspaceOrigin)=>{try{const response=await fetch(workspaceOrigin+'/api/profile',{credentials:'include'});return response.ok?'allowed':'blocked';}catch(_){return 'blocked';}},origin),'blocked','tool origin cannot read authenticated workspace APIs');
  await frame.locator('body').evaluate(async()=>{await BookStark.files.write('notes/saved.txt','saved file');});
  assert.equal(await frame.locator('body').evaluate(async()=>new TextDecoder().decode(await BookStark.files.read('notes/saved.txt'))),'saved file');
  assert.equal(await frame.locator('body').evaluate(()=>window.marketStaticLoaded),true);await page.waitForFunction(()=>true);assert.equal(await frame.locator('body').evaluate(()=>window.marketModule),42);
  await page.route(origin+'/api/tool-market',route=>route.fulfill({status:502,json:{error:'catalog_unavailable'}}));await page.goto(origin+'/market');await page.locator('#marketStatus:not([hidden])').waitFor();await page.locator('.market-card').first().waitFor();assert.equal(await page.locator('.market-card-placeholder').count(),0,'failed loading removes skeletons and keeps installed tools usable');assert.equal(await page.locator('#marketItems').getAttribute('aria-busy'),'false');await page.unroute(origin+'/api/tool-market');await page.locator('#marketCheck').click();await page.locator('#marketItems[aria-busy=false]').waitFor();assert.equal(await page.locator('#marketStatus').isVisible(),false);
  // One list supports state/category/search/sort, pagination and list view.
  const mockTools=[{...tool,revision:'available-update'},...Array.from({length:20},(_,i)=>({...tool,id:1000+i,title:'筛选工具 '+String(i).padStart(2,'0'),category:i%2?'image':'document',size:1024+i,updated:1000+i}))];
  await page.route(origin+'/api/tool-market',route=>route.fulfill({json:{tools:mockTools,market:{name:'我的工具市场'}}}));
  await page.goto(origin+'/market');await until(async()=>await page.locator('.market-card').count()===12);assert.equal(await page.locator('#marketResultCount').textContent(),'21 个结果');
  await page.locator('#marketCategories [data-category=image]').click();assert.equal(new URL(page.url()).searchParams.get('category'),'image');await page.reload();await page.locator('#marketCategories [data-category=image][aria-current]').waitFor();await page.locator('#marketItems[aria-busy=false]').waitFor();assert.equal(await page.locator('.market-card').count(),10);
  await page.locator('#marketQuery').fill('工具 03');assert.equal(await page.locator('.market-card').count(),1);assert.equal(await page.locator('.market-card').getAttribute('data-tool-id'),'1003');
  await page.locator('#marketQuery').fill('');await page.locator('#marketCategories [data-category=all]').click();await page.locator('#marketState').selectOption('installed');assert.equal(await page.locator('.market-card').count(),1);
  await page.locator('#marketState').selectOption('updates');assert.equal(await page.locator('.market-card').count(),1);await page.locator('.market-install-state.has-update').waitFor();
  await page.locator('#marketState').selectOption('uninstalled');assert.equal(await page.locator('#marketResultCount').textContent(),'20 个结果');
  await page.locator('#marketSort').selectOption('size');assert.equal(await page.locator('.market-card').first().getAttribute('data-tool-id'),'1000');
  await page.locator('#marketPagination [data-page="2"]').first().click();assert.equal(await page.locator('.market-card').count(),8);
  await page.locator('#marketListView').click();assert.equal(await page.locator('#marketItems').evaluate(el=>el.classList.contains('is-list')),true);await page.reload();await until(async()=>await page.locator('.market-card').count()===8);assert.equal(await page.locator('#marketState').inputValue(),'uninstalled');
  await page.goto(origin+'/market?status=uninstalled&sort=size&layout=list&take=24');await page.locator('#marketItems[aria-busy=false]').waitFor();assert.equal(await page.locator('.market-card').count(),20);
  assert.equal(await page.evaluate(()=>{const footer=document.querySelector('.site-footer').getBoundingClientRect(),main=document.getElementById('marketMain').getBoundingClientRect();return document.documentElement.scrollHeight>innerHeight&&footer.top>=main.bottom-1;}),true,'long lists grow naturally and push the footer below content');await page.screenshot({path:out+'/07-flat-list-view.png',fullPage:true});
  await page.goto(origin+'/market?status=uninstalled&sort=size');await page.locator('#marketItems[aria-busy=false]').waitFor();await page.locator('#marketGridView').click();await page.locator('#marketState').selectOption('all');await page.locator('#marketSort').selectOption('updated');await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:out+'/08-flat-tools-grid.png',fullPage:true});await page.screenshot({path:out+'/plaza-tools-desktop.png',animations:'disabled'});
  await page.evaluate(()=>scrollTo(0,200));const marketPosition=await page.evaluate(()=>scrollY),marketReturnURL=page.url();await page.locator('#marketPublish').evaluate(link=>link.click());await page.locator('#toolPublishSelection').waitFor();await page.locator('[data-return-market]').first().click();await page.waitForURL(marketReturnURL);await page.locator('.market-card').first().waitFor();await until(async()=>Math.abs((await page.evaluate(()=>scrollY))-marketPosition)<3);
  await page.unroute(origin+'/api/tool-market');
  const usageTools=[
   {...tool,id:2001,title:'Delta',size:150,updated:250},
   {...tool,id:2002,title:'Bravo',size:250,updated:450},
   {...tool,id:2003,title:'Alpha',size:50,updated:600},
   {...tool,id:2004,title:'Charlie',size:25,updated:650}
  ];
  await page.route(origin+'/api/tool-market',route=>route.fulfill({json:{tools:usageTools}}));
  await page.route(origin+'/api/tool-installs',route=>route.fulfill({json:{tools:usageTools.slice(0,3)}}));
  await page.goto(origin+'/market');
  await page.locator('#marketItems[aria-busy=false]').waitFor();
  const visibleToolIDs=()=>page.locator('.market-card').evaluateAll(cards=>cards.map(card=>Number(card.dataset.toolId)));
  const pin=toolID=>page.locator('[data-tool-pin="'+toolID+'"]');
  assert.equal(await page.locator('#marketSort').inputValue(),'recent');
  assert.equal(await page.locator('#marketState option').count(),4);
  assert.equal(await pin(2004).count(),0,'pin controls are for installed tools');
  assert.deepEqual(await visibleToolIDs(),[2004,2003,2002,2001],'recent sort falls back to update time for unopened tools');
  await page.clock.setFixedTime(new Date('2026-01-03T14:32:00'));
  await page.evaluate(()=>BookStarkMarketStore.markOpened(2003));
  await page.clock.setFixedTime(new Date('2026-01-02T20:45:00'));
  await page.evaluate(()=>BookStarkMarketStore.markOpened(2001));
  await page.clock.setFixedTime(new Date('2026-01-02T11:08:00'));
  await page.evaluate(()=>BookStarkMarketStore.markOpened(2002));
  await page.clock.setFixedTime(new Date('2026-01-03T15:00:00'));
  await pin(2001).click();
  await pin(2002).focus();
  await page.keyboard.press('Space');
  assert.equal(await pin(2002).getAttribute('aria-pressed'),'true');
  assert.equal(await pin(2002).evaluate(button=>button===document.activeElement),true);
  const sorts=[
   ['recent',[2001,2002,2003,2004]],
   ['updated',[2002,2001,2004,2003]],
   ['name',[2002,2001,2003,2004]],
   ['size',[2001,2002,2004,2003]]
  ];
  for(const [sort,order]of sorts){
   await page.locator('#marketSort').selectOption(sort);
   assert.deepEqual(await visibleToolIDs(),order,'pin priority applies to '+sort);
  }
  await page.goto(origin+'/market');
  await page.locator('#marketItems[aria-busy=false]').waitFor();
  assert.deepEqual(await visibleToolIDs(),sorts[0][1],'pins and opening times survive navigation');
  assert.equal(await page.locator('[data-tool-id="2001"] time.market-tool-opened').textContent(),'上次打开 昨天 20:45');
  await pin(2001).click();
  assert.deepEqual(await visibleToolIDs(),[2002,2003,2001,2004],'unpinning returns a tool to the ordinary sort');
  await page.mouse.move(0,0);
  const originalTheme=await page.evaluate(()=>BookStarkTheme.get());
  for(const [theme,inactive,active]of [
   ['light','rgb(100, 116, 139)','rgb(37, 99, 235)'],
   ['nvidia','rgb(162, 162, 172)','rgb(118, 185, 0)']
  ]){
   await page.evaluate(value=>BookStarkTheme.apply(value),theme);
   await page.waitForFunction(([inactive,active])=>{
    const unpinned=getComputedStyle(document.querySelector('[data-tool-pin="2001"]'));
    const pinned=getComputedStyle(document.querySelector('[data-tool-pin="2002"]'));
    return unpinned.color===inactive&&pinned.color===active;
   },[inactive,active]);
   for(const toolID of [2001,2002]){
    assert.equal(await pin(toolID).evaluate(button=>getComputedStyle(button).backgroundColor),'rgba(0, 0, 0, 0)');
   }
  }
  await page.evaluate(value=>BookStarkTheme.apply(value),originalTheme);
  await page.setViewportSize({width:390,height:950});
  await page.locator('#marketFilterToggle').click();
  await page.locator('#marketFilterPanel [data-market-sort="name"]').click();
  await page.locator('#marketFilterPanel [data-market-state="installed"]').click();
  assert.deepEqual(await visibleToolIDs(),[2002,2003,2001]);
  await page.locator('#marketFilterPanel [data-market-filter-reset]').click();
  assert.equal(await page.locator('#marketFilterPanel [data-market-sort="recent"]').getAttribute('aria-pressed'),'true');
  await page.locator('#marketFilterToggle').click();
  assert.deepEqual(await pin(2002).evaluate(button=>[button.offsetWidth,button.offsetHeight]),[44,44]);
  await page.clock.setFixedTime(new Date());
  await page.setViewportSize({width:1440,height:1050});
  await page.unroute(origin+'/api/tool-market');
  await page.unroute(origin+'/api/tool-installs');
  const viewer=await browser.newContext();await viewer.addCookies([{name:'lang',value:'zh',url:origin}]);assert.equal((await viewer.request.post(origin+'/api/login',{data:{account:'tools-viewer',password:'viewer-password-2026'}})).status(),200);
  const viewerPage=await viewer.newPage();await viewerPage.goto(origin+'/market?server='+encodeURIComponent(origin+'/market'));await viewerPage.locator('.market-card').waitFor();assert.equal(await viewerPage.locator('#marketSettings').count(),0,'ordinary members must not see configuration');
  assert.equal(await viewerPage.locator('.market-action-items>.row-action:visible').count(),1,'publishers only see their permitted action');await viewerPage.locator('#marketPublish').waitFor();await toolbarLayout(viewerPage);
  const publicationSettings=await api('/api/tool-market/settings');await api('/api/tool-market/settings','PUT',{...publicationSettings,members_publish:false});await viewerPage.reload();await viewerPage.locator('.market-card').waitFor();assert.equal(await viewerPage.locator('#marketMore,#marketSettings,#marketPublish').count(),0,'no empty management menu after publication permissions are revoked');await api('/api/tool-market/settings','PUT',publicationSettings);
  const viewerConfig=await(await viewer.request.get(origin+'/api/tool-market/client')).json();assert.equal(viewerConfig.can_configure,false);
  const viewerCSRF=(await(await viewer.request.get(origin+'/api/csrf-token')).json()).csrf_token;for(const [path,method]of [['/api/tool-market/client','PUT'],['/api/tool-market/client/test','POST']]){const denied=await viewer.request.fetch(origin+path,{method,headers:{'X-CSRF-Token':viewerCSRF},data:{url:origin+'/market'}});assert.equal(denied.status(),403);}
  await viewer.close();
  // Startup checks must visibly announce updates without downloading by default.
  await page.evaluate(()=>{for(let i=sessionStorage.length-1;i>=0;i--){const key=sessionStorage.key(i);if(key.startsWith('bookstark-tool-update-check:'))sessionStorage.removeItem(key);}});
  await page.route(origin+'/api/tool-market',route=>route.fulfill({json:{tools:catalog.map(x=>({...x,revision:'available-update'}))}}));
  await page.goto(origin+'/profile');await page.getByText('发现 1 个工具更新，可在「工具」中筛选「有更新」查看。',{exact:true}).waitFor();
  assert.equal((await api('/api/tool-installs')).tools[0].revision,tool.revision,'default startup checks must not install updates');
  await page.unroute(origin+'/api/tool-market');await page.goto(origin+'/tools/run/'+id);await frame.locator('#value').waitFor();
  // Removing source assets does not change a downloaded installation.
  for(const name of ['market-fixture.js','market-fixture.css','market-module.js','market-dep.js'])await api('/api/webdav/files?path='+encodeURIComponent('/'+name),'DELETE');
  await page.reload();await frame.locator('#value').waitFor();assert.equal(await frame.locator('body').evaluate(()=>window.marketStaticLoaded),true);
  // Restore original resources before reinstalling. New installations now read
  // those resources directly rather than retrieving a saved archive.
  for(const [name,content]of Object.entries({'market-fixture.js':'window.marketStaticLoaded=true;','market-fixture.css':'body { --market-local-style: ready; }','market-module.js':"import {value} from './market-dep.js'; window.marketModule=value;",'market-dep.js':'export const value=42;'})){
   await api('/api/webdav/files/content','PUT',{path:'/'+name,content,content_type:name.endsWith('.css')?'text/css':'text/javascript'});
   await api('/api/webdav/files/public','POST',{path:'/'+name});
  }
  await page.goto(origin+'/market?status=installed');await page.locator('.market-card').waitFor();assert.equal(await pin(id).count(),1,'installed tools offer a pin directly on their card');
  await page.locator(`.market-card[data-tool-id="${id}"] .market-card-menu>.bs-action-dd-btn`).click();await act('uninstall',id).click();await page.locator('dialog input[name="keep"]').waitFor();assert.equal(await page.locator('dialog input[name="keep"]').isChecked(),true);await page.getByRole('button',{name:'确认卸载',exact:true}).click();await until(async()=>(await api('/api/tool-installs')).tools.length===0);
  await page.goto(origin+'/market?selected='+id);await act('install',id).click();await page.getByRole('button',{name:/^确认安装/}).click();await until(async()=>(await api('/api/tool-installs')).tools.length===1);
  await page.goto(origin+'/tools/run/'+id);await frame.locator('#value').waitFor();assert.equal(await frame.locator('#value').inputValue(),'keep this');assert.equal(await frame.locator('body').evaluate(async()=>new TextDecoder().decode(await BookStark.files.read('notes/saved.txt'))),'saved file');
  await page.goto(origin+'/market');await manage('#marketSettings');await page.locator('dialog input[name="url"]').waitFor();assert.equal(await page.locator('dialog input[name="url"]').inputValue(),origin+'/market');await page.getByRole('button',{name:'测试连接',exact:true}).click();await page.getByText('✓ 连接成功 · 我的工具市场',{exact:true}).waitFor();await page.screenshot({path:out+'/04-client-market-settings.png',fullPage:true});await page.getByRole('button',{name:'保存设置',exact:true}).click();
  for(const [width,lang,theme]of [[1440,'zh','light'],[390,'zh','light'],[320,'zh','light'],[320,'en','glass'],[768,'en','light'],[1024,'zh','hud-light'],[1440,'en','hud']]){
   await context.addCookies([{name:'lang',value:lang,url:origin}]);await page.evaluate(theme=>localStorage.setItem('bookstark-theme',theme),theme);await cardMenu(page,width,lang);await page.goto(origin+'/market');await page.locator('.market-card').first().waitFor();
   await toolbarLayout();await footerAtBottom();
   assert.equal(await page.evaluate(()=>[...document.querySelectorAll('.market-card-footer')].every(f=>{const s=f.querySelector('.market-install-state')?.getBoundingClientRect(),a=f.querySelector('.market-actions')?.getBoundingClientRect();return !!s&&!!a&&Math.abs((s.top+s.bottom)/2-(a.top+a.bottom)/2)<8&&a.right<=f.getBoundingClientRect().right+2;})),true,'card footer status and actions remain on a single row');
   assert.equal(await page.locator('#marketIntro,#marketHeading,#marketMore,#marketActionsMenu,#marketActionsSheet').count(),0,'old toolbar menus and sheets are deleted');
   if(width<=1024){
    assert.equal(await page.locator('#marketFilterToggle:visible').count(),1);
    assert.equal(await page.locator('#marketActions>.market-actions-toggle:visible').count(),1);
    await page.locator('#marketFilterToggle').click();await page.locator('#marketFilterPanel').waitFor({state:'visible'});
    assert.equal(await page.evaluate(()=>{const r=document.getElementById('marketFilterPanel').getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;}),true,'filter panel stays inside viewport');
    await page.locator('#marketFilterPanel [data-market-state="installed"]').click();
    assert.equal(await page.locator('#marketFilterToggle.has-active-filter').count(),1);
    await page.locator('#marketFilterPanel [data-market-filter-reset]').click();
    assert.equal(await page.locator('#marketFilterToggle.has-active-filter').count(),0);
    await page.locator('#marketFilterToggle').click();
   }else{
    assert.equal(await page.locator('.market-action-items>.row-action:visible').count(),2);
    for(const id of ['marketSettings','marketPublish']){assert.equal((await page.locator('#'+id).innerText()).trim(),'','desktop management actions are icons only');assert.ok(await page.locator('#'+id).getAttribute('aria-label'));assert.equal(await page.locator('#'+id).evaluate(el=>{const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}),true,'direct action receives pointer input');}
   }
   assert.equal(await page.evaluate(()=>document.querySelector('.market-results').getBoundingClientRect().top>=document.querySelector('.market-layout').getBoundingClientRect().bottom),true,'counts and pagination sit below results');
   await page.evaluate(()=>scrollTo(0,0));await page.screenshot({path:out+`/single-row-${width}-${lang}-${theme}.png`,animations:'disabled'});
   if(width<=1024){
    await page.locator('#marketActions>.market-actions-toggle').click();await page.locator('#marketSettings').waitFor({state:'visible'});
    await page.locator('#marketSettings').click();await page.locator('dialog input[name=url]').waitFor();await page.getByRole('button',{name:lang==='zh'?'取消':'Cancel',exact:true}).click();
    await page.locator('#marketActions>.market-actions-toggle').click();await page.locator('#marketPublish').waitFor({state:'visible'});
    await page.locator('#marketPublish').click();await page.locator('#toolPublishSelection').waitFor();assert.equal(await page.locator('dialog[open]').count(),0,'publishing remains a standalone page');await page.locator('[data-return-market]').first().click();await page.locator('.market-card').first().waitFor();await toolbarLayout();await footerAtBottom();
   }else{
    await page.locator('#marketSettings').focus();await page.keyboard.press('Enter');await page.locator('dialog input[name=url]').waitFor();await page.getByRole('button',{name:lang==='zh'?'取消':'Cancel',exact:true}).click();await until(async()=>await page.locator('#marketSettings').evaluate(el=>el===document.activeElement));
    await page.locator('#marketPublish').focus();await page.keyboard.press('Enter');await page.locator('#toolPublishSelection').waitFor();assert.equal(await page.locator('dialog[open]').count(),0,'publishing remains a standalone page');await page.locator('[data-return-market]').first().click();await page.locator('.market-card').first().waitFor();await toolbarLayout();await footerAtBottom();
   }
  }
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1000});await page.evaluate(()=>localStorage.setItem('bookstark-theme','light'));
  await page.goto(origin+'/blogs/market-browser-1/edit');await page.locator('#editorBackBtn').waitFor();assert.equal(await page.locator('#publish-tool-btn,#unpublish-tool-btn').count(),0,'editor must have no tool publishing controls');
  await page.goto(origin+'/notes?tab=articles');const article=page.locator('.article-card[data-id="'+id+'"]');await article.locator('.article-tool-publish').waitFor();
  assert.equal((await article.locator('.article-tool-badge').textContent()).trim(),'工具');assert.equal(await article.locator('.article-tool-badge').evaluate(el=>el.previousElementSibling.classList.contains('editor-type-chip')),true,'tool tag belongs beside HTML');assert.equal(await page.locator('.article-tool-badge').count(),1,'unpublished articles have no tool tag');
  await article.locator('button').filter({has:page.locator('.fa-gear')}).click();await page.locator('#articleDescInput').fill('工具文章，支持离线使用。');await page.locator('#articleSettingSaveBtn').click();await page.locator('#articleSettingOverlay.active').waitFor({state:'hidden'});assert.equal((await article.locator('.article-tool-badge').textContent()).trim(),'工具','saving article settings must preserve tool status');
  await page.reload();await article.locator('.article-tool-badge').waitFor();await page.evaluate(()=>window.scrollTo(0,0));
  assert.equal(await article.locator('.article-tool-publish').evaluate(el=>el.previousElementSibling.querySelector('i').classList.contains('fa-gear')),true,'tool publication must sit next to article settings');
  for(const card of await page.locator('.article-card').all())if(!await card.locator('.editor-type-chip').filter({hasText:'HTML'}).count())assert.equal(await card.locator('.article-tool-publish').count(),0,'non-HTML articles must not offer tool publication');
  await article.locator('.article-tool-publish').focus();await until(async()=>await article.locator('.article-actions').evaluate(el=>getComputedStyle(el).opacity)==='1');await article.hover();await page.screenshot({path:out+'/publish-01-article-list-entry.png',fullPage:true,animations:'disabled'});
  await page.setViewportSize({width:390,height:844});await article.locator('.article-tool-publish').scrollIntoViewIfNeeded();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.screenshot({path:out+'/publish-07-mobile-article-entry.png',fullPage:true,animations:'disabled'});
  await context.addCookies([{name:'lang',value:'en',url:origin}]);await page.setViewportSize({width:320,height:844});await page.reload();await article.locator('.article-tool-publish').waitFor();assert.equal((await article.locator('.article-tool-badge').textContent()).trim(),'Tool');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'narrow English article list must fit the viewport');await page.screenshot({path:out+'/publish-08-mobile-english.png',fullPage:true,animations:'disabled'});
  await context.addCookies([{name:'lang',value:'zh',url:origin}]);await page.setViewportSize({width:1440,height:1000});await page.reload();await article.locator('.article-tool-publish').click();await page.waitForURL(url=>url.pathname==='/market/publish/'+id);await page.locator('#toolPublishForm input[name="version"]').waitFor();assert.equal(await page.locator('input[name="version"]').inputValue(),'1.0.1');assert.equal(await page.locator('#bs-confirm-ok').count(),0,'old one-step publication dialog removed');
  assert.equal(await page.locator('select[name="access"]').inputValue(),'members','updating must retain restricted access');assert.equal(await page.locator('input[name=icon]').inputValue(),'github');assert.equal(await page.locator('input[name=icon_style]').inputValue(),'brands');assert.equal(await page.locator('input[name=icon_color]').inputValue(),'#4f46e5');assert.equal(await page.locator('input[name="members"]').inputValue(),'admin','updating must retain the allowed accounts');
  await page.screenshot({path:out+'/publish-06-release-history.png',fullPage:true});
  // Installing from a different market must request that market's account,
  // without replacing the already authenticated local workspace identity.
  const remote=process.env.BOOKSTARK_MARKET_REMOTE_URL;
  await page.goto(origin+'/market');await manage('#marketSettings');await page.locator('dialog input[name="url"]').fill(remote+'/market');await page.getByRole('button',{name:'测试连接',exact:true}).click();await page.getByText('✓ 连接成功 · 远端工具市场',{exact:true}).waitFor();assert.equal((await api('/api/tool-market/client')).url,origin+'/market','connection testing must not save settings');await page.getByRole('button',{name:'取消',exact:true}).click();
  let releaseRemote;const remoteGate=new Promise(resolve=>releaseRemote=resolve);await page.route(origin+'/api/tool-sources',async route=>{await remoteGate;await route.continue();});
  await manage('#marketSettings');assert.equal(await page.locator('dialog input[name="url"]').inputValue(),origin+'/market');await page.locator('dialog input[name="url"]').fill(remote+'/market');await page.getByRole('button',{name:'保存设置',exact:true}).click();
  await page.locator('#marketItems[aria-busy=true] .market-card-placeholder').first().waitFor();await page.screenshot({path:out+'/tools-loading-source-switch.png',fullPage:true,animations:'disabled'});releaseRemote();await page.locator('.market-card').filter({hasText:'远端工具'}).waitFor();await page.unroute(origin+'/api/tool-sources');
  await page.locator('.market-card').filter({hasText:'远端工具'}).waitFor();
  const remoteTools=(await api('/api/tool-sources','POST',{server:remote+'/market'})).tools,remoteID=remoteTools[0].id;
  await act('details',remoteID).click();await act('install',remoteID).click();await page.getByRole('heading',{name:'登录工具市场',exact:true}).waitFor();
  await page.screenshot({path:out+'/06-independent-market-login.png',fullPage:true});
  await page.locator('dialog input[name="account"]').fill('remote-user');await page.locator('dialog input[name="password"]').fill('remote-password');await page.getByRole('button',{name:'登录并继续安装',exact:true}).click();
  await page.getByRole('button',{name:/^确认安装/}).click();await until(async()=>(await api('/api/tool-installs')).tools.some(x=>x.id===remoteID));await page.locator('dialog[open]').waitFor({state:'hidden'});
  assert.equal((await api('/api/profile')).data.account,'admin');
  const runtime=await api('/api/tool-installs/'+remoteID+'?part=runtime');assert.match(runtime.content,/Remote tool installed/);
  await page.goto(origin+'/tools/run/'+remoteID);await page.frameLocator('#marketFrameHost iframe').getByRole('heading',{name:'Remote tool installed'}).waitFor();await until(async()=>await page.frameLocator('#marketFrameHost iframe').locator('body').evaluate(()=>window.remoteReferenceDownloaded===true));
  await page.goto(origin+'/market');await manage('#marketSettings');await page.locator('dialog [data-account]').filter({hasText:'remote-user'}).waitFor();await page.getByRole('button',{name:'退出市场',exact:true}).click();await page.locator('dialog [data-account]').filter({hasText:'尚未登录'}).waitFor();
  await page.getByRole('button',{name:'登录市场',exact:true}).click();await page.locator('dialog input[name="account"]').fill('remote-user');await page.locator('dialog input[name="password"]').fill('remote-password');await page.locator('dialog').last().locator('button[type=submit]').click();await page.locator('dialog [data-account]').filter({hasText:'remote-user'}).waitFor();await page.getByRole('button',{name:'取消',exact:true}).click();assert.equal((await api('/api/profile')).data.account,'admin');
  // An installed tool keeps its original market even after changing the default.
  // Reauthentication must target that original market without changing the default.
  await api('/api/tool-market/client/login','DELETE',{server:remote+'/market'});
  await api('/api/tool-market/client','PUT',{url:origin+'/market',check_updates:true,auto_update:false});
  await page.goto(origin+'/market?status=installed');
  assert.equal(await page.locator(`.market-card[data-tool-id="${id}"] .market-source-badge.is-local`).getAttribute('data-tool-server'),new URL(origin).host,'local installed card shows local server host');
  assert.equal(await page.locator(`.market-card[data-tool-id="${remoteID}"] .market-source-badge.is-remote`).getAttribute('data-tool-server'),new URL(remote).host,'remote installed card shows remote server host');
  await act('details',remoteID).click();
  assert.ok((await page.locator('#marketDetail').textContent()).includes(new URL(remote).origin),'detail panel shows remote source server');
  await act('update',remoteID).click();
  await page.getByRole('heading',{name:'登录工具市场',exact:true}).waitFor();
  assert.equal(await page.locator('dialog .market-info').textContent(),remote,'login must target the installed tool source');
  await page.locator('dialog input[name="account"]').fill('remote-user');await page.locator('dialog input[name="password"]').fill('remote-password');await page.getByRole('button',{name:'登录并继续安装',exact:true}).click();
  await page.getByText('已经是最新版本',{exact:true}).waitFor();
  assert.equal((await api('/api/tool-market/client')).url,origin+'/market','logging into an old tool source must not change the default market');
  const guardCSRF=(await(await context.request.get(origin+'/api/csrf-token')).json()).csrf_token;
  const blockedDelete=await context.request.delete(origin+'/api/blogs/'+id,{headers:{'X-CSRF-Token':guardCSRF}});assert.equal(blockedDelete.status(),409);assert.match((await blockedDelete.json()).message,/先.*下架|先.*撤回/);
  await page.goto(origin+'/market/publish/'+id);await page.getByRole('button',{name:'下架 / 撤回工具',exact:true}).click();await page.locator('#bs-confirm-ok').click();await page.getByText('已下架并撤回待审核版本，现在可以删除来源文章。',{exact:true}).waitFor();
  await page.goto(origin+'/notes?tab=articles');await article.locator('.article-tool-publish').waitFor();assert.equal(await article.locator('.article-tool-badge').count(),0,'withdrawn tools have no article status tag');
  await api('/api/blogs/'+id,'DELETE');
  await page.goto(origin+'/tools/run/'+id);await frame.locator('#value').waitFor();assert.equal(await frame.locator('#value').inputValue(),'keep this');
  await frame.locator('body').evaluate(async()=>{await BookStark.secrets.set('clear_secret','secret-val');});
  await openRuntimeMenu();await page.locator('#toolRuntimeClearData').click();await page.locator('#bs-confirm-cancel').click();
  assert.equal(await frame.locator('#value').inputValue(),'keep this','cancel keeps tool data');
  await openRuntimeMenu();await page.locator('#toolRuntimeClearData').click();await Promise.all([page.waitForNavigation(),page.locator('#bs-confirm-ok').click()]);
  await frame.locator('#value').waitFor();assert.equal(await frame.locator('#value').inputValue(),'','clear data wipes state values');
  assert.equal(await frame.locator('body').evaluate(async()=>await BookStark.files.exists('notes/saved.txt')),false,'clear data wipes WebDAV files');
  assert.equal(await frame.locator('body').evaluate(async()=>await BookStark.secrets.get('clear_secret')),null,'clear data wipes encrypted secrets');
  const clearedStorage=await api('/api/tool-installs/'+id+'/storage');assert.equal(clearedStorage.values_bytes,0);assert.equal(clearedStorage.data_file_count,0);assert.ok(clearedStorage.asset_file_count>=1);
  assert.deepEqual(errors,[]);console.log('PASS: flat Plaza Tools tab, role-gated settings, category/status/search/sort, pagination, list/grid, settings cancel and marketplace sign-in, source isolation, publication, installation and preserved data, bilingual responsive themes.');
 }catch(error){await page.screenshot({path:out+'/failure.png',fullPage:true});throw error;}finally{await browser.close();}
})().catch(error=>{console.error(error);process.exit(1)});
