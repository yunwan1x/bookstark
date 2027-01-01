import {capturePair} from './cube-pair.js'
import {coverShader} from './cover-reflection.js'
import * as T from 'three'
import {cabinExposure} from '../scenes/free/valley.js'
import {floorY} from '../scenes/free/network.js'
import {journeyCoat,illuminateCoat,exteriorWindow} from './vehicle-illumination.js'
import {worldLight} from './world-light.js'
import {receiveStreetSun} from './street-sun.js'
import {sidePanes,windscreen} from '../scenes/highway/highway-glass.js'
import {paintProbe,reflectionCamera} from '../scenes/highway/highway-radiance.js'
import {drivingCamera} from '../scenes/highway/highway-camera.js'
import {glassRain} from '../scenes/free/glass-rain.js'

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
function sampleSource(close,covered){
  const channels=covered?'vec4':'vec3'
  function read(image,depth,eye,frame){
    let ray='lookupRay(p,beam,'+eye+','+frame+')'
    if(close)ray='depthRay('+depth+',p-'+eye+',beam,'+ray+')'
    return covered?'underCover('+image+','+ray+',m,'+eye+',hit)':'textureLod('+image+','+ray+',m).rgb'
  }
  return (close?doorReflections:'')+(covered?coverShader:'')+`
uniform samplerCube lotImage,previousLot;
uniform vec3 lotEye,previousEye;
uniform vec4 lotFrame,previousFrame;
uniform float ready,progress,sunlight;
${covered?'const float room=0.;':'uniform float room;'}
vec3 lookupRay(vec3 p,vec3 beam,vec3 centre,vec4 frame){
  // The deck has fixed walls. On a street, each capture has its own
  // horizontal centre and road elevation, including during crossfades.
  // Fixed walls (+1) and the training alley (-1) retain world bounds.
  // Only a rolling outdoor frame (0) moves its bounds with the probe.
  float indoor=max(frame.w,0.);
  vec2 span=mix(vec2(26.,8.3),vec2(23.,9.1),indoor);
  vec3 v=p-centre;
  float limit=mix(5.,16.,indoor);
  v*=min(1.,limit/max(.001,length(v)));
  // The economical cockpit can travel farther than the short side of
  // the box between captures. Use the same bounded offset for both rays.
  vec3 point=mix(centre-frame.xyz+v,p-frame.xyz,abs(frame.w));
  vec3 d=mix(vec3(-1.),vec3(1.),step(vec3(0.),beam))*max(abs(beam),vec3(.0002));
  vec3 edge=vec3(d.x<0.?-span.x:span.x,d.y<0.?0.:mix(32.,3.54,indoor),
                 d.z<0.?-span.y:span.y);
  vec3 t=(edge-point)/d;
  t=mix(vec3(100.),t,step(vec3(.05),t));
  float r=clamp(min(t.x,min(t.y,t.z)),.44,48.);
  vec3 ray=beam+v/r;
  return normalize(mix(ray,beam,(1.-indoor)*smoothstep(.32,.84,beam.y)));
}
vec3 reflectedLot(vec3 p,vec3 beam,float rough,vec3 fallback){
  if(ready<.5)return fallback;
  float m=clamp(.19+rough*14.,.32,4.);
  ${covered?'RoofHit hit=projectRoof(p,beam,exp2(m)/float(textureSize(lotImage,0).x));':''}
  ${channels} light=${read('lotImage','lotDepth','lotEye','lotFrame')};
  if(progress<.999){
    ${channels} prior=${read('previousLot','previousDepth','previousEye','previousFrame')};
    light=mix(prior,light,progress);
  }
  vec3 rgb=${covered?'uncoverSky(light,beam,hit.spread)':'light'};
  if(room>.5){
    vec3 reflected=max(vec3(0.),rgb)*.94;
    // Thin strip lights can fall between texels of the room capture.
    reflected+=max(vec3(0.),fallback-.44)*.79;
    return mix(reflected,fallback,.067);
  }
  return mix(rgb,fallback,.038);
}`
}

function samples(room){
  const frame=new T.Vector4(0,0,0,room?1:-1)
  return {lotImage:{value:null},previousLot:{value:null},lotEye:{value:new T.Vector3()},previousEye:{value:new T.Vector3()},
    lotFrame:{value:frame},previousFrame:{value:frame.clone()},
    room:{value:+room},ready:{value:0},progress:{value:1},sunlight:{value:1}}
}

// Unlike a fleet material, the player's exterior and mirror copy never
// switch models or lighting rigs. Let the shader discard the other lamp
// families, wheel designs and indoor studio. The moving light and both
// rolling probes (including the trip through B2) remain live.
function journeyFinish(material){
  const {lampFamily,style}=material.uniforms
  if(!lampFamily||!style)return
  material.fragmentShader=material.fragmentShader
    .replace('uniform float lampFamily;','const float lampFamily='+lampFamily.value+'.;')
    .replace('uniform float style;','const float style='+style.value+'.;')
    .replace('uniform float outdoorEnv;','const float outdoorEnv=1.;')
}
function attachCoat(root,uniforms,probe,close=false){
  const lot=sampleSource(close,uniforms.coverCentre)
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
        float key=sunlight;
        #ifdef STREET_SUN
          if(key>.001)key*=streetSunAt(p,.14);
        #endif
        vec3 c=diff*mix(.33,.78,key)+metalSpec*key+coatEnv+coatSun*key;`)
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
    if(uniforms.coatLight)m.fragmentShader=illuminateCoat(m.fragmentShader)
    if(uniforms.doorFilm)exteriorWindow(m)
    if(uniforms.coverCentre)journeyFinish(m)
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
export function parkingLight(renderer,scene,layout,car,traffic,player,sideCar,cabin,roof,hidden,hdr,journeyFog=null){
  const room=!layout.outdoor
  const type=hdr?T.HalfFloatType:T.UnsignedByteType
  const size=layout.freeDrive?128:224
  const stage=cube(layout.freeDrive?192:384,type),rolling=[cube(size,type,true),cube(size,type,true)]
  const camera=new T.CubeCamera(near,far,stage)
  const fixed=samples(room),moving=samples(room)
  const lighting=layout.freeDrive?journeyCoat(scene,layout,type):null
  if(lighting?.cover)Object.assign(moving,lighting.cover.uniforms)
  if(lighting)fixed.lotFrame.value.set(0,floorY,0,1)
  const lotDepth={value:null},previousDepth={value:null}
  const buildings=[...(layout.outdoorSpec?.buildings??[]),...(layout.walls??[])]
  const lens=drivingCamera(renderer,car,hdr,true,layout.session),probe=reflectionCamera(car,hdr)
  const shade={value:room?.49:.92}
  const climate=layout.freeDrive?{value:new T.Vector4()}:null
  const windowGlass=windscreen(car,shade,climate),sideGlass=sidePanes(car,shade,climate)
  cabin.add(windowGlass,sideGlass)
  let drops
  let trim
  cabin.traverse(o=>{
    if(o.material?.uniforms?.keyLevel)trim=o.material.uniforms
  })
  for(const [i,p] of layout.parked.entries()){
    const direct=lighting?0:room?.61:sunVisibility(p,buildings,worldLight.sunDirW.value,p.h*.71)
    attachCoat(traffic.children[i],{...fixed,...lighting?.deck,sunlight:{value:direct}})
  }
  attachCoat(player,{...moving,...lighting?.body})
  attachCoat(sideCar,{...moving,...lighting?.body,lotDepth,previousDepth},null,true)
  attachCoat(cabin,moving,probe)
  if(lighting?.streetSun){
    for(const root of [player,sideCar,cabin])receiveStreetSun(root,lighting.streetSun)
  }
  let index=0,lastX,lastZ,travel=0,pending=0
  let capturedWeather,capturedDay,capturedDusk
  const origin=new T.Vector3()
  const aim=layout.aisle?.center??0
  function sample(rt,pos,hideCars,partial=false){
    const old=[renderer.autoClear,scene.fog,roof.visible,traffic.visible]
    const garage=roof.parent
    const deckVisible=garage?.visible
    // Captures are cached by travelled distance, not each light toggle.
    // Don't bake the live beam into a stale, omnidirectional reflection.
    const resumeLights=garage?.userData.pauseHeadlamps?.()
    const mask=[...hidden,player,sideCar]
    const visible=mask.map(o=>o.visible)
    try{
      mask.forEach(o=>o.visible=false)
      if(layout.freeDrive&&hideCars&&garage)garage.visible=true
      roof.visible=true
      traffic.visible=!hideCars
      camera.renderTarget=rt
      camera.position.copy(pos)
      renderer.autoClear=true
      // Match the street lighting program in the reflection cube. A
      // fogless pass would link every pedestrian and rider variant again
      // in the same three frames, 34 metres into a busy crossing.
      scene.fog=journeyFog
      if(!room&&!fixed.ready.value)renderer.shadowMap.needsUpdate=true
      if(partial)capturePair(renderer,scene,camera,pending)
      else camera.update(renderer,scene)
    }finally{
      ;[renderer.autoClear,scene.fog,roof.visible,traffic.visible]=old
      if(garage)garage.visible=deckVisible
      mask.forEach((o,i)=>o.visible=visible[i])
      resumeLights?.()
    }
  }
  return {lens,probe,capture(pose,config,compact=false,wipers=null){
    if(layout.freeDrive){
      const air=layout.session.air
      if(air)climate.value.set(air.condensation,air.fan,air.beads,air.drift)
      if(!layout.session.bus&&layout.session.rain&&!drops){
        drops=glassRain(car)
        windowGlass.add(drops.mesh)
      }
      if(!layout.session.bus)drops?.update(layout.session,wipers?.blades)
    }
    const sun=worldLight.sunDirW.value
    const cabin=layout.freeDrive&&cabinExposure(worldLight.cabinLight.value,layout.session,pose.y??0,worldLight.cloudCover.value,sun)
    const direct=cabin?cabin.x:room?0:sunVisibility(pose,buildings,sun)
    const pool=.5+.5*Math.cos(pose.x*Math.PI*.4)
    const level=cabin?cabin.y:room?.44+.25*pool:.35+.65*direct
    shade.value=room?.34+.17*pool:level
    moving.sunlight.value=direct
    worldLight.illumination.value=cabin?.y??(room?.65+.25*pool:.62+.38*level)
    if(trim){
      trim.keyLevel.value=direct
      trim.ambientLevel.value=cabin?.y??(room?.62+.23*pool:.73+.27*direct)
    }
    const p=lighting?lighting.update(pose,cabin,worldLight.cloudCover.value,wipers?.blades):pose
    if(config.measure||config.sensorCapture)return
    // A parked car cannot see streets streamed in around a distant bus.
    if(p!==pose&&moving.ready.value&&Math.hypot(p.x-pose.x,p.z-pose.z)>95)return
    const first=!fixed.ready.value
    if(first){
      // Also after context restoration, allocate all mip levels before
      // CubeCamera temporarily disables them for its first five faces.
      for(const rt of [stage,...rolling])renderer.initRenderTarget(rt)
      if(lighting?.cover)renderer.initRenderTarget(lighting.cover.target)
      // A restored journey may start kilometres away from the parked
      // row in B2. Their single static capture belongs to the deck.
      if(layout.freeDrive)fixed.lotEye.value.set(0,floorY+1.31,0)
      else fixed.lotEye.value.set(room?0:layout.start.x,1.31,room?aim:layout.start.z)
      sample(stage,fixed.lotEye.value,true)
      fixed.lotImage.value=fixed.previousLot.value=stage.texture
      fixed.ready.value=1
    }
    lighting?.cover?.capture(renderer,scene,layout.session,journeyFog)
    // Blend once per sample, in distance travelled. Reversing in a bay
    // must never fade the previously discarded street view back in.
    const distance=Math.hypot(p.x-moving.lotEye.value.x,p.z-moving.lotEye.value.z)
    if(lastX!==undefined)travel+=Math.hypot(p.x-lastX,p.z-lastZ)
    lastX=p.x;lastZ=p.z
    // In the moving cockpit the windshield and bonnet already sample the
    // forward scene. Refresh the secondary cube gradually, never all six
    // faces on one moving frame.
    const interval=layout.freeDrive&&compact?(config.view===0?34:12):layout.freeDrive?5:.91
    // Changing time or weather from the map can leave the vehicle
    // stationary. Refresh and publish the new light at zero travel too.
    const q=layout.session
    const skyChanged=layout.freeDrive&&(q.weather!==capturedWeather||
      Math.abs(q.day-capturedDay)>.13||Math.abs(q.dusk-capturedDusk)>.2)
    if(pending||!moving.ready.value||distance>interval||skyChanged){
      const fresh=!moving.ready.value||distance>(layout.freeDrive?48:2.15)
      const partial=compact&&!fresh&&!renderer.xr.enabled
      if(!pending||!partial){
        origin.set(p.x,car.eye+.07+(p.y||0),p.z)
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
      moving.previousFrame.value.copy(moving.lotFrame.value)
      if(layout.freeDrive){
        const y=origin.y-car.eye-.07
        if(Math.abs(origin.x)<=23&&Math.abs(origin.z)<=9.1&&Math.abs(y-floorY)<.6)
          moving.lotFrame.value.set(0,floorY,0,1)
        else moving.lotFrame.value.set(origin.x,y,origin.z,0)
      }
      index=1-index
      moving.lotImage.value=rolling[index].texture
      moving.previousLot.value=rolling[fresh?index:1-index].texture
      lotDepth.value=rolling[index].depthTexture
      previousDepth.value=rolling[fresh?index:1-index].depthTexture
      if(fresh){
        moving.previousEye.value.copy(moving.lotEye.value)
        moving.previousFrame.value.copy(moving.lotFrame.value)
      }
      moving.ready.value=1
      if(layout.freeDrive){
        capturedWeather=q.weather;capturedDay=q.day;capturedDusk=q.dusk
      }
      if(fresh||skyChanged)travel=.86
    }
    moving.progress.value=T.MathUtils.smoothstep(travel,.01,.86)
    return !room&&first // the empty-street probe wrote a different shadow map
  },dispose(){
    lighting?.cover?.dispose()
    stage.dispose()
    for(const rt of rolling)releaseProbe(renderer,rt)
    lens.dispose();probe.dispose()
    worldLight.illumination.value=1
  }}
}
