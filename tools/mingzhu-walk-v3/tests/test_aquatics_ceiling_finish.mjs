// Only the existing virtual hall's non-arena ceiling row may change batch.
// Use actual source owners and r187 stock meshes, camera, texture rasters and
// genuine production characters. Each A/B comparison has a fresh process.
// This is a Native component/camera test, not a real facility plan or GL image.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),url=new URL('../src/landmarks/venues/aquatics-room.js',import.meta.url),source=readFileSync(url,'utf8');
const edits=[
 ["  k.finishBox(cladding,(left+right)*.5,height+.19,mid,right-left+.45,.36,depth+.21,arena?'#a4b6b6':'#d3dcd1');","  const roof=()=>k.finishBox(arena?cladding:interiorFinish(v.T,'acoustic'),(left+right)*.5,height+.19,mid,right-left+.45,.36,depth+.21,arena?'#a4b6b6':'#d3dcd1');\n  if(arena)roof();"],
 ["}\n\nfunction trainingAnnex(v,k,ceramic,metal){","  return arena?null:roof;\n}\n\nfunction trainingAnnex(v,k,ceramic,metal){"],
 ["  hallFitout(v,k,ceramic,metal,arena);","  const roof=hallFitout(v,k,ceramic,metal,arena);"],
 ["  lobbyFitout(v,k,ceramic,metal,arena);","  lobbyFitout(v,k,ceramic,metal,arena);\n  roof?.();"]
];
let original=source;for(const [a,b]of edits){assert.equal(original.split(b).length,2);original=original.replace(b,a);}
const mode=process.env.MZ_CEILING_MODE;
if(!mode){
 test('reuse the already initialized acoustic batch for the single existing roof and preserve all other rows and frustum counts',()=>{
  const results=[];
  for(const seed of [17723,41226])for(const venue of ['park','arena']){
   const child=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{encoding:'utf8',maxBuffer:16*1024*1024,env:{...process.env,MZ_CEILING_MODE:m,MZ_CEILING_VENUE:venue,MZ_CEILING_SEED:String(seed)}}));
   const a=child('A'),b=child('B');
   if(venue==='arena')assert.deepEqual(a,b);
   else{
    for(const key of ['frames','resourceCounts','resourceIDs','rng','next','clearGrid','map','prompt','position','dispose','frustumCounts'])assert.deepEqual(a[key],b[key],key);
    assert.equal(a.target.material,'Interior finish / concrete');assert.equal(b.target.material,'Interior finish / acoustic');
    assert.equal(a.target.index,6);assert.equal(a.target.count,7);assert.equal(b.target.index,1);assert.equal(b.target.count,2);
    assert.equal(a.target.geometry,b.target.geometry);assert.equal(a.target.matrix,b.target.matrix);assert.equal(a.target.color,b.target.color);
    for(const [i,old]of a.frusta.entries()){const now=b.frusta[i];assert.equal(old.length,now.length);for(const [j,x]of old.entries()){
     const y=now[j],isRoofBin=x.uuid===a.target.owner||x.uuid===b.target.owner;
     assert.equal(x.uuid,y.uuid);assert.equal(x.visible,y.visible);assert.equal(x.material,y.material);assert.equal(x.tri,y.tri);
     if(!isRoofBin)assert.deepEqual(x,y);
     else{assert.equal(x.count+(x.uuid===a.target.owner?-1:1),y.count);assert(x.visible&&y.visible);}
    }}
   }
   results.push({seed,venue,objects:a.frames[0].objects,resources:a.resourceCounts,rng:a.rng,frusta:a.frustumCounts,onlyTarget:venue==='park'?[a.target.material,b.target.material,a.target.matrix,a.target.color]:null});
  }
  console.log(JSON.stringify({results}));
 });
}else{
 assert(['A','B'].includes(mode));const venue=process.env.MZ_CEILING_VENUE;assert(['park','arena'].includes(venue));let seed=Number(process.env.MZ_CEILING_SEED),rng=0;Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const native=createRequire(import.meta.url)('@napi-rs/canvas');for(const f of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'])assert(native.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/'+f,'Noto Sans CJK SC'));
 const pending=[];globalThis.document={createElement(tag){assert.equal(tag,'canvas');return native.createCanvas(1,1);}};globalThis.Path2D=native.Path2D;
 globalThis.Image=class extends native.Image{set src(v){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(v)).pathname),import.meta.url));}get src(){return super.src;}decode(){const p=super.decode();pending.push(p);return p;}};
 const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js'),cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
 const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)'),ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
 const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return {...__mzTHREE,Bone:Jr,Skeleton:Bee,SkinnedMesh:Ree,Uint16BufferAttribute:sr,FogExp2:En,Frustum:oi};')(()=>{throw Error('No GL renderer in Native owner test');});
 assert.equal(new T.CanvasTexture(native.createCanvas(1,1)).source.isTextureSource,true);
 const abs=s=>s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href));
 const {aquaticsRoom}=await import('data:text/javascript;base64,'+Buffer.from(abs(mode==='A'?original:source)).toString('base64'));
 const {indoorView}=await import('../src/ui/camera-modes.js'),{streetMaterials}=await import('../src/world/community-street.js'),{contactTexture}=await import('../src/environment/atmosphere.js'),{createCharacterFactory}=await import('../src/characters/characters.js'),{loadCitySurfaces,citySurfaceUniforms}=await import('../src/rendering/city-surfaces.js'),{randomStream}=await import('../src/core/city-simulation.js');
 loadCitySurfaces(T);for(let i=0;!citySurfaceUniforms.mzCityAtlasReady.value&&i<120;i++)await new Promise(r=>setTimeout(r,25));assert.equal(citySurfaceUniforms.mzCityAtlasReady.value,1);
 const actors=createCharacterFactory(T,{faceRandom:randomStream('aquatics-ceiling-test-faces'),bagRandom:randomStream('aquatics-ceiling-test-bags')});await actors.ready;
 const materials=streetMaterials(T,contactTexture(T)),entry={key:venue==='park'?'visit-nanyanPool':'visit-poolSouthAccess',kind:'pool',name:'虚拟观摩场馆'},room=aquaticsRoom(T,materials,entry,actors),view=indoorView(T,actors);await Promise.all(pending);await Promise.resolve();
 const H=x=>createHash('sha256').update(x).digest('hex'),typed=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null,enc=v=>JSON.stringify(v,(_,x)=>typeof x==='number'&&Object.is(x,-0)?'$negativeZero':x===undefined?'$undefined':x);
 const resources={geometry:new Set,material:new Set,texture:new Set},gCache=new WeakMap,mCache=new WeakMap,tCache=new WeakMap;
 const tex=t=>{if(!t)return null;if(!tCache.has(t)){resources.texture.add(t);const i=t.image,c=i?.getContext?.('2d');tCache.set(t,[t.uuid,t.source?.uuid,t.name,t.colorSpace,t.wrapS,t.wrapT,t.minFilter,t.magFilter,t.anisotropy,t.flipY,i?.width,i?.height,c?typed(c.getImageData(0,0,i.width,i.height).data):null]);}return tCache.get(t);};
 const geo=g=>{if(!g)return null;if(!gCache.has(g)){resources.geometry.add(g);gCache.set(g,[g.uuid,g.type,typed(g.index?.array),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,typed(a.array)])]);}return gCache.get(g);};
 const mat=m=>{if(!m)return null;if(Array.isArray(m))return m.map(mat);if(!mCache.has(m)){resources.material.add(m);mCache.set(m,[m.uuid,m.type,m.name,m.color?.toArray(),m.roughness,m.metalness,m.opacity,m.transparent,m.depthWrite,m.side,m.vertexShader,m.fragmentShader,tex(m.map),tex(m.bumpMap),tex(m.roughnessMap)]);}return mCache.get(m);};
 const M=new T.Matrix4(),look={pan:0,nod:0,free:false,zoom:1},frames=[],frusta=[],frustumCounts=[];let scene,target=null,camera,measure=false,t=3.25;
 function snapshot(s){s.updateMatrixWorld(true);s.traverse(o=>o.skeleton?.update());const rows=[];let roof=null;
  s.traverse(o=>{const row=[o.uuid,o.name,o.type,o.visible,typed(Float64Array.from(o.matrixWorld.elements)),o.castShadow,o.receiveShadow,geo(o.geometry),mat(o.material),typed(o.skeleton?.boneMatrices)];
   if(o.isInstancedMesh){const parts=[];for(let i=0;i<o.count;i++){o.getMatrixAt(i,M);const color=o.instanceColor?.array.subarray(i*3,i*3+3),item=[typed(Float32Array.from(M.elements)),typed(color)];if(venue==='park'&&Math.abs(M.elements[13]-9.56)<1e-5&&Math.abs(M.elements[0]-47.45)<2e-5){assert(!roof);roof={owner:o.uuid,index:i,count:o.count,material:o.material.name,geometry:o.geometry.uuid,matrix:item[0],color:item[1]};}else parts.push(item);}row.push(parts);}
   rows.push(row);
  });if(roof){if(target)assert.deepEqual(target,roof);target=roof;}frames.push({objects:rows.length,sha:H(enc(rows))});}
 function frustum(s,cam){const q=new T.Frustum().setFromProjectionMatrix(new T.Matrix4().multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse),cam.coordinateSystem),rows=[];
  s.traverseVisible(o=>{if(!o.isMesh||!o.geometry||!o.material)return;const sphere=o.boundingSphere??o.geometry.boundingSphere;const visible=(!o.frustumCulled||o.intersectsFrustum(q))&&o.material.visible!==false;rows.push({uuid:o.uuid,material:o.material.uuid,count:o.isInstancedMesh?o.count:1,tri:(o.geometry.index?.count??o.geometry.attributes.position.count)/3,visible,sphere:sphere?[sphere.center.toArray(),sphere.radius]:null});});
  frusta.push(rows);frustumCounts.push({draw:rows.filter(r=>r.visible).length,tri:rows.filter(r=>r.visible).reduce((x,r)=>x+r.count*r.tri,0)});
  assert(new T.Vector3(0,-.089,-5).project(cam).z<1);
 }
 const renderer={render(s,cam){scene=s;camera=cam;snapshot(s);view((S,Cam)=>{S.updateMatrixWorld(true);if(measure)frustum(S,Cam);},s,cam,{time:t,seated:cam.userData.seated,height:cam.userData.eyeHeight,stadium:false,first:true,look,style:0});}};
 const tick=(time=3.25)=>{t=time;room.frame(renderer,1.6,new Set(),.016,t);};
 tick();const canvas=native.createCanvas(196,196);room.drawMap(canvas.getContext('2d'));const map=typed(canvas.getContext('2d').getImageData(0,0,196,196).data);
 if(venue==='park'){assert(target);measure=true;for(const [x,z]of [[-15.4,15],[15.5,-22.8]]){assert(room.clear(x,z));room.positionAt(x,z,Math.atan2(-x,-5-z),.16,0);tick();}measure=false;}
 for(const t of [0,9,15,23,32,64])tick(t);
 const clearGrid=[];for(let x=-38;x<=64;x+=2)for(let z=-36;z<=38;z+=2)clearGrid.push(room.clear(x,z));
 const resourceCounts=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,v.size])),resourceIDs=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,[...v].map(o=>o.uuid)])),dispose=[];
 for(const [kind,list]of Object.entries(resources))for(const o of list)o.addEventListener('dispose',()=>dispose.push([kind,o.uuid]));
 const prompt=room.prompt,position=room.position.slice();room.dispose();assert.equal(scene.children.length,0);
 console.log(JSON.stringify({frames,target,resourceCounts,resourceIDs,rng,next:Math.random(),clearGrid,map,prompt,position,dispose,frustumCounts,frusta}));
}
