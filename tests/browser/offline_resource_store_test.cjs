'use strict';
// Node 20+, npm install --no-save fake-indexeddb@6, node --test tests/browser/offline_resource_store_test.cjs
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const vm = require('node:vm');
const {IDBFactory, IDBObjectStore} = require('fake-indexeddb');
const task = require(process.env.BOOKSTARK_TASK_DOMAIN || '../../static/js/offline-task-domain.js');
const bookmark = require(process.env.BOOKSTARK_BOOKMARK_DOMAIN || '../../static/js/offline-bookmark-domain.js');
const src = readFileSync(require.resolve('../../static/js/offline-resource-store.js'),'utf8');
const owner = {member_id:7, epoch:'test-epoch'};
const origin = 'https://example.test';
const time = '2026-12-15T07:00:00Z';
const item = {task_id:5, content:'base', due_date:'2027-01-01', done:false, version:1,
  complete_time:null, create_time:time, modify_time:time};
const create = {kind:'create', content:'new', due_date:'2027-01-02'};
const json = (body, status=200) => ({status, json:async () => body});
const ok = data => json({code:0,data});
const failure = (status,reason) => json({code:status,reason},status);
const conflict = current => json({code:409,reason:'version_conflict',current},409);
const pending = () => {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return {resolve,promise};
};
async function within(promise,ms) {
  let timer;
  const timedOut = new Promise((_,reject) => { timer = setTimeout(() => reject(Error('no automatic replay')),ms); });
  try { return await Promise.race([promise,timedOut]); }
  finally { clearTimeout(timer); }
}
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));
const ack = (op, version, attrs={}) => ok({member_id:7,op_id:op.op_id,task_id:5,version,replayed:false,...attrs});
const page = (tasks=[], cursor=0, attrs={}) => ok({member_id:7,tasks,removed:[],cursor,has_more:false,...attrs});

function fixture(t) {
  const harness = {
    login:owner, online:true, calls:[], writes:[], events:new EventTarget(),
    session:() => ok({member_id:7}),
    csrf:() => json({code:0,csrf_token:'transient'}),
    push:() => failure(500,'unspecified'),
    pull:after => page([],after)
  };
  const env = {
    location:{origin}, crypto, AbortController, URL, indexedDB:new IDBFactory(),
    addEventListener:(...args) => harness.events.addEventListener(...args),
    removeEventListener:(...args) => harness.events.removeEventListener(...args),
    setTimeout, clearTimeout,
    navigator:{get onLine() {return harness.online;}},
    BookStarkLocal:{
      active:async () => harness.login,
      lock:async who => {
        assert.equal(who.member_id,harness.login.member_id);
        assert.equal(who.epoch,harness.login.epoch);
        harness.login = {epoch:'locked'};
      }
    },
    fetch:async (url, init) => {
      const {origin:site,pathname,searchParams} = new URL(url);
      harness.calls.push({url,init});
      if (site !== origin || init.cache !== 'no-store' || init.credentials !== 'same-origin' ||
          init.redirect !== 'error' || init.mode !== 'same-origin' ||
          init.headers['X-BookStark-Offline-Member'] !== String(harness.login.member_id)) throw Error('bad-route');
      if (pathname === '/api/offline/v1/session') return harness.session(init);
      if (pathname === '/api/csrf-token') return harness.csrf(init);
      const route = pathname.match(/^\/api\/offline\/v1\/(tasks|bookmarks)\/(push|pull)$/);
      if (!route) throw Error('bad-route');
      if (route[2] === 'pull') {
        if (searchParams.get('limit') !== '30' || searchParams.get('member_id') !== String(harness.login.member_id))
          throw Error('bad-query');
        return harness.pull(Number(searchParams.get('after')),init,route[1]);
      }
      if (init.method !== 'POST' || init.headers['X-CSRF-Token'] !== 'transient' ||
        init.headers['X-BookStark-Offline-Policy'] !== 'reject') throw Error('bad-header');
      const op = JSON.parse(init.body);
      harness.writes.push(op);
      return harness.push(op,init,route[1]);
    }
  };
  vm.runInNewContext(src, env);
  harness.env = env;
  harness.open = async (resource='tasks',domain=task,who=harness.login,options={}) => {
    const store = await env.BookStarkResourceStore.open(resource,domain,who,options);
    t.after(() => store.close());
    return store;
  };
  return harness;
}
async function existing(t) {
  const h = fixture(t);
  h.pull = after => after === 0 ? page([item],1) : page([],after);
  const store = await h.open();
  assert.equal((await store.sync()).state,'synced');
  const row = (await store.read()).rows[0];
  return {h,store,row};
}

test('cold open/read are local only, allowlisted routes, committed drafts can be changed offline and restored', async t => {
  const h = fixture(t);
  h.online = false;
  await assert.rejects(h.open('//evil.invalid'),/resource-name/);
  await assert.rejects(h.open('tasks',task,{...owner,epoch:'stale'}),/account-changed/);
  const store = await h.open();
  assert.equal((await store.read()).prepared,false);
  let count = 0;
  const unsubscribe = store.subscribe(() => count++);
  const first = await store.save(create);
  const second = await store.save({kind:'content',content:'next'},first);
  const third = await store.save({kind:'content',content:'last'},second);
  await store.save({kind:'set_done',done:true},third);
  assert.equal(count,4);
  unsubscribe();
  await assert.rejects(store.save({kind:'set_done',done:false},first),/resource-changed/);
  assert.equal((await store.sync()).state,'offline');
  store.close();
  const resumed = await h.open();
  const state = await resumed.read();
  assert.equal(state.rows.length,1);
  assert.equal(state.rows[0].task_id,0);
  assert.equal(state.rows[0].done,true);
  assert.equal(state.rows[0].content,'last');
  assert.equal(state.pending,1);
  assert.equal(h.calls.length,0);

  h.online = true;
  h.push = () => ack(h.writes.at(-1),h.writes.length);
  h.pull = () => page([{...item,content:'last',done:true,version:3}],3);
  assert.equal((await resumed.sync()).state,'synced');
  const final = await resumed.read();
  assert.equal(final.rows.length,1);
  assert.equal(final.pending,0);
  assert.equal(final.prepared,true);
  assert.deepEqual(h.writes.map(o => o.kind),['create','content','set_done']);
  assert.equal(new Set(h.writes.map(o => o.op_id)).size,3);
  assert.equal(h.writes[0].content,'new');
  assert.equal(h.writes[1].content,'last');
  assert.equal(h.writes[1].base_version,1);
  assert.equal(h.writes[2].base_version,2);
  assert.equal(h.writes[2].task_id,5);
  for (const op of h.writes) for (const key of ['base','epoch','revision','local','key','csrf_token']) assert.ok(!(key in op));
});

test('quota-like abort after both puts: no acknowledged save, event, row or orphaned request', async t => {
  const h = fixture(t);
  const store = await h.open();
  let events = 0;
  store.subscribe(() => events++);
  const put = IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put = function (...args) {
    const request = put.apply(this,args);
    if (this.name === 'entities') request.onsuccess = () => this.transaction.abort();
    return request;
  };
  try { await assert.rejects(store.save(create), /resource-aborted|Abort/); }
  finally { IDBObjectStore.prototype.put = put; }
  assert.equal(events,0);
  assert.equal((await store.read()).rows.length,0);
  assert.equal((await store.sync()).state,'synced');
  assert.equal(h.writes.length,0);
});

test('only one flight, response timeout, unchanged id/body after close and verified new epoch', async t => {
  const h = fixture(t);
  const store = await h.open('tasks',task,owner,{timeout:20});
  await store.save(create);
  h.push = (_,init) => new Promise((_,reject) => init.signal.addEventListener('abort',() => reject(Error('timeout'))));
  const a = store.sync(), b = store.sync();
  assert.equal(a,b);
  assert.equal((await a).state,'retry');
  assert.equal(h.writes.length,1);
  assert.equal((await store.read()).pending,1);
  store.close();
  h.login = {...owner, epoch:'new-verified-login'};
  h.push = op => ack(op,8,{replayed:true});
  h.pull = () => page([{...item,version:8,content:'new'}],8);
  const replacement = await h.open();
  assert.equal((await replacement.sync()).state,'synced');
  assert.equal((await replacement.read()).pending,0);
  assert.equal(h.writes.length,2);
  assert.deepEqual(h.writes[0],h.writes[1]);
});

test('account switch during POST never exposes or clears the prior owner’s draft; no old callbacks or new owner writes', async t => {
  const h = fixture(t), store = await h.open();
  const row = await store.save(create);
  const started = pending(), release = pending();
  h.push = async op => { started.resolve(); await release.promise; return ack(op,2); };
  let events = 0;
  store.subscribe(() => events++);
  const run = store.sync();
  await started.promise;
  const before = events;
  h.login = {member_id:9,epoch:'next'};
  release.resolve();
  await assert.rejects(run,/account-changed/);
  assert.equal(events,before);
  await assert.rejects(store.read(),/account-changed/);
  const other = await h.open();
  assert.equal((await other.read()).rows.length,0);
  await assert.rejects(other.save({kind:'set_done',done:true},row),/resource-changed/);
  h.login = {...owner,epoch:'again'};
  assert.equal((await (await h.open()).read()).pending,1);
  assert.equal(h.writes.length,1);
});

test('401 keeps local drafts, 403 owner mismatch locks the workspace and stops replay', async t => {
  const h = fixture(t), store = await h.open();
  await store.save(create);
  h.session = () => failure(401,'expired');
  assert.equal((await store.sync()).state,'auth');
  assert.equal((await store.read()).pending,1);
  assert.equal(h.writes.length,0);
  h.session = () => ok({member_id:7});
  h.push = () => failure(403,'member_mismatch');
  assert.equal((await store.sync()).state,'auth');
  await assert.rejects(store.read(),/account-changed/);
  assert.equal(h.login.epoch,'locked');
  h.login = {...owner,epoch:'again'};
  assert.equal((await (await h.open()).read()).pending,1);
});

test('explicit CSRF rejection refreshes token once, 429/503/offline preserve exact request, malformed ACK fails closed', async t => {
  const h = fixture(t), store = await h.open();
  await store.save(create);
  h.push = () => json({code:403,csrf_error:true},403);
  assert.equal((await store.sync()).state,'auth');
  assert.equal(h.writes.length,2);
  for (const status of [429,503]) {
    h.push = () => failure(status,'retry');
    assert.equal((await store.sync()).state,'retry');
  }
  h.push = () => {throw TypeError('network dropped');};
  assert.equal((await store.sync()).state,'retry');
  h.push = op => ack(op,1,{member_id:99});
  assert.equal((await store.sync()).state,'error');
  assert.equal((await store.read()).pending,1);
  h.push = op => ack(op,1,{replayed:true});
  assert.equal((await store.sync()).state,'synced');
  assert.equal(new Set(h.writes.map(o => JSON.stringify(o))).size,1);
});

test('page checkpoint survives reopen, stale cursor rejected and clean tombstone removed', async t => {
  const h = fixture(t), store = await h.open();
  h.pull = () => page([item],1,{has_more:true});
  assert.equal((await store.sync({pages:1})).state,'idle');
  assert.equal((await store.read()).prepared,false);
  store.close();
  const resumed = await h.open();
  h.pull = () => page([item],1);
  assert.equal((await resumed.sync()).state,'error');
  assert.equal((await resumed.read()).rows.length,1);
  const cursors = [];
  h.pull = after => {
    cursors.push(after);
    return after === 1 ? page([{...item,task_id:6,version:2}],2,{has_more:true}) : page([],3,{removed:[5]});
  };
  assert.equal((await resumed.sync()).state,'synced');
  assert.deepEqual(cursors,[1,2]);
  const state = await resumed.read();
  assert.equal(state.prepared,true);
  assert.equal(state.rows.length,1);
  assert.equal(state.rows[0].task_id,6);
});

test('server change on another field rebases once, while overlap in a queued successor needs explicit approval', async t => {
  const {h,store,row} = await existing(t);
  const edited = await store.save({kind:'content',content:'mine'},row);
  await store.save({kind:'due_date',due_date:'2028-01-02'},edited);
  const current = {...item,version:2,due_date:'2028-07-10'};
  h.push = op => h.writes.length === 1 ? conflict(current) : ack(op,h.writes.length + 1);
  h.pull = () => page([{...current,content:'mine',version:3}],3);
  assert.equal((await store.sync()).state,'conflict');
  assert.equal(h.writes.length,2);
  assert.notEqual(h.writes[0].op_id,h.writes[1].op_id);
  assert.equal(h.writes[1].base_version,2);
  const state = await store.read();
  assert.equal(state.blocked,1);
  assert.equal(state.rows[0].current.due_date,'2028-07-10');
  assert.equal(state.rows[0].due_date,'2028-01-02');
  await store.resolve(state.rows[0],'local');
  h.pull = () => page([{...current,content:'mine',due_date:'2028-01-02',version:4}],4);
  assert.equal((await store.sync()).state,'synced');
  assert.equal(h.writes[2].due_date,'2028-01-02');
  assert.equal(h.writes[2].base_version,3);
  assert.equal((await store.read()).pending,0);
});

test('overlap survives reload without write loops, explicit server choice and stale decision refusal', async t => {
  const {h,store,row} = await existing(t);
  await store.save({kind:'content',content:'mine'},row);
  const current = {...item,version:3,content:'theirs'};
  h.push = () => conflict(current);
  h.pull = after => after === 1 ? page([current],3) : page([],after);
  assert.equal((await store.sync()).state,'conflict');
  const stale = (await store.read()).rows[0];
  assert.equal(stale.content,'mine');
  assert.equal(stale.current.content,'theirs');
  store.close();
  const reopened = await h.open();
  assert.equal((await reopened.sync()).state,'conflict');
  assert.equal(h.writes.length,1);
  await reopened.resolve(stale,'server');
  await assert.rejects(reopened.resolve(stale,'local'),/resource-changed/);
  assert.equal((await reopened.read()).rows[0].content,'theirs');
  assert.equal((await reopened.read()).pending,0);
});

test('missing item blocked, not recreated or discarded; an unrelated entity still syncs', async t => {
  const {h,store,row} = await existing(t);
  await store.save({kind:'content',content:'mine'},row);
  await store.save(create);
  h.push = op => op.kind === 'create' ? ack(op,4,{task_id:6}) : failure(404,'not_available');
  h.pull = () => page([{...item,task_id:6,content:'new',version:4}],4,{removed:[5]});
  assert.equal((await store.sync()).state,'conflict');
  const state = await store.read();
  assert.equal(state.rows.length,2);
  assert.equal(state.pending,1);
  const blocked = state.rows.find(r => r.blocked);
  assert.equal(blocked.blocked,'removed');
  assert.equal(blocked.content,'mine');
  await assert.rejects(store.resolve(blocked,'local'),/resource-choice/);
  await store.resolve(blocked,'server');
  assert.equal((await store.read()).rows.length,1);
});

test('private bookmarks isolated from tasks, duplicate URL never overwrites or calls the bookmarked domain', async t => {
  const h = fixture(t);
  const tasks = await h.open();
  const books = await h.open('bookmarks',bookmark);
  await books.save({kind:'create',title:'book',url:'https://elsewhere.invalid/docs'});
  assert.equal((await tasks.read()).pending,0);
  h.push = () => failure(409,'duplicate_url');
  h.pull = () => ok({member_id:7,bookmarks:[],removed:[],cursor:0,has_more:false});
  assert.equal((await books.sync()).state,'conflict');
  assert.equal((await books.sync()).state,'conflict');
  const state = await books.read();
  assert.equal(state.pending,1);
  assert.equal(state.rows[0].blocked,'duplicate_url');
  assert.equal(state.rows[0].title,'book');
  assert.equal(h.writes.length,1);
  assert.ok(h.calls.every(c => c.url.startsWith(origin+'/api/')));
});

test('online resumes queued draft without a manual sync and close unsubscribes', async t => {
  const h = fixture(t), store = await h.open();
  h.online = false;
  await store.save(create);
  await store.sync();
  h.online = true;
  h.push = op => ack(op,2);
  const ready = pending();
  store.subscribe(async () => {
    if ((await store.read()).status === 'synced') ready.resolve();
  });
  h.events.dispatchEvent(new Event('online'));
  await within(ready.promise,2000);
  assert.equal(h.writes.length,1);
  store.close();
  const before = h.calls.length;
  h.events.dispatchEvent(new Event('online'));
  await wait(150);
  assert.equal(h.calls.length,before);
});

test('two live views without Web Locks: identical op replay, stale acknowledgement never clears a later edit', async t => {
  const h = fixture(t);
  const left = await h.open(), right = await h.open();
  const saved = await left.save(create);
  const started = pending(), release = pending();
  h.push = async op => {
    if (h.writes.length === 1) {
      started.resolve();
      await release.promise;
      return ack(op,1,{replayed:true});
    }
    return ack(op,op.kind === 'create' ? 1 : 2);
  };
  h.pull = after => after === 0 ? page([{...item,content:'new'}],1) : page([],after);
  const first = left.sync();
  await started.promise;
  assert.equal((await right.sync()).state,'synced');
  await assert.rejects(left.save({kind:'set_done',done:true},saved),/resource-changed/);
  await right.save({kind:'content',content:'later'},(await right.read()).rows[0]);
  release.resolve();
  assert.equal((await first).state,'synced');
  const state = await left.read();
  assert.equal(state.pending,0);
  assert.equal(state.rows.length,1);
  assert.equal(state.rows[0].content,'later');
  assert.equal(state.rows[0].version,2);
  assert.equal(h.writes.length,3);
  assert.deepEqual(h.writes[0],h.writes[1]);
  assert.notEqual(h.writes[1].op_id,h.writes[2].op_id);
});

test('offline edit during a delayed pull is not overwritten and schedules a second pass automatically', async t => {
  const {h,store,row} = await existing(t);
  const started = pending(), release = pending(), finished = pending();
  h.pull = async after => {
    if (after === 1) {
      started.resolve();
      await release.promise;
      return page([{...item,done:true,version:2}],2);
    }
    return page([{...item,content:'local',done:true,version:3}],3);
  };
  h.push = op => op.base_version === 1 ? conflict({...item,done:true,version:2}) : ack(op,3);
  store.subscribe(async () => {
    const state = await store.read();
    if (state.status === 'synced' && !state.pending) finished.resolve(state);
  });
  const pull = store.sync();
  await started.promise;
  await store.save({kind:'content',content:'local'},row);
  release.resolve();
  await pull;
  assert.equal((await store.read()).rows[0].content,'local');
  const state = await within(finished.promise,3000);
  assert.equal(state.rows[0].done,true);
  assert.equal(state.rows[0].content,'local');
  assert.equal(h.writes.length,2);
});

test('no BroadcastChannel: epoch changes between opening a transaction and returning rows fail closed', async t => {
  const h = fixture(t), store = await h.open();
  await store.save(create);
  let count = 0;
  h.env.BookStarkLocal.active = async () => ++count === 1 ? owner : {...owner,epoch:'changed'};
  await assert.rejects(store.read(),/account-changed/);
  assert.equal(count,2);
  assert.equal(h.calls.length,0);
});

test('verified foreign session returned before draining the queue never receives a body', async t => {
  const h = fixture(t), store = await h.open();
  await store.save(create);
  h.session = () => ok({member_id:9});
  assert.equal((await store.sync()).state,'auth');
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].init.body,undefined);
  assert.equal(h.login.epoch,'locked');
  assert.equal(h.writes.length,0);
});

test('100 drafts, 150 edits, each seventh ACK lost, reopen after every loss: exact contents, no duplicates', async t => {
  const h = fixture(t);
  let store = await h.open(), version = 0, resets = 0;
  const receipts = new Map(), server = new Map(), expected = new Map();
  h.online = false;
  for (let i=0; i<100; i++) {
    const row = await store.save({...create,content:'draft-'+i});
    const edited = await store.save({kind:'content',content:'updated-'+i},row);
    if (i%2 === 0) await store.save({kind:'set_done',done:true},edited);
    expected.set('updated-'+i, i%2 === 0);
  }
  store.close();
  h.online = true;
  h.push = op => {
    const previous = receipts.get(op.op_id);
    if (previous) {
      assert.deepEqual(previous.op,op);
      return ack(op,previous.version,{task_id:previous.id,replayed:true});
    }
    let row;
    if (op.kind === 'create') {
      row = {...item,task_id:server.size+1,content:op.content,due_date:op.due_date,done:op.done};
    } else {
      row = server.get(op.task_id);
      assert.equal(op.base_version,row.version);
      const field = op.kind === 'set_done' ? 'done' : op.kind;
      row[field] = op[field];
    }
    row.version = ++version;
    server.set(row.task_id,row);
    receipts.set(op.op_id,{id:row.task_id,op,version});
    if (version%7 === 0) throw TypeError('lost reply');
    return ack(op,version,{task_id:row.task_id});
  };
  h.pull = after => {
    const all = [...server.values()].filter(r => r.version>after).sort((a,b) => a.version-b.version);
    const tasks = all.slice(0,30);
    return page(tasks,tasks.at(-1)?.version || after,{has_more:all.length>30});
  };
  for (let i=0; i<50; i++) {
    h.login = {...owner,epoch:'login-'+i};
    store = await h.open();
    const state = (await store.sync()).state;
    if (state === 'synced') break;
    assert.equal(state,'retry');
    resets++;
    store.close();
  }
  const final = await store.read();
  assert.equal(final.pending,0);
  assert.equal(final.rows.length,100);
  assert.equal(server.size,100);
  assert.equal(resets,35);
  assert.equal(receipts.size,250);
  assert.equal(h.writes.length,285);
  for (const row of final.rows) {
    assert.equal(server.get(row.task_id).content,row.content);
    assert.equal(server.get(row.task_id).done,row.done);
    assert.equal(expected.get(row.content),row.done);
    expected.delete(row.content);
  }
  assert.equal(expected.size,0);
});

test('normal multi-field form saves all changes or none, without a partial outbox', async t => {
  const h=fixture(t), store=await h.open();
  h.online=false;
  const row=await store.save(create);
  const rename={kind:'content',content:'revised'};
  await assert.rejects(store.saveFields([rename,{kind:'due_date',due_date:'2026-02-31'}],row),/task-date/);
  const previous=(await store.read()).rows[0];
  assert.equal(previous.revision,row.revision);
  assert.equal(previous.content,'new');
  const saved=await store.saveFields([rename,{kind:'due_date',due_date:'2026-12-16'}],row);
  assert.equal(saved.content,'revised');
  assert.equal(saved.due_date,'2026-12-16');
  assert.equal((await store.read()).pending,1);
  await assert.rejects(store.saveFields([rename],row),/resource-changed/);
  assert.equal(h.writes.length,0);
});
