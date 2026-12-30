import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {aircraftScatter} from './src/render/light-scatter.js'
    export {glow} from './src/render/airframe-geometry.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,aircraftScatter,glow,dispose}=await import('data:text/javascript;base64,'+
  Buffer.from(source.outputFiles[0].contents).toString('base64'))

function fixture(){
  const root=new T.Group(),scene=new T.Scene()
  scene.fog=new T.FogExp2(0x22262d,.021)
  scene.add(root)
  const white=new T.SpriteMaterial({color:0xffffff})
  const red=new T.SpriteMaterial({color:0xff2211})
  const wing=new T.Group()
  root.add(wing)
  const light=glow(wing,white,1,34,2,11,'strobe')
  const beacon=glow(root,red,1,0,3,0,'beacon')
  for(const x of [-4.64,-5.07,4.64,5.07])glow(root,white,1,x,-1.12,-7.123,'landing').visible=false
  const wind={value:new T.Vector3()},field=new T.Texture()
  const layer=aircraftScatter(scene,root,1,field,wind,false)
  const halos=layer.root.getObjectByName('Airborne light scatter')
  const camera=new T.PerspectiveCamera(52,1,.5,9000)
  camera.position.set(10,8,30)
  camera.lookAt(0,0,0)
  return {scene,root,wing,light,beacon,halos,layer,camera,field,wind}
}

test('a fast yaw change keeps the glow at the physical bulb before the exterior draw',()=>{
  const {scene,root,wing,light,halos,layer,camera}=fixture()
  const socket=new T.Group()
  wing.add(socket)
  socket.position.set(.11,.18,-.25)
  socket.add(light)
  scene.updateMatrixWorld(true)
  socket.matrixAutoUpdate=light.matrixAutoUpdate=false
  root.position.set(4.18,5.7,-103)
  root.rotation.set(.07,.81,-.28,'YXZ')
  wing.position.y=2.03
  layer.update(camera,.1,.8)
  const expected=light.position.clone().add(socket.position).add(wing.position).applyQuaternion(root.quaternion)
  const actual=new T.Vector3().fromBufferAttribute(halos.geometry.attributes.lamp,0)
  assert.ok(actual.distanceTo(expected)<1e-5,actual.distanceTo(expected)+' m')
  assert.equal(halos.geometry.instanceCount,2)
})

test('cloud scatter follows flex, masks and original lamp state without taking ownership of shared resources',()=>{
  const {scene,root,wing,light,beacon,halos,layer,camera,field,wind}=fixture()
  const update=(contact=1,rain=1)=>layer.update(camera,contact,rain)
  update(0,0)
  assert.equal(layer.root.visible,false)
  update()
  const {geometry,material}=halos
  const {lamp,energy}=geometry.attributes
  assert.equal(geometry.instanceCount,2)
  assert.equal(material.uniforms.field.value,field)
  assert.deepEqual(material.uniforms.cellOrigin.value.toArray(),[0,0])
  wind.value.set(100,-400,1)
  update()
  assert.deepEqual(material.uniforms.cellOrigin.value.toArray(),[-100,113])
  assert.equal(material.uniforms.extinction.value,scene.fog.density)
  assert.equal(lamp.getX(0),34)
  assert.equal(lamp.getY(0),2)
  assert.ok(energy.getW(0)>energy.getW(1))
  const saturated=energy.getW(0)
  wing.position.y=2.125
  update(0,.5)
  assert.equal(lamp.getY(0),4.125)
  assert.ok(energy.getW(0)>0&&energy.getW(0)<saturated)
  wing.visible=false
  update()
  assert.equal(geometry.instanceCount,1)
  assert.ok(energy.getX(0)>energy.getY(0))
  beacon.visible=false
  update()
  assert.equal(halos.visible,false)
  wing.visible=true
  light.visible=false
  update()
  assert.equal(geometry.instanceCount,0)
  light.visible=true
  root.rotation.y=.5
  update()
  const world=light.getWorldPosition(new T.Vector3())
  assert.ok(Math.abs(lamp.getZ(0)-world.z)<1e-5)
  camera.position.z=800
  update()
  assert.equal(geometry.instanceCount,0)
  const released=[]
  for(const item of [geometry,material,light.material,field])item.addEventListener('dispose',()=>released.push(item))
  dispose(layer.root)
  assert.deepEqual(released,[geometry,material])
  dispose(root)
  field.dispose()
})

test('a travelling halo stays on a sub-metre lens in the far runway frame and in the local weather chart',()=>{
  const {root,halos,wing,light,camera,layer}=fixture()
  const world=new T.Vector3(),sample=new T.Vector3()
  const chart={angle:.75,point:(p,out)=>out.set(p.z+10,p.y,-p.x+16)}
  root.position.set(2345456.45,1730.1,-1658541.38)
  camera.position.add(root.position)
  root.rotation.set(-.03,-.831,.1)
  for(let i=0;i<26;i++){
    wing.position.y=.003*i
    layer.update(camera,1,1,chart)
    light.getWorldPosition(world)
    const p=sample.fromBufferAttribute(halos.geometry.attributes.lamp,0).add(halos.position)
    assert.ok(p.distanceTo(world)<.000004)
    const {cellOrigin,cloudAxes}=halos.material.uniforms
    assert.equal(cloudAxes.value.x,Math.cos(.75))
    const q=chart.point(root.position,sample)
    assert.equal(cellOrigin.value.x,(q.x+.34*q.y)%287)
  }
})
