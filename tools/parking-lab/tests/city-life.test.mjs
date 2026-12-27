import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {start,pickupDuration} from '../src/scenes/city/drive.js'
import {edge,pose} from '../src/scenes/city/route.js'
import {updateTaxi} from '../src/scenes/city/street-traffic.js'
import {vehicleStream} from '../src/scenes/city/flow.js'
import {bay} from '../src/scenes/city/taxi-boarding.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {doorstep,pickups,schoolFamilies,busStop}=await import('../src/scenes/city/street-life.js')
const {passengers}=await import('../src/scenes/city/traffic.js')
const {pedestrians}=await import('../src/scenes/city/pedestrians.js')
const {readCityModel,loadCityModels}=await import('../src/scenes/city/city-assets.js')
const {foodPickups,streetLot}=await import('../src/scenes/city/building-plan.js')
const {compounds}=await import('../src/scenes/city/lots.js')
hooks.deregister()

function sample(fn,q,...args){
  const people=new Map()
  fn(q,{add(id,s,x,h,yaw,t,walk,wave,glance,frame,options){
    people.set(id,{s,x,h,yaw,walk,wave,glance,frame:frame?.clone(),...options})
  }},...args)
  return people
}
test('residents face their locker and the guard clears both the pillar and the driveway on every bend',()=>{
  for(const [s,side] of compounds){
    const {width,setback}=streetLot(s,side),scale=width/17.32
    const gate=pose(s,side*(setback+.13)),c=Math.cos(gate.yaw),a=Math.sin(gate.yaw)
    const people=sample(doorstep,{s,t:4,starts:{resident:1}})
    const local=id=>{
      const p=people.get(id+s),v=pose(p.s,p.x,p.h)
      const x=v.x-gate.x,z=v.z-gate.z
      return {u:side*(z*c-x*a),d:side*(x*c+z*a),h:v.y-gate.y,yaw:v.yaw+p.yaw-gate.yaw}
    }
    const guard=local(9200),locker=local(9000)
    assert.ok(guard.u< -2&&guard.u> -3.9*scale+.43,s+' clear of gatepost')
    assert.ok(guard.d>-.3&&guard.d<1&&Math.abs(guard.h-.16)<.004,s+' on apron')
    assert.ok(Math.abs(locker.u-6.64*scale)<.008&&locker.d< -1.27,s+' clear of locker')
    assert.ok(Math.sin(side*locker.yaw)>.99)
    assert.ok(local(9100).d< -1.4,s+' in front of booth or tricycle')
  }
})

test('the courier checks an address, collects the bag and returns to the same scooter',()=>{
  for(const [i,shop] of foodPickups.entries()){
    const at=t=>sample(doorstep,{s:shop.s,t}).get(9350+i)
    let screen=false,bag=false,shelf=false,last=at(0)
    for(let j=1;j<=22*30;j++){
      const p=at(j/30)
      assert.ok(Math.hypot(p.s-last.s,p.x-last.x)<.053)
      assert.ok(p.x>edge(p.s)+1.3&&p.x<=shop.x+.001)
      if(p.phone>.95)screen=true
      if(p.meal>.99&&p.walk>.5)bag=true
      if(Math.abs(p.s-shop.s)<.01&&Math.abs(p.x-shop.x)<.01)shelf=true
      last=p
    }
    assert.ok(screen&&bag&&shelf)
  }
})
test('the school group walks inside the kerb with a shorter child and a backpack',()=>{
  for(let t=0;t<27;t+=.14){
    const group=sample(schoolFamilies,{s:749,t})
    const adult=group.get(9400),child=group.get(9401)
    assert.ok(child.x>adult.x&&child.bag&&child.model==='pupil'&&child.fallbackScale<.8&&child.scale<1)
    assert.equal(child.walk,adult.walk)
    for(const p of group.values())assert.ok(p.x>edge(p.s))
  }
})
test('the taxi and the player have separate passengers who wait for a full stop',()=>{
  const q=Object.assign(start(),{s:6231,t:10})
  const taxi=()=>sample(pickups,q).get(9440)
  assert.ok(taxi().wave&&taxi().x>edge(6240))
  q.starts.taxiStop=q.t
  q.t+=2.12
  assert.ok(!taxi().wave&&taxi().x<edge(6240))
  q.t+=2
  assert.equal(taxi().sit,1)
  assert.ok(taxi().x>3.6&&taxi().x<4.08)
  q.t+=1
  assert.equal(taxi(),undefined)
  for(const s of [6387.2,6394,6399.4]){
    Object.assign(q,{s,parked:0,off:2.25})
    const person=()=>sample(pickups,q).get(3)
    assert.ok(person().x>edge(s)&&!person().walk)
    q.parked=pickupDuration(q)
    const p=person()
    assert.ok(Math.abs(p.s-s+.84)<.01&&Math.abs(p.x-q.off-1.34)<.01)
    assert.equal(p.walk,0)
  }
})
test('the taxi waits for the walking driver to clear the door and passenger path before boarding',()=>{
  for(const [s,l,delay] of [[bay-.58,5.1,.1],[bay-1.27,5.15,.1],[bay-.58,5.1,1.92]]){
    const q=Object.assign(start(),{s:6231})
    const c=q.homeCars.at(-1),read=()=>vehicleStream(q).find(v=>v.taxi)
    Object.assign(c,{s:bay,v:0})
    const tick=person=>{q.t+=1/60;updateTaxi(q,c,1/60,person)}
    tick()
    for(let i=0;i<Math.round(delay*60);i++)tick()
    const at=q.starts.taxiStop,door=read().rearDoor
    const waiting=sample(pickups,q).get(9440)
    for(let i=0;i<900;i++)tick({s,l})
    assert.equal(q.starts.taxiStop,at)
    assert.equal(read().fare,false)
    assert.ok(Math.abs(read().rearDoor-door)<1e-7)
    const held=sample(pickups,q).get(9440)
    assert.ok(Math.hypot(waiting.s-held.s,waiting.x-held.x)<1e-7)
    assert.equal(held.walk,0)
    let max=0,previous=door
    for(let i=0;i<310;i++){
      tick({s,l:6.9})
      const current=read().rearDoor
      assert.ok(Math.abs(previous-current)<.04)
      max=Math.max(current,max);previous=current
    }
    assert.ok(max>1&&read().fare&&!read().rearDoor)
    assert.equal(sample(pickups,q).get(9440),undefined)
  }
})

test('travellers rise from the bench and board route 12 in single file',()=>{
  const q=Object.assign(start(),{s:995,busS:950,t:20}),bus=new T.Object3D()
  const bench=()=>sample(busStop,q).get(9421)
  const seated=bench()
  assert.ok(seated.sit&&seated.phone>0)
  q.busS=978.5
  assert.ok(!bench().sit&&bench().x<seated.x)
  q.starts.arrived=20
  const seen=new Set(),boarded=[],alighted=[]
  for(;q.t<35;q.t+=.04){
    const actors=sample(passengers,q,{route:12,yaw:0},bus)
    for(const id of [1712,1715]){
      const rider=actors.get(id)
      if(!rider.frame&&!seen.has(id)){
        assert.ok(q.t>21.88&&q.t<34)
        seen.add(id)
        alighted.push(id)
      }
    }
    const aboard=[]
    for(const id of [1711,1713,1714]){
      const p=actors.get(id)
      if(p.frame){
        if(!seen.has(id))boarded.push(id)
        seen.add(id)
        aboard.push(p.frame)
      }else if(p.x<8.44)assert.ok(q.t>21.88&&q.t<34)
    }
    for(let i=1;i<aboard.length;i++)assert.ok(aboard[i-1].distanceTo(aboard[i])>.8)
  }
  assert.deepEqual(boarded,[1711,1713,1714])
  assert.deepEqual(alighted,[1712,1715])
})
test('shop displays and windscreens keep their detail without a scene refraction pass',async()=>{
  for(const key of ['scooter','vending','paystation']){
    const bytes=await readFile(new URL('../assets/city/'+key+'.glb',import.meta.url))
    const gltf=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString())
    for(const material of gltf.materials){
      assert.ok(!material.extensions?.KHR_materials_transmission?.transmissionFactor,key)
    }
    if(key==='scooter'){
      const screen=gltf.materials.find(m=>m.alphaMode==='BLEND')
      const opacity=screen.pbrMetallicRoughness.baseColorFactor[3]
      assert.ok(opacity>0&&opacity<.6&&screen.doubleSided)
    }
    if(key==='vending'){
      const shelves=gltf.meshes.flatMap(m=>m.primitives).find(p=>gltf.materials[p.material].emissiveTexture)
      const count=gltf.accessors[shelves.indices].count/3
      assert.ok(count>2&&count<=1000)
      assert.ok(Number.isInteger(shelves.attributes.TEXCOORD_0))
    }
  }
})
test('the offline GLB data path also works without native fromBase64',async()=>{
  const bytes=await readFile(new URL('../assets/city/drain.glb',import.meta.url))
  const original=Uint8Array.fromBase64
  try{
    Uint8Array.fromBase64=undefined
    const decoded=await readCityModel({dataset:{},textContent:bytes.toString('base64')})
    assert.deepEqual(Buffer.from(decoded),bytes)
  }finally{Uint8Array.fromBase64=original}
})

test('city revisits reuse only verified models and allow a fresh request after a failed read',async()=>{
  const {fetch}=globalThis
  const packet={dataset:{cityModel:'mei',citySrc:'assets/first.bin',integrity:'sha256-first'}}
  const modes=[],data=new ArrayBuffer(7)
  let failure
  globalThis.fetch=async(url,{cache,integrity})=>{
    assert.equal(url,packet.dataset.citySrc)
    assert.equal(integrity,packet.dataset.integrity)
    modes.push(cache)
    if(failure==='missing')return {ok:false,status:404}
    return {ok:true,async arrayBuffer(){
      if(failure==='interrupted')throw Error('interrupted')
      return data
    }}
  }
  const read=()=>readCityModel(packet)
  try{
    failure='missing'
    await assert.rejects(read(),/404/)
    failure=null
    assert.equal(await read(),data)
    await read()
    failure='interrupted'
    await assert.rejects(read(),/interrupted/)
    failure=null
    await read()
    assert.deepEqual(modes.splice(0),['default','default','force-cache','force-cache','default'])
    Object.assign(packet.dataset,{citySrc:'assets/next.bin',integrity:'sha256-next'})
    await read()
    await read()
    delete packet.dataset.integrity
    await read()
    await read()
    assert.deepEqual(modes,['default','force-cache','default','default'])
  }finally{globalThis.fetch=fetch}
})

test('leaving the city cancels model requests without attaching late resources',async()=>{
  const {fetch,document}=globalThis
  let cancelled=false,attached=false
  globalThis.document={querySelectorAll:()=>[{dataset:{cityModel:'mei',citySrc:'assets/mei.bin',integrity:'test'}}]}
  globalThis.fetch=(url,{signal,integrity})=>new Promise((resolve,reject)=>{
    assert.equal(integrity,'test')
    signal.addEventListener('abort',()=>{cancelled=true;reject(signal.reason)})
  })
  try{
    const load=loadCityModels(()=>{attached=true})
    load.dispose()
    await load.ready
    assert.ok(cancelled&&!attached)
  }finally{Object.assign(globalThis,{fetch,document})}
})

test('a foot of the fallback pedestrian remains on the crossing throughout a stride',()=>{
  const scene=new T.Scene(),crowd=pedestrians(scene),sole=new T.Vector3(),matrix=new T.Matrix4()
  const floor=pose(808,3,.012).y
  for(let i=0;i<80;i++){
    crowd.begin()
    crowd.add(1,808,3,.012,-Math.PI/2,i/60,1)
    crowd.end()
    const shoes=scene.children[0].children.find(m=>m.count===2&&m.geometry.attributes.position.count===77)
    let height=Infinity
    for(let foot=0;foot<2;foot++){
      shoes.getMatrixAt(foot,matrix)
      const attr=shoes.geometry.attributes.position
      for(let j=0;j<attr.count;j++)height=Math.min(height,sole.fromBufferAttribute(attr,j).applyMatrix4(matrix).y)
    }
    assert.ok(Math.abs(height-floor)<.01)
  }
})

test('an interrupted pickup walks back to the pavement and can approach a new stop without jumping',async()=>{
  const {advanceMeeting,passengerPose}=await import('../src/scenes/city/meeting.js')
  const q=Object.assign(start(),{s:6392,off:2.25,t:120})
  let last=passengerPose(q)
  function move(seconds,parked){
    const steps=Math.ceil(seconds*60)
    for(let i=0;i<steps;i++){
      q.t+=1/60
      q.parked=parked?q.parked+1/60:0
      advanceMeeting(q)
      const p=passengerPose(q)
      assert.ok(Math.hypot(last.s-p.s,last.x-p.x)<.027)
      assert.ok(p.x>=q.off+1.34-.001)
      assert.ok(p.walk>=0&&p.walk<=1)
      last=p
    }
  }
  move(3,true)
  assert.ok(last.s<6398)
  move(.64,false)
  move(8,true)
  assert.ok(Math.abs(last.x-3.59)<.001)
  assert.ok(Math.abs(last.s-6391.16)<.001)
  q.s+=2.6
  move(.54,false)
  assert.ok(last.x>3.61&&last.x<5.29)
  move(6,true)
  assert.ok(Math.abs(last.s-(q.s-.84))<.001&&last.walk===0)
  move(11,false)
  assert.equal(q.meeting,undefined)
  assert.equal(last.s,6400.4)
  assert.equal(last.x,5.29)
})
