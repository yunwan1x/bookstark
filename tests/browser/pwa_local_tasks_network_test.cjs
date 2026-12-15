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
const runTag='tasks-fixture-'+randomUUID().slice(0,8);
assert(upstream&&password);
assert.equal(new URL(upstream).hostname,'127.0.0.1');

async function wait(get,what,ms=20000){
 let err;const deadline=performance.now()+ms;
 do {try{let r=await get();if(r)return r;}catch(e){err=e;}
 await sleep(140);}while(performance.now()<deadline);
 throw Error('timeout: '+what,{cause:err});
}
async function body(r){
 const t=await r.text();
 assert(r.ok(),'HTTP '+r.status()+': '+t.slice(0,160));
 const b=JSON.parse(t);assert.equal(b.code,0,t.slice(0,160));return b.data;
}
(async()=>{
 const proxy=await faultProxy(upstream);
 const userData=await fs.mkdtemp(path.join(os.tmpdir(),'bookstark-task-offline-'));
 const api=await pw.request.newContext();
 const login=(q,origin)=>q.post(origin+'/api/login',{data:{account:'admin',password}}).then(body);
 const errors=[];
 let ctx,page;
 async function boot(){
   ctx=await pw.chromium.launchPersistentContext(userData,{executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,serviceWorkers:'allow',viewport:{width:414,height:916},locale:'zh-CN',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-zygote','--single-process']});
   await ctx.route(url=>url.protocol.startsWith('http')&&url.hostname!=='127.0.0.1',r=>r.abort());
   page=ctx.pages()[0]||await ctx.newPage();
   page.on('pageerror',e=>errors.push(e.message));
 }
 try{
   await login(api,upstream);
   const {member_id}=await body(await api.get(upstream+'/api/offline/v1/session'));
   const csrf=async()=>{const r=await api.get(upstream+'/api/csrf-token');assert(r.ok());return (await r.json()).csrf_token;};
   const tasks=()=>api.get(upstream+'/api/offline/v1/tasks/pull?member_id='+member_id+'&after=0').then(body).then(x=>x.tasks);
   const push=async item=>body(await api.post(upstream+'/api/offline/v1/tasks/push',{data:{op_id:randomUUID(),member_id,...item},headers:{'X-CSRF-Token':await csrf(),'X-BookStark-Offline-Policy':'reject'}}));
   const before=runTag+' previously existing';
   const original=await push({kind:'create',content:before,due_date:'2030-12-20',done:false});
   await boot();await login(ctx.request,proxy.origin);
   await page.goto(proxy.origin+'/home',{waitUntil:'domcontentloaded'});
   await wait(()=>proxy.events.some(e=>e.forwarded&&e.status===200&&e.path.includes('/tasks/pull')),'default task prep without opening task panel',30000);
   await wait(()=>page.evaluate(()=>!!navigator.serviceWorker.controller),'worker activation');
   await ctx.close();ctx=null;
   proxy.set('no-network');await boot();
   await page.goto(proxy.origin+'/static/workspace.html',{waitUntil:'domcontentloaded'});
   const panel=page.locator('#bs-task-panel');
   await panel.locator('summary').click();
   await panel.getByText(before,{exact:false}).first().waitFor();
   const created=runTag+' created from disconnected device';
   await panel.locator('#bs-task-content').fill(created);
   await panel.locator('#bs-task-date').fill('2031-01-02');
   await panel.locator('#bs-task-add').click();
   await panel.getByText(created,{exact:false}).first().waitFor();
   const old=panel.locator('#bs-task-list [data-key]').filter({hasText:before});
   await old.locator('input[type=checkbox]').click();
   await wait(async()=>await old.locator('input[type=checkbox]').isChecked(),'durable task check');
   await ctx.close();ctx=null;await boot();
   await page.goto(proxy.origin+'/static/workspace.html',{waitUntil:'domcontentloaded'});
   const fresh=page.locator('#bs-task-panel');await fresh.locator('summary').click();
   await fresh.getByText(created,{exact:false}).first().waitFor();
   assert(await fresh.locator('#bs-task-list [data-key]').filter({hasText:before}).locator('input[type=checkbox]').isChecked());
   if(process.env.BOOKSTARK_PWA_SHOTS) await page.screenshot({path:path.join(process.env.BOOKSTARK_PWA_SHOTS,'03-tasks-offline.png'),fullPage:true});
   assert.equal((await tasks()).find(t=>t.task_id===original.task_id).done,false);
   proxy.set('drop-request');
   await page.goto(proxy.origin+'/profile?tab=pwa',{waitUntil:'domcontentloaded'});
   const globalPending=page.locator('#profileOfflineStatusMount [data-offline-field=queueCount]');
   await wait(async()=>Number.parseInt(await globalPending.textContent(),10)===2,'global panel counts real task queue while sync route unavailable');
   const globalState=await page.locator('#profileOfflineStatusMount [data-offline-field=syncState]').textContent();
   assert.notEqual(globalState,'已同步');
   const current=(await tasks()).find(t=>t.task_id===original.task_id);
   const moved=await push({kind:'due_date',task_id:current.task_id,base_version:current.version,due_date:'2031-01-05'});
   assert(moved.version>current.version);
   proxy.set('drop-ack',1);
   await ctx.setOffline(true);await ctx.setOffline(false);
   await wait(()=>proxy.events.find(e=>e.action==='drop-ack'&&e.path.endsWith('/tasks/push')&&e.ack),'write committed before ACK was cut',30000);
   proxy.set('online');
   await wait(async()=>{const rows=await tasks(), t=rows.find(r=>r.task_id===original.task_id);
     return t?.done && t.due_date==='2031-01-05' && rows.filter(x=>x.content===created&&x.due_date==='2031-01-02').length===1;
   },'automatic replay, date preserved, unrelated remote field preserved, no duplicate',35000);
   assert.deepEqual(errors,[]);
   console.log('PASS local task auto preparation, full Chrome restart offline, edit/create, lost ACK, mixed-field merge');
 }finally{
   if(ctx)await ctx.close().catch(()=>{});
   await api.dispose();await proxy.close();
   await fs.rm(userData,{recursive:true,force:true});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
