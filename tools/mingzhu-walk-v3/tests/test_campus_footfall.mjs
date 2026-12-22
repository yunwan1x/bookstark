// The ordinary actor allocator plus campus-only candidate masks; the full
// game's Rapier/paving and browser coverage are separate from these fixtures.
import assert from 'node:assert/strict';
import test from 'node:test';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {localStreetBeats,streetBeat} from '../src/traffic/city-footfall.js';
import {footfallPose,pilotFootfall} from '../src/traffic/footfall-pilot.js';

const baseline=process.env.MZ_CAMPUS_BASELINE_SOURCE;
const A=baseline?(await import(pathToFileURL(resolve(baseline,'traffic/footfall-pilot.js')))).pilotFootfall:null;
const {cos,sin,hypot}=Math,healthy=()=>true,ground=(x,z)=>1.18+(x+z)*.001;
const row=(id,z,slot)=>({id,slot,campus:true,verifiedPaving:true,source:'plaza',name:'fixture',
 a:[0,z],b:[36,z],ring:[[-3,-3],[39,-3],[39,24],[-3,24]],excluded:[]});
const south=row('south',0,10),north=row('north',18,13),day={minute:720};
function setup({runner=pilotFootfall,paths=[south,north],features=[],open=healthy,clearStreet=healthy,
 waterAt=()=>false,campusClear=healthy,section=false,minute=()=>day.minute,groundFn=ground,places={},
 camera=new T.PerspectiveCamera(),campusPriorityAt,poseLog=[]}={}){
 const world=new T.Group(),made=[],released=[],scopes=[];
 const ctx={T,camera,minute,streetActor(seed,pose){
   const a=new T.Group(),state={seed,pose};made.push(state);
   a.userData={seed,pose,face(_c,y,t){a.rotation.y=y;poseLog.push({id:a.userData.footfallId,seed,t});},releaseBones(){released.push(state);},beginCampus(id,local){
     scopes.push(['enter',id,seed,local]);const prev=a.userData.footfallId;
     return ()=>{scopes.push(['leave',id,seed,local]);a.userData.footfallId=prev;};
   }};return a;
 }};
 const p=runner(ctx,world,places,open,groundFn,{features,sections:section||undefined,
  walkSurface:healthy,roadDetails:{},links:[],places,campusBeats:paths,campusPriorityAt,campusClear,waterAt,clearStreet});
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
