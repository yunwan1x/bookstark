// The optional centre inlay is two existing round-stock rows, entirely
// within the original four-spoke pavement of ordinary virtual parks.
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

const url=new URL('../src/world/regional-park.js',import.meta.url),current=readFileSync(url,'utf8');
const addition=` if(mix&&(kind==='city'||kind==='garden')){
  // Thin regional stone inlay inside the existing four-spoke pavement.
  const d=north.width*.92;
  k.cyl(0,.1755,0,d,.005,d,mix.tone);
  k.cyl(0,.1785,0,d*.78,.005,d*.78,mix.ground);
 }
`;
assert.equal(current.split(addition).length,2);const original=current.replace(addition,''),mode=process.env.MZ_MEDALLION_MODE;
const H=b=>createHash('sha256').update(b).digest('hex'),typed=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
const encode=x=>JSON.stringify(x,(_,v)=>Object.is(v,-0)?'<-0>':v===undefined?'<undefined>':v);
const f32=a=>new Float32Array(a),same=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
if(!mode){
 test('two flush original-stock rows only in mixed ordinary city/garden virtual parks',()=>{
  for(const seed of [341873,99122]){
   const child=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,MZ_MEDALLION_MODE:m,MZ_MEDALLION_SEED:String(seed)},encoding:'utf8',maxBuffer:4*1024*1024}));
   const a=child('A'),b=child('B');assert.deepEqual(a.normalized,b.normalized);assert.equal(a.targets,2);assert.equal(b.targets,2);assert.equal(a.added,0);assert.equal(b.added,4);assert.equal(a.rng,b.rng);assert.equal(a.next,b.next);assert.deepEqual(a.treeOps,b.treeOps);
  }
 });
}else{
 assert(['A','B'].includes(mode));let seed=Number(process.env.MZ_MEDALLION_SEED),rng=0;
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/2**32;};
 const C=createRequire(import.meta.url)(process.env.MZ_PARK_PAVING_CANVAS??'@napi-rs/canvas');
 globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1);}};globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(v){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(v)).pathname),import.meta.url));}get src(){return super.src;}};
 const code=(mode==='A'?original:current).replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href));
 const {parkSites,gardenMix,parkNorthWalk}=await import('data:text/javascript;base64,'+Buffer.from(code).toString('base64'));
 installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
 const rows=[['city',18],['garden',36],['city',8],['wetland',32],['kids',18],['wood',18]].map(([kind,r],i)=>({id:i+101,key:'fictional-inlay-test/'+i,kind,name:'',r,center:[i*65,0],trees:[]}));
 const ground=(x,z)=>.00021*x-.00017*z,treeOps=[],materials=streetMaterials(T,contactTexture(T)),ctx={T,materials};
 // Controlled fixture only; the full production terrain/tree owner is
 // separately verified against the real packed catalog.
 materials.treeCover={nearPlant(...a){treeOps.push(['query',...a]);return false;},add(...a){treeOps.push(['add',...a]);return true;},shrub(...a){treeOps.push(['shrub',...a]);return true;}};
 const sites=parkSites(ctx,rows,ground),pose=new T.Object3D(),normalized=[];let targets=0,added=0;
 for(const s of sites){
  const m=gardenMix(s),selected=!!m&&(s.kind==='city'||s.kind==='garden'),parent=new T.Group(),model=s.build(ctx,parent,s,ground),root=parent.children[0];parent.updateMatrixWorld(true);
  const batch=root.children.find(q=>q.isInstancedMesh&&q.geometry===materials.round&&q.material===materials.shape);assert(batch&&batch.castShadow&&batch.receiveShadow&&batch.boundingSphere);
  const n=batch.count-(mode==='B'&&selected?2:0),oldSphere=[...batch.boundingSphere.center.toArray(),batch.boundingSphere.radius];
  if(selected){targets++;const width=parkNorthWalk(s.r).width,d=width*.92,oldTop=Math.fround(.142)+Math.fround(.066)/2,lower=[Math.fround(.1755)-Math.fround(.005)/2,Math.fround(.1755)+Math.fround(.005)/2],upper=[Math.fround(.1785)-Math.fround(.005)/2,Math.fround(.1785)+Math.fround(.005)/2];
   assert(d<width&&lower[0]<oldTop&&lower[1]>oldTop&&upper[0]<lower[1]&&upper[1]-oldTop<.006001);
   if(mode==='B'){assert.equal(batch.count,n+2);for(const [j,y,diam,tone]of [[0,.1755,d,m.tone],[1,.1785,d*.78,m.ground]]){pose.position.set(0,y,0);pose.rotation.set(0,0,0,'YXZ');pose.scale.set(diam,.005,diam);pose.updateMatrix();assert(same(batch.instanceMatrix.array.subarray((n+j)*16,(n+j+1)*16),f32(pose.matrix.elements)));assert(same(batch.instanceColor.array.subarray((n+j)*3,(n+j+1)*3),f32(new T.Color(tone).toArray())));}added+=2;}
  }
  const objects=[];root.traverse(o=>{if(!o.isMesh)return;const c=o===batch?n:o.count,ma=o===batch?o.instanceMatrix.array.subarray(0,n*16):o.instanceMatrix?.array,co=o===batch?o.instanceColor.array.subarray(0,n*3):o.instanceColor?.array;objects.push([o.uuid,o.geometry.uuid,o.material.uuid,c,o.visible,o.castShadow,o.receiveShadow,o.frustumCulled,o.matrix.elements,o.matrixWorld.elements,typed(ma),typed(co),typed(o.geometry.index?.array),Object.entries(o.geometry.attributes).map(([k,a])=>[k,typed(a.array)]),o.boundingSphere?[...o.boundingSphere.center.toArray(),o.boundingSphere.radius]:null]);});
  normalized.push([s.kind,s.r,selected,oldSphere,H(encode(objects)),H(encode([model.route.length,...Array.from({length:53},(_,j)=>model.route.at(j*model.route.length/53))]))]);
  model.dispose();parent.traverse(o=>{if(o.isInstancedMesh)o.dispose();});
 }
 console.log(JSON.stringify({targets,added,normalized,rng,next:Math.random(),treeOps}));
}
