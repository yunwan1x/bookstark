import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {test} from 'node:test'
import {trafficModel} from '../src/scenes/highway/highway-sim.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {credits} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {streetLampLight,trafficExposure}=await import('../src/scenes/free/traffic-view.js')
const {worldLight}=await import('../src/rendering/world-light.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

const car=(id,x,z)=>({...trafficModel(id),id,type:'car',x,z,s:-z,yaw:.37})
const near=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' expected '+b)
function fleet(t,traffic){
  const sky=new T.Texture(),wind={value:new T.Vector2()}
  const group=makeHighwayTraffic(sky,.241,{},null,wind,undefined,trafficExposure)
  const sim={city:true,ego:{x:0,z:0,s:0},time:0,traffic,day:1}
  const views=cityVisibility(new T.Scene(),group.userData.batches)
  let released=false
  sky.addEventListener('dispose',()=>{released=true})
  t.after(()=>{
    views.dispose()
    group.userData.dispose()
    assert.equal(released,false,'the sky belongs to the world')
    sky.dispose()
  })
  return {sim,sky,wind,group,views,update:()=>group.userData.update(sim),obj:name=>group.getObjectByName(name)}
}

test('预热、近车、泊车及同款远车共用当日天空、风和云量，不增设反射贴图或材质批次',t=>{
  const {sim,sky,wind,group,obj,update}=fleet(t,[car(7,0,-6),{...car(14,0,-42),parked:true},car(28,4,-59)])
  const warm=group.userData.prepareCars()
  update()
  const detail=obj('Highway car 7').children[0].material,proxy=obj('City su7')
  assert.equal(proxy.count,2)
  const initial=group.userData.batches.slice()
  for(const m of [...warm.children.map(o=>o.material),detail,proxy.material]){
    assert.equal(m.defines.JOURNEY_SKY,1)
    assert.equal(m.uniforms.fleetSky.value,sky)
    assert.equal(m.uniforms.skyDrift,wind)
    assert.equal(m.uniforms.fleetRotation.value,.241)
    assert.equal(m.uniforms.vehicleCloud,worldLight.cloudCover)
  }
  wind.value.x=.14
  sim.day=.12
  sim.traffic[0].brake=true
  update()
  assert.equal(detail.uniforms.signalState.value.y,1)
  near(proxy.geometry.attributes.trafficLight.getX(1),detail.uniforms.vehicleExposure.value)
  assert.equal(proxy.material.uniforms.skyDrift.value.x,.14)
  assert.deepEqual(group.userData.batches,initial)
  const solo=makeHighwayTraffic()
  t.after(()=>solo.userData.dispose())
  solo.userData.update(sim)
  assert.equal(solo.getObjectByName('Highway car 7').children[0].material.uniforms.fleetSky,undefined)
})

test('横坡与缩放下的四轮接地点和真车轮心一致，镜面压缩与货车换行不继承别车阴影',t=>{
  const vehicles=Array.from({length:7},(_,i)=>({...car(i,i?0:48,-8),gradeAngle:.09,bankAngle:-.08,
    y:.7,w:1.91,l:4.71,detailRange:65}))
  const {sim,obj,update,views}=fleet(t,vehicles)
  update()
  const wheels=vehicles.map(v=>{
    const body=obj('Highway car '+v.id)
    body.updateMatrix()
    return ['left','right','rearLeft','rearRight'].map(name=>{
      const wheel=body.userData[name].position
      return new T.Vector3(wheel.x,.012,wheel.z).applyMatrix4(body.matrix)
    })
  })
  for(const v of vehicles)v.detailRange=1
  update()
  const shadow=obj('Traffic contact'),state=shadow.geometry.attributes.trafficState
  assert.equal(shadow.count,vehicles.length)
  assert.equal(state.array.byteLength,192*16)
  for(const [i,row] of wheels.entries()){
    const matrix=new T.Matrix4()
    shadow.getMatrixAt(i,matrix)
    for(const [j,w] of row.entries()){
      const x=j<2?state.getX(i):state.getZ(i),z=j<2?state.getY(i):state.getW(i)
      near(new T.Vector3(j%2?x:-x,0,z).applyMatrix4(matrix).distanceTo(w),0)
    }
  }
  views.begin(new T.PerspectiveCamera(50,1,.1,100))
  const clipped=obj('Traffic contact (view)')
  assert.equal(clipped.count,6)
  assert.deepEqual(clipped.geometry.attributes.trafficState.array.slice(0,24),state.array.slice(4,28))
  views.end()
  sim.traffic=[{...vehicles[0],type:'truck',w:2.5,l:11.8}]
  update()
  assert.deepEqual([...state.array.slice(0,4)],[0,0,0,0])
  assert.deepEqual(state.updateRanges,[{start:0,count:4}])
})

test('灯下近远车过渡与后视镜的光照方向同步，白昼和远处跳过查询且清空夜间残留',t=>{
  const {sim,group,views,obj,update}=fleet(t,[car(14,112,-26),car(7,0,-26)])
  const light=streetLampLight([{furniture:[{lamp:true,p:{x:4.72,y:0,z:-26,yaw:0},side:1}]}])
  let calls=0
  group.userData.streetLampLight=(...args)=>{calls++;light(...args)}
  update()
  assert.equal(calls,0)
  sim.day=.02
  update()
  assert.equal(calls,1)
  const source=obj('City su7').geometry.attributes.trafficLight
  const lamp=obj('Highway car 7').children[0].material.uniforms.vehicleLamp.value
  assert.ok(lamp.x>0&&lamp.y>lamp.x)
  near(lamp.z,0)
  near(lamp.x,source.getY(1));near(lamp.y,source.getZ(1))
  views.begin(new T.PerspectiveCamera(50,1,.1,140))
  const copy=obj('City su7 (view)').geometry.attributes.trafficLight
  assert.deepEqual(copy.array.slice(0,4),source.array.slice(4,8))
  views.end()
  sim.day=.72
  update()
  assert.equal(calls,1)
  assert.equal(lamp.length(),0)
  assert.deepEqual([...source.array.slice(5,8)],[0,0,0])
})

test('真实街网的灯位覆盖车道而非树木，胡同、弯道和跨层区域按各自光斑取光',t=>{
  const net=makeNetwork()
  configureStreets(net,11)
  const light=streetLampLight(net.roads),out=new T.Vector3()
  let tested=0
  for(const r of net.roads)for(const {lamp,p,side} of r.furniture??[]){
    if(!lamp||r.kind==='highway')continue
    const span=side*(r.kind==='alley'?1.37:2.72)
    const v={x:p.x-span*Math.cos(p.yaw),y:p.y,z:p.z-span*Math.sin(p.yaw)}
    light(v,out.set(0,0,0),1)
    assert.ok(out.y>=.99999,r.id)
    tested++
  }
  assert.ok(tested>100)
  t.diagnostic(tested+' indexed street lamps')
  const isolated=streetLampLight([{kind:'alley',furniture:[
    {lamp:true,p:{x:-16.2,y:4,z:1.37,yaw:Math.PI/2},side:1},
    {lamp:false,p:{x:18,y:0,z:0,yaw:0},side:1}
  ]}])
  const intensity=(x,y,z)=>{isolated({x,y,z},out.set(0,0,0),1);return out.y}
  assert.ok(intensity(-15,4,0)>0)
  assert.equal(intensity(-16,0,0),0)
  assert.equal(intensity(-16,4,5),0)
  assert.equal(intensity(18,0,0),0)
})

test('夜间五款迎面车近远灯罩均可直视，驻车熄灯独立于刹车和转向',t=>{
  const vehicles=[1,3,4,5,7].map(id=>car(id,0,-26))
  const {sim,obj,update}=fleet(t,vehicles)
  sim.day=.08
  update()
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  t.after(()=>material.dispose())
  const eye=new T.Vector3(),ray=new T.Raycaster(),ahead=new T.Vector3(0,0,1)
  for(const v of vehicles){
    const detail=obj('Highway car '+v.id).children[0],proxy=obj('City '+trafficModel(v.id).id)
    assert.equal(detail.material.uniforms.occupied.value,1)
    assert.ok(proxy.geometry.attributes.trafficState.getZ(0)<64)
    for(const geom of [detail.geometry,proxy.geometry]){
      const shell=new T.Mesh(geom,material)
      for(const side of [-1,1]){
        let visible=false
        for(const y of [.445,.46,.48,.41,.5,.54]){
          ray.set(eye.set(side*.357*v.w,y*v.h,-5),ahead)
          const hit=ray.intersectObject(shell,false)[0]
          if(!hit||hit.point.z>-.33*v.l)continue
          const kind=geom.attributes.surface.getX(hit.face.a)
          if(kind===4||kind>=10&&kind<=12){visible=true;break}
        }
        assert.ok(visible,proxy.name+' '+side)
      }
    }
    v.parked=true
    v.brake=true
    v.signal=1
  }
  update()
  for(const v of vehicles){
    const detail=obj('Highway car '+v.id).children[0].material.uniforms
    const state=obj('City '+trafficModel(v.id).id).geometry.attributes.trafficState
    assert.equal(detail.occupied.value,0)
    assert.ok(state.getZ(0)>=64)
    assert.equal(detail.signalState.value.y,1)
    assert.equal(state.getY(0),1)
    assert.equal(detail.trafficBlink.value,state.getX(0))
  }
})

test('邻车雨刷不同相，停车不扫，进隧道收完当前行程，离开近景后不留残影',t=>{
  const a=car(9,0,-6),b=car(15,3,-8),parked={...car(13,-3,-7),parked:true}
  const {sim,update,obj,group}=fleet(t,[a,b,parked])
  const warm=group.userData.prepareCars()
  sim.weather='rain'
  sim.underRoof=v=>v.covered
  update()
  const body=v=>obj('Highway car '+v.id).children[0].material
  const water=v=>body(v).uniforms.trafficWater.value
  assert.ok(warm.children.some(c=>c.material.fragmentShader===body(a).fragmentShader))
  assert.ok(body(a).defines.PASSING_CABIN)
  assert.ok(body(a).fragmentShader.includes('source+=trafficWater.y*trafficWater.z'))
  assert.match(body(a).fragmentShader,/gl_FragColor.rgb=passingScreen/)
  const range=[1,0]
  let different=false,selected=false
  for(let i=0;i<162;i++){
    sim.time=i/40
    update()
    const stroke=water(a).x
    range[0]=Math.min(range[0],stroke)
    range[1]=Math.max(range[1],stroke)
    different||=Math.abs(water(b).x-stroke)>.25
    assert.deepEqual(water(parked).toArray(),[0,1,1,0])
    if(!selected&&stroke>.6){
      selected=true
      const sample=water(a).clone()
      update()
      assert.deepEqual(sample,water(a))
      a.covered=true
      update()
      assert.equal(water(a).x,stroke)
      assert.equal(water(a).y,0)
      sim.time+=1.3
      update()
      assert.deepEqual(water(a).toArray(),[0,0,0,0])
      a.covered=false
    }
  }
  assert.ok(different&&selected)
  assert.ok(range[0]===0&&range[1]>.998)
  sim.weather='wet'
  sim.time+=2
  update()
  assert.deepEqual(water(b).toArray(),[0,.38,1,0])
  sim.weather='clear'
  update()
  assert.deepEqual(water(a).toArray(),[0,0,0,0])
  a.z=-59
  update()
  assert.equal(obj('City songplus').material.uniforms.trafficWater,undefined)
})

test('车轮相位、左右转角和后座乘客跨近中景连续，镜面压缩同步行程',t=>{
  const hidden=car(14,112,-26)
  const a={...car(7,0,-26),travel:1234.7,turnTravel:-2.17,steerCurve:.106,w:1.91,l:4.85}
  const b={...car(28,2,-25),travel:-7.2,turnTravel:1.98,steerCurve:-.119}
  const taxi={...car(3,-2,-25),taxi:true,fare:true,parked:true,travel:3.7}
  const {sim,views,obj,update}=fleet(t,[hidden,a,b,taxi])
  const check=(name,vehicles)=>{
    const batch=obj(name),spin=batch.geometry.attributes.trafficSpin
    const {streetHub}=batch.material.uniforms
    const hub=streetHub.value
    assert.equal(batch.count,vehicles.length)
    assert.equal(hub.x,obj('City su7').geometry.userData.wheelStart)
    assert.ok(hub.x>0&&hub.x<batch.geometry.attributes.position.count)
    assert.ok(batch.material.vertexShader.includes('gl_VertexID>=int(streetHub.x)'))
    for(const [i,v] of vehicles.entries()){
      const detail=obj('Highway car '+v.id).userData
      for(const [key,half] of [['left',-hub.y],['right',hub.y],['rearLeft',-hub.z],['rearRight',hub.z]]){
        const actual=spin.getX(i)+spin.getY(i)*half
        near(Math.sin(actual),Math.sin(detail[key].rotation.x))
        near(Math.cos(actual),Math.cos(detail[key].rotation.x))
        near(key==='left'?spin.getZ(i):key==='right'?spin.getW(i):0,detail[key].rotation.y)
      }
    }
    return spin
  }
  update()
  const batch=obj('City su7'),spin=batch.geometry.attributes.trafficSpin
  assert.ok(batch.material.fragmentShader.includes('fleetNormal*(vec3(sign(p.x)'))
  assert.deepEqual(spin.updateRanges,[{start:0,count:12}])
  views.begin(new T.PerspectiveCamera(50,1,.1,150))
  const compact=check('City su7 (view)',[a,b])
  assert.deepEqual(compact.array.slice(0,8),spin.array.slice(4,12))
  assert.notEqual(compact.array,spin.array)
  views.end()
  const cab=obj('City '+trafficModel(taxi.id).id)
  const state=cab.geometry.attributes.trafficState
  assert.equal(obj('Highway car '+taxi.id).children[0].material.uniforms.occupied.value,2)
  assert.equal(Math.floor(state.getZ(0)/64),2)
  const plate=state.getZ(0)%64
  taxi.fare=false
  b.steerCurve=0
  b.travel+=.142
  sim.traffic=[b,a,taxi]
  update()
  assert.equal(state.getZ(0),plate)
  assert.equal(check('City su7',[b,a]),spin)
  assert.deepEqual(spin.updateRanges,[{start:0,count:8}])
  a.z=-142;b.z=-132;a.s=142;b.s=132
  sim.city=false
  update()
  const middle=obj('Car LOD 1 su7').geometry.attributes.trafficSpin
  assert.deepEqual(middle.array.slice(0,8),spin.array.slice(0,8))
  a.z=-248;b.z=-254;a.s=248;b.s=254
  update()
  const far=obj('Car LOD 0 su7').geometry.attributes.trafficSpin
  assert.deepEqual(far.array.slice(0,8),middle.array.slice(0,8))
})

test('跟车切换近景、批量车壳和镜中车时使用同一对投影与遮挡深度',t=>{
  const {sim,obj,views,update}=fleet(t,[car(7,0,-8),car(14,0,-43),car(28,108,-43)])
  sim.day=.12
  update()
  const close=obj('Highway car 7').children[0].material,far=obj('City su7').material
  views.begin(new T.PerspectiveCamera(55,1,.1,120))
  try{
    const view=obj('City su7 (view)').material
    for(const m of [close,far,view]){
      assert.ok(m.lights)
      for(const key of ['spotLights','spotLightMatrix','spotLightMap','spotLightShadows'])
        assert.ok(Array.isArray(m.uniforms[key].value))
      assert.equal(m.fragmentShader.match(/beamBounce\(p,/g)?.length,1)
      assert.ok(m.fragmentShader.includes('doorReturns(c,pos)'))
      assert.ok(!m.fragmentShader.includes('joint*panels'),'generic door cut duplicates the mesh')
      for(const i of [0,1]){
        for(const key of ['direction','coneCos','penumbraCos']){
          assert.ok(key in T.UniformsLib.lights.spotLights.properties)
          assert.ok(m.fragmentShader.includes('spotLights['+i+'].'+key))
        }
        assert.ok(m.fragmentShader.includes('beam*=smoothstep(spotLights['+i+'].coneCos'))
      }
      for(const i of [0,1])for(const key of ['spotLightMap','spotShadowMap','spotLightMatrix'])
        assert.ok(m.fragmentShader.includes(key+'['+i+']'))
    }
    assert.equal(view,far)
    assert.notEqual(close.uniforms.spotLights,far.uniforms.spotLights)
    assert.equal(T.UniformsLib.lights.spotLights.value.length,0)
  }finally{views.end()}
})
