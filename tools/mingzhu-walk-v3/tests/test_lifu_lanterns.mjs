// Source-level test of the real existing virtual public facade and stock kit.
// Portable Canvas records drawing commands; optional Native mode reads actual pixels.
// A fixed-view DOM/r187 WebGL pixel/visibility gate is separate from this test.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit,printMarquee} from '../src/landmarks/landmark-kit.js';
import {streetMaterials} from '../src/world/community-street.js';
import {interiorFinish} from '../src/buildings/interior-finishes.js';
import {latticeFront} from '../src/landmarks/heritage-architecture.js';

const url=new URL('../src/landmarks/old-town.js',import.meta.url), code=readFileSync(url,'utf8');
const insertion="  // Match the inner pair using the existing decorative lantern assembly.\n  lantern(k,-1.75,2.62,.68,1.13);\n  lantern(k,1.75,2.62,.68,1.13);\n";
assert.equal(code.split(insertion).length,2);
const inverse=code.replace(insertion,'');
const base=process.env.MZ_LIFU_BASE;
const sourceA=base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/src/landmarks/old-town.js'],{cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'}):inverse;
const sha=x=>createHash('sha256').update(x).digest('hex');
const typed=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
const f32=x=>Buffer.from(new Float32Array(x).buffer);
const shaTyped=x=>sha(typed(x));
function slice(source){
 const start=source.indexOf('function frame('),end=source.indexOf('function parkMuseum(',start);
 assert(start>=0&&end>start);
 return vm.runInNewContext(source.slice(start,end)+'\n({mansion,temple,lantern})',{
  landmarkKit,printMarquee,interiorFinish,latticeFront,PI:Math.PI,cos:Math.cos,sin:Math.sin,
  arch:'#9a4033',tile:'#4f5351',trim:'#b58d50',stone:'#a4a495',brick:'#717470'
 });
}
function portableCanvas(){
 const c={width:1,height:1,ops:[]};
 const g=new Proxy({canvas:c,createLinearGradient:(...a)=>({addColorStop:(...b)=>c.ops.push(['linear',a,b])}),
  createRadialGradient:(...a)=>({addColorStop:(...b)=>c.ops.push(['radial',a,b])}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),measureText:s=>({width:String(s).length*22})},
  {get:(o,k)=>o[k]??((...a)=>c.ops.push([k,...a.map(v=>typeof v==='object'?'[object]':v)])),
   set:(o,k,v)=>(c.ops.push([k,typeof v==='object'?'[object]':v]),o[k]=v,true)});
 c.getContext=()=>g;return c;
}
const nativeName=process.env.MZ_LIFU_NATIVE;
const native=nativeName?createRequire(import.meta.url)(nativeName):null;
if(native)for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc','Noto Sans CJK SC');
function randomFor(seed){let n=0;return {next:()=>{n++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;},count:()=>n};}
async function model(source,ground,seed){
 const oldDoc=globalThis.document,oldImage=globalThis.Image,oldRand=Math.random;
 const T={...Three},r=randomFor(seed),pending=[];
 globalThis.document={createElement:name=>{assert.equal(name,'canvas');return native?native.createCanvas(1,1):portableCanvas();}};
 globalThis.Image=native?class extends native.Image{
  set src(value){const basename=String(value).split('/').pop();assert.match(basename,/^[\w.-]+\.webp$/);super.src=readFileSync(new URL('../src/assets/'+basename,import.meta.url));}
  decode(){const p=super.decode();pending.push(p);return p;}
 }:class {decode(){return new Promise(()=>{});}};
 Math.random=r.next;
 try{
  const {mansion,temple}=slice(source),materials=streetMaterials(T,null),ctx={T,materials};
  const make=fn=>{const root=new T.Group(),solids=[];const own=fn(ctx,root,ground,(...a)=>solids.push(a));root.updateMatrixWorld(true);return {own,solids};};
  // Same invocation order as the production oldTown owner.
  const J=make(temple),L=make(mansion),rng=r.count();
  if(native){await Promise.all(pending);await new Promise(resolve=>setImmediate(resolve));}
  const unique={g:new Map(),m:new Map(),x:new Map()},geometries=[],mats=[],textures=[];
  const texture=x=>{
   if(unique.x.has(x))return unique.x.get(x);
   const i=unique.x.size;unique.x.set(x,i);const image=x.image;
   const imageHash=image?.ops?sha(JSON.stringify(image.ops)):image?.getContext?sha(image.getContext('2d').getImageData(0,0,image.width,image.height).data):null;
   textures.push({size:[image?.width??null,image?.height??null],imageHash,decoded:x.userData.decoded??null,version:x.version,
    wrapS:x.wrapS,wrapT:x.wrapT,min:x.minFilter,mag:x.magFilter,anisotropy:x.anisotropy,space:x.colorSpace,flipY:x.flipY,repeat:x.repeat.toArray(),offset:x.offset.toArray(),rotation:x.rotation});return i;
  };
  const mat=m=>{
   if(unique.m.has(m))return unique.m.get(m);const id=unique.m.size;unique.m.set(m,id);
   const maps={};for(const [k,v] of Object.entries(m))if(v?.isTexture)maps[k]=texture(v);
   mats.push({type:m.type,color:m.color?.getHex(),maps,side:m.side,roughness:m.roughness,metalness:m.metalness,depthWrite:m.depthWrite,depthTest:m.depthTest,transparent:m.transparent,opacity:m.opacity,toneMapped:m.toneMapped,alphaTest:m.alphaTest});return id;
  };
  const geo=g=>{if(unique.g.has(g))return unique.g.get(g);const id=unique.g.size;unique.g.set(g,id);
   geometries.push({index:g.index?shaTyped(g.index.array):null,attributes:Object.fromEntries(Object.entries(g.attributes).map(([k,a])=>[k,[a.count,a.itemSize,shaTyped(a.array)]])),triangles:(g.index?.count??g.attributes.position.count)/3,groups:g.groups});return id;};
  const read=({own,solids})=>{
   const rows=[];own.root.traverse(o=>{if(o.isMesh){const c=o.instanceColor?.array,m=o.instanceMatrix?.array;
    rows.push({name:o.name,parent:o.parent.name,geometry:geo(o.geometry),material:(Array.isArray(o.material)?o.material:[o.material]).map(mat),
     type:o.type,local:o.matrix.toArray(),world:o.matrixWorld.toArray(),cast:o.castShadow,receive:o.receiveShadow,
     count:o.count??1,matrices:m?Array.from(m):null,colors:c?Array.from(c):null});}});
   return {solids:JSON.parse(JSON.stringify(solids)),root:own.root.matrixWorld.toArray(),pose:Array.from(own.pose(.2,.3)),meshes:rows};
  };
  const templeResult=read(J),li=read(L);
  return {li,temple:templeResult,geometries,mats,textures,rng,triangles:li.meshes.reduce((sum,o)=>sum+geometries[o.geometry].triangles*o.count,0)};
 }finally{Math.random=oldRand;if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;}
}
function partRows(row){return Array.from({length:row.count},(_,i)=>({m:row.matrices.slice(i*16,i*16+16),c:row.colors.slice(i*3,i*3+3)}));}
const samePart=(a,b)=>f32(a.m).equals(f32(b.m))&&f32(a.c).equals(f32(b.c));
function compare(A,B){
 for(const key of ['temple','geometries','mats','textures','rng'])assert.deepEqual(B[key],A[key],key);
 assert.deepEqual(B.li.solids,A.li.solids);assert.equal(B.li.solids.length,9);assert.equal(B.temple.solids.length,2);
 assert.deepEqual(B.li.root,A.li.root);assert.deepEqual(Array.from(B.li.pose),Array.from(A.li.pose));
 assert.equal(A.li.meshes.length,17);assert.equal(B.li.meshes.length,17);
 assert.equal(B.triangles-A.triangles,488);
 const delta=[],insertions=[];
 for(let i=0;i<A.li.meshes.length;i++){
  const a=A.li.meshes[i],b=B.li.meshes[i];
  if(a.count===b.count){assert.deepEqual(b,a,`mesh ${i}`);continue;}
  const {count:ac,matrices:am,colors:ax,...ameta}=a,{count:bc,matrices:bm,colors:bx,...bmeta}=b;
  assert.deepEqual(bmeta,ameta);assert.equal(bc>ac,true);assert(f32(bm.slice(0,am.length)).equals(f32(am)));assert(f32(bx.slice(0,ax.length)).equals(f32(ax)));
  const old=partRows(a),added=partRows(b).slice(ac),oldPerSide=[-2.91,2.91].map(x=>old.filter(r=>r.m[12]===Math.fround(x)&&r.m[14]===Math.fround(.68)&&r.m[13]>2&&r.m[13]<3));
  // There are two original red bodies in one batch, or two caps and the original tassel per side in the round batch.
  assert.equal(oldPerSide[0].length,oldPerSide[1].length);assert([1,3].includes(oldPerSide[0].length));
  const expected=oldPerSide.flatMap((parts,s)=>parts.map(r=>({m:r.m.map((v,k)=>k===12?Math.fround(s?1.75:-1.75):v),c:r.c})));
  assert.equal(added.length,expected.length);assert(added.every((r,j)=>samePart(r,expected[j])),`new full stock assembly ${i}`);
  delta.push(bc-ac);insertions.push({mesh:i,rows:added});
 }
 assert.deepEqual(delta.sort((a,b)=>a-b),[2,6]);assert.equal(delta.reduce((a,b)=>a+b,0)*(16+3)*4,608);
 return insertions;
}
test('remove exactly two appended stock lantern invocations to recover the complete prior source',()=>{
 assert.equal(inverse,sourceA);assert.notEqual(code,sourceA);
 assert.equal(code.split('  lantern(k,side*2.91,2.62,.68,1.13);').length,2);
 assert.equal(code.split('lantern(k,-1.75,2.62,.68,1.13)').length,2);
 assert.equal(code.split('lantern(k,1.75,2.62,.68,1.13)').length,2);
});
for(const [label,ground] of [['flat',()=>0],['nonflat',(x,z)=>x*.001-z*.0007]])for(const seed of [18763,41226]){
 test(`${native?'Native':'portable'} actual mansion and unchanged neighboring temple; ${label}/${seed}`,async()=>{
  const A=await model(sourceA,ground,seed),B=await model(code,ground,seed),add=compare(A,B);
  if(native)assert(A.textures.some(x=>x.decoded===true),'actual legacy material atlas decoded');
  // The independent immutable r187 plan is optional external QA, not a repo dependency.
  if(process.env.MZ_LIFU_PLAN){
   const p=JSON.parse(readFileSync(process.env.MZ_LIFU_PLAN,'utf8'));
   for(const group of add){const rows=p.newRows.filter(x=>x.mesh===group.mesh).map(x=>({m:x.matrix,c:x.color}));assert.equal(group.rows.length,rows.length);assert(group.rows.every((r,i)=>samePart(r,rows[i])));}
  }
  console.log('LIFU-STOCK-SOURCE',JSON.stringify({mode:native?'Native source atlas and sign pixels':'portable Canvas drawing commands',label,seed,
   triangles:[A.triangles,B.triangles],drawMeshes:[A.li.meshes.length,B.li.meshes.length],materials:A.mats.length,textures:A.textures.length,geometries:A.geometries.length,solids:A.li.solids.length,random:A.rng,newRows:add.map(x=>[x.mesh,x.rows.length]),allOriginalEqual:true}));
 });
}
