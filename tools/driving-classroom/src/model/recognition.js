import {reflectedGoal} from './optics.js'

// Geometric visibility of a point and recognition of a shape are distinct.
// A corner at a pillar silhouette may be mathematically visible while the
// white line on one side is lost. Require both strokes to be distinguishable.
export function recognition(record,f,lens){
  const goal=record.goal
  const point=reflectedGoal(record,f,lens)
  if(!point)return 'hidden'
  if(!goal.branches)return 'full'
  const [x,y,z]=typeof goal.point==='function'?goal.point(f):goal.point
  for(const branch of goal.branches){
    let sample
    for(const [dx,dz] of branch){
      sample=reflectedGoal(record,f,lens,{point:[x+dx,y,z+dz],object:goal.object})
      if(!sample)return 'partial'
    }
    // Each arm must subtend at least 1.2% of glass width. This is a UI
    // legibility threshold for the enlarged lens, not a driving rule.
    if(Math.hypot(sample.u-point.u,(sample.v-point.v)*lens.h/lens.w)<.012)return 'partial'
  }
  return 'full'
}

export function findClearFrame(record,lens,preferred,first,last){
  const hits=new Map()
  const ok=i=>{
    if(!hits.has(i)){
      const f=record.frames[i],hit=f&&reflectedGoal(record,f,lens)
      const full=!!hit&&hit.u>.052&&hit.u<.948&&hit.v>.066&&hit.v<.934&&recognition(record,f,lens)==='full'
      hits.set(i,full)
    }
    return hits.get(i)
  }
  for(let d=0;d<=last-first;d++){
    for(const i of d?[preferred+d,preferred-d]:[preferred]){
      if(i>=first&&i<=last&&ok(i)&&ok(i-2)&&ok(i+2))return i
    }
  }
  return null
}
