import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {rampLamps} from '../src/scenes/free/ramp-light.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const result=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {streetSources,lampField}=await import('../src/scenes/free/street-light.js')
const {parkingScene}=await import('../src/scenes/free/parking-scene.js')
const {StreetBatch}=await import('../src/scenes/free/finishes.js')
const T=await import('three')
hooks.deregister()
const net=configureStreets(makeNetwork(addExpress),7)
function lightAt(field,x,z){
  const {image}=field.texture
  const i=Math.floor(x-field.centre.x+image.width/2),j=Math.floor(z-field.centre.y+image.height/2)
  return [...image.data.slice(4*(j*image.width+i),4*(j*image.width+i)+3)]
}

test('路灯与灯下路面使用相同的光心、灯高和投射范围，移动采样窗口时光斑不跳动',()=>{
  const sources=[...streetSources(net.roads)]
  assert.ok(sources.length>900)
  const map=lampField(net.roads,{})
  let tested=0
  for(const kind of [false,true]){
    const lamps=sources.filter(o=>o.small===kind)
    for(let i=0;i<lamps.length;i+=31){
      const source=lamps[i],{x,z,y}=source
      map.update(source,.12)
      const at=lightAt(map,x,z)
      assert.ok(at[Number(kind)]>=241)
      assert.ok(Math.abs((at[2]-64)/8-y)<.15)
      const p={x:x-source.c*2,z:z-source.s*2}
      const sample=lightAt(map,p.x,p.z)
      map.update({x:x+41,z:z-65},.12)
      assert.deepEqual(lightAt(map,p.x,p.z),sample)
      tested++
    }
  }
  assert.ok(tested>28)
  const v=map.texture.version
  map.update({x:0,z:0},1)
  assert.equal(map.texture.version,v)
  assert.equal(map.gain.value,0)
  map.dispose()
})
test('坡道灯光按管灯分布落在车道和墙面，路灯采样窗口移动不改变受光位置',()=>{
  const ramp=net.get('ramp'),field=lampField(net.roads,{})
  const {image}=field.texture
  const alpha=(s,row)=>image.data[4*(image.width*row+Math.round(s*4))+3]
  const lane=s=>alpha(s,Math.round(rampLamps.lanes[1]*4))
  const base=Math.ceil(ramp.width*2)+2
  const wall=(s,h)=>alpha(s,base+Math.round((ramp.pose(s).y+h-ramp.pose(0).y)*4))
  const roofRow=base+Math.ceil((ramp.pose(48).y+rampLamps.lip-ramp.pose(0).y)*4)+3
  const ceiling=(s,z)=>image.data[4*(image.width*(roofRow+z)+s)+3]
  field.update(ramp.pose(24),.12)
  const samples=rampLamps.stations.map(s=>{
    for(const read of [lane,t=>wall(t,1.6)]){
      assert.ok(read(s)>read(s-3)&&read(s)>read(s+3),s)
      assert.ok(read(s)<255&&read(s)>0,s)
    }
    // A lamp only lights surfaces below its face.
    assert.ok(wall(s,1.6)>wall(s,3.4))
    for(let z=0;z<5;z++){
      const indirect=ceiling(s,z)
      assert.ok(indirect>0&&indirect<lane(s)&&indirect<wall(s,1.6))
    }
    return [lane(s),wall(s,1.6),ceiling(s,1)]
  })
  assert.equal(ceiling(43,0),0)
  assert.ok(ceiling(0,0)<ceiling(16,0))
  assert.equal(lane(48),0)
  assert.equal(wall(48,1.6),0)
  const frame=field.texture.version
  field.update(net.get('school').pose(471),.12)
  assert.ok(field.texture.version>frame)
  assert.deepEqual(rampLamps.stations.map(s=>[lane(s),wall(s,1.6),ceiling(s,1)]),samples)
  field.dispose()
})
test('路面、斑马线、补丁和铺装共享光照并保留原来的水膜写入',()=>{
  const materials={}
  for(const id of ['road','paint','streetInk','pavers','repair','grate']){
    const m=materials[id]=new T.MeshLambertMaterial()
    m.onBeforeCompile=s=>{s.fragmentShader+='\n// original water mask'}
  }
  const field=lampField(net.roads,materials)
  for(const m of Object.values(materials)){
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    m.onBeforeCompile(shader)
    assert.equal(shader.uniforms.streetField.value,field.texture)
    assert.match(shader.vertexShader,/streetPoint=\(modelMatrix/)
    assert.match(shader.fragmentShader,/outgoingLight\+=diffuseColor/)
    assert.match(shader.fragmentShader,/original water mask/)
    m.dispose()
  }
  field.dispose()
})
test('不同场地的每块分区牌对应实际停车行，立柱可碰撞、文字不跨图块',()=>{
  let count=0
  for(const road of net.roads.filter(r=>r.lot)){
    assert.ok(road.zones.length>=3)
    assert.deepEqual(road.zones.flatMap(k=>k.slots),road.parking)
    for(const {id,slots,base,s,zone} of road.zones){
      assert.ok(slots.length&&slots.length<=18)
      assert.ok(slots.every(slot=>slot.zone===zone))
      assert.ok(!road.furniture.some(f=>f.side===slots[0].side&&Math.abs(f.s-s)<1.8))
      assert.ok(net.nearby(base.x,base.z).some(k=>!k.walkOnly&&!k.carOnly&&k.kind==='fixture'&&k.name==='车位分区牌'&&k.x===base.x&&k.z===base.z))
      const b=new StreetBatch({})
      parkingScene(b,road,s-.001,s+.001)
      const p=b.parts.get('entryPrint')
      assert.ok(p&&p.uv.length>=16)
      const col=3*(1+Math.floor(id/6))+id%3,row=10+Math.floor((id%6)/3)
      for(let i=0;i<16;i+=2){
        assert.equal(Math.floor(p.uv[i]*9),col)
        assert.equal(Math.floor((1-p.uv[i+1])*12),row)
      }
      count++
    }
    for(let a=0;a<road.length;a+=100){
      const b=new StreetBatch({})
      parkingScene(b,road,a,a+100)
      for(const part of b.parts.values()){
        assert.ok(part.p.every(Number.isFinite)&&part.uv.every(Number.isFinite))
        assert.equal(part.p.length*2,part.uv.length*3)
      }
    }
  }
  assert.equal(count,11)
})

test('地面倒车灯跟随后保险杠，DM-i 右倒车左雾灯，离开倒挡单独熄灭',()=>{
  const field=lampField([],{})
  const {update,uniforms:u}=field.rear
  const at=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' '+b)
  const car={w:1.89,l:4.98},p={x:3,z:-6,y:2,yaw:Math.PI/2,gradeAngle:.06,bankAngle:.04}
  update(p,car,true,true,false,[])
  const f=u.spillFrame.value,lights=u.spillModes.value,road=u.spillRoad.value
  at(f.x,3-2.4635);at(f.y,-6);at(f.z,0);at(f.w,1)
  at(lights.x,.3703);at(lights.y,0);at(lights.z,1)
  at(road.x,2-2.4635*Math.tan(.06));at(road.y,Math.tan(.04));at(road.z,-Math.tan(.06))
  update(p,car,true,true,true,[])
  at(lights.y,-1);at(lights.z,1)
  update(p,car,false,true,true,[])
  at(lights.y,-1);at(lights.z,0)
  update(p,car,false,true,false,[])
  at(lights.x,0)
  update(p,car,true,false,false,[])
  at(f.x,3-2.49);at(lights.x,1.89*.282);at(lights.y,1);at(lights.z,1)
  update(p,{...car,id:'su7'},true,false,false,[])
  at(lights.x,1.89*.267)
  update(null)
  at(lights.x,0)
  field.dispose()
})

test('只让近处遮挡物挡住倒车光，路缘、止挡器及其他楼层不截断光束',()=>{
  const field=lampField([],{}),{update,uniforms:u}=field.rear
  const car={w:1.9,l:5},pose={x:2,z:6,yaw:0}
  const blocks=[6,2.9,.9,1.5,1.3,2.3,-2].map(d=>({x:2,z:8.5+d,w:.29,l:.2,h:.9}))
  const small={...blocks[2],h:.13}
  update(pose,car,true,false,false,[small,{...blocks[2],y:4},blocks[0],blocks.at(-1)])
  assert.equal(u.spillCount.value,0)
  update(pose,car,true,false,false,blocks)
  assert.equal(u.spillCount.value,4)
  assert.deepEqual(u.spillWalls.value.filter((_,i)=>i%2===0).map(a=>Math.round(a.y*10)),[9,13,15,23])
  update(null)
  assert.equal(u.spillCount.value,0)
  field.dispose()
})
