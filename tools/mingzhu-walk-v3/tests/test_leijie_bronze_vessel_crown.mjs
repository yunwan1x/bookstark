import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as VendorT from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {landmarkKit} from '../src/landmarks/landmark-kit.js';

const originalCall='const jar=new T.Mesh(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64),brow);';
const revisedCall='const jar=new T.Mesh(bronzeVesselCrown(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64),profile),brow);';
export function bronzeFactories(source){
  const begin=source.indexOf('function bronzeVesselCrown('),vessel=source.indexOf('function bronzeVessel('),end=source.indexOf('function fountainSpray(',vessel);
  assert(begin>=0&&vessel>begin&&end>vessel);const helper=source.slice(begin,vessel),revised=source.slice(vessel,end);
  assert.equal(revised.split(revisedCall).length,2);const original=revised.replace(revisedCall,originalCall);
  return {helper,revised,original};
}
const digest=a=>a&&createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const words=a=>a&&Array.from(new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4));
const arrays=a=>a&&Array.from(a);
const bytes=g=>Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength);
const vec=a=>a.toArray();
function bounds(g){g.computeBoundingBox();g.computeBoundingSphere();return [...vec(g.boundingBox.min),...vec(g.boundingBox.max),...vec(g.boundingSphere.center),g.boundingSphere.radius];}
function attrs(g){return Object.entries(g.attributes).map(([k,a])=>[k,a.count,a.itemSize,a.normalized,a.version,digest(a.array)]);}
function meshMeta(o){const g=o.geometry,m=o.material;return {uuid:o.uuid,type:o.type,name:o.name,visible:o.visible,castShadow:o.castShadow,receiveShadow:o.receiveShadow,frustumCulled:o.frustumCulled,renderOrder:o.renderOrder,local:vec(o.matrix),world:vec(o.matrixWorld),count:o.count,instanceMatrix:digest(o.instanceMatrix?.array),instanceColor:digest(o.instanceColor?.array),instanceSphere:o.boundingSphere?[...vec(o.boundingSphere.center),o.boundingSphere.radius]:null,material:{uuid:m.uuid,type:m.type,color:vec(m.color),roughness:m.roughness,metalness:m.metalness,side:m.side,transparent:m.transparent,depthWrite:m.depthWrite,alphaTest:m.alphaTest,map:m.map},geometry:{uuid:g.uuid,type:g.type,groups:g.groups,draw:[g.drawRange.start,g.drawRange.count],attrs:attrs(g),index:[g.index.count,digest(g.index.array)],bounds:bounds(g)}};}

// The external actual-r187 check supplies the genuine engine and packed old
// producer; the ordinary regression also runs against the existing vendor API.
export function auditBronzeCrown({T,kit,make,seedRandom,seed,ground,anchor}){
  const run=mode=>{const clock=seedRandom(seed);try{
    const m={unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),ball:new T.SphereGeometry(.5,10,6),shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09})};
    const brow=new T.MeshStandardMaterial({color:'#70634c',roughness:.58,metalness:.32}),root=new T.Group(),solid=[],groundCalls=[];
    const floor=(x,z)=>{groundCalls.push([x,z]);return ground(x,z);};
    const k=kit(T,m,root,floor,(...a)=>solid.push(a));
    make(mode,anchor)({T},root,k,floor,brow);k.finish();root.updateMatrixWorld(true);
    assert.equal(root.children.length,13);assert.equal(root.children.filter(x=>x.isInstancedMesh).length,3);assert.equal(solid.length,1);
    const jar=root.children[0],g=jar.geometry;assert.equal(jar.material,brow);assert.equal(g.type,'LatheGeometry');assert.equal(root.children.slice(1,10).every(o=>o.material===brow),true);assert.equal(root.children.slice(10).every(o=>o.material===m.shape),true);
    const snap=root.children.map(meshMeta),arr={position:words(g.attributes.position.array),normal:words(g.attributes.normal.array),uv:words(g.attributes.uv.array),index:arrays(g.index.array)};
    const logical=bytes(g),rng=clock.count(),future=clock.next(),futureUUID=new T.BoxGeometry().uuid;
    const owned=root.children.filter(o=>!o.isInstancedMesh),released=[];for(const o of owned){o.geometry.addEventListener('dispose',()=>released.push(o.geometry.uuid));o.geometry.dispose();}assert.equal(released.length,10);assert.equal(new Set(released).size,10);let instanceRelease=0;for(const o of root.children.filter(o=>o.isInstancedMesh)){o.addEventListener('dispose',()=>instanceRelease++);o.dispose();}assert.equal(instanceRelease,3);
    let sharedRelease=0;for(const x of [m.unit,m.round,m.ball,m.shape,brow]){x.addEventListener('dispose',()=>sharedRelease++);x.dispose();}assert.equal(sharedRelease,5);
    return {snap,arr,logical,rng,future,futureUUID,solid,groundCalls,released,instanceRelease,sharedRelease};
  }finally{clock.restore()}};
  const a=run('A'),b=run('B');for(const key of ['rng','future','futureUUID','solid','groundCalls','released','instanceRelease','sharedRelease'])assert.deepEqual(b[key],a[key],key);
  assert.deepEqual(b.snap.slice(1),a.snap.slice(1),'all old other meshes/materials/instanced data unchanged');
  const oldJar=a.snap[0],newJar=b.snap[0];assert.deepEqual({...newJar,geometry:{...newJar.geometry,attrs:oldJar.geometry.attrs,index:oldJar.geometry.index}},oldJar,'jar metadata, transform, material, bounds and UUID');
  assert.equal(a.logical,70432);assert.equal(b.logical,78592);assert.equal(a.arr.index.length/3,3072);assert.equal(b.arr.index.length/3,3232);assert.equal(b.arr.position.length/3,1850);
  for(let i=0;i<65;i++)for(const [key,size] of [['position',3],['normal',3],['uv',2]])assert.deepEqual(b.arr[key].slice(i*25*size,(i*25+20)*size),a.arr[key].slice(i*25*size,(i*25+20)*size),`old ${key} ring ${i}`);
  let oldCount=0,at=0;const roles=[];const V=(i,j)=>j===25?1625+i:25*i+j;
  for(let i=0;i<64;i++)for(let j=0;j<25;j++){
    if((i%8===2||i%8===3)&&(j===20||j===23))continue;
    const actual=b.arr.index.slice(at,at+6),u=V(i,j),v=V(i+1,j),w=V(i,j+1),q=V(i+1,j+1);assert.deepEqual(actual,[u,v,w,q,w,v]);
    if(j<19){assert.deepEqual(actual,a.arr.index.slice((i*24+j)*6,(i*24+j)*6+6));oldCount+=2;}
    roles.push(j,j);at+=6;
  }
  assert.equal(oldCount,2432);assert.equal(b.arr.index.length-at,288);
  const f=new Float32Array(new Uint32Array(b.arr.position).buffer),n=new Float32Array(new Uint32Array(b.arr.normal).buffer),uv=new Float32Array(new Uint32Array(b.arr.uv).buffer);
  const POS=i=>[f[3*i],f[3*i+1],f[3*i+2]],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const profile=[[1.12,4.07],[1.10,4.20],[1.38,4.48],[1.10,4.65],[1.03,4.48],[1.025,4.20],[1.12,4.07]];
  for(let i=0;i<65;i++){
    assert.deepEqual(POS(i*25+19),POS(1625+i));const theta=i*(1/64)*Math.PI*2,s=Math.sin(theta),c=Math.cos(theta);
    for(let j=20;j<=25;j++){
      const k=V(i,j),p=profile[j-19],a=profile[j-20],b=profile[j-18],cur=b?[b[1]-p[1],p[0]-b[0]]:[0,0],prev=[p[1]-a[1],a[0]-p[0]],x=cur[0]+prev[0],y=cur[1]+prev[1],l=Math.hypot(x,y);
      assert.deepEqual(POS(k),Array.from(new Float32Array([p[0]*s,p[1],p[0]*c])));
      assert.deepEqual(Array.from(n.slice(3*k,3*k+3)),Array.from(new Float32Array([(x/l)*s,y/l,(x/l)*c])));
      assert.deepEqual(Array.from(uv.slice(2*k,2*k+2)),Array.from(new Float32Array([i/64,(19+(j-19)*5/6)/24])));
    }
  }
  let cursor=1690,hardAt=at;
  function hard(i,j,expectedNormal,u,v){const k=cursor++;assert.deepEqual(POS(k),POS(V(i,j)));assert.deepEqual(Array.from(n.slice(3*k,3*k+3)),Array.from(new Float32Array(expectedNormal)));assert.deepEqual(Array.from(uv.slice(2*k,2*k+2)),Array.from(new Float32Array([u,v])));return k;}
  function checkHard(expected){assert.deepEqual(b.arr.index.slice(hardAt,hardAt+expected.length),expected);hardAt+=expected.length;}
  for(let k=0;k<8;k++){
    const start=2+8*k;
    for(const [upper,o,j,n] of [[true,21,23,[0,-1,0]],[false,20,24,[0,1,0]]]){
      const r=Array.from({length:3},(_,m)=>[hard(start+m,o,n,m/2,0),hard(start+m,j,n,m/2,1)]);
      for(let m=0;m<2;m++){const [a,b]=r[m],[c,d]=r[m+1];checkHard(upper?[a,d,c,a,b,d]:[a,c,d,a,d,b]);}
    }
    for(const [i,first] of [[start,true],[start+2,false]]){const theta=i*Math.PI*2/64,sign=first?1:-1,n=[Math.cos(theta)*sign,0,-Math.sin(theta)*sign];const a=hard(i,20,n,0,0),b=hard(i,21,n,0,1),c=hard(i,23,n,1,1),d=hard(i,24,n,1,0);checkHard(first?[a,c,b,a,d,c]:[a,b,c,a,c,d]);}
  }
  assert.equal(cursor,1850);assert.equal(hardAt,b.arr.index.length);
  const weld=new Map(),vid=[];for(let i=0;i<f.length/3;i++){const k=POS(i).map(x=>Math.round(x/2e-7)).join(',');if(!weld.has(k))weld.set(k,weld.size);vid.push(weld.get(k));}
  const edges=new Map();for(let i=0;i<b.arr.index.length;i+=3){const tri=b.arr.index.slice(i,i+3),ab=sub(POS(tri[1]),POS(tri[0])),ac=sub(POS(tri[2]),POS(tri[0])),c=cross(ab,ac),len=Math.hypot(...c);assert(len>1e-8);if(i>=at){for(const k of tri)assert(dot(c,[n[k*3],n[k*3+1],n[k*3+2]])/len>.999999);const [a,b,c2]=tri.map(k=>[uv[k*2],uv[k*2+1]]);assert(Math.abs((b[0]-a[0])*(c2[1]-a[1])-(b[1]-a[1])*(c2[0]-a[0]))>0);}
    for(let j=0;j<3;j++){const a=vid[tri[j]],b=vid[tri[(j+1)%3]],key=[Math.min(a,b),Math.max(a,b)].join(':');if(!edges.has(key))edges.set(key,[]);edges.get(key).push([a,b]);}}
  const incidence={};for(const es of edges.values()){incidence[es.length]=(incidence[es.length]||0)+1;if(es.length===2)assert.deepEqual(es[0],es[1].slice().reverse());}assert.deepEqual(incidence,{1:64,2:4720,3:64});
  return {rng:a.rng,oldOtherMeshes:a.snap.length-1,oldStockBatches:3,solidCalls:1,oldLowerRows:1300,oldLowerTriangles:oldCount,oldVertices:1625,newVertices:1850,oldTriangles:3072,newTriangles:3232,oldLogicalBytes:a.logical,newLogicalBytes:b.logical,incidence,ownedDisposals:a.released.length,instancedDisposals:a.instanceRelease,sharedDisposals:a.sharedRelease,newArrayDigests:{position:newJar.geometry.attrs.find(x=>x[0]==='position').at(-1),normal:newJar.geometry.attrs.find(x=>x[0]==='normal').at(-1),uv:newJar.geometry.attrs.find(x=>x[0]==='uv').at(-1),index:newJar.geometry.index[1]}};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
  const source=readFileSync(new URL('../src/landmarks/leijie.js',import.meta.url),'utf8'),{helper,revised,original}=bronzeFactories(source);
  const make=(mode,anchor)=>new Function('bronze',(mode==='A'?original:helper+revised)+'\nreturn bronzeVessel;')(anchor);
  function seedRandom(seed){const old=Math.random;let count=0,state=seed;Math.random=()=>{count++;state=(Math.imul(state,1664525)+1013904223)>>>0;return state/4294967296;};return {count:()=>count,next:()=>Math.random(),restore:()=>{Math.random=old;}};}
  for(const [seed,anchor,ground] of [[146287,[0,0],()=>0],[905317,[8,-8],(x,z)=>.03+.001*x-.002*z]])test(`bronze crown preserves original owner / vendor API / seed ${seed}`,()=>{const result=auditBronzeCrown({T:VendorT,kit:landmarkKit,make,seedRandom,seed,ground,anchor});assert.equal(result.newLogicalBytes-result.oldLogicalBytes,8160);});
}
