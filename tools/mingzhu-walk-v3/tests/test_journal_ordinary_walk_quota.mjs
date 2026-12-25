import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// The actual transaction method runs in genuine isolated native Web Storage.
// Synthetic checkpoint events only: full owner navigation and photo guards
// have separate integration coverage. No browser profile or user data.
const self=fileURLToPath(import.meta.url);
if (!process.argv.includes('--isolated-storage-child')) {
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')
    && process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('actual walk-history quota: completion is real, rollback and retry are durable', {skip:!supported},()=>{
    const run=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',self,'--isolated-storage-child'],{encoding:'utf8',timeout:30000});
    assert.ifError(run.error);assert.equal(run.status,0,run.stderr+run.stdout);
    assert.match(run.stdout,/NATIVE_JOURNAL_WALK_QUOTA_PASS/);
  });
} else {
  assert(process.execArgv.includes('--experimental-webstorage'));
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');assert.equal(localStorage.length,0);
  const source=readFileSync(new URL('../src/ui/journal.js',import.meta.url),'utf8');
  const museum=readFileSync(new URL('../src/landmarks/venues/museum-collection.js',import.meta.url),'utf8');
  const actualExhibits=new Function(museum.replace('export const museumExhibits','const museumExhibits')+';return museumExhibits')();
  function section(from,to){
    const a=source.indexOf(from),b=source.indexOf(to,a+from.length);
    assert(a>=0&&b>a);return source.slice(a,b);
  }
  const key='mingzhu.v3.journal',filler='__synthetic_walk_quota_filler';
  const make=new Function('museumExhibits','events',
    "const STORAGE='mingzhu.v3.journal',MAX_PHOTOS=12;"
    +section('function readProgress()','function node(')
    +'const saved=readProgress();let track=null;const halo={visible:false},walkHud={hidden:true},open=true;'
    +'const toast=(...v)=>events.push(["toast",...v]);const audio={playCheckpoint:()=>events.push(["checkpoint"]),playMissionComplete:()=>events.push(["complete"])};'
    +'const render=()=>events.push(["render",saved.walks.length]);'
    +section('function persist()','function setOpen(')
    +section('function advanceWalk()','function refresh(')
    +';return {saved,advanceWalk,start(route){track={route,index:0};halo.visible=true;walkHud.hidden=false},track:()=>track,halo,walkHud};');
  const proto=Object.getPrototypeOf(localStorage),desc=Object.getOwnPropertyDescriptor(proto,'setItem'),nativeSet=desc.value,attempts=[];
  Object.defineProperty(proto,'setItem',{...desc,value:function(k,v){
    if(k!==key)return Reflect.apply(nativeSet,this,[k,v]);
    try{const r=Reflect.apply(nativeSet,this,[k,v]);attempts.push('stored');return r;}
    catch(error){attempts.push(error.name);throw error;}
  }});
  const create=()=>{const events=[];return {events,...make(actualExhibits,events)};};
  const baseline={notes:['synthetic-note'],walks:['synthetic-previous-walk'],exhibits:[actualExhibits[0].id],photos:[{src:'data:image/jpeg;base64,AA==',title:'synthetic-photo'}]};
  const baseString=JSON.stringify(baseline);
  const stopNames=['合成检查一','合成检查二','合成检查三'];
  const route={id:'synthetic-ordinary-route',name:'合成步行',finishHint:'合成完成说明',stops:stopNames.map((name,i)=>['synthetic-stop-'+i,name])};
  const season={...route,id:'synthetic-season-route',name:'合成季节寻访',label:'合成季节章'};
  const read=()=>JSON.parse(localStorage.getItem(key));
  const other=v=>({notes:v.notes,exhibits:v.exhibits,photos:v.photos});
  const quotaError=['toast','本机相册存储已满','可以在相册里移除旧照片。'];
  const reset=owner=>{owner.events.length=0;attempts.length=0;};
  function fill(before,nextId){
    const raw=JSON.stringify(before);
    let lo=0,hi=12*1024*1024;
    const fit=n=>{try{localStorage.setItem(filler,'x'.repeat(n));return true;}catch(error){assert.equal(error.name,'QuotaExceededError');return false;}};
    assert(!fit(hi));while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(fit(mid))lo=mid;else hi=mid;}
    assert(fit(lo));assert(!fit(hi));
    assert.throws(()=>Reflect.apply(nativeSet,localStorage,[key,JSON.stringify({...before,walks:[...before.walks,nextId]})]),{name:'QuotaExceededError'});
    assert.equal(localStorage.getItem(key),raw);
  }
  function finish(owner,walk,title,writeOutcome){
    const priorCount=owner.saved.walks.length;
    reset(owner);owner.start(walk);
    for(let i=0;i<2;i++){
      owner.advanceWalk();
      assert.equal(owner.track().index,i+1);
      assert.equal(owner.halo.visible,true);assert.equal(owner.walkHud.hidden,false);
      assert.deepEqual(attempts,[]);
      assert.deepEqual(owner.events.slice(i*3,i*3+3),[
        ['checkpoint'],['toast','已抵达 · '+stopNames[i],'下一站 · '+stopNames[i+1]],['render',priorCount]]);
    }
    owner.advanceWalk();
    assert.equal(owner.track(),null);assert.equal(owner.halo.visible,false);assert.equal(owner.walkHud.hidden,true);
    assert.deepEqual(attempts,writeOutcome?[writeOutcome]:[]);
    const expectedTail=writeOutcome==='QuotaExceededError'?[quotaError]:[];
    expectedTail.push(['complete'],['toast',title,walk.finishHint],['render',owner.saved.walks.length]);
    assert.deepEqual(owner.events.slice(6),expectedTail);
    assert.equal(owner.events.filter(e=>e[0]==='complete').length,1);
  }
  try {
    localStorage.setItem(key,baseString);const original=create(),arr=original.saved.walks;
    fill(baseline,route.id);
    for(let i=0;i<2;i++){
      finish(original,route,'步行完成 · 记录未保存','QuotaExceededError');
      assert.equal(original.saved.walks,arr);assert.deepEqual(original.saved,baseline);
      assert.equal(localStorage.getItem(key),baseString);assert.deepEqual(create().saved,baseline);
    }
    localStorage.removeItem(filler);
    finish(original,route,'步行完成','stored');
    const recorded={...baseline,walks:[...baseline.walks,route.id]};
    assert.equal(original.saved.walks,arr);assert.deepEqual(read(),recorded);
    assert.deepEqual(create().saved,recorded);
    // A genuinely completed repeat requires no storage write, even while full.
    fill(recorded,'synthetic-unused-over-quota-route');
    for(const who of [original,create()]){
      finish(who,route,'步行完成',null);
      assert.deepEqual(who.saved,recorded);assert.deepEqual(read(),recorded);
    }
    localStorage.removeItem(filler);assert.deepEqual(other(read()),other(baseline));
    // Existing seasonal storage success/failure text and rollback stay intact.
    // The real photo-dependent route is tested by the separate full-owner gate.
    const seasonal=create();fill(recorded,season.id);
    finish(seasonal,season,'寻访完成 · 印章未保存','QuotaExceededError');
    assert.deepEqual(seasonal.saved,recorded);assert.deepEqual(read(),recorded);
    localStorage.removeItem(filler);
    finish(seasonal,season,'寻访完成 · 已盖章','stored');
    const all={...recorded,walks:[...recorded.walks,season.id]};
    assert.deepEqual(read(),all);assert.deepEqual(create().saved,all);
    finish(seasonal,season,'寻访完成 · 已盖章',null);
    assert.deepEqual(other(read()),other(baseline));
    // Fresh ordinary positive, with capacity.
    localStorage.setItem(key,baseString);
    const normal=create();finish(normal,route,'步行完成','stored');
    assert.deepEqual(read(),recorded);assert.deepEqual(create().saved,recorded);
    console.log('NATIVE_JOURNAL_WALK_QUOTA_PASS');
  } finally {
    Object.defineProperty(proto,'setItem',desc);localStorage.clear();assert.equal(localStorage.length,0);
  }
}
