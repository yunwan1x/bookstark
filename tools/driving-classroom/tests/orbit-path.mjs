import {bay} from '../src/courses/bay.js'
import {garageEnvelope} from '../src/scene/orbit.js'
import {viewOf} from '../src/scene/cameras.js'
import {background} from '../src/scene/stage.js'
import {reviews} from '../scripts/dirs.mjs'
import {writeFileSync} from 'node:fs'
const course=bay(),room=garageEnvelope(course,background())
const metrics=[]
for(const distance of [2.4,6,9,15])for(const elevation of [-.03,.235,.338,.41,.85,1.36]){
  const row={distance,elevation,cases:0,inside:0,foot:0,worst:0,hops:0}
  for(let a=0;a<20;a++){
    const azimuth=a*Math.PI/10
    let prev=null
    for(const f of course.frames){
      const shot=viewOf(f,'orbit',{azimuth,elevation,distance},room)
      const pos=shot.pos
      row.cases++
      if(pos.x<room.west-.002||pos.x>room.east+.002||pos.z<room.front-.002||pos.z>room.rear+.002||pos.y<.1)row.foot++
      if(room.solids.some(o=>{
        if(pos.y>o.h+.031)return false
        const x=pos.x-o.x,z=pos.z-o.z
        return Math.abs(x*o.cs+z*o.sn)<o.w+.031&&Math.abs(z*o.cs-x*o.sn)<o.l+.031
      }))row.inside++
      const cur=pos.clone().sub(shot.at).normalize()
      if(prev){
        const delta=cur.angleTo(prev)
        if(delta>.012)row.hops++
        if(delta>row.worst){row.worst=delta;row.where=[a,f.i]}
      }
      prev=cur
    }
  }
  metrics.push(row)
  console.log([distance,elevation,row.foot,row.inside,row.hops,row.worst.toFixed(5),row.where].join(' '))
}
writeFileSync(reviews+'/'+(process.env.REPORT||'09')+'/orbit-path.json',JSON.stringify(metrics,null,2))
