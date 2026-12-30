import * as T from 'three'
import {rainIllumination} from './rain-volume.js'

// Keep the preset as the neutral colour reference. The current environment
// can already be attenuated when the player first opens the cabin. Using
// that as the reference would keep the colour of this cloud after exit.
export function cabinReference(scene){
  const intensity=scene.userData.clearEnvironment??scene.environmentIntensity
  return T.MathUtils.clamp((intensity-.17)*1.33,0,1)
}

// Lighting for a cabin fixed to the aircraft, independent of which eye is
// looking out. The wet-night moon and the low evening sun use the same
// direction as the exterior. Exposure and colour are artistic estimates.
export function createCabinDaylight(){
  const inverse=new T.Quaternion(),direction=new T.Vector3()
  const light={direction}
  return {
    sample(weather,offset,aircraft,source,exposure,day=false){
      light.ramp=0
      direction.copy(source).normalize()
      let diffuse=day?.703:.50,beam=day?.401:.57,ambient=day?.866:.63,through=1
      if(weather){
        const sample=exposure??rainIllumination(weather,offset,aircraft.position,source)
        const {ramp,high,contact}=sample
        light.ramp=ramp
        through=sample.through
        diffuse=.019+.021*ramp+.098*high-.014*contact
        beam=.23*through
        ambient=.34+.091*ramp+.107*high-.056*contact
      }else if(exposure){
        through=exposure.through
        beam*=through
        diffuse*=1-.38*exposure.contact
        ambient*=1-.23*exposure.contact
      }
      direction.applyQuaternion(inverse.copy(aircraft.quaternion).invert())
      const {x,y,z}=direction
      const front=Math.max(0,.22*y-.84*z+.25*Math.abs(x))
      light.through=through
      light.left=diffuse+beam*Math.max(0,-x)
      light.right=diffuse+beam*Math.max(0,x)
      light.forward=ambient+.34*beam*front
      light.side=beam*x
      light.day=day&&!weather
      light.warm=!weather&&!day
      // Horizontal displacement per metre below a window. Fade grazing
      // directions instead of sending a near-horizontal projection to infinity.
      light.shift=beam*Math.abs(x)*T.MathUtils.clamp(-z/Math.max(.34,y)-.28,-1.7,1.7)
      return light
    }
  }
}
