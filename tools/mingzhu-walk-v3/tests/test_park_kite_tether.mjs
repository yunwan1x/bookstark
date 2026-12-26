// Original stock virtual park kite owner and real r187 Native endpoint/pose
// comparison. No physical site, full map, browser, or hardware claim.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {basename} from 'node:path';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';

const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const path='src/landmarks/luogang/luogang-park.js',source=read(path),mode=process.env.MZ_KITE_MODE;
const oldSignature='function updateKite(o,x,z,t,i,visible,direction,hand){',newSignature='function updateKite(o,x,z,t,i,visible,direction,hand,lineAnchor){';
const oldLine="    thread.position.set(x+dx*.5,y+dy*.5,z+dz*.5);thread.rotation.set(Math.acos(dy/len),Math.atan2(dx,dz),0,'YXZ');thread.scale.set(.013,len,.013);";
const newLine=`    if(lineAnchor){
      const dx=root.position.x-lineAnchor.x,dy=root.position.y-lineAnchor.y,dz=root.position.z-lineAnchor.z,len=Math.hypot(dx,dz,dy);
      thread.position.set(lineAnchor.x+dx*.5,lineAnchor.y+dy*.5,lineAnchor.z+dz*.5);thread.rotation.set(Math.acos(dy/len),Math.atan2(dx,dz),0,'YXZ');thread.scale.set(.013,len,.013);
    }else{
  `+oldLine+`
    }`;
const oldCall=`        walk(guest,t,x-1.45,ground(x-1.45,z-1.3)+.026,z-1.3,dir+.42,0);
      }
      updateKite(objects[i+1],x,z,t,i+1,!p.overview&&near(p,x,z,230),dir);`;
const newCall=`        walk(guest,t,x-1.45,ground(x-1.45,z-1.3)+.026,z-1.3,dir+.42,0);
        kiteOwner.rig.forearmR.localToWorld(handPosition.set(0,-.27,.018));
      }
      updateKite(objects[i+1],x,z,t,i+1,!p.overview&&near(p,x,z,230),dir,undefined,visible?handPosition:undefined);`;
const anchors=[[oldSignature,newSignature],[oldLine,newLine],[oldCall,newCall]];
let original=source;for(const [a,b]of anchors){assert.equal(original.split(b).length,2);original=original.replace(b,a);}
if(!mode){
 test('only both visible virtual NPC kite strings attach to the actual existing hand; keep original flight, actors, visibility and player',()=>{
  const runs=[];
  for(const seed of [77341,91373]){
   const child=m=>JSON.parse(execFileSync(process.execPath,[fileURLToPath(import.meta.url)],{
    env:{...process.env,MZ_KITE_MODE:m,MZ_KITE_SEED:String(seed)},encoding:'utf8',maxBuffer:8*1024*1024}));
   const a=child('A'),b=child('B');
   for(const k of ['initial','resources','rng','next','controls','toasts','actorCount','sceneChildren'])assert.deepEqual(a[k],b[k],k);
   assert.equal(a.frames.length,b.frames.length);let corrected=0,far=0,hidden=0;
   for(let j=0;j<a.frames.length;j++){
    const f=a.frames[j],g=b.frames[j];
    for(const k of ['label','state','nonTarget','player','visibility','originalSails','playerCalls'])assert.deepEqual(f[k],g[k],k+' '+f.label);
    for(let i=0;i<2;i++){
     const x=f.npc[i],y=g.npc[i];const visible=f.visibility[i+1];
     assert.deepEqual(x.hand,y.hand);assert.deepEqual(x.ownerVisible,y.ownerVisible);assert.deepEqual(x.invariants,y.invariants);
     if(visible&&x.ownerVisible){
      assert.equal(x.calls.length,0);assert.deepEqual(y.calls,[[0,-.27,.018]]);
      assert(x.lowerGap>.5);assert(x.nearestGap>.20);assert(y.lowerGap<1e-9);assert(y.nearestGap<1e-9);
      assert(x.upperGap<1e-9&&y.upperGap<1e-9);assert.notDeepEqual(x.transform,y.transform);corrected++;
     }else if(visible){
      assert.equal(x.calls.length,0);assert.equal(y.calls.length,0);assert.deepEqual(x.transform,y.transform);
      assert(x.fallbackGap<1e-9&&y.fallbackGap<1e-9);far++;
     }else{
      assert.equal(x.calls.length,0);assert.equal(y.calls.length,0);
      assert(x.retained&&y.retained,'hidden transforms must retain each prior value');hidden++;
     }
    }
   }
   assert(corrected>=18&&far>=6&&hidden>=4);runs.push({seed,frames:a.frames.length,corrected,far,hidden,resources:a.resources,rng:a.rng,next:a.next,actualNearFrames:a.frames.slice(0,9).map((f,i)=>({label:f.label,oldGap:f.npc.map(n=>n.lowerGap),newGap:b.frames[i].npc.map(n=>n.lowerGap),upper:b.frames[i].npc.map(n=>n.upperGap),oldNearest:f.npc.map(n=>n.nearestGap)})),controls:a.controls,actorCount:a.actorCount,sceneChildren:a.sceneChildren});
  }
  console.log(JSON.stringify({runs}));
 });
}else{
 assert(['A','B'].includes(mode));
 let seed=Number(process.env.MZ_KITE_SEED),rng=0;Math.random=()=>{rng++;seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
 const C=createRequire(import.meta.url)('@napi-rs/canvas');
 for(const f of ['NotoSansCJK-Regular.ttc','NotoSansCJK-Bold.ttc'])assert(C.GlobalFonts.registerFromPath('/usr/share/fonts/opentype/noto/'+f,'Noto Sans CJK SC'));
 const pending=[];globalThis.document={createElement(tag){assert.equal(tag,'canvas');return C.createCanvas(1,1);}};
 globalThis.Path2D=C.Path2D;
 globalThis.Image=class extends C.Image{set src(value){super.src=readFileSync(new URL('../src/assets/'+basename(new URL(String(value)).pathname),import.meta.url));}get src(){return super.src;}decode(){const p=super.decode();pending.push(p);return p;}};
 const engine=read('src/core/game.js.in'),integration=read('src/core/integration.js'),cut=(s,a,b)=>{let i=s.indexOf(a),j=s.indexOf(b,i+a.length);assert(i>=0&&j>i,a);return s.slice(i,j);};
 const prefix=cut(engine,'var e=`attached`,t=1e3','function R(e,t,n){Object.hasOwn(us,e)');
 const ns=cut(integration,'const __mzTHREE = {','\n};')+'\n};';
 const {T,It}=new Function('worldFinish',prefix+';const _7=new Za(58,1,.25,8600);'+ns+';return {T:{...__mzTHREE,Bone:Jr,Skeleton:Bee,SkinnedMesh:Ree,Uint16BufferAttribute:sr,FogExp2:En},It};')(()=>{throw Error('No renderer in Native owner test');});
 assert.equal(new T.CanvasTexture(C.createCanvas(1,1)).source.isTextureSource,true);
 const url=new URL('../'+path,import.meta.url);
 const abs=s=>s.replace(/from '([.][^']+)'/g,(_,p)=>'from '+JSON.stringify(new URL(p,url).href));
 // Actual entire source module (private factory only exposed for QA), no
 // reconstructed function or missing free binding.
 const {testKites}=await import('data:text/javascript;base64,'+Buffer.from(abs(mode==='A'?original:source)+'\nexport {kites as testKites};').toString('base64'));
 const {streetMaterials}=await import('../src/world/community-street.js'),{contactTexture}=await import('../src/environment/atmosphere.js'),{createCharacterFactory}=await import('../src/characters/characters.js'),{loadCitySurfaces,citySurfaceUniforms}=await import('../src/rendering/city-surfaces.js');
 const groundBindings=Object.assign({},...await Promise.all([
  '../src/landmarks/parks/feicui-terrain.js','../src/landmarks/parks/qingyuan-terrain.js','../src/landmarks/parks/nanyan-terrain.js','../src/landmarks/luogang/luogang-terrain.js','../src/landmarks/south/south-terrain.js','../src/landmarks/parks/dashu-terrain.js','../src/landmarks/parks/botanic-terrain.js','../src/landmarks/old-town-terrain.js','../src/landmarks/swan/swan-lake.js','../src/landmarks/runyuan/runyuan-grade.js'].map(p=>import(p))));
 const mapFiles={feicuiMap:'feicui-map',qingyuanMap:'qingyuan-map',nanyanMap:'nanyan-map',luogangMap:'luogang-map',dashuMap:'dashu-map',botanicMap:'botanic-map',oldTownMap:'old-town-map'};
 const data=Object.fromEntries(Object.entries(mapFiles).map(([k,f])=>[k,JSON.parse(read('src/assets/'+f+'.json'))])),terrain=JSON.parse(read('base/assets/terrain.json'));
 const kCode=cut(engine,'function K(x,z){','function q('),gaCode=cut(engine,'var Kc=75;function Gae(','function Kae('),initCode=cut(engine,'configureFeicuiGround(e.feicuiMap);','let S=new ma(6e3,6e3,80,80);');
 const K=new Function('It','e','t',...Object.keys(groundBindings),'let Obt=[],groundSamples;const Ohe=runyuanRise;'+gaCode+kCode+initCode+'return K;')(It,data,terrain,...Object.values(groundBindings));
 loadCitySurfaces(T);for(let i=0;!citySurfaceUniforms.mzCityAtlasReady.value&&i<120;i++)await new Promise(r=>setTimeout(r,25));assert.equal(citySurfaceUniforms.mzCityAtlasReady.value,1);
 const person=createCharacterFactory(T);await person.ready;
 const materials=streetMaterials(T,contactTexture(T)),scene=new T.Scene(),actors=[],toasts=[];
 const owner=testKites({T,materials,seated:(...args)=>{const a=person(...args);actors.push(a);return a;}},scene,K,(...args)=>toasts.push(args));
 assert.equal(actors.length,4);
 const rack=scene.getObjectByName('大草坪 · 风筝架'),roots=scene.children.filter(o=>o.name==='玩家的风筝'||o.name==='游客的风筝');
 assert(rack&&roots.length===3);
 const threads=roots.map(o=>{const th=scene.children[scene.children.indexOf(o)+1];assert(th.isMesh&&th.geometry===materials.unit&&th.material.type==='MeshBasicMaterial');return th;});
 const player=person(0,false,'player');scene.add(player.group);
 const bodies=[player,actors[0],actors[2]],calls=bodies.map(()=>[]),realHand=bodies.map((b,i)=>{
  const bone=b.rig.forearmR,fn=bone.localToWorld;bone.localToWorld=function(v){calls[i].push(v.toArray());return fn.call(this,v);};
  return ()=>fn.call(bone,new T.Vector3(0,-.27,.018));
 });
 const p={x:rack.position.x,z:rack.position.z,outside:true,overview:false,driving:false,cycling:false,cameraYaw:.73};
 const posePlayer=(v,t)=>{player.group.position.set(v.x,K(v.x,v.z),v.z);player.group.rotation.y=v.cameraYaw;player.pose({time:t,stride:0,walk:0,speed:0});};
 const H=v=>createHash('sha256').update(v).digest('hex'),typed=a=>a?H(Buffer.from(a.buffer,a.byteOffset,a.byteLength)):null,enc=v=>JSON.stringify(v,(_,x)=>Object.is(x,-0)?'$negativeZero':x===undefined?'$undefined':x);
 const res={geometry:new Set(),material:new Set(),texture:new Set()},geoCache=new WeakMap(),matCache=new WeakMap(),txCache=new WeakMap();
 const tx=t=>{if(!t)return null;if(!txCache.has(t)){res.texture.add(t);const im=t.image,c=im?.getContext?.('2d');txCache.set(t,[t.uuid,t.source?.uuid,t.colorSpace,t.wrapS,t.wrapT,t.magFilter,t.minFilter,t.anisotropy,t.flipY,im?.width,im?.height,c?typed(c.getImageData(0,0,im.width,im.height).data):null]);}return txCache.get(t);};
 const geo=g=>{if(!g)return null;if(!geoCache.has(g)){res.geometry.add(g);geoCache.set(g,[g.uuid,g.type,typed(g.index?.array),Object.entries(g.attributes).map(([k,a])=>[k,a.itemSize,a.normalized,typed(a.array)])]);}return geoCache.get(g);};
 const mat=m=>{if(!m)return null;if(Array.isArray(m))return m.map(mat);if(!matCache.has(m)){res.material.add(m);matCache.set(m,[m.uuid,m.type,m.color?.toArray(),m.opacity,m.transparent,m.side,m.depthWrite,m.roughness,m.metalness,m.vertexShader,m.fragmentShader,tx(m.map),tx(m.normalMap),tx(m.roughnessMap),tx(m.bumpMap)]);}return matCache.get(m);};
 const transform=m=>[m.position.toArray(),m.quaternion.toArray(),m.scale.toArray(),m.matrix.elements.slice(),m.matrixWorld.elements.slice()];
 const snap=(root,ignoreNPC=false)=>{const rows=[];root.traverse(o=>{o.skeleton?.update();rows.push([o.uuid,o.name,o.type,o.visible,o.castShadow,o.receiveShadow,geo(o.geometry),mat(o.material),typed(o.instanceMatrix?.array),typed(o.instanceColor?.array),o.count,typed(o.skeleton?.boneMatrices),ignoreNPC&&threads.slice(1).includes(o)?null:transform(o)]);});return {objects:rows.length,sha:H(enc(rows))};};
 const sync=()=>scene.updateMatrixWorld(true);sync();await Promise.all(pending);const initial=snap(scene),frames=[],controls=[];
 function tick(label,v,t){
  const prior=threads.map(transform),startCalls=calls.map(c=>c.length);
  posePlayer(v,t);owner.update(v,t,player.rig);sync();
  const state={active:owner.active,prompt:owner.prompt(v)},visibility=threads.map(x=>x.visible);
  function measure(i){
   const thread=threads[i],root=roots[i],body=bodies[i],low=new T.Vector3(0,-.5,0).applyMatrix4(thread.matrixWorld),high=new T.Vector3(0,.5,0).applyMatrix4(thread.matrixWorld),kite=root.getWorldPosition(new T.Vector3()),hand=realHand[i]();
   const segment=high.clone().sub(low),fraction=Math.max(0,Math.min(1,hand.clone().sub(low).dot(segment)/segment.lengthSq())),near=low.clone().addScaledVector(segment,fraction);
   const at=body.group.position,visible=thread.visible,ownerVisible=body.group.visible&&body.group.parent.visible;
   if(visible){assert(high.distanceTo(kite)<1e-9);assert.equal(thread.scale.x,.013);assert.equal(thread.scale.z,.013);}else assert.deepEqual(transform(thread),prior[i]);
   return {ownerVisible,transform:transform(thread),hand:hand.toArray(),lowerGap:visible?low.distanceTo(hand):null,nearestGap:visible?near.distanceTo(hand):null,upperGap:visible?high.distanceTo(kite):null,fallbackGap:visible?low.distanceTo(new T.Vector3(at.x,K(at.x,at.z)+1.27,at.z)):null,invariants:[thread.uuid,thread.geometry.uuid,thread.material.uuid,thread.scale.x,thread.scale.z],calls:calls[i].slice(startCalls[i]),retained:!visible?true:null};
  }
  const all=bodies.map((_,i)=>measure(i));if(visibility[0])assert(all[0].lowerGap<1e-9);
  frames.push({label,state,visibility,nonTarget:snap(scene,true),originalSails:roots.map(x=>snap(x)),player:[all[0],snap(player.group)],playerCalls:all[0].calls,npc:all.slice(1)});
 }
 assert.equal(owner.prompt(p),'放飞风筝');assert(owner.use(p));assert.equal(owner.prompt(p),'收回风筝');
 for(const t of [.03,.35,1.17,2.41,4.9,8.5,13,29.7,54.4])tick('phase '+t,p,t);
 assert(owner.use(p)&&!owner.active);tick('retract',p,60);assert(!threads[0].visible);
 for(const i of [0,1]){
  const center=actors[i*2].group.position.clone();
  for(const [j,r]of [164,165,166,229,230,231].entries()){
   tick('npc '+i+' radius '+r,{...p,x:center.x+r,z:center.z},61+j*.25);
   const last=frames.at(-1);assert.equal(last.npc[i].ownerVisible,r<165);assert.equal(last.visibility[i+1],r<230);
   if(r>=165&&r<230)assert(last.npc[i].fallbackGap<1e-9);
  }
  tick('reentry '+i,p,70);assert(frames.at(-1).npc[i].ownerVisible&&threads[i+1].visible);
 }
 tick('overview immediately after visible',{...p,overview:true},77);
 assert(threads.every(x=>!x.visible)&&roots.every(x=>!x.visible));
 tick('overview reentry',p,78);assert(!threads[0].visible&&threads[1].visible&&threads[2].visible);
 // Check the original player controls, actual movement of required hand socket,
 // original launch radius, auto-retract guards and explicit reset.
 for(const [name,q]of [['outside',{...p,outside:false}],['driving',{...p,driving:true}],['cycling',{...p,cycling:true}],['overview',{...p,overview:true}],['tooFar',{...p,x:p.x+45.01}]]){
  assert(owner.use(p));tick(name+' before cancel',p,80);assert(owner.active&&threads[0].visible);
  tick(name+' cancels',q,81);assert(!owner.active&&!threads[0].visible);controls.push(name);
 }
 assert.equal(owner.prompt({...p,x:p.x+2.5}),'');assert.equal(owner.prompt({...p,x:p.x+2.49}),'放飞风筝');
 assert(owner.use(p));tick('player moves',{...p,x:p.x+1.3,z:p.z-.9,cameraYaw:.91},85);assert(owner.active);owner.reset();tick('explicit reset',p,86);assert(!owner.active&&!threads[0].visible);controls.push('move','reset','launch threshold');
 const resources=Object.fromEntries(Object.entries(res).map(([k,v])=>[k,v.size]));
 console.log(enc({initial,resources,rng,next:Math.random(),controls,toasts,actorCount:actors.length,sceneChildren:scene.children.length,frames}));
}
