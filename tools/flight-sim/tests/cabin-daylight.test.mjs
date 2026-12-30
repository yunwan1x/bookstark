import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {rainIllumination} from './src/render/rain-volume.js'
    export {cabinReference,createCabinDaylight} from './src/render/cabin-daylight.js'
    export {passengerCabin} from './src/render/passenger.js'
    export {flightdeck} from './src/render/flightdeck.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty','.svg':'empty'}
})
const {T,cabinReference,createCabinDaylight,rainIllumination,passengerCabin,flightdeck}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const moon=new T.Vector3(74,112,-48),sunset=new T.Vector3(-29,23,-124)
const weather={width:8,data:new Uint8Array(8*8*4).fill(128)}
const zero=new T.Vector3()
const near=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected)

test('loading the cabin inside a cloud cannot bias the sill colour on a later clear flight',()=>{
  for(const intensity of [.17,.69,.92]){
    const scene=new T.Scene()
    scene.environmentIntensity=intensity
    const clear=cabinReference(scene)
    scene.userData.clearEnvironment=intensity
    for(const contact of [1,.41,0,1]){
      scene.environmentIntensity=intensity*(1-contact*(intensity===.17?.64:.32))
      near(cabinReference(scene),clear)
    }
  }
})

test('the column overhead blocks the direct source below cloud and restores it continuously on exit',()=>{
  const sampler=createCabinDaylight(),plane=new T.Group()
  const sky=h=>{
    plane.position.y=h
    return {...sampler.sample(weather,zero,plane,moon)}
  }
  const stand=sky(5),middle=sky(1870),above=sky(3900)
  assert.ok(stand.through<.001&&middle.through<.01)
  assert.ok(stand.forward>middle.forward&&middle.forward<above.forward)
  assert.ok(above.right>above.left&&above.left>middle.left)
  near(above.through,1)
  let prev=sky(2600)
  for(let h=2601;h<=3540;h++){
    const now=sky(h)
    assert.ok(now.through>=prev.through)
    assert.ok(Math.abs(now.right-prev.right)<.003&&Math.abs(now.forward-prev.forward)<.003)
    prev=now
  }
})

test('the moving weather field and airframe orientation determine the spill independently of camera position',()=>{
  const sampler=createCabinDaylight(),plane=new T.Group()
  const field={width:8,data:Uint8Array.from(weather.data,(_,i)=>68+(i%191))}
  plane.position.set(1240,2680,-798)
  const first={...sampler.sample(field,zero,plane,moon)}
  const exterior=rainIllumination(field,zero,plane.position,moon)
  assert.deepEqual(sampler.sample({},zero,plane,moon,exterior),first)
  plane.position.add(new T.Vector3(345,0,-432))
  const after=sampler.sample(field,new T.Vector3(345,-432,1),plane,moon)
  for(const key of ['left','right','forward','through','shift'])near(after[key],first[key])
  const low={...sampler.sample(null,zero,plane,sunset)}
  assert.ok(low.warm&&low.left>low.right)
  plane.rotation.y=Math.PI
  const reverse=sampler.sample(null,zero,plane,sunset)
  near(reverse.left,low.right)
  near(reverse.right,low.left)
  assert.ok(reverse.forward<low.forward&&reverse.shift*low.shift<0)
  plane.rotation.set(.4,1.5,-.35,'YXZ')
  const rolled=sampler.sample(null,zero,plane,sunset)
  near(rolled.direction.clone().applyQuaternion(plane.quaternion).distanceTo(sunset.clone().normalize()),0)
})

const finish=(_,options)=>new T.MeshStandardMaterial(options)
function canvas(t){
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const gradient=()=>({addColorStop(){}})
  const context=()=>new Proxy({keyLayout:null,airbus:false,getImageData:()=>({data:[]}),
    createRadialGradient:gradient,createLinearGradient:gradient},{get:(o,k)=>k in o?o[k]:()=>{}})
  globalThis.document={createElement:()=>({getContext:context})}
}
for(const model of ['b748','a380'])test(model+' glazing and both cabin liners receive the same sky but keep independent dimmers',t=>{
  canvas(t)
  const cabin=passengerCabin(new T.Group(),[new T.Texture(),new T.Texture(),null,finish],.69,model)
  const upper=cabin.children.find(o=>o.userData.rows)
  const indoorShell=()=>{
    const surfaces=new Set()
    cabin.traverse(o=>{
      if(o.material)for(const m of [o.material].flat())surfaces.add(m)
    })
    for(const m of surfaces)assert.ok(!m.fog,'cloud attenuation leaked into cabin '+m.type)
    return surfaces.size
  }
  for(const part of ['L1 inside panel','Seat belt sign housings']){
    const shader={...T.ShaderLib.lambert,uniforms:{}}
    cabin.getObjectByName(part).material.onBeforeCompile(shader)
    assert.equal(shader.uniforms.windowBeam,cabin.userData.cabinBeams.local)
    assert.equal(shader.uniforms.cabinUp,cabin.userData.cabinUp)
    assert.equal(shader.uniforms.cabinSky,cabin.userData.cabinSky)
  }
  const existing=indoorShell()
  cabin.traverse(o=>assert.ok(!o.isHemisphereLight,'cabin must not light the landscape'))
  assert.ok(existing>10)
  cabin.userData.entry({onboard:true,zone:'upper',z:-30})
  assert.ok(indoorShell()>existing)
  const a=createFlight('final',{model})
  a.system.cabin.levels=[0,2,3]
  a.system.cabin.upperLight=1
  cabin.userData.sync(a,false)
  const channels=[cabin,upper].map(deck=>{
    const pane=deck.children.find(o=>o.material?.isMeshBasicMaterial&&o.material.transparent&&o.material.map&&o.material.forceSinglePass&&!o.isInstancedMesh)
    const frame=deck.children.find(o=>o!==pane&&o.geometry===pane.geometry)
    const glass={...T.ShaderLib.basic,uniforms:{}},panel={...T.ShaderLib.standard,uniforms:{}}
    pane.material.onBeforeCompile(glass)
    frame.material.onBeforeCompile(panel)
    assert.equal(glass.uniforms.cabinSky,panel.uniforms.cabinSky)
    assert.equal(glass.uniforms.cabinSky,cabin.userData.cabinSky)
    return glass.uniforms
  })
  const sample=createCabinDaylight().sample(null,zero,new T.Group(),sunset)
  cabin.userData.daylight(sample)
  const {x,y,w}=channels[0].cabinSky.value
  const {cabinUp,cabinRay}=cabin.userData
  assert.deepEqual(cabinRay.value.toArray(),[...sample.direction.toArray(),sample.through])
  cabin.position.set(3701,3950,-152580)
  cabin.userData.daylight(sample)
  assert.deepEqual(cabinUp.value.toArray(),[0,1,0])
  cabin.rotation.z=.42
  cabin.userData.daylight(sample)
  near(cabinUp.value.x,-Math.sin(.42))
  near(cabinUp.value.y,Math.cos(.42))
  near(x+.69,sample.left)
  near(y+.69,sample.right)
  assert.equal(w,1)
  assert.deepEqual(channels[0].zoneLevels.value.toArray(),[0,.49,1])
  assert.deepEqual(channels[1].zoneLevels.value.toArray(),[.185,.185,.185])
  cabin.userData.daylight(null)
  assert.equal(channels[1].cabinSky.value.length(),0)
})

test('flight deck lighting changes the glass and lining while the dimmed PFD and powered dome retain their settings',t=>{
  canvas(t)
  let pfd,scene
  const input={hide(){},register:wide=>(obj,x,y,z,w,h,key)=>{if(!wide&&key==='screen:pfd')pfd=obj},project(){}}
  const panel=flightdeck({}, {}, {}, input,finish)
  const renderer={domElement:{clientWidth:1672,clientHeight:941},clearDepth(){},render(s){scene=s}}
  const a=createFlight('bay',{wet:true}),d=a.system.instruments
  d.dimPfd=.56
  d.flood=0
  panel.lighting('night',a.model)
  panel.optics(renderer.domElement)
  const airframe=new T.Group(),sampler=createCabinDaylight()
  const sample=(h,dome)=>{
    airframe.position.y=h
    d.dome=dome
    panel.draw(renderer,a,sampler.sample(weather,zero,airframe,moon))
    let station
    scene.traverseVisible(o=>{if(o.userData.deckSun)station=o})
    const screen=pfd.children.find(o=>o.material?.isMeshBasicMaterial&&o.material.transparent&&o.material.map)
    return {pfd:screen.material.color.r,glass:station.userData.glass.value,
      side:station.userData.deckSun.value.x,hemi:scene.children.find(o=>o.isHemisphereLight).intensity}
  }
  const cloud=sample(1870,0),lit=sample(1870,1),above=sample(3900,0),litAbove=sample(3900,1)
  assert.ok(above.glass>cloud.glass&&above.side>cloud.side)
  near(above.pfd,.56*a.system.lamps)
  near(above.pfd,cloud.pfd)
  near(lit.hemi-cloud.hemi,litAbove.hemi-above.hemi)
  near(lit.glass-cloud.glass,.24)
  near(litAbove.glass-above.glass,.24)
  a.wet=false
  panel.lighting('sunset',a.model)
  const aft=new T.Vector3(0,.2,1)
  panel.draw(renderer,a,sampler.sample(null,zero,airframe,aft))
  const fill=scene.children.find(o=>o.isDirectionalLight&&o.position.x===0)
  near(fill.intensity,0)
  panel.draw(renderer,a,sampler.sample(null,zero,airframe,sunset))
  assert.ok(fill.intensity>0)
  panel.lighting('day',a.model)
  panel.draw(renderer,a)
  assert.deepEqual(fill.position.toArray(),[4,3,2])
  near(fill.intensity,1.24)
})
