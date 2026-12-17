import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {assess,clearance,curvature} from '../src/physics/physics.js'
import {createState,demoFrames,mirrors,step} from '../src/physics/motor.js'
import {routeWarnings} from '../src/physics/dimensions.js'
import {milestones} from '../src/training/lesson.js'
import {newAttempt,observeTrial,evaluateTrial,randomStart,resultText,hintFor} from '../src/training/training.js'

const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const pairs=[
  ['double',4,7,2.38,2.38],
  ['single',8,9,2.50,2.50],
  ['wall',10,11,2.50,2.50],
  ['protruding',12,13,2.75,2.57]
]
const make=(i,car,modsOnly=false)=>({...makeLayout(i,car,modsOnly),includeMirrors:true})
const atTarget=(frame,target,car)=>{
  const error=assess(frame.pose,car,target)
  assert.ok(error.inside&&!frame.hit&&frame.gap>0&&frame.gear==='P')
  close(error.lateral,0)
  close(error.longitudinal,0)
  close(error.angle,0)
}

for(const [kind,right,left,width,opening] of pairs){
  test(kind+' · 两侧库位的柱墙、库线、相邻车位与障碍实体一致',()=>{
    for(const i of [right,left])for(const mods of [false,true]){
      const l=make(i,driverCars[0],mods)
      const {side,target:t,walls,pillars,obstacles,parked}=l
      assert.equal(side,i===right?1:-1)
      assert.equal(l.kind,kind)
      assert.equal(t.id,side===1?'026':'008')
      assert.equal(t.w,width)
      assert.equal(t.l,5.5)
      close(t.z,side*6.15)
      close(t.yaw,i===right?0:Math.PI)
      const posts=pillars.filter(p=>p.z*side>0&&Math.abs(p.x)<2)
      assert.equal(posts.length,kind==='double'?2:kind==='wall'?0:1)
      assert.equal(walls.length,Number(kind==='wall'))
      for(const post of posts){
        close(post.w,.52)
        close(post.l,.52)
        close(post.z,side*3.63)
      }
      if(kind==='wall'){
        const [w]=walls
        close(w.h,3.6)
        close(w.z*side-w.l/2,t.z*side-t.l/2)
        close(w.z*side+w.l/2,9.1)
        assert.ok(!l.bays.some(b=>b.z===t.z&&b.x>0&&b.x<3))
      }
      const gate=[...posts,...walls]
      const outer=gate.find(p=>p.x<0)
      const inner=gate.find(p=>p.x>0)
      const edge=inner.x-inner.w/2
      close(edge-(outer?outer.x+outer.w/2:-width/2),opening)
      close(width/2-edge,kind==='protruding'?.18:0)
      close(width/2-edge,t.intrusion??0)
      for(const obstacle of gate){
        assert.ok(obstacles.includes(obstacle))
        for(const p of parked)for(const box of [p,...mirrors(p)])
          assert.ok(clearance(box,obstacle)>.10)
      }
    }
  })
}

// Exercise the actual pedals at 60 Hz. Creep up to each stopping point,
// initiating braking on the nearest display frame. No pose assignments.
function drive(layout,car){
  const trial=newAttempt('独立练习')
  const s=createState(layout,car)
  let t=0
  function tick(input,dt=1/60){
    const p=s.pose
    step(s,layout,car,input,dt)
    observeTrial(trial,s,t+=dt,s.pose!==p)
    assert.ok(!s.hit&&s.gap>0)
  }
  for(const {ds,wheel} of layout.route){
    assert.ok(ds<0&&s.gear==='R'&&s.hold)
    tick({target:wheel},2)
    assert.equal(s.wheel,wheel)
    let remaining=-ds
    while(remaining>s.v**2/(2*3.4)+Math.abs(s.v)/120){
      const previous=s.v
      tick({gas:s.hold,creep:true})
      remaining+=(previous+s.v)/120
      assert.ok(t<45)
    }
    tick({brake:true},.5)
    assert.ok(!s.v&&s.hold)
  }
  s.gear='P'
  const result=evaluateTrial(trial,s,car,layout.target)
  assert.ok(result.parked&&result.independent&&!trial.first)
  if(layout.target.intrusion)assert.match(resultText(trial,s,car,layout.target),/不含突出柱/)
}

for(const car of driverCars)for(const [kind,right,left] of pairs){
  test(car.id+' · '+kind+' · 双向示范、镜壳、教学提示及 60 Hz 独立驾驶',()=>{
    for(const i of [right,left]){
      const l=make(i,car)
      const turns=i===right?'右':'左'
      assert.equal(l.route[0].wheel,l.side*car.lock)
      assert.equal(l.route[1].wheel,0)
      assert.ok(hintFor(i,l,car).includes('向'+turns+'打满'))
      const frames=demoFrames(l,car)
      const lessons=milestones(i,frames)
      assert.deepEqual(lessons.map(s=>s[1]),['起打','观察','回正','停稳'])
      assert.ok(lessons[0][2].includes('向'+turns+'打满'))
      assert.ok(lessons[2][2].includes(kind==='wall'?'墙':'柱'))
      if(kind==='protruding')assert.match(lessons[2][2],/18 cm/)
      const stop=frames[lessons[2][0]]
      assert.equal(stop.v,0)
      close(stop.pose.yaw,l.target.yaw)
      assert.ok(frames.every(f=>!f.hit&&f.gap>.07))
      atTarget(frames.at(-1),l.target,car)
      drive(l,car)
    }
  })
  test(car.id+' · '+kind+' · 双向随机起点与 MOD 筛选均可解',()=>{
    let seed=6463
    const rng=()=>((seed=seed*16807%2147483647)/2147483647)
    for(const i of [right,left])for(const mods of [false,true]){
      const l=make(i,car,mods)
      for(let n=0;n<3;n++){
        const v=randomStart(l,car,i,rng)
        assert.ok(v&&v.start.yaw!==l.start.yaw)
        const frames=demoFrames(v,car,{keyframesOnly:true})
        atTarget(frames.at(-1),l.target,car)
      }
    }
  })
}

test('非对称转向标定单独计算左右起点，过大单侧半径只停用受影响的一侧',()=>{
  const c=driverCars[0]
  const mapped=L=>({...c,steeringMap:{left:[[180,12],[c.lock,L]],right:[[180,11],[c.lock,4.10]]}})
  const car=mapped(3.95)
  const warnings=routeWarnings(mapped(8))
  for(const [,right,left] of pairs)for(const i of [right,left]){
    const l=make(i,car)
    const r=i===left?3.95:4.10
    close(l.start.x,r+car.l/2-car.rear)
    close(l.route[0].ds,-r*Math.PI/2)
    close(curvature(car,l.route[0].wheel),scenes[i].side/r)
    atTarget(demoFrames(l,car,{keyframesOnly:true}).at(-1),l.target,car)
    assert.equal(Boolean(warnings[i]),i===left)
  }
})
