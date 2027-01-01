import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {roadWater,waterAt} from '../src/scenes/free/road-water.js'
import {driverCars} from '../src/controls/drivers.js'
import {acousticFrame} from '../src/controls/journey-sound.js'
import {heavySpec} from '../src/vehicles/heavy-spec.js'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {trafficWeather}=await import('../src/scenes/free/traffic-weather.js')
const {trafficExposure}=await import('../src/scenes/free/traffic-view.js')
const {freightAxles}=await import('../src/scenes/highway/highway-traffic.js')
hooks.deregister()

const net=configureStreets(makeNetwork(addExpress),24)
const school=net.get('school')
const base=trafficModel(7)
const station=(s,x=1.875)=>({road:school,s,offset:x,yaw:0})
const car=(opts={})=>({...base,id:7,x:1.875,y:0,z:-15,yaw:0,v:19,type:'car',
  road:school,local:70,offset:1.875,brake:false,leg:{dir:1},...opts})
function frame(t){
  const f=trafficWeather(net,trafficExposure)
  const [light,spray]=f.group.children
  t.after(()=>{for(const m of f.group.children){m.material.dispose();m.geometry.dispose()}})
  const update=(vehicles=[],settings={})=>{
    f.begin(settings.vehicle?.pose??{x:0,z:0},{weather:'rain',time:4,day:.12,...settings})
    const p=settings.vehicle?.pose??{x:0,z:0}
    for(const v of vehicles)f.add(v,(v.x-p.x)**2+(v.z-p.z)**2)
    f.finish()
    return [light,spray].map(m=>m.geometry.instanceCount)
  }
  return {update,light,spray,l:light.geometry.attributes,w:spray.geometry.attributes}
}

test('积水按每条车道实际轮迹采样，左右车轮分开，雨后变浅，晴天消失',()=>{
  const right=station(69),left=station(155)
  for(const [info,side] of [[right,1],[left,-1]]){
    const deep=waterAt(info.road,info.s,info.offset+.8*side,'rain')
    assert.ok(deep>.9)
    assert.equal(waterAt(info.road,info.s,info.offset-.8*side,'rain'),0)
    assert.equal(roadWater(info,'rain'),deep)
    assert.equal(roadWater(info,'wet'),.55*deep)
    assert.equal(roadWater(info,'clear'),0)
  }
  assert.equal(roadWater(station(110),'rain'),0)
  assert.equal(roadWater(null,'rain'),0)
  assert.equal(waterAt(school,69,11,'rain'),0)
  assert.equal(waterAt({...school,custom:true},69,2.675,'rain'),0)
  assert.equal(waterAt({...school,crossings:[{s:69,half:7}]},69,2.675,'rain'),0)
  for(const [name,s] of [['garage',28],['ramp',22],['G3',830],['G3south',5630],['forecourt',280]]){
    for(let d=s-6;d<s+6;d+=.5)for(let x=-3;x<=3;x+=.25)
      assert.equal(waterAt(net.get(name),d,x,'rain'),0,name)
  }
})

test('干燥或停车时无轮胎喷雾，雨中仅在移动车轮产生，切换天气后无残留',t=>{
  const {update,light,spray,w}=frame(t)
  assert.deepEqual(update([car({v:0})],{day:1}),[0,0])
  assert.deepEqual(update([car({parked:true}),car({type:'cycle'}),car({z:104})]),[0,0])
  assert.deepEqual(update([car()],{day:1}),[0,1])
  assert.ok(!light.visible&&spray.visible)
  assert.ok(w.splash.getY(0)>.7)
  assert.equal(w.splash.getX(0),0)
  const rain=w.wheel.getW(0)
  assert.equal(spray.geometry.drawRange.count,spray.geometry.index.count)
  assert.deepEqual(update([car({local:110,v:4})],{day:1}),[0,0])
  assert.deepEqual(update([car({local:110})],{day:1}),[0,1])
  assert.ok(spray.geometry.drawRange.count<spray.geometry.index.count*.5)
  assert.deepEqual(update([car()],{weather:'wet'}),[1,1])
  assert.ok(w.wheel.getW(0)<rain)
  assert.deepEqual(update([car()],{weather:'clear'}),[1,0])
  assert.ok(light.visible&&!spray.visible)
  assert.deepEqual(update([car()],{weather:'clear',day:1}),[0,0])
})

test('制动单独增强红光，标记灯保持低亮，对向投射随车头方向、纵坡及前方车辆截短',t=>{
  const {update,l}=frame(t)
  const v=car({gradeAngle:.03})
  assert.deepEqual(update([v]),[1,1])
  const marker=l.power.getY(0),beam=l.power.getX(0),reach=l.power.getW(0)
  assert.ok(marker>0&&marker<beam)
  assert.ok(Math.abs(l.axis.getZ(0)-Math.tan(.03))<1e-6)
  v.brake=true
  v.near=[car({z:-21})]
  update([v])
  assert.equal(l.power.getX(0),beam)
  assert.ok(l.power.getY(0)>7*marker)
  assert.ok(l.power.getW(0)<reach*.4)
  v.near[0].x+=3.75
  update([v])
  assert.equal(l.power.getW(0),reach)
  v.yaw=Math.PI
  update([v])
  assert.equal(l.axis.getX(0),-1)
})

test('进入隧道后继续照路，取消雨水反射增强和水雾，驶离后恢复',t=>{
  const {update,l}=frame(t)
  const v=car({road:net.get('G3'),local:720})
  assert.deepEqual(update([v],{day:1}),[1,0])
  assert.ok(l.power.getX(0)>0)
  assert.equal(l.power.getZ(0),0)
  v.local=1120
  assert.deepEqual(update([v],{day:1}),[0,1])
})

test('驾驶车辆按转向后的左右轮位取水，不叠加原车前灯，怠速时不喷雾',t=>{
  const {update,l,w}=frame(t)
  const driver={car:base,vehicle:{pose:school.pose(70,1.875),gear:'D',v:17,braking:true},info:station(70)}
  assert.deepEqual(update([],driver),[1,1])
  assert.equal(l.power.getX(0),0)
  assert.ok(w.splash.getY(0)>.7)
  assert.equal(w.splash.getX(0),0)
  driver.vehicle.pose.yaw=Math.PI
  driver.info.s=67
  update([],driver)
  assert.ok(w.splash.getX(0)>.7)
  assert.equal(w.splash.getY(0),0)
  driver.vehicle.v=0
  assert.deepEqual(update([],driver),[1,0])
})

test('车流变道时按车身方向和该车型的后轮距取水',t=>{
  const {update,w}=frame(t),id=8,shape=trafficModel(id)
  const pose=school.pose(72,1.875)
  const v=car({...pose,yaw:.16,id,route:{},v:4,body:{...shape,rearTrack:undefined}})
  const q={day:1,vehicle:{pose:school.pose(62,1.875)}}
  const c=Math.cos(v.yaw),s=Math.sin(v.yaw),a=shape.rear-shape.l/2
  let strikes=0
  for(let i=0;i<40;i++){
    v.z=pose.z+i*.08
    v.local=72-i*.08
    const side=shape.rearTrack*.5
    const patch=net.nearest(v.x+side*c+a*s,v.z+side*s-a*c,0)
    const level=waterAt(patch.road,patch.s,patch.offset,'rain')
    if(level<.1)continue
    assert.deepEqual(update([v],q),[0,1])
    assert.ok(Math.abs(w.splash.getY(0)-level)<1e-6)
    assert.ok(Math.abs(w.wheel.getZ(0)-side)<1e-6)
    strikes++
  }
  assert.ok(strikes>3)
})

test('倒车时左后轮的水花和水声跟随当前轮位，使用实际前后轮距',t=>{
  const {update,w}=frame(t)
  const car=driverCars.find(c=>c.id==='sealdmi')
  const pose=school.pose(157.72,1.85),previous=school.pose(158.18,1.85)
  const vehicle={pose,gear:'R',v:-4.6,roadWet:1}
  const q={car,vehicle,info:net.nearest(previous.x,previous.z,0),day:1,weather:'storm',
    traffic:{obstacles:[]},rain:1,air:{opening:0,fan:0,ac:0}}
  const level=waterAt(school,157.72+car.rear-car.l*.5,1.85-car.rearTrack*.5,q.weather)
  assert.ok(level>.95&&roadWater(q.info,q.weather)===0)
  assert.deepEqual(update([],q),[0,1])
  assert.ok(Math.abs(w.splash.getX(0)-level)<1e-6)
  assert.equal(w.splash.getY(0)+w.splash.getZ(0)+w.splash.getW(0),0)
  assert.ok(Math.abs(w.motion.getW(0)+4.6)<1e-6)
  assert.ok(Math.abs(w.wheel.getZ(0)-car.rearTrack*.5)<1e-6)
  assert.ok(Math.abs(w.contact.getX(0)-car.track*.5)<1e-6)
  assert.ok(Math.abs(acousticFrame(net,q).splash-level*4.6/9)<1e-6)
  vehicle.support={force:[4500,4700,0,4900]}
  assert.deepEqual(update([],q),[0,0])
  assert.equal(acousticFrame(net,q).splash,0)
  delete vehicle.support
  vehicle.pose=school.pose(162,1.85)
  assert.deepEqual(update([],q),[0,0])
  assert.equal(acousticFrame(net,q).splash,0)
})

test('四轴车中间两轴经过水坑时在各自轮位溅起水花，尾部水雾只生成一次',t=>{
  const {update,w}=frame(t)
  const car=heavySpec('stake'),pose=school.pose(152.5,1.85)
  const q={car,vehicle:{pose,gear:'D',v:8},weather:'rain',day:1,info:net.nearest(pose.x,pose.z,0)}
  assert.deepEqual(update([],q),[0,2])
  assert.equal(w.wheel.getY(1),-car.axles[1])
  assert.equal(w.wheel.getX(1),-car.axles[2])
  assert.ok(w.splash.getZ(1)>.6)
  assert.ok(w.wheel.getW(0)>0&&w.wheel.getW(1)<0)
})

test('货车喷雾从最后一组轮胎起，车辆再多也只提交两批，原路面湿度通道不被覆盖',t=>{
  const {update,light,spray,w}=frame(t)
  const truck=car({type:'truck'})
  assert.deepEqual(update([truck]),[1,1])
  assert.ok(Math.abs(w.wheel.getX(0)+freightAxles[2])<1e-5)
  assert.ok(Math.abs(w.wheel.getY(0)+freightAxles[0])<1e-5)
  assert.deepEqual(update(Array.from({length:90},(_,i)=>car({id:i}))),[24,24])
  for(const m of [light,spray]){
    assert.equal(m.material.blendSrcAlpha,T.ZeroFactor)
    assert.equal(m.material.blendDstAlpha,T.OneFactor)
    assert.equal(m.material.depthWrite,false)
    assert.ok(m.material.forceSinglePass)
    for(const a of Object.values(m.geometry.attributes))assert.ok(a.array.every(Number.isFinite))
  }
  assert.deepEqual(update(),[0,0])
})
