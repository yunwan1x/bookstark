// Only the directory is mutable. The five directory entries are atomically
// replaced on the host; all manifests and chunks they name are immutable.
const bucket = 'history', ns = 'nav-auto-history', headKey = 'head', guardKey = 'activity';
const hex = /^[0-9a-f]{64}$/, uuid = /^[0-9a-f]{32}$/;
// The host image collector scans top-level backups/*.json, not subdirectories.
// These tiny, format-less JSON files keep historical original photos reachable.
const imageAnchor = /^backups\/nav-auto-images-([0-9a-f]{32})-v(0|[1-9]\d*)-[0-9a-f]{32}-([0-9a-f]{64})\.json$/;
const probe = /^backups\/nav-auto-capture-([0-9a-f]{32})-[0-9a-f]{32}-[01]-[2-6]\.json$/;
const legacyPart = /^backups\/parts\/([0-9a-f]{64})\.json$/;
const managed = /^backups\/auto-v2-([0-9a-f]{32})\/v(0|[1-9]\d*)-([0-9a-f]{32})-([mb])-([0-9a-f]{64})\.json$/;
const token = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2,'0')).join('');
const root = scope => 'backups/auto-v2-' + scope;
const name = (scope, version, op, kind, hash) => root(scope)+'/v'+version+'-'+op+'-'+kind+'-'+hash+'.json';
const dbFor = () => window.BookStark?.db?.open(ns);
const codec = new TextEncoder(), decoder = new TextDecoder();
const encode = data => codec.encode(JSON.stringify(data));
const sha = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)), x=>x.toString(16).padStart(2,'0')).join('');
const errorIs = (e,s) => e?.code === s || e?.message === s;
const absent = e => errorIs(e,'not_found') || errorIs(e,'file_not_found');
const asObject = x => x && typeof x === 'object' && !Array.isArray(x);
const validVersion = n => Number.isSafeInteger(n) && n>=0;
const own = (file,scope,kind) => {
  const m = typeof file==='string' && file.match(managed);
  return m && m[1]===scope && m[4]===kind && validVersion(Number(m[2])) ? m : null;
};
function refHash(ref,scope) {
  if (typeof ref!=='string') throw Error('Invalid automatic snapshot part');
  const match = ref.match(legacyPart);
  const hash = match?.[1] || own(ref,scope,'b')?.[5];
  if (!hash) throw Error('Invalid automatic snapshot part');
  return hash;
}
function anchor(file,scope) {
  const m=typeof file==='string'&&file.match(imageAnchor);
  return m&&m[1]===scope&&validVersion(Number(m[2]))?m:null;
}
function rememberImages(bytes,seen) {
  for(const m of decoder.decode(bytes).matchAll(/attachment:\/\/[0-9a-f]{64}/g))seen.add(m[0]);
  return seen;
}
function checkHead(row) {
  if (!row) return null;
  const value=row.value, entries=value?.entries;
  if (!validVersion(row.version) || row.version<1 || value?.format!=='nav-auto-index-2' || !uuid.test(value.scope) ||
      !Array.isArray(entries) || entries.length<1 || entries.length>5 ||
      new Set(entries.map(e=>e?.slot)).size!==entries.length || new Set(entries.map(e=>e?.file)).size!==entries.length ||
      entries.some(e=>!Number.isInteger(e.slot)||e.slot<2||e.slot>6||!Number.isFinite(e.time)||
        !validVersion(e.counts?.links)||!validVersion(e.counts?.notes)||!hex.test(e.signature)||
        (e.images!==null&&!(Number(anchor(e.images,value.scope)?.[2])<row.version))||
        !(Number(own(e.file,value.scope,'m')?.[2])<row.version))) throw Error('Invalid automatic snapshot index');
  return row;
}
const head = async db => db ? checkHead(await db.get(bucket,headKey)) : null;
async function readableHead(db) {
  if (!db) return {index:null,offline:false};
  let row;
  try { row=await db.get(bucket,headKey); }
  catch(e) {
    const snap=await db.snapshot(bucket);
    row=snap.rows.find(r=>r.bucket===bucket && r.id===headKey);
    if (!row && snap.offline) throw e;
    return {index:checkHead(row),offline:!!snap.offline};
  }
  return {index:checkHead(row),offline:false};
}
async function cas(db,key,version,value) {
  const r=await db.batch([{bucket,id:key,version,value}],{onlineOnly:true});
  if (!r || r.offlineQueued || !r.rows?.some(x=>x.bucket===bucket&&x.id===key&&x.version===version+1))
    throw Error('Automatic snapshot transaction not confirmed');
}
const leaseMs=10*60*1000, margin=90*1000; // A single bridge call times out after 30 s.
const pause = ms => new Promise(r=>setTimeout(r,ms));
const monotonic = () => globalThis.performance?.now() ?? Date.now();
const observed = new Map();
// Different devices' wall clocks can disagree. Only discard a heartbeat that
// this client itself has watched remain unchanged for the entire lease.
function liveClaims(scope,claims) {
  const now=monotonic(), seen=new Set(), result=[];
  for(const c of claims){
    const key=scope+'/'+c.id;seen.add(key);
    let last=observed.get(key);
    if(!last || last.beat!==c.beat){last={beat:c.beat,since:now}; observed.set(key,last);}
    if(now-last.since<leaseMs)result.push(c);
  }
  for(const k of observed.keys())if(!seen.has(k))observed.delete(k);
  return result;
}
function checkGuard(row) {
  if (!row) return null;
  const v=row.value;
  if(!validVersion(row.version)||row.version<1||v?.format!=='nav-auto-activity-1'||!uuid.test(v.scope)||
    !Array.isArray(v.claims)||v.claims.some(c=>!uuid.test(c.id)||!['io','gc'].includes(c.kind)||!uuid.test(c.beat)))
    throw Error('Invalid automatic snapshot activity');
  return row;
}
// Shared leases protect ALL reads and staging writes, independently of pointer CAS.
// Collection is exclusive: it cannot touch another live reader or writer. An
// abandoned tab cannot disable cleanup forever. A resumed, expired operation
// must stop rather than reading or publishing a partial/retired generation.
async function claim(db,kind) {
  if (!db?.get||!db?.batch) throw Error('自动快照需要已连接的工作区');
  const id=token(); let scope, renewed;
  async function edit(action) {
    for(let i=0;i<20;i++) {
      const r=checkGuard(await db.get(bucket,guardKey));
      if(scope && r?.value.scope!==scope) throw Error('Automatic snapshot workspace changed');
      const nextScope=r?.value.scope||token(), live=liveClaims(nextScope,r?.value.claims||[]);
      const mine=live.find(c=>c.id===id);
      if(action==='leave'&&!mine) return;
      if(action==='renew'&&!mine) throw Error('Automatic snapshot activity expired');
      if(action==='join'&&!mine) {
        if(kind==='gc'&&live.length) return false;
        if(live.some(c=>c.kind==='gc')) { await pause(Math.min(200,20+i*20));continue; }
      }
      const claims=live.filter(c=>c.id!==id), beat=token();
      if(action!=='leave')claims.push({id,kind,beat});
      try { await cas(db,guardKey,r?.version||0,{format:'nav-auto-activity-1',scope:nextScope,claims}); }
      catch(e) {
        if(errorIs(e,'record_conflict')) continue;
        const seen=checkGuard(await db.get(bucket,guardKey).catch(()=>null));
        const actual=seen?.value.claims.find(c=>c.id===id);
        if(seen?.value.scope!==nextScope || (action==='leave'?!!actual:actual?.beat!==beat)) throw e;
      }
      scope=nextScope;renewed=monotonic();return true;
    }
    throw Error('工作区快照繁忙，请稍后重试');
  }
  if (!await edit('join'))return null;
  return {scope,id,check:async()=>{if(monotonic()-renewed>=leaseMs-margin)await edit('renew');},close:()=>edit('leave')};
}
async function checkedFile(files,file,expected,activity) {
  await activity?.check();
  const raw=new Uint8Array(await files.read(file));
  if(await sha(raw)!==expected)throw Error('Damaged automatic snapshot file');
  return raw;
}
async function stage(files,activity,file,bytes,hash) {
  await activity.check();
  if((await files.write(file,bytes))?.offlineQueued)throw Error('自动快照文件尚未写入工作区');
  await checkedFile(files,file,hash,activity);
}
function manifestRefs(doc,scope) {
  if(doc.format!=='nav-shards-1'&&doc.format!=='nav-shards-2') {
    if(!Array.isArray(doc.links)||!Array.isArray(doc.notes))throw Error('Invalid snapshot');
    return null;
  }
  if(!asObject(doc.settings)||!asObject(doc.parts)||!asObject(doc.counts)||
    ['links','notes','trash'].some(k=>!validVersion(doc.counts[k])))throw Error('Invalid snapshot manifest');
  return Object.entries(doc.parts).map(([key,ref])=>{
    if(!/^(links|notes|trash)-\d+-\d+$/.test(key))throw Error('Invalid snapshot shard');
    if(doc.format==='nav-shards-1'){
      if(!hex.test(ref))throw Error('Invalid legacy snapshot shard');
      return [key,'backups/parts/'+ref+'.json',ref];
    }
    return [key,ref,refHash(ref,scope)];
  });
}
function counts(doc) {
  return doc.format==='nav-shards-1'||doc.format==='nav-shards-2' ? doc.counts :
    {links:doc.links.length,notes:doc.notes.length,trash:doc.trash?.length||0};
}
async function signature(doc,refs) {
  const {snapshotTime,...plain}=doc;
  return sha(encode(refs?['shards',doc.settings,doc.counts,
    refs.map(([key,,h])=>[key,h]).sort(([a],[b])=>a<b?-1:a>b?1:0)]:['full',plain]));
}
async function loadManifest(files,e,scope,activity) {
  const meta=own(e.file,scope,'m');
  if(!meta)throw Error('Invalid automatic snapshot manifest path');
  const bytes=await checkedFile(files,e.file,meta[5],activity), doc=JSON.parse(decoder.decode(bytes));
  const refs=manifestRefs(doc,scope);
  if(doc.snapshotTime!==e.time || counts(doc).notes!==e.counts.notes || counts(doc).links!==e.counts.links || await signature(doc,refs)!==e.signature)throw Error('Invalid automatic snapshot manifest');
  return {slot:e.slot,time:e.time,counts:counts(doc),doc,refs,bytes};
}
async function restore(files,entry,activity,known=new Map()) {
  const {refs,doc}=entry;
  if(!refs){const {snapshotTime,...data}=doc;return {...entry,data};}
  const groups={links:[],notes:[],trash:[]};
  for(const [key,ref,h] of refs) {
    let rows=known.get(ref);
    if(!rows){
      rows=JSON.parse(decoder.decode(await checkedFile(files,ref,h,activity)));
      if(!Array.isArray(rows)||rows.some(r=>!Number.isFinite(r?.rank)||!asObject(r?.item)))throw Error('Invalid snapshot shard');
      known.set(ref,rows);
    }
    groups[key.split('-')[0]].push(...rows);
  }
  const data={...doc.settings};
  for(const [key,rows] of Object.entries(groups)){
    if(rows.length!==doc.counts[key])throw Error('Incomplete snapshot');
    data[key]=rows.sort((a,b)=>a.rank-b.rank).map(r=>r.item);
  }
  return {...entry,data};
}
const legacyFile=slot=>'backups/nav-notes-auto-'+(slot-2)+'.json';
async function legacy(files,slot,activity,file=legacyFile(slot)) {
  await activity?.check();
  const bytes=new Uint8Array(await files.read(file)),doc=JSON.parse(decoder.decode(bytes));
  const refs=manifestRefs(doc,null);
  return {slot,time:doc.snapshotTime||0,doc,bytes,refs,counts:counts(doc)};
}
async function legacyAll(files,activity) {
  const result=[];
  for(let i=2;i<=6;i++){try{result.push(await legacy(files,i,activity));}catch(e){if(!absent(e))throw e;}}
  return result.sort((a,b)=>a.time-b.time||a.slot-b.slot);
}
// The SDK GET may silently return an old device cache. COPY, in contrast, is
// online-only and atomic on the host. Use a never-before-read name in the SAME
// parent as the source (so not_found cannot mean an absent destination parent).
// Two equal samples detect an old client rotating the fixed files during capture.
async function captureLegacy(files,activity) {
  if(!files.copy)throw Error('旧快照需要支持服务端复制的工作区');
  async function sample(pass) {
    const captured=[];
    for(let slot=2;slot<=6;slot++){
      await activity.check();
      const target='backups/nav-auto-capture-'+activity.scope+'-'+activity.id+'-'+pass+'-'+slot+'.json';
      let info;
      try {info=await files.copy(legacyFile(slot),target);}catch(e){if(absent(e))continue;throw e;}
      if(info?.path!==target||info.is_directory!==false||!validVersion(info.size))throw Error('Unconfirmed legacy snapshot copy');
      try{
        const x=await legacy(files,slot,activity,target);
        if(x.bytes.length!==info.size)throw Error('Incomplete legacy snapshot copy');
        captured.push(x);
      }finally{
        // This private probe can never be referenced by any published manifest.
        // If offline, a later confirmed sweep will collect it by its scope.
        await files.remove(target).catch(()=>{});
      }
    }
    return captured;
  }
  const first=await sample(0), second=await sample(1);
  if(first.length!==second.length)throw Error('旧自动快照正在变化，请稍后重试');
  for(let i=0;i<first.length;i++){
    if(first[i].slot!==second[i].slot||await sha(first[i].bytes)!==await sha(second[i].bytes))
      throw Error('旧自动快照正在变化，请稍后重试');
  }
  return second.sort((a,b)=>a.time-b.time||a.slot-b.slot);
}
export async function listAutomatic() {
  const {index}=await readableHead(dbFor());
  return index?index.value.entries.map(({slot,time,counts})=>({slot,time,counts})):
    (await legacyAll(window.BookStark.files)).map(v=>v.refs?v:{...v,data:v.doc});
}
export async function readAutomatic(slot) {
  const db=dbFor(),files=window.BookStark.files;
  // Fixed legacy manifests and their original hashes are never deleted by this protocol.
  if(!db)return restore(files,await legacy(files,slot));
  const {index:remote,offline}=await readableHead(db);
  if(offline&&remote){
    const entry=remote.value.entries.find(e=>e.slot===slot);
    if(!entry)throw Error('not_found');
    // Offline previews can only use complete, content-verified cached bytes. No writes.
    return restore(files,await loadManifest(files,entry,remote.value.scope));
  }
  if(!remote)return restore(files,await legacy(files,slot));
  const selected=remote.value.entries.find(e=>e.slot===slot);
  if(!selected)throw Error('not_found');
  const activity=await claim(db,'io');
  try {
    const pinned=await head(db);
    if(pinned?.value.scope!==activity.scope||!pinned.value.entries.some(e=>e.file===selected.file))
      throw Error('快照已轮换，请刷新历史');
    return await restore(files,await loadManifest(files,selected,activity.scope,activity),activity);
  }finally{await activity.close().catch(()=>{});}
}
async function collect(db,files) {
  let exclusive;
  try {
    exclusive=await claim(db,'gc');if(!exclusive)return false;
    const index=await head(db);
    if(!index||index.value.scope!==exclusive.scope)return false;
    const keep=new Set();
    for(const e of index.value.entries){
      const entry=await loadManifest(files,e,exclusive.scope,exclusive);keep.add(e.file);
      if(e.images){
        await checkedFile(files,e.images,anchor(e.images,exclusive.scope)[3],exclusive);
        keep.add(e.images);
      }
      for(const [,ref] of entry.refs||[])keep.add(ref);
    }
    await exclusive.check();
    const candidates=(await files.list(root(exclusive.scope))).concat(
      (await files.list('backups')).filter(e=>e.path?.match(probe)?.[1]===exclusive.scope||anchor(e.path,exclusive.scope)));
    let ok=true;
    for(const e of candidates){
      const m=!e.is_directory&&(own(e.path,exclusive.scope,'b')||own(e.path,exclusive.scope,'m')||anchor(e.path,exclusive.scope));
      const capture=!e.is_directory&&e.path?.match(probe)?.[1]===exclusive.scope;
      if(!capture&&(!m||Number(m[2])>=index.version||keep.has(e.path)))continue;
      await exclusive.check();
      try{await files.remove(e.path);}catch(err){if(!absent(err))ok=false;}
    }
    return ok;
  }catch{return false;}finally{await exclusive?.close().catch(()=>{});}
}
export async function saveAutomatic(payload) {
  const db=dbFor(),files=window.BookStark.files;
  const activity=await claim(db,'io');
  try {
    const old=await head(db), base=old?.version||0, scope=activity.scope;
    if((old && old.value.scope!==scope)||base===Number.MAX_SAFE_INTEGER)throw Error('Invalid automatic snapshot generation');
    const entries=old?[...old.value.entries]:[], loaded=[], anchors=new Map();
    if(old){
      for(const e of entries){
        loaded.push(await loadManifest(files,e,scope,activity));
        if(e.images){
          const h=anchor(e.images,scope)[3];
          if(!anchors.has(h)){await checkedFile(files,e.images,h,activity);anchors.set(h,e.images);}
        }
      }
    }else{
      // Freeze legacy slot bytes before publishing any new index. Only an explicit
      // missing-file error is a vacant slot; timeouts/corruption abort migration.
      loaded.push(...await captureLegacy(files,activity));
    }
    async function freeze(slot,doc,refs,pictures,raw=encode(doc)) {
      // A historical photo may no longer exist in live notes, trash or drafts.
      // Protect its real original before committing a pointer the UI can restore.
      let images=null;
      if(pictures.size){
        const mark=encode({references:[...pictures].sort()});
        if(mark.length>64*1024*1024)throw Error('图片引用数量超过工作区扫描上限');
        const h=await sha(mark);
        images=anchors.get(h);
        if(!images){
          images='backups/nav-auto-images-'+scope+'-v'+base+'-'+activity.id+'-'+h+'.json';
          await stage(files,activity,images,mark,h);anchors.set(h,images);
        }
      }
      const hash=await sha(raw), file=name(scope,base,activity.id,'m',hash);
      await stage(files,activity,file,raw,hash);
      return {slot,file,time:doc.snapshotTime,counts:counts(doc),signature:await signature(doc,refs),images};
    }
    if(!old){
      const copied=new Map();
      for(const item of loaded){
        // Legacy shard addresses have no ownership generation. Verify their
        // content and put each distinct body under our own immutable name before
        // committing. Even a valid cached old body cannot leave a dangling ref.
        let normalized=item.doc, raw=item.bytes;
        const pictures=rememberImages(encode(item.refs?item.doc.settings:item.doc),new Set());
        if(item.refs){
          const parts={}, refs=[], tally={links:0,notes:0,trash:0};
          for(const [key,ref,h] of item.refs){
            let body=copied.get(h);
            if(!body){
              const bytes=await checkedFile(files,ref,h,activity), rows=JSON.parse(decoder.decode(bytes));
              if(!Array.isArray(rows)||rows.some(r=>!Number.isFinite(r?.rank)||!asObject(r?.item)))throw Error('Invalid legacy snapshot shard');
              body={file:name(scope,base,activity.id,'b',h),count:rows.length,images:rememberImages(encode(rows),new Set())};
              await stage(files,activity,body.file,bytes,h);copied.set(h,body);
            }
            for(const id of body.images)pictures.add(id);
            tally[key.split('-')[0]]+=body.count;parts[key]=body.file;refs.push([key,body.file,h]);
          }
          if(Object.keys(tally).some(k=>tally[k]!==item.counts[k]))throw Error('Incomplete legacy snapshot');
          normalized={...normalized,format:'nav-shards-2',parts};raw=undefined;item.refs=refs;
        }
        if(!Number.isFinite(normalized.snapshotTime)){normalized={...normalized,snapshotTime:0};raw=undefined;}
        entries.push(await freeze(item.slot,normalized,item.refs,pictures,raw));
      }
    }
    const known=new Map(loaded.flatMap(entry=>(entry.refs||[]).map(([,ref,h])=>[h,ref])));
    const now=Date.now(), prep=new Map(), refs=[];
    const pictures=rememberImages(encode(payload.chunks?payload.settings:payload.full),new Set());
    let doc;
    if(payload.chunks){
      const parts={};
      doc={format:'nav-shards-2',snapshotTime:now,settings:payload.settings,counts:payload.counts,parts};
      for(const [key,raw] of payload.chunks){
        rememberImages(raw,pictures);
        const h=await sha(raw), prior=known.get(h), ref=prior||name(scope,base,activity.id,'b',h);
        parts[key]=ref;refs.push([key,ref,h]);
        if(!prep.has(h))prep.set(h,{ref,h,raw,prior:!!prior});
      }
    }else doc={...payload.full,snapshotTime:now};
    const fingerprint=await signature(doc,payload.chunks?refs:null);
    if(entries.at(-1)?.signature!==fingerprint){
      const free=[2,3,4,5,6].find(s=>!entries.some(e=>e.slot===s)),slot=free??entries.shift().slot;
      for(const {ref,h,raw,prior} of prep.values()){
        if(prior)await checkedFile(files,ref,h,activity);
        else await stage(files,activity,ref,raw,h);
      }
      entries.push(await freeze(slot,doc,payload.chunks?refs:null,pictures));
    }
    if(!old||old.value.entries.at(-1).signature!==fingerprint){
      const value={format:'nav-auto-index-2',scope,entries}, target=entries.at(-1).file;
      await activity.check();
      try{await cas(db,headKey,base,value);}catch(e){
        // Never retry an unconfirmed pointer blindly. A distinct stage filename
        // identifies this actual transaction even if another writer has advanced.
        const actual=await head(db).catch(()=>null);
        if(!actual||!actual.value.entries.some(v=>v.file===target))throw e;
      }
    }
  }finally{await activity.close().catch(()=>{});}
  return {cleanupPending:!await collect(db,files)};
}
