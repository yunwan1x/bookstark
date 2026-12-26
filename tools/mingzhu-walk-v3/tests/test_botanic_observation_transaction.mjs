import assert from 'node:assert/strict';
import {test} from 'node:test';
import {spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';

// Isolated real Node Web Storage and Canvas. No player's profile or photos.
// Run the actual source journal factory and integration capture callback,
// alongside verbatim botanics progress methods and original virtual sites.
// The local DOM/notification adapter is not a browser or full park renderer.
if(!process.argv.includes('--storage-child')){
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')&&process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('plant observations commit only after real storage succeeds; original primary photo and retry semantics', {skip:!supported},()=>{
    const r=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',fileURLToPath(import.meta.url),'--storage-child'],{encoding:'utf8',timeout:90000});
    assert.ifError(r.error);assert.equal(r.status,0,r.stderr+r.stdout);
    assert.match(r.stdout,/BOTANIC_OBSERVATION_TRANSACTION_PASS/);console.log(r.stdout.trim());
  });
}else{
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');assert.equal(localStorage.length,0);
  const C=createRequire(import.meta.url)(process.env.MZ_JOURNAL_NATIVE_CANVAS||'@napi-rs/canvas');
  const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
  const hash=x=>createHash('sha256').update(String(x)).digest('hex');
  function cut(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);}
  const source=read('src/landmarks/parks/botanic-garden.js');
  const prior="      book.add(s.id);\n      try{localStorage.setItem(fieldKey,JSON.stringify([...book]));}catch{}";
  const current="      try{localStorage.setItem(fieldKey,JSON.stringify([...book,s.id]));}\n      catch(error){\n        toast('植物观察手记未收录',error?.name==='QuotaExceededError'\n          ?'照片已保存，但本机存储空间不足；腾出空间后可重新拍摄收录。'\n          :'照片已保存，但观察记录未能保存；请重新拍摄收录。');\n        return false;\n      }\n      book.add(s.id);";
  assert.equal(source.split(current).length,2);const original=source.replace(current,prior);
  const {pathLine}=await import('../src/landmarks/parks/feicui-lake.js');
  const {configureBotanicGround,botanicGardenAt,botanicWaterAt}=await import('../src/landmarks/parks/botanic-terrain.js');
  const map=JSON.parse(read('src/assets/botanic-map.json'));configureBotanicGround(map);
  const paths=new Map(Object.entries(map.walks).map(([id,[kind,width,points]])=>[id,{path:pathLine(points),width,ring:points}]));
  const south=paths.get('305870540').path;
  // Exact source methods (including guards, prompt, use and memory), exact
  // production site-building function and real game map data. Only graphics
  // construction is out of scope for this transaction test.
  function ownerFactory(s){return new Function('paths','south','botanicGardenAt','botanicWaterAt','toast','audio',
    cut(s,'const bearing=','function groveTree(')+cut(s,'function angleAt(','function gardenSigns(')+
    'const book=memory(),sites=gardenPlots(paths),[fx,fz]=angleAt(south,south.length-9,-3.75),board={x:fx,z:fz};'+
    cut(s,'  function nearby(p){','  return {views,sites,progress,walkingRoute,lightSites,reflections:')+
    'return {sites,progress,'+cut(s,'    prompt(p){','    update(p,time,dark,wet,smooth){')+'};');}
  const factories=[ownerFactory(original),ownerFactory(source)];
  assert.equal(hash(cut(original,'function memory(){','function groveTree(')),hash(cut(source,'function memory(){','function groveTree(')));
  const {createJournal}=await import('../src/ui/journal.js');
  const integration=read('src/core/integration.js'),engine=read('src/core/game.js.in');
  const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
  const namespace=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
  const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+namespace+';return __mzTHREE;')(()=>{throw Error('No renderer in the Native storage test');});
  let events=[],attempts=[],watch=false,fault=null;
  const callback='onCapture(){__mzBotanic.photograph(__mzBotanicPlayer());__mzDispatch?.photographed();}';
  assert.equal(integration.split(callback).length,2);
  const bindCallback=new Function('__mzBotanic','__mzBotanicPlayer','__mzDispatch','return ({'+callback+'}).onCapture');
  const audio={playCheckpoint:()=>events.push(['audio','checkpoint']),playMissionComplete:()=>events.push(['audio','complete']),playShutter:()=>events.push(['audio','shutter'])};
  const toast=(...v)=>events.push(['toast',...v]);
  class Element extends EventTarget{
    constructor(){super();this.hidden=true;this.textContent='';this.style={};this.dataset={};this.offsetWidth=1;
      this.classList={add:x=>{if(x==='photo-flash')events.push(['flash','add'])},remove:x=>{if(x==='photo-flash')events.push(['flash','remove'])}};}
    querySelectorAll(){return [];}setAttribute(){}removeAttribute(){}focus(){}append(){}
  }
  const nodes=new Map();globalThis.document={body:new Element(),getElementById(id){if(!nodes.has(id))nodes.set(id,new Element());return nodes.get(id);},createElement(name){return name==='canvas'?C.createCanvas(1,1):new Element();}};
  globalThis.matchMedia=()=>({matches:false});globalThis.Path2D=C.Path2D;
  const image=C.createCanvas(12,8),ctx=image.getContext('2d');ctx.fillStyle='#b49a78';ctx.fillRect(0,0,12,8);ctx.fillStyle='#385432';ctx.fillRect(4,1,5,6);
  const key='mingzhu.botanic.observations.v1',album='mingzhu.v3.journal',sentinel='__qa_other',filler='__qa_capacity';
  const priorAlbum=JSON.stringify({notes:['existing-note'],walks:[],exhibits:[],photos:[],unknown:{keep:true}});
  const proto=Object.getPrototypeOf(localStorage),desc=Object.getOwnPropertyDescriptor(proto,'setItem'),nativeSet=desc.value;
  const set=(k,v)=>Reflect.apply(nativeSet,localStorage,[k,v]);
  Object.defineProperty(proto,'setItem',{...desc,value:function(k,v){
    if(!watch)return Reflect.apply(nativeSet,this,[k,v]);
    const row={key:k,bytes:Buffer.byteLength(v),sha:hash(v),result:null};attempts.push(row);events.push(['write',k]);
    try{if(fault&&k===key)throw new DOMException('controlled secondary pre-write fault',fault);
      const res=Reflect.apply(nativeSet,this,[k,v]);row.result='stored';return res;
    }catch(error){row.result=error.name;throw error;}
  }});
  const make=v=>factories[v](paths,south,botanicGardenAt,botanicWaterAt,toast,()=>audio);
  const IDs=make(0).sites.map(s=>s.id);assert.deepEqual(IDs,['magnolia','plum','lotus','bonsai','shore']);
  assert.deepEqual(make(0).sites,make(1).sites);
  const player=s=>({x:s.x,z:s.z,cameraYaw:s.yaw,camYaw:s.yaw,outside:true,inside:false,overview:false,driving:false,cycling:false,time:1,location:'合成植物观察',weather:'sunny'});
  const resetEvents=()=>{events=[];attempts=[];};
  function prep(rank){watch=false;fault=null;localStorage.clear();set(album,priorAlbum);set(key,JSON.stringify(IDs.slice(0,rank)));set(sentinel,'preserve');resetEvents();}
  const outcomes=()=>attempts.map(x=>[x.key,x.result]);
  const records=()=>JSON.parse(localStorage.getItem(key));
  function journal(owner,p){
    const callback=bindCallback({photograph(s){const r=owner.photograph(s);events.push(['secondary',r]);return r;}},()=>p,{photographed(){events.push(['dispatch-order-recorder']);}});
    const j=createJournal({THREE:T,scene:new T.Scene(),sites:[],places:{},ground:()=>0,audio,toast,glowTexture:null,onCapture:callback,onOpen(){},onSeasonRoute(){}});
    j.update(p);return j;
  }
  function shot(j){j.requestPhoto();assert(j.capturePending);j.capture(image);assert(!j.capturePending);return localStorage.getItem(album);}
  function fillMax(){const fit=n=>{try{set(filler,'x'.repeat(n));return true;}catch(e){assert.equal(e.name,'QuotaExceededError');return false;}};let low=0,high=12*1024*1024;assert(!fit(high));while(high-low>1){const m=(high+low)>>1;if(fit(m))low=m;else high=m;}assert(fit(low));assert(!fit(high));return low;}
  const snapshot=(o,p,v)=>({progress:o.progress(),persisted:records(),cold:make(v).progress(),prompt:o.prompt(p)?.text,albumSHA:hash(localStorage.getItem(album)),photoCount:JSON.parse(localStorage.getItem(album)).photos.length,events:structuredClone(events),attempts:structuredClone(attempts)});
  const has=(kind,value)=>events.some(x=>x[0]===kind&&x[1]===value);
  const failureToast=quota=>[['toast','植物观察手记未收录',quota?'照片已保存，但本机存储空间不足；腾出空间后可重新拍摄收录。':'照片已保存，但观察记录未能保存；请重新拍摄收录。']];
  const feedback=()=>events.filter(e=>e[0]==='toast');
  function assertPrimary(mainRaw,count,dispatch=true){assert.equal(JSON.parse(mainRaw).photos.length,count);assert.deepEqual(JSON.parse(mainRaw).unknown,{keep:true});assert(has('audio','shutter'));assert(has('flash','remove')&&has('flash','add'));assert.equal(has('dispatch-order-recorder',undefined),dispatch);assert.match(nodes.get('photo-ready').textContent,new RegExp('相册 '+count+' 张'));assert.equal(localStorage.getItem(sentinel),'preserve');}
  const reports=[];
  try{
    // Calibrate primary raw from actual original journal, real Canvas JPEG.
    prep(0);let o=make(0),p=player(o.sites[0]),j=journal(o,p);watch=true;const primaryDraft=shot(j);watch=false;
    assertPrimary(primaryDraft,1);assert.deepEqual(outcomes(),[[album,'stored'],[key,'stored']]);assert.match(JSON.parse(primaryDraft).photos[0].src,/^data:image\/jpeg;base64,\/9j\//);
    for(const rank of [0,4]){
      const normal=[];
      for(const v of [0,1]){
        prep(rank);o=make(v);p=player(o.sites[rank]);j=journal(o,p);watch=true;const main=shot(j);watch=false;
        assert.equal(main,primaryDraft);assertPrimary(main,1);assert.deepEqual(outcomes(),[[album,'stored'],[key,'stored']]);assert.equal(o.progress().count,rank+1);assert.deepEqual(o.progress(),make(v).progress());assert.deepEqual(records(),IDs.slice(0,rank+1));assert(has('audio',rank===4?'complete':'checkpoint'));
        normal.push(snapshot(o,p,v));resetEvents();watch=true;assert.equal(o.photograph(p),false);watch=false;assert.equal(events.length+attempts.length,0);
      }
      assert.deepEqual(normal[0],normal[1]);reports.push({rank,normal:normal[1]});
      for(const v of [0,1]){
        prep(rank);o=make(v);p=player(o.sites[rank]);j=journal(o,p);const before=snapshot(o,p,v);set(album,primaryDraft);const maximum=fillMax();assert.throws(()=>set(key,JSON.stringify(IDs.slice(0,rank+1))),{name:'QuotaExceededError'});set(album,priorAlbum);
        resetEvents();watch=true;const main=shot(j);watch=false;
        assertPrimary(main,1);assert.equal(main,primaryDraft);assert.deepEqual(outcomes(),[[album,'stored'],[key,'QuotaExceededError']]);assert.deepEqual(records(),IDs.slice(0,rank));assert.equal(make(v).progress().count,rank);assert.equal(o.progress().count,rank+(v===0?1:0));assert(has('secondary',v===0));
        if(v===0){assert(has('audio',rank===4?'complete':'checkpoint'));assert(o.prompt(p).text.startsWith('查看'));}
        else {assert.deepEqual(feedback(),failureToast(true));assert(!has('audio','complete')&&!has('audio','checkpoint'));assert(o.prompt(p).text.startsWith('拍摄'));}
        const failed=snapshot(o,p,v);resetEvents();watch=true;assert.equal(o.photograph(p),false);watch=false;
        if(v===0)assert.equal(events.length+attempts.length,0);else{assert.deepEqual(outcomes(),[[key,'QuotaExceededError']]);assert.deepEqual(feedback(),failureToast(true));assert.deepEqual(o.progress(),before.progress);}
        localStorage.removeItem(filler);resetEvents();watch=true;let request=0;assert(o.use(p,()=>{request++;j.requestPhoto();}));
        if(v===0){assert.equal(request,0);assert(!j.capturePending);assert.equal(o.photograph(p),false);watch=false;assert.equal(attempts.length,0);assert.equal(records().length,rank);}
        else{assert.equal(request,1);assert(j.capturePending);j.capture(image);assert(!j.capturePending);watch=false;assert.deepEqual(outcomes(),[[album,'stored'],[key,'stored']]);assertPrimary(localStorage.getItem(album),2);assert.deepEqual(records(),IDs.slice(0,rank+1));assert.deepEqual(o.progress(),make(v).progress());assert(has('audio',rank===4?'complete':'checkpoint'));}
        const retry=snapshot(o,p,v);reports.push({rank,version:v===0?'old':'fixed',maximum,failed,retry});
        if(v===1){resetEvents();watch=true;assert.equal(o.photograph(p),false);watch=false;assert.equal(events.length+attempts.length,0);}
      }
    }
    for(const v of [0,1]){
      prep(0);o=make(v);p=player(o.sites[0]);j=journal(o,p);fillMax();resetEvents();watch=true;
      assert.equal(shot(j),priorAlbum);watch=false;assert.deepEqual(outcomes(),[[album,'QuotaExceededError']]);assert(!events.some(x=>['secondary','dispatch-order-recorder','audio','flash'].includes(x[0])));assert.equal(o.progress().count,0);reports.push({primaryFailure:v,snapshot:snapshot(o,p,v)});
      prep(0);o=make(v);p=player(o.sites[0]);j=journal(o,p);fault='SecurityError';watch=true;assert.equal(shot(j),primaryDraft);watch=false;fault=null;
      assertPrimary(primaryDraft,1);assert.deepEqual(outcomes(),[[album,'stored'],[key,'SecurityError']]);assert.equal(o.progress().count,v===0?1:0);
      if(v===1){assert.deepEqual(feedback(),failureToast(false));resetEvents();watch=true;assert.equal(o.photograph(p),true);watch=false;assert.deepEqual(outcomes(),[[key,'stored']]);assert.deepEqual(o.progress(),make(v).progress());}
      reports.push({injectedSecondarySecurityError:v,progress:o.progress()});
      prep(0);o=make(v);p=player(o.sites[0]);for(const [name,delta] of [['notOutside',{outside:false}],['overview',{overview:true}],['driving',{driving:true}],['cycling',{cycling:true}],['wrongAim',{cameraYaw:p.cameraYaw+Math.PI}],['far',{x:p.x+20,z:p.z+20}]]){
        resetEvents();watch=true;assert.equal(o.photograph({...p,...delta}),false,name);watch=false;assert.equal(events.length+attempts.length,0,name);
      }assert.equal(o.progress().count,0);reports.push({guards:v,count:6});
    }
    console.log('BOTANIC_OBSERVATION_TRANSACTION_PASS '+JSON.stringify({actualNative:true,engine:'embedded stock r187',scope:'real source methods, virtual map, real journal factory and exact integration callback; DOM and dispatch order recorders',primaryDraftSHA:hash(primaryDraft),primaryDraftBytes:Buffer.byteLength(primaryDraft),bodySHA:hash(cut(source,'    photograph(p){','    update(p,time,dark,wet,smooth){')),reports}));
  }finally{watch=false;Object.defineProperty(proto,'setItem',desc);localStorage.clear();assert.equal(localStorage.length,0);}
}
