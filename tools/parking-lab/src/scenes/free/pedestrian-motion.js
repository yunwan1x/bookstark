import {smooth,clamp} from './traffic-path.js'
import {overlaps} from './traffic-flow.js'
import {mirrorWidth} from '../../physics/footprint.js'

const looks=['elder','visitor','casual','hiker','resident','mei','mother','kenji']
export function actor(id,opt={}){
  const options={model:looks[id%looks.length],...opt}
  return {id,options,x:0,z:0,y:0,yaw:0,v:0,walk:0,w:.52,l:.5,h:1.73,
    name:'行人',kind:'pedestrian',wait:0,phase:0,visible:false}
}
// Integrate a smooth speed ramp onto a constant-speed middle section.
// This eases the actual body position and the clip weight together.
export function paced(t,duration,ramp){
  if(t<=0)return 0
  if(t>=duration)return 1
  const edge=Math.min(t,duration-t),u=edge/ramp
  const distance=edge<ramp?ramp*u*u*u*(1-.5*u):edge-.5*ramp
  const fraction=distance/(duration-ramp)
  return t<duration/2?fraction:1-fraction
}
export const moving=(t,duration,ramp)=>smooth(Math.min(t,duration-t)/ramp)
export function look(o,value,dt){
  const head=o.options.look
  o.options.look=head==null||!o.visible?value:head+clamp(value-head,-dt*2.7,dt*2.7)
}
export function facing(p,target){
  const dx=target.x-p.x,dz=target.z-p.z,s=Math.sin(p.yaw),c=Math.cos(p.yaw)
  return clamp(Math.atan2(-dx*c-dz*s,Math.max(.16,dx*s-dz*c)),-.75,.75)
}
export function blocker(o,p,others){
  for(const b of others){
    if(Math.abs(b.x-p.x)>9||Math.abs(b.z-p.z)>9)continue
    // A vehicle can creep inside the waiting margin. Let a pedestrian
    // walk away from it, but never step through the body from there.
    const margin=b.external&&b.w>1&&!b.coach ? .20+mirrorWidth : .20
    if(!overlaps(p,b,margin))continue
    const closing=(p.x-o.x)*(b.x-o.x)+(p.z-o.z)*(b.z-o.z)>0
    if(closing||!overlaps(o,b,margin)||overlaps(p,b,0))return b
  }
}
export function commit(o,p,walk,phase,dt,others,checked=false){
  if(!p){o.visible=false;return}
  p.w=o.w;p.l=o.l;p.h=o.h
  if(!o.visible&&others.some(b=>overlaps(p,b,.13)))return
  const distance=o.visible?Math.hypot(p.x-o.x,p.z-o.z):0
  if(distance>1e-6&&!checked){
    const stop=blocker(o,p,others)
    if(stop){
      o.wait+=dt;o.walk=0;o.v=0
      look(o,facing(o,stop),dt)
      return
    }
  }
  o.v=dt>0?clamp(distance/dt,0,2.4):0
  // Keep each person's gait continuous through turns, blocked steps and
  // door alignments. Use the accepted distance, not the planned journey.
  o.options.phase=o.visible?o.options.phase+distance:phase
  o.x=p.x;o.y=p.y;o.z=p.z;o.yaw=p.yaw
  o.walk=walk;o.visible=true
}
