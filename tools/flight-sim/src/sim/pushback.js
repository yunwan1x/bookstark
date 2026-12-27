import {clamp} from './aero.js'
import {electrical} from './systems.js'
import {atStand,bodyAngle,trucksFor} from './runway.js'
import {sideOf,lane,radius,noseArmFor,nosePosition,stands} from './taxiways.js'

// Build a forward rolling path once, then traverse it in reverse. A
// fixed bogie tracks the nose contact through a constant wheelbase.
// Forward integration avoids the instability of backing a trailer.
function towPath(a,side){
  const [noseX,noseS]=nosePosition(a),stand=stands[a.ground.stand].s
  const d=noseX*side,arc=radius*Math.PI/2,base=noseArmFor(a)+trucksFor(a)[0][1]
  const total=arc+d-lane-radius,count=Math.ceil(total*8),step=total/count
  const path=[]
  let heading=Math.PI
  for(let i=0;i<=count;i++){
    const distance=i*step,angle=Math.min(distance/radius,Math.PI/2),course=Math.PI-angle
    const nose=lane+radius*(1-Math.cos(angle))+Math.max(0,distance-arc)
    // The tractor hooks to the real nose wheel. Blend a lateral parking
    // error back into the painted centreline before reaching the corner.
    const u=Math.max(0,(distance-arc)/(total-arc)),offset=noseS-stand
    const s=stand+radius*(1-Math.sin(angle))+offset*u*u*(3-2*u)
    const slope=offset*6*u*(1-u)/(total-arc)
    const steer=course-Math.atan(slope)-heading
    path.push([nose,s,heading,steer])
    heading+=Math.sin(steer)*step/base
  }
  // Match the actual parked yaw at hook-up, easing out the residual angle
  // over the straight section without moving the nose off the stand line.
  const residual=side*a.yaw-path.at(-1)[2]
  const delta=Math.atan2(Math.sin(residual),Math.cos(residual))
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
  // The normal battery switch is interlocked while the towbar is attached.
  if(g.tug?.paused&&!s.bus){
    s.battery=true
    g.tug.paused=false
    return '已接通蓄电池，液压恢复后继续推出'
  }
  if(g.tug){g.tug.paused=!g.tug.paused;return g.tug.paused?'牵引车正在停车':'继续推出'}
  if(!atStand(a)||!s.parking||Math.hypot(a.vs,a.vx)>.05)return '请在出发机位设置驻车制动'
  if(a.throttle>.005||s.reversePower||g.sequence||s.start.some(Boolean)||!s.bus||!s.hydPump||s.hyd<.6)return '等待供电、液压及启动检查就绪，收回油门'
  const side=sideOf(a.region)
  g.afterLanding=false
  g.trackBack=g.strike=g.proximity=null
  g.taxi=true
  g.tug={phase:'connect',time:0,speed:0,paused:false,travel:0,side,...towPath(a,side)}
  g.guide=false
  s.manualBrake=false
  return ''
}
export function towStep(a,input,dt){
  const s=a.system,g=a.ground,t=g.tug
  if(input.brake||input.leftBrake||input.rightBrake)t.paused=true
  electrical(a)
  if(!s.bus)t.paused=true
  const hold=t.paused||s.hyd<.6
  const [px,ps,heading]=[a.x,a.s,a.yaw]
  if(!hold)t.time+=dt
  if(t.phase==='connect'&&t.time>=6){
    s.parking=false
    t.phase='tow'
    t.time=0
  }
  if(t.phase==='tow'){
    const remaining=t.total-t.travel
    const target=hold?0:Math.min(2.36,Math.sqrt(remaining*.83))
    t.speed+=clamp(target-t.speed,-.51*dt,.37*dt)
    const ds=Math.min(t.speed*dt,remaining)
    t.travel+=ds
    const sample=clamp((t.total-t.travel)/t.step,0,t.path.length-1)
    const k=Math.min(t.path.length-2,Math.floor(sample)),f=sample-k
    const [d,station,heading,steer]=t.path[k].map((v,i)=>v+(t.path[k+1][i]-v)*f)
    const noseArm=noseArmFor(a)
    a.yaw=t.side*heading
    a.x=t.side*d-noseArm*Math.sin(a.yaw)
    a.s=station-noseArm*Math.cos(a.yaw)
    a.distance+=Math.hypot(a.x-px,a.s-ps)
    g.steer=t.side*steer
    g.bodySteer=bodyAngle(a,g.steer)
    if(t.travel>=t.total-1e-6){
      t.phase='clear'
      t.speed=t.time=0
      s.parking=true
    }
  }else{
    // Align the nose wheel with the towbar before it starts pulling.
    const target=t.phase==='connect'?t.side*t.path.at(-1)[3]:0
    if(!hold){
      g.steer+=clamp(target-g.steer,-.69*dt,.69*dt)
      g.bodySteer+=clamp(bodyAngle(a,g.steer)-g.bodySteer,-.69*dt,.69*dt)
    }
    if(t.phase==='clear'&&t.time>=12){
      g.tug=null
      g.pushed=true
    }
  }
  a.vs=(a.s-ps)/dt
  a.vx=(a.x-px)/dt
  const turn=a.yaw-heading
  a.yawRate=Math.atan2(Math.sin(turn),Math.cos(turn))/dt
  a.time+=dt
}
