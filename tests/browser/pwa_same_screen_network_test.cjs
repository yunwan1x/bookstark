'use strict';
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {setTimeout:sleep}=require('node:timers/promises');
const {faultProxy}=require('./pwa_network_fault_proxy.cjs');
const pw=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const upstream=process.env.BOOKSTARK_TEST_ORIGIN;
const password=process.env.BOOKSTARK_TEST_PASSWORD;
assert(upstream&&password);
assert.equal(new URL(upstream).hostname,'127.0.0.1');

async function body(r){
  assert(r.ok(),'HTTP '+r.status());
  const b=await r.json();assert.equal(b.code,0);return b.data;
}
async function until(fn,label,ms=25000){
  let error;
  for(const end=performance.now()+ms;performance.now()<end;await sleep(140)){
    try{const result=await fn();if(result)return result;}catch(e){error=e;}
  }
  throw Error('timeout: '+label,{cause:error});
}

(async()=>{
  const proxy=await faultProxy(upstream), api=await pw.request.newContext();
  const profile=await fs.mkdtemp(path.join(os.tmpdir(),'bookstark-same-screen-'));
  const app=proxy.origin;
  const realRoute='/notes', timeline='#notesTimeline', composer='#composeText .cm-content,#composeText textarea';
  const submit='#composeCard .compose-submit';
  const unique=randomUUID().slice(0,5);
  const original='周末清单 '+unique+'：先买书，再去公园。';
  const weak='弱网记录 '+unique+'：带上雨伞。';
  const interrupted='断网前已经写了 '+unique+'，断网后仍能接着写。';
  const noNet='飞行模式记录 '+unique+'：重开以后仍能看到。';
  const taskOriginal='整理书架 '+unique;
  const taskCreated='断网时新增待办 '+unique;
  const err=[];
  let ctx,page,member;
  const login=(q,o)=>q.post(o+'/api/login',{data:{account:'admin',password}}).then(body);
  const fresh=async()=>{
    ctx=await pw.chromium.launchPersistentContext(profile,{executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,serviceWorkers:'allow',viewport:{width:1100,height:800},locale:'zh-CN',args:['--no-sandbox','--disable-dev-shm-usage','--disable-background-networking','--no-zygote','--single-process']});
    await ctx.route(url=>url.protocol.startsWith('http')&&url.hostname!=='127.0.0.1',r=>r.abort());
    page=ctx.pages()[0]||await ctx.newPage();
    page.on('pageerror',e=>err.push(e.message));
  };
  const goto=()=>page.goto(app+realRoute,{waitUntil:'domcontentloaded'});
  const data=async()=>body(await api.get(upstream+'/api/offline/v1/notes/pull?member_id='+member+'&after=0&limit=30'));
  const serverCount=async text=>(await data()).notes.filter(r=>r.blog_content===text).length;
  const local=async text=>await page.evaluate(async t=>(await window.BookStarkLocal?.read())?.notes?.some(r=>r.blog_content===t),text);
  const chart=async name=>{
    if(process.env.BOOKSTARK_PWA_SHOTS) await page.screenshot({path:path.join(process.env.BOOKSTARK_PWA_SHOTS,name),animations:'disabled'});
  };
  const sameScreen=async contains=>{
    assert.equal(new URL(page.url()).pathname,realRoute);
    assert.equal(await page.locator('#bs-status,#bs-open-local').count(),0,'old alternate workspace or switch present');
    await page.locator('#composeCard').waitFor({timeout:9000});
    await until(()=>page.locator(submit).isEnabled(),'normal submit enabled',3500);
    if(contains) await page.locator(timeline).getByText(contains,{exact:false}).first().waitFor({timeout:10000});
  };
  const fill=text=>page.locator(composer).fill(text);
  const submitAndSee=async text=>{
    await page.locator(submit).click();
    await sameScreen(text);
    await until(()=>local(text),'committed IDB content');
  };
  try{
    await login(api,upstream);
    ({member_id:member}=await body(await api.get(upstream+'/api/offline/v1/session')));
    const token=(await (await api.get(upstream+'/api/csrf-token')).json()).csrf_token;
    await body(await api.post(upstream+'/api/blogs',{data:{blog_title:'周末清单',blog_type:'note',editor_type:'markdown',blog_content:original,visibility:0},headers:{'X-CSRF-Token':token}}));
    const initialTask=await body(await api.post(upstream+'/api/offline/v1/tasks/push',{
      data:{member_id:member,op_id:randomUUID(),kind:'create',content:taskOriginal,due_date:'2031-04-05',done:false},
      headers:{'X-CSRF-Token':token,'X-BookStark-Offline-Policy':'reject'}
    }));
    await fresh();await login(ctx.request,app);
    await goto();await sameScreen(original);
    console.log('PASS native /notes composer and seeded timeline');
    await until(()=>local(original),'normal entry automatically downloaded content',30000);
    console.log('PASS scoped IDB automatic preparation');
    await until(()=>page.evaluate(async()=>{
      if (!navigator.serviceWorker.controller) return false;
      const keys=(await caches.keys()).filter(k=>k.startsWith('bookstark-static-'));
      for(const k of keys) if((await (await caches.open(k)).match('/pwa/shell/notes'))?.headers.get('X-BookStark-Shell')==='notes-v1') return true;
      return false;
    }),'versioned anonymous notes page cached',30000);
    await chart('01-速记-正常联网.png');
    proxy.set('stall-navigation');
    await goto();await sameScreen(original);
    proxy.set('captive-navigation');
    await goto();await sameScreen(original);
    assert(proxy.events.some(e=>e.action==='captive-navigation'&&e.path===realRoute));
    proxy.set('stall-legacy-read');
    await goto();await sameScreen(original);
    assert.equal(await page.getByText(/网络已断开/).count(),0,'slow server read must not announce device offline');
    proxy.set('slow');
    await fill(weak);await submitAndSee(weak);
    await until(async()=>await serverCount(weak)===1,'automatic weak-network push');
    console.log('PASS same normal page/controls on initial, silent navigation stall and slow writes');
    proxy.set('online');
    await fill(interrupted.slice(0,17));
    await ctx.setOffline(true);
    await sameScreen();
    assert(await page.locator(composer).evaluate(e=>e===document.activeElement||e.contains(document.activeElement)), 'disconnect stole focus');
    const liveDraft = await page.locator(composer).evaluate(el=>el.value ?? el.textContent);
    assert.equal(liveDraft, interrupted.slice(0,17), 'disconnect discarded unsaved input');
    const notices = page.locator('#bs-toast-container .bs-offline-toast[data-state="offline"]').filter({hasText:/网络已断开/});
    await notices.waitFor({timeout:5000});
    assert.equal(await notices.count(),1);
    await fill(interrupted);
    await chart('02-速记-断网继续使用.png');
    await submitAndSee(interrupted);
    assert.equal(await serverCount(interrupted),0);
    proxy.set('no-network');
    await ctx.close();ctx=null;
    await fresh();await goto();await sameScreen(interrupted);
    await fill(noNet);await submitAndSee(noNet);
    assert.equal(await serverCount(noNet),0);
    console.log('PASS network loss does not navigate away, normal editor saves, no-network process restart uses the same page');
    proxy.set('drop-ack',1);
    await ctx.setOffline(true);await ctx.setOffline(false);
    await until(()=>proxy.events.find(e=>e.action==='drop-ack'&&e.ack?.op_id),'backend writes before ACK lost',30000);
    proxy.set('online');
    await until(async()=>await serverCount(interrupted)===1&&await serverCount(noNet)===1,'automatic replay with no dupes',35000);
    await until(()=>page.evaluate(async()=>!(await window.BookStarkLocal.read(true))?.pending),'no queued notes',35000);
    await sameScreen(noNet);
    await chart('03-速记-重连自动同步.png');
    console.log('PASS reconnect remains on same page, exactly one write per operation after ACK loss');
    if(process.env.BOOKSTARK_SAME_SCREEN_CONFLICT === '1') {
      const remoteText='远端改成：下午三点去书店 '+unique;
      const localText='本机改成：上午十点去书店 '+unique;
      const seeded=(await data()).notes.find(r=>r.blog_content===original);
      assert(seeded?.blog_id);
      await ctx.setOffline(true);
      await page.locator('#notesTimeline .note-card').filter({hasText:original}).locator('[onclick*=editNote]').click();
      await page.locator('#editorModalText .cm-content,#editorModalText textarea').fill(localText);
      await page.locator('#editorOverlay .editor-toolbar-submit').click();
      await sameScreen(localText);
      const newer=(await (await api.get(upstream+'/api/csrf-token')).json()).csrf_token;
      await body(await api.post(upstream+'/api/offline/v1/notes/push',{
        data:{member_id:member,op_id:randomUUID(),kind:'update',blog_id:seeded.blog_id,base_version:seeded.version,blog_content:remoteText},
        headers:{'X-CSRF-Token':newer,'X-BookStark-Offline-Policy':'reject'}
      }));
      await ctx.setOffline(false);
      const summary=page.locator('#noteCompare > summary');
      await summary.waitFor({timeout:30000});
      await summary.click();
      await page.locator('#noteCompareBody [aria-label="当前正文"]').getByText(remoteText).waitFor();
      await page.locator('#noteCompareBody [aria-label="冲突稿"]').getByText(localText).waitFor();
      assert.equal(new URL(page.url()).pathname,realRoute);
      await chart('08-速记-原页面选择冲突版本.png');
      await page.locator('#noteCompareBody button[data-choice=copy]').click();
      await until(async()=>{
        const rows=(await data()).notes;
        return rows.find(row=>row.blog_id===seeded.blog_id)?.blog_content===localText &&
          rows.some(row=>row.blog_id!==seeded.blog_id&&row.blog_content===remoteText);
      },'manual conflict choice updates the original and safely backs up the old remote text',30000);
      assert.equal(new URL(page.url()).pathname,realRoute);
      console.log('PASS true conflict stays on native notes page; manual choice replaces only after backup');
    }
    if(process.env.BOOKSTARK_SAME_SCREEN_TASKS === '1') {
      const taskRoute=realRoute+'?tab=tasks', taskList=page.locator('#taskList');
      await page.goto(app+taskRoute,{waitUntil:'domcontentloaded'});
      await taskList.getByText(taskOriginal).waitFor();
      await chart('04-待办-正常联网.png');
      await ctx.setOffline(true);
      await page.locator('#taskQuickContent .cm-content,#taskQuickContent textarea').fill(taskCreated);
      await page.locator('#taskQuickDueDate').fill('2031-04-06');
      await page.locator('#taskQuickSubmit').click();
      await taskList.getByText(taskCreated).waitFor();
      const old=taskList.locator('.task-row').filter({hasText:taskOriginal}).first();
      await old.locator('[data-action=toggle-done]').click();
      await old.locator('[data-action=toggle-done][aria-label*=未完成]').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('tab'),'tasks');
      assert.equal(await page.locator('#bs-task-panel').count(),0,'alternate workspace is not a valid normal tasks view');
      await chart('05-待办-断网继续使用.png');
      proxy.set('no-network');
      await ctx.close();ctx=null;
      await fresh();
      await page.goto(app+taskRoute,{waitUntil:'domcontentloaded'});
      await page.locator('#taskList').getByText(taskCreated).waitFor();
      assert.equal(new URL(page.url()).searchParams.get('tab'),'tasks');
      proxy.set('online');
      await ctx.setOffline(true);await ctx.setOffline(false);
      await until(async()=>{
        const a=await body(await api.get(upstream+'/api/offline/v1/tasks/pull?member_id='+member+'&after=0'));
        return a.tasks.filter(r=>r.content===taskCreated&&r.due_date==='2031-04-06').length===1 &&
          a.tasks.find(r=>r.task_id===initialTask.task_id)?.done===true;
      },'native task creation, due date and checkbox replay exactly once');
      console.log('PASS same native task form and checkbox, cold reboot, automatic upload');
    }
    if(process.env.BOOKSTARK_SAME_SCREEN_BOOKMARKS === '1') {
      const markRoute='/bookmarks', markTitle='阅读清单 '+unique, changedTitle='阅读清单（已更新） '+unique;
      const markURL='https://example.invalid/read/'+unique;
      await page.goto(app+markRoute,{waitUntil:'domcontentloaded'});
      await page.locator('#bm-add-btn').waitFor();
      await chart('06-书签-正常联网.png');
      await ctx.setOffline(true);
      await page.locator('#bm-add-btn').click();
      await page.locator('#bm-b-title').fill(markTitle);
      await page.locator('#bm-b-url').fill(markURL);
      await page.locator('#bm-b-desc').fill('等周末有空再看');
      await page.locator('#bm-form-ok').click();
      const created=page.locator('#bm-list .bm-row').filter({hasText:markTitle});
      await created.waitFor();
      await created.locator('.bm-row-actions button[onclick*=editBookmark]').click();
      await page.locator('#bm-b-title').fill(changedTitle);
      await page.locator('#bm-b-desc').fill('更新了标题和说明');
      await page.locator('#bm-form-ok').click();
      await page.locator('#bm-list .bm-row').filter({hasText:changedTitle}).getByText('更新了标题和说明').waitFor();
      await chart('07-书签-断网继续使用.png');
      assert.equal(new URL(page.url()).pathname,markRoute);
      assert.equal(await page.locator('#bs-bookmark-panel').count(),0);
      proxy.set('no-network');
      await ctx.close();ctx=null;
      await fresh();
      await page.goto(app+markRoute,{waitUntil:'domcontentloaded'});
      await page.locator('#bm-list .bm-row').filter({hasText:changedTitle}).getByText('更新了标题和说明').waitFor();
      assert.equal(new URL(page.url()).pathname,markRoute);
      proxy.set('online');
      await ctx.setOffline(true);await ctx.setOffline(false);
      await until(async()=>{
        const a=await body(await api.get(upstream+'/api/offline/v1/bookmarks/pull?member_id='+member+'&after=0'));
        return a.bookmarks.filter(r=>r.url===markURL&&r.title===changedTitle&&r.description==='更新了标题和说明').length===1;
      },'native bookmark creation and offline title plus description uploaded once');
      console.log('PASS original bookmark form and edit controls, cold reboot, automatic upload');
    }
    assert.deepEqual(err,[]);
  } catch(e) {
    console.error('fixture trace',JSON.stringify({last:proxy.events.slice(-45).map(({ack,...n})=>n),err}));
    if(page) console.error('page state',await page.evaluate(async()=>({
      path:location.pathname,local:document.body.dataset.localState,hasNotes:!!window.notesApp,
      sw:!!navigator.serviceWorker.controller,
      cache:await caches.keys()
    })).catch(()=>null));
    throw e;
  } finally {
    if(ctx) await ctx.close().catch(()=>{});
    await api.dispose();
    await proxy.close();
    await fs.rm(profile,{recursive:true,force:true});
  }
})().catch(e=>{console.error(e);process.exitCode=1;});
