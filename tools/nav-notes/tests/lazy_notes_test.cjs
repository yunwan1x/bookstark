'use strict';
// Each worker opens the real store with an independent, in-memory record/file host.
// NAV_PACKAGE can select an extracted package for the same behavioral tests.
const {isMainThread, Worker, workerData} = require('node:worker_threads');
const {resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const cases = {
  importer:'the ZIP picker waits for real notes; failing to load cannot open a misleading restore preview',
  overlap:'coalesced first read installs into the current workspace after navigation edits',
  fail:'failed first read leaves notes unknown; cached retry, explicit trash and restore remain safe',
  invalid:'invalid partial result is not published and an authoritative empty retry is editable',
  sync:'a complete sync that wins the race cannot be overwritten by a late first read',
  newerRead:'a late full snapshot does not replace a later successful first read',
  writes:'a full snapshot started before a completed local edit cannot erase that edit',
  receipts:'each caller observes its own real online/offline receipt or failure',
  snapshot:'automatic snapshot still hydrates a changed workspace; failed reads publish no empty backup',
};
if (isMainThread) {
  const test = require('node:test');
  for (const [key,title] of Object.entries(cases)) test(title,()=>new Promise((ok,fail)=>{
    const w=new Worker(__filename,{workerData:key,...(key==='importer'?{execArgv:['--experimental-vm-modules','--no-warnings']}: {})});w.on('error',fail);w.on('exit',n=>n?fail(Error('worker '+n)):ok());
  }));
} else main().catch(e=>{console.error(e);process.exitCode=1;});

async function main() {
  const root=process.env.NAV_PACKAGE || resolve(__dirname,'../web'), load=n=>import(pathToFileURL(resolve(root,n)).href);
  const gate=()=>{let ok,fail;const promise=new Promise((r,j)=>{ok=r;fail=j});return {promise,ok,fail};};
  const turn=()=>new Promise(ok=>setImmediate(ok)), badge={}, toast={};
  const files=new Map(), reads=[], calls=[], holdBatches=[];
  const settings={schema:1,envs:[{id:'public',name:'公网'},{id:'lan',name:'内网'}],defaultEnv:'public'};
  const row=(bucket,id,value,version=1)=>({bucket,id,version,value});
  const item=(bucket,id,fields,rank)=>row(bucket,id,{rank,item:{id,...fields}});
  const dbRows=[row('settings','workspace',settings),item('links','l',{title:'地图'},0),
    item('notes','a',{content:'甲'},0),item('notes','b',{content:'乙'},1)];
  const asRows=b=>structuredClone(dbRows.filter(r=>!b||r.bucket===b));
  const db={
    async snapshot(bucket){
      const reply={rows:asRows(bucket)};
      if(bucket==='notes'||!bucket){const g=gate();reads.push({bucket,g,reply});return g.promise;}
      return reply;
    },
    async batch(batch) {
      const i=calls.length;calls.push(structuredClone(batch));
      const receipt=holdBatches[i]?await holdBatches[i].promise:{rows:[],offlineQueued:false};
      for(const r of batch){
        const idx=dbRows.findIndex(o=>o.id===r.id&&o.bucket===r.bucket);
        assert.equal(r.version,dbRows[idx]?.version||0);
        const value=structuredClone({...r,version:r.version+1});if(idx<0)dbRows.push(value);else dbRows[idx]=value;
      }
      return receipt;
    },
  };
  const automatic=require('./fixtures/automatic-index.cjs')();
  global.window={addEventListener(){},BookStark:{db:{open:name=>name==='nav-auto-history'?automatic:db},files:{
    async read(k){if(!files.has(k))throw Error('file_not_found');return Uint8Array.from(files.get(k));},
    async write(k,bytes){files.set(k,Uint8Array.from(bytes));},
    async copy(src,dest){if(!files.has(src))throw Error('not_found');if(files.has(dest))throw Error('already_exists');const raw=Uint8Array.from(files.get(src));files.set(dest,raw);return {path:dest,is_directory:false,size:raw.length};},
    async list(dir){return [...files.keys()].filter(p=>p.startsWith(dir+'/')).map(path=>({path,is_directory:false}));},
    async remove(k){files.delete(k);}
  }}};
  global.localStorage={getItem:()=>null,setItem(){}};
  global.document={getElementById:id=>id==='syncStatus'?badge:toast,querySelectorAll:()=>[],dispatchEvent(){},
    body:{append(){}},createElement:()=>({setAttribute(){},append(){}})};
  const t=global.setTimeout;global.setTimeout=(...args)=>t(...args).unref();
  const store=await load('app/store.js'), rec=await load('platform/records.js');
  const texts=()=>store.data.notes.map(n=>n.content), host=()=>asRows('notes').filter(r=>r.value).map(r=>r.value.item.content);
  const links=label=>store.commitData({links:store.data.links.map(l=>({...l,title:label}))},label);
  async function firstRead(){const p=store.ensureNotes();await turn();reads.at(-1).g.ok(reads.at(-1).reply);assert.equal(await p,true);}
  const tombstones=()=>calls.flat().filter(r=>r.bucket==='notes'&&r.value===null).length;
  assert.equal(rec.needsNotes(),true);
  switch(workerData) {
    case 'importer': {
      await importCheck(root,store,rec,reads,host);break;
    }
    case 'overlap': {
      const oldRoot=store.data, p=store.ensureNotes(), q=store.ensureNotes();await turn();assert.equal(reads.length,1);
      assert(links('地图库'));assert(links('地图库排序'));await rec.settled();assert.notEqual(store.data,oldRoot);
      reads[0].g.ok(reads[0].reply);assert.deepEqual(await Promise.all([p,q]),[true,true]);assert.deepEqual(texts(),['甲','乙']);
      assert(links('新顺序'));await rec.settled();assert.equal(tombstones(),0);assert.deepEqual(host(),['甲','乙']);break;
    }
    case 'fail': {
      const p=store.ensureNotes();reads[0].g.fail(Error('本地模拟：连接中断'));assert.equal(await p,false);assert(rec.needsNotes());
      assert.equal(store.commitData({notes:[]},'不可提前清空'),false);assert(links('断线期间'));await rec.settled();assert.equal(tombstones(),0);
      const retry=store.ensureNotes();reads[1].g.ok({...reads[1].reply,offline:true});assert(await retry);assert.deepEqual(texts(),['甲','乙']);
      const saved=store.data.notes[1],entry={kind:'notes',id:'trash-b',index:1,item:saved};
      assert(store.commitData({notes:[store.data.notes[0]],trash:[entry]},'回收'));await rec.settled();assert.equal(tombstones(),1);
      assert(store.commitData({notes:[...store.data.notes,saved],trash:[]},'恢复'));await rec.settled();assert.deepEqual(host(),['甲','乙']);
      assert.deepEqual(calls.flat().filter(r=>r.bucket==='notes'&&r.id==='b').map(r=>r.version),[1,2]);break;
    }
    case 'invalid': {
      const bad=store.ensureNotes();reads[0].g.ok({rows:[...reads[0].reply.rows,reads[0].reply.rows[0]]});
      assert.equal(await bad,false);assert(rec.needsNotes());assert(links('仍可改网址'));await rec.settled();assert.equal(tombstones(),0);
      dbRows.splice(dbRows.findIndex(x=>x.bucket==='notes'));await firstRead();assert(!rec.needsNotes());assert.deepEqual(texts(),[]);
      assert(store.commitData({notes:[{id:'c',content:'新建'}]},'保存'));await rec.settled();assert.deepEqual(host(),['新建']);break;
    }
    case 'sync': {
      const p=store.ensureNotes(), old=reads[0];dbRows.find(r=>r.id==='a').value.item.content='合并后的甲';
      const full=rec.refreshSynced(store.data,()=>true);await turn();const outgoing=reads[1];
      outgoing.g.ok(outgoing.reply);assert(await full);old.g.ok(old.reply);assert(await p);assert.deepEqual(texts(),['合并后的甲','乙']);
      assert(links('同步后网址'));await rec.settled();assert.equal(tombstones(),0);break;
    }
    case 'newerRead': {
      const refresh=rec.refreshSynced(store.data,()=>true);await turn();const early=reads[0];
      dbRows.find(r=>r.id==='a').value.item.content='后来读取的甲';
      const hydrate=store.ensureNotes();const later=reads[1];later.g.ok(later.reply);assert(await hydrate);
      early.g.ok(early.reply);assert.equal(await refresh,false);assert.deepEqual(texts(),['后来读取的甲','乙']);
      const retry=rec.refreshSynced(store.data,()=>true);await turn();reads[2].g.ok(reads[2].reply);assert(await retry);
      assert.deepEqual(texts(),host());break;
    }
    case 'writes': {
      await firstRead();const before=rec.refreshSynced(store.data,()=>true);await turn();const old=reads.at(-1);
      const latest=[{...store.data.notes[0],content:'已确认的新甲'},store.data.notes[1]];
      assert(store.commitData({notes:latest},'保存'));await rec.settled();old.g.ok(old.reply);assert.equal(await before,false);
      assert.deepEqual(texts(),host());assert.equal(texts()[0],'已确认的新甲');
      const full1=rec.refreshSynced(store.data,()=>true);await turn();const first=reads.at(-1);
      const full2=rec.refreshSynced(store.data,()=>true);await turn();const last=reads.at(-1);
      last.g.ok(last.reply);assert.equal(await full2,true);first.g.ok(first.reply);assert.equal(await full1,false);break;
    }
    case 'receipts': {
      const a=gate(), b=gate(), c=gate();holdBatches.push(a,b,c);
      assert(links('回执一'));const p=rec.settled();assert(links('回执二'));const q=rec.settled();assert.notEqual(p,q);
      const offline={offlineQueued:true,rows:[]}, online={rows:[],offlineQueued:false};
      b.ok(offline);await turn();assert.equal(calls.length,1);a.ok(online);assert.deepEqual(await p,online);assert.deepEqual(await q,offline);
      assert(links('回执三'));const r=rec.settled(),err=Error('record_conflict');c.fail(err);await assert.rejects(r,e=>e===err);break;
    }
    case 'snapshot': {
      const snapshots=await load('platform/snapshots.js');
      const bad=snapshots.saveWorkspaceSnapshot(store.data,true);await turn();reads.at(-1).g.fail(Error('暂时不可读'));
      await assert.rejects(bad,/暂时不可读/);assert.equal(files.size,0);assert(rec.needsNotes());
      const ok=snapshots.saveWorkspaceSnapshot(store.data,true);await turn();const capture=reads.at(-1);
      assert(links('快照期间改名'));await rec.settled();capture.g.ok(capture.reply);await ok;
      const restored=(await snapshots.readSnapshot(2)).data;assert.deepEqual(restored.notes.map(n=>n.content),['甲','乙']);assert.equal(restored.links[0].title,'快照期间改名');break;
    }
  }
}

async function importCheck(root,store,records,reads,host){
  const vm=require('node:vm'),fs=require('node:fs');
  const el=new Map(),$=id=>{if(!el.has(id))el.set(id,{id,querySelectorAll:()=>[],addEventListener(){},close(){this.open=false;}});return el.get(id);};
  const preview=[],toast=[],noop=()=>{};
  const context=vm.createContext({window:{},document:{addEventListener:noop},Blob,TextEncoder,TextDecoder,
    Uint8Array,Uint16Array,Uint32Array,Int32Array,ArrayBuffer,URL,Date,setTimeout,clearTimeout,console});
  const stubs={
    'features/settings/sync.js':{bindSync:noop},
    'app/defaults.js':{ensureNetworks:()=>{}},
    'platform/records.js':{needsNotes:records.needsNotes,settled:records.settled},
    'features/settings/history.js':{scheduleSnapshot:noop,resumeSnapshots:noop,refreshSnapshots:noop},
    'ui/dom.js':{$,showToast:t=>toast.push(t)},
    'app/store.js':{data:store.data,state:store.state,viewPrefs:store.viewPrefs,saveViewPrefs:noop,commitData:store.commitData,
      restoreData:store.restoreData,acceptRestoredData:store.acceptRestoredData,validateData:store.validateData,ensureNotes:store.ensureNotes,
      readLocalBackupView:()=>{throw Error("unexpected standalone export in hosted restore fixture");}},
    'app/layout.js':{renderAll:noop},'features/settings/drawer.js':{closeSettingsMenu:noop},
    'platform/snapshots.js':{saveWorkspaceSnapshot:noop,readSnapshot:noop},
    'features/settings/merge.js':{mergeData:(a,b)=>({...a,notes:[...a.notes,...b.notes]})},
    'ui/sheet.js':{sheet:(id,title,html)=>{const d=$(id);d.open=true;if(id==='restoreDialog')preview.push(html);return d;},button:()=>''},
    'ui/edit-mode.js':{setEditing:noop},'features/notes/images.js':{imageID:async bytes=>require('node:crypto').createHash('sha256').update(bytes).digest('hex')}
  };
  const cache=new Map();
  function mod(name){
    if(cache.has(name))return cache.get(name);const v=stubs[name];
    const m=v?new vm.SyntheticModule(Object.keys(v),function(){for(const [k,a] of Object.entries(v))this.setExport(k,a);},{context,identifier:name})
      :new vm.SourceTextModule(fs.readFileSync(resolve(root,name),'utf8'),{context,identifier:name});
    cache.set(name,m);return m;
  }
  const ui=mod('features/settings/backup.js'),path=require('node:path').posix;
  await ui.link((s,m)=>mod(path.normalize(path.join(path.dirname(m.identifier),s))));await ui.evaluate();ui.namespace.bindBackup();
  const incoming={...structuredClone(store.data),notes:[{id:'imported',content:'从标准ZIP恢复'}]};
  const zip=await mod('features/settings/archive.js').namespace.pack(incoming);
  const pick=blob=>$('zipInput').onchange({target:{value:'x',files:[blob]}});
  await pick(new Blob([JSON.stringify(incoming)]));assert.match(toast.at(-1),/ZIP/);assert.equal(reads.length,0);
  const wait=async n=>{for(let i=0;i<50&&reads.length<n;i++)await new Promise(r=>setImmediate(r));assert.equal(reads.length,n);};
  const first=pick(zip);await wait(1);assert.equal(preview.length,0);reads[0].g.fail(Error('第一次载入失败'));
  await first;assert.equal(preview.length,0);assert.deepEqual(host(),['甲','乙']);
  const retry=pick(zip);await wait(2);assert.equal(preview.length,0);reads[1].g.ok(reads[1].reply);
  await retry;assert.equal(preview.length,1);assert.match(preview[0],/当前数据<\/p><strong>1 个网址 · 2 条速记/);
  $('replaceData').onclick();$('confirmReplace').onclick();await records.settled();
  assert.deepEqual(host(),['从标准ZIP恢复']);
}
