import {wetConcrete} from './shower.js'
import {wetRunway} from './wet-runway.js'
import {approachBeam} from './runway-surface.js'
import * as T from 'three'
import {lightPosition} from './light-position.js'

// Reflect the camera about y=0. Reversing the up axis restores the winding of
// faces in the reflected view. The floor samples the flipped result in screen space.
export function floorReflection(floor,software,wet=false) {
  const width=software?608:1024
  const height=Math.round(width*9/16)
  const apron=wet&&floor.userData.apronMaterial
  const buffer=new T.WebGLRenderTarget(width,height,{
    generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter,
    depthTexture:wet?new T.DepthTexture(width,height):null
  })
  const reflected=new T.PerspectiveCamera(),size=new T.Vector2(),aim=new T.Vector3()
  const material=floor.material,active={value:0},clearColor=new T.Color()
  const image={value:null},depth={value:null}
  const rainTime={value:0},clip={value:new T.Vector2()}
  const lastEye=new T.Vector3(),lastPose=new T.Quaternion(),lastProjection=new T.Matrix4()
  let lastService=-Infinity
  buffer.addEventListener('dispose',()=>{lastService=-Infinity})
  // An inactive shader branch alone cannot prevent a WebGL feedback loop
  // if a receiver is accidentally included in the reflected camera's layer.
  function bind(visible){
    active.value=+visible
    image.value=visible?buffer.texture:null
    depth.value=visible?buffer.depthTexture:null
  }
  const emitter=new T.Vector3()
  const lights=wet&&{approachAircraft:{value:new T.Vector4(0,0,0,0)},approachLamp:{value:new T.Vector4(0,0,0,0)},
    bellyBeacon:{value:new T.Vector4(0,0,0,0)}}
  const concrete=apron?[apron,...(apron.userData.paint??[])]:[]
  const receivers=wet?new Set([material,...concrete,...(floor.userData.runwayPaint??[]).map(p=>p.material)]):[]
  const turf=wet&&floor.userData.turf
  if(turf)receivers.add(turf.material)
  const hooks=[]
  for(const m of receivers){
    const compile=m.onBeforeCompile,key=m.customProgramCacheKey
    hooks.push(()=>{m.onBeforeCompile=compile;m.customProgramCacheKey=key})
  }
  if(turf){
    // The mown infield is lower than the paving and scatters light
    // diffusely. Keep its own turf and gravel albedo, without projecting
    // the planar reflection or adding a light pass over the grass.
    const m=turf.material,prepare=m.onBeforeCompile
    m.onBeforeCompile=shader=>{
      prepare(shader)
      shader.uniforms.approachAircraft=lights.approachAircraft
      shader.uniforms.approachLamp=lights.approachLamp
      shader.uniforms.turfHeight={value:turf.position.y}
      shader.fragmentShader=approachBeam+'uniform float turfHeight;\n'+shader.fragmentShader.replace(
        '#include <opaque_fragment>',`
          vec2 surface=vec2(groundMetres.x,-groundMetres.y);
          outgoingLight+=landingBeam(surface,.86,turfHeight)*diffuseColor.rgb;
          #include <opaque_fragment>`)
    }
  }
  for(const m of concrete)wetConcrete(m,{
    ...lights,apronMirror:image,apronDepth:depth,apronClip:clip,apronPaint:{value:+(m!==apron)},
    reflectApron:active,apronScreen:{value:size},rainTime
  })
  const runway=wet&&wetRunway(floor,{
    ...lights,floorReflection:image,runwayDepth:depth,runwayClip:clip,
    activeReflection:active,screenSize:{value:size}
  })
  if(!wet)material.onBeforeCompile=shader=>{
    shader.uniforms.floorReflection=image
    shader.uniforms.activeReflection=active
    shader.uniforms.screenSize={value:size}
    shader.fragmentShader='uniform sampler2D floorReflection; uniform float activeReflection; uniform vec2 screenSize;\n'+shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `vec2 coord=gl_FragCoord.xy/screenSize;
       float enamel=texture2D(map,vMapUv).r;
       vec2 shift=vec2(normal.x,normal.y)*.001+(enamel-.29)*vec2(.026,.061);
       vec3 reflection=texture2D(floorReflection,vec2(coord.x,1.-coord.y)+shift,2.13).rgb;
       float edge=1.-abs(dot(normal,normalize(vViewPosition)));
       float reflectance=(.069+.235*pow(edge,2.))*smoothstep(.021,.181,diffuseColor.g);
       // Floor UVs run across the 217 m bay with 17 epoxy tiles.
       vec2 m=(vMapUv-8.5)*(217./17.);
       vec2 seam=abs(fract((m+vec2(2.1,1.8))/6.)-.5)*6.;
       float joint=1.-smoothstep(.006,.021+fwidth(m.x)*.4,min(seam.x,seam.y));
       float wheel=abs(m.x+.046*sin(m.y*.246));
       float track=min(min(abs(wheel-5.5),abs(wheel-1.92)),abs(wheel-.51));
       float ruts=(1.-smoothstep(.075,.48,abs(track-.35)))*smoothstep(-13.,6.,m.y);
       float grit=texture2D(map,vMapUv*.32).g;
       float wash=clamp(.73+.83*grit-.25*ruts,.57,1.11);
       float daylight=smoothstep(8.,72.,m.y);
       vec3 gloss=mix(outgoingLight*.65,reflection,reflectance*wash);
       float pool=exp(-.00115*dot(m,m));
       outgoingLight=gloss*(.79+daylight*.52+.2*pool)*wash*(1.-joint*.45);
       // Soft sky ribbons from the actual north lights between the trusses.
       outgoingLight+=vec3(.065,.078,.098)*(.23+.77*pool)*pow(.5+.5*cos((m.y-9.)*.3491),6.)*smoothstep(.068,.261,enamel);
       #include <opaque_fragment>`)
  }
  // The colour pass starts after Three has rendered the shadow maps for
  // this camera. Capture at the first visible wet receiver and share those
  // maps. This also skips the entire reflection when the runway is culled.
  let pendingCamera,pendingAircraft,pendingTime
  for(const receiver of receivers){
    if(!receiver)continue
    const previous=receiver.onBeforeRender
    function reflect(device,scene,camera,...args){
      previous.call(this,device,scene,camera,...args)
      if(camera===pendingCamera)mirror.draw(device,scene,camera,true,pendingAircraft,pendingTime,false,true)
    }
    receiver.onBeforeRender=reflect
    hooks.push(()=>{if(receiver.onBeforeRender===reflect)receiver.onBeforeRender=previous})
  }
  function cancel(){
    pendingCamera=pendingAircraft=null
  }
  const mirror={
    uploadTarget:buffer,
    // Evaluate the active model after its suspension and attitude update.
    // Cached airports must not hold references to a previous aircraft.
    beacon(lamp){
      if(!wet)return
      const source=lights.bellyBeacon.value
      source.w=0
      if(!lamp?.visible)return
      lightPosition(lamp,emitter)
      if(emitter.y>0&&emitter.y<18)source.set(emitter.x,emitter.y,emitter.z,
        1-T.MathUtils.smoothstep(emitter.y,6,18))
    },
    prepare(camera,a,time){
      lastService=-Infinity
      bind(false)
      pendingCamera=camera
      pendingAircraft=a
      pendingTime=time
    },
    draw(device,scene,camera,visible=true,a,time=0,service=false,shared=false){
      // Consume the request before the nested render, even if it throws.
      cancel()
      rainTime.value=time
      if(runway&&a)runway(a)
      else if(lights)lights.approachAircraft.value.w=lights.bellyBeacon.value.w=0
      if(!service||!visible)lastService=-Infinity
      if(!visible){bind(false);return}
      const oldWidth=size.x,oldHeight=size.y
      device.getDrawingBufferSize(size)
      // The tracking camera translates with the tug, bus or stairs. Their
      // reflections stay in the same pixels. Limit reuse to short movements
      // so parallax of the stationary aircraft cannot build up behind them.
      if(service&&time>=lastService&&time-lastService<1/12&&oldWidth===size.x&&oldHeight===size.y&&
        lastProjection.equals(camera.projectionMatrix)&&lastPose.angleTo(camera.quaternion)<1e-6){
        const travel=lastEye.distanceToSquared(camera.position)
        if(!travel||time>lastService&&time-lastService<1/20&&
          lastEye.y===camera.position.y&&travel<.075*.075)return
      }
      lastService=-Infinity
      bind(false)
      if(wet){
        // Use square texels in both orientations within the original budget.
        const scale=Math.min(1,width/Math.max(size.x,size.y),Math.sqrt(width*height/(size.x*size.y)))
        buffer.setSize(Math.max(1,Math.floor(size.x*scale)),Math.max(1,Math.floor(size.y*scale)))
      }
      reflected.copy(camera,false)
      // Receivers flip screen Y to undo the mirror camera's inverted up.
      // Reflect an off-axis crop too, or the tyre and its contact image
      // separate by twice the optical-centre shift on short displays.
      const view=reflected.view
      if(view?.enabled)view.offsetY=view.fullHeight-view.height-view.offsetY
      if(service)reflected.far=Math.min(camera.far,105)
      if(service||view?.enabled)reflected.updateProjectionMatrix()
      reflected.position.y*=-1
      camera.getWorldDirection(aim)
      aim.y*=-1
      reflected.up.set(0,1,0).applyQuaternion(camera.quaternion).multiply(new T.Vector3(-1,1,-1))
      reflected.lookAt(aim.add(reflected.position))
      clip.value.set(reflected.near,reflected.far)
      const alpha=device.getClearAlpha(),target=device.getRenderTarget()
      const face=device.getActiveCubeFace?.(),mip=device.getActiveMipmapLevel?.()
      const wasVisible=floor.visible
      const shadow=device.shadowMap
      // Do not run a second airport shadow pass just for the wet concrete.
      // A fresh scene still needs its first PCF depth maps to be allocated.
      const reuse=(shared||service)&&shadow?.enabled&&!scene.children.some(o=>o.isLight&&o.castShadow&&!o.shadow?.map)
      const auto=shadow?.autoUpdate,needs=shadow?.needsUpdate
      device.getClearColor(clearColor)
      try{
        if(wet){
          reflected.layers.set(1)
          device.setClearColor(0,0)
        }
        if(reuse)shadow.autoUpdate=shadow.needsUpdate=false
        floor.visible=false
        device.setRenderTarget(buffer)
        device.render(scene,reflected)
        if(service){
          lastEye.copy(camera.position)
          lastPose.copy(camera.quaternion)
          lastProjection.copy(camera.projectionMatrix)
          lastService=time
        }
        bind(true)
      } finally{
        floor.visible=wasVisible
        if(reuse){shadow.autoUpdate=auto;shadow.needsUpdate=needs}
        device.setRenderTarget(target,face,mip)
        device.setClearColor(clearColor,alpha)
      }
    },
    dispose(){
      cancel()
      if(lights)lights.approachAircraft.value.w=lights.bellyBeacon.value.w=0
      lastService=-Infinity
      for(const undo of hooks)undo()
      bind(false)
      buffer.dispose()
    }
  }
  return mirror
}
