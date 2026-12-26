import {clamp,far,refuge,rise} from './route.js'

// The person waits on the raised pavement, still behind the bus's front
// corner. Once committed, the crossing itself must remain predictable for
// drivers on both carriageways. Record decisions in the trip, never the view.
const kerb=5.88,lookTime=refuge.start,firstLeg=6.34
const resume=refuge.resume-refuge.start
export const schoolClear=q=>q.starts.pedStep!=null&&q.t-q.starts.pedStep>=firstLeg

export function observeSchool(q){
  if(!q.crossing||q.starts.ped==null||q.starts.pedStep!=null)return
  const at=q.starts,t=q.t,elapsed=t-at.ped
  if(elapsed<1.68)return
  const distance=Math.max(0,801.5-q.s)
  // A hard approach prompts a half-step back even when the driver begins
  // braking. Look for a sustained gap, or for the car to actually slow down.
  const danger=q.v>1.25&&distance<q.v*(q.v>6?4.2:2.1)
  if(danger){
    at.pedFlinch??=t
    delete at.pedSafe
    return
  }
  at.pedSafe??=t
  if(elapsed<lookTime||t-at.pedSafe<.38)return
  if(at.pedFlinch!=null&&t-at.pedFlinch<1.12)return
  at.pedStep=t
}

// Equal acceleration and braking ramps keep the feet moving smoothly as
// the person starts, steps onto the island and finally reaches the far kerb.
function stride(time,duration,ramp){
  const t=clamp(time,0,duration),end=duration-t
  const u=t<ramp?t*t/(2*ramp):end<ramp?duration-ramp-end*end/(2*ramp):t-ramp/2
  return [u/(duration-ramp),Math.min(1,t/ramp,end/ramp)]
}
export function schoolWalker(q){
  if(!q.crossing||q.s<698||q.s>917)return {person:null}
  const {ped,pedStep,pedFlinch}=q.starts
  const age=ped==null?0:q.t-ped
  if(pedStep==null){
    const [go,walk]=stride(age-.28,1.4,.31)
    const [back,retreat]=stride(pedFlinch==null?0:q.t-pedFlinch,.7,.21)
    const watch=.29+.67*rise(0,.84,age)+.12*Math.sin(q.t*2)
    return {person:6.99+(kerb-6.99)*go+.38*back,watch,walk:walk*.78+retreat*.62,retreat,crossTime:Math.min(age,lookTime)}
  }
  const t=q.t-pedStep,stepBack=pedFlinch==null?0:.38
  const [first,from]=stride(t,firstLeg,.38),[second,to]=stride(t-resume,7.2,.44)
  const person=refuge.x+(kerb+stepBack-refuge.x)*(1-first)+(far(refuge.s)-1.52-refuge.x)*second
  const watch=(.92-.82*rise(0,2,t))-.81*rise(5.54,6.36,t)*(1-rise(resume,resume+1.4,t))
  return {person,watch,walk:from+to,retreat:0,crossTime:t+lookTime}
}
