import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

// Run the actual journal transaction methods in an explicitly isolated,
// native Web Storage process. No browser profile or player's data is opened.
const self=fileURLToPath(import.meta.url);
const child=process.argv.includes('--isolated-storage-child');
if (!child) {
  const supported=process.allowedNodeEnvironmentFlags.has('--experimental-webstorage')
    && process.allowedNodeEnvironmentFlags.has('--localstorage-file');
  test('actual note transaction: storage quota, rollback, retry, reload and unchanged guards', {skip:!supported},()=>{
    const run=spawnSync(process.execPath,['--experimental-webstorage','--localstorage-file=:memory:',self,'--isolated-storage-child'],{encoding:'utf8',timeout:30000});
    assert.ifError(run.error);
    assert.equal(run.status,0,run.stderr+run.stdout);
    assert.match(run.stdout,/NATIVE_JOURNAL_QUOTA_PASS/);
  });
} else {
  assert(process.execArgv.includes('--experimental-webstorage'));
  assert(process.execArgv.includes('--localstorage-file=:memory:'));
  assert.equal(localStorage.constructor.name,'Storage');
  assert.equal(localStorage.length,0);
  const source=readFileSync(new URL('../src/ui/journal.js',import.meta.url),'utf8');
  const museum=readFileSync(new URL('../src/landmarks/venues/museum-collection.js',import.meta.url),'utf8');
  const actualExhibits=new Function(museum.replace('export const museumExhibits','const museumExhibits')+';return museumExhibits')();
  function section(from,to){
    const a=source.indexOf(from),b=source.indexOf(to,a+from.length);
    assert(a>=0&&b>a);
    return source.slice(a,b);
  }
  const key='mingzhu.v3.journal',filler='__synthetic_test_filler';
  const make=new Function('museumExhibits','nearby','lastState','track','events',
    "const STORAGE='mingzhu.v3.journal',MAX_PHOTOS=12;"
    +section('function readProgress()','function node(')
    +'const saved=readProgress();'
    +'const toast=(...v)=>events.push(["toast",...v]);const audio={playCheckpoint:()=>events.push(["checkpoint"])};'
    +'const select=v=>events.push(["select",v]);const setOpen=v=>events.push(["open",v]);'
    +section('function persist()','function setOpen(')
    +section('function writeNote()','function requestPhoto()')
    +';return {writeNote,readProgress,saved,track:()=>track};');
  const site={id:'coffee',name:'合成测试手记'};
  const baseline={notes:['books'],walks:['season-mingzhu-bloom'],exhibits:[actualExhibits[0].id],photos:[{src:'data:image/jpeg;base64,AA==',title:'synthetic-id'}]};
  const oldString=JSON.stringify(baseline);
  const read=()=>JSON.parse(localStorage.getItem(key));
  const other=v=>({walks:v.walks,exhibits:v.exhibits,photos:v.photos});
  const proto=Object.getPrototypeOf(localStorage),desc=Object.getOwnPropertyDescriptor(proto,'setItem'),nativeSet=desc.value;
  const attempts=[];
  Object.defineProperty(proto,'setItem',{...desc,value:function(k,v){
    if(k!==key)return Reflect.apply(nativeSet,this,[k,v]);
    try{const result=Reflect.apply(nativeSet,this,[k,v]);attempts.push('stored');return result;}
    catch(error){attempts.push(error.name);throw error;}
  }});
  const create=(target=site,state={},track={site:target})=>{
    const events=[];return {events,...make(actualExhibits,target,state,track,events)};
  };
  const reset=owner=>{owner.events.length=0;attempts.length=0;};
  const oldError=[['toast','本机相册存储已满','可以在相册里移除旧照片。'],['select','places'],['open',true]];
  const success=[['checkpoint'],['toast','手记已记录',site.name],['select','places'],['open',true]];
  try {
    localStorage.setItem(key,oldString);
    const owner=create();
    let lo=0,hi=12*1024*1024;
    const fit=n=>{try{localStorage.setItem(filler,'x'.repeat(n));return true;}catch(error){assert.equal(error.name,'QuotaExceededError');return false;}};
    assert(!fit(hi));
    while(hi-lo>1){const mid=Math.floor((lo+hi)/2);if(fit(mid))lo=mid;else hi=mid;}
    assert(fit(lo));assert(!fit(hi));
    assert.throws(()=>localStorage.setItem(key,JSON.stringify({...baseline,notes:['books','coffee']})),{name:'QuotaExceededError'});
    // Repeated unsuccessful saves must never become a phantom duplicate.
    for(let i=0;i<2;i++){
      reset(owner);assert.equal(owner.writeNote(),true);
      assert.deepEqual(attempts,['QuotaExceededError']);
      assert.deepEqual(owner.events,oldError);
      assert.equal(owner.track(),null);
      assert.deepEqual(owner.saved,baseline);
      assert.equal(localStorage.getItem(key),oldString);
      assert.deepEqual(create().saved,baseline);
    }
    localStorage.removeItem(filler);reset(owner);
    assert.equal(owner.writeNote(),true);
    assert.deepEqual(attempts,['stored']);assert.deepEqual(owner.events,success);
    assert.deepEqual(read().notes,['books','coffee']);assert.deepEqual(other(read()),other(baseline));
    assert.deepEqual(owner.saved,read());
    // Already saved, including after cold reload, retains the no-write/UI path.
    for(const current of [owner,create()]){
      reset(current);assert.equal(current.writeNote(),true);
      assert.deepEqual(attempts,[]);assert.deepEqual(current.events,[['select','places'],['open',true]]);
    }
    // Normal new record with spare quota and unrelated navigation.
    localStorage.setItem(key,oldString);
    const unrelated={site:{id:'other'}},normal=create(site,{},unrelated);
    reset(normal);assert.equal(normal.writeNote(),true);
    assert.deepEqual(attempts,['stored']);assert.deepEqual(normal.events,success);assert.equal(normal.track(),unrelated);
    // Existing nonhandled interaction guards still produce no persistence or UI.
    for(const [target,state] of [[null,{}],[site,{inside:true}],[site,{driving:true}],[site,{overview:true}]]){
      const invalid=create(target,state);reset(invalid);assert.equal(invalid.writeNote(),false);
      assert.deepEqual(attempts,[]);assert.deepEqual(invalid.events,[]);
    }
    console.log('NATIVE_JOURNAL_QUOTA_PASS');
  } finally {
    Object.defineProperty(proto,'setItem',desc);
    localStorage.clear();
    assert.equal(localStorage.length,0);
  }
}
