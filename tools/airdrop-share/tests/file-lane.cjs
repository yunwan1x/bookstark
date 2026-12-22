'use strict';
// Only the page's boot call is suppressed. File inputs, channel messages, file reads,
// row rendering and clicks on the Downloads action use the shipped script, in memory.
const fs = require('node:fs'), vm = require('node:vm'), path = require('node:path');
const assert = require('node:assert/strict'), {test} = require('node:test');
const current = fs.readFileSync(process.argv[2] || path.join(__dirname, '../web/index.html'), 'utf8');
const legacy = process.env.AIRDROP_LEGACY_HTML && fs.readFileSync(process.env.AIRDROP_LEGACY_HTML, 'utf8');
const tick = () => new Promise(resolve => setImmediate(resolve));
function gate(){ let resolve; const promise=new Promise(r => { resolve=r; }); return {promise,resolve}; }
function file(name, body, read) {
  const f=new File([body],name,{type:'application/octet-stream'}), slice=f.slice.bind(f);
  if(read) f.slice=(start,end) => { const result=slice(start,end), raw=result.arrayBuffer.bind(result); result.arrayBuffer=() => read(start,raw); return result; };
  return f;
}
function held(name, body) {
  const entered=gate(), release=gate();
  return {entered,release,f:file(name,body,async (_start,raw)=>{ entered.resolve(); await release.promise; return raw(); })};
}
function endpoint(id,html=current){
  const elems=new Map(), blobs=new Map(), clicks=[], feedback=[];
  function element(key){
    if(elems.has(key)) return elems.get(key);
    const handlers=new Map(), e={id:key,value:'',style:{},dataset:{},classList:{add(){},remove(){},toggle(){},contains(){return false;}},
      addEventListener(type,fn){const a=handlers.get(type)||[];a.push(fn);handlers.set(type,a);},
      querySelectorAll(){return [];},querySelector(){return null;},getContext(){return null;},setAttribute(){},appendChild(){},remove(){},
      click(){clicks.push([this.download,this.href]);},
      emit(type,event){const a=handlers.get(type)||[];assert.ok(a.length,'handler on '+key+' '+type);return Promise.all(a.map(fn=>fn(event)));}};
    elems.set(key,e);return e;
  }
  const sandbox={Blob,ArrayBuffer,AbortController, TextEncoder, URL:{createObjectURL(blob){const key='blob:fixture-'+blobs.size;blobs.set(key,blob);return key;}},
    document:{getElementById:element,createElement:()=>Object.create(element('new-anchor')),body:element('body'),querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},navigator:{userAgent:'fixture'},
    recordFeedback:(...v)=>feedback.push(v)};
  const c=vm.createContext(sandbox);
  const code=html.match(/<script>([\s\S]*?)<\/script>/)[1];assert.ok(/\binit\(\);\s*$/.test(code));
  vm.runInContext(code.replace(/\binit\(\);\s*$/,''),c);
  vm.runInContext('globalThis.S=state;setupGlobalDragState=setupTooltips=updateAll=addActivity=updateSpeed=updatePeerList=renderMediaUI=refillLiveGridIfActive=scheduleFlowRender=setLiveTransfer=toast=()=>{};setDeviceFeedback=(...a)=>recordFeedback(...a);renderTransfers=()=>{};updateTransferRow=t=>{t.rendered=transferHtml(t)};bindEvents();',c);
  const s=c.S;Object.assign(s,{roomId:'fixture',peerId:id,deviceName:id});s.settings.chunkSize=3;
  return {id,s,c,element,blobs,clicks,feedback,
    drop(files,el='flowRadar'){const node=element(el);node.files=files;return node.emit(el==='fileInput'?'change':'drop',{target:node,dataTransfer:{files},preventDefault(){}});},
    select(...ids){s.selectedTargetPeerIds.clear();for(const n of ids)s.selectedTargetPeerIds.add(n);},
    downloads(){return downloads(this);}};
}
async function downloads(ep) {
  const list=[];
  for(const it of ep.s.received){
    if(it.kind!=='file') continue;
    ep.c.downloadReceived(it.id);
    const [name,href]=ep.clicks.at(-1);assert.equal(name,it.name);assert.equal(href,it.url);
    const buf=Buffer.from(await ep.blobs.get(href).arrayBuffer());
    assert.equal(buf.length,it.size);list.push([name,buf.toString('hex')]);
  }
  return list;
}
const asHex=(...a)=>a.map(([n,bytes])=>[n,Buffer.from(bytes).toString('hex')]);
const status=(ep,name,direction)=>ep.s.transfers.filter(t=>t.name===name&&t.direction===direction).map(t=>t.status).join(',');
class Wire extends EventTarget {
  constructor(){super();this.readyState='open';this.bufferedAmount=0;this.seen=[];this.waiting=gate();}
  addEventListener(type,fn,opts){super.addEventListener(type,fn,opts);if(type==='bufferedamountlow')this.waiting.resolve();}
  send(data){
    if(this.readyState!=='open') throw Error('closed fixture channel');
    this.seen.push(data);
    if(this.filter && !this.filter(data))return;
    this.other.onmessage({data});
  }
  close(){if(this.readyState==='closed')return;this.readyState='closed';this.onclose?.();this.dispatchEvent(new Event('close'));if(this.other.readyState!=='closed')this.other.close();}
}
function pair(a,b){
  const ab=new Wire(),ba=new Wire();ab.other=ba;ba.other=ab;
  for(const [ep,other,ch] of [[a,b,ab],[b,a,ba]]){
    const peer={id:other.id,name:other.id,channel:null,incoming:null};ep.s.peers.set(other.id,peer);ep.c.setupDataChannel(peer,ch);ep.s.selectedTargetPeerIds.add(other.id);
  }
  return [ab,ba];
}
const records=(w,type)=>w.seen.filter(v=>typeof v==='string').map(JSON.parse).filter(m=>m.type===type);
const contents=[['alpha.bin',Buffer.from([255,0,1,2,3,128,7])],['beta.txt','bêta'],['gamma.txt','γ gamma']];
function regular(mode,src=current,rcv=current){return async()=>{
  const a=endpoint('A',src),b=endpoint('B',rcv);const [w]=pair(a,b);
  if(mode==='batch')await a.drop(contents.map(v=>file(...v)));
  else for(let i=0;i<contents.length;i++)await a.drop([file(...contents[i])],['fileInput','dropZone','flowRadar'][i]);
  assert.deepEqual(await b.downloads(),asHex(...contents));
  assert.deepEqual(records(w,'file-start').map(x=>x.name),contents.map(x=>x[0]));
  assert.equal(records(w,'file-end').length,3);assert.equal(a.s.sending,false);
  for(const [name] of contents){assert.equal(status(a,name,'out'),'已发送');assert.equal(status(b,name,'in'),'已接收');}
};}
test('single selection, three files; exactly ordered bytes',regular('batch'));
test('all three UI entries; serial inputs intact',regular('serial'));
test('slow first read + second radar + file picker: one FIFO; bytes, rows and download clicks',async()=>{
  const a=endpoint('A'),b=endpoint('B'),[w]=pair(a,b),h=held(...contents[0]);
  const p=a.drop([h.f]);await h.entered.promise;
  const q=a.drop([file(...contents[1])],'dropZone'),r=a.drop([file(...contents[2])],'fileInput');
  await tick();assert.equal(a.s.sending,true);assert.equal(status(a,'beta.txt','out'),'排队中');
  assert.deepEqual(records(w,'file-start').map(x=>x.name),['alpha.bin']);
  h.release.resolve();await Promise.all([p,q,r]);
  assert.deepEqual(await b.downloads(),asHex(...contents));assert.equal(a.s.sending,false);
  for(const it of b.s.transfers){assert.match(it.rendered,/已接收/);assert.ok(it.url);}
});
test('whole original batch precedes the next drop',async()=>{
  const a=endpoint('A'),b=endpoint('B');pair(a,b);const h=held(...contents[0]);
  const p=a.drop([h.f,file(...contents[1])]);await h.entered.promise;const q=a.drop([file(...contents[2])]);
  h.release.resolve();await Promise.all([p,q]);assert.deepEqual(await b.downloads(),asHex(...contents));
});
test('same File submitted twice remains two distinct downloads',async()=>{
 const a=endpoint('A'),b=endpoint('B');pair(a,b);const f=file('same','abc');
 await Promise.all([a.drop([f]),a.drop([f])]);assert.deepEqual(await b.downloads(),asHex(['same','abc'],['same','abc']));
 assert.equal(new Set(b.s.received.map(x=>x.id)).size,2);
});
test('two opposite directions may run concurrently',async()=>{
 const a=endpoint('A'),b=endpoint('B');pair(a,b);const h=held('left','AAAAA');
 const p=a.drop([h.f]);await h.entered.promise;await b.drop([file('right','BBBBBB')]);
 assert.deepEqual(await a.downloads(),asHex(['right','BBBBBB']));h.release.resolve();await p;assert.deepEqual(await b.downloads(),asHex(['left','AAAAA']));
});
test('unrelated peer and empty selection; original batch keeps original recipients',async()=>{
 const a=endpoint('A'),b=endpoint('B'),c=endpoint('C');pair(a,b);pair(a,c);a.select('B');const h=held(...contents[0]);
 const p=a.drop([h.f,file(...contents[1])]);await h.entered.promise;a.select('C');await a.drop([file(...contents[2])]);a.select();await a.drop([file('never','no')]);
 assert.deepEqual(await c.downloads(),asHex(contents[2]));assert.equal(a.s.sending,true);assert.deepEqual(await b.downloads(),[]);
 h.release.resolve();await p;assert.deepEqual(await b.downloads(),asHex(...contents.slice(0,2)));assert.equal(a.s.sending,false);assert.equal(status(a,'never','out'),'');
});
test('same bytes to two peers; individual wire failure does not cancel other recipient; failed peer can retry',async()=>{
 const a=endpoint('A'),b=endpoint('B'),c=endpoint('C'),[ab]=pair(a,b);pair(a,c);
 let binary=0;ab.filter=v=>{if(typeof v!=='string'&&++binary===2) throw Error('fixture write stopped');return true;};
 await a.drop([file(...contents[0])]);
 assert.deepEqual(await b.downloads(),[]);assert.equal(status(b,'alpha.bin','in'),'接收失败');assert.deepEqual(await c.downloads(),asHex(contents[0]));
 assert.equal(records(ab,'file-abort').length,1);assert.equal(records(ab,'file-end').length,0);
 const out=Object.fromEntries(Array.from(a.s.transfers,v=>[v.peerId,v.status]));assert.deepEqual(out,{B:'发送失败',C:'已发送'});
 a.select('B');delete ab.filter;await a.drop([file(...contents[0])]);assert.deepEqual(await b.downloads(),asHex(contents[0]));
});
test('failed local slice marks partial read failed, allows following and retry',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[w]=pair(a,b);const f=file('cut','abcdef',async(start,raw)=>{if(start>=3)throw Error('fixture read failed');return raw();});
 await a.drop([f,file('next','done')]);assert.equal(status(a,'cut','out'),'发送失败');assert.equal(status(b,'cut','in'),'接收失败');assert.equal(records(w,'file-abort').length,1);
 assert.deepEqual(await b.downloads(),asHex(['next','done']));await a.drop([file('cut','abcdef')]);assert.deepEqual(await b.downloads(),asHex(['next','done'],['cut','abcdef']));
});
test('disconnect while reading settles current and queued jobs before a late read; stale channel cannot reach a reconnected peer',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[ab,ba]=pair(a,b);const h=held('old','previous bytes');
 const first=a.drop([h.f,file('queued','OLD')]);await h.entered.promise;ab.close();await first;assert.equal(a.s.sending,false);assert.equal(status(a,'old','out'),'发送失败');assert.equal(status(a,'queued','out'),'发送失败');assert.equal(status(b,'old','in'),'接收失败');
 pair(a,b);await a.drop([file('new','new')]);h.release.resolve();await tick();assert.deepEqual(await b.downloads(),asHex(['new','new']));
 // A stale event from the previous connection, even with the same peer ID.
 ba.onmessage({data:new ArrayBuffer(3)});ab.onclose();assert.equal(a.s.peers.get('B').channelState,'open');
});
test('leave room while backpressured: no queued job hangs; normal reconnect recovers',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[ab]=pair(a,b);ab.bufferedAmount=9*1024*1024;
 const pending=a.drop([file('room-a','1234'),file('queued','0')]);await ab.waiting.promise;a.c.closeAllPeers('离开房间');await pending;
 assert.equal(a.s.sending,false);assert.equal(a.s.peers.size,0);assert.equal(status(a,'room-a','out'),'发送失败');assert.deepEqual(await b.downloads(),[]);
 pair(a,b);await a.drop([file('room-b','456')]);assert.deepEqual(await b.downloads(),asHex(['room-b','456']));
});
test('ordinary low-water signal resumes without closing the channel',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[ab]=pair(a,b);ab.bufferedAmount=9*1024*1024;const p=a.drop([file('drain','abcd')]);
 await ab.waiting.promise;ab.bufferedAmount=0;ab.dispatchEvent(new Event('bufferedamountlow'));await p;assert.deepEqual(await b.downloads(),asHex(['drain','abcd']));
});
test('empty file is valid; interrupted payload cannot be published as a complete download',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[ab]=pair(a,b);let n=0;ab.filter=v=>!(typeof v!=='string'&&++n===2);
 await a.drop([file('empty',''),file('short','12345'),file('after','xyz')]);
 assert.deepEqual(await b.downloads(),asHex(['empty',''],['after','xyz']));assert.equal(status(b,'short','in'),'接收失败');assert.equal(b.s.transfers.find(x=>x.name==='short').url,undefined);
});
test('no binary data crosses peer ownership, even if the other peer closed',async()=>{
 const b=endpoint('B'),a=endpoint('A'),c=endpoint('C'),[ab]=pair(a,b),[cb,bc]=pair(c,b);const h=held('first','AAAA');
 const p=a.drop([h.f]);await h.entered.promise;cb.close();bc.onmessage({data:Uint8Array.from([99,99,99,99]).buffer});
 // The retired channel may still dispatch a late task; it is neither A nor a fallback.
 h.release.resolve();await p;assert.deepEqual(await b.downloads(),asHex(['first','AAAA']));assert.equal(records(ab,'file-end').length,1);
});
test('oversized resulting payload fails, then next transfer succeeds on the same channel',async()=>{
 const a=endpoint('A'),b=endpoint('B'),[ab]=pair(a,b);let repeat=true;
 ab.filter=v=>{if(repeat&&typeof v!=='string'){repeat=false;ab.other.onmessage({data:v});}return true;};
 await a.drop([file('bad-length','abc'),file('good-length','abcd')]);assert.equal(status(b,'bad-length','in'),'接收失败');assert.deepEqual(await b.downloads(),asHex(['good-length','abcd']));
});
if(legacy){
 test('old sender → corrected receiver: ordinary streams still work',regular('batch',legacy,current));
 test('corrected sender → old receiver: ordinary streams still work',regular('serial',current,legacy));
 test('old sender overlapping even equal-sized streams: no mixed file; next valid file works',async()=>{
   const a=endpoint('A',legacy),b=endpoint('B');pair(a,b);const h=held('old-A','AAAA');
   const p=a.drop([h.f]);await h.entered.promise;await a.drop([file('old-B','BBBB')]);h.release.resolve();await p;
   assert.deepEqual(await b.downloads(),[]);assert.equal(status(b,'old-A','in'),'接收失败');assert.equal(status(b,'old-B','in'),'接收失败');
   await a.drop([file('next','CCCC')]);assert.deepEqual(await b.downloads(),asHex(['next','CCCC']));
 });
 test('old receiver ignores optional abort without creating a partial file; following stream intact',async()=>{
   const a=endpoint('A'),b=endpoint('B',legacy);pair(a,b);
   const bad=file('cut','abcdef',async(start,raw)=>{if(start)throw Error('read failed');return raw();});
   await a.drop([bad,file('next','right')]);assert.deepEqual(await b.downloads(),asHex(['next','right']));
 });
}
