import * as T from 'three'
import {riderWindowLight} from './cabin-sun.js'

// Keep the three real scene light directions in both world and cabin axes.
// Three sorts shadow casters ahead of fill lights, so do not derive the role
// from the shader loop index. Compare directions in the same space instead.
export function cabinBeams(scene,cabin){
  const lamps=scene.children.filter(o=>o.isDirectionalLight).slice(0,3)
  const axes=Array.from({length:3},()=>new T.Vector3())
  const local=axes.map(()=>new T.Vector4(0,0,0,0))
  const inverse=new T.Quaternion(),v=new T.Vector3()
  return {
    axes:{value:axes},local:{value:local},
    update(light){
      inverse.copy(cabin.quaternion).invert()
      for(let i=0;i<lamps.length;i++){
        const lamp=lamps[i]
        const direction=axes[i].subVectors(lamp.position,lamp.target.position).normalize()
        const d=local[i]
        const primary=!!lamp.userData.offset
        // The exterior has already attenuated the light and retained a
        // diffuse minimum. Only its direct part can form a window patch.
        // Ground floodlights lie below the cloud and retain their output.
        const direct=primary?light?.through:light?.ramp
        const ratio=lamp.intensity/(lamp.userData.fullOutput??lamp.intensity)
        const gain=ratio>0&&direct>0?Math.min(1,direct/ratio):0
        v.copy(direction).applyQuaternion(inverse)
        d.set(v.x,v.y,v.z,gain)
      }
    }
  }
}

// Limit each source before RE_Direct accumulates diffuse and specular
// components. A single multiplier on their sum lets ramp lights through
// the wrong window and applies the sun's cloud shadow to them twice.
const lightPass=T.ShaderChunk.lights_fragment_begin.replace(
  'getDirectionalLightInfo( directionalLight, directLight );',
  'getDirectionalLightInfo( directionalLight, directLight );\n'+
  'directLight.color*=cabinOpening(directLight.direction,roomPoint);')
export function windowSources(shader,beams,seat){
  shader.uniforms.cabinAxes=beams.axes
  if(seat)shader.uniforms.riderBeam=seat
  else shader.uniforms.windowBeam=beams.local
  const declarations=`
    uniform vec3 cabinAxes[3];
    ${seat?'uniform vec3 riderBeam;':'uniform vec4 windowBeam[3];'}
    float cabinOpening(vec3 dir,vec3 point){
      vec3 source=(vec4(dir,0.)*viewMatrix).xyz;
      int index=dot(cabinAxes[0],source)>.9999?0:(dot(cabinAxes[1],source)>.9999?1:2);
      ${seat?'return riderBeam[index];':`
      vec4 ray=windowBeam[index];
      return ray.w>0.?windowLight(point,ray.xyz)*ray.w:0.;`}
    }
  `
  shader.fragmentShader=shader.fragmentShader
    .replace('void main() {',declarations+'\nvoid main() {')
    .replace('#include <lights_fragment_begin>',seat?'vec3 roomPoint=vec3(0.);\n'+lightPass:lightPass)
}

export function seatedSources(material,cabin){
  const beams=cabin?.userData.cabinBeams
  if(!beams)return ()=>{}
  const sun={value:new T.Vector3(1,1,1)}
  for(const m of Array.isArray(material)?material:[material]){
    const before=m.onBeforeCompile,key=m.customProgramCacheKey()
    m.customProgramCacheKey=()=>key+'-cabin-sources'
    m.onBeforeCompile=function(shader,...args){
      before.call(this,shader,...args)
      windowSources(shader,beams,sun)
    }
  }
  return (seat,wide)=>{
    const inside=seat.inside??1
    for(let i=0;i<3;i++){
      const source=beams.local.value[i]
      const visible=source.w>0&&inside>0?(seat.sample?.(source,wide)??riderWindowLight(seat,source,wide)):0
      sun.value.setComponent(i,T.MathUtils.lerp(1,visible*source.w,inside))
    }
  }
}
