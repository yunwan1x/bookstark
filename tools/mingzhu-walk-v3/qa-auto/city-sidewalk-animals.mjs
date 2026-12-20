import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {animalSpec,animalCurb,animalPark,animalPocket,cityAnimalHabitat,regionalAnimalWater} from '../src/environment/city-sidewalk-animals.js';
import {citySidewalkPigeons} from '../src/environment/plaza-pigeons.js';
import {cityWalkIndex} from '../src/traffic/city-footfall.js';
import {parkNorthWalk} from '../src/world/regional-park.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {streetSections} from '../src/roads/street-sections.js';
import {roadsidePlan} from '../src/roads/road-gardens.js';
import {laneReservations} from '../src/roads/road-clearance.js';
const read=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
const flat=()=>0,yes=()=>true,no=()=>false;
function spec(i,width=4.4,x=0,z=0){return animalSpec({id:'row/'+i,width,source:'path',a:[x-10,z],b:[x+10,z]});}
test('swept body, dog/owner and bird wings have independent safety and a free walking lane',()=>{
 const each=new Set(),narrow=new Set();let quiet=0,green=0;
 for(let i=0;i<500;i++){
  const s=spec(i),p=animalPocket(s,'park',yes,flat,yes);
  if(p){each.add(p.kind);assert.ok(Number.isFinite(p.x+p.z+p.seed));
   const span={0:1.03,2:.43,4:.58}[p.kind],lead={0:.99,2:.76,4:1.25}[p.kind];
   assert.ok(s.width/2-Math.abs(p.z)-span>=.099);
   assert.ok(s.width/2+Math.abs(p.z)-span>=1.12,'remaining clear pedestrian lane');
   assert.equal(animalPocket(s,'park',(x,z)=>!(x< -p.half-lead+.15&&Math.abs(z-p.z)>.95*span),flat,yes),null,
    'reject a physical obstruction at the outer tip, not just the centre');
   green++;
  }
  if(animalPocket(s,'home',yes,flat,yes))quiet++;
  const q=animalPocket(spec(i,2.15),'park',yes,flat,yes);if(q)narrow.add(q.kind);
 }
 assert.deepEqual([...each].sort(),[0,2,4]);assert.deepEqual([...narrow],[2]);assert.ok(quiet<green*.6);
 assert.equal(animalSpec({a:[1,1],b:[20,1],id:'door',source:'landing',width:4}),null);
 assert.equal(animalSpec({a:[1,1],b:[20,1],id:'tight',source:'path',width:1.8}),null);
});
test('stream is deterministic, local and bounded; never uses tactile crossings, doors or a curb not drawn',()=>{
 const features=Array.from({length:52},(_,i)=>['road','walk'+i,'街边步道','pedestrian',0,[[i*9-210,0],[i*9-210,17]]]);
 const index=cityWalkIndex(features,{},[]),sections={ready:true,revision:1,surface:()=>null,
  crossings:[{x:0,z:4,w:8,s:0,c:1}],walkBandsNear:()=>[]};
 const run=()=>{
  const a=cityAnimalHabitat({index,sections,open:(x,z)=>x<6||x>25,walkSurface:yes,
   places:{metroExit:[-25,8,0,0]},zone:()=> 'park'},flat);
  for(let i=0;i<52;i++){
   const before=a.stats.tested;
   const {pets,bird}=a.update(0,-17,true,true);assert.ok(a.stats.tested-before<=1);assert.ok(pets.length<=2);
   for(const p of [...pets,...(bird?[bird]:[])]){
    assert.ok(Math.hypot(p.x+25,p.z-8)>3.25);assert.ok(p.x<6||p.x>25);
    assert.ok(Math.abs(p.x)>6.55||Math.abs(p.z-4)>2.92);
   }
  }
  const pets=a.update(0,-17,true,true).pets.map(p=>p.id),n=a.stats.tested;
  a.update(0,-17,true,false);assert.equal(a.stats.birds,0);a.update(0,-17,false,true);
  assert.equal(a.stats.pets,0);assert.equal(a.stats.birds,0);assert.ok(a.stats.tested-n<=1);return pets;
 };
 const a=run();assert.ok(a.length>0);assert.deepEqual(a,run());
 const curb={walk:{key:'test',side:1},x:10,z:10,a:1,b:0,radius:1.7,half:2.6,slope:.1};
 assert.equal(animalCurb(curb),null);assert.equal(animalCurb({...curb,walk:null}),null);
});
test('regional water retains island cutouts and does not spawn animals inside water between outer cities',()=>{
 const ring=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d],[a,b]];
 const outer=ring(512,256,590,305),hole=ring(539,268,558,293),w=regionalAnimalWater([['湖','lake',outer,[hole]]]);
 assert.equal(w(518,275),true);assert.equal(w(550,280),false);assert.equal(w(511,280),false);
 const index={near:()=>Array.from({length:33},(_,i)=>({source:'path',width:3.4,id:'pond/'+i,a:[515,273+i*.15],b:[536,273+i*.15]}))};
 const sim=cityAnimalHabitat({index,regionalWaterAt:w,open:yes,walkSurface:yes,zone:()=> 'park'},flat);
 for(let i=0;i<34;i++){const sel=sim.update(508,273,true,true);assert.equal(sel.pets.length,0);assert.equal(sel.bird,null);}
});
test('one flock stays on the intended park deck, turns with the walk, is reused and does no hidden uploads',()=>{
 const root=new T.Group(),materials={ball:new T.SphereGeometry(.5,6,4),unit:new T.BoxGeometry()};
 const sim=citySidewalkPigeons({T,root,materials,ground:(x,z)=>x+z});
 const s={x:41,z:52,sin:1,cos:0,yaw:Math.PI/2,deck:3.2},other={...s,x:126,z:147,deck:9.1};
 sim.update(null,0,.1,'sunny',0,0);sim.update(s,0,.1,'night',41,52);assert.equal(root.children.length,0);
 sim.update(s,1,.025,'sunny',45,52);
 const h=root.children[0],[rig,...meshes]=h.children;
 assert.equal(rig.children.length,2);assert.equal(meshes.length,2);assert.equal(h.rotation.y,s.yaw);
 for(const b of rig.children)assert.ok(Math.abs(b.position.y-3.2)<1e-10);
 for(let i=1;i<90;i++)sim.update(s,1+i*.03,.03,'sunny',41,52);
 const positions=rig.children.map(n=>{root.updateMatrixWorld(true);return n.getWorldPosition(new T.Vector3());});
 assert.ok(positions.every(p=>Math.abs(p.z-52)<.24&&p.x>41&&p.x<42));
 const versions=meshes.map(m=>m.instanceMatrix.version);sim.update(null,5,.1,'sunny',41,52);sim.update(s,6,.1,'night',41,52);
 assert.deepEqual(meshes.map(m=>m.instanceMatrix.version),versions);assert.equal(h.visible,false);
 sim.update(other,7,.03,'sunny',132,147);assert.equal(root.children[0],h);assert.equal(root.children.length,1);
 assert.equal(rig.children[0].position.z,-.66);assert.equal(rig.children[0].position.y,9.1);
});

function inRing(r,x,z){let q=false;for(let i=0,j=r.length-1;i<r.length;j=i++){
 const [u,v]=r[i],[U,V]=r[j];if((v>z)!==(V>z)&&x<(U-u)*(z-v)/(V-v)+u)q=!q;}return q;}
function mask(rings){
 const boxes=rings.map(r=>{let x=Infinity,z=Infinity,X=-Infinity,Z=-Infinity;for(const [u,v] of r){
  x=Math.min(x,u);z=Math.min(z,v);X=Math.max(X,u);Z=Math.max(Z,v);}return {x,z,X,Z,r};});
 return (x,z)=>boxes.some(b=>x>=b.x&&x<=b.X&&z>=b.z&&z<=b.Z&&inRing(b.r,x,z));
}
function width(t,tags){return Number(tags.width)||Number(tags.lanes)*3.25||
 ({primary:9,secondary:8,tertiary:7,residential:5.5,motorway:11,trunk:10.5}[t]??4.5);}
test('actual mapped outer parks and real road meshes in all four quadrants: footprint avoids roads, houses and water',t=>{
 const core=read('base/assets/district.json'),ground=read('infill/ground.json'),outer=read('infill/outer.json'),region=read('infill/regional.json');
 const features=core.features.concat(ground.roads,outer.roads,ground.houses.map((h,i)=>['building','h'+i,'','',0,h[2]]));
 const tags={...core.roadDetails,...ground.details,...outer.tags},layout=roadLayout(features,tags,width);
 const water=mask([...core.features.filter(r=>r[0]==='water').map(r=>r[5]),...ground.water,...region.water.map(r=>r[2])]);
 const valid=(x,z)=>!water(x,z)&&layout.free(x,z,.35);
 const parks=[],quadrants=new Set(),population={};
 for(const p of region.parks){
  const [x,z]=p.center,s=animalPark({...p,x,z,group:'park',door:p.name&&p.r>11});
  if(!s)continue;
  const a=animalPocket(s,'park',valid,flat,yes);if(!a)continue;
  const walk=parkNorthWalk(p.r);assert.equal(a.deck,walk.top);
  assert.ok(Math.abs(a.x-x)<walk.width/2&&z-a.z>0&&z-a.z<(-walk.end)*.60);
  // Independent 10cm sweep placed inside public-model geometry, not centre-only.
  const extent=a.half+({0:.99,2:.76,4:1.25}[a.kind]),r={0:1.03,2:.43,4:.58}[a.kind];
  for(let q=-extent;q<=extent;q+=.1)for(const side of [-r,0,r]){
   const X=a.x+a.sin*q+a.cos*side,Z=a.z+a.cos*q-a.sin*side;
   assert.ok(valid(X,Z));assert.ok(Math.abs(X-x)<walk.width/2&&Z<=z&&Z>=z+walk.end);
  }
  parks.push([p.name,Math.round(a.x),Math.round(a.z),a.kind]);quadrants.add((x<0?'W':'E')+(z<0?'N':'S'));
  population[a.kind]=(population[a.kind]??0)+1;
 }
 assert.equal(quadrants.size,4);assert.ok(parks.length>24);assert.deepEqual(Object.keys(population).sort(),['0','2','4']);
 // Build the real pavement mesh (not guessed road-width offsets). Visit a
 // deterministic subset of long, public surface roads of the outer dataset.
 const lanes=laneReservations(),plan=roadsidePlan(layout,features,[],water,lanes);
 const sections=streetSections(T,new T.Group(),flat,layout,plan,water,{nearPlant:no},lanes,[],outer.walks);
 const curbs=new Map(),kinds=new Set();
 for(const s of outer.roads){
  if(s[4]!==0||!['primary','secondary','tertiary'].includes(s[3])||!s[2])continue;
  const [a,b]=s[5];if(!b||Math.hypot(a[0]-b[0],a[1]-b[1])<80)continue;
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2,k=(x<0?'W':'E')+(z<0?'N':'S');
  if(curbs.has(k)||Math.hypot(x,z)<6000)continue;
  for(let i=0;i<16;i++){sections.update(x,z,false);if(sections.ready)break;}
  assert.equal(sections.ready,true);
  let live;
  for(const band of sections.walkBandsNear(x,z,75)){
   const row=animalCurb(band);if(!row)continue;
   const p=animalPocket(row,'mixed',(X,Z)=>sections.surface(X,Z)==='walk'&&valid(X,Z),flat,yes);
   if(p){live=p;kinds.add(p.kind);break;}
  }
  if(live)curbs.set(k,[s[2],+live.x.toFixed(1),+live.z.toFixed(1),live.kind]);
  if(curbs.size===4)break;
 }
 assert.equal(curbs.size,4);t.diagnostic(JSON.stringify({parkCandidates:parks.length,population,exampleParks:parks.slice(0,8),outerCurb:[...curbs]}));
});
