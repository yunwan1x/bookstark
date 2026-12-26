// Move only the original lawn row to the existing turf material system.
// Keep the old conservative culling sphere, active rows and full capacity.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {installDistricts} from '../src/world/district-mods.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';
const url=new URL('../src/world/regional-park.js',import.meta.url),source=readFileSync(url,'utf8');
const cut=(s,a,b='')=>{assert.equal(s.split(a).length,2);return s.replace(a,b);};
const helper=source.slice(source.indexOf('// The lawn is the first original round-stock instance.'),source.indexOf('function garden(ctx,parent,s,ground)'));
assert(helper.includes('function finishParkTurf('));
const original=cut(cut(cut(source,"import {groundFinish} from '../rendering/ground-finishes.js';\n"),helper)," if(mix&&(kind==='city'||kind==='garden'))finishParkTurf(T,materials,base,r);\n");
const H=x=>createHash('sha256').update(x).digest('hex'),enc=x=>JSON.stringify(x,(_,v)=>Object.is(v,-0)?'<-0>':v===undefined?'<undefined>':v);
const hash=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
const bits=a=>Array.from(new Uint32Array(a.buffer,a.byteOffset,a.byteLength/4));
const mode=process.env.MZ_TURF_TEST_MODE;
if(!mode){
 test('existing grass finish moves just the lawn and retains the old round batch and independent owner lifetime',()=>{
  for(const seed of [41793,862935]){
   const run=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,MZ_TURF_TEST_MODE:m,MZ_TURF_TEST_SEED:String(seed)},encoding:'utf8',maxBuffer:4*1024*1024}));
   const a=run('A'),b=run('B');assert.deepEqual(b.old,a.old);assert.deepEqual(b.treeOps,a.treeOps);assert.equal(a.targets,3);assert.equal(b.targets,3);assert.equal(b.newMeshes,3);assert.equal(b.newMaterials,1);assert.equal(b.extraBytes,228);assert.equal(b.oldShareReleaseEvents,0);
   assert.equal(b.rng-a.rng,4+4*b.targets);
   assert.equal(b.negativeControls,8);
  }
 });
}else{
 assert(['A','B'].includes(mode));let seed=Number(process.env.MZ_TURF_TEST_SEED),rng=0;
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 const C=createRequire(import.meta.url)(process.env.MZ_TURF_CANVAS??'@napi-rs/canvas');
 globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1)}};globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(v){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(v)).pathname),import.meta.url))}get src(){return super.src}};
 const code=(mode==='A'?original:source+'\nexport {finishParkTurf};').replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href));
 const mod=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
 const rows=[['city',18],['garden',36],['city',8],['city',43],['wetland',32],['kids',18],['wood',18]].map(([kind,r],i)=>({id:150+i,key:'fictional-turf-test/'+i,kind,name:'',r,center:[i*65,0],trees:[]}));
 const ground=(x,z)=>.00021*x-.00017*z,treeOps=[],materials=streetMaterials(T,contactTexture(T)),ctx={T,materials};
 // Explicitly controlled terrain/tree witness. Actual packed r187 and all
 // production configurations use the genuine treeCover in the external gate.
 materials.treeCover={nearPlant(...a){treeOps.push(['query',...a]);return false},add(...a){treeOps.push(['add',...a]);return true},shrub(...a){treeOps.push(['shrub',...a]);return true}};
 const old=[],sites=mod.parkSites(ctx,rows,ground),newMats=new Set();let targets=0,newMeshes=0,extraBytes=0,oldShareReleaseEvents=0;
 materials.round.addEventListener('dispose',()=>oldShareReleaseEvents++);materials.shape.addEventListener('dispose',()=>oldShareReleaseEvents++);
 for(const s of sites){
  const selected=!!mod.gardenMix(s)&&(s.kind==='city'||s.kind==='garden'),parent=new T.Group(),model=s.build(ctx,parent,s,ground),root=parent.children[0];parent.updateMatrixWorld(true);
  const batch=root.children.find(q=>q.isInstancedMesh&&q.geometry===materials.round&&q.material===materials.shape);assert(batch&&batch.boundingSphere);
  const turf=root.children.filter(q=>q.material?.userData?.groundFinish==='turf');
  assert.equal(turf.length,mode==='B'&&selected?1:0);if(selected)targets++;
  const lawn=turf[0];let matrices=batch.instanceMatrix.array,colors=batch.instanceColor.array,count=batch.count;
  if(lawn){
   newMeshes++;newMats.add(lawn.material);lawn.material.addEventListener('dispose',()=>oldShareReleaseEvents++);
   assert.equal(lawn.count,1);assert.equal(lawn.geometry,batch.geometry);assert(!lawn.material.map);assert.equal(lawn.material.defines.MZ_GROUND_FINISH,1);
   assert.equal(lawn.material.roughness,materials.shape.roughness);assert.equal(lawn.material.metalness,materials.shape.metalness);
   assert.deepEqual([lawn.castShadow,lawn.receiveShadow,lawn.frustumCulled],[true,true,true]);
   assert.equal(matrices.length,(count+1)*16);assert.equal(colors.length,(count+1)*3);assert.equal(batch.boundingBox,null);
   const a=new Float32Array(matrices.length),c=new Float32Array(colors.length);
   a.set(lawn.instanceMatrix.array);a.set(matrices.subarray(0,count*16),16);c.set(lawn.instanceColor.array);c.set(colors.subarray(0,count*3),3);
   matrices=a;colors=c;count++;
   extraBytes+=lawn.instanceMatrix.array.byteLength+lawn.instanceColor.array.byteLength;
  }
  const objects=[],seen=new Map(),id=q=>q?(seen.has(q)?seen.get(q):(seen.set(q,seen.size),seen.get(q))):null;
  root.traverse(q=>{if(q===lawn)return;const g=q.geometry,m=q.material;objects.push([id(q),id(q.parent),q.name,q.type,q.visible,q.castShadow,q.receiveShadow,q.frustumCulled,q.renderOrder,q.matrix.elements,q.matrixWorld.elements,id(g),id(m),id(m?.map),m?.type,m?.color?.toArray(),m?.roughness,m?.metalness,g?hash(g.index?.array):null,g?Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,hash(a.array)]):null,q===batch?count:q.count,hash(q===batch?matrices:q.instanceMatrix?.array),hash(q===batch?colors:q.instanceColor?.array),q.boundingSphere?[...q.boundingSphere.center.toArray(),q.boundingSphere.radius]:null]);});
  old.push([s.kind,s.r,selected,H(enc(objects)),H(enc([model.route.length,...Array.from({length:53},(_,i)=>model.route.at(i*model.route.length/53))]))]);
  model.dispose();parent.traverse(q=>{if(q.isInstancedMesh)q.dispose()});
 }
 const ownerRNG=rng;
 let negativeControls=0;
 if(mode==='B'){
  const make=()=>{const root=new T.Group(),q=new T.InstancedMesh(materials.round,materials.shape,2),p=new T.Object3D();
   p.position.set(0,-.16,0);p.scale.set(36,.41,36);p.updateMatrix();q.setMatrixAt(0,p.matrix);q.setColorAt(0,new T.Color('#799659'));p.position.set(2,2,2);p.scale.set(1,1,1);p.updateMatrix();q.setMatrixAt(1,p.matrix);q.setColorAt(1,new T.Color('#aa9988'));q.castShadow=q.receiveShadow=true;q.computeBoundingSphere();root.add(q);return {root,q}};
  const mutations=[q=>{q.boundingSphere=null},q=>{q.castShadow=false},q=>{q.instanceMatrix.array[0]=35.999996},q=>{q.instanceMatrix.array[1]=-0},q=>{q.instanceColor.array[0]+=.0001},q=>{q.instanceMatrix.needsUpdate=true},q=>{q.count=1},(q,root)=>{root.add(q.clone())}];
  for(const mutate of mutations){const {root,q}=make();mutate(q,root);const before=[q.count,bits(q.instanceMatrix.array),bits(q.instanceColor.array),root.children.length,q.boundingSphere],r=rng;mod.finishParkTurf(T,materials,root,18);assert.equal(rng,r);assert.deepEqual([q.count,bits(q.instanceMatrix.array),bits(q.instanceColor.array),root.children.length,q.boundingSphere],before);negativeControls++}
 }
 console.log(JSON.stringify({old,treeOps,targets,newMeshes,newMaterials:newMats.size,extraBytes,oldShareReleaseEvents,rng:ownerRNG,negativeControlFixtureRNG:rng-ownerRNG,negativeControls}));
}
