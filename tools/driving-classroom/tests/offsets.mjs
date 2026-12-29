// Coupled changes to the two starting coordinates and steering time.
// These are actually reachable positions with the sliders in the tool.
import {bay} from '../src/courses/bay.js'
import {endCondition,clearance} from '../src/model/measures.js'
import {centimeters} from '../src/ui/readout.js'
const report=[]
const delta=process.env.CORNER_SCAN?[25,20,15,10,5,0]:[25,15]
for(const start of delta) for(const lateral of [-20,20]) for(const early of [60,50,40,-60,-50,-40]){
  const origin=Math.sign(early)*start
  const c=bay({startX:origin/100,startZ:lateral/100,shift:-early/100})
  const p=c.frames.at(-1)
  const d=key=>clearance(c,key).d
  const id=early>0?'east':'west'
  const line={origin,lateral,early,x:p.x,z:p.z,yaw:p.yaw,i:c.contact?.i,hit:c.contact?.id,kind:c.contact?.kind,
    body:d(id),mirror:d('mirrors'),text:endCondition(c,centimeters),
    near:c.frames.filter((f,i)=>i>c.eventIndex.swing&&i%4===0&&i<=(c.contact?.i??960)).map(f=>[f.i,f.x,f.z,f.yaw])}
  report.push(line)
  console.error(origin,lateral,early,'pose',p.x.toFixed(3),p.z.toFixed(3),p.yaw.toFixed(4),line.hit,line.text)
}
console.log(JSON.stringify(report))
