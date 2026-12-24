// Compare the actual regional garden generator, not a re-created scene.
// Optional packed/native mode visits all 463 real production configurations;
// the portable mode exercises the same source with nine synthetic fixtures.
// No coordinates, private place names or game performance claims are output.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {pathLamp,pathLampSite} from '../src/landmarks/landmark-kit.js';
import {expandMap} from '../src/world/map-paths.js';
import {installDistricts} from '../src/world/district-mods.js';
import {hubFinish} from '../src/landmarks/hub-kit.js';
import {interiorFinish,interiorContact} from '../src/buildings/interior-finishes.js';

const dir=fileURLToPath(new URL('../',import.meta.url)),url=f=>new URL('../src/'+f,import.meta.url);
const read=f=>readFileSync(url(f),'utf8'),park='world/regional-park.js',kit='landmarks/landmark-kit.js',regional='transit/regional-system.js';
const sha=x=>createHash('sha256').update(x).digest('hex'),json=x=>JSON.stringify(x);
const arrayHash=x=>sha(Buffer.from(x.buffer,x.byteOffset,x.byteLength));
function replace(s,a,b){assert.equal(s.split(a).length,2,'one exact source boundary');return s.replace(a,b);}
const originalLamp="   const lamp=s.id%2?4.65:3.6;\n   k.cyl(u*1.09,lamp*.5,v*1.09,.13,lamp,.13,charcoal);\n   k.box(u*1.09,lamp,v*1.09,.49,.54,.45,'#ffe5ad');\n   k.box(u*1.09,lamp+.34,v*1.09,.72,.13,.72,tint);";
const reusedLamp="   pathLamp(k,u*1.09,v*1.09,s.id%2?'regionalHigh':'regionalLow',tint);";
const base=process.env.MZ_REGIONAL_LAMP_BASE;
const current=read(park);
const reversed=replace(replace(current,reusedLamp,originalLamp),'import {landmarkKit,pathLamp}','import {landmarkKit}');
const sourceA=base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/src/'+park],{cwd:dir,encoding:'utf8'}):reversed;
assert.equal(sourceA,reversed,'whole source outside authorized lamp call unchanged');
const kitB=read(kit);
const reversedKit=replace(replace(replace(replace(kitB,
  /\/\/ The regional park decoration[^\n]*\n\/\/ Retain[^\n]*\nconst regionalPathLamp[^\n]*\n  hood:[^\n]*\n/,''),
  'light:3.81},\n  regionalLow:regionalPathLamp(3.6),regionalHigh:regionalPathLamp(4.65)','light:3.81}'),
  'export function pathLamp(k,x,z,profile,hoodTint){','export function pathLamp(k,x,z,profile){'),
  "  if(p.lensFirst){\n    k.box(x,yy,z,ww,hh,dd,lens);\n    k.box(x,Y,z,W,H,D,hoodTint??hood);\n  }else{\n    k.box(x,Y,p.hoodBack?z-p.hoodBack:z,W,H,D,hood);\n    k.box(x,yy,p.lensBack?z-p.lensBack:z,ww,hh,dd,lens);\n  }",
  "  k.box(x,Y,p.hoodBack?z-p.hoodBack:z,W,H,D,hood);\n  k.box(x,yy,p.lensBack?z-p.lensBack:z,ww,hh,dd,lens);")
 .replace("  if(p.lensFirst)throw new TypeError('Decorative path lamp has no light site');\n",'');
const kitA=base?execFileSync('git',['show',base+':tools/mingzhu-walk-v3/src/'+kit],{cwd:dir,encoding:'utf8'}):reversedKit;
assert.equal(kitA,reversedKit,'whole shared kit outside authorized decorative lamp profiles unchanged');
const data=s=>'data:text/javascript;base64,'+Buffer.from(s).toString('base64');
const mod=(s,f,over={})=>data(s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(over[p]??new URL(p,url(f)).href)));
const kitAURL=mod(kitA,kit),kitBURL=url(kit).href;
const oldKit=await import(kitAURL);
const makeWrapper=ref=>data("export * from "+JSON.stringify(ref)+";import {landmarkKit as create} from "+JSON.stringify(ref)+"; export function landmarkKit(...args){return globalThis.__mzRegionalLampCapture(create(...args));}");
let captured;
globalThis.__mzRegionalLampCapture=k=>{
 if(!captured)return k;
 const result={...k};
 for(const name of ['box','cyl','rod','ball','bench','planter','leaves']){
  result[name]=(...args)=>{captured.push([name,...args]);return k[name](...args);};
 }
 return result;
};
const parkAURL=mod(sourceA,park,{'../landmarks/landmark-kit.js':makeWrapper(kitAURL)});
const parkBURL=mod(current,park,{'../landmarks/landmark-kit.js':makeWrapper(kitBURL)});
const A=await import(parkAURL),B=await import(parkBURL);
const ownerA=await import(mod(read(regional),regional,{'../world/regional-park.js':parkAURL}));
const ownerB=await import(mod(read(regional),regional,{'../world/regional-park.js':parkBURL}));

const canvasName=process.env.MZ_REGIONAL_LAMP_CANVAS;
const native=canvasName?createRequire(import.meta.url)(canvasName):null;
if(native)for(const weight of ['Regular','Bold'])native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/NotoSansCJK-'+weight+'.ttc','Noto Sans CJK SC');
function fakeCanvas(){
 const canvas={width:1,height:1,ops:[]};
 const ctx=new Proxy({canvas,
  createLinearGradient:(...a)=>({addColorStop:(...b)=>canvas.ops.push(['linear',...a,...b])}),
  createRadialGradient:(...a)=>({addColorStop:(...b)=>canvas.ops.push(['radial',...a,...b])}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  measureText:s=>({width:String(s).length*22})},
  {get:(o,k)=>o[k]??((...a)=>canvas.ops.push([k,...a.map(v=>typeof v==='object'?'[object]':v)])),
   set:(o,k,v)=>(canvas.ops.push([k,typeof v==='object'?'[object]':v]),o[k]=v,true)});
 canvas.getContext=()=>ctx;return canvas;
}
globalThis.document={createElement:name=>{assert.equal(name,'canvas');return native?native.createCanvas(1,1):fakeCanvas();}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;decode(){return new Promise(()=>{});}};
globalThis.Path2D=native?.Path2D??class{constructor(d){this.d=d;}};
globalThis.matchMedia=()=>({matches:false});
// All three legacy, shared material caches are warmed equally before UUID
// sampling. The procedural park lamps themselves have no texture allocation.
hubFinish(T,'window');hubFinish(T,'glass');interiorContact(T);interiorFinish(T,'rollingEnamel');

const stock={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),
 ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1),shape:new T.MeshStandardMaterial(),
 plant:new T.MeshStandardMaterial({side:T.DoubleSide}),grass:new T.MeshStandardMaterial({side:T.DoubleSide})};
const terrain=[()=>0,(x,z)=>x*.0012-z*.0017,(x,z)=>.45*Math.sin(x*.014)+.19*Math.cos(z*.018)];
const packed=process.env.MZ_REGIONAL_LAMP_PACKED;
let rows;
if(packed){
 const part=n=>execFileSync('unzip',['-p',packed,n],{maxBuffer:64*1024*1024});
 const raw=part('assets/district.json'),paths=part('assets/district-paths.bin');
 const d=expandMap(JSON.parse(raw),new Uint8Array(paths)).infill;
 rows=d.regional.parks;installDistricts(d.districts);
 assert.equal(rows.length,463);
 assert.equal(rows.filter(p=>p.r>26).length,286);
 console.log('actual packed district SHA='+sha(raw)+' parks='+rows.length);
}else{
 installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
 rows=['city','wetland','garden','theme'].flatMap((kind,i)=>[0,1].map(j=>({id:i*2+j,key:'fixture'+i+'-'+j,
  name:j?'Virtual garden':'',kind,center:[i*53,j*57],r:29+i*4,trees:[[i*53+1,j*57+2]]})));
 rows.push({id:20,key:'small',name:'Small',kind:'kids',center:[-80,51],r:16,trees:[]});
}
const large=rows.filter(r=>r.r>26),tints={city:'#2c7256',wetland:'#27787c',garden:'#894f6c',theme:'#963546'};

function fixture(ground){
 const treeOps=[],samples=[];
 const treeCover={nearPlant(...a){treeOps.push(['check',...a]);return false;},add(...a){treeOps.push(['add',...a]);},shrub(...a){treeOps.push(['shrub',...a]);}};
 const ctx={T,materials:{...stock,treeCover},makePerson(){throw Error('No actor should mount in flight/geometry-only control');}};
 return {ctx,treeOps,samples,ground:(...a)=>{samples.push(a);return ground(...a);}};
}
const geometryCache=new WeakMap(),textureCache=new WeakMap();
function geometry(g){
 if(!geometryCache.has(g))geometryCache.set(g,[g.type,g.index&&arrayHash(g.index.array),
  Object.entries(g.attributes).map(([n,a])=>[n,a.itemSize,a.normalized,arrayHash(a.array)]),g.drawRange.start,g.drawRange.count]);
 return geometryCache.get(g);
}
function texture(m){
 if(!m?.image?.getContext)return null;
 if(!textureCache.has(m)){
  const im=m.image,bytes=native?Buffer.from(im.getContext('2d').getImageData(0,0,im.width,im.height).data):json(im.ops);
  textureCache.set(m,[im.width,im.height,sha(bytes)]);
 }
 return [m.uuid,m.source.uuid,m.version,m.wrapS,m.wrapT,m.magFilter,m.minFilter,m.anisotropy,m.colorSpace,m.repeat.toArray(),textureCache.get(m)];
}
function snapshot(root){
 root.updateMatrixWorld(true);
 const out=[];
 root.traverse(o=>{
  const r=[o.type,o.uuid,o.name,o.position.toArray(),o.rotation.toArray(),o.scale.toArray(),o.matrixWorld.toArray(),o.visible,o.castShadow,o.receiveShadow,o.renderOrder];
  if(o.geometry)r.push(geometry(o.geometry));
  if(o.material){
   const m=o.material;
   r.push([m.uuid,m.type,m.color.toArray(),m.roughness,m.metalness,m.side,m.toneMapped,m.transparent,m.depthWrite,m.opacity,m.alphaTest,texture(m.map)]);
  }
  if(o.isInstancedMesh)r.push([o.count,arrayHash(o.instanceMatrix.array),arrayHash(o.instanceColor.array),
   o.boundingSphere.center.toArray(),o.boundingSphere.radius]);
  out.push(r);
 });
 return out;
}
function randomRun(fn){
 const saved=Math.random;let seed=405217,n=0;
 Math.random=()=>{n++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{const value=fn();return {value,calls:n};}finally{Math.random=saved;}
}
function findLampRows(raw){
 const lamps=[];
 for(let i=0;i+3<raw.length;i++){
  const [a,b,c,d]=raw.slice(i,i+4);
  if(a[0]==='cyl'&&a[4]===.13&&a[6]===.13&&a[7]==='#283e50'&&
     b[0]==='box'&&b[4]===.49&&b[5]===.54&&b[6]===.45&&b[7]==='#ffe5ad'&&
     c[0]==='box'&&d[0]==='bench')lamps.push([a,b,c,d]);
 }
 return lamps;
}
function checkLampRows(raw,s){
 const found=findLampRows(raw),height=s.id%2?4.65:3.6;
 assert.equal(found.length,s.r>26?13:0);
 for(const [a,b,c] of found){
  const x=a[1],z=a[3];
  assert.deepEqual(a,['cyl',x,height*.5,z,.13,height,.13,'#283e50']);
  assert.deepEqual(b,['box',x,height,z,.49,.54,.45,'#ffe5ad']);
  assert.deepEqual(c,['box',x,height+.34,z,.72,.13,.72,tints[s.kind]]);
 }
 return found.length;
}
function build(mod,s,ground){
 const f=fixture(ground),raw=[];
 const run=randomRun(()=>{
  const root=new T.Group(),site=mod.parkSites(f.ctx,[s],f.ground)[0];
  captured=raw;
  let model;try{model=site.build(f.ctx,root,site,f.ground);}finally{captured=null;}
  const before=snapshot(root);
  // No pedestrian instantiation here; drive the genuine ride motors with
  // flight=true in both variants and compare actual world matrices/poses.
  model.update(17.25,{x:site.x,z:site.z,flight:true});
  const after=snapshot(root);
  const route=[model.route.total??model.route.length,...[0,.19,.53,.99].map(t=>model.route.at(model.route.length*t))];
  const trips=Object.keys(model.motors).map(n=>{const t=model.trip(n);const value=t.at(.37);t.end();return[n,t.name,t.exit,value];});
  model.dispose();
  return {before,after,route,trips,site:[site.name,site.door,site.entries,site.range,site.streetRange,site.airRange],raw};
 });
 return {...run,treeOps:f.treeOps,samples:f.samples};
}

test('existing four park lamp profiles and light-site sampling unchanged; decorative lamps cannot add light sites',()=>{
 const points=[[0,0],[7.53,-2.68],[-0,1.52]];
 for(const profile of ['feicui','nanyan','northAccess','luogang'])for(const [x,z]of points){
  const capture=fn=>{const r=[];fn({cyl:(...a)=>r.push(['cyl',...a]),box:(...a)=>r.push(['box',...a])},x,z,profile,'#000000');return r;};
  assert.deepEqual(capture(pathLamp),capture(oldKit.pathLamp));
  assert.deepEqual(pathLampSite(x,z,terrain[1],profile),oldKit.pathLampSite(x,z,terrain[1],profile));
 }
 for(const [profile,height]of [['regionalLow',3.6],['regionalHigh',4.65]])for(const tint of Object.values(tints)){
  const raw=[];pathLamp({cyl:(...a)=>raw.push(['cyl',...a]),box:(...a)=>raw.push(['box',...a])},-0,2.68,profile,tint);
  assert.deepEqual(raw,[['cyl',-0,height*.5,2.68,.13,height,.13,'#283e50'],['box',-0,height,2.68,.49,.54,.45,'#ffe5ad'],['box',-0,height+.34,2.68,.72,.13,.72,tint]]);
  assert.throws(()=>pathLampSite(1,1,()=>assert.fail('Do not sample a nonexistent lamp anchor'),profile),/Decorative/);
 }
});

test('all real/portable gardens: full old/new production construction, lamp/bench raw order, matrices, paint, tree and RNG identity',()=>{
 let lamps=0,parts=0,calls=0,nodes=0,trees=0,samples=0;
 const digest=createHash('sha256');
 for(const s of rows){
  const a=build(A,s,terrain[1]),b=build(B,s,terrain[1]);
  const raw=a.value.raw;
  lamps+=checkLampRows(raw,s);parts+=raw.length;nodes+=a.value.before.length;trees+=a.treeOps.length;samples+=a.samples.length;calls+=a.calls;
  assert.deepEqual(b,a,'complete garden scope changed for one existing configuration');
  digest.update(sha(json(a)));
 }
 assert.equal(lamps,large.length*13);
 if(packed)assert.equal(lamps,3718);
 console.log('full garden groups='+rows.length+' lampCount='+lamps+' lampParts='+lamps*3+' rawPartCalls='+parts+' actualNodes='+nodes+' treeCalls='+trees+' groundCalls='+samples+' constructionRandom='+calls+' nativePixels='+!!native+' SHA='+digest.digest('hex'));
});

test('each real color/height pair on two additional terrains keeps complete authored geometry; no light or collisions added',()=>{
 const seen=new Set();
 for(const s of large){
  const key=s.kind+'/'+(s.id%2);if(seen.has(key))continue;seen.add(key);
  for(const ground of [terrain[0],terrain[2]]){
   const a=build(A,s,ground),b=build(B,s,ground);
   assert.equal(checkLampRows(a.value.raw,s),13);assert.deepEqual(b,a);
  }
 }
 assert.equal(seen.size,8);
});

function structural(root){
 return snapshot(root).map(r=>{
  const x=r.slice();x[1]=null;
  if(x.length>=13){const material=x[12].slice();material[0]=null;
   if(material[11])material[11]=[...material[11].slice(2)];
   x[12]=material;
  }
  return x;
 });
}
function lifecycle(module,s){
 const f=fixture(terrain[1]),world=new T.Group();
 const sys=module.regionalSystem(f.ctx,world,f.ground,{parks:[s],stations:[],water:[],piers:[],islands:[],docks:[]},{rail:[]},()=>true);
 const site=sys.sites[0],d=site.door;
 assert.equal(!!d,!!s.name&&s.r>11);
 const findDoor=()=>d?sys.door(d[0],d[1])?.key:sys.door(site.x,site.z)?.key;
 const beforeDoor=findDoor();
 sys.update(site.x,site.z,4,true);
 const first=site.node;assert.ok(first?.visible);
 const firstSig=structural(first);
 const blocks=[sys.blocked(site.x,site.z,false),sys.blocked(site.x+site.range*2,site.z,true)];assert.deepEqual(blocks,[false,false]);
 let inst=0,mat=0,tex=0;
 first.traverse(m=>{
  if(m.isInstancedMesh)m.addEventListener('dispose',()=>inst++);
  if(m.isMesh&&!m.isInstancedMesh&&m.material?.map?.isCanvasTexture&&m.material.toneMapped===false){
   m.material.addEventListener('dispose',()=>mat++);m.material.map.addEventListener('dispose',()=>tex++);
  }
 });
 sys.update(site.x+site.range+2700,site.z,5,true);
 assert.equal(site.node,first);assert.equal(first.visible,false);assert.equal(inst+mat+tex,0);
 sys.update(site.x+site.range+5000,site.z,6,true);
 assert.equal(site.node,null);assert.equal(first.parent,null);assert.ok(inst>0);assert.equal(mat,tex);
 sys.update(site.x,site.z,4,true);
 assert.ok(site.node?.visible);assert.notEqual(site.node,first);assert.equal(findDoor(),beforeDoor);
 const secondSig=structural(site.node);assert.deepEqual(secondSig,firstSig,'fresh reentry preserves actual component geometry and paint');
 return {blocks,named:!!d,door:beforeDoor,firstCount:firstSig.length,secondCount:secondSig.length,inst,mat,tex,treeCalls:f.treeOps,groundCalls:f.samples};
}
test('real regionalSystem owner mount/hide/evict/reentry and public F-door registration (named and unnamed)',()=>{
 const named=large.find(s=>s.name&&s.kind==='city'),unnamed=large.find(s=>!s.name&&s.kind==='city');
 assert.ok(named&&unnamed);
 for(const s of [named,unnamed]){
  const a=lifecycle(ownerA,s),b=lifecycle(ownerB,s);assert.deepEqual(b,a);
  assert.equal(!!a.door,!!s.name);
 }
});
