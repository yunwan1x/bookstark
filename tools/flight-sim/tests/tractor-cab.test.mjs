import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {holdZ,trainOffset} from '../src/sim/player-turn.js'

const bundle=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {captain} from './src/render/captain.js'
    export {vehicleWheels} from './src/render/shuttle-finish.js'
    export {standTractor} from './src/render/stand-tractor.js'
    export {blades,tugState,lampX,lampY,lampZ} from './src/render/tractor-cab.js'
    export {palmAnchor} from './src/render/tractor-driver.js'
    export {dispose} from './src/render/primitives.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,captain,vehicleWheels,standTractor,blades,tugState,lampX,lampY,lampZ,palmAnchor,dispose}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const near=(a,b,tolerance=.0001)=>assert.ok(Math.abs(a-b)<tolerance,`${a} ≠ ${b}`)

test('the two moving lips stay on the raked windshield, inside the seals and clear of one another',()=>{
  const rest=tugState(0,true).angle
  const length=Math.hypot(.197,.996)
  let peak=rest
  for(let i=0;i<=400;i++){
    const seconds=i*.01
    const {angle}=tugState(seconds,true)
    peak=Math.max(peak,angle)
    near(tugState(seconds,false).angle,rest)
    const parts=blades(angle)
    for(const side of [-1,1]){
      const blade=parts[side<0?2:5]
      for(const [x,y,z] of blade.slice(0,2)){
        const reach=((x+2.146)*.197+(y-1.107)*.996)/length
        const gap=((y-1.107)*.197-(x+2.146)*.996)/length
        near(gap-blade[2]/2,.0005)
        assert.ok(reach>.08&&reach<length-.055)
        assert.ok(z*side>.03&&z*side<.916-.059*reach/length-.046)
      }
    }
  }
  assert.ok(peak-rest>.85)
  near(tugState(2,true).angle,rest)
})

function uniforms(mesh){
  const material=mesh.material
  const stock=T.ShaderLib[material.isMeshBasicMaterial?'basic':material.isMeshPhysicalMaterial?'physical':'standard']
  const shader={vertexShader:stock.vertexShader,fragmentShader:stock.fragmentShader,uniforms:{}}
  material.onBeforeCompile(shader)
  return shader.uniforms
}

async function tug(t,wet){
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const sources=[]
  sources[5]=await captain(5)
  sources[7]=await captain(7)
  const original=globalThis.document
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const gradient=()=>({addColorStop(){}})
  const context=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>context})}
  const scene=new T.Scene(),train=new T.Group()
  scene.userData.aggregate=new T.Texture()
  scene.add(train)
  train.rotation.y=-Math.PI/2
  train.position.set(9.42,0,0)
  const operate=standTractor(train,new T.MeshStandardMaterial(),vehicleWheels(),sources,wet)
  const root=train.children[0]
  let driver
  root.traverse(o=>{
    assert.ok(!o.isLight)
    if(o.isSkinnedMesh)driver=o
  })
  const update=seconds=>{
    train.position.z=trainOffset({seconds})
    operate(train.position.z,seconds)
    scene.updateMatrixWorld(true)
  }
  t.after(()=>dispose(scene))
  return {root,driver,sources,scene,update}
}

test('reversing uses the current train movement, preserves the crew source and keeps both hands on the rim',async t=>{
  const {root,driver,sources,update}=await tug(t,true)
  const ring=root.getObjectByName('Tractor steering wheel')
  const lens=root.getObjectByName('Tractor lamp clusters')
  const glass=root.getObjectByName('Tractor glazing')
  const arms=root.getObjectByName('Tractor fittings and wipers')
  const beacon=root.getObjectByName('Tractor amber beacon')
  const roof=root.children.find(o=>o.material?.name==='Tractor cab roof')
  const {tugBearing}=uniforms(beacon)
  assert.equal(uniforms(roof).tugBearing,tugBearing)
  const original=sources[5].model
  assert.equal(driver.geometry,original.geometry)
  assert.notEqual(driver.skeleton,original.skeleton)
  assert.notEqual(driver.material,original.material)
  assert.equal(uniforms(driver).safety.value,2)
  assert.ok(arms.receiveShadow&&glass.receiveShadow&&ring.receiveShadow)
  assert.ok(glass.material.forceSinglePass&&!glass.material.depthWrite)
  const {tugReverse}=uniforms(lens),{cabStation,bladePhase}=uniforms(glass)
  const head=driver.skeleton.getBoneByName('Head')
  const sourceHead=original.skeleton.getBoneByName('Head')
  const entry=sourceHead.quaternion.clone()
  for(const seconds of [0,29,29,50,56,28.5,0]){
    update(seconds)
    const backing=seconds===29||seconds===28.5
    near(tugReverse.value,+backing)
    near(head.rotation.y,backing?-.48:0)
    near(cabStation.value.x,holdZ-4.6+trainOffset({seconds}))
    near(cabStation.value.y,9.42)
    near(bladePhase.value,tugState(seconds,true).phase)
    near(tugBearing.value.x,Math.cos(seconds*6.3))
    near(tugBearing.value.y,Math.sin(seconds*6.3))
    for(const side of [-1,1]){
      const elbow=driver.skeleton.getBoneByName('Elbow'+side)
      const local=ring.worldToLocal(elbow.localToWorld(palmAnchor(driver,side)))
      near(local.z,0,.003)
      near(local.length(),ring.geometry.parameters.radius,.003)
    }
    assert.ok(sourceHead.quaternion.equals(entry))
    const version=arms.instanceMatrix.version
    update(seconds)
    assert.equal(arms.instanceMatrix.version,version)
  }
})

test('only the wet night pass projects dipped light and it begins at the projector lenses',async t=>{
  const {root,update,scene}=await tug(t,true)
  update(50)
  const beam=root.getObjectByName('Tractor low beams')
  const lights=root.getObjectByName('Tractor lamp clusters')
  const {position,uv}=lights.geometry.attributes
  assert.equal(uniforms(beam).tugGround.value,scene.userData.aggregate)
  assert.ok(beam.material.depthTest&&!beam.material.depthWrite&&beam.material.transparent)
  assert.equal(beam.material.blending,T.AdditiveBlending)
  near(beam.position.x+beam.geometry.parameters.width/2,lampX)
  assert.ok(beam.position.y>0&&beam.position.y<.03)
  for(const i of [0,8]){
    near(position.getX(i),lampX)
    const u=(789/1254-uv.getX(i))/(uv.getX(i+1)-uv.getX(i))
    const v=(1-173/1254-uv.getY(i))/(uv.getY(i+3)-uv.getY(i))
    near(Math.abs(T.MathUtils.lerp(position.getZ(i),position.getZ(i+1),u)),lampZ,.004)
    near(T.MathUtils.lerp(position.getY(i),position.getY(i+3),v),lampY,.006)
  }
})

test('dry day leaves the headlight footprint out and parks the blades during reversing',async t=>{
  const {root,update}=await tug(t,false)
  assert.equal(root.getObjectByName('Tractor low beams'),undefined)
  const arms=root.getObjectByName('Tractor fittings and wipers')
  const {bladePhase}=uniforms(root.getObjectByName('Tractor glazing'))
  const rest=arms.instanceMatrix.array.slice()
  for(const seconds of [0,24,29,49,56,63]){
    update(seconds)
    assert.equal(bladePhase.value,0)
    assert.deepEqual(arms.instanceMatrix.array,rest)
  }
})
