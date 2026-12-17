import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {assess} from '../src/physics/physics.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {laneGuide} from '../src/training/lesson.js'
import {demoFrames} from '../src/physics/motor.js'
for(const car of driverCars)for(const i of [5,6])test(car.name+' 窄路参考步骤与车身位置、换挡和镜像路线相符 '+i,()=>{
  const layout=makeLayout(i,car)
  const guide=laneGuide(layout,car)
  const frames=demoFrames(layout,car,{keyframesOnly:true})
  const text=s=>guide(s,assess(s.pose,car,layout.target))
  for(const [j,r] of layout.route.entries()){
    const pose=frames[2*j]
    const expected=(j+1)+'/4 · '+(r.ds>0?'D':'R')+' '+(r.wheel>0?'右':'左')+'满'
    assert.ok(text(pose).includes(expected),text(pose))
    assert.ok(text(frames[2*j+1]).includes(expected))
    assert.equal(text({...pose,hit:true}),'')
  }
  assert.equal(text(frames.at(-1)),'')
  const pose={...layout.start,z:layout.start.z-1.1}
  assert.match(text({...frames[0],pose}),/偏离示范路线/)
})
