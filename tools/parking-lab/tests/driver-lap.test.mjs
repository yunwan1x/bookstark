import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const {makeDriverLap}=await import('../src/cockpit/driver-lap.js')
hooks.deregister()

// Baseline (ff8665c) positions, normals, colours and triangle index buffers
// for the five non-human meshes, before removal of the driver model.
const baseline={
  su7:'d87b4bd72719d63e5a09ede8e3dda7c88fa10a4f88ca089d976f4cf583a46aee',
  golf:'852f62a06e6c3b5d28f715dc12b4d2158eac4ff0d155126e81213a94be3b2a25',
  seal:'72780c47d90bdeda69eb1f8f0cc3767a60f496c7421d92df8ab2020c552028f7',
  l6:'c6dff3a3b4d9629b39a0f44e753c604d34e335174275dda07c7d429d2299bd0a',
  sealdmi:'ee5ea4b1a1162d5c7f392e8d1f57ab2841249440e75be7b248f0e9d7c83717c3'
}
test('驾驶位仅有原来的座垫、脚垫、歇脚板、制动和油门，无人体网格',()=>{
  const names=['Driver mat','Driver cushion','Footrest','Brake pedal','Accelerator pedal']
  for(const car of driverCars){
    const {group}=makeDriverLap(car)
    assert.deepEqual(group.children.map(x=>x.name),names)
    const hash=createHash('sha256')
    for(const mesh of group.children){
      assert.ok(mesh.visible)
      const g=mesh.geometry
      for(const a of [g.attributes.position,g.attributes.normal,g.attributes.color,g.index])
        hash.update(new Uint8Array(a.array.buffer,a.array.byteOffset,a.array.byteLength))
    }
    assert.equal(hash.digest('hex'),baseline[car.id])
  }
})
test('座垫随座椅移动；踏板行程和制动优先级不变，旧设置不能恢复腿或重建几何',()=>{
  for(const car of driverCars){
    const {group,update}=makeDriverLap(car)
    const parts=group.children.map(m=>m.geometry)
    const [,seat,rest,brake,gas]=group.children
    const original=[rest.position.z,brake.position.z,gas.position.z]
    for(const travel of [-14,0,14])for(const height of [-10,0,12])
      for(const s of [{},{braking:true},{gas:true},{braking:true,gas:true}])
        for(const legacy of [{},{legs:false},{legs:true,hands:true}]){
          const cfg={seat:travel,height,...legacy}
          update(s,cfg)
          assert.ok(Math.abs(seat.position.z+.113+travel/100)<1e-9)
          const y=Math.max(.230,Math.min(.61*car.h-.375,.61*car.h-.546+height/100))
          assert.ok(Math.abs(seat.position.y-y)<1e-9)
          assert.equal(rest.position.z,original[0])
          assert.ok(Math.abs(original[1]-brake.position.z-(s.braking?.024:0))<1e-9)
          assert.ok(Math.abs(original[2]-gas.position.z-(s.gas&&!s.braking?.018:0))<1e-9)
          assert.equal(group.children.length,5)
          assert.ok(group.children.every((m,i)=>m.visible&&m.geometry===parts[i]))
        }
  }
})

test('numeric pedal demand changes visible travel proportionally; full keyboard and replay flags remain compatible',()=>{
  for(const car of driverCars){
    const {group,update}=makeDriverLap(car)
    const [brake,gas]=group.children.slice(-2),b=brake.position.z,g=gas.position.z
    for(const [gasInput,braking] of [[.25,0],[.6,.5],[1,0],[true,0],[0,true],[0,0]]){
      update({gas:gasInput,braking},{})
      assert.ok(Math.abs((b-brake.position.z)-.024*Number(braking))<1e-12)
      assert.ok(Math.abs((g-gas.position.z)-.018*(braking?0:Number(gasInput)))<1e-12)
    }
  }
})

test('操作说明、设置及页面不提供已移除的人体开关',()=>{
  for(const name of ['../src/main.js','../template.html']){
    const source=readFileSync(new URL(name,import.meta.url),'utf8')
    assert.doesNotMatch(source,/隐藏驾驶员腿部|显示驾驶员腿部/)
  }
})
