import {bay} from '../src/courses/bay.js'
import {endCondition,clearance} from '../src/model/measures.js'
import {centimeters} from '../src/ui/readout.js'
import {performance} from 'node:perf_hooks'
const points=process.env.SWEEP?Array.from({length:121},(_,j)=>j-60):[0,10,14,15,16,30,38,39,40,41,...Array.from({length:19},(_,j)=>42+j),-30,-39,-43,-55,-60]
const all=[]
for(const cm of points){
  const t=performance.now(),c=bay({shift:-cm/100}),ms=performance.now()-t,finish=c.frames.at(-1)
  const hit=c.contact
  const report={cm,ms:Math.round(ms),summary:endCondition(c,centimeters),pose:[finish.x,finish.z],roll:finish.roll,yaw:finish.yaw,hit}
  for(const focus of ['blocks','mirrors','east','west','wall']){
    const g=clearance(c,focus)
    report[focus]={...g,mm:Math.round(g.d*1e5)/100}
  }
  report.rear=finish.gaps.filter(g=>g.id.startsWith('stop.1.0')).map(g=>[g.id,g.wheel,g.d])
  all.push(report)
  console.error(cm,report.ms,report.summary,hit?.i,report.pose[1].toFixed(5),report.blocks.mm,report.mirrors.mm,report.mirrors.i,report.wall.mm)
}
console.log(JSON.stringify(all,null,2))
