'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {readFileSync} = require('node:fs');
const {runInNewContext} = require('node:vm');
const {IDBFactory, IDBKeyRange} = require('fake-indexeddb');

const envelope = JSON.stringify({
  v:1, kdf:'PBKDF2-SHA256', iterations:600000, salt:btoa('s'.repeat(16)),
  iv:btoa('i'.repeat(12)), cipher:'AES-256-GCM', ct:btoa('x'.repeat(42))
});
async function fixture() {
  const runtime = {id:31, revision:'r', instance:'a', offline_vault:true,
    permissions:{read_files:true,save_files:true},values:{}};
  const session = {member_id:3,epoch:'one'};
  const state = {value:envelope,session,runtime};
  const env = {
    window:null, isSecureContext:true, document:{body:{dataset:{marketWorkspace:'member-3'}}},
    navigator:{onLine:true}, setTimeout, clearTimeout, AbortController, atob, btoa, IDBKeyRange, Event,
    indexedDB:new IDBFactory(), addEventListener(){}, dispatchEvent(){}, CustomEvent:class extends Event {},
    BookStarkLocal:{ready:Promise.resolve(3),read:async()=>session,active:async()=>session},
    fetchWithCurrentCSRF:async (url,opts)=>{
      if (url.endsWith('?part=runtime')) return Response.json(runtime);
      if (url.endsWith('/files')) {
        assert.equal(opts.headers['X-BookStark-Offline-Member'],'3');
        if (state.onFile) return state.onFile(opts);
        if (state.status) return Response.json({error:'refused'}, {status:state.status});
        if (state.broken) throw new TypeError('unreachable');
        return Response.json({result:state.value});
      }
      if (state.broken) throw new TypeError('unreachable');
      return Response.json({ok:true});
    }
  };
  env.window=env;
  const run=name=>runInNewContext(readFileSync(require.resolve('../../static/js/'+name+'.js'),'utf8'),env);
  run('tool-market-store');
  const store=env.BookStarkMarketStore;
  const read=(revision='r',instance='a')=>store.vaultSnapshot(31,revision,instance,{op:'vault_read',path:'vault-v1'});
  const write=value=>store.vaultSnapshot(31,'r','a',{op:'vault_write',path:'vault-v1',value});
  await store.snapshot(31);
  return {store,env,read,write,state,run};
}

test('only authenticated ciphertext can fall back, generic secrets and writes are live only', async()=>{
  const {read,write,store,state,env}=await fixture();
  assert.equal((await read()).value,envelope);
  state.broken=true;
  assert.equal((await read()).offline,true);
  await assert.rejects(write(envelope),/secret_online_required/);
  await assert.rejects(store.fileOperation(31,'r','a',{op:'secret_get',path:'vault-v1'}),/secret_online_required/);
  await assert.rejects(store.file(31,'r','a','PUT','backup',new ArrayBuffer(8),'file',true));
  assert.equal(await store.pendingCount(),0);
  env.navigator.onLine=false;
  await assert.rejects(read('r','b'));
  await assert.rejects(read('new','a'));
  state.session.epoch='two';
  await assert.rejects(read());
  state.session.epoch='one';
  state.session.member_id=8;
  await assert.rejects(read());
  state.session.member_id=3;
  state.session.auth=true;
  await assert.rejects(read());
});

test('no cached fallback on denial, bad shape or deleted vault', async()=>{
  const {read,write,state}=await fixture();
  for (const status of [401,403,404,409,410,500]) {
    state.status=0;
    state.broken=false;
    await read();
    state.status=status;
    await assert.rejects(read());
    state.status=0;
    state.broken=true;
    if(status!==500)await assert.rejects(read());
  }
  for (const value of ['plaintext',JSON.stringify({...JSON.parse(envelope),password:'plaintext'}),null]) {
    state.broken=false;
    state.value=value;
    await assert.rejects(write(value),/invalid_envelope/);
    if(value===null)assert.equal((await read()).value,null);
    else await assert.rejects(read(),/invalid_envelope/);
    state.broken=true;
    await assert.rejects(read());
  }
});

test('a read timeout can use a local copy only in a secure context',async()=>{
  const {read,env,state}=await fixture();
  await read();
  env.setTimeout=(fn,ms)=>{
    assert.equal(ms,5000);
    return setTimeout(fn,1);
  };
  state.onFile=({signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
  });
  assert.equal((await read()).offline,true);
  env.isSecureContext=false;
  await assert.rejects(read(),/secret_online_required/);
});

test('an in-flight read cannot recreate a cleared vault or cross a session change',async()=>{
  const {read,store,env,state,run}=await fixture();
  run('sw-register');
  for (const change of ['clear','switch']) {
    await store.snapshot(31);
    await read();
    let start,finish;
    const started=new Promise(resolve=>{start=resolve;});
    const response=new Promise(resolve=>{finish=resolve;});
    state.onFile=()=>{start();return response;};
    const pending=read();
    await started;
    if(change==='clear')await env.BookStarkPWA.clearCaches('all');
    else state.session.epoch='other';
    finish(Response.json({result:envelope}));
    if(change==='switch')await assert.rejects(pending,/vault_revoked/);
    else await pending;
    delete state.onFile;
    await store.snapshot(31);
    env.navigator.onLine=false;
    await assert.rejects(read());
    env.navigator.onLine=true;
  }
});

test('a tool without a server grant, a cleared cache and a removed install cannot reuse an envelope',async()=>{
  const {read,store,state,env,run}=await fixture();
  state.runtime.offline_vault=false;
  await store.snapshot(31);
  await read();
  env.navigator.onLine=false;
  await assert.rejects(read());
  state.runtime.offline_vault=true;
  run('sw-register');
  for (const clear of [
    ()=>env.BookStarkPWA.clearCaches('all'),
    ()=>store.clearData(31,'r','a'),
    ()=>store.remove(31,'r','a',true)
  ]) {
    env.navigator.onLine=true;
    await store.snapshot(31);
    await read();
    await clear();
    // Reconstruct the identical runtime to check deletion independently.
    await store.snapshot(31);
    env.navigator.onLine=false;
    await assert.rejects(read());
  }
});
