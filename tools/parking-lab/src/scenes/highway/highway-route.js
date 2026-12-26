// Stations are measured along the same centre line as the cars. A road
// block spans six recycled terrain meshes. All effects share its physical
// stations, including the shade on the dashboard and the early sound return.
export const blockLength=1080
const cache=Array(32)
const wrap=(n,d)=>(n%d+d)%d
function mix(n){
  let h=Math.imul(n+73,0x68bc21eb)
  h=Math.imul(h^(h>>>15),0x2c1b3c6d)
  return ((h^(h>>>12))>>>0)/4294967296
}
export function infrastructure(s){
  const k=Math.floor(s/blockLength),i=wrap(k,cache.length)
  if(cache[i]?.index===k)return cache[i]
  const base=k*blockLength
  const offset=(a,b,seed)=>base+a+Math.floor(mix(k*13+seed)*(b-a))
  const section=wrap(k,11)
  const empty=section===2||section===5||section===9
  const early=k===0
  return cache[i]=Object.freeze({
    index:k,
    bridge:empty?null:early?402:offset(348,543,3),
    skew:early?.18:Math.round((mix(k+379)-.5)*59)*.01,
    deck:early?0:wrap(k,3),
    sign:section===3||section===8?null:early?96:offset(55,212,7),
    kind:[0,1,2,0,1,0,2,1,0,2,0][section],
    back:section===6||section===9?null:early?723:offset(711,990,8),
    reverse:[1,2,0,1,0,2,1,2,1,0,2][section],
  })
}
// No two consecutive blocks omit a structure. Look up the two surrounding
// candidates as well, so the nearest feature never jumps at a section seam.
export function nearestStructure(s,key='bridge'){
  let best,range=Infinity
  for(let j=-1;j<=1;j++){
    const r=infrastructure(s+j*blockLength)
    if(r[key]==null)continue
    const d=Math.abs(r[key]-s)
    if(d<range){best=r;range=d}
  }
  return best
}
export function underpassDistance(s,offset){
  const r=nearestStructure(s)
  return Math.abs(s-r.bridge-r.skew*(offset+7.125))
}

// Express the road normal in the car's YXZ frame. While merging or slipping,
// body yaw differs from the heading of the lane. A vehicle driving toward
// us has the opposite bank and grade, with the very same world-space normal.
export function roadAttitude(vehicle,p){
  const a=vehicle.yaw-p.yaw,sn=Math.sin(a),cs=Math.cos(a)
  const along=Math.tan(p.gradeAngle),across=p.crossSlope
  vehicle.gradeAngle=Math.atan(along*cs+across*sn)
  vehicle.bankAngle=Math.atan((across*cs-along*sn)*Math.cos(vehicle.gradeAngle))
}
