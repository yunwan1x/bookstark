'use strict';
// Node 20+, fake-indexeddb@6. No browser, credentials, or actual network.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {IDBFactory, IDBKeyRange, IDBIndex, IDBObjectStore} = require('fake-indexeddb');
const signal = (type, detail) => Object.assign(new Event(type), {detail});
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const run = (env, file) => runInNewContext(readFileSync(require.resolve('../../static/js/'+file+'.js'),'utf8'), env);
const owner = {member_id:7,epoch:'account-one'};
const dbName = 'bookstark-resources-v1';
const request = req => new Promise((resolve,reject) => {
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});
async function seed(idb) {
  // Only use the original v1 schema, including some unrelated member records.
  const open = idb.open(dbName,1);
  open.onupgradeneeded = () => {
    const db = open.result;
    const streams = db.createObjectStore('streams');
    streams.put({cursor:4,complete:true},['tasks',7]);
    for (const name of ['entities','outbox']) {
      const store = db.createObjectStore(name,{keyPath:['resource','member_id','key']});
      store.createIndex('scope',['resource','member_id']);
      if (name === 'entities') store.createIndex('remote',['resource','member_id','remoteId'],{unique:true});
      for (const [member_id,resource,key,blocked] of [
        [7,'tasks','a','version_conflict'], [7,'tasks','b',''], [7,'tasks','c',undefined],
        [7,'bookmarks','d','duplicate_url'], [7,'bookmarks','e','removed'],
        [99,'tasks','f','invalid'], [99,'bookmarks','g','removed']
      ]) store.add({member_id,resource,key,blocked,secret:'DO NOT RENDER'});
    }
  };
  (await request(open)).close();
}

function fixture(t) {
  const events = new EventTarget(), page = new EventTarget(), fields = {}, actions = {};
  let list = '';
  const h = {owner, calls:[], idle:[], notes:1, legacy:1, reads:0, cacheReads:0,
    renders:0, toasts:[], replayed:0, noteSyncs:0, fields, actions};
  const panel = {
    querySelector(query) {
      const [,type,key] = query.match(/data-offline-(field|action)="([^"]+)"/);
      const store = type === 'field' ? fields : actions;
      return store[key] ||= {style:{}, addEventListener(type,callback) {this[type]=callback;},
        get innerHTML() {return list;}, set innerHTML(value) {h.renders++; list=value;}};
    }
  };
  const local = {
    ready:Promise.resolve(7),
    active:async () => h.owner,
    read:async summary => {
      assert.equal(summary,true);
      h.reads++;
      return {member_id:7,pending:h.notes,auth:false,prepared:true,disabled:!!h.disabled};
    },
    sync:async () => { h.noteSyncs++; h.notes=0; }
  };
  const env = h.env = {
    crypto, URL, TextEncoder, AbortController, IDBKeyRange, indexedDB:new IDBFactory(),
    location:{origin:'https://example.test'}, navigator:{onLine:true}, setTimeout, clearTimeout,
    document:Object.assign(page,{querySelector:() => null,documentElement:{contains:() => true}}),
    addEventListener:(...args) => events.addEventListener(...args),
    removeEventListener:(...args) => events.removeEventListener(...args),
    dispatchEvent:event => events.dispatchEvent(event),
    CustomEvent:class extends Event {}, requestIdleCallback:fn => h.idle.push(fn),
    BookStarkLocal:local, BSDialog:{
      toast:(...args) => h.toasts.push(args),
      offlineToast:(...args) => h.toasts.push(args)
    },
    BSOfflineQueue:{
      getAllFromQueue:async () => h.legacy ? [
        {member_id:7,url:'/api/item?secret=DO_NOT_RENDER',body:'DO NOT RENDER'},
        {member_id:99,url:'/api/foreign',body:'OTHER PERSON'}
      ] : [],
      replayQueue:async () => {h.replayed++;h.legacy=0;}
    },
    BookStarkPWA:{getStatus:async () => {h.cacheReads++;return {storage:{},caches:true};}},
    escHtml:s => s, fetch:async (url,init) => {
      const path=new URL(url).pathname;
      h.calls.push(path);
      const ok = data => Response.json({code:0,data});
      if (path === '/api/offline/v1/session') return ok({member_id:7});
      if (path === '/api/csrf-token') return Response.json({code:0,csrf_token:'mock'});
      const domain = path.split('/')[4];
      const id = domain === 'tasks' ? 'task_id' : 'bookmark_id';
      if (path.endsWith('/push')) {
        const op = JSON.parse(init.body);
        return ok({member_id:7,op_id:op.op_id,[id]:14,version:9,replayed:false});
      }
      return ok({member_id:7,[domain]:[],removed:[],cursor:0,has_more:false});
    }
  };
  env.window = env;
  h.load = () => {
    for (const script of ['offline-task-domain','offline-bookmark-domain','offline-resource-store','offline-items-prepare']) run(env,script);
  };
  h.mount = async () => {
    run(env,'offline-status');
    env.BookStarkOfflineStatus.mount({querySelector:()=>panel});
    await env.BookStarkOfflineStatus.refresh();
  };
  t.after(() => events.dispatchEvent(new Event('pagehide')));
  return h;
}

test('v1 to v2 preserves drafts, counts scoped pending/blocked via indexes without loading a body or syncing', async t => {
  const h = fixture(t), env = h.env;
  await seed(env.indexedDB);
  h.load();
  const methods = [];
  for (const index of [IDBIndex,IDBObjectStore]) for (const method of ['get','getAll','openCursor']) {
    const original = index.prototype[method];
    methods.push(() => { index.prototype[method]=original; });
    index.prototype[method] = function(...args) {
      assert.equal(this.name,'streams','a summary must not read private fields');
      return original.apply(this,args);
    };
  }
  try {
    const sum = await env.BookStarkOfflineItems.summary();
    assert.equal(sum.tasks.pending,3);
    assert.equal(sum.tasks.blocked,1);
    assert.equal(sum.tasks.prepared,true);
    assert.equal(sum.bookmarks.pending,2);
    assert.equal(sum.bookmarks.blocked,2);
    assert.equal(sum.bookmarks.prepared,false);
    assert.ok(!JSON.stringify(sum).includes('DO NOT'));
    assert.equal(h.calls.length,0);
  } finally { methods.forEach(restore => restore()); }
  const db = await request(env.indexedDB.open(dbName));
  assert.equal(db.version,2);
  assert.equal(await request(db.transaction('outbox').objectStore('outbox').count()),7);
  db.close();
});

test('status includes all four queues exactly once, coalesces bursts, and never renders private rows', async t => {
  const h = fixture(t);
  await seed(h.env.indexedDB);
  h.load();
  await h.mount();
  const f = h.fields;
  assert.equal(f.queueCount.textContent,'7 条');
  assert.equal(f.syncState.textContent,'需要核对');
  assert.match(f.queueList.innerHTML,/私人速记 · 1 条待同步/);
  assert.match(f.queueList.innerHTML,/待办 · 3 条待同步，其中 1 条需要核对/);
  assert.match(f.queueList.innerHTML,/书签 · 2 条待同步，其中 2 条需要核对/);
  assert.doesNotMatch(f.queueList.innerHTML,/DO NOT|DO_NOT|foreign|OTHER PERSON/);
  assert.doesNotMatch(f.queueList.innerHTML,/offline-queue-time/, 'do not invent a timestamp for a legacy record');
  const baseline = {...h};
  for (let i=0;i<80;i++) h.env.dispatchEvent(new Event('bs:offline-items-change'));
  await wait(120);
  assert.equal(h.reads,baseline.reads+1);
  assert.equal(h.cacheReads,baseline.cacheReads);
  assert.equal(h.renders,baseline.renders);
  assert.equal(h.calls.length,0);
});

test('manual action drains both private stores with notes disabled; no second prewarm or false completion', async t => {
  const h = fixture(t), env = h.env;
  h.disabled=true; h.notes=h.legacy=0;
  h.load();
  const tasks = await env.BookStarkResourceStore.open('tasks',env.BookStarkTaskDomain,owner);
  await tasks.save({kind:'create',content:'not for list',due_date:'2027-01-01'});
  tasks.close();
  const books = await env.BookStarkResourceStore.open('bookmarks',env.BookStarkBookmarkDomain,owner);
  await books.save({kind:'create',title:'private URL',url:'https://no-network.invalid/path'});
  books.close();
  await h.mount();
  assert.equal(h.fields.queueCount.textContent,'2 条');
  assert.equal(h.actions.replay.disabled,false);
  assert.doesNotMatch(h.fields.queueList.innerHTML,/private URL|no-network|not for list/);
  await Promise.all([h.actions.replay.click(),h.actions.replay.click()]);
  await h.idle[0]();
  assert.equal(h.calls.filter(path => path.endsWith('/push')).length,2);
  assert.equal(h.calls.filter(path => path.endsWith('/pull')).length,2);
  assert.equal(h.noteSyncs,1);
  assert.equal(h.replayed,1);
  assert.equal(h.fields.queueCount.textContent,'0 条');
  assert.equal(h.toasts.at(-1)[1],'success');
});

test('failed, missing or partially loaded adapters never claim success, even with no local mutations', async t => {
  const h = fixture(t), env = h.env;
  h.notes=h.legacy=0;
  h.load();
  env.fetch = async () => Response.json({code:503},{status:503});
  await h.mount();
  await h.actions.replay.click();
  assert.equal(h.toasts.at(-1)[1],'warning');
  assert.notEqual(h.fields.syncState.textContent,'已同步');
  env.BookStarkOfflineItems = {summary:async () => ({...owner,bookmarks:{...owner,
      resource:'bookmarks',pending:2,blocked:0,status:'auth',prepared:true}})};
  await env.BookStarkOfflineStatus.refresh();
  assert.equal(h.fields.queueCount.textContent,'至少 2 条');
  assert.equal(h.fields.syncState.textContent,'请重新登录原账号');
  env.BookStarkOfflineItems = undefined;
  await env.BookStarkOfflineStatus.refresh();
  assert.equal(h.fields.queueCount.textContent,'未知');
  assert.notEqual(h.fields.syncState.textContent,'已同步');
});

test('lock immediately erases visible labels; a late summary cannot resurrect another login’s data', async t => {
  const h = fixture(t), env = h.env;
  await seed(env.indexedDB);
  h.load();
  await h.mount();
  assert.equal(h.fields.queueCount.textContent,'7 条');
  const held = await env.BookStarkOfflineItems.summary();
  let release, started;
  const began = new Promise(resolve => {started=resolve;});
  env.BookStarkOfflineItems = {summary:() => new Promise(resolve => {release=resolve;started();})};
  const loading = env.BookStarkOfflineStatus.refresh();
  await began;
  h.owner = {...owner,epoch:'renewed'};
  env.dispatchEvent(signal('bs:local-change',{state:'locked'}));
  assert.equal(h.fields.syncState.textContent,'已锁定');
  assert.doesNotMatch(h.fields.queueList.innerHTML,/私人速记|待办|书签|api\/item/);
  release(held);
  await loading;
  await env.BookStarkOfflineStatus.refresh();
  assert.equal(h.fields.queueCount.textContent,'-');
  assert.equal(h.fields.syncState.textContent,'已锁定');
});

test('legacy notes-only page still uses local.read(true) and keeps its queue detail', async t => {
  const h = fixture(t);
  await h.mount();
  assert.equal(h.fields.queueCount.textContent,'2 条');
  assert.equal(h.fields.syncState.textContent,'待同步');
  assert.match(h.fields.queueList.innerHTML,/私人速记 · 1 条待同步/);
});

test('same member, new epoch: a stale manual click never replays any outbox', async t => {
  const h = fixture(t);
  h.load();
  await h.mount();
  h.owner = {...owner,epoch:'another-login'};
  await h.actions.replay.click();
  assert.equal(h.noteSyncs,0);
  assert.equal(h.replayed,0);
  assert.equal(h.calls.length,0);
  assert.equal(h.fields.syncState.textContent,'已锁定');
});

test('idle prewarm fetches at most one page per domain and the summary event never restarts it', async t => {
  const h = fixture(t);
  h.load();
  h.notes=h.legacy=0;
  await h.mount();
  await h.idle[0]();
  await wait(100);
  assert.equal(h.calls.filter(path => path.endsWith('/pull')).length,2);
  assert.equal(h.fields.syncState.textContent,'已同步');
  assert.equal(h.fields.queueCount.textContent,'0 条');
  assert.equal(h.cacheReads,1);
});

test('only actual offline gives a single, non-blocking message without changing route or calling replay', async t => {
  const h = fixture(t);
  await h.mount();
  const {env} = h;
  env.dispatchEvent(new Event('offline')); // failed probe or false signal while the browser is online
  assert.equal(h.toasts.length, 0);
  env.navigator.onLine = false;
  env.dispatchEvent(new Event('offline'));
  env.document.dispatchEvent(new Event('DOMContentLoaded'));
  env.dispatchEvent(new Event('offline'));
  assert.equal(h.toasts.length, 1);
  assert.equal(h.toasts[0][1], 'info');
  assert.equal(h.toasts[0][2], 'offline');
  assert.match(h.toasts[0][0], /网络已断开/);
  assert.doesNotMatch(h.toasts[0][0], /本机工作区|速记/);
  assert.equal(env.location.origin, 'https://example.test');
  assert.equal(h.replayed + h.noteSyncs, 0);
});
test('connection changes, cached content and confirmed writes use distinct, localized notices', async t => {
  const h = fixture(t), {env} = h;
  env.document.documentElement.lang = 'en';
  run(env,'offline-status');
  const status = env.BookStarkOfflineStatus;
  env.dispatchEvent(new Event('online'));
  assert.equal(status.saved('notes'),false);
  assert.equal(h.toasts.length,0);
  status.cached();
  assert.match(h.toasts.at(-1)[0],/local content/);
  status.cached();
  assert.equal(h.toasts.length,1,'background retries stay quiet');
  env.navigator.onLine = false;
  env.dispatchEvent(new Event('offline'));
  status.cached();
  assert.equal(h.toasts.length,2,'do not announce the same outage for each local read');
  assert.equal(status.saved('notes'),true);
  assert.match(h.toasts.at(-1)[0],/Saved locally/);
  env.navigator.onLine = true;
  env.dispatchEvent(new Event('online'));
  env.dispatchEvent(new Event('online'));
  assert.equal(h.toasts.at(-1)[0],'Back online');
  env.dispatchEvent(signal('bs:local-change',{state:'synced'}));
  env.dispatchEvent(signal('bs:local-change',{state:'synced'}));
  env.navigator.onLine = false;
  env.dispatchEvent(new Event('offline'));
  assert.deepEqual(h.toasts.map(t=>t[2]),['offline','offline','queued','online','synced','offline']);
  assert.equal(h.calls.length,0);
});
test('a partial sync or account lock never announces completion', t => {
  const h = fixture(t), {env} = h;
  run(env,'offline-status');
  env.navigator.onLine = false;
  const status = env.BookStarkOfflineStatus;
  status.saved('tasks');
  status.saved('bookmarks');
  env.navigator.onLine = true;
  status.synced('tasks');
  env.dispatchEvent(signal('bs:local-change',{state:'locked'}));
  status.synced('bookmarks');
  assert.deepEqual(h.toasts.map(t=>t[2]),['queued','queued']);
});
test('native pages share the status store, preserve distinct unsent IDs and retire on an epoch change', async t => {
  const h=fixture(t), env=h.env;
  env.navigator.onLine=false;
  h.load();
  let locked=false;
  const page=await env.BookStarkOfflineItems.page('bookmarks',{
    member:7, change() {}, lock() {locked=true;}, veil() {}
  });
  const first=await page.change({kind:'create',url:'https://example.org/a',title:'A'});
  const second=await page.change({kind:'create',url:'https://example.org/b',title:'B'});
  assert.notEqual(first.bookmark_id,second.bookmark_id);
  assert.equal(first.localBase.bookmark_id,0);
  assert.equal((await env.BookStarkOfflineItems.summary()).bookmarks.pending,2);
  assert.equal(h.calls.length,0);
  h.owner={member_id:7,epoch:'signed-in-again'};
  await assert.rejects(page.change({kind:'title',title:'wrong'},first),/account-changed/);
  assert.equal(locked,true);
  assert.equal(page.data,null);
});
