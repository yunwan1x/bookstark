// Street equipment's authored 4-seat/2-back profile stays distinct from other benches.
// Use the real scene entry and the repository's Three, not another renderer or a mock box.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {test} from 'node:test';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {equipmentSites} from '../src/roads/street-equipment-sites.js';
import {streetEquipment} from '../src/roads/street-equipment.js';

const golden=[
  [1578,'9a7c6e0b34720d1ebe48a7f4d688bb203ac68176330364bc47c73b23c7fee55f'],
  [750,'38b6316d85bb5533f99495ee7cad6e85d240e56c6bd41c9693a82de04d566c31'],
  [366,'03f90477e7ee87ecc3150a9339ac68cd24c7c66a649e8dae9444a853acc747b2'],
  [930,'38b6af27ae76144f18397a167c5cf4a48fe69f68d1f954fc02f6453ddd1ff3ed'],
  [870,'2d7cce604456f2007fd2560c687760943772337555233227ce0cbc35997c3639'],
  [1554,'b05b29d531880ae25831622e95cd5aa9281cd0843ae5a5331f145be242bc270f'],
  [366,'b59d388a70e43950d0de9ea36ab744c8d0ca8f89c2a577cded14d0a7ba5d8a98'],
  [2982,'3fe0d0a6f296e56795e3e0ffd4cac34cd095dd1fbd23d807e845e44605c86ffd'],
  [438,'8e00e4422b364ca5445eac03c205b5068c6559be4b0e3e929e96d77cef916950']
];
const ctx=new Proxy({},{get:()=>()=>{},set:()=>true});
globalThis.document={createElement:()=>({getContext:()=>ctx})};
const grade=(x,z)=>x*.02-z*.013,first=golden.map((_,k)=>equipmentSites.find(r=>r[3]===k));
const id=([x,z])=>x+','+z;
const bytes=({array:a})=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
function hash(...attrs){const h=createHash('sha256');for(const a of attrs)h.update(bytes(a));return h.digest('hex');}
function fingerprint(g){return [g.attributes.position.count,hash(...Object.values(g.attributes))];}
function setup(fn=streetEquipment,replacements=new Map(),clear=()=>false){
  const scene=new T.Scene(),hits=[],streetRows=[],poses=[];
  function person(){const p={group:new T.Group(),rig:{head:new T.Group()},pose(gait){p.gait={...gait};}};poses.push(p);return p;}
  const api=fn(T,scene,grade,(...args)=>hits.push(args),{at(x,z){return {name:'街景'+x+','+z};}},
    {streets(rows){streetRows.push(rows);},replacements},person,clear);
  return {scene,hits,streetRows,poses,api};
}
function visit(api,k){const [x,z]=first[k];api.update(x,z,false,true,0);return api.meshes[k];}

test('all nine production prototype buffers are byte-identical to the accepted scene, including four street-seat-bearing designs',()=>{
  const {api}=setup();
  for(let k=0;k<golden.length;k++){
    const mesh=visit(api,k);assert.ok(mesh.isInstancedMesh&&mesh.castShadow&&mesh.receiveShadow&&!mesh.frustumCulled);
    assert.equal(mesh.geometry.index,null);assert.deepEqual(Object.keys(mesh.geometry.attributes),['position','normal','color','uv']);
    assert.deepEqual(fingerprint(mesh.geometry),golden[k]);
    assert.equal(mesh.material.vertexColors,true);assert.equal(mesh.material.roughness,.82);
    assert.equal(mesh.material.map.image.width,768);assert.equal(mesh.material.map.image.height,512);
  }
});

test('all original mapped rows and media replacements keep exactly the old collision/ownership contract',()=>{
  const replacements=new Map([[id(first[0]),[.72,.45,1.15]],[id(first[4]),[.91,.37,1.52]]]);
  const {api,hits,streetRows}=setup(streetEquipment,replacements);
  assert.equal(api.sites,equipmentSites);assert.deepEqual(streetRows,[equipmentSites]);
  assert.equal(equipmentSites.length,2767);
  const kinds=equipmentSites.reduce((o,[,,,kind])=>(o[kind]=(o[kind]||0)+1,o),{});
  assert.deepEqual(kinds,{0:44,1:307,2:138,3:92,4:12,5:75,6:408,7:422,8:1269});
  // These 785 catalogue rows may have media replacements; not a station or visible-instance count.
  assert.equal(kinds[0]+kinds[1]+kinds[4]+kinds[7],785);
  assert.deepEqual(hits,equipmentSites.map(([x,z,yaw,kind])=>[x,z,...(replacements.get(id([x,z]))??[kind===5?1.13:kind===8?.66:1.19,.30,kind===4?2.13:1.72]),0,yaw]));
});

test('original pooling, sloped ground, matrix placement and map hide/return remain intact',()=>{
  const {api,scene}=setup();const result=new T.Matrix4(),pose=new T.Object3D();
  for(const k of [0,1,4,7]){
    const [x,z]=first[k],mesh=visit(api,k),expected=equipmentSites.filter(r=>r[3]===k&&Math.hypot(r[0]-x,r[1]-z)<84);
    assert.equal(mesh.count,expected.length);assert.ok(mesh.visible);
    const matrices=[];
    for(let i=0;i<mesh.count;i++){mesh.getMatrixAt(i,result);matrices.push(result.toArray());}
    for(const [X,Z,yaw] of expected){pose.position.set(X,grade(X,Z)+.12,Z);pose.rotation.y=yaw;pose.updateMatrix();
      assert.ok(matrices.some(m=>m.every((v,j)=>v===Math.fround(pose.matrix.elements[j]))));}
    const plaque=scene.children.find(m=>m.name==='街道设施 · 附近地名');assert.ok(plaque.visible);
    api.update(x,z,true,true,0);assert.ok(api.meshes.every(m=>!m||!m.visible));assert.equal(plaque.visible,false);
    assert.equal(visit(api,k),mesh);assert.equal(mesh.count,expected.length);
  }
});

const rev=process.env.MZ_STREET_BENCH_BASE;
if(rev)test('direct baseline comparison of live pools, plaques, visiting actors and all buffers',async()=>{
  const url=new URL('../src/roads/street-equipment.js',import.meta.url);
  const raw=execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/src/roads/street-equipment.js'],
    {cwd:fileURLToPath(new URL('../',import.meta.url)),encoding:'utf8'});
  const original=raw.replace(/from '([.][^']+)'/g,(_,s)=>'from '+JSON.stringify(new URL(s,url).href));
  const {streetEquipment:old}=await import('data:text/javascript;base64,'+Buffer.from(original).toString('base64'));
  const a=setup(old,new Map(),()=>true),b=setup(streetEquipment,new Map(),()=>true);
  const snap=({api,scene,poses})=>{
    const plaque=scene.children.find(m=>m.name==='街道设施 · 附近地名');
    return {meshes:api.meshes.map(m=>[m.visible,m.count,m.instanceMatrix.count,
      fingerprint(m.geometry),hash(m.instanceMatrix)]),plaque:[plaque.visible,plaque.geometry.drawRange.count,hash(plaque.geometry.attributes.position,plaque.geometry.attributes.uv)],
      actors:poses.map(p=>[p.group.name,p.group.visible,p.group.position.toArray(),p.group.rotation.toArray(),p.rig.head.rotation.toArray(),p.gait])};
  };
  assert.deepEqual(a.hits,b.hits);
  for(const [x,z] of first)for(const [map,smooth,time] of [[false,true,1.2],[false,false,3.5],[true,true,6.2],[false,true,8.1]]){
    a.api.update(x,z,map,smooth,time);b.api.update(x,z,map,smooth,time);assert.deepEqual(snap(a),snap(b));
  }
});
