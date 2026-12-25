import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Test real transaction and observation code using explicitly isolated native storage.
const self=fileURLToPath(import.meta.url);
if (!process.argv.includes('--isolated-storage-child')) {
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')
    && process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('actual stamp quota: rollback, final stamp, observation, retry, reload and guards', {skip:!supported},()=>{
    const run=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',self,'--isolated-storage-child'],{encoding:'utf8',timeout:30000});
    assert.ifError(run.error);
    assert.equal(run.status,0,run.stderr+run.stdout);
    assert.match(run.stdout,/NATIVE_JOURNAL_STAMP_QUOTA_PASS/);
  });
} else {
  assert(process.execArgv.includes('--experimental-webstorage'));
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');
  assert.equal(localStorage.length,0);
  const source=readFileSync(new URL('../src/ui/journal.js',import.meta.url),'utf8');
  const museum=readFileSync(new URL('../src/landmarks/venues/museum-collection.js',import.meta.url),'utf8');
  const room=readFileSync(new URL('../src/landmarks/venues/museum-room.js',import.meta.url),'utf8');
  const actualExhibits=new Function(museum.replace('export const museumExhibits','const museumExhibits')+';return museumExhibits')();
  assert.equal(actualExhibits.length,6);
  const slice=(code,from,to)=>{const a=code.indexOf(from),b=code.indexOf(to,a+from.length);assert(a>=0&&b>a);return code.slice(a,b);};
  const stamp=slice(source,'    stampExhibit(id) {','    setOpen,');
  const caller=slice(room,'  function use(toast){','  function frame(');
  const make=new Function('museumExhibits','events',
    "const STORAGE='mingzhu.v3.journal',MAX_PHOTOS=12;"
    +slice(source,'function readProgress()','function node(')
    +'const saved=readProgress();const open=true,selected="exhibits";'
    +'const toast=(...v)=>events.push(["toast",...v]);'
    +'const audio={playCheckpoint:()=>events.push(["checkpoint"]),playMissionComplete:()=>events.push(["complete"])};'
    +'const render=()=>events.push(["render",saved.exhibits.length]);'
    +slice(source,'function persist()','function setOpen(')
    +'return {saved,readProgress,'+stamp+'};');
  const makeCaller=new Function('museumExhibits','journal','spot','events',
    'let spin=0;const pi=Math.PI,study=null,onExit=()=>false,action=()=>"",exhibit=()=>spot;'
    +caller+';return {consumed:use((...v)=>events.push(["observe",...v])),spin};');
  const key='mingzhu.v3.journal',filler='__synthetic_stamp_quota_filler';
  const proto=Object.getPrototypeOf(localStorage),desc=Object.getOwnPropertyDescriptor(proto,'setItem'),nativeSet=desc.value;
  const attempts=[];
  Object.defineProperty(proto,'setItem',{...desc,value:function(k,v){
    if(k!==key)return Reflect.apply(nativeSet,this,[k,v]);
    try{const r=Reflect.apply(nativeSet,this,[k,v]);attempts.push('stored');return r;}
    catch(error){attempts.push(error.name);throw error;}
  }});
  const owner=()=>{const events=[];return {events,...make(actualExhibits,events)};};
  const clear=who=>{who.events.length=0;attempts.length=0;};
  const read=()=>JSON.parse(localStorage.getItem(key));
  const use=(who,target)=>{
    let result;
    const journal={stampExhibit(id){assert.equal(id,target.id);return result=who.stampExhibit(id);}};
    const viewed=makeCaller(actualExhibits,journal,{id:target.id},who.events);
    assert.deepEqual(viewed,{consumed:true,spin:target.id==='mineral-cluster'?Math.PI/3:0});
    return result;
  };
  const unchanged=(value,baseline)=>{for(const field of ['notes','walks','photos'])assert.deepEqual(value[field],baseline[field]);};
  const other={notes:['synthetic-note'],walks:['synthetic-walk'],photos:[{src:'data:image/jpeg;base64,AA==',title:'synthetic'}]};
  const quotaError=['toast','本机相册存储已满','可以在相册里移除旧照片。'];
  function fill(baseline,target){
    let lo=0,hi=12*1024*1024;
    const fit=n=>{try{localStorage.setItem(filler,'x'.repeat(n));return true;}catch(error){assert.equal(error.name,'QuotaExceededError');return false;}};
    assert(!fit(hi));while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(fit(mid))lo=mid;else hi=mid;}
    assert(fit(lo));assert(!fit(hi));
    assert.throws(()=>Reflect.apply(nativeSet,localStorage,[key,JSON.stringify({...baseline,exhibits:[...baseline.exhibits,target.id]})]),{name:'QuotaExceededError'});
  }
  try{
    for(const rank of [1,5]){
      localStorage.clear();const target=actualExhibits[rank];
      const baseline={...other,exhibits:actualExhibits.slice(0,rank).map(e=>e.id)},before=JSON.stringify(baseline);
      localStorage.setItem(key,before);const who=owner();const oldArray=who.saved.exhibits;fill(baseline,target);
      for(let retry=0;retry<2;retry++){
        clear(who);assert.deepEqual(use(who,target),{fresh:false,count:rank,total:6});
        assert.deepEqual(attempts,['QuotaExceededError']);assert.deepEqual(who.events,[quotaError,['observe',target.name,target.text]]);
        assert.equal(who.saved.exhibits,oldArray);assert.deepEqual(who.saved,baseline);
        assert.equal(localStorage.getItem(key),before);assert.deepEqual(owner().saved,baseline);
      }
      localStorage.removeItem(filler);clear(who);
      assert.deepEqual(use(who,target),{fresh:true,count:rank+1,total:6});
      const suffix=rank===5?'　双馆印章已集齐。':`　印章 ${rank+1}/6。`;
      assert.deepEqual(who.events,[['render',rank+1],[rank===5?'complete':'checkpoint'],['observe',target.name,target.text+suffix]]);
      assert.deepEqual(attempts,['stored']);assert.deepEqual(read().exhibits,[...baseline.exhibits,target.id]);
      assert.deepEqual(who.saved,read());assert.equal(who.saved.exhibits,oldArray);unchanged(read(),baseline);
      const cold=owner();assert.deepEqual(cold.saved,who.saved);
      for(const current of [who,cold]){
        clear(current);assert.deepEqual(use(current,target),{fresh:false,count:rank+1,total:6});
        assert.deepEqual(attempts,[]);assert.deepEqual(current.events,[['observe',target.name,target.text]]);
        clear(current);assert.deepEqual(current.stampExhibit('__invalid_synthetic_stamp__'),{fresh:false,count:rank+1,total:6});
        assert.deepEqual(attempts,[]);assert.deepEqual(current.events,[]);unchanged(read(),baseline);
      }
      localStorage.setItem(key,before);const normal=owner();clear(normal);
      assert.deepEqual(use(normal,target),{fresh:true,count:rank+1,total:6});
      assert.deepEqual(attempts,['stored']);assert.deepEqual(normal.events,[['render',rank+1],[rank===5?'complete':'checkpoint'],['observe',target.name,target.text+suffix]]);
      assert.deepEqual(owner().saved,normal.saved);unchanged(read(),baseline);
    }
    console.log('NATIVE_JOURNAL_STAMP_QUOTA_PASS');
  }finally{Object.defineProperty(proto,'setItem',desc);localStorage.clear();assert.equal(localStorage.length,0);}
}
