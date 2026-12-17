import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {cars,scenes,makeLayout} from '../src/scenes/garage/layout.js'
import {driverCars} from '../src/controls/drivers.js'
import {mirrorShell,mirrorWidth} from '../src/physics/footprint.js'
import {createState,step,nearest} from '../src/physics/motor.js'
import {clearance} from '../src/physics/physics.js'

const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next){
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const {challenge,predict,practiceProp,fits,setObstacle,sampleObject}=await import('../src/training/risk.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
hook?.deregister()

const cfg={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,camera:true,mirror:[[0,0],[0,0],[0,0]]}
function exercise(car,index,mode){
  const layout=makeLayout(index,car)
  layout.includeMirrors=true
  const result=challenge(layout,car,mode)
  assert.ok(result)
  const {prop,wheel,gear}=result
  assert.ok(fits(layout,car,{pose:layout.start},prop))
  setObstacle(layout,prop)
  const s=createState(layout,car)
  s.gear=gear
  s.wheel=wheel
  return {layout,s,prop}
}

const metrics={cases:0,maxCenterErrorM:0,maxTravelErrorM:0,maxYawErrorRad:0}
for(const car of cars)for(const [index,scene] of scenes.entries())for(const mode of ['swing','tail']){
  test(car.name+' · '+scene.name+' · '+mode+' · predicted blind contact vs driven stop',()=>{
    const {layout,s,prop}=exercise(car,index,mode)
    assert.equal(s.gear,'R')
    assert.ok(s.gap>.01)
    assert.equal(prop.h,mode==='swing'?.8:.3)
    assert.equal(s.wheel,mode==='swing'?(layout.side??1)*car.lock:0)
    const {report:r,path}=predict(s,layout,car,cfg)
    assert.ok(r)
    assert.equal(r.obstacle,prop)
    if(!scene.outdoor)assert.equal(r.kind,0)
    else assert.ok(r.kind===0||r.kind===1)
    assert.equal(clearance(r.a,r.b),0)
    assert.ok(r.distance>(path.length-1)*.08&&r.distance<=path.length*.08)
    if(mode==='tail')assert.ok(Math.abs(r.distance-.095)<.00002)
    else if(layout.exit)assert.ok(r.distance>.01&&r.distance<.75)
    else if(scene.outdoor)assert.ok(r.distance>.5&&r.distance<2.3)
    else assert.ok(r.distance>1&&r.distance<1.6)
    for(const p of path)assert.ok(nearest(p,layout,car,null,s.wheel)>0)
    // Run the normal throttle and collision integrator without using the
    // forecast as a stop condition. Resolve distance at the rear axle.
    for(let frame=0;frame<300&&!s.hit;frame++)step(s,layout,car,{gas:true},1/60)
    assert.ok(s.hit&&s.hold&&s.v===0)
    const nearestPair={}
    const gap=nearest(s.pose,layout,car,nearestPair,s.wheel)
    assert.equal(nearestPair.obstacle,prop)
    assert.ok(gap>0&&gap<1e-6)
    const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
    const k=Math.tan(s.wheel/car.ratio*Math.PI/180)/car.wb
    const travel=k?Math.abs((s.pose.yaw-layout.start.yaw)/k):dist(s.pose,layout.start)
    const centerError=dist(r.pose,s.pose),travelError=Math.abs(travel-r.distance)
    const yawError=Math.abs(r.pose.yaw-s.pose.yaw)
    // Centre travel can exceed axle travel on a fixed-steering arc.
    assert.ok(travelError<.000021)
    assert.ok(centerError<.00003)
    assert.ok(yawError<.000006)
    metrics.cases++
    metrics.maxCenterErrorM=Math.max(metrics.maxCenterErrorM,centerError)
    metrics.maxTravelErrorM=Math.max(metrics.maxTravelErrorM,travelError)
    metrics.maxYawErrorRad=Math.max(metrics.maxYawErrorRad,yawError)
  })
}
after(()=>console.log('Risk stop comparison',JSON.stringify(metrics)))

test('entry posts and walls stop the appropriate mirror before the body touches, both directions',()=>{
  for(const car of driverCars)for(const i of [4,7,8,9,10,11,12,13]){
    const layout=makeLayout(i,car),side=layout.side
    const o=layout.walls[0]??layout.pillars.find(p=>p.x>0&&p.x<2&&p.z*side>0)
    const mirror=mirrorShell(car,side)
    // Leave the body half a mirror width inside the entrance and put the
    // outer half of the mirror directly in the concrete's path.
    layout.includeMirrors=true
    layout.start={x:o.x-o.w/2-car.w/2-mirrorWidth/2,z:side*.3,yaw:layout.target.yaw}
    const s=createState(layout,car)
    assert.equal(fits(layout,car,s,practiceProp(o.x,o.z,.8)),false)
    const {report}=predict(s,layout,car,cfg)
    assert.equal(report.obstacle,o)
    assert.equal(report.part,(side>0?'右':'左')+'后视镜')
    assert.equal(report.name,layout.kind==='wall'?'侧墙':'立柱')
    const expected=Math.abs(o.z)-o.l/2-.3-mirror.z-mirror.l/2
    assert.ok(Math.abs(report.distance-expected)<1e-8)
    for(let n=0;n<200&&!s.hit;n++)step(s,layout,car,{gas:true},1/30)
    assert.ok(s.hit&&s.hold&&s.v===0)
    assert.deepEqual(s.contact,{name:report.name,part:report.part})
    assert.ok(Math.abs(clearance({...s.pose,w:car.w,l:car.l},o)-mirrorWidth/2)<1e-8)
    assert.ok(Math.abs(s.pose.z-report.pose.z)<1e-6)
  }
})

test('interior walls occlude sight, the corresponding side mirror and rear feed without hiding the near face',()=>{
  for(const car of driverCars)for(const i of [10,11]){
    const layout=makeLayout(i,car),side=layout.side,wall=layout.walls[0]
    const open={...layout,walls:[],obstacles:layout.obstacles.filter(p=>p!==wall)}
    const gaze={...cfg,look:side*Math.PI/2}
    const seen=makeVision(open,car,layout.target,gaze)
    const blocked=makeVision(layout,car,layout.target,gaze)
    const near={x:wall.x-wall.w/2,z:layout.target.z-side*.4}
    assert.equal(sampleObject(blocked,near,wall),1)
    assert.equal(sampleObject(blocked,{...near,x:wall.x+wall.w/2},wall),0)
    assert.equal(seen.direct(1.8,near.z,car.eye),true)
    assert.equal(blocked.direct(1.8,near.z,car.eye),false)
    assert.equal(seen.mirror(1.7,side*8.3,.8),side>0?2:0)
    assert.equal(blocked.mirror(1.7,side*8.3,.8),-1)
    const pose={...layout.target,z:side*2.1}
    assert.equal(makeVision(open,car,pose,cfg).rear(1.7,side*8.6,.4),true)
    assert.equal(makeVision(layout,car,pose,cfg).rear(1.7,side*8.6,.4),false)
  }
})

test('turning the head left 62 degrees reveals the cone without changing the path or collision',()=>{
  const car=cars[0],{layout,s,prop}=exercise(car,0,'swing')
  const before=predict(s,layout,car,cfg)
  const turned=predict(s,layout,car,{...cfg,look:-62*Math.PI/180})
  assert.equal(before.report.kind,0)
  assert.equal(turned.report.kind,1)
  assert.equal(turned.report.obstacle,prop)
  assert.equal(turned.report.distance,before.report.distance)
  assert.deepEqual(turned.report.pose,before.report.pose)
  assert.deepEqual(turned.report.pt,before.report.pt)
  assert.deepEqual(turned.path,before.path)
})

test('reject overlap with driver, car, pillar, wall or outside garage; replace and clear prop once',()=>{
  const car=cars[0],layout=makeLayout(0,car)
  layout.includeMirrors=true
  const state=createState(layout,car),initial=layout.obstacles.slice()
  for(const p of [state.pose,layout.parked[0],layout.pillars[0],{x:22.9,z:0},{x:0,z:12}]){
    assert.equal(fits(layout,car,state,practiceProp(p.x,p.z,.8)),false)
  }
  const a=challenge(layout,car,'tail').prop,b=practiceProp(a.x,a.z,.3,a.yaw)
  const before=predict(state,layout,car,cfg)
  setObstacle(layout,a)
  setObstacle(layout,a)
  assert.equal(layout.obstacles.length,initial.length+1)
  assert.equal(predict(state,layout,car,cfg).report.obstacle,a)
  assert.equal(fits(layout,car,state,b),true)
  setObstacle(layout,b)
  assert.equal(layout.obstacles.length,initial.length+1)
  assert.equal(layout.obstacles.includes(a),false)
  assert.equal(predict(state,layout,car,cfg).report.obstacle,b)
  setObstacle(layout,null)
  setObstacle(layout,null)
  assert.deepEqual(layout.props,[])
  assert.deepEqual(layout.obstacles,initial)
  const after=predict(state,layout,car,cfg)
  assert.deepEqual(after.path,before.path)
  assert.deepEqual(after.report,before.report)
})

test('a free spot for a practice post is rejected if reversing hits concrete first',()=>{
  const car=driverCars[0],layout=makeLayout(7,car)
  const {prop}=challenge(layout,car,'tail')
  const {x,z}=layout.start
  const pillar={x:x-car.l/2-.30,z:z-.5,w:.52,l:.52,yaw:0}
  layout.pillars.push(pillar)
  layout.obstacles.push(pillar)
  const s=createState(layout,car)
  assert.equal(fits(layout,car,s,prop),true)
  assert.equal(predict(s,layout,car,cfg).report.obstacle,pillar)
  assert.equal(challenge(layout,car,'tail'),undefined)
})

test('P and N have no impending contact alert, D does not predict the rear obstacle',()=>{
  const car=cars[0],{layout,s,prop}=exercise(car,0,'tail')
  for(const gear of ['P','N'])assert.equal(predict({...s,gear},layout,car,cfg).report,null)
  assert.notEqual(predict({...s,gear:'D'},layout,car,cfg).report?.obstacle,prop)
})
