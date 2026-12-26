import {footX,headX,steps,floorHeight} from './walk.js'
import {clamp} from './aero.js'

// Lock alternating shoes to the centres of the same physical treads used
// by the stair mesh. In either direction the uphill edge needs clearing.
const tread=(headX-footX)/steps,rise=floorHeight/steps
const level=i=>clamp(i+1,0,steps)*rise
export function stepContact(x,parity){
  const phase=(x-footX)/tread-.5
  const start=Math.floor((phase-parity+.5)/2)*2+parity
  const t=clamp(phase-start-.5,0,1),smooth=t*t*(3-2*t)
  const from=level(start),to=level(start+2)
  // Advance vertically before crossing the riser. Reversing the trajectory
  // leads with the toes on the descent and lowers the heel last.
  const lift=Math.sin(t*Math.PI)
  return {
    offset:(start+2*smooth-phase)*tread,
    height:from+(to-from)*smooth+.127*lift,
    lift
  }
}

export function stepPose(x,base,up,parity){
  const {offset,height,lift}=stepContact(x,parity)
  const scale=.964,thigh=.434,shin=.415
  const forward=(up?offset:-offset)/scale
  const down=clamp(.819-(height-base)/scale,.19,.849)
  const bend=Math.acos(clamp((down*down+forward*forward-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1))
  const pitch=-Math.atan2(forward,down)-Math.atan2(shin*Math.sin(bend),thigh+shin*Math.cos(bend))
  return {pitch,bend,sole:-bend-pitch+.092*lift}
}
