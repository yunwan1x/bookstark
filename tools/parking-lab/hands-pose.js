// Angles here are *elevations on each side of the rim*, relative to 9 / 3.
// The right hand moves down on a clockwise stroke. A hand follows a fixed
// material point on the rim until the other one is carrying the steering.
// Interpolate the regrip, with zero relative rate at either end. The
// half-turn periodic solution is reversible and can also be sampled in a
// paused replay, without needing an animation clock or the previous frame.
const smooth=x=>x<=0?0:x>=1?1:x*x*(3-2*x)
const lift=x=>x<=0||x>=1?0:Math.sin(Math.PI*x)**2
export function gripAt(wheel,side) {
  const angle=Math.abs(wheel)%180
  if(wheel*side<0){
    const t=(angle-49)/82
    return {elevation:12+angle-180*smooth(t),open:lift(t)}
  }
  const start=(angle-6)/43,end=(angle-131)/43
  return {elevation:12-angle+90*(smooth(start)+smooth(end)),open:lift(start)+lift(end)}
}

// On release let the rotating rim slide between relaxed fingers. Use wheel
// travel instead of wall time so pause, low frame rates and replay work.
// A grab partway through a return should start at the current hand position.
export function steeringGrip(side){
  let previous,catchAt
  return (wheel,loose=false,start)=>{
    const target=gripAt(wheel,side)
    if(!wheel||previous&&Math.abs(previous.wheel-wheel)>60)catchAt=null
    if(loose&&wheel){
      const from=start??(previous?.loose?previous.start:previous?.wheel)??wheel
      const moved=Math.abs(wheel-from)
      const grip=gripAt(from,side)
      const ease=smooth(moved/Math.min(54,Math.abs(from)||1))
      target.elevation=grip.elevation+(12-grip.elevation)*ease
      target.open=(grip.open+(.37-grip.open)*smooth(moved/9))*smooth(Math.abs(wheel)/12)
      catchAt=null
      start=from
    }else if(wheel){
      if(previous?.loose&&Math.abs(previous.wheel-wheel)<60)catchAt=previous
      if(catchAt){
        const ease=smooth(Math.abs(wheel-catchAt.wheel)/Math.min(42,Math.abs(catchAt.wheel)))
        target.elevation=catchAt.elevation+(target.elevation-catchAt.elevation)*ease
        if(ease===1)catchAt=null
      }
    }
    previous={wheel,loose,start,...target}
    return target
  }
}
