import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,stepSize} from '../src/sim/flight.js'
import {canLeave,worldPoint,walkState,walkStep,walkAction,interact,placeAt,
  aisle,doorZ,floorHeight,footX,headX,hallEntrance,clearance,steps} from '../src/sim/walk.js'
import {stepContact,stepPose} from '../src/sim/gait.js'

const advance=(a,w,duration,keys={},barriers=[])=>{
  for(let i=0;i<Math.round(duration/stepSize);i++)walkStep(w,a,keys,stepSize,barriers)
}
const close=(a,b,epsilon=.012)=>assert.ok(Math.abs(a-b)<epsilon,a+' ≠ '+b)

test('only a parked aircraft is available to leave',()=>{
  const a=createFlight()
  assert.ok(canLeave(a))
  assert.ok(canLeave({...a,ended:'着陆完成'}))
  for(const attrs of [{vs:1},{vx:.9},{throttle:.1},{gear:.6},{grounded:false},{ended:'滑出跑道侧边'}])
    assert.equal(canLeave({...a,...attrs}),false)
  assert.ok(!canLeave(createFlight('cruise')))
})
test('walk down the stairs and climb back up without advancing flight state',()=>{
  const a=createFlight(),before=structuredClone(a),w=walkState(a,'door')
  w.auto={target:footX-.92,up:false}
  advance(a,w,8)
  assert.equal(w.zone,'stairs')
  assert.ok(w.height>0&&w.height<floorHeight)
  advance(a,w,12)
  assert.equal(w.zone,'apron')
  assert.equal(w.height,0)
  assert.equal(walkAction(w),'沿客梯登机')
  interact(w,a)
  advance(a,w,19)
  assert.equal(w.zone,'cabin')
  close(w.x,-aisle)
  close(w.height,floorHeight)
  assert.equal(interact(w,a),true)
  assert.deepEqual(a,before)
})
test('both aisles and the exit cross-aisle are passable, seat backs block movement',()=>{
  const a=createFlight(),w=walkState(a,'cabin')
  advance(a,w,3.8,{ahead:1})
  assert.ok(w.z> -23)
  advance(a,w,1,{across:1})
  close(w.x,-aisle,.16)
  Object.assign(w,{z:-13.94,x:-aisle})
  advance(a,w,2*aisle/1.33,{across:-1})
  close(w.x,aisle)
  advance(a,w,42,{ahead:1})
  close(w.z,23.96) // end of aisle by the aft galley, behind row 49
  assert.equal(walkAction(w),'回到前舱')
  interact(w,a)
  assert.equal(walkAction(w),'进入驾驶舱')
})
test('manual climb beside rail clears door and manual input takes control',()=>{
  const a=createFlight(),w=walkState(a,'stairs')
  interact(w,a)
  advance(a,w,6)
  advance(a,w,1,{across:1})
  close(w.z,doorZ+clearance)
  assert.equal(w.auto,null)
  advance(a,w,10,{ahead:1})
  assert.equal(w.zone,'cabin')
  assert.ok(w.x> -2.8)
})
test('apron obstacles stop walking, running diagonally preserves speed',()=>{
  const a=createFlight(),w=walkState(a)
  const start=w.travel
  advance(a,w,1,{ahead:1,across:1,run:true})
  close(w.travel-start,4.28)
  placeAt(a,w,'apron')
  w.yaw=0
  advance(a,w,2,{ahead:1},[[w.x,-a.s+w.z-2,.5,.2]])
  close(w.z,-41.49,.02)
  Object.assign(w,{x:-2,z:-27,yaw:Math.PI/2})
  advance(a,w,2,{ahead:1})
  assert.ok(w.x< -1.18)
})
test('both terminals use the aircraft heading and position, including after landing',()=>{
  for(const id of ['takeoff','final']){
    const a={...createFlight(id),x:7,s:1466,yaw:.73}
    const w=walkState(a,'hall'),gate=hallEntrance(a)
    const p=worldPoint(a,w.x,w.z)
    close(p.z,gate.z)
    close(p.x,gate.side*334)
    advance(a,w,3,{ahead:-1})
    assert.equal(w.zone,'apron')
    advance(a,w,3,{ahead:1})
    assert.equal(w.zone,'hall')
    advance(a,w,17,{ahead:1})
    close(worldPoint(a,w.x,w.z).x*gate.side,352.12,.02)
  }
})
test('the stairs use alternating locked foot contacts and finite knee angles',()=>{
  const run=(headX-footX)/steps,rise=floorHeight/steps
  for(let i=0;i<steps;i++){
    const center=footX+(i+.5)*run
    for(const t of [-.38,0,.37]){
      const x=center+t*run,foot=stepContact(x,i%2)
      close(foot.offset+x,center,.0001)
      close(foot.height,(i+1)*rise,.0001)
      for(const up of [true,false]){
        const pose=stepPose(x,(x-footX)*rise/run,up,i%2)
        assert.ok(Object.values(pose).every(Number.isFinite)&&pose.bend>=0)
      }
    }
  }
})

test('resume disembarkation from the centre of first class via a side aisle',()=>{
  for(const scene of ['circuit','circuitJP']){
    const a=createFlight(scene)
    a.journey.phase='off'
    a.landing={time:430}
    const w=walkState(a,'first')
    advance(a,w,3,{ahead:1})
    advance(a,w,1,{across:1})
    assert.ok(Math.abs(w.x)<.2&&w.z< -31)
    assert.equal(walkAction(w),'继续下机')
    interact(w,a)
    advance(a,w,36)
    assert.equal(w.zone,'apron')
    assert.equal(a.journey.phase,'done')
    assert.equal(w.auto,null)
  }
})

test('guidance can leave either edge of the narrow stair foot in both directions',()=>{
  for(const across of [-1,1])for(const leaving of [false,true]){
    const a=createFlight(across<0?'circuit':'circuitJP')
    if(leaving){a.journey.phase='off';a.landing={time:180}}
    const w=walkState(a,'landing')
    advance(a,w,32*stepSize,{across})
    advance(a,w,55*stepSize,{ahead:1})
    assert.ok(Math.abs(w.x)>.35&&w.z< -7)
    assert.equal(walkAction(w),leaving?'继续下机':'沿内梯上楼')
    interact(w,a)
    advance(a,w,55)
    assert.equal(w.auto,null)
    assert.equal(w.zone,leaving?'apron':'upper')
    if(leaving)assert.equal(a.journey.phase,'done')
    else assert.equal(walkAction(w),'进入驾驶舱')
  }
})

test('the two terminal door posts stop a walker while the open passage remains usable',()=>{
  for(const id of ['circuit','circuitJP'])for(const across of [-1,1]){
    const a=createFlight(id),w=walkState(a,'hall'),gate=hallEntrance(a)
    const barriers=[[gate.side*487,gate.z+33,156,115]]
    advance(a,w,110*stepSize,{across},barriers)
    advance(a,w,3,{ahead:-1},barriers)
    assert.equal(w.zone,'hall')
    assert.ok(worldPoint(a,w.x,w.z).x*gate.side>331.4)
    advance(a,w,.25,{across:-across},barriers)
    advance(a,w,1,{ahead:-1},barriers)
    assert.equal(w.zone,'apron')
    advance(a,w,1,{ahead:1},barriers)
    assert.equal(w.zone,'hall')
  }
})
