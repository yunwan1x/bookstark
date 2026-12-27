import {test,before,after} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {createHighway,trafficModel,freightSize,roadPose} from '../src/scenes/highway/highway-sim.js'
import {strolls,promenadeWalk} from '../src/scenes/highway/service-people.js'
import {barrier,walkway} from '../src/scenes/highway/highway-stops.js'
import {entrance,entryPlane,serviceFleet} from '../src/scenes/highway/service-plan.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {buildHighway}=await import('../src/scenes/highway/highway-world.js')
const {carMount}=await import('../src/scenes/highway/service-graphics.js')
const {fuelReadout,capacityAt}=await import('../src/scenes/highway/service-meters.js')
const {walkSpace,distance}=await import('../src/walk/space.js')
const {walkMotion}=await import('../src/walk/motion.js')
const {inspection}=await import('../src/walk/inspection.js')
const {safetyGear}=await import('../src/walk/safety-gear.js')
const {stops,explore,nearService}=await import('../src/walk/service-tour.js')
hooks.deregister()

const original=globalThis.document
let world
before(()=>{
  const c=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>c})}
  world=buildHighway(new T.Scene(),{})
})
after(()=>{
  world.userData.dispose?.()
  if(original)globalThis.document=original
  else delete globalThis.document
})

// Use the true meshes, including the approach planting beds, pillars and
// concrete traffic islands. Only the texture drawing context is stubbed.
function walking(practice,car=driverCars[0],angle=0){
  const sim=createHighway(car,{interchanges:true,practice,parked:true})
  sim.tick(.1)
  const stop=sim.stops,site=stop.place
  if(angle){
    sim.setMode('manual')
    sim.ego.yaw=sim.network.heading(sim.ego.s)+angle
    assert.ok(stop.canWalk())
  }
  const space=walkSpace({layout:{highway:true,outdoor:true},car,state:{highway:sim},world})
  const out=space.exit()
  assert.ok(out)
  const q=walkMotion(space,out,car)
  const task=q.task=inspection(q,car,site)
  function step(frames=1,input){
    for(let i=0;i<frames;i++){
      q.advance(.05,input)
      task.tick()
    }
  }
  function finish(){
    let n=2500
    while((q.trail||task.animation)&&n--)step()
    assert.ok(!q.trail&&!task.animation,q.notice)
    step(4)
  }
  step(45)
  assert.equal(q.phase,'walk')
  return {site,sim,stop,space,q,task,finish,step,at:(x,d)=>space.frame.point(site.s+d,x)}
}

for(const car of driverCars)test(car.id+' 绕车一周逐一检查车轮、车头车尾并移开空罐',()=>{
  const {task,finish,q}=walking('service',car)
  assert.equal(task.checks.length,6)
  const scene=new T.Scene(),gear=safetyGear(scene)
  for(let i=0;i<6;i++){
    const next=task.checks[i]
    task.act()
    finish()
    assert.equal(next.done,true,next.name)
    assert.ok(distance(q.person,next.spot)<.15)
    assert.equal(task.finished,i===5)
    gear.draw(q,null,false)
    assert.equal(scene.getObjectByName('轮边空罐').visible,i<4)
  }
  task.act(true)
  assert.ok(task.checks.every(x=>!x.done)&&!task.finished)
  gear.dispose()
  assert.equal(scene.children.length,0)
})

test('服务区自动门响应双向接近和镜头，关闭后不允许直接穿过',()=>{
  const {space,at,stop,q,step}=walking('service')
  const p=at(entryPlane,entrance),pass=()=>space.open(p.x,p.z)
  assert.equal(pass(),false)
  Object.assign(q.person,at(entryPlane-1.56,entrance))
  step(18)
  assert.ok(stop.door===1&&pass())
  Object.assign(q.person,at(entryPlane+5.14,entrance))
  step(30)
  assert.ok(stop.door===0&&!pass())
  Object.assign(q.person,at(entryPlane+1.86,entrance))
  step(18)
  assert.ok(pass())
  q.modeTo('free')
  Object.assign(q.fly,p)
  Object.assign(q.person,at(entryPlane+4.78,entrance))
  step(30)
  assert.equal(stop.door,1)
})

test('导览经入口走到七处设施，近看商品和设备，落座后可以起身回到车旁',()=>{
  const {q,site,finish,step,space}=walking('service')
  for(const i of [0,1,2,3,6,4,5,7]){
    assert.ok(explore(q,site,i),stops[i][0])
    finish()
    assert.equal(q.mode,i===7?'follow':'eyes')
    if(i===7)break
    const nearest=nearService(q,site)
    assert.equal(nearest?.index,i,stops[i][0])
    assert.ok(!nearest.close)
    assert.ok(explore(q,site,i,true))
    finish()
    if(i===1){
      assert.ok(q.rest)
      step(26)
      const p=q.actor(),point=space.road(p.x,p.z)
      assert.equal(p.sit,1)
      assert.ok(Math.abs(point.l-63.261)<.01&&Math.abs(point.s-site.s-15.482)<.01)
      q.modeTo('eyes')
      step(2)
      assert.equal(q.actor().sit,1)
      step(21,{forward:1})
      assert.ok(!q.rest&&space.open(q.person.x,q.person.z))
    }else assert.ok(nearService(q,site)?.close)
  }
  assert.ok(distance(q.person,q.out.door)<.09)
  assert.ok(q.task.checks.every(item=>!item.done))
})
test('车位横坡和纵坡变化时油枪和充电枪仍固定在同一块后翼子板上',()=>{
  const fleet=serviceFleet(0,trafficModel,freightSize).filter(v=>v.charging||v.fuel)
  const sim=createHighway(driverCars[0],{interchanges:true,practice:'service',parked:true})
  let maxBias=0
  for(const s of [744,8640,21600,34560]){
    const t={site:{s},point(x,h,d){
      const p=roadPose(s+d,x,s)
      return [p.x,p.y+h,p.z]
    }}
    sim.ego.s=s
    sim.stops.step(.04)
    sim.stops.update()
    assert.equal(sim.stops.place?.s,s)
    const frame=sim.network.pose(s,0,s)
    const origin=roadPose(s,0,s)
    for(const car of fleet){
      const v=sim.stops.parked.find(v=>v.id===car.id)
      const x=car.w*.477,d=car.l*.34,h=.871
      const pos=car.charging?[car.offset+d,h,car.s+x]:[car.offset+x,h,car.s-d]
      const nozzle=carMount(t,car)(...pos)
      maxBias=Math.max(maxBias,nozzle.distanceTo(new T.Vector3(...t.point(...pos))))
      nozzle.sub(new T.Vector3(origin.x,0,origin.z))
      nozzle.applyAxisAngle(new T.Vector3(0,1,0),origin.yaw-frame.yaw)
      const socket=new T.Vector3(x,h,d)
      socket.applyEuler(new T.Euler(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ'))
      socket.add(new T.Vector3(v.x,v.y,v.z))
      assert.ok(nozzle.distanceTo(socket)<.00001,'枪口和车身错位 '+car.id+' / '+s)
    }
  }
  assert.ok(maxBias>.022)
})

test('闲置加油机不计量，接车的油机和四台充电桩按独立进度刷新',()=>{
  for(const grade of [0,1,2]){
    const idle=fuelReadout(grade,false,385)
    assert.equal(idle.cost,'0.00')
    assert.equal(idle.litres,'0.00')
  }
  for(const grade of [0,1]){
    const live=fuelReadout(grade,true,32)
    assert.ok(+live.litres>+fuelReadout(grade,true,0).litres)
    assert.equal(live.cost,(live.litres*live.price).toFixed(2))
    assert.equal(fuelReadout(grade,true,600).cost,fuelReadout(grade,true,80).cost)
  }
  const start=[0,1,2,3].map(i=>capacityAt(i,0))
  assert.equal(new Set(start).size,4)
  start.forEach((n,i)=>{
    assert.ok(capacityAt(i,42)>n)
    assert.ok(capacityAt(i,60000)<=100)
  })
})

test('独立高速模式的应急带牌柱位于通道两旁',()=>{
  const {space,at}=walking('emergency')
  for(const x of [14.31,14.84,walkway,16.15,16.79]){
    const p=at(x,15)
    assert.equal(space.open(p.x,p.z),x>14.31&&x<16.79)
    assert.ok(!space.eyeClear(p.x,space.height(p.x,p.z)+2.9,p.z))
  }
})

test('应急停车带斜停后可从右侧下车、模拟报警、放牌并完成演练',()=>{
  for(const car of driverCars){
    const {q,task,space,step,finish,at}=walking('emergency',car,-.2)
    assert.equal(q.out.side,1)
    assert.equal(space.exit(-1),null)
    for(const side of [5.21,9.41]){
      const p=at(side,-2)
      assert.ok(!space.open(p.x,p.z))
    }
    task.act();finish()
    task.act()
    assert.ok(task.alarm)
    task.act();step(8);task.act()
    task.act();finish()
    assert.ok(task.finished&&task.warning.metres>150)
    task.act()
    step(90)
    assert.equal(q.phase,'done')
  }
})

for(const car of driverCars)test(car.id+' 应急带只从右侧下车，在护栏外报警，镜头和提前放置均不能跳过距离判断',()=>{
  const {q,task,space,step,finish,at}=walking('emergency',car)
  assert.equal(q.out.side,1)
  const road=at(5.21,-4),inside=at(barrier-.59,-47)
  for(const p of [road,inside])assert.equal(space.open(p.x,p.z),false)
  task.act();finish()
  assert.ok(space.road(q.person.x,q.person.z).l>barrier)
  task.act()
  assert.ok(task.alarm)
  q.modeTo('free')
  Object.assign(q.fly,task.target)
  task.act(true)
  assert.ok(!task.animation&&!task.warning)
  assert.match(task.prompt()[1],/距离不够/)
  const close=space.frame.point(task.metric.rear-149,walkway)
  Object.assign(q.person,close)
  task.act(true)
  assert.ok(!task.animation&&!task.warning)
  Object.assign(q.person,task.refuge)
  task.act();step(8)
  assert.ok(q.trail)
  if(car.id==='su7'){
    task.act(true)
    assert.ok(!q.trail)
    task.act();step(4)
    task.act()
    assert.ok(!q.trail)
  }else finish()
  assert.ok(distance(q.person,task.target)<.11)
  task.act();finish()
  const sign=task.warning
  assert.ok(task.finished&&sign&&sign.metres>163.7&&sign.metres<164.8,JSON.stringify([task.prompt(),q.notice,sign,space.road(q.person.x,q.person.z)]))
  const scene=new T.Scene(),gear=safetyGear(scene)
  gear.draw(q,null,false)
  const triangle=scene.getObjectByName('三角警示牌'),feet=scene.getObjectByName('三角牌脚架')
  const rear=space.frame.point(sign.s-2,sign.l)
  const towards=new T.Vector3(rear.x-sign.x,rear.y-sign.y,rear.z-sign.z).normalize()
  assert.ok(new T.Vector3(0,0,1).applyQuaternion(triangle.quaternion).dot(towards)>.999)
  assert.ok(feet.visible&&triangle.visible)
  feet.updateMatrixWorld()
  const v=new T.Vector3(),positions=feet.geometry.attributes.position
  let gap=Infinity
  for(let i=0;i<positions.count;i++){
    v.fromBufferAttribute(positions,i).applyMatrix4(feet.matrixWorld)
    gap=Math.min(gap,v.y-space.road(v.x,v.z).y)
  }
  assert.ok(gap>=0&&gap<.02,String(gap))
  gear.dispose()
})

test('两名旅客绕开驻足者，分离镜头与真人位置，避让时保持步幅连续',()=>{
  const {site,stop,space,at,q,step}=walking('service')
  for(const path of strolls){
    const [,,x,z]=path
    Object.assign(q.person,at(x,z))
    q.modeTo('free')
    Object.assign(q.fly,at(22.6,37.1))
    step(2)
    assert.ok(Math.abs(stop.walker.l-x)<.01)
    assert.ok(Math.abs(stop.visitor.l-22.6)<.01)
    const stroll=promenadeWalk(path)
    let prev
    for(let i=0;i<1600;i++){
      const [,,l,d]=stroll(i*.05,stop.walker,site.s)
      assert.ok(Math.hypot(l-x,d-z)>.675)
      if(prev)assert.ok(Math.hypot(l-prev.l,d-prev.d)<.095)
      const p=at(l,d)
      assert.ok(space.open(p.x,p.z,.331))
      prev={l,d}
    }
  }
})
test('错峰穿过自动门，去茶饮柜台再返回，不会因移动旅客占用入口而中断',()=>{
  const {q,site,stop,at,space}=walking('service')
  const passers=strolls.map(promenadeWalk)
  let time=0
  const sample=()=>{
    stop.people=passers.map(walk=>{
      const [,,x,d]=walk(time,stop.walker,site.s)
      const p=at(x,d)
      return {x:p.x,z:p.z,radius:.33,moving:true}
    })
  }
  for(const shift of [0,1,3,4,6,7,9,10,12,14,17,19,22,24]){
    time=shift
    sample()
    for(const [i,close] of [[2,false],[2,true],[7,false]]){
      assert.ok(explore(q,site,i,close),String(shift))
      for(let j=0;j<600&&q.trail;j++){
        q.advance(.1)
        time+=.1
        sample()
        for(const p of stop.people)assert.ok(distance(q.person,p)>.604)
      }
      assert.ok(!q.trail&&q.notice?.startsWith('已'),JSON.stringify([shift,q.notice,space.road(q.person.x,q.person.z)]))
      q.notice=''
    }
    assert.ok(distance(q.person,q.out.door)<.09)
  }
})
