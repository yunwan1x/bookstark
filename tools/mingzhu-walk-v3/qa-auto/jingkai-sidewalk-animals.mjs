import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {familyPaths,coreSidewalkPetRuns} from '../src/gameplay/street-families.js';
import {familyAt} from '../src/gameplay/street-life.js';
import {streetAnimal} from '../src/environment/street-animals.js';
import {d1SidewalkPigeons,d1BirdPocket,plazaPigeons} from '../src/environment/plaza-pigeons.js';
import {roadLayout} from '../src/landmarks/swan/swan-streets.js';

const home=[316.2,249.3,.32];
function world(x,z){
  const [X,Z,yaw]=home,c=Math.cos(yaw),s=Math.sin(yaw);return [X+c*x+s*z,Z-s*x+c*z];
}
function birdScene(){
 const root=new T.Group(),floor=(x,z)=>.005*x+.002*z;
 const env={root,T,materials:{ball:new T.SphereGeometry(.5,6,4),unit:new T.BoxGeometry()},floor};
 return {root,env,floor};
}
test('D1 birds share two draws; an entire small flock goes away and comes back along the sidewalk',()=>{
 const {root,env,floor}=birdScene(),sim=d1SidewalkPigeons(null,env),data=d1BirdPocket();
 const step=(time,px,pz,weather='sunny')=>sim.update(time,.025,0,weather,px,pz);
 step(0,75,50);step(0,0,0,'night');assert.equal(root.children.length,0,'no far or night allocation');
 step(0,0,0);const [flock,...meshes]=root.children, birds=flock.children.slice();
 assert.equal(birds.length,4);
 assert.equal(meshes.length,2);assert.ok(meshes.every(m=>m.isInstancedMesh&&m.visible));
 assert.deepEqual(meshes.map(m=>m.count).sort((a,b)=>a-b),[36,64]);
 assert.ok(meshes.every(m=>m.material===meshes[0].material));
 const inStrip=(x,z)=>{
  const [X,Z]=world(x,z),sn=Math.sin(1.20),cs=Math.cos(1.20),dx=X-308.54,dz=Z-254.87;
  assert.ok(Math.abs(dx*cs-dz*sn)<.35&&Math.abs(dx*sn+dz*cs)<1.55,'stays on one edge');
 };
 data.forEach(([x,z,dx,dz])=>{inStrip(x,z);inStrip(x+dx,z+dz);});
 let top=0;
 for(let i=1;i<=95;i++){step(i*.025,data[0][0],data[0][1]);for(const {position:p} of birds){inStrip(p.x,p.z);top=Math.max(top,p.y-floor(p.x,p.z));}}
 assert.ok(top>.76&&top<1,'short hops, not a flight across the street');
 data.forEach(([x,z,dx,dz],i)=>assert.ok(Math.hypot(birds[i].position.x-x-dx,birds[i].position.z-z-dz)<1e-5));
 for(let i=96;i<=554;i++)step(i*.025,0,0);
 data.forEach(([x,z],i)=>assert.ok(Math.hypot(birds[i].position.x-x,birds[i].position.z-z)<1e-5));
 step(14,0,0,'night');assert.ok(root.children.every(n=>!n.visible));
 const version=meshes[0].instanceMatrix.version;
 step(15,100,100);assert.equal(meshes[0].instanceMatrix.version,version,'no far instance uploads');
 step(16,0,0);assert.equal(root.children.length,3,'return reuses pool');
 const original=birdScene();const old=plazaPigeons(null,original.env);
 old.update(0,.02,4,'sunny',20,20);assert.equal(original.root.children[0].name,'喷泉旁的鸽群');
 assert.equal(original.root.children[0].children.length,8);
});

test('additional dog/cat runs use existing roles and stay within the checked outdoor pockets',()=>{
 assert.deepEqual(familyPaths.slice(-coreSidewalkPetRuns.length),coreSidewalkPetRuns);
 assert.equal(coreSidewalkPetRuns.filter(p=>p[4]===0).length,3);
 assert.equal(coreSidewalkPetRuns.filter(p=>p[4]===2).length,4);
 const raw=JSON.parse(readFileSync(new URL('../base/assets/district.json',import.meta.url)));
 const standard={motorway:11,trunk:10.5,primary:9,secondary:8,tertiary:7,residential:5.5};
 const layout=roadLayout(raw.features,raw.roadDetails,(type,tags)=>Number(tags.width)||Number(tags.lanes)*3.25||standard[type]||4.5);
 for(const [x,z,yaw,half,kind] of coreSidewalkPetRuns){
  const c=Math.cos(yaw),s=Math.sin(yaw),p={id:0,x,z,yaw,kind,half,offset:0,cadence:1,rest:0};
  const movement=new Set(),directions=new Set(),ends=[];
  for(let t=0;t<80;t+=.20){
   const a=familyAt(p,t);movement.add(a.moving);directions.add(a.sign);ends.push(a.along);
   assert.ok(Math.abs(a.along)<=half+.0001);
   // Include the handler, dog nose at its furthest walking lead and the cat's sway.
   for(const w of [-.75,0,.76])for(const lead of [-.35,.35]){
    const step=a.along+lead;assert.ok(layout.free(x+s*step+c*w,z+c*step-s*w,.32),'clear of building and road');
   }
  }
  assert.equal(movement.size,2);assert.equal(directions.size,2);
  assert.ok(Math.max(...ends)-Math.min(...ends)>1.98*half);
 }
 for(const [x,z,dx,dz] of d1BirdPocket()){
  for(let i=0;i<=20;i++)for(const pad of [-.18,0,.18]){
   const [X,Z]=world(x+dx*i/20+pad,z+dz*i/20);
   assert.ok(layout.free(X,Z,.32),'bird stays clear during takeoff and return');
  }
 }
});

function edgeDistance(ring,x,z){
 let best=Infinity;
 for(const [i,[a,b]] of ring.entries()){
  const [c,d]=ring[(i+1)%ring.length],u=c-a,v=d-b;
  const t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v)));
  best=Math.min(best,Math.hypot(x-a-t*u,z-b-t*v));
 }
 return best;
}
function inside(ring,x,z){
 let hit=false;
 for(const [i,[a,b]] of ring.entries()){
  const [c,d]=ring[(i+1)%ring.length];
  if((b>z)!==(d>z)&&x<a+(c-a)*(z-b)/(d-b))hit=!hit;
 }
 return hit;
}

test('Lotus cat stays on the authored forecourt with body / tail clearance from junction pavement and zebra stripes',()=>{
 const game=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
 // The walkable grid alone cannot see paint or the whole hand-authored
 // paved junction. Read these existing world-space sources, not a guessed buffer.
 const numbers=String.raw`(\[\[[-\d.,\[\]]+?\]\])`;
 const read=(source,prefix,suffix)=>JSON.parse(source.match(new RegExp(prefix+numbers+suffix))?.[1]);
 const art=game.slice(game.indexOf('function noe('),game.indexOf('function roe('));
 const earth=game.slice(game.indexOf('function Ume('),game.indexOf('var ty='));
 const forecourt=[...earth.matchAll(new RegExp('c\\(Yv\\('+numbers+'\\),\\.16,','g'))]
  .map(m=>JSON.parse(m[1])).find(ring=>inside(ring,351.1,234.8));
 assert.ok(forecourt,'requires the existing Shangze tile forecourt');
 const toWorld=ring=>ring.map(([x,z])=>[270+x*.24,192+z*.24]);
 const road=toWorld(read(art,';t\\(','[, ]+\\.15,\\$ae\\)'));
 const quads=[...art.matchAll(/il\(t,Zc,((?:\[\d+,\d+\],?){4})\)/g)].map(m=>JSON.parse('['+m[1]+']'));
 const transverse=JSON.parse(game.match(/var eoe=(\[.+?\]),toe=/)?.[1]);
 const crossings=quads.concat(transverse).map(toWorld);
 assert.equal(crossings.length,4);
 assert.ok(crossings.some(ring=>inside(ring,351,251.75)),'old screenshot position is on paint even though it passed the road grid');
 const [cx,cz,yaw,half]=coreSidewalkPetRuns[2];
 const materials={shape:new T.MeshStandardMaterial(),unit:new T.BoxGeometry(1,1,1),
  ball:new T.SphereGeometry(.5,10,6),round:new T.CylinderGeometry(.5,.5,1,12)};
 const box=new T.Box3(),{sin,cos,hypot,abs}=Math;
 for(let variant=0;variant<3;variant++){
  const model=streetAnimal(T,materials,'cat',variant);
  for(let i=0;i<=72;i++){
   model.animate(i*.13,i%2!==0,1382);
   box.setFromObject(model.root,true);
   assert.ok(hypot(Math.max(abs(box.min.x),abs(box.max.x)),Math.max(abs(box.min.z),abs(box.max.z)))<.46,
    'mesh, including moving tail and legs, lies within the reserved body radius');
  }
 }
 // Existing .27 walking lead and .13 sideways oscillation occupy <.30m;
 // .8m reserves them, the body, and continuous interpolation between samples.
 for(let i=0;i<=100;i++){
  const u=half*(i/50-1),x=cx+sin(yaw)*u,z=cz+cos(yaw)*u;
  assert.ok(inside(forecourt,x,z)&&edgeDistance(forecourt,x,z)>.8);
  for(const ring of [road,...crossings]){
   assert.ok(!inside(ring,x,z)&&edgeDistance(ring,x,z)>.8+3,
    'even the outer body is at least three metres from road and paint');
  }
 }
});
