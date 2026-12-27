// Author controls for the existing regional decorative lens only. No rendering
// or lamp-site addition. The independently packed A/B GL gate is separate.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,pathLamp,pathLampSite} from '../src/landmarks/landmark-kit.js';

const sourceURL=new URL('../src/world/regional-park.js',import.meta.url);
const source=readFileSync(sourceURL,'utf8');
const cut=(s,a,b='')=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
const helper=source.slice(source.indexOf('// Keep the original decorative lamp parts'),source.indexOf('function garden(ctx,parent,s,ground){'));
assert(helper.includes('function finishParkLampLenses'));
let original=cut(source,helper);
original=cut(original," let parkLampLenses;\n const lensParts=large&&!s.door&&(kind==='city'||kind==='garden')&&ctx.dark&&Number.isFinite(ctx.dark.value)?[]:null;\n");
original=cut(original,"   const oldBox=k.box;let firstLens=true;\n   if(lensParts)k.box=(...args)=>{oldBox(...args);if(firstLens){lensParts.push(args);firstLens=false;}};\n   try{\n");
original=cut(original,"   }finally{if(lensParts)k.box=oldBox;}\n");
original=cut(original," if(lensParts)parkLampLenses=finishParkLampLenses(ctx,base,lensParts);\n");
original=cut(original,"   parkLampLenses?.update();\n");
original=cut(original,"parkLampLenses?.dispose();parkLampLenses=undefined;");
const rev='36021b6c4b7ae0a6117f1eb0a710f85267b6261e';
const dir=fileURLToPath(new URL('../',import.meta.url));
const old=f=>execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'});
const content=(source+'\nexport {finishParkLampLenses};').replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,sourceURL).href));
const {finishParkLampLenses}=await import('data:text/javascript;base64,'+Buffer.from(content).toString('base64'));
const bits=a=>Array.from(new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4));
function materials(){return {unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})};}
function make(m,dark,high=false){
 const base=new T.Group(),k=landmarkKit(T,m,base,()=>0),parts=[];
 for(let i=0;i<13;i++){
  k.box(i*.8,.12,i*.7,1.7,.07,2.2,'#bbaa99');
  const oldBox=k.box;let first=true;
  k.box=(...a)=>{oldBox(...a);if(first){parts.push(a);first=false;}};
  try{pathLamp(k,i*.82-5,(i%4)*1.9-1,high?'regionalHigh':'regionalLow','#426d75');}
  finally{k.box=oldBox;}
 }
 k.box(1,.9,2,.23,.34,.45,'#aa9988');k.finish();
 const stock=base.children.find(o=>o.geometry===m.unit&&o.material===m.shape);
 assert(stock);return {T,base,materials:m,dark,stock,parts};
}
const getLens=q=>q.base.children.find(o=>o.name==='园灯 · 原灯罩');
const snapshot=q=>[q.base.children.length,q.stock.count,bits(q.stock.instanceMatrix.array),bits(q.stock.instanceColor.array),q.stock.boundingSphere,q.stock.boundingBox];
test('source inverse is exact; existing lamp kit and release owners remain original',()=>{
 assert.equal(original,old('src/world/regional-park.js'));
 for(const f of ['src/landmarks/landmark-kit.js','src/transit/regional-system.js','src/world/community-street.js','src/core/integration.js'])
  assert.equal(readFileSync(new URL('../'+f,import.meta.url),'utf8'),old(f));
 for(const p of ['regionalHigh','regionalLow'])assert.throws(()=>pathLampSite(0,0,()=>assert.fail('decorative lamp does not register a light'),p),/Decorative/);
});
test('same original F32 rows, prefix order, tail/capacity/shape and shared weather clone',()=>{
 const m=materials(),dark={value:0},a=make(m,dark),b=make(m,dark,true),c=make(m,{value:0});
 const qlist=[a,b,c],events={geo:0,mat:0,lens:0,clone:0,peerClone:0};
 m.unit.addEventListener('dispose',()=>events.geo++);m.shape.addEventListener('dispose',()=>events.mat++);
 const effects=[];
 for(const q of qlist){
  const stock=q.stock,M=stock.instanceMatrix.array.slice(),C=stock.instanceColor.array.slice(),count=stock.count,sphere=stock.boundingSphere,
   rows=Array.from({length:13},(_,i)=>i*3+1);
  const wantM=M.slice(),wantC=C.slice(),set=new Set(rows);let write=0;
  for(let i=0;i<count;i++)if(!set.has(i)){wantM.set(M.subarray(i*16,i*16+16),write*16);wantC.set(C.subarray(i*3,i*3+3),write*3);write++;}
  const fx=finishParkLampLenses(q,q.base,q.parts),lens=getLens(q);assert(fx&&lens);
  assert.equal(stock.count,count-13);assert.equal(stock.instanceMatrix.count,count);
  assert.equal(stock.boundingSphere,sphere);assert.equal(stock.boundingBox,null);
  assert.deepEqual(bits(stock.instanceMatrix.array),bits(wantM));assert.deepEqual(bits(stock.instanceColor.array),bits(wantC));
  rows.forEach((row,i)=>{
   assert.deepEqual(bits(lens.instanceMatrix.array.subarray(i*16,i*16+16)),bits(M.subarray(row*16,row*16+16)));
   assert.deepEqual(bits(lens.instanceColor.array.subarray(i*3,i*3+3)),bits(C.subarray(row*3,row*3+3)));
  });
  assert.equal(lens.geometry,m.unit);assert.notEqual(lens.material,m.shape);
  assert.equal(lens.count,13);assert.equal(lens.instanceMatrix.array.byteLength+lens.instanceColor.array.byteLength,988);
  assert.equal(lens.castShadow,stock.castShadow);assert.equal(lens.receiveShadow,stock.receiveShadow);
  assert.equal(lens.frustumCulled,stock.frustumCulled);assert.equal(lens.material.map,m.shape.map);
  assert.equal(lens.material.roughness,m.shape.roughness);assert.equal(lens.material.metalness,m.shape.metalness);
  assert.equal(lens.material.emissiveIntensity,0);assert(!lens.userData.surveyOwned);assert(!lens.isLight);
  lens.addEventListener('dispose',()=>events.lens++);effects.push(fx);
 }
 const x=getLens(a),y=getLens(b),z=getLens(c);
 assert.equal(x.material,y.material);assert.notEqual(x.material,z.material);
 x.material.addEventListener('dispose',()=>events.clone++);z.material.addEventListener('dispose',()=>events.peerClone++);
 for(const v of [.50,.69,1,0]){dark.value=v;effects[0].update();effects[1].update();assert.equal(x.material.emissiveIntensity,v*.84);assert.equal(z.material.emissiveIntensity,0);assert.equal(m.shape.emissive.getHex(),0);}
 effects[0].dispose();effects[0].dispose();x.dispose();assert.equal(events.clone,0);
 dark.value=1;effects[1].update();assert.equal(y.material.emissiveIntensity,.84);
 effects[1].dispose();effects[1].dispose();y.dispose();assert.equal(events.clone,1);
 const re=make(m,dark),reFx=finishParkLampLenses(re,re.base,re.parts),reLens=getLens(re);
 assert.notEqual(reLens.material,x.material);assert.equal(reLens.material.emissiveIntensity,.84);
 let reDisposed=0;reLens.material.addEventListener('dispose',()=>reDisposed++);reFx.dispose();reFx.dispose();reLens.dispose();assert.equal(reDisposed,1);
 effects[2].dispose();z.dispose();assert.deepEqual(events,{geo:0,mat:0,lens:3,clone:1,peerClone:1});
});
test('all missing, ambiguous, altered or uploaded identities fail closed before any migration',()=>{
 const mutations=[
  q=>q.parts.pop(),q=>q.parts.push(q.parts[0]),q=>q.parts[1]=q.parts[0],q=>q.parts[0][6]='#ffffff',
  q=>q.parts[0][2]+=.1,q=>q.parts[0][3]=.5,q=>q.parts[0][1]=4.5,
  q=>q.stock.instanceMatrix.array[1*16+12]+=.125,
  q=>q.stock.instanceColor.array[1*3]+=.03,
  q=>{q.stock.instanceMatrix.array.set(q.stock.instanceMatrix.array.subarray(16,32),0);q.stock.instanceColor.array.set(q.stock.instanceColor.array.subarray(3,6),0);},
  q=>q.stock.instanceMatrix.needsUpdate=true,q=>q.stock.instanceColor.needsUpdate=true,
  q=>q.stock.count--,q=>q.stock.castShadow=false,q=>q.stock.boundingSphere=null,
  q=>q.materials.shape.emissive.setRGB(.000001,0,0),q=>q.dark.value=NaN,
  q=>q.base.add(new T.InstancedMesh(q.materials.unit,q.materials.shape,1))
 ];
 for(const mutate of mutations){
  const q=make(materials(),{value:0});mutate(q);const before=snapshot(q);
  assert.equal(finishParkLampLenses(q,q.base,q.parts),undefined);
  assert.deepEqual(snapshot(q),before);assert.equal(getLens(q),undefined);
 }
});
