import {clamp} from './aero.js'
import {noseArmFor} from './taxiways.js'

// Relative head travel in metres. These damped modes are visual estimates;
// they do not alter the flight forces, touchdown score or instrument data.
export function createSeatMotion(){
  return {heave:0,heaveRate:0,nod:0,nodRate:0,forward:0,forwardRate:0,
    right:0,rightRate:0,mainPulse:0,nosePulse:0}
}

function spring(m,key,rate,dt,omega,damping,limit,force=0){
  m[rate]+=(force-omega*omega*m[key]-2*damping*omega*m[rate])*dt
  const next=m[key]+dt*m[rate]
  m[key]=clamp(next,-limit,limit)
  if(next!==m[key])m[rate]=0
}

export function mainContact(m,dt,deltaV,excess=0){
  const kick=clamp(deltaV,0,4)
  m.heaveRate-=kick*.57
  m.mainPulse=Math.max(m.mainPulse*Math.exp(-dt*12),kick/4)
  spring(m,'heave','heaveRate',dt,18,.49,.057,-.85*clamp(excess,-5,5))
}

// The front seats are closest to the nose strut. Positive local z points aft.
export function seatHeight(m,z){
  return m.heave+m.nod*clamp(-z/32,-.72,1)
}

export function noseContact(a,dt,wasLoaded){
  const m=a.seatMotion
  const speed=!wasLoaded&&a.ground.nose&&a.touch?
    clamp(-a.pitchRate*noseArmFor(a)*Math.cos(a.pitch),0,2):0
  m.nodRate-=speed*.74
  m.nosePulse=Math.max(m.nosePulse*Math.exp(-dt*14),speed/2)
  spring(m,'nod','nodRate',dt,21,.48,.036)
}

// Project the change of world velocity onto the current aircraft axes.
// Suppress discontinuities from navigation origin changes and ground recovery.
export function planarMotion(a,dt,vs,vx,wasGrounded){
  const m=a.seatMotion
  let longitudinal=0,lateral=0
  if(wasGrounded&&a.grounded&&!a.ground.rewind&&!a.ground.strike){
    const cos=Math.cos(a.yaw),sin=Math.sin(a.yaw)
    longitudinal=clamp(((a.vs-vs)*cos+(a.vx-vx)*sin)/dt,-6,5)
    lateral=clamp(((a.vx-vx)*cos-(a.vs-vs)*sin)/dt,-4,4)
  }
  // Project specific force directly into body axes. A coordinated
  // turn has almost no side load despite the change in ground track.
  if(!wasGrounded&&!a.grounded){
    const {fs,fx,fh}=a.air
    const ahead=fs*Math.cos(a.yaw)+fx*Math.sin(a.yaw)
    const across=fx*Math.cos(a.yaw)-fs*Math.sin(a.yaw)
    longitudinal=clamp((ahead*Math.cos(a.pitch)+fh*Math.sin(a.pitch))/a.mass,-4,4)
    const normal=fh*Math.cos(a.pitch)-ahead*Math.sin(a.pitch)
    lateral=clamp((across*Math.cos(a.bank)-normal*Math.sin(a.bank))/a.mass,-3,3)
  }
  spring(m,'forward','forwardRate',dt,9,.76,.059,-longitudinal*.86)
  spring(m,'right','rightRate',dt,10,.78,.035,-lateral*.78)
}
