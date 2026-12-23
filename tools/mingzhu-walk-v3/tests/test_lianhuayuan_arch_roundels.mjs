import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Genuine city geometry/instancing, not a browser or rendered-color test.
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const original=process.env.MZ_LIANHUAYUAN_ORIGINAL
  ? readFileSync(process.env.MZ_LIANHUAYUAN_ORIGINAL,'utf8')
  : source.replace(/  \/\/ Lianhuayuan #501:[\s\S]*?\n  }\n  (?=for\(let\{ring:e,height:n,id:r\}of KYe\))/, '');
const palette=[0x353e3a,0x65706a];
const ground=(x,z)=>4.04+(x-174)*.013-(z-2027)*.004;
const close=(a,b,t=.00004)=>Math.abs(a-b)<t;
const plain=v=>JSON.parse(JSON.stringify(v));
const world3=()=>new T.Vector3();
function between(text,first,next){
  const a=text.indexOf(first),b=text.indexOf(next,a+first.length);
  assert.ok(a>=0&&b>a);
  return text.slice(a,b);
}
function shellSnapshot(arch){
  return {transform:arch.matrixWorld.toArray(),bounds:arch.geometry.attributes.position.array.slice(),
    geometry:arch.geometry.type,index:arch.geometry.index.array.slice(),color:arch.material.color.getHex(),
    roughness:arch.material.roughness,metalness:arch.material.metalness,side:arch.material.side};
}
function construct(code){
  const shapes=between(code,'var nG=e=>[...e,e[0]]','var aG=([e,t])');
  const batch=between(code,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713');
  const blocks=[],walk=[],obstacles=[],M7=new Map(),W=new Map(),U=new T.Group();
  const base=/\bA7=new Ci\(1,1,1,(\d+)\)/.exec(code);
  assert.ok(base);
  const A7=new T.CylinderGeometry(1,1,1,Number(base[1]));
  const O7=new T.BoxGeometry(),oufengCArch=new T.BufferGeometry();
  const {q,kbt,build,start}=vm.runInNewContext(shapes+'\n'+batch+'\n({q,kbt,build:$Ye,start:{east:XYe,court:ZYe}})',{
    K:ground,R:(...a)=>walk.push(a),I:T.Mesh,Gi:T.Shape,L:T.MeshStandardMaterial,ga:T.ShapeGeometry,
    ri:T.InstancedMesh,Oa:T.MeshLambertMaterial, P:T.Color, j7:new T.Object3D(),A7,O7,oufengCArch,
    W,M7,U,Rs:()=>false,Dbt:null,Wd:null,S7:0,C7:0,
  });
  // Verify the stock spatial/geometry bucket with an existing-geometry control
  // in the same tile. The shipped world is checked separately by native QA.
  q(169,1.2,2058,.06,.28,.06,0xabcdef,0,A7);
  build(U,(...a)=>blocks.push(a),q,ground,obstacles);
  kbt();U.updateMatrixWorld(true);
  const arch=U.getObjectByName('莲花苑幼儿园 · 半圆窗');
  assert.ok(arch);
  const batchRows=[],decorations=[];
  for(const mesh of W.keys()){
    const originals=[];
    for(let i=0;i<mesh.count;i++){
      const matrix=new T.Matrix4(),color=new T.Color();mesh.getMatrixAt(i,matrix);mesh.getColorAt(i,color);
      if(!palette.includes(color.getHex())){originals.push([matrix.toArray(),color.getHex()]);continue;}
      assert.equal(mesh.geometry,A7);
      assert.ok(mesh.material.isMeshLambertMaterial&&!mesh.material.emissive.getHex());
      assert.ok(!mesh.material.map);
      const {position}=A7.attributes;
      const points=Array.from({length:position.count},(_,i)=>world3().fromBufferAttribute(position,i).applyMatrix4(matrix));
      decorations.push({mesh,i,color:color.getHex(),position:world3().setFromMatrixPosition(matrix),points,bounds:new T.Box3().setFromPoints(points)});
    }
    batchRows.push({shape:mesh.geometry.type,originals,shade:mesh.castShadow,receive:mesh.receiveShadow,
      type:mesh.material.type});
  }
  return {start:plain(start),blocks:plain(blocks),walk:plain(walk),obstacles:plain(obstacles),
    arch:shellSnapshot(arch),batchRows,decorations,U,materials:new Set([...W.keys()].map(m=>m.material)).size};
}
const A=construct(original),B=construct(source);
test('official arch, walls, yard, both arrivals, old colliders and existing instance rows stay exact',()=>{
  assert.equal(A.decorations.length,0);
  for(const field of ['start','blocks','walk','obstacles','arch','batchRows','materials'])
    assert.deepEqual(B[field],A[field],field);
  assert.deepEqual(B.start,{east:[221.3,2050.6,-1.57],court:[197.8,2055.6,-2.54]});
  assert.equal(B.arch.geometry,'ShapeGeometry');
  assert.equal(B.arch.bounds.length/3,45);
  assert.ok(B.blocks.some(r=>r[4]==='lianhuayuan-shell:hall'&&r[0].some(([x])=>x===166.2)));
});
test('two fitted roundels use the existing painted cylinder, hug the wall and stay off the original arch',()=>{
  const roundels=B.decorations.filter(r=>r.color===palette[0]).sort((a,b)=>a.position.z-b.position.z);
  const centres=B.decorations.filter(r=>r.color===palette[1]).sort((a,b)=>a.position.z-b.position.z);
  assert.equal(roundels.length,2);assert.equal(centres.length,2);
  assert.equal(new Set(B.decorations.map(r=>r.mesh)).size,1);
  assert.equal(roundels[0].mesh.geometry.index.count/3,48);
  const [z0,z1]=[2045.8,2057.8],anchor=ground(174,2027);
  for(const [i,rim] of roundels.entries()){
    const inlay=centres[i], b=rim.bounds, t=inlay.bounds;
    assert.ok(close(b.min.x,166.2)&&close(b.max.x,166.246));
    assert.ok(t.min.x<b.max.x&&close(t.max.x,166.255),'the centre joins rather than floats');
    assert.ok(b.min.z>z0+.45&&b.max.z<z1-.45);
    assert.ok(close(b.max.z-b.min.z,.668)&&close(b.max.y-b.min.y,.668));
    assert.ok(t.min.y>b.min.y+.08&&t.min.z>b.min.z+.08&&t.max.y<b.max.y-.08&&t.max.z<b.max.z-.08);
    const towardAxis=Math.min(Math.abs(b.min.z-2051.8),Math.abs(b.max.z-2051.8));
    const archY=anchor+1.06+3.02*Math.sqrt(1-(towardAxis/5.58)**2);
    assert.ok(b.min.y>archY+.86);
    assert.ok(rim.position.y<anchor+4.08&&rim.position.y>anchor+3.77);
    const r=new T.Raycaster(world3().set(197.8,rim.position.y,rim.position.z),world3().set(-1,0,0));
    const candidates=r.intersectObject(rim.mesh).filter(hit=>hit.instanceId===rim.i||hit.instanceId===inlay.i);
    assert.equal(candidates[0]?.instanceId,inlay.i,'a face-on ray actually sees the fitted inlay');
  }
});
