import {rise,clamp} from './route.js'

const stand=6400.4,path=5.29,pace=1.52
const turn=(from,to,k)=>from+Math.atan2(Math.sin(to-from),Math.cos(to-from))*k
const ready=q=>q.parked>0&&q.off>=1.7
const waiting=q=>({s:stand,x:path,yaw:Math.atan2(q.off-path,q.s-stand),walk:0,phase:0})

// A change of mind at the kerb starts a new path at the actual last pose.
// Turn back onto the footway before walking parallel to a moving vehicle.
function plan(q,from,approach){
  const route=[]
  const end=approach?q.s-.84:stand,door=approach?q.off+1.34:path
  let {s,x,yaw,phase}=from,time=.22
  function leg(a,b){
    const length=Math.hypot(a-s,b-x)
    if(length<.001)return
    const direction=Math.atan2(b-x,a-s),ramp=Math.min(.29,length/pace)
    const duration=length/pace+ramp
    route.push({s,x,phase,yaw,a,b,direction,ramp,start:time,duration})
    time+=duration
    phase+=length
    s=a;x=b;yaw=direction
  }
  if(Math.abs(s-end)>.36){leg(s,path);leg(end,path)}
  leg(end,door)
  return {approach,route,at:q.t-(approach?q.parked:0),duration:time+.18,
    last:{s,x,yaw,phase,walk:0}}
}
function sample(q,m){
  const time=q.t-m.at
  for(const k of m.route){
    const dt=time-k.start
    if(dt>k.duration)continue
    const {s,x,a,b,start,duration,ramp,direction}=k
    const t=clamp(time-start,0,duration),left=duration-t
    // Integrate a trapezoidal speed profile for each footfall.
    const distance=pace*(t<ramp?.5*t*t/ramp:
      left<ramp?duration-ramp-.5*left*left/ramp:t-.5*ramp)
    const progress=distance/(pace*(duration-ramp))
    return {s:s+(a-s)*progress,x:x+(b-x)*progress,phase:k.phase+distance,
      yaw:turn(k.yaw,direction,rise(k===m.route[0]?-.19:0,.32,dt)),
      walk:Math.min(1,t/ramp,left/ramp)}
  }
  const end=m.last
  const face=m.approach?-Math.PI/2:waiting(q).yaw
  return {...end,yaw:turn(end.yaw,face,rise(m.duration-.18,m.duration+.36,time))}
}
export function advanceMeeting(q){
  const approach=ready(q),m=q.meeting
  if(!approach&&!m)return
  if(!m||approach!==m.approach){
    q.meeting=plan(q,m?sample(q,m):waiting(q),approach)
  }else if(!approach&&q.t-m.at>m.duration+.36)q.meeting=undefined
}
export function passengerPose(q){
  if(q.meeting)return sample(q,q.meeting)
  const idle=waiting(q)
  return ready(q)?sample(q,plan(q,idle,true)):idle
}
export const pickupDuration=q=>Math.max(3.8,Math.abs(q.s-.84-stand)/1.5+2.12,
  q.meeting?.approach?q.meeting.duration:0)
