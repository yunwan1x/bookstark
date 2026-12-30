import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'
import {riderLight,riders} from '../src/sim/cabin-riders.js'
import {passengerCount} from '../src/sim/passengers.js'
import {cabinWalkState,doorZ,floorHeight,upperRise} from '../src/sim/walk.js'
import {windowLight} from '../src/render/cabin-sun.js'

// Use the real skinned actors and shader chunks, replacing image decoding
// only. Render hooks are invoked in the same order as the colour pass.
const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {travellers} from './src/render/travellers.js'
    export {captain,captainLight} from './src/render/captain.js'
    export {createCabinWalk} from './src/render/cabin-walk.js'
    export {cabinBeams} from './src/render/cabin-beams.js'
    export {cabinRiders} from './src/render/cabin-riders.js'
    export {dispose,retireBranch} from './src/render/primitives.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,travellers,captain,captainLight,createCabinWalk,cabinBeams,cabinRiders,dispose,retireBranch}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function setup(t,model){
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const cabin=new T.Group(),flight=createFlight('cruise',{model})
  const beams=cabinBeams(new T.Scene(),cabin),sky=new T.Vector4(0,0,0,0)
  Object.assign(cabin.userData,{cabinDay:.46,cabinSky:{value:sky},
    cabinUp:{value:new T.Vector3(0,1,0)},cabinBeams:beams})
  return {cabin,flight,sky,rays:beams.local.value}
}
function shader(m){
  const base=T.ShaderLib[m.isMeshBasicMaterial?'basic':m.isMeshLambertMaterial?'lambert':'standard']
  const s={...base,uniforms:{}}
  m.onBeforeCompile(s)
  return s
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,a+' differs from '+b)

test('L1, seated travellers and cases share the current sky without inheriting it at the terminal',async t=>{
  const {cabin,flight,sky,rays}=setup(t,'a380')
  const root=new T.Group(),board=await travellers(root,new T.Texture(),cabin)
  const groups=root.children.filter(o=>o.children.some(c=>c.isSkinnedMesh))
  const actors=groups.map(o=>o.children.find(c=>c.isSkinnedMesh))
  const body=actors[0],m=body.material,belt=body.getObjectByName('lap-belt').children[0].material
  const bag=groups[0].getObjectByName('carry-on'),shell=bag.children[0].material
  const patch=groups[0].getObjectByName('Passenger ambient shade').material
  const fabric=shader(m),u=fabric.uniforms,bagLight=shader(shell).uniforms
  const original=shell.color.r
  assert.equal(u.portraitMap.value,m.portraitMap)
  assert.match(fabric.fragmentShader,/mix\(gl_FragColor.rgb,beforeFog,insideCabin\)/)
  assert.equal(shader(belt).uniforms.riderBeam,u.riderBeam)
  assert.equal(shader(patch).uniforms.insideCabin,u.insideCabin)
  board({boardTime:21.51,x:0,z:doorZ,zone:'cabin'},null,flight,0)
  m.onBeforeRender()
  shell.onBeforeRender()
  assert.ok(u.insideCabin.value>bagLight.insideCabin.value&&bagLight.insideCabin.value>0)
  near(u.riderBeam.value.x,1-u.insideCabin.value)
  near(bagLight.riderBeam.value.x,1-bagLight.insideCabin.value)

  const aboard=()=>board({airborne:true,flight,boardTime:72,x:0,z:0})
  aboard()
  root.updateMatrixWorld(true)
  assert.equal(groups.filter(g=>g.visible).length,passengerCount)
  for(let i=0;i<passengerCount;i++){
    const {model}=board.sources[i],live=actors[i]
    near(live.position.x,riders[i].x)
    near(live.position.z,riders[i].z)
    assert.equal(live.getObjectByName('lap-belt').visible,true)
    assert.equal(model.getObjectByName('lap-belt'),undefined)
    assert.equal(model.geometry,live.geometry)
    assert.equal(model.material.portraitMap,live.material.portraitMap)
    assert.equal(shader(model.material).uniforms.insideCabin,undefined)
    assert.equal(model.material.fog,true)
  }
  // Aim through a real pane from the animated face. Independently recover
  // the head and shoulder centres from the hierarchy in world coordinates.
  const joint=(name,dy=0,dz=0)=>{
    const point=new T.Vector3(0,dy,dz).applyMatrix4(body.skeleton.getBoneByName(name).matrixWorld)
    point.y-=floorHeight
    return point
  }
  const face=joint('Head',.08,.075)
  const ray=new T.Vector3(-2.975,.72+.862*.234/.482,-26.95+32.5*.666).sub(face).normalize()
  rays[0].set(ray.x,ray.y,ray.z,.68)
  rays[1].set(0,1,0,1)
  rays[2].set(ray.x,ray.y,ray.z,.17)
  sky.set(.32,-.16,0,0)
  belt.onBeforeRender()
  shell.onBeforeRender()
  const visible=.5*windowLight(face,ray,true)+.25*windowLight(joint('Shoulder-1'),ray,true)+
    .25*windowLight(joint('Shoulder1'),ray,true)
  assert.ok(visible>=.5)
  near(u.riderBeam.value.x,.68*visible)
  near(u.riderBeam.value.y,0)
  near(u.riderBeam.value.z,.17*visible)
  near(m.color.r,riderLight(flight,body.position.z,.78))
  near(bagLight.insideCabin.value,1)
  near(shell.color.r,original*riderLight(flight,bag.position.z,.78))
  aboard()
  rays[0].w=0
  m.onBeforeRender()
  near(u.riderBeam.value.x,0)
  board({boardTime:0,x:0,z:-51,zone:'bridge'},null,flight)
  near(m.color.r,1)
  near(shell.color.r,original)
  assert.deepEqual(u.riderBeam.value.toArray(),[1,1,1])

  const standby=await cabinRiders(cabin,.46,board.sources,flight.model)
  const party=cabin.getObjectByName('seated-travellers').children.slice(0,passengerCount)
  const camera=new T.PerspectiveCamera(100,1,.02,45)
  camera.position.set(-1.2,1.2,-2)
  standby(flight,camera,false)
  assert.equal(party.filter(o=>o.visible).length,passengerCount)
  aboard()
  standby(flight,camera,true)
  assert.ok(party.every(o=>!o.visible))
  const releases=[m,m.map,m.portraitMap,body.geometry,body.skeleton,belt,shell].map(item=>{
    // Skeleton.dispose frees its bone texture without dispatching an
    // event. Count actual calls and still invoke the original method.
    const release=t.mock.method(item,'dispose')
    return ()=>release.mock.callCount()
  })
  retireBranch(root,[cabin])
  assert.deepEqual(releases.map(n=>n()),[1,0,0,0,1,1,1])
  dispose(cabin)
  assert.ok(releases.every(n=>n()===1))
})

test('third-person pilot returns to exterior fog and colour, then follows the detached upper deck',async t=>{
  const {cabin,flight,sky,rays}=setup(t,'b748')
  const pilot=await captain(),body=pilot.model,update=captainLight(cabin,body)
  const u=shader(body.material).uniforms
  for(const [zone,x,expect] of [['bridge',-4.3,0],['bridge',-3.1,.5],['cabin',-1.32,1],
    ['stairs',-3.1,.5],['apron',-.7,0]]){
    const w={x,z:doorZ,height:floorHeight,zone,phase:0,blend:0,time:0,facing:0}
    body.position.set(x,w.height,w.z)
    update(flight,w)
    pilot.pose(w)
    body.material.onBeforeRender()
    near(u.insideCabin.value,expect)
    near(u.riderBeam.value.x,1-expect)
    near(body.material.color.r,T.MathUtils.lerp(1,riderLight(flight,w.z,.46),expect))
    assert.ok(body.material.fog)
  }
  dispose(body)
  const walk=await createCabinWalk(cabin,flight),w=cabinWalkState(flight)
  const actor=cabin.getObjectByName('Onboard captain'),model=actor.children.find(o=>o.isSkinnedMesh)
  const lens=new T.PerspectiveCamera(),light=shader(model.material).uniforms
  w.first=false
  near(w.height,floorHeight+upperRise)
  cabin.position.set(2573951.99,11525.12,-1908099.473)
  cabin.rotation.set(.135,-2.11,.49,'YXZ')
  walk.frame(lens,w,flight)
  assert.ok(actor.visible)
  sky.set(-.32,-.16,0,0)
  rays[0].set(0,1,0,1)
  model.material.onBeforeRender()
  near(light.riderBeam.value.x,0)
  near(light.insideCabin.value,1)
  near(model.material.color.r,riderLight(flight,w.z,.22,true))
  assert.equal(model.material.fog,false)
  walk.hide()
  assert.equal(actor.visible,false)
  walk.dispose()
  assert.equal(cabin.children.length,0)
})
