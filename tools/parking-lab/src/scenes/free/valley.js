// The map, water sheet and bridge approaches share the same survey.
export function riverX(z){
  if(z>=-1920)return 2290+21*Math.sin(z/152)+12*Math.sin(z/83)
  // Keep clear of Binhe toll plaza and rejoin the G40 viaduct.
  const d=-1920-z
  return riverX(-1920)+75*Math.sin(d/417)+82*Math.sin(d/760)
}
export const riverWidth=z=>39+4*Math.sin(z/141)+6*Math.cos(z/97)
export const tunnels=[['G3',559,1060,'青岚隧道'],['G3south',5200,6120,'北岭隧道']]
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
