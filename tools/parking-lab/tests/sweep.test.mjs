import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {advance,clearance} from '../src/physics/physics.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {routeWarnings} from '../src/physics/dimensions.js'
import {createState,demoFrames,forecast,mirrors,nearest,step,sweep} from '../src/physics/motor.js'

const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next){
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const {predict,practiceProp,fits,setObstacle}=await import('../src/training/risk.js')
hook?.deregister()
const cfg={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,camera:true,mirror:[[0,0],[0,0],[0,0]]}
const car=fleet[0], R=Math.sqrt(5.7**2-3**2)-1.693/2
const metrics={runs:0,forecasts:0,maxForecastError:0,maxStopError:0}
const rates=[30,60,90,120,144,240,'jitter']
const close=(a,b,e=1e-8)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)

// Independent reference intersections from parking-lab-review/sweep-check.mjs.
// Enter and exit are rear axle distances, not body-centre displacements.
for(const [id,x,z,enter,exit,miss] of [
  ['A',-1.635,-2.474,.5880274736835125,.609465983916311,.020],
  ['B',-2.480,.234,2.393015212034833,2.40070652759119,.001]
])for(const side of [1,-1]){
  const prop=practiceProp(side*x,z,.3), wheel=side*432, part=side>0?'左前角':'右前角'
  for(const gear of ['R','D'])test(id+' · '+gear+' · '+part+' · six frame rates and jitter',()=>{
    const layout=makeLayout(1,car)
    layout.includeMirrors=true
    const reverse=gear==='R'
    const expected=reverse?enter:2.5-exit
    if(!reverse)layout.start=advance(layout.start,car,wheel,-2.5)
    assert.ok(fits(layout,car,{pose:layout.start,wheel},prop))
    setObstacle(layout,prop)
    for(const hz of rates){
      const s={...createState(layout,car),wheel,gear}
      const travelled=()=>R*Math.abs(s.pose.yaw-layout.start.yaw)
      for(let frame=0;frame<650&&!s.hit;frame++){
        const r={}
        forecast(s,layout,car,r)
        assert.equal(r.obstacle,prop)
        assert.equal(r.part,part)
        assert.equal(clearance(r.a,r.b),0)
        if(!frame&&reverse)assert.equal(predict(s,layout,car,cfg).report.kind,0)
        const error=Math.abs(travelled()+r.distance-expected)
        assert.ok(error<1e-7)
        metrics.forecasts++
        metrics.maxForecastError=Math.max(metrics.maxForecastError,error)
        const rate=hz==='jitter'?[38,157,27,143,60,222,49][frame%7]:hz
        step(s,layout,car,{gas:true},1/rate)
      }
      assert.ok(s.hit&&s.hold&&s.v===0&&s.gap>0&&s.gap<1e-6)
      assert.deepEqual(s.contact,{name:'矮桩',part})
      const pair={}
      nearest(s.pose,layout,car,pair,s.wheel)
      assert.equal(pair.obstacle,prop)
      close(travelled(),expected,1e-6)
      metrics.runs++
      metrics.maxStopError=Math.max(metrics.maxStopError,Math.abs(travelled()-expected))
      s.gear=reverse?'D':'R'
      step(s,layout,car,{gas:true},.15)
      assert.ok(!s.hit&&!s.contact&&s.gap>.0001)
    }
  })

  test(id+' · '+part+' · outward offset clears, demo rejects original post',()=>{
    const layout=makeLayout(1,car)
    layout.obstacles=[{...prop,x:side*(x-miss)}]
    assert.equal(sweep(layout.start,layout,car,wheel,-8),null)
    layout.obstacles=[prop]
    layout.route=[{wheel,ds:-3}]
    const last=demoFrames(layout,car).at(-1)
    assert.equal(last.contact.part,part)
    assert.ok(last.hit&&last.gap===0)
    close(R*Math.abs(last.pose.yaw),enter)
    const fast=demoFrames(layout,car,{keyframesOnly:true}).at(-1)
    assert.deepEqual(fast.contact,last.contact)
    close(fast.t,last.t)
    close(R*Math.abs(fast.pose.yaw),enter)
  })
}

for(const side of [-1,1])test('SU7 · steering and driving into a low post on side '+side,()=>{
  const layout=makeLayout(1,car)
  layout.includeMirrors=true
  const prop=practiceProp(1.15*side,-2.32,.3)
  const state=createState(layout,car), wheel=side*432
  const part=side===1?'右前轮':'左前轮'
  assert.equal(fits(layout,car,state,prop),true)
  assert.equal(fits(layout,car,{...state,wheel},prop),false)
  setObstacle(layout,prop)
  close(nearest(state.pose,layout,car),.0435)
  assert.equal(nearest(state.pose,layout,car,null,wheel),0)
  assert.equal(predict({...state,wheel},layout,car,cfg).report.part,part)
  for(const gear of ['P','N','R','D']){
    state.gear=gear
    step(state,layout,car,{target:wheel},2)
    assert.ok(state.hit&&state.gap>0&&state.gap<1e-6)
    assert.ok(Math.abs(state.wheel)<car.lock)
    assert.deepEqual(state.contact,{part,name:'矮桩'})
    assert.deepEqual(state.pose,layout.start)
    step(state,layout,car,{center:true},2)
    assert.ok(!state.hit&&!state.contact&&state.wheel===0)
    close(state.gap,.0435)
  }
  layout.route=[{wheel,ds:-1}]
  const fast=demoFrames(layout,car,{keyframesOnly:true}).at(-1)
  const full=demoFrames(layout,car).at(-1)
  assert.equal(fast.contact.part,part)
  close(fast.t,full.t)
  close(fast.wheel,full.wheel)
  // A very shallow object clears the smaller chord near the ground.
  setObstacle(layout,{...prop,h:.001})
  assert.ok(nearest(state.pose,layout,car,null,wheel)>.01)
  const ahead=practiceProp(1.2*side,-2.7,.3)
  setObstacle(layout,ahead)
  state.wheel=wheel
  const report=predict(state,layout,car,cfg).report
  assert.equal(report.part,part)
  assert.equal(report.obstacle,ahead)
  assert.ok(report.distance>.05)
  step(state,layout,car,{gas:true},1)
  assert.equal(state.contact.part,part)
  close(R*Math.abs(state.pose.yaw),report.distance,1e-6)
})

test('B17 mirror enters the pillar at the reviewed pose',()=>{
  const car=fleet.find(c=>c.id==='b17'), layout=makeLayout(4,car)
  layout.includeMirrors=true
  const pose={x:.24,z:4.57,yaw:0}
  const pair={}
  assert.equal(nearest(pose,layout,car,pair),0)
  assert.equal(pair.a.part,'右后视镜')
  assert.ok(layout.pillars.includes(pair.obstacle))
  const hit=sweep(pose,layout,car,0,1)
  assert.equal(hit.distance,0)
  assert.equal(hit.part,'右后视镜')
  assert.equal(hit.name,'立柱')
})

for(const car of fleet)test(car.id+' · both mirrors, both travel directions and height boundary',()=>{
  const start={x:0,z:0,yaw:0}
  for(const box of mirrors(start,car))for(const dir of [-1,1]){
    const prop={x:box.x,z:box.z-dir*.4,w:.01,l:.02,h:box.y-box.h/2-.0001}
    const layout={start,includeMirrors:true,obstacles:[prop]}
    assert.equal(sweep(start,layout,car,0,dir),null)
    prop.h+=.0002
    const hit=sweep(start,layout,car,0,dir)
    assert.equal(hit.part,box.part)
    close(hit.distance,.39-box.l/2)
    const state={...createState(layout,car),gear:dir<0?'R':'D'}
    step(state,layout,car,{gas:true},1)
    assert.equal(state.contact.part,box.part)
    close(Math.abs(state.pose.z),hit.distance,1e-6)
  }
})

test('straight and near-straight motion preserve a tiny positive parallel clearance',()=>{
  const start={x:0,z:0,yaw:0}
  const layout={start,obstacles:[{x:car.w/2+.01+1e-6,z:-2,w:.02,l:20}]}
  for(const wheel of [0,1e-8,-1e-8]){
    assert.equal(sweep(start,layout,car,wheel,8),null)
    assert.equal(sweep(start,layout,car,wheel,-8),null)
  }
})

test('route warning cache tracks dimensions, calibration and neighbour selection',()=>{
  for (const model of fleet)for(const modsOnly of [true,false]){
    const warnings=routeWarnings(model,modsOnly)
    assert.deepEqual(warnings,scenes.map(()=>''))
    warnings[0]='edited'
    assert.equal(routeWarnings(model,modsOnly)[0],'')
  }
  const custom={...car,wb:1.8}
  assert.ok(routeWarnings(custom).every(Boolean))
  custom.wb=car.wb
  assert.ok(!routeWarnings(custom).some(Boolean))
  custom.steeringMap={left:[[432,90]],right:[[432,90]]}
  assert.ok(routeWarnings(custom)[0])
  assert.equal(routeWarnings(custom)[1],'')
  custom.steeringMap.left[0][1]=R
  custom.steeringMap.right[0][1]=R
  assert.ok(!routeWarnings(custom).some(Boolean))
})

after(()=>console.log('Continuous first contact',JSON.stringify(metrics)))
