// Run separately from the regression suite to print comparable data.
// Fixed-step, no graphics. All wet approaches use automatic landing.
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'
import {supportSpeed} from '../src/sim/speed-limits.js'
import {jet} from '../src/sim/aero.js'

const rows=[]
for(const model of ['b748','a380']){
  const a=createFlight('cruise',{model})
  const drag=a.air.drag
  command(a,'speedBrake',2)
  for(let i=0;i<120;i++)step(a)
  const b=createFlight('final',{model})
  const speeds=[0,30,45].map(angle=>supportSpeed({...b,bank:angle*Math.PI/180}).toFixed(1))
  console.log(model,'巡航全档一秒阻力 kN',Math.round(drag/1000),Math.round(a.air.drag/1000),'坡度 0/30/45° 支撑速度 kt',speeds)
  for(const [id,qnh,isaOffset,shear,gust] of [
    ...[0,3,6].map(g=>['final',1013,0,0,g]),
    ...['final','inbound'].flatMap(id=>[[id,970,25,7,0],[id,1040,-25,-7,0]])
  ]){
    const f=createFlight(id,{model,qnh,isaOffset,shear,gust,wind:shear?4:0,crosswind:shear?-3:0,wet:true,auto:true})
    let min=Infinity,max=-Infinity,low=Infinity,high=-Infinity
    for(let i=0;i<180*120&&!f.ended;i++){
      step(f)
      if(f.h<=40)continue
      const load=f.air.lift/(f.mass*jet.g)
      min=Math.min(min,f.air.ias)
      max=Math.max(max,f.air.ias)
      low=Math.min(low,load)
      high=Math.max(high,load)
    }
    rows.push({model,id,qnh,isaOffset,shear,gust,minIAS:min.toFixed(2),maxIAS:max.toFixed(2),
      minLW:low.toFixed(3),maxLW:high.toFixed(3),contact:f.touch?.rate.toFixed(3),outcome:f.ended})
  }
}
console.table(rows)
for(const r of rows)assert.equal(r.outcome,'着陆完成')
