// The local mirror-courtyard top is the only changed surface. The true
// packaged r187 all-owner geometry and browser acceptance are separate.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {atmosphere} from '../src/environment/atmosphere.js';
const C=createRequire(import.meta.url)(process.env.MZ_MIRROR_CANVAS??'@napi-rs/canvas');
globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1)}};
globalThis.Path2D=C.Path2D;
const path=new URL('../src/world/regional-park.js',import.meta.url),source=readFileSync(path,'utf8');
const cut=(s,a,b='')=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
const helper=source.slice(source.indexOf('// Replace only the anonymous mirror-courtyard disc'),source.indexOf('// The lawn is the first original round-stock instance.'));
assert(helper.includes('function finishMirrorCourtyard'));
let original=cut(source,"import {ringMesh as courtyardRingMesh} from '../landmarks/swan/swan-lake.js';\n");
original=cut(original,"import {openWater} from '../environment/water-surface.js';\n");
original=cut(original,"import {atmosphere} from '../environment/atmosphere.js';\n");
original=cut(original,helper);
original=cut(original,' let mirrorPad,mirrorCourtyard;\n');
original=cut(original,"  if(mix.name==='镜面水院'&&!s.door&&(kind==='city'||kind==='garden'))mirrorPad=pad;\n");
original=cut(original,' if(mirrorPad)mirrorCourtyard=finishMirrorCourtyard(ctx,base,mirrorPad);\n');
original=cut(original,'   mirrorCourtyard?.update(t);\n');
original=cut(original,'mirrorCourtyard?.dispose();mirrorCourtyard=undefined;');
const content=(source+'\nexport {finishMirrorCourtyard};').replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,path).href));
const {finishMirrorCourtyard}=await import('data:text/javascript;base64,'+Buffer.from(content).toString('base64'));
const bits=a=>Array.from(new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4));
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const material=()=>new T.MeshStandardMaterial({roughness:.71,metalness:.09});
function make(pad){
 const parent=new T.Group(),base=new T.Group();parent.position.set(111.125,2,-39.375);base.position.set(-19.5,.1,32.2);parent.add(base);
 const m={round:new T.CylinderGeometry(.5,.5,1,12),shape:material()},dark={value:0};
 const batch=new T.InstancedMesh(m.round,m.shape,5),pose=new T.Object3D();
 for(let i=0;i<5;i++){pose.position.set(i-2,.2+i*.03,-i*.5);pose.scale.set(.75,1,1.2);pose.rotation.set(0,i*.2,0,'YXZ');pose.updateMatrix();
  batch.setMatrixAt(i,pose.matrix);batch.setColorAt(i,new T.Color(i%2?'#aa9988':'#bbaa77'));
 }
 pose.position.set(pad.x,pad.rise+.311,pad.z);pose.scale.set(2.49*pad.h,.037,2.49*pad.h);pose.rotation.set(0,0,0,'YXZ');pose.updateMatrix();
 batch.setMatrixAt(1,pose.matrix);batch.setColorAt(1,new T.Color('#6e9fa6'));batch.count=4;
 batch.castShadow=batch.receiveShadow=true;batch.computeBoundingSphere();base.add(batch);
 return {T,materials:m,dark,parent,base,batch,pad};
}
const snap=({base,batch})=>[base.children.length,batch.count,bits(batch.instanceMatrix.array),bits(batch.instanceColor.array),batch.boundingSphere,batch.boundingBox];
test('only the intended source inserts; no former park alterations or global water edits',()=>{
 const rev=process.env.MZ_MIRROR_BASE;
 if(rev){const dir=fileURLToPath(new URL('../',import.meta.url));
 const old=f=>execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'});
 assert.equal(original,old('src/world/regional-park.js'));
 for(const f of ['src/environment/water-surface.js','src/landmarks/swan/swan-lake.js','src/transit/regional-system.js','src/world/community-street.js'])assert.equal(readFileSync(new URL('../'+f,import.meta.url),'utf8'),old(f));
 }
});
for(const pad of [{x:-5.3,z:4.2,h:1,rise:.6908795516513697},{x:2.2,z:-1.7,h:18.7/27,rise:0}])test('stock top, original shell, translated field, exact capacity and local lifetime',()=>{
 const q=make(pad),{base,batch,materials:m}=q,oldM=batch.instanceMatrix.array.slice(),oldC=batch.instanceColor.array.slice(),oldSphere=batch.boundingSphere;
 const oldIndex=Array.from(m.round.index.array);let originalGeoDisposes=0,originalMatDisposes=0;
 m.round.addEventListener('dispose',()=>originalGeoDisposes++);m.shape.addEventListener('dispose',()=>originalMatDisposes++);
 const effect=finishMirrorCourtyard(q,base,pad);
 assert(effect);assert.equal(batch.count,3);assert.equal(batch.instanceMatrix.count,5);
 assert.equal(batch.boundingSphere,oldSphere);assert.equal(batch.boundingBox,null);
 const wantM=oldM.slice(),wantC=oldC.slice();wantM.copyWithin(16,32,64);wantC.copyWithin(3,6,12);
 assert.deepEqual(bits(batch.instanceMatrix.array),bits(wantM));assert.deepEqual(bits(batch.instanceColor.array),bits(wantC));
 const shell=base.children.find(o=>o.name==='镜面水院 · 原侧底'),water=base.children.find(o=>o.name==='镜面水院 · 水面');
 assert(shell?.isInstancedMesh&&water?.material.isShaderMaterial);assert.equal(base.children.length,3);
 assert.equal(shell.material,m.shape);assert.notEqual(shell.geometry,m.round);
 for(const [name,attr] of Object.entries(m.round.attributes)){
  assert.notEqual(shell.geometry.attributes[name],attr);
  assert.notEqual(shell.geometry.attributes[name].array,attr.array);assert.equal(hash(shell.geometry.attributes[name].array),hash(attr.array));
 }
 assert.deepEqual(Array.from(shell.geometry.index.array),[...oldIndex.slice(0,72),...oldIndex.slice(108)]);
 assert.deepEqual(Array.from(m.round.index.array),oldIndex);
 assert.deepEqual(bits(shell.instanceMatrix.array),bits(oldM.subarray(16,32)));assert.deepEqual(bits(shell.instanceColor.array),bits(oldC.subarray(3,6)));
 assert.deepEqual([shell.castShadow,shell.receiveShadow,shell.frustumCulled],[true,true,true]);
 assert.equal(water.geometry.attributes.position.count,12);assert.equal(water.geometry.index.count,30);
 const top=Math.fround(oldM[16+13]+.5*oldM[16+5]);for(let i=0;i<12;i++)assert.equal(water.geometry.attributes.position.getY(i),top);
 assert.equal(water.userData.surveyOwned,true);assert(!shell.userData.surveyOwned);
 const u=water.material.uniforms;assert.equal(u.mirrorWeight.value,0);assert.equal(u.mirrorMap.value,null);
 base.updateWorldMatrix(true,false);const center=new T.Vector3(oldM[28],top,oldM[30]).applyMatrix4(base.matrixWorld),win=u.shoreWindow.value;
 const uv=[(center.x-win[0])*win[2],(center.z-win[1])*win[3]];
 assert(uv.every(v=>Math.abs(v-.5)<1e-4));
 const canvas=u.shoreField.value.image,g=canvas.getContext('2d'),pix=g.getImageData(0,0,canvas.width,canvas.height);
 const at=(x,y)=>pix.data[(Math.min(canvas.height-1,Math.max(0,y))*canvas.width+Math.min(canvas.width-1,Math.max(0,x)))*4];
 const rimWorld=new T.Vector3().fromBufferAttribute(water.geometry.attributes.position,0).applyMatrix4(base.matrixWorld);
 const rimUV=[(rimWorld.x-win[0])*win[2],(rimWorld.z-win[1])*win[3]];
 assert(at(Math.floor(uv[0]*canvas.width),Math.floor(uv[1]*canvas.height))>at(Math.floor(rimUV[0]*canvas.width),Math.floor(rimUV[1]*canvas.height)));
 q.dark.value=.8;const oldWet=atmosphere.wet.value;atmosphere.wet.value=.65;effect.update(6.25);
 assert.deepEqual([u.time.value,u.night.value,u.rain.value,u.mirrorWeight.value],[6.25,.8,.65,0]);atmosphere.wet.value=oldWet;
 let side=0,field=0,geo=0,mat=0;shell.geometry.addEventListener('dispose',()=>side++);u.shoreField.value.addEventListener('dispose',()=>field++);
 water.geometry.addEventListener('dispose',()=>geo++);water.material.addEventListener('dispose',()=>mat++);
 effect.dispose();assert.deepEqual([side,field,geo,mat,originalGeoDisposes,originalMatDisposes],[1,1,0,0,0,0]);
 // The real regional release owns surveyOwned geometry/material (not shared shell mat).
 for(const o of base.children)if(o.userData.surveyOwned){o.geometry.dispose();o.material.dispose();}
 assert.deepEqual([side,field,geo,mat,originalGeoDisposes,originalMatDisposes],[1,1,1,1,0,0]);
});
test('fail closed for wrong, missing or ambiguous original row and incompatible stock',()=>{
 const pad={x:2.2,z:-1.7,h:.8,rise:0};
 const controls=[
  ({batch})=>{batch.boundingSphere=null;},({batch})=>{batch.castShadow=false;},({batch})=>{batch.receiveShadow=false;},
  ({batch})=>{batch.instanceMatrix.needsUpdate=true;},({batch})=>{batch.instanceColor.needsUpdate=true;},
  ({batch})=>{batch.instanceMatrix.array[16]+=.0001;},({batch})=>{batch.instanceColor.array[3]+=.0001;},
  ({batch})=>{batch.instanceMatrix.array.copyWithin(32,16,32);batch.instanceColor.array.copyWithin(6,3,6);},
  ({batch})=>{batch.count=1;},({materials:m})=>{m.round.groups[1].count=33;},
  ({materials:m})=>{m.round.index.array[72]=0;},({base,batch})=>{base.add(batch.clone());},
 ];
 for(const mutate of controls){const q=make(pad);mutate(q);const before=snap(q);
  assert.equal(finishMirrorCourtyard(q,q.base,pad),undefined);assert.deepEqual(snap(q),before);
 }
 console.log('actual independent stock negative controls',controls.length);
});
