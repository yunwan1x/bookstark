import * as T from 'three'
import {riderLight} from '../sim/cabin-riders.js'
import {doorZ,upperRise} from '../sim/walk.js'
import {seatedSources} from './cabin-beams.js'
import {windowLight} from './cabin-sun.js'

const {lerp,smoothstep}=T.MathUtils

// Only the last section of the bridge shares aircraft coordinates.
// The trailing bag crosses the sill separately from its owner's feet.
export function sillLight(x,z){
  if(z< -30||x<=-4.1)return 0
  // A case parked at x=-2.638 under a window is fully inside. Lateral
  // distance to the doorway ceases to matter after turning into the aisle.
  return Math.max(smoothstep(x,-4.1,-2.1),smoothstep(z,doorZ+.72,doorZ+1.36))
}

// Go up the local joint chain rather than subtracting large world
// positions. The airborne pilot's pelvis is detached for skin precision.
function probe(model){
  const head=model.skeleton?.getBoneByName('Head')
  const left=model.skeleton?.getBoneByName('Shoulder-1')
  const right=model.skeleton?.getBoneByName('Shoulder1')
  const face=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3()
  function joint(p,bone,y,z,floor){
    p.set(0,y,z)
    for(let node=bone;node?.isBone;node=node.parent)p.applyQuaternion(node.quaternion).add(node.position)
    p.multiply(model.scale).applyQuaternion(model.quaternion)
    p.x+=model.position.x
    p.z+=model.position.z
    p.y+=floor
    // Rays between decks meet the solid liner, not the other deck's glass.
    p.upper=p.y>=upperRise
    if(p.upper)p.y-=upperRise
  }
  return {
    pose(floor){
      if(head){
        joint(face,head,.08,.075,floor)
        joint(a,left,0,0,floor)
        joint(b,right,0,0,floor)
      }else{
        joint(face,null,.31,0,floor)
        joint(a,null,.51,-.07,floor)
        joint(b,null,.11,.07,floor)
      }
    },
    sample(ray,wide){
      return .5*windowLight(face,ray,wide,face.upper)+
        .25*windowLight(a,ray,wide,a.upper)+.25*windowLight(b,ray,wide,b.upper)
    }
  }
}

// Preserve the exterior portrait and PBR passes. Fog is interpolated in
// the same colour space as Three's fog chunk, including on contact decals.
function transition(material,inside,up){
  const previous=material.onBeforeCompile,key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-sill'
  material.onBeforeCompile=function(shader,...args){
    previous.call(this,shader,...args)
    shader.uniforms.insideCabin=inside
    shader.fragmentShader='uniform float insideCabin;\n'+shader.fragmentShader
      .replace('#include <fog_fragment>',`
        vec3 beforeFog=gl_FragColor.rgb;
        #include <fog_fragment>
        gl_FragColor.rgb=mix(gl_FragColor.rgb,beforeFog,insideCabin);`)
    if(!up)return
    shader.uniforms.seatUp=up
    shader.fragmentShader='uniform vec3 seatUp;\n'+shader.fragmentShader
      .replace('#include <opaque_fragment>',`
        float ceiling=.5+.5*dot(inverseTransformDirection(normal,viewMatrix),seatUp);
        vec3 fill=mix(vec3(.107,.094,.078),vec3(.303,.275,.218),ceiling);
        outgoingLight+=diffuseColor.rgb*fill*insideCabin;
        #include <opaque_fragment>`)
  }
}

// One set of probes per moving person or case. The hardware, trim and
// fabric have independent colours but share the same light visibility.
export function movingLight(cabin,model,contacts=[]){
  const tones=new Map(),inside={value:0}
  const up=cabin?.userData.cabinUp,sky=cabin?.userData.cabinSky
  const sensor=probe(model),seat={sample:sensor.sample}
  const materials=new Set(contacts)
  model.traverse(o=>{if(o.material)materials.add(o.material)})
  for(const m of materials){
    const lit=m.isMeshStandardMaterial||m.isMeshLambertMaterial
    if(lit)tones.set(m,m.color.clone())
    if(cabin)transition(m,inside,lit&&up)
  }
  const sources=seatedSources([...tones.keys()],cabin)
  let flight,day,origin,previous,pending=false
  function shade(floor){
    let level=1
    if(inside.value){
      const {x,z}=model.position
      const spill=sky?lerp(sky.value.x,sky.value.y,smoothstep(x,-.92,.92)):0
      const daylight=day+spill,upper=smoothstep(floor,0,upperRise)
      const lower=riderLight(flight,z,daylight)
      const light=upper?lerp(lower,riderLight(flight,z,daylight,true),upper):lower
      level=lerp(1,light,inside.value)
    }
    if(level===previous)return
    previous=level
    for(const [m,base] of tones)m.color.copy(base).multiplyScalar(level)
  }
  // Pose precedes the frame's weather and camera update. Sample once on
  // the first visible fabric draw, regardless of opacity or sorting.
  function refresh(){
    if(!pending)return
    pending=false
    // stairPose adjusts the feet to the tread after the ground camera
    // has reported its continuous height. Sample the corrected body.
    const floor=model.position.y-origin
    shade(floor)
    if(inside.value)sensor.pose(floor)
    sources(seat,flight?.model==='a380')
  }
  if(cabin)for(const m of tones.keys())m.onBeforeRender=refresh
  return (a,daylight,amount,deckOrigin=0)=>{
    flight=a
    day=cabin?.userData.cabinDay??daylight
    origin=deckOrigin
    seat.inside=inside.value=a?amount:0
    pending=true
    if(!cabin||!inside.value)refresh()
  }
}
