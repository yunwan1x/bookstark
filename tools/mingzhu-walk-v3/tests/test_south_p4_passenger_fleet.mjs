// Old rendering and solid events are recaptured directly from the accepted
// parent. The old hand-made car pieces are the only removed geometry; the new
// stationary models are the exact stock shapes and production wheel meshes.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printBoard} from '../src/landmarks/landmark-kit.js';
import {pathLine,pathStrip} from '../src/landmarks/parks/feicui-lake.js';
import {insideRing} from '../src/landmarks/parks/qingyuan-terrain.js';
import {regionalSites,transferPose} from '../src/transit/regional-fares.js';
import {southGround} from '../src/landmarks/south/south-terrain.js';
import {ringMesh} from '../src/landmarks/swan/swan-lake.js';
import {cityFinish} from '../src/rendering/city-surfaces.js';
import {vehicleSurface} from '../src/vehicles/vehicle-surfaces.js';
import {createStaticPassengerFleet} from '../src/vehicles/static-passenger-fleet.js';

const T={...THREE,triangulate:flat=>THREE.ShapeUtils.triangulateShape(
 Array.from({length:flat.length/2},(_,i)=>new T.Vector2(flat[i*2],flat[i*2+1])),[]).flat()};
const wd=fileURLToPath(new URL('../',import.meta.url)),read=rel=>readFileSync(new URL('../'+rel,import.meta.url),'utf8');
const file='src/landmarks/south/hefei-south.js',source=read(file);
const oldRev=process.env.MZ_SOUTH_P4_BASE;
const baseline=oldRev?execFileSync('git',['show',oldRev+':tools/mingzhu-walk-v3/'+file],{cwd:wd,encoding:'utf8'}):null;
const integration=read('src/core/integration.js'),core=read('src/core/game.js.in');
const cut=(s,first,last)=>{const start=s.indexOf(first),end=s.indexOf(last,start+first.length);assert(start>=0&&end>start,[first,last].join(' '));return s.slice(start,end);};
const finishVehicleMaterial=new Function('cityFinish','vehicleSurface',
 cut(read('src/core/models.js'),'const vehicleFinishes=','const lower=').replace('export function','function')+';return finishVehicleMaterial;')(cityFinish,vehicleSurface);
const map=JSON.parse(read('src/assets/hefei-south-map.json')),ground=(x,z)=>southGround(x,z,0);
const flat=()=>3.2,sloped=(x,z)=>5+Math.sin(x*.032)+.431*Math.cos(z*.05);
const wheels=vm.runInNewContext(cut(core,'var Id=class','var Vd=')+';Bd(false).wheelShapes',
 {P:T.Color,_r:T.BufferGeometry,F:T.Float32BufferAttribute,ws:g=>g.clone(),Ss:()=>null});
const unit=new T.BoxGeometry(),round=new T.CylinderGeometry(.5,.5,1,12),shape=new T.MeshStandardMaterial({vertexColors:true});
const panel=new T.PlaneGeometry(),wheelMaterial=new T.MeshStandardMaterial({vertexColors:true});
const contactGeometry=new T.PlaneGeometry(2.15,4.5).rotateX(-Math.PI/2),contactMaterial=new T.MeshBasicMaterial({transparent:true});
const materials={unit,round,shape,panel};
const draw=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement:()=>({getContext:()=>draw})};
const parkedAdapter=new Function('__mzTHREE','createStaticPassengerFleet','finishVehicleMaterial','Vd','Ud','Wd','qd',
 cut(integration,'function __mzParkedPassengerFleet(','function __mzCullWanzhiParking(')+';return __mzParkedPassengerFleet;')
 (T,createStaticPassengerFleet,finishVehicleMaterial,{wheelShapes:wheels},wheelMaterial,contactGeometry,contactMaterial);

const originalX=[6299,6331,6363,6400,6435],colors=['#9da9aa','#637487','#9da9aa','#637487','#9da9aa'],z=-2043;
const hash=o=>createHash('sha256').update(JSON.stringify(o)).digest('hex');
function fixture(src,K,ring=map.parking){
 const events=[],solids=[],buys=[],root=new T.Group();
 function kit(...args){
  const k=landmarkKit(...args);
  for(const method of ['box','cyl','face']){const fn=k[method];k[method]=(...a)=>{events.push([method,...a.map(v=>typeof v==='function'?'paint':v)]);return fn(...a);};}
  return k;
 }
 const functions=new Function('landmarkKit','printBoard','insideRing','pathLine','pathStrip','regionalSites','transferPose','sign','metal','distance',
 cut(src,'function p4Approach(','function subwayPortals(')+';return {parkingCourt,p4Approach};')
 (kit,printBoard,insideRing,pathLine,pathStrip,regionalSites,transferPose,
  (title,sub,color='#35475a',tag='合肥南站')=>printBoard({tag,title,sub,color}),'#526169',Math.hypot);
 const update=functions.parkingCourt({T,materials},root,K,ring,(...row)=>solids.push(row),(bays,opts)=>{
  const cloned=structuredClone(bays);buys.push({bays:cloned,opts});
  return parkedAdapter(bays,opts);
 });
 return {root,group:root.children[0],update,events,solids,buys,path:functions.p4Approach()};
}
const expectedCars=K=>originalX.map((x,k)=>({id:'south-p4:1:'+(2+k*3),model:'sedan',color:colors[k],pose:{x,y:K(x,z)+.03,z,heading:Math.PI}}));
const carEvents=r=>['box','cyl'].includes(r[0])&&r[2]>=.37&&r[2]<=1.5&&originalX.some(x=>Math.abs(r[1]-x)<=1)&&Math.abs(r[3]-z)<=2.3;
const compareGeometry=(a,b)=>{assert.deepEqual([...a.getAttribute('position').array],[...b.getAttribute('position').array]);assert.deepEqual([...a.index.array],[...b.index.array]);};
for(const [label,K] of [['flat',flat],['nonlinear',sloped],['actual south terrain',ground]])test(label+': mapped 5 legacy cars alone migrate; every original route, mark, plaque and collider stays',()=>{
 const B=fixture(source,K);
 assert.equal(B.buys.length,0);assert.equal(B.events.filter(carEvents).length,0);
 const cars=B.solids.filter(r=>r.length===5&&r[2]===.9);
 assert.deepEqual(cars,originalX.map(x=>[x,z,.9,2.23,1.55]));
 assert.equal(B.events.filter(r=>r[0]==='box'&&r.at(-1)==='#e5dfc9').length,45);
 assert.equal(B.solids.length,10);
 B.update(6354,-2063,false);assert.deepEqual(B.buys[0].bays,expectedCars(K));
 // The sampled walkway never meets any original car collision on its approach.
 for(let i=0;i<B.path.length-1;i++){
  const path=pathLine([B.path[i],B.path[i+1]]);
  for(let d=0;d<=path.length;d+=.18){
   const [x,z]=path.at(d);
   for(const [X,Z,w,l] of cars)assert(Math.abs(x-X)>w+.8||Math.abs(z-Z)>l+.8,'path safety');
  }
 }
 if(baseline){
  const A=fixture(baseline,K),removed=A.events.filter(carEvents);assert.equal(removed.length,75);
  assert.equal(removed.reduce((sum,[method])=>sum+(method==='box'?unit:round).index.count/3,0),2340);
  assert.deepEqual(B.events,A.events.filter(r=>!carEvents(r)));
  assert.deepEqual(B.solids,A.solids);assert.deepEqual(B.path,A.path);
  compareGeometry(A.group.getObjectByName('P4 · 蓝区候车步行示意').geometry,B.group.getObjectByName('P4 · 蓝区候车步行示意').geometry);

 }
 assert.equal(hash([B.events,B.solids,B.path]),'99306944a4efb0391fc7344f1c47065ed5d70b4f54d22cd859e51f7f8e523dec');
});

function partBounds(root,pose){
 const result={};root.updateMatrixWorld(true);
 for(const mesh of root.children){
  const role=mesh.userData.passengerPart,attr=mesh.geometry.attributes.position;
  for(let i=0;i<mesh.count;i++){
   const matrix=new T.Matrix4();mesh.getMatrixAt(i,matrix);matrix.premultiply(mesh.matrixWorld);
   if(Math.abs(new T.Vector3().setFromMatrixPosition(matrix).x-pose.x)>2)continue;
   const b=result[role]??=new T.Box3(),v=new T.Vector3();
   for(let k=0;k<attr.count;k++)b.expandByPoint(v.fromBufferAttribute(attr,k).applyMatrix4(matrix));
  }
 }
 return result;
}

test('real production templates, hubs, direction, contact and body sit within original upright solid footprint',()=>{
 const F=fixture(source,ground);F.update(6354,-2063,false);
 const group=F.group.getObjectByName('合肥南站 · P4 停放车辆'),bays=F.buys[0].bays;
 assert.equal(group.children.length,10);
 const triangles=group.children.reduce((sum,m)=>sum+m.count*(m.geometry.index?.count??m.geometry.attributes.position.count)/3,0);
 assert.equal(triangles,12915);
 const paint=group.children.find(c=>c.userData.passengerPart==='paint'),color=new T.Color();
 for(const [i,{pose,color:tint}] of bays.entries()){
  paint.getColorAt(i,color);assert.equal(color.getHex(),new T.Color(tint).getHex());
  const bounds=partBounds(group,pose);assert(bounds.tyre);
  for(const [role,box] of Object.entries(bounds)){
   if(role==='contact')continue; // the soft, non-physical contact shadow slightly exceeds half-width
   assert(box.min.x>=pose.x-.9-.001&&box.max.x<=pose.x+.9+.001);
   assert(box.min.z>=pose.z-2.23-.001&&box.max.z<=pose.z+2.23+.001);
   assert(box.max.y<=ground(pose.x,pose.z)+1.55);
   for(const X of [box.min.x,box.max.x])for(const Z of [box.min.z,box.max.z]){
    if(!insideRing(map.parking,X,Z)){
     // The old westernmost solid already straddles the mapped polygon;
     // the smaller stock nose may also overhang it. All wheels must remain
     // supported and no physical part may extend the old solid footprint.
     assert.equal(pose.x,6299);assert(Z<pose.z);
     assert(!insideRing(map.parking,pose.x,pose.z-2.23));
    }
   }
  }
  assert(bounds.frontLamp.max.z<pose.z-1.6&&bounds.rearLamp.min.z>pose.z+1.6);
  assert(Math.abs(bounds.tyre.min.y-pose.y)<.00001);
 }
 // Exact existing asphalt triangulation under this mapped scene, not a generic plane.
 const surface=new T.Mesh(ringMesh(T,map.parking,[],(x,z)=>ground(x,z)+.030),new T.MeshBasicMaterial({side:T.DoubleSide}));
 surface.updateMatrixWorld(true);
 const ray=new T.Raycaster();
 for(const {pose} of bays)for(const u of [-.63,.63])for(const v of [-1.02,1.04]){
   ray.set(new T.Vector3(pose.x+u,20,pose.z+v),new T.Vector3(0,-1,0));
   const hit=ray.intersectObject(surface)[0];assert(hit&&Math.abs(hit.point.y-pose.y)<.005);
 }
});

test('original 410m/overview visibility, lazy stock creation, stable batches and unchanged five collision owners over returns',()=>{
 const F=fixture(source,ground);
 for(const p of [[6765,-2063,false],[6354,-2474,false]])F.update(...p);
 assert(!F.group.visible&&F.buys.length===0);
 F.update(8000,8000,true);assert(F.group.visible&&F.buys.length===1);
 const fleet=F.group.getObjectByName('合肥南站 · P4 停放车辆'),batches=fleet.children.slice(),initial=F.group.children.length;
 for(let n=0;n<12;n++){
  F.update(6354,-2063,false);assert(F.group.visible);
  F.update(8000,8000,false);assert(!F.group.visible);
 }
 F.update(6354,-2063,false);assert(F.group.visible&&F.buys.length===1);
 assert.equal(F.group.children.length,initial);assert.deepEqual(fleet.children,batches);
 assert.equal(F.solids.length,10);assert.deepEqual(F.solids.filter(r=>r[2]===.9),originalX.map(x=>[x,z,.9,2.23,1.55]));
 const empty=fixture(source,ground,[[0,0],[1,0],[1,1],[0,1],[0,0]]);
 empty.update(6354,-2063,false);assert.equal(empty.buys.length,0);
});

test('same physical stock owner and material/shape identity as Wanzhi, independent instance matrices and old shadow policy',()=>{
 const B=fixture(source,ground);B.update(6354,-2063,false);
 const south=B.group.getObjectByName('合肥南站 · P4 停放车辆');
 const wanzhi=parkedAdapter([{model:'sedan',color:'#123456',pose:{x:-100,y:1,z:50,heading:0}}],
  {center:[-100,50],name:'皖智芙蓉 · 停放车辆',castShadow:false});
 for(const a of south.children){
  const b=wanzhi.children.find(m=>m.geometry===a.geometry);
  assert(b&&b.material===a.material&&b.instanceMatrix!==a.instanceMatrix);
  const part=a.userData.passengerPart;
  assert.equal(a.castShadow,part!=='glass'&&part!=='contact');assert.equal(a.receiveShadow,part!=='contact');
  assert(!b.castShadow&&!b.receiveShadow);
 }
 assert.match(integration,/hefeiSouth\(ctx,U,southMap,K,\{mapFill:R,solid:\(\.\.\.box\)=>G\.push\(box\),parkedPassengers:__mzParkedPassengerFleet\}\)/);
 assert.match(integration,/__mzParkedPassengerFleet\(__mzWanzhiParkingBays,\{center,\s+name:'皖智芙蓉 · 停放车辆',castShadow:Math\.hypot\(x-S7,z-C7\)<530\}\)/);
});
