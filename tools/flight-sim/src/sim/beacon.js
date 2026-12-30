// The two anti-collision lamps alternate on the simulation clock.
// Pulse timing is a visual approximation shared by both airframes.
export function beaconPulse(a,lower=false){
  if(!a.system.bus||!a.system.beacon)return false
  const phase=a.time%1.24
  return lower?phase>1.01:phase<.24
}
