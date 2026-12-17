import {test} from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {advance,assess,clearance,curvature} from '../src/physics/physics.js'
import {createState,demoFrames,forecast,nearest,step,sweep} from '../src/physics/motor.js'
import {mirrors} from '../src/physics/footprint.js'
import {routeWarnings} from '../src/physics/dimensions.js'
import {milestones} from '../src/training/lesson.js'
import {newAttempt,observeTrial,evaluateTrial,randomStart,resultText,hintFor} from '../src/training/training.js'

const make=(i,c,mods=false)=>({...makeLayout(i,c,mods),includeMirrors:true})
const rad=Math.PI/180
const close=(x,y,tol=1e-8)=>assert.ok(Math.abs(x-y)<tol,x+' differs from '+y)
const samePose=(a,b)=>{for(const key of ['x','z','yaw'])close(a[key],b[key])}
const hull=(pose,c)=>({...pose,w:c.w,l:c.l})

// Execute through the live input integrator, with acceleration, cruise if
// needed, and a hard stop at every steering change. No pose assignments.
function drive(layout,car){
  const state=createState(layout,car)
  const trial=newAttempt('独立练习')
  let time=0
  function input(action,dt){
    const start=state.pose
    step(state,layout,car,action,dt)
    observeTrial(trial,state,time+=dt,start!==state.pose)
    assert.ok(!state.hit&&state.gap>0)
  }
  for(const {ds,wheel} of layout.route){
    assert.equal(state.v,0)
    state.gear=ds>0?'D':'R'
    input({target:wheel},Math.abs(state.wheel-wheel)/360+.02)
    close(state.wheel,wheel)
    const a=1.35,b=3.4,d=Math.abs(ds)
    const peak=Math.min(7/3.6,Math.sqrt(2*d/(1/a+1/b)))
    const cruise=Math.max(0,d-peak*peak*(1/a+1/b)/2)
    input({gas:true},peak/a+cruise/peak)
    input({brake:true},peak/b+.02)
    assert.ok(state.hold&&state.v===0)
  }
  input({center:true},car.lock/360+.02)
  state.gear='P'
  assert.equal(state.wheel,0)
  samePose(state.pose,layout.target)
  return {trial,state}
}

for(const car of driverCars){
  test(car.id+' · 右侧前后夹车、对排车和立柱共用实体，进出路线互逆',()=>{
    for(const modsOnly of [false,true]){
      const a=make(5,car,modsOnly),b=make(6,car,modsOnly)
      assert.ok(a.narrowLane&&!a.exit&&b.narrowLane&&b.exit&&b.target.exit)
      assert.equal(a.slot,a.target)
      assert.deepEqual(a.obstacles,b.obstacles)
      samePose(b.start,a.target)
      samePose(a.start,b.target)
      assert.deepEqual(a.route,[...b.route].reverse().map(({wheel,ds})=>({wheel,ds:-ds})))
      assert.equal(a.slot.l,5.65)
      assert.equal(a.slot.w,2.6)
      close(a.aisle.right-a.aisle.left,3.8)
      close(a.aisle.right,b.target.z+b.target.w/2)
      assert.ok(b.target.z-b.target.w/2>=b.aisle.left)
      for(const sign of [-1,1]){
        const p=a.parked.find(o=>o.x===sign*a.slot.l&&o.z===a.slot.z)
        assert.ok(p&&a.obstacles.includes(p))
        assert.equal(p.yaw,a.start.yaw)
        assert.equal(p.yaw,b.start.yaw)
        assert.ok(clearance(hull(b.start,car),p)>0)
        assert.ok(a.pillars.some(o=>Math.sign(o.x)===sign&&o.z<a.aisle.left&&a.obstacles.includes(o)))
      }
      assert.ok(a.parked.some(o=>o.z<a.aisle.left&&o.x===a.slot.x&&o.yaw===Math.PI))
      assert.deepEqual(routeWarnings(car,modsOnly).slice(5,7),['',''])
    }
  })
  for(const i of [5,6]){
    const tag=car.id+' · '+(i===5?'停车':'出库')
    test(tag+' · 车轮、镜壳、整段扫掠、五个教学停点及角度显示',()=>{
      const l=make(i,car)
      const expected=i===6?'DRDD':'RRDR'
      const frames=demoFrames(l,car),stops=milestones(i,frames)
      assert.equal(stops.length,5)
      assert.equal(frames[0].gear,expected[0])
      let min=Infinity,ownMirror=Infinity,otherMirror=Infinity
      const shells=l.parked.flatMap(p=>mirrors(p))
      for(const f of frames){
        assert.ok(!f.hit)
        min=Math.min(min,f.gap)
        const body=hull(f.pose,car)
        for(const m of mirrors(f.pose,car))for(const o of l.obstacles)
          ownMirror=Math.min(ownMirror,clearance(m,o))
        for(const m of shells)otherMirror=Math.min(otherMirror,clearance(m,body))
      }
      assert.ok(min>.14&&ownMirror>.14&&otherMirror>.14)
      let end=l.start
      const text=hintFor(i,l,car)
      const guideAngles=[...text.matchAll(/([\d.]+)°/g)].map(m=>Number(m[1]))
      assert.equal(guideAngles.length,3)
      let rounded=l.start
      for(let j=0;j<4;j++){
        const {ds,wheel}=l.route[j]
        const [k,,tip]=stops[j]
        const next=stops[j+1][0],frame=frames[k]
        assert.ok(k<next&&frame.v===0)
        samePose(end,frame.pose)
        assert.equal(frames.slice(k,next).find(f=>f.v!==0).gear,expected[j])
        if(j)assert.ok(tip.includes(guideAngles[j-1].toFixed(1)+'°'))
        assert.equal(sweep(end,l,car,wheel,ds),null)
        const report={}
        forecast({...frame,gear:expected[j],wheel},l,car,report)
        assert.ok(!report.obstacle||report.distance>Math.abs(ds))
        end=advance(end,car,wheel,ds)
        const yaw=l.start.yaw-(guideAngles[j]||0)*rad
        const distance=(yaw-rounded.yaw)/curvature(car,wheel)
        assert.equal(sweep(rounded,l,car,wheel,distance),null)
        rounded=advance(rounded,car,wheel,distance)
      }
      samePose(end,l.target)
      assert.ok(assess(rounded,car,l.target).inside)
      assert.equal(frames.at(-1).gear,'P')
      assert.equal(stops.at(-1)[0],frames.length-1)
      assert.ok(!demoFrames(l,car,{keyframesOnly:true}).some(f=>f.hit))
      console.log(JSON.stringify({car:car.id,index:i,frames:frames.length,seconds:frames.at(-1).t,
        minFrameGapM:min,ownMirrorToBodyM:ownMirror,bodyToOtherMirrorM:otherMirror,
        roundedGuideErrorM:Math.hypot(rounded.x-l.target.x,rounded.z-l.target.z)}))
    })
    test(tag+' · 实际油门、刹车、换挡、独立考核、越界与首次碰撞',()=>{
      const layout=make(i,car)
      const {trial,state}=drive(layout,car)
      const result=(s=state)=>evaluateTrial(trial,s,car,layout.target)
      assert.ok(result().parked&&result().independent)
      assert.ok(Object.values(result().edges).every(d=>d>0))
      assert.match(resultText(trial,state,car,layout.target),i===6?/独立完成 · 已出库.*\n.*\n车身距达标区边界/:/独立完成 · 已入位/)
      for(const bad of [{gear:'D'},{v:.01},{hit:true},{gap:0},{pose:layout.start},
        {pose:{...state.pose,yaw:state.pose.yaw+6*rad}},
        {pose:{...state.pose,z:state.pose.z+(layout.target.w-car.w)/2+.001}}])
        assert.ok(!result({...state,...bad}).independent)
      trial.assisted=true
      assert.ok(!result().independent)
      trial.assisted=false
      observeTrial(trial,{...state,hit:true,contact:{name:'邻车',part:'左后视镜'}},1.25,true)
      assert.ok(result().parked&&!result().independent)
      assert.match(resultText(trial,state,car,layout.target),/左后视镜碰到邻车/)
    })
    test(tag+' · 独立练习随机起点可解，出库从原车位内起步',()=>{
      let seed=741
      const rng=()=>((seed=seed*16807%2147483647)/2147483647)
      for(const modsOnly of [false,true]){
        const l=make(i,car,modsOnly)
        for(let n=0;n<8;n++){
          const variant=randomStart(l,car,i,rng)
          assert.ok(variant)
          assert.ok(variant.start.yaw!==l.start.yaw)
          if(l.exit)assert.ok(assess(variant.start,car,l.slot).inside)
          assert.ok(nearest(variant.start,l,car)>.024)
          assert.equal(createState(variant,car).gear,l.exit?'D':'R')
          const end=demoFrames(variant,car,{keyframesOnly:true}).at(-1)
          assert.ok(end.gear==='P'&&!end.hit&&end.gap>0)
          samePose(end.pose,l.target)
        }
      }
    })
  }
}

test('非对称左右限位半径保持互逆，过大半径停用示范',()=>{
  const c=driverCars[0]
  const mapped=(L,R)=>({...c,steeringMap:{left:[[180,12],[c.lock,L]],right:[[180,11],[c.lock,R]]}})
  const car=mapped(3.95,4.10)
  for(const i of [5,6]){
    const layout=make(i,car)
    const frames=demoFrames(layout,car,{keyframesOnly:true})
    assert.ok(frames.every(f=>f.gap>0&&!f.hit))
    samePose(frames.at(-1).pose,layout.target)
    assert.match(routeWarnings(mapped(8,8))[i],/碰到/)
  }
})
