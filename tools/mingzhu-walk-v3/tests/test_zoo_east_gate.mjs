// Photo-based east-gate finish is limited to the original visual frame volume.
// Native Three matrices and real scene entry, not a browser or survey claim.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {registerHooks,createRequire} from 'node:module';
import * as Three from '../../../static/vendor/three/0.185.1/three.module.min.js';

const T={...Three,triangulate(flat,holes=[]){
 const points=Array.from({length:flat.length/2},(_,i)=>new Three.Vector2(flat[i*2],flat[i*2+1]));
 const edges=[0,...holes,points.length],rings=edges.slice(1).map((p,i)=>points.slice(edges[i],p));
 return Three.ShapeUtils.triangulateShape(rings[0],rings.slice(1)).flat();
}};
const noop=()=>{};
const docs=[];
const native=process.env.MZ_ZOO_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_ZOO_NATIVE_CANVAS):null;
if(native)for(const name of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc']){
 const font='/usr/share/fonts/opentype/noto/'+name;if(existsSync(font))native.GlobalFonts.registerFromPath(font,'Noto Sans CJK SC');
}
globalThis.document={getElementById(){return {hidden:true,textContent:''};},createElement(tag){
 assert.equal(tag,'canvas');const texts=[],transforms=[],clears=[],fills=[];
 const context={texts,transforms,clears,fills,createLinearGradient:()=>({addColorStop:noop}),createRadialGradient:()=>({addColorStop:noop}),
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),getImageData:(_x,_y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  measureText:t=>({width:String(t).length*9}),fillText(...a){texts.push([this.fillStyle,this.font,...a]);},scale(...a){transforms.push(a);},clearRect(...a){clears.push(a);},fillRect(...a){fills.push(a);}};
 const canvas={width:32,height:32,texts,transforms,clears,fills,getContext:()=>{
  // Native pixels for the original 1024×128 name/sign bitmaps only; the
  // other 3-D geometry fixtures stay lightweight and deterministic.
  if(native&&canvas.width===1024&&canvas.height===128&&!canvas.native)canvas.native=native.createCanvas(canvas.width,canvas.height);
  const n=canvas.native?.getContext('2d');return new Proxy(context,{get(obj,key){
   if(typeof obj[key]==='function')return (...args)=>{const value=obj[key].apply(obj,args);if(typeof n?.[key]==='function')n[key](...args);return value;};
   if(key in obj)return obj[key];return typeof n?.[key]==='function'?n[key].bind(n):noop;
  },set(obj,key,value){obj[key]=value;if(n)n[key]=value;return true;}});
 }};
 docs.push(canvas);return canvas;
}};
globalThis.localStorage={getItem:()=>null,setItem:noop};
globalThis.Image=class{naturalWidth=128;naturalHeight=128;decode(){return new Promise(()=>{});}};
globalThis.Path2D=class{moveTo(){}lineTo(){}arcTo(){}quadTo(){}quadraticCurveTo(){}closePath(){}};
globalThis.matchMedia=()=>({matches:false});
const asset=name=>JSON.parse(readFileSync(new URL('../src/assets/'+name,import.meta.url),'utf8'));
const map=asset('zoo-map.json'),ringRoad=asset('dashu-map.json').features.find(row=>row[1]==='195687409')[5];
const moduleURL=process.env.MZ_ZOO_SCENES?pathToFileURL(resolve(process.env.MZ_ZOO_SCENES)):new URL('../src/landmarks/parks/wildlife-park.js',import.meta.url);
// The build copies the repository's real prebuilt decoder beside models.js.
// In the unbuilt source tree resolve only that actual checked-in file.
if(!process.env.MZ_ZOO_SCENES)registerHooks({resolve(specifier,context,next){
 if(specifier==='./meshopt.js'&&context.parentURL?.endsWith('/src/core/models.js'))
   return next(new URL('../prebuilt/meshopt.js',import.meta.url).href,context);
 return next(specifier,context);
}});
const {wildlifePark}=await import(moduleURL);
let seed=912314,rng=0;Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
const h=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const binary=a=>a?createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex'):null;
// Non-flat deterministic datum checks that bisecting the beam does not move
// its world-space height. Geometry comparisons use the identical host datum.
const ground=(x,z)=>.009*(x+5053)-.017*(z+5915);
const shape=new T.MeshStandardMaterial(),paint=new T.MeshStandardMaterial(),solids=[],mappings=[],plants=[],stage=new T.Scene();
const materials={unit:new T.BoxGeometry(),round:new T.CylinderGeometry(),ball:new T.SphereGeometry(),panel:new T.PlaneGeometry(),shape,paint,
 plant:new T.MeshStandardMaterial(),grass:new T.MeshStandardMaterial(),treeCover:{add(...a){plants.push(['tree',...a]);},shrub(...a){plants.push(['shrub',...a]);}}};
const account={state:{zooPass:false,zooMarks:0,zooAward:false},wildlife(action){if(action==='start'&&!this.state.zooPass){this.state.zooPass=true;return true;}return false;}};
const events=[],actors=[];const rig=()=>Object.fromEntries(['head','armR','forearmR','armL','forearmL','hip'].map(k=>[k,new T.Group()]));
const ctx={T,materials,seated(...a){actors.push(a);return {group:new T.Group(),rig:rig(),pose:noop};}};
const world=wildlifePark(ctx,stage,map,ground,{mapFill:(...a)=>mappings.push(a),solid:(...a)=>solids.push(a),dispatch:()=>account,
 toast:(...a)=>events.push(a),audio:()=>({playDoorChime:noop,playGateScan:noop,playCheckpoint:noop}),ringRoad,
 load:()=>new Promise(()=>{}),glow:new T.Texture(),makePlate:()=>new T.Texture()});
const root=stage.getObjectByName('合肥野生动物园'),east=root.getObjectByName('合肥野生动物园东门'),south=root.getObjectByName('合肥野生动物园南门');
assert.ok(root&&east&&south);
const eastEntry=east.getObjectByName('东门 · 检票与入园'),southEntry=south.getObjectByName('南门 · 检票与入园');
assert.ok(eastEntry&&southEntry);
const {gate,toward}=map.gates.east,yaw=Math.atan2(toward[0]-gate[0],toward[1]-gate[1]),c=Math.cos(yaw),s=Math.sin(yaw);
const at=(u,v)=>[gate[0]+c*u+s*v,gate[1]-s*u+c*v];
const local=p=>[(p.x-gate[0])*c-(p.z-gate[1])*s,p.y,(p.x-gate[0])*s+(p.z-gate[1])*c];
// Original boxes, expressed in actual world height and gate-local u/v axes.
const box=(u,v,w,depth,low,high)=>{const y=ground(...at(u,v));return [u-w/2,u+w/2,y+low,y+high,v-depth/2,v+depth/2];};
const envelope=[box(-5.2,0,1.12,1.13,.015,3.665),box(5.2,0,1.12,1.13,.015,3.665),
 box(-5.2,0,1.36,1.27,3.62,3.86),box(5.2,0,1.36,1.27,3.62,3.86),box(0,0,11.6,1.12,3.44,4.16),box(0,.04,11.96,2.21,4.175,4.365)];
const inside=(p,b,eps=.003)=>p.every((v,i)=>v>=b[i*2]-eps&&v<=b[i*2+1]+eps);
const mat=new T.Matrix4(),col=new T.Color(),pos=new T.Vector3();
const frameParts=[],unmodified=[];
for(const mesh of east.children.filter(x=>x.isInstancedMesh))for(let i=0;i<mesh.count;i++){
 mesh.getMatrixAt(i,mat);mesh.getColorAt(i,col);pos.setFromMatrixPosition(mat);const mid=local(pos);
 const row=[...mat.elements,col.getHex()];
 if(envelope.some(b=>inside(mid,b))){
   assert.equal(mesh.geometry,materials.unit,'all modified components reuse the existing static unit geometry');
   const corners=[];for(const a of [-.5,.5])for(const b of [-.5,.5])for(const d of [-.5,.5])corners.push(local(new T.Vector3(a,b,d).applyMatrix4(mat)));
   const owner=envelope.findIndex(b=>corners.every(v=>inside(v,b)));
   assert.ok(owner>=0,JSON.stringify({mid,corners}));
   frameParts.push({owner,row,min:corners.reduce((m,p)=>m.map((v,j)=>Math.min(v,p[j])),[Infinity,Infinity,Infinity]),max:corners.reduce((m,p)=>m.map((v,j)=>Math.max(v,p[j])),[-Infinity,-Infinity,-Infinity])});
 }else unmodified.push(row);
}
const candidate=process.env.MZ_ZOO_BASELINE!=='1',r2=candidate&&process.env.MZ_ZOO_R1!=='1';
const counts=envelope.map((_,i)=>frameParts.filter(p=>p.owner===i).length);
assert.deepEqual(counts,r2?[0,0,3,3,1,7]:candidate?[11,11,1,1,4,1]:[1,1,1,1,1,1]);
let rockMesh,rockMetrics=null,ink,alphaMetrics=null;
if(r2){
 rockMesh=east.children.find(m=>m.name==='合肥野生动物园 · 东门浅分面岩皮与导视');assert.ok(rockMesh?.isMesh&&!rockMesh.isInstancedMesh);
 assert.equal(rockMesh.material.length,2);const [stone,sign]=rockMesh.material;ink=sign;
 assert.equal(stone.userData.finish,'concrete');assert.ok(south.children.some(m=>m.isInstancedMesh&&m.material===stone),'same original shared stone material, not cloned/new atlas');
 assert.equal(sign.alphaTest,.24);assert.equal(sign.transparent,false);assert.equal(sign.depthWrite,true);assert.equal(sign.depthTest,true);assert.equal(sign.side,T.FrontSide);
 assert.equal(rockMesh.castShadow,false);assert.equal(rockMesh.receiveShadow,true);
 const g=rockMesh.geometry,groups=g.groups;assert.equal(groups.length,2);assert.equal(groups[0].start,0);assert.equal(groups[0].materialIndex,0);assert.equal(groups[1].start,groups[0].count);assert.equal(groups[1].materialIndex,1);assert.equal(groups[1].count,6);
 assert.equal(groups[1].start+groups[1].count,g.attributes.position.count);assert.equal(g.attributes.uv.count,g.attributes.position.count);assert.equal(g.attributes.normal.count,g.attributes.position.count);
 assert.ok(g.attributes.uv.array.every(Number.isFinite)&&g.attributes.normal.array.every(Number.isFinite));
 rockMesh.updateMatrixWorld(true);const point=i=>local(new T.Vector3().fromBufferAttribute(g.attributes.position,i).applyMatrix4(rockMesh.matrixWorld));
 const vertices=new Map([[0,[]],[1,[]],[4,[]]]),fronts=new Map([[0,[]],[1,[]],[4,[]]]),edges=new Map([[0,new Map()],[1,new Map()],[4,new Map()]]);
 const key=p=>p.map(v=>v.toFixed(5)).join(',');
 for(let i=0;i<groups[0].count;i+=3){
   const tri=[point(i),point(i+1),point(i+2)],owner=[0,1,4].find(j=>tri.every(v=>inside(v,envelope[j])));
   assert.ok(owner!==undefined,JSON.stringify(tri));if(owner===4)assert.ok(tri.every(p=>p[2]<=.003),'rock limited to old beam front half');
   vertices.get(owner).push(...tri);const [a,b,c]=tri,n=new T.Vector3(...b).sub(new T.Vector3(...a)).cross(new T.Vector3(...c).sub(new T.Vector3(...a)));assert.ok(n.length()>1e-7,'no degenerate rock triangle');n.normalize();
   const ee=edges.get(owner);for(const [p,q] of [[a,b],[b,c],[c,a]]){const e=[key(p),key(q)].sort().join('|');ee.set(e,(ee.get(e)||0)+1);}
   if(n.z<-.15&&tri.every(p=>p[2]<envelope[owner][4]+.14))fronts.get(owner).push({tri,normal:n.toArray()});
 }
 rockMetrics=[];
 for(const [owner,verts] of vertices){
   const min=verts.reduce((m,p)=>m.map((v,j)=>Math.min(v,p[j])),[Infinity,Infinity,Infinity]),max=verts.reduce((m,p)=>m.map((v,j)=>Math.max(v,p[j])),[-Infinity,-Infinity,-Infinity]);
   frameParts.push({owner,min,max,mesh:true});
   assert.ok([...edges.get(owner).values()].every(v=>v===2),'closed contiguous faceted rock, no holes in owner '+owner);
   const visible=fronts.get(owner),relief=visible.flatMap(p=>p.tri.map(v=>v[2])),normals=new Set(visible.map(p=>p.normal.map(v=>v.toFixed(2)).join(',')));
   assert.ok(visible.length>100&&normals.size>20,'actual outward faces have varied flat normals: '+owner);
   const span=Math.max(...relief)-Math.min(...relief);assert.ok(span>.075&&span<.13,'actual shallow faceted relief inside original prism '+span);
   rockMetrics.push({owner,triangles:verts.length/3,visibleTriangles:visible.length,variedNormals:normals.size,relief:span});
 }
 // The original name face's actual six vertices and map UVs survive, in the
 // same outward orientation. Only the alpha cutout lets the rock show through.
 const signY=ground(...at(0,-.571))+3.82,sy=signY-ground(...gate),oldPlane=materials.panel;
 const signRows=Array.from({length:6},(_,j)=>{const i=groups[1].start+j,a=oldPlane.index.array[j],v=point(i),uv=g.attributes.uv;
  assert.ok(Math.abs(v[0]+9.85*oldPlane.attributes.position.getX(a))<.003&&Math.abs(v[1]-signY-.56*oldPlane.attributes.position.getY(a))<.003&&Math.abs(v[2]+.571)<.003);
  assert.equal(uv.getX(i),oldPlane.attributes.uv.getX(a));assert.equal(uv.getY(i),oldPlane.attributes.uv.getY(a));assert.ok(g.attributes.normal.getZ(i)<-.999);return v;
 });
}else{
 const signs=east.children.filter(m=>m.isMesh&&!m.isInstancedMesh&&Math.abs(m.scale.x-9.85)<.001&&Math.abs(m.scale.y-.56)<.001);assert.equal(signs.length,1);ink=signs[0].material;
}
for(const [i,expected] of envelope.entries()){
 const parts=frameParts.filter(p=>p.owner===i);for(let j=0;j<3;j++){
  assert.ok(Math.abs(Math.min(...parts.map(p=>p.min[j]))-expected[j*2])<.004,`min owner ${i} axis ${j}`);
  assert.ok(Math.abs(Math.max(...parts.map(p=>p.max[j]))-expected[j*2+1])<.004,`max owner ${i} axis ${j}`);
 }
}
if(candidate&&!r2){
 for(let owner=0;owner<2;owner++){
   const list=frameParts.filter(x=>x.owner===owner).sort((a,b)=>a.min[1]-b.min[1]);
   for(let i=1;i<list.length;i++)assert.ok(Math.abs(list[i].min[1]-list[i-1].max[1])<.004,'no collision gap between successive courses');
 }
 const beam=frameParts.filter(x=>x.owner===4),front=beam.filter(x=>x.max[2]<.004).sort((a,b)=>a.min[1]-b.min[1]);
 assert.equal(front.length,3);assert.equal(beam.filter(x=>x.min[2]>-.004).length,1);
 for(let i=1;i<front.length;i++)assert.ok(Math.abs(front[i].min[1]-front[i-1].max[1])<.004);
 assert.ok(Math.abs(front[0].min[1]-envelope[4][2])<.004&&Math.abs(front.at(-1).max[1]-envelope[4][3])<.004);
}
const canvas=ink.map.image;assert.deepEqual([canvas.width,canvas.height],[1024,128]);
if(candidate){
 const glyph=canvas.texts.filter(row=>row[0]==='#d0604e');assert.equal(glyph.map(row=>row[2]).join(''),'合肥野生动物园');
 assert.equal(glyph.length,7);assert.ok(canvas.texts.some(row=>row[2]==='东门')&&canvas.texts.some(row=>row[2]==='游园入口'));
 assert.equal(canvas.transforms.filter(([x,y])=>Math.abs(x-(1024/128)/(9.85/.56))<1e-9&&y===1).length,9);
 if(r2){assert.deepEqual(canvas.clears,[[0,0,1024,128]]);assert.equal(canvas.fills.length,0,'no opaque rectangular nameplate');}
}else assert.ok(canvas.texts.some(row=>row[2]==='合肥野生动物园'));
if(native&&canvas.native){
 const data=canvas.native.getContext('2d').getImageData(0,0,1024,128).data;
 let transparent=0;const red=Array(7).fill(0);for(let i=0;i<data.length;i+=4){
   if(data[i+3]===0)transparent++;const x=(i/4)%1024,j=Math.round((x/1024-.28)/.073);
   if(j>=0&&j<7&&data[i+3]>128&&data[i]>data[i+1]+30&&data[i]>data[i+2]+30)red[j]++;
 }
 alphaMetrics={transparent,total:1024*128,red};
 if(r2)assert.ok(red.every(n=>n>8),'seven distinct red glyph regions in native canvas: '+JSON.stringify(red));
 if(r2)assert.ok(transparent>1024*128*.86,'real transparent lettering background, no opaque plaque');
}
// The original static collision boxes stay the exact route owners; inspect
// the actual map/L pose and both clear middle corridors with a .42 m body.
for(const [key,def] of Object.entries(map.gates)){
 const y=Math.atan2(def.toward[0]-def.gate[0],def.toward[1]-def.gate[1]);
 const point=(u,v)=>[def.gate[0]+Math.cos(y)*u+Math.sin(y)*v,def.gate[1]-Math.sin(y)*u+Math.cos(y)*v];
 const pose=world.views[key==='east'?'zooEast':'zooSouth'].pose;assert.deepEqual(pose,[...point(0,-6.54),y]);
 for(const u of [-5.2,5.2])assert.ok(solids.some(r=>Math.abs(r[0]-point(u,0)[0])<1e-8&&Math.abs(r[1]-point(u,0)[1])<1e-8&&r[2]===.54&&r[3]===.56&&r[4]===3.79&&r[5]===0&&r[6]===y));
 for(let v=-6.54;v<=10.8;v+=.25){const [x,z]=point(0,v);assert.equal(Boolean(world.blocked(x,z,0,false)),false);
  for(const [X,Z,a,b,_,level=0,yaw=0] of solids){if(Math.abs(level)>.65)continue;const dx=x-X,dz=z-Z,C=Math.cos(yaw),S=Math.sin(yaw);
   const u=Math.abs(dx*C-dz*S),w=Math.abs(dx*S+dz*C);
   assert.ok(Math.hypot(Math.max(0,u-a),Math.max(0,w-b))>.42,JSON.stringify({key,v,X,Z,a,b,level}));
  }
 }
}
const [dx,dz,direction]=world.views.zooDesk.pose,visitor={x:dx,z:dz,outside:true,overview:false,driving:false,cycling:false,cameraYaw:direction,t:0};
const before=world.prompt(visitor);assert.equal(before.text,'领取动物观察手记');assert.equal(world.use(before),true);assert.equal(world.prompt(visitor).text,'查看观察手记 0/5');
assert.ok(account.state.zooPass&&events.some(row=>row[0]==='领取动物观察手记'));
assert.equal(world.prompt({...visitor,driving:true}),null);
// Fingerprint actual unaffected scene mesh buffers, transforms, count and
// materials (excluding random UUIDs), and exact world registrations.
function geom(g){return g?[g.type,g.index?binary(g.index.array):null,Object.entries(g.attributes).map(([k,v])=>[k,binary(v.array)])]:null;}
function digestTree(r){const rows=[];r.traverse(m=>{rows.push([m.name,m.type,m.position.toArray(),m.rotation.toArray(),m.scale.toArray(),m.count??null,
 binary(m.instanceMatrix?.array),binary(m.instanceColor?.array),geom(m.geometry),m.material?.type??null,m.material?.color?.getHex?.()??null,
 m.material?.map?.image?.width??null,m.material?.map?.image?.height??null]);});return h(rows);}
const directDraws=east.children.filter(x=>x.isMesh).reduce((n,m)=>n+(Array.isArray(m.material)?m.geometry.groups.length:1),0);
const snapshot={solids:h(solids),solidsCount:solids.length,mappings:h(mappings),plants:h(plants),actors:h(actors),views:h(world.views),
 south:digestTree(south),entry:digestTree(eastEntry),southEntry:digestTree(southEntry),outside:h(root.children.filter(x=>x!==east).map(digestTree)),
 eastUnmodified:h(unmodified),eastBatchCount:east.children.filter(x=>x.isInstancedMesh).length,canvasCount:docs.length,rng,frameParts:frameParts.length,directDraws,rockMetrics,alphaMetrics};
if(process.env.MZ_ZOO_EXPECT_JSON){const prior=JSON.parse(readFileSync(process.env.MZ_ZOO_EXPECT_JSON,'utf8'));for(const key of Object.keys(prior)){
 if(key==='frameParts'){if(!r2)assert.equal(snapshot[key],prior[key]+23);continue;}
 if(key==='eastBatchCount'&&r2){assert.equal(snapshot[key],prior[key]-1);continue;}
 if(['alphaMetrics','rockMetrics'].includes(key))continue;
 assert.equal(snapshot[key],prior[key],key);
}}
if(r2){
 const geometry=rockMesh.geometry,stone=rockMesh.material[0],inkMap=ink.map;
 world.update({x:0,z:0,overview:false},0,false,false,true);assert.equal(root.visible,false);
 world.update({x:0,z:0,overview:true},0,false,false,true);assert.equal(root.visible,true);
 assert.equal(rockMesh.geometry,geometry);assert.equal(rockMesh.material[0],stone);assert.equal(ink.map,inkMap);assert.equal(rockMesh.parent,east);
}
console.log(JSON.stringify(snapshot));
console.error(`PASS ${r2?'east faceted rock and cutout name':candidate?'east layered finish R1':'old frame'}: ${frameParts.length} frame owners, ${solids.length} original contacts, both center corridors, original desk F and static scene fingerprints`);
