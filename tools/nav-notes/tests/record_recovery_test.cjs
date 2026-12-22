'use strict';
// node --test tools/nav-notes/tests/record_recovery_test.cjs
// NAV_PACKAGE can point at an extracted release. Each test opens fresh actual modules in a worker.
const { isMainThread, Worker, workerData } = require('node:worker_threads');
const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { resolveObjectURL } = require('node:buffer');

const cases = {
  first: 'first in-flight conflict: recovery download contains both accepted edits and attachment references',
  later: 'later batch failure: two further accepted edits are recovered but do not reach the host',
  replace: 'full replacement and rejected post-conflict edits: download matches the active, accepted workspace',
  success: 'successful writes serialize even when a later acknowledgement is ready first',
  offline: 'offline acknowledgement is not reported as an online save',
};
if (isMainThread) {
  const test = require('node:test');
  for (const [key, name] of Object.entries(cases)) test(name, () => new Promise((ok, fail) => {
    const worker = new Worker(__filename, {workerData: key});
    worker.on('error', fail);
    worker.on('exit', code => code ? fail(Error('worker exit '+code)) : ok());
  }));
} else main().catch(e => { console.error(e); process.exitCode = 1; });

async function main() {
  const root = process.env.NAV_PACKAGE || resolve(__dirname, '../web');
  const turn = () => new Promise(ok => setImmediate(ok));
  const gate = () => { let resolve; const promise = new Promise(ok => resolve = ok); return {promise, resolve}; };
  const acks = Array.from({length: 5}, gate), calls = [], events = [], banners = [], downloads = [];
  const badge = {textContent:'已保存'}, toast = {}, registered = {}, dataURI = 'attachment://'+'c'.repeat(64);
  function row(bucket, id, value) { return {bucket, id, version:1, value}; }
  const dbRows = [
    row('settings','workspace',{schema:1, envs:[{id:'public',name:'公网'},{id:'lan',name:'内网'}],defaultEnv:'public'}),
    row('links','l',{rank:0,item:{id:'l',title:'手册'}}),
    ...['a','b'].map((id,rank)=>row('notes',id,{rank,item:{id,content:id+'-old',linkId:'l'}}))
  ];
  const db = {
    async snapshot(bucket) { return {rows:structuredClone(dbRows.filter(r=>!bucket||r.bucket===bucket))}; },
    async batch(payload) {
      const n=calls.length;calls.push(structuredClone(payload));const ack=await acks[n].promise;
      if(ack instanceof Error) throw ack;
      const reply=[];
      for(const record of payload) {
        const i=dbRows.findIndex(r=>r.bucket===record.bucket&&r.id===record.id);
        assert.equal(dbRows[i]?.version||0,record.version);
        const next={...structuredClone(record),version:record.version+1};
        reply.push(next); if(i<0) dbRows.push(next); else dbRows[i]=next;
      }
      return {rows:reply,offlineQueued:!!ack.offlineQueued};
    },
  };
  global.window={BookStark:{db:{open:name=>{assert.equal(name,'nav-notes');return db;}}},addEventListener:(e,f)=>{registered[e]=f;}};
  global.localStorage={getItem:k=>k.includes('view_prefs')?'{"showNav":false,"showNotes":true}':null};
  global.document={getElementById:id=>id==='syncStatus'?badge:toast,querySelectorAll:()=>[],
    body:{append(n){if(n.className==='record-failure')banners.push(n);}},dispatchEvent:e=>{events.push(e.type);},
    createElement:tag=>({children:[],setAttribute(){},append(n){this.children.push(n);},
      click(){if(tag==='a')downloads.push({name:this.download,body:resolveObjectURL(this.href)});else this.onclick?.();}})};
  const timer=global.setTimeout;global.setTimeout=(...args)=>timer(...args).unref();
  const load=name=>import(pathToFileURL(resolve(root,name)).href);
  const store=await load('app/store.js'),records=await load('platform/records.js');
  const set=(id,content)=>store.commitData({notes:store.data.notes.map(n=>n.id===id?{...n,content}:n)},id+' 已确认');
  const cloud=()=>dbRows.filter(r=>r.bucket==='notes'&&r.value).map(r=>r.value.item.content);
  const unload=()=>{const e={preventDefault(){this.blocked=true}};registered.beforeunload(e);return !!e.blocked;};
  async function recovery() {
    assert.equal(banners.length,1);const b=banners[0].children[0];
    assert.equal(b.textContent,'导出当前数据后刷新');b.click();
    const {name,body}=downloads.at(-1);assert.equal(name,'nav-notes-recovery.json');assert.equal(body.type,'application/json');
    const bytes=await body.text();const parsed=JSON.parse(bytes);
    assert.deepEqual(parsed,store.validateData(store.data),'download must be the latest accepted workspace');
    return parsed;
  }

  switch(workerData){
    case 'first': {
      assert(set('a','A: '+dataURI));await turn();assert.equal(calls.length,1);
      assert(set('b','B: newest'));assert(unload()); const failure=Error('record_conflict');
      acks[0].resolve(failure);await assert.rejects(records.settled(),e=>e===failure);
      const exported=await recovery();
      assert.deepEqual(exported.notes.map(n=>n.content),['A: '+dataURI,'B: newest']);
      assert.equal(exported.notes[0].linkId,'l');assert.equal(badge.textContent,'未保存');
      assert.match(banners[0].textContent,/未提交/);assert(unload());assert.equal(events.includes('desk-saved'),false);
      assert.equal(calls.length,1);assert.deepEqual(cloud(),['a-old','b-old']);
      break;
    }
    case 'later': {
      assert(set('a','A1'));await turn();assert(set('b','B1'));assert(set('a','A2'));
      acks[0].resolve({});await turn();assert.equal(calls.length,2);
      assert.deepEqual(cloud(),['A1','b-old']);assert(set('b','B2'));
      assert.equal(calls[0].find(r=>r.id==='a').value.item.content,'A1');
      assert.equal(calls[1].find(r=>r.id==='b').value.item.content,'B1');
      acks[1].resolve(Error('synthetic write failure'));await assert.rejects(records.settled(),/synthetic write failure/);
      assert.deepEqual((await recovery()).notes.map(n=>n.content),['A2','B2']);
      assert.match(banners[0].textContent,/写入失败/);assert.deepEqual(cloud(),['A1','b-old']);
      assert.equal(calls.length,2);assert.equal(events.filter(e=>e==='desk-saved').length,1);
      break;
    }
    case 'replace': {
      assert(set('a','queued'));await turn();
      const replacement={...structuredClone(store.data),defaultEnv:'lan',notes:[{id:'new',content:'另一份已接受的替换'}],
        links:[],trash:[{id:'t',kind:'links',item:{id:'l',title:'手册'}}]};
      assert(store.restoreData(replacement));acks[0].resolve(Error('record_conflict'));await assert.rejects(records.settled());
      const first=await recovery();assert.deepEqual(first,replacement);
      assert.equal(set('new','未被接受的修改'),false);
      assert.deepEqual(await recovery(),first);assert(unload());
      assert.equal(calls.length,1);assert.deepEqual(cloud(),['a-old','b-old']);break;
    }
    case 'success': {
      assert(set('a','A/first'));await turn();assert(set('a','A/last'));acks[1].resolve({});
      await turn();assert.equal(calls.length,1);assert.equal(events.length,0);assert(unload());
      assert.equal(badge.textContent,'正在保存…');acks[0].resolve({});await records.settled();
      assert.deepEqual(calls.map(batch=>batch.find(r=>r.id==='a').version),[1,2]);
      assert.deepEqual(cloud(),['A/last','b-old']);assert.equal(badge.textContent,'a 已确认');
      assert.equal(events.filter(e=>e==='desk-saved').length,2);assert.equal(banners.length,0);assert(!unload());break;
    }
    case 'offline': {
      assert(set('b','offline'));acks[0].resolve({offlineQueued:true});await records.settled();
      assert.equal(badge.textContent,'离线保存 · 待同步');assert.equal(banners.length,0);break;
    }
  }
}
