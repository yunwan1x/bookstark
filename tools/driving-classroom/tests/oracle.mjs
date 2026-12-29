import {bay} from '../src/courses/bay.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'

const values=[{}, {shift:-.3}, {shift:.3}, {shift:-.6,startX:-.1,startZ:.2}, {startZ:-.2,shift:-.1}]
const out=values.map(configuration=>{
  const c=bay(configuration), lens=mirror('right')
  const frames=c.frames.map(f=>{
    const hit=reflectedGoal(c,f,lens)
    return [f.s,f.x,f.z,f.yaw,f.wheel,...f.roll,hit?.u??null,hit?.v??null]
  })
  return {configuration,start:c.start,min:c.min,objects:c.objects,contact:c.contact,frames}
})
console.log(JSON.stringify(out))
