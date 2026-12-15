'use strict';

const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:sleep}=require('node:timers/promises');
const {faultProxy}=require('./pwa_network_fault_proxy.cjs');
const pw=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const upstream=process.env.BOOKSTARK_TEST_ORIGIN;
const password=process.env.BOOKSTARK_TEST_PASSWORD;
const tag='bookmark-fixture-'+randomUUID().slice(0,8);
assert(upstream&&password);
assert.equal(new URL(upstream).hostname,'127.0.0.1');
async function wait(get,what,ms=20000){
 let err;const deadline=performance.now()+ms;
 do {try{const r=await get();if(r)return r;}catch(e){err=e;}await sleep(140);}while(performance.now()<deadline);
 throw Error('timeout: '+what,{cause:err});
}
async function body(r){
 const t=await r.text();
 assert(r.ok(),'HTTP '+r.status()+': '+t.slice(0,160));
 const b=JSON.parse(t);assert.equal(b.code,0,t.slice(0,160));return b.data;
}
(async()=>{
 const proxy=await faultProxy(upstream);
 const userData=await fs.mkdtemp(path.join(os.tmpdir(),'bookstark-bookmark-offline-'));
 const api=await pw.request.newContext();
 const login=(q,origin,account='admin',secret=password)=>q.post(origin+'/api/login',{data:{account,password:secret}}).then(body);
 const errors=[];
 let ctx,page;
 async function boot(){
   ctx=await pw.chromium.launchPersistentContext(userData,{executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,serviceWorkers:'allow',viewport:{width:414,height:916},locale:'zh-CN',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-zygote','--single-process']});
   await ctx.route(url=>url.protocol.startsWith('http')&&url.hostname!=='127.0.0.1',r=>r.abort());
   page=ctx.pages()[0]||await ctx.newPage();
   page.on('pageerror',e=>errors.push(e.message));
 }
 const panel=()=>page.locator('#bs-bookmark-panel');
 const open=async()=>{
   await page.goto(proxy.origin+'/static/workspace.html',{waitUntil:'domcontentloaded'});
   await panel().locator('summary').click();
 };
 try{
   await login(api,upstream);
   const {member_id}=await body(await api.get(upstream+'/api/offline/v1/session'));
   const csrf=async()=>{const r=await api.get(upstream+'/api/csrf-token');assert(r.ok());return (await r.json()).csrf_token;};
   const books=()=>api.get(upstream+'/api/offline/v1/bookmarks/pull?member_id='+member_id+'&after=0').then(body).then(x=>x.bookmarks);
   const push=async item=>body(await api.post(upstream+'/api/offline/v1/bookmarks/push',{data:{op_id:randomUUID(),member_id,...item},headers:{'X-CSRF-Token':await csrf(),'X-BookStark-Offline-Policy':'reject'}}));
   const before=tag+' existing';
   const originalURL='https://example.invalid/'+tag;
   await push({kind:'create',url:originalURL,title:before,description:'cloud original',is_pinned:false});
   await boot();await login(ctx.request,proxy.origin);
   await page.goto(proxy.origin+'/home',{waitUntil:'domcontentloaded'});
   await wait(()=>proxy.events.some(e=>e.forwarded&&e.status===200&&e.path.includes('/bookmarks/pull')),'auto prewarm without opening panel',30000);
   await wait(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),'worker active');
   await ctx.close();ctx=null;
   proxy.set('no-network');await boot();await ctx.setOffline(true);
   await open();
   await panel().getByText(before,{exact:true}).waitFor();
   assert.equal(await panel().locator('a[href^="https://example.invalid/"]').count(),0);
   const add=async (url,title,description='')=>{
     await panel().locator('#bs-bookmark-url').fill(url);
     await panel().locator('#bs-bookmark-title').fill(title);
     await panel().locator('#bs-bookmark-description').fill(description);
     await panel().locator('#bs-bookmark-add').click();
     await panel().getByText(title,{exact:true}).waitFor({timeout:10000});
   };
   const distinct=tag+' new bookmark offline';
   const duplicate=tag+' duplicate local draft';
   await add(originalURL+'/new',distinct,'a new private bookmark');
   const unseen=originalURL+'/other-device';
   await add(unseen,duplicate,'keep this proposal as a local draft');
   const existing=panel().locator('#bs-bookmark-list [data-key]').filter({hasText:before});
   await existing.locator('button[aria-pressed]').first().click();
   await wait(async()=>await existing.locator('button[aria-pressed]').first().getAttribute('aria-pressed')==='true','explicit local pin');
   await ctx.close();ctx=null;await boot();await ctx.setOffline(true);
   await open();await panel().getByText(distinct,{exact:true}).waitFor();
   assert(await panel().getByText(duplicate,{exact:true}).isVisible());
   if(process.env.BOOKSTARK_PWA_SHOTS) await page.screenshot({path:path.join(process.env.BOOKSTARK_PWA_SHOTS,'04-bookmarks-offline.png'),fullPage:true});
   assert.equal((await books()).length,1);
   await push({kind:'create',url:unseen,title:'other device entry',description:'other device kept',is_pinned:false});
   proxy.set('drop-ack',1);await ctx.setOffline(false);
   await wait(()=>proxy.events.find(e=>e.action==='drop-ack'&&e.path.endsWith('/bookmarks/push')&&e.ack),'actual backend commit with no received ACK',30000);
   proxy.set('online');
   await wait(async()=>{
     const rows=await books();
     return rows.filter(r=>r.url===originalURL+'/new').length===1 && rows.some(r=>r.url===originalURL&&r.title===before&&r.is_pinned);
   },'automatic recovery, duplicate keeps original and independent pin succeeds',35000);
   assert.equal((await books()).find(r=>r.url===originalURL).description,'cloud original');
   assert.equal((await books()).find(r=>r.url===unseen).title,'other device entry');
   await wait(()=>proxy.events.some(e=>e.status===409&&e.path.endsWith('/bookmarks/push')),'duplicate from another device received no-overwrite conflict');
   assert(await panel().getByText(duplicate,{exact:true}).isVisible());
   console.log('PASS private bookmarks cold restart, no external requests, lost ACK, explicit pin, duplicate blocked');

   const switched=await login(ctx.request,proxy.origin,'bookstark-fixture-b','disposable-offline-b-only');
   const newID=switched.member.member_id;assert(newID!==member_id);
   await page.goto(proxy.origin+'/home',{waitUntil:'domcontentloaded'});
   await wait(()=>page.evaluate(async n=>(await window.BookStarkLocal?.active?.())?.member_id===n, newID),'switch to real second account');
   await page.goto(proxy.origin+'/static/workspace.html',{waitUntil:'domcontentloaded'});
   await panel().locator('summary').click();
   await panel().locator('#bs-bookmark-list').waitFor();
   assert.equal(await panel().getByText(before,{exact:true}).count(),0);
   assert.equal(await panel().getByText(duplicate,{exact:true}).count(),0);
   await login(ctx.request,proxy.origin);
   await page.goto(proxy.origin+'/home',{waitUntil:'domcontentloaded'});
   await wait(()=>page.evaluate(async n=>(await window.BookStarkLocal?.active?.())?.member_id===n, member_id),'restore original account epoch');
   await page.goto(proxy.origin+'/static/workspace.html',{waitUntil:'domcontentloaded'});
   await panel().locator('summary').click();
   await panel().getByText(duplicate,{exact:true}).waitFor();
   assert.deepEqual(errors,[]);
   console.log('PASS isolated browser profile account switch: B cannot see A, A blocked draft preserved');
 }finally{
   if(ctx)await ctx.close().catch(()=>{});
   await api.dispose();await proxy.close();
   await fs.rm(userData,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
