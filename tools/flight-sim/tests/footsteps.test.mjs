import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {walkState,walkStep,interiorRoute,insideTreads,placeAt} from '../src/sim/walk.js'

for(const model of ['b748','a380']){
  for(const up of [true,false])test(model+' counts each tread '+(up?'up':'down')+' including the landing',()=>{
    const a=createFlight('circuit',{model}),w=walkState(a,up?'landing':'upper')
    interiorRoute(w,up)
    const strikes=[]
    for(let i=0;i<2600&&w.auto;i++){
      walkStep(w,a,{},1/120)
      if(w.footTime===w.time&&w.footZone==='internal')strikes.push(w.time)
    }
    assert.equal(strikes.length,insideTreads)
    assert.ok(strikes.every((t,i)=>!i||t-strikes[i-1]>.35))
  })
}

test('turns and walls cannot drive footsteps, a shortcut does not replay the last stride',()=>{
  const a=createFlight('circuit'),w=walkState(a,'cabin')
  for(let i=0;i<120;i++)walkStep(w,a,{look:1},1/120)
  assert.equal(w.footTime,undefined)
  w.yaw=Math.PI/2
  for(let i=0;i<500;i++)walkStep(w,a,{ahead:1},1/120)
  const last=w.footTime
  assert.ok(last>0&&w.time-last>1)
  for(let i=0;i<120;i++)walkStep(w,a,{ahead:1},1/120)
  assert.equal(w.footTime,last)
  placeAt(a,w,'upper')
  assert.equal(w.footTime,undefined)
})
