import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import vm from 'node:vm';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';

// Actual v5e + q/kbt from the shipped game. Scope is only a visual finish on
// the existing game towers, not architectural measurements or an entry model.
const source=readFileSync(new URL('../src/core/game.js.in',import.meta.url),'utf8');
const Btext=process.env.MZ_AHMU2_TOWER_GAME?readFileSync(process.env.MZ_AHMU2_TOWER_GAME,'utf8'):source;
const old='for(let[n,i,a]of[[t+13.2,34,23],[r-21,48,16],[t+22.5,64,14],[r-12.4,73,14]])s(n,i,e+o*.43,.43,a,.81,14472389);';
function extract(s,a,b){const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return s.slice(i,j);}
const patch=extract(source,'if(o<0){'+old,'s(a,85.35,e+o*.07');
const Atext=process.env.MZ_AHMU2_TOWER_OLD_ZIP?
 execFileSync('unzip',['-p',process.env.MZ_AHMU2_TOWER_OLD_ZIP,'game.js'],{encoding:'utf8',maxBuffer:20*1024*1024}):
 process.env.MZ_AHMU2_TOWER_OLD_REF?
 execFileSync('git',['show',process.env.MZ_AHMU2_TOWER_OLD_REF+':tools/mingzhu-walk-v3/src/core/game.js.in'],{encoding:'utf8',maxBuffer:20*1024*1024}):
 source.replace(patch,old);
const plan=s=>extract(s,'var _$=',',a5e=');
const body=s=>extract(s,'function v5e(','var x$=');
assert.equal(plan(Atext),plan(Btext));
assert.equal(body(Btext).replace(patch,old),body(Atext),'the exact old owner outside the south facade alteration');
const plain=v=>JSON.parse(JSON.stringify(v));
const BASE_GRAY=0x555954,SLAT_GRAY=0x747771,FRAME=14472389;
const wire='v5e(X,q,W7,Z,G,K)';
function build(text,K,isB){
 const oldRandom=Math.random;let seed=23019,randoms=0;
 Math.random=()=>{randoms++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try {
  const U=new T.Group(),W=new Map(),O7=new T.BoxGeometry(1,1,1),M7=new Map(),j7=new T.Object3D();
  const ctx={Math,U,W,O7,M7,j7,K,S7:0,C7:0,P:T.Color,ri:T.InstancedMesh,Oa:T.MeshLambertMaterial,
   oufengCArch:{},Dbt:{},Wd:{},__mzTHREE:T};
  const f=vm.runInNewContext([
   extract(text,'function Rs(','function aae('),
   extract(text,'function q(e,t,n,r,i,a,o,s=0,c=O7,l=0)','var R7=713'),
   plan(text)+';',body(text),'({v5e,q,kbt,towers:y$,footprints:v$})'
  ].join('\n'),ctx);
  const floor=[],labels=[],outlines=[],solids=[],byBatch=new Map();
  const towers=plain(f.towers).map(points=>({x0:Math.min(...points.map(p=>p[0])),x1:Math.max(...points.map(p=>p[0])),south:Math.max(...points.map(p=>p[1]))}));
  const base=K(-1476,-1281);
  function box(...a){
   const counts=new Map([...M7].map(([key,b])=>[key,b.items.length]));
   f.q(...a);
   const changed=[...M7].filter(([key,b])=>b.items.length!==(counts.get(key)||0));
   assert.equal(changed.length,1);const batch=changed[0][1];
   if(!byBatch.has(batch))byBatch.set(batch,[]);
   byBatch.get(batch).push(plain(a));
  }
  f.v5e((...a)=>floor.push(plain(a)),box,(...a)=>labels.push(plain(a)),outlines,solids,K);
  const batches=[...M7.values()].map(b=>({items:byBatch.get(b),detail:b.detail,anchor:[b.x,b.z],tile:[b.gx,b.gz],geometry:b.g===O7}));
  const beforeFlush=randoms;f.kbt();U.updateMatrixWorld(true);
  assert.equal(M7.size,0);assert.equal(batches.length,U.children.length);assert.equal(W.size,batches.length);
  const preserved=[],removed=[],added=[],anchors=[],materials=[],m=new T.Matrix4(),c=new T.Color(),v=new T.Vector3();
  let minInset=Infinity,maxDepth=0,triangles=0,instanceBytes=0,instanceCount=0;
  for(let j=0;j<U.children.length;j++){
   const mesh=U.children[j],batch=batches[j];
   assert.ok(mesh.isInstancedMesh&&mesh.geometry===O7&&mesh.material.isMeshLambertMaterial&&mesh.instanceColor);
   assert.equal(mesh.count,batch.items.length);
   assert.equal(mesh.material.transparent,false);assert.equal(mesh.material.depthWrite,true);assert.equal(mesh.material.depthTest,true);
   assert.equal(mesh.matrixAutoUpdate,false);assert.equal(mesh.userData.facadeDetail,batch.detail);
   anchors.push({detail:batch.detail,anchor:batch.anchor,tile:batch.tile,owner:plain(W.get(mesh)),geometry:batch.geometry});
   materials.push({type:mesh.material.type,side:mesh.material.side,key:mesh.material.customProgramCacheKey(),shadow:[mesh.castShadow,mesh.receiveShadow],color:mesh.material.color.toArray()});
   triangles+=mesh.geometry.index.count/3*mesh.count;instanceBytes+=mesh.instanceMatrix.array.byteLength+mesh.instanceColor.array.byteLength;instanceCount+=mesh.count;
   for(let i=0;i<mesh.count;i++){
    const a=batch.items[i],[x,,z,width,height,depth,colour]=a;
    mesh.getMatrixAt(i,m);mesh.getColorAt(i,c);
    const item={batch:j,args:a,matrix:m.toArray(),color:c.toArray()};
    const tower=towers.find(t=>x>=t.x0&&x<=t.x1&&z>=t.south&&z<=t.south+.84);
    const isOldSouth=tower&&colour===FRAME&&width===.43&&depth===.81&&Math.abs(z-(tower.south+.43))<1e-7;
    const isNew=tower&&(colour===BASE_GRAY||colour===SLAT_GRAY||colour===FRAME&&width===.64&&depth===.81);
    if(!isB&&isOldSouth){removed.push(item);continue;}
    if(!isB||!isNew){preserved.push(item);continue;}
    assert.ok(tower);assert.equal(a.length,7,'same original box factory');
    const bounds={xmin:Infinity,xmax:-Infinity,ymin:Infinity,ymax:-Infinity,zmin:Infinity,zmax:-Infinity};
    for(let k=0;k<mesh.geometry.attributes.position.count;k++){
     v.fromBufferAttribute(mesh.geometry.attributes.position,k).applyMatrix4(m);
     bounds.xmin=Math.min(bounds.xmin,v.x);bounds.xmax=Math.max(bounds.xmax,v.x);
     bounds.ymin=Math.min(bounds.ymin,v.y-base);bounds.ymax=Math.max(bounds.ymax,v.y-base);
     bounds.zmin=Math.min(bounds.zmin,v.z-tower.south);bounds.zmax=Math.max(bounds.zmax,v.z-tower.south);
     minInset=Math.min(minInset,v.x-tower.x0,tower.x1-v.x,v.z-tower.south);
     maxDepth=Math.max(maxDepth,v.z-tower.south);
     assert.ok(v.x>=tower.x0-.0003&&v.x<=tower.x1+.0003);
     assert.ok(v.y>=base+17.4-.0003&&v.y<=base+85.95+.0003);
     assert.ok(v.z>=tower.south-.0003&&v.z<=tower.south+.835+.0003);
    }
    item.bounds=bounds;item.type=colour===BASE_GRAY?'infill':colour===SLAT_GRAY?'louvre':'paired frame';
    // The actual old glazing and thin mullions finish at .265 and .36.
    // The existing balcony edge finishes at .455: the dark panel/louvres do not
    // occlude it or compete with it, and only the old-style ribs protrude.
    if(item.type==='infill'){
      assert.ok(bounds.zmax>.36+.01&&bounds.zmax<.455-.015);
      assert.equal(batch.detail,false,'infill remains visible at distance, not a detail-only batch');
    }else if(item.type==='louvre'){
      assert.ok(bounds.zmin>.425+.0005&&bounds.zmax<.455-.009);
    }else assert.ok(Math.abs(bounds.zmax-.835)<.0003);
    added.push(item);
   }
  }
  return {preserved,removed,added,floor,labels,outlines:plain(outlines),solids:plain(solids),footprints:plain(f.footprints),
   towers:plain(f.towers),anchors,materials,draws:U.children.length,instanceCount,instanceBytes,triangles,randoms,batchRng:randoms-beforeFlush,minInset,maxDepth};
 } finally {Math.random=oldRandom;}
}
for(const [grade,K] of [()=>0,(x,z)=>10.5+.006*(x+1476)+.009*(z+1281)].entries()){
 const A=build(Atext,K,false),B=build(Btext,K,true);
 test(`native Three exact old towers, north/side windows and belts, all other boxes, labels, collision and owner grade ${grade}`,()=>{
  for(const key of ['preserved','floor','labels','outlines','solids','footprints','towers','anchors','materials','draws','randoms','batchRng'])
    assert.deepEqual(B[key],A[key],key);
  assert.equal(A.removed.length,8,'only the four redundant single ribs on each of two south faces are replaced');
  assert.equal(A.solids.length,2,'original low-level physical registration');
  const n=A.preserved.filter(v=>v.args[3]===.43&&v.args[5]===.81&&v.args[6]===FRAME);
  assert.equal(n.length,8,'north original 8 single ribs remain');
 });
 test(`actual fitted paired frames + louvre groups and clear depth separation, no new owner/material/texture grade ${grade}`,()=>{
  assert.equal(B.added.filter(v=>v.type==='infill').length,24);
  assert.equal(B.added.filter(v=>v.type==='paired frame').length,48);
  assert.equal(B.added.filter(v=>v.type==='louvre').length,144);
  for(const p of B.added.filter(v=>v.type==='infill')){
   const [x,y,z,,height]=p.args;
   const worldY=(p.bounds.ymin+p.bounds.ymax)/2;
   const rails=B.added.filter(v=>v.type==='paired frame'&&Math.abs((v.bounds.ymin+v.bounds.ymax)/2-worldY)<.0003&&
     Math.abs(v.args[2]-z)<.2&&Math.abs(v.args[0]-x)<3);
   const slats=B.added.filter(v=>v.type==='louvre'&&Math.abs(v.args[0]-x)<1e-7&&Math.abs(v.args[2]-z)<.2&&
     v.bounds.ymin>p.bounds.ymin&&v.bounds.ymax<p.bounds.ymax);
   assert.equal(rails.length,2);assert.equal(slats.length,6);assert.equal(height,7.12);
   assert.ok(rails[0].bounds.xmax<p.bounds.xmax&&rails[1].bounds.xmin>p.bounds.xmin);
  }
  const delta=B.added.length-A.removed.length;
  assert.equal(B.instanceCount-A.instanceCount,delta);
  assert.equal(B.triangles-A.triangles,12*delta);
  assert.equal(B.instanceBytes-A.instanceBytes,76*delta);
  console.log('NATIVE HOSPITAL TOWER VISUAL',JSON.stringify({grade,removed:A.removed.length,added:B.added.length,draws:[A.draws,B.draws],
    instances:[A.instanceCount,B.instanceCount],trianglesDelta:B.triangles-A.triangles,instanceBytesDelta:B.instanceBytes-A.instanceBytes,
    minInset:B.minInset,maxDepth:B.maxDepth,oldCollision:[A.outlines.length,A.solids.length],rng:[A.randoms,B.randoms]}));
 });
}
test('exact actual source or compiled owner change only; old normal exterior bookmark and existing unrelated name shader/wiring preserved',()=>{
 for(const s of [Atext,Btext])assert.ok(s.includes(wire)&&s.includes('hospitalPlaza:c5e'));
 assert.equal(extract(Atext,'function W7(','function Mbt('),extract(Btext,'function W7(','function Mbt('));
 if(process.env.MZ_AHMU2_TOWER_OLD_REF||process.env.MZ_AHMU2_TOWER_OLD_ZIP)
  assert.equal(Btext.replace(patch,old),Atext,'whole game input/compiled bytes outside the only local block');
});
