import {parallel,drain} from '../src/courses/parallel.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
const lens=mirror('right')
for(let variant=0;variant<3;variant++){
 const c=parallel({variant})
 console.log(variant,'hit',c.contact?.id,'wheel',c.contact?.wheel,'at',c.contact?.i)
 for(const id of ['ahead','behind','edge','mirror.ahead'])console.log(id,'min',c.min[id].d.toFixed(4),'at',c.min[id].i)
 if(variant)continue
 console.log(c.events.map(e=>[e.id,e.t.toFixed(2)]))
 for(const f of c.frames.filter(f=>f.i%15===0&&f.t>9&&f.t<20.5)){
  const pts=[-2.65,-1.85,-1.15,-.53,.1,.82,1.77].map(z=>{
    const hit=reflectedGoal(c,f,lens,{point:[drain.x,c.goal.point[1],z]})
    return hit?[hit.u,hit.v].map(x=>x.toFixed(2)).join(','):'•'
  })
  console.log(f.i,f.x.toFixed(2),f.z.toFixed(2),f.wheel.toFixed(1),pts.join(' '))
 }
}
