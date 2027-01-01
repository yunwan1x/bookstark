import * as T from 'three'
import {capturePair} from '../../rendering/cube-pair.js'
import {overpass} from './highway-junction.js'
import {roadPose} from './highway-sim.js'
import {nearestStructure} from './highway-route.js'

// One terrain capture serves the traffic in the immediate vicinity. The
// cube is world-oriented. Each fragment samples its own reflected direction.
// Keep two consecutive daylight samples to avoid a jump at the next station.
export const scenerySample=`
uniform samplerCube nextLight,priorLight;
uniform float sampleWeight,sampleReady;
uniform vec3 probeCentre;
uniform vec4 spanAxis;
uniform vec2 soffit;
vec3 landscapeLight(vec3 p,vec3 ray,float mip,vec3 fallback){
  if(sampleReady<.5)return fallback;
  vec3 delta=p-probeCentre;
  // Local parallax close to the ground. Far mountains and clouds retain
  // their original bearing. Moving traffic is excluded from both captures.
  float hit=ray.y<-.09?clamp(-delta.y/ray.y+probeCentre.y/(-ray.y),1.,34.):38.;
  vec3 projected=normalize(ray+clamp(delta,vec3(-6.),vec3(6.))*(1.-smoothstep(.13,.45,ray.y))/hit);
  vec3 current=textureLod(nextLight,projected,mip).rgb;
  vec3 previous=textureLod(priorLight,projected,mip).rgb;
  vec3 light=mix(previous,current,sampleWeight);
  return mix(light,fallback,smoothstep(26.,75.,length(delta)));
}
float deckShade(vec3 p,vec3 sun){
  vec2 axis=spanAxis.zw;
  vec2 q=p.xz+sun.xz*(soffit.x-p.y)/max(.05,sun.y)-spanAxis.xy;
  float x=dot(q,vec2(-axis.y,axis.x))+7.125;
  float z=dot(q,axis)-x*soffit.y;
  return 1.-(1.-smoothstep(5.96,6.57,abs(z)))*(1.-smoothstep(37.,44.,abs(x)));
}`

export function sceneUniforms(){
  return {nextLight:{value:null},priorLight:{value:null},sampleReady:{value:0},
    sampleWeight:{value:1},probeCentre:{value:new T.Vector3()},
    spanAxis:{value:new T.Vector4()},soffit:{value:new T.Vector2()}}
}

export function movingEnvironment(hdr,headlamps=null){
  const targets=[0,1].map(()=>new T.WebGLCubeRenderTarget(160,{
    type:hdr?T.HalfFloatType:T.UnsignedByteType,generateMipmaps:true,
    minFilter:T.LinearMipmapLinearFilter
  }))
  const camera=new T.CubeCamera(.19,640,targets[0])
  const uniforms=sceneUniforms()
  let last=-Infinity,index=0,interval=6,pending=0,anchor,offset,previousStation=-Infinity
  return {uniforms,capture(renderer,scene,flow,traffic,sun,sim,compact=false){
    const {ego}=sim
    const step=ego.s-previousStation
    previousStation=ego.s
    const span=overpass(sim,nearestStructure(ego.s))
    const b=(sim.network?.pose??roadPose)(span.bridge,0,ego.s)
    uniforms.spanAxis.value.set(b.x,b.z,Math.sin(b.yaw),-Math.cos(b.yaw))
    uniforms.soffit.value.set(sim.city?1e5:b.y+6.54,span.skew)
    const near=sim.traffic.some(o=>Math.abs(o.s-ego.s)<(o.type==='truck'?43:69))
    if(!near){pending=0;uniforms.sampleReady.value=0;return}
    const travelled=ego.s-last
    if(pending||travelled>=interval||travelled<0||!uniforms.sampleReady.value){
      // A slow frame at 100 km/h can advance nearly eight metres. Measure
      // discontinuities between ticks, not from the last completed cube:
      // otherwise every other pair gets discarded for a six-face redraw.
      const fresh=step>Math.max(12,interval*2.3)||step<0||!uniforms.sampleReady.value
      // The road station identifies the same physical point even as
      // the origin moves. Both samplers use the completed cube while
      // its predecessor is writable. Close a partial capture on pause.
      const partial=compact&&!fresh&&!renderer.xr.enabled
      if(!pending||!partial){
        anchor=ego.s
        offset=ego.offset
        pending=0
      }
      if(partial){
        uniforms.sampleWeight.value=1
        uniforms.priorLight.value=uniforms.nextLight.value
      }
      const save=[scene.fog,renderer.autoClear,flow.visible,traffic.visible]
      const shadowMap=renderer.shadowMap,gate=shadowMap.needsUpdate
      const active=headlamps?.rig.visible?headlamps.emitters:null
      const cold=active?.filter(l=>l.visible&&l.castShadow&&!l.shadow.map)
      const held=[]
      // Remember which target is actually filled. The paint uniforms blend
      // the last two completed captures; never overwrite the one they read.
      const previous=index
      const target=targets[1-index],oldTarget=renderer.getRenderTarget(),oldFace=renderer.getActiveCubeFace(),
        oldMip=renderer.getActiveMipmapLevel(),xr=renderer.xr.enabled,mips=target.texture.generateMipmaps
      try{
        // No traffic in its own reflection. A just-enabled pair of lamps
        // still participates in the terrain's sampler2DShadow arrays.
        flow.visible=traffic.visible=false
        renderer.autoClear=true
        if(cold?.length){
          // Open the global gate only for the first missing depth images.
          // Do not re-render a warm sun (or overwrite a warm driving beam
          // with shadows from this deliberately incomplete caster mask).
          for(const light of [sun,...active]){
            const s=light.shadow
            if(!s.map)continue
            held.push([s,s.autoUpdate,s.needsUpdate])
            s.autoUpdate=s.needsUpdate=false
          }
          for(const light of cold)light.shadow.needsUpdate=true
        }
        if(!sun.shadow.map||cold?.length)shadowMap.needsUpdate=true
        renderer.initRenderTarget(target)
        camera.renderTarget=target
        const p=(sim.network?.pose??roadPose)(anchor+3,offset,ego.s)
        camera.position.set(p.x,p.y+1.18,p.z)
        // Static shop windows also use the traffic probe. Unbind both
        // samplers while the cube is attached as the render destination.
        const {nextLight,priorLight,sampleReady}=uniforms
        const samples=[nextLight.value,priorLight.value,sampleReady.value]
        nextLight.value=priorLight.value=null
        sampleReady.value=0
        try{
          if(partial)capturePair(renderer,scene,camera,pending)
          else camera.update(renderer,scene)
        }
        finally{[nextLight.value,priorLight.value,sampleReady.value]=samples}
      }catch(error){
        // CubeCamera normally restores these after face 5. A failed face
        // must not be advertised as the next sample or stay bound.
        pending=0;target.texture.generateMipmaps=mips
        renderer.xr.enabled=xr;renderer.setRenderTarget(oldTarget,oldFace,oldMip)
        throw error
      }finally{
        for(const [s,auto,pending] of held){s.autoUpdate=auto;s.needsUpdate=pending}
        if(cold?.length){
          shadowMap.needsUpdate=gate
          // The first ordinary paint opens its regular global gate. Mark
          // only the freshly primed beams to include the *restored* traffic.
          for(const light of cold)light.shadow.needsUpdate=true
        }
        ;[scene.fog,renderer.autoClear,flow.visible,traffic.visible]=save
      }
      if(partial&&(pending+=2)<6){
        uniforms.probeCentre.value.set(ego.x,ego.y+1.18,ego.z)
        return
      }
      pending=0
      index=1-previous
      interval=Math.abs(ego.s-span.bridge)<25?2.4:6.2
      last=ego.s
      uniforms.nextLight.value=targets[index].texture
      uniforms.priorLight.value=targets[fresh?index:1-index].texture
      uniforms.sampleReady.value=1
    }
    uniforms.probeCentre.value.set(ego.x,ego.y+1.18,ego.z)
    uniforms.sampleWeight.value=T.MathUtils.smoothstep(ego.s-last,0,interval)
  },dispose(){
    for(const target of targets)target.dispose()
    uniforms.sampleReady.value=0
  }}
}
