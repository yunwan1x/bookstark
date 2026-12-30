// Export controls, emitted telemetry and the positions used by the renderer.
// The Python side uses independent integration and planar geometry.
import {openCourse} from '../src/courses/catalog.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'

const course=process.argv[2]
const cases=[0,1,2].map(variant=>{
  const {record:c}=openCourse(course,{variant})
  const view=c.study.view||'right',g=mirror(view,c.glass)
  const end=c.contact?.i??c.last
  const frames=c.frames.slice(0,end+1).map(f=>{
    const hit=reflectedGoal(c,f,g)
    const t=typeof c.goal.point==='function'?c.goal.point(f):c.goal.point
    return [f.s,f.x,f.z,f.yaw,f.wheel,...f.roll,hit?.u,hit?.v,...t,...f.front]
  })
  const controls=Array.from({length:end*12+1},(_,j)=>{
    const {at,wheel}=c.drive(j/360)
    return [at,wheel]
  })
  const moving=Object.fromEntries(c.objects.filter(o=>o.moving).map(o=>[o.id,
    c.frames.slice(0,end+1).map(f=>{
      const {x,z,yaw}=c.obstacles(f).find(a=>a.id===o.id)
      return [x,z,yaw||0]
    })]))
  return {course,variant,car:c.car,start:c.start,frames,objects:c.objects,moving,min:c.min,view,glass:c.glass,controls,
    crest:c.outdoor?.grade&&c.frames.map(f=>[f.pitch,f.y,...f.contacts[0].slice(1),...f.contacts[2].slice(1)]),
    contact:c.contact,preferred:c.study.preferred,events:c.eventIndex}
})
console.log(JSON.stringify(cases))
