import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import * as PORTABLE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';
import {createAdArt,adUV,campaigns} from '../src/rendering/ad-art.js';

// Portable stock constructors by default. The immutable, separately audited
// actual r187 CPU closure can be supplied for real packed-engine source tests.
// No renderer, map, world boot or location trace is involved.
const T=process.env.MZ_IN77_R187_MODULE?(await import(pathToFileURL(process.env.MZ_IN77_R187_MODULE))).T:PORTABLE;
const needCanvas=process.env.MZ_IN77_NATIVE_CANVAS;
const canvasAPI=needCanvas?createRequire(import.meta.url)(needCanvas):null;
const src=readFileSync(new URL('../src/landmarks/swan/swan-lake.js',import.meta.url),'utf8');
const integration=readFileSync(new URL('../src/core/integration.js',import.meta.url),'utf8');
const hash=x=>createHash('sha256').update(x).digest('hex');
const bytes=x=>Buffer.from(x.buffer,x.byteOffset,x.byteLength);
const eq=(a,b)=>assert.deepEqual(bytes(a),bytes(b));
function once(s,a,b=''){assert.equal(s.split(a).length,2,'unique source inverse anchor');return s.replace(a,b);}
function cut(s,a,b){const start=s.indexOf(a),end=s.indexOf(b,start+1);assert(start>=0&&end>start);assert.equal(s.indexOf(a,start+1),-1);return s.slice(start,end);}
const helper=cut(src,'// The four original public display faces','// North frontage, west of the existing guide.');
let old=once(src,helper);
old=once(old,"import {adUV,campaigns} from '../../rendering/ad-art.js';\n");
old=once(old,'function in77West(T,root,materials,glass,ground,mediaArt){','function in77West(T,root,materials,glass,ground){');
old=once(old,'  const foldStart=points.length;\n');
old=once(old,'  const display=in77FoldedMedia(T,mediaArt,points,uv,foldStart);\n  if(display)for(let i=0;i<24;i++)uv[foldStart*2+i]=display.mapped[i];\n');
old=once(old,"  if(display){\n    geo.setAttribute('adCycle',new T.Float32BufferAttribute(display.cycle,4));\n    geo.addGroup(0,18,0);geo.addGroup(18,12,1);geo.addGroup(30,15,0);\n  }\n");
old=once(old,'  const panel=new T.Mesh(geo,display?[glass,display.material]:glass);','  const panel=new T.Mesh(geo,glass);');
old=once(old,'bridgeSpans=()=>null,roadDetails={},mediaArt}){','bridgeSpans=()=>null,roadDetails={}}){');
old=once(old,'  const westWing=in77West(T,root,materials,glass,ground,mediaArt);','  const westWing=in77West(T,root,materials,glass,ground);');
const oldIntegration=once(integration,'roadDetails,mediaArt:__mzMedia?.art,\n','roadDetails,\n');
assert.equal(hash(old),'46c08de6fb8d508364e693c5137f760b58e2ad4b35d304e4d72aa2e47b4836c4');
assert.equal(hash(oldIntegration),'83be34144a97b0897208b9ad1c34f1463d21f5f91bce7b5f4f13471ad9bedda2');
const owner=s=>cut(s,'function in77West(','// Park-side lookout on the existing wooden strip');
const builder=(s,ads=campaigns)=>new Function('landmarkKit','in77Yaw','adUV','campaigns',(s===src?helper:'')+owner(s)+'return in77West;')(landmarkKit,0,adUV,ads);
const A=builder(old),B=builder(src);
const guard=new Function('adUV','campaigns',helper+'return in77FoldedMedia;')(adUV,campaigns);
const localParts={unit:new T.BoxGeometry(1,1,1),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})};
let canvases=0,requests=0,art,glass;
const savedDocument=globalThis.document,savedImage=globalThis.Image;
function canvas(){
 canvases++;
 if(canvasAPI)return canvasAPI.createCanvas(1,1);
 // Portable structural fallback; the Native run uses a real NAPI Canvas.
 const g=new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{}),set:(o,k,v)=>(o[k]=v,true)});
 return {width:1,height:1,getContext:()=>g};
}
try{
 globalThis.document={createElement(k){assert.equal(k,'canvas');return canvas();}};
 globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;set src(v){this.url=v;requests++;}get src(){return this.url;}};
 art=createAdArt(T);
 const factory=cut(src,'function glassTexture(T){','function sealScreen(T){');
 const originalGlass=src.split('\n').filter(x=>x.startsWith('  const glass=new T.MeshStandardMaterial({map:glassTexture(T)'));
 assert.equal(originalGlass.length,1);
 glass=new Function('T',factory+'\n'+originalGlass[0]+'\nreturn glass;')(T);
}finally{
 if(savedDocument===undefined)delete globalThis.document;else globalThis.document=savedDocument;
 if(savedImage===undefined)delete globalThis.Image;else globalThis.Image=savedImage;
}
const versions=()=>[art.texture.version,art.texture.source.version,art.material.version,art.dark.value,art.clock.value,canvases,requests];
const baselineVersions=versions();
assert.equal(art.material.map,art.texture);assert.equal(art.material.customProgramCacheKey(),'city-advertising-v1');
assert.equal(art.material.side,0);assert.equal(glass.side,T.DoubleSide);
assert.deepEqual([art.texture.image.width,art.texture.image.height,canvases,requests],[3072,1760,2,1]);
const initialRng=Math.random;
function run(make,option){
 let state=197,n=0;
 Math.random=()=>{n++;state=state*16807%2147483647;return state/2147483647;};
 try{
  const root=new T.Group(),wing=make(T,root,localParts,glass,()=>0,option);
  assert.equal(root.children.length,1);assert.equal(root.children[0],wing);
  // Neutral object-only comparison. Do not traverse a real map or export placements.
  wing.position.set(0,0,0);wing.updateMatrix();
  const count=n,next=Math.random();
  assert.equal(wing.children.length,2);
  const panel=wing.children.find(x=>x.isMesh&&!x.isInstancedMesh),stock=wing.children.find(x=>x.isInstancedMesh);
  assert(panel&&stock);assert.equal(stock.count,148);
  return {root,wing,panel,stock,count,next};
 }finally{Math.random=initialRng;}
}
function sameStock(a,b){
 assert.equal(a.count,b.count);assert.equal(a.next,b.next);
 for(const [o,n] of [[a.root,b.root],[a.wing,b.wing],[a.stock,b.stock],[a.panel,b.panel]]){
  assert.equal(o.uuid,n.uuid);assert.equal(o.name,n.name);assert.equal(o.visible,n.visible);assert.equal(o.castShadow,n.castShadow);assert.equal(o.receiveShadow,n.receiveShadow);assert.equal(o.frustumCulled,n.frustumCulled);assert.deepEqual(o.matrix.toArray(),n.matrix.toArray());assert.equal(o.matrixAutoUpdate,n.matrixAutoUpdate);
 }
 assert.equal(a.stock.geometry,b.stock.geometry);assert.equal(a.stock.material,b.stock.material);
 assert.equal(a.stock.count,b.stock.count);eq(a.stock.instanceMatrix.array,b.stock.instanceMatrix.array);eq(a.stock.instanceColor.array,b.stock.instanceColor.array);
 assert.equal(a.panel.geometry.uuid,b.panel.geometry.uuid);assert.equal(a.panel.geometry.index,null);assert.equal(b.panel.geometry.index,null);
 const ga=a.panel.geometry,gb=b.panel.geometry;eq(ga.attributes.position.array,gb.attributes.position.array);eq(ga.attributes.normal.array,gb.attributes.normal.array);
 assert.equal(ga.attributes.position.count,45);
 ga.computeBoundingBox();gb.computeBoundingBox();ga.computeBoundingSphere();gb.computeBoundingSphere();
 assert(ga.boundingBox.equals(gb.boundingBox));assert(ga.boundingSphere.center.equals(gb.boundingSphere.center));assert.equal(ga.boundingSphere.radius,gb.boundingSphere.radius);
}
function identicalOld(a,b){
 sameStock(a,b);const ga=a.panel.geometry,gb=b.panel.geometry;
 assert.equal(a.panel.material,glass);assert.equal(b.panel.material,glass);eq(ga.attributes.uv.array,gb.attributes.uv.array);
 assert.deepEqual(Object.keys(ga.attributes),Object.keys(gb.attributes));assert.deepEqual(gb.groups,ga.groups);assert.equal(gb.getAttribute('adCycle'),undefined);
}
test('whole old source and integration exactly recovered; existing producer singular and stock ad-art untouched',()=>{
 assert.equal(src.split('function in77FoldedMedia(').length,2);assert.equal(src.split('const westWing=in77West(T,root,materials,glass,ground,mediaArt);').length,2);
 assert.equal(integration.split('roadDetails,mediaArt:__mzMedia?.art,\n').length,2);
 assert(integration.indexOf('__mzMedia=cityMedia(')<integration.indexOf('__mzSwan=swanLake('));
 assert.equal(campaigns.length,80);assert.deepEqual([campaigns[59].topic,campaigns[59].style,campaigns[59].photo],['garden',1,21]);
});
test('real existing art factory; only the four original main triangles receive the inset and three contiguous groups',()=>{
 const a=run(A),b=run(B,art);sameStock(a,b);
 const ga=a.panel.geometry,gb=b.panel.geometry;
 assert.equal(a.panel.material,glass);assert.deepEqual(b.panel.material,[glass,art.material]);assert.equal(b.panel.material[1].map,art.texture);
 assert.deepEqual(gb.groups,[{start:0,count:18,materialIndex:0},{start:18,count:12,materialIndex:1},{start:30,count:15,materialIndex:0}]);
 const before=ga.attributes.uv.array,after=gb.attributes.uv.array;
 eq(before.subarray(0,36),after.subarray(0,36));eq(before.subarray(60),after.subarray(60));assert.notDeepEqual(bytes(before.subarray(36,60)),bytes(after.subarray(36,60)));
 assert.deepEqual(Object.keys(gb.attributes),[...Object.keys(ga.attributes),'adCycle']);
 const p=gb.attributes.position,n=gb.attributes.normal,c=gb.attributes.adCycle;
 assert.equal(c.count,45);assert.equal(c.itemSize,4);assert.equal(c.array.byteLength,720);
 const [l,bot,r,t]=adUV(59,false),left=l+29.5/3072,right=l+110.5/3072,bottom=t-77.5/1760,top=t-27.5/1760;
 const seams=new Map();
 for(let i=0;i<45;i++){
  assert.deepEqual(Array.from(c.array.subarray(i*4,i*4+4)),i>=18&&i<30?[0,0,1,0]:[0,0,0,0]);
  if(i<18||i>=30)continue;
  assert(n.getZ(i)>0);const uv=[after[i*2],after[i*2+1]];
  assert(uv[0]>=Math.fround(left)&&uv[0]<=Math.fround(right)&&uv[1]>=Math.fround(bottom)&&uv[1]<=Math.fround(top));
  assert(uv[0]>l&&uv[0]<r&&uv[1]>bot&&uv[1]<t);
  const k=JSON.stringify([p.getX(i),p.getY(i),p.getZ(i)]);if(seams.has(k))assert.deepEqual(seams.get(k),uv);else seams.set(k,uv);
 }
 assert.deepEqual(versions(),baselineVersions);
 let artDisposed=0,panelDisposals=0;
 const peer=()=>artDisposed++,own=()=>panelDisposals++;
 art.material.addEventListener('dispose',peer);art.texture.addEventListener('dispose',peer);
 ga.addEventListener('dispose',own);gb.addEventListener('dispose',own);ga.dispose();gb.dispose();
 assert.equal(panelDisposals,2);assert.equal(artDisposed,0);art.material.removeEventListener('dispose',peer);art.texture.removeEventListener('dispose',peer);
 console.log('existing panel 45 vertices / 15 triangles, non-target UV33 exact, 4 target triangles, adCycle720B, original group 1 submission role to 3 theoretical; actual isolated RNG calls',a.count,b.count);
});
test('missing and malformed real-object options retain the full old single-glass path; no partial writes',()=>{
 const a=run(A),invalid=[];
 const badImage=(w=3072,h=1760)=>({width:w,height:h,getContext(){}});
 function other({w=3072,h=1760,side=0,cache='city-advertising-v1',anisotropy=4,flip=true,mip=true,tone=false}={}){
  const texture=new T.CanvasTexture(badImage(w,h));texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=anisotropy;texture.flipY=flip;texture.generateMipmaps=mip;
  const material=new T.MeshBasicMaterial({map:texture,toneMapped:tone,side});
  material.onBeforeCompile=art.material.onBeforeCompile;material.customProgramCacheKey=()=>cache;
  invalid.push([material,texture]);return {material,texture};
 }
 const missingCompile=other(),invalidCompile=other();
 missingCompile.material.onBeforeCompile=undefined;invalidCompile.material.onBeforeCompile=17;
 assert(Object.hasOwn(missingCompile.material,'onBeforeCompile'));assert.equal(missingCompile.material.onBeforeCompile,undefined);
 assert(Object.hasOwn(invalidCompile.material,'onBeforeCompile'));assert.equal(typeof invalidCompile.material.onBeforeCompile,'number');
 const cases=[missingCompile,invalidCompile,undefined,null,{},false,{material:art.material},{texture:art.texture},{material:glass,texture:art.texture},
  {material:art.material,texture:other().texture},
  other({w:3071}),other({h:1759}),other({side:T.DoubleSide}),other({cache:'other'}),other({anisotropy:1}),other({flip:false}),other({mip:false}),other({tone:true}),{get material(){throw Error('bad supplied view');}}];
 for(const option of cases)identicalOld(a,run(B,option));
 const wrong=campaigns.slice();wrong[59]={...wrong[59],style:0};identicalOld(a,run(builder(src,wrong),art));
 for(const [material,texture] of invalid){material.dispose();texture.dispose();}
 assert.deepEqual(versions(),baselineVersions);
 console.log('actual old fallback source cases',cases.length+1);
});
test('malformed geometry before any candidate mutation is rejected; actual native source atlas crop remains textless packed art',()=>{
 const a=run(A),g=a.panel.geometry,points=Array.from({length:45},(_,i)=>[g.attributes.position.getX(i),g.attributes.position.getY(i),g.attributes.position.getZ(i)]),uv=Array.from(g.attributes.uv.array);
 const frozen=JSON.stringify([points,uv]);assert.equal(guard(T,art,points,uv,17),null);assert.equal(guard(T,art,points.slice(0,-1),uv,18),null);
 const wrong=points.map(p=>p.slice());wrong[18][0]=NaN;assert.equal(guard(T,art,wrong,uv,18),null);
 const flipped=points.map(p=>p.slice());[flipped[19],flipped[20]]=[flipped[20],flipped[19]];assert.equal(guard(T,art,flipped,uv,18),null);
 assert.equal(JSON.stringify([points,uv]),frozen);
 assert.deepEqual(versions(),baselineVersions);
 if(canvasAPI){
  const x=(59%8)*384+2+30,y=Math.floor(59/8)*176+2+28;
  const rgba=art.texture.image.getContext('2d',{alpha:false}).getImageData(x,y,82,51).data;
  assert.equal(hash(bytes(rgba)),'63c936852153881e2949ff16098fcedc456f2849d909ec9f0557d98078bddc07');
  console.log('actual native source atlas local textless crop RGBA SHA',hash(bytes(rgba)));
 }else console.log('portable canvas structural test only; no bitmap or browser claim');
});
