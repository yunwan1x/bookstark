import {arc,motion,timeline} from '../src/model/drive.js'
import {cars,ease,local} from '../src/model/vehicle.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {carsInLot as row} from '../src/courses/bay.js'
import {rightBayCorner} from '../src/model/bay-layout.js'
const carsInLot=row.map(o=>['east','mirror.east'].includes(o.id)?{...o,x:2.36}:
  ['west','mirror.west'].includes(o.id)?{...o,x:-2.39}:o)
const c=cars.b17,h=cars.golf,w=carsInLot[0],g=mirror('right')
const turn=arc(c,Math.PI/2,4.02,1.12),run=4.1+2.62-turn.displacement.x
const total=run+turn.length+2
const path=motion(total,4,31,1.31)
const anchors=[
 {point:rightBayCorner},
 {object:'east',point:local(w,-(h.tf+h.tire)/2,(h.front-h.wb-h.rear)/2,h.radius)},
 {object:'east',point:local(w,-h.width/2,-1.58,.71)},
 {object:'east',point:local(w,-(h.tr+h.tire)/2,(h.wb+h.front-h.rear)/2,h.radius)},
 {object:'east',point:local(w,-h.width/2,-.2,.72)},
 {point:[1.27,.003,2.51]},
]
console.log(JSON.stringify({anchors,run,total,curve:turn.length,begin:path.time(run)}))
for(const delta of [0,-.68,.68,-.89,.89,-.94,.94]){
  const c=timeline({duration:34,car:'b17',goal:anchors[0],objects:carsInLot,obstacles:()=>carsInLot,events:[],
    start:{x:0,z:4.1,yaw:0},stopAtContact:true,staticObstacles:true,drive(t){
      const at=path.at(t)
      return {at,wheel:turn.rack(at-run-delta),gear:'D'}
    }})
  const rows=Object.values(c.min).sort((a,b)=>a.d-b.d).slice(0,8)
  console.log(delta,c.contact?.id,rows.map(q=>q.id+' '+q.d.toFixed(3)+' at '+q.i).join(' | '))
  if(delta)continue
  const k=rows.find(x=>x.id==='east')
  console.log('nearest',k)
  for(const f of c.frames.filter(f=>f.i%15===0&&f.i<640)){
    const values=anchors.map(a=>{
      const p=reflectedGoal(c,f,g,a)
      if(p)return p.u.toFixed(2)+','+p.v.toFixed(2)
      return '         '
    })
    console.log(f.i,f.z.toFixed(2),f.wheel.toFixed(1),values.join(' | '))
  }
}
