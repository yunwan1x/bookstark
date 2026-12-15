'use strict';

// Acceptance test for a freshly built BookStark app with a disposable SQLite DB.
// Launch the supplied prebuilt binary yourself; this script cannot use non-loopback URLs.
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:sleep}=require('node:timers/promises');
const {faultProxy}=require('./pwa_network_fault_proxy.cjs');
const pw=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const upstream=process.env.BOOKSTARK_TEST_UPSTREAM || process.env.BOOKSTARK_TEST_ORIGIN;
const account=process.env.BOOKSTARK_TEST_ACCOUNT;
const password=process.env.BOOKSTARK_TEST_PASSWORD;
if(!upstream||!account||!password) throw new Error('Configure isolated BOOKSTARK_TEST_* credentials and server');

const HTTP='/api/offline/v1/notes';
const tests=[], pageErrors=[];
const shots=process.env.BOOKSTARK_PWA_SHOTS;
const tag='offline-qa-'+randomUUID().slice(0,8);
const run=async(name,f)=>{await f();tests.push(name);console.log('PASS',name);};
async function until(fn, label, limit=20000) {
 const end=performance.now()+limit;
 let error;
 do {try{const r=await fn();if(r)return r;}catch(e){error=e;}await sleep(160);}
 while(performance.now()<end);
 throw new Error('Timed out: '+label,{cause:error});
}
const apiJSON=async(r,op)=>{const s=await r.text();assert(r.ok(),op+' HTTP '+r.status()+': '+s.slice(0,250));const b=JSON.parse(s);assert.equal(b.code,0,s.slice(0,250));return b.data;};

(async()=>{
 const u=new URL(upstream);assert.equal(u.hostname,'127.0.0.1');
 const net=await faultProxy(upstream);
 const profile=await fs.mkdtemp(path.join(os.tmpdir(),'bookstark-offline-fixture-'));
 let ctx, page, other, member;
 const findText=(rows,t)=>rows.filter(e=>e.blog_content.includes(t));
 const pull=async()=>{
   let cursor=0, result=[], count=0;
   while(count++<20){const r=await apiJSON(await other.get(upstream+HTTP+'/pull?member_id='+member+'&after='+cursor+'&limit=30'),'pull');result.push(...r.notes);if(!r.has_more)return result;assert(r.cursor>cursor);cursor=r.cursor;}
   assert.fail('Unbounded pull pagination');
 };
 const csrf=async(context,origin)=>{
   const r=await context.get(origin+'/api/csrf-token');assert.equal(r.status(),200);return (await r.json()).csrf_token;
 };
 const login=async (context,origin)=>apiJSON(await context.post(origin+'/api/login',{data:{account,password}}),'login');
 const advance=async (id,body)=>{
   const row=(await pull()).find(x=>x.blog_id===id);assert(row);
   return apiJSON(await other.post(upstream+HTTP+'/push',{data:{member_id:member,op_id:randomUUID(),kind:'update',blog_id:id,base_version:row.version,blog_content:body},headers:{'X-CSRF-Token':await csrf(other,upstream),'X-BookStark-Offline-Policy':'reject'}}),'second device');
 };
 const boot=async()=>{
   ctx=await pw.chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,serviceWorkers:'allow',viewport:{width:412,height:915},locale:'zh-CN',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-zygote','--single-process']});
   await ctx.route(url=>url.protocol.startsWith('http')&&url.hostname!=='127.0.0.1',r=>r.abort());
   page=ctx.pages()[0]||await ctx.newPage();
   page.on('pageerror',e=>pageErrors.push(e.message));
 };
 const gotoApp=async(p='/static/workspace.html')=>page.goto(net.origin+p,{waitUntil:'domcontentloaded'});
 const state=()=>page.locator('#bs-status').getAttribute('data-state');
 const waitDurable=(text)=>until(()=>page.evaluate(async t=>{const v=await window.BookStarkLocal?.read();return !!v?.notes?.some(n=>n.blog_content===t&&n.pending);},text),'committed local content and pending row');
 const ready=async()=>page.locator('body[data-local-state=ready]').waitFor({timeout:20000});
 const newNote=async(text)=>{
   await page.locator('#bs-new').click();await page.locator('#bs-content').fill(text);await page.locator('#bs-save').click();
 };
 const replay=async()=>page.evaluate(()=>{window.BookStarkLocal?.sync?.().catch(()=>{}); return true;});
 const loggedIn=async()=>apiJSON(await other.get(upstream+'/api/offline/v1/session'),'session');
 try{
   other=await pw.request.newContext();
   await login(other,upstream);
   member=(await loggedIn()).member_id;assert(Number.isInteger(member));
   const seedBase=tag+' SEED\n原始甲\n保持中间行\n原始乙';
   const seed=await apiJSON(await other.post(upstream+'/api/blogs',{data:{blog_title:tag+' seed',blog_type:'note',editor_type:'markdown',blog_content:seedBase,visibility:0},headers:{'X-CSRF-Token':await csrf(other,upstream)}}),'seed note');
   assert(seed.blog_id||seed.id);
   await boot();
   await run('automatic preparation, no prepare action',async()=>{
     await login(ctx.request,net.origin);
     net.set('slow'); await gotoApp('/notes');
     await page.evaluate(()=>navigator.serviceWorker.ready);
     await until(()=>net.events.some(x=>x.path.includes('/notes/pull')&&x.forwarded&&x.status===200),'first authenticated pull',30000);
     net.set('online'); await gotoApp(); await ready();
     await page.locator('#bs-notes button[data-id]').first().waitFor();
   });
   const pending=tag+' original after full browser shutdown';
   await run('severed network, cold offline reopen twice, save survives, automatic reconnect',async()=>{
     await until(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),'controlled page');
     net.set('no-network');
     await ctx.close();ctx=null;
     await boot();await gotoApp();await ready();
     await newNote(pending);
     await waitDurable(pending);
     await ctx.close();ctx=null;
     await boot();await gotoApp();await ready();
     await page.locator('#bs-notes button[data-id]').filter({hasText:pending}).waitFor();
     await waitDurable(pending);
     await page.locator('#bs-search').fill('original after');
     await until(async()=>await page.locator('#bs-notes button[data-id]').count()===1,'offline search shows only matching saved note');
     if(shots) await page.screenshot({path:path.join(shots,'01-offline-cold-resume.png')});
     assert.equal(findText(await pull(),pending).length,0);
     net.set('online');
     // Browser dispatches an actual online notification on reconnect. Here the
     // proxy controls all transport, so separately supply that lifecycle event.
     await ctx.setOffline(true);await ctx.setOffline(false);
     await until(async()=>findText(await pull(),pending).length===1,'automatic replay on reconnect',30000);
   });
   await run('transient 429/503 and response-body loss, no duplicate creation',async()=>{
     const content=tag+' dropped real acknowledgement';
     net.set('busy',2);await newNote(content);await replay();
     await until(()=>net.events.some(x=>x.action==='busy'&&!x.forwarded),'429 attached to real client');
     net.set('gateway',1);await replay();
     await until(()=>net.events.some(x=>x.action==='gateway'&&!x.forwarded),'503 attached to real client');
     net.set('drop-ack',1);await replay();
     const dropped=await until(()=>net.events.find(x=>x.action==='drop-ack'),'real backend commit before response loss');
     assert(dropped.ack?.op_id);
     assert.equal(findText(await pull(),content).length,1);
     net.set('online');await replay();
     await until(async()=>(await state())==='synced','confirmed sync following ack loss',30000);
     assert.equal(findText(await pull(),content).length,1);
   });
   await run('captive portal, jitter and recovery',async()=>{
     const content=tag+' captive and jitter';
     net.set('captive');await newNote(content);await replay();
     await until(()=>net.events.some(x=>x.action==='captive'),'captive return');
     assert.equal(findText(await pull(),content).length,0);
     assert.notEqual(await state(),'synced');
     net.set('jitter');await replay();
     await until(async()=>findText(await pull(),content).length===1,'jitter replay');
     net.set('online');
   });
   await run('silent network stalls navigation, local shell opens on bounded fallback',async()=>{
     net.set('stall-navigation');
     const t=performance.now();
     await gotoApp('/notes'); await ready();
     await page.locator('#notesTimeline').waitFor({state:'attached'});
     assert.equal(await page.locator('#bs-content').count(),0);
     assert(performance.now()-t<4500,'network stall blocked local entry');
     assert(net.events.some(e=>e.action==='stall-navigation'));
     net.set('online');
     await gotoApp(); await ready(); // remaining cases exercise the explicit recovery view
   });
   await run('truncated JSON acknowledgement retains pending and retries without a duplicate',async()=>{
     const content=tag+' partial JSON acknowledgement';
     net.set('half-ack');await newNote(content);await replay();
     await until(()=>net.events.find(x=>x.action==='half-ack'&&x.ack),'response body cut after real write');
     assert.equal(findText(await pull(),content).length,1);
     net.set('online');await replay();
     await until(async()=>(await state())==='synced','retry acknowledged');
     assert.equal(findText(await pull(),content).length,1);
   });
   await run('second device overlapping edit, sync private copy without overwriting',async()=>{
     const local=tag+' local overlap', remote=tag+' remote overlap';
     const r=(await pull()).find(n=>n.blog_content.includes(pending));assert(r);
     await page.locator('#bs-notes button[data-id]').filter({hasText:pending}).click();
     await page.locator('#bs-content').waitFor();
     net.set('drop-request');await page.locator('#bs-content').fill(local);await page.locator('#bs-save').click();
     await waitDurable(local);
     await advance(r.blog_id,remote);
     net.set('online');await replay();
     await until(async()=>findText(await pull(),local).length===1,'private conflict copy',30000);
     const rows=await pull();assert.equal(rows.find(n=>n.blog_id===r.blog_id).blog_content,remote);
     assert.notEqual(findText(rows,local)[0].blog_id,r.blog_id);
     await page.locator('#bs-search').fill('');
     await page.locator('#bs-notes button[data-id]').filter({hasText:local}).click();
     const choice=page.locator('#bs-conflict button[data-choice=copy]');
     await choice.waitFor();
     if(shots) { await choice.scrollIntoViewIfNeeded(); await page.screenshot({path:path.join(shots,'02-conflict-choices.png'),fullPage:true}); }
     await choice.click();
     await until(async()=>{
       const rows=await pull();
       return rows.find(n=>n.blog_id===r.blog_id)?.blog_content===local &&
              rows.some(n=>n.blog_id!==r.blog_id&&n.blog_content===remote);
     },'explicit replacement only after durable private backup',30000);
   });
   await run('second device non-overlapping Markdown edits auto-merge into original',async()=>{
     const before=(await pull()).find(n=>n.blog_content===seedBase);assert(before);
     const local=seedBase.replace('原始甲','本机改甲');
     const remote=seedBase.replace('原始乙','另一台改乙');
     const merged=local.replace('原始乙','另一台改乙');
     await page.locator('#bs-notes button[data-id]').filter({hasText:tag+' SEED'}).click();
     await until(async()=>await page.locator('#bs-content').inputValue()===seedBase,'initial markdown editor');
     net.set('drop-request');await page.locator('#bs-content').fill(local);await page.locator('#bs-save').click();
     await waitDurable(local); await advance(before.blog_id,remote);
     net.set('online');await replay();
     await until(async()=>(await pull()).some(n=>n.blog_id===before.blog_id&&n.blog_content===merged),'automatic three-way merge',30000);
     assert.equal((await pull()).filter(n=>n.blog_content===local).length,0);
   });
   await run('expired real session keeps local access, sign in again sends queued note',async()=>{
     const content=tag+' session expired';
     await ctx.clearCookies({name:'token'});
     await replay();
     await until(async()=>await state()==='auth','real expired auth UI');
     await ready(); await newNote(content); await waitDurable(content);
     assert.equal(findText(await pull(),content).length,0);
     await login(ctx.request,net.origin);
     await gotoApp('/notes'); await page.locator('#composeText').waitFor({state:'attached'});
     await until(async()=>findText(await pull(),content).length===1,'new authenticated session auto-sync',30000);
   });
   await run('ordinary quick-note editor uses durable local path without falsely publishing',async()=>{
     await page.setViewportSize({width:1280,height:920});
     await gotoApp('/notes');
     const text=tag+' wrote in primary quick editor';
     await page.locator('#composeText [contenteditable="true"]').first().fill(text);
     net.set('drop-request');
     await page.locator('#composeCard .compose-submit').click();
     await waitDurable(text);
     assert.equal(findText(await pull(),text).length,0);
     await gotoApp();await ready();
     await page.locator('#bs-notes button[data-id]').filter({hasText:text}).waitFor();
     net.set('online');await replay();
     await until(async()=>findText(await pull(),text).length===1,'quick editor auto-sync');
   });
   assert.deepEqual(pageErrors,[]);
   console.log(JSON.stringify({tests, faults:[...new Set(net.events.map(e=>e.action))], pageErrors},null,2));
 }catch(error) {
   let local;
   try { local=await page?.evaluate(async () => {
     const x=await window.BookStarkLocal?.read();
     return {state:document.body.dataset.localState,status:document.querySelector('#bs-status')?.textContent,online:navigator.onLine,pending:x?.pending,n:x?.notes?.length};
   }); } catch (_) {}
   console.error(JSON.stringify({local,tail:net.events.slice(-20).map(({ack,...e})=>e),pageErrors}));
   throw error;
 }finally{
   if(ctx)await ctx.close().catch(()=>{});
   if(other)await other.dispose();
   await net.close();
   await fs.rm(profile,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
