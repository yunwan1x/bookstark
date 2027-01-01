// The actual legacy global visual-batch functions are exercised on anonymous
// local inputs. MZ_GLOBAL_Q_PACK optionally supplies the production r187 classes;
// without it this is a portable source/compatibility test, not a WebGL test.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import * as vendor from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix} from '../src/landmarks/landmark-kit.js';

const root=fileURLToPath(new URL('../',import.meta.url));
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const integration=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
const kit=readFileSync(new URL('../src/landmarks/landmark-kit.js',import.meta.url),'utf8');
const qAt=source.indexOf('var __mzQMatrixStaging=false;'),tail=source.indexOf('var R7=713;',qAt);
assert(qAt>=0&&tail>qAt);
const candidate=source.slice(qAt,tail);
const activate='__mzQMatrixStaging=__mzLandmarkMatrixStaging(__mzTHREE,j7);';
assert.equal(source.split(activate).length,2);
const tokenStart=integration.indexOf("Object.defineProperty(__mzTHREE,Symbol.for('mz.landmark.matrix-staging')");
const tokenEnd=integration.indexOf('});',tokenStart)+3;
assert(tokenStart>=0&&tokenEnd>tokenStart);
function token(T){new Function('__mzTHREE','ri','P',integration.slice(tokenStart,tokenEnd))(T,T.InstancedMesh,T.Color);return T;}
let T0={...vendor};
const pack=process.env.MZ_GLOBAL_Q_PACK;
if(pack){const g=execFileSync('unzip',['-p',pack,'game.js'],{maxBuffer:20e6}).toString();
 const a=g.indexOf('var e=\x60attached\x60,t=1e3'),b=g.indexOf('function R(e,t,n){Object.hasOwn(us,e)',a);assert(a>=0&&b>a);
 T0=new Function(g.slice(a,b)+';return {Object3D:vn,Group:yn,Mesh:I,InstancedMesh:ri,BoxGeometry:xi,CylinderGeometry:Ci,SphereGeometry:_a,PlaneGeometry:ma,MeshStandardMaterial:L,MeshLambertMaterial:Oa,Color:P,Vector3:N,Matrix4:new vn().matrix.constructor};')();
}
const T=token({...T0}),guest={...T0};
const shared={landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix};
const oldRef=process.env.MZ_GLOBAL_Q_BASE;
// The independent literal original is the old private batch behavior. When the
// base revision is available its complete original q/kbt implementation is used.
const oldLiteral=`function q(e,t,n,r,i,a,o,s=0,c=O7,l=0){const detail=(c===O7||c===oufengCArch)&&t>5.5&&Math.min(r,i,a)<.28&&Math.max(r,i,a)<7.5;
      const size=detail?144:360,gx=Math.floor(e/size),gz=Math.floor(n/size);
      let u=[gx,gz,c.uuid,+detail].join(\x60:\x60),d=M7.get(u);
      if(!d){d={g:c,items:[],x:e,z:n,detail,gx:(gx+.5)*size,gz:(gz+.5)*size};M7.set(u,d);}
      j7.position.set(e,t+K(e,n),n),j7.rotation.set(l,s,0,\x60YXZ\x60),j7.scale.set(r,i,a),j7.updateMatrix(),d.items.push([j7.matrix.clone(),new P(o)])}function kbt(){let e=new Map;for(let{g:t,items:n,x:r,z:i,detail,gx,gz}of M7.values()){let finish=t.userData.bridgeSurface,a=t===Dbt?\x60bark\x60:void 0,o=(t===O7||t===oufengCArch||t.userData.anlanCrest)&&Rs(r,i),s=t.hasAttribute(\x60color\x60),c=finish?\x60bridge:\x60+finish:a??(o?\x60standard\x60:\x60lambert\x60)+\x60:\x60+s,l=t===Wd?qd:e.get(c);l||(l=finish?bridgeMaterial(__mzTHREE,finish):a?z(B(16777215,\x60wall\x60,!0),a):o?B(16777215,\x60wall\x60,!0,s):new Oa({color:16777215,side:2,vertexColors:s}),e.set(c,l));let u=new ri(t,l,n.length);n.forEach(([e,t],n)=>{u.setMatrixAt(n,e),u.setColorAt(n,t)}),u.castShadow=finish===\x60concrete\x60||t!==Wd&&Math.hypot(r-S7,i-C7)<530,u.receiveShadow=!!finish||u.castShadow,finish&&(u.name=l.name),u.updateMatrix(),u.matrixAutoUpdate=!1,U.add(u),W.set(u,detail?[gx,gz]:[r,i]),u.userData.facadeDetail=detail}M7.clear()}`;
let old=oldLiteral;
if(oldRef){const parent=execFileSync('git',['show',oldRef+':tools/mingzhu-walk-v3/src/core/game.js.in'],{cwd:root,maxBuffer:10e6}).toString();const a=parent.indexOf('function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)'),b=parent.indexOf('var R7=713;',a);assert(a>=0&&b>a);old=parent.slice(a,b);assert.equal(old,oldLiteral);}

const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength).toString('hex');
function make(code,namespace=T,helpers=shared){
 const O7=new T.BoxGeometry(1,1,1),oufengCArch=new T.BoxGeometry(1,1,1),Dbt=new T.CylinderGeometry(.5,.5,1,12),Wd=new T.PlaneGeometry(1,1),other=new T.SphereGeometry(.5,12,8),bridge=new T.BoxGeometry(1,1,1),colored=new T.BoxGeometry(1,1,1);
 colored.setAttribute('color',colored.attributes.normal.clone());bridge.userData.bridgeSurface='concrete';
 const geos=[O7,oufengCArch,Dbt,Wd,other,bridge,colored],qd=new T.MeshStandardMaterial({color:16777215}),j7=new T.Object3D(),U=new T.Group(),W=new Map(),M7=new Map();
 const K=(x,z)=>x*.003+z*.002,Rs=(x,z)=>x<0,B=(c,kind,unused,v=false)=>new T.MeshStandardMaterial({color:c,vertexColors:v}),z=(m,kind)=>m,bridgeMaterial=(_,f)=>new T.MeshStandardMaterial({color:16777215});
 const isNew=code===candidate;
 const obj=new Function('O7','oufengCArch','Dbt','Wd','qd','U','W','M7','j7','K','Rs','B','z','bridgeMaterial','__mzTHREE','Oa','ri','P','S7','C7','__mzLandmarkMatrixStaging','__mzStageLandmarkMatrix','__mzFinishLandmarkMatrix',code+'\nreturn {q,kbt,enable(){'+(isNew?activate:'')+'},enabled(){return '+(isNew?'__mzQMatrixStaging':'false')+'},'+(isNew?'stage:__mzQStageRow,':'')+'};')(O7,oufengCArch,Dbt,Wd,qd,U,W,M7,j7,K,Rs,B,z,bridgeMaterial,namespace,T.MeshLambertMaterial,T.InstancedMesh,T.Color,0,0,helpers.landmarkMatrixStaging,helpers.stageLandmarkMatrix,helpers.finishLandmarkMatrix);
 return {...obj,geos,U,W,M7,j7,namespace};
}
const push=(o,x=1,y=.8,z=1,w=.8,h=.9,d=.7,c=0x123456,g=0,yaw=.13,pitch=-.08)=>o.q(x,y,z,w,h,d,c,yaw,o.geos[g],pitch);
function snapshot(o){const mats=[];return o.U.children.map(m=>{
 if(!mats.includes(m.material))mats.push(m.material);
 return {geometry:o.geos.indexOf(m.geometry),material:mats.indexOf(m.material),type:m.material.type,name:m.name,side:m.material.side,vertexColors:m.material.vertexColors,count:m.count,matrix:bytes(m.instanceMatrix.array),color:bytes(m.instanceColor.array),matrixVersion:m.instanceMatrix.version,colorVersion:m.instanceColor.version,usage:m.instanceMatrix.usage,cast:m.castShadow,receive:m.receiveShadow,matrixAutoUpdate:m.matrixAutoUpdate,detail:m.userData.facadeDetail,registered:o.W.has(m),owner:o.W.get(m)};
});}
const equal=(a,b)=>assert.deepEqual(snapshot(b),snapshot(a));
function helperWithAllocator(F){const a=kit.indexOf("const landmarkMatrixStagingKey=Symbol.for('mz.landmark.matrix-staging');"),b=kit.indexOf('export function landmarkKit(',a);assert(a>=0&&b>a);return new Function('Float32Array',kit.slice(a,b).replaceAll('export function ','function ')+'\nreturn {landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix};')(F);}
function runBoth(fn){const a=make(old),b=make(candidate);a.enable();b.enable();assert(b.enabled());fn(a);fn(b);a.kbt();b.kbt();equal(a,b);assert.equal(a.M7.size,0);assert.equal(b.M7.size,0);assert(!b.enabled());return {a,b};}

test('exact capability gate is after existing integration and before boot; external count read retained',()=>{
 assert.match(source,/import \{landmarkMatrixStaging as __mzLandmarkMatrixStaging,stageLandmarkMatrix as __mzStageLandmarkMatrix,finishLandmarkMatrix as __mzFinishLandmarkMatrix\} from '\.\/landmark-kit\.js';/);
 assert(source.indexOf('/* @include integration.js */')<source.indexOf(activate));
 assert(source.indexOf(activate)<source.indexOf('/* @include cull-world.js */'));
 assert.equal(source.split('batch.items.length').length,2);
 assert.match(candidate,/function kbt\(\)\{__mzQMatrixStaging=false;/);
 assert.equal(landmarkMatrixStaging(guest,new T.Object3D()),false);
 assert.equal(landmarkMatrixStaging(T,new T.Object3D()),true);
 assert.match(T.InstancedMesh.prototype.setMatrixAt.toString(),/toArray\s*\(\s*this\.instanceMatrix\.array\s*,/);
});

test('pre-token batch stays legacy, new pinned typed batches preserve lengths, flags, resources and later q remains legacy',()=>{
 const a=make(old),b=make(candidate);push(a);push(b);assert(!b.enabled());assert(![...b.M7.values()][0].staged);
 a.enable();b.enable();push(a,2);push(b,2); // same original key: retain old pair array.
 for(let i=0;i<45;i++){const g=1+i%6,x=i%2?-2:2,y=g===1?6.2:.4,w=g===1?.11:.8;push(a,x,y,i*.2,w,.21,.9,0x52758a+i,g);push(b,x,y,i*.2,w,.21,.9,0x52758a+i,g);}
 const batch=[...b.M7.values()];assert.equal(batch[0].items.length,2);assert(!batch[0].staged);
 assert(batch.slice(1).every(row=>row.staged&&row.items===row.colors));
 assert.equal(batch.reduce((n,row)=>n+row.items.length,0),47);
 a.kbt();b.kbt();equal(a,b);assert(!b.enabled());assert.equal(b.M7.size,0);
 push(a,0,.5,0,.8,.8,.8,0x0a1234,2);push(b,0,.5,0,.8,.8,.8,0x0a1234,2);
 assert(![...b.M7.values()][0].staged);a.kbt();b.kbt();equal(a,b);
});

test('actual eager color copies and negative matrix coercion, strings, NaN, infinite, signed zero and normal finite rows preserve full bytes',()=>{
 runBoth(o=>{const c=new T.Color(0x3d6b42);push(o,1,.4,2,.8,.8,.8,c);c.set(0xff0000);
  push(o,2,.4,2,.8,.8,.8,'#bb7755');push(o,-0,-0,-0,-0,1,1,-0);push(o,3,.4,2,.8,.8,.8,NaN);
  push(o,'3',.4,3,.8,.8,.8,0x55aa66);push(o,Infinity,.4,2,.8,.8,.8,0x111111);push(o,NaN,.4,2,.8,.8,.8,0x222222);
  push(o,4,.4,2,.8,.8,.8,0x994455);
  if(o.enabled()){const all=[...o.M7.values()];assert.equal(all.reduce((n,row)=>n+(row.legacy?.size??0),0),5);assert(all.every(r=>r.items===r.colors));}
 });
});

test('unknown identity keeps all ordinary Matrix4 pairs and original finish',()=>{
 const a=make(old,guest),b=make(candidate,guest);b.enable();assert(!b.enabled());
 for(let i=0;i<12;i++){push(a,i,.6,1,.8,.8,.8,0x557799,i%7);push(b,i,.6,1,.8,.8,.8,0x557799,i%7);}
 assert([...b.M7.values()].every(row=>!row.staged&&row.items.every(p=>p[0] instanceof T.Matrix4&&p[1] instanceof T.Color)));
 a.kbt();b.kbt();equal(a,b);
});

test('capacity RangeError retains earlier typed row, then all later rows in original order; non-RangeError propagates without adding row',()=>{
 const fail=helperWithAllocator(function(n){if(n>16)throw RangeError('allocation test');return new Float32Array(n);});
 const a=make(old),b=make(candidate,T,fail);b.enable();for(let i=0;i<6;i++){push(a,i+1);push(b,i+1);}
 const row=[...b.M7.values()][0];assert.equal(row.items.length,6);assert.equal(row.matrices.length,16);assert(row.capacityBlocked);assert.equal(row.legacy.size,5);
 a.kbt();b.kbt();equal(a,b);
 let trigger=true;const other=helperWithAllocator(function(n){if(n>16&&trigger){trigger=false;throw Error('non-range sentinel');}return new Float32Array(n);});
 const c=make(candidate,T,other);c.enable();push(c,1);assert.throws(()=>push(c,2),/non-range sentinel/);assert.equal([...c.M7.values()][0].items.length,1);push(c,3);assert.equal([...c.M7.values()][0].items.length,2);c.kbt();assert.equal(c.U.children[0].count,2);
});

test('capacity ceiling takes old clone path and preserves previous index without oversized allocation',()=>{
 const c=make(candidate);c.enable();const colors=[];const previous=new T.Color(0x123456);colors[0]=previous;colors.length=1<<20;const batch={colors,items:colors,matrices:null,legacy:null,capacityBlocked:false};
 const matrix=new T.Matrix4();c.stage(batch,matrix,0x765432);assert.equal(batch.items.length,(1<<20)+1);assert.equal(batch.colors[0],previous);assert.equal(batch.matrices,null);assert.equal(batch.legacy.size,1);assert.notEqual(batch.legacy.get(1<<20),matrix);assert.deepEqual(batch.legacy.get(1<<20).elements,matrix.elements);
});

test('unusual color exception retains clone-before-Color and no row, plus kbt failure closes new staging but keeps pinned existing batches for retry',()=>{
 for(const code of [old,candidate]){const o=make(code);o.enable();const trace=[],clone=o.j7.matrix.clone;o.j7.matrix.clone=function(){trace.push('clone');return clone.call(this);};
  const bad={isColor:true,get r(){trace.push('color');throw Error('eager color error');},g:0,b:0};
  assert.throws(()=>push(o,1,.4,1,.8,.8,.8,bad),/eager color error/);assert.deepEqual(trace,['clone','color']);assert.equal([...o.M7.values()][0].items.length,0);
  push(o,2);push(o,2,.4,1,.8,.8,.8,0x112233,1);
  const originalAdd=o.U.add;o.U.add=function(){throw Error('root add failure');};assert.throws(()=>o.kbt(),/root add failure/);assert(!o.enabled());assert.equal(o.M7.size,2);assert.equal(o.U.children.length,0);
  o.U.add=originalAdd;push(o,3,.4,1,.8,.8,.8,0x999999,2);assert(![...o.M7.values()].at(-1).staged);o.kbt();assert.equal(o.M7.size,0);assert.equal(o.U.children.length,3);
 }
});
