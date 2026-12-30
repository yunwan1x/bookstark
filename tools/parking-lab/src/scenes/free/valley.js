// The map, water sheet and bridge approaches share the same survey.
export function riverX(z){
  if(z>=-1920)return 2290+21*Math.sin(z/152)+12*Math.sin(z/83)
  // Keep clear of Binhe toll plaza and rejoin the G40 viaduct.
  const d=-1920-z
  return riverX(-1920)+75*Math.sin(d/417)+82*Math.sin(d/760)
}
export const riverWidth=z=>39+4*Math.sin(z/141)+6*Math.cos(z/97)
export const tunnels=[['G3',559,1060,'青岚隧道'],['G3south',5200,6120,'北岭隧道']]
export const rampLintel={s:42,y:3.471,height:.45,depth:.48}
export const rampCeiling=3.37
export function inTunnel(info,pad=0){
  return info&&tunnels.some(([id,a,b])=>info.road.id===id&&info.s>=a-pad&&info.s<=b+pad)
}

// Blend exposure over the first few car lengths on either side of a portal.
export function tunnelMix(info){
  if(!info)return 0
  for(const [id,a,b] of tunnels)if(info.road.id===id){
    const q=Math.max(0,Math.min(1,(Math.min(info.s-a,b-info.s)+6)/21))
    return q*q*(3-2*q)
  }
  return 0
}

// Keep sun off the wheel under a roof. The tunnel strips and the garage
// fluorescents have their own fill even after dark. Screen values are linear.
export function cabinExposure(out,session,y,cloud=0,direction){
  const tunnel=tunnelMix(session.info)
  let deck=Math.min(1,Math.max(0,(-y-1.4)/2.8))
  const info=session.info
  if(info?.road.id==='ramp'){
    // Project the bottom outside edge of the lintel onto the cabin,
    // accounting for the uphill road beneath the ray. The glazing spans
    // about 2.8 m along the ramp; either direction uses the same survey.
    const along=direction?direction.x*Math.sin(info.yaw)-direction.z*Math.cos(info.yaw):0
    const rise=direction?direction.y-along*Math.tan(info.gradeAngle):1
    const reach=along>0&&rise>0?(rampLintel.y-rampLintel.height/2-1.1)*along/rise:0
    const edge=rampLintel.s+rampLintel.depth/2-reach
    const t=Math.max(0,Math.min(1,.5+(info.s-edge)/2.8))
    deck=1-(1-deck)*t*t*(3-2*t)
  }
  const sun=Math.max(0,(session.day-.12)/.88)*(1-tunnel)*(1-deck)
  const ambient=.16+.84*sun+.26*tunnel+.50*deck
  return out.set(sun*(1-.86*cloud),ambient*(1-.21*sun*cloud),.48+.52*ambient)
}
