import {T,ActorT,Renderer} from './qa-engine-bridge.mjs';
import {venueScene} from './venue-walk.js';
import {streetMaterials} from './community-street.js';
import {contactTexture} from './atmosphere.js';
import {loadCitySurfaces,cityFinish,citySurfaceUniforms} from './city-surfaces.js';

const W=480,H=320;
const now=()=>performance.now();
class SmokeGate extends Error{constructor(code){super(code);this.qaCode=code;}}
const ensure=(test,code)=>{if(!test)throw new SmokeGate(code);};
function base64(bytes){
  let s='';
  for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return btoa(s);
}
const countPixels=(a,b)=>{
  let n=0;
  for(let i=0;i<a.length;i+=4)if(a[i]!==b[i]||a[i+1]!==b[i+1]||a[i+2]!==b[i+2]||a[i+3]!==b[i+3])n++;
  return n;
};
function capture(renderer,r,phase){
  const v=r.v;r.resetDraws();
  const start=now();renderer.render(v.scene,v.camera);
  const gl=renderer.getContext(),rgba=new Uint8Array(W*H*4);
  ensure(gl.drawingBufferWidth===W&&gl.drawingBufferHeight===H,'actual-buffer-size');
  gl.readPixels(0,0,W,H,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
  ensure(gl.getError()===gl.NO_ERROR&&!gl.isContextLost(),'actual-webgl-error');
  const info=renderer.info.render;
  const batches=r.draws();
  ensure(info.calls===2&&info.triangles===36&&batches.floor===1&&batches.box===1,'actual-draw-contract');
  // Verify the actual top faces of both submitted stock instances are visible
  // in the readback: projected sample comes from real instance transforms.
  // No camera/geometry/texture modification or second render.
  const boxPixels=r.visibleBoxes(rgba);
  ensure(boxPixels.every(n=>n>=5),'both-stock-boxes-visible');
  const sample=new Set();
  for(let i=0;i<rgba.length;i+=4*19)sample.add((rgba[i]<<24)|(rgba[i+1]<<16)|(rgba[i+2]<<8)|rgba[i+3]);
  ensure(sample.size>=12,'actual-pixels-empty');
  return {phase,bytes:rgba,record:{phase,width:W,height:H,elapsedMs:now()-start,
    atlasReady:citySurfaceUniforms.mzCityAtlasReady.value,draws:info.calls,triangles:info.triangles,batchDraws:batches,instanceCounts:r.instanceCounts,boxPixels,
    geometries:renderer.info.memory.geometries,textures:renderer.info.memory.textures,pixelVariety:sample.size,
    rgba:base64(rgba),png:renderer.domElement.toDataURL('image/png').split(',')[1]}};
}
function room(T,m){
  const v=venueScene(T,m,{name:'fictional-component-smoke'},0x95b2c3);
  const k=v.kit();
  // Existing stock geometry and real atlas shader; not a catalogue or real owner.
  const mat=cityFinish(v.material({roughness:.84}),'pavers');
  k.finishBox(mat,0,-.12,0,6,.24,6,'#c8c7c1');
  k.box(-.95,.65,0,.70,1.30,.92,'#a96b48');
  k.box(.70,.44,-.45,1.14,.88,.86,'#557989');
  v.finish();
  v.camera.aspect=W/H;v.camera.updateProjectionMatrix();
  v.camera.position.set(5.3,3.5,6.5);v.camera.lookAt(0,.25,0);
  // Production landmarkKit: finishBox uses m.unit+custom material;
  // box uses m.unit+m.shape. Stock streetMaterials.unit is BoxGeometry(1,1,1).
  const meshes=[];let released=0;
  v.root.traverse(o=>{if(o.isInstancedMesh){meshes.push(o);o.addEventListener('dispose',()=>released++);}});
  const floor=meshes.find(o=>o.material===mat),box=meshes.find(o=>o.material===m.shape);
  ensure(meshes.length===2&&floor&&box&&floor.geometry===m.unit&&box.geometry===m.unit&&
    m.unit.index?.count===36&&floor.count===1&&box.count===2,'actual-batch-geometry-contract');
  const owned=meshes.length,draws={floor:0,box:0};
  for(const [name,mesh] of [['floor',floor],['box',box]]){
    const original=mesh.onBeforeRender;
    mesh.onBeforeRender=function(...args){
      original?.apply(this,args);
      ensure(this===mesh&&args[3]===m.unit&&args[4]===mesh.material,'actual-render-hook-contract');
      draws[name]++;
    };
  }
  return {v,instanceCounts:{floor:floor.count,box:box.count},resetDraws(){draws.floor=draws.box=0;},
    draws(){return {...draws};},
    visibleBoxes(rgba){
      const values=[];
      // Shader lighting and material stay original. Red/blue dominance on
      // projected upper-face center patches independently identifies both boxes.
      for(let i=0;i<2;i++){
        const matrix=new T.Matrix4();box.getMatrixAt(i,matrix);
        const p=new T.Vector3(0,.5,0).applyMatrix4(matrix).applyMatrix4(box.matrixWorld).project(v.camera);
        ensure(p.x>-.95&&p.x<.95&&p.y>-.95&&p.y<.95&&p.z>-1&&p.z<1,'stock-box-frustum');
        const x=Math.round((p.x+1)*W/2),y=Math.round((p.y+1)*H/2);
        let hits=0;
        for(let dy=-2;dy<=2;dy++)for(let dx=-2;dx<=2;dx++){
          const j=((y+dy)*W+x+dx)*4,r=rgba[j],g=rgba[j+1],b=rgba[j+2];
          if(i===0?r>g+9&&r>b+15:b>r+8&&g>r+5)hits++;
        }
        values.push(hits);
      }
      return values;
    },close(){
    v.dispose();
    return {owned,released,sceneChildren:v.scene.children.length,ok:owned===released&&v.scene.children.length===0};
  }};
}
async function waitAtlas(){
  const limit=now()+10000;
  while(citySurfaceUniforms.mzCityAtlasReady.value!==1&&now()<limit)await new Promise(r=>setTimeout(r,20));
  ensure(citySurfaceUniforms.mzCityAtlasReady.value===1,'atlas-readiness-timeout');
}
function ownMaterials(m,contact){
  const materials=new Set(),geometries=new Set(),textures=new Set([contact]);
  for(const x of Object.values(m)){
    if(x?.isMaterial){materials.add(x);if(x.map?.isTexture)textures.add(x.map);}
    if(x?.isBufferGeometry)geometries.add(x);
  }
  const atlas=citySurfaceUniforms.mzCityAtlas.value;
  if(atlas?.isTexture)textures.add(atlas);
  const all=[...materials,...geometries,...textures];let released=0;
  for(const x of all)x.addEventListener('dispose',()=>released++);
  for(const x of all)x.dispose();
  return {count:all.length,released,ok:released===all.length};
}
export async function runSmoke(){
  let phase='browser-init',renderer,firstRoom,secondRoom,m,contact,stock=null,firstRelease=null,secondRelease=null,actorAPI=null,
    frames=[],contextLost=false,renderDisposed=false,firstToStable=null,stableToReentry=null,err=null;
  try{
    const keys=['Group','Bone','Skeleton','SkinnedMesh','BufferGeometry','BufferAttribute','Float32BufferAttribute',
      'Uint16BufferAttribute','MeshStandardMaterial','MeshPhysicalMaterial','Color','CanvasTexture',
      'SRGBColorSpace','DoubleSide','PlaneGeometry','Sphere','Vector3'];
    const shared=keys.filter(k=>k in T);
    ensure(Object.keys(ActorT).length===keys.length&&keys.every(k=>k==='SRGBColorSpace'?typeof ActorT[k]==='string':
      k==='DoubleSide'?ActorT[k]===2:typeof ActorT[k]==='function')&&shared.length===12&&shared.every(k=>ActorT[k]===T[k]),'actor-api-contract');
    actorAPI={members:17,constructors:15,shared:12,actorRendered:false};
    renderer=new Renderer({antialias:true,powerPreference:'high-performance'});
    renderer.setPixelRatio(1);renderer.setSize(W,H,false);
    renderer.localClippingEnabled=true;
    // Ordinary indoor component, fixed test profile; not whole-game renderer flags.
    renderer.shadowMap.enabled=false;renderer.shadowMap.autoUpdate=false;
    document.body.appendChild(renderer.domElement);
    ensure(renderer.getContext() instanceof WebGL2RenderingContext,'actual-webgl2-required');
    phase='browser-assets';loadCitySurfaces(T);
    contact=contactTexture(T);m=streetMaterials(T,contact);
    firstRoom=room(T,m);
    phase='browser-first';const a=capture(renderer,firstRoom,'first');frames.push(a.record);
    ensure(a.record.atlasReady===0,'first-atlas-not-cold');
    phase='browser-stable';await waitAtlas();const b=capture(renderer,firstRoom,'stable');frames.push(b.record);
    firstToStable=countPixels(a.bytes,b.bytes);
    ensure(firstToStable>0,'atlas-effect-unobserved');
    phase='browser-reentry';firstRelease=firstRoom.close();firstRoom=null;
    ensure(firstRelease.ok,'first-dispose-incomplete');
    secondRoom=room(T,m);
    const c=capture(renderer,secondRoom,'reentry');frames.push(c.record);
    stableToReentry=countPixels(b.bytes,c.bytes);
    ensure(c.record.atlasReady===1&&stableToReentry===0&&b.record.draws===c.record.draws&&b.record.triangles===c.record.triangles,'reentry-phase-changed');
    phase='browser-dispose';secondRelease=secondRoom.close();secondRoom=null;
    ensure(secondRelease.ok,'second-dispose-incomplete');
  }catch(e){
    const allowed=new Set(['Error','ReferenceError','TypeError','RangeError','SyntaxError','DOMException']);
    const known=String(e?.stack||'').match(/renderer-smoke-client\.mjs:(\d+):\d+/);
    err={phase,errorClass:allowed.has(e?.name)?e.name:'Error',code:
      e instanceof SmokeGate?e.qaCode:'unexpected-exception',
      role:'fixture',qaLine:known?Number(known[1]):null};
  }finally{
    try{
      if(firstRoom){firstRelease=firstRoom.close();firstRoom=null;}
      if(secondRoom){secondRelease=secondRoom.close();secondRoom=null;}
      if(m&&contact)stock=ownMaterials(m,contact);
      if(renderer){
        const gl=renderer.getContext();renderer.dispose();renderDisposed=true;renderer.forceContextLoss();
        contextLost=gl.isContextLost();renderer.domElement.remove();
      }
    }catch(e){err??={phase:'browser-dispose',errorClass:'Error',code:'actual-cleanup-error',role:'fixture',qaLine:null};}
  }
  if(!err&&!(stock?.ok&&renderDisposed&&contextLost&&firstRelease?.ok&&secondRelease?.ok)){
    err={phase:'browser-dispose',errorClass:'Error',code:'actual-cleanup-incomplete',role:'fixture',qaLine:null};
  }
  return {status:err?'HOLD':'GO',error:err,frames,firstToStable,stableToReentry,firstRelease,secondRelease,stock,renderDisposed,contextLost,actorAPI};
}
