// Independent simulated supply for the two backup displays. Times are
// scenario parameters, not ratings for any particular aircraft battery.
export const standbyCapacity=30*60
export function standbyState(a){
  return {seconds:standbyCapacity,armed:a?.grounded===false,groundTimer:0}
}
export function standbySupply(a){
  const s=a.system,b=s.instruments.standby
  if(s.bus)return 'BUS'
  return b?.armed&&b.seconds>0?'BAT':'OFF'
}
export function updateStandby(a,dt){
  const s=a.system,b=s.instruments.standby
  if(s.bus){
    b.armed=!a.grounded
    b.groundTimer=0
    if(s.overhead.online.includes(true)||s.overhead.external||s.apu&&s.apuSpeed===1&&s.overhead.apuGen)
      b.seconds=Math.min(standbyCapacity,b.seconds+dt*.5)
  }else if(b.armed){
    b.groundTimer=a.grounded?b.groundTimer+dt:0
    b.seconds=Math.max(0,b.seconds-dt)
    if(b.groundTimer>=60||!b.seconds)b.armed=false
  }
}
