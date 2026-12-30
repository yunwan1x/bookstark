// Heights in airport-relative metres. The regional mesh extends below
// sea level and underneath the runway. Neither surface is a radar return.
export function sampleSurface(a,terrain){
  const r=a.region
  const field=a.s>=0&&a.s<=r.length&&Math.abs(a.x)<=r.width/2
  const bed=field||a.grounded?0:terrain?.(a.x,a.s)
  a.surfaceHeight=Number.isFinite(bed)?Math.max(-r.elevation,bed):0
  return a.surfaceHeight
}
export const radioHeight=a=>a.grounded?0:Math.max(0,a.h-(a.surfaceHeight??0))

// Short-horizon terrain check for the offline landscape. Only genuine
// rising relief above the field triggers this cue, not the runway itself.
// Samples follow ground velocity, not the heading or the planned route.
export function scanTerrain(a,terrain){
  if(!terrain||a.grounded||a.ended||a.h>3000||Math.hypot(a.vs,a.vx)<25){
    a.terrainRisk=null
    a.nextScan=0
    return
  }
  if(a.time<a.nextScan)return
  a.nextScan=a.time+.25
  let warning=null
  for(let i=1;i<=24;i++){
    const seconds=i*.5,x=a.x+a.vx*seconds,s=a.s+a.vs*seconds
    const surface=terrain(x,s)
    if(!Number.isFinite(surface)||surface<12)continue
    const clearance=a.h+a.vh*seconds-surface
    if(clearance<(a.terrainRisk?35:25)){
      const urgent=seconds<=5&&clearance<10
      if(!warning||urgent)warning={seconds,clearance,urgent}
      if(urgent||seconds>=5)break
    }
  }
  a.terrainRisk=warning
}

// Sample a small ground-fixed grid only while there is an active conflict.
// A new heading reprojects the same cells without querying terrain in draw().
export function hazardCells(a,terrain){
  if(!a.terrainRisk||!a.system.bus){
    a.hazardMap=null
    return
  }
  if(a.hazardMap&&a.time-a.hazardMap.time<.8&&a.hazardMap.region===a.region.id)return
  const width=300
  const originX=Math.round(a.x/width),originS=Math.round(a.s/width)
  const cells=[]
  for(let i=-12;i<=12;i++)for(let j=-12;j<=12;j++){
    if(i*i+j*j>144)continue
    const x=(originX+i)*width,s=(originS+j)*width
    const height=terrain(x,s)
    if(Number.isFinite(height)&&height>12&&height>a.h-180)cells.push({x,s,height})
  }
  a.hazardMap={cells,width,time:a.time,region:a.region.id}
}
