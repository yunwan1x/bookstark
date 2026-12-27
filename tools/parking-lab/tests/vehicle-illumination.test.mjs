import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {floorY} from '../src/scenes/free/network.js'
import {cabinExposure} from '../src/scenes/free/valley.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const T=await import('three')
const {parkingLight}=await import('../src/rendering/parking-light.js')
const {worldLight}=await import('../src/rendering/world-light.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {streetLampLight}=await import('../src/scenes/free/traffic-view.js')
hook.deregister()
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
const tunnel={road:{id:'G3'},s:650}
const street={road:{id:'school'},s:50}
const kerb={x:3112,y:8,z:-4078,yaw:0}
const basement={x:5,y:floorY,z:1,yaw:0}

function rig(t){
  const scene=new T.Scene(),traffic=new T.Group(),roof=new T.Group(),garage=new T.Group()
  const car=driverCars[0],player=makeCar(),side=makeCar(),bay=makeCar(),fleet=new T.Group()
  traffic.add(bay,player,side)
  garage.add(roof)
  garage.visible=false
  scene.add(garage,traffic,fleet)
  fleet.userData.streetLampLight=streetLampLight([{furniture:[
    {lamp:true,side:1,p:{...kerb,x:kerb.x+2.72}}
  ]}])
  const q={day:1,dusk:0,weather:'clear',info:street},queries=[]
  const layout={freeDrive:true,outdoor:true,parked:[{}],start:kerb,session:q,
    net:{nearest(x,z,y){queries.push([x,z,y]);return x<0?tunnel:street}}}
  const draws=[]
  let target
  const renderer={xr:{enabled:false},capabilities:{maxSamples:0},shadowMap:{},coordinateSystem:T.WebGLCoordinateSystem,
    initRenderTarget(){},getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(rt){target=rt},render(_,eye){draws.push({x:eye.matrixWorld.elements[12],visible:garage.visible})}}
  const light=parkingLight(renderer,scene,layout,car,traffic,player,side,new T.Group(),roof,[],true)
  const cloud=worldLight.cloudCover.value
  t.after(()=>{light.dispose();worldLight.cloudCover.value=cloud})
  const paint=player.children[0].material,mirror=side.children[0].material
  return {q,queries,draws,light,paint,mirror,garage,u:paint.uniforms,fixed:bay.children[0].material.uniforms}
}

test('漆面和车轮按环境光、日照分开受光，灯具和号牌保留原材质',t=>{
  const {paint,mirror,light,q,u,fixed}=rig(t)
  const tick=p=>light.capture(p,{measure:true})
  tick(kerb)
  assert.deepEqual(u.coatLight.value.toArray(),[1,1])
  assert.equal(mirror.uniforms.coatLight,u.coatLight)
  assert.notEqual(fixed.coatLight,u.coatLight)
  assert.equal(fixed.sunlight.value,0)
  for(const m of [paint,mirror]){
    const s=m.fragmentShader
    assert.match(s,/if\(passive\)direct\*=coatLight.x/)
    assert.match(s,/paintBase\*=coatLight.y/)
    assert.match(s,/c\+=vec3\(1\.,\.715,\.426\)\*power/)
    // Indices 4–5 and 10–13 are optics, index 8 is the registration.
    assert.equal(s.match(/bool passive=([^;]+);/)[1],
      'kind<3.5||(kind>5.5&&kind<7.5)||(kind>8.5&&kind<9.5)||kind>13.5')
  }
  q.day=.12
  tick(kerb)
  assert.equal(u.sunlight.value,0)
  close(u.coatLight.value.y,.16)
  close(u.coatLamp.value.y,.60)
  tick({...kerb,x:kerb.x+16})
  assert.equal(u.coatLamp.value.length(),0)
  q.info=tunnel
  tick(kerb)
  assert.equal(u.coatLamp.value.length(),0)
  q.info=street
  q.day=1
  worldLight.cloudCover.value=1
  tick(kerb)
  close(u.sunlight.value,.14)
  assert.ok(u.coatLight.value.y>u.coatLight.value.x)
  q.info=tunnel
  tick(kerb)
  close(u.coatLight.value.y,.42)
  assert.equal(u.sunlight.value,0)
  q.info=street
  tick(basement)
  assert.deepEqual(u.coatLight.value,fixed.coatLight.value)
  assert.equal(u.vehicleCloud.value,0)
})

test('跨路高分帧交替两组投影中心，远处读档也保留 B2 的固定墙和地面',t=>{
  const {u,mirror,light,draws,fixed,garage}=rig(t)
  light.capture(kerb,{view:2},true)
  assert.equal(draws.length,12)
  assert.ok(draws.slice(0,6).every(d=>d.x===0&&d.visible))
  assert.ok(draws.slice(6).every(d=>d.x===kerb.x&&!d.visible))
  assert.equal(garage.visible,false)
  assert.deepEqual(fixed.lotFrame.value.toArray(),[0,floorY,0,1])
  assert.match(mirror.fragmentShader,/depthRay\(previousDepth,p-previousEye,beam,lookupRay\(p,beam,previousEye,previousFrame\)\)/)
  const first=u.lotFrame.value.clone()
  close(first.y,kerb.y)
  assert.equal(first.x,kerb.x)
  assert.equal(first.w,0)
  const next={...kerb,x:kerb.x+13,y:9.25}
  light.capture(next,{view:2},true)
  light.capture({...next,y:9.5},{view:2},true)
  assert.deepEqual(u.lotFrame.value,first)
  light.capture({...next,y:9.75},{view:2},true)
  assert.equal(draws.length,18)
  assert.deepEqual(u.previousFrame.value,first)
  close(u.lotFrame.value.y,next.y)
  light.capture(basement,{view:2},true)
  assert.deepEqual(u.lotFrame.value,fixed.lotFrame.value)
  assert.deepEqual(u.previousFrame.value,u.lotFrame.value)
})

test('重复接班按本次停车地点更新光照，公交在远处时不重拍自驾车倒影',t=>{
  const {q,queries,draws,light,u}=rig(t)
  const own={...kerb},bus={personal:{pose:own}}
  const elsewhere={x:700,z:500,y:0}
  light.capture(own,{})
  q.bus=bus;q.parkedBody={...own};q.info=tunnel
  light.capture(elsewhere,{})
  light.capture(elsewhere,{})
  assert.equal(u.sunlight.value,1)
  assert.equal(worldLight.cabinLight.value.x,0)
  assert.equal(queries.length,1)
  assert.equal(draws.length,12)
  q.bus=null
  own.x=-70
  light.capture(own,{})
  q.bus=bus;q.parkedBody={...own};q.info=street
  light.capture(elsewhere,{})
  assert.equal(queries.length,2)
  assert.equal(u.sunlight.value,0)
  close(u.coatLight.value.y,cabinExposure(new T.Vector3(),{day:1,info:tunnel},own.y).y)
  assert.equal(worldLight.cabinLight.value.x,1)
  assert.equal(u.lotEye.value.x,own.x)
})

test('左窗、雨珠、雾气对应同一辆自驾车的两个外壳，地库邻车不联动',t=>{
  const {q,u,mirror,light,fixed}=rig(t)
  q.air={opening:.35,beads:.62,condensation:.19,fan:0,drift:0}
  light.capture(kerb,{measure:true})
  assert.deepEqual(u.doorFilm.value.toArray(),[.35,.62,.19])
  assert.equal(mirror.uniforms.doorFilm,u.doorFilm)
  assert.equal(fixed.doorFilm,undefined)
  q.air.opening=1
  light.capture(kerb,{measure:true})
  assert.equal(u.doorFilm.value.x,1)
  assert.match(mirror.fragmentShader,/doorFacing>.64/)
})
