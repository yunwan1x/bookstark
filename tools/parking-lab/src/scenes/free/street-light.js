import * as T from 'three'
import {rearSpill,spillGLSL} from './rear-spill.js'
import {rampLightMap} from './ramp-light.js'

// Relative exposure for the free-drive camera, not a change to the
// beam angle or aiming. Preserve the night and B2 calibration while
// adapting to the daylight outside a tunnel or covered entrance.
export function beamExposure(day,cloud,open,tunnel){
  const daylight=Math.max(0,(day-.15)/.85)*open*(1-tunnel)
  return 1/(1+190*daylight**3*(1-.74*cloud))
}

// The optical centre, throw and spacing also drive the rolling reflections
// on cars. Housing offsets are measured from the pole, not the kerb.
export function* streetSources(roads){
  for(const road of roads){
    if(!road.furniture||road.kind==='highway')continue
    const small=road.kind==='alley'
    for(const {lamp,p,side} of road.furniture){
      if(!lamp)continue
      const c=Math.cos(p.yaw),s=Math.sin(p.yaw),arm=side*(small?1.37:2.72)
      yield {x:p.x-arm*c,z:p.z-arm*s,y:p.y??0,c,s,small,
        along:small?6.9:11.4,across:small?4.76:7.18,h:small?5.8:9.25}
    }
  }
}

// A metre per texel is fine enough for light from a nine-metre mast.
// Keep a static grid in world space, travelling only in whole cells. The
// outer belt is fully faded before a move, including in the rear cameras.
const size=320,half=size/2,travel=32
export function lampField(roads,materials){
  const sources=[...streetSources(roads)],rear=rearSpill()
  const driveway=roads.find(r=>r.id==='ramp'),ramp=driveway&&rampLightMap(driveway)
  const pixels=new Uint8Array(size*size*4)
  const texture=new T.DataTexture(pixels,size,size,T.RGBAFormat)
  texture.magFilter=texture.minFilter=T.LinearFilter
  texture.needsUpdate=true
  const centre=new T.Vector2(),gain={value:0}
  let ready=false
  function rebuild(){
    pixels.fill(0)
    ramp?.write(pixels,size)
    for(const o of sources){
      const u=o.x-centre.x+half-.5,v=o.z-centre.y+half-.5
      const r=Math.ceil(o.along)
      if(u< -r||u>=size+r||v< -r||v>=size+r)continue
      const lastX=Math.min(size-1,u+r),lastZ=Math.min(size-1,v+r)
      for(let j=Math.max(0,Math.ceil(v-r));j<=lastZ;j++){
        for(let i=Math.max(0,Math.ceil(u-r));i<=lastX;i++){
          const x=i-u,z=j-v
          const d=((x*o.c+z*o.s)/o.across)**2+((z*o.c-x*o.s)/o.along)**2
          if(d>=1)continue
          const p=4*(j*size+i),k=p+(o.small?1:0)
          pixels[k]=Math.min(255,pixels[k]+Math.round(255*(1-d)**2))
          pixels[p+2]=Math.max(0,Math.min(255,Math.round(o.y*8+64)))
        }
      }
    }
    ready=true
    texture.needsUpdate=true
  }
  function bind(material,id){
    const wall=id==='pave',trim=id==='finish'
    const interior=ramp&&(wall||trim||id==='road'||id==='paint'||id==='grate')
    const compile=material.onBeforeCompile,key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+(wall?'-ramp-wall':trim?'-spill':'-street-light')+(interior?'-tubes':'')
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      if(!wall)Object.assign(shader.uniforms,rear.uniforms)
      shader.uniforms.streetField={value:texture}
      shader.uniforms.streetCentre={value:centre}
      shader.uniforms.streetGain=gain
      const coord='varying vec3 streetPoint;\n'
      shader.vertexShader=coord+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        streetPoint=(modelMatrix*vec4(position,1.)).xyz;
      `)
      // Illuminate the material, not a translucent sheet over the road.
      // The normal, pigment, tyre marks and the wet coverage alpha survive.
      shader.fragmentShader=coord+(wall?'':spillGLSL)+'uniform sampler2D streetField; uniform vec2 streetCentre; uniform float streetGain;\n'+
        shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(streetGain>0.){
          ${interior?ramp.shader(id,size):''}
          ${wall?'':'outgoingLight+=diffuseColor.rgb*streetGain*spillAt(streetPoint);'}
          ${trim||wall?'':`
          vec2 delta=streetPoint.xz-cameraPosition.xz;
          float fade=1.-smoothstep(76.,115.,length(delta));
          vec3 field=texture2D(streetField,(streetPoint.xz-streetCentre)/${size}.+.5).rgb;
          float height=abs(streetPoint.y-(field.b*255.-64.)*.125);
          float level=1.-smoothstep(1.1,2.5,height);
          vec3 energy=field.r*vec3(1.,.866,.653)+field.g*vec3(1.,.649,.384);
          outgoingLight+=diffuseColor.rgb*energy*level*streetGain*fade;
          `}
        }
        #include <opaque_fragment>
      `)
    }
  }
  for(const id of ['road','paint','pavers','repair','grate','streetInk','finish'])if(materials[id])bind(materials[id],id)
  if(ramp&&materials.pave)bind(materials.pave,'pave')
  return {texture,centre,gain,rear,update(p,day){
    gain.value=Math.max(0,.72-day)*4.27
    if(!gain.value||ready&&Math.max(Math.abs(p.x-centre.x),Math.abs(p.z-centre.y))<travel)return
    centre.set(Math.round(p.x),Math.round(p.z))
    rebuild()
  },dispose(){texture.dispose()}}
}
