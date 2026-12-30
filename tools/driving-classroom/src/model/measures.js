import {tyres,outline,ease} from './vehicle.js'
import {stripeClearance} from './bay-layout.js'

// Each value retains the associated source frame and the actual object id.
// A group such as "wheel stops" may have different nearest members over time.
const block=g=>g.id.startsWith('stop.')
const smaller=(a,b)=>!a||b.d<a.d?b:a
export function clearance(c,focus,i){
  const list=i==null?Object.values(c.min):c.frames[i].gaps
  if(focus==='mirrors')return list.filter(g=>g.id.startsWith('mirror.')).reduce(smaller,null)
  if(focus==='blocks')return list.filter(block).reduce(smaller,null)
  return focus?list.find(g=>g.id===focus):list.reduce(smaller,null)
}
export function objectName(c,id){
  return id==='mirrors'?'相邻外镜':id==='blocks'?'挡轮器':c.objects.find(o=>o.id===id)?.label||'障碍物'
}
export function wheelToCorner(c,f,index=3){
  const [x,,z]=tyres(f,c.car)[index]
  const [a,,b]=typeof c.goal.point==='function'?c.goal.point(f):c.goal.point
  return Math.hypot(x-a,z-b)
}
// Preserve a common scale and centre for all panels. Once the turn
// progresses the camera centres on both neighbours, not the empty aisle.
// The early and late runs can stop at different places. Keep the same
// world bounds across all panels, including a car that froze long ago.
export function movingViewport(entries,minWidth=7){
  let l=Infinity,r=-Infinity,top=Infinity,bottom=-Infinity
  for(const [c,f] of entries)for(const [x,,z] of outline(f,c.car)){
    l=Math.min(l,x);r=Math.max(r,x);top=Math.min(top,z);bottom=Math.max(bottom,z)
  }
  return {width:Math.max(minWidth,r-l+.76),extentZ:bottom-top+1.64,centerX:(l+r)/2,centerZ:(top+bottom)/2}
}
export function compareViewport(entries,origin,focus,fullRange){
  const box=entries[0][0].study?.viewport
  if(box)return typeof box==='function'?box(entries,origin,focus,fullRange):box
  let right=-Infinity
  for(const [c,f] of entries){
    for(const p of outline(f,c.car))right=Math.max(right,p[0])
  }
  const width=9.73-1.55*ease((origin.s-2.18)/4.18)
  const centerX=Math.max(0,right+.21-width/2)
  return {width,centerX}
}
export const wheelName=i=>['左前轮','右前轮','左后轮','右后轮'][i]
export function warning(hit){
  if(hit.kind==='body'||hit.part==='车身外接框')return '外接框触及'+hit.label
  if(hit.wheel!=null&&!hit.bothRear&&hit.kind==='stop'&&!block(hit))
    return wheelName(hit.wheel)+'触及'+hit.label
  return '已触及'+hit.label
}
export function endCondition(c,fmt){
  const last=c.frames.at(-1)
  if(c.study){
    if(c.contact)return c.study.contactResult||(c.contact.part||wheelName(c.contact.wheel)||'车身外接框')+'触及'+c.contact.label+'，应提前停车调整'
    return c.study.result||'两侧外镜已通过，最小间隙约 '+fmt(Math.min(c.min.gateR.d,c.min.gateL.d))
  }
  const edge=stripeClearance(last.x,c.car.width)
  const near=last.x>0?'右':'左'
  const oblique=Math.abs(Math.sin(last.yaw))>.00001
  const lines=oblique?'车身仍倾斜，尚未入位':Math.abs(edge)<.000001?'紧贴'+near+'侧白线':edge<0?'车身投影越过'+near+'侧线内缘 '+fmt(-edge):'距'+near+'侧白线 '+fmt(edge)
  if(c.contact){
    if(c.contact.kind==='mirror')return (c.contact.id==='mirror.east'?'右':'左')+'外镜触及'+c.contact.label+'，'+lines+'，需要调整'
    if(c.contact.bothRear)return '两后轮几乎同时触及挡轮器，'+lines+'，需要调整'
    const wheel=wheelName(c.contact.wheel)||'车身外接框'
    return wheel+'触及'+c.contact.label+'，'+lines+'，需要调整'
  }
  if(Math.abs(last.x)<.005)return '两侧距线各约 '+fmt(edge)
  const d=clearance(c,'blocks')?.d
  const note=d>0&&d<.01?'，轮胎距挡轮器不足 1 cm':''
  return lines+note+(edge<.18?'，建议调整':'')
}
