// Keep clear of the door sensor and the main crossing. Each promenade
// has an unobstructed strip 1.1 m to either side of its walking line.
export const strolls=[
  ['casual',27,54.39,4.9,3.6,.231],
  ['hiker',44,48.694,21.6,3.4,.278]
]

const clamp=(x,l,h)=>Math.min(h,Math.max(x,l))
export function promenadeWalk([rig,id,x,d,r,rate]){
  let side=0,delay=0,previous
  return (time,walker,station)=>{
    const dt=previous?time-previous.time:0
    if(dt<0||dt>.6){previous=null;side=delay=0}
    const phase=(time-delay)*rate,walk=Math.cos(phase)
    let along=d+r*Math.sin(phase)
    let target=0
    if(walker){
      const dx=walker.l-x,gap=Math.abs(station+along-walker.s)
      if(Math.abs(dx)<1.48&&gap<2.8){
        if(!side)side=dx>0?-1:1
        const f=clamp((2.8-gap)/1.78,0,1)
        target=side*clamp(1.002+dx*side,0,1.1)*f*f*(3-2*f)
      }else side=0
    }else side=0
    const last=previous?.offset??target
    let offset=previous?last+clamp(target-last,-dt*1.28,dt*1.28):target
    if(walker){
      // If the player cuts across at the last moment, yield instead of
      // passing through them or jumping to the opposite side.
      const dz=station+along-walker.s,dx=x+offset-walker.l
      if(dx*dx+dz*dz<.712**2){
        if(previous){
          offset=last
          along=previous.d
          delay+=dt
        }else offset=walker.l>x?-1:1
      }
    }
    const dx=offset-last,dz=previous?along-previous.d:0
    const step=Math.hypot(dx,dz)
    const heading=previous&&dt>0?
      (step>.0001?Math.atan2(dx+.064*dt,dz):previous.yaw):Math.atan2(.106,walk)
    const metres=(previous?.metres??0)+step
    const pace=dt>0?Math.min(1,step/dt*1.265):Math.min(1,Math.abs(walk)*2)
    previous={offset,d:along,yaw:heading,time,metres}
    return [rig,id,x+offset,along,heading,pace,{phase:metres}]
  }
}
