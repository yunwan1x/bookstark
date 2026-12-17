import {angles,advance,curvature} from '../physics/physics.js'
import {steeringPoints,createCalibration,validatePoints} from '../cockpit/steering.js'
import {rearPixel} from '../camera/camera.js'

const deg=Math.PI/180
export function parseTable(text,width){
  const lines=text.split(/\r?\n/).map(v=>v.trim()).filter(v=>v&&!v.startsWith('#'))
  if(!lines.length||lines.length>2000)throw Error('请填入 1 至 2000 行数字')
  return lines.map((v,i)=>{
    const parts=v.split(/\s*[,，;；\t]\s*|\s+/)
    if(parts.length!==width||parts.some(p=>!p||!Number.isFinite(Number(p))))throw Error('第 '+(i+1)+' 行需要 '+width+' 列数字，请检查空格和单位')
    return parts.map(Number)
  })
}
// Each row contains handwheel (signed), front left, front right (absolute
// degrees) and measured rear axle midpoint radius. These channels are
// independent. Do not force toe/steering data to fit ideal Ackermann.
export function loadWheelTable(car,rows){
  const indexed=new Map()
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==4||!row.every(Number.isFinite))throw Error('每行须填四个有限数值。')
    const a=row[0]
    if(!a||Math.abs(a)>car.lock)throw Error('方向盘角不能为零，幅度须在 '+car.lock+'° 内。')
    if(indexed.has(a))throw Error('方向盘 '+a+'° 重复，请每个方向各填一行。')
    indexed.set(a,row)
  }
  const pts=validatePoints(car,[...new Set(rows.map(r=>Math.abs(r[0])))].sort((a,b)=>a-b))
  const radii={},map={}
  for(const side of ['left','right']){
    const sign=side==='left'?-1:1
    let left=0,right=0
    map[side]=pts.map(a=>{
      const row=indexed.get(sign*a)
      if(!row)throw Error('缺少方向盘 '+sign*a+'° 的记录，请核对左右测点。')
      const [,l,r,R]=row
      if(!(l>left&&r>right&&l<65&&r<65))throw Error(sign*a+'° 的两轮角须为正数、逐点增加且低于 65°')
      left=l; right=r
      return [a,R,l,r]
    })
    radii[side]=map[side].map(row=>row[1])
  }
  const result=createCalibration(car,radii,pts)
  result.steeringMap=map
  delete result.calibrationDatum
  return result
}
// The simulator expects deflections relative to the straight-ahead position.
// Subtract each gauge's straight reading before taking the absolute value.
// Keep signed gauge offsets out of curvature, collision and wheel roll.
export function relativeWheelRows(car,rows,leftZero,rightZero){
  if(![leftZero,rightZero].every(v=>Number.isFinite(v)&&Math.abs(v)<90))
    throw Error('请填写两轮直行读数，保留正负号且绝对值小于 90°。')
  const converted=rows.map(([a,l,r,R],i)=>{
    if(!(Math.abs(l)<90&&Math.abs(r)<90))throw Error('第 '+(i+1)+' 行轮轴读数超出范围。')
    const sign=Math.sign(a)
    return [a,sign*(l-leftZero),sign*(r-rightZero),R]
  })
  loadWheelTable(car,converted)
  return converted
}
export function wheelTable(car,points=steeringPoints(car)){
  return [-1,1].flatMap(sign=>points.map(a=>{
    const w=sign*a, out=angles(car,w)
    return [w,Math.abs(out.left/deg),Math.abs(out.right/deg),Math.abs(1/curvature(car,w))]
  }))
}
// Each run starts with a zero heading at the rear axle midpoint. +X right,
// +Z rearward, +yaw to right, negative path length for reversing.
export function runCheck(c,mode,rows){
  let knots=0, atLimit=0
  const diffs=rows.map((row,i)=>{
    const [a,b,d,e,f]=row
    if(mode==='camera'){
      const p=rearPixel(c,{x:a,y:b,z:d})
      if(!(p.clipDepth>=.045&&p.clipDepth<=80&&p.u>=0&&p.u<=1&&p.v>=0&&p.v<=1&&e>=0&&e<=599&&f>=0&&f<=329))throw Error('第 '+(i+1)+' 行超出镜头投影范围')
      return [600*p.u-.5-e,330*p.v-.5-f]
    }
    if(Math.abs(a)>c.lock)throw Error('第 '+(i+1)+' 行超出方向盘限位')
    if(Math.abs(a)===c.lock)atLimit++
    if(c.steeringMap?.[a<0?'left':'right']?.some(([v])=>v===Math.abs(a)))knots++
    if(mode==='wheels'){
      if(!(b>=0&&b<90&&d>=0&&d<90))throw Error('两轮偏角请填写绝对值，且小于 90°')
      const w=angles(c,a)
      return [Math.abs(w.left/deg)-b,Math.abs(w.right/deg)-d]
    }
    if(!b||Math.abs(b)>50)throw Error('每行定角行程应在 0 至 50 m 内，倒车用负号')
    const offset=c.l/2-c.rear
    const p=advance({x:0,z:-offset,yaw:0},c,a,b)
    const err=p.yaw-f*deg
    return [(p.x-offset*Math.sin(p.yaw)-d)*100,(p.z+offset*Math.cos(p.yaw)-e)*100,Math.atan2(Math.sin(err),Math.cos(err))/deg]
  })
  if(diffs.flat().some(n=>!Number.isFinite(n)||Math.abs(n)>1e7))throw Error('数值越界，请检查单位')
  const held=diffs.filter((_,i)=>mode==='camera'||!c.steeringMap?.[rows[i][0]<0?'left':'right']?.some(v=>v[0]===Math.abs(rows[i][0])))
  const stats=held.length===0?[]:held[0].map((_,j)=>{
    const xs=held.map(r=>Math.abs(r[j])).sort((a,b)=>a-b)
    return {mean:xs.reduce((a,b)=>a+b,0)/xs.length,p95:xs[Math.ceil(xs.length*.95)-1],max:xs.at(-1)}
  })
  return {knots,atLimit,stats,diffs}
}
