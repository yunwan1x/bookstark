import assert from 'node:assert/strict'
import {test} from 'node:test'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {cabinAir,advanceAir} from '../src/scenes/free/cabin-air.js'
import {floorY} from '../src/scenes/free/network.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const T=await import('three')
const {parkingLight}=await import('../src/rendering/parking-light.js')
const {surfaceWater}=await import('../src/rendering/vehicle-rain.js')
const {makeDmiWiperRig}=await import('../src/vehicles/active-wipers.js')
const {makeCar}=await import('../src/vehicles/cars.js')
hook.deregister()

const outside={road:{id:'school',kind:'city'},s:25}
const tunnel={road:{id:'G3',kind:'highway'},s:715}
const garage={road:{id:'garage',kind:'garage'},s:19}
const p={x:22,y:0,z:-68,yaw:0}
function scene(){
  const q={air:cabinAir(),day:1,weather:'clear',rain:0,time:12,vehicle:{v:0},info:outside}
  const layout={session:q,net:{express:{sites:[]}},parked:[],outdoor:true,freeDrive:true,start:p}
  const {update,uniforms}=surfaceWater(layout)
  return {q,layout,update,uniforms,film:uniforms.coatWater.value}
}

test('无遮蔽区域有新水珠，雨后保留水膜，地下、隧道、加油棚没有凭空出现的水',()=>{
  const {q,layout,update,film}=scene()
  update(p,outside)
  assert.equal(film.x,0)
  q.weather='rain';q.rain=.51
  update(p,outside)
  assert.equal(film.y,1)
  const rain=film.x
  update({...p,y:floorY},garage)
  assert.equal(film.x,0)
  update(p,tunnel)
  assert.equal(film.x,0)
  q.weather='wet';q.rain=0
  update(p,outside)
  assert.ok(film.x>0&&film.x<rain)
  assert.equal(film.y,0)
  update(p,tunnel)
  assert.equal(film.x,0)
  layout.net.express.sites.push({base:p,local:()=>({l:57,s:92})})
  update(p,outside)
  assert.equal(film.x,0)
})

test('带进地库的水会渐干，公交接班后水痕方向和积水按私家车位置计算',()=>{
  const {q,film,update}=scene()
  q.weather='rain';q.rain=.51;q.vehicle.v=25
  advanceAir(q.air,q,5)
  update(p,outside)
  assert.equal(film.w,1)
  assert.equal(film.z,q.air.drift)
  const wet=film.x
  q.rain=0
  advanceAir(q.air,q,2)
  update(p,tunnel)
  assert.ok(film.x>0&&film.x<wet)
  assert.equal(film.y,0)
  q.bus={underCover:true};q.rain=.51
  advanceAir(q.air,q,60)
  update(p,outside)
  assert.ok(film.x<.02)
  assert.equal(film.y,0)
  assert.equal(film.w,0)
  q.bus.underCover=false;q.rain=0
  update(p,outside)
  assert.equal(film.y,1)
  assert.equal(film.w,0)
})

test('海豹前挡按两支雨刮模型的端点估计外侧扫区，回程保留清扫痕迹并逐步回湿',()=>{
  const {q,uniforms,update}=scene()
  const rig=makeDmiWiperRig(driverCars.find(c=>c.id==='sealdmi'))
  const stroke=v=>{
    rig.pose(v)
    q.vehicle.wiperStroke=v
    update(p,outside,rig.blades)
  }
  q.weather='rain';q.rain=.51
  stroke(0)
  assert.equal(uniforms.wipedGlass.value,0)
  stroke(1)
  const [a,b,c,d]=rig.blades
  const left=[-b[0],b[1],-a[0],a[1]]
  assert.deepEqual(uniforms.leftSweep.value.toArray(),left)
  assert.deepEqual(uniforms.rightSweep.value.toArray(),[d[0],d[1],c[0],c[1]])
  stroke(.47)
  assert.deepEqual(uniforms.leftSweep.value.toArray(),left)
  q.time+=1
  stroke(0)
  assert.ok(uniforms.wipedGlass.value>0&&uniforms.wipedGlass.value<1)
  q.time+=2
  stroke(0)
  assert.equal(uniforms.wipedGlass.value,0)
})

for(const car of driverCars)test(car.id+' 的车外和镜面共用水珠与左前窗高度，保留原有车身网格和灯光',t=>{
  const {q,layout}=scene()
  const body=makeCar(car),mirror=makeCar({...car,noHousing:true})
  const traffic=new T.Group(),world=new T.Scene()
  traffic.add(body,mirror);world.add(traffic)
  const geo=body.children[0].geometry,paint=body.children[0].material
  const vehicles=traffic.children.length,count=body.children.length
  const renderer={capabilities:{maxSamples:0}}
  const illumination=parkingLight(renderer,world,layout,car,traffic,body,mirror,new T.Group(),new T.Group(),[],true)
  t.after(()=>illumination.dispose())
  q.weather='rain';q.rain=.51
  q.air.beads=.94
  body.userData.signal(true,true,1)
  for(const opening of [0,.45,1]){
    q.air.opening=opening
    illumination.capture(p,{measure:true})
    assert.equal(paint.uniforms.doorFilm.value.x,opening)
    assert.equal(paint.uniforms.coatWater.value.x,.94)
    assert.equal(paint.uniforms.coatWater,mirror.children[0].material.uniforms.coatWater)
  }
  assert.deepEqual(paint.uniforms.signalState.value.toArray(),[1,1])
  assert.deepEqual(paint.uniforms.indicatorState.value.toArray(),[1,0])
  assert.equal(traffic.children.length,vehicles)
  assert.equal(body.children.length,count)
  assert.equal(body.children[0].geometry,geo)
  assert.match(paint.fragmentShader,/if\(paneGlass\|\|kind<1\.5\)/)
  assert.match(paint.fragmentShader,/local\.y\+dimensions\.y\*fall/)
  assert.match(paint.fragmentShader,/laminate=rainFinish\(/)
  assert.match(paint.fragmentShader,/rough=rough\*\(1\.-buff/)
})
