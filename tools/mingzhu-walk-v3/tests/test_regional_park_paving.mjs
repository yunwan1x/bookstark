// Existing virtual regional park paving only. Real source construction and
// stock materials; optional packed catalog, controlled test terrain, no GL.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createHash} from 'node:crypto';
import * as T from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {expandMap} from '../src/world/map-paths.js';
import {installDistricts,heldPlot} from '../src/world/district-mods.js';
import {randomStream} from '../src/core/city-simulation.js';
import {streetMaterials} from '../src/world/community-street.js';
import {contactTexture} from '../src/environment/atmosphere.js';

const url=new URL('../src/world/regional-park.js',import.meta.url);
const current=readFileSync(url,'utf8');
const oldLine=" const paving=mix&&kind!=='wetland'&&mix.edging===1?mix.ground:original;";
const newLine=" const paving=mix&&kind!=='wetland'&&(mix.edging===1||(mix.edging===2&&(kind==='city'||kind==='garden')))?mix.ground:original;";
assert.equal(current.split(newLine).length,2);
const old=current.replace(newLine,oldLine),mode=process.env.MZ_PARK_PAVING_MODE;
const imported=s=>import('data:text/javascript;base64,'+Buffer.from(s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href))).toString('base64'));
const H=x=>createHash('sha256').update(x).digest('hex'),bytes=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
const enc=x=>JSON.stringify(x,(_,v)=>Object.is(v,-0)?'<-0>':v===undefined?'<undefined>':v);
const eq=(a,b)=>a.length===b.length&&a.every((v,i)=>Object.is(v,b[i]));
const selected=(s,m)=>Boolean(m&&m.edging===2&&(s.kind==='city'||s.kind==='garden'));

if(!mode){
 test('reuse district stone on precisely the existing ordinary park paths, preserving every other instance and the original owner',()=>{
  const result=[];
  for(const seed of [247901,785423]){
   const child=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{env:{...process.env,MZ_PARK_PAVING_MODE:m,MZ_PARK_PAVING_SEED:String(seed)},encoding:'utf8',maxBuffer:8*1024*1024}));
   const a=child('A'),b=child('B');
   assert.deepEqual(a.normalized,b.normalized);
   assert.deepEqual(a.config,b.config);
   assert.equal(a.rng,b.rng);assert.equal(a.next,b.next);assert.equal(a.treeWitness,b.treeWitness);
   assert.equal(a.changed,0);assert.equal(b.changed,b.targets*56);
   assert.equal(a.targets,b.targets);assert(a.targets>0&&b.controls>=5);
   if(process.env.MZ_PARK_PAVING_PACKED){assert.equal(b.targets,110);assert.equal(b.changed,6160);assert.equal(b.config.count,463);}
   result.push({seed,targets:b.targets,controls:b.controls,changed:b.changed,originalFineEdges:b.targets*52,normalized:b.normalized.length,config:b.config.count,rng:b.rng,next:b.next});
  }
  console.log(JSON.stringify({results:result}));
 });
}else{
 assert(['A','B'].includes(mode));
 let seed=Number(process.env.MZ_PARK_PAVING_SEED),rng=0;
 Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const C=createRequire(import.meta.url)(process.env.MZ_PARK_PAVING_CANVAS??'@napi-rs/canvas');
 for(const f of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'])C.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/'+f,'Noto Sans CJK SC');
 globalThis.document={createElement(n){assert.equal(n,'canvas');return C.createCanvas(1,1);}};
 globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(v){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(v)).pathname),import.meta.url));}get src(){return super.src;}};
 const mod=await imported(mode==='A'?old:current);
 const packed=process.env.MZ_PARK_PAVING_PACKED;
 let parks;
 if(packed){
  const part=n=>execFileSync('unzip',['-p',packed,n],{maxBuffer:64*1024*1024});
  const d=JSON.parse(part('assets/district.json'));const data=expandMap(d,new Uint8Array(part('assets/'+d.pathFile))).infill;
  installDistricts(data.districts);parks=data.regional.parks;assert.equal(parks.length,463);
 }else{
  installDistricts({tile:160,palette:[],tiles:[],context:{step:10,origin:[-1000,-1000],holds:[],n:200}});
  // Deliberately fictional fixtures, not actual site locations.
  parks=['city','garden','kids','wetland','theme'].flatMap((kind,i)=>Array.from({length:32},(_,j)=>({id:i*32+j,key:'test/'+kind+'/'+j,kind,name:'',r:18+j%2*14,center:[i*22,j*3],trees:[]})));
  parks.push({id:901,key:'protected-control',kind:'city',name:'',r:32,center:[3000,3000],trees:[]});
 }
 const scene=new T.Scene(),materials=streetMaterials(T,contactTexture(T)),treeOps=[];
 // Test the original registration contract without loading unrelated tree
 // renderers. Actual production terrain/tree owners are covered by packed QA.
 materials.treeCover={nearPlant(...a){treeOps.push(['query',...a]);return false;},add(...a){treeOps.push(['add',...a]);return true;},shrub(...a){treeOps.push(['shrub',...a]);return true;}};
 const ground=(x,z)=>.00031*x-.00048*z+Math.sin(x*.03)*.11;
 const ctx={T,materials,makePerson(){assert.fail('No character creation in static virtual park regression');}};
 const sites=mod.parkSites(ctx,parks,ground),mixes=sites.map(mod.gardenMix);
 const all=sites.map((s,i)=>({s,m:mixes[i],i})),targets=all.filter(({s,m})=>selected(s,m));
 const choose=f=>{const v=all.find(f);assert(v);return v;};
 const controls=[choose(({s,m})=>s.kind==='kids'&&m?.edging===2),choose(({s,m})=>s.kind==='city'&&m?.edging===0),choose(({s,m})=>s.kind==='city'&&m?.edging===1),choose(({s,m})=>s.kind==='wetland'&&m?.edging===2),choose(({s,m})=>s.kind==='city'&&!m&&heldPlot(s.x-s.r,s.z-s.r,s.x+s.r,s.z+s.r))];
 const config={count:sites.length,digest:H(enc(all.map(({s,m})=>[s.kind,s.r,s.door,s.entries,s.group,s.range,s.streetRange,s.airRange,s.title,m])))};
 const normalized=[],pose=new T.Object3D(),color=new T.Color();
 const f32=x=>new Float32Array(x),tone=x=>{color.set(x);return f32([color.r,color.g,color.b]);};
 function matrix(x,z,X,Z,w,h){pose.position.set((x+X)/2,h,(z+Z)/2);pose.rotation.set(0,Math.atan2(X-x,Z-z),0,'YXZ');pose.scale.set(w,.066,Math.hypot(X-x,Z-z)+.12);pose.updateMatrix();return f32(pose.matrix.elements);}
 const geos=new WeakMap(),textures=new WeakMap(),mats=new WeakMap();
 function geo(g){if(!g)return null;if(!geos.has(g))geos.set(g,[g.uuid,g.type,bytes(g.index?.array),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,bytes(a.array)])]);return geos.get(g);}
 function tex(t){if(!t)return null;if(!textures.has(t)){const a=t.image,c=a?.getContext?.('2d');textures.set(t,[t.uuid,t.source?.uuid,t.colorSpace,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy,a?.width,a?.height,c?bytes(c.getImageData(0,0,a.width,a.height).data):null]);}return textures.get(t);}
 function material(m){if(!m)return null;if(!mats.has(m))mats.set(m,[m.uuid,m.type,m.color?.toArray(),m.roughness,m.metalness,m.side,m.opacity,m.transparent,m.depthWrite,m.alphaTest,m.toneMapped,tex(m.map),tex(m.normalMap),tex(m.roughnessMap),tex(m.bumpMap)]);return mats.get(m);}
 let changed=0;
 for(const {s,m,i} of [...targets,...controls]){
  const run=rng,rb=randomStream(s.key),original=s.kind==='wetland'?'#8a5b3e':rb()<.4?'#cdb598':'#c3bfae';
  const oldPaving=m&&s.kind!=='wetland'&&m.edging===1?m.ground:original;
  const wanted=mode==='B'&&selected(s,m)?m.ground:oldPaving;
  const parent=new T.Group(),model=s.build(ctx,parent,s,ground),base=parent.children[0];scene.add(parent);parent.updateMatrixWorld(true);
  const batch=base.children.find(o=>o.isInstancedMesh&&o.geometry===materials.unit&&o.material===materials.shape);assert(batch);
  const ar=batch.instanceMatrix.array,co=batch.instanceColor.array,expected=[],edges=[],route=model.route,north=mod.parkNorthWalk(s.r);
  for(let j=0;j<52;j++){
   const [u,v]=route.point(route.length*j/52),[U,V]=route.point(route.length*(j+1)/52);
   expected.push(matrix(u,v,U,V,north.loopWidth,.108));
   if(m?.edging===2)edges.push(matrix(u*.89,v*.89,U*.89,V*.89,.18,.149));
   if(j%13===0)expected.push(matrix(0,0,u,v,north.width,north.centreHeight));
  }
  function find(list,c){return list.map(a=>{const rows=[];for(let j=0;j<batch.count;j++)if(eq(ar.subarray(j*16,j*16+16),a))rows.push(j);assert.equal(rows.length,1);const j=rows[0];assert(eq(co.subarray(j*3,j*3+3),tone(c)));return j;});}
  const rows=find(expected,wanted),edgeRows=edges.length?find(edges,m.tone):[];
  assert.equal(new Set(rows).size,56);assert.equal(new Set(edgeRows).size,edges.length);assert(rows.every(j=>!edgeRows.includes(j)));
  const normalizedColor=new Float32Array(co);
  for(const j of rows){if(!eq(co.subarray(j*3,j*3+3),tone(oldPaving)))changed++;normalizedColor.set(tone(oldPaving),j*3);}
  function snap(){parent.updateMatrixWorld(true);const out=[];parent.traverse(o=>out.push([o.uuid,o.name,o.type,o.visible,o.castShadow,o.receiveShadow,o.renderOrder,o.position.toArray(),o.quaternion.toArray(),o.scale.toArray(),o.matrixWorld.elements,geo(o.geometry),material(o.material),o.count,bytes(o.instanceMatrix?.array),bytes(o===batch?normalizedColor:o.instanceColor?.array),o.boundingSphere?[o.boundingSphere.center.toArray(),o.boundingSphere.radius]:null]));return H(enc(out));}
  const before=snap();model.update(17.25,{x:s.x,z:s.z,flight:true});const after=snap();
  normalized.push([i,s.kind,m?.edging,rows,edgeRows,route.length,[0,.19,.53,.99].map(q=>route.at(q*route.length)),before,after,rng-run]);
  model.dispose();parent.traverse(o=>{if(o.isInstancedMesh)o.dispose();});parent.removeFromParent();
 }
 console.log(enc({targets:targets.length,controls:controls.length,changed,normalized,config,treeWitness:H(enc(treeOps)),rng,next:Math.random()}));
}
