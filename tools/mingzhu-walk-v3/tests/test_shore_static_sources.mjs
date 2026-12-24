// Sixteen old production construction calls, three deterministic 128² bitmaps.
// Keep each material/Texture independent; only the completed static Source is
// reused. Real Three stock allocator/refcount code, controlled GL not real GPU.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {test} from 'node:test';
import * as THREE from '../../../static/vendor/three/0.185.1/three.module.min.js';
const wd=fileURLToPath(new URL('../',import.meta.url)),read=f=>readFileSync(new URL('../'+f,import.meta.url),'utf8');
const rev=process.env.MZ_SHORE_BASE;
const swan='src/landmarks/swan/swan-lake.js',wet='src/landmarks/swan/swan-shore-life.js',run='src/landmarks/parks/nanyan-greenway.js';
const kitFiles=['src/landmarks/sams-north-plaza.js','src/landmarks/swan/swan-theatre-plaza.js','src/landmarks/parks/feicui-lake.js',
 'src/landmarks/parks/qingyuan-campus.js','src/landmarks/parks/nanyan-lake.js','src/landmarks/parks/wildlife-park.js','src/landmarks/parks/botanic-garden.js','src/landmarks/parks/pool-streets.js'];
const cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
const originalMaterial=`export function shoreMaterial(T,kind){
  if(kind==='stone')return applyFinish(T,new T.MeshStandardMaterial({color:0xcdccc1,side:T.DoubleSide,envMapIntensity:.42}),'outdoorPavers');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d'),image=g.createImageData(128,128);
  const base={sand:[205,184,140],wood:[157,133,102],grass:[120,141,95]}[kind];
  let seed=4931;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    seed=(seed*16807)%2147483647;
    const noise=(seed/2147483647-.5)*(kind==='grass'?48:26);
    const slow=Math.sin(x*.049+y*.098)*4+Math.sin(x*.153-y*.099)*3;
    const joint=kind==='wood'? (x%16===0||y===((x>>4)%2)*64?-35:Math.sin(x*1.88)*6):0;
    const i=(y*128+x)*4;
    for(let channel=0;channel<3;channel++)image.data[i+channel]=base[channel]+noise+slow+joint;
    image.data[i+3]=255;
  }
  g.putImageData(image,0,0);
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;
  return new T.MeshStandardMaterial({map:texture,roughness:.93,side:T.DoubleSide});
}
`;
const old=f=>rev?execFileSync('git',['show',rev+':tools/mingzhu-walk-v3/'+f],{cwd:wd,encoding:'utf8'}):f===swan?read(f).replace(cut(read(f),'// These three seeded bitmaps','function paintShore('),originalMaterial):read(f);
const moduleUrl=f=>process.env.MZ_SHORE_MODULES?pathToFileURL(resolve(process.env.MZ_SHORE_MODULES,f.split('/').at(-1))):new URL('../'+f,import.meta.url);
const {shoreMaterial,ringMesh}=await import(moduleUrl(swan));
const {applyFinish}=await import(moduleUrl('src/buildings/interior-finishes.js'));
const {pathLine,pathStrip}=await import(moduleUrl('src/landmarks/parks/feicui-lake.js'));
const {greenwayIds}=await import(moduleUrl(run));
const legacy=new Function('applyFinish',cut(old(swan),'export function shoreMaterial(','function paintShore(').replace('export function','function')+'return shoreMaterial;')(applyFinish);
const namespace=extra=>({...THREE,triangulate:flat=>THREE.ShapeUtils.triangulateShape(Array.from({length:flat.length/2},(_,i)=>new THREE.Vector2(flat[2*i],flat[2*i+1])),[]).flat(),...extra});
const created=[];
let failCanvas=false;
let pixelWrites=0;
const actualCanvas=process.env.MZ_SHORE_NATIVE_CANVAS?createRequire(import.meta.url)(process.env.MZ_SHORE_NATIVE_CANVAS):null;
function canvas(){
 if(failCanvas){failCanvas=false;throw Error('controlled canvas unavailable');}
 if(actualCanvas){
  const c=actualCanvas.createCanvas(1,1);created.push(c);return c;
 }
 const c={width:1,height:1};
 let stored=null;
 const g={canvas:c,fillRect(){},createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
  putImageData(d){stored=new Uint8ClampedArray(d.data);if(c.width===128&&c.height===128)pixelWrites++;},
  getImageData:(_x,_y,w,h)=>({data:stored??new Uint8ClampedArray(w*h*4)})};
 c.getContext=()=>g;created.push(c);return c;
}
globalThis.document={createElement:n=>{assert.equal(n,'canvas');return canvas();}};
globalThis.Image=class extends EventTarget{complete=false;naturalWidth=0;naturalHeight=0;decode(){return new Promise(()=>{});}};
const digest=a=>createHash('sha256').update(Buffer.from(a.buffer,a.byteOffset,a.byteLength)).digest('hex');
const shadeHash=tex=>digest(tex.image.getContext('2d').getImageData(0,0,128,128).data);
const staticCanvasCount=start=>created.slice(start).filter(c=>c.width===128&&c.height===128).length;
const fixedMaterial=decl=>read(kitFiles[decl.file]).split('\n').find(line=>line.includes(decl.marker));
function declared(T,factory,index,marker,name,tail=''){
 const line=fixedMaterial({file:index,marker});
 assert(line,marker);
 return new Function('T','ctx','shoreMaterial',line+'\n'+tail+'\nreturn '+name+';')(T,{T},factory);
}
function lakeSandWood(T,factory,ground){
 const root=new T.Group(),map=JSON.parse(read('src/assets/swan-map.json'));
 const plankRing=new Function(cut(read(swan),'function plankRing(','// These three seeded bitmaps')+'return plankRing;')();
 const paintShore=new Function('shoreMaterial','ringMesh',cut(read(swan),'function paintShore(','// North civic lawn')+'return paintShore;')(factory,ringMesh);
 const build=new Function('T','root','map','ground','plankRing','paintShore',
  cut(read(swan),'  const beach=map.outer.slice(103,119);',"  paintShore(T,root,ground,'grass',[plankRing(dryEdge")+'return {sandSurface,beach};');
 const {sandSurface,beach}=build(T,root,map,ground,plankRing,paintShore);
 assert.equal(root.children.length,2);
 new Function('wetSand','T','root','ground','beach','sandSurface','wetSand(T,root,ground,beach,sandSurface.material);')(
  new Function(cut(read(wet),'function wetSand(','function tvPlaza(')+'return wetSand;')(),T,root,ground,beach,sandSurface);
 const transition=root.children[2];assert.equal(transition.material.map,sandSurface.material.map);assert(transition.material.vertexColors);assert.equal(transition.material.roughness,.78);
 return {root,sand:sandSurface.material,wood:root.children[1].material};
}
function nanyanSand(T,factory,ground){
 const root=new T.Group(),data=JSON.parse(read('src/assets/nanyan-map.json')),points=greenwayIds.flatMap((id,i)=>data.trails[id][1].slice(i?1:0)),s=read(run);
 const off=new Function(s.split('\n').find(l=>l.startsWith('const shift='))+cut(s,'function offset(','function findLayBy(')+'return offset;')();
 const road=pathLine(off(points,-1.71)),colors=new Function(s.split('\n').find(l=>l.startsWith('const colors='))+'return colors;')();
 new Function('T','root','ground','colors','run','shoreMaterial','pathStrip',cut(s,'  for(const [i,[label,shade]] of colors.entries()){','  for(const lane of '))(T,root,ground,colors,road,factory,pathStrip);
 assert.equal(root.children.length,5);
 return {root,materials:root.children.map(m=>m.material),colors};
}
function produce(T,factory,ground){
 const all=[],roots=[],add=(role,kind,mat)=>all.push({role,kind,mat});
 // Actual original one-shot construction ordering from integration.js:
 // Sam's lawn; Swan beach, park, boardwalk + theatre; Feicui; Qingyuan;
 // Nanyan lake + its five-colour run; zoo, Botanic and Pool courtyards.
 add('Sam gardens','grass',declared(T,factory,0,"const grass=shoreMaterial(T,'grass')",'grass'));
 const meadow=new Function('T','shoreMaterial',read(swan).split('\n').find(l=>l.includes("const meadow=shoreMaterial(T,'grass')"))+'return meadow;')(T,factory);
 add('Swan meadow','grass',meadow);
 const lake=lakeSandWood(T,factory,ground);roots.push(lake.root);
 add('Swan beach','sand',lake.sand);add('Swan boardwalk','wood',lake.wood);
 add('Theatre two bridges','wood',declared(T,factory,1,"wooden=shoreMaterial(T,'wood')",'wooden',"wooden.color.set('#c4b8aa');"));
 add('Feicui bridge','wood',declared(T,factory,2,"deck=shoreMaterial(T,'wood')",'deck'));
 add('Qingyuan grass','grass',declared(T,factory,3,"grass=shoreMaterial(T,'grass')",'grass'));
 add('Nanyan deck','wood',declared(T,factory,4,"wood=shoreMaterial(T,'wood')",'wood'));
 const track=nanyanSand(T,factory,ground);roots.push(track.root);
 for(const [i,m]of track.materials.entries())add('Nanyan '+track.colors[i][0],'sand',m);
 add('Zoo turf','grass',declared(T,factory,5,"turf=shoreMaterial(T,'grass')",'turf'));
 add('Botanic deck','wood',declared(T,factory,6,"wood=shoreMaterial(T,'wood')",'wood'));
 add('Pool courtyard lawn','grass',declared(T,factory,7,"lawn=shoreMaterial(ctx.T,'grass')",'lawn'));
 assert.equal(all.length,16);
 return {all,roots,track};
}
const flat=()=>.3,grade=(x,z)=>Math.sin(x*.031)*.15+Math.cos(z*.042)*.21;
const pair=()=>{
 const T=namespace();
 const startA=created.length,A=produce(T,legacy,grade),countA=staticCanvasCount(startA);
 const startB=created.length,B=produce(T,shoreMaterial,grade),countB=staticCanvasCount(startB);
 assert.deepEqual([countA,countB],[16,3]);
 return {T,A,B,countA,countB};
};
const sampler=['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy','internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY','unpackAlignment','colorSpace'];
function describe(m){
 const t=m.map;t.updateMatrix();
 return {material:m.type,color:m.color.toArray(),roughness:m.roughness,side:m.side,vertexColors:m.vertexColors,map:t.constructor.name,
  params:sampler.map(k=>t[k]??null),repeat:t.repeat.toArray(),matrix:t.matrix.toArray(),
  uv:[[-.32,.16],[12.42,8.61],[.014,.123],[-1.01,-.99]].map(v=>t.transformUv(new THREE.Vector2(...v)).toArray()),
  pixels:shadeHash(t)};
}
function snapshot(root){
 const out=[];root.traverse(m=>{
  if(!m.isMesh)return;
  out.push({name:m.name,material:describe(m.material),attrs:Object.fromEntries(Object.entries(m.geometry.attributes).map(([k,v])=>[k,digest(v.array)])),
   index:digest(m.geometry.index.array),shadow:[m.castShadow,m.receiveShadow],visible:m.visible});
 });return out;
}
let suite;
test('all sixteen actual owner allocations retain independent textures/materials, original RGB tints, repeat/UV and exactly three immutable 128² pixel recipes',()=>{
 suite=pair();
 const {A,B}=suite;
 assert.equal(new Set(A.all.map(v=>v.mat.map.source)).size,16);
 assert.equal(new Set(B.all.map(v=>v.mat.map.source)).size,3);
 assert.equal(new Set(B.all.map(v=>v.mat)).size,16);assert.equal(new Set(B.all.map(v=>v.mat.map)).size,16);
 assert.equal(new Set(B.all.map(v=>v.mat.map.matrix)).size,16);assert.equal(new Set(B.all.map(v=>v.mat.map.repeat)).size,16);
 assert(B.all.every(v=>v.mat.map.version===1&&v.mat.map.source.version===1));
 assert.deepEqual(B.all.map(v=>[v.role,v.kind,describe(v.mat)]),A.all.map(v=>[v.role,v.kind,describe(v.mat)]));
 assert.deepEqual(['grass','wood','sand'].map(k=>B.all.filter(v=>v.kind===k).length),[5,5,6]);
 assert.equal(new Set(B.track.materials.map(m=>m.color.getHex())).size,5);
 for(const kind of ['grass','wood','sand']){
  const rows=B.all.filter(v=>v.kind===kind);
  assert(rows.every(v=>v.mat.map.source===rows[0].mat.map.source));
 }
 console.log('old/new actual construction calls',suite.countA,suite.countB,'RGBA SHA',Object.fromEntries(['grass','wood','sand'].map(k=>[k,shadeHash(B.all.find(v=>v.kind===k).mat.map)])));
});
test('actual Swan beach/boardwalk/wet gradient and five Nanyan map track strip geometries, shadows, material settings and cloned wet map exactly preserved',()=>{
 const {A,B}=suite??pair();
 assert.deepEqual(B.roots.map(snapshot),A.roots.map(snapshot));
});
function cache(){
 assert.equal(THREE.REVISION,'185');
 const webgl=readFileSync(new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url),'utf8');
 const dispose=cut(webgl,'function U(e){const t=e.target;t.removeEventListener("dispose",U)','function w(t)');
 const release=cut(webgl,'function I(t){const n=r.get(t);e.deleteTexture(n.__webglTexture)','let N=0;');
 const init=cut(webgl,'function z(t,n){let i=!1;void 0===t.__webglInit','function k(e,t,n){');
 assert.match(webgl,/const c=z\(t,n\),d=n.source;i.bindTexture\(l,t.__webglTexture,e.TEXTURE0\+s\);const u=r.get\(d\);if\(d.version!==u.__version\|\|!0===c\)/);
 const props=new WeakMap(),sources=new WeakMap(),live=new Set(),stats={memory:{textures:0}};
 const R={get(o){if(!props.has(o))props.set(o,{});return props.get(o);},remove:o=>props.delete(o)};
 let creates=0,deletes=0,uploads=0;
 const gl={createTexture(){const h={id:++creates};live.add(h);return h;},deleteTexture(h){assert(live.delete(h));deletes++;}};
 const bindings=new Function('e','r','_','s','u','m',dispose+release+init+'return {z,U};')(gl,R,sources,stats,new WeakMap(),new WeakMap());
 return {
  use(t){const p=R.get(t);if(t.version>0&&p.__version!==t.version){const c=bindings.z(p,t),d=t.source,u=R.get(d);if(d.version!==u.__version||c===true){uploads++;u.__version=d.version;}p.__version=t.version;}return p.__webglTexture;},
  state:()=>({creates,deletes,uploads,live:live.size,textures:stats.memory.textures}),
  refs(t){const p=R.get(t);return sources.get(t.source)?.[p.__cacheKey]?.usedTimes??0;}
 };
}
test('pinned genuine Three r185 cache key/ref counts, dispose/re-entry, sampler negative control and complete release using real textures and controlled GL counters',()=>{
 const {T,A,B}=suite??pair(),a=cache(),b=cache(),at=A.all.map(v=>v.mat.map),bt=B.all.map(v=>v.mat.map);
 const ah=at.map(t=>a.use(t)),bh=bt.map(t=>b.use(t));
 assert.equal(new Set(ah).size,16);assert.equal(new Set(bh).size,3);
 assert.deepEqual(a.state(),{creates:16,deletes:0,uploads:16,live:16,textures:16});
 assert.deepEqual(b.state(),{creates:3,deletes:0,uploads:3,live:3,textures:3});
 assert.deepEqual(B.all.map(v=>b.refs(v.mat.map)),B.all.map(v=>v.kind==='sand'?6:5));
 console.log('actual renderer allocator controlled GL A/B',a.state(),b.state());
 const grass=bt[0],source=grass.source,sv=source.version;
 grass.dispose();assert.equal(b.refs(bt[1]),4);assert.equal(b.state().deletes,0);
 // Represent the old owner unloading; re-enter via the real factory obtains
 // its own new Texture and keeps the others alive with no regeneration.
 const start=created.length,next=shoreMaterial(T,'grass').map;
 assert.equal(staticCanvasCount(start),0);assert.notEqual(next,grass);assert.equal(next.source,source);assert.equal(source.version,sv);
 assert.equal(b.use(next),bh[0]);assert.equal(b.refs(bt[1]),5);assert.equal(b.state().uploads,3);
 const incompatible=new T.CanvasTexture(source.data);incompatible.source=source;incompatible.colorSpace=grass.colorSpace;incompatible.wrapS=incompatible.wrapT=1000;incompatible.anisotropy=4;incompatible.magFilter=T.NearestFilter;
 assert.notEqual(b.use(incompatible),bh[0]);assert.equal(b.state().creates,4);incompatible.dispose();
 next.dispose();for(const t of bt.slice(1))t.dispose();for(const t of at)t.dispose();
 assert.equal(a.state().live,0);assert.equal(b.state().live,0);
 assert.equal(a.state().deletes,16);assert.equal(b.state().deletes,4);
 // Reopen after *all* owners disposed: the static source is still valid but
 // the renderer allocates a fresh resource normally (no live GPU retained).
 const reopened=shoreMaterial(T,'grass').map;assert.equal(reopened.source,source);assert.equal(staticCanvasCount(start),0);
 assert.notEqual(b.use(reopened),bh[0]);assert.equal(b.state().creates,5);assert.equal(b.state().uploads,5);reopened.dispose();
 assert.equal(b.state().live,0);console.log('controlled complete dispose + normal reopen/close A/B',a.state(),b.state());
});
test('failed canvas and failed material do not publish incomplete cached sources; distinct Three owners and stone unaffected',()=>{
 let T=namespace(),start=created.length;
 failCanvas=true;assert.throws(()=>shoreMaterial(T,'sand'),/controlled canvas unavailable/);
 const aa=shoreMaterial(T,'sand'),bb=shoreMaterial(T,'sand');assert.equal(staticCanvasCount(start),1);assert.equal(aa.map.source,bb.map.source);
 let failMat=true;
 class Flaky extends THREE.MeshStandardMaterial{constructor(...a){if(failMat){failMat=false;throw Error('controlled material unavailable');}super(...a);}}
 T=namespace({MeshStandardMaterial:Flaky});start=created.length;
 assert.throws(()=>shoreMaterial(T,'wood'),/controlled material unavailable/);
 const c=shoreMaterial(T,'wood'),d=shoreMaterial(T,'wood');assert.equal(staticCanvasCount(start),2);assert.equal(c.map.source,d.map.source);
 assert.notEqual(c.map.source,aa.map.source);
 const T2=namespace(),e=shoreMaterial(T2,'wood');assert.notEqual(e.map.source,c.map.source);
 const oldStone=legacy(T2,'stone'),newStone=shoreMaterial(T2,'stone');
 assert.notEqual(oldStone,newStone);assert.equal(oldStone.map,newStone.map);assert.notEqual(newStone.map.source,e.map.source);
 assert.equal(oldStone.roughness,newStone.roughness);assert.equal(oldStone.envMapIntensity,newStone.envMapIntensity);
 assert.deepEqual(oldStone.color.toArray(),newStone.color.toArray());
});
test('the previous local pixel seed and native Texture/material UUID allocation stream are unchanged; only private Source sharing differs',()=>{
 const kinds=(suite??pair()).A.all.map(v=>v.kind);
 function counted(factory){
  const orig=Math.random;let seed=4871,randomCalls=0;
  Math.random=()=>{randomCalls++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  try{
   const T=namespace(),m=kinds.map(kind=>factory(T,kind));
   return {randomCalls,textureUUIDs:m.map(v=>v.map.uuid),materialUUIDs:m.map(v=>v.uuid),next:Math.random()};
  }finally{Math.random=orig;}
 }
 assert.deepEqual(counted(shoreMaterial),counted(legacy));
});
test('source unchanged outside exact finished bitmap factory, route/collision/material owner and dynamic water/textures untouched',()=>{
 if(!rev)return;
 const s=read(swan);assert.equal(s.replace(cut(s,'// These three seeded bitmaps','function paintShore('),originalMaterial),old(swan));
 for(const f of [...kitFiles,wet,run,'src/core/integration.js','src/environment/water-surface.js','src/rendering/texture-image.js','src/world/city-props.js',
 'src/buildings/interior-finishes.js'])assert.equal(read(f),old(f),f);
});
