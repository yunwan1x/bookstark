// Time is wall time, like the wiper motor. The accelerated journey clock
// only sets the lighting. These are normalized training effects.
const approach=(v,target,rate,dt)=>target+(v-target)*Math.exp(-rate*dt)
export function cabinAir(){
  return {opening:0,target:0,defog:false,ac:false,temperature:23,fan:0,condensation:0,beads:0,drift:0}
}
export function advanceAir(air,q,dt,parkedRain=false){
  if(!(dt>0))return
  const speed=q.bus?0:Math.abs(q.vehicle?.v||0)
  const step=.51*dt
  // A parked personal car keeps its glass position during a bus shift.
  if(!q.bus)air.opening+=Math.min(step,Math.max(-step,air.target-air.opening))
  const rain=q.bus?parkedRain:q.rain>0
  air.beads=approach(air.beads,rain?1:0,rain?.82:.083+.009*speed,dt)
  air.drift+=dt*(.037+.00078*speed)
  // Track moisture retained on the inside separately from new drops.
  // Air from the demister reaches the lower glass before the upper edge.
  const fan=air.defog&&!q.bus&&!q.walker
  air.fan=approach(air.fan,fan?1:0,fan?1.55:.78,dt)
  const ac=air.ac&&!q.bus&&!q.walker ? .38+.016*(air.temperature-16) : 0
  const ventilation=Math.min(1,ac+air.opening*(.42+Math.min(.58,speed*.06)))
  const damp=rain?(.65+.14*(1-q.day)):q.weather==='wet'?.16:0
  const breath=q.walker||q.bus?0:1
  const target=damp*breath*(1-.72*ventilation)*(1-air.fan)
  air.condensation=approach(air.condensation,target,
    (target>air.condensation?.053:.092)+.36*ventilation+.46*air.fan,dt)
}
