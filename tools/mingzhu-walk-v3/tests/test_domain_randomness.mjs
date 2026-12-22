// Software-only regression of the actual BookStark modules. No browser, microphone,
// real saves, global random replacement, or claim of GPU/render timings.
// Build the regular release first. MZ_RNG_RELEASE selects a frozen A/B directory;
// MZ_RNG_BASELINE=1 runs the unchanged game contract against A.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import test from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

const old=process.env.MZ_RNG_BASELINE==='1';
const release=process.env.MZ_RNG_RELEASE??fileURLToPath(new URL('../release/',import.meta.url));
const entry=readFileSync(resolve(release,'game.js'),'utf8');
const load=name=>import(pathToFileURL(resolve(release,name+'.js')));
const nativeRandom=Math.random;
const progress='mingzhu.v2.progress', thoughts='mingzhu.thoughts', fleet='mz-fleet-print-v1';
const oldSave={visited:['huiyuan'],deliveries:8,carIndex:1,outfitIndex:2};
const oldVoice={last:1,remaining:[2,4,6],lastPhrase:20,phrases:[24,25,35],sayNext:false,untilNickname:1};
const capturedFleet=2746317213;
const noop=()=>{};
class Element {
  constructor(){this.hidden=false;this.textContent='';this.style={};this.dataset={};this.children=[];
    this.classList={add:noop,remove:noop,toggle:noop};}
  append(...nodes){this.children.push(...nodes);}
  replaceChildren(...nodes){this.children=nodes;}
  addEventListener(type,fn){this['on'+type]=fn;}
  setAttribute(key,value){(this.attributes??={})[key]=value;}
}
function ui(voice=oldVoice){
  const map=new Map(),storage=new Map([[progress,JSON.stringify(oldSave)],[fleet,String(capturedFleet)],
    [thoughts,JSON.stringify(voice)]]),writes=[];
  const find=id=>{if(!map.has(id))map.set(id,new Element());return map.get(id);};
  globalThis.document={body:new Element(),hidden:false,getElementById:find,querySelectorAll:()=>[],
    createElement:()=>new Element()};
  globalThis.localStorage={getItem:key=>storage.get(key)??null,
    setItem(key,value){writes.push(key);storage.set(key,String(value));}};
  return {find,storage,writes,getSave:()=>JSON.parse(storage.get(progress)),
    getVoice:()=>JSON.parse(storage.get(thoughts)),toast:()=>find('game-toast').children.map(o=>o.textContent)};
}
globalThis.Image=class {naturalWidth=128;naturalHeight=128;decode(){return new Promise(noop);}};
ui();
const [gameplay,characters,population,audioAsset,city,fleetArt,contact]=await Promise.all(
 ['gameplay','characters','cartoon-population','audio','city-simulation','fleet-art','drive-impact'].map(load));

function actual(name){
  const first=entry.indexOf('\nfunction '+name+'(');
  assert.ok(first>=0,name);
  const last=entry.indexOf('\n}',first);
  assert.ok(last>first,name);
  return entry.slice(first+1,last+2);
}
const wire=entry.match(/^\s*H\('missionBtn'\)\.onclick = \(\) => __mzGame\.toggleMission\(o9, s9\);$/m)?.[0];
assert.ok(wire,'actual game uses the button handler');
const delivery=entry.match(/missionRandom:\s*(__mzDomainRandom\('[^']+'\))/)?.[1];
const thoughtOption=entry.match(/var __mzAudio=__mzCreateAudio\((\{thoughtRandom:__mzDomainRandom\('[^']+'\)\})?\)/)?.[1];
assert.equal(Boolean(delivery),!old);
assert.equal(Boolean(thoughtOption),!old);
const makeRuntime=new Function('T','createCharacterFactory','advanceGait','impacts','randomStream','globalThis','Date',`
  const {Group:yn,Bone:Jr,Skeleton:Bee,SkinnedMesh:Ree,BufferGeometry:_r,Float32BufferAttribute:F,
    Uint16BufferAttribute:sr,MeshStandardMaterial:L,MeshPhysicalMaterial:Ea,Color:P,
    CanvasTexture:yi,SRGBColorSpace:Ke,PlaneGeometry:ma,Sphere:ur,Vector3:N,Mesh:I}=T;
  let __mzSessionRandomSeed,characterFactory;
  ${old?'':actual('__mzDomainRandom')}
  ${actual('Vle')}
  ${actual('ip')}
  return {walker:ip, character:Vle, delivery:()=>${delivery??'undefined'},
    thoughts:()=>(${thoughtOption??'undefined'}), domain:${old?'undefined':'__mzDomainRandom'}};
`);
function runtime(seed=0xf4339471,entropy=true){
  let draws=0;
  const env=entropy?{crypto:{getRandomValues(array){draws++;array[0]=seed;return array;}}}:{};
  const r=makeRuntime(T,characters.createCharacterFactory,characters.advanceGait,contact.contactSystem(),
    city.randomStream,env,{now:()=>seed});
  return {...r,entropy:()=>draws};
}
const keys=['mall','mingzhuNortheastApron','oufengWestPlaza'];
const makePlaces=(...coords)=>Object.fromEntries(coords.map((v,i)=>[keys[i],Array.isArray(v)?v:[v,0]]));
const sceneFrame=(x=0,z=0,dt=0)=>({dt,time:9,px:x,py:0,pz:z,heading:0,camYaw:0,
  driving:false,speed:0,steer:0,braking:false,shift:false,overview:false,inside:false});
function gameHost(places,random=runtime().delivery()){
  const d=ui(),calls={start:0,delivered:0,checkin:0,car:[],outfit:[]};
  const api=gameplay.createGameplay({THREE:T,scene:new T.Scene(),vehicle:{select(preset){calls.car.push(preset.plate);}},
    getGroundY:()=>0,places,missionRandom:random,callbacks:{onOutfitChange(value){calls.outfit.push(value);}},
    audio:{get enabled(){return false;},playMissionStart(){calls.start++;},playMissionComplete(){calls.delivered++;},
      playCheckpoint(){calls.checkin++;}},onWeatherChange:noop});
  const click=new Function('H','__mzGame',`let o9,s9;${wire}\nreturn (x,z)=>{o9=x;s9=z;H('missionBtn').onclick();};`)(d.find,api);
  return {...d,calls,api,click,step:(...args)=>api.update(sceneFrame(...args))};
}
function order(d,dist,limit){
  const [name,detail]=d.toast();assert.match(name,/^新配送单 · 前往 /);
  assert.equal(detail,`距离约 ${Math.round(dist)} 米 · 限时 ${limit} 秒（建议开车前往）`);
  assert.equal(d.find('mission-hud').hidden,false);
  return name.replace(/^新配送单 · 前往 /,'');
}

test('real delivery button retains inclusive 220–1600 selection and exclusive fallback 120',()=>{
  for(const {at,length,time,expected} of [
    {at:[219.99,220,1600.01],length:220,time:42,expected:'明珠广场'},
    {at:[1600,219.99,1600.01],length:1600,time:167,expected:'正大广场'},
    {at:[120,120.001,0],length:120.001,time:40,expected:'明珠广场'},
    {at:[1600.01,118,120],length:1600.01,time:167,expected:'正大广场'},
  ]){
    let draws=0;const d=gameHost(makePlaces(...at),()=>{draws++;return .71;});
    d.click(0,0);assert.equal(order(d,length,time),expected);assert.equal(d.calls.start,1);
    assert.equal(draws,Number(!old));assert.equal(d.getSave().deliveries,8);
  }
});

test('no target, cancel, timeout, grade/reward and original stored car/outfit',()=>{
  let draws=0;const miss=gameHost(makePlaces(119.9,120,0),()=>{draws++;return .52;});
  miss.click(0,0);assert.equal(miss.calls.start,0);assert.equal(draws,0);
  assert.deepEqual(miss.toast(),[]);assert.deepEqual(miss.getSave(),oldSave);
  const d=gameHost(makePlaces(385),()=>{draws++;return .51;});
  assert.equal(d.api.preset.plate,'皖A·8629M');assert.deepEqual(d.calls.car,['皖A·8629M']);
  assert.equal(fleetArt.fleetSeed,capturedFleet);assert.equal(d.storage.get(fleet),String(capturedFleet));
  assert.deepEqual(d.calls.outfit,[2]);assert.deepEqual(d.getSave(),oldSave);
  d.click(0,0);assert.equal(order(d,385,57),'正大广场');
  d.click(0,0);assert.match(d.toast()[0],/已取消/);assert.equal(d.find('mission-hud').hidden,true);
  assert.equal(draws,Number(!old),'cancellation consumes no new choice');
  d.click(0,0);d.step(0,0,58);assert.match(d.toast()[0],/超时/);assert.equal(d.calls.delivered,0);
  d.click(0,0);d.step(357,0,1);assert.equal(d.calls.delivered,0,'exactly 28m is outside completion');
  d.step(358,0,1);assert.match(d.toast()[0],/送达 正大广场！S 级飞驰/);
  assert.deepEqual(d.getSave(),{...oldSave,deliveries:9});
  d.step(358,0,1);assert.equal(d.calls.delivered,1);assert.equal(d.calls.checkin,0);
  assert.deepEqual(d.writes,[progress,progress]);
});

function makeRenderPressure(count){
  const made=[];
  for(let n=0;n<count;n++){
    const g=new T.Group(),geometry=new T.PlaneGeometry(1,1),material=new T.MeshBasicMaterial();
    const mesh=new T.Mesh(geometry,material);g.add(mesh);g.updateMatrixWorld(true);
    made.push(g.uuid,mesh.uuid,geometry.uuid,material.uuid);geometry.dispose();material.dispose();
  }
  assert.equal(new Set(made).size,made.length);
  return made;
}
function atDetail(w,dist,time,paint=false){
  const camera=new T.PerspectiveCamera();camera.position.set(dist,.89,0);camera.updateMatrixWorld(true);
  w.userData.face(camera,0,time,true);w.updateMatrixWorld(true);
  const rig=w.children[1],mesh=rig.children.find(o=>o.isSkinnedMesh);
  if(paint){assert.equal(rig.visible,true);mesh.onBeforeRender(null,null,camera);}
  return [rig.visible,rig.visible&&paint?mesh.geometry:null];
}
function checkLOD(w){
  assert.equal(atDetail(w,17,1)[0],false,'entry LOD stays distant until below 16m');
  assert.equal(atDetail(w,15.9,1.1)[0],true);
  assert.equal(atDetail(w,17.9,1.2)[0],true,'active rig retained until 18m');
  assert.equal(atDetail(w,18.1,1.3)[0],false);
  const [_,normal]=atDetail(w,5.1,1.4,true),[__,near]=atDetail(w,4.9,1.5,true);
  assert.notEqual(near.uuid,normal.uuid,'geometry is instantiated by actual close LOD');
  assert.equal(atDetail(w,6.1,1.6,true)[1],near);
  assert.equal(atDetail(w,6.3,1.7,true)[1],normal);
  return [normal.uuid,near.uuid];
}

test('adult and child role bags remain without replacement; keyed roles and wardrobe unchanged',()=>{
  const select=population.residentSelector(city.randomStream('test/resident'));
  const canonical=population.residentProfiles.slice(0,-6);
  const adult=canonical.filter(({age})=>['young','adult','senior'].includes(age)).map(x=>x.design);
  const child=canonical.filter(({age})=>age==='child').map(x=>x.design);
  for(const [want,isChild,role] of [[adult,false,'adult'],[child,true,'child']])for(let cycle=0;cycle<3;cycle++){
    const got=Array.from({length:want.length},()=>select(0,isChild,role).design);
    assert.deepEqual(got.sort((a,b)=>a-b),want);
  }
  const selected=select({staff:719},false,'adult');assert.equal(selected.design,adult[719%adult.length]);
  for(let i=0;i<4;i++)assert.equal(select(i,false,'player').design,canonical.length+i);
  assert.equal(select('checkout',false,'staff').badge,true);
});

test('real character detail thresholds, while renderer-only UUID/LOD work leaves candidate gameplay and portraits stable',()=>{
  function run(pressure,seed){
    const r=runtime(seed);const seen=[],uuids=[];
    if(pressure)uuids.push(...makeRenderPressure(7));
    const d=gameHost(makePlaces(242,480,720),r.delivery());
    for(let i=0;i<10;i++){
      const actor=r.walker(i%4,false,'adult');
      if(pressure&&i<3){uuids.push(...checkLOD(actor),...makeRenderPressure(i+1));}
      else {assert.equal(atDetail(actor,22,i+1)[0],false);uuids.push(actor.uuid);}
      const {id,design,age,hair,palette}=actor.userData.mzPortrait;seen.push([id,design,age,hair,palette]);
      d.click(0,0);const title=d.toast()[0];assert.match(title,/^新配送单/);
      seen.push(d.toast());d.click(0,0);
    }
    assert.equal(r.entropy(),Number(!old));assert.equal(d.calls.start,10);assert.deepEqual(d.getSave(),oldSave);
    return {seen,uuids};
  }
  const seed=0xf4339471,lean=run(false,seed),busy=run(true,seed);
  assert.notDeepEqual(lean.uuids,busy.uuids);assert.equal(Math.random,nativeRandom);
  if(!old){
    assert.deepEqual(lean.seen,busy.seen);
    assert.deepEqual(run(false,9886).seen,run(true,9886).seen);
    assert.notDeepEqual(lean.seen,run(false,9886).seen);
  }
});

if(!old)test('face and bag consume independent injected streams; keyed adult leaves the old shuffle path alone',()=>{
  ui();
  const agent=(face,bag)=>characters.createCharacterFactory(T,{faceRandom:face,bagRandom:bag});
  const a=agent(()=>0,city.randomStream('wardrobe/control'));
  const b=agent(()=>.99,city.randomStream('wardrobe/control'));
  const snap=actor=>actor.group.userData.mzPortrait;
  const before=snap(b({staff:719},false,'adult'));assert.ok(['young','adult','senior'].includes(before.age));
  const variations=[];
  for(let i=0;i<12;i++){
    const aa=snap(a(i,false,'adult')),bb=snap(b(i,false,'adult'));
    assert.equal(aa.design,bb.design);assert.equal(aa.age,bb.age);variations.push(aa.id!==bb.id);
  }
  assert.ok(variations.some(Boolean));
  const c=agent(()=>0,city.randomStream('wardrobe/control'));
  const d=agent(()=>0,city.randomStream('wardrobe/control'));
  const pinned=population.residentProfiles.find(p=>p.age==='adult').design;
  assert.equal(snap(c({catalogue:pinned},false,'adult')).design,pinned);
  d(0,false,'adult');
  assert.deepEqual(snap(c(2,false,'adult')),snap(d(2,false,'adult')),'highlighted adult still consumes the original draw');
});

function node(){
  const param={value:0,setValueAtTime:noop,setTargetAtTime:noop,exponentialRampToValueAtTime:noop,linearRampToValueAtTime:noop};
  return {gain:{...param},frequency:{...param},Q:{...param},pan:{...param},connect(dest){return dest;},start:noop,stop:noop,disconnect:noop};
}
class TestAudioContext {
  state='running';sampleRate=320;currentTime=0;destination=node();
  createBuffer(_channels,size){const data=new Float32Array(size);return {getChannelData:()=>data};}
  createBufferSource(){return node();}createGain(){return node();}createStereoPanner(){return node();}
  createOscillator(){return node();}createBiquadFilter(){return node();}decodeAudioData(){return Promise.resolve({});}
}
async function voiceTrace(pressure,seed=88134,save=oldVoice){
  const d=ui(save),r=runtime(seed);
  globalThis.window={AudioContext:TestAudioContext};
  const engine=audioAsset.createAudioEngine(r.thoughts());
  engine.unlock();assert.equal(engine.audible,true);
  assert.deepEqual(d.getVoice(),save);
  assert.equal(engine.thought(0,'street'),false);
  document.hidden=true;assert.equal(engine.thought(20000,'school'),false);document.hidden=false;
  assert.deepEqual(d.getVoice(),save,'a refused line does not consume persistent pool entries');
  const reads=[];
  for(let n=1;n<=4;n++){
    if(pressure)makeRenderPressure(n+2);
    assert.equal(engine.thought(40000*n,'school'),true);
    await Promise.resolve();
    assert.equal(d.find('voice-caption').hidden,false);assert.ok(d.find('voice-caption').textContent.length>3);
    const after=d.getVoice();
    if(!Object.hasOwn(save,'phrases'))assert.equal(typeof after.lastPhrase,'number');
    if(n===1&&save===oldVoice){assert.notEqual(after.last,1);assert.ok(oldVoice.remaining.includes(after.last));
      assert.deepEqual(after.phrases,oldVoice.phrases);}
    assert.deepEqual(Object.keys(after),['remaining','last','phrases','lastPhrase','sayNext','untilNickname']);
    reads.push([after,d.find('voice-caption').textContent]);engine.quiet();
  }
  assert.deepEqual(d.writes,[thoughts,thoughts,thoughts,thoughts]);
  return reads;
}

test('real audio rotation keeps saved story/sayings and does not consume a rejected line',async()=>{
  const clean=await voiceTrace(false),busy=await voiceTrace(true);
  if(!old)assert.deepEqual(clean,busy);
  const legacy={last:3,remaining:[4,6,7],untilNickname:2};
  assert.equal((await voiceTrace(true,88134,legacy)).length,4);
  assert.equal(Math.random,nativeRandom);
});

if(!old)test('each domain is an independent local stream on one session seed, with a local fallback',()=>{
  const r=runtime(726),b=runtime(726),c=runtime(727);
  const frames=(random,length)=>Array.from({length},()=>random());
  const first=r.domain('delivery'),second=b.domain('delivery');
  const portrait=frames(r.domain('resident-faces'),8),bag=frames(r.domain('resident-bags'),8);
  const voice=frames(r.domain('thoughts'),8);
  assert.notDeepEqual(portrait,bag);assert.notDeepEqual(bag,voice);
  assert.deepEqual(frames(first,10),frames(second,10));
  assert.notDeepEqual(frames(r.domain('delivery'),10),frames(c.domain('delivery'),10));
  const fallback=runtime(726,false);
  assert.deepEqual(frames(fallback.domain('delivery'),10),frames(b.domain('delivery'),10));
  assert.equal(r.entropy(),1);assert.equal(b.entropy(),1);assert.equal(fallback.entropy(),0);
  assert.equal(Math.random,nativeRandom);
});

if(!old&&entry.includes("false,'campusWalker'"))test('the four actual school avatars retain catalog, rig, shadows and old bag/face/serial',()=>{
  const profiles=[[6,'child'],[7,'child'],[14,'teen'],[25,'adult']];
  const shot=o=>({look:o.userData.mzPortrait,bones:['torso','thighL','shinR'].map(n=>{
    const j=o.userData.mzRig[n];return [...j.position.toArray(),...j.quaternion.toArray()];
  })});
  function legacy(seed,interleave){
    const r=runtime(seed),all=[];
    for(let i=0;i<20;i++){
      if(interleave){
        const [catalogue,age]=profiles[i%profiles.length],id=31200+i;
        const a=r.walker({catalogue,age,localPose:id},false,'campusWalker');
        assert.equal(a.userData.mzPortrait.design,catalogue);assert.equal(a.userData.mzPortrait.age,age);
        assert.equal(a.scale.y,age==='child'?.7:1);
        const restore=a.userData.beginCampus('school:'+i,id),stock=a.children[0].material;
        assert.equal(atDetail(a,15,i)[0],true);assert.equal(a.children[0].visible,false);
        assert.equal(atDetail(a,17,i)[0],true);assert.equal(a.children[0].visible,false);
        assert.equal(atDetail(a,19,i)[0],false);assert.equal(a.children[0].visible,true);
        assert.equal(atDetail(a,17,i)[0],false);assert.equal(a.children[0].visible,true);
        assert(a.children[0].castShadow&&a.children[0].receiveShadow);
        assert.equal(a.children[0].material,stock);
        checkLOD(a);restore();a.userData.releaseBones();
      }
      const a=r.walker(i%4,i%5===0,i%5===0?'child':'adult');
      atDetail(a,12,i);all.push(shot(a));
    }
    return all;
  }
  assert.deepEqual(legacy(18763,false),legacy(18763,true));
  assert.deepEqual(legacy(41226,false),legacy(41226,true));
  const r=runtime();
  for(const style of [{catalogue:6,age:'adult',localPose:1},{catalogue:1,age:'toddler',localPose:1},
    {catalogue:25,age:'adult'},{catalogue:14,age:'teen',localPose:-1},{catalogue:25,age:'adult',localPose:NaN}]){
    assert.equal(r.walker(style,false,'campusWalker'),null);
  }
});
