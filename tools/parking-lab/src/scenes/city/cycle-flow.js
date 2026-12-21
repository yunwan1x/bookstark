import {rise} from './route.js'
import {phaseTime,lightTime,walkDelay,clearance} from './platoon.js'
import {track,crossing,trackPoint,trackRun} from './cycleway.js'

// The right-turn bus and the protected left have to clear different arms.
// A through-only phase has no left-turn queue on the far side.
const wait=(q,side)=>side<0&&!q.leftOnly?10:walkDelay('centre',side)
const amber=1.56
export function cycleAspect(q,side){
  const t=phaseTime(q,'centre')
  if(t<amber-clearance)return 1
  return t<lightTime(q,'centre')+wait(q,side)?0:2
}

const noise=n=>{const x=Math.sin(n*71.851)*32957.163;return x-Math.floor(x)}
const {begin,end,stop}=track
// Bound the instanced geometry for four simultaneous queues plus the
// transverse approaches. All articulated parts share the same capacity.
export const nearRiders=144,allRiders=192
const coast=2.64
// Arrival times and queue slots are stable across streamed chunks, replay
// and a new signal round. A following rider brakes into their own space,
// then starts after the rider ahead. No integration state lives in the view.
export function cycleFlow(q,put){
  if(q.s<begin-172||q.s>end+106)return
  const current=q.rounds.centre,start=current?.at??q.starts.centre??Infinity
  const cutoff=start-(current?clearance-amber:7)
  const approach=current?rise(0,1.31,q.t-start+clearance):1
  const previous=current?.previous??q.starts.centre??Infinity
  const lastCut=previous-(current?.previous!==undefined?clearance-amber:7)
  const first=Math.max(begin-trackRun,q.s-116),last=Math.min(end+trackRun,q.s+172)
  for(const side of [-1,1])for(const dir of [-1,1]){
    const id=q.seed*131+side*17+dir*3
    const speed=4.99+.43*noise(id+96),gap=3.64+.32*noise(id+113)
    const epoch=gap*noise(id+787),stopAt=crossing.s-dir*stop
    const arrival=i=>epoch+gap*i+2.04*(noise(i+id)-.5)
    const leader=time=>{
      if(!Number.isFinite(time))return Infinity
      let i=Math.floor((time-epoch)/gap)-1
      while(arrival(i)<time)i++
      return i
    }
    const head=leader(cutoff),tail=current?leader(lastCut):head
    const delay=lightTime(q,'centre')+wait(q,side)+.36+.34*noise(id+581)
    const near=dir>0?first-stopAt:stopAt-last,far=dir>0?last-stopAt:stopAt-first
    // A signal can delay the leader by at most the clearance, approach
    // phase and start-up. All later riders lose less time to that red.
    const freeFrom=Math.floor((q.t-epoch-far/speed)/gap)-1
    const behind=Math.ceil((clearance+delay+coast)/gap)+1
    const from=far< -85?freeFrom:Math.max(freeFrom-behind,Math.min(freeFrom,tail))
    const to=Math.ceil((q.t-epoch-near/speed)/gap)+1
    for(let i=from;i<=to;i++){
      // A missed green must not release the previous platoon from its
      // headway constraint while it is still visible beyond the lights.
      const key=i+id,free=(q.t-arrival(i))*speed,rank=i-(i<head?tail:head)
      let d=free,v=speed,stagger=0
      if(rank>=0){
        const dt=q.t-(i<head?previous:start)-delay-rank*.46
        const run=dt<=0?0:dt<coast?dt*dt/(2*coast):dt-coast/2
        // Two staggered files fit in one direction at the lights. The
        // second rider waits for a full bike length before merging back.
        const slot= -1.12-3.16*Math.floor(rank/2)-.49*(rank%2)-.42*noise(key+4)+speed*run
        const delta=slot-free
        stagger=rise(-16,-5,-delta)*(1-rise(2.8,5.73,dt))*(i<head?1:approach)
        if(delta<6){
          const pace=speed*(dt<0?0:dt<coast?dt/coast:1)
          if(delta<=-6){d=slot;v=pace}
          else{
            d=free-(6-delta)**2/24
            v=speed+(pace-speed)*(6-delta)/12
          }
        }
      }
      if(d<near-2||d>far+2)continue
      const motion=rise(6,30,Math.abs(d))
      d+=motion*(1-stagger)*.86*Math.sin(d*.056+key*.31)
      if(d<near||d>far)continue
      const u=stopAt+d*dir
      const cruise=(side===dir?1.01:1.18)+(noise(key+25)-.5)*.32+.081*Math.sin(.134*d+key)
      const line=stagger?cruise*(1-stagger)+((rank%2?1.75:.688)+.25*(noise(key)-.5))*stagger:cruise
      const p=trackPoint(u,side,dir*line)
      if(p.s<q.s-82||p.s>q.s+138)continue
      // Roll into the curved entrances gradually. Each direction has a
      // different turn radius and leans towards the same centre.
      const arc=Math.max(begin-u,u-end),quarter=track.radius*Math.PI/2
      const lean=arc>0?rise(0,2.5,arc)*(1-rise(quarter-2.5,quarter,arc)):0
      const bank=lean?-dir*side*lean*Math.atan(v*v/(9.81*(track.radius-side*dir*line)))*.68:0
      const correction=arc>0?(u<begin?-1:1)*side*line*Math.min(arc,quarter)/track.radius:0
      const style=noise(key+14)
      const kind=style<.31?0:style<.48?1:style<.76?2:3
      put({id:4*i+(side>0?2:0)+(dir>0?1:0),side,dir,kind,s:p.s,x:p.x,
        yaw:p.yaw+(dir<0?Math.PI:0),v,bank,travel:d+key*.84-correction})
    }
  }
}
