import {MathUtils,Vector2,Vector3} from 'three'
import {cumulusLight} from './cumulus.js'
import {rainIllumination} from './rain-column.js'

// Photographic horizon and local volume use the same transition.
export const nearSun=(altitude,through)=>
  1-MathUtils.smoothstep(altitude,375,1370)*(1-through)

// A directional light is shared by the scene. A survey of the airport
// must not inherit the aircraft's shade tens of kilometres away. Evaluate
// a second column only when the centre of attention leaves the aeroplane.
// The flight deck, glass and paint uniforms keep their original sample.
export function sceneLight(){
  const point=new Vector3(),source=new Vector3(),zero=new Vector2()
  return (plane,exposure,target,basis,sun,map,sunset,erosion)=>{
    const weight=MathUtils.smoothstep(plane.distanceTo(target),125,840)
    if(weight===0)return exposure
    basis.point(target,point)
    basis.direction(sun,source)
    const site=erosion?rainIllumination(map,zero,point,source,erosion):
      cumulusLight(map,zero,point,source,sunset)
    if(!erosion)site.through=nearSun(point.y,site.through)
    if(weight===1)return site
    site.through=MathUtils.lerp(exposure.through,site.through,weight)
    site.contact=MathUtils.lerp(exposure.contact,site.contact,weight)
    if(erosion)site.ramp=MathUtils.lerp(exposure.ramp,site.ramp,weight)
    return site
  }
}
