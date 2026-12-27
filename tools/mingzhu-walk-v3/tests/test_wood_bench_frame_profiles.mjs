// Original end-frame order and complete owner geometry, using the repository's
// real Three. This component test does not simulate routes or assert GPU memory.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {benchFrame,benchSlats,landmarkKit} from '../src/landmarks/landmark-kit.js';
import {furnishStreet} from '../src/world/community-street.js';

const dir=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const kitFile='src/landmarks/landmark-kit.js',streetFile='src/world/community-street.js',ownerFile='src/world/neighborhoods.js';
const kit=read(kitFile),street=read(streetFile),owner=read(ownerFile);
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const hashAttrs=(...attrs)=>sha(Buffer.concat(attrs.map(bytes)));
function replaceOnce(src,now,old){assert.equal(src.split(now).length,2,'unique inverse anchor');return src.replace(now,old);}
const profile=kit.match(/\/\/ Ordered wood bench end frames\.[\s\S]*?(?=\/\/ Slats only;)/)[0];
const oldParkBefore="    for(const dx of [-.37,.37]) {\n      piece(dx*w,.37,0,.115,.48,.48,'#535852');\n      piece(dx*w,.62,-.22,.08,.82,.076,'#535852');\n    }";
const oldParkAfter="    for(const dx of [-1,1]){piece(dx*w*.46,.72,0,.047,.23,.047,'#565b52');piece(dx*w*.46,.82,0,.06,.045,.4,'#6e7267');}";
const oldStreetFrame="  for(const dz of [-.86,.86]){\n    for(const dx of [-.20,.20])box(seatX+dx,.426,seatZ+dz,.066,.46,.072,iron);\n    box(seatX,.235,seatZ+dz,.58,.066,.12,iron);box(seatX,.825,seatZ+dz,.55,.054,.064,iron);\n    box(seatX+.22,.74,seatZ+dz,.05,.20,.055,iron);\n  }";
const oldKit=replaceOnce(replaceOnce(replaceOnce(kit,profile,''),"    benchFrame(piece,'parkBefore',w);",oldParkBefore),"    benchFrame(piece,'parkAfter',w);",oldParkAfter);
const oldStreet=replaceOnce(replaceOnce(street,"import {benchFrame} from '../landmarks/landmark-kit.js';\n",''),"  benchFrame((u,y,v,w,h,d,paint)=>box(v===0?seatX:seatX+v,y,seatZ+u,d,h,w,paint),\n    'communityAfter',2.12,iron);",oldStreetFrame);
const asData=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const load=(src,file,overrides={})=>import(asData(src.replace(/from '([.][^']+)'/g,(_,rel)=>'from '+JSON.stringify(overrides[rel]??new URL(rel,new URL('../'+file,import.meta.url)).href))));
const {landmarkKit:oldLandmarkKit}=await load(oldKit,kitFile);
const {furnishStreet:oldFurnishStreet}=await load(oldStreet,streetFile,{'../landmarks/landmark-kit.js':asData(oldKit)});
const notLoaded=asData('const stop=()=>{throw Error("unexpected vehicle model load")};export const carPlateMounts={},finishVehicleMaterial=stop,fitBody=stop,releaseBody=stop;');
const {createNeighborhoods}=await load(owner,ownerFile,{'../core/models.js':notLoaded});
const nativePath=process.env.MZ_WOOD_BENCH_CANVAS;
const native=nativePath?createRequire(import.meta.url)(nativePath):null;
if(native)for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc','Noto Sans CJK SC');
globalThis.document={createElement(n){assert.equal(n,'canvas');if(native)return native.createCanvas(1,1);
 const ops=[],ctx=new Proxy({createLinearGradient:(...a)=>(ops.push(['linear',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),createRadialGradient:(...a)=>(ops.push(['radial',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),measureText:s=>({width:25*String(s).length})},{get:(o,k)=>o[k]??((...a)=>ops.push([k,...a])),set:(o,k,v)=>(ops.push([k,v]),o[k]=v,true)});return{ops,getContext:()=>ctx};
}};
globalThis.matchMedia=()=>({matches:false});globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
globalThis.Path2D=native?.Path2D??class{constructor(d){this.d=d;}};

function oldPark(w,emit){for(const dx of [-.37,.37]){emit(dx*w,.37,0,.115,.48,.48,'#535852');emit(dx*w,.62,-.22,.08,.82,.076,'#535852');}}
function oldArms(w,emit){for(const dx of [-1,1]){emit(dx*w*.46,.72,0,.047,.23,.047,'#565b52');emit(dx*w*.46,.82,0,.06,.045,.4,'#6e7267');}}
const iron='#404b48';
function oldCommunity(x,z,emit){for(const dz of [-.86,.86]){
 for(const dx of [-.20,.20])emit(x+dx,.426,z+dz,.066,.46,.072,iron);
 emit(x,.235,z+dz,.58,.066,.12,iron);emit(x,.825,z+dz,.55,.054,.064,iron);emit(x+.22,.74,z+dz,.05,.20,.055,iron);
}}
const collect=fn=>{const a=[];fn((...row)=>a.push(row));return a;};
const flat=()=>0,grade=(x,z)=>x*.002-z*.0013,undulating=(x,z)=>Math.sin(x*.013)*.39+Math.cos(z*.017)*.10;
function withSeed(s,fn){const old=Math.random;let count=0;
 Math.random=()=>{count++;s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296};
 try{const result=fn(),next=Math.random();return{result,count,next};}finally{Math.random=old;}
}
function framesHash(rows){return sha(JSON.stringify(rows));}
test('frame-only inverse exact and other stock interfaces unchanged',()=>{
 const rev=process.env.MZ_WOOD_BENCH_BASE;
 if(rev){const base=f=>execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'});
  assert.equal(oldKit,base(kitFile));assert.equal(oldStreet,base(streetFile));
  for(const f of [ownerFile,'src/world/regional-park.js','src/world/community-sites.js','src/landmarks/civic-models.js','src/roads/street-equipment.js','tests/test_bench_slats.mjs','tests/test_community_bench_slats.mjs','tests/test_street_equipment_benches.mjs'])assert.equal(read(f),base(f),f);
 }
 // The old slat emitter itself must be byte-identical.
 const slats=s=>s.slice(s.indexOf('export function benchSlats('),s.indexOf('// Local endpoints'));
 assert.equal(slats(oldKit),slats(kit));
});
test('original double arithmetic, row order, axis orientation and paints',()=>{
 const rows=[];
 for(const w of [2.2,3.1,1.8,2.28,.83,4.51]){
  const b=collect(e=>oldPark(w,e)),a=collect(e=>benchFrame(e,'parkBefore',w));
  const d=collect(e=>oldArms(w,e)),c=collect(e=>benchFrame(e,'parkAfter',w));
  assert.deepEqual(a,b);assert.deepEqual(c,d);assert.equal(a.length+c.length,8);rows.push(a,c);
 }
 for(const [x,z] of [[-5.57,5.45],[-4.12,6.25],[-7.32,-.13]]){
  const b=collect(e=>oldCommunity(x,z,e));
  const a=collect(e=>benchFrame((u,y,v,w,h,d,p)=>e(v===0?x:x+v,y,z+u,d,h,w,p),'communityAfter',2.12,iron));
  assert.deepEqual(a,b);assert.equal(a.length,10);rows.push(a);
  const bad=a.map(r=>[...r]);[bad[0][3],bad[0][5]]=[bad[0][5],bad[0][3]];assert.notDeepEqual(bad,b);
  const reversed=[...a].reverse();assert.notDeepEqual(reversed,b);
  const wrong=a.map(r=>[...r]);wrong[4][0]-=.01;assert.notDeepEqual(wrong,b);
 }
 console.log({frameArgumentSets:rows.length,rawDigest:framesHash(rows)});
});
test('complete park 16 rows, caster/receiver, shared geo/mat and original colliders',()=>{
 const unit=new T.BoxGeometry(),shape=new T.MeshStandardMaterial({roughness:.71,metalness:.09}),rows=[];
 for(const seed of [43219,895373])for(const [x,z,w,yaw,elevation]of [[0,0,2.2,0,0],[17,-9,3.1,.63,.43],[-80,20,1.8,-1.17,.07],[3,-4,2.28,Math.PI/3,.16]]){
  function make(fn){return withSeed(seed,()=>{const root=new T.Group(),coll=[];
   const k=fn(T,{unit,shape},root,grade,(...v)=>coll.push(v));k.bench(x,z,w,yaw,elevation);k.finish();
   assert.equal(root.children.length,1);const o=root.children[0];assert.equal(o.count,16);assert.equal(o.geometry,unit);assert.equal(o.material,shape);
   assert.ok(o.castShadow&&o.receiveShadow);assert.deepEqual(coll,[yaw?[x,z,w/2,.29,1.08,0,yaw]:[x,z,w/2,.29,1.08]]);
   return {matrix:hashAttrs(o.instanceMatrix),color:hashAttrs(o.instanceColor),uuid:o.uuid,capacity:o.instanceMatrix.count,sphere:[o.boundingSphere.center.toArray(),o.boundingSphere.radius],coll};
  });}
  const a=make(oldLandmarkKit),b=make(landmarkKit);assert.deepEqual(b,a);rows.push(a);
 }
 console.log({parkCases:rows.length,actualRows:rows.length*16,digest:framesHash(rows)});
});
const placeholder=new T.Group(),bike=new T.Group();bike.name='prop_bike';placeholder.add(bike);
function fixture(ground){
 const scene=new T.Scene(),hits=[],calls=[],loadModel=async key=>{assert.equal(key,'street-props');calls.push(key);return placeholder;};
 const world=createNeighborhoods({T,scene,ground,register:(...a)=>hits.push(a),loadModel,
 makePerson:()=>{throw Error('unexpected actor load');},makePlate:()=>{throw Error('unexpected plate load');},glow:new T.Texture(),treeCover:{add(){}},touchesWalker:()=>false,touchesCar:()=>false,blockedByTraffic:()=>false,roaming:{},roadHeight:()=>0});
 return {world,hits,calls,loadModel};
}
const textureHashes=new WeakMap();
function image(t){if(!t?.image?.getContext)return null;const c=t.image;
 if(!textureHashes.has(c)){const b=native?Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data):JSON.stringify(c.ops);textureHashes.set(c,[c.width,c.height,sha(b)]);}
 return [t.uuid,t.source.uuid,t.version,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy,t.colorSpace,t.repeat.toArray(),t.offset.toArray(),textureHashes.get(c)];
}
function snapshot(f){f.group.updateMatrixWorld(true);const rows=[];
 f.group.traverse(o=>{
  const row={uuid:o.uuid,type:o.type,name:o.name,position:o.position.toArray(),rotation:o.rotation.toArray(),scale:o.scale.toArray(),matrixWorld:o.matrixWorld.toArray(),visible:o.visible,cast:o.castShadow,receive:o.receiveShadow,order:o.renderOrder};
  if(o.geometry){const g=o.geometry;row.geo=[g.uuid,g.type,g.index&&sha(bytes(g.index)),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,sha(bytes(a))]),g.drawRange.start,g.drawRange.count];}
  if(o.material){const m=o.material;row.mat=[m.uuid,m.type,m.color.toArray(),m.roughness,m.metalness,m.transparent,m.opacity,m.depthWrite,m.alphaTest,m.side,m.toneMapped,m.blending,m.polygonOffset,m.polygonOffsetFactor,image(m.map)];}
  if(o.isInstancedMesh){row.count=o.count;row.instances=[sha(bytes(o.instanceMatrix)),sha(bytes(o.instanceColor))];}
  rows.push(row);
 });
 return [f.seatX,f.seatZ,f.carX,f.lamp,rows];
}
const phases=[[{vehicle:'red',remaining:17,walk:true},false],[{vehicle:'green',remaining:8,walk:false},true]];
async function produce(draw,s,fx){
 const sampled=[],wrapped={...s,ground(x,z){sampled.push([x,z]);return s.ground(x,z);}};
 const old=Math.random;let count=0,seed=8431;
 Math.random=()=>{count++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{const f=draw(T,wrapped,fx.world.materials,fx.loadModel);await Promise.resolve();await Promise.resolve();
 const next=Math.random(),snapshots=[];for(const [phase,night] of phases){f.lights(phase,night);snapshots.push(snapshot(f));}
 const batch=f.group.children.find(o=>o.isInstancedMesh&&o.geometry===fx.world.materials.unit&&o.material===fx.world.materials.shape);
 assert(batch);
 const rows=collect(e=>oldCommunity(f.seatX,f.seatZ,e)),pose=new T.Object3D(),tone=new T.Color();
 const mats=[],colors=[],y0=s.ground(0,0);
 for(const [x,y,z,w,h,d,c] of rows){pose.position.set(x,s.ground(x,z)-y0+y,z);pose.rotation.set(0,0,0,'YXZ');pose.scale.set(w,h,d);pose.updateMatrix();mats.push(...pose.matrix.elements);colors.push(...tone.set(c).toArray());}
 const a=Buffer.from(new Float32Array(mats).buffer),b=Buffer.from(new Float32Array(colors).buffer),M=bytes(batch.instanceMatrix),C=bytes(batch.instanceColor),hits=[];
 for(let i=0;i<=batch.count-10;i++)if(M.subarray(i*64,(i+10)*64).equals(a)&&C.subarray(i*12,(i+10)*12).equals(b))hits.push(i);
 assert.equal(hits.length,1,'unique contiguous original ten end-frame rows');
 return {snapshots,sampled,calls:count,next,frameRows:10,frameStart:hits[0],frame:sha(Buffer.concat([a,b]))};
 }finally{Math.random=old;}
}
for(const [name,terrain]of [['flat',flat],['graded',grade],['undulating',undulating]])test('all 65 real community owners / '+name+' exact full fixture',async()=>{
 const fx=fixture(terrain);assert.equal(fx.world.sites.length,65);
 for(const [i,s] of fx.world.sites.entries()){
  const [x,z]=s.world(-(s.width/2+3.32),i%2?5.45:6.25);
  assert.equal(fx.hits.filter(a=>a[0]===x&&a[1]===z&&a[2]===.40&&a[3]===1.10&&a[4]===.98&&a[5]===0&&a[6]===s.yaw).length,1);
 }
 const warm=fx.world.sites.find(s=>s.signal);oldFurnishStreet(T,warm,fx.world.materials,fx.loadModel);await Promise.resolve();await Promise.resolve();fx.calls.length=0;
 const digest=createHash('sha256');let objects=0,samples=0,rng=0;
 for(const [i,s] of fx.world.sites.entries()){
  const a=await produce(oldFurnishStreet,s,fx),b=await produce(furnishStreet,s,fx);
  assert.deepEqual(b,a,'original complete owner '+i);digest.update(JSON.stringify(a));objects+=a.snapshots[0][4].length;samples+=a.sampled.length;rng+=a.calls;
 }
 assert.deepEqual(fx.calls,Array(66).fill('street-props'));
 console.log({terrain:name,owners:65,frameRows:650,objects,samples,rng,digest:digest.digest('hex'),nativeCanvas:!!native,assetBoundary:'isolated street-props callback stand-in; no GPU or real navigation'});
});
