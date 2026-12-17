import test from 'node:test'
import assert from 'node:assert/strict'
import {metric,landmarks,clearance,entranceSpan} from '../src/training/measure-math.js'
import {driverCars} from '../src/controls/drivers.js'
import {makeLayout,scenes} from '../src/scenes/garage/layout.js'
import {createState} from '../src/physics/motor.js'
import {clearance as planGap,angles} from '../src/physics/physics.js'
import {mirrorShell,mirrorWidth,tireRadius,tireWidth} from '../src/physics/footprint.js'

const car=driverCars[0]
const origin={x:0,z:0,yaw:0}
const state={pose:origin,wheel:0}
const near=(a,b,eps=1e-9)=>assert.ok(Math.abs(a-b)<eps,a+' ≠ '+b)

test('metric lengths are 3D world distances, polyline runs sum and rise is signed',()=>{
  const a={x:-1,y:.5,z:1},b={x:2,y:12.5,z:5},c={x:2,y:0,z:5}
  for(const points of [[],[a],[a,a]])assert.deepEqual(metric(points),{distance:0,horizontal:0,rise:0})
  assert.deepEqual(metric([a,b]),{distance:13,horizontal:5,rise:12})
  assert.deepEqual(metric([a,b,c]),{distance:25.5,horizontal:5,rise:-.5})
  assert.deepEqual(metric([c,b,a]),{distance:25.5,horizontal:5,rise:.5})
})

test('model landmarks recover tyre tracks, wheelbase, eye and body geometry at arbitrary yaw',()=>{
  for(const v of driverCars)for(const yaw of [0,.871,-2.144,Math.PI]){
    const pose={x:6.642,z:-3.456,yaw}
    const list=landmarks({},v,{pose},{height:7,seat:-9,side:6})
    const pick=label=>list.find(p=>p.label===label)
    const distance=(a,b)=>metric([pick(a),pick(b)]).distance
    assert.ok(list.every(p=>p.object===v))
    near(distance('左前角','右前角'),v.w)
    near(distance('左前角','左后角'),v.l)
    near(distance('左前轮心','右前轮心'),v.track)
    near(distance('左后轮心','右后轮心'),v.rearTrack)
    const front=pick('左前轮心'),rear=pick('左后轮心')
    near((rear.z-front.z)*Math.cos(yaw)-(rear.x-front.x)*Math.sin(yaw),v.wb)
    near(pick('车顶').y,v.h)
    near(pick('左前轮心').y,tireRadius(v))
    near(pick('右后视镜').y,mirrorShell(v,1).y)
    const eye=pick('驾驶员眼点')
    near(eye.y,v.eye+.07)
    near(eye.x,pose.x+(-v.w*.21+.06)*Math.cos(yaw)-.01*Math.sin(yaw))
    near(eye.z,pose.z+(-v.w*.21+.06)*Math.sin(yaw)+.01*Math.cos(yaw))
  }
})

test('bay markings match all layouts and the exit drill has no virtual snap corners',()=>{
  const expected=[[2.75,5.5],[2.75,5.5],[2.6,6.5],[2.75,5.5],[2.38,5.5],[2.6,5.65],[2.6,5.65],
    [2.38,5.5],[2.50,5.5],[2.50,5.5],[2.50,5.5],[2.50,5.5],[2.75,5.5],[2.75,5.5]]
  for(const i of scenes.keys()){
    const layout=makeLayout(i,car)
    const s=createState(layout,car)
    const list=landmarks(layout,car,s)
    assert.ok(list.every(p=>[p.x,p.y,p.z].every(Number.isFinite)))
    const bay=list.filter(p=>p.object===(layout.slot||layout.target))
    if(layout.exit)assert.equal(list.some(p=>p.object===layout.target),false)
    assert.equal(bay.length,4)
    assert.ok(bay.every(p=>p.y===0))
    if(i<expected.length){
      near(metric(bay.slice(0,2)).distance,expected[i][0])
      near(metric(bay.slice(1,3)).distance,expected[i][1])
      for(const kind of ['pillar','wall']){
        const points=list.filter(p=>p.kind===kind)
        assert.ok(points.length>0)
        near(metric(points.slice(0,2)).distance,3.6)
      }
    }else{
      assert.ok(list.filter(p=>p.kind==='wall').length>0)
    }
    for(const v of layout.parked)near(list.find(p=>p.object===v&&p.kind==='roof').y,v.h)
  }
})

test('entry span measures concrete faces or the opposite line in both parking rows',()=>{
  const widths={4:2.38,7:2.38,8:2.5,9:2.5,10:2.5,11:2.5,12:2.57,13:2.57}
  for(const i of scenes.keys()){
    const layout=makeLayout(i,car),span=entranceSpan(layout)
    if(!(i in widths)){assert.equal(span,null);continue}
    const [a,b]=span.points
    near(span.distance,widths[i])
    near(metric([a,b]).distance,widths[i])
    near(a.z,3.4*layout.side);near(a.z,b.z)
    near(a.x,-layout.target.w/2)
    near(layout.target.w-span.distance,i>=12?.18:0)
    assert.equal(span.detail,i===4||i===7?'两侧柱面之间':i===10||i===11?'侧墙至对侧白线中心':'柱面至对侧白线中心')
  }
})

test('interior wall supports snapping on either side and exact mirror-to-wall clearance',()=>{
  for(const i of [10,11])for(const v of driverCars){
    const layout=makeLayout(i,v),wall=layout.walls[0],s={pose:layout.target,wheel:0}
    const points=landmarks(layout,v,s).filter(p=>p.object===wall)
    assert.equal(points.length,8)
    assert.ok(points.every(p=>p.kind==='wall'))
    for(const a of points){
      near(Math.abs(a.x-wall.x),wall.w/2);near(Math.abs(a.z-wall.z),wall.l/2)
      assert.ok(a.y===0||a.y===3.6)
    }
    const gap=clearance(layout,v,s,wall)
    assert.equal(gap.name,'侧墙')
    assert.equal(gap.part,(i===10?'右':'左')+'后视镜')
    near(gap.distance,1.25-v.w/2-mirrorWidth)
    near(clearance(layout,v,s,wall,false).distance,1.25-v.w/2)
  }
})

test('32 cm right housing to pillar and optional exclusion of both mirror housings',()=>{
  const shell=mirrorShell(car,1)
  const column={x:car.w/2+mirrorWidth+.32+.26,z:shell.z,w:.52,l:.52}
  const layout={pillars:[column],obstacles:[column]}
  const result=clearance(layout,car,state)
  near(result.distance,.32)
  assert.equal(result.name,'立柱')
  assert.equal(result.part,'右后视镜')
  assert.equal(result.object,column)
  const [a,b]=result.points
  near(a.x,car.w/2+mirrorWidth)
  near(b.x,column.x-column.w/2)
  near(a.z,shell.z)
  near(b.z,shell.z)
  near(a.y,shell.y)
  near(b.y,shell.y)
  near(clearance(layout,car,state,column,false).distance,.32+mirrorWidth)
  const parked={...car,x:car.w+.5,z:0,yaw:0}
  const n=clearance({parked:[parked]},car,state,parked)
  near(n.distance,.5-2*mirrorWidth)
  assert.equal(n.part,'右后视镜')
  assert.equal(n.name,'邻车左后视镜')
  near(clearance({},car,state,parked,false).distance,.5)
})

test('3D distance distinguishes a low post, a cone below the housing, and shell contact',()=>{
  const shell=mirrorShell(car,1)
  const obstacle={w:.25,l:.25,x:car.w/2+.13+.125,z:shell.z,h:.3,name:'矮桩'}
  const s={...state,prop:obstacle}
  assert.equal(clearance({},car,state),null)
  const low=clearance({},car,s)
  near(low.distance,.13)
  assert.equal(low.name,'矮桩')
  assert.equal(low.part,'右侧车身')
  assert.ok(low.points[0].y<=.3)
  near(landmarks({},car,s).find(p=>p.object===obstacle).y,.3)
  obstacle.h=.8
  const high=clearance({},car,s)
  near(high.distance,shell.y-shell.h/2-.8)
  assert.equal(high.part,'右后视镜')
  near(metric(high.points).horizontal,0)
  obstacle.h=shell.y-shell.h/2
  near(clearance({},car,s).distance,0)
})

test('intersecting edges with no enclosed vertices produce one shared contact point',()=>{
  const crossing={x:0,z:0,yaw:Math.PI/2,w:.1,l:20,h:1}
  const result=clearance({},car,state,crossing,false)
  assert.equal(result.distance,0)
  assert.deepEqual(result.points[0],result.points[1])
  assert.ok(Math.abs(result.points[0].x)<=car.w/2+1e-10)
  assert.ok(Math.abs(result.points[0].z)<=.05+1e-10)
})

test('arbitrary yaw and vertical offsets agree with independent SAT distances',()=>{
  let seed=42
  const rnd=()=>((seed=seed*16807%2147483647)/2147483647)
  for(let i=0;i<500;i++){
    const pose={x:10*rnd()-5,z:10*rnd()-5,yaw:rnd()*6.28}
    const o={x:10*rnd()-5,z:10*rnd()-5,yaw:rnd()*6.28,w:rnd()+.2,l:rnd()*3+.4,y:rnd()*3+.5,h:1}
    const a={...car,...pose},res=clearance({},car,{pose,wheel:0},o,false)
    const expected=Math.hypot(planGap(a,o),Math.max(0,o.y-.5-car.h))
    near(res.distance,expected)
    near(metric(res.points).distance,expected)
    for(const [j,b] of [a,o].entries()){
      const p=res.points[j],dx=p.x-b.x,dz=p.z-b.z
      assert.ok(Math.abs(dx*Math.cos(b.yaw)+dz*Math.sin(b.yaw))<=b.w/2+1e-9)
      assert.ok(Math.abs(dz*Math.cos(b.yaw)-dx*Math.sin(b.yaw))<=b.l/2+1e-9)
      const base=j===0?0:o.y-.5
      assert.ok(p.y>=base-1e-9&&p.y<=base+b.h+1e-9)
    }
  }
})

test('front wheel minimum to a low curb is a diagonal and matches densely sampled tyre arc',()=>{
  const s={...state,wheel:car.lock}
  const a=angles(car,s.wheel).right,r=tireRadius(car)
  const centerX=car.track/2+tireWidth(car)/2*Math.cos(a)
  const edge=centerX+r*Math.sin(a)+.04
  const curb={x:edge+.1,z:car.l/2-car.rear-car.wb,w:.2,l:1,h:.2,name:'路沿'}
  const result=clearance({},car,s,curb)
  assert.equal(result.part,'右前轮')
  assert.ok(result.points[0].y>curb.h)
  near(result.points[1].y,curb.h)
  let d=Infinity
  for(let i=0;i<=50000;i++){
    const u=Math.PI*i/100000
    const x=centerX+Math.sin(a)*r*Math.sin(u), y=r-r*Math.cos(u)
    d=Math.min(d,Math.hypot(edge-x,Math.max(y-curb.h,0)))
  }
  near(result.distance,d,1e-8)
  curb.h=1
  near(clearance({},car,s,curb).distance,.04)
  assert.ok(clearance({},car,state,curb).distance>.04)
})

test('automatic selection minimizes each full 3D scene over all obstacle pairs, no mutations',()=>{
  for(const v of driverCars)for(const i of scenes.keys()){
    const l=makeLayout(i,v)
    l.includeMirrors=true
    const s=createState(l,v)
    const snapshot=JSON.stringify([l,v,s])
    const best=clearance(l,v,s)
    const expected=Math.min(...l.obstacles.map(o=>clearance(l,v,s,o).distance))
    near(best.distance,expected)
    // The motor counts only horizontally overlapping height bands. In the
    // L6 parallel scene the two housings can pass vertically, giving a
    // shorter positive diagonal than the nearest horizontal collision pair.
    assert.ok(best.distance<=s.gap+1e-9&&best.distance>0)
    if(i!==2||v.id!=='l6')near(best.distance,s.gap)
    assert.equal(JSON.stringify([l,v,s]),snapshot)
  }
})

test('non-obstacle surface picks never become a zero or undefined distance',()=>{
  const layout=makeLayout(0,car)
  for(const picked of ['car','fixture','floor',layout.target,car,state.pose,{}]){
    assert.equal(clearance(layout,car,state,picked),null)
  }
})
