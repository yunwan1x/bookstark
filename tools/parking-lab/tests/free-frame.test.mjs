import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {JourneyWorld}=await import('../src/scenes/free/world.js')
const {preloadJourney}=await import('../src/scenes/free/express-world.js')
const {journeyFleet}=await import('../src/scenes/free/traffic-view.js')
const {skyVault}=await import('../src/rendering/sky-vault.js')
const {cityVisibility}=await import('../src/scenes/city/visibility.js')
hooks.deregister()

test('进场时只提前上传大幅照片，画布和小图继续分帧，后到的相同纹理不会重排',()=>{
  const root=new JourneyWorld(),log=[]
  const photo=(w,h)=>new T.Texture({naturalWidth:w,naturalHeight:h})
  const small=photo(768,768),rock=photo(2048,2048),pavement=photo(1024,1024)
  const canvas=new T.Texture({width:2048,height:2048})
  const queue=preloadJourney(root,[],{a:{map:small},b:{map:rock},c:{map:canvas},d:{map:pavement},e:{map:rock}},{})
  const renderer={initTexture:t=>log.push(t)}
  root.userData.preparePhotos(renderer)
  assert.equal(root.userData.preparePhotos,undefined)
  assert.deepEqual(log,[rock,pavement])
  const late=photo(1500,1500)
  queue(new T.Group(),{maps:[rock,late]})
  for(const map of [small,canvas,late]){
    const previous=log.length
    root.userData.prepareExpress(renderer)
    assert.equal(log.length,previous+1)
    assert.equal(log.at(-1),map)
  }
  root.userData.prepareExpress(renderer)
  assert.equal(root.userData.prepareExpress,undefined)
})

test('恢复高速存档时货车共用天空，五张车身贴图优先分帧上传，离场只释放自有贴图',()=>{
  const root=new JourneyWorld(),scene=new T.Scene(),eye=new T.Camera(),target={}
  scene.add(root)
  const vault=skyVault(null,.41,new T.Color())
  const first=new T.Texture(),next=new T.Texture(),log=[]
  const queue=preloadJourney(root,[],{a:{map:first},b:{map:next}},{})
  const {fleet,approach}=journeyFleet(vault,{},queue)
  const near=fleet.userData.prepareCars().children
  assert.equal(near.length,2)
  const street=['su7','golf'].map(id=>fleet.getObjectByName('City '+id))
  assert.ok(street.every(m=>m?.isInstancedMesh&&!m.visible&&m.count===0))
  const paints=[...street,...near].map(m=>m.material)
  assert.equal(new Set(paints).size,4)
  const material=fleet.getObjectByName('Truck LOD 0').material
  const shader={uniforms:{},vertexShader:'',fragmentShader:''}
  material.onBeforeCompile(shader)
  const u=shader.uniforms
  assert.equal(u.roadSky.value,vault.map)
  assert.equal(u.skyDrift,vault.skyDrift)
  assert.equal(u.roadRotation.value,vault.sky.material.uniforms.rotation.value)
  const maps=['trafficPlates','freightWall','truckPanels','chassisMap','tailLenses'].map(k=>u[k].value)
  const released=[]
  for(const t of [...maps,vault.map])t.addEventListener('dispose',()=>released.push(t))
  let active=null
  const renderer={
    initTexture(map){log.push(map)},getRenderTarget:()=>active,setRenderTarget:t=>active=t,
    properties:{get(m){assert.ok(m===material||paints.includes(m)||m===fleet.getObjectByName('Coach glazing')?.material);return {}}},
    compile(mesh){log.push(mesh.material===material?'truck':mesh.name==='Coach glazing'?'coach windows':mesh.material)}
  }
  const advance=()=>root.userData.prepareExpress(renderer,eye,target)
  for(const [i,paint] of paints.entries()){
    advance()
    assert.equal(log.length,i+1)
    assert.equal(log.at(-1),paint)
  }
  log.length=0
  // Freight maps remain deferred until the motorway approach.
  advance()
  assert.deepEqual(log,[first])
  for(const map of maps){
    approach()
    const n=log.length
    advance()
    assert.equal(log.length,n+1)
    assert.equal(log.at(-1),map)
  }
  advance()
  advance()
  assert.deepEqual(log,[first,...maps,'truck','coach windows'])
  advance()
  assert.equal(log.at(-1),next)
  assert.equal(active,null)
  // Link both freight programs and each passenger program, then retire
  // the preparation callback on the following frame.
  for(let i=0;i<paints.length+3;i++)advance()
  approach()
  assert.equal(root.userData.prepareExpress,undefined)
  fleet.userData.dispose()
  assert.equal(released.length,maps.length)
  assert.deepEqual(new Set(released),new Set(maps))
  vault.map.dispose()
  assert.equal(released.at(-1),vault.map)
})

test('同一帧复用街景矩阵，后视镜新建的车辆实例继承父级变换，下一帧正常更新',t=>{
  const scene=new T.Scene(),world=new JourneyWorld(),street=new T.Group()
  const fleet=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial(),2)
  const camera=new T.PerspectiveCamera(54,1,.1,100)
  scene.add(world)
  world.add(street)
  street.add(fleet)
  fleet.setMatrixAt(0,new T.Matrix4().makeTranslation(0,0,-12))
  fleet.setMatrixAt(1,new T.Matrix4().makeTranslation(42,0,-12))
  const visibility=cityVisibility(street,[])
  t.after(()=>visibility.dispose())
  let updates=0
  const leaf=new T.Group()
  street.add(leaf)
  leaf.updateMatrixWorld=()=>updates++
  for(const x of [0,2,-3]){
    world.position.set(x,1,-3)
    street.position.set(.2,0,.5)
    fleet.position.set(.16,0,.8)
    visibility.begin(camera,0)
    scene.updateMatrixWorld()
    visibility.end()
    const first=updates
    world.reuseMatrices=true
    for(let pass=1;pass<=3;pass++){
      visibility.begin(camera,pass)
      scene.updateMatrixWorld()
      const active=street.children.filter(o=>o.visible&&o.isInstancedMesh)
      assert.equal(active.length,1)
      const [draw]=active
      assert.notEqual(draw,fleet)
      assert.equal(draw.count,1)
      assert.equal(draw.matrixWorld.elements[12],x+.2+.16)
      assert.deepEqual(draw.matrixWorld.elements,fleet.matrixWorld.elements)
      assert.equal(updates,first)
      visibility.end()
    }
    world.reuseMatrices=false
  }
  assert.equal(updates,3)
})

test('骑手模型异步加载后分帧预热两种动作和同一张纹理，轮询各自的程序',()=>{
  const scene=new T.Scene(),root=new JourneyWorld(),street=new T.Group()
  scene.add(root)
  const fog=root.userData.fog=new T.FogExp2()
  const queue=preloadJourney(root,[],{},{})
  const target={},camera=new T.Camera(),material=new T.MeshLambertMaterial({map:new T.Texture()})
  for(const poses of [25,3,25]){
    const g=new T.BufferGeometry()
    g.morphAttributes.position=Array.from({length:poses},()=>new T.Float32BufferAttribute([0,0,0],3))
    street.add(new T.InstancedMesh(g,material,1))
  }
  const log=[],props={}
  let active=null
  const renderer={
    initTexture(m){assert.equal(m,material.map);log.push('texture')},
    getRenderTarget:()=>active,setRenderTarget(t){active=t},
    properties:{get(m){assert.equal(m,material);return props}},
    compile(mesh,eye,world){
      assert.equal(active,target)
      assert.equal(eye,camera)
      assert.equal(world.fog,fog)
      const n=mesh.geometry.morphAttributes.position.length
      log.push(n)
      let ready=n===3
      props.currentProgram={
        isReady(){const value=ready;ready=true;return value},
        getUniforms(){log.push(-n)}
      }
    }
  }
  const step=()=>{
    const length=log.length
    root.userData.prepareExpress(renderer,camera,target)
    assert.ok(log.length<=length+1)
    assert.equal(scene.fog,null)
    assert.equal(active,null)
  }
  step()
  assert.equal(root.userData.prepareExpress,undefined)
  queue(street)
  for(let i=0;i<10&&root.userData.prepareExpress;i++)step()
  assert.deepEqual(log,['texture',25,3,-3,-25])
  assert.equal(root.userData.prepareExpress,undefined)
})
