import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Production shell and static batch functions, actual repository Three.
// Exterior visual fit only; no claim about architectural dimensions or real-world access.
const read=path=>readFileSync(path,'utf8');
const source=read(new URL('../src/core/game.js.in',import.meta.url));
const Btext=process.env.MZ_TONGLING_GAME?read(process.env.MZ_TONGLING_GAME):source;
function extract(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);}
const body=s=>extract(s,'var kV=-1051.35,AV=-569.8,jV=.59','var aGe=');
const patch=extract(body(source),'\n    // Tongling\'s fixed crescent-shaped gold fascia,','let _=new _r;');
const Atext=process.env.MZ_TONGLING_OLD_ZIP?
  execFileSync('unzip',['-p',process.env.MZ_TONGLING_OLD_ZIP,'game.js'],{encoding:'utf8',maxBuffer:20*1024*1024}):
  source.replace(patch,'');
const hash=v=>createHash('sha256').update(Buffer.from(v.buffer,v.byteOffset,v.byteLength)).digest('hex');
const plain=v=>JSON.parse(JSON.stringify(v));
assert.equal(body(Btext).replace(patch,''),body(Atext),'exact old entire Tongling factory except appended fascia');
const batch=s=>extract(s,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713');
const region=s=>extract(s,'function Rs(','function aae(');
assert.equal(batch(Btext),batch(Atext));assert.equal(region(Btext),region(Atext));
const wire='if(r===`268025953`){iGe(U,q,X,Z,J7,K,Pl);continue}';
assert.ok(Atext.includes(wire)&&Btext.includes(wire));
assert.ok(Atext.includes('tonglingHall:[-1037.4,-549,-2.55]')&&Btext.includes('tonglingHall:[-1037.4,-549,-2.55]'));

function build(text,K){
 const saved=Math.random;let seed=15579,randoms=0;
 Math.random=()=>{randoms++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const U=new T.Group(),W=new Map(),O7=new T.BoxGeometry(1,1,1),M7=new Map(),j7=new T.Object3D();
  const ctx={Math,U,W,O7,M7,j7,K,P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,
   oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T,yn:T.Group,I:T.Mesh,L:T.MeshStandardMaterial,
   _r:T.BufferGeometry,F:T.Float32BufferAttribute,Ci:T.CylinderGeometry,_a:T.SphereGeometry,
   va:T.TorusGeometry,en:T.Matrix4,B:()=>{throw Error('unexpected standard batch')},z:()=>{throw Error('unexpected tiled batch')}};
  const f=vm.runInNewContext([
    extract(text,'var Uz=62.6-127.9,Wz=74,','var Jz=')+';const [S7,C7]=qz(145,-206);',
    region(text),batch(text),body(text),'({iGe,q,kbt,FV,IV})'].join('\n'),ctx);
  const qArgs=[],pave=[],rings=[],tops=[],ramps=[];
  f.iGe(U,(...a)=>{qArgs.push(plain(a));f.q(...a);},(...a)=>pave.push(plain(a)),rings,{set:(...a)=>tops.push(plain(a))},K,(...a)=>ramps.push(plain(a)));
  const batchArgs=[...M7.values()].map(b=>({g:b.g===O7,detail:b.detail,anchor:[b.x,b.z],owner:[b.gx,b.gz],
    items:b.items.map(([m,c])=>[plain(m.elements),c.toArray()])}));
  f.kbt();U.updateMatrixWorld(true);assert.equal(M7.size,0);
  const bowl=U.children[0].children[0],others=[],geometries=new Set(),materials=new Set();
  let triangles=0,bytes=0,draws=0;
  const attrs=mesh=>Object.fromEntries(Object.entries(mesh.geometry.attributes).map(([k,a])=>[k,{size:a.itemSize,count:a.count,sha:hash(a.array)}]));
  const mat=m=>[m.type,m.color?.getHex(),m.vertexColors,m.side,m.roughness,m.metalness,m.depthTest,m.depthWrite,m.transparent];
  U.traverse(o=>{if(!o.isMesh)return;draws++;geometries.add(o.geometry);materials.add(o.material);
    const n=o.count??1;triangles+=(o.geometry.index?.count??o.geometry.attributes.position.count)/3*n;
    if(o!==bowl)others.push({mat:mat(o.material),attr:attrs(o),matrix:plain(o.matrixWorld.elements),index:o.geometry.index?hash(o.geometry.index.array):null,count:n,
      instanceMatrix:o.instanceMatrix?hash(o.instanceMatrix.array):null,instanceColor:o.instanceColor?hash(o.instanceColor.array):null,cast:o.castShadow,receive:o.receiveShadow});
  });
  for(const g of geometries){for(const a of Object.values(g.attributes))bytes+=a.array.byteLength;if(g.index)bytes+=g.index.array.byteLength;}
  const pos=bowl.geometry.attributes.position.array,col=bowl.geometry.attributes.color.array,norm=bowl.geometry.attributes.normal.array;
  return {qArgs,pave,rings:plain(rings),tops,ramps,batchArgs:plain(batchArgs),others,draws,geometries:geometries.size,materials:materials.size,
   triangles,bytes,mat:mat(bowl.material),pos,col,norm,randoms,wallOwner:W.size,FV:f.FV,IV:f.IV};
 }finally{Math.random=saved;}
}

for(const [label,K] of [['flat',()=>0],['sloped',(x,z)=>2.8+.013*(x+1051.35)+.007*(z+569.8)]]){
  const A=build(Atext,K),B=build(Btext,K);
  test('real Three old production functions and identical original collision/owner/geometry '+label,()=>{
    for(const key of ['qArgs','pave','rings','tops','ramps','batchArgs','others','draws','geometries','materials','mat','randoms','wallOwner','FV','IV'])
      assert.deepEqual(B[key],A[key],key);
    assert.equal(A.qArgs.length,34);assert.equal(A.pave.length,1);assert.equal(A.rings.length,3);assert.equal(A.tops.length,3);assert.equal(A.ramps.length,2);
    assert.equal(A.draws,11);assert.equal(A.geometries,10);assert.equal(A.materials,10);assert.equal(A.pos.length/3,3840);
    for(const k of ['pos','col','norm'])assert.equal(hash(B[k].subarray(0,A[k].length)),hash(A[k]),'exact old vertex prefix '+k);
  });
  test('crescent confined to original maximum vessel/above door/below frieze '+label,()=>{
    const newP=B.pos.subarray(A.pos.length),newC=B.col.subarray(A.col.length),newN=B.norm.subarray(A.norm.length);
    assert.ok(newP.length>0&&newP.length===newC.length&&newP.length===newN.length&&newP.length%9===0);
    const radius=y=>{const f=[[.04,.817],[1.65,.817],[3.62,.817],[3.98,.842],[4.35,.915],[4.67,.966],[5.04,1],[5.22,1],[6.04,1],[8.66,.987],[9.1,.987]];
      for(let j=1;j<f.length;j++)if(y<=f[j][0])return f[j-1][1]+(f[j][1]-f[j-1][1])*(y-f[j-1][0])/(f[j][0]-f[j-1][0]);return f.at(-1)[1];};
    let minY=Infinity,maxY=-Infinity,maxR=0,forward=0,attached=0,maxX=0;const centreFace=[];
    for(let i=0;i<newP.length;i+=3){
      const [x,y,z]=newP.subarray(i,i+3),r=Math.hypot(x/B.FV,z/B.IV);
      assert.ok([x,y,z,...newC.subarray(i,i+3),...newN.subarray(i,i+3)].every(Number.isFinite));
      assert.ok(r<=1.000001&&z>0&&y>=3.81999&&y<=5.061);
      minY=Math.min(minY,y);maxY=Math.max(maxY,y);maxR=Math.max(maxR,r);maxX=Math.max(maxX,Math.abs(x));
      if(r-radius(y)>.04)forward++;if(r-radius(y)<-.002)attached++;
      if(Math.abs(x)<.00001&&r>=.9849)centreFace.push([y,r]);
    }
    assert.ok(minY>3.585+.2&&maxY<5.22-.14,'clear of existing door and frieze');
    assert.ok(maxX>4&&maxX<5&&forward>80&&attached>30,'recognizable bowed facade, connected skin');
    assert.ok(centreFace.some(([y,r])=>y<3.83&&r>.98)&&centreFace.some(([y,r])=>y>4.94&&r>.996),'gold centre face spans >1.1m vertically with nearly constant front radius');
    assert.ok(Math.max(...centreFace.map(v=>v[1]))-Math.min(...centreFace.map(v=>v[1]))<.016,'near upright centre face, not a shallow smile strip');
    assert.equal(B.triangles-A.triangles,newP.length/9);assert.equal(B.bytes-A.bytes,newP.byteLength+newC.byteLength+newN.byteLength);
    console.log(JSON.stringify({label,newVertices:newP.length/3,newTriangles:newP.length/9,extraBufferBytes:B.bytes-A.bytes,draws:[A.draws,B.draws],triangles:[A.triangles,B.triangles],material:[A.materials,B.materials],oldRings:A.rings.length,ramps:A.ramps.length,q:A.qArgs.length,randoms:[A.randoms,B.randoms],bounds:{minY,maxY,maxR,maxX,forward,attached}}));
  });
}
