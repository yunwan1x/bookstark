import * as T from 'three'
import {worldLight} from './world-light.js'
import {sidePanes,windscreen} from '../scenes/highway/highway-glass.js'
import {paintProbe,reflectionCamera} from '../scenes/highway/highway-radiance.js'
import {drivingCamera} from '../scenes/highway/highway-camera.js'

const near=.09,far=118

// A cube centred over the car can be a metre from the side of the door
// seen in the wing mirror. Intersect the reflected ray with the captured
// walls, parked cars and strip lights in the cube's own depth space.
const doorReflections=`
uniform samplerCube lotDepth,previousDepth;
float roomDistance(samplerCube depths,vec3 at){
  float depth=textureLod(depths,at,0.).r;
  vec3 v=abs(at);
  // Depth on a cube face is measured along that face's principal axis.
  return ${near*far}/(${far}.0-depth*${far-near})-max(v.x,max(v.y,v.z));
}
vec3 depthRay(samplerCube depths,vec3 offset,vec3 beam,vec3 distant){
  float t=.095,lo=0.,hi=0.;
  for(int i=0;i<11;i++){
    if(roomDistance(depths,offset+beam*t)<0.){hi=t;break;}
    lo=t;t=t*1.64+.087;
  }
  if(hi<=0.)return distant;
  for(int i=0;i<5;i++){
    float mid=.5*(lo+hi);
    if(roomDistance(depths,offset+beam*mid)>0.)lo=mid;
    else hi=mid;
  }
  // A discontinuity between two objects can give a false intersection.
  // Fade at uncertain silhouettes instead of stretching the foreground.
  vec3 hit=offset+beam*lo;
  float miss=abs(roomDistance(depths,hit));
  float reliable=1.-smoothstep(.025+.029*lo,.13+.11*lo,miss);
  // Only close neighbours need the full depth correction. A room-space
  // projection is steadier at a distance, where one cube texel can cover
  // both a window reveal and the shop front on the other side of a road.
  reliable*=1.-smoothstep(2.2,6.3,lo);
  return normalize(mix(distant,normalize(hit),reliable));
}
`

// A hard-coded sky on the glass is conspicuous in an alley. Capture the
// buildings and lamps without the cars first. The moving car can then see
// the parked row, which in turn samples only the first, independent cube.
const sampleSource=`
uniform samplerCube lotImage,previousLot;
uniform vec3 lotEye,previousEye;
uniform vec4 limits;
uniform float ready,progress,sunlight,room;
vec3 lookupRay(vec3 p,vec3 beam,vec3 centre){
  // Project onto the local room or street. The intersection stays fixed as
  // the observer moves, including along an end wall or under a ceiling strip.
  vec3 d=sign(beam+.000001)*max(abs(beam),vec3(.0002));
  vec3 edge=vec3(d.x<0.?limits.x:limits.y,d.y<0.?0.:mix(32.,3.54,room),
                 d.z<0.?limits.z:limits.w);
  vec3 t=(edge-p)/d;
  t=mix(vec3(100.),t,step(vec3(.05),t));
  float r=clamp(min(t.x,min(t.y,t.z)),.44,48.);
  vec3 v=p-centre;
  float limit=mix(5.,16.,room);
  vec3 ray=beam+v*(min(1.,limit/max(.001,length(v)))/r);
  return normalize(mix(ray,beam,(1.-room)*smoothstep(.32,.84,beam.y)));
}
vec3 reflectedLot(vec3 p,vec3 beam,float rough,vec3 fallback){
  if(ready<.5)return fallback;
  float m=clamp(.19+rough*14.,.32,4.);
  vec3 rgb=textureLod(lotImage,lookupRay(p,beam,lotEye),m).rgb;
  if(progress<.999){
    vec3 prior=textureLod(previousLot,lookupRay(p,beam,previousEye),m).rgb;
    rgb=mix(prior,rgb,progress);
  }
  if(room>.5){
    vec3 reflected=max(vec3(0.),rgb)*.94;
    // Thin strip lights can fall between texels of the room capture.
    reflected+=max(vec3(0.),fallback-.44)*.79;
    return mix(reflected,fallback,.067);
  }
  return mix(rgb,fallback,.038);
}`

function samples(room,bounds){
  return {lotImage:{value:null},previousLot:{value:null},lotEye:{value:new T.Vector3()},previousEye:{value:new T.Vector3()},
    limits:{value:bounds},room:{value:room?1:0},ready:{value:0},progress:{value:1},sunlight:{value:1}}
}
function attachCoat(root,uniforms,probe,close=false){
  const lot=close?doorReflections+sampleSource
    .replace('lookupRay(p,beam,lotEye)','depthRay(lotDepth,p-lotEye,beam,lookupRay(p,beam,lotEye))')
    .replace('lookupRay(p,beam,previousEye)','depthRay(previousDepth,p-previousEye,beam,lookupRay(p,beam,previousEye))')
    :sampleSource
  const done=new Set()
  root.traverse(obj=>{
    const m=obj.material
    if(!m?.uniforms?.paint||!m.fragmentShader.includes('vec3 probe(')||done.has(m))return
    done.add(m)
    Object.assign(m.uniforms,uniforms,probe?.uniforms)
    const capture=(beam,rough)=>'reflectedView(p,'+beam+',reflectedLot(p,'+beam+','+rough+',probe('+beam+','+rough+')))'
    m.fragmentShader=lot+(probe?paintProbe:'')+m.fragmentShader
      .replace('probe(r,.04)*(.035+.54*fresnel)',capture('r','.04')+'*(.077+1.01*fresnel)')
      .replace('probe(r,.09)*(.12+.42*fresnel)',capture('r','.09')+'*(.14+.89*fresnel)')
      .replace('vec3 c=diff+metalSpec+coatEnv+coatSun;',`
        vec3 c=diff*mix(.33,.78,sunlight)+metalSpec*sunlight+coatEnv+coatSun*sunlight;`)
      .replace('(.78+.08*cos(p.x*1.25664)+.014*flake)','(.38+.07*cos(p.x*1.25664)+.011*flake)')
      .replace('vec3 opposite=probe(-viewW,.09);',
        'vec3 opposite=reflectedLot(p,-viewW,.09,probe(-viewW,.09));')
      .replace('vec3 env=probe(R,rough);',`
        // A clear coat shows sharp lights at grazing incidence, softer
        // building reflections across the middle of a panel.
        if(kind<1.5)rough+=mix(.074,.023,F);
        else if(kind<2.5)rough+=mix(.046,.016,F);
        ${close?'if(kind<2.5)rough=mix(.048,.016,F);':''}
        vec3 env=reflectedLot(p,R,rough,probe(R,rough));
        float glass=step(1.5,kind)*(1.-step(2.5,kind));
        if(outdoorEnv>.5){
          L*=.79+.28*sunlight+.09*glass;
          gloss*=mix(1.07,.469,glass)+.28*F;
        }else{
          L*=.92;
          gloss*=mix(1.26,.799,glass);
        }
        ${close?`
        if(kind<1.5){
          // The oblique angle in a wing mirror shows mostly clearcoat.
          // Attenuate the base layer where Fresnel reflection is strongest.
          L*=.94-.57*F;
          gloss=mix(.475,.93,F);
        }`:''}`)
      .replace('sunGlint;','sunGlint*sunlight*(1.-.53*glass*smoothstep(.805,.96,pos.y));')
      .replace('c=base*max(.09,L)+reflected;',`
        c=base*max(.09,L)+reflected;
        c+=max(vec3(.0),env-.72)*gloss*.085;
        c*=vec3(.935,.97,1.); `)
    m.needsUpdate=true
  })
}

export function sunVisibility(p,buildings,sun,eye=1.24){
  let light=1
  for(const b of buildings){
    const h=b.h??0
    if(h<=eye)continue
    const vx=(b.x-p.x)/sun.x,vz=(b.z-p.z)/sun.z
    const sx=.5*b.w/Math.abs(sun.x),sz=.5*b.l/Math.abs(sun.z)
    const from=Math.max(0,vx-sx,vz-sz),to=Math.min(vx+sx,vz+sz,(h-eye)/sun.y)
    light=Math.min(light,T.MathUtils.smoothstep(from-to,-.51,.36))
  }
  return light
}
function cube(n,type,depth=false){
  const rt=new T.WebGLCubeRenderTarget(n,{type,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  if(depth)rt.depthTexture=new T.CubeDepthTexture(n,T.UnsignedIntType)
  return rt
}

// CubeCamera.update initialises the six face cameras on the first full
// capture. Reuse those axes and one fixed origin for subsequent batches.
// Pair the expensive street views with the ceiling and ground.
const faces=[0,2,1,3,4,5]
function capturePair(renderer,scene,camera,start){
  const rt=camera.renderTarget,texture=rt.texture
  const target=renderer.getRenderTarget(),face=renderer.getActiveCubeFace(),level=renderer.getActiveMipmapLevel()
  const mip=texture.generateMipmaps
  camera.updateMatrixWorld()
  try{
    for(let i=start;i<start+2;i++){
      texture.generateMipmaps=mip&&i===5
      renderer.setRenderTarget(rt,faces[i])
      renderer.render(scene,camera.children[faces[i]])
    }
    if(start===4)texture.needsPMREMUpdate=true
  }finally{
    texture.generateMipmaps=mip
    renderer.setRenderTarget(target,face,level)
  }
}
// In the bundled Three r185 the separate cube depth attachment is created
// directly by WebGLTextures, outside the texture-source cache. Its dispose
// callback clears the properties without deleting that GL object. Keep the
// handle only until disposal and check ownership again on newer renderers.
export function releaseProbe(renderer,rt){
  const depth=rt.depthTexture
  const handle=depth?.isCubeDepthTexture&&renderer.properties?.get(depth)?.__webglTexture
  rt.dispose()
  if(handle){
    const gl=renderer.getContext()
    if(gl.isTexture(handle))gl.deleteTexture(handle)
  }
}
export function parkingLight(renderer,scene,layout,car,traffic,player,sideCar,cabin,roof,hidden,hdr){
  const room=!layout.outdoor
  const type=hdr?T.HalfFloatType:T.UnsignedByteType
  const stage=cube(384,type),rolling=[cube(224,type,true),cube(224,type,true)]
  const camera=new T.CubeCamera(near,far,stage)
  const bounds=room?new T.Vector4(-23,23,-9.1,9.1):new T.Vector4(-26,26,-8.3,8.3)
  const fixed=samples(room,bounds),moving=samples(room,bounds)
  const lotDepth={value:null},previousDepth={value:null}
  const buildings=[...(layout.outdoorSpec?.buildings??[]),...(layout.walls??[])]
  const lens=drivingCamera(renderer,car,hdr,true),probe=reflectionCamera(car,hdr)
  const shade={value:room?.49:.92}
  const windowGlass=windscreen(car,shade),sideGlass=sidePanes(car,shade)
  cabin.add(windowGlass,sideGlass)
  let trim
  cabin.traverse(o=>{
    if(o.material?.uniforms?.keyLevel)trim=o.material.uniforms
  })
  for(const [i,p] of layout.parked.entries()){
    const direct=room?.61:sunVisibility(p,buildings,worldLight.sunDirW.value,p.h*.71)
    attachCoat(traffic.children[i],{...fixed,sunlight:{value:direct}})
  }
  attachCoat(player,moving)
  attachCoat(sideCar,{...moving,lotDepth,previousDepth},null,true)
  attachCoat(cabin,moving,probe)
  let index=0,lastX,lastZ,travel=0,pending=0
  const origin=new T.Vector3()
  const aim=layout.aisle?.center??0
  function sample(rt,pos,hideCars,partial=false){
    const old=[renderer.autoClear,scene.fog,roof.visible,traffic.visible]
    const garage=roof.parent
    // Captures are cached by travelled distance, not each light toggle.
    // Don't bake the live beam into a stale, omnidirectional reflection.
    const resumeLights=garage?.userData.pauseHeadlamps?.()
    const mask=[...hidden,player,sideCar]
    const visible=mask.map(o=>o.visible)
    try{
      mask.forEach(o=>o.visible=false)
      roof.visible=true
      traffic.visible=!hideCars
      camera.renderTarget=rt
      camera.position.copy(pos)
      renderer.autoClear=true
      scene.fog=null
      if(!room&&!fixed.ready.value)renderer.shadowMap.needsUpdate=true
      if(partial)capturePair(renderer,scene,camera,pending)
      else camera.update(renderer,scene)
    }finally{
      ;[renderer.autoClear,scene.fog,roof.visible,traffic.visible]=old
      mask.forEach((o,i)=>o.visible=visible[i])
      resumeLights?.()
    }
  }
  return {lens,probe,capture(p,config,compact=false){
    const sun=worldLight.sunDirW.value
    const direct=room?0:sunVisibility(p,buildings,sun)
    const pool=.5+.5*Math.cos(p.x*Math.PI*.4)
    const level=room?.44+.25*pool:.35+.65*direct
    shade.value=room?.34+.17*pool:level
    moving.sunlight.value=direct
    worldLight.illumination.value=room?.65+.25*pool:.62+.38*level
    if(trim){
      trim.keyLevel.value=direct
      trim.ambientLevel.value=room?.62+.23*pool:.73+.27*direct
    }
    if(config.measure||config.sensorCapture)return
    const first=!fixed.ready.value
    if(first){
      // Also after context restoration, allocate all mip levels before
      // CubeCamera temporarily disables them for its first five faces.
      for(const rt of [stage,...rolling])renderer.initRenderTarget(rt)
      fixed.lotEye.value.set(room?0:layout.start.x,1.31,room?aim:layout.start.z)
      sample(stage,fixed.lotEye.value,true)
      fixed.lotImage.value=fixed.previousLot.value=stage.texture
      fixed.ready.value=1
    }
    // Blend once per sample, in distance travelled. Reversing in a bay
    // must never fade the previously discarded street view back in.
    const distance=Math.hypot(p.x-moving.lotEye.value.x,p.z-moving.lotEye.value.z)
    if(lastX!==undefined)travel+=Math.hypot(p.x-lastX,p.z-lastZ)
    lastX=p.x;lastZ=p.z
    if(pending||!moving.ready.value||distance>.91){
      const fresh=!moving.ready.value||distance>2.15
      const partial=compact&&!fresh&&!renderer.xr.enabled
      if(!pending||!partial){
        origin.set(p.x,car.eye+.07,p.z)
        travel=0
      }
      // At .91 m the old .86 m blend has finished. Retire both samplers
      // before writing that buffer. Publish colour and depth together only
      // after the final pair, including when the car stops mid-capture.
      if(partial){
        moving.progress.value=1
        moving.previousLot.value=moving.lotImage.value
        previousDepth.value=lotDepth.value
      }
      sample(rolling[1-index],origin,false,partial)
      if(partial){
        pending+=2
        if(pending<6)return false
      }
      pending=0
      moving.previousEye.value.copy(moving.lotEye.value)
      moving.lotEye.value.copy(origin)
      index=1-index
      moving.lotImage.value=rolling[index].texture
      moving.previousLot.value=rolling[fresh?index:1-index].texture
      lotDepth.value=rolling[index].depthTexture
      previousDepth.value=rolling[fresh?index:1-index].depthTexture
      if(fresh)moving.previousEye.value.copy(moving.lotEye.value)
      moving.ready.value=1
      if(fresh)travel=.86
    }
    moving.progress.value=T.MathUtils.smoothstep(travel,.01,.86)
    return !room&&first // the empty-street probe wrote a different shadow map
  },dispose(){
    stage.dispose()
    for(const rt of rolling)releaseProbe(renderer,rt)
    lens.dispose();probe.dispose()
    worldLight.illumination.value=1
  }}
}
