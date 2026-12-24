// Exact existing community bench and full furnishing/owner comparison.
// The optional official source and ZIP lock acceptance to the corresponding
// real packed catalogue. No visual/performance or simultaneous-site claim.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {benchSlats} from '../src/landmarks/landmark-kit.js';
import {communitySites} from '../src/world/community-sites.js';
import {furnishStreet} from '../src/world/community-street.js';
const sha=b=>createHash('sha256').update(b).digest('hex');
const bytes=a=>Buffer.from(a.array.buffer,a.array.byteOffset,a.array.byteLength);
const dir=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_COMMUNITY_BENCH_BASE,pack=process.env.MZ_COMMUNITY_BENCH_A_ZIP;
const city='src/world/community-street.js',kit='src/landmarks/landmark-kit.js',owner='src/world/neighborhoods.js';
const cityURL=new URL('../'+city,import.meta.url),ownerURL=new URL('../'+owner,import.meta.url);
const curr=read(city),kitSrc=read(kit),ownerSrc=read(owner);
const oldSlats="  for(let i=0;i<5;i++)box(seatX-.24+i*.121,.688,seatZ,.10,.063,2.12,wood[i%4]);\n  for(let j=0;j<3;j++)box(seatX-.33-j*.034,.84+j*.14,seatZ,.061,.109,2.12,wood[(j+1)%4],0,0,.14);";
const adapter=curr.match(/  \/\/ This bench runs along local z;[^\n]+\n  \/\/ rotating[^\n]+\n  benchSlats\([\s\S]*?communityBenchSlats,wood,\[wood\[1\],wood\[2\],wood\[3\]\]\);/)[0];
const profile=curr.match(/const communityBenchSlats=\{[\s\S]*?\n\};\n/)[0];
const oldSource=curr.replace(adapter,oldSlats).replace(profile,'').replace('import {benchSlats,binBodyAndLid}','import {binBodyAndLid}');
const back=kitSrc.match(/  for\(let i=0;i<back.count;i\+\+\)\{\n    const v=back.stepZ[^\n]+\n    if\(back.angles\)[^\n]+\n    else box[^\n]+\n  \}/)[0];
const oldKit=kitSrc.replace(back,'  for(let i=0;i<back.count;i++)box(x,back.y+i*back.step,z+back.z,w,back.h,back.d,backs[i%backs.length]);');
const data=src=>'data:text/javascript;base64,'+Buffer.from(src).toString('base64');
const load=(src,url,overrides={})=>import(data(src.replace(/from '([.][^']+)'/g,(_,s)=>'from '+JSON.stringify(overrides[s]??new URL(s,url).href))));
const old=(await load(oldSource,cityURL)).furnishStreet;
const notLoaded=data('const stop=()=>{throw Error("unexpected vehicle model load")};export const carPlateMounts={},finishVehicleMaterial=stop,fitBody=stop,releaseBody=stop;');
const {createNeighborhoods}=await load(ownerSrc,ownerURL,{'../core/models.js':notLoaded});
const native=process.env.MZ_COMMUNITY_BENCH_CANVAS?createRequire(import.meta.url)(process.env.MZ_COMMUNITY_BENCH_CANVAS):null;
if(native)for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc','Noto Sans CJK SC');
globalThis.document={createElement(n){assert.equal(n,'canvas');if(native)return native.createCanvas(1,1);
 const ops=[],ctx=new Proxy({createLinearGradient:(...a)=>(ops.push(['linear',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),createRadialGradient:(...a)=>(ops.push(['radial',...a]),{addColorStop:(...v)=>ops.push(['stop',...v])}),measureText:s=>({width:25*String(s).length})},{get:(o,k)=>o[k]??((...a)=>ops.push([k,...a])),set:(o,k,v)=>(ops.push([k,v]),o[k]=v,true)});return{ops,getContext:()=>ctx};
}};
globalThis.matchMedia=()=>({matches:false});globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
globalThis.Path2D=native?.Path2D??class{constructor(d){this.d=d;}};
const placeholder=new T.Group(),bike=new T.Group();bike.name='prop_bike';placeholder.add(bike);
const flat=()=>0,grade=(x,z)=>x*.002-z*.0013,undulating=(x,z)=>Math.sin(x*.013)*.39+Math.cos(z*.017)*.1;
function fixture(ground){
 const hits=[],calls=[],scene=new T.Scene(),loadModel=async key=>{assert.equal(key,'street-props','no actual vehicle loader in the scoped fixture');calls.push(key);return placeholder;};
 const world=createNeighborhoods({T,scene,ground,register:(...a)=>hits.push(a),loadModel,
   makePerson:()=>{throw Error('unexpected actor load');},makePlate:()=>{throw Error('unexpected plate load');},glow:new T.Texture(),treeCover:{add(){}},
   touchesWalker:()=>false,touchesCar:()=>false,blockedByTraffic:()=>false,roaming:{},roadHeight:()=>0});
 return {world,scene,hits,calls,loadModel};
}
const textureHashes=new WeakMap();
function img(t){if(!t?.image?.getContext)return null;const c=t.image;if(!textureHashes.has(c)){
 const b=native?Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data):JSON.stringify(c.ops);textureHashes.set(c,[c.width,c.height,sha(b)]);
}return [t.uuid,t.source.uuid,t.version,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy,t.colorSpace,t.repeat.toArray(),t.offset.toArray(),textureHashes.get(c)];}
function snap(f){
 f.group.updateMatrixWorld(true);const r=[];
 f.group.traverse(o=>{
  const row={uuid:o.uuid,type:o.type,name:o.name,position:o.position.toArray(),rotation:o.rotation.toArray(),scale:o.scale.toArray(),matrixWorld:o.matrixWorld.toArray(),visible:o.visible,cast:o.castShadow,receive:o.receiveShadow,order:o.renderOrder};
  if(o.geometry){const g=o.geometry;row.geometry=[g.uuid,g.type,g.index&&sha(bytes(g.index)),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,sha(bytes(a))]),g.drawRange.start,g.drawRange.count];}
  if(o.material){const m=o.material;row.material=[m.uuid,m.type,m.color.toArray(),m.roughness,m.metalness,m.transparent,m.opacity,m.depthWrite,m.alphaTest,m.side,m.toneMapped,m.blending,m.polygonOffset,m.polygonOffsetFactor,img(m.map)];}
  if(o.isInstancedMesh){row.count=o.count;row.instances=[sha(bytes(o.instanceMatrix)),sha(bytes(o.instanceColor))];}
  r.push(row);
 });return [f.seatX,f.seatZ,f.carX,f.lamp,r];
}
const phases=[[{vehicle:'red',remaining:17,walk:true},false],[{vehicle:'green',remaining:8,walk:false},true]];
const wood=['#926b4b','#b1835a','#9d7353','#a97d58'];
const oldEmit=new Function('box','seatX','seatZ','wood',oldSlats);
const newEmit=new Function('benchSlats','box','seatX','seatZ','wood',profile+adapter);
const args=(emit,x,z)=>{const out=[];emit((...a)=>out.push(a),x,z,wood);return out;};
const nowArgs=(x,z)=>args((...a)=>newEmit(benchSlats,...a),x,z);
function expectedMatrixColor(a,s){const [x,y,z,w,h,d,paint,yaw=0,pitch=0,roll=0]=a,pose=new T.Object3D(),color=new T.Color(paint);
 pose.position.set(x,s.ground(x,z)-s.ground(0,0)+y,z);pose.scale.set(w,h,d);pose.rotation.set(pitch,yaw,roll,'YXZ');pose.updateMatrix();
 return [Array.from(new Float32Array(pose.matrix.elements)),Array.from(new Float32Array(color.toArray()))];
}
function checkSlats(f,s,m){
 const batch=f.group.children.find(p=>p.isInstancedMesh&&p.geometry===m.unit&&p.material===m.shape);assert.ok(batch);
 const expected=args(oldEmit,f.seatX,f.seatZ).map(a=>expectedMatrixColor(a,s));
 const equals=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
 const hits=[];
 for(let start=0;start<=batch.count-8;start++)if(equals(expected[0][0],batch.instanceMatrix.array.subarray(start*16,(start+1)*16))&&equals(expected[0][1],batch.instanceColor.array.subarray(start*3,(start+1)*3)))hits.push(start);
 assert.equal(hits.length,1,'one existing contiguous eight-slat sequence');
 for(const [i,[matrix,color]]of expected.entries()){
  const n=hits[0]+i;assert.ok(equals(matrix,batch.instanceMatrix.array.subarray(n*16,(n+1)*16)));assert.ok(equals(color,batch.instanceColor.array.subarray(n*3,(n+1)*3)));
 }
}
async function produce(draw,s,fx){
 const sampled=[],wrapped={...s,ground(x,z){sampled.push([x,z]);return s.ground(x,z);}};
 const realRandom=Math.random;let n=0,state=8431;
 Math.random=()=>{n++;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};
 try{
  const f=draw(T,wrapped,fx.world.materials,fx.loadModel);await Promise.resolve();await Promise.resolve();
  const next=Math.random();const snapshots=[];
  for(const [phase,night]of phases){f.lights(phase,night);snapshots.push(snap(f));}
  checkSlats(f,s,fx.world.materials);return{snapshots,sampled,calls:n,next};
 }finally{Math.random=realRandom;}
}
function verifySeatOwners(f){
 assert.equal(f.world.sites.length,65);assert.equal(Object.keys(f.world.spots).length,65);
 for(const [i,s]of f.world.sites.entries()){
  const [x,z]=s.world(-(s.width/2+3.32),i%2?5.45:6.25);
  assert.equal(f.hits.filter(a=>a[0]===x&&a[1]===z&&a[2]===.40&&a[3]===1.10&&a[4]===.98&&a[5]===0&&a[6]===s.yaw).length,1,'original seat owner collider');
 }
}
test('exact authorized existing helper extension and community slat adapter only; other original lifecycle and hosts identical',async()=>{
 if(rev){
  const orig=f=>execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:dir,encoding:'utf8'});
  assert.equal(oldSource,orig(city));assert.equal(oldKit,orig(kit));
  for(const f of [owner,'src/world/community-sites.js','src/landmarks/civic-models.js','src/roads/street-equipment.js'])assert.equal(read(f),orig(f));
 }
 if(pack){
  const s=execFileSync('unzip',['-p',pack,'community-sites.js'],{encoding:'utf8'});assert.deepEqual((await import(data(s))).communitySites,communitySites);
  console.log('actual official packed community sites SHA',sha(s));
 }
 assert.equal(communitySites.length,65);assert.match(ownerSrc,/if\(near<104&&!s.street\)\{s.street=furnishStreet\(T,s,materials,loadModel\);scene.add\(s.street.group\);\}/);
 assert.match(ownerSrc,/if\(s.street\)s.street.group.visible=near<104/);
 assert.match(ownerSrc,/placeActor\(s,s.street.seatX\+\.065,s.street.seatZ,Math.PI\/2,0,true,2,s.time\)/);
});
test('all 520 original raw parameter records and back tilt/depth; three original helper profiles unchanged and wrong depth/roll controls detected',()=>{
 const rows=[];for(const [i,s]of communitySites.entries()){
  const x=-(s[4]/2+3.32),z=i%2?5.45:6.25,a=args(oldEmit,x,z),b=nowArgs(x,z);assert.deepEqual(b,a);assert.equal(a.length,8);rows.push(a);
 }
 assert.equal(sha(JSON.stringify(rows)),'817782db5804fdc894622c543bc6bc6bd60345d3e0a7ba0cd3f2bb480ffb940d');
 const i=oldKit.indexOf('export function benchSlats('),j=oldKit.indexOf('// Local endpoints',i);
 const before=new Function(oldKit.slice(i,j).replace('export function','function')+'return benchSlats;')();
 const get=(src,k)=>new Function('return '+src.match(new RegExp('const '+k+'=(\\{[\\s\\S]*?\\n\\});'))[1])();
 for(const [f,k,w,seat,backs]of [[kitSrc,'parkBenchSlats',2.2,['#af8662','#9b7256'],['#b08865','#9c7151']],[read('src/landmarks/civic-models.js'),'civicBenchSlats',2.45,['#ab8160'],['#ab8160']],[read('src/roads/street-equipment.js'),'streetBenchSlats',1.45,['#937252','#ac8a62'],['#ac8a62']]]){
  const profile=get(f,k);for(const [x,z]of [[0,0],[12.63,-4.1],[-6.7,9.142]]){
   const emit=fn=>{const a=[];fn((...p)=>a.push(p),x,z,w,profile,seat,backs);return a;};assert.deepEqual(emit(benchSlats),emit(before));
  }
 }
 const a=rows[0],badDepth=a.map(t=>[...t]),badAngle=a.map(t=>[...t]);badDepth[6][0]+=.034;badAngle[6][9]=0;
 assert.notDeepEqual(a,badDepth);assert.notDeepEqual(a,badAngle);const s={ground:undulating};
 assert.notDeepEqual(expectedMatrixColor(a[6],s),expectedMatrixColor(badDepth[6],s));assert.notDeepEqual(expectedMatrixColor(a[6],s),expectedMatrixColor(badAngle[6],s));
});
for(const [name,ground]of [['flat',flat],['graded',grade],['undulating',undulating]])test('all 65 real complete furnishings on '+name+'; mesh/UUID/batches/raw colors UV samples lights and bike callback equal',async()=>{
 const fx=fixture(ground);verifySeatOwners(fx);
 // The original signal atlas is shared between sites; preload it on the
 // original path before measuring independent per-site allocation order.
 const warm=fx.world.sites.find(s=>s.signal);assert(warm);old(T,warm,fx.world.materials,fx.loadModel);await Promise.resolve();await Promise.resolve();fx.calls.length=0;
 const d=createHash('sha256');let calls=0,samples=0,objects=0;
 for(const [i,s]of fx.world.sites.entries()){
  const a=await produce(old,s,fx),b=await produce(furnishStreet,s,fx);assert.deepEqual(b,a,'complete site '+i);d.update(JSON.stringify(a));calls+=a.calls;samples+=a.sampled.length;objects+=a.snapshots[0][4].length;
 }
 assert.deepEqual(fx.calls,Array(66).fill('street-props'));
 console.log({name,actualSites:65,slats:520,objects,samples,randomCalls:calls,unchangedFullDigest:d.digest('hex'),native:!!native,realLoaderBoundary:'original async street-props clone with isolated stand-in group'});
});
test('actual unchanged neighborhood update mounts nearest original owner once, hides overview/far and remounts same group; original collision retained',async()=>{
 const fx=fixture(grade),w=fx.world;verifySeatOwners(fx);
 // Controlled observations outside the actor/car activation distance. Find
 // a real stock owner with no route and no other owner or active car near the
 // two distinct positions. No private coordinates are printed.
 const valid=(site,x,z)=>w.sites.every(s=>(s===site||Math.hypot(x-s.x,z-s.z)>108)&&(!s.car||Math.hypot(x-s.car.pose.x,z-s.car.pose.z)>78));
 let chosen;
 for(const s of w.sites.filter(v=>!v.car))for(let i=0;i<16&&!chosen;i++){
  const a=i*Math.PI/8,n=[s.x+90*Math.cos(a),s.z+90*Math.sin(a)],f=[s.x+140*Math.cos(a),s.z+140*Math.sin(a)];
  if(valid(s,...n)&&valid(s,...f))chosen={s,n,f};
 }
 assert.ok(chosen,'actual isolated near/far witness');const {s,n,f}=chosen;
 const step=(p,overview=false)=>w.update(0,p[0],p[1],grade(...p),0,false,overview);
 assert.equal(s.street,undefined);step(n,true);assert.equal(s.street,undefined);
 step(n);assert(s.street);const entry=s.street,o=entry.group;await Promise.resolve();await Promise.resolve();
 assert.equal(o.parent,fx.scene);assert.equal(o.visible,true);checkSlats(entry,s,w.materials);const before=fx.calls.length;
 step(n,true);assert.equal(s.street,entry);assert.equal(o.visible,false);
 step(n);assert.equal(s.street,entry);assert.equal(o.visible,true);
 step(f);assert.equal(s.street,entry);assert.equal(o.visible,false);
 step(n);assert.equal(s.street,entry);assert.equal(o.visible,true);assert.equal(o.parent,fx.scene);assert.equal(fx.calls.length,before);checkSlats(entry,s,w.materials);
 console.log('actual lazy mount -> overview hidden -> reused -> far hidden -> same real owner and unchanged collider');
});
