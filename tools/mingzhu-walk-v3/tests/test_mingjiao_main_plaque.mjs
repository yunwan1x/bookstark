// Actual source/stock geometry and all neighboring sign canvases; only the historical-reading upper title paint may differ. DOM/WebGL gate separate.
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
const start=code.indexOf('  // Use the original upper temple plaque frame');
const end=code.indexOf("  plaque(k,'古教弩台','淮河路',3.25,1.14,6.44,.49,'#615c52');",start);
assert(start>=0&&end>start);
const original="  plaque(k,'明教寺','古教弩台',1.87,5.11,4.18,.79);\n";
const inverse=code.slice(0,start)+original+code.slice(end);
const base=process.env.MZ_MINGJIAO_BASE;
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
const nativeName=process.env.MZ_MINGJIAO_NATIVE;
const native=nativeName?createRequire(import.meta.url)(nativeName):null;
if(native)for(const family of ['Sans','Serif'])for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/Noto'+family+'CJK-'+weight+'.ttc','Noto '+family+' CJK SC');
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
  const unique={g:new Map(),m:new Map(),x:new Map()},geometries=[],mats=[],textures=[],paint=[];
  const texture=x=>{
   if(unique.x.has(x))return unique.x.get(x);
   const i=unique.x.size;unique.x.set(x,i);const image=x.image;
   const pixels=image?.ops?image.ops:image?.getContext?Buffer.from(image.getContext('2d').getImageData(0,0,image.width,image.height).data):null;
   paint.push(pixels);const imageHash=pixels?sha(image?.ops?JSON.stringify(pixels):pixels):null;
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
  return {li,temple:templeResult,geometries,mats,textures,paint,rng,triangles:templeResult.meshes.reduce((sum,o)=>sum+geometries[o.geometry].triangles*o.count,0)};
 }finally{Math.random=oldRand;if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;if(oldImage===undefined)delete globalThis.Image;else globalThis.Image=oldImage;}
}
const bands=[[150,8,306,136],[307,8,460,136],[461,8,618,136]];
function goldCanvas(pixels){
 assert.equal(pixels.length,768*145*4);let outside=0;const counts=[0,0,0];
 for(let y=0;y<145;y++)for(let x=0;x<768;x++){
  const i=(y*768+x)*4,[r,g,b,a]=pixels.subarray(i,i+4);assert.equal(a,255);
  if((x===0||x===767)&&(y===0||y===144))assert.deepEqual([r,g,b,a],[37,39,35,255]);
  if(r>=150&&g>=115&&r-g>=15&&g-b>=25){const j=bands.findIndex(([X,Y,U,V])=>x>=X&&x<=U&&y>=Y&&y<=V);if(j<0)outside++;else counts[j]++;}
 }
 assert.equal(outside,0);assert(counts.every(n=>n>=1000));return counts;
}
function compare(A,B){
 for(const k of ['li','temple','geometries','mats','rng'])assert.deepEqual(B[k],A[k],k);
 assert.equal(A.temple.meshes.length,7);assert.equal(A.temple.solids.length,2);assert.equal(A.li.solids.length,9);assert.equal(A.triangles,17180);assert.equal(B.triangles,A.triangles);
 const upper=A.mats[A.temple.meshes[0].material[0]].maps.map,lower=A.mats[A.temple.meshes[1].material[0]].maps.map;
 assert.notEqual(upper,lower);assert.deepEqual(A.textures[upper].size,[768,145]);assert.deepEqual(A.textures[lower].size,[768,128]);
 assert.equal(B.textures.length,A.textures.length);const changed=[];
 for(let i=0;i<A.textures.length;i++){
  const {imageHash:aa,...ameta}=A.textures[i],{imageHash:bb,...bmeta}=B.textures[i];assert.deepEqual(bmeta,ameta,`texture metadata ${i}`);
  if(aa!==bb)changed.push(i);
  if(i!==upper)assert.deepEqual(B.paint[i],A.paint[i],`old paint ${i}`);
 }
 assert.deepEqual(changed,[upper]);
 let counts;
 if(native)counts=goldCanvas(B.paint[upper]);
 else {
  const a=A.paint[upper],b=B.paint[upper];assert.deepEqual(a.filter(x=>x[0]==='fillText').map(x=>x[1]),['明教寺','古教弩台','庐阳老城']);
  const glyphs=b.filter(x=>x[0]==='fillText');const span=120*(4.18/.79);
  assert.deepEqual(glyphs.map(x=>x.slice(1)),[['寺',span/2-128,56],['教',span/2,56],['明',span/2+128,56]]);
  assert(b.some(x=>x[0]==='font'&&x[1]==='700 90px "Noto Serif CJK SC","Noto Sans CJK SC",serif'));
  assert(b.some(x=>x[0]==='fillStyle'&&x[1]==='#252723')&&b.some(x=>x[0]==='fillStyle'&&x[1]==='#e2bd72'));
  assert.deepEqual(b.filter(x=>x[0]==='fillRect'),[['fillRect',0,0,span,120]]);
 }
 if(process.env.MZ_MINGJIAO_PLAN){const plan=JSON.parse(readFileSync(process.env.MZ_MINGJIAO_PLAN,'utf8'));
 assert.deepEqual(plan.candidateDesign.cjkLeftToRight,['寺','教','明']);assert.equal(plan.candidateDesign.horizontalOffset,128);assert.equal(plan.candidateDesign.logicalY,56);
 assert.deepEqual(Object.values(plan.canvasGlyphSafe),bands);assert.equal(plan.thresholds.minGoldPerActualCanvasBand,1000);
 if(native)assert.equal(B.textures[upper].imageHash,plan.candidateDesign.nativeProofRGBA,"actual fixed-font Native painter agrees with independent pre-source proof");}
 return {upper,lower,changed,counts,upperBefore:A.textures[upper].imageHash,upperAfter:B.textures[upper].imageHash,lowerOriginal:A.textures[lower].imageHash};
}
test('restoring exactly the one old upper plaque call recovers complete production source',()=>{
 assert.equal(inverse,sourceA);assert.notEqual(code,sourceA);assert.equal(code.split("  plaque(k,'古教弩台','淮河路',3.25,1.14,6.44,.49,'#615c52');").length,2);
 assert.equal(code.split("lantern(k,-1.75,2.62,.68,1.13);").length,2);assert.equal(code.split("lantern(k,1.75,2.62,.68,1.13);").length,2);
});
for(const [label,ground] of [['flat',()=>0],['nonflat',(x,z)=>x*.001-z*.0007]])for(const seed of [18763,41226]){
 test(`${native?'Native':'portable'} actual temple and accepted Li facade unchanged except upper sign paint; ${label}/${seed}`,async()=>{
  const A=await model(sourceA,ground,seed),B=await model(code,ground,seed),result=compare(A,B);if(native)assert(A.textures.some(x=>x.decoded===true));
  console.log('MINGJIAO-UPPER-SOURCE',JSON.stringify({label,seed,mode:native?'actual Native atlas and canvas pixels':'portable actual canvas commands',triangles:[A.triangles,B.triangles],drawMeshes:7,geometry:A.geometries.length,materials:A.mats.length,textures:A.textures.length,solids:A.temple.solids.length,random:A.rng,...result}));
 });
}
