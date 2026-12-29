import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step,stepSize,clock} from '../src/sim/flight.js'
import {jet} from '../src/sim/aero.js'
import {createWings,updateWings} from '../src/sim/wing-response.js'

function flare(a){
  step(a,{power:a.h<15.5?-1:0,pull:+(a.h<15.5&&!a.touch&&a.pitchTarget<.0785)})
}
for(const model of ['b748','a380']){
  test(model+' starts at steady deflection, unloads with lag and rebounds',()=>{
    const a=createFlight('final',{model}),measurements=[]
    assert.deepEqual(a.wings,createWings(a))
    for(let i=0;i<7200&&!a.ended;i++){
      flare(a)
      if(!a.touch)continue
      const n=Math.round((a.time-a.touch.time)/stepSize)
      if(n%24===22){
        const target=1.96*a.air.lift/(a.mass*jet.g)
        measurements.push(a.wings.tip[0]-target)
        assert.equal(a.wings.tip[0],a.wings.tip[1])
      }
      if(n>=264)break
    }
    assert.ok(measurements[1]>.2)
    assert.ok(measurements[4]<-.1)
    assert.ok(measurements[7]>.025)
    assert.ok(Math.abs(measurements.at(-1))<.04)
  })

  test(model+' left/right truck loads and aileron inputs mirror without drift',()=>{
    const a=createFlight('takeoff',{model})
    const run=n=>{for(let i=0;i<n;i++)updateWings(a,stepSize)}
    a.ground.loads=[.5,0,0,0,0]
    run(600)
    const left=a.wings.tip[0]-a.wings.tip[1]
    assert.ok(left>.28)
    a.ground.loads=[0,0,.5,0,0]
    run(600)
    assert.ok(Math.abs(a.wings.tip[1]-a.wings.tip[0]-left)<.001)
    a.ground.loads.fill(0)
    a.air.q=3000
    a.system.aileron=.7
    run(600)
    assert.ok(a.wings.tip[0]>a.wings.tip[1])
    a.system.aileron=0
    run(720)
    assert.ok(a.wings.tip.every(x=>Math.abs(x)<.001))
  })

  test(model+' rebound responds to impact speed and respects the skin envelope',()=>{
    const a=createFlight('cruise',{model})
    const rest=a.wings.tip[0]
    updateWings(a,stepSize,1)
    const gentle=a.wings.tip[0]
    a.wings=createWings(a)
    updateWings(a,stepSize,3)
    assert.ok(a.wings.tip[0]<gentle&&gentle<rest)
    for(let i=0;i<1200;i++){
      a.air.lift=(i%120<60?10:-10)*a.mass*jet.g
      updateWings(a,stepSize)
      assert.ok(a.wings.tip.every(x=>x>=-.42*1.96&&x<=1.65*1.96))
    }
  })
}

test('render cadence and accelerated simulation preserve the same wing state',()=>{
  function replay(fps,rate){
    const a=createFlight('final'),advance=clock()
    for(let i=0;i<48*fps/rate;i++)advance(1/fps,()=>flare(a),rate)
    return a.wings
  }
  assert.deepEqual(replay(30,1),replay(60,4))
})

for(const model of ['b748','a380'])test(model+' reversing crosswind swaps the first loaded truck and wing response',()=>{
  const runs=[-3,3].map(crosswind=>{
    const a=createFlight('final',{model,auto:true,crosswind})
    for(let i=0;i<9000&&!a.ended;i++){
      step(a)
      if(a.touch&&a.time-a.touch.time>.18)break
    }
    assert.ok(a.touch&&!a.ended)
    return a
  })
  const [right,left]=runs
  assert.ok(right.ground.loads[3]>0&&!right.ground.loads[1])
  assert.ok(left.ground.loads[1]>0&&!left.ground.loads[3])
  assert.ok(left.wings.tip[0]>left.wings.tip[1])
  assert.deepEqual(left.wings.tip,right.wings.tip.slice().reverse())
})
