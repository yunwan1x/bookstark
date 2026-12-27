import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {createHighway,trafficModel} from '../src/scenes/highway/highway-sim.js'
import {fleet,credits} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Matrix4,Color,Vector3,Scene,Raycaster,Mesh,MeshBasicMaterial,DoubleSide,PerspectiveCamera}=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {trafficExposure}=await import('../src/scenes/free/traffic-view.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {streetBody}=await import('../src/scenes/city/vehicle-lod.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
const {highwayLight}=await import('../src/scenes/highway/highway-light.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.0001,`${a} expected ${b}`)
function vehicle(id,type,s){
  const truck=type==='truck'
  return {id,type,s,opposite:false,l:truck?11.8:4.85,w:truck?2.5:1.88,
    x:3.75,z:-s,yaw:.13,v:24,signal:-1,brake:true}
}
function setup(t,...traffic){
  const group=makeHighwayTraffic(),sim={ego:{s:0},traffic,time:0}
  const obj=name=>group.getObjectByName(name),update=()=>group.userData.update(sim)
  update()
  t.after(()=>group.userData.dispose())
  return {sim,group,obj,update}
}

test('自由行驶中每辆车按自己的洞口位置受光，近远模型和镜面裁剪保持一致',t=>{
  const road={kind:'highway',id:'G3'}
  const day=1,night=.12
  const parked={...vehicle(7,'car',24),parked:true,x:58}
  const passing={...vehicle(14,'car',25),road,local:700}
  const truck={...vehicle(20,'truck',37),road:{...road,id:'G3south'},local:5300}
  const sim={city:true,ego:{s:0,x:0,z:0},traffic:[parked,passing,truck],time:0,day}
  const fleet=makeHighwayTraffic(null,0,{},null,undefined,undefined,trafficExposure)
  const views=cityVisibility(new Scene(),fleet.userData.batches)
  t.after(()=>{views.dispose();fleet.userData.dispose()})
  const update=()=>fleet.userData.update(sim)
  const near=()=>fleet.getObjectByName('Highway car 14').children[0].material.uniforms.vehicleExposure.value
  const row=name=>fleet.getObjectByName(name).geometry.attributes.trafficLight
  update()
  const shell=row('City su7')
  close(shell.getX(0),1)
  close(shell.getX(1),.47)
  close(near(),shell.getX(1))
  close(row('Truck LOD 2').getX(0),.47)
  close(row('Truck wheel').getX(9),.47)
  const camera=new PerspectiveCamera(50,1,.1,100)
  views.begin(camera)
  close(row('City su7 (view)').getX(0),.47)
  close(shell.getX(0),1)
  views.end()
  sim.day=night
  update()
  close(shell.getX(0),.15+.85*night)
  close(near(),.47)
  passing.local=564
  update()
  assert.ok(near()>shell.getX(0)&&near()<.47)
  close(shell.getX(1),near())
  passing.local=1100
  update()
  close(near(),shell.getX(0))
  const ordinary=setup(t,vehicle(7,'car',15),vehicle(14,'car',100))
  assert.ok(!ordinary.obj('Highway car 7').children[0].material.uniforms.vehicleExposure)
  assert.ok(!ordinary.obj('Car LOD 1 su7').geometry.attributes.trafficLight)
})

test('近处使用现有真车模型，前后轴同向滚动，左右灯和制动跟随模拟时钟',t=>{
  const v=vehicle(7,'car',12)
  const {sim,obj,update}=setup(t,v)
  const car=obj('Highway car 7'),material=car.children[0].material
  assert.ok(car.children[0].geometry.attributes.position.count>5000)
  close(car.position.x,v.x)
  close(car.position.z,v.z)
  close(car.rotation.y,-v.yaw)
  assert.ok(car.getObjectByName('Wheel contact'))
  assert.ok(car.children[0].castShadow)
  assert.ok(material.uniforms.id.value>=32)
  const {left,right,rearLeft,rearRight}=car.userData
  assert.equal(material.uniforms.trafficBlink.value,0)
  sim.time=1/3
  v.s+=.12
  update()
  assert.equal(material.uniforms.trafficBlink.value,-1)
  assert.equal(material.uniforms.signalState.value.y,1)
  for(const w of [left,right,rearLeft,rearRight])close(w.rotation.x,-v.s/fleet[0].tireRadius%(Math.PI*2))
  v.signal=1;v.brake=false
  update()
  assert.equal(material.uniforms.trafficBlink.value,1)
  assert.equal(material.uniforms.signalState.value.y,0)
  v.opposite=true;v.s=-12;v.yaw+=Math.PI
  update()
  close(car.rotation.y,-v.yaw)
  close(left.rotation.x,-12/fleet[0].tireRadius%(Math.PI*2))
})

test('货车前单后双共十个轮胎，轮毂以轴心转动、灯具和车牌按实例独立',t=>{
  const a=vehicle(1,'truck',25),b=vehicle(2,'truck',-46)
  b.signal=1;b.brake=false;b.yaw=Math.PI;b.opposite=true
  const {sim,obj,update}=setup(t,a,b)
  const body=obj('Truck LOD 2'),wheel=obj('Truck wheel')
  assert.equal(body.count,2)
  assert.equal(wheel.count,20)
  assert.equal(obj('Traffic contact').count,2)
  const state=body.geometry.attributes.trafficState
  assert.deepEqual([...state.array.slice(0,8)],[-1,1,1,0,0,0,2,0])
  const matrix=new Matrix4()
  for(let i=0;i<wheel.count;i++){
    wheel.getMatrixAt(i,matrix)
    const centre=new Vector3().setFromMatrixPosition(matrix)
    close(centre.y,.51)
    close(matrix.determinant(),1)
    const vehicle=i<10?a:b
    body.getMatrixAt(i<10?0:1,matrix)
    centre.applyMatrix4(matrix.invert())
    assert.ok([.724,1.064].some(x=>Math.abs(x-Math.abs(centre.x))<.0001))
    assert.ok([-4.35,3.22,4.64].some(z=>Math.abs(z-centre.z)<.0001))
  }
  const front=new Matrix4()
  wheel.getMatrixAt(1,front)
  a.s+=.51
  sim.time=1/3
  update()
  assert.deepEqual([...state.array.slice(0,8)],[0,1,1,0,1,0,2,0])
  wheel.getMatrixAt(1,matrix)
  const rotation=front.invert().multiply(matrix)
  close(rotation.elements[5],Math.cos(-1))
  close(rotation.elements[6],Math.sin(-1))
})

test('前方与后视镜使用同一距离分级，转场保留车辆颜色且不会重复出现',t=>{
  const a=vehicle(7,'car',300),b=vehicle(1,'truck',-300)
  const {obj,update}=setup(t,a,b)
  const color=new Color()
  const level=i=>obj('Car LOD '+i+' su7')
  level(0).getColorAt(0,color)
  for(const [s,car,truck] of [[300,0,0],[140,1,1],[78,1,2],[57,2,2],[56,2,2],[77,1,2],[-56,2,2],[-240,0,0]]){
    a.s=s;a.z=-s;b.s=-s;b.z=s
    update()
    for(const lod of [0,1,2]){
      assert.equal(obj('Truck LOD '+lod).count,+(truck===lod))
      if(lod<2)assert.equal((level(lod)?.count??0),+(car===lod))
    }
    const c=new Color()
    assert.equal(!!obj('Highway car 7'),car===2)
    if(car===2)c.copy(obj('Highway car 7').children[0].material.uniforms.paint.value)
    else level(car).getColorAt(0,c)
    close(c.r,color.r);close(c.g,color.g);close(c.b,color.b)
  }
})

test('货车在双投影大灯、日光阴影与环境反射开启时不超过 WebGL2 的 16 个纹理单元',t=>{
  const {obj}=setup(t,vehicle(1,'truck',23))
  const shader={vertexShader:'#include <color_vertex>',fragmentShader:'#include <emissivemap_fragment>',uniforms:{}}
  obj('Truck LOD 2').material.onBeforeCompile(shader)
  const maps=Array.from(shader.fragmentShader.matchAll(/uniform sampler(?:Cube|2D) ([^;]+);/g),m=>m[1].split(',')).flat()
  assert.ok(maps.includes('truckPanels'))
  for(const name of maps)assert.ok(shader.uniforms[name],name)
  assert.ok(maps.length+2+3+1<=16)
  assert.match(shader.fragmentShader,/panelColor\(vec2\(1\.,0\.\),q\)/)
})

test('自由行驶预热覆盖小区出口和校门口的两种近车车漆，复用程序直至离场',()=>{
  const group=makeHighwayTraffic(null,0,{},null,undefined,undefined,trafficExposure)
  const before=group.children.slice(),models=group.userData.prepareCars()
  assert.equal(group.userData.prepareCars(),models)
  assert.equal(models.children.length,2)
  assert.deepEqual(group.children,before)
  const released=[],used=new Set()
  for(const {material} of models.children)material.addEventListener('dispose',()=>released.push(material))
  const sim={ego:{s:0},time:0,traffic:[vehicle(377,'car',5),vehicle(371,'car',12)]}
  group.userData.update(sim)
  for(const v of sim.traffic){
    const actual=group.getObjectByName('Highway car '+v.id).children[0].material
    const warm=models.children.find(({material:m})=>JSON.stringify(m.defines)===JSON.stringify(actual.defines))
    assert.ok(warm)
    used.add(warm.material)
    assert.ok(warm.material.uniforms.vehicleExposure)
    for(const key of ['vertexShader','fragmentShader','fog','alphaToCoverage'])assert.equal(warm.material[key],actual[key])
  }
  assert.equal(used.size,2)
  group.userData.update({...sim,traffic:[]})
  assert.equal(released.length,0)
  group.userData.dispose()
  assert.equal(released.length,2)
  assert.deepEqual(new Set(released),used)
})

test('预热材质不添加假车，离开公路时释放预热及共用阴影资源',()=>{
  const group=makeHighwayTraffic(),maps=new Set(),released=[]
  const before=group.children.slice()
  const models=group.userData.prepare({initTexture:t=>maps.add(t)})
  assert.deepEqual(group.children,before)
  assert.ok(models.children.length>0)
  assert.equal(maps.size,5)
  for(const {material} of models.children)material.addEventListener('dispose',()=>released.push(material))
  group.userData.update({ego:{s:0},time:0,traffic:[vehicle(7,'car',5),vehicle(14,'car',14)]})
  const depth=id=>group.getObjectByName('Highway car '+id).children[0].customDepthMaterial
  assert.ok(depth(7)?.isMeshDepthMaterial)
  assert.equal(depth(7),depth(14))
  depth(7).addEventListener('dispose',()=>released.push('depth'))
  group.userData.dispose()
  assert.equal(released.length,models.children.length+1)
  assert.ok(released.includes('depth'))
})
test('城市和高速简模从后方看仍有可见的左右灯面，不能埋进车壳',t=>{
  const {group,obj,sim}=setup(t)
  const material=new MeshBasicMaterial({side:DoubleSide})
  t.after(()=>material.dispose())
  for(const [model,range,x,name] of [['m03',35,-3.6,'City '],['su7',60,0,'Car LOD 1 '],['et5',215,0,'Car LOD 0 ']]){
    const id=Array.from({length:7},(_,i)=>i).find(i=>trafficModel(i).id===model)
    const spec=trafficModel(id)
    sim.city=model==='m03'
    sim.ego.x=sim.ego.z=0
    sim.traffic=[vehicle(id,'car',range)]
    group.userData.update(sim,null,832)
    // Check the first surface from a following car. Counting lamp vertices
    // alone would miss a protruding boot lid covering the lenses.
    const shell=new Mesh(obj(name+model).geometry,material)
    const ray=new Raycaster(),eye=new Vector3(x,1.22,range),aim=new Vector3()
    const {index,attributes:{position,surface}}=shell.geometry
    const sides=[0,0],a=new Vector3(),b=new Vector3(),c=new Vector3()
    for(let i=0;i<index.count;i+=3){
      if(surface.getX(index.getX(i))!==5)continue
      a.fromBufferAttribute(position,index.getX(i))
      b.fromBufferAttribute(position,index.getX(i+1))
      c.fromBufferAttribute(position,index.getX(i+2))
      const centre=aim.copy(a).add(b).add(c).divideScalar(3)
      if(centre.z<.35*spec.l||centre.y<.40*spec.h||Math.abs(centre.x)<.338*spec.w)continue
      ray.set(eye,centre.sub(eye).normalize())
      const hit=ray.intersectObject(shell,false)[0]
      if(hit&&surface.getX(hit.face.a)===5)sides[+(hit.point.x>0)]++
    }
    assert.ok(Math.min(...sides)>0,model+' indicators '+sides)
  }
})
test('远车按画幅适配，近车和下车检查保持完整细节',t=>{
  const a=vehicle(7,'car',60),b=vehicle(14,'car',18)
  const {sim,group,obj}=setup(t,a,b)
  const nearBody=obj('Highway car 14')
  assert.ok(obj('Highway car 7'))
  group.userData.update(sim,null,840)
  assert.equal(obj('Highway car 7'),undefined)
  assert.equal(obj('Car LOD 1 su7').count,1)
  assert.equal(obj('Highway car 14'),nearBody)
  a.s=35;a.z=-35
  group.userData.update(sim,null,840)
  const fade=obj('Highway car 7').children[0].material.uniforms.trafficMix.value
  assert.ok(fade>0&&fade<1)
  close(obj('Car LOD 1 su7').geometry.attributes.trafficState.getW(0),fade)
  a.s=50;a.z=-50
  group.userData.update(sim,{x:0,z:0},840)
  assert.ok(obj('Highway car 7'))
})

test('接近与驶离的交接区使用互补像素，车牌颜色和接地阴影不会双绘',t=>{
  const v=vehicle(7,'car',80)
  const {update,obj}=setup(t,v)
  for(const s of [75,72,67,63,58.1,-58.1,-65,-73,-75]){
    v.s=s;v.z=-s
    update()
    const near=obj('Highway car 7').children[0].material.uniforms.trafficMix.value
    const proxy=obj('Car LOD 1 su7')
    close(near,(76-Math.abs(s))/18)
    close(near+1-proxy.geometry.attributes.trafficState.getW(0),1)
    assert.ok(proxy.geometry.attributes.trafficState.getZ(0)>=32)
    assert.ok(obj('Highway car 7').children[0].material.uniforms.id.value>=32)
    assert.equal(obj('Traffic contact').count,0)
    assert.equal(proxy.count,1)
  }
})

test('驶离与卸载时释放私有材质，保留共用车牌、车身、车轮和接地阴影',t=>{
  const other=vehicle(14,'car',14)
  const {sim,obj,update}=setup(t,vehicle(7,'car',5),other)
  const car=obj('Highway car 7'),remaining=obj('Highway car 14')
  assert.equal(car.children[1].geometry,remaining.children[1].geometry)
  assert.notEqual(car.children[0].material,remaining.children[0].material)
  const seen=[]
  function watch(resource,key){resource.addEventListener('dispose',()=>seen.push(key))}
  watch(car.children[0].geometry,'body')
  watch(car.children[0].material,'finish')
  watch(car.children[1].geometry,'plate')
  watch(car.userData.left.geometry,'wheel')
  watch(car.getObjectByName('Wheel contact').material,'shadow')
  watch(remaining.children[0].material,'other')
  sim.traffic=[other]
  update()
  assert.deepEqual(seen,['finish'])
  assert.ok(remaining.visible)
  assert.equal(obj('Highway car 7'),undefined)
  watch(obj('Truck LOD 2').geometry,'cargo')
  watch(obj('Truck wheel').material,'common')
  t.after(()=>assert.deepEqual(seen,['finish','other','cargo','common']))
})

test('长途客车与四轴货车按轮位滚动，转向桥和双胎分开，远景收起玻璃和轮组',t=>{
  const coach={...vehicle(5,'truck',26),heavy:'coach',yaw:0,steerCurve:.047}
  const stake={...vehicle(7,'truck',46),heavy:'stake',yaw:0,steerCurve:.047}
  const {obj,update}=setup(t,coach,stake)
  const wheels=obj('Truck wheel'),mat=new Matrix4()
  assert.equal(wheels.count,6+12)
  const loc=(i,v)=>{
    wheels.getMatrixAt(i,mat)
    close(mat.elements[13],.51)
    return [mat.elements[14]+v.s,Math.abs(mat.elements[2])]
  }
  const expected=[-3.38,-3.38,2.67,2.67,2.67,2.67,-4.35,-4.35,-2.25,-2.25,
    2.25,2.25,2.25,2.25,3.6,3.6,3.6,3.6]
  const turn=expected.map((z,i)=>{
    const [actual,sine]=loc(i,i<6?coach:stake)
    close(actual,z)
    if(z>0)close(sine,0)
    else assert.ok(sine>.1)
    return sine
  })
  assert.ok(turn[6]>turn[8])
  const glass=obj('Coach glazing'),body=obj('Intercity coach LOD 2')
  assert.ok(glass.visible&&glass.material.transparent)
  assert.deepEqual(glass.instanceMatrix.array,body.instanceMatrix.array)
  assert.equal(body.geometry.attributes.trafficState.getY(0),1)
  for(const d of [130,260]){
    coach.s=stake.s=d
    update()
    assert.equal(glass.count+wheels.count,0)
    for(const key of ['Stake truck','Intercity coach']){
      const mesh=obj(key+' LOD '+(d>210?0:1))
      assert.equal(mesh.count,1)
      assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
    }
  }
})

test('客货车玻璃与车身同步明暗和淡出，服务区停放保留号牌、切断行车灯',t=>{
  const group=makeHighwayTraffic(null,0,{},null,undefined,undefined,trafficExposure)
  t.after(()=>group.userData.dispose())
  const traffic=['coach','stake'].map((heavy,i)=>({
    ...vehicle(35+i,'truck',18),heavy,x:0,truckRange:18,parked:true,visibility:.76
  }))
  const sim={city:true,ego:{x:0,z:0},traffic,day:.12,time:0}
  group.userData.update(sim)
  const glass=group.getObjectByName('Coach glazing'),cab=group.getObjectByName('Stake glazing')
  assert.equal(glass.material,cab.material)
  for(const [i,mesh] of [glass,cab].entries()){
    const body=group.getObjectByName((i?'Stake truck':'Intercity coach')+' LOD 2')
    assert.equal(mesh.count,1)
    for(const piece of [mesh,body]){
      const {trafficLight,trafficState}=piece.geometry.attributes
      close(trafficLight.getX(0),trafficExposure(traffic[i],.12))
      close(trafficState.getW(0),-.24)
      assert.equal(trafficState.getZ(0),67+i)
    }
    assert.ok(mesh.geometry.attributes.normal.array.every(Number.isFinite))
  }
  for(const v of traffic){v.parked=false;v.visibility=1}
  sim.day=1
  group.userData.update(sim)
  for(const [i,mesh] of [glass,cab].entries()){
    close(mesh.geometry.attributes.trafficLight.getX(0),1)
    assert.equal(mesh.geometry.attributes.trafficState.getZ(0),3+i)
  }
})

test('服务区客货车中景钢轮沿本轴采样轮毂，侧面底板与后梁不穿出车板',t=>{
  const coach={...vehicle(5,'truck',32),heavy:'coach',parked:true,truckRange:18}
  const stake={...vehicle(7,'truck',36),heavy:'stake',parked:true,truckRange:18}
  const {obj}=setup(t,coach,stake)
  for(const [key,n] of [['Intercity coach',4],['Stake truck',8]]){
    const {position:p,trafficPart:part,uv}=obj(key+' LOD 1').geometry.attributes
    const centres=new Set()
    for(let i=0;i<p.count;i++){
      if(part.getX(i)!==9)continue
      const dx=uv.getX(i)*1254-738,dy=(1-uv.getY(i))*1254-1032
      assert.ok(Math.hypot(dx,dy)<207)
      if(Math.hypot(dx,dy)<.01)centres.add([p.getX(i),p.getZ(i)].join(','))
    }
    assert.equal(centres.size,n)
  }
  const {position:p,trafficPart:part}=obj('Stake truck LOD 1').geometry.attributes
  let deck=0
  for(let i=0;i<p.count;i++){
    if(part.getX(i)!==1||Math.abs(Math.abs(p.getY(i)-1.235)-.0615)>.0001)continue
    deck++
    assert.ok(p.getZ(i)<5.925)
    assert.ok(Math.abs(p.getX(i))<1.244)
  }
  assert.equal(deck,24)
})

test('十分钟连续巡航抽查，远近车辆无遗漏、无残影、实例容量有效',t=>{
  const flow=makeHighwayTraffic(),sim=createHighway(fleet[0])
  t.after(()=>flow.userData.dispose())
  for(let i=0;i<600;i++){
    sim.tick(1)
    flow.userData.update(sim)
    let n=0
    for(const obj of flow.children){
      if(!obj.isInstancedMesh){n++;continue}
      assert.ok(obj.count<=obj.instanceMatrix.count)
      assert.equal(obj.visible,obj.count>0)
      if(obj.name==='Coach glazing'||obj.name==='Stake glazing'){
        const name=obj.name==='Coach glazing'?'Intercity coach':'Stake truck'
        assert.equal(obj.count,flow.getObjectByName(name+' LOD 2').count)
        continue
      }
      if(obj.name==='Truck wheel'||obj.name==='Traffic contact')continue
      for(let j=0;j<obj.count;j++)if(!obj.geometry.attributes.trafficState.getW(j))n++
    }
    assert.equal(n,sim.traffic.length)
  }
})

test('每个活动批次上传实例前缀：扩容、缩短、重排及隔帧消费不会留下旧车',t=>{
  const vehicles=[vehicle(2,'truck',30),vehicle(3,'truck',120),vehicle(4,'truck',290),
    vehicle(5,'car',140),vehicle(6,'car',270)]
  const {sim,group,update}=setup(t,...vehicles)
  const batches=group.children.filter(o=>o.isInstancedMesh)
  assert.equal(batches.length,7)
  const attrs=m=>[m.instanceMatrix,m.instanceColor,m.geometry.attributes.trafficState].filter(Boolean)
  const state=new Map()
  let capacity=0,active=0
  for(const m of batches){
    assert.ok(m.count>0,m.name)
    for(const a of attrs(m)){
      const n=m.count*a.itemSize
      assert.deepEqual(a.updateRanges,[{start:0,count:n}])
      capacity+=a.array.byteLength;active+=n*a.array.BYTES_PER_ELEMENT
      // Three's initial allocation (also after context restore) uses the
      // whole typed array; only subsequent subData updates use ranges.
      state.set(a,{copy:a.array.slice(),version:a.version});a.clearUpdateRanges()
    }
  }
  assert.ok(active>0&&active<capacity/2)
  function flush(){
    for(const m of batches)for(const a of attrs(m)){
      const record=state.get(a),n=m.count*a.itemSize
      if(!m.visible)continue
      assert.ok(record.version<a.version,m.name)
      assert.deepEqual(a.updateRanges,[{start:0,count:n}])
      record.copy.set(a.array.subarray(0,n),0)
      assert.deepEqual(record.copy.subarray(0,n),a.array.subarray(0,n))
      a.clearUpdateRanges();record.version=a.version
    }
  }
  const truck=vehicles[0]
  for(let i=0;i<3;i++){
    sim.traffic=[...vehicles].reverse().map(v=>({...v,x:v.x+1+i,brake:!v.brake}))
    sim.traffic.push({...truck,id:35,s:37,z:-37})
    update()
  }
  flush()
  sim.traffic=[];update()
  for(const m of batches)for(const a of attrs(m)){
    assert.equal(m.visible,false);assert.equal(a.version,state.get(a).version)
  }
  sim.traffic=[{...truck,id:36,signal:1,brake:false}];sim.time=.4;update();flush()
})

test('停车区和车流的三档简化模型均有四处接地胎面',()=>{
  const models=new Set(Array.from({length:7},(_,i)=>trafficModel(i)))
  for(const model of models){
    const car=makeCar(model)
    for(const density of [.61,1,1.236]){
      const body=streetBody(car,model,density)
      const {position:p,surface:k}=body.attributes
      const patches=Array.from({length:4},()=>[])
      for(let i=0;i<k.count;i++)if(k.getX(i)===6&&p.getY(i)<.0001){
        assert.ok(p.getY(i)>-.0001)
        patches[+(p.getX(i)>0)+2*+(p.getZ(i)>0)].push(p.getX(i))
      }
      for(const a of patches)assert.ok(Math.max(...a)-Math.min(...a)>.12,model.id+' '+density)
      body.dispose()
    }
    car.children[0].material.dispose()
  }
})

test('自由驾驶低分辨率下中距离轿车分批绘制，近车、开门车和大客车保留近景',t=>{
  const passing=vehicle(14,'car',20),near=vehicle(21,'car',6)
  const door={...vehicle(3,'car',21),parked:true,detailRange:40,leftDoor:.7}
  const taxiId=Array.from({length:100},(_,i)=>i+4).find(id=>trafficModel(id).id==='b17')
  const taxi={...vehicle(taxiId,'car',20),taxi:true,rearDoor:.6}
  const coach={...vehicle(35,'truck',24),heavy:'coach'}
  const {group,sim,obj}=setup(t,passing,near,door,taxi,coach)
  sim.city=true
  const see=width=>group.userData.update(sim,{x:0,z:0},width)
  for(const width of [672,560]){
    see(width)
    assert.ok(!obj('Highway car 14'))
    assert.equal(obj('City su7').count,1)
    assert.ok(obj('Highway car 21'))
    for(const v of [door,taxi])assert.ok(obj('Highway car '+v.id).getObjectByName('Taxi door lining'))
    assert.equal(obj('Intercity coach LOD 2').count,1)
  }
  see(0)
  assert.ok(obj('Highway car 14'))
  assert.equal(obj('City su7').count,0)
})

test('服务区密集停放时跟随观察者挑选近车，远车保留真实车型和空座状态',t=>{
  const cars=Array.from({length:11},(_,i)=>({
    ...vehicle(13000+i,'car',400),x:109.1+i*2.9,z:-4,parked:true,detailRange:17,v:0,brake:false
  }))
  const {group,sim,obj}=setup(t,...cars)
  sim.stops={parked:cars}
  const view=x=>group.userData.update(sim,{x,z:-4})
  view(109)
  assert.ok(obj('Highway car 13000'))
  assert.equal(obj('Highway car 13000').children[0].material.uniforms.occupied.value,0)
  assert.ok(!obj('Highway car 13010'))
  const models=()=>group.userData.batches.filter(m=>/^Car LOD 1 /.test(m.name)&&m.count)
  assert.ok(models().length>=3)
  for(const mesh of models()){
    assert.ok(mesh.geometry.attributes.position.count>1000,mesh.name)
    assert.ok(mesh.geometry.attributes.trafficState.getZ(0)>=64)
  }
  view(cars[5].x)
  assert.ok(obj('Highway car 13005'))
  assert.ok(cars.filter(v=>obj('Highway car '+v.id)).length<=5)
  view(cars.at(-1).x)
  assert.ok(obj('Highway car 13010'))
  assert.ok(!obj('Highway car 13000'))
})

test('从高速光照与车流渲染入口观察服务区，曝光场景也执行邻车精度预算',t=>{
  const car=fleet.find(x=>x.id==='su7')
  const sim=createHighway(car,{practice:'service',parked:true,interchanges:true})
  sim.tick(.2)
  const scene=new Scene(),light=highwayLight(scene,{})
  t.after(()=>light.dispose())
  const row=sim.stops.parked.filter(v=>v.type==='car'&&v.offset<30)
  for(const v of [row[3],row[6],row[8]]){
    light.update(sim,v)
    assert.equal(light.exposureScene.stops,sim.stops)
    const close=row.filter(p=>scene.getObjectByName('Highway car '+p.id))
    assert.ok(close.includes(v))
    assert.ok(close.length<=4,String(close.length))
  }
})
