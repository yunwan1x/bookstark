import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {buildCrossings,lightTime} from '../src/scenes/free/traffic-path.js'
import {trafficModel,trafficPaint} from '../src/scenes/highway/highway-sim.js'
import {credits} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {lightViews}=await import('../src/scenes/free/traffic-lights.js')
const {riders}=await import('../src/scenes/free/traffic-riders.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
hooks.deregister()
for(const id of Object.keys(credits)){
  const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
  registerMesh(id,Uint8Array.from(bytes).buffer)
}

function withCanvas(build){
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  const old=globalThis.document,path=globalThis.Path2D
  globalThis.Path2D=class {}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  try{return build()}finally{
    if(path)globalThis.Path2D=path
    else delete globalThis.Path2D
    if(old)globalThis.document=old
    else delete globalThis.document
  }
}
function signals(t){
  const root=new T.Group(),lights=buildCrossings(makeNetwork(addExpress))
  const view=withCanvas(()=>lightViews(root,lights))
  t.after(()=>view.dispose())
  return {root,lights,view}
}
const close=(a,b)=>assert.ok(Math.abs(a-b)<.00001,a+' differs from '+b)

test('信号灯同杆合批，车道、非机动车与闪烁行人灯保持独立图集相位',t=>{
  const {root,lights,view}=signals(t)
  const panels=root.children.map(o=>o.children.filter(m=>m.material.map))
  const count=panels.flat().length
  let faces=0
  for(let index=0;index<panels.length;index++){
    const light=lights[index],rows=[]
    for(const bar of light.stopBars){
      rows.push(0,0)
      if(light.bike)rows.push(4)
    }
    if(light.walk)rows.push(1,1)
    faces+=rows.length
    for(const time of [0,13,36,55,69,83.6]){
      for(const l of lights)lightTime(l,time)
      view.update(light.frame)
      let face=0
      for(const {geometry:g} of panels[index]){
        const uv=g.attributes.uv
        for(let i=0;i<uv.count;i+=4){
          const row=rows[face++],phase=row===4?light.bikeLamp:row===1?light.ped:light.lamp
          const u=Array.from({length:4},(_,j)=>uv.getX(i+j)),v=Array.from({length:4},(_,j)=>uv.getY(i+j))
          close(Math.min(...u),(phase+.013)/3)
          close(Math.max(...u),(phase+.987)/3)
          close(Math.min(...v),1-(row+.994)/5)
          close(Math.max(...v),1-(row+.006)/5)
        }
      }
      assert.equal(face,rows.length)
    }
  }
  t.diagnostic(lights.length+' signal groups, '+faces+' faces, '+count+' face meshes')
  assert.equal(count,lights.length)
})

test('信号灯杆、灯罩和斑马线局部姿态只建立一次，保留父级世界变换',t=>{
  const {root,lights,view}=signals(t)
  for(const l of lights)lightTime(l,0)
  view.update(lights[0].frame)
  root.updateMatrixWorld()
  const mast=root.children[0].children[0],x=mast.matrixWorld.elements[12]
  let work=0
  root.children.forEach(group=>group.traverse(o=>{
    const fn=o.updateMatrix
    o.updateMatrix=function(){work++;return fn.call(this)}
  }))
  root.position.x+=17
  for(let frame=0;frame<20;frame++)root.updateMatrixWorld()
  close(mast.matrixWorld.elements[12],x+17)
  t.diagnostic('local transforms over 20 frames: '+work)
  assert.equal(work,0)
})

function cycleScene(t){
  const scene=new T.Group(),actors=scene.userData.cityBatches=new Set()
  const visibility=cityVisibility(scene,[])
  const cycles=withCanvas(()=>riders(scene,{rider(){}}))
  t.after(()=>{visibility.dispose();cycles.dispose();assert.equal(actors.size,0)})
  const bicycle=(id,z)=>({x:0,y:0,z,yaw:0,id,v:2,electric:false,delivery:false,travel:id,steerCurve:.01})
  const update=list=>cycles.update(list,1,{x:0,z:0})
  return {scene,visibility,cycles,bicycle,update}
}

test('车把、轮组及骑手动作按前后镜独立裁剪，保留镜外投影',t=>{
  const {scene,visibility,cycles,bicycle,update}=cycleScene(t)
  const model=new T.Group()
  for(const name of ['resident','visitor']){
    const g=new T.BoxGeometry(1,1,1)
    g.morphAttributes.position=Array.from({length:5},()=>g.attributes.position.clone())
    const m=new T.Mesh(g,new T.MeshBasicMaterial())
    m.name='bicycle_'+name;m.userData.steps=2
    model.add(m)
  }
  cycles.attach({riders:{scene:model}})
  // Same rider model, different colours, pedal poses and registration.
  update([bicycle(1,-15),bicycle(3,15)])
  const active=()=>{
    const list=[]
    scene.traverseVisible(o=>{if(o.isInstancedMesh&&o.count)list.push(o)})
    return list
  }
  const lens=new T.PerspectiveCamera(60,1,.1,90)
  const originals=active(),total=originals.reduce((sum,m)=>sum+m.count,0)
  const skin=originals.find(m=>m.morphTexture)
  assert.equal(skin.count,2)
  for(const pass of [0,1]){
    lens.rotation.y=pass*Math.PI
    visibility.begin(lens,pass,!pass)
    const list=active()
    if(!pass)assert.equal(list.reduce((sum,m)=>sum+m.count,0),total)
    for(const m of list)m.onBeforeRender()
    const visible=list.reduce((sum,m)=>sum+m.count,0)
    t.diagnostic('lens '+pass+' submitted '+visible+' of '+total+' instances')
    assert.equal(visible,total/2)
    const rider=list.find(m=>m.morphTexture)
    const {width,data}=rider.morphTexture.image
    assert.deepEqual(data.slice(0,width),skin.morphTexture.image.data.slice(pass*width,(pass+1)*width))
    assert.deepEqual(rider.instanceColor.array.slice(0,3),skin.instanceColor.array.slice(pass*3,(pass+1)*3))
    assert.equal(list.find(m=>m.geometry.attributes.trafficState).geometry.attributes.trafficState.getX(0),pass?3:1)
    for(const m of list)for(let i=0;i<m.count;i++)assert.equal(Math.sign(m.instanceMatrix.array[16*i+14]),pass?1:-1)
    visibility.end()
    assert.equal(active().reduce((sum,m)=>sum+m.count,0),total)
  }
})

test('两轮车注册贴纸只上传活动实例，减少数量后不沿用旧范围',t=>{
  const {scene,bicycle,update}=cycleScene(t)
  const riders=[1,2,3].map(id=>bicycle(id,-10-id))
  const frame=()=>{
    let result
    scene.traverseVisible(o=>{if(o.geometry?.attributes.trafficState)result=o})
    return result
  }
  for(const n of [3,1,2]){
    update(riders.slice(0,n))
    const m=frame(),attr=m.geometry.attributes.trafficState
    const bytes=attr.updateRanges.length?attr.updateRanges[0].count*4:attr.array.byteLength
    t.diagnostic(n+' bicycles, '+bytes+' bytes')
    assert.deepEqual(attr.updateRanges,[{start:0,count:4*n}])
    for(let i=0;i<n;i++)assert.equal(attr.getX(i),riders[i].id)
  }
})

function watchMethod(t,object,key){
  const fn=object[key]
  let count=0
  object[key]=function(...args){count++;return fn.apply(this,args)}
  t.after(()=>{object[key]=fn})
  return ()=>count
}
function batches(t,groups,n){
  const street=new T.Group()
  const g=new T.BoxGeometry(),material=new T.MeshBasicMaterial()
  const objects=Array.from({length:groups},()=>{
    const m=new T.InstancedMesh(g,material,n)
    street.add(m)
    m.castShadow=true
    for(let i=0;i<n;i++)m.setMatrixAt(i,new T.Matrix4().makeTranslation(0,0,i%2?12:-12))
    m.instanceMatrix.needsUpdate=true
    return m
  })
  const views=cityVisibility(street,[])
  const camera=new T.PerspectiveCamera(70,1,.1,100)
  t.after(()=>{views.dispose();for(const o of objects)o.dispose();g.dispose();material.dispose()})
  return {street,objects,views,camera}
}
test('相邻同坐标车流共用相机裁剪平面，异位批次及下一镜重新计算',t=>{
  const {street,objects,views,camera}=batches(t,24,4)
  for(const m of objects.slice(16))m.position.x=200
  const frusta=watchMethod(t,T.Frustum.prototype,'setFromProjectionMatrix')
  for(let i=0;i<4;i++){
    camera.rotation.y=i%2*Math.PI
    views.begin(camera,i)
    const active=street.children.filter(m=>m.visible)
    assert.equal(active.length,16)
    for(const m of active){
      assert.equal(m.count,2)
      assert.equal(m.instanceMatrix.array[14],i%2?12:-12)
    }
    views.end()
  }
  t.diagnostic('24 batches × 4 views, '+frusta()+' frustum extractions')
  assert.equal(frusta(),8)
})

test('同帧各镜头复用实例的局部包围球，更新矩阵与模型变动后重新裁剪',t=>{
  const {street,objects:[m],views,camera}=batches(t,1,80)
  m.geometry.computeBoundingSphere()
  const transforms=watchMethod(t,T.Sphere.prototype,'applyMatrix4')
  const sample=(pass,n)=>{
    views.begin(camera,pass)
    const active=street.children.filter(o=>o.visible)
    assert.equal(active.length,1)
    assert.equal(active[0].count,n)
    views.end()
  }
  for(let i=0;i<5;i++)sample(i,40)
  const first=transforms()
  m.setMatrixAt(1,new T.Matrix4().makeTranslation(0,0,-15))
  m.instanceMatrix.needsUpdate=true
  sample(5,41)
  m.geometry.boundingSphere.radius=15
  sample(6,80)
  m.geometry.boundingSphere.radius=1
  m.count=4
  sample(0,3)
  t.diagnostic('80 instances × 5 views, '+first+' transformed spheres')
  assert.equal(first,80)
})

function fleetScene(t){
  const group=makeHighwayTraffic()
  const sim={ego:{s:0,x:0,z:0},traffic:[],time:0}
  t.after(()=>group.userData.dispose())
  function update(rows,p){
    sim.traffic=rows
    group.userData.update(sim,p)
  }
  return {group,sim,update}
}
const vehicle=(id,z,type='car')=>({id,x:id%3,y:.3,z,type,s:-z,gradeAngle:.05,yaw:.81,
  bankAngle:-.14,w:type==='truck'?2.5:1.9,l:type==='truck'?11.8:4.7})

test('坡道接地阴影复用车身变换，重载车辆与乘用车贴地尺寸不变',t=>{
  const {group,update}=fleetScene(t)
  const cars=Array.from({length:40},(_,i)=>vehicle(i,-142-i,i%4===0?'truck':'car'))
  update(cars)
  const calls=watchMethod(t,T.Matrix4.prototype,'multiplyMatrices')
  update(cars)
  const count=calls()
  const shade=group.getObjectByName('Traffic contact')
  assert.equal(shade.count,cars.length)
  for(const [i,v] of cars.entries()){
    const frame=new T.Object3D(),local=new T.Object3D()
    const truck=v.type==='truck',base=trafficModel(v.id)
    frame.position.set(v.x,v.y,v.z)
    frame.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')
    if(!truck)frame.scale.set(v.w/base.w,1,v.l/base.l)
    frame.updateMatrix()
    local.position.y=truck?.005:.012
    local.scale.set(v.w*(truck?1.54:1.57),1,v.l*(truck?1.25:1.27))
    local.updateMatrix()
    const expected=new T.Matrix4().multiplyMatrices(frame.matrix,local.matrix)
    assert.deepEqual(shade.instanceMatrix.array.slice(16*i,16*i+16),new Float32Array(expected.elements))
  }
  t.diagnostic('40 contact patches, '+count+' general matrix products')
  assert.equal(count,0)
})

test('车流复用已线性化车色，重排后逐辆核对乘用车与货车颜色',t=>{
  const {group,update}=fleetScene(t)
  const cars=Array.from({length:48},(_,i)=>vehicle(i,-155-i,i%4===0?'truck':'car'))
  update(cars)
  const colors=watchMethod(t,T.Color.prototype,'setHex')
  update(cars.reverse())
  const count=colors(),indices=new Map()
  for(const v of cars){
    const truck=v.type==='truck'
    const mesh=group.getObjectByName(truck?'Truck LOD 1':'Car LOD 1 '+trafficModel(v.id).id)
    const i=indices.get(mesh)??0
    indices.set(mesh,i+1)
    const expected=new T.Color(trafficPaint(v.id,truck))
    const c=new T.Color()
    mesh.getColorAt(i,c)
    for(const k of ['r','g','b'])close(c[k],expected[k])
  }
  t.diagnostic('48 instances, '+count+' repeated colour conversions')
  assert.equal(count,0)
})

test('切换驾驶场景只简化一次同款车身，网格与实例互相独立',t=>{
  const a=fleetScene(t),b=fleetScene(t)
  const cars=[vehicle(7,-124),vehicle(14,-240)]
  a.update(cars)
  const calls=watchMethod(t,T.BufferGeometry.prototype,'normalizeNormals')
  b.update(cars)
  for(const level of [0,1]){
    const name='Car LOD '+level+' su7'
    const first=a.group.getObjectByName(name),second=b.group.getObjectByName(name)
    assert.notEqual(first.geometry,second.geometry)
    for(const key of ['position','normal','surface','trafficState']){
      const one=first.geometry.attributes[key],two=second.geometry.attributes[key]
      assert.notEqual(one.array,two.array)
      assert.deepEqual(one.array,two.array)
    }
    assert.deepEqual(first.geometry.index.array,second.geometry.index.array)
    assert.notEqual(first.material,second.material)
    assert.notEqual(first.instanceMatrix,second.instanceMatrix)
  }
  t.diagnostic('repeated simplifications in second scene: '+calls())
  assert.equal(calls(),0)
})

test('服务区仅细算进入近车候选范围的车辆，保留第五辆渐变边界',t=>{
  const {group,sim,update}=fleetScene(t)
  const cars=Array.from({length:40},(_,i)=>({...vehicle(12000+i,-i*3),x:0,detailRange:17,parked:true}))
  sim.stops={parked:cars}
  const p={x:0,z:0}
  update(cars,p)
  const distances=watchMethod(t,Math,'hypot')
  update(cars,p)
  const count=distances()
  for(let i=0;i<cars.length;i++){
    const body=group.getObjectByName('Highway car '+cars[i].id)
    assert.equal(!!body,i<4)
    if(body)close(body.children[0].material.uniforms.trafficMix.value,Math.min(1,(12-i*3)/6))
  }
  t.diagnostic('40 parked cars, '+count+' distance calculations')
  assert.ok(count<=46)
})
