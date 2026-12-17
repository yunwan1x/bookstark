// Headless layout regression. Capture the actual batches, without WebGL or
// downloading art. The full passenger journey lives in tests/qa_metro_detail.mjs.
import assert from 'node:assert/strict';
import {metroDisplay,metroSeat} from '../src/metro/metro-ride.js';
const labels=[];
globalThis.document={createElement:()=>({getContext:()=>({
  fillRect(){},strokeRect(){},fillText(label){labels.push(label);},
})})};
globalThis.Image=class {decode(){return Promise.reject();}};
let id=0;
class Material {
  constructor(p){this.id=id++;this.userData={};Object.assign(this,p);}
  customProgramCacheKey(){return '';}
}
class Group {
  userData={};children=[];add(o){this.children.push(o);}
  getObjectByName(name){return this.children.find(o=>o.name===name);}
}
class Pose {
  position={set:(x,y,z)=>this.xyz={x,y,z}};
  scale={set:(w,h,d)=>this.size={w,h,d}};
  rotation={set(){}};
  updateMatrix(){this.matrix={...this.xyz,...this.size,clone(){return this;}};}
}
class Batch {
  rows=[];constructor(geometry,material,count){Object.assign(this,{geometry,material,count});}
  setMatrixAt(i,m){this.rows[i]=m;}
  setColorAt(i,color){this.rows[i].color=color.hex;}
  computeBoundingSphere(){assert.equal(this.rows.length,this.count);}
}
const T={Group,Object3D:Pose,InstancedMesh:Batch,CanvasTexture:Material,
  MeshBasicMaterial:Material,MeshStandardMaterial:Material,
  PlaneGeometry:class{attributes={uv:{count:4,getX:i=>i%2,setX(){}}};},
  Color:class{constructor(hex){this.hex=hex;}}};
const train=new Group(),shared={userData:{finish:'seatWeave'}};
const bench={material:shared};train.add(bench);
const update=metroDisplay(T,{unit:{id:1},shape:new Material()},train);
const stops=['图书馆','天鹅湖','合肥南站'].map(name=>({name}));
const show=(line,at,dir)=>{
  labels.length=0;update(line,stops,at,at+dir,true,false,dir);
};
show(3,1,1);
const before=train.children.length;
show(4,1,1);
assert(labels.includes('往 综保区'));
assert.notEqual(bench.material,shared);
assert.equal(train.children.length,before+1);
const cabin=train.children.at(-1);
assert.equal(cabin.children.length,1);
const parts=cabin.children[0].rows;
for(let i=0;i<6;i++){
  const car=parts.filter(p=>Math.abs(p.x-(i-2.5)*17.6)<8.8);
  const seats=car.filter(p=>p.color==='#ef732d'&&p.y===.577);
  assert.equal(seats.length,6);
  for(const {x,z} of seats)assert(Math.abs(x-metroSeat(x,z,train).x)<1e-6);
  assert.equal(car.filter(p=>p.color==='#303d42').length,2);
  for(const p of car.filter(p=>p.y<1.95)){
    assert(Math.abs(p.z)-p.d/2>.71,'aisle obstructed');
    for(const door of [-6,-2,2,6])assert(Math.abs(p.x-(i-2.5)*17.6-door)-p.w/2>.64,'door obstructed');
  }
}
show(4,1,-1);assert(labels.includes('往 烧脉岗'));
show(4,0,-1);assert(labels.includes('本段终点'));
show(1,1,1);assert(!cabin.visible);assert.equal(bench.material,shared);
show(4,1,1);assert(cabin.visible);assert.equal(train.children.length,before+1);
console.log('Line 4 passes: 36 seat anchors, door/aisle clearance, one batch, termini and fleet isolation.');
