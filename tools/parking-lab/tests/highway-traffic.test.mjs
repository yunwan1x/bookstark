import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {fleet,credits} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {Matrix4,Color,Vector3}=await import('three')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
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
  obj('Car LOD 0').getColorAt(0,color)
  for(const [s,car,truck] of [[300,0,0],[140,1,1],[78,1,2],[57,2,2],[56,2,2],[77,1,2],[-56,2,2],[-240,0,0]]){
    a.s=s;a.z=-s;b.s=-s;b.z=s
    update()
    for(const lod of [0,1,2]){
      assert.equal(obj('Truck LOD '+lod).count,+(truck===lod))
      if(lod<2)assert.equal(obj('Car LOD '+lod).count,+(car===lod))
    }
    const c=new Color()
    assert.equal(!!obj('Highway car 7'),car===2)
    if(car===2)c.copy(obj('Highway car 7').children[0].material.uniforms.paint.value)
    else obj('Car LOD '+car).getColorAt(0,c)
    close(c.r,color.r);close(c.g,color.g);close(c.b,color.b)
  }
})

test('接近与驶离的交接区使用互补像素，车牌颜色和接地阴影不会双绘',t=>{
  const v=vehicle(7,'car',80)
  const {update,obj}=setup(t,v)
  for(const s of [75,72,67,63,58.1,-58.1,-65,-73,-75]){
    v.s=s;v.z=-s
    update()
    const near=obj('Highway car 7').children[0].material.uniforms.trafficMix.value
    const proxy=obj('Car LOD 1')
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
