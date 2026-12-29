// A short ring of actual 120 Hz runway poses. One slot longer than the
// longest droplet lifetime; only wet flights allocate it, on first emission.
export const sprayHz=120,sprayTicks=93
export function recordSpray(a,speed){
  const g=a.ground
  const emitting=a.grounded&&a.gear>.99&&speed>10&&g.loads.some((n,i)=>i<4&&n>.0001)
  if(!g.trail&&!emitting)return
  const trail=g.trail??={poses:new Float32Array(4*sprayTicks),loads:new Float32Array(4*sprayTicks),last:-Infinity,head:0}
  const tick=Math.round(a.time*sprayHz)
  if(!emitting&&tick-trail.last>sprayTicks)return
  if(emitting){
    if(tick-trail.last>sprayTicks)trail.loads.fill(0)
    trail.last=tick
  }
  trail.head=tick%sprayTicks
  const start=4*trail.head
  trail.poses[start]=a.x
  trail.poses[start+1]=-a.s
  trail.poses[start+2]=a.yaw
  trail.poses[start+3]=speed
  for(let i=0;i<4;i++)trail.loads[start+i]=emitting?g.loads[i]:0
}
