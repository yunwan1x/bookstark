import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {Raycaster,Texture,Vector3}=await import('three')
const {makeDashboard}=await import('../src/cockpit/dashboard.js')
hooks.deregister()

// Two alpha texels stand in for the left gap and right spoke. The dashboard
// still uses its real mesh, cutout sampling, scene graph and shader material.
function dashboardFixture(t){
  const previous=globalThis.document
  const ctx={
    drawImage(){},clearRect(){},fillRect(){},fillText(){},
    createRadialGradient(){return {addColorStop(){}}},
    getImageData(){return {data:Uint8ClampedArray.of(0,0,0,0,255,255,255,255)}}
  }
  globalThis.document={
    createElement:()=>({getContext:()=>ctx}),
    getElementById(id){
      assert.equal(id,'rim')
      return {naturalWidth:2,naturalHeight:1}
    }
  }
  t.after(()=>{
    if(previous===undefined)delete globalThis.document
    else globalThis.document=previous
  })
  const feeds=Array.from({length:5},()=>({texture:new Texture()}))
  return car=>makeDashboard(car,feeds)
}

test('驾驶位不再挂载双手、衣袖或手臂骨架，盘面不计算手部接触阴影',t=>{
  const dashboard=dashboardFixture(t)
  for(const car of driverCars){
    const {group,update,spokes}=dashboard(car)
    assert.ok(spokes.material.uniforms.map.value.isTexture)
    for(const wheel of [0,39,-78,car.lock,-car.lock]){
      update({wheel,gear:'D',v:0},{hands:true,legs:true})
      group.traverse(obj=>{
        assert.ok(!obj.isSkinnedMesh&&!obj.isBone)
        assert.doesNotMatch(obj.name,/\b(hands?|sleeves?|arms?)\b/i)
        if(!obj.material?.isShaderMaterial)return
        assert.equal(Object.hasOwn(obj.material.uniforms,'contacts'),false)
        assert.doesNotMatch(obj.material.fragmentShader,/\bcontacts\b/)
      })
    }
  }
})

test('四车转向和回正时盘沿与辐条同轴旋转，触控拾取跟随盘面透明区域',t=>{
  const dashboard=dashboardFixture(t)
  for(const car of driverCars){
    const {group,update,rim,spokes}=dashboard(car)
    const rotor=rim.parent,mount=rotor.parent
    assert.equal(spokes.parent,rotor)
    const fixed=mount.position.clone()
    for(const wheel of [0,-90,-car.lock,180,car.lock,0]){
      update({wheel,gear:'R',v:-1},{legs:wheel>0})
      group.updateMatrixWorld(true)
      assert.ok(rim.visible&&spokes.visible&&rotor.visible&&mount.visible)
      assert.ok(mount.position.equals(fixed))
      const a=wheel*Math.PI/180
      assert.ok(Math.abs(rotor.rotation.z+a)<1e-9)
      function hit(mesh,x){
        // Stay off the seam at the torus's zero-angle vertex.
        const y=.0067
        const origin=mount.localToWorld(new Vector3(x*Math.cos(a)+y*Math.sin(a),y*Math.cos(a)-x*Math.sin(a),.2))
        const direction=new Vector3(0,0,-1).transformDirection(mount.matrixWorld)
        return new Raycaster(origin,direction).intersectObject(mesh).length>0
      }
      assert.ok(hit(rim,-.163)&&hit(rim,.163))
      assert.equal(hit(spokes,-.1),false)
      assert.equal(hit(spokes,.1),true)
    }
  }
})
