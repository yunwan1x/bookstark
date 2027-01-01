'use strict';
// node --no-warnings --experimental-vm-modules --test tests/connected_backup_freshness.cjs
// Each tab gets independent actual production ES modules and handlers. Only UI
// layout and the remote/IDB-backed bridge are replaced with a controlled host.
const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const {webcrypto, createHash} = require('node:crypto');
const root = process.env.NAV_PACKAGE || path.resolve(__dirname, '../web');
const noop = () => {}, plain = x => JSON.parse(JSON.stringify(x));
const tick = () => new Promise(ok => setImmediate(ok));
const latch = () => { let go, fail; const wait = new Promise((y,n)=>{go=y;fail=n;});return {wait,go,fail}; };
const settings = {schema:1,envs:[{id:'public',name:'公网'},{id:'lan',name:'内网'}],defaultEnv:'public'};
const note=(id,content,more={})=>({id,content,...more});
const row=(bucket,id,value)=>({bucket,id,version:1,value});
const initial=()=>[row('settings','workspace',settings),row('notes','n1',{rank:0,item:note('n1','原笔记')})];
const key=r=>JSON.stringify([r.bucket,r.id]);
function host(seed=initial()) {
  const h={rows:new Map(),seq:0,epoch:0,images:new Map(),log:[],uploads:[]};
  for(const r of structuredClone(seed))h.rows.set(key(r),{...r,seq:++h.seq});
  h.photo=bytes=>{const id=createHash('sha256').update(bytes).digest('hex');h.images.set(id,bytes);return id;};
  h.ids=()=>[...h.rows.values()].filter(r=>r.bucket==='notes'&&r.value).map(r=>r.id).sort();
  return h;
}
function enableManualFiles(h) {
  const files = new Map(), index = new Map();
  h.manual = {
    files, index,
    read(slot = 'latest') {
      return JSON.parse(Buffer.from(files.get(index.get('manual').value[slot])).toString());
    },
    attach(win) {
      win.BookStark.files = {
        async read(path) { if (!files.has(path)) throw Error('file_not_found'); return files.get(path).slice(); },
        async write(path, bytes) { files.set(path, Uint8Array.from(bytes)); await h.manual.afterStage?.(); return {}; },
        async list() { return [...files.keys()].map(path => ({path,is_directory:false})); },
        async remove(path) { files.delete(path); },
      };
      const open = win.BookStark.db.open;
      win.BookStark.db.open = ns => ns !== 'nav-snapshot-history' ? open(ns) : {
        async get(_bucket,id) { return index.get(id) || null; },
        async batch([row], opts) {
          assert.equal(opts.onlineOnly,true);
          if ((index.get(row.id)?.version || 0) !== row.version) throw Error('record_conflict');
          const next = structuredClone({...row,version:row.version+1});
          index.set(row.id,next); return {rows:[next],offlineQueued:false};
        },
      };
    }
  };
}

async function tab(h,navOnly=false,feed=true) {
  const elements=new Map(), notifications=[], downloads=[], opts={}; let dialogCount=0;
  const el=id=>{if(!elements.has(id)) elements.set(id,{id,value:'',hidden:true,disabled:false,open:false,
    children:[],querySelectorAll:()=>[],addEventListener:noop,setAttribute:noop,append(n){this.children.push(n);},
    close(){this.open=false;},showModal(){this.open=true;}});return elements.get(id);};
  const win={addEventListener:noop,BookStark:{db:{open:()=>({
    async snapshot(bucket){
      if(opts.beforeRead)await opts.beforeRead(bucket);
      const out={offline:!!opts.offline,rows:structuredClone([...h.rows.values()].filter(r=>!bucket||r.bucket===bucket))};
      if(opts.afterRead)await opts.afterRead(out);
      return out;
    },
    changes:feed?async(after,limit)=>{
      if(opts.beforeFeed)await opts.beforeFeed(after,limit);
      if(opts.offline)throw Error('network unavailable');
      const pageSize=Math.min(limit,opts.pageSize||500),all=[...h.rows.values()].filter(r=>r.seq>after).sort((a,b)=>a.seq-b.seq);
      const page={rows:structuredClone(all.slice(0,pageSize)),more:all.length>pageSize,epoch:h.epoch};
      if(opts.afterFeed)await opts.afterFeed(page,after);
      return page;
    }:undefined,
    async batch(incoming,o={}){
      h.log.push({incoming:structuredClone(incoming),options:o});
      if(opts.beforeBatch)await opts.beforeBatch(incoming,o);
      if(opts.offline&&o.onlineOnly)throw Error('network unavailable');
      const staged=new Map(h.rows), receipt=[];
      for(const value of incoming) {
        const k=key(value), exists=staged.get(k), version=exists?.version||0;
        if(version!==value.version)throw Error('record_conflict');
        const successor=structuredClone({...value,version:version+1,seq:++h.seq});
        staged.set(k,successor);receipt.push({bucket:value.bucket,id:value.id,version:version+1});
      }
      h.rows=staged;
      if(opts.afterBatch)await opts.afterBatch(incoming,o);
      return {rows:receipt,offlineQueued:false};
    }
  })},images:{
    async read(id){if(opts.imageRead)await opts.imageRead(id);if(!h.images.has(id))throw Error('image_missing');return h.images.get(id);},
    async write(id,bytes){if(opts.imageWrite)return opts.imageWrite(id,bytes);h.images.set(id,Uint8Array.from(bytes));h.uploads.push(id);},
  }}};
  class URLs extends URL {static createObjectURL(b){return URL.createObjectURL(b);}static revokeObjectURL(k){URL.revokeObjectURL(k);}}
  const doc={addEventListener:noop,dispatchEvent:noop,getElementById:el,querySelector:()=>opts.editorOpen?{}:null,querySelectorAll:()=>[],
    body:{append:noop},createElement(tag){return tag==='a'?{click(){downloads.push(require('node:buffer').resolveObjectURL(this.href));URL.revokeObjectURL(this.href);}}:el('new:'+tag);}};
  if (h.local) delete win.BookStark;
  h.manual?.attach(win);
  const cryptoPort=h.local?{
    randomUUID:webcrypto.randomUUID.bind(webcrypto),getRandomValues:webcrypto.getRandomValues.bind(webcrypto),
    subtle:{digest(...args){return opts.beforeDigest
      ? Promise.resolve(opts.beforeDigest()).then(()=>webcrypto.subtle.digest(...args))
      : webcrypto.subtle.digest(...args);}}
  }:webcrypto;
  const cx=vm.createContext({confirm:message=>{(opts.confirmations??=[]).push(message);return opts.confirm?.(message)??true;},window:win,document:doc,navigator:h.local?{locks:require('./fixtures/local-lock.cjs').lockFor(h.local)}:{},localStorage:h.local||{getItem:k=>k.includes('view_prefs')?JSON.stringify({defaultView:navOnly?'nav':'notes'}):null,setItem:noop},
    sessionStorage:{getItem:()=>null},structuredClone,crypto:cryptoPort,TextEncoder,TextDecoder,Blob,File,URL:URLs,Uint8Array,Uint16Array,Uint32Array,Int32Array,ArrayBuffer,
    setTimeout:()=>0,clearTimeout:noop,console,Event:class{},CustomEvent:class{}});
  const stubs={
    'features/settings/sync.js':{bindSync:noop},'features/settings/drawer.js':{closeSettingsMenu:noop},
    'features/settings/history.js':{scheduleSnapshot:noop,resumeSnapshots:noop,refreshSnapshots:noop},
    'app/layout.js':{renderAll:noop},'ui/edit-mode.js':{setEditing:noop},'vendor/codemirror.js':{WidgetType:class{}},
    'ui/dom.js':{$:el,showToast:x=>notifications.push(x),genId:()=>webcrypto.randomUUID(),esc:String},
    'ui/sheet.js':{sheet(id,title,html){const dlg=el(id);dlg.html=html;dlg.open=true;if(id==='restoreDialog')dialogCount++;return dlg;},button:()=>''}
  },cache=new Map();
  function mod(n){if(cache.has(n))return cache.get(n);const stub=stubs[n], m=stub?new vm.SyntheticModule(Object.keys(stub),function(){for(const [k,v] of Object.entries(stub))this.setExport(k,v);},{context:cx,identifier:n}):new vm.SourceTextModule(fs.readFileSync(path.join(root,n),'utf8'),{context:cx,identifier:n});cache.set(n,m);return m;}
  const entry=mod('features/settings/backup.js');
  await entry.link((s,ref)=>mod(path.posix.normalize(path.posix.join(path.posix.dirname(ref.identifier),s))));
  await entry.evaluate();entry.namespace.bindBackup();
  const store=mod('app/store.js').namespace, records=mod('platform/records.js').namespace, archive=mod('features/settings/archive.js').namespace;
  const save=async(patch,label='fixture')=>{assert(store.commitData(patch,label));await records.settled();};
  const add=async(id,content)=>save({notes:[...store.data.notes,note(id,content)]});
  const download=async()=>{const n=downloads.length;await el('exportZipBtn').onclick();return downloads[n];};
  const pick=async file=>el('zipInput').onchange({target:{value:'file',files:[file]}});
  const replace=async()=>{el('replaceData').onclick();await el('confirmReplace').onclick();await records.settled().catch(noop);await tick();};
  const merge=()=>el('mergeData').onclick();
  return {store,records,archive,el,opts,notifications,save,add,download,pick,replace,merge,preview:()=>el('restoreDialog').html,
    dialogCount:()=>dialogCount,last:()=>notifications.at(-1)};
}

test('stale tab exports complete hosted notes, links, settings, trash and verified image bytes without mutating its live editor',async()=>{
  const h=host(),a=await tab(h),b=await tab(h), bytes=Uint8Array.from([137,80,78,71,2]), id=h.photo(bytes);
  const link={id:'l',title:'外窗新增网址',defaultUrl:'https://example.test/guide'};
  await a.save({links:[link],notes:[...a.store.data.notes,note('n2','图 ![图](attachment://'+id+')',{linkId:'l'})],groupOrder:['工作'],trash:[{id:'t',kind:'notes',item:note('deleted','备份中的回收内容')}]});
  b.el('noteInput').value='未提交的编辑内容';const file=await b.download();assert(file);const x=await b.archive.unpack(file);
  assert.deepEqual(plain(x.data),plain(a.store.data));assert.deepEqual([...x.images.get(id)],[...bytes]);
  assert.equal(b.store.data.notes.length,1);assert.equal(b.el('noteInput').value,'未提交的编辑内容');
  const fresh=await tab(h);assert.deepEqual(plain(x.data),plain((await fresh.archive.unpack(await fresh.download())).data));
});

test('stale and lazy tabs preview the latest complete workspace; replace deletes unknown-to-tab row and survives cold reopen without rewriting retained rows',async()=>{
  for(const lazy of [false,true]) {
    const h=host(),a=await tab(h),b=await tab(h,lazy),archive=await a.download();await a.add('n2','后来保存');
    const n=h.log.length;await b.pick(archive);assert.match(b.preview(),/当前数据<\/p><strong>0 个网址 · 2 条速记/);
    assert.equal(h.log.length,n);await b.replace();assert.match(b.last(),/^已恢复 0 个网址，1 条速记/);
    assert.deepEqual(h.ids(),['n1']);assert.deepEqual(plain((await tab(h)).store.data.notes),plain(a.store.data.notes.slice(0,1)));
    const w=h.log.slice(n);assert.equal(w.length,1);assert.equal(w[0].options.onlineOnly,true);
    assert.deepEqual(w[0].incoming.map(r=>[r.id,r.value]),[['n2',null]]);
  }
});

test('merge preserves an unseen remote record, links and original image; the restored data is immediately editable',async()=>{
  const h=host(),a=await tab(h),b=await tab(h), donor=await tab(host());await a.add('outside','异窗记录');
  const img=h.photo(Uint8Array.from([137,80,78,71,3]));const arch=await b.archive.pack({...plain(donor.store.data),
    links:[{id:'ref',title:'附件指南',defaultUrl:'https://example.test/guide'}],
    notes:[note('incoming','附件 ![图](attachment://'+img+')',{linkId:'ref'})]});
  h.images.clear();await b.pick(arch);assert.match(b.preview(),/1 张原图/);await b.merge();
  assert.match(b.last(),/^已恢复 1 个网址，3 条速记/);assert.deepEqual(h.ids(),['incoming','n1','outside']);
  assert.deepEqual(h.uploads,[img]);assert.equal(b.store.data.notes.find(n=>n.id==='incoming').linkId,'ref');
  const before=h.log.length;await b.add('next','恢复以后正常新增');assert.deepEqual(h.log.slice(before)[0].incoming.map(r=>r.id),['next']);
  assert.deepEqual(plain((await tab(h)).store.data),plain(b.store.data));
});

for(const action of ['merge','replace'])test(action+': changing a confirmed workspace after preview requires a new preview; no write or false success',async()=>{
  const h=host(),a=await tab(h),b=await tab(h),zip=await b.download();await b.pick(zip);await a.add('concurrent','预览时新建');
  const n=h.log.length;await b[action]();assert.equal(n,h.log.length);assert.match(b.last(),/重新预览/);assert.deepEqual(h.ids(),['concurrent','n1']);
  b.el('restoreDialog').close();await b.pick(zip);await b[action]();assert.match(b.last(),/^已恢复/);
});

test('concurrent insert inside commit is retained, visible on cold reopen and specifically warned (not “已恢复”)',async()=>{
  const h=host(),a=await tab(h),b=await tab(h),zip=await a.download();await a.add('old','待覆盖');await b.pick(zip);
  b.opts.beforeBatch=async()=>{b.opts.beforeBatch=null;await a.add('parallel','提交瞬间新增');};
  await b.replace();assert.match(b.last(),/已保留最新内容/);assert.doesNotMatch(b.last(),/^已恢复/);assert.deepEqual(h.ids(),['n1','parallel']);
  assert.deepEqual(plain(b.store.data),(plain((await tab(h)).store.data)));
});

test('same-row update inside atomic CAS is neither erased nor partially overwritten',async()=>{
  const h=host(),a=await tab(h),b=await tab(h),zip=await a.download();await a.add('old','打算覆盖');await b.pick(zip);
  b.opts.beforeBatch=async()=>{b.opts.beforeBatch=null;await a.save({notes:a.store.data.notes.map(n=>n.id==='old'?note('old','同时作了修改'):n)});};
  await b.replace();assert.match(b.last(),/重新预览/);assert.equal((await tab(h)).store.data.notes.find(n=>n.id==='old').content,'同时作了修改');
});

test('export waits for a pending local write; rejected write leaves local attempted edit and no misleading backup',async()=>{
  for(const success of [true,false]){
    const h=host(),a=await tab(h),gate=latch(),started=latch();a.opts.beforeBatch=async()=>{started.go();await gate.wait;};
    const write=a.add('working','正在保存'), noRejection=write.catch(()=>{});await started.wait;
    const exp=a.download();let done=false;exp.then(()=>done=true);await tick();assert.equal(done,false);
    if(success){gate.go();await write;const zip=await exp;assert((await a.archive.unpack(zip)).data.notes.some(n=>n.id==='working'));}
    else {gate.fail(Error('record_conflict'));await noRejection;await assert.rejects(write);assert.equal(await exp,undefined);assert.match(a.last(),/导出失败/);assert.equal(a.store.data.notes.length,2);assert.deepEqual(h.ids(),['n1']);}
  }
});

test('offline/cached and failed reads cannot announce a ZIP or open a stale preview; offline confirmation cannot queue destructive writes',async()=>{
  const h=host(),a=await tab(h),b=await tab(h),zip=await a.download();await a.add('new','远端新笔记');
  b.opts.offline=true;assert.equal(await b.download(),undefined);assert.match(b.last(),/联网/);await b.pick(zip);assert.equal(b.dialogCount(),0);
  b.opts.offline=false;b.opts.beforeRead=()=>{throw Error('暂时不可读');};assert.equal(await b.download(),undefined);assert.match(b.last(),/暂时不可读/);
  delete b.opts.beforeRead;await b.pick(zip);b.opts.beforeBatch=()=>{b.opts.offline=true;};await b.replace();assert.deepEqual(h.ids(),['n1','new']);
  assert.match(b.last(),/未能确认/);assert(h.log.at(-1).options.onlineOnly);
});

test('export invalidated mid-image-read does not download stale data; changes and drafts both survive retry',async()=>{
  const h=host(),a=await tab(h),b=await tab(h),img=h.photo(Uint8Array.from([137,80,78,71,4]));
  await a.add('image','图片 attachment://'+img);
  b.opts.imageRead=async()=>{delete b.opts.imageRead;await a.add('more','导出过程里保存');};
  assert.equal(await b.download(),undefined);assert.match(b.last(),/重新预览/);const good=await b.download();
  assert.equal((await b.archive.unpack(good)).data.notes.length,3);await b.pick(good);b.el('noteInput').value='未完成草稿';const n=h.log.length;
  await b.replace();assert.equal(n,h.log.length);assert.equal(b.el('noteInput').value,'未完成草稿');assert.match(b.last(),/先保存/);
});

test('lost acknowledgement, post-write read failure or unconfirmed image gives an honest outcome; retry starts from the actual remote state',async()=>{
  for(const fault of ['lost','read','image']){
    const h=host(),a=await tab(h),b=await tab(h),img=h.photo(Uint8Array.from([137,80,78,71,5]));
    const zip=await a.archive.pack({...plain(a.store.data),notes:[note('imported','图 attachment://'+img)]});await b.pick(zip);
    if(fault==='image')b.opts.imageWrite=()=>({offlineQueued:true});
    else b.opts.afterBatch=()=>{if(fault==='lost')throw Error('ack lost');b.opts.beforeRead=()=>{throw Error('lost connection');};};
    await b.replace();assert.doesNotMatch(b.last(),/^已恢复/);assert.deepEqual(h.ids(),fault==='image'?['n1']:['imported']);
    delete b.opts.imageWrite;delete b.opts.beforeRead;delete b.opts.afterBatch;
    b.el('restoreDialog').close();await b.pick(zip);await b.replace();assert.match(b.last(),/^已恢复/);
    assert.deepEqual(plain(b.store.data),plain((await tab(h)).store.data));
  }
});


test('native paged feed ignores stale IDB content, follows changed sequence to latest and aborts a reset between pages',async()=>{
  const h=host(), a=await tab(h), b=await tab(h);
  for(const id of ['x','y','z'])await a.add(id,id);
  b.opts.pageSize=2;
  b.opts.afterRead=(out)=>{out.rows=structuredClone(initial());}; // plausible old cached value; direct feed remains authoritative
  let injected=false;
  b.opts.afterFeed=async(page,after)=>{if(!after&&!injected){injected=true;await a.save({notes:a.store.data.notes.map(n=>n.id==='n1'?note('n1','翻页时修改'):n)});}};
  const file=await b.download();assert(file);
  const notes=(await b.archive.unpack(file)).data.notes;assert.equal(notes.length,4);assert.equal(notes.find(n=>n.id==='n1').content,'翻页时修改');
  b.opts.afterFeed=(page,after)=>{if(!after)h.epoch++;};
  assert.equal(await b.download(),undefined);assert.match(b.last(),/工作区已变化/);
});

test('online versioned-snapshot-only hosts still recheck the full vector; invalid or duplicate records fail closed',async()=>{
  const h=host(),a=await tab(h),b=await tab(h,false,false);const zip=await b.download();await a.add('extra','另窗的最新内容');await b.pick(zip);
  assert.match(b.preview(),/2 条速记/);await b.replace();assert.deepEqual(h.ids(),['n1']);assert.match(b.last(),/^已恢复/);
  b.opts.afterRead=snapshot=>snapshot.rows.push(structuredClone(snapshot.rows[0]));
  assert.equal(await b.download(),undefined);assert.match(b.last(),/记录不完整/);
  b.opts.afterRead=snapshot=>{delete snapshot.offline;};
  assert.equal(await b.download(),undefined);assert.match(b.last(),/未能确认在线数据/);
});


test('repeated outside edits on consecutive confirmation attempts never silently delete a changing workspace',async()=>{
  const h=host(), a=await tab(h), b=await tab(h), zip=await b.download();
  for(let i=0;i<3;i++) {
    await b.pick(zip);await a.add('outside-'+i,'保存中 '+i);const n=h.log.length;
    await b.replace();assert.equal(h.log.length,n);assert.match(b.last(),/重新预览/);b.el('restoreDialog').close();
  }
  assert.equal((await tab(h)).store.data.notes.length,4);
  await b.pick(zip);await b.replace();assert.match(b.last(),/^已恢复 0 个网址，1 条速记/);assert.deepEqual(h.ids(),['n1']);
});

test('manual snapshot captures latest confirmed notes and not an old reader or its open draft',async()=>{
  const h=host();enableManualFiles(h);
  const a=await tab(h),b=await tab(h);
  const snap=()=>b.el('saveSnapshotBtn').onclick();
  await snap();
  await a.add('n2','另一个窗口已经保存的笔记');
  b.el('noteInput').value='尚未提交的草稿';
  await snap();
  assert.equal(b.last(),'工作区快照已保存');
  assert.deepEqual(h.manual.read().notes.map(n=>n.id),['n1','n2']);
  assert.deepEqual(h.manual.read('previous').notes.map(n=>n.id),['n1']);
  assert.equal(b.el('noteInput').value,'尚未提交的草稿');
  assert.equal(b.store.data.notes.length,1);
  const previous=plain(h.manual.index.get('manual')), oldFiles=[...h.manual.files.keys()].sort();
  b.opts.offline=true;await snap();assert.equal(b.last(),'工作区快照保存失败');b.opts.offline=false;
  assert.deepEqual(plain(h.manual.index.get('manual')),previous);
  assert.deepEqual([...h.manual.files.keys()].sort(),oldFiles);
  h.manual.afterStage=async()=>{delete h.manual.afterStage;await a.add('late','暂存完成前发生了变更');};
  await snap();assert.equal(b.last(),'工作区快照保存失败');
  assert.deepEqual(plain(h.manual.index.get('manual')),previous);
  assert.deepEqual([...h.manual.files.keys()].sort(),oldFiles);
  assert.equal(b.el('noteInput').value,'尚未提交的草稿');
});

test('clear previews all confirmed rows even in a stale/lazy window, preserves settings and manual history, and cold-opens empty',async()=>{
  for (const lazy of [false,true]) {
    const custom={...settings,groupOrder:['留存分组'],untouched:'settings-marker'};
    const h=host([row('settings','workspace',custom),initial()[1],row('links','l1',{rank:0,item:{id:'l1',title:'分类网址'}}),
      row('trash','t1',{rank:0,item:{id:'t1',kind:'notes',item:note('trash1','回收站笔记')}}),
      row('other','untouched',{example:'different bucket'})]);
    enableManualFiles(h);const a=await tab(h),b=await tab(h,lazy);
    await a.add('n2','别处保存');await a.el('saveSnapshotBtn').onclick();
    const history=plain(h.manual.index.get('manual')),files=[...h.manual.files.keys()];
    const setBefore=structuredClone(h.rows.get(key(row('settings','workspace'))));
    const otherBefore=structuredClone(h.rows.get(key(row('other','untouched'))));
    const n=h.log.length; b.opts.confirm=()=>false;await b.el('clearSamplesBtn').onclick();
    assert.equal(h.log.length,n);assert.deepEqual(h.ids(),['n1','n2']);
    b.opts.confirm=()=>true;await b.el('clearSamplesBtn').onclick();
    assert.match(b.opts.confirmations.at(-1),/1 个网址、2 条速记、回收站 1 项/);
    assert.equal(b.last(),'已清空网址、速记和回收站');assert.equal(h.log.length,n+1);
    assert.equal(h.log.at(-1).options.onlineOnly,true);
    assert.deepEqual(h.log.at(-1).incoming.map(r=>[r.bucket,r.id,r.value]).sort(),
      [['notes','n1',null],['notes','n2',null],['links','l1',null],['trash','t1',null]].sort());
    const cold=(await tab(h)).store.data;assert.deepEqual([cold.links.length,cold.notes.length,cold.trash.length],[0,0,0]);
    assert.deepEqual(h.rows.get(key(row('settings','workspace'))),setBefore);
    assert.deepEqual(h.rows.get(key(row('other','untouched'))),otherBefore);
    assert.deepEqual(plain(h.manual.index.get('manual')),history);assert.deepEqual([...h.manual.files.keys()],files);
  }
});

test('clear refuses changed previews and preserves the unconfirmed concurrent insert after preflight; no destructive retry',async()=>{
  for(const feed of [true,false]) {
    const h=host(),a=await tab(h),b=await tab(h,false,feed),clear=()=>b.el('clearSamplesBtn').onclick();
    b.opts.confirm=()=>{ b.opts.beforeRead=async()=>{delete b.opts.beforeRead; await a.add('earlier','确认后、最终检查前新增');};return true;};
    await clear();assert.deepEqual(h.ids(),['earlier','n1']);assert.match(b.last(),/重新确认/);
    assert(!h.log.some(w=>w.incoming.some(r=>r.value===null)));
    b.opts.confirm=()=>true;
    b.opts.beforeBatch=async()=>{delete b.opts.beforeBatch;await a.add('later','最终检查后新增');};
    await clear();
    assert.match(b.last(),/新变化.*1 条速记/);assert.doesNotMatch(b.last(),/已清空/);
    assert.deepEqual(h.ids(),['later']);assert.deepEqual(plain(b.store.data.notes.map(n=>n.id)),['later']);
    assert.deepEqual(plain((await tab(h)).store.data.notes.map(n=>n.id)),['later']);
    assert.equal(h.log.filter(w=>w.incoming.some(r=>r.value===null)).length,1);
    assert.equal(b.opts.confirmations.length,2);
  }
});

test('clear never claims success on read/write denial or a lost receipt and blocks an active editor',async()=>{
  for(const fault of ['read','write','lost','editor','draft']) {
    const h=host(),b=await tab(h),clear=()=>b.el('clearSamplesBtn').onclick();
    if(fault==='read')b.opts.offline=true;
    if(fault==='write')b.opts.beforeBatch=()=>{throw Error('forbidden');};
    if(fault==='lost')b.opts.afterBatch=()=>{throw Error('lost acknowledgement');};
    if(fault==='editor')b.opts.editorOpen=true;
    if(fault==='draft')b.el('noteInput').value='未提交的文字';
    await clear();
    assert.doesNotMatch(b.last(),/已清空/);
    assert.match(b.last(),/未能确认清空|请先保存/);
    assert.deepEqual(h.ids(),fault==='lost'?[]:['n1']);
    assert.equal(h.log.length,['write','lost'].includes(fault)?1:0);
    if(fault==='draft')assert.equal(b.el('noteInput').value,'未提交的文字');
  }
});

test('clear does not overwrite a same-row update during CAS or automatically repeat an uncertain write',async()=>{
  for(const fault of ['changed','readback']) {
    const h=host(), a=await tab(h),b=await tab(h);
    if(fault==='changed')b.opts.beforeBatch=async()=>{
      delete b.opts.beforeBatch;
      await a.save({notes:[note('n1','确认后对同一条的更新')]});
    };
    else b.opts.afterBatch=()=>{b.opts.beforeRead=()=>{throw Error('readback denied');};};
    await b.el('clearSamplesBtn').onclick();
    assert.doesNotMatch(b.last(),/已清空/);
    assert.match(b.last(),fault==='changed'?/重新确认/:/未能确认/);
    const fresh=(await tab(h)).store.data;
    assert.deepEqual(plain(fresh.notes.map(n=>n.content)),fault==='changed'?['确认后对同一条的更新']:[]);
    assert.equal(h.log.filter(w=>w.incoming.some(r=>r.value===null)).length,1);
  }
});

test('standalone clear retains its Web Lock and strict stale-view rejection, fresh retry can clear',async()=>{
  const items=new Map(),workspace='bookstark_nav_notes_v1';
  const local={getItem:k=>items.get(k)??null,setItem:(k,v)=>items.set(k,String(v))};
  local.setItem(workspace,JSON.stringify({...settings,links:[],notes:[note('n1','初始')],trash:[]}));
  const h={local};const a=await tab(h),b=await tab(h);
  assert(await a.store.commitData({notes:[...a.store.data.notes,note('n2','另一窗口保存')]},'fixture'));
  await b.el('clearSamplesBtn').onclick();
  assert.match(b.last(),/另一窗口/);assert.deepEqual(JSON.parse(local.getItem(workspace)).notes.map(n=>n.id),['n1','n2']);
  const c=await tab(h);await c.el('clearSamplesBtn').onclick();
  assert.equal(c.last(),'已清空网址、速记和回收站');assert.equal(JSON.parse(local.getItem(workspace)).notes.length,0);
});

// Standalone export uses the actual production store/backup/archive handlers.
// A shared synthetic Storage and its real lock contract let us test old tabs and
// deterministic writes during crypto digest without touching a user's notebook.
function standaloneBackupFixture() {
  const workspace='bookstark_nav_notes_v1';
  const original={...settings,links:[],notes:[note('n1','初始')],trash:[]};
  const items=new Map([[workspace,JSON.stringify(original)],['separate-draft','未提交的独立草稿']]);
  const writes=[];
  const local={failRead:false,getItem(k){if(k===workspace&&this.failRead)throw Error('blocked storage read');return items.get(k)??null;},
    setItem(k,v){writes.push([k,String(v)]);items.set(k,String(v));}};
  return {workspace,original,items,writes,local};
}

test('standalone old window ZIP exports confirmed durable workspace without refreshing the live editor or writing storage',async()=>{
  const f=standaloneBackupFixture(), h={local:f.local}, a=await tab(h),b=await tab(h);
  const stale=b.store.data, before=plain(stale);
  b.el('settingsMenu').open=true;b.el('noteInput').value='尚未提交的草稿';
  assert(await a.store.commitData({notes:[...a.store.data.notes,note('n2','另窗已经保存')],
    links:[{id:'l',title:'网址',defaultUrl:'https://example.test/'}],groupOrder:['工作'],
    trash:[{id:'t',kind:'notes',item:note('removed','回收内容')}],envs:[...a.store.data.envs,{id:'qa',name:'合成环境'}],defaultEnv:'qa'},'fixture'));
  const durable=JSON.parse(f.items.get(f.workspace)), entries=[...f.items], writes=f.writes.length;
  const zip=await b.download();assert(zip);assert.equal(b.last(),'已导出 ZIP 备份');
  assert.deepEqual(plain((await b.archive.unpack(zip)).data),durable);
  assert.deepEqual(durable.notes.map(n=>n.id),['n1','n2']);
  assert.equal(b.store.data,stale);assert.deepEqual(plain(b.store.data),before);
  assert.equal(b.el('noteInput').value,'尚未提交的草稿');
  assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
  const fresh=await tab(h), comparison=await fresh.download();assert(comparison);
  assert.deepEqual(plain((await fresh.archive.unpack(comparison)).data),durable);
  assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
});

test('standalone ZIP fails closed after storage is removed, damaged, structurally invalid, duplicated or inaccessible',async()=>{
  for(const fault of ['removed','json','shape','duplicate','read-denied']){
    const f=standaloneBackupFixture(),b=await tab({local:f.local}), old=b.store.data, view=plain(old);
    b.el('noteInput').value='仍在编辑';
    if(fault==='removed')f.items.delete(f.workspace);
    if(fault==='json')f.items.set(f.workspace,'{broken');
    if(fault==='shape')f.items.set(f.workspace,JSON.stringify({...f.original,notes:null}));
    if(fault==='duplicate')f.items.set(f.workspace,JSON.stringify({...f.original,notes:[note('n1','甲'),note('n1','乙')]}));
    if(fault==='read-denied')f.local.failRead=true;
    const entries=[...f.items], writes=f.writes.length;
    assert.equal(await b.download(),undefined,fault);assert.match(b.last(),/^导出失败：无法读取本机已保存的完整数据/,fault);
    assert.equal(b.el('exportZipBtn').disabled,false);assert.equal(b.store.data,old);assert.deepEqual(plain(old),view);
    assert.equal(b.el('noteInput').value,'仍在编辑');assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
  }
});

test('standalone ZIP never waits for a pending write lock or includes uncommitted notes; later export sees the commit',async()=>{
  const f=standaloneBackupFixture(),h={local:f.local},a=await tab(h),b=await tab(h),start=latch(),release=latch();
  const lock=require('./fixtures/local-lock.cjs').lockFor(f.local);
  const held=lock.request(f.workspace+':write',async()=>{start.go();await release.wait;});
  await start.wait;
  const edit=a.store.commitData({notes:[...a.store.data.notes,note('pending','尚未提交')]},'fixture');
  try {
    const entries=[...f.items], writes=f.writes.length;
    const zip=await b.download();assert(zip);assert.equal(b.last(),'已导出 ZIP 备份');
    assert.deepEqual(plain((await b.archive.unpack(zip)).data.notes),f.original.notes);
    assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
  } finally { release.go();await held;await edit; }
  const durable=JSON.parse(f.items.get(f.workspace));assert.deepEqual(durable.notes.map(n=>n.id),['n1','pending']);
  const entries=[...f.items], writes=f.writes.length;
  const zip=await b.download();assert(zip);assert.deepEqual(plain((await b.archive.unpack(zip)).data),durable);
  assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
});

test('standalone ZIP rejects a commit, removal, damage or read denial during actual packing rather than announcing stale success',async()=>{
  for(const fault of ['commit','removed','damaged','read-denied']){
    const f=standaloneBackupFixture(),h={local:f.local},a=await tab(h),b=await tab(h),old=b.store.data,view=plain(old);
    b.el('noteInput').value='未提交';
    const entered=latch(),release=latch();b.opts.beforeDigest=()=>{entered.go();return release.wait;};
    const exporting=b.download();await entered.wait;
    try {
      if(fault==='commit')assert(await a.store.commitData({notes:[...a.store.data.notes,note('later','打包中已保存')]},'fixture'));
      if(fault==='removed')f.items.delete(f.workspace);
      if(fault==='damaged')f.items.set(f.workspace,'{broken');
      if(fault==='read-denied')f.local.failRead=true;
    } finally {release.go();}
    const entries=[...f.items], writes=f.writes.length;
    assert.equal(await exporting,undefined,fault);delete b.opts.beforeDigest;
    assert.match(b.last(),/^导出失败：本机数据在导出期间已变化或无法确认，请重新导出/,fault);
    assert.equal(b.el('exportZipBtn').disabled,false);assert.equal(b.store.data,old);assert.deepEqual(plain(old),view);
    assert.equal(b.el('noteInput').value,'未提交');assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
    if(fault==='commit'){
      const durable=JSON.parse(f.items.get(f.workspace)),zip=await b.download();assert(zip);
      assert.deepEqual(plain((await b.archive.unpack(zip)).data),durable);
      assert.deepEqual([...f.items],entries);assert.equal(f.writes.length,writes);
    }
  }
});
