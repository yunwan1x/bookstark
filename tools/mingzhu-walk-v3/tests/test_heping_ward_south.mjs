import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {hepingWardSouthFace,hepingWardBands} from '../src/buildings/roof-profile.js';
import {hubFinish} from '../src/landmarks/hub-kit.js';
import {installDistricts} from '../src/world/district-mods.js';
import {outerCity,outerDoor} from '../src/world/outer-city.js';
import {outerFootprints,flightCity} from '../src/world/flight-city.js';

const data=name=>readFileSync(new URL('../infill/'+name,import.meta.url));
const json=name=>JSON.parse(data(name));
const realFetch=globalThis.fetch,oldDoc=globalThis.document,oldImage=globalThis.Image;
const full=data('flight.bin'),serve=buf=>async url=>{
 assert.match(String(url),/hefei-air[.]bin$/);return new Response(buf);
};
globalThis.fetch=serve(full);
// Independent module cache for the full survey. The rendering fixtures below
// replay three of those real records so a unit test never streams the city.
const survey=await (await import('../src/world/flight-city.js?heping-full-survey')).outerFootprints();
const rows=survey.slice(84,87),ring=rows[1][2],face=3;
const [x,z]=ring[face],[X,Z]=ring[0],dx=X-x,dz=Z-z,length=Math.hypot(dx,dz);
const site=0x344c60,inside=[8579,-8644];
function fixtureBinary(){
 const buf=Buffer.alloc(12+rows.reduce((n,[,,p])=>n+4*p.length,0));let at=0;
 buf.write('MZ03',at);at+=4;buf.writeUInt32LE(0,at);at+=4;buf.writeUInt32LE(rows.length,at);at+=4;
 for(const [h,f,closed] of rows){
  buf.writeUInt16LE(h*2,at);at+=2;buf.writeUInt8(f,at++);buf.writeUInt8(closed.length-1,at++);
  for(const [p,q] of closed.slice(0,-1)){
   buf.writeUInt16LE((p+14003)*2,at);at+=2;buf.writeUInt16LE((q+18838)*2,at);at+=2;
  }
 }
 assert.equal(at,buf.length);return buf;
}
const T={...THREE,triangulate:flat=>{
 const p=[];for(let i=0;i<flat.length;i+=2)p.push(new THREE.Vector2(flat[i],flat[i+1]));
 return THREE.ShapeUtils.triangulateShape(p,[]).flat();
}};
const nop=()=>{},ctx=new Proxy({createLinearGradient:()=>({addColorStop:nop})},{
 get:(o,p)=>p in o?o[p]:nop
});
globalThis.document={createElement:name=>{assert.equal(name,'canvas');return {getContext:()=>ctx};}};
globalThis.Image=class{naturalWidth=0;complete=false;addEventListener(){}removeEventListener(){}};
globalThis.fetch=serve(fixtureBinary());
const district=json('blocks.json');district.context=json('street-context.json'); installDistricts(district);
test.after(()=>{globalThis.fetch=realFetch;
 if(oldDoc===undefined) delete globalThis.document;else globalThis.document=oldDoc;
 if(oldImage===undefined) delete globalThis.Image;else globalThis.Image=oldImage;});

test('whole survey selects only the south of footprint #85, never neighbouring / reordered buildings',()=>{
 assert.equal(survey.length,50933);
 for(const closed of [true,false]){
  const matches=[];
  survey.forEach(([h,f,p],i)=>{const side=hepingWardSouthFace(closed?p:p.slice(0,-1),h,f);
   if(side!==-1)matches.push([i,side]);});
  assert.deepEqual(matches,[[85,3]]);
 }
 for(const altered of [ring.slice().reverse(),[...ring.slice(1,4),ring[0],ring[1]],ring.slice(0,3),
    [...ring.slice(0,4),ring[1]],ring.map(([x,z],i)=>[x+(i===2?.5:0),z])])
  assert.equal(hepingWardSouthFace(altered,15,4),-1);
 assert.equal(hepingWardSouthFace(ring,14.5,4),-1);assert.equal(hepingWardSouthFace(ring,15,3),-1);
});
function panels(skirt){const p=[];hepingWardBands(skirt,0,(...a)=>p.push(a));return p;}
test('five complete glazed bands, only one owner per cell, preserving both original skirt depths',()=>{
 const street=panels(-1),air=panels(-4);
 assert.equal(street.length,151);assert.equal(street.filter(p=>p[4]).length,70);
 assert.deepEqual(air.slice(1),street.slice(1));assert.deepEqual(air[0],[0,1,-4,street[0][3],false]);
 for(const [faces,bottom] of [[street,-1],[air,-4]]){
  const edges=(a,b)=>[...new Set(faces.flatMap(f=>[f[a],f[b]]))].sort((a,b)=>a-b);
  const u=edges(0,1),y=edges(2,3);
  assert.equal(u[0],0);assert.equal(u.at(-1),1);assert.equal(y[0],bottom);assert.equal(y.at(-1),15);
  assert.equal((u.length-1)*(y.length-1),319);
  for(let i=1;i<u.length;i++)for(let j=1;j<y.length;j++){
   const m=(u[i]+u[i-1])/2,n=(y[j]+y[j-1])/2;
   assert.equal(faces.filter(([a,b,c,d])=>a<m&&m<b&&c<n&&n<d).length,1);
  }
  assert(Math.abs(faces.reduce((s,[a,b,c,d])=>s+(b-a)*length*(d-c),0)-(15-bottom)*length)<1e-8);
  assert(Math.min(...faces.map(([a,b])=>(b-a)*length))>.12);
 }
});
test('original east-side F row, public road reference and surveyed collision registration stay put',async()=>{
 const outer=json('outer.json'),lots=json('facility-lots.json');
 const d=outerDoor(85,rows[1],outer,district.palette);
 assert.equal(outer.entrance[85][0],2);assert.equal(d[0],2199023255637);
 assert.equal(d[9],'荻港路');assert.equal(d[5],5);
 assert(Math.abs(d[1]-8607.111872)<1e-5&&Math.abs(d[2]+8635.247864)<1e-5);
 assert.equal(lots.find(r=>r[0]===450150215)[5].includes(d[0]),true);
 assert.deepEqual(await outerFootprints(),rows);
});
let street;
async function buildStreet(){
 if(street)return street;
 const world=new T.Group(),registered=[];
 const fill={outer:{roads:[],entrance:[[],[],[]],tags:{}},districts:district,addOuter:(p,h)=>registered.push([p,h])};
 const city=await outerCity(T,world,()=>0,fill);city.update(...inside);
 assert.deepEqual(registered,rows.map(([h,,p])=>[p,h]));
 return street={world,city};
}
function wallQuads(mesh){
 const g=mesh.geometry,p=g.getAttribute('position'),values=[];const normalDistance=(a,b)=>(dz*(a-x)-dx*(b-z))/length;
 for(let i=0;i<p.count;i+=4){
  const v=Array.from({length:4},(_,j)=>[p.getX(i+j),p.getY(i+j),p.getZ(i+j)]);
  if(v.every(([a,,b])=>Math.abs(normalDistance(a,b))<.0012)){
   const u=v.map(([a,,b])=>((a-x)*dx+(b-z)*dz)/(length**2)),y=v.map(a=>a[1]);
   values.push({id:i,bounds:[Math.min(...u),Math.max(...u),Math.min(...y),Math.max(...y)]});
  }
 }
 return values;
}
function samePanels(actual,expected){
 const order=(a,b)=>a[2]-b[2]||a[0]-b[0]||a[1]-b[1];
 const a=actual.map(p=>p.bounds).sort(order),b=expected.map(p=>p.slice(0,4)).sort(order);
 assert.equal(a.length,b.length);a.forEach((p,i)=>p.forEach((n,j)=>assert(Math.abs(n-b[i][j])<.000025)));
}
test('actual street mesh uses one local deep-blue glass; shared windows and other faces keep their materials',async()=>{
 const {world}=await buildStreet(),w=world.getObjectByName('街区 · 和平路院区南窗');
 const concrete=world.getObjectByName('街区 · 混凝土'),generic=world.getObjectByName('街区 · 楼面');
 assert(w&&concrete&&generic);assert.equal(wallQuads(generic).length,0);
 const g=w.geometry,c=g.getAttribute('color'),n=g.getAttribute('normal');
 const base=hubFinish(T,'window'),expected=new T.Color(site);
 assert.equal(w.renderOrder,0);assert.equal(g.index.count,420);assert.equal(c.count,280);
 assert.notEqual(w.material,base);assert.equal(w.material.vertexColors,true);assert.equal(base.vertexColors,false);
 assert.strictEqual(w.material.onBeforeCompile,base.onBeforeCompile);
 assert.notEqual(w.material.customProgramCacheKey(),base.customProgramCacheKey());
 for(const f of ['roughness','metalness','depthTest','depthWrite','side','transparent'])assert.equal(w.material[f],base[f]);
 assert(w.material.color.equals(base.color));assert.equal(base.color.getHex(),0xaccee0);
 assert.equal(w.material.map,base.map);
 const shader={fragmentShader:'#include <opaque_fragment>'};w.material.onBeforeCompile(shader);
 assert.match(shader.fragmentShader,/inverseTransformDirection/);
 for(let i=0;i<c.count;i++){
  assert(Math.abs(c.getX(i)-expected.r)<1e-7&&Math.abs(c.getY(i)-expected.g)<1e-7&&Math.abs(c.getZ(i)-expected.b)<1e-7);
  assert(n.getX(i)*dz/length-n.getZ(i)*dx/length>.9998);
 }
 samePanels(wallQuads(w),panels(-1).filter(p=>p[4]));
 samePanels(wallQuads(concrete),panels(-1).filter(p=>!p[4]));
 assert.equal(generic.geometry.getAttribute('bayData').count,generic.geometry.getAttribute('position').count);
 assert(generic.geometry.index.count>=3*6); // at least the three untouched faces
});
test('actual aerial streamer shares the footprint and panel boundaries; original height grid remains solid',async()=>{
 await outerFootprints();
 const scene=new T.Scene(),city={
  zones:[],transport:{rivers:[],rail:[],decks:[]},ground:()=>0,cover:{update:nop,ready:Promise.resolve(),paint:nop},
  transit:{update:nop},streets:()=>({world:new T.Group(),details:new Map(),batches:[],trees:{update:nop},
    pending:[],solids:[],heights:new Map(),extra:[]})
 };
 const view={T,scene,key:{position:{x:1,y:4,z:3}},texture:image=>new T.Texture(image),
  material:p=>new T.MeshStandardMaterial(p),releaseGeometry:g=>g.dispose(),
  geometry:(pos,ids,uv)=>{const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));
   if(uv)g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ids);return g;},
  mesh:(parent,g,m,n)=>{const o=new T.Mesh(g,m);o.name=n;parent.add(o);return o;}
 };
 const air=flightCity(view,{city,lawn:[],trails:{},runway:[]},{locate:()=>[0,2000],length:3500});
 const player={x:inside[0],z:inside[1],altitude:100,seconds:0};air.update(player);
 const m=scene.getObjectByName('合肥 · 楼宇');assert(m);const q=wallQuads(m);
 samePanels(q,panels(-4));assert.equal(air.surface(...inside),15);assert.equal(air.surface(8200,-8100),0);
 const uv=m.geometry.getAttribute('uv');assert.equal(q.filter(p=>uv.getX(p.id)===42/256).length,70);
 assert.equal(q.filter(p=>uv.getX(p.id)===3/256).length,81);
 air.dispose();
});
