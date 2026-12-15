'use strict';
// A Chromium navigation equivalent, not evidence of a phone installation or OS long-press behavior.
// Only run under runIsolatedBrowser: the two HTTP endpoints are ephemeral loopback fixtures.
const assert=require('node:assert/strict');
const {createServer,request}=require('node:http');
const {randomUUID}=require('node:crypto');
const {setTimeout:sleep}=require('node:timers/promises');
const path=require('node:path');
const fs=require('node:fs/promises');
const os=require('node:os');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const target=new URL(process.env.BOOKSTARK_TEST_ORIGIN);
const password=process.env.BOOKSTARK_TEST_PASSWORD;
assert(target.protocol==='http:'&&target.hostname==='127.0.0.1'&&target.port&&password);
const baseline=process.env.BOOKSTARK_LAUNCH_BASELINE==='1';
const canary='周末阅读计划 · 测试-'+randomUUID().slice(0,5);
const screens={'/':'home','/home':'home','/notes':'notes','/bookmarks':'bookmarks'};
const starts=['/','/home'];
const shortcuts=['/search','/books','/notes','/bookmarks'];
const held=[];
let network='online';
const proxy=createServer(async(req,res)=>{
  const url=new URL(req.url,target);
  if(url.origin!==target.origin||!req.url.startsWith('/')){res.writeHead(400);res.end();return;}
  if(network==='offline'){req.socket.destroy();return;}
  if(network==='stall'&&req.method==='GET'&&
   (Object.hasOwn(screens,url.pathname)||url.pathname==='/api/home')){
    held.push(url.pathname);await sleep(2600);
  }
  if(res.destroyed)return;
  const out=request(url,{method:req.method,headers:{...req.headers,host:target.host}},up=>{
    if(res.destroyed){up.resume();return;}
    res.writeHead(up.statusCode,up.headers);up.pipe(res);
  });
  out.on('error',()=>{if(!res.destroyed)res.destroy();});
  req.on('aborted',()=>out.destroy());req.pipe(out);
});
async function api(response){
  assert(response.ok(),'test service HTTP '+response.status());
  const doc=await response.json();assert.equal(doc.code,0);return doc.data;
}
async function main(){
  await new Promise((resolve,reject)=>{proxy.once('error',reject);proxy.listen(0,'127.0.0.1',resolve);});
  const origin='http://127.0.0.1:'+proxy.address().port;
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'bookstark-launch-'));
  const errors=[];
  let ctx,page,member,epoch;
  const open=async()=>{
    ctx=await chromium.launchPersistentContext(profile,{headless:true,executablePath:process.env.CHROMIUM_PATH||undefined,
      locale:'zh-CN',viewport:{width:1120,height:810},offline:network==='offline',serviceWorkers:'allow',
      args:['--disable-background-networking','--disable-dev-shm-usage','--disable-sync','--disk-cache-size=2097152']});
    await ctx.route(url=>url.protocol.startsWith('http')&&url.origin!==origin,r=>r.abort());
    page=ctx.pages()[0]||await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
    page.on('dialog',async d=>{errors.push('unexpected '+d.type());await d.dismiss();});
    // Collect transient notices, not only the final screenshot.
    await page.addInitScript(()=>{
      const seen=new Set();window.launchAudit={toasts:0,modal:false};
      const observer=new MutationObserver(()=>{
        document.querySelectorAll('#bs-toast-container > *').forEach(n=>seen.add(n));
        window.launchAudit.toasts=seen.size;
        for(const el of document.querySelectorAll('dialog[open], [role="alertdialog"], .offline-banner, #offlineStatusPanel.active')){
          if(el.getClientRects().length)window.launchAudit.modal=true;
        }
      });
      observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:['open','class','hidden']});
    });
  };
  const shots=async name=>{
    if(process.env.BOOKSTARK_PWA_SHOTS)await page.screenshot({path:path.join(process.env.BOOKSTARK_PWA_SHOTS,name+'.png'),animations:'disabled'});
  };
  async function cacheAudit(verify=true){
    const result=await page.evaluate(async token=>{
      const leaks=[],shells=[];
      for(const name of await caches.keys()){
        const cache=await caches.open(name);
        for(const key of await cache.keys()){
          const url=new URL(key.url);
          if(url.pathname.startsWith('/api/offline/')||url.pathname==='/api/home')leaks.push(url.pathname);
          const res=await cache.match(key);
          if(!res?.headers.get('Content-Type')?.includes('text/html'))continue;
          const text=await res.text();
          if(['/','/home','/notes','/bookmarks','/books','/search'].includes(url.pathname)||
            /private|no-store/i.test(res.headers.get('Cache-Control')||'')||text.includes(token)||
            /data-(?:home-)?member=["'][1-9]/.test(text))leaks.push(url.pathname);
          if(url.pathname.startsWith('/pwa/shell/')){
            if(!/\bpublic\b/.test(res.headers.get('Cache-Control')||'')||
              /cookie|authorization|\*/i.test(res.headers.get('Vary')||''))leaks.push(url.pathname);
            shells.push(res.headers.get('X-BookStark-Shell'));
          }
        }
      }
      return {leaks,shells};
    },canary);
    assert.deepEqual(result.leaks,[],'no private HTML, account canary or protected API in CacheStorage');
    if(verify)for(const name of baseline?['notes','bookmarks']:['notes','bookmarks','home'])assert(result.shells.includes(name+'-v1'),'Missing '+name+'; warmed shells: '+result.shells.join(','));
  }
  async function identity(){
    const data=await page.evaluate(async()=>{
      await window.BookStarkLocal.ready;
      const owner=await window.BookStarkLocal.active(),snapshot=await window.BookStarkLocal.read(true);
      return {owner,member:snapshot?.member_id,manifest:document.querySelector('link[rel=manifest]')?.href};
    });
    assert.equal(data.manifest,origin+'/manifest.json');
    assert.equal(data.member,member);assert.equal(data.owner.member_id,member);
    assert(data.owner.epoch);epoch??=data.owner.epoch;assert.equal(data.owner.epoch,epoch);
  }
  async function quiet(){
    const audit=await page.evaluate(()=>window.launchAudit);
    assert(!audit.modal,'unexpected modal or network banner');
    assert(audit.toasts<=(network==='offline'?1:0),'unexpected notices '+audit.toasts+' on '+network);
    assert.equal(await page.locator('#bs-status,#bs-open-local,#bs-login,#offlineDesc').count(),0,'unexpected alternate UI');
  }
  async function checkHome(local){
    await page.locator('body.home-body[data-home-member="'+member+'"] main.home-page #homeGrid').waitFor();
    if(local){
      await page.locator('body[data-home-shell][data-local-state=ready]').waitFor();
      assert.equal((await page.locator('[data-home-stat=notes]').textContent()).trim(),'—','partial local data is not an account total');
      for(const k of ['tasks','bookmarks']){
        await page.locator('#homeFilters [data-home-filter='+k+']').click();
        await page.locator('#homeGrid #home-list-'+k).waitFor({state:'attached'});
      }
    }
    await page.locator('#homeFilters [data-home-filter=notes]').click();
    const row=page.locator('#homeGrid #home-list-notes .home-row-title').filter({hasText:canary});
    await row.waitFor();assert.equal(await row.count(),1);
    if(local){
      const href=new URL(await row.evaluate(n=>n.closest('a').href));
      assert.equal(href.origin,origin);assert.equal(href.pathname,'/notes');assert.equal(href.searchParams.get('tab'),'notes');
      assert(Number(href.searchParams.get('id'))>0);
    }
  }
  async function visit(route){
    const start=performance.now(),wasHeld=held.length;
    const response=await page.goto(origin+route,{waitUntil:'domcontentloaded'});
    const elapsed=Math.round(performance.now()-start);
    assert(response?.ok(),route+' failed '+response?.status());
    assert.equal(page.url(),origin+route,'normal launcher URL must not change');
    const screen=screens[route],local=network!=='online';
    if(network==='stall')assert(held.slice(wasHeld).includes(route),'test must observe actual navigation stall for '+route);
    if(network==='offline')assert(response.fromServiceWorker());
    if(local&&!screen){
      await page.locator('#offlineDesc').waitFor();
      assert.equal(await page.locator('#bs-status').count(),0);
      assert(!(await page.locator('body').innerText()).includes(canary));
      console.log('BOUNDARY',network,route,'requires a live connection');return;
    }
    if(screen){
      const header=local?'x-bookstark-shell':'x-bookstark-view';
      if(baseline&&screen==='home'&&local) {
        await page.locator('#bs-status').waitFor();
        assert.equal(await page.locator('main.home-page').count(),0);
        console.log('REPRO',network,route,'legacy workspace at same URL instead of home',elapsed+'ms');return;
      }
      if(!baseline||screen!=='home')assert.equal(response.headers()[header],screen+'-v1',route+' '+header);
      if(!local)assert.match(response.headers()['cache-control'],/private.*no-store/);
      if(screen==='home')await checkHome(local);
      if(screen==='notes') {
        await page.locator('#composeCard .compose-submit').waitFor();
        await page.locator('#notesTimeline').getByText(canary,{exact:false}).first().waitFor();
      }
      if(screen==='bookmarks')await page.locator('#bm-add-btn').waitFor();
      await identity();await quiet();
    }else await page.locator(route==='/search'?'#search-page-input':'.book-page-shell').waitFor();
    console.log('PASS',network,route,screen||'normal online shortcut',elapsed+'ms');
  }
  try{
    await open();
    await api(await ctx.request.post(origin+'/api/login',{data:{account:'admin',password}}));
    member=(await api(await ctx.request.get(origin+'/api/offline/v1/session'))).member_id;
    const csrf=(await (await ctx.request.get(origin+'/api/csrf-token')).json()).csrf_token;
    await api(await ctx.request.post(origin+'/api/blogs',{headers:{'X-CSRF-Token':csrf},data:{
      blog_title:canary,blog_type:'note',editor_type:'markdown',blog_content:canary,visibility:0
    }}));
    await visit('/');
    const manifest=await (await ctx.request.get(origin+'/manifest.json')).json();
    assert.deepEqual([manifest.id,manifest.scope,manifest.start_url,manifest.display],['/','/','/','standalone']);
    assert.deepEqual(manifest.shortcuts.map(s=>s.url),baseline?['/static/workspace.html',...shortcuts]:shortcuts);
    assert(manifest.shortcuts.every(s=>s.name&&s.icons?.length));
    const cdp=await ctx.newCDPSession(page),info=await cdp.send('Page.getAppManifest');
    assert.equal(info.url,origin+'/manifest.json');assert.deepEqual(JSON.parse(info.data),manifest);
    await cdp.detach();
    console.log('PASS Chromium manifest link, identity and shortcut contract; navigation equivalent, no OS installation claimed');
    const ready=()=>page.evaluate(async token=>{
      if(!navigator.serviceWorker.controller||!window.BookStarkLocal||!window.BookStarkOfflineItems)return false;
      try {
        const notes=await BookStarkLocal.read(),items=await BookStarkOfflineItems.summary();
        return notes?.prepared&&notes.notes.some(r=>r.blog_content===token)&&items.tasks?.prepared&&items.bookmarks?.prepared;
      }catch{return false;}
    },canary);
    for(const end=performance.now()+30000;!await ready();await sleep(120)){
      assert(performance.now()<end,'automatic same-account preparation did not finish');
    }
    await cacheAudit();
    await visit('/home');await shots('launcher-connected');
    for(const route of shortcuts)await visit(route);
    await cacheAudit();
    network='stall';
    for(const route of [...starts,'/notes','/bookmarks'])await visit(route);
    await ctx.close();ctx=null;
    network='offline';await open();
    for(const route of [...starts,...shortcuts]){
      await visit(route);
      if(route==='/'){
        await shots(baseline?'launcher-before':'launcher-native-offline');
        if(!baseline&&process.env.BOOKSTARK_PWA_SHOTS){
          await page.locator('#bs-toast-container .bs-toast').waitFor({state:'hidden'});
          await quiet();await shots('launcher-native-offline-quiet');
        }
      }
    }
    if(!baseline){
      await visit('/');
      await page.locator('#home-list-notes a').filter({hasText:canary}).click();
      await page.locator('#notesTimeline').getByText(canary,{exact:false}).first().waitFor();
      await identity();assert.equal(new URL(page.url()).pathname,'/notes');
      console.log('PASS offline launcher row opens native note with same account');
    }
    await cacheAudit();network='online';await ctx.setOffline(false);
    await visit('/home');
    await page.locator('#user-menu-trigger').press('ArrowDown');
    await page.locator('#user-menu-dropdown [onclick*="logout"]').click();
    await page.waitForURL(u=>u.pathname==='/shares');
    const guest=await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await page.locator('body.public-feed-body[data-market-workspace=guest]').waitFor();
    if(!baseline)assert.equal(guest.headers()['x-bookstark-view'],'public-feed-v1');
    assert(!(await page.locator('body').innerText()).includes(canary));
    network='offline';await ctx.setOffline(true);
    for(const route of starts){
      await page.goto(origin+route,{waitUntil:'domcontentloaded'});
      if(!baseline)await page.locator('body[data-local-state=locked] #bs-shell-gate').waitFor();
      assert(!(await page.locator('body').textContent()).includes(canary));
      assert.equal(await page.locator('#homeGrid:visible').count(),0);
    }
    if(!baseline){
      // The shell's 9-second startup watchdog must not touch detached controls,
      // flash an old member, or replace the signed-out gate with a local page.
      const late=await page.evaluate(async token=>{
        let reappeared=false;
        const audit=()=>{
          if(document.body.dataset.localState!=='locked'||document.body.hasAttribute('data-home-member')||
            document.querySelector('#homeGrid')||document.body.textContent.includes(token))reappeared=true;
        };
        const observer=new MutationObserver(audit);
        observer.observe(document.body,{subtree:true,childList:true,attributes:true,characterData:true});
        audit();await new Promise(r=>setTimeout(r,9600));audit();observer.disconnect();
        return {reappeared,visible:!!document.querySelector('#bs-shell-gate')?.getClientRects().length};
      },canary);
      assert.deepEqual(late,{reappeared:false,visible:true});
      console.log('PASS signed-out shell remained locked past 9s startup watchdog; no detached UI or late account resurrection');
    }
    await cacheAudit(false);assert.deepEqual(errors,[]);
    console.log('PASS logout → guest online, then locked offline; no private SSR or API in CacheStorage; page errors=0');
  } catch(e) {
    console.error('Launcher fixture state',network,await page?.evaluate(()=>({path:location.pathname,
      body:document.body?.className,local:document.body?.dataset.localState,controlled:!!navigator.serviceWorker.controller})).catch(()=>null),errors);
    throw e;
  } finally {
    await ctx?.close();
    proxy.closeAllConnections();proxy.close();
    await fs.rm(profile,{recursive:true,force:true});
  }
}
main().catch(e=>{console.error(e);process.exitCode=1;});
