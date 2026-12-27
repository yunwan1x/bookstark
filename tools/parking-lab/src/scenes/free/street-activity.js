import {smooth,clamp,wrap,busStation} from './traffic-path.js'
import {island} from './boarding.js'
import {curbHeight} from './street-events.js'
import {actor,paced,moving,look,facing,commit,blocker} from './pedestrian-motion.js'

// The nose of a stopped bus hides this passenger from the passing lane.
// Check over the shoulder at the lane edge and return to the island.
export function busSight(road,id){
  const at=busStation+7.18,base=road.pose(at)
  const o=actor(id,{model:'casual',priority:6})
  const spot=road.blindSpot={at,active:false,person:o}
  const start=island.centre-.18
  let offset=start,turn=0
  return {o,base,update(t,dt,traffic){
    if(!o.visible){offset=start;turn=0}
    const bus=traffic.find(v=>v.type==='bus'&&v.road===road&&v.hold>=0&&
      Math.abs(v.local-busStation)<.45&&v.v<.24)
    const age=bus?.hold??-1
    const out=age>.28&&age<4.12
    const reverse=!out&&offset<start
    turn+=clamp((reverse?Math.PI:0)-turn,-dt*4.3,dt*4.3)
    const target=out?4.23:start
    const pace=Math.min(1.47,Math.sqrt(5.4*Math.abs(target-offset)),(o.v||0)+dt*3.26)
    const step=reverse&&turn<1.94?0:clamp(target-offset,-pace*dt,pace*dt)
    const next=offset+step,p=road.pose(at,next)
    p.y+=island.top*smooth((next-road.width/2+.16)/.39)
    p.yaw+=-Math.PI/2-turn
    const risk=traffic[0]
    look(o,out&&risk?facing(p,risk):.27*Math.sin(.84*t),dt)
    const wait=o.wait
    commit(o,p,step?Math.min(1,pace/1.23):0,0,dt,traffic)
    if(o.visible&&wait===o.wait)offset=next
    spot.active=o.visible&&(out||offset<start-.05)
  }}
}

// Project the approaching front bumper in both directions, including a
// vehicle backing up. A stopped car clear of the stripes can be yielding.
// A stopped car across the walking line is still an obstruction.
function approaching({base,half},traffic,rain,side,speed){
  const c=Math.cos(base.yaw),s=Math.sin(base.yaw)
  let risk,soon=Infinity
  for(const v of traffic){
    if(v.w<.6||Math.abs(v.y-base.y)>2.3)continue
    const dx=v.x-base.x,dz=v.z-base.z
    if(Math.abs(dx)>77||Math.abs(dz)>77)continue
    const along=dx*s-dz*c,x=dx*c+dz*s
    const cos=Math.cos(v.yaw-base.yaw),sin=Math.sin(v.yaw-base.yaw)
    const reach=.5*(v.l*Math.abs(cos)+v.w*Math.abs(sin))
    const radius=.5*(v.w*Math.abs(cos)+v.l*Math.abs(sin))
    if(Math.abs(x)>half+radius)continue
    const gap=Math.abs(along)-reach
    if(gap<.73)return v
    const closing=-Math.sign(along)*cos*v.v
    if(!(closing>.24))continue
    const eta=(gap-.7)/closing
    const clear=(half+1.22-side*x+radius)/speed+.95+.54*rain
    if(eta<clear&&eta<soon){soon=eta;risk=v}
  }
  return risk
}
const margin=1.22
export function walkAcross(road,id){
  const zebra=road.zebra,{base,half,s}=zebra
  const park=road.id==='quay',speed=park?1.12:1.39,span=half+margin
  const o=actor(id,{model:park?'elder':'visitor',priority:6})
  zebra.person=o
  let side=park?-1:1,stage='approach',elapsed=0,gap=0
  const run=park?10.8:12.1
  function phase(next){stage=next;elapsed=gap=0}
  return {o,base,update(t,dt,traffic,rain,observer){
    if(!o.visible){phase('approach');o.yielding=o.crossing=false}
    const pace=speed*(1+rain*.094)
    // Start the first approach in view, even on a slow drive. Once the
    // walker moves, only surrounding traffic can interrupt a crossing.
    if(stage==='approach'&&!elapsed&&observer){
      const lead=Math.max(1.6,Math.abs(traffic[0]?.v||0))*(run+.52)/pace
      if(Math.hypot(observer.x-base.x,observer.z-base.z)>Math.min(132,35+lead)){
        const p=road.pose(s-side*run,side*span)
        p.y+=.129
        if(side<0)p.yaw+=Math.PI
        look(o,.34*Math.sin(t*.71+id),dt)
        commit(o,p,0,0,dt,traffic)
        return
      }
    }
    const next=elapsed+dt*pace
    const walking=stage==='approach'||stage==='exit'
    const departing=stage==='exit'
    const cross=stage==='cross'
    const length=walking?run:2*span
    const ramp=walking?.52:.42
    const d=length*paced(next,length+ramp,ramp)
    const along=walking?side*(departing?d:d-run):stage==='pause'?side*run:0
    const across=side*(cross?span-d:departing||stage==='pause'?-span:span)
    const p=road.pose(s+along,across)
    const yaw=side>0?0:Math.PI
    let scan=.12*Math.sin(t*1.1+id)
    if(walking){
      const turn=departing?1-smooth(next/.83):smooth((next-run+.56)/1.08)
      p.yaw+=yaw-turn*Math.PI/2
    }else if(stage==='pause'){
      p.yaw+=yaw-side*Math.PI*smooth((next-3.5)/2.9)
      o.options.nod=.20*smooth(next/1.1)*smooth((6.6-next)/1.3)
    }else{
      p.yaw+=yaw-Math.PI/2
      scan=.76*Math.sin(next*3.33+id)*(cross?1-smooth(next/2.6):1)
    }
    p.y+=.009+curbHeight(along,Math.abs(across)-half)
    if(o.visible&&(walking||cross)){
      p.w=o.w;p.l=o.l;p.h=o.h
      const stop=blocker(o,p,traffic)
      if(stop){
        o.walk=o.v=0
        look(o,facing(o,stop),dt)
        return
      }
    }
    const weight=walking||cross?moving(next,length+ramp,ramp):0
    const risk=stage==='wait'?approaching(zebra,traffic,rain,side,pace):null
    look(o,risk?facing(p,risk):scan,dt)
    commit(o,p,weight,d,dt,traffic,true)
    if(!o.visible)return
    elapsed=next
    if(walking&&next>=length+ramp){
      if(departing)phase('pause')
      else{phase('wait');o.yielding=true}
    }else if(stage==='wait'){
      // Require a sustained gap. Never step out on a single clear frame.
      gap=risk?0:gap+dt
      if(gap>=.53&&next>1.68){phase('cross');o.crossing=true}
    }else if(cross&&next>=length+ramp){
      o.crossing=o.yielding=false;phase('exit')
    }else if(stage==='pause'&&next>(park?15.2:11.9)){
      side=-side;phase('approach')
    }
  }}
}
export function inspection(road,id){
  const {start}=road.works
  const o=actor(id,{model:'builder',priority:7})
  o.name='道路养护人员'
  return {o,base:road.pose(start+6),update(t,dt,traffic){
    const clock=wrap(t-o.wait,24),back=clock>=12,u=clock%12,dir=back?-1:1
    const d=7.4*paced(u,7.86,.55)
    const p=road.pose(start+6.9+dir*(d-3.7),3.994)
    p.y+=.008
    p.yaw+=(back?Math.PI:0)-dir*Math.PI*.5*(smooth((u-7.56)/.86)+smooth((u-11.24)/.76))
    o.options.nod=.31*smooth((u-7.8)/.6)*smooth((10.44-u)/.68)
    look(o,clamp(.58*Math.sin(t*.91),-.48,.48),dt)
    commit(o,p,moving(u,7.86,.55),d,dt,traffic)
  }}
}
