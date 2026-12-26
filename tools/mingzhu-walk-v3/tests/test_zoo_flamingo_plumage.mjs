// Historical public flamingo color hierarchy: exact original embedded r187
// stock objects, genuine native Canvas and real production animal owner.
// The test is a local source fixture, not a real zoo plan or a browser claim.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
import {wildlife} from '../src/landmarks/parks/zoo-observations.js';
const read=n=>readFileSync(new URL('../'+n,import.meta.url),'utf8');
const sourceURL=new URL('../src/landmarks/parks/zoo-animals.js',import.meta.url);
const source=readFileSync(sourceURL,'utf8');
const edits=[
 ['n.rod(0,y,z,0,Y,Z,.111-i*.009,pink)','n.rod(0,y,z,0,Y,Z,.111-i*.009,rose)'],
 ['n.ball(0,Y,Z,.108-i*.007,.126,.107,pink)','n.ball(0,Y,Z,.108-i*.007,.126,.107,rose)'],
 ['n.ball(0,.695,.37,.151,.187,.211,pink)','n.ball(0,.695,.37,.151,.187,.211,rose)']
];
let old=source;
for(const [a,b] of edits){assert.equal(old.split(b).length,2);old=old.replace(b,a);}
const url=s=>'data:text/javascript;base64,'+Buffer.from(s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,sourceURL).href))).toString('base64');
const [A,B]=await Promise.all([import(url(old)),import(url(source))]);
const native=createRequire(import.meta.url)('@napi-rs/canvas');
globalThis.document={createElement(n){assert.equal(n,'canvas');return native.createCanvas(1,1);}};
globalThis.Path2D=native.Path2D;
const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js');
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
const makeThree=()=>new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return __mzTHREE;')(()=>{throw Error('No real renderer in native owner test');});
const hash=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const bytes=a=>Buffer.from(a.buffer,a.byteOffset,a.byteLength);
const f64=a=>hash(new Float64Array(a));
const plotsText=read('src/landmarks/parks/wildlife-park.js').match(/const plots=(\[[\s\S]*?\]);/)[1];
// Only game catalogue counts, no real paths, locations or enclosures.
const counts=new Function('return '+plotsText)().map(x=>x.at(-1));
const species=wildlife.map((x,i)=>[x.id,counts[i]]);
assert.deepEqual(species,[['giraffe',3],['capybara',4],['panda',2],['flamingo',6],['zebra',4]]);
const phases=[[0,0,0],[3.2,1,0],[8.72,0,.5],[13.6,0,1],[21.1,1,.2]];
function run(owner,seed){
 const save=Math.random;let rng=0;Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 try{
  const T=makeThree(),materials=streetMaterials(T,contactTexture(T)),parent=new T.Group(),ctx={T,materials},rigs=[];
  assert.equal(materials.ball.type,'SphereGeometry');
  assert.equal(materials.shape.isMeshStandardMaterial,true);
  const Pink=new Float32Array(new T.Color('#dab2a9').toArray()),Rose=new Float32Array(new T.Color('#ce8e83').toArray());
  for(const [kind,count] of species)for(let i=0;i<count;i++){
   const rig=owner.zooAnimal(ctx,parent,kind,i);assert.equal(rig.root.name,'动物园-'+kind+'-'+i);assert.equal(rig.root.visible,false);
   let neck;
   if(kind==='flamingo'){
    neck=rig.root.children[0].children.find(x=>x.isGroup&&x.position.x===0&&x.position.y===1.09&&x.position.z===.17);
    assert(neck,'actual local stock flamingo neck group');
   }
   rigs.push({kind,i,rig,neck});
  }
  assert.equal(parent.children.length,19);
  const tex=t=>t&&[t.uuid,t.source.uuid,t.colorSpace,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.generateMipmaps,t.anisotropy,t.flipY,t.offset.toArray(),t.repeat.toArray(),t.center.toArray(),t.rotation,t.version,t.image.width,t.image.height,t.image.getContext?hash(t.image.getContext('2d').getImageData(0,0,t.image.width,t.image.height).data):null];
  const materialsUsed=new Set(),geometryUsed=new Set(),textureUsed=new Set();
  function snapshot({kind,i,rig,neck}){
   rig.root.updateMatrixWorld(true);
   const nodes=[],meshes=[];
   rig.root.traverse(o=>{
    nodes.push([o.name,o.type,o.uuid,o.parent?.uuid??null,o.visible,f64(o.position.toArray()),f64(o.quaternion.toArray()),f64(o.scale.toArray()),f64(o.matrixWorld.elements),o.castShadow,o.receiveShadow,o.frustumCulled,o.renderOrder]);
    if(!o.geometry)return;
    const g=o.geometry,m=o.material;geometryUsed.add(g.uuid);materialsUsed.add(m.uuid);if(m.map)textureUsed.add(m.map.uuid);
    const color=o.instanceColor?.array;
    const roles=o.parent===neck?(g===materials.round?5:g===materials.ball?6:0):0;
    if(o.parent===neck)assert(roles>0&&color&&o.isInstancedMesh);
    const attrs=Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.count,a.normalized,hash(a.array)]);
    const geom=[g.uuid,g.type,g.index?g.index.count:null,g.index?hash(g.index.array):null,attrs,g.groups,g.drawRange.start,g.drawRange.count];
    const mat=[m.uuid,m.type,m.color?.toArray(),m.roughness,m.metalness,m.transparent,m.opacity,m.side,m.depthWrite,m.depthTest,tex(m.map)];
    meshes.push({uuid:o.uuid,parent:o.parent.uuid,geom,mat,count:o.count??null,roles,instanceMatrix:o.instanceMatrix?hash(o.instanceMatrix.array):null,color:color?new Float32Array(color):null});
   });
   return {kind,i,nodes,meshes};
  }
  const initial=rigs.map(snapshot),steps=[];
  for(const [t,m,d] of phases){
   for(const r of rigs)r.rig.pose(t+r.i*.32,m,d);
   steps.push(rigs.map(snapshot));
  }
  return {initial,steps,Pink,Rose,rng,next:Math.random(),resources:{geometry:[...geometryUsed],material:[...materialsUsed],texture:[...textureUsed]}};
 }finally{Math.random=save;}
}
function same(a,b,pink,rose){
 assert.equal(a.kind,b.kind);assert.equal(a.i,b.i);assert.deepEqual(a.nodes,b.nodes);
 assert.equal(a.meshes.length,b.meshes.length);
 let changed=0,natural=0,triangles=0,instanceBytes=0;
 for(const [i,x] of a.meshes.entries()){
  const y=b.meshes[i];assert.deepEqual({...x,color:null},{...y,color:null});
  if(!x.color){assert.equal(y.color,null);continue;}
  assert.equal(x.color.length,y.color.length);
  triangles+=(x.geom[2]??0)*x.count/3;instanceBytes+=x.color.byteLength+x.count*16*4;
  for(let j=0;j<x.color.length/3;j++){
   const before=x.color.subarray(j*3,(j+1)*3),after=y.color.subarray(j*3,(j+1)*3);
   if(a.kind==='flamingo'&&j<x.roles){
    assert.deepEqual(bytes(before),bytes(pink));assert.deepEqual(bytes(after),bytes(rose));assert.notDeepEqual(bytes(before),bytes(after));changed++;
   }else{
    assert.deepEqual(bytes(before),bytes(after));
    if(a.kind==='flamingo'&&bytes(before).equals(bytes(pink)))natural++;
   }
  }
 }
 assert.equal(changed,a.kind==='flamingo'?11:0);
 if(a.kind==='flamingo')assert(natural>0,'unchanged natural-pink body is a required negative control');
 return {changed,natural,meshCount:a.meshes.length,triangles,instanceBytes};
}
test('only 66 original flamingo neck/head color rows change in all 19 genuine stock rigs and 5 original poses',()=>{
 for(const seed of [41226,76543]){
  const a=run(A,seed),b=run(B,seed);
  assert.deepEqual([a.rng,a.next,a.resources],[b.rng,b.next,b.resources]);assert.deepEqual(a.Pink,b.Pink);assert.deepEqual(a.Rose,b.Rose);
  assert.equal(a.initial.length,19);assert.equal(a.steps.length,5);
  const initial=a.initial.map((r,i)=>same(r,b.initial[i],a.Pink,a.Rose));
  assert.equal(initial.reduce((n,r)=>n+r.changed,0),66);
  for(const [step,phase] of a.steps.entries()){
   const q=phase.map((r,i)=>same(r,b.steps[step][i],a.Pink,a.Rose));
   assert.deepEqual(q,initial,'all poses retain exact color roles, geometry, and resource counts');
  }
  const flamingos=initial.filter((_,i)=>a.initial[i].kind==='flamingo');
  assert.equal(flamingos.reduce((n,r)=>n+r.meshCount,0),54);
  // Author records actual instance upload capacity, not a GPU/frame-time claim.
  console.log(JSON.stringify({seed,rigs:a.initial.length,phases:a.steps.length,changedRows:66,naturalPinkUnchanged:flamingos.reduce((n,r)=>n+r.natural,0),rng:a.rng,next:a.next,pink:Array.from(a.Pink),rose:Array.from(a.Rose),flamingo:{meshes:flamingos.reduce((n,r)=>n+r.meshCount,0),instancedTriangles:flamingos.reduce((n,r)=>n+r.triangles,0),instanceBytes:flamingos.reduce((n,r)=>n+r.instanceBytes,0)},allResources:{geometries:a.resources.geometry.length,materials:a.resources.material.length,textures:a.resources.texture.length}}));
 }
});
