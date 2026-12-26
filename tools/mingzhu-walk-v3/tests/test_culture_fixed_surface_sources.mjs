// This is the matching-source contract. The independent full r187 production
// owner, actual painting and GPU resource lifecycle are tested separately.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {matchFixedPaint} from '../src/landmarks/landmark-kit.js';
const source=readFileSync(new URL('../src/landmarks/culture-park.js',import.meta.url),'utf8');
const kit=readFileSync(new URL('../src/landmarks/landmark-kit.js',import.meta.url),'utf8');
const start=source.indexOf('function texture(T,kind){'),end=source.indexOf('\nfunction surfaces(',start);
assert(start>=0&&end>start);
const texture=new Function(source.slice(start,end)+';return texture;')();
const native=process.env.MZ_CULTURE_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_CULTURE_NATIVE_CANVAS):null;
const oldMat="  const mat=(kind,extra={})=>new T.MeshStandardMaterial({map:texture(T,kind),roughness:.76,side:T.DoubleSide,...extra});";
const newMat="  const fixedSurfaces=new Map();\n  const mat=(kind,extra={})=>{\n    const map=texture(T,kind);\n    if(kind==='plaza'||kind==='slate')matchFixedPaint(fixedSurfaces,kind,map);\n    return new T.MeshStandardMaterial({map,roughness:.76,side:T.DoubleSide,...extra});\n  };";
function inverse(text,a,b){assert.equal(text.split(a).length,2);return text.replace(a,b)}
const prior=inverse(inverse(source,"import {landmarkKit,printBoard,matchFixedPaint} from './landmark-kit.js';","import {landmarkKit,printBoard} from './landmark-kit.js';"),newMat,oldMat);
const priorKit=inverse(kit,'export function matchFixedPaint(owner,key,map){','function matchFixedPaint(owner,key,map){');
if(process.env.MZ_CULTURE_FIXED_BASE){
 const old=f=>execFileSync('git',['show',process.env.MZ_CULTURE_FIXED_BASE+':tools/mingzhu-walk-v3/src/landmarks/'+f],{cwd:new URL('../',import.meta.url),encoding:'utf8'});
 assert.equal(prior,old('culture-park.js'));assert.equal(priorKit,old('landmark-kit.js'));
}
const declarations=s=>{const i=s.indexOf('  const {T,materials, seated}=ctx,group=');const a=s.indexOf('\n',i)+1,b=s.indexOf('  const pools=',a);assert(i>=0&&a>0&&b>a);return s.slice(a,b)};
const originalFactory=new Function('T','texture',declarations(prior)+' return [paving,...Object.values(mats),mat("lawn")];');
const currentFactory=new Function('T','texture','matchFixedPaint',declarations(source)+' return [paving,...Object.values(mats),mat("lawn")];');
const portable=()=>{let w=0,h=0,data;const canvas={get width(){return w},set width(v){w=v},get height(){return h},set height(v){h=v},getContext(){return ctx}};
 const ctx={createImageData(){return {data:new Uint8ClampedArray(w*h*4)}},putImageData(p){data=p.data.slice()},getContextAttributes(){return{colorSpace:'srgb'}},getImageData(){return{data:data.slice()}},beginPath(){},moveTo(){},lineTo(){},stroke(){},save(){},restore(){},translate(){},fillRect(){},createLinearGradient(){return {addColorStop(){}}}};return canvas};
const rgba=m=>m.image.getContext('2d').getImageData(0,0,256,256).data;
test('actual culture fixed factory paints all eight, shares only exact two same-owner completed sources',()=>{
 const saved=globalThis.document,random=Math.random;let draws=0,seed=72641;
 const run=(factory)=>{seed=72641;draws=0;const paints=[];const original=kind=>{paints.push(kind);return texture(T,kind)};const mats=factory(T,(t,k)=>original(k),matchFixedPaint);return{mats,paints,draws,next:Math.random()}};
 Math.random=()=>{draws++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32};
 globalThis.document={createElement:n=>{assert.equal(n,'canvas');return native?native.createCanvas(1,1):portable()}};
 try{
  const A=run(originalFactory),B=run(currentFactory);const a=A.mats,b=B.mats;
  assert.deepEqual(A.paints,['plaza','slate','plaza','slate','glass','strata','bronze','lawn']);assert.deepEqual(B.paints,A.paints);
  assert.deepEqual([A.draws,A.next],[B.draws,B.next]);
  assert.equal(new Set(a.map(m=>m.map.source)).size,8);assert.equal(new Set(b.map(m=>m.map.source)).size,6);assert.equal(new Set(b.map(m=>m.map)).size,8);assert.equal(new Set(b).size,8);
  for(let i=0;i<8;i++){assert.deepEqual(rgba(a[i].map),rgba(b[i].map));assert.deepEqual([b[i].uuid,b[i].map.uuid,b[i].roughness,b[i].metalness,b[i].side,b[i].map.colorSpace,b[i].map.anisotropy,b[i].map.wrapS,b[i].map.wrapT,b[i].map.version,b[i].map.source.version],[a[i].uuid,a[i].map.uuid,a[i].roughness,a[i].metalness,a[i].side,a[i].map.colorSpace,a[i].map.anisotropy,a[i].map.wrapS,a[i].map.wrapT,a[i].map.version,a[i].map.source.version]);}
  assert.equal(b[0].map.source,b[2].map.source);assert.equal(b[1].map.source,b[3].map.source);assert.notEqual(b[0].map.source,b[1].map.source);assert.notEqual(b[1].metalness,b[3].metalness);
  const second=run(currentFactory).mats;assert(second.every(m=>b.every(n=>m.map.source!==n.map.source&&m.map!==n.map&&m!==n)));
  let fired=0,peer=0;b[0].map.addEventListener('dispose',()=>fired++);b[2].map.addEventListener('dispose',()=>peer++);b[0].map.dispose();assert.deepEqual([fired,peer],[1,0]);assert.equal(b[0].map.source,b[2].map.source);
  const cache=new Map(),one=texture(T,'plaza');matchFixedPaint(cache,'plaza',one);
  for(const [name,change]of [
   ['different kind',()=>texture(T,'slate')],
   ['anisotropy',()=>{const m=texture(T,'plaza');m.anisotropy=2;return m}],
   ['offset',()=>{const m=texture(T,'plaza');m.offset.x=.1;return m}],
   ['version',()=>{const m=texture(T,'plaza');m.needsUpdate=true;return m}],
   ['different colorSpace',()=>{const m=texture(T,'plaza');m.colorSpace='';return m}],
   ['not data-ready',()=>{const m=texture(T,'plaza');m.source.dataReady=false;return m}],
   ['transparent pixel',()=>{const m=texture(T,'plaza'),g=m.image.getContext('2d'),d=g.getImageData(0,0,256,256);d.data[3]=0;g.putImageData(d,0,0);return m}],
   ['one opaque pixel',()=>{const m=texture(T,'plaza'),g=m.image.getContext('2d'),d=g.getImageData(0,0,256,256);d.data[0]^=1;g.putImageData(d,0,0);return m}]
  ]){const m=change(),own=m.source;matchFixedPaint(cache,'plaza',m);assert.equal(m.source,own,name);m.dispose()}
 }finally{globalThis.document=saved;Math.random=random}
});
