// Real source emitters in anonymous local fixtures. No browser/GL or real-map
// traversal. Optional MZ_COMMUNITY_BASE compares the actual pre-change Git
// sources; otherwise the unregistered legacy path remains the control.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import * as vendor from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {benchSlats,binBodyAndLid,benchFrame,landmarkKit,landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix} from '../src/landmarks/landmark-kit.js';
import {walkDisplay} from '../src/traffic/walk-signal.js';
import {communitySites} from '../src/world/community-sites.js';
const root=fileURLToPath(new URL('../',import.meta.url)),base=process.env.MZ_COMMUNITY_BASE;
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const oldRead=p=>base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/'+p],{cwd:root,encoding:'utf8'}):read(p);
const key=Symbol.for('mz.landmark.matrix-staging'),integ=read('src/core/integration.js');
const a=integ.indexOf("Object.defineProperty(__mzTHREE,Symbol.for('mz.landmark.matrix-staging')"),b=integ.indexOf('loadCitySurfaces(__mzTHREE);',a);
assert(a>=0&&b>a);
function grant(T){new Function('__mzTHREE','ri','P',integ.slice(a,b))(T,T.InstancedMesh,T.Color);return T}
const T=grant({...vendor}),Legacy={...vendor};
const H=b=>createHash('sha256').update(b).digest('hex'),raw=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength),dig=a=>a?H(raw(a)):null;
const atmosphere={time:{value:0}};
const shared={walkDisplay,atmosphere,benchSlats,binBodyAndLid,benchFrame,landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix};
function streetModule(s){
 const body=s.replace(/^import .*?;\s*$/gm,'').replace(/export function /g,'function ');
 return new Function(...Object.keys(shared),body+'\nreturn {streetMaterials,furnishStreet};')(...Object.values(shared));
}
const path='src/world/community-street.js',source=read(path),old=streetModule(oldRead(path)),next=streetModule(source);
const oldKit=new Function(oldRead('src/landmarks/landmark-kit.js').replace(/export function /g,'function ')+'\nreturn landmarkKit;')();
const fakeCanvas=()=>{const context=new Proxy({}, {get:(o,k)=>k in o?o[k]:(...args)=>undefined});return {width:1,height:1,getContext:()=>context};};
const identity=(a,b)=>a===b;
const snapshot=(o,matSet)=>{
 o.group.updateMatrixWorld(true);const items=[],batches=[];
 o.group.traverse(v=>{
  const g=v.geometry,m=v.material,row={type:v.type,name:v.name,pos:v.position.toArray(),rot:v.rotation.toArray(),scale:v.scale.toArray(),
   world:v.matrixWorld.toArray(),visible:v.visible,cast:v.castShadow,receive:v.receiveShadow,order:v.renderOrder};
  if(g)row.geometry={shared:matSet.has(g),p:dig(g.attributes.position?.array),n:dig(g.attributes.normal?.array),u:dig(g.attributes.uv?.array),index:dig(g.index?.array)};
  if(m)row.material={shared:matSet.has(m),type:m.type,color:m.color?.getHex(),opacity:m.opacity,transparent:m.transparent,side:m.side,depthWrite:m.depthWrite,
   map:m.map?{w:m.map.image.width,h:m.map.image.height,colorSpace:m.map.colorSpace}:null};
  if(v.isInstancedMesh){row.batch={count:v.count,matrix:dig(v.instanceMatrix.array),color:dig(v.instanceColor.array),sphere:v.boundingSphere?.radius??null,box:v.boundingBox?.min.toArray()??null};batches.push(v);}
  items.push(row);
 });return{items,batches};
};
function anonymous(index,width){const edge=width/2,[a,b]=[[0,0],[.003,-.002],[-.0015,.004]][index%3];return{index,width,name:'匿名社区',x:0,z:0,yaw:[0,.23,-.38][index%3],
 ground:(x,z)=>x*a+z*b,world:(x,z)=>[x,z],treeBeds:[[-edge-3.42,-4.1,1.23,4.65],[edge+3.25,4.9,1.18,5.68]]};}

test('one existing capability, staging and final-copy system is shared by both owners; unregistered namespaces retain old path',()=>{
 assert.equal(landmarkMatrixStaging(T,new T.Object3D()),true);
 assert(!landmarkMatrixStaging(Legacy,new Legacy.Object3D()));
 assert(!landmarkMatrixStaging(Object.create(T),new T.Object3D()));
 assert(!landmarkMatrixStaging({...T},new T.Object3D()));
 assert(!landmarkMatrixStaging(T,{matrix:{constructor:T.Matrix4,elements:new Float32Array(16)}}));
 assert.match(source,/const staged=landmarkMatrixStaging\(T,pose\)/);
 assert.match(source,/if\(staged\)stageLandmarkMatrix\(batch,pose.matrix,color\)/);
 assert.match(source,/if\(staged\)finishLandmarkMatrix\(mesh,matrices,colors,legacy,color=>tone.set\(color\)\)/);
 assert.match(source,/else batch.items.push\(\[pose.matrix.clone\(\),color\]\)/);
 assert.equal((source.match(/instanceMatrix\.array\.set\(/g)||[]).length,0);
 assert.equal((read('src/landmarks/landmark-kit.js').match(/mesh\.instanceMatrix\.array\.set\(/g)||[]).length,1);
});
test('mixed numeric/legacy rows, deferred conversion and original reused Color callback retain per-row order',()=>{
 const batch={matrices:null,colors:[],legacy:null,capacityBlocked:false},geo=new T.BoxGeometry(1,1,1),mat=new T.MeshStandardMaterial(),tone=new T.Color();
 const ea=[],eb=[],a=new T.InstancedMesh(geo,mat,3),b=new T.InstancedMesh(geo,mat,3);
 let late=2.12345;
 const rows=events=>[
  [new T.Matrix4().makeTranslation(.123456789,0,1),'#f1a520'],
  [new T.Matrix4().makeTranslation({valueOf(){events.push('legacy');return late}},2,3),{isColor:true,get r(){events.push('color');return .21},g:.4,b:.3}],
  [new T.Matrix4().makeTranslation(4,5,6),'#334455']
 ];
 const x=rows(ea),y=rows(eb);for(const [m,c] of y)stageLandmarkMatrix(batch,m,c);
 assert.equal(batch.legacy.size,1);assert.deepEqual(eb,[]);late=3.98765;
 for(const [i,[m,c]] of x.entries()){a.setMatrixAt(i,m);a.setColorAt(i,tone.set(c));}
 const retained=new T.Color();finishLandmarkMatrix(b,batch.matrices,batch.colors,batch.legacy,c=>retained.set(c));
 assert.deepEqual(eb,ea);assert.deepEqual(eb,['legacy','color']);
 assert(raw(a.instanceMatrix.array).equals(raw(b.instanceMatrix.array)));assert(raw(a.instanceColor.array).equals(raw(b.instanceColor.array)));
 assert.notEqual(a.instanceMatrix,b.instanceMatrix);assert.notEqual(a.instanceColor,b.instanceColor);
});
test('actual preceding landmark owner staged/legacy rows and bounds unchanged through shared API',()=>{
 const m={unit:new T.BoxGeometry(1,1,1),shape:new T.MeshStandardMaterial(),round:new T.CylinderGeometry(.5,.5,1,10),ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1)};
 const run=(kit,t)=>{const root=new t.Group(),k=kit(t,m,root,()=>.02);k.box(.123456789,0,1,.15,.46,.36,'#3e5968');k.cyl(2,.6,-3,.38,1.11,.4,'#c7b48a',.7,.2,.1);k.ball(2.4,.5,.7,.6,.9,.43,'#895f64');k.finish();
  return root.children.map(o=>[o.count,dig(o.instanceMatrix.array),dig(o.instanceColor.array),o.geometry===m.unit,o.geometry===m.round,o.material===m.shape,o.castShadow,o.receiveShadow,o.boundingSphere.center.toArray(),o.boundingSphere.radius]);};
 for(const t of [T,Legacy])assert.deepEqual(run(landmarkKit,t),run(oldKit,t));
});
test('65 actual catalogue width/index variants, three anonymous slopes: all old batches, resources, lamps and original staged/legacy paths equal',()=>{
 const prevDoc=globalThis.document;
 globalThis.document={createElement(n){assert.equal(n,'canvas');return fakeCanvas()}};
 try{
  const contact=new T.CanvasTexture(fakeCanvas()),m=old.streetMaterials(T,contact),matSet=new Set(Object.values(m));
  const widths=communitySites.map((row,index)=>({index,width:row[4]}));assert.equal(widths.length,65);
  let rows=0,batches=0;
  const pending=()=>new Promise(()=>{}),phase={vehicle:'green',remaining:13,walk:true};
  for(const {index,width} of widths){
   let ca=0,cb=0;const s=anonymous(index,width);
   const x=old.furnishStreet(Legacy,s,m,name=>{assert.equal(name,'street-props');ca++;return pending()});
   const y=next.furnishStreet(T,s,m,name=>{assert.equal(name,'street-props');cb++;return pending()});
   assert.equal(ca,cb);assert.equal(ca,index%4<2?1:0);
   const oldStatic=snapshot(x,matSet),newStatic=snapshot(y,matSet);assert.deepEqual(newStatic.items,oldStatic.items);
   assert.equal(y.seatX,x.seatX);assert.equal(y.seatZ,x.seatZ);assert.equal(y.carX,x.carX);assert.deepEqual(y.lamp,x.lamp);
   for(let i=0;i<oldStatic.batches.length;i++){const a=oldStatic.batches[i],b=newStatic.batches[i];
    assert(identity(a.geometry,b.geometry)&&identity(a.material,b.material));assert.notEqual(a,b);assert.notEqual(a.instanceMatrix,b.instanceMatrix);assert.notEqual(a.instanceColor,b.instanceColor);
    rows+=a.count;batches++;
   }
   x.lights(phase,true);y.lights(phase,true);assert.deepEqual(snapshot(x,matSet).items,snapshot(y,matSet).items);
   x.lights({vehicle:'red',remaining:3,walk:false},false);y.lights({vehicle:'red',remaining:3,walk:false},false);assert.deepEqual(snapshot(x,matSet).items,snapshot(y,matSet).items);
  }
  // Current production catalogue aggregate (actual old emitter) is checked by
  // the external true-r187 evidence; only compare old/new here so future
  // catalogue additions do not silently weaken geometry equivalence.
  assert(rows>0&&batches>0);
 }finally{globalThis.document=prevDoc;}
});
