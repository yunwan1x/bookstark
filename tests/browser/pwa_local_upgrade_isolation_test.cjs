// Run with: node tests/browser/pwa_local_upgrade_isolation_test.cjs
// Needs Playwright, Chromium and git history including the last pre-migration client.
// A loopback server simulates the session and transport. No live server, accounts or
// production storage. Both service worker generations and all application code are originals.
'use strict';
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {readFileSync, existsSync} = require('node:fs');
const {createServer} = require('node:http');
const path = require('node:path');
const {chromium} = require('playwright');
const root = process.env.BOOKSTARK_TEST_ROOT || require('./repo-root.cjs');
const old = '49e6dca6e130e894df118ca7a67c6441fa02f1b7';
const previous = name => execFileSync('git',['-C',root,'show',old+':'+name]);
const current = name => readFileSync(path.join(root,name));
const oldWorker = previous('static/sw.js');
const oldQueue = previous('static/js/offline-queue.js');
const oldUtils = previous('static/js/utils.js');
const baseline = process.env.BS_MIGRATION_BASELINE === '1';
const shell = '/static/workspace.html';
const selected = process.env.BS_ISOLATION_CASE || 'all';
assert(['all','upgrade','accounts','storage','prepare'].includes(selected));
const noteA = 'test-draft-A-101', noteB = 'test-draft-B-202', legacy = 'test-pre-upgrade-queue';
const writes = [];
let member = 101, pushesEnabled = false, failedLogouts = 0;
// Cold-page/worker test only. The full browser process restart is covered
// separately in pwa_local_first_network_test.cjs with a persistent profile.
let prep;
function servePageOfNotes(url,json) {
  const after=Number(url.searchParams.get('after'));
  prep.pulls.push(after);
  function note(id,content,version=1) {
    return {blog_id:id,blog_title:content,blog_content:content,version,modify_time:'2026-01-08T00:00:00Z'};
  }
  function page(notes,removed,cursor,has_more) {
    return json({code:0,data:{member_id:member,notes,removed,cursor,has_more}});
  }
  if(after===0) return page([note(51,'first-page'),note(52,'to-remove')],[],71,true);
  if(after===71) {
    if(!prep.resume)return json({code:503},503);
    return page([note(51,'first-revised',2),note(53,'second-page')],[52],88,false);
  }
  if(after===88)return page([],[],88,false);
  return json({code:422},422);
}
const logout = current('templates/base.html').toString().match(/(?:async )?function logout\(e\)[\s\S]*?(?=\nfunction closeHeaderDropdowns)/);
assert(logout,'Use the current template logout handler, not a replica');
if (baseline) {
  assert.deepEqual(current('static/sw.js'),oldWorker,'Baseline only accepts the pre-migration worker');
  assert.deepEqual(current('static/js/offline-queue.js'),oldQueue);
}
const server = createServer(async (req,res)=>{
  const url = new URL(req.url,'http://127.0.0.1'), p = url.pathname;
  function emit(type,data,code=200,publicAsset=false) {
    res.writeHead(code,{'Content-Type':type,'Cache-Control':publicAsset?'public, max-age=60':'private, no-store'});
    res.end(data);
  }
  const js = code => emit('application/javascript; charset=utf-8',code);
  const html = code => emit('text/html; charset=utf-8','<!doctype html><meta charset="utf-8">'+code);
  const json = (obj,code=200) => emit('application/json',JSON.stringify(obj),code);
  if(prep?.offline) { req.socket.destroy(); return; } // SW requests may bypass page interception.
  if(prep?.breakInstall && p==='/static/js/local-workspace.js') {
    prep.denied++;
    return emit('text/plain','Missing critical script',503);
  }
  if(p==='/sw.js') return js(url.search==='?v=old'?oldWorker:current('static/sw.js'));
  if(p==='/old-utils.js')return js(oldUtils);
  if(p==='/old-queue.js')return js(oldQueue);
  if(p==='/old-tab')return html('<body><script src="/old-utils.js"></script><script src="/old-queue.js"></script>');
  if(p==='/account'||p==='/notes') {
    res.setHeader('Set-Cookie','csrf_token=test-csrf; Path=/; SameSite=Strict');
    return html('<body><script src="/static/js/utils.js"></script>'+
      (existsSync(path.join(root,"static/js/offline-markdown-merge.js"))?'<script src="/static/js/offline-markdown-merge.js"></script>':'')+
      '<script src="/static/js/local-first.js" data-member="'+member+'"></script>'+
      '<script src="/static/js/offline-queue.js"></script><script src="/static/js/sw-register.js"></script>'+
      '<script>'+logout[0]+'</script>');
  }
  if(p==='/shares')return html('<body>Test signed-out landing</body>');
  if(p==='/api/logout'){ failedLogouts++; req.socket.destroy(); return; }
  if(p==='/api/csrf-token') {
    res.setHeader('Set-Cookie','csrf_token=test-csrf; Path=/; SameSite=Strict');
    return json({code:0,csrf_token:'test-csrf'});
  }
  if(p==='/api/offline/v1/session') return json({code:0,data:{member_id:member}});
  if(p==='/api/offline/v1/notes/pull') {
    if(Number(url.searchParams.get('member_id'))!==member) return json({code:403,reason:'member_mismatch'},403);
    if(prep)return servePageOfNotes(url,json);
    return json({code:0,data:{member_id:member,notes:[],removed:[],cursor:0,has_more:false}});
  }
  if(p==='/api/blogs'||p==='/api/offline/v1/notes/push') {
    let raw=''; for await(const chunk of req) raw+=chunk;
    const op=JSON.parse(raw);
    writes.push({member,p,content:op.blog_content,id:op.op_id,owner:op.member_id});
    if(p==='/api/blogs') return json({code:0});
    if(!pushesEnabled) return json({code:503},503);
    return json({code:0,data:{member_id:member,op_id:op.op_id,blog_id:member,version:1,replayed:false}});
  }
  if(/^\/static\/[a-zA-Z0-9_./-]+$/.test(p)&&!p.includes('..')) {
    const file=path.join(root,p);
    if(existsSync(file)&&path.extname(file)) {
      const type={'.css':'text/css','.js':'application/javascript','.html':'text/html; charset=utf-8','.png':'image/png'}[path.extname(file)]||'application/octet-stream';
      return emit(type,readFileSync(file),200,true);
    }
  }
  emit('text/plain','Not found',404);
});

// Real IDB reads, including quarantined records moved to a different store.
// Keep the content inside the page; return only boolean evidence.
async function storageContains(page,needle) {
  return page.evaluate(async needle=>{
    for (const value of Object.values(localStorage)) if(value.includes(needle)) return true;
    const dbs = await indexedDB.databases();
    for(const {name} of dbs){
      const d=await new Promise((resolve,reject)=>{
        const r=indexedDB.open(name);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
      });
      try{
        for(const store of d.objectStoreNames) {
          const result=await new Promise((resolve,reject)=>{
            const r=d.transaction(store).objectStore(store).getAll();
            r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
          });
          if(JSON.stringify(result).includes(needle))return true;
        }
      }finally{d.close()}
    }
    return false;
  },needle);
}
async function activate(page,ver){
  await page.evaluate(async ver=>{
    await navigator.serviceWorker.register('/sw.js?v='+ver,{scope:'/',updateViaCache:'none'});
    await navigator.serviceWorker.ready;
  },ver);
  await page.waitForFunction(v=>navigator.serviceWorker.controller?.scriptURL.endsWith('?v='+v),ver);
}
async function putLegacyDraft(page){
  await page.evaluate(async()=>{
    localStorage.setItem('bookstark_draft_201','fixture-old-draft-small');
    localStorage.setItem('bookstark:blog-password:v1:201','fixture-remembered');
    await new Promise((resolve,reject)=>{
      const r=indexedDB.open('bookstark-editor-drafts',1);
      r.onupgradeneeded=()=>r.result.createObjectStore('drafts',{keyPath:'key'});
      r.onerror=()=>reject(r.error);
      r.onsuccess=()=>{
        const d=r.result,tx=d.transaction('drafts','readwrite');
        tx.objectStore('drafts').put({key:'bookstark_draft_blog_202',content:'fixture-old-draft-large'});
        tx.oncomplete=()=>{d.close();resolve()};tx.onabort=()=>reject(tx.error);
      };
    });
  });
}

async function legacyUpgrade(tab,context,origin) {
  await tab.goto(origin+'/old-tab');
  await activate(tab,'old');
  await tab.evaluate(()=>window.BSOfflineQueue.replayQueue());
  await tab.evaluate(async content=>{
    await window.BSOfflineQueue.addToQueue(location.origin+'/api/blogs','POST',
      {'Content-Type':'application/json'},JSON.stringify({blog_type:'note',blog_content:content}));
  },legacy);
  assert(await storageContains(tab,legacy));
  member=202;
  await activate(tab,'new');
  const fresh = await context.newPage();
  await fresh.goto(origin+'/account');
  if(!baseline){
    assert.equal(await fresh.evaluate(()=>BookStarkLocal.ready),202);
    assert.equal(await fresh.evaluate(()=>BSOfflineQueue.getQueueCount()),0,
      'legacy unowned row must not be counted in the new account');
    await transactionFailures(fresh,true);
  }
  // A survived in memory, including its old replay callback; changing a session
  // must not let that old tab replay an unowned row as the freshly signed-in B.
  await tab.evaluate(()=>window.BSOfflineQueue.replayQueue().catch(e=>e.name));
  await fresh.evaluate(()=>window.BSOfflineQueue.replayQueue().catch(e=>e.name));
  const sent=writes.some(x=>x.content===legacy);
  const retained=await storageContains(fresh,legacy);
  console.log('Legacy migration',JSON.stringify({sent,retained}));
  await tab.close();
  if(baseline) { assert(sent);assert(!retained); }
  else { assert(!sent,'unowned row sent during upgrade');assert(retained,'unowned row deleted during upgrade'); }
  return fresh;
}

async function failedLogout(page) {
  await putLegacyDraft(page);
  await page.evaluate(()=>{window.logout({preventDefault(){}})});
  await page.waitForFunction(()=>location.pathname==='/shares'||document.body.dataset.localState==='locked');
  assert(failedLogouts>0,'expected a real failed logout request');
  const small=await storageContains(page,'fixture-old-draft-small'), large=await storageContains(page,'fixture-old-draft-large');
  console.log('Logout after network loss',JSON.stringify({small,large}));
  assert.equal(await page.evaluate(()=>localStorage.getItem('bookstark:blog-password:v1:201')), null,
    'password data must not survive logout alongside drafts');
  if(baseline){assert(!small);assert(!large);}
  else {assert(small,'small unsynced draft erased after logout lost');assert(large,'IDB draft erased');}
}

// Abort a real indexedDB transaction *after* the write request succeeded.
// Quota mode instead rejects a second write synchronously, after a first
// request has already been issued. Neither may leave an orphaned operation.
async function transactionFailures(page, genericQueue=false) {
  const cases=genericQueue?['abort']:['abort','quota'];
  for(const fault of cases){
    const marker='test-uncommitted-'+fault;
    const result=await page.evaluate(async ({marker,fault,genericQueue})=>{
      const writes=[],events=[],proto=IDBObjectStore.prototype;
      const original={add:proto.add,put:proto.put};
      const event=genericQueue?'bs:offline-queue-change':'bs:local-change';
      const onChange=e=>events.push(e.detail?.state||e.detail?.action);
      window.addEventListener(event,onChange);
      let success=false, fired=false, error;
      for(const method of Object.keys(original))proto[method]=function(...args){
        if(!JSON.stringify(args).includes(marker))return original[method].apply(this,args);
        writes.push(this.name);
        if (fault==='quota'&&writes.length===2) {
          fired=true;throw new DOMException('test storage unavailable','QuotaExceededError');
        }
        const r=original[method].apply(this,args);
        if(fault==='abort'&&(genericQueue||writes.length===2)){
          const tx=this.transaction;
          r.addEventListener('success',()=>{fired=true;tx.abort()},{once:true});
        }
        return r;
      };
      try {
        if(genericQueue)await window.BSOfflineQueue.addToQueue('/api/blogs','POST',{},marker);
        else await window.BookStarkLocal.save(marker);
        success=true;
      }catch(e){error=e?.name||'abort'}
      finally{Object.assign(proto,original);window.removeEventListener(event,onChange)}
      return {fired,success,error,writes,events};
    },{marker,fault,genericQueue});
    console.log('IDB '+fault,JSON.stringify(result));
    assert(result.fired,'storage fault did not trigger');
    assert.equal(result.success,baseline && genericQueue,'must wait for commit before claiming success');
    if(!baseline)assert(!result.events.some(k=>k==='pending'||k==='synced'||k==='add'));
    if(!genericQueue)assert.deepEqual(result.writes.slice().sort(),['notes','outbox']);
    assert(!await storageContains(page,marker),'failed write left an orphan');
  }
}

async function accountSwitch(page,context,origin) {
  member=101;
  await page.goto(origin+'/account');
  assert.equal(await page.evaluate(()=>BookStarkLocal.ready),101);
  await page.evaluate(()=>BookStarkLocal.sync());
  await page.goto(origin+shell);
  await page.locator('body[data-local-state="ready"]').waitFor();
  await page.evaluate(()=>BookStarkLocal.sync());
  await transactionFailures(page);
  await page.evaluate(()=>{
    const proto=IDBObjectStore.prototype;
    for(const name of ['add','put']) {
      const original=proto[name];
      proto[name]=function(...args) {
        const request=original.apply(this,args);
        if(this.name==='notes'&&JSON.stringify(args).includes('test-ui-abort')) {
          const tx=this.transaction;
          request.addEventListener('success',()=>tx.abort(),{once:true});
        }
        return request;
      };
    }
  });
  await page.locator('#bs-content').fill('test-ui-abort');
  await page.locator('#bs-save').click();
  await page.locator('#bs-status[data-state="error"]').waitFor();
  assert.equal(await page.inputValue('#bs-content'),'test-ui-abort');
  assert(!await storageContains(page,'test-ui-abort'));
  console.log('Storage failure shown, unsaved input preserved');
  if(selected==='storage')return;
  await context.setOffline(true);
  await page.locator('#bs-content').fill(noteA);
  await page.locator('#bs-save').click();
  await page.locator('#bs-notes button[data-id]').filter({hasText:noteA}).waitFor();
  const row=await page.evaluate(()=>BookStarkLocal.read());
  assert.equal(row.pending,1);
  assert.equal(row.notes[0].blog_content,noteA);
  member=202;
  await context.setOffline(false);
  const second=await context.newPage();
  await second.goto(origin+'/account');
  assert.equal(await second.evaluate(()=>BookStarkLocal.ready),202);
  await second.evaluate(()=>BookStarkLocal.sync());
  assert.equal((await second.evaluate(()=>BookStarkLocal.read())).notes.length,0);
  await page.evaluate(()=>BookStarkLocal.sync().catch(()=>{}));
  await page.locator('#bs-local-lock').waitFor();
  assert.equal(await page.inputValue('#bs-content'),'');
  assert(!(await page.textContent('#bs-notes')).includes(noteA));
  const freshShell=await context.newPage();
  await freshShell.goto(origin+shell);
  await freshShell.locator('body[data-local-state="ready"]').waitFor();
  assert(!(await freshShell.textContent('#bs-notes')).includes(noteA));
  assert(!(await freshShell.inputValue('#bs-content')).includes(noteA));
  await freshShell.close();
  assert.equal(await page.evaluate(()=>BookStarkLocal.read().catch(()=>null)),null);
  await assert.rejects(page.evaluate(()=>BookStarkLocal.save('stale tab after B login')));
  await second.evaluate(text=>BookStarkLocal.save(text),noteB);
  await second.evaluate(()=>BookStarkLocal.sync().catch(()=>{}));
  assert(!writes.some(x=>x.member===202&&x.content===noteA),'A outbox leaked into B');
  assert(writes.some(x=>x.member===202&&x.content===noteB),'failed to exercise B push');
  assert(await storageContains(second,noteA),'A data discarded on switch to B');
  await failedLogout(second);
  assert(await storageContains(second,noteB),'failed logout erased unsynced B data');
  const reopened=await context.newPage();
  await reopened.goto(origin+shell);
  await reopened.locator('#bs-local-lock').waitFor();
  assert.equal(await reopened.inputValue('#bs-content'),'');
  assert(!(await reopened.textContent('#bs-notes')).includes(noteB));
  await reopened.close();
  await second.close();
  member=101;pushesEnabled=true;
  await page.goto(origin+'/account');
  assert.equal(await page.evaluate(()=>BookStarkLocal.ready),101);
  await page.evaluate(()=>BookStarkLocal.sync());
  const recovered=await page.evaluate(()=>BookStarkLocal.read());
  assert.equal(recovered.pending,0);
  assert.equal(recovered.notes.length,1);
  assert.equal(recovered.notes[0].blog_content,noteA);
  assert(writes.some(x=>x.member===101&&x.content===noteA));
  assert(!writes.some(x=>x.member!==x.owner));
  if(selected==='all')assert(await storageContains(page,legacy),'legacy row lost across account/logout cycle');
  console.log('Account isolation and same-account resume OK');
}

async function interruptedPreparation(context,origin) {
  member=303;
  prep={offline:false,breakInstall:false,denied:0,resume:false,pulls:[]};
  const errors=[];
  context.on('page',page=>page.on('pageerror',err=>errors.push(err.message)));
  const oldTab=await context.newPage();
  await oldTab.goto(origin+'/old-tab');
  await activate(oldTab,'old');
  prep.breakInstall=true;
  const result=await oldTab.evaluate(async()=>{
    const reg=await navigator.serviceWorker.register('/sw.js?v=broken',{scope:'/',updateViaCache:'none'});
    const worker=reg.installing;
    if(worker) await new Promise((resolve,reject)=>{
      const timeout=setTimeout(()=>reject(Error('install did not settle')),6000);
      function check() {
        if(['redundant','installed','activating','activated'].includes(worker.state)){
          clearTimeout(timeout);
          resolve();
        }
      }
      worker.addEventListener('statechange',check);
      check();
    });
    return {state:worker?.state,active:reg.active?.scriptURL,controller:navigator.serviceWorker.controller?.scriptURL};
  });
  assert(prep.denied>0,'missing script fault must execute');
  assert.equal(result.state,'redundant','partial release must fail installation');
  assert.equal(result.active,origin+'/sw.js?v=old');
  assert.equal(result.controller,result.active);
  prep.breakInstall=false;
  await activate(oldTab,'new');
  console.log('Incomplete update kept the previous controller; a complete retry activated');

  // No direct calls to sync(): an authenticated page starts preparing on its own.
  const nextPage=oldTab.waitForResponse(r=>r.url().includes('/notes/pull?')&&r.status()===503);
  await oldTab.goto(origin+'/notes');
  await nextPage;
  assert.deepEqual(prep.pulls.slice(0,2),[0,71]);
  const first=await oldTab.evaluate(()=>BookStarkLocal.read());
  assert.equal(first.member_id,member);
  assert.equal(first.prepared,false,'a committed first page is not the entire collection');
  assert.deepEqual(first.notes.map(r=>r.blog_id).sort(),[51,52]);

  // Stop the worker in our isolated browser and close the page so neither
  // in-memory data nor an existing document can impersonate a cold start.
  async function reopenOffline(previous,path) {
    prep.offline=true;
    await context.setOffline(true);
    const cdp=await context.newCDPSession(previous);
    await cdp.send('ServiceWorker.enable');
    await cdp.send('ServiceWorker.stopAllWorkers');
    await cdp.detach();
    await previous.close();
    const page=await context.newPage();
    const response=await page.goto(origin+path);
    assert(response.fromServiceWorker(),'network fallback must be served by the actual worker');
    await page.locator('body[data-local-state="ready"]').waitFor();
    return page;
  }
  const cold=await reopenOffline(oldTab,'/notes?tab=tasks');
  const visible=await cold.locator('main').innerText();
  assert.match(visible,/私人速记/);
  assert.match(await cold.innerText('#bs-coverage'),/首次同步尚未完成|首次同步中/);
  assert.doesNotMatch(visible,/任务.{0,10}(?:可离线使用|全部就绪|已同步)|所有内容已同步/);
  assert.notEqual(await cold.getAttribute('#bs-status','data-state'),'synced');
  assert.equal((await cold.evaluate(()=>BookStarkLocal.read())).prepared,false);
  assert.equal(await cold.locator('#bs-notes button[data-id]').count(),2);
  await cold.locator('#bs-search').fill('first-page');
  await cold.locator('#bs-notes button[data-id]').filter({hasText:'to-remove'}).waitFor({state:'detached'});
  await cold.locator('#bs-notes button[data-id]').filter({hasText:'first-page'}).click();
  assert.equal(await cold.inputValue('#bs-content'),'first-page');
  console.log('Offline tasks deep link did not claim tasks were ready; partial private notes searchable');

  const beforeResume=prep.pulls.length;
  prep.resume=true;
  prep.offline=false;
  await context.setOffline(false);
  await cold.locator('#bs-status[data-state="synced"]').waitFor();
  assert.equal(prep.pulls[beforeResume],71,'resume must continue from last committed cursor');
  assert.equal(prep.pulls.filter(n=>n===0).length,1,'do not start over on reconnect');
  assert.equal(await cold.inputValue('#bs-content'),'first-revised','open clean note follows a newer revision');
  const complete=await reopenOffline(cold,'/notes');
  const final=await complete.evaluate(()=>BookStarkLocal.read());
  assert.equal(final.prepared,true);
  assert.equal(final.pending,0);
  assert.deepEqual(final.notes.map(r=>r.blog_content).sort(),['first-revised','second-page']);
  const coverage=await complete.innerText('#bs-coverage');
  for(const scope of ['私人速记','公开','分享','加密'])assert(coverage.includes(scope),coverage);
  assert.doesNotMatch(coverage,/尚未完成|全部内容已同步/);
  assert.deepEqual(errors,[]);
  await complete.close();
  console.log('Automatic cursor resume, updated revision, tombstone, scoped coverage OK',prep.pulls);
}

(async()=>{
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  let browser;
  try {
    const origin='http://127.0.0.1:'+server.address().port;
    browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,
      headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
    async function isolated(){
      const context=await browser.newContext({serviceWorkers:'allow'});
      context.setDefaultTimeout(8000);
      await context.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
      return context;
    }
    const context=await isolated();
    if(!baseline&&selected==='prepare'){
      await interruptedPreparation(context,origin);
      console.log('PASS interrupted preparation');
      return;
    }
    const page=await context.newPage();
    if(baseline){
      await page.goto(origin+'/old-tab');
      await page.evaluate(()=>BSOfflineQueue.replayQueue());
      await transactionFailures(page,true);
    }
    const fresh=(baseline||selected==='all'||selected==='upgrade')?await legacyUpgrade(page,context,origin):page;
    if(baseline)await failedLogout(fresh);
    else if(selected!=='upgrade')await accountSwitch(fresh,context,origin);
    if(!baseline&&selected==='all'){
      await context.close();
      await interruptedPreparation(await isolated(),origin);
    }
    console.log(baseline?'Reproduced baseline faults only (not a release pass).':'PASS local upgrade/isolation regression: '+selected);
  }finally{
    await browser?.close();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
})().catch(error=>{console.error(error);process.exitCode=1});
