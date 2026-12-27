import test from 'node:test'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {trafficDisplay,shownLeader} from '../src/scenes/highway/highway-monitor.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {driverCamera,mirrorGeometry,mirrorCamera,driver}=await import('../src/mirrors/optics.js')
const {trimMaterial}=await import('../src/cockpit/cabin-detail.js')
const {vehicleReflections,windscreen,sidePanes}=await import('../src/scenes/highway/highway-glass.js')
const {glassView}=await import('../src/camera/windscreen-view.js')
const {cabinExposure,tunnels}=await import('../src/scenes/free/valley.js')
const {worldLight,syncWorldLight}=await import('../src/rendering/world-light.js')
const {bonnetMaterial,makeCar}=await import('../src/vehicles/cars.js')
const {gaugeText}=await import('../src/cockpit/dashboard.js')
const {registerMesh}=await import("../src/vehicles/mod-mesh.js")
registerMesh("su7",Uint8Array.from(readFileSync(new URL("../mods/su7.bin",import.meta.url))).buffer)
hooks.deregister()

test('抬头显示随光照和车速调整，室外驻车可读，放大镜面或测距时不遮挡视野',t=>{
  const saved=globalThis.document
  const {outdoorEnv,illumination}=worldLight,day=outdoorEnv.value,level=illumination.value
  t.after(()=>{
    if(saved===undefined)delete globalThis.document
    else globalThis.document=saved
    outdoorEnv.value=day;illumination.value=level
  })
  const labels=[]
  const ctx=new Proxy({measureText(){return {width:160}},fillText(s){labels.push(s)}},
    {get(target,key){return target[key]??(()=>{})}})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const cabin=new T.Group()
  const pane=new T.Mesh(new T.PlaneGeometry(),new T.ShaderMaterial({uniforms:{dashView:{},dashReady:{}}}))
  pane.name='Laminated front glass'
  cabin.add(pane)
  const view=glassView(cabin,driverCars[0])
  t.after(()=>{view.dispose();pane.geometry.dispose();pane.material.dispose()})
  const image=pane.getObjectByName('Virtual speed readout')
  assert.match(image.material.vertexShader,/modelViewMatrix\s*\*\s*vec4\(/)
  // Skip the separate dashboard reflection pass while testing HUD updates.
  const read=(s={},cfg={})=>{
    view.draw(null,null,{gear:'R',v:0,...s},{hud:true,view:0,expand:-1,look:2,...cfg})
    return image.visible?image.material.uniforms.brightness.value:0
  }
  outdoorEnv.value=0
  const garage=read()
  assert.deepEqual(labels,['0.0','km/h','R'])
  assert.ok(garage>0&&garage<read({v:-1}))
  outdoorEnv.value=1
  illumination.value=.62
  const shade=read()
  illumination.value=1
  const street=read()
  assert.ok(shade>garage&&street>shade&&street>.9)
  assert.ok(street<=read({v:-1})&&read({v:-1})<=1)
  assert.equal(read({highway:{},v:100/3.6,gear:'D'}),1)
  assert.deepEqual(labels.slice(-3),['100','km/h','D'])
  for(const mode of [{expand:0},{expand:2},{sensorCapture:true},{measure:true},{quiz:true},{view:1},{hud:false}]){
    assert.equal(read({},mode),0)
    assert.equal(read(),street)
  }
})

test('高速远裁剪面增加前后可视距离，切回停车时恢复且不改变镜面投影',()=>{
  const eye={...defaultEye(),look:0,headPitch:0},cam=new T.PerspectiveCamera()
  for(const car of driverCars){
    const s=createHighway(car)
    s.tick(17)
    const pose=s.ego
    driverCamera(cam,pose,car,eye,16/9)
    const front=cam.projectionMatrix.clone()
    assert.equal(cam.far,80)
    driverCamera(cam,pose,car,{...eye,highway:true},16/9)
    assert.equal(cam.far,1700)
    for(const i of [0,5,8,9])assert.equal(front.elements[i],cam.projectionMatrix.elements[i])
    for(let i=0;i<3;i++){
      const g=mirrorGeometry(pose,car,eye,i)
      const ndc=mirrorCamera(cam,g,1150)
      const center=g.center.clone().project(ndc)
      assert.equal(cam.far,1150)
      mirrorCamera(cam,g)
      assert.equal(cam.far,80)
      assert.ok(g.center.clone().project(cam).distanceTo(center)<1e-10)
    }
  }
})
test('转弯时主镜头和三面镜子的眼点同步移动，停车设置保留原值',()=>{
  for(const car of driverCars){
    const cfg={...defaultEye(),look:.29,headPitch:0}
    const before=driver(car,cfg),ride={x:.001,y:-.002,z:.0005},next={...cfg,ride}
    const p={x:0,z:0,yaw:0},eye=driver(car,next)
    assert.ok(eye.distanceTo(before.clone().add(new T.Vector3(.001,-.002,.0005)))<1e-10)
    for(let i=0;i<3;i++)assert.ok(eye.distanceTo(mirrorGeometry(p,car,next,i).eye)<1e-10)
    assert.deepEqual(driver(car,cfg),before)
  }
})
test('同一辆车不同部件共用着色器时只注册一次，路牌倒影与桥下明暗随里程变化',()=>{
  const car=driverCars[0],cabin=new T.Group(),road=new T.Group()
  const bonnet=new T.Mesh(new T.BufferGeometry(),bonnetMaterial(car))
  const boards=new T.Mesh()
  boards.name='boards';road.add(boards)
  cabin.add(bonnet)
  const body=makeCar(car),glass=makeCar({...car,noHousing:true})
  const draw=vehicleReflections(cabin,body,glass,road,car,new T.Texture(),.5)
  for(const g of [cabin,body,glass])g.traverse(obj=>{
    if(!obj.material?.uniforms?.paint)return
    assert.equal(obj.material.fragmentShader.split('vec3 motorwayProbe(').length,2)
    assert.ok(obj.material.uniforms.guideSigns)
  })
  const sim=createHighway(car),uniforms=bonnet.material.uniforms
  draw({highway:sim})
  assert.ok(uniforms.gantry.value.y< -90)
  assert.equal(uniforms.daylight.value,1)
  sim.ego.s=398
  draw({highway:sim})
  assert.ok(uniforms.gantry.value.y>250)
  assert.ok(uniforms.daylight.value<.4)
  sim.ego.s=420
  draw({highway:sim})
  assert.equal(uniforms.daylight.value,1)
  assert.equal(gaugeText({highway:sim},{}),sim.status)
})
test('中控只标识跟车目标，同向交通按道路坐标移动，亮灯与实际交通车辆同相位',()=>{
  const draw=[],ctx=new Proxy({createLinearGradient(){return {addColorStop(){}}}},
    {get(target,key){return target[key]??((...args)=>draw.push([key,target.fillStyle,...args]))}})
  const sim=createHighway(driverCars[0])
  const other=sim.traffic.find(v=>v.s>0&&v.s<65&&!v.opposite)
  assert.ok(other);other.signal=-1
  let on=false,off=false
  for(let i=0;i<16;i++){
    sim.time=i*.063
    draw.length=0
    trafficDisplay(ctx,sim,false)
    assert.ok(draw.some(([k,c])=>k==='fill'&&c==='#8cf7ae'))
    const blink=draw.some(([k,c])=>k==='fill'&&c==='#ffbe4e')
    assert.equal(blink,(sim.time*1.5+other.id*.37)%1<.5)
    if(blink)on=true
    else off=true
    assert.ok(!draw.flat().some(n=>typeof n==='number'&&!Number.isFinite(n)))
  }
  assert.ok(on&&off)
})


test('中控及状态条按同一净距选择目标，越过 215 米后保持到 260 米',()=>{
  const sim=createHighway(driverCars[0])
  const front=sim.traffic.find(v=>v.id===sim.leadId)
  assert.ok(front)
  const labels=[]
  const ctx=new Proxy({createLinearGradient(){return {addColorStop(){}}},fillText(s){labels.push(s)}},
    {get(target,key){return target[key]??(()=>{})}})
  for(const gap of [209,219,228,259,260,267]){
    front.s=sim.ego.s+gap+(front.l+sim.ego.l)/2;sim.gap=gap
    labels.length=0
    assert.equal(shownLeader(sim),gap<260?front:undefined)
    trafficDisplay(ctx,sim,false)
    assert.deepEqual(labels,gap<260?[gap+' m']:[])
  }
})

test('free driving softens sunlight at both tunnel portals and keeps the gauges independently lit',()=>{
  const read=(day,y=0,info=null)=>cabinExposure(new T.Vector3(),{day,info},y)
  assert.deepEqual(read(1).toArray(),[1,1,1])
  const dark=read(.12)
  assert.equal(dark.x,0)
  assert.ok(dark.y>0&&dark.y<.32&&dark.z>.48&&dark.z<.74)
  for(const [id,a,b] of tunnels){
    const sample=s=>read(1,8.3,{road:{id},s})
    const enter=sample(a-6),inside=sample((a+b)/2)
    assert.equal(inside.x,0)
    assert.ok(dark.y<inside.y&&inside.y<inside.z&&inside.z<enter.z)
    for(let i=1;i<=21;i++){
      const prev=sample(a-6+i-1),next=sample(a-6+i)
      assert.ok(next.x<=prev.x&&next.y<=prev.y&&prev.x-next.x<.08)
      assert.ok(next.distanceTo(sample(b+6-i))<1e-8)
    }
  }
  assert.equal(read(1,-4.8).x,0)
  assert.deepEqual(read(.12,-4.8),read(1,-4.8))
  cabinExposure(worldLight.cabinLight.value,{day:.12},0)
  syncWorldLight(false)
  assert.deepEqual(worldLight.cabinLight.value.toArray(),[1,1,1])
})

test('前挡和侧窗随直射光变化，夜间与地库仍独立保留仪表反射',()=>{
  const shade={value:.41}
  for(const car of driverCars)for(const pane of [windscreen(car,shade),sidePanes(car,shade)]){
    const {uniforms,fragmentShader}=pane.material
    assert.equal(uniforms.outside,worldLight.outdoorEnv)
    assert.equal(uniforms.cabinLight,worldLight.cabinLight)
    assert.equal(uniforms.shade,shade)
    assert.match(fragmentShader,/float sun=[^;]+\*outside\*cabinLight\.x;/)
    pane.geometry.dispose()
    pane.material.dispose()
  }
})

test('挡风玻璃、侧窗、车内饰件和机盖与仪表使用相同的相机相对坐标',()=>{
  for(const car of driverCars){
    const shade={value:0}
    for(const mat of [windscreen(car,shade).material,sidePanes(car,shade).material,
      trimMaterial(car),trimMaterial(car,null,true),bonnetMaterial(car)]){
      assert.match(mat.vertexShader,/modelViewMatrix\s*\*\s*vec4\(/)
      assert.doesNotMatch(mat.vertexShader,/projectionMatrix\s*\*\s*viewMatrix/)
    }
  }
})
