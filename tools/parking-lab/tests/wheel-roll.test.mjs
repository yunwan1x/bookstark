import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {createState,demoFrames,forecast,step} from '../src/physics/motor.js'

const open={start:{x:.41,z:-.3,yaw:1.17},obstacles:[]}
const zero=()=>[0,0,0,0]
const check=(actual,expected)=>{
  assert.equal(actual.length,4)
  for(let i=0;i<4;i++)assert.ok(Math.abs(actual[i]-expected[i])<1e-10,
    'wheel '+i+': '+actual[i]+' vs '+expected[i])
}

// Independent check from the world positions of each wheel centre. A chord
// converts to travelled arc length via the observed change of heading. This
// does not use the simulator's curvature function or its steering ratios.
function hubs(p,car){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return [-1,1,-1,1].map((side,i)=>{
    const x=side*(i<2?car.track:car.rearTrack)/2
    const z=car.l/2-car.rear-(i<2?car.wb:0)
    return [p.x+c*x-s*z,p.z+s*x+c*z]
  })
}
function rollFromArc(a,b,car,gear){
  const start=hubs(a.pose,car), end=hubs(b.pose,car)
  const h=(b.pose.yaw-a.pose.yaw)/2
  const scale=(gear==='D'?-1:1)*(h===0?1:h/Math.sin(h))/car.tireRadius
  return a.roll.map((v,i)=>v+scale*Math.hypot(end[i][0]-start[i][0],end[i][1]-start[i][1]))
}

for(const car of fleet)test(car.id+' · each tyre follows its own arc in drive, reverse and all lessons',()=>{
  for(const gear of ['D','R'])for(const wheel of [0,car.lock,-car.lock]){
    const s={...createState(open,car),wheel,gear}
    const snapshot={...s}
    Object.freeze(snapshot.roll)
    step(s,open,car,{gas:true},2.4)
    check(snapshot.roll,zero())
    check(s.roll,rollFromArc(snapshot,s,car,gear))
    assert.ok(s.roll.every(v=>gear==='D'?v<0:v>0))
    assert.ok(Math.abs(s.roll[0])>2*Math.PI)
    if(wheel!==0)assert.equal(Math.abs(s.roll[0])>Math.abs(s.roll[1]),wheel>0)
    // Replaying a frozen snapshot then taking over must leave the original intact.
    const resumed={...s,v:0,hold:true,gear:gear==='D'?'R':'D'}
    Object.freeze(s.roll)
    step(resumed,open,car,{gas:true},2.4)
    check(resumed.roll,zero())
    check(s.roll,rollFromArc(snapshot,s,car,gear))
  }
  for(const index of scenes.keys()){
    const layout=makeLayout(index,car)
    const frames=demoFrames(layout,car)
    check(frames[0].roll,zero())
    for(let i=1;i<frames.length;i++){
      const a=frames[i-1], b=frames[i]
      check(b.roll,rollFromArc(a,b,car,b.gear))
    }
    const fast=demoFrames(layout,car,{keyframesOnly:true})
    check(fast.at(-1).roll,frames.at(-1).roll)
  }
})

test('one long driving frame accumulates all substeps, with asymmetric steering calibration',()=>{
  const car={...fleet[0],steeringMap:{left:[[180,8],[432,4]],right:[[180,12],[432,5]]}}
  for(const gear of ['D','R'])for(const steering of [-1,1]){
    const s={...createState(open,car),gear}
    const chunks={...s}
    step(s,open,car,{gas:true,steering},1.2)
    for(let i=0;i<144;i++){
      const before={...chunks}
      step(chunks,open,car,{gas:true,steering},1/120)
      check(chunks.roll,rollFromArc(before,chunks,car,gear))
    }
    check(s.roll,chunks.roll)
  }
})

test('preview, demo and live rolling stop at contact, stationary steering leaves roll unchanged',()=>{
  const car=fleet[0]
  const layout=makeLayout(1,car)
  const wheel=432
  layout.obstacles=[{x:-1.635,z:-2.474,w:.25,l:.25,h:.3}]
  layout.route=[{wheel,ds:-3}]
  const initial={...createState(layout,car),wheel,roll:[.1,1.2,2.3,3.4]}
  Object.freeze(initial.roll)
  const s={...initial}
  const report={}
  forecast(s,layout,car,report)
  assert.equal(s.roll,initial.roll)
  check(report.roll,rollFromArc(initial,report,car,'R'))
  step(s,layout,car,{gas:true},3)
  assert.ok(s.hit&&s.gap>0)
  check(s.roll,rollFromArc(initial,s,car,'R'))
  assert.ok(s.roll.every((v,i)=>v<report.roll[i]))
  const stopped=s.roll.slice()
  for(const gear of ['D','R','P','N']){
    s.gear=gear
    step(s,layout,car,{brake:true,center:true},1.5)
    check(s.roll,stopped)
  }
  for(const keyframesOnly of [true,false]){
    const frames=demoFrames(layout,car,{keyframesOnly})
    const last=frames.at(-1)
    assert.ok(last.hit)
    check(last.roll,rollFromArc(frames[0],last,car,'R'))
    check(last.roll,report.roll.map((v,i)=>v-initial.roll[i]))
  }
})

test('a legacy point without roll starts from zero on movement',()=>{
  const car=fleet[1],s=createState(open,car)
  delete s.roll
  step(s,open,car,{gas:true},.3)
  check(s.roll,Array(4).fill(.5*1.35*.3**2/car.tireRadius))
})
