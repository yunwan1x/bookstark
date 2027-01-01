import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import * as VendorT from '../../../static/vendor/three/0.185.1/three.module.min.js';
import {lakeReflections} from '../src/environment/lake-reflections.js';

// Whole-source inverse from the accepted parent. No old call site or
// separate arrival/frame behavior is rewritten.
const D=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(D+p,'utf8'),SHA=s=>createHash('sha256').update(s).digest('hex');
const locks=[{"source":"src/core/game.js.in","oldSHA":"b3d9eafd1c7580e34b716c6f52bd6a320cbabca8deec6ad50e56ed28e2009c82","newSHA":"dbe41f5fee5e01b94be1ea534f58d2c7f159eb1d7cbb509e761116c268e87e37","inversePairs":[["function __mzResetView(yaw,pitch){let w=__mzWrap(yaw);c9=w,__mzPrevC9=w,__mzWalkYaw=w,__mzCamYaw=w,__mzCamPitch=Q=pitch,l9=0,__mzDragTimer=0,__mzCamDist=d9?6.8:3.2,__mzMoveVx=Math.sin(w),__mzMoveVz=Math.cos(w);__mzViewResetRevision++}","function __mzResetView(yaw,pitch){let w=__mzWrap(yaw);c9=w,__mzPrevC9=w,__mzWalkYaw=w,__mzCamYaw=w,__mzCamPitch=Q=pitch,l9=0,__mzDragTimer=0,__mzCamDist=d9?6.8:3.2,__mzMoveVx=Math.sin(w),__mzMoveVz=Math.cos(w)}"],["__mzWalkYaw=0,__mzCamYaw=0,__mzViewResetRevision=0,__mzCamPitch=-.02,","__mzWalkYaw=0,__mzCamYaw=0,__mzCamPitch=-.02,"]]},{"source":"src/core/integration.js","oldSHA":"f91654a2b5e39f4bba1da90fb5e42386c71aec092914509db9b5797d62970513","newSHA":"14994492ba63647fbacef3acac7ec113b74d4cd1abde26ced631e8439cdae47a","inversePairs":[["__mzLakeReflections.update(v7,_7,atmosphere.time.value,__mzU.dark.value,atmosphere.wet.value,f9,x7,__mzLowDetail(),__mzViewResetRevision);","__mzLakeReflections.update(v7,_7,atmosphere.time.value,__mzU.dark.value,atmosphere.wet.value,f9,x7,__mzLowDetail());"]]},{"source":"src/environment/lake-reflections.js","oldSHA":"8a050b5bbf7e1a108b71d058c9f1580d71940cb665aaa7e9009eb842211072f2","newSHA":"797ef5d1190999dd24e9225018839a491750179df7abd004c7d9ad465c666e3f","inversePairs":[["      if(!changed&&!resize&&!weather&&time-stamp<interval){\n        if(!discreteJump||!moved)return;\n        // Preserve the original first-night allocation frame. Only a\n        // repaint of already available resources may bypass cadence.\n        const row=groups.find(g=>g.group===active.group);\n        if(dark>.31&&!row.bulbs&&row.positions?.length)return;\n      }\n","      if(!changed&&!resize&&!weather&&time-stamp<interval)return;\n"],["    update(renderer,view,time,dark,wet,overview,smooth,constrained=false,viewRevision){\n      view.updateMatrixWorld();view.getWorldDirection(forward);\n      // Only a discrete view reset with a real jump since the last update\n      // may bring the existing reflection render forward. Consume every\n      // observed edge, even when this view has no active reflection.\n      let discreteJump=false;\n      if(Number.isSafeInteger(viewRevision)&&viewRevision>=0){\n        const {x,y,z}=view.position;\n        if(lastViewRevision!==undefined&&viewRevision!==lastViewRevision){\n          const dx=x-lastUpdateX,dy=y-lastUpdateY,dz=z-lastUpdateZ;\n          discreteJump=dx*dx+dy*dy+dz*dz>.45||\n            forward.x*lastUpdateFX+forward.y*lastUpdateFY+forward.z*lastUpdateFZ<.9989;\n        }\n        lastViewRevision=viewRevision;\n        lastUpdateX=x;lastUpdateY=y;lastUpdateZ=z;\n        lastUpdateFX=forward.x;lastUpdateFY=forward.y;lastUpdateFZ=forward.z;\n      }else lastViewRevision=undefined;\n","    update(renderer,view,time,dark,wet,overview,smooth,constrained=false){\n      view.updateMatrixWorld();view.getWorldDirection(forward);\n"],["  let texture,active,stamp=-1,previousDark=-1,previousRain=-1,views=0;\n  let lastViewRevision,lastUpdateX,lastUpdateY,lastUpdateZ,lastUpdateFX,lastUpdateFY,lastUpdateFZ;\n","  let texture,active,stamp=-1,previousDark=-1,previousRain=-1,views=0;\n"]]}];
const once=(s,a,b)=>{assert.equal(s.split(a).length,2,a.slice(0,100));return s.replace(a,b)};
const inverse=(s,row)=>row.inversePairs.reduce((v,[a,b])=>once(v,a,b),s);
const originalSource=inverse(read(locks[2].source),locks[2]);
const originalFn=new Function(originalSource.replace('export function lakeReflections','function lakeReflections')+'\nreturn lakeReflections;')();
test('complete three source inverses and exact 14 existing view reset calls',()=>{
 for(const row of locks)assert.equal(SHA(inverse(read(row.source),row)),row.oldSHA,row.source);
 const lockedAux={'src/core/frame.js':'b9bad2f47032eb6c02b4be3504f695dc435681e0c1b47e9f17a843c79a0bfe7a','src/world/arrival.js':'4209893ee300e542c5f9abb44e462091edf4fcf78a45c2ce394271a8a5a18df7'};
 for(const [path,h] of Object.entries(lockedAux))assert.equal(SHA(read(path)),h,path);
 const count=s=>[...s.matchAll(/\b__mzResetView\b/g)].length;
 assert.deepEqual([count(read(locks[0].source)),count(read(locks[1].source)),count(read('src/world/arrival.js')),count(read('src/core/frame.js'))],[3,10,2,0]);
 assert.equal([...read(locks[0].source).matchAll(/\b__mzViewResetRevision\b/g)].length,2);
 assert.equal([...read(locks[1].source).matchAll(/\b__mzViewResetRevision\b/g)].length,1);
});

// Completely artificial rectangles, no real-world map, route or site. The
// actual Three CPU render-target/geometry/camera implementation is exercised.
// This renderer records actual production calls; it is deliberately not GL.
const rect=(x,z,w,h)=>[[x,z],[x+w,z],[x+w,z+h],[x,z+h],[x,z]];
const aCam=[0,-22,0,1.6],bCam=[2,-21,.25,1.6],cCam=[4,-20,.32,1.6],secondCam=[1040,-22,0,1.6];
const modes=[['normal',false,false,.11,.32],['smooth',true,false,.18,.48],['constrained',true,true,.43,.78]];
function fixture(T,make,mode,withLamps=false){
 const [name,smooth,constrained]=mode;
 const root=new T.Group(),makeWater=x=>{
  const group=new T.Group(),water=new T.Mesh(new T.PlaneGeometry(1,1),new T.MeshBasicMaterial());
  group.add(water);root.add(group);
  const surface={water,level:0,bounds:[x-40,-10,x+40,50],outline:rect(x-40,-10,80,60),
   uniforms:{mirrorWeight:{value:0},mirrorMap:{value:null},mirrorProjection:{value:null}}};
  return {surfaces:[surface]};
 };
 const waterA=makeWater(0),waterB=makeWater(1040);
 const sky=new T.Mesh(new T.SphereGeometry(1,6,4),new T.ShaderMaterial({
  uniforms:{dusk:{value:0},sunDirection:{value:new T.Vector3(0,1,0)}},
  vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
  fragmentShader:'void main(){vec3 radiance=vec3(.3);gl_FragColor=vec4(radiance,1.);}'
 }));
 const refl=make(T,sky,[{water:waterA},{water:waterB}],[],{},()=>0,
  withLamps?[{x:0,y:3,z:0,kind:'path'},{x:1040,y:3,z:0,kind:'path'}]:[],
  {reflection(){throw Error('anonymous fixture does not build trees')}});
 assert.equal(refl.update.length,7); // existing constrained default preserves arity
 const originalTarget=new T.RenderTarget(16,16),camera=new T.PerspectiveCamera(50,1.6,.1,800);
 let current=originalTarget,throwNext=false;const calls=[],targets=new Set(),lamps=new Set();
 const renderer={getRenderTarget(){return current},setRenderTarget(t){current=t},render(scene,reflected){
  assert(current!==originalTarget&&current instanceof T.RenderTarget);
  targets.add(current);
  scene.traverseVisible(o=>{if(o.isInstancedMesh)lamps.add(o);});
  calls.push({target:current,texture:current.texture,projection:Array.from(refl.active.uniforms.mirrorProjection.value.elements),
   clip:Array.from(reflected.projectionMatrix.elements),width:current.width,height:current.height});
  if(throwNext){throwNext=false;throw Error('synthetic renderer failure');}
 }};
 function step(q={}){
  const {pose=aCam,time=0,dark=0,wet=0,overview=false,raise=false}=q;
  const [x,z,yaw,aspect]=pose;
  camera.position.set(x,4,z);camera.aspect=aspect;camera.updateProjectionMatrix();
  camera.lookAt(x+Math.sin(yaw)*30,2,z+Math.cos(yaw)*30);
  sky.material.uniforms.dusk.value=dark;throwNext=raise;
  let exception=null;
  try{
   if(Object.hasOwn(q,'revision'))refl.update(renderer,camera,time,dark,wet,overview,smooth,constrained,q.revision);
   else refl.update(renderer,camera,time,dark,wet,overview,smooth,constrained);
  }catch(e){if(!raise||e.message!=='synthetic renderer failure')throw e;exception=e.message}
  assert.equal(current,originalTarget);
  if(raise)assert(exception);
  const active=refl.active,latest=calls.at(-1);
  return {views:refl.views,calls:calls.length,lamps:lamps.size,targets:targets.size,
   weightA:waterA.surfaces[0].uniforms.mirrorWeight.value,weightB:waterB.surfaces[0].uniforms.mirrorWeight.value,
   active:active===waterA.surfaces[0]?'A':active===waterB.surfaces[0]?'B':null,
   projection:latest?.projection??null,clip:latest?.clip??null,width:latest?.width??null,height:latest?.height??null,
   sameTarget:targets.size<=1,sameTexture:calls.length<2||calls.every(p=>p.texture===calls[0].texture),
   currentTargetRestored:true,exception};
 }
 return {step,calls,targets,lamps};
}
// Every sequence has its own deterministic *test* random recorder. Nothing
// changes Math.random in production, filters UUID calls, or replays a real
// session. Both actual-CPU versions run the same isolated inputs.
function paired(T,make,mode,steps,lamps=false){
 const prior=Math.random;let seed=731527,count=0;
 Math.random=()=>{count++;return ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2**32)};
 try{
  const f=fixture(T,make,mode,lamps),out=[];
  const initialized=count;
  for(const q of steps){const before=count;out.push({...f.step(q),randomTotal:count,randomDelta:count-before});}
  return {initialized,out};
 }finally{Math.random=prior}
}
const deltaViews=(x)=>x.out.map(r=>r.views);
const identical=(a,b)=>assert.deepEqual(a,b);
export function registerReflectionRevisionNativeCases(T,label='vendored r185',oldVersion=originalFn,newVersion=lakeReflections){
 for(const mode of modes){
  const [name,smooth,constrained,interval,idle]=mode,title=label+' '+name;
  const go=(fn,steps,lamps=false)=>paired(T,fn,mode,steps,lamps);
  const both=(steps,expected,lamps=false)=>{
   const a=go(oldVersion,steps,lamps),b=go(newVersion,steps,lamps);
   identical(a,b);if(expected)identical(deltaViews(b),expected);return b;
  };
  test(title+' real explicit jump refreshes once, exact fresh projection and same target/texture, coalesced revision',()=>{
   const steps=[{revision:0},{pose:bCam,time:.045,revision:7},{pose:bCam,time:.06,revision:7}];
   const a=go(oldVersion,steps),b=go(newVersion,steps);
   identical(deltaViews(a),[1,1,1]);identical(deltaViews(b),[1,2,2]);
   assert.deepEqual(a.out[0],b.out[0]);
   const fresh=go(oldVersion,[steps[1]]).out[0];
   identical(b.out[1].projection,fresh.projection);identical(b.out[1].clip,fresh.clip);
   assert.notDeepEqual(a.out[1].projection,fresh.projection);
   assert.equal(b.out[1].randomDelta,0);assert(b.out[1].sameTarget&&b.out[1].sameTexture);
   assert.equal(b.out[2].randomTotal,a.out[2].randomTotal);
   // The new actual stamp becomes the existing cadence origin.
   const late=go(newVersion,[...steps,{pose:bCam,time:.045+idle+.002,revision:7}]);
   identical(deltaViews(late),[1,2,2,3]);
  });
  test(title+' independent pure translation and pure rotation edges, plus original RTT moved AND guard',()=>{
   for(const pose of [[1,-22,0,1.6],[0,-22,.10,1.6]]){
    const steps=[{revision:0},{pose,time:.045,revision:1}];
    const a=go(oldVersion,steps),b=go(newVersion,steps);
    identical(deltaViews(a),[1,1]);identical(deltaViews(b),[1,2]);
    const fresh=go(oldVersion,[steps[1]]).out[0];identical(b.out[1].projection,fresh.projection);
    assert.equal(b.out[1].randomDelta,0);
   }
   // Cumulative ordinary subthreshold rotations exceed last RTT heading
   // threshold; a no-op reset and a subsequent small edge are not jumps.
   const p=(yaw)=>[0,-22,yaw,1.6];
   both([{revision:0},{pose:p(.02),time:.01,revision:0},{pose:p(.04),time:.02,revision:0},
    {pose:p(.06),time:.03,revision:0},{pose:p(.08),time:.04,revision:0},
    {pose:p(.08),time:.05,revision:1},{pose:p(.10),time:.06,revision:2}],[1,1,1,1,1,1,1]);
   // True jump relative to immediately previous update, but back to the
   // exact last rendered pose: the original RTT moved predicate is false.
   both([{revision:0},{pose:bCam,time:.02,revision:0},{pose:aCam,time:.04,revision:1}],[1,1,1]);
  });
  test(title+' omitted/default, steady motion and first valid epoch retain old cadence',()=>{
   both([{}, {pose:bCam,time:.04},{pose:cCam,time:.06,revision:0},{pose:cCam,time:interval+.001,revision:0},{pose:cCam,time:interval+.025,revision:0}], [1,1,1,2,2]);
   both([{revision:0},{pose:bCam,time:.04,revision:0},{pose:cCam,time:.06,revision:0},{pose:cCam,time:interval+.001,revision:0}],[1,1,1,2]);
  });
  test(title+' no-op accumulated movement, subthreshold edge and omitted/invalid token consume without early repaint',()=>{
   const p=(x)=>[x,-22,0,1.6];
   const steps=[{revision:0},{pose:p(.4),time:.01,revision:0},{pose:p(.8),time:.02,revision:0},{pose:p(1.2),time:.03,revision:0},
    {pose:p(1.2),time:.04,revision:1},{pose:p(1.4),time:.045,revision:2},
    {pose:p(1.8),time:.05},{pose:p(3),time:.055,revision:3},
    {pose:p(4),time:.060,revision:-1},{pose:p(5),time:.065,revision:4},
    {pose:p(6),time:.07,revision:1.5},{pose:p(7),time:.075,revision:5},
    {pose:p(8),time:.08,revision:'6'},{pose:p(9),time:.085,revision:6},
    {pose:p(9),time:interval+.001,revision:6}];
   both(steps,[...Array(14).fill(1),2]);
  });
  test(title+' overview/inactive consume revision; old body, resize, weather and ordinary exception paths',()=>{
   const steps=[{revision:0},{pose:bCam,time:.03,revision:1,overview:true},{pose:bCam,time:.04,revision:1},
    {pose:cCam,time:.05,revision:1},{pose:secondCam,time:.06,revision:2},{pose:cCam,time:.07,revision:3},
    {pose:[4,-20,.32,1.2],time:.08,revision:4},{pose:[4,-20,.32,1.2],time:.09,revision:5,dark:.6,wet:.4},
    {pose:[6,-20,.35,1.2],time:.09+interval+.01,revision:5,dark:.6,wet:.4,raise:true}];
   const v=both(steps,[1,1,2,2,3,4,5,6,6]);assert(v.out.at(-1).currentTargetRestored&&v.out.at(-1).exception);
   assert.equal(v.out[1].active,null);assert.equal(v.out[1].weightA,0);assert.equal(v.out[4].active,'B');assert.equal(v.out[4].weightA,0);
  });
  test(title+' inactive out of range consumes edge, no delayed repaint of returning body',()=>{
   const outside=[500,-800,0,1.6];
   both([{revision:0},{pose:outside,time:.03,revision:1},{pose:bCam,time:.04,revision:1},
    {pose:cCam,time:.05,revision:1}],[1,1,2,2]);
  });
  test(title+' pending first-night lamps retain exact old allocation frame; warm lamps may repaint',()=>{
   const prefix=[{revision:0,dark:.30},{pose:bCam,time:.045,revision:1,dark:.34},{pose:bCam,time:.06,revision:1,dark:.34},
    {pose:bCam,time:interval+.001,revision:1,dark:.34}];
   const old=both(prefix,[1,1,1,2],true);
   assert.equal(old.out[1].lamps,0);assert.equal(old.out[1].randomDelta,0);assert.equal(old.out[3].lamps,1);assert(old.out[3].randomDelta>0);
   const steps=[...prefix,{pose:cCam,time:interval+.04,revision:2,dark:.34}];
   const a=go(oldVersion,steps,true),b=go(newVersion,steps,true);
   identical(a.out.slice(0,-1),b.out.slice(0,-1));identical(deltaViews(a),[1,1,1,2,2]);identical(deltaViews(b),[1,1,1,2,3]);
   assert.equal(b.out.at(-1).lamps,1);assert.equal(b.out.at(-1).randomDelta,0);assert(b.out.at(-1).sameTarget&&b.out.at(-1).sameTexture);
   // Forced weather, resize and body changes still create the original lamps.
   const forced=both([{revision:0,dark:.30},{pose:bCam,time:.03,revision:1,dark:.6},
    {pose:[2,-21,.25,1.2],time:.04,revision:2,dark:.6},{pose:secondCam,time:.05,revision:3,dark:.6}],[1,2,3,4],true);
   assert.equal(forced.out[1].lamps,1);assert.equal(forced.out[3].lamps,2);
  });
  test(title+' exceptional early renderer failure restores target and consumes exactly one edge',()=>{
   const steps=[{revision:0},{pose:bCam,time:.045,revision:1,raise:true},{pose:bCam,time:.065,revision:1},{pose:bCam,time:interval+.001,revision:1}];
   const b=go(newVersion,steps);identical(deltaViews(b),[1,1,1,2]);assert.equal(b.out[1].calls,2);assert.equal(b.out[2].calls,2);
   assert(b.out[1].exception&&b.out[1].currentTargetRestored);assert.equal(b.out[1].randomDelta,0);
  });
 }
}
registerReflectionRevisionNativeCases(VendorT);
