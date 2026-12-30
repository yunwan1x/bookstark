import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {makeCar}=await import('../src/vehicles/cars.js')
const {resolvePanelJoints}=await import('../src/rendering/panel-joints.js')
const {makeMeasureCamera}=await import('../src/training/measure-camera.js')
const {Scene,Group,Vector3}=await import('three')
hook.deregister()

test('海豹的充电口、前盖与尾门按原有两条边投影，不改变测量和阴影的面',()=>{
  const car={...fleet.find(c=>c.id==='sealdmi'),separateFrontWipers:true}
  const body=makeCar(car).children[0],source=body.geometry
  const runs=source.userData.panelJoints
  const long=runs.filter(([a,b,across])=>!across&&b-a>6)
  const part=i=>source.attributes.surface.getX(source.index.getX(i))
  assert.equal(long.filter(([a])=>part(a)===6).length,8)
  assert.equal(long.filter(([a])=>part(a)===9).length,10)
  assert.equal(long.filter(([a])=>part(a)===3).length,20)
  assert.equal(long.length,128)
  assert.equal(runs.filter(([a,b,across])=>!across&&b-a===6).length,130)
  assert.ok(runs.some(run=>run[2]))
  const snapshot=source.index.array.slice()
  const mesh=resolvePanelJoints(body)
  const geometry=mesh.geometry
  assert.equal(mesh.material.defines.PANEL_TRIM,1)
  assert.equal(body.material.defines.PANEL_TRIM,undefined)
  assert.equal(mesh.material.uniforms.signalState,body.material.uniforms.signalState)
  const {position,opposite,along}=geometry.attributes
  const original=source.attributes.position
  let j=0
  for(const [a,b] of runs){
    assert.equal((b-a)%6,0)
    for(let i=a;i<b;i++){
      const v=geometry.index.getX(j++),u=snapshot[i]
      assert.equal(geometry.attributes.surface.getX(v),source.attributes.surface.getX(u))
      assert.ok([3,6,7,9,15].includes(part(i)))
      // An all-ones tag makes a rubber cut receive the underlying paint.
      // Ceramic frit on a windscreen must retain full glass shading too.
      const optics=source.attributes.uv
      if(part(i)===6)assert.ok(optics.getX(u)<.9999||optics.getY(u)<.9999)
      if(part(i)===15)assert.ok(Math.abs(optics.getX(u)-.5)>.0001||optics.getY(u)<.9999)
      for(const get of ['getX','getY'])
        assert.equal(geometry.attributes.uv[get](v),source.attributes.uv[get](u))
      for(const get of ['getX','getY','getZ']){
        assert.equal(position[get](v),original[get](u))
        assert.equal(position[get](v^1),opposite[get](v))
      }
      assert.ok(Math.abs(Math.hypot(along.getX(v),along.getY(v),along.getZ(v))-1)<1e-6)
    }
  }
  assert.equal(j,geometry.index.count)
  assert.equal(j+body.geometry.index.count,snapshot.length)
  assert.equal(body.geometry.attributes.position,source.attributes.position)
  const sphere=body.geometry.boundingSphere,vertex=new Vector3()
  source.computeBoundingSphere()
  assert.ok(sphere.radius<source.boundingSphere.radius)
  for(let i=0;i<original.count;i++)assert.ok(sphere.containsPoint(vertex.fromBufferAttribute(original,i)))
  assert.deepEqual(source.index.array,snapshot)
  assert.equal(makeCar(car).children[0].geometry,source)
  assert.equal(resolvePanelJoints(body),undefined)
  assert.equal(mesh.material.depthWrite,true)
  assert.equal(mesh.material.depthTest,true)
  for(const w of [672,1080,1920]){
    mesh.onBeforeRender({getCurrentViewport:v=>v.set(0,0,w,612)})
    assert.equal(mesh.material.uniforms.viewport.value.z,w)
  }
  const released=[]
  for(const g of [source,body.geometry,geometry])
    g.addEventListener('dispose',()=>released.push(g))
  mesh.material.dispose()
  assert.deepEqual(released,[body.geometry,geometry])
  assert.deepEqual(Object.keys(body.geometry.attributes),[])
  assert.equal(source.attributes.position,original)
})

test('测量相机从机盖正上方仍命中实体橡胶条的精确高度',()=>{
  const car={...fleet.find(c=>c.id==='sealdmi'),separateFrontWipers:true}
  const player=makeCar(car),body=player.children[0],g=body.geometry
  const [start,end]=g.userData.panelJoints.find(([a,b,across])=>
    !across&&g.attributes.surface.getX(g.index.getX(a))===6&&g.attributes.position.getZ(g.index.getX(b-1))<-.9)
  const j=start+6*Math.floor((end-start)/12)
  const target=new Vector3()
  for(let i=0;i<3;i++)target.add(new Vector3().fromBufferAttribute(g.attributes.position,g.index.getX(j+i)))
  target.divideScalar(3)
  const measure=makeMeasureCamera(new Scene())
  measure.begin({view:1,measure:{center:target,distance:1}},1,{},car,{parked:[]})
  const pick=()=>{
    player.updateMatrixWorld(true)
    measure.surfaces(new Group(),new Group(),player,car)
    const hit=measure.pick(.5,.5)
    assert.equal(hit.object,'car')
    assert.ok(Math.abs(hit.y-target.y)<1e-6)
    return hit
  }
  const before=pick()
  resolvePanelJoints(body)
  assert.deepEqual(pick(),before)
  measure.clear()
})

test('镜壳和无标记模型使用原网格',()=>{
  const car={...fleet.find(c=>c.id==='sealdmi'),separateFrontWipers:true,noHousing:true}
  const mirror=makeCar(car).children[0]
  assert.equal(resolvePanelJoints(mirror),undefined)
  assert.equal(resolvePanelJoints(makeCar().children[0]),undefined)
})
