// Millimetres from the estimated pole of each mirror. Vehicle +X = right,
// +Y = up, +Z = rear. The side glass moves inside the fixed shell, not the
// entire door assembly. Never stretch an exterior MOD or move its collision
// box to fit optical calibration. The inboard side is different on each door.
const limits=[
  [[-3,5],[-1.5,1.5],[-6,4],[1000,2000]],
  [[-20,20],[-12,10],[-15,15],[0,0]],
  [[-5,3],[-1.5,1.5],[-6,4],[1000,2000]]
]
export const fitLimits=i=>limits[i]
const fallback=Object.freeze([0,0,0,0])
export function mirrorRow(cfg,i){
  const row=cfg?.mirrorFit?.[i]
  if(!Array.isArray(row)||row.length!==4)return fallback
  for(let j=0;j<4;j++){
    const value=row[j]
    if(j===3&&value===0)continue
    const [lo,hi]=limits[i][j]
    if(!Number.isFinite(value)||value<lo||value>hi)return fallback
  }
  return row
}
export function copyMirrorFit(cfg){
  const rows=[0,1,2].map(i=>mirrorRow(cfg,i).slice())
  return rows.some(row=>row.some(Boolean))?rows:null
}
// A zero stored radius follows the shared setting in centimetres. A planar
// override disables curvature but keeps each saved convex radius intact.
export function mirrorRadius(cfg,i){
  if(i===1||!cfg.convex)return 0
  const mm=mirrorRow(cfg,i)[3]
  if(mm)return mm/1000
  return Number.isFinite(cfg.radius)&&cfg.radius>=100&&cfg.radius<=200?cfg.radius/100:1.2
}
