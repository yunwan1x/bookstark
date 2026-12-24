import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {childrensHospitalShells as shells,childrensHospitalAnchor,childrensHospitalPresent,childrensHospitalFaces} from '../src/buildings/roof-profile.js';
import {outerCity,outerDoor} from '../src/world/outer-city.js';
import {outerFootprints,flightCity} from '../src/world/flight-city.js';
import {installInfill} from '../src/world/infill.js';
import {defaultCarBody,walkingBody} from '../src/roads/road-clearance.js';
import {hubFinish} from '../src/landmarks/hub-kit.js';

const read=name=>readFileSync(new URL('../infill/'+name,import.meta.url)),json=name=>JSON.parse(read(name));
const orig={fetch:globalThis.fetch,document:globalThis.document,Image:globalThis.Image};
const serve=bytes=>async url=>{assert.match(String(url),/hefei-air[.]bin$/);return new Response(bytes);};
globalThis.fetch=serve(read('flight.bin'));
const airSource=await (await import('../src/world/flight-city.js?childrens-full-survey')).outerFootprints();
const original=airSource.slice(3769,3772),outer=json('outer.json'),district={...json('blocks.json'),context:json('street-context.json'),bays:[],arcades:[]};
const realRoadIndexes=[7230,7231,7232,7233,7234,7235,7236,7237],roads=realRoadIndexes.map(i=>outer.roads[i]);
const fixtureOuter={bounds:outer.bounds,roads,tags:Object.fromEntries(roads.map(r=>[r[1],outer.tags[r[1]]])),entrance:original.map((_,i)=>{
 const [f,j,r]=outer.entrance[3769+i];return [f,realRoadIndexes.indexOf(j),r];
}),bays:[]};
const nop=()=>{},ct=new Proxy({createLinearGradient:()=>({addColorStop:nop})},{get:(o,k)=>k in o?o[k]:nop});
globalThis.document={createElement:n=>{assert.equal(n,'canvas');return {getContext:()=>ct};}};
globalThis.Image=class{naturalWidth=0;complete=false;addEventListener(){}removeEventListener(){}};
const T={...THREE,triangulate:flat=>THREE.ShapeUtils.triangulateShape(Array.from({length:flat.length/2},(_,i)=>new THREE.Vector2(flat[2*i],flat[2*i+1])),[]).flat()};
function fixtureBinary(){
 const b=Buffer.alloc(12+original.reduce((n,[,,p])=>n+4*p.length,0));let at=0;
 b.write('MZ03',at);at+=4;b.writeUInt32LE(0,at);at+=4;b.writeUInt32LE(original.length,at);at+=4;
 for(const [h,f,p] of original){b.writeUInt16LE(h*2,at);at+=2;b.writeUInt8(f,at++);b.writeUInt8(p.length-1,at++);
  for(const [x,z] of p.slice(0,-1)){b.writeUInt16LE((x+14003)*2,at);at+=2;b.writeUInt16LE((z+18838)*2,at);at+=2;}}
 assert.equal(at,b.length);return b;
}
globalThis.fetch=serve(fixtureBinary());
test.after(()=>{for(const [k,v] of Object.entries(orig))if(v===undefined)delete globalThis[k];else globalThis[k]=v;});
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function dseg(p,a,b){const x=b[0]-a[0],z=b[1]-a[1],l=x*x+z*z,u=l?Math.max(0,Math.min(1,((p[0]-a[0])*x+(p[1]-a[1])*z)/l)):0;return Math.hypot(p[0]-a[0]-u*x,p[1]-a[1]-u*z);}
function intersects(a,b,c,d){return Math.min(a[0],b[0])<=Math.max(c[0],d[0])&&Math.min(c[0],d[0])<=Math.max(a[0],b[0])&&Math.min(a[1],b[1])<=Math.max(c[1],d[1])&&Math.min(c[1],d[1])<=Math.max(a[1],b[1])&&cross(a,b,c)*cross(a,b,d)<=0&&cross(c,d,a)*cross(c,d,b)<=0;}
function edges(p){return p.slice(1).map((v,i)=>[p[i],v]);}
function inside(p,ring){let hit=false;for(const [a,b] of edges(ring))if((a[1]>p[1])!==(b[1]>p[1])&&p[0]<a[0]+(p[1]-a[1])*(b[0]-a[0])/(b[1]-a[1]))hit=!hit;return hit;}
function pathDist(a,b){let best=Infinity;for(const [p,q] of edges(a))for(const [r,s] of edges(b)){
 if(intersects(p,q,r,s))return 0;best=Math.min(best,dseg(p,r,s),dseg(q,r,s),dseg(r,p,q),dseg(s,p,q));}return best;}
const signedArea=p=>edges(p).reduce((sum,[a,b])=>sum+a[0]*b[1]-a[1]*b[0],0)/2;
const lot=[[-4820.34,10588.98],[-4809.34,10577.49],[-4410.36,10575.47],[-4396.48,10592.4],[-4395.41,11081.79],[-4819.8,11076.69],[-4820.34,10588.98]];
const nearest=path=>Math.min(...shells.map(p=>pathDist(p.ring,path)));
const near=path=>edges(path).some(([a,b])=>Math.min(a[0],b[0])< -4300&&Math.max(a[0],b[0])>-4900&&Math.min(a[1],b[1])<11163&&Math.max(a[1],b[1])>10450);
const close=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,`${a} != ${b}`);
test('intact survey is the unique anchor; existing original IDs, F rows and city data are not appended',()=>{
 const hits=airSource.flatMap(([h,f,r],i)=>{const b=childrensHospitalAnchor(r,h,f);return b?[[i,b]]:[];});
 assert.equal(airSource.length,50933);assert.deepEqual(hits,[[3769,1],[3770,2],[3771,4]]);
 assert.equal(childrensHospitalPresent(airSource),true);assert.equal(childrensHospitalPresent(original.slice(1)),false);
 assert.equal(childrensHospitalPresent([original[0],...original]),false);assert.equal(childrensHospitalPresent(original.slice().reverse()),true);
 const lot=json('facility-lots.json').find(r=>r[0]===843208014);assert.deepEqual(lot[5],[2199023259321,2199023259322,2199023259323]);
 original.forEach(([h,f,r],i)=>{assert.equal(childrensHospitalAnchor(r.slice(0,-1),h,f),1<<i);
  assert.equal(childrensHospitalAnchor(r.slice().reverse(),h,f),0);assert.equal(childrensHospitalAnchor(r,h+.5,f),0);
  const d=outerDoor(i+3769,[h,f,r],outer,district.palette);assert.equal(d[0],lot[5][i]);assert.equal(d[5],5);
  assert(Math.min(...shells.flatMap(p=>edges(p.ring).map(([a,b])=>dseg(d.slice(1,3),a,b))))>40);
  if(i===2){close(d[1],-4753.28);close(d[2],10902.75);}
 });
});
test('within public coarse lot, no road edge, old footprint, door, underground or artificial overlap displaced',()=>{
 assert.deepEqual(shells.map(p=>[p.height,signedArea(p.ring),p.joined.length]),[[46,8148,10],[16.5,16965.5,10]]);
 for(const p of shells){assert.deepEqual(p.ring[0],p.ring.at(-1));assert(p.ring.every(v=>inside(v,lot)));assert(pathDist(p.ring,lot)>62);
  const e=edges(p.ring);for(const [[a,b],i] of e.map((p,i)=>[p,i]))for(let j=i+2;j<e.length;j++){if(!i&&j===e.length-1)continue;assert(!intersects(a,b,...e[j]),`self crossing ${p.kind} ${i}/${j}`);}}
 let axisGap=Infinity,edgeGap=Infinity,roadCount=0;
 for(const r of outer.roads){if(!near(r[5]))continue;roadCount++;const gap=nearest(r[5]);axisGap=Math.min(axisGap,gap);edgeGap=Math.min(edgeGap,gap-Number(outer.tags[r[1]].width)/2);}
 assert(roadCount>=15);close(axisGap,14.8);close(edgeGap,12.5);
 for(const [,,r] of original)assert(nearest(r)>34);for(const [,,r] of airSource)if(near(r))assert(nearest(r)>34);
 assert(nearest(roads.find(r=>r[1]==='rim-1526037285-7230')[5])>31);
 const nearEnd=roads.find(r=>r[1]==='rim-1526037303-7237')[5].at(-1);assert.deepEqual(nearEnd,[-4596.6,11020.8]);
 assert(Math.min(...shells.flatMap(p=>edges(p.ring).map(([a,b])=>dseg(nearEnd,a,b))))>=14.79);
});
function faces(part,bottom,base=0){const out=[];childrensHospitalFaces(part,bottom,base,(mat,...rest)=>out.push({mat,p:rest.slice(0,4),tint:rest[4]}));return out;}
const area3=(a,b,c)=>new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).cross(new THREE.Vector3(...c).sub(new THREE.Vector3(...a))).length()*.5;
test('shared true facade geometry: thirteen blue glass bands, silver fold recesses, no hidden duplicate joining wall',()=>{
 const hs=faces(shells[0],-1),ls=faces(shells[1],-1);
 const floors=[...new Set(hs.filter(f=>f.mat==='glass').map(f=>Math.max(...f.p.map(p=>p[1]))))];assert.equal(floors.length,13);
 assert(hs.some(f=>f.mat==='silver')&&ls.some(f=>f.mat==='glass'&&f.tint===0x344a56));
 let recessed=0;
 for(const p of shells){const f=faces(p,-1),air=faces(p,-4);assert.equal(f.length,air.length);
  assert(f.length>500);for(const q of f){assert(q.p.every(v=>v.every(Number.isFinite)));assert(area3(...q.p.slice(0,3))>1e-8&&area3(q.p[0],q.p[2],q.p[3])>1e-8);
   for(const [x,y,z] of q.p){assert(y>=-1-1e-6&&y<=p.height+1e-6);
    const d=Math.min(...edges(p.ring).map(([a,b])=>dseg([x,z],a,b)));
    assert(d<=.271);if(d>.001){recessed++;assert(inside([x,z],p.ring));}
   }
   for(const k of p.joined){const [a,b]=edges(p.ring)[k];if(q.p.every(([x,,z])=>dseg([x,z],a,b)<1e-6)){
     assert.equal(p.kind,'high');assert(Math.min(...q.p.map(v=>v[1]))>=16.5-1e-6);
   }}
  }
 }
 assert(recessed>1000);
});
const base=-8,ground=()=>base;
const makeFill=world=>installInfill(T,world,{outer:fixtureOuter,districts:district,extensions:[],houses:[],water:[]},ground,nop,{defer:()=>false});
let street;
async function streetFixture(){if(street)return street;
 const world=new T.Group(),fill=makeFill(world),baseline=makeFill(new T.Group());for(const [h,,r] of original)baseline.addOuter(r,h);
 const city=await outerCity(T,world,ground,fill);city.update(-4656.258958,11043.059406);
 return street={world,fill,baseline,city};}
test('real outer street batching, actual collision index, walking/car across the exact unchanged road shoulders',async()=>{
 const {world,fill,baseline,city}=await streetFixture();assert.deepEqual(city.houses,original);assert.deepEqual(city.supplemental,shells);assert.equal(city.doors.length,3);
 city.doors.forEach((d,i)=>{const old=outerDoor(3769+i,original[i],outer,district.palette);assert.deepEqual(d.slice(1),old.slice(1));});
 const g=world.getObjectByName('街区 · 儿童医院蓝玻璃'),m=world.getObjectByName('街区 · 儿童医院银白外壳');assert(g&&m);
 assert.notEqual(g.material,hubFinish(T,'window'));assert.equal(g.material.onBeforeCompile,hubFinish(T,'window').onBeforeCompile);assert.equal(g.material.vertexColors,true);
 assert.equal(hubFinish(T,'window').vertexColors,false);assert.equal(m.material.vertexColors,true);
 const glassFaces=shells.flatMap(p=>faces(p,base-1,base)).filter(f=>f.mat==='glass');assert.equal(g.geometry.index.count,glassFaces.length*6);
 assert.equal(m.geometry.index.count/3,shells.reduce((n,p)=>n+p.ring.length-3,0)+shells.flatMap(p=>faces(p,base-1,base)).filter(f=>f.mat==='silver').length*2);
 for(const [x,z,h] of [[-4580,10907,46],[-4580,10975,16.5]]){
  assert.equal(baseline.blocked(x,z,0,false),false);assert.equal(fill.blocked(x,z,0,false),true);
  assert.equal(fill.blocked(x,z,h-.05,true,defaultCarBody,0),true);assert.equal(fill.blocked(x,z,h+.05,false),false);
 }
 const samples=[...fixtureOuter.roads.map(r=>[r[5],Number(fixtureOuter.tags[r[1]].width)])];let total=0;
 for(const [path,width] of samples)for(const [a,b] of edges(path)){
  const dx=b[0]-a[0],dz=b[1]-a[1],len=Math.hypot(dx,dz),N=Math.max(1,Math.ceil(len)),yaw=Math.atan2(dx,dz);
  for(let i=0;i<=N;i++)for(const d of [0,width/2,-width/2,width/2+1,-width/2-1]){
   const x=a[0]+dx*i/N+dz*d/len,z=a[1]+dz*i/N-dx*d/len;
   for(const body of [walkingBody,defaultCarBody])assert.equal(fill.blocked(x,z,0,body===defaultCarBody,body,yaw),baseline.blocked(x,z,0,body===defaultCarBody,body,yaw));total++;
  }
 }
 assert(total>6000);console.log('Unchanged original road and shoulder samples',total);
 const foot=[-4656.258958,11043.059406];assert.equal(fill.blocked(...foot,0,false),baseline.blocked(...foot,0,false));
 const start=[-4580,base+2,11020],end=[-4580,base+2,10970];assert.equal(baseline.cameraLimit(...start,...end,.15,1),1);assert(fill.cameraLimit(...start,...end,.15,1)<1);
});
test('actual flight streamer registers identical rendered roofs, facade bays and top flight clearance with no new survey ID',async()=>{
 await outerFootprints();const scene=new T.Scene(),city={zones:[],transport:{rivers:[],rail:[],decks:[]},ground,cover:{update:nop,ready:Promise.resolve(),paint:nop},transit:{update:nop},streets:()=>({world:new T.Group(),details:new Map(),batches:[],trees:{update:nop},pending:[],solids:[],heights:new Map(),extra:[]})};
 const v={T,scene,key:{position:{x:1,y:4,z:3}},texture:image=>new T.Texture(image),material:p=>new T.MeshStandardMaterial(p),releaseGeometry:g=>g.dispose(),geometry:(pos,idx,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(idx);return g;},mesh:(parent,g,m,n)=>{const o=new T.Mesh(g,m);o.name=n;parent.add(o);return o;}};
 const air=flightCity(v,{city,lawn:[],trails:{},runway:[]},{locate:()=>[0,2000],length:3500});
 const player={x:-4580,z:10965,altitude:130,seconds:0};air.update(player);
 const roof=scene.getObjectByName('合肥 · 屋顶'),wall=scene.getObjectByName('合肥 · 楼宇');assert(roof&&wall);
 const p=roof.geometry.getAttribute('position'),heights=new Set();for(let i=0;i<p.count;i++)if(p.getZ(i)>10893&&p.getZ(i)<11007&&p.getX(i)>-4713&&p.getX(i)<-4457)heights.add(p.getY(i));
 assert(heights.has(base+46)&&heights.has(base+16.5));
 assert.equal(air.surface(-4580,10907),base+46);assert.equal(air.surface(-4580,10975),base+16.5);assert.equal(air.surface(-4656.258958,11043.059406),0);
 assert.equal(player.airHouses,3); // original binary census, not a new entrance
 const w=wall.geometry.getAttribute('position'),u=wall.geometry.getAttribute('uv');let count=0;
 for(let i=0;i<w.count;i+=4)if(w.getZ(i)>=10894&&w.getZ(i)<=11006&&w.getX(i)>=-4712&&w.getX(i)<=-4458){count++;assert([3/256,42/256].includes(u.getX(i)));}
 assert.equal(count,shells.flatMap(p=>faces(p,base-4,base)).length);
 air.dispose();
});
