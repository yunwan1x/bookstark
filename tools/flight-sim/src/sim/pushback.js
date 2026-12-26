import {clamp} from './aero.js'
import {atStand} from './runway.js'
import {sideOf,lane,radius,noseArm} from './taxiways.js'

// Build a forward rolling path once, then traverse it in reverse. A
// fixed bogie tracks the nose contact through a constant wheelbase.
// Forward integration avoids the instability of backing a trailer.
function towPath(a,side){
  const d=a.x*side+noseArm,arc=radius*Math.PI/2,base=noseArm+1.12
  const total=arc+d-lane-radius,count=Math.ceil(total*8),step=total/count
  const path=[]
  let heading=Math.PI
  for(let i=0;i<=count;i++){
    const distance=i*step,angle=Math.min(distance/radius,Math.PI/2),course=Math.PI-angle
    const nose=lane+radius*(1-Math.cos(angle))+Math.max(0,distance-arc)
    const s=a.s+radius*(1-Math.sin(angle))
    const steer=course-heading
    path.push([nose,s,heading,steer])
    heading+=Math.sin(steer)*step/base
  }
  // Match the actual parked yaw at hook-up, easing out the residual angle
  // over the straight section without moving the nose off the stand line.
  const delta=side*a.yaw-path.at(-1)[2]
  for(let i=count;i>=0&&i*step>arc;i--){
    const f=(i*step-arc)/(total-arc),change=delta*f*f
    path[i][2]+=change
    path[i][3]-=change
  }
  return {path,step,total}
}

// Towbar constrains reverse motion. Integrate the distance pulled by the tug,
// never use engine reverse to move away from a parked position.
export function connectTug(a){
  const g=a.ground,s=a.system
  if(g.tug){g.tug.paused=!g.tug.paused;return g.tug.paused?'牵引车正在停车':'继续推出'}
  if(!atStand(a)||!s.parking||Math.hypot(a.vs,a.vx)>.05||g.afterLanding)return '请在出发机位设置驻车制动'
  if(a.throttle>.005||s.reversePower||g.sequence||s.start.some(Boolean)||!s.bus||s.hyd<.6)return '等待供电、液压及启动检查就绪，收回油门'
  const side=sideOf(a.region)
  g.tug={phase:'connect',time:0,speed:0,paused:false,travel:0,side,...towPath(a,side)}
  g.guide=false
  s.manualBrake=false
  return ''
}
export function towStep(a,input,dt){
  const s=a.system,g=a.ground,t=g.tug
  if(input.brake||input.leftBrake||input.rightBrake)t.paused=true
  if(!s.bus)t.paused=true
  const [px,ps,heading]=[a.x,a.s,a.yaw]
  if(!t.paused)t.time+=dt
  if(t.phase==='connect'&&t.time>=6){
    s.parking=false
    t.phase='tow'
    t.time=0
  }
  if(t.phase==='tow'){
    const remaining=t.total-t.travel
    const target=t.paused?0:Math.min(2.36,Math.sqrt(remaining*.83))
    t.speed+=clamp(target-t.speed,-.51*dt,.37*dt)
    const ds=Math.min(t.speed*dt,remaining)
    t.travel+=ds
    const sample=clamp((t.total-t.travel)/t.step,0,t.path.length-1)
    const k=Math.min(t.path.length-2,Math.floor(sample)),f=sample-k
    const [d,station,heading,steer]=t.path[k].map((v,i)=>v+(t.path[k+1][i]-v)*f)
    a.yaw=t.side*heading
    a.x=t.side*d-noseArm*Math.sin(a.yaw)
    a.s=station-noseArm*Math.cos(a.yaw)
    a.distance+=Math.hypot(a.x-px,a.s-ps)
    g.steer=t.side*steer
    g.bodySteer=-Math.atan(Math.tan(g.steer)*3.07/28.12)
    if(t.travel>=t.total-1e-6){
      t.phase='clear'
      t.speed=t.time=0
      s.parking=true
    }
  }else{
    for(const k of ['steer','bodySteer'])g[k]+=clamp(-g[k],-.69*dt,.69*dt)
    if(t.phase==='clear'&&t.time>=12){
      g.tug=null
      g.pushed=true
    }
  }
  a.vs=(a.s-ps)/dt
  a.vx=(a.x-px)/dt
  a.yawRate=(a.yaw-heading)/dt
  a.time+=dt
}
