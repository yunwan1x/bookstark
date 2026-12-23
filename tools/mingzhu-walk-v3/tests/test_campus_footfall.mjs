// The ordinary actor allocator plus campus-only candidate masks; the full
// game's Rapier/paving and browser coverage are separate from these fixtures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {localStreetBeats,streetBeat} from '../src/traffic/city-footfall.js';
import {footfallPose,pilotFootfall} from '../src/traffic/footfall-pilot.js';
import {contactSystem} from '../src/traffic/drive-impact.js';

const baseline=process.env.MZ_CAMPUS_BASELINE_SOURCE;
const A=baseline?(await import(pathToFileURL(resolve(baseline,'traffic/footfall-pilot.js')))).pilotFootfall:null;
const {cos,sin,hypot}=Math,healthy=()=>true,ground=(x,z)=>1.18+(x+z)*.001;
const row=(id,z,slot)=>({id,slot,campus:true,verifiedPaving:true,source:'plaza',name:'fixture',
 a:[0,z],b:[36,z],ring:[[-3,-3],[39,-3],[39,24],[-3,24]],excluded:[]});
const south=row('south',0,10),north=row('north',18,13),day={minute:720};
function setup({runner=pilotFootfall,paths=[south,north],features=[],open=healthy,clearStreet=healthy,
 waterAt=()=>false,campusClear=healthy,section=false,minute=()=>day.minute,groundFn=ground,places={},
 camera=new T.PerspectiveCamera(),campusPriorityAt,garden,school,greenway,publishing,yinhe,poseLog=[]}={}){
 const world=new T.Group(),made=[],released=[],scopes=[];
 function actor(seed,pose){
   const a=new T.Group(),state={seed,pose};made.push(state);
   a.userData={seed,pose,face(_c,y,t){a.rotation.y=y;poseLog.push({id:a.userData.footfallId,seed,t});},releaseBones(){released.push(state);},beginCampus(id,local){
     scopes.push(['enter',id,seed,local]);const prev=a.userData.footfallId;
     return ()=>{scopes.push(['leave',id,seed,local]);a.userData.footfallId=prev;};
   }};return a;
 }
 const ctx={T,camera,minute,streetActor:actor,schoolActor:(profile,pose)=>actor(profile.design,pose)};
 const p=runner(ctx,world,places,open,groundFn,{features,sections:section||undefined,
  walkSurface:healthy,roadDetails:{},links:[],places,campusBeats:paths,campusPriorityAt,campusClear,garden,school,greenway,publishing,yinhe,waterAt,clearStreet});
 const visible=()=>p.root.children.filter(a=>a.visible).map(a=>({id:a.userData.footfallId,seed:a.userData.seed,
   x:a.position.x,y:a.position.y,z:a.position.z,yaw:a.rotation.y})).sort((a,b)=>a.id.localeCompare(b.id));
 const step=(x,z,t,hidden=false,smooth=true)=>{p.update(x,z,t,hidden,smooth);return visible();};
 return {p,world,step,visible,made,released,scopes,camera,poseLog};
}

test('two low-count walking loops on existing stone, private from map/animal index',()=>{
 const b=setup();assert.equal(b.p.walkIndex.near(18,9,75).length,0);
 assert.equal(b.step(18,9,52).length,3,'only one newly validated band per update');
 const first=b.step(18,9,52.05);assert.equal(first.length,6);assert.equal(b.p.stats.cityVisible,0);
 assert.equal(b.p.stats.campusVisible,6);assert.equal(b.p.stats.cap,10);
 assert.equal(new Set(first.map(p=>p.id)).size,6);assert.equal(new Set(first.map(p=>p.seed)).size,6);
 const next=b.step(18,9,52.15);
 assert(next.every((p,i)=>p.id===first[i].id&&p.seed===first[i].seed&&hypot(p.x-first[i].x,p.z-first[i].z)>.04));
 assert(next.every(p=>Math.abs(p.y-ground(p.x,p.z)-.14)<1e-10));
 assert(next.every(p=>[.42,17.58,18.42,-.42].some(z=>Math.abs(p.z-z)<.00001)||p.x<.75||p.x>35.25));
});

test('site reservation, real open/ground failure inputs, holes and water are fail-closed',async t=>{
 for(const [name,patch] of [
   ['blocked outside shoulder', {open:(x,z)=>x<17||x>19||z<.70||z>1}],
   ['bad grounding', {groundFn:(x,z)=>x>17&&x<19&&Math.abs(z)<1?NaN:ground(x,z)}],
   ['ground jump', {groundFn:(x,z)=>x>17&&x<19&&Math.abs(z)<1?ground(x,z)+.4:ground(x,z)}],
   ['arrival', {campusClear:(x,z)=>(x-18)**2+z*z>3.2**2}],
   ['street reservation', {clearStreet:(x,z)=>Math.abs(z)>1||x<17||x>19}],
   ['regional water mask', {waterAt:(x,z)=>Math.abs(z)<1&&x>=17&&x<=19}],
   ['plaza hole', {paths:[{...south,excluded:[[[17,-1],[19,-1],[19,1],[17,1]]]},north]}],
 ]) await t.test(name,()=>{
   const b=setup(patch);b.step(18,9,50);const actors=b.step(18,9,50.1);
   assert.equal(actors.length,3);assert(actors.every(p=>p.id.startsWith('campus:north:')));
 });
});

test('full turn swept inside the original pavement envelope, correct speed both directions',()=>{
 const r=streetBeat(south,healthy,ground,healthy,'school',healthy,[]);
 assert.equal(r.count,3);assert.equal(r.speed,1.12);assert(Math.abs(r.length-34.54)<1e-9);
 let east=0,west=0,maxStep=0;
 for(let i=0;i<r.count;i++){
   let last;
   for(let t=0;t<r.perimeter/r.speed;t+=.02){
     const p=footfallPose(r,i,t);
     assert(p.x>=.73-.42-.00001&&p.x<=36-.73+.42+.00001&&Math.abs(p.z)<=.420000001);
     if(last){const dx=p.x-last.x;if(dx>.018)east++;if(dx<-.018)west++;maxStep=Math.max(maxStep,hypot(dx,p.z-last.z));}
     last=p;
   }
 }
 assert(east>4500&&west>4500);assert(maxStep<=r.speed*.02001);
});

test('night cap, hidden/leave releases temporary models, stable identity on reentry',()=>{
 const b=setup({minute:()=>day.minute});b.step(18,9,18);
 const initial=b.step(18,9,18.1);assert.equal(initial.length,6);
 day.minute=1380;
 assert.equal(b.step(18,9,18.2).length,2);assert.equal(b.released.length,4);
 day.minute=720;
 assert.equal(b.step(18,9,18.3,false,false).length,6);
 const deck=b.step(18,9,18.4,true,false);assert.equal(deck.length,0);assert.equal(b.p.root.children.length,0);
 const after=b.step(18,9,20);assert.deepEqual(after.map(a=>[a.id,a.seed]),initial.map(a=>[a.id,a.seed]));
 b.step(801,918,20.4);assert.equal(b.p.root.children.length,0);assert.equal(b.released.length,b.made.length);
});

function oldDistrict(){
 return Array.from({length:12},(_,i)=>['road','old'+i,'Fixture original street','footway',0,
  [[207,134+i*5],[248,134+i*5]]]);
}
test('existing slot order, identities, positions and old LIFO are unchanged after visiting both campus paths', {skip:!A},()=>{
 const cfg={features:oldDistrict()};const old=setup({...cfg,runner:A,paths:[]}),b=setup(cfg);
 function compare(x,z,t,hidden,smooth){
   const left=old.step(x,z,t,hidden,smooth),right=b.step(x,z,t,hidden,smooth);
   assert.deepEqual(right.filter(a=>!a.id.startsWith('campus:')),left);
   assert(right.length<= (smooth?10:16));assert(b.p.root.children.length<=16);
   assert.deepEqual(b.made.filter(a=>a.pose===undefined),old.made);
   return right;
 }
 let r;
 for(let i=0;i<25;i++)r=compare(229,168,2+i*.08,false,false);
 assert.equal(r.length,16,'established original venue really saturates all slots');
 const allocated=b.made.length;let borrowed;
 for(let i=0;i<5;i++)borrowed=compare(18,9,7+i*.08,false,true);
 assert.equal(borrowed.length,6);assert.equal(b.made.length,allocated,'campus reused all six original physical actors');
 assert.equal(b.released.length,0,'borrowed models were not discarded');
 for(let i=0;i<20;i++)compare(229,168,12+i*.08,false,Boolean(i%2));
 compare(229,168,14,true,true);
 assert(b.scopes.filter(e=>e[0]==='leave').length>=6);
});

test('campus temporary allocation never pre-consumes any legacy slot or blocks a normal draw', {skip:!A},()=>{
 const cfg={features:oldDistrict()};const old=setup({...cfg,runner:A,paths:[]}),b=setup(cfg);
 b.step(18,9,4);assert.equal(b.step(18,9,4.1).length,6);
 assert.equal(b.made.length,6);assert(b.made.every(a=>Number.isInteger(a.pose)));
 for(let i=0;i<30;i++){
   const x=229,z=168,t=6+i*.1,smooth=i%3===0;
   const expected=old.step(x,z,t,false,smooth),actual=b.step(x,z,t,false,smooth);
   assert.deepEqual(actual,expected);assert(b.p.root.children.length<=16);
 }
 assert.deepEqual(b.made.filter(a=>a.pose===undefined),old.made);
 assert.equal(b.released.length,6);
});

test('ordinary city overlapping accepted beats win; gate and wildlife index unchanged',()=>{
 const features=[['road','original-wide','Original','pedestrian',0,[[-.35,0],[36.4,0]]]];
 const b=setup({features});
 let r;for(let t=0;t<8;t++)r=b.step(18,9,10+t*.05);
 assert(r.some(a=>a.id.startsWith('city:walk/original-wide/')));
 assert.equal(r.filter(a=>a.id.startsWith('campus:south:')).length,0);
 assert.equal(r.filter(a=>a.id.startsWith('campus:north:')).length,3);
 assert(b.p.walkIndex.near(18,9,75).every(a=>a.id.startsWith('walk/original-wide/')));
});

const entrance={...south,slot:7,priority:true};
const x=18,z=19;
const behindRows=({near=false}={})=>Array.from({length:12},(_,i)=>{
 const X=-8+(i%4)*17.5,Z=near&&i<4?33.7+(i%2)*2.4:46+Math.floor(i/4)*5.5;
 return {x:X,z:Z,half:7,a:1,b:0,slope:0,radius:1.07,walk:{name:'ordinary curb',key:'ordinary/'+i,index:0}};
});
function pair({rows=behindRows(),paths=[entrance],direct=true,candidateWorlds=()=>true,features=[],old=A??pilotFootfall}={}){
 const policy={walk:true,minute:720};
 const road=()=>({ready:true,revision:1,walkBandsNear:()=>rows});
 const cam=()=>new T.PerspectiveCamera(58,700/440,.25,8600);
 const b=setup({paths,section:road(),features,camera:cam(),minute:()=>policy.minute,
    campusPriorityAt:(u,v)=>direct&&policy.walk&&(u-x)**2+(v-z)**2<25**2&&candidateWorlds(u,v)});
 const a=setup({paths:[],runner:old,section:road(),features,camera:cam(),minute:()=>policy.minute});
 function aim(dx,dz,px=x,pz=z){
   for(const c of [a.camera,b.camera]){c.position.set(px,ground(px,pz)+1.95,pz);c.lookAt(px+dx,ground(px,pz)+1.70,pz+dz);c.updateMatrixWorld();}
 }
 function aStep(t,px=x,pz=z){return a.step(px,pz,t);}
 function bStep(t,px=x,pz=z){return b.step(px,pz,t);}
 const onlyOld=list=>list.filter(a=>!a.id.startsWith('campus:'));
 const onlyCampus=list=>list.filter(a=>a.id.startsWith('campus:'));
 function warm(){aim(0,1);for(let i=0;i<24;i++){aStep(i*.07);bStep(i*.07);}}
 return {policy,a,b,aim,aStep,bStep,warm,onlyCampus,onlyOld};
}

test('full original curb budget: facing the real south band lends 2–3 physical same slots; a 180° turn restores all original poses immediately',()=>{
 const h=pair();h.warm();assert.equal(h.a.p.stats.visible,10);assert.equal(h.b.p.stats.visible,10);
 assert.equal(h.b.p.stats.campusBorrowed,0);assert.equal(h.onlyCampus(h.b.visible()).length,0);
 const oldSlotCount=h.b.p.root.children.length,existing=new Set(h.b.p.root.children.map(a=>a.uuid));
 h.aim(0,-1);const A1=h.aStep(4),B1=h.bStep(4),seen=h.onlyCampus(B1);
 assert(seen.length>=2&&seen.length<=3);assert.equal(h.b.p.stats.campusBorrowed,seen.length);assert.equal(B1.length,10);
 assert(h.onlyOld(B1).every(a=>A1.some(b=>a.id===b.id&&a.x===b.x&&a.z===b.z&&a.seed===b.seed)));
 assert.equal(h.b.p.root.children.length,oldSlotCount);assert(h.b.p.root.children.every(a=>existing.has(a.uuid)));
 assert(seen.every(p=>[5752,6471,7190].includes(p.seed)));
 // Lending runs one stock far pose on take and does not advance the original
 // actor's near gait while dormant; after a real turn given the same t the ID,
 // cache pairing and pose are immediately identical to untouched production.
 const dormantIds=A1.filter(p=>!h.onlyOld(B1).some(q=>q.id===p.id)).map(p=>p.id);
 h.aStep(4.04);h.bStep(4.04);
 assert(h.b.poseLog.filter(p=>p.t===4.04).every(p=>!dormantIds.includes(p.id)));
 h.aim(0,1);assert.deepEqual(h.bStep(4.08),h.aStep(4.08));
 assert.equal(h.b.p.stats.campusBorrowed,0);assert.equal(h.b.p.stats.campusVisible,0);
 assert(h.b.scopes.some(scope=>scope[0]==='leave'));
 h.aim(0,-1);assert(h.onlyCampus(h.bStep(4.16)).length>=2);
 h.policy.walk=false;assert.deepEqual(h.bStep(4.24),h.aStep(4.24),'driving or any other normal caller mode veto restores immediately');
 assert.equal(h.b.p.stats.campusBorrowed,0);
 h.policy.walk=true;h.aim(0,-1,64,25);
 assert.deepEqual(h.bStep(5,64,25),h.aStep(5,64,25),'outside 25m selection/ranking/IDs and transforms must be the same');
 h.aim(0,-1);assert(h.onlyCampus(h.bStep(6)).length>=2,'ordinary return may lend again');
});

test('protected near / possibly in-view originals are retained in the real selected roster',()=>{
 const h=pair({rows:behindRows({near:true})});h.warm();h.aim(0,-1);
 const original=h.aStep(4),updated=h.bStep(4),old=h.onlyOld(updated);
 const protectedNear=original.filter(p=>Math.hypot(p.x-x,p.z-z)<=20||Math.hypot(p.x-x,p.z-z)<18.5);
 assert(protectedNear.length>0);
 for(const protectedActor of protectedNear)assert.deepEqual(old.find(a=>a.id===protectedActor.id),protectedActor);
 h.aim(.99,.01);
 const east=h.aStep(4.08),newEast=h.onlyOld(h.bStep(4.08)),cam=h.a.camera;
 const possible=east.filter(p=>{
   const v=new T.Vector3(p.x,p.y+.85,p.z).applyMatrix4(cam.matrixWorldInverse);
   return v.z<=4||Math.hypot(p.x-x,p.z-z)<=20;
 });
 assert(possible.length>0);for(const e of possible)assert.deepEqual(newEast.find(a=>a.id===e.id),e);
});

test('no loan for old mapped footways, a disabled view policy, or a behind/outside-frustum campus candidate',()=>{
 const mapped=behindRows().map((r,i)=>['road','legal'+i,'Older mapped walk','footway',0,
  [[r.x-r.half,r.z],[r.x+r.half,r.z]]]);
 const p=pair({rows:[],features:mapped});p.warm();assert.equal(p.b.p.stats.visible,10);
 p.aim(0,-1);assert.deepEqual(p.bStep(6),p.aStep(6));assert.equal(p.b.p.stats.campusBorrowed,0);
 const off=pair({direct:false});off.warm();off.aim(0,-1);assert.deepEqual(off.bStep(6),off.aStep(6));
 const side=pair();side.warm();side.aim(1,0);side.bStep(7);
 assert(side.b.p.stats.campusBorrowed>=0&&side.b.p.stats.campusBorrowed<=3);
 side.aim(0,1);assert.deepEqual(side.bStep(7.08),side.aStep(7.08));
});

test('overnight, same route model is capped at one, and only actual spare/sealed assignments remain',()=>{
 const h=pair();h.warm();h.aim(0,-1);
 assert(h.onlyCampus(h.bStep(4)).length>=2);
 h.policy.minute=1386;
 const a=h.aStep(4.08),b=h.bStep(4.08);
 assert(h.onlyCampus(b).length<=1);assert(b.length<=10);
 assert(h.onlyOld(b).every(p=>a.some(q=>p.id===q.id&&p.x===q.x&&p.z===q.z&&p.seed===q.seed)));
 h.policy.walk=false;assert.deepEqual(h.bStep(4.16),h.aStep(4.16));
});

test('short west-shore route matches its own paving height, uses only three idle slots and dims to one at night',()=>{
 const shore={...row('west-shore',0,3),b:[10.998709,0],lift:.087+.013};
 const early={...row('other-campus',178,7),ring:[[-3,175],[39,175],[39,181],[-3,181]]};
 const clock={minute:720},h=setup({paths:[shore,early],minute:()=>clock.minute});
 const first=h.step(4,0,52);
 assert.equal(first.length,3);
 assert(first.every(a=>a.id.startsWith('campus:west-shore:')&&Math.abs(a.y-ground(a.x,a.z)-.10)<1e-10));
 assert.deepEqual(first.map(a=>a.seed),[4*719,5*719,6*719]);
 assert(first.every(a=>a.x>=.31-1e-8&&a.x<=10.998709-.31+1e-8&&Math.abs(a.z)<=.42000001));
 const other=h.step(10,178,53);
 assert(other.every(a=>a.id.startsWith('campus:other-campus:')&&Math.abs(a.y-ground(a.x,a.z)-.14)<1e-10));
 assert.equal(other.length,3);
 assert.notEqual(first[0].seed,other[0].seed);
 const returned=h.step(4,0,54);
 assert.deepEqual(returned.map(a=>[a.id,a.seed]),first.map(a=>[a.id,a.seed]));
 assert(returned.some((a,i)=>hypot(a.x-first[i].x,a.z-first[i].z)>.3));
 clock.minute=1386;
 const night=h.step(4,0,55);
 assert.equal(night.length,1);assert.equal(night[0].id,first[0].id);
 assert.equal(night[0].seed,first[0].seed);
 assert.equal(h.p.stats.campusBorrowed,0);
});

test('a no-loan west-shore band keeps protected ordinary occupants and never changes the shared slot high-water',()=>{
 const features=oldDistrict();
 const testRoute={...row('west-shore',178,3),b:[10.998709,178],lift:.10,
   ring:[[-3,175],[39,175],[39,181],[-3,181]]};
 const area=[4,178],estate=[229,168];
 const a=setup({paths:[],features}),b=setup({paths:[testRoute],features});
 let shown;
 for(const smooth of [true,false]){
  for(let i=0;i<30;i++){
   const [x,z]=estate,time=5+i*.11;
   assert.deepEqual(b.step(x,z,time,false,smooth),a.step(x,z,time,false,smooth));
  }
  const cap=smooth?10:16;
  assert.equal(a.visible().length,cap);
  for(let i=0;i<12;i++){
   shown=b.step(...area,9+i*.09,false,smooth);
   assert.equal(shown.length,3);
   assert(shown.every(a=>a.id.startsWith('campus:west-shore:')));
   assert.equal(b.p.stats.campusBorrowed,0);
   assert.equal(b.p.root.children.length,cap);
   a.step(...area,9+i*.09,false,smooth);
  }
  for(let i=0;i<24;i++){
   const time=13+i*.08;
   assert.deepEqual(b.step(...estate,time,false,smooth),a.step(...estate,time,false,smooth));
  }
  assert.deepEqual(b.made.filter(actor=>actor.pose===undefined),a.made);
 }
});

function pierFixture(perBand,active=()=>true){
 const row=(id,a,b,staff,firstPose)=>({id,a,b,staff,firstPose,lift:.104,source:'plaza',verifiedPaving:true,
  ring:[[-4,-4],[43,-4],[43,9],[-4,9]],excluded:[],name:'fixture park',campus:true});
 return {perBand,bounds:[0,0,39,5],enter:24,exit:32,clear:healthy,level:active,bands:[
  row('near-west',[0,0],[22,0],[3,6,8],31000),
  row('near-east',[26,5],[39,5],[10,15,12],31003)
 ]};
}
const extraNode=(h)=>h.world.children.find(a=>a.name==='fixture park · 场内客流（模拟）');
const extraPose=h=>(extraNode(h)?.children??[]).map(a=>({
 id:a.userData.footfallId,x:a.position.x,y:a.position.y,z:a.position.z,yaw:a.rotation.y,seed:a.userData.seed
})).sort((a,b)=>a.id.localeCompare(b.id));

test('a local garden at a full ordinary roster: extra 4/6 only, direct old parity, same phases and no random staff allocation',()=>{
 const oldRows=Array.from({length:10},(_,i)=>['road','old-near'+i,'old trail','footway',0,
  [[-5,18+i*4],[45,18+i*4]]]);
 const make=(garden)=>setup({garden,features:oldRows,paths:[]});
 for(const smooth of [true,false]){
  const a=make(),b=make(pierFixture(2)),c=make(pierFixture(3));
  for(let i=1;i<=40;i++){
   const t=28+i*.11,first=a.step(19,5,t,false,smooth);
   assert.deepEqual(b.step(19,5,t,false,smooth),first);
   assert.deepEqual(c.step(19,5,t,false,smooth),first);
   assert(extraPose(b).length<=4&&extraPose(c).length<=6);
  }
  assert.equal(a.p.stats.visible,smooth?10:16);
  assert.equal(b.p.stats.cap,a.p.stats.cap);assert.equal(c.p.stats.cap,a.p.stats.cap);
  assert.equal(b.p.stats.gardenCap,4);assert.equal(c.p.stats.gardenCap,6);
  assert.equal(b.p.stats.gardenVisible,4);assert.equal(c.p.stats.gardenVisible,6);
  assert.deepEqual(extraPose(c).filter(p=>extraPose(b).some(q=>q.id===p.id)),extraPose(b));
  for(const pose of extraPose(c))assert(Math.abs(pose.y-ground(pose.x,pose.z)-.104)<1e-8);
  assert.deepEqual(b.p.walkIndex.bySource,a.p.walkIndex.bySource);
  assert.deepEqual(c.p.walkIndex.near(19,5,110),a.p.walkIndex.near(19,5,110));
  assert.deepEqual(c.made.filter(v=>v.pose===undefined),a.made);
  assert(!c.p.root.children.some(o=>o.userData.footfallId?.startsWith('park:')));
 }
});

test('normal local enter/exit hysteresis, night 2, hidden and direct clear release each new skeleton and restore stable IDs',()=>{
 let minute=720,openLevel=true;
 const h=setup({garden:pierFixture(3,()=>openLevel),minute:()=>minute,paths:[]});
 let count=0;
 for(let i=0;i<12;i++){
  h.step(12,5,30+i*.1);
  const size=extraPose(h).length;assert(size-count<=1);count=size;
 }
 assert.equal(count,6);
 const day=extraPose(h);
 h.step(70,5,32);assert.equal(h.p.stats.gardenVisible,6,'already entered, below exit radius');
 h.step(72,5,33);assert(!extraNode(h));assert.equal(h.released.length,6);assert.equal(h.p.stats.gardenCap,0);
 h.step(70,5,34);assert(!extraNode(h),'cold from the same point, outside enter radius');
 for(let i=0;i<8;i++)h.step(12,5,35+.1*i);
 assert.deepEqual(extraPose(h).map(o=>[o.id,o.seed]),day.map(o=>[o.id,o.seed]));
 minute=1386;h.step(12,5,36);assert.equal(extraPose(h).length,2);assert.equal(h.released.length,10);
 h.step(12,5,37,true);assert(!extraNode(h));assert.equal(h.released.length,12);
 h.step(12,5,38);h.step(12,5,38.1);assert.equal(extraPose(h).length,2);
 h.p.clearLocalGarden();h.p.clearLocalGarden();assert(!extraNode(h));assert.equal(h.released.length,14);
 minute=720;openLevel=false;h.step(12,5,40);assert(!extraNode(h));
});

test('garden never steals a legal authored lane and fails closed for curb/ground/water/arrival conflicts',async t=>{
 const patch=a=>setup({paths:[],garden:pierFixture(3),...a});
 const cfg={paths:[],garden:pierFixture(3),features:[['road','old-same-road','old mapped path','footway',0,[[-.1,0],[22.1,0]]]]};
 const b=setup(cfg);
 for(let i=0;i<12;i++)b.step(12,1,30+i*.1);
 assert(b.visible().some(r=>r.id.startsWith('city:walk/old-same-road/')));
 assert.deepEqual(extraPose(b).map(p=>p.id),[0,1,2].map(i=>'park:near-east:'+i));
 for(const [label,a] of [
   ['low shoulder collision',{open:(x,z)=>x<9||x>11||z<.65||z>.93}],
   ['water mask',{waterAt:(x,z)=>x>9&&x<11&&Math.abs(z)<1}],
   ['street reservation',{clearStreet:(x,z)=>x<9||x>11||Math.abs(z)>1}],
   ['sharp grade',{groundFn:(x,z)=>ground(x,z)+(x>9&&x<11&&Math.abs(z)<1?.48:0)}],
   ['arrival pad',{garden:{...pierFixture(3),clear:(x,z)=>(x-10)**2+z*z>=3.2**2}}],
 ]) await t.test(label,()=>{
   const h=patch(a);for(let i=0;i<12;i++)h.step(12,1,30+i*.1);
   assert.deepEqual(extraPose(h).map(p=>p.id),[0,1,2].map(i=>'park:near-east:'+i));
 });
});

function schoolFixture(level=()=>true){
 const dx=220,dz=135;
 const translated=([x,z])=>[x+dx,z+dz];
 const ring=[[-4,-4],[43,-4],[43,11],[-4,11]].map(translated);
 const row=(id,a,b,profiles,firstPose)=>({id,a:translated(a),b:translated(b),profiles,firstPose,
  ring,excluded:[],name:'fixture school',source:'plaza',verifiedPaving:true,campus:true,lift:.09});
 return {bounds:[dx,dz,dx+39,dz+8],enter:24,exit:32,perBand:2,level,clear:healthy,bands:[
  row('school-near',[0,0],[18,1],[{design:6,age:'child'},{design:7,age:'child'}],31200),
  row('school-far',[27,7],[39,7],[{design:14,age:'teen'},{design:25,age:'adult'}],31203),
 ]};
}
const schoolNode=h=>h.world.children.find(a=>a.name==='fixture school · 场内客流（模拟）');
const localPose=h=>(schoolNode(h)?.children??[]).map(a=>[a.userData.footfallId,a.userData.seed,a.position.toArray()]);
const oldStrip=x=>Array.from({length:9},(_,i)=>['road','keep-old-'+i,'legacy sidewalk','footway',0,
 [[x-5,161+i*3.2],[x+45,161+i*3.2]]]);

test('school uses four separate slots at full 10/16; old pool, IDs, route positions and shared index match A',()=>{
 for(const smooth of [true,false]){
  const conf={paths:[],garden:pierFixture(3),features:oldStrip(220)};
  const a=setup({...conf,runner:A??pilotFootfall}),b=setup({...conf,school:schoolFixture()});
  for(let i=0;i<50;i++){
   const t=11+i*.09,n=b.p.stats.schoolVisible;
   assert.deepEqual(b.step(235,139,t,false,smooth),a.step(235,139,t,false,smooth));
   assert(b.p.stats.schoolVisible<=4&&b.p.stats.schoolVisible-n<=1);
   assert.equal(b.p.stats.gardenVisible,0);
  }
  assert.equal(a.p.stats.visible,smooth?10:16);assert.equal(b.p.stats.schoolVisible,4);
  assert.deepEqual(localPose(b).map(([id,seed])=>[id,seed]),[
   ['school:school-near:0',6],['school:school-near:1',7],['school:school-far:0',14],['school:school-far:1',25]]);
  assert(localPose(b).every(([, ,[x,y,z]])=>Math.abs(y-ground(x,z)-.09)<1e-9));
  assert.deepEqual(b.p.walkIndex.bySource,a.p.walkIndex.bySource);
  assert.deepEqual(b.p.walkIndex.near(230,139,110),a.p.walkIndex.near(230,139,110));
  assert.deepEqual(b.made.filter(a=>a.pose===undefined),a.made);
  assert.equal(b.p.root.children.length,a.p.root.children.length);
 }
});

test('school and unchanged garden never co-reside on direct jump; near/far phases, night adult, scope and idempotent release',()=>{
 let minute=720,validLevel=true;
 const h=setup({paths:[],garden:pierFixture(3),school:schoolFixture(()=>validLevel),minute:()=>minute});
 const tick=(x,z,t)=>{for(let i=0;i<8;i++)h.step(x,z,t+i*.11);};
 tick(12,2,7);assert.equal(extraPose(h).length,6);assert(!schoolNode(h));
 const park=extraPose(h);
 h.step(235,139,10);assert(!extraNode(h));assert.equal(h.released.length,6);
 tick(235,139,11);assert.equal(localPose(h).length,4);
 const old=localPose(h).map(v=>v.slice(0,2));
 const handled=schoolNode(h).children.map(a=>a.userData.localFootfall);
 assert(handled.every(f=>typeof f==='function'));
 assert(localPose(h).every(([, ,[x,,z]],i)=>handled[i]({x,z})));
 assert(handled.every(f=>!f({x:222,z:164})));
 minute=1385;tick(235,139,15);
 assert.deepEqual(localPose(h).map(v=>v.slice(0,2)),[['school:school-far:1',25]]);
 assert.equal(h.p.stats.schoolCap,1);
 assert.equal(h.released.length,9);
 h.step(189,139,16);assert.equal(h.p.stats.schoolVisible,1,'within held 32m from the site');
 h.step(187,139,17);assert(!schoolNode(h));assert.equal(h.released.length,10);
 h.step(189,139,18);assert(!schoolNode(h),'outside cold 24m');
 minute=720;tick(235,139,20);assert.deepEqual(localPose(h).map(v=>v.slice(0,2)),old);
 validLevel=false;h.step(235,139,23);assert(!schoolNode(h));assert.equal(h.released.length,14);
 validLevel=true;tick(235,139,24);assert.equal(localPose(h).length,4);
 h.step(12,2,26);assert(!schoolNode(h));assert.equal(h.released.length,18);
 tick(12,2,27);assert.deepEqual(extraPose(h).map(v=>[v.id,v.seed]),park.map(v=>[v.id,v.seed]));
 h.step(12,2,29,true);h.p.clearLocalGarden();h.p.clearLocalGarden();
 assert(!schoolNode(h)&&!extraNode(h));assert.equal(h.released.length,24);
 assert.equal(h.released.length,h.made.filter(v=>v.pose!==undefined).length);
});

test('when a verified original route overlaps a school band it wins and the other band is not displaced or abandoned',()=>{
 const school=schoolFixture();
 const overlap=['road','school-overlap','original active stone strip','footway',0,[school.bands[0].a,school.bands[0].b]];
 const h=setup({paths:[],school,features:[overlap]});
 for(let i=0;i<12;i++)h.step(235,139,24+i*.13);
 assert(h.visible().some(v=>v.id.startsWith('city:walk/school-overlap/')));
 assert.deepEqual(localPose(h).map(v=>v[0]),['school:school-far:0','school:school-far:1']);
 const blocked=setup({paths:[],school,open:(x,z)=>!(x>=224&&x<=229&&z>=134&&z<=137)});
 for(let i=0;i<12;i++)blocked.step(235,139,24+i*.13);
 assert.deepEqual(localPose(blocked).map(v=>v[0]),['school:school-far:0','school:school-far:1']);
});

test('school walkers use ordinary contact but stay in their verified strip and leave street conversation unchanged',()=>{
 const c=contactSystem(),plain={userData:{mzPortrait:{age:'adult',child:false}}};
 const local={userData:{mzPortrait:{age:'teen',child:false},localFootfall:q=>Math.abs(q.x)<=.10}};
 const player={x:0,z:0,y:0,heading:0,driving:false,radius:.42};
 c.frame(.06,player,healthy);
 c.pedestrian('old',1,0,2,0,plain);
 c.pedestrian('quiet',0,0,1,0,local);
 assert.equal(c.listenerNeighbor.key,'old');
 const car={...player,driving:true,halfWidth:.90,halfLength:2.25,speed:4};
 c.frame(.06,car,healthy);
 const original=c.pedestrian('old',0,0,3,0,plain);
 const newcomer=c.pedestrian('quiet',0,0,3,0,local);
 assert(Math.abs(original.x)>.1&&newcomer.x===0);
 assert(c.walkers.some(v=>v.key==='quiet'&&v.p===newcomer));
 assert(c.hit('quiet',newcomer,'person',car,4));
 c.frame(.06,car,healthy);
 assert(Math.abs(c.pedestrian('quiet',0,0,3,0,local).x)<=.10);
});

function greenwayFixture(){
  return {bounds:[430,100,442,100],enter:24,exit:32,perBand:3,clear:healthy,bands:[{
    id:'greenway-fixture',name:'fixture greenway',a:[430,100],b:[442,100],
    ring:[[428,98],[444,98],[444,102],[428,102]],excluded:[],source:'plaza',verifiedPaving:true,campus:true,
    staff:[11,14,4],firstPose:31400,lift:.128
  }]};
}
const greenNode=h=>h.world.children.find(a=>a.name==='fixture greenway · 场内客流（模拟）');

test('one greenway band adds three distinct phases at full original capacity and drops to one at night',()=>{
 for(const smooth of [true,false]){
  const features=Array.from({length:10},(_,i)=>['road','green-legacy-'+i,'original route','footway',0,
    [[415,115+i*3],[461,115+i*3]]]);
  let minute=720;
  const conf={paths:[],features,minute:()=>minute},a=setup({...conf,runner:A??pilotFootfall}),b=setup({...conf,greenway:greenwayFixture()});
  let minGap=Infinity;
  for(let i=0;i<260;i++){
   const before=b.p.stats.greenwayVisible;
   assert.deepEqual(b.step(436,101,13+i*.11,false,smooth),a.step(436,101,13+i*.11,false,smooth));
   const newOnes=greenNode(b)?.children??[];
   assert.equal(newOnes.length,b.p.stats.greenwayVisible);
   assert(newOnes.length<=3&&newOnes.length-before<=1);
   for(const [j,p] of newOnes.entries()){
    const {x,y,z}=p.position;
    assert(Math.abs(y-ground(x,z)-.128)<1e-9&&p.userData.localFootfall({x,z}));
    for(const q of newOnes.slice(j+1))minGap=Math.min(minGap,hypot(x-q.position.x,z-q.position.z));
   }
  }
  assert(minGap>.839,'stock park count=2 must not overlap the first and third local phases');
  assert.equal(b.p.stats.visible,smooth?10:16);
  assert.equal(b.p.stats.greenwayCap,3);assert.equal(b.p.stats.greenwayVisible,3);
  assert.deepEqual(greenNode(b).children.map(a=>[a.userData.footfallId,a.userData.seed]),
    [11,14,4].map((p,i)=>['park:greenway-fixture:'+i,(p+1)*719]));
  assert.deepEqual(b.p.walkIndex.bySource,a.p.walkIndex.bySource);
  assert.deepEqual(b.p.walkIndex.near(436,101,90),a.p.walkIndex.near(436,101,90));
  minute=1380;b.step(436,101,53,false,smooth);
  assert.equal(b.p.stats.greenwayCap,1);
  assert.deepEqual(greenNode(b).children.map(a=>a.userData.seed),[12*719]);
  assert.equal(b.released.length,2);
 }
});

test('garden, school and greenway direct switches own one live group; the original overlaps still win',()=>{
 const greenway=greenwayFixture();
 const h=setup({paths:[],garden:pierFixture(3),school:schoolFixture(),greenway});
 const advance=(x,z,t)=>{for(let i=0;i<8;i++)h.step(x,z,t+i*.1);};
 advance(435,100,2);assert.equal(greenNode(h).children.length,3);
 const roster=greenNode(h).children.map(a=>a.userData.footfallId);
 advance(12,2,7);assert(!greenNode(h));assert.equal(extraNode(h).children.length,6);
 assert.equal(h.released.length,3);
 advance(235,139,12);assert(!extraNode(h));assert.equal(schoolNode(h).children.length,4);
 assert.equal(h.released.length,9);
 advance(435,100,17);assert(!schoolNode(h));assert.equal(h.released.length,13);
 assert.deepEqual(greenNode(h).children.map(a=>a.userData.footfallId),roster);
 h.step(473,100,23);assert.equal(h.p.stats.greenwayVisible,3,'same site 31m from band was held');
 h.step(475,100,24);assert(!greenNode(h));assert.equal(h.released.length,16);
 h.step(473,100,25);assert(!greenNode(h),'cold outside 24m');
 advance(435,100,27);h.step(435,100,30,true);h.p.clearLocalGarden();
 assert(!greenNode(h));assert.equal(h.released.length,19);
 const features=[['road','keep-greenway-overlap','original overlapping way','footway',0,[[429,100],[443,100]]]];
 const b=setup({paths:[],features,greenway});
 for(let i=0;i<14;i++)b.step(436,101,32+i*.14);
 assert(b.visible().some(a=>a.id.startsWith('city:walk/keep-greenway-overlap/')));
 assert(!greenNode(b));
});

function publishingFixture(level=()=>true){
 const bands=[['north',160,31600,[8,17]],['south',162.8,31603,[14,13]]].map(([side,z,firstPose,staff])=>({
   id:'publishing-arcade-'+side,name:'fixture arcade',a:[630,z],b:[644.9,z],firstPose,staff,
   ring:[[626,156],[649,156],[649,168],[626,168]],excluded:[],source:'plaza',
   campus:true,verifiedPaving:true,lift:.164}));
 return {bounds:[630,160,644.9,162.8],enter:24,exit:32,perBand:2,nightCap:1,level,clear:healthy,bands};
}
const arcadeNode=h=>h.world.children.find(a=>a.name==='fixture arcade · 场内客流（模拟）');
const arcadeActors=h=>arcadeNode(h)?.children.filter(a=>a.visible)??[];

test('library arcade adds four moving adults at most, without replacing or reordering legacy actors or indexing the stone lanes',()=>{
 const features=Array.from({length:12},(_,i)=>['road','old-arcade-'+i,'fixture original road','footway',0,
  [[610,181+i*3.3],[659,181+i*3.3]]]);
 for(const smooth of [true,false]){
  const conf={features,paths:[]},stock=setup({...conf,runner:A??pilotFootfall}),arcade=setup({...conf,publishing:publishingFixture()});
  const count=smooth?10:16;
  const between=new Map(),carried=new Map();let motion=0,peak=0;
  for(let i=0;i<340;i++){
   const t=70+i*.105;
   assert.deepEqual(arcade.step(629,160,t,false,smooth),stock.step(629,160,t,false,smooth));
   const local=arcadeActors(arcade);
   assert(local.length<=4&&local.length-peak<=1);peak=local.length;
   assert(local.every(actor=>actor.userData.localFootfall(actor.position)));
   for(const [j,actor] of local.entries()){
    const {x,y,z}=actor.position;
    assert(Math.abs(y-ground(x,z)-.164)<1e-9);
    for(const next of local.slice(j+1)){
     const otherBand=actor.userData.footfallId.split(':')[1]!==next.userData.footfallId.split(':')[1];
     // The ordinary bidirectional strip separates the .36m contact
     // hulls on parallel lanes; the two distinct strips are 2.8m apart.
     assert(hypot(next.position.x-x,next.position.z-z)>=(otherBand?1.96:.84)-1e-8);
    }
    const id=actor.userData.footfallId;
    const before=between.get(id);
    if(before&&hypot(x-before[0],z-before[1])>.04)motion++;
    between.set(id,[x,z]);carried.set(id,actor);
   }
  }
  assert.equal(arcade.p.stats.visible,count);
  assert.equal(arcade.p.stats.publishingCap,4);
  assert.equal(arcade.p.stats.publishingVisible,4);
  assert(motion>1000);
  assert.deepEqual(Array.from(carried,([id,actor])=>[id,actor.userData.seed,actor.userData.pose]),[
   ['school:publishing-arcade-north:0',9*719,31600],
   ['school:publishing-arcade-north:1',18*719,31601],
   ['school:publishing-arcade-south:0',15*719,31603],
   ['school:publishing-arcade-south:1',14*719,31604],
  ]);
  assert.deepEqual(arcade.p.walkIndex.near(636,160,75),stock.p.walkIndex.near(636,160,75));
  assert.deepEqual(arcade.made.filter(x=>x.pose===undefined),stock.made);
 }
});

test('both library arcade bands share one late visitor; leaving, entering a room and switching the four sites release only local actors',()=>{
 let minute=735,level=true;
 const h=setup({paths:[],minute:()=>minute,garden:pierFixture(3),school:schoolFixture(),greenway:greenwayFixture(),
  publishing:publishingFixture(()=>level)});
 const walk=(x,z,t)=>{for(let i=0;i<9;i++)h.step(x,z,t+i*.133);};
 walk(12,2,15);assert.equal(extraPose(h).length,6);
 walk(235,139,22);assert(!extraNode(h));assert.equal(localPose(h).length,4);
 walk(435,100,28);assert(!schoolNode(h));assert.equal(greenNode(h).children.length,3);
 walk(636,160,45);assert(!greenNode(h));assert.equal(arcadeActors(h).length,4);
 assert.equal(h.released.length,13);
 minute=1386;walk(636,160,65);
 assert.equal(h.p.stats.publishingCap,1);
 assert.deepEqual(arcadeActors(h).map(a=>a.userData.footfallId),['school:publishing-arcade-north:0']);
 assert.equal(h.released.length,16);
 h.step(675,160,71);assert(arcadeNode(h),'held at 30.1m');
 h.step(677,160,72);assert(!arcadeNode(h),'release past 32m');
 h.step(675,160,73);assert(!arcadeNode(h),'outside a cold entrance');
 level=false;walk(636,160,80);assert(!arcadeNode(h),'not on the same elevation');
 level=true;minute=750;walk(636,160,86);assert.equal(arcadeActors(h).length,4);
 h.step(636,160,94,true);assert(!arcadeNode(h),'old indoor flag clears the local crowd');
 h.p.clearLocalGarden();h.p.clearLocalGarden();
 assert.equal(h.p.stats.publishingVisible,0);assert.equal(h.p.stats.publishingCap,0);
 assert.equal(h.released.filter(x=>x.pose>=31000).length,h.made.filter(x=>x.pose>=31000).length);
});

test('a source old route and any checked shoulder, furniture or water fault veto only the overlapping library strip',()=>{
 const publishing=publishingFixture();
 const oldPath=['road','stock-arcade-path','fixture original conflicting route','footway',0,[[626,162.8],[649,162.8]]];
 for(const patch of [
   {features:[oldPath]},
   {open:(x,z)=>x<633||x>637||z<163.48||z>163.65},
   {waterAt:(x,z)=>x>=633&&x<=637&&z>161.92&&z<163.68},
   {publishing:{...publishing,clear:(x,z)=>x<633||x>637||z<162.74||z>162.86}},
 ]){
   const h=setup({paths:[],publishing,...patch});
   for(let i=0;i<36;i++)h.step(637,160,4+i*.08);
   assert.deepEqual(arcadeActors(h).map(a=>a.userData.footfallId),[
    'school:publishing-arcade-north:0','school:publishing-arcade-north:1']);
   if(patch.features)assert(h.visible().some(a=>a.id.startsWith('city:walk/stock-arcade-path/')));
 }
});

function yinheFixture(level=()=>true){
 const x=820,z=212,half=1.0126;
 return {bounds:[x,z,x,z+7.72],enter:20,exit:27,perBand:1,nightCap:1,level,clear:healthy,bands:[{
   name:'fixture yinhe',id:'yinhe-fixture-south',source:'park',campus:true,verifiedPaving:true,excluded:[],
   floorY:3.123,members:1,a:[x,z+.72],b:[x,z+7.72],staff:[5],firstPose:31800,
   ring:[[x-half,z],[x+half,z],[x+half,z+8.1],[x-half,z+8.1]],
 }]};
}
const yinheNode=h=>h.world.children.find(a=>a.name==='fixture yinhe · 场内客流（模拟）');
const yinheActors=h=>yinheNode(h)?.children??[];

test('one short wooden lane adds one steady visitor without changing ordinary slots, phases or mapping',()=>{
 const features=Array.from({length:14},(_,i)=>['road','old-yinhe-'+i,'old walking network','footway',0,
    [[795,231+i*3.3],[845,231+i*3.3]]]);
 for(const smooth of [true,false]){
  const options={features,paths:[]},stock=setup({...options,runner:A??pilotFootfall}),park=setup({...options,yinhe:yinheFixture()});
  let moves=0,last=null;
  for(let i=0;i<370;i++){
   const t=30+i*.106;
   assert.deepEqual(park.step(820,211,t,false,smooth),stock.step(820,211,t,false,smooth));
   const actors=yinheActors(park);assert.equal(actors.length,1);
   const a=actors[0],{x,y,z}=a.position;
   assert.equal(y,3.123,'this wooden platform height is distinct from the underlying terrain land class');
   assert(a.userData.localFootfall({x,z}));
   assert(!a.userData.localFootfall({x:815,z:212}),'the other spoke stays free of additional footfall');
   assert(Math.abs(x-820)<=.421&&z>=212.72&&z<=219.72);
   if(last&&hypot(x-last.x,z-last.z)>.04)moves++;
   last={x,z};
  }
  assert.equal(park.p.stats.cap,smooth?10:16);assert.equal(park.p.stats.visible,park.p.stats.cap);
  assert.equal(park.p.stats.yinheCap,1);assert.equal(park.p.stats.yinheVisible,1);
  assert(moves>310);
  const a=yinheActors(park)[0];assert.deepEqual([a.userData.footfallId,a.userData.seed,a.userData.pose],['park:yinhe-fixture-south:0',6*719,31800]);
  assert.deepEqual(park.made.filter(a=>a.pose===undefined),stock.made);
  assert.deepEqual(park.p.walkIndex.bySource,stock.p.walkIndex.bySource);
  assert.deepEqual(park.p.walkIndex.near(820,212,80),stock.p.walkIndex.near(820,212,80));
 }
});

test('the same south visitor stays at night, retires on leaving, and never overlaps four older local groups',()=>{
 let minute=720,level=true;
 const h=setup({paths:[],minute:()=>minute,yinhe:yinheFixture(()=>level),garden:pierFixture(3),school:schoolFixture(),greenway:greenwayFixture(),publishing:publishingFixture()});
 const warm=(x,z,t)=>{for(let i=0;i<10;i++)h.step(x,z,t+i*.11);};
 warm(820,212,4);assert.equal(yinheActors(h).length,1);
 const id=yinheActors(h)[0].userData.footfallId;
 h.step(845,212,8);assert.equal(yinheActors(h).length,1,'held at 25 m');
 h.step(848,212,9);assert(!yinheNode(h));assert.equal(h.p.stats.yinheVisible,0);
 h.step(845,212,10);assert(!yinheNode(h),'cold at 25 m');
 warm(820,212,11);const sameVisitor=yinheActors(h)[0];assert.equal(sameVisitor.userData.footfallId,id);
 minute=1390;h.step(820,212,13);assert.equal(h.p.stats.yinheCap,1);
 assert.deepEqual(yinheActors(h),[sameVisitor]);
 h.step(820,212,14,true);assert(!yinheNode(h),'original chair/room or overview hides the supplement');
 minute=720;level=false;warm(820,212,16);assert(!yinheNode(h),'old regional mesh not available / wrong level');
 level=true;warm(820,212,19);assert.equal(yinheActors(h).length,1);
 warm(12,2,21);assert(!yinheNode(h));assert.equal(extraNode(h).children.length,6);
 warm(235,139,23);assert(!extraNode(h));assert.equal(schoolNode(h).children.length,4);
 warm(436,100,25);assert(!schoolNode(h));assert.equal(greenNode(h).children.length,3);
 warm(636,160,27);assert(!greenNode(h));assert.equal(arcadeActors(h).length,4);
 warm(820,212,32);assert(!arcadeNode(h));assert.equal(yinheActors(h).length,1);
 h.p.clearLocalGarden();h.p.clearLocalGarden();assert(!yinheNode(h));
 assert.equal(h.released.filter(a=>a.pose>=31800).length,h.made.filter(a=>a.pose>=31800).length);
});

test('an existing beat or any wet or solid shoulder vetoes the only local lane rather than substituting another',()=>{
 const crossing=['road','yinhe-conflict','existing route','footway',0,[[820,211],[820,221.5]]];
 for(const patch of [
   {features:[crossing]},
   {open:(x,z)=>!(z>=215&&z<=217&&x>=820.40&&x<=820.88)},
   {waterAt:(x,z)=>z>=215&&z<=217&&x>=820.40&&x<=820.88},
   {yinhe:{...yinheFixture(),clear:(x,z)=>!(z>=215&&z<=217&&Math.abs(x-820)<.98)}},
 ]){
  const h=setup({paths:[],yinhe:yinheFixture(),...patch});
  for(let i=0;i<33;i++)h.step(820,212,6+i*.09);
  assert(!yinheNode(h));assert.equal(h.p.stats.yinheVisible,0);
  if(patch.features)assert(h.visible().some(a=>a.id.startsWith('city:walk/yinhe-conflict/')));
 }
});
