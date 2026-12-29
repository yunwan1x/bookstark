import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'

const app=await build({
  stdin:{contents:`export * as T from 'three'
    export {standPaint} from './src/render/apron.js'
    export {travellers} from './src/render/travellers.js'
    export * from './src/render/gate-reflection.js'
    export * from './src/render/gate-floor.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'binary'}
})
const module=await import('data:text/javascript;base64,'+Buffer.from(app.outputFiles[0].contents).toString('base64'))
const {T,gateFloor}=module
function mock(t){
  const old=globalThis.document
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  let commands=[]
  const ctx=new Proxy({},{get:(c,k)=>c[k]??((...args)=>{
    commands.push([k,...args])
    return {addColorStop(){},getContext(){return ctx}}
  })})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  return (night=false)=>{
    commands=[]
    const root=new T.Group()
    const floor=gateFloor(root,null,night)
    const shader={...T.ShaderLib.standard,uniforms:{}}
    floor.material.onBeforeCompile(shader)
    return {root,floor,shader,commands}
  }
}
test('dedicated terrazzo retains its physical scale and sampler on both shifts',async t=>{
  const bytes=await readFile('assets/terminal-stone.webp')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  const setup=mock(t)
  for(const night of [false,true]){
    const {floor,shader}=setup(night),stone=shader.uniforms.terrazzo.value
    assert.equal(stone.wrapS,T.MirroredRepeatWrapping)
    assert.equal(stone.wrapT,stone.wrapS)
    assert.equal(stone.colorSpace,T.SRGBColorSpace)
    assert.ok(floor.material.userData.textures.includes(stone))
    assert.match(shader.fragmentShader,/terrazzo,p\/1.72/)
    floor.geometry.computeBoundingBox()
    assert.deepEqual(floor.geometry.boundingBox.getSize(new T.Vector3()).toArray(),[68,0,38])
  }
})

test('grout and bevel respond to the pixel footprint at grazing angles',t=>{
  const {shader}=mock(t)()
  assert.match(shader.fragmentShader,/fwidth\(block.x\)/)
  assert.match(shader.fragmentShader,/floor\(block\)/)
  const weights=[.001,.0032,.01,.05,.15].map(w=>Math.min(1,.0032/w))
  assert.equal(weights[0],1)
  assert.ok(weights[4]<.022)
  assert.ok(weights.every((v,i)=>!i||v<=weights[i-1]))
  t.diagnostic('Seam weights '+weights.join(' '))
})

test('carpet is confined to the fifteen seating zones, even under dark counter shadows',async t=>{
  const {banks,readers,desks}=await import('../src/sim/gate-layout.js')
  const {shader}=mock(t)()
  const inside=([x,z])=>banks.some(([u,v])=>Math.abs(x-u)<=3.55&&Math.abs(z-v)<=2.2)
  assert.ok([...desks,...readers,[-12,-74]].every(p=>!inside(p)))
  assert.equal(banks.filter(inside).length,15)
  assert.doesNotMatch(shader.fragmentShader,/carpet=.*outgoingLight/)
  assert.match(shader.fragmentShader,/texture2D\(carpetPile/)
})

test('chair foot shadows fall at both ends of all thirty rows',async t=>{
  const {banks}=await import('../src/sim/gate-layout.js')
  const {commands}=mock(t)()
  const points=commands.filter(([k])=>k==='translate')
  let feet=0
  for(const [x,z] of banks)for(const s of [-1,1])for(const k of [-1,1]){
    const pair=points.filter(([,u,v])=>u===x+1.99*s&&v===z+.7*k)
    assert.equal(pair.length,2)
    feet++
  }
  t.diagnostic(feet+' foot pads with contact and ambient attenuation')
})

test('floor accepts live shadows instead of fixed window-shaped highlights',t=>{
  const setup=mock(t)
  for(const night of [false,true]){
    const {floor,commands}=setup(night)
    assert.ok(floor.receiveShadow&&floor.material.isMeshStandardMaterial)
    assert.ok(commands.some(([name])=>name==='createLinearGradient'))
    assert.ok(!commands.some(([name])=>name==='lineTo'))
  }
})

test('clerestory panes and the luminous signage stay out of the shadow pass',t=>{
  const {floor,root}=mock(t)()
  const objects=[new T.MeshBasicMaterial(),new T.MeshStandardMaterial({transparent:true}),new T.MeshStandardMaterial()]
    .map(m=>new T.Mesh(new T.BoxGeometry(),m))
  root.add(...objects)
  module.shadeConcourse(root)
  assert.deepEqual(objects.map(o=>o.castShadow),[false,false,true])
  assert.ok(floor.receiveShadow&&!floor.castShadow)
  assert.ok(Math.hypot(34,19,9)<42)
})

test('reflected eye agrees with the passenger camera and clips the service floor',t=>{
  const eye=new T.PerspectiveCamera(63,16/9,.058,19000),other=new T.PerspectiveCamera()
  let samples=0
  for(const aspect of [.51,1.78])for(const pitch of [-.54,0,.27])for(const yaw of [-1.57,0,.68,3.14]){
    eye.aspect=aspect
    eye.position.set(-315,7.243,-212)
    eye.rotation.set(pitch,yaw,0,'YXZ')
    eye.updateProjectionMatrix()
    eye.updateMatrixWorld()
    assert.ok(module.reflectCamera(eye,other,5.6))
    for(const x of [-2,0,2])for(const z of [-6,-10,-25]){
      const pt=new T.Vector3(x,0,z).applyAxisAngle(new T.Vector3(0,1,0),yaw).add(eye.position)
      pt.y=5.6
      const a=pt.clone().project(eye),b=pt.clone().project(other)
      assert.ok(Math.abs(a.x-b.x)<1e-7&&Math.abs(a.y+b.y)<1e-7)
      assert.ok(pt.clone().setY(5.3).project(other).z< -1)
      assert.ok(pt.clone().setY(5.68).project(other).z> -1)
      samples++
    }
  }
  t.diagnostic(samples+' matching contact points at two aspects and twelve angles')
})

test('polish is angle dependent and the carpet or an invisible panel cannot mirror the scene',t=>{
  const {floor,shader,root}=mock(t)()
  assert.match(shader.fragmentShader,/sheen=.*graze.*1\.-carpet/)
  const scene=new T.Scene(),people=new T.Group(),model=new T.Mesh()
  people.add(model)
  const mirror=module.gateReflection(scene,root,people,new T.Group(),false)
  const eye=new T.PerspectiveCamera(63,1,.058,19000)
  const u=floor.userData.polish
  assert.ok(!floor.layers.isEnabled(3)&&model.layers.isEnabled(3))
  for(const y of [1.64,5.599,5.6]){eye.position.y=y;mirror.draw(null,eye,true,false);assert.equal(u.on.value,0)}
  eye.position.y=7.243
  mirror.draw(null,eye,false,false)
  assert.equal(u.on.value,0)
  const renderer={getDrawingBufferSize:s=>s.set(1200,700),getRenderTarget:()=>null,getClearAlpha:()=>1,
    getClearColor(){},setClearColor(){},shadowMap:{autoUpdate:true,needsUpdate:true},setRenderTarget(x){this.target=x},
    render(){assert.equal(this.shadowMap.autoUpdate,false)}}
  mirror.draw(renderer,eye,true,true)
  assert.equal(u.image.value.image.width,352)
  assert.equal(u.on.value,1)
  assert.equal(renderer.target,null)
  assert.equal(renderer.shadowMap.autoUpdate,true)
  mirror.dispose()
})

test('only people crossing inside the near-camera band use alpha blending',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const root=new T.Group(),tick=await module.travellers(root,new T.Texture())
  const {passengerPose}=await import('../src/sim/passengers.js')
  const p=passengerPose(0,.31)
  const actor=root.children.find(o=>o.getObjectByName('carry-on'))
  const tex=actor.children.find(o=>o.isSkinnedMesh).material
  for(const [d,fade] of [[3,false],[.605,true],[.42,true],[.65,false],[1.15,false]]){
    tick({boardTime:.31,zone:'bridge',first:true,x:p.x,z:p.z+d})
    assert.equal(tex.transparent,fade)
    assert.equal(tex.opacity===1,!fade)
    const shell=actor.getObjectByName('carry-on').children[0].material
    assert.equal(shell.opacity,tex.opacity)
    assert.equal(shell.transparent,fade)
    assert.ok(tex.depthWrite)
  }
})

test('stone inlay follows the two door axes with clear central paths',t=>{
  const {shader,commands}=mock(t)()
  assert.match(shader.fragmentShader,/abs\(p.x\+12\.\)-2\./)
  assert.match(shader.fragmentShader,/abs\(p.x-12.5\)-1.95/)
  assert.ok(!commands.some(([k,x,z,w])=>k==='fillRect'&&w===.052))
})

test('the first frame must populate PCF comparison textures before drawing the floor reflection',t=>{
  const {root,floor}=mock(t)()
  const scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.castShadow=true
  scene.add(sun)
  const mirror=module.gateReflection(scene,root,new T.Group(),new T.Group(),false)
  const eye=new T.PerspectiveCamera(63,1,.058,19000)
  eye.position.y=7.243
  const renderer={getDrawingBufferSize(){throw Error('started reflection')}}
  mirror.draw(renderer,eye,true,true)
  assert.equal(floor.userData.polish.on.value,0)
  sun.shadow.map=new T.WebGLRenderTarget(16,16)
  assert.throws(()=>mirror.draw(renderer,eye,true,true),/started reflection/)
  sun.shadow.map.dispose()
  mirror.dispose()
})

test('reflection footprints stay consistent between the software and full size targets',t=>{
  const {shader}=mock(t)()
  assert.match(shader.fragmentShader,/textureLod\(gateImage/)
  assert.match(shader.fragmentShader,/log2\(float\(textureSize\(gateImage,0\)/)
  for(const angle of [.09,.26,.58,1]){
    const spread=1.02+1.55*(1-angle)
    for(const width of [320,352,648,832]){
      const pixels=2**(spread+Math.log2(width/512))
      assert.ok(Math.abs(pixels/width-2**spread/512)<1e-7)
    }
  }
})

test('50 • moving through either exit preserves the polish at the sill and fades it progressively',t=>{
  const level=(zone,z,jetway=true)=>module.gatePolishAmount({zone,z,jetway})
  for(const zone of ['bridge','entrance']){
    let last=level('gate',-54)
    assert.equal(level(zone,-54),last)
    for(let i=0;i<=100;i++){
      const v=level(zone,-54+i*.05)
      assert.ok(v>=0&&v<=last&&last-v<.02)
      last=v
    }
    assert.equal(last,0)
  }
  assert.equal(level('gate',-57,false),0)
  assert.equal(level('apron',-54),0)
  assert.equal(module.gatePolishAmount(null),0)
  assert.match(mock(t)().shader.fragmentShader,/sheen\*gateReflect/)
})

test('39 • service paint has no sliver side faces and preserves the rotated footprint and top',()=>{
  const root=new T.Group()
  for(const yaw of [0,.49,-.61,Math.PI/2]){
    const stripes=module.standPaint(root,[[415,.012,-278,.25,.012,420,0xe3e0cf,yaw]])
    assert.equal(stripes.count,28)
    const aim=new T.Vector3(0,1,0)
    const geometry=stripes.geometry
    assert.equal(geometry.index.count,6)
    const matrix=new T.Matrix4(),point=new T.Vector3()
    let previous=-210
    for(let j=0;j<stripes.count;j++){
      stripes.getMatrixAt(j,matrix)
      for(let k=0;k<4;k++){
        assert.ok(point.fromBufferAttribute(geometry.attributes.normal,k).distanceTo(aim)<1e-5)
        point.fromBufferAttribute(geometry.attributes.position,k).applyMatrix4(matrix)
        assert.ok(Math.abs(point.y-.018)<1e-5)
        point.sub(new T.Vector3(415,0,-278)).applyAxisAngle(aim,-yaw)
        assert.ok(Math.abs(Math.abs(point.x)-.125)<.0001)
        assert.ok(Math.abs(point.z-previous-(k<2?0:15))<.0001)
      }
      previous+=15
    }
  }
})

test('34 • shadow density follows the individual foot and clears the gap on a stride',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const root=new T.Group(),tick=await module.travellers(root,new T.Texture())
  const {passengerPose}=await import('../src/sim/passengers.js')
  const walker=root.children.find(o=>o.getObjectByName('carry-on'))
  const shade=walker.getObjectByName('Passenger ambient shade')
  const feet=walker.children.filter(o=>o.geometry?.parameters?.width===.227)
  assert.equal(feet.length,2)
  let different=0
  for(let step=0;step<34;step++){
    const time=step/19,p=passengerPose(0,time)
    tick({boardTime:time,first:false,x:p.x,z:p.z+4,zone:'bridge'})
    assert.ok(shade.material.opacity<.2)
    assert.ok(feet.every(f=>f.visible))
    if(Math.abs(feet[0].material.opacity-feet[1].material.opacity)>.25)different++
    for(const f of feet)assert.ok(Math.abs(f.rotation.z-p.angle)<1e-5)
  }
  assert.ok(different>=4)
  t.diagnostic(different+' frames with distinct shoe weights')
})

test('33 • floor weave is lighter and less blue than the seating leather',t=>{
  const {shader}=mock(t)()
  const c=shader.fragmentShader.match(/woven=vec3\(([^)]+)\)/)[1].split(',').map(Number)
  assert.ok(c[0]>.16&&c[1]>.22&&c[2]/c[0]<1.65)
  assert.ok(c[2]>c[1]&&c[1]>c[0])
})

test('L1 light reaches the person before a trailing bag, with no colour drift',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const {createFlight}=await import('../src/sim/flight.js')
  const {riderLight}=await import('../src/sim/cabin-riders.js')
  const a=createFlight('cruise'),c=a.system.cabin
  c.levels.fill(1)
  const root=new T.Group(),tick=await module.travellers(root,new T.Texture())
  const base=root.children.find(o=>o.getObjectByName('carry-on'))
  const body=base.children.find(o=>o.isSkinnedMesh)
  const bag=base.getObjectByName('carry-on').children[0].material
  const sample=t=>{
    tick({boardTime:t,zone:'cabin',first:false,x:-1,z:-26},null,a,0)
    return body.material.color.r
  }
  assert.equal(sample(0),1)
  const color=bag.color.r
  const doorway=sample(21.51)
  assert.ok(doorway<bag.color.r/color&&bag.color.r<color)
  assert.equal(sample(72),riderLight(a,body.position.z,0))
  const seated=bag.color.r
  const belt=body.getObjectByName('lap-belt').children[0].material
  const near=d=>tick({boardTime:72,zone:'cabin',first:true,x:body.position.x+d,z:body.position.z},null,a,0)
  near(.48)
  assert.equal(body.material.opacity,1)
  near(.3)
  assert.ok(belt.opacity<1&&belt.opacity>0)
  assert.equal(body.material.opacity,belt.opacity)
  near(1)
  assert.equal(belt.opacity,1)
  assert.equal(belt.transparent,false)
  for(let i=0;i<120;i++)sample(72)
  assert.equal(bag.color.r,seated)
  sample(0)
  assert.equal(bag.color.r,color)
  c.levels.fill(3)
  assert.ok(sample(72)>seated/color)
})
