import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Real, isolated Node Web Storage, complete createJournal owner, no player
// data/profile. The DOM harness records the real registered click handlers.
// Supply MZ_JOURNAL_NATIVE_CANVAS for real JPEG/near-quota album validation.
// The portable fallback observes Canvas calls, not browser/photo rendering.
if (!process.argv.includes('--isolated-storage-child')) {
  const supported = process.allowedNodeEnvironmentFlags.has('--experimental-webstorage') &&
    process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('actual journal owner: ordered durable writes, all five operations, old UI and retry guards', {skip: !supported}, () => {
    const child = spawnSync(process.execPath, ['--experimental-webstorage','--localstorage-file=:memory:',
      fileURLToPath(import.meta.url),'--isolated-storage-child'], {encoding:'utf8',timeout:90000});
    assert.ifError(child.error);
    assert.equal(child.status,0,child.stderr+child.stdout);
    assert.match(child.stdout,/JOURNAL_SEQUENTIAL_NATIVE_PASS/);
    console.log(child.stdout.trim());
  });
} else {
  assert(process.execArgv.includes('--experimental-webstorage') && process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');
  assert.equal(localStorage.length,0);
  const require = createRequire(import.meta.url);
  let native = null;
  if (process.env.MZ_JOURNAL_NATIVE_CANVAS) native = require(process.env.MZ_JOURNAL_NATIVE_CANVAS);
  else { try { native = require('@napi-rs/canvas'); } catch {} }
  const key = 'mingzhu.v3.journal', filler = '__qa_sequential_capacity', independentKey = '__qa_preserve_other_storage';
  const sha = v => createHash('sha256').update(String(v)).digest('hex');
  const counters = { canvasDraws:0 };
  function canvas(w,h,color='#145a7c') {
    if (native) {
      const c=native.createCanvas(w,h), ctx=c.getContext('2d');
      ctx.fillStyle=color;ctx.fillRect(0,0,w,h);
      return c;
    }
    return {width:w,height:h,syntheticColor:color,getContext(){return {drawImage(src){this.src=src;},fillRect(){}};},
      toDataURL(){return 'data:image/jpeg;base64,'+Buffer.from(color).toString('base64');}};
  }
  class Element {
    constructor(tag='div') {
      Object.assign(this,{tagName:tag.toUpperCase(),children:[],hidden:true,dataset:{},attributes:{},
        style:{},listeners:{},textContent:'',offsetWidth:0});
      this.classList={add:()=>{},remove:()=>{}};
    }
    append(...xs){this.children.push(...xs);}
    replaceChildren(...xs){this.children=xs;}
    setAttribute(k,v){this.attributes[k]=String(v);}
    removeAttribute(k){delete this.attributes[k];if(k==='src')delete this.src;}
    addEventListener(k,f){(this.listeners[k]??=[]).push(f);}
    click(){for (const fn of this.listeners.click??[])fn({currentTarget:this,target:this});}
    focus(){}
    querySelectorAll(s){assert.equal(s,'button');return this.children.filter(e=>e.tagName==='BUTTON');}
    querySelector(s){assert.equal(s,'.journal-count');return this.countElement;}
  }
  const ids=['journal','journalBtn','journal-tabs','journal-list','walk-hud','walk-arrow','walk-title','walk-distance',
    'nearby-prompt','photo-preview','photo-ready','journal-close','preview-image','preview-caption','preview-back','photo-gallery','photo-capture','preview-remove'];
  function dom() {
    const map=Object.fromEntries(ids.map(id=>[id,new Element()]));map.journal.countElement=new Element('small');
    for (const tab of ['places','walks','seasons','exhibits','photos']) {
      const b=new Element('button');b.dataset.tab=tab;map['journal-tabs'].append(b);
    }
    return {map, document:{getElementById(id){assert(map[id],id);return map[id];},createElement(n){
      if(n!=='canvas')return new Element(n);
      if(native){
        const c=native.createCanvas(1,1);
        return {get width(){return c.width;},set width(v){c.width=v;},get height(){return c.height;},set height(v){c.height=v;},
          getContext(type){const ctx=c.getContext(type);return{drawImage(...args){counters.canvasDraws++;return ctx.drawImage(...args);}};},
          toDataURL(...args){return c.toDataURL(...args);}};
      }
      let source;
      return {width:0,height:0,getContext(){return{drawImage(s){counters.canvasDraws++;source=s;}};},
        toDataURL(){return source.toDataURL('image/jpeg',.77);}};
    },body:new Element('body')}};
  }
  globalThis.document=dom().document;
  globalThis.matchMedia=()=>({matches:false});
  globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
  if(native)globalThis.Path2D=native.Path2D;
  const {createJournal}=await import('../src/ui/journal.js');
  const {WALKS,SEASON_WALKS}=await import('../src/world/district.js');
  const {museumExhibits}=await import('../src/landmarks/venues/museum-collection.js');
  assert.equal(museumExhibits.length,6);
  assert.equal(typeof createJournal,'function');
  const ordinary=WALKS.find(r=>r.id==='arcade'),season=SEASON_WALKS.find(r=>r.id==='season-mingzhu-bloom');
  assert(ordinary&&season);
  const places={};
  for (const [i,[name]] of [...ordinary.stops,...season.stops].entries())places[name]=[100+i*25,0];
  const sites=[{id:'prior',name:'合成旧手记',area:'测试',note:'prior',x:0,z:0},
    {id:'note-a',name:'合成手记A',area:'测试',note:'a',x:25,z:0},
    {id:'note-b',name:'合成手记B',area:'测试',note:'b',x:50,z:0}];
  const oldImage=canvas(5,5,'#123456'),imageA=canvas(8,7,'#e34737'),imageB=canvas(8,7,'#2ca978');
  const oldPhoto={title:'合成旧图',src:oldImage.toDataURL('image/jpeg',.77),meta:{label:'preserve'}};
  if(native){assert.match(oldPhoto.src,/^data:image\/jpeg;base64,\/9j\//);assert.notEqual(imageA.toDataURL('image/jpeg',.77),imageB.toDataURL('image/jpeg',.77));}
  const baseline=()=>({notes:['prior'],walks:[],exhibits:[museumExhibits[0].id],photos:[oldPhoto],extra:{stable:['unchanged',9]}});
  const album12=()=>Array.from({length:12},(_,i)=>({...oldPhoto,title:'旧图'+i,meta:{i,keep:true}}));
  let clock=1;
  const state=(x,extras={})=>({x,z:0,camYaw:0,time:++clock,location:'合成位置',weather:'sunny',driving:false,inside:false,overview:false,...extras});
  function owner() {
    const d=dom(),events=[],scene=new Three.Scene(),call=f=>{globalThis.document=d.document;return f();};
    const j=call(()=>createJournal({THREE:Three,scene,sites,places,ground:()=>0,glowTexture:null,
      audio:{playCheckpoint:()=>events.push(['checkpoint']),playMissionStart:()=>events.push(['start']),playMissionComplete:()=>events.push(['complete']),playShutter:()=>events.push(['shutter'])},
      toast:(...x)=>events.push(['toast',...x]),onOpen:()=>events.push(['open']),onCapture:()=>events.push(['capture']),onSeasonRoute:()=>events.push(['season'])}));
    const update=(x,extras={})=>call(()=>j.update(state(x,extras)));
    const tab=t=>call(()=>d.map['journal-tabs'].children.find(b=>b.dataset.tab===t).click());
    const cards=()=>d.map['journal-list'].children;
    const click=id=>call(()=>d.map[id].click());
    update(0);
    return {j,d,events,scene,update,tab,cards,click,call,
      show:()=>call(()=>j.setOpen(true)),close:()=>call(()=>j.setOpen(false)),
      count:()=>d.map.journal.countElement.textContent,
      note(id){update(sites.find(s=>s.id===id).x);return call(()=>j.writeNote());},
      stamp(id){return call(()=>j.stampExhibit(id));},
      capture(img,label){update(75,{location:label});return call(()=>{j.requestPhoto();assert(j.capturePending);j.capture(img);assert(!j.capturePending);});},
      gallery(){click('photo-gallery');return cards().filter(c=>c.className==='photo-tile');},
      preview(index){const tiles=this.gallery();assert(tiles[index]);call(()=>tiles[index].click());assert(!d.map['photo-preview'].hidden);},
      remove(){click('preview-remove');},
      start(route){this.show();tab(route.label?'seasons':'walks');const c=cards().find(c=>c.children[0]?.textContent===route.name);assert(c);call(()=>c.children.at(-1).click());},
      walk(route,until=route.stops.length){for(const [name] of route.stops.slice(0,until))update(places[name][0],{elevation:0});},
      clear(){events.length=0;reads=0;writes=[];},
    };
  }
  const proto=Object.getPrototypeOf(localStorage),getDesc=Object.getOwnPropertyDescriptor(proto,'getItem'),setDesc=Object.getOwnPropertyDescriptor(proto,'setItem');
  const nativeGet=getDesc.value,nativeSet=setDesc.value;
  const raw=()=>Reflect.apply(nativeGet,localStorage,[key]);
  const getOther=()=>Reflect.apply(nativeGet,localStorage,[independentKey]);
  const read=()=>JSON.parse(raw());
  const direct=v=>Reflect.apply(nativeSet,localStorage,[key,JSON.stringify(v)]);
  let reads=0,writes=[],readFault=false,writeFault=false,conflict=null;
  Object.defineProperty(proto,'getItem',{...getDesc,value:function(k){
    if(k===key){
      reads++;
      if(readFault===true||readFault===reads)throw new DOMException('synthetic read fault','SecurityError');
      if(conflict&&reads===2){const v=conflict;conflict=null;Reflect.apply(nativeSet,this,[k,JSON.stringify(v)]);}
    }
    return Reflect.apply(nativeGet,this,[k]);
  }});
  Object.defineProperty(proto,'setItem',{...setDesc,value:function(k,v){
    if(k!==key)return Reflect.apply(nativeSet,this,[k,v]);
    const attempt={bytes:Buffer.byteLength(v),outcome:'start'};writes.push(attempt);
    try{
      if(writeFault)throw new DOMException('synthetic set fault','SecurityError');
      const r=Reflect.apply(nativeSet,this,[k,v]);attempt.outcome='stored';return r;
    }catch(e){attempt.outcome=e.name;throw e;}
  }});
  const outcomes=()=>writes.map(w=>w.outcome);
  const stored=()=>assert.deepEqual(outcomes(),['stored']);
  const event=(o,name)=>o.events.filter(e=>e[0]===name).length;
  const toast=(o,title)=>o.events.filter(e=>e[0]==='toast'&&e[1]===title).length;
  const reports=[];
  function run(label,f){
    localStorage.clear();Reflect.apply(nativeSet,localStorage,[independentKey,'protected']);reads=0;writes=[];
    readFault=false;writeFault=false;conflict=null;
    const t=performance.now();f();assert.equal(getOther(),'protected');
    reports.push({label,ms:performance.now()-t});
  }
  function fill(targetRaw){
    // Native quota: set exactly as much unrelated synthetic capacity as fits
    // while the specified journal raw is stored. No simulated quota logic.
    Reflect.apply(nativeSet,localStorage,[key,targetRaw]);
    let lo=0,hi=12*1024*1024;
    const fit=n=>{try{Reflect.apply(nativeSet,localStorage,[filler,'x'.repeat(n)]);return true;}
      catch(e){assert.equal(e.name,'QuotaExceededError');return false;}};
    assert(!fit(hi));
    while(hi-lo>1){const m=Math.floor((lo+hi)/2);if(fit(m))lo=m;else hi=m;}
    assert(fit(lo));assert(!fit(hi));return lo;
  }
  function expectRejected(o,before,kind='QuotaExceededError'){
    assert.deepEqual(outcomes(),[kind]);assert.equal(raw(),before);assert.equal(event(o,'checkpoint'),0);
  }
  try {
    run('same-domain stale + cold + duplicate',()=>{
      direct(baseline());const a=owner(),b=owner();a.clear();assert(a.note('note-a'));stored();assert.equal(event(a,'checkpoint'),1);
      b.clear();assert(b.note('note-b'));stored();assert.equal(event(b,'checkpoint'),1);
      const expected={...baseline(),notes:['prior','note-a','note-b']};assert.deepEqual(read(),expected);assert.equal(b.count(),'3 / 3 已记录');
      const c=owner();c.show();assert.equal(c.count(),'3 / 3 已记录');a.clear();assert(a.note('note-b'));assert.deepEqual(outcomes(),[]);assert.equal(event(a,'checkpoint'),0);assert.equal(a.count(),'3 / 3 已记录');
    });
    run('cross-domain stale + duplicate exhibits UI',()=>{
      direct(baseline());const a=owner(),b=owner();b.show();b.tab('exhibits');
      a.clear();assert(a.note('note-a'));stored();b.clear();const target=museumExhibits[4].id;
      const result=b.stamp(target);assert.deepEqual(result,{fresh:true,count:2,total:6});stored();assert.equal(event(b,'checkpoint'),1);
      const expected={...baseline(),notes:['prior','note-a'],exhibits:[museumExhibits[0].id,target]};assert.deepEqual(read(),expected);assert.equal(b.count(),'2 / 6 枚印章');
      a.show();a.tab('exhibits');a.clear();assert.deepEqual(a.stamp(target),{fresh:false,count:2,total:6});assert.deepEqual(outcomes(),[]);assert.equal(a.count(),'2 / 6 枚印章');assert.equal(event(a,'checkpoint'),0);assert.equal(event(a,'complete'),0);
      a.clear();assert.deepEqual(a.stamp('invalid'),{fresh:false,count:2,total:6});assert.deepEqual(outcomes(),[]);assert.deepEqual(a.events,[]);
      const c=owner();c.show();c.tab('exhibits');assert.equal(c.count(),'2 / 6 枚印章');
    });
    run('remove then stale note cannot resurrect and real cold album',()=>{
      direct(baseline());const a=owner(),b=owner();a.preview(0);a.clear();a.remove();stored();assert.equal(a.count(),'0 / 12 张');assert(a.d.map['photo-preview'].hidden);
      b.clear();assert(b.note('note-b'));stored();assert.deepEqual(read(),{...baseline(),notes:['prior','note-b'],photos:[]});
      const c=owner();assert.equal(c.gallery().length,0);
    });
    run('two stale real captures retain order/cap/metadata; stale note not revive eviction',()=>{
      const album=album12();direct({...baseline(),photos:album});const a=owner(),b=owner(),old=owner();
      a.clear();a.capture(imageA,'合成A');stored();const first=read().photos[0];assert.equal(first.title,'合成A · 晴日');assert.deepEqual(read().photos,[first,...album.slice(0,11)]);
      b.clear();b.capture(imageB,'合成B');stored();const second=read().photos[0];assert.notEqual(first.src,second.src);assert.deepEqual(read().photos,[second,first,...album.slice(0,10)]);
      old.clear();assert(old.note('note-a'));stored();assert.deepEqual(read(),{...baseline(),notes:['prior','note-a'],photos:[second,first,...album.slice(0,10)]});
      const c=owner();assert.equal(c.gallery().length,12);assert.equal(c.gallery()[0].children[1].textContent,second.title);
    });
    run('ordinal, identical values, metadata, changed album refusal and re-selection',()=>{
      const x={...oldPhoto,meta:{slot:'x'}},y={...oldPhoto,meta:{slot:'y'}};
      direct({...baseline(),photos:[x,y,x]});const a=owner(),b=owner();
      a.preview(1);b.clear();assert(b.note('note-b'));stored();a.clear();a.remove();stored();assert.deepEqual(read().photos,[x,x]);assert.deepEqual(read().notes,['prior','note-b']);
      a.preview(1);a.clear();a.remove();stored();assert.deepEqual(read().photos,[x]);
      a.preview(0);b.clear();b.capture(imageA,'合成新图');stored();const after=raw();
      a.clear();a.remove();assert.deepEqual(outcomes(),[]);assert.equal(raw(),after);assert(a.d.map['photo-preview'].hidden);assert.equal(a.count(),'2 / 12 张');assert.equal(toast(a,'记录未保存'),1);
      a.preview(1);a.clear();a.remove();stored();assert.equal(read().photos.length,1);assert.equal(read().photos[0].title,'合成新图 · 晴日');
    });
    run('ordinary walk stale + repeat/full native quota + real completion frame',()=>{
      direct(baseline());const a=owner(),b=owner();a.note('note-a');b.start(ordinary);b.clear();b.walk(ordinary);stored();assert.equal(event(b,'complete'),1);assert(b.d.map['walk-hud'].hidden);assert.equal(toast(b,'步行完成'),1);
      assert.deepEqual(read().walks,[ordinary.id]);assert.deepEqual(read().notes,['prior','note-a']);
      const before=raw();fill(before);a.start(ordinary);a.clear();a.walk(ordinary);assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(event(a,'complete'),1);assert.equal(toast(a,'步行完成'),1);
    });
    run('actual full native quota: stale base protected, note/stamp/walk/capture retry',()=>{
      direct(baseline());const a=owner(),b=owner();a.note('note-a');const before=raw();fill(before);
      for(let i=0;i<2;i++){
        b.clear();assert(b.note('note-b'));expectRejected(b,before);assert.equal(b.count(),'2 / 3 已记录');assert.equal(toast(b,'本机相册存储已满'),1);assert.equal(toast(b,'手记已记录'),0);
        b.clear();assert.deepEqual(b.stamp(museumExhibits[1].id),{fresh:false,count:1,total:6});expectRejected(b,before);assert.equal(event(b,'complete'),0);
        b.start(ordinary);b.clear();b.walk(ordinary);assert.deepEqual(outcomes(),['QuotaExceededError']);assert.equal(raw(),before);assert.equal(event(b,'complete'),1);assert.equal(toast(b,'步行完成 · 记录未保存'),1);assert(b.d.map['walk-hud'].hidden);
        b.clear();b.capture(imageB,'合成满额');expectRejected(b,before);assert.equal(event(b,'shutter'),0);assert.equal(event(b,'capture'),0);
      }
      localStorage.removeItem(filler);b.clear();assert(b.note('note-b'));stored();
      b.clear();assert.deepEqual(b.stamp(museumExhibits[1].id),{fresh:true,count:2,total:6});stored();
      b.start(ordinary);b.clear();b.walk(ordinary);stored();assert.equal(toast(b,'步行完成'),1);
      b.clear();b.capture(imageB,'合成重试');stored();assert.equal(event(b,'shutter'),1);assert.equal(event(b,'capture'),1);
      const c=owner();c.show();assert.equal(c.count(),'3 / 3 已记录');assert.equal(c.gallery().length,2);
    });
    run('actual seasonal photo commit then separate genuine quota-rejected stamp, retry',()=>{
      const base=baseline();direct(base);
      // Obtain the exact real encoded first-photo value using actual capture
      // in a clean calibration owner, then reset only synthetic test data.
      const calibration=owner();calibration.update(places[season.stops.at(-1)[0]][0]);
      calibration.call(()=>{calibration.j.requestPhoto();calibration.j.capture(imageA);});
      const photoOnly=raw(),afterPhoto=read();
      assert.equal(afterPhoto.photos.length,2);assert.deepEqual(afterPhoto.walks,[]);
      const max=fill(photoOnly);
      assert.throws(()=>Reflect.apply(nativeSet,localStorage,[key,JSON.stringify({...afterPhoto,walks:[season.id]})]),e=>e.name==='QuotaExceededError');
      assert.equal(raw(),photoOnly);direct(base);
      const b=owner();b.start(season);b.clear();b.walk(season);assert.deepEqual(outcomes(),[]);
      b.call(()=>{b.j.requestPhoto();b.j.capture(imageA);});
      assert.deepEqual(outcomes(),['stored','QuotaExceededError']);assert.equal(raw(),photoOnly);
      assert.equal(event(b,'shutter'),1);assert.equal(event(b,'capture'),1);assert.equal(event(b,'complete'),1);assert.equal(toast(b,'寻访完成 · 印章未保存'),1);assert(b.d.map['walk-hud'].hidden);
      localStorage.removeItem(filler);b.start(season);b.clear();b.walk(season);b.call(()=>{b.j.requestPhoto();b.j.capture(imageA);});
      assert.deepEqual(outcomes(),['stored','stored']);assert.equal(event(b,'complete'),1);assert.equal(toast(b,'寻访完成 · 已盖章'),1);assert.deepEqual(read().walks,[season.id]);assert.equal(read().photos.length,3);assert(max>0);
    });
    run('legacy partial, unknown own extra, malformed non-target values unchanged',()=>{
      const legacy=JSON.parse('{"notes":["prior"],"photos":[{"src":"invalid"},{"src":"data:image/jpeg;base64,AA==","extra":true}],"walks":{"preserve":true},"exhibits":["unknown","bronze-ding"],"__proto__":{"qa":true},"constructor":{"v":3},"prototype":[1,2],"extra":{"nested":[0,false,null]}}');
      direct(legacy);const a=owner();a.clear();assert(a.note('note-a'));stored();assert.deepEqual(read(),{...legacy,notes:['prior','note-a']});assert(!Object.prototype.qa);
      const before=raw();a.clear();a.capture(imageA,'无效旧相册');assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);a.clear();a.preview(0);a.remove();assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);
      direct({notes:['prior'],legacy:{v:1}});const b=owner();const partial=raw();
      b.clear();assert(b.note('prior'));assert.deepEqual(outcomes(),[]);assert.equal(raw(),partial);
      b.clear();readFault=true;assert(b.note('note-a'));readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),partial);
      b.clear();assert(b.note('note-a'));stored();
      assert.deepEqual(read(),{notes:['prior','note-a'],legacy:{v:1},walks:[],exhibits:[],photos:[]});
      localStorage.removeItem(key);const first=owner();first.clear();assert(first.note('note-a'));stored();assert.deepEqual(read(),{notes:['note-a'],walks:[],exhibits:[],photos:[]});
    });
    run('strict unsafe raw and read failures do not overwrite, actual retry',()=>{
      for (const invalid of ['null','false','[]','{','{"notes":[],"notes":["prior"]}',' {"notes":[]}', '{"notes":[],"unsafe":9007199254740992}','{"notes":[],"unsafe":1e400}','{"notes":{}}']) {
        Reflect.apply(nativeSet,localStorage,[key,invalid]);const a=owner();a.clear();assert(a.note('note-a'));assert.deepEqual(outcomes(),[]);assert.equal(raw(),invalid);assert.equal(toast(a,'记录未保存'),1);
      }
      direct(baseline());const a=owner();const before=raw();a.clear();readFault=true;assert(a.note('note-a'));readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(toast(a,'记录未保存'),1);
      a.clear();assert(a.note('note-a'));stored();
    });
    run('over-cap legacy album never silently drops hidden records',()=>{
      const photos=[...album12(),{...oldPhoto,title:'超限旧图',meta:{index:12}}];
      direct({...baseline(),photos});const a=owner();a.clear();assert(a.note('note-a'));stored();assert.deepEqual(read().photos,photos);
      const before=raw();a.clear();a.capture(imageA,'合成超限拒绝');assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(event(a,'shutter'),0);
      a.preview(0);a.clear();a.remove();assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(a.count(),'12 / 12 张');
    });
    run('read failure in all writers, second-read failure and truthful completion',()=>{
      direct(baseline());const a=owner();const before=raw();
      a.clear();readFault=true;assert.deepEqual(a.stamp(museumExhibits[1].id),{fresh:false,count:1,total:6});readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(event(a,'checkpoint'),0);
      a.clear();readFault=true;a.capture(imageA,'合成读取失败');readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(event(a,'shutter'),0);assert.equal(event(a,'capture'),0);
      a.start(ordinary);a.clear();readFault=true;a.walk(ordinary);readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert.equal(toast(a,'步行完成 · 记录未保存'),1);assert.equal(event(a,'complete'),1);assert(a.d.map['walk-hud'].hidden);
      a.preview(0);a.clear();readFault=true;a.remove();readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert(!a.d.map['photo-preview'].hidden);
      a.clear();readFault=2;a.remove();readFault=false;assert.deepEqual(outcomes(),[]);assert.equal(raw(),before);assert(!a.d.map['photo-preview'].hidden);assert.equal(toast(a,'记录未保存'),1);
      a.clear();a.remove();stored();assert.equal(read().photos.length,0);
    });
    run('observed second-read conflict and explicit nonquota failure, retry without overwrite',()=>{
      direct(baseline());const a=owner();a.clear();
      const other={...baseline(),notes:['prior','note-b']};conflict=other;assert(a.note('note-a'));assert.deepEqual(outcomes(),[]);assert.deepEqual(read(),other);assert.equal(toast(a,'记录未保存'),1);assert.equal(a.count(),'2 / 3 已记录');
      a.clear();assert(a.note('note-a'));stored();assert.deepEqual(read().notes,['prior','note-b','note-a']);
      a.preview(0);a.clear();const before=raw();writeFault=true;a.remove();writeFault=false;assert.deepEqual(outcomes(),['SecurityError']);assert.equal(raw(),before);assert(!a.d.map['photo-preview'].hidden);assert.equal(toast(a,'记录未保存'),1);
      a.clear();a.remove();stored();assert(a.d.map['photo-preview'].hidden);assert.equal(read().photos.length,0);
    });
    run('unchanged guard/no-write paths, no frame polling',()=>{
      direct(baseline());const a=owner();
      for (const guard of ['inside','driving','overview']){
        a.clear();a.update(25,{[guard]:true});assert.equal(a.call(()=>a.j.writeNote()),false);assert.deepEqual(outcomes(),[]);assert.equal(reads,0);
      }
      a.clear();a.update(999);assert.equal(a.call(()=>a.j.writeNote()),false);assert.equal(reads,0);
      a.clear();a.update(25,{inside:true});a.click('photo-capture');assert(!a.j.capturePending);assert.equal(toast(a,'室内地点'),1);assert.deepEqual(outcomes(),[]);
      a.clear();for(let i=0;i<200;i++)a.update(999);assert.equal(reads,0);assert.deepEqual(outcomes(),[]);
    });
    // Cost measurement is deliberate and bounded, not a real-game frame or
    // hardware result. Actual JPEG data near the Web Storage quota where
    // native Canvas is available, with counters only around one action.
    let largeAlbum=null;
    if(native)run('bounded large real JPEG album action',()=>{
      const c=native.createCanvas(1024,1024),ctx=c.getContext('2d'),pixels=ctx.createImageData(1024,1024);
      let seed=177;
      for(let i=0;i<pixels.data.length;i+=4){
        seed=(Math.imul(seed,1664525)+1013904223)>>>0;
        pixels.data[i]=seed>>>24;pixels.data[i+1]=seed>>>16&255;pixels.data[i+2]=seed>>>8&255;pixels.data[i+3]=255;
      }
      ctx.putImageData(pixels,0,0);const src=c.toDataURL('image/jpeg',.77);
      const photos=[];for(let i=0;i<12;i++){
        const next=[...photos,{title:'合成大图'+i,src,meta:{index:i}}];
        try{direct({...baseline(),photos:next});photos.push(next.at(-1));}catch(e){assert.equal(e.name,'QuotaExceededError');break;}
      }
      assert(photos.length>=2);direct({...baseline(),photos});const bytes=Buffer.byteLength(raw());
      // Calibrate actual remaining capacity, then release it to leave a large
      // album without blocking the small operation being measured.
      const free=fill(raw());localStorage.removeItem(filler);const a=owner();a.clear();
      const t=performance.now();assert(a.note('note-a'));const elapsed=performance.now()-t;stored();
      assert.equal(reads,2);assert.deepEqual(read().photos,photos);
      largeAlbum={photoCount:photos.length,rawBytes:bytes,actualCalibratedFreeCodeUnits:free,actionMs:elapsed,reads,writes:writes.length};
    });
    console.log(JSON.stringify({state:'JOURNAL_SEQUENTIAL_NATIVE_PASS',cases:reports,
      realStorage:localStorage.constructor.name,actualOwner:createJournal.name,realThree:Three.REVISION,
      realNativeCanvas:!!native,canvasDraws:counters.canvasDraws,largeAlbum,scope:'synthetic isolated native storage, actual complete owner, DOM observer; no browser or real player data'}));
  } finally {
    Object.defineProperty(proto,'getItem',getDesc);Object.defineProperty(proto,'setItem',setDesc);
    localStorage.clear();assert.equal(localStorage.length,0);
  }
}
