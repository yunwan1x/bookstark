'use strict';
// node --experimental-vm-modules --test tools/nav-notes/tests/auto_snapshot_generations.cjs
// All workspaces/accounts, failures, files and images are isolated in memory.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm');
const fs=require('node:fs'),path=require('node:path'),{webcrypto,createHash}=require('node:crypto');
const root=path.resolve(process.env.NAV_PACKAGE||path.join(__dirname,'../web'));
const bytes=val=>Buffer.from(JSON.stringify(val)),hash=b=>createHash('sha256').update(b).digest('hex');
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==','base64'),img=hash(png);
const time=1746000000000,clone=structuredClone,wait=()=>{let go;const p=new Promise(r=>{go=r;});return {p,go};};
const text=i=>'例会版本 '+i+'\n'+'项目进度、分工、下周安排。'.repeat(35)+'\n![记录照片](attachment://'+img+')';
const plain=i=>({schema:1,envs:[{id:'public',name:'公网'}],defaultEnv:'public',siteTitle:'一周安排',
  notes:[{id:'meeting',content:text(i),linkId:'course'},{id:'memo2',content:'试验样本固定速记'}],
  links:[{id:'course',title:'课程资料',defaultUrl:'https://example.invalid/kit'}],
  trash:[{id:'trash1',kind:'notes',item:{id:'old',content:'旧速记'}}]});
const legacySlot=i=>'backups/nav-notes-auto-'+(i-2)+'.json';
const oldShard=b=>'backups/parts/'+hash(b)+'.json';
function legacyFixture(h,slot,v,sharded) {
  const data=plain(v),sf=time+v;
  if(!sharded){h.files.set(legacySlot(slot),bytes({...data,snapshotTime:sf}));return;}
  const {notes,links,trash,...settings}=data,groups={notes,links,trash},parts={},counts={};
  for(const [k,list] of Object.entries(groups)){
    const raw=bytes(list.map((item,rank)=>({item,rank})));h.files.set(oldShard(raw),raw);
    parts[k+'-0-0']=hash(raw);counts[k]=list.length;
  }
  h.files.set(legacySlot(slot),bytes({format:'nav-shards-1',snapshotTime:sf,settings,parts,counts}));
}
function host(){
  const h={files:new Map(),images:new Map([[img,png]]),rows:new Map(),log:[],clock:time+100,hook:null};
  const get=(ns,key)=>h.rows.get(ns+'|history|'+key);
  h.head=()=>get('nav-auto-history','head');h.guard=()=>get('nav-auto-history','activity');
  async function hit(page,op,key,extra){h.log.push([page,op,key]);return h.hook?.({page,op,key,extra},h);}
  h.ports=page=>({addEventListener(){},BookStark:{
    files:{
      async read(k){const stale=await hit(page,'read',k);if(stale instanceof Uint8Array)return stale;if(!h.files.has(k))throw Error('file_not_found');return new Uint8Array(h.files.get(k));},
      async write(k,v){await hit(page,'write',k,v);h.files.set(k,Buffer.from(v));return await hit(page,'wrote',k,v);},
      async copy(src,dest){await hit(page,'copy',src,dest);assert.equal(path.posix.dirname(src),path.posix.dirname(dest));
        if(!h.files.has(src))throw Error('not_found');if(h.files.has(dest))throw Error('already_exists');
        const b=Buffer.from(h.files.get(src));h.files.set(dest,b);const override=await hit(page,'copied',src,dest);
        return override||{path:dest,is_directory:false,size:b.length};},
      async list(dir){await hit(page,'list',dir);return Array.from(h.files.keys()).filter(p=>p.startsWith(dir+'/')&&!p.slice(dir.length+1).includes('/')).map(path=>({path,is_directory:false}));},
      async remove(k){await hit(page,'remove',k);h.files.delete(k);},
    },
    images:{async read(id){assert(h.images.has(id));return new Uint8Array(h.images.get(id));}},
    db:{open(ns){assert(['nav-auto-history','nav-snapshot-history','nav-notes'].includes(ns));return {
      async get(b,id){await hit(page,'get '+ns,id);return clone(h.rows.get(ns+'|'+b+'|'+id)||null);},
      async snapshot(b){const override=await hit(page,'snapshot '+ns,b);if(override)return override;return {rows:clone(Array.from(h.rows.entries()).filter(([k,r])=>k.startsWith(ns+'|')&&(!b||r.bucket===b)).map(([,v])=>v)),offline:false};},
      async batch(ops,options){
        if(ns!=='nav-notes')assert.equal(options.onlineOnly,true);
        const op0=ops[0];await hit(page,'batch '+ns,op0.id,op0.value);
        const out=ops.map(r=>{const k=ns+'|'+r.bucket+'|'+r.id,prior=h.rows.get(k);
          if(r.version!==(prior?.version||0)){
            if(prior?.version===r.version+1&&JSON.stringify(prior.value)===JSON.stringify(r.value))return [k,prior];
            throw Error('record_conflict');
          }
          return [k,{...clone(r),version:r.version+1}];});
        for(const [k,r] of out)h.rows.set(k,r);
        const override=await hit(page,'committed '+ns,op0.id,op0.value);
        return override||{rows:out.map(([,r])=>({bucket:r.bucket,id:r.id,version:r.version}))};
      }
    };}}
  }});
  return h;
}
async function page(h,label,{records=true,wallOffset=0}={}){
  const window=h.ports(label), DateNow=class extends Date{static now(){return h.clock+wallOffset;}};
  const context=vm.createContext({window,Date:DateNow,performance:{now:()=>h.clock-time},crypto:webcrypto,TextEncoder,TextDecoder,Uint8Array,structuredClone,setTimeout,clearTimeout,
    Blob,document:{getElementById(){return null;},dispatchEvent(){},createElement(){return {append(){},setAttribute(){}};},body:{append(){}}},
    CustomEvent:class{constructor(s,d){this.type=s;this.detail=d.detail;}}});
  const mods=new Map();function mod(s){if(!mods.has(s))mods.set(s,s==='vendor/codemirror.js' ? new vm.SyntheticModule(['WidgetType'],function(){this.setExport('WidgetType',class{});},{context,identifier:s}) : new vm.SourceTextModule(fs.readFileSync(path.join(root,s),'utf8'),{context,identifier:s}));return mods.get(s);}
  const entry=mod('platform/snapshots.js');await entry.link((s,m)=>mod(path.posix.normalize(path.posix.join(path.posix.dirname(m.identifier),s))));await entry.evaluate();
  const snaps=entry.namespace, rec=mod('platform/records.js').namespace;
  if(records)await rec.openRecords(plain(0),x=>x,false);
  async function save(i){
    h.clock++;
    const d=plain(i);
    if(records){rec.persist(()=>d,'合成保存');await rec.settled();}
    return snaps.saveWorkspaceSnapshot(d,true);
  }
  async function archive(){const m=mod('features/settings/archive.js');await m.link((s,p)=>mod(path.posix.normalize(path.posix.join(path.posix.dirname(p.identifier),s))));await m.evaluate();return m.namespace;}
  return {snaps,rec,save,archive};
}
const gen=/^backups\/auto-v2-[a-f\d]{32}\/v\d+-[a-f\d]{32}-([mb])-[a-f\d]{64}\.json$/;
const filesOf=(h,type)=>Array.from(h.files.keys()).filter(p=>p.match(gen)?.[1]===type);
function census(h){
  const entries=h.head().value.entries,live=new Set();
  for(const e of entries){live.add(e.file);const doc=JSON.parse(h.files.get(e.file));
    if(doc.format==='nav-shards-2')Object.values(doc.parts).forEach(x=>live.add(x));}
  return {m:filesOf(h,'m').length,b:filesOf(h,'b').length,orphan:[...filesOf(h,'m'),...filesOf(h,'b')].filter(p=>!live.has(p)),live};
}
async function visible(p){
  const v=await p.snaps.availableSnapshots();assert(!v.partial);
  const a=await Promise.all(Array.from(v).filter(x=>x.slot>=2).map(async x=>Number((await p.snaps.readSnapshot(x.slot)).data.notes[0].content.match(/^例会版本 (\d+)/)[1])));
  return a.sort((x,y)=>x-y);
}
function once(h,op,match,act){
  h.hook=async ev=>{if(ev.op===op&&match(ev.key,ev)){h.hook=null;return await act(ev);}};
}
test('18 rotations reuse unchanged shards, keep exactly the latest five recoverable complete notes/photos, and no unreferenced managed body files',async()=>{
  const h=host(),p=await page(h,'A');
  for(let i=1;i<=18;i++){assert.equal((await p.save(i)).cleanupPending,false);if(i>=5)assert.equal(census(h).orphan.length,0);}
  const before=census(h),pointer=h.head().version;
  assert.equal(before.m,5);assert.equal(before.b,8); // 5 changing note bodies + static note, links, trash
  assert.deepEqual(await visible(p),[14,15,16,17,18]);
  const recent=(await p.snaps.readSnapshot(h.head().value.entries.at(-1).slot)).data;
  assert.deepEqual(clone(recent),plain(18));
  assert.deepEqual(Buffer.from(await h.ports('K').BookStark.images.read(recent.notes[0].content.match(/attachment:\/\/([a-f0-9]+)/)[1])),png);
  h.log.length=0;await p.save(18);assert.equal(h.head().version,pointer);assert(!h.log.some(x=>x[1]==='write'));assert.equal(census(h).orphan.length,0);
});
test('the old newest slot times out rather than becoming a vacancy: migration publishes nothing; retry keeps versions 3–7, preserving old full and sharded files',async()=>{
  const h=host(),p=await page(h,'A');for(const [i,v] of [6,2,3,4,5].entries())legacyFixture(h,i+2,v,i%2===0);
  const originals=new Map(h.files);once(h,'copy',k=>k===legacySlot(2),()=>{throw Error('File request timed out');});
  await assert.rejects(p.save(7),/timed out/);assert.equal(h.head(),undefined);
  assert(!h.log.some(x=>['write','remove'].includes(x[1])));assert.deepEqual(await visible(p),[2,3,4,5,6]);
  await p.save(7);assert.deepEqual(await visible(p),[3,4,5,6,7]);
  for(const [k,b] of originals)assert.deepEqual(h.files.get(k),b);
  assert.equal(census(h).orphan.length,0);
});
test('a transient read of the current indexed manifest leaves every pointer unchanged and all five listed; successful retry then rotates only the oldest',async()=>{
  const h=host(),p=await page(h,'A');for(let i=1;i<=6;i++)await p.save(i);
  const before=clone(h.head());h.log.length=0;
  once(h,'read',k=>k===before.value.entries.at(-1).file,()=>{throw Error('temporarily unavailable');});
  await assert.rejects(p.save(7),/temporarily/);assert.deepEqual(h.head(),before);assert(!h.log.some(x=>x[1]==='write'||x[1]==='remove'));
  assert.deepEqual(await visible(p),[2,3,4,5,6]);await p.save(7);assert.deepEqual(await visible(p),[3,4,5,6,7]);
});
for(const [tag,op,match,act] of [
  ['body write rejects','write',k=>k.match(gen)?.[1]==='b',()=>{throw Error('write failed');}],
  ['body wrote but response lost','wrote',k=>k.match(gen)?.[1]==='b',()=>{throw Error('write response lost');}],
  ['staging returns offline-queued','wrote',k=>k.match(gen)?.[1]==='b',()=>({offlineQueued:true})],
  ['staged contents truncated before verification','wrote',k=>k.match(gen)?.[1]==='b',({key},h)=>{h.files.set(key,Buffer.from('[{}]'));}],
  ['manifest write rejects','write',k=>k.match(gen)?.[1]==='m',()=>{throw Error('manifest error');}],
  ['directory CAS rejects before storing','batch nav-auto-history',k=>k==='head',()=>{throw Error('head unavailable');}],
])test(tag+' never replaces accepted history; a later successful save prunes its stage',async()=>{
  const h=host(),p=await page(h,'A');for(let i=1;i<=5;i++)await p.save(i);const old=clone(h.head());h.log.length=0;
  once(h,op,match,e=>act(e,h));await assert.rejects(p.save(6));assert.deepEqual(h.head(),old);assert(!h.log.some(x=>x[1]==='remove'));
  assert.deepEqual(await visible(p),[1,2,3,4,5]);await p.save(7);assert.deepEqual(await visible(p),[2,3,4,5,7]);assert.deepEqual(census(h).orphan,[]);
});
test('lost CAS acknowledgement uses online readback of this unique manifest only; if readback is unavailable caller never claims success',async()=>{
  const h=host(),a=await page(h,'A');await a.save(1);
  once(h,'committed nav-auto-history',k=>k==='head',()=>{throw Error('lost ack');});
  await a.save(2);assert.deepEqual(await visible(a),[1,2]);
  once(h,'committed nav-auto-history',k=>k==='head',()=>{
    once(h,'get nav-auto-history',k=>k==='head',()=>{throw Error('readback offline');});throw Error('lost ack');});
  await assert.rejects(a.save(3),/lost ack/);assert.deepEqual(await visible(a),[1,2,3]);
});
test('two isolated page runtimes: when A has staged a body but has not published, B may win CAS but cannot remove A’s pending file or old versions',async()=>{
  const h=host(),a=await page(h,'A');for(let i=1;i<=5;i++)await a.save(i);
  const entered=wait(),resume=wait();let staged;
  h.hook=async e=>{if(e.page==='A'&&e.op==='wrote'&&e.key.match(gen)?.[1]==='b'&&!staged){staged=e.key;entered.go();await resume.p;}};
  h.log.length=0;const pending=a.save(6);await entered.p;
  const b=await page(h,'B',{wallOffset:3*86400000});assert.equal((await b.save(7)).cleanupPending,true);assert(h.files.has(staged));assert(!h.log.some(x=>x[1]==='remove'));
  resume.go();await assert.rejects(pending,/record_conflict/);assert.deepEqual(await visible(b),[2,3,4,5,7]);
  await b.save(8);assert(!h.files.has(staged));assert.deepEqual(census(h).orphan,[]);
});
test('a reader can finish the ORIGINAL selected text and photo while a second page rotates it out of all five slots; cleanup waits until the read ends',async()=>{
  const h=host(),a=await page(h,'A');for(let i=1;i<=5;i++)await a.save(i);
  const oldest=h.head().value.entries[0], oldParts=Object.values(JSON.parse(h.files.get(oldest.file)).parts),entered=wait(),resume=wait();let blocked=false;
  h.log.length=0;h.hook=async e=>{if(e.page==='reader'&&e.op==='read'&&oldParts.includes(e.key)&&!blocked){blocked=true;entered.go();await resume.p;}};
  const r=await page(h,'reader',{records:false}), reading=r.snaps.readSnapshot(oldest.slot);await entered.p;
  for(let i=6;i<=11;i++)assert.equal((await a.save(i)).cleanupPending,true);
  assert(h.files.has(oldest.file)&&oldParts.every(k=>h.files.has(k)));assert(!h.log.some(x=>x[1]==='remove'));
  resume.go();assert.deepEqual(clone((await reading).data),plain(1));assert.deepEqual(await visible(a),[7,8,9,10,11]);
  assert.equal((await a.save(11)).cleanupPending,false);assert(!h.files.has(oldest.file));assert.deepEqual(census(h).orphan,[]);
});
test('a sweep failure does not undo a confirmed new snapshot; the same content retries cleanup without another version or user/manual/legacy deletion',async()=>{
  const h=host(),a=await page(h,'A');for(let i=1;i<=5;i++)await a.save(i);
  const scope=h.head().value.scope,manualFile='backups/nav-notes-snapshot.json',unrelated='backups/auto-v2-'+scope+'/user-notes.json',legacyBody='backups/parts/'+'d'.repeat(64)+'.json';
  for(const f of [manualFile,unrelated,legacyBody])h.files.set(f,bytes({...plain(44),snapshotTime:44}));
  h.hook=e=>{if(e.op==='remove')throw Error('cleanup unavailable');};assert.equal((await a.save(6)).cleanupPending,true);
  assert.deepEqual(await visible(a),[2,3,4,5,6]);assert(census(h).orphan.length>0);h.hook=null;
  const pointer=h.head().version;assert.equal((await a.save(6)).cleanupPending,false);assert.equal(h.head().version,pointer);
  assert.deepEqual(census(h).orphan,[]);assert.deepEqual(clone((await a.snaps.readSnapshot(0)).data),plain(44));
  assert([manualFile,unrelated,legacyBody].every(k=>h.files.has(k)));
});
test('legacy corrupted or unreadable sharded bodies fail closed rather than silently importing an incomplete automatic history',async()=>{
  const h=host(),p=await page(h,'A');legacyFixture(h,2,1,true);
  const m=JSON.parse(h.files.get(legacySlot(2))),f='backups/parts/'+m.parts['notes-0-0']+'.json';
  h.files.set(f,bytes([]));await assert.rejects(p.save(2),/Damaged/);assert.equal(h.head(),undefined);assert.equal(filesOf(h,'m').length,0);
});
test('manual CAS writes and restores unchanged while automatic history rolls over many times',async()=>{
  const h=host(),a=await page(h,'A');await a.snaps.saveWorkspaceSnapshot(plain(81));await a.snaps.saveWorkspaceSnapshot(plain(82));
  const old=clone(h.rows.get('nav-snapshot-history|snapshots|manual'));
  for(let i=1;i<=10;i++)await a.save(i);
  assert.deepEqual(h.rows.get('nav-snapshot-history|snapshots|manual'),old);
  assert.deepEqual(clone((await a.snaps.readSnapshot(0)).data),plain(82));assert.deepEqual(clone((await a.snaps.readSnapshot(1)).data),plain(81));
});
test('restored link/note/trash round-trips through the actual ZIP writer and importer with the original PNG, and a corrupt original is rejected',async()=>{
  const h=host(),p=await page(h,'A');await p.save(1);await p.save(2);const restored=(await p.snaps.readSnapshot(2)).data;
  const zip=await p.archive(),item=await zip.unpack(await zip.pack(restored));
  assert.deepEqual(clone(item.data),plain(1));assert.equal(item.images.size,1);assert.deepEqual(Buffer.from(item.images.get(img)),png);
  h.images.set(img,Buffer.from('bad'));await assert.rejects(zip.pack(restored),/图片不完整/);
});
test('file-only older clients can restore untouched legacy history; without an atomic host they cannot destructively publish or clean it',async()=>{
  const h=host();legacyFixture(h,2,2,true);const get=h.ports.bind(h);h.ports=label=>{const w=get(label);delete w.BookStark.db;return w;};
  const p=await page(h,'A',{records:false});assert.deepEqual(clone((await p.snaps.readSnapshot(2)).data),plain(2));
  h.log.length=0;await assert.rejects(p.save(3),/工作区/);assert(!h.log.some(x=>['write','remove'].includes(x[1])));
});
test('offline history reads complete verified cached bytes without writes; missing cached bytes cannot partially restore or change any pointer',async()=>{
  const h=host(),a=await page(h,'A');await a.save(1);const first=clone(h.head()),entry=first.value.entries[0],known=Object.values(JSON.parse(h.files.get(entry.file)).parts)[0];let unreadable=false;
  h.hook=e=>{
    if(e.op==='get nav-auto-history')throw Error('offline');
    if(e.op==='snapshot nav-auto-history')return {rows:[clone(first)],offline:true};
    if(e.op==='read'&&e.key===known&&unreadable)throw Error('offline_unavailable');
  };
  h.log.length=0;assert.deepEqual(clone((await a.snaps.readSnapshot(entry.slot)).data),plain(1));unreadable=true;
  await assert.rejects(a.snaps.readSnapshot(entry.slot),/offline_unavailable/);
  assert.deepEqual(h.head(),first);assert(!h.log.some(x=>['write','remove','batch nav-auto-history'].includes(x[1])));
});
test('expired suspended writer cannot publish over a later commit after the same unchanged lease was observed for the full interval',async()=>{
  const h=host(),a=await page(h,'A');await a.save(1);const started=wait(),resume=wait();let stage;
  h.hook=async e=>{if(!stage&&e.page==='A'&&e.op==='wrote'&&e.key.match(gen)?.[1]==='b'){stage=e.key;started.go();await resume.p;}};
  const pause=a.save(2);await started.p;
  const b=await page(h,'B',{wallOffset:-3*86400000});assert.equal((await b.save(3)).cleanupPending,true);assert(h.files.has(stage));
  h.clock+=11*60*1000;assert.equal((await b.save(4)).cleanupPending,false);assert(!h.files.has(stage));
  resume.go();await assert.rejects(pause,/expired/);assert.deepEqual(await visible(b),[1,3,4]);assert.deepEqual(census(h).orphan,[]);
});
test('an old undated full JSON snapshot remains restorable after migrating without a fabricated recent timestamp',async()=>{
  const h=host(),a=await page(h,'A');h.files.set(legacySlot(2),bytes(plain(1)));assert.deepEqual(clone((await a.snaps.readSnapshot(2)).data),plain(1));
  await a.save(2);const first=h.head().value.entries[0];assert.equal(first.time,0);assert.deepEqual(clone((await a.snaps.readSnapshot(first.slot)).data),plain(1));
});
test('listing a temporarily unreadable legacy directory indicates an incomplete list, not “no snapshots”; separate manual history is still shown',async()=>{
  const h=host(),a=await page(h,'A');legacyFixture(h,2,2,true);await a.snaps.saveWorkspaceSnapshot(plain(77));
  once(h,'read',k=>k===legacySlot(2),()=>{throw Error('File request timed out');});
  const incomplete=await a.snaps.availableSnapshots();assert.equal(incomplete.partial,true);assert(incomplete.some(e=>e.slot===0));
  const good=await a.snaps.availableSnapshots();assert(!good.partial);assert(good.some(e=>e.slot===2));
});
test('a mutable GET serving cached V2 cannot stand in for the online V6 when importing; five frozen snapshots remain complete without any legacy shards',async()=>{
  const h=host(),a=await page(h,'A');for(const [i,v] of [6,2,3,4,5].entries())legacyFixture(h,i+2,v,i%2===0);
  h.hook=e=>{if(e.op==='read'&&e.key===legacySlot(2))return new Uint8Array(bytes({...plain(2),snapshotTime:time+2}));};
  // A user previewing an old immutable-unaware installation can see its cached V2.
  assert.equal((await a.snaps.readSnapshot(2)).data.notes[0].content,text(2));h.log.length=0;
  await a.save(7);assert(!h.log.some(x=>x[1]==='read'&&/^backups\/nav-notes-auto-\d\.json$/.test(x[2])));
  assert.equal(h.log.filter(x=>x[1]==='copy').length,10);
  for(const k of [...h.files.keys()])if(k.startsWith('backups/parts/'))h.files.delete(k); // synthetic external loss AFTER migration
  assert.deepEqual(await visible(a),[3,4,5,6,7]);assert.deepEqual(census(h).orphan,[]);
});
test('a definite copy but missing captured GET is not an absent slot; a lost copy acknowledgement leaves the entire old history recoverable',async()=>{
  for(const fault of ['capture-read','copy-ack','offline']){
    const h=host(),a=await page(h,'A');legacyFixture(h,2,6,true);
    if(fault==='capture-read')once(h,'read',k=>k.includes('/nav-auto-capture-'),()=>{throw Error('not_found');});
    if(fault==='copy-ack')once(h,'copied',k=>k===legacySlot(2),()=>{throw Error('lost copy response');});
    if(fault==='offline')once(h,'copy',k=>k===legacySlot(2),()=>{throw Error('offline_unavailable');});
    await assert.rejects(a.save(7));assert.equal(h.head(),undefined);assert.deepEqual((await a.snaps.readSnapshot(2)).data.notes[0].content,text(6));
    await a.save(7);assert.deepEqual(await visible(a),[6,7]);assert(![...h.files.keys()].some(k=>k.includes('/nav-auto-capture-')));
  }
});
test('two live samples of the same old slot disagree: stop rather than publishing a mixed history, then migrate on a stable retry',async()=>{
  const h=host(),a=await page(h,'A');legacyFixture(h,2,5,true);
  once(h,'copied',k=>k===legacySlot(2),()=>{legacyFixture(h,2,6,true);});
  await assert.rejects(a.save(7),/正在变化/);assert.equal(h.head(),undefined);assert.deepEqual(await visible(a),[6]);
  await a.save(7);assert.deepEqual(await visible(a),[6,7]);
});
// Faithful WebDAV entry/part rules from models/tool_images.go:snapshotImages.
// No simulated "keep alive" API: the real host derives references from these files.
function imageCollectorLive(files){
  const found=new Set(),visited=new Set();
  function read(k){const raw=files.get(k);if(!raw)throw Error('absent snapshot');const str=raw.toString(),doc=JSON.parse(str);
    for(const match of str.matchAll(/attachment:\/\/([0-9a-f]{64})/g))found.add(match[1]);return doc;}
  for(const filename of files.keys()){
    if(!/^backups\/[^/]+\.json$/.test(filename))continue;
    const d=read(filename);if(!d.format)continue;
    if(d.format!=='nav-shards-1'||!d.parts)throw Error('unsupported host snapshot shape');
    for(const h of Object.values(d.parts)){if(!/^[a-f\d]{64}$/.test(h))throw Error('invalid digest');if(visited.has(h))continue;
      const k='backups/parts/'+h+'.json';read(k);assert.equal(hash(files.get(k)),h);visited.add(h);}
  }
  return found;
}
const marks=h=>[...h.files.keys()].filter(k=>k.startsWith('backups/nav-auto-images-'));
test('the installed host’s top-level scanner sees a history-only original until the last of five references rotates out; equal image sets reuse one tiny anchor',async()=>{
  const h=host(),a=await page(h,'A');await a.save(1);await a.save(2);
  async function noPic(i){h.clock++;const v=plain(i);v.notes[0].content='纯文字 '+i;a.rec.persist(()=>v,'无图下一版');await a.rec.settled();return a.snaps.saveWorkspaceSnapshot(v,true);}
  for(let i=3;i<=6;i++)await noPic(i);
  assert.equal(marks(h).length,1);const marker=marks(h)[0],bytes=h.files.get(marker);
  assert.deepEqual(JSON.parse(bytes),{references:['attachment://'+img]});
  assert(imageCollectorLive(h.files).has(img));assert.deepEqual(Buffer.from(h.images.get(img)),png);
  // Negative control: the host cannot discover v2's nested chunks on its own.
  const hidden=new Map(h.files);hidden.delete(marker);assert(!imageCollectorLive(hidden).has(img));
  if(process.env.AUTO_HOST_IMAGE_PROOF){
    const root=path.resolve(process.env.AUTO_HOST_IMAGE_PROOF);
    for(const [label,data] of [['positive',h.files],['negative',hidden]]) {
      for(const [k,b] of data){const dst=path.join(root,label,k);fs.mkdirSync(path.dirname(dst),{recursive:true});fs.writeFileSync(dst,b);}
    }
    fs.mkdirSync(root,{recursive:true});fs.writeFileSync(path.join(root,'original.png'),png);
  }
  h.log.length=0;await noPic(7);assert.equal(marks(h).length,0);assert(!imageCollectorLive(h.files).has(img));
  assert(h.log.findIndex(x=>x[1]==='committed nav-auto-history'&&x[2]==='head')<h.log.findIndex(x=>x[1]==='remove'&&x[2]===marker));
  assert.deepEqual(Buffer.from(h.images.get(img)),png,'the tool only prunes its own marker, never the user’s original');
});
test('a failed or unconfirmed image anchor prevents publication; an old manual top-level image reference is never removed by automatic cleanup',async()=>{
  const h=host(),a=await page(h,'A');await a.snaps.saveWorkspaceSnapshot(plain(38));
  once(h,'wrote',k=>k.includes('/nav-auto-images-'),()=>({offlineQueued:true}));
  await assert.rejects(a.save(1),/尚未/);assert.equal(h.head(),undefined);assert(imageCollectorLive(h.files).has(img));
  await a.save(2);assert.equal(marks(h).length,1);assert(imageCollectorLive(h.files).has(img));
  for(let i=3;i<=8;i++){const v=plain(i);v.notes[0].content='没有照片';v.notes[0].updatedAt=i;a.rec.persist(()=>v,'另一个版本');await a.rec.settled();await a.snaps.saveWorkspaceSnapshot(v,true);}
  assert.equal(marks(h).length,0);assert(imageCollectorLive(h.files).has(img));
  assert.deepEqual(clone((await a.snaps.readSnapshot(0)).data),plain(38));
});
