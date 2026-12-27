import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {streetStream}=await import('../src/scenes/free/world.js')
const {buildSlice,buildNodes}=await import('../src/scenes/free/street-model.js')
const {expressCourts}=await import('../src/scenes/free/express-courts.js')
const {buildFacility}=await import('../src/scenes/highway/stop-world.js')
hooks.deregister()

const net=configureStreets(makeNetwork(addExpress),33)
const library=new Proxy({},{get:(o,k)=>o[k]??=new T.MeshBasicMaterial({name:k})})
function streets(t,roads){
  const root=new T.Group(),stream=streetStream(root,{roads},library)
  t.after(()=>stream.dispose())
  return {root,stream}
}

test('切片按里程中点一次分配，曲线上的路面顶点与勘测坐标逐点一致',t=>{
  const r=net.get('G3')
  let reads=0
  const stretches=r.stretches.map(seg=>({...seg,get m(){reads++;return seg.m}}))
  const {root,stream}=streets(t,[{...r,stretches}])
  assert.equal(reads,stretches.length)
  const a=480,z=720
  stream.update(r.pose((a+z)/2),false)
  const road=root.children[0].getObjectByName('road')
  const vertices=road.geometry.attributes.position.array,expected=[]
  for(const seg of r.stretches){
    if(seg.m<a||seg.m>=z)continue
    for(const [s,sign] of [[seg.s,-1],[seg.s,1],[seg.t,1],[seg.t,-1]]){
      const {x,y,z}=r.pose(s,sign*r.edge(s,sign))
      expected.push(x,y,z)
    }
  }
  assert.ok(expected.length>0)
  assert.deepEqual(vertices,new Float32Array(expected))
})

test('坡道、桥面和弯道的每个横断面端点只读取一次中心线',()=>{
  for(const [id,a] of [['ramp',0],['bridge',300],['G3park',0]]){
    const r=net.get(id),z=Math.min(a+100,r.length)
    const segments=r.stretches.filter(seg=>seg.m>=a&&seg.m<z)
    const centres=new Map()
    const street={...r,pose(s,x){
      if(x===undefined)centres.set(s,(centres.get(s)||0)+1)
      return r.pose(s,x)
    }}
    const b=buildSlice(library,street,{a,z,segments})
    const endpoints=new Set(segments.flatMap(o=>[o.s,o.t]))
    for(const d of endpoints)assert.equal(centres.get(d),1,id+' '+d)
    const pos=b.root.getObjectByName('road').geometry.attributes.position
    assert.ok(pos.count>=segments.length*4)
    assert.ok(pos.array.every(Number.isFinite))
    b.dispose()
  }
})

test('路口完全覆盖的尾段不占用街景缓存，往返时实心切片只释放一次',()=>{
  const r=net.get('G3'),empty={...r,length:2,stretches:[],guides:[],furniture:[],bays:[]}
  const root=new T.Group()
  const stream=streetStream(root,{roads:[empty,r]},library)
  const p=r.pose(90)
  stream.update(p,false)
  assert.ok(root.children.length>0)
  let released=0,total=0
  for(const group of root.children){
    assert.ok(group.children.length>0)
    for(const mesh of group.children){
      mesh.geometry.addEventListener('dispose',()=>released++)
      total++
    }
  }
  stream.update({x:1e5,z:1e5},false)
  assert.ok(root.children.every(o=>!o.visible))
  stream.update(p,false)
  assert.ok(root.children.some(o=>o.visible))
  assert.equal(released,0)
  stream.dispose()
  assert.equal(released,total)
  assert.equal(root.children.length,0)
})

test('停车不随镜头重算路段，原地入夜和重新照明仍切换可见距离',t=>{
  const school=net.get('school')
  const {root,stream}=streets(t,[school]),pos=school.pose(465)
  const visible=()=>root.children.filter(o=>o.visible).length
  stream.update(pos,false)
  stream.update(pos,false)
  const day=visible()
  const refs=root.children.slice()
  let reads=0
  const eye={get x(){reads++;return pos.x},get z(){reads++;return pos.z}}
  stream.update(eye,false)
  assert.ok(reads<=2)
  stream.update(pos,true)
  assert.ok(visible()<day)
  stream.update(pos,false)
  assert.equal(visible(),day)
  assert.deepEqual(root.children,refs)
})

test('后视镜只暂时隐藏近处箅子和远处精饰，切回主镜头后可见状态完整恢复',t=>{
  const school=net.get('school'),{root,stream}=streets(t,[school])
  const changed=new Set()
  for(const [s,night] of [[411,false],[460,true],[480,false],[590,false],[440,false]]){
    stream.update(school.pose(s),night)
    const meshes=root.children.filter(o=>o.visible).flatMap(o=>o.children)
    const before=meshes.map(m=>m.visible)
    for(let i=0;i<3;i++){
      stream.overlay(false)
      meshes.forEach((m,k)=>{
        if(before[k]!==m.visible){
          changed.add(m.name)
          assert.ok(['finish','lamps','grate','pool'].includes(m.name))
          if(m.name==='finish')assert.equal(m.material,library.solid)
          assert.equal(m.visible,false)
        }
      })
      stream.overlay(true)
      assert.deepEqual(meshes.map(m=>m.visible),before)
    }
  }
  assert.ok(changed.has('finish')&&changed.has('pool'))
})

test('小画面按镜头剔除街景，保留视野边缘的路面和投影物，返回主画面时完整恢复',t=>{
  const road=net.get('school'),{root,stream}=streets(t,[road])
  const {x,z}=road.pose(326)
  for(let i=0;i<10;i++)stream.update({x,z},false)
  root.position.set(5,0,8)
  root.updateMatrixWorld(true)
  const cam=new T.OrthographicCamera(-6,6,6,-6,.1,25)
  cam.position.set(x+5,12,z+8)
  cam.up.set(0,0,-1)
  cam.lookAt(x+5,0,z+8)
  cam.updateMatrixWorld(true)
  const meshes=root.children.filter(o=>o.visible).flatMap(o=>o.children)
  const state=()=>meshes.map(m=>m.visible)
  const before=state()
  const roads=meshes.filter(m=>m.visible&&m.name==='road')
  const casts=meshes.filter(m=>m.visible&&m.castShadow)
  assert.ok(roads.length>2&&casts.length>0)
  for(const shadow of [false,true]){
    stream.overlay(false,cam,shadow)
    assert.ok(roads.some(m=>m.visible)&&roads.some(m=>!m.visible))
    assert.ok(roads.some(m=>m.visible&&m.geometry.boundingBox.min.z<=z&&m.geometry.boundingBox.max.z>=z))
    if(shadow)assert.ok(casts.every(m=>m.visible))
    else assert.ok(casts.some(m=>!m.visible))
    stream.overlay(true)
    assert.deepEqual(state(),before)
  }
})

test('静态街景只在初次挂载和父级坐标改变时更新，动态道闸始终独立',t=>{
  const root=new T.Group(),scene=new T.Scene(),update=buildNodes(root,net,library)
  scene.add(root)
  t.after(()=>root.traverse(m=>m.geometry?.dispose()))
  const junction=root.children.find(m=>m.name.startsWith('路口街景'))
  const shell=junction.children[0],beam=root.getObjectByName('出门道闸')
  let count=0
  const original=shell.updateMatrixWorld
  shell.updateMatrixWorld=function(force){count++;original.call(this,force)}
  const move=angle=>{
    update({gates:[{angle,wait:1},{angle,wait:1}]},{x:102,z:0})
    scene.updateMatrixWorld()
  }
  move(0)
  const closed=beam.matrixWorld.clone()
  move(1)
  assert.ok(!beam.matrixWorld.equals(closed))
  assert.equal(count,1)
  scene.rotation.y=.4
  root.position.set(1,3,-7)
  move(.6)
  assert.equal(count,2)
  assert.ok(shell.matrixWorld.equals(root.matrixWorld))
  move(.3)
  assert.equal(count,2)
})

test('泵岛细节只分割索引，组装后没有丢面、重面或复制顶点',t=>{
  const draw=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]||(()=>{})})
  const document=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>draw})}
  t.after(()=>{if(document===undefined)delete globalThis.document;else globalThis.document=document})
  const site=net.pumps,parent=new T.Group()
  const ref=buildFacility(parent,{...site,levelCourt:true},{},{})
  const court=expressCourts(parent,{},{},[site])
  t.after(()=>{ref.dispose();court.dispose()})
  const shell=court.groups[0].children[0]
  const meshes=shell.children.filter(m=>m.name==='solid'||m.name==='近景配件')
  assert.ok(meshes.length>1)
  for(const m of meshes)assert.equal(m.geometry.attributes.position,meshes[0].geometry.attributes.position)
  const expected=ref.group.getObjectByName('solid').geometry.index.array
  const actual=meshes.flatMap(m=>Array.from(m.geometry.index.array))
  assert.equal(actual.length,expected.length)
  const faces=indices=>{
    const result=[]
    for(let i=0;i<indices.length;i+=6)result.push(indices.slice(i,i+6).join(','))
    return result.sort()
  }
  assert.deepEqual(faces(actual),faces(expected))
  for(const [s,visible] of [[100,true],[150,false],[510,false],[99,true]]){
    court.update(site.world(67.4,s))
    assert.equal(court.groups[0].visible&&shell.getObjectByName('readings').visible,visible)
  }
})
