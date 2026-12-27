import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {citizens} from '../src/scenes/free/traffic-people.js'
import {bench,island} from '../src/scenes/free/boarding.js'
import {busStation,buildCrossings,lightTime,schoolGate} from '../src/scenes/free/traffic-path.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {GLTFLoader}=await import('../vendor-local/examples/jsm/loaders/GLTFLoader.js')
const {heroPeople}=await import('../src/scenes/city/hero-people.js')
hooks.deregister()

// Skinning the shipped models needs bone and vertex data but no pixel decoder.
const models={},prior={self:globalThis.self,createImageBitmap:globalThis.createImageBitmap}
try{
  globalThis.self=globalThis
  globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
  const loader=new GLTFLoader()
  for(const id of ['elder','resident','kenji','mei','visitor','hiker']){
    const bytes=await readFile(new URL('../assets/city/'+id+'.glb',import.meta.url))
    models[id]=await loader.parseAsync(Uint8Array.from(bytes).buffer,'')
  }
}finally{Object.assign(globalThis,prior)}
const net=configureStreets(makeNetwork(),7)
const road=net.get('school'),stop=road.pose(busStation)
const at=o=>o.getWorldPosition(new T.Vector3())
function avatar(t){
  const scene=new T.Group(),people=heroPeople(scene,models)
  t.after(()=>people.dispose())
  return (o,seconds)=>{
    people.begin()
    assert.ok(people.add(o.options.model,o.id,o,0,seconds,o.walk,o.wave,0,o.options))
    people.end()
    scene.updateMatrixWorld(true)
    return scene.getObjectByName('Near pedestrian '+o.options.model)
  }
}
function station(offset=0,lane=6){
  const crowd=citizens(net,[],()=>.3),bus={road,type:'bus'}
  return (t,dt=.05)=>{
    const local=Math.min(busStation+offset,busStation-62+8*t)
    const hold=local<busStation+offset?-1:t-(62+offset)/8
    Object.assign(bus,road.pose(local,lane),{local,hold,door:Math.min(1,Math.max(0,hold/.86))})
    crowd.update(stop,t,dt,[],[bus])
    return {bus,get:id=>crowd.people.find(o=>o.id===id)}
  }
}

test('明珠路乘客的衣物贴合座椅，起身时双脚留在原地',t=>{
  const draw=avatar(t),step=station(),point=new T.Vector3()
  const seat=road.pose(busStation+bench.pitch,road.edge(busStation,1)+bench.depth)
  let start,drift=0,stood=false,sat=false
  for(let i=0;i<=120;i++){
    const o=step(i/20).get(8103),root=draw(o,i/20)
    assert.equal(o.walk,0)
    const feet=['R','L'].map((side,k)=>at(root.getObjectByName('foot_'+side)||
      root.getObjectByName('mixamorig'+(k?'Left':'Right')+'Foot')))
    start??=feet
    for(let j=0;j<2;j++)drift=Math.max(drift,feet[j].distanceTo(start[j]))
    if(i===0){
      let cloth=Infinity,sole=Infinity
      root.traverse(m=>{
        if(!m.isSkinnedMesh)return
        for(let k=0;k<m.geometry.attributes.position.count;k++){
          m.getVertexPosition(k,point).applyMatrix4(m.matrixWorld)
          sole=Math.min(sole,point.y)
          if(Math.abs(point.x-seat.x)<.259&&Math.abs(point.z-seat.z)<.24)cloth=Math.min(cloth,point.y)
        }
      })
      assert.ok(Math.abs(cloth-bench.pavement-bench.seat)<.01)
      assert.ok(Math.abs(sole-bench.pavement)<.01)
      sat=o.options.sit===1
    }
    stood||=o.options.sit===0
  }
  assert.ok(sat&&stood&&drift<.005,'foot travel '+drift)
})

test('停车前后偏差不拖动候车人，补位、转身和招手分别衔接',()=>{
  for(const offset of [0,-.72,.72]){
    const step=station(offset),previous=new Map(),crossed=new Set()
    let wave=0,peak=0
    for(let i=0;i<=270;i++){
      const {bus,get}=step(i/20)
      for(const id of [8101,8102,8104]){
        const o=get(id)
        if(!o)continue
        if(id===8101){
          assert.ok(Math.abs(o.wave-wave)<.16)
          peak=Math.max(peak,wave=o.wave)
          if(bus.hold>=0)assert.equal(wave,0)
        }
        const old=previous.get(id)
        if(old){
          const dx=o.x-old.x,dz=o.z-old.z
          assert.ok(Math.abs(o.options.phase-old.phase-Math.hypot(dx,dz))<1e-7)
          if(bus.hold<1.12)assert.ok(Math.hypot(dx,dz)<1e-6)
          if(id===8102&&bus.hold>1.6&&bus.hold<3.16)
            assert.ok(Math.abs(dx*Math.cos(o.yaw)+dz*Math.sin(o.yaw))<.003)
        }
        if(o.x-bus.x<1.29){
          const door=id===8104?island.rear:island.front
          assert.ok(o.onBoard&&Math.abs(o.z-bus.z+door)<.02)
          crossed.add(id)
        }
        previous.set(id,{x:o.x,z:o.z,phase:o.options.phase})
      }
    }
    assert.ok(peak>.92)
    assert.equal(crossed.size,3)
  }
})

for(const lane of [5.81,6,6.5])test('前后门跨越车站与车厢之间的空隙时，至少一只鞋踩实，靠站偏距 '+lane,t=>{
  const draw=avatar(t),step=station(0,lane),v=new T.Vector3(),contacts=new Set()
  for(let i=0;i<=243;i++){
    const {bus,get}=step(i/20)
    for(const id of [8101,8102,8104]){
      const o=get(id)
      if(!o||o.x-bus.x<.84||o.x-bus.x>1.83)continue
      const root=draw(o,i/20)
      const shoes=[{min:Infinity},{min:Infinity}]
      root.traverse(m=>{
        if(!m.isSkinnedMesh)return
        const {skinIndex}=m.geometry.attributes
        const feet=m.skeleton.bones.map(b=>/foot|toe/i.test(b.name)?
          Number(/Left|_L/.test(b.name)):-1)
        for(let k=0;k<skinIndex.count;k++){
          const shoe=shoes[feet[skinIndex.getX(k)]]
          if(!shoe)continue
          m.getVertexPosition(k,v).applyMatrix4(m.matrixWorld)
          if(v.y<shoe.min){shoe.min=v.y;shoe.x=v.x}
        }
      })
      let planted=false
      for(const {min,x} of shoes){
        const outside=x>=stop.x+island.centre-island.width/2
        const aboard=x<=bus.x+1.184
        if(aboard)assert.ok(min>.46)
        if(outside&&Math.abs(min-island.top)<.015||aboard&&Math.abs(min-.49)<.015){
          planted=true
          contacts.add(id+(aboard?'board':'island'))
        }
      }
      assert.ok(planted,id+' '+bus.hold+' '+JSON.stringify(shoes))
    }
  }
  assert.equal(contacts.size,6)
})

test('配送员停下查单时左手看手机，右手的餐袋仍在',t=>{
  const draw=avatar(t),crowd=citizens(net,[],()=>.3),shop=net.get('shops').pose(217)
  let previous,checked=false
  for(let i=0;i<480;i++){
    crowd.update(shop,i/20,.05,[],[])
    const o=crowd.people.find(o=>o.options.delivery)
    if(previous){
      const length=Math.hypot(o.x-previous.x,o.z-previous.z)
      assert.ok(Math.abs(o.options.phase-previous.phase-length)<1e-7)
      if(i>1)assert.ok(Math.abs(o.v-previous.v)<.24)
    }
    previous={x:o.x,z:o.z,phase:o.options.phase,v:o.v}
    if(o.options.phone<=.55)continue
    assert.ok(o.walk===0&&o.v<.01)
    const root=draw(o,i/20)
    for(const [prop,side] of [['meal','Right'],['phone','Left']]){
      const item=root.getObjectByName('Pedestrian '+prop)
      assert.ok(item.visible)
      assert.ok(at(item).distanceTo(at(root.getObjectByName('mixamorig'+side+'Hand')))<.13)
    }
    checked=true
  }
  assert.ok(checked)
})

test('校门口亲子左右观察，共同避让接近的汽车和只挡住家长的骑手',()=>{
  const light=buildCrossings(net).find(l=>l.key==='school'),crowd=citizens(net,[light],()=>.4)
  const car={...road.pose(schoolGate+4,-9),yaw:Math.PI,w:1.96,l:4.52,h:1.46,v:9}
  const rider={...road.pose(schoolGate-.64,-8.4),w:.63,l:.34,h:1.41,v:0}
  let last,left=0,right=0,initial
  for(let i=-50;i<=160;i++){
    lightTime(light,i/20)
    crowd.update(road.pose(schoolGate),i/20,.05,[],i<26?[car]:i<85?[rider]:[])
    const [adult,child]=crowd.people
    if(i<15){
      left=Math.min(left,adult.options.look)
      right=Math.max(right,adult.options.look)
    }
    assert.equal(adult.progress,child.progress)
    initial??=adult.progress
    if(i<26)assert.equal(adult.progress,initial)
    if(i===81)assert.ok(adult.v===0&&child.v===0&&adult.progress>initial)
    if(i===160)assert.ok(adult.v>1&&child.v>1&&adult.progress>initial+5)
    if(last!=null)assert.ok(Math.abs(last-adult.progress)<.073)
    last=adult.progress
  }
  assert.ok(left<-.29&&right>.45)
})
