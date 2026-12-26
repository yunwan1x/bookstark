// The decorative double-sided crown belongs only to the three fictional
// theme configurations. The portable check uses real r185 geometry; the
// production r187 packed/source and real-render gates are run separately.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createHash} from 'node:crypto';
import * as Vendor from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {installDistricts} from '../src/world/district-mods.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
const T=Vendor;
assert.equal(typeof T.triangulate,'undefined');
assert.equal(typeof T.ShapeUtils.triangulateShape,'function');
const path=new URL('../src/world/regional-park.js',import.meta.url),current=readFileSync(path,'utf8');
function once(s,a,b=''){assert.equal(s.split(a).length,2);return s.replace(a,b)}
const block=current.slice(current.indexOf('// Decorative upper crown over the existing gold disc.'),current.indexOf('function coaster(ctx,parent,r,at){'));
assert(block.includes('facet.setIndex([1,2,0,4,3,5]);')&&block.includes('const facet=ringMesh(triangulation,'));
let original=once(current,"import {ringMesh} from '../landmarks/swan/swan-lake.js';\n");
original=once(original,'function merry(ctx,parent,X,Z,R,at,capture){','function merry(ctx,parent,X,Z,R,at){');
original=once(original,' k.finish();\n capture(g);\n return motor(16,f=>{',' k.finish();\n return motor(16,f=>{');
original=once(original,block);
original=once(original,' let elevation=0,carouselRotor,carouselGeometry;',' let elevation=0;');
original=once(original,'  motors.carousel=merry(ctx,base,.39*r,-.124*r,9.12,at,g=>{carouselRotor=g});','  motors.carousel=merry(ctx,base,.39*r,-.124*r,9.12,at);');
original=once(original,' if(carouselRotor)carouselGeometry=carouselCrown(ctx,carouselRotor,9.12);\n');
original=once(original,';carouselGeometry?.dispose();carouselGeometry=undefined;',';');
const H=b=>createHash('sha256').update(b).digest('hex'),enc=x=>JSON.stringify(x,(_,v)=>Object.is(v,-0)?'<-0>':v===undefined?'<undefined>':v),hash=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
const mode=process.env.MZ_CAROUSEL_TEST_MODE;
if(!mode){
 test('actual portable stock: three crowns, two opposite face windings, original owners and lifetime protected',()=>{
  for(const seed of [87311,530482]){
   const run=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,MZ_CAROUSEL_TEST_MODE:m,MZ_CAROUSEL_TEST_SEED:String(seed)},encoding:'utf8',maxBuffer:8*1024*1024}));
   const a=run('A'),b=run('B');assert.deepEqual(b.old,a.old);assert.deepEqual(b.treeOps,a.treeOps);assert.equal(a.targets,3);assert.equal(b.targets,3);
   assert.equal(a.added,0);assert.equal(b.added,3);assert.equal(b.extraTriangles,168);assert.equal(b.extraGeometryBytes,468);assert.equal(b.extraAttributeBytes,6384);
   assert.equal(b.rng-a.rng,36);assert.equal(a.oldFirstIdentity,b.oldFirstIdentity);assert.deepEqual(b.ownershipDiff.map((n,i)=>n-a.ownershipDiff[i]),[12,12,12,0,0,0,0]);
   assert.equal(b.releaseEvents,3);assert.equal(b.oldSharedRelease,0);
  }
 });
}else{
 assert(['A','B'].includes(mode));let seed=Number(process.env.MZ_CAROUSEL_TEST_SEED),rng=0;
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 const C=createRequire(import.meta.url)(process.env.MZ_CAROUSEL_CANVAS??'@napi-rs/canvas');
 globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1);}};globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(v){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(v)).pathname),import.meta.url));}get src(){return super.src}};
 const content=(mode==='A'?original:current).replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,path).href));
 const {parkSites}=await import('data:text/javascript;base64,'+Buffer.from(content).toString('base64'));
 installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
 const rows=[['theme',64],['theme',79],['theme',98],['city',43],['garden',36],['kids',20],['wetland',32]].map(([kind,r],i)=>({id:100+i,key:'fictional-crown-test/'+i,kind,name:'',r,center:[i*250,0],trees:[]}));
 const ground=(x,z)=>.00021*x-.00017*z,treeOps=[],materials=streetMaterials(T,contactTexture(T)),ctx={T,materials};
 materials.treeCover={nearPlant(...a){treeOps.push(['query',...a]);return false},add(...a){treeOps.push(['add',...a]);return true},shrub(...a){treeOps.push(['shrub',...a]);return true}};
 const sites=parkSites(ctx,rows,ground),geomSet=new Set(),old=[],ownershipDiff=[];let targets=0,added=0,extraTriangles=0,extraGeometryBytes=0,extraAttributeBytes=0,releaseEvents=0,oldSharedRelease=0,oldFirstIdentity=null;
 materials.shape.addEventListener('dispose',()=>oldSharedRelease++);materials.round.addEventListener('dispose',()=>oldSharedRelease++);
 function snap(root,omit){const objects=[],seen=new Map(),id=q=>q?(seen.has(q)?seen.get(q):(seen.set(q,seen.size),seen.get(q))):null;
  root.traverse(q=>{if(q===omit)return;const g=q.geometry,m=q.material;
   objects.push([id(q),id(q.parent),q.name,q.type,q.visible,q.castShadow,q.receiveShadow,q.frustumCulled,q.renderOrder,q.matrix.elements,q.matrixWorld.elements,id(g),id(m),id(m?.map),m?.type,m?.color?.toArray(),m?.roughness,m?.metalness,g?hash(g.index?.array):null,g?Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,hash(a.array)]):null,q.count,hash(q.instanceMatrix?.array),hash(q.instanceColor?.array),q.boundingSphere?[...q.boundingSphere.center.toArray(),q.boundingSphere.radius]:null]);
  });return H(enc(objects));
 }
 for(const [ordinal,s]of sites.entries()){
  const before=rng,parent=new T.Group(),model=s.build(ctx,parent,s,ground),root=parent.children[0],rotor=root.children.find(o=>o.name==='旋转木马'),selected=s.kind==='theme';parent.updateMatrixWorld(true);
  assert.equal(!!rotor,selected);if(selected)targets++;
  const meshes=rotor?.children.filter(o=>o.isInstancedMesh&&o.geometry!==materials.round&&o.geometry!==materials.ball)??[];
  assert.equal(meshes.length,mode==='B'&&selected?1:0);const roof=meshes[0];let localRelease=0,localMeshRelease=0;
  if(roof){added++;assert.equal(roof,rotor.children.at(-1));assert.equal(roof.material,materials.shape);assert.deepEqual([roof.castShadow,roof.receiveShadow,roof.frustumCulled],[true,true,true]);assert(!roof.userData.surveyOwned);
   const g=roof.geometry;assert(!geomSet.has(g));geomSet.add(g);assert.equal(g.attributes.position.count,6);assert.equal(g.attributes.normal.count,6);assert.deepEqual(Array.from(g.index.array),[1,2,0,4,3,5]);
   const pos=g.attributes.position,normal=g.attributes.normal;assert.deepEqual(pos.array.subarray(0,9),pos.array.subarray(9));for(let i=0;i<3;i++){const a=new T.Vector3().fromBufferAttribute(normal,i),b=new T.Vector3().fromBufferAttribute(normal,i+3);assert(a.y>0&&b.y<0&&Math.abs(a.dot(b)+1)<1e-6)}
   assert.equal(roof.count,28);const pose=new T.Matrix4(),q=new T.Quaternion(),eu=new T.Euler(0,0,0,'YXZ'),scale=new T.Vector3(9.12,2.59,9.12);
   for(let j=0;j<28;j++){eu.set(0,j*(2*Math.PI/28),0,'YXZ');q.setFromEuler(eu);pose.compose(new T.Vector3(0,5.41,0),q,scale);assert.deepEqual(roof.instanceMatrix.array.subarray(j*16,j*16+16),new Float32Array(pose.elements));assert.deepEqual(roof.instanceColor.array.subarray(j*3,j*3+3),new Float32Array(new T.Color(j%2?'#c74a41':'#f0f2eb').toArray()))}
   extraTriangles+=roof.count*g.index.count/3;extraGeometryBytes+=Object.values(g.attributes).reduce((n,a)=>n+a.array.byteLength,g.index.array.byteLength);extraAttributeBytes+=roof.instanceMatrix.array.byteLength+roof.instanceColor.array.byteLength;
   g.addEventListener('dispose',()=>{localRelease++;releaseEvents++});roof.addEventListener('dispose',()=>localMeshRelease++);
  }
  if(ordinal===0){const ids=[];root.traverse(o=>{if(o!==roof)ids.push([o.uuid,o.geometry?.uuid,o.material?.uuid])});oldFirstIdentity=H(enc(ids))}
  const phases=[];for(const t of [0,.25,4,8,12,15.99,16]){model.update(t,{flight:true,x:s.x,z:s.z});parent.updateMatrixWorld(true);phases.push(snap(root,roof));if(selected){const trip=model.trip('carousel');phases.push(enc(trip.at(t)));trip.end()}}
  model.update(0,{flight:true,x:s.x,z:s.z});parent.updateMatrixWorld(true);
  const bound=rotor?new T.Box3().setFromObject(rotor):new T.Box3().setFromObject(root);
  old.push([ordinal,s.kind,H(enc(phases)),snap(root,roof),bound.min.toArray(),bound.max.toArray(),H(enc([model.route.length,...Array.from({length:53},(_,i)=>model.route.at(i*model.route.length/53))]))]);
  model.dispose();model.dispose();assert.equal(localRelease,roof?1:0);
  root.traverse(o=>{if(o.isInstancedMesh)o.dispose()});assert.equal(localMeshRelease,roof?1:0);
  // Portable witness allocated no Object3D in this extra matrix verification.
  ownershipDiff.push(rng-before);
 }
 console.log(JSON.stringify({old,treeOps,targets,added,extraTriangles,extraGeometryBytes,extraAttributeBytes,rng,oldFirstIdentity,ownershipDiff,releaseEvents,oldSharedRelease}));
}
