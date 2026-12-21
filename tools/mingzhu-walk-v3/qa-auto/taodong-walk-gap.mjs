import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';
import {roadsidePlan} from '../src/roads/road-gardens.js';
import {streetSections} from '../src/roads/street-sections.js';
import {driveTerrain,surfaces} from '../src/roads/drive-surface.js';
import {boxDepth,defaultCarBody,footprint,gardenBarriers,laneReservations,walkingBody} from '../src/roads/road-clearance.js';
import {zebraSpan} from '../src/roads/junction-surface.js';

const read=name=>JSON.parse(readFileSync(new URL('../'+name,import.meta.url)));
const roadID='rim-828421113-3123',centre=[9398.9,-15551.46],heading=1.1655511836340593;
const a=Math.sin(heading),b=Math.cos(heading),near=(x,z,r)=>Math.hypot(x-centre[0],z-centre[1])<r;
const at=(d,u)=>[centre[0]+d*a+u*b,centre[1]+d*b-u*a];
const offset=(x,z)=>[(x-centre[0])*a+(z-centre[1])*b,(x-centre[0])*b-(z-centre[1])*a];
const ground=()=>.18,dry=()=>false,free=()=>true;
const width=(t,tags)=>Number(tags.width)||Number(tags.lanes)*3.25||
 ({primary:9,secondary:8,tertiary:7,residential:5.5,motorway:11,trunk:10.5}[t]??4.5);
const focus=feature=>feature[5]?.some?.(p=>Array.isArray(p)&&near(p[0],p[1],525));
const city=read('base/assets/district.json'),infill=read('infill/ground.json'),outer=read('infill/outer.json');
const features=city.features.concat(infill.roads,outer.roads,infill.houses.map((h,i)=>['building','h'+i,'','',0,h[2]])).filter(focus);
const tags={...city.roadDetails,...infill.details,...outer.tags};
const walks=read('infill/streetscape.json').walks.concat(outer.walks).filter(([x,z])=>near(x,z,525));
const road=features.find(row=>row[1]===roadID);
const xwalk=walks.find(([x,z])=>x===centre[0]&&z===centre[1]);

function streamed({clearLanding,extraWater=dry,target=walks,access=laneReservations()}={}){
 const layout=roadLayout(features,tags,width),plan=roadsidePlan(layout,features,[],extraWater,laneReservations());
 // The real roadside planner provides the adjacent hedge shapes. The actual
 // game's static collision test is supplied to this module through clearLanding.
 const barriers=gardenBarriers();
 const driver=clearLanding&&((x,z)=>clearLanding(x,z)&&!barriers.blocks({x,z,heading:0,...walkingBody},0));
 const world=new T.Group(),section=streetSections(T,world,ground,layout,plan,extraWater,{nearPlant:dry},access,[],target,driver);
 for(let i=194;i<=197;i++)for(let j=-326;j<=-322;j++)for(const p of plan.cell(i,j))barriers.add(p);
 const terrain=driveTerrain(layout,section,features,[],{at:()=>0});
 function stream(x,z){
  for(let i=0;i<16;i++){section.update(x,z,false);if(section.ready)return;}
  assert.fail('remaining street tiles');
 }
 stream(...centre);
 return {section,layout,plan,world,terrain,barriers,stream};
}
function triangles(section){
 const rows=new Map();
 for(const mesh of section.root.children){
  const g=mesh.geometry,p=g.attributes.position,c=g.attributes.color;
  for(const {start,count,materialIndex} of g.groups)for(let i=start;i<start+count;i+=3){
   const v=Array.from({length:3},(_,k)=>{
    const j=g.index.getX(i+k);
    return [p.getX(j),p.getY(j),p.getZ(j),c.getX(j),c.getY(j),c.getZ(j)];
   });
   const key=[materialIndex,...v.flat()].join(',');
   const old=rows.get(key);
   if(old)old.count++;else rows.set(key,{count:1,v,materialIndex});
  }
 }
 return rows;
}
function compare(base,fresh){
 const A=triangles(base),B=triangles(fresh);
 for(const [k,row] of A)assert.ok(B.get(k)?.count>=row.count,'an existing road, stripe, kerb or walk triangle disappeared');
 return [...B].flatMap(([k,row])=>Array.from({length:row.count-(A.get(k)?.count??0)},()=>row));
}
function rise(section,x,z){
 const ray=new T.Raycaster(new T.Vector3(x,2,z),new T.Vector3(0,-1,0));
 const best=ray.intersectObjects(section.root.children,false)[0];
 return best?.point.y;
}

test('Taodong: the authoritative 7m road/crossing and existing west walk join a single L, not either road or cycle lane',t=>{
 assert.equal(road[2],'新汴河路');assert.equal(road[3],'tertiary');
 assert.deepEqual(xwalk,[9398.9,-15551.46,-1.97604,7]);assert.equal(zebraSpan(7),3.34);
 const A=streamed(),B=streamed({clearLanding:free});
 assert.deepEqual(A.section.crossings,B.section.crossings);
 assert.deepEqual(A.section.cycleRoutes(),B.section.cycleRoutes());
 assert.deepEqual(A.section.walkBandsNear(...centre,40),B.section.walkBandsNear(...centre,40));
 const seam=B.section.walkBandsNear(...centre,16).find(p=>p.walk.roadId===roadID&&p.walk.side===1&&p.walk.index===25);
 assert.ok(seam);
 const [d,u]=offset(seam.x,seam.z);assert.ok(Math.abs(d+seam.half+3.871)<.002);
 assert.equal(seam.radius,1.4);assert.ok(Math.abs(u-8.79)<.001);
 const batches=s=>s.root.children.map(mesh=>mesh.geometry.groups.map(g=>g.materialIndex));
 assert.deepEqual(batches(A.section),batches(B.section),'no extra draw batch, mesh or material');
 const added=compare(A.section,B.section);
 assert.equal(added.length,6);assert.ok(added.every(v=>v.materialIndex===1||v.materialIndex===2));
 let area=0;
 for(const {v} of added){
   assert.ok(v.every(([x,y,z])=>B.layout.free(x,z,.10)&&y>=.3029&&y<=.3291));
   const [p,q,r]=v;area+=Math.abs((q[0]-p[0])*(r[2]-p[2])-(q[2]-p[2])*(r[0]-p[0]))/2;
 }
 assert.ok(area>11.1&&area<11.3,area);
 assert.equal(A.section.surface(...at(1.015,6.2)),undefined);
 assert.equal(A.section.surface(...at(-.5,8.5)),undefined);
 assert.equal(B.section.surface(...at(-4.45,6.7)),'cycle','existing parallel cycle strip remains');
 assert.equal(B.section.surface(...at(-.5,6.7)),undefined,'no paint over the gap on the cycle line');
 assert.equal(B.section.surface(...at(1.85,6.7)),undefined,'no paving past the east edge or in the next sidewalk');
 assert.equal(B.terrain(...at(1.015,3.0)),surfaces.road);
 for(let u=4.81;u<8.55;u+=.11)for(const dd of [-.45,0,.45]){
   const p=at(1.015+dd,u);
   assert.equal(B.section.surface(...p),'walk');assert.equal(B.terrain(...p),surfaces.walk);
   const h=rise(B.section,...p);assert.ok(h>=.3029&&h<=.3291,[p,h]);
 }
 for(let d=1.05;d>-9.7;d-=.11)for(const du of [-.42,0,.42]){
   const p=at(d,8.5+du);
   assert.equal(B.section.surface(...p),'walk');assert.equal(B.terrain(...p),surfaces.walk);
   assert.ok(Math.abs(rise(B.section,...p)-.303)<.00011);
 }
 const ramp=rise(B.section,...at(1.015,4.84)),oldPad=rise(A.section,...at(1.015,4.71));
 assert.ok(ramp<oldPad&&oldPad-ramp<.014,[ramp,oldPad]);
 B.stream(0,0);assert.equal(B.section.surface(...at(1.015,7.2)),undefined);
 B.stream(...centre);assert.equal(B.section.surface(...at(1.015,7.2)),'walk');
 assert.equal(compare(A.section,B.section).length,6);
 t.diagnostic('Six added triangles, '+area.toFixed(2)+' m², two streamed walk bands. The welcome pad/sidewalk height changes by 2.6cm over 0.5m.');
});

test('a shifted/missing crossing, wet or occupied strip, or exact collision failure cannot produce a cosmetic shortcut',()=>{
 const normal=streamed({clearLanding:free});
 assert.equal(normal.section.surface(...at(1.015,5.66)),'walk');
 const [px,pz]=at(.83,5.72),nearBlock=(x,z)=>Math.hypot(x-px,z-pz)<.48;
 const [lo,hi]=[at(1.015,5.05),at(1.015,6.62)],access=laneReservations();access.line(...lo,...hi,.22);
 for(const options of [
   {target:walks.filter(w=>w!==xwalk),clearLanding:free},
   {target:walks.map(w=>w===xwalk?[w[0]+.005,w[1],w[2]]:w),clearLanding:free},
   {extraWater:nearBlock,clearLanding:free},
   {clearLanding:(x,z)=>!nearBlock(x,z)},
   {access,clearLanding:free},
 ]){
   const ordinary=streamed({...options,clearLanding:undefined}).section;
   const {section}=streamed(options);
   // Removing an old crossing can legitimately let the old cycle strip grow
   // back. Compare to the old geometry with that same crossing input instead.
   assert.equal(compare(ordinary,section).length,0);
   for(const point of [[1.015,5.66],[-.5,8.5],[-4.45,8.5]])
     assert.equal(section.surface(...at(...point)),ordinary.surface(...at(...point)));
 }
});

test('a .42m walker follows the former landing, new corner and old sidewalk with the existing hedge/car footprint',t=>{
 const checked=streamed({clearLanding:free});
 // The production arrival places the player's car 3.4m outward at d=-2.172.
 // This uses the production rounded walker/parked vehicle footprint helper,
 // not the renderer or a claim that all live traffic was replayed in Node.
 const parked=(x,z)=>{const [d,u]=offset(x,z);return boxDepth(footprint(u,d,0,walkingBody),
   3.4,-2.172,defaultCarBody.halfWidth,defaultCarBody.halfLength)>0;};
 const garden=(x,z)=>checked.barriers.blocks({x,z,heading,...walkingBody},0);
 assert.ok(parked(...at(.41,4.6)),'old immediate turn along the shoulder still hits the preserved car');
 let moved=0;
 const points=[[1.015,4.50],[1.015,8.50],[-4.45,8.50],[-9.67,8.50]];
 for(let i=1;i<points.length;i++){
  const p=points[i-1],q=points[i];
  const [[x,z],[X,Z]]=[at(...p),at(...q)],len=Math.hypot(X-x,Z-z);
  const n=Math.max(1,Math.ceil(len/.07));
  for(let j=0;j<=n;j++){
   const k=j/n,w=x+(X-x)*k,v=z+(Z-z)*k,[_d,u]=offset(w,v);
   assert.ok(!parked(w,v)&&!garden(w,v),[i,k,w,v]);
   assert.ok(checked.layout.free(w,v,walkingBody.walkRadius));
   if(u>4.80)assert.equal(checked.section.surface(w,v),'walk');
  }
  moved+=len;
 }
 assert.ok(moved>14.67&&moved<14.72);
 t.diagnostic('Centred .42m footprint: '+moved.toFixed(2)+' m from existing tactile pad to past the original west-sidewalk seam.');
});
