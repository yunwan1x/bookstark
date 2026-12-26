// The original virtual observation benches must not seat the player on an
// already occupied stock chair. Native source-owner test, not a real facility
// plan or a WebGL / physical-device test. Each comparison uses a fresh process.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const url=new URL('../src/landmarks/venues/aquatics-room.js',import.meta.url);
const source=readFileSync(url,'utf8');
const before=':seats[0];',after=':seats[1];';
assert.equal(source.split(after).length,2);
assert.equal(source.includes(before),false);
const original=source.replace(after,before),mode=process.env.MZ_AQUATICS_MODE;
if(!mode){
 test('reserve the existing empty observation bench; keep the original arena, room, actors and resources',()=>{
  const comparisons=[];
  for(const seed of [17723,41226])for(const venue of ['park','arena']){
   const child=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{
    env:{...process.env,MZ_AQUATICS_MODE:m,MZ_AQUATICS_VENUE:venue,MZ_AQUATICS_SEED:String(seed)},
    encoding:'utf8',maxBuffer:8*1024*1024
   }));
   const a=child('A'),b=child('B');
   for(const k of ['construction','staticMap','centerClear','nearClear','sceneFrames','resourceCounts','rng','next','dispose','info','exit','clearGrid','playerResource'])assert.deepEqual(a[k],b[k],venue+' '+k);
   if(venue==='arena')assert.deepEqual(a,b);
   else{
    assert.deepEqual(a.promptByBench,['坐下观摩','','']);assert.deepEqual(b.promptByBench,['','坐下观摩','']);
    assert.deepEqual(a.centerClear,[false,false,false]);assert.deepEqual(b.nearClear,[true,true,true]);
    assert.equal(a.first[0].distance,0);assert.equal(a.first[0].eyeInside,true);assert(a.first[0].ray.length>0);
    assert(a.third[0].overlap>0);
    assert(b.first.every(x=>x.distance>3&&!x.eyeInside&&!x.ray.length));
    assert(b.third.every(x=>x.overlap===0));
    assert(b.sample.every(s=>s.every(x=>x.overlap===0)));
    assert.equal(Math.abs(b.seated[0]-a.seated[0]).toFixed(2),'3.55');
    assert.equal(a.seated[1],b.seated[1]);assert.equal(a.seated[2],b.seated[2]);assert.equal(a.seated[3],b.seated[3]);
    // Skin matrices are world-space. Only the target seat's measured X
    // translation is permitted. Re-round the original actual double-precision
    // matrix to the new F32 location; retain every other component bit-for-bit.
    const shift=b.seated[0]-a.seated[0];assert.equal(a.playerBones.length,b.playerBones.length);
    for(const [i,old] of a.playerBones.entries()){
     const now=b.playerBones[i];assert.equal(old.uuid,now.uuid);
     const f=Buffer.from(old.f32,'base64'),d=Buffer.from(old.f64,'base64');
     for(let j=12;j<f.length/4;j+=16)f.writeFloatLE(d.readDoubleLE(j*8)+shift,j*4);
     assert.deepEqual(f,Buffer.from(now.f32,'base64'));
    }
    assert.equal(a.restore,true);assert.equal(b.restore,true);assert.equal(a.forwardStand,true);assert.equal(b.forwardStand,true);
   }
   comparisons.push({seed,venue,roomObjects:a.construction.objects,resources:a.resourceCounts,rng:a.rng,original:a.first.map(x=>({eyeInside:x.eyeInside,distance:x.distance,ray:x.ray})),candidate:b.first.map(x=>({eyeInside:x.eyeInside,distance:x.distance,ray:x.ray})),oldOverlap:a.third.map(x=>x.overlap),newOverlap:b.third.map(x=>x.overlap),samples:b.sample.length,allNonplayerFramesExact:true});
  }
  console.log(JSON.stringify({comparisons}));
 });
}else{
 assert(['A','B'].includes(mode));const venue=process.env.MZ_AQUATICS_VENUE;assert(['park','arena'].includes(venue));
 let seed=Number(process.env.MZ_AQUATICS_SEED),rng=0;Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const C=createRequire(import.meta.url)('@napi-rs/canvas');
 for(const f of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'])assert(C.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/'+f,'Noto Sans CJK SC'));
 const pending=[];globalThis.document={createElement(tag){assert.equal(tag,'canvas');return C.createCanvas(1,1);}};
 globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(value){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(value)).pathname),import.meta.url));}get src(){return super.src;}decode(){const p=super.decode();pending.push(p);return p;}};
 const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js'),cut=(s,a,b)=>{const i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i);return s.slice(i,j);};
 const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
 const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
 const T=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return {...__mzTHREE,Bone:Jr,Skeleton:Bee,SkinnedMesh:Ree,Uint16BufferAttribute:sr,FogExp2:En,Ray:Er};')(()=>{throw Error('No renderer in Native owner test');});
 assert.equal(new T.CanvasTexture(C.createCanvas(1,1)).source.isTextureSource,true);
 const abs=s=>s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href));
 const {aquaticsRoom}=await import('data:text/javascript;base64,'+Buffer.from(abs(mode==='A'?original:source)).toString('base64'));
 const {indoorView}=await import('../src/ui/camera-modes.js'),{streetMaterials}=await import('../src/world/community-street.js'),{contactTexture}=await import('../src/environment/atmosphere.js'),{createCharacterFactory}=await import('../src/characters/characters.js'),{loadCitySurfaces,citySurfaceUniforms}=await import('../src/rendering/city-surfaces.js'),{randomStream}=await import('../src/core/city-simulation.js');
 loadCitySurfaces(T);for(let i=0;!citySurfaceUniforms.mzCityAtlasReady.value&&i<120;i++)await new Promise(r=>setTimeout(r,25));assert.equal(citySurfaceUniforms.mzCityAtlasReady.value,1);
 const actors=createCharacterFactory(T,{faceRandom:randomStream('aquatics-seat-test-faces'),bagRandom:randomStream('aquatics-seat-test-bags')});await actors.ready;
 const materials=streetMaterials(T,contactTexture(T)),entry={key:venue==='park'?'visit-nanyanPool':'visit-poolSouthAccess',kind:'pool',name:'虚拟观摩场馆'},room=aquaticsRoom(T,materials,entry,actors),view=indoorView(T,actors);
 await Promise.all(pending);await Promise.resolve();
 const hash=v=>createHash('sha256').update(v).digest('hex'),typed=a=>a?hash(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null;
 const resources={geometry:new Set,material:new Set,texture:new Set},geoCache=new WeakMap,matCache=new WeakMap,texCache=new WeakMap;
 const tx=t=>{if(!t)return null;if(!texCache.has(t)){const im=t.image,ctx=im?.getContext?.('2d');resources.texture.add(t);texCache.set(t,[t.uuid,t.source?.uuid,t.colorSpace,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy,t.flipY,im?.width??null,im?.height??null,ctx?typed(ctx.getImageData(0,0,im.width,im.height).data):null]);}return texCache.get(t);};
 const geom=g=>{if(!g)return null;if(!geoCache.has(g)){resources.geometry.add(g);geoCache.set(g,[g.uuid,g.type,typed(g.index?.array),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,typed(a.array)])]);}return geoCache.get(g);};
 const mat=m=>{if(!m)return null;if(Array.isArray(m))return m.map(mat);if(!matCache.has(m)){resources.material.add(m);matCache.set(m,[m.uuid,m.type,m.color?.toArray(),m.opacity,m.transparent,m.side,m.depthWrite,m.roughness,m.metalness,m.vertexShader,m.fragmentShader,tx(m.map),tx(m.normalMap),tx(m.roughnessMap),tx(m.bumpMap)]);}return matCache.get(m);};
 const enc=v=>JSON.stringify(v,(_,x)=>typeof x==='number'&&Object.is(x,-0)?'$negativeZero':x===undefined?'$undefined':x);
 function snapshot(s){let rows=[];s.traverse(o=>{rows.push([o.uuid,o.name,o.type,o.visible,typed(Float64Array.from(o.matrixWorld.elements)),o.castShadow,o.receiveShadow,geom(o.geometry),mat(o.material),typed(o.instanceMatrix?.array),typed(o.instanceColor?.array),o.count,typed(o.skeleton?.boneMatrices)]);});return {objects:rows.length,sha:hash(enc(rows))};}
 const ray=new T.Ray(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),hit=new T.Vector3();
 function rayHits(o,camera){const out=[];ray.origin.copy(camera.position);camera.getWorldDirection(ray.direction);o.traverse(m=>{if(!m.isMesh||m.isInstancedMesh||!m.visible)return;const g=m.geometry,ix=g.index;for(let i=0;i<(ix?.count??g.attributes.position.count);i+=3){[a,b,c].forEach((v,j)=>m.getVertexPosition(ix?ix.getX(i+j):i+j,v).applyMatrix4(m.matrixWorld));if(ray.intersectTriangle(a,b,c,false,hit)&&hit.distanceTo(ray.origin)<4)out.push(hit.distanceTo(ray.origin));}});return out.sort((x,y)=>x-y);}
 const all=[],sceneFrames=[],look={pan:0,nod:0,free:false,zoom:1};let scene,camera,first=true,result,playerResource,playerBones,playerBox;let time=3.25;
 const update=s=>{s.updateMatrixWorld(true);s.traverse(o=>o.skeleton?.update());};
 const renderer={render(s,cam){scene=s;camera=cam;update(s);sceneFrames.push(snapshot(s));const originalEye=cam.position.toArray(),originalQuat=cam.quaternion.toArray();const parents=[];s.traverse(o=>{if(o.name==='戏水区 · 家长'||o.name==='看台 · 观众')parents.push(o)});
  view((world,eye)=>{update(world);const player=world.getObjectByName('室内玩家');playerBox=player?new T.Box3().setFromObject(player,true):null;
   if(player){const parts=[];playerBones=[];player.traverse(o=>{if(!o.isMesh)return;const sk=o.skeleton;
    parts.push([geom(o.geometry),mat(o.material),sk?.uuid,sk?.bones.map((bone,i)=>[bone.uuid,typed(Float64Array.from([...bone.position.toArray(),...bone.quaternion.toArray(),...bone.scale.toArray(),...sk.boneInverses[i].elements]))])]);
    if(sk){const matrices=sk.bones.flatMap((bone,i)=>new T.Matrix4().multiplyMatrices(bone.matrixWorld,sk.boneInverses[i]).elements);
     const f64=Float64Array.from(matrices),f32=Float32Array.from(f64);assert.equal(typed(f32),typed(sk.boneMatrices),'actual native skeleton algorithm');
     playerBones.push({uuid:sk.uuid,f64:Buffer.from(f64.buffer).toString('base64'),f32:Buffer.from(sk.boneMatrices.buffer,sk.boneMatrices.byteOffset,sk.boneMatrices.byteLength).toString('base64')});
    }
   });playerResource=hash(enc(parts));}
   result=parents.map(o=>{const box=new T.Box3().setFromObject(o,true),intersection=playerBox?box.clone().intersect(playerBox):null;return {distance:Math.hypot(o.position.x-room.position[0],o.position.z-room.position[1]),eyeInside:box.containsPoint(eye.position),ray:rayHits(o,eye),overlap:intersection&&!intersection.isEmpty()?intersection.getSize(new T.Vector3()).toArray().reduce((p,n)=>p*n,1):0};});
   if(venue==='park'&&mode==='B'&&playerBox)world.traverse(o=>{if(o!==player&&o.isGroup&&o.name&&/前台 ·|观摩区 ·|池边 ·|戏水区 ·|标准池 ·/.test(o.name)){const box=new T.Box3().setFromObject(o,true);assert(!box.intersectsBox(playerBox),'new observation seat overlaps another actual NPC');}});
  },s,cam,{time,seated:cam.userData.seated,height:cam.userData.eyeHeight,stadium:false,first,look,style:0});
  assert.deepEqual(cam.position.toArray(),originalEye);assert.deepEqual(cam.quaternion.toArray(),originalQuat);
 }};
 const tick=(isFirst=true,keys=new Set(),at=time)=>{first=isFirst;time=at;room.frame(renderer,1.65,keys,.016,time);return structuredClone(result);};
 tick();const construction=sceneFrames[0],map=C.createCanvas(196,196);room.drawMap(map.getContext('2d'));const staticMap=typed(map.getContext('2d').getImageData(0,0,196,196).data);
 const centerClear=[],nearClear=[],promptByBench=[],seats=[17.25,20.8,24.35],k=mode==='A'?0:1,nearStart=venue==='park'?[seats[k],-.20,Math.PI,.083]:[34.55,-4,-Math.PI/2,.083];
 if(venue==='park')for(const x of seats){centerClear.push(room.clear(x,-1.16));nearClear.push(room.clear(x,-.20));room.positionAt(x,-.20,Math.PI);promptByBench.push(room.prompt);}
 const clearGrid=[];for(let x=-38;x<=64;x+=2)for(let z=-36;z<=38;z+=2)clearGrid.push(room.clear(x,z));
 assert(room.clear(...nearStart.slice(0,2)));room.positionAt(...nearStart);const stand=room.position.slice();assert.equal(room.prompt,'坐下观摩');tick();const standingPitch=camera.getWorldDirection(new T.Vector3()).y;
 assert(room.use(()=>{throw Error('unexpected seat toast')}));assert.equal(room.prompt,'起身');assert.equal(room.detail,'F 起身');const seated=room.position.slice(),firstHit=tick(true),third=tick(false),sample=[];
 for(const t of [0,3.25,9,15,23,32,64])sample.push(tick(false,new Set(),t));
 assert(room.use(()=>{}));assert.deepEqual(room.position,stand);assert.equal(room.prompt,'坐下观摩');tick();assert(Math.abs(camera.getWorldDirection(new T.Vector3()).y-standingPitch)<1e-9);
 assert(room.use(()=>{}));tick();tick(true,new Set(['KeyW']));assert.notEqual(room.prompt,'起身');assert(room.clear(room.position[0],room.position[1]));
 const info=[],exit=[];room.positionAt(room.exits.info.x+.55,room.exits.info.z,Math.PI);assert(room.clear(...room.position.slice(0,2)));assert.equal(room.prompt,'询问场馆导览');assert(room.use((...x)=>info.push(x)));room.positionAt(room.exits.exit.x,room.exits.exit.z,Math.PI);assert(room.clear(...room.position.slice(0,2)));assert.equal(room.prompt,'出门');assert.equal(room.use((...x)=>exit.push(x)),false);
 const disposed=[];for(const [kind,set] of Object.entries(resources))for(const o of set)o.addEventListener('dispose',()=>disposed.push([kind,o.uuid]));
 const resourceCounts=Object.fromEntries(Object.entries(resources).map(([k,v])=>[k,v.size]));room.dispose();assert.equal(scene.children.length,0);
 console.log(JSON.stringify({construction,staticMap,centerClear,nearClear,promptByBench,clearGrid,sceneFrames,resourceCounts,rng,next:Math.random(),dispose:disposed,info,exit,first:firstHit,third,sample,seated,restore:true,forwardStand:true,playerResource,playerBones}));
}
