import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight} from '../src/sim/flight.js'
import {forces} from '../src/sim/aero.js'
import {cabinStep} from '../src/sim/cabin.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {airframeWet} from './src/render/airframe-wet.js'
    export {surfaceFinish} from './src/render/finish.js'
    export {flapFinish} from './src/render/flap-finish.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty','.bin':'empty'}
})
const {T,airframeWet,surfaceFinish,flapFinish}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

const night={dusk:true,hangar:false,skyControl:{ceilingMap:{value:new T.Texture()}}}
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-9,x+' != '+y)

function compile(m){
  const shader={...T.ShaderLib[m.isMeshPhysicalMaterial?'physical':'standard'],uniforms:{}}
  m.onBeforeCompile(shader)
  return shader
}

function rig(){
  const root=new T.Group(),body=new T.MeshPhysicalMaterial()
  const update=airframeWet({body},night)
  const {uniforms}=compile(body)
  function sample(a){
    root.rotation.set(a.pitch,-a.yaw,-a.bank,'YXZ')
    root.position.set(a.x,a.h+5.5,-a.s)
    update(a,root)
  }
  return {sample,root,load:uniforms.wetLoad.value,travel:uniforms.wetTravel.value,
    flow:uniforms.wetFlow.value,incident:uniforms.wetRain.value,mount:uniforms.wetMount.value}
}

test('outside the shower-capable scenario the original shader and program key are unchanged',()=>{
  for(const lighting of [null,{...night,dusk:false},{...night,hangar:true},{dusk:true}]){
    const m={body:new T.MeshPhysicalMaterial()}
    const before=m.body.onBeforeCompile,key=m.body.customProgramCacheKey()
    assert.equal(airframeWet(m,lighting),undefined)
    assert.equal(m.body.onBeforeCompile,before)
    assert.equal(m.body.customProgramCacheKey(),key)
  }
})

test('the same film runs on top of the real paint, brushed intake and movable trailing edges',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const m={}
  for(const key of ['body','wing','nacelle','fin'])m[key]=new T.MeshPhysicalMaterial({clearcoat:.5})
  for(const key of ['leading','pylon','intake','spoiler'])m[key]=new T.MeshStandardMaterial()
  const flap=flapFinish(m),parts={...m,flap}
  const versions=Object.values(parts).map(m=>m.version)
  await surfaceFinish(m,{...night,model:'a380',sky:new T.Texture(),ridge:new T.Texture()})
  assert.equal(typeof m.syncAirframeWet,'function')
  assert.equal(flap,flapFinish(m))
  const base=compile(m.body)
  for(const [role,part] of Object.entries(parts)){
    const {uniforms,fragmentShader:fs,vertexShader:vs}=compile(part)
    for(const name of ['wetLoad','wetFlow','wetTravel','wetMount','wetRain']){
      assert.equal(uniforms[name],base.uniforms[name])
      assert.equal(uniforms[name].value.isTexture,undefined)
    }
    assert.equal(fs.split('vec3 wetRun(').length,2)
    assert.match(fs,/#include <clearcoat_normal_fragment_maps>[\s\S]*wetCoat[\s\S]*#include <lights_physical_fragment>[\s\S]*clearcoatF0[\s\S]*#include <lights_fragment_begin>/)
    assert.match(vs,/wetLocal.xyz=position;/)
    assert.match(fs,/mat3\(viewMatrix\)\*wetFlow/)
    assert.ok(!fs.includes('undefined'))
    if(['flap','spoiler'].includes(role))assert.match(fs,/roughnessFactor\*dull/)
    else if(role!=='pylon')assert.match(fs,/skyCoords\(u,v,dusk\)/)
    if(role==='flap')assert.match(fs,/smoothstep\(1.3,1.8,panelStation.x\)/)
    if(role==='intake')assert.match(fs,/smoothstep\(.445,.66,vMapUv.y\)/)
    if(role==='intake'||role==='leading')assert.match(fs,/vec3 brushWorld=/)
    if(role==='intake'||role==='nacelle')assert.match(vs,/step\(17.,abs\(station\)\)/)
    assert.match(part.customProgramCacheKey(),new RegExp('-wet-'+role+'$'))
  }
  assert.deepEqual(Object.values(parts).map(m=>m.version),versions)
})

for(const model of ['b748','a380']){
  test(model+' preserves integrated gravity, crosswind, reverse and forward runoff without advancing on redraw',()=>{
    const a=createFlight('takeoff',{model,wet:true,crosswind:9})
    const {sample,load,travel,incident,flow}=rig()
    cabinStep(a,1)
    sample(a)
    assert.ok(load.x>load.y&&load.y>0)
    close(load.z,1)
    close(load.w,0)
    close(incident.x,9/Math.hypot(9,7))
    close(incident.y,-7/Math.hypot(9,7))
    close(incident.z,0)
    assert.ok(flow.x>0&&flow.y<0)
    close(travel.x,flow.x)
    close(travel.y,flow.y)
    close(travel.z,0)
    const held=travel.clone(),before=structuredClone(a.system.cabin.windowWater)
    for(let i=0;i<20;i++)sample(a)
    assert.deepEqual(a.system.cabin.windowWater,before)
    assert.deepEqual(travel,held)
    a.crosswind=0
    for(const v of [78,-18]){
      a.vs=v
      a.air=forces(a)
      const z=travel.z
      cabinStep(a,.25)
      sample(a)
      assert.equal(Math.sign(flow.z),Math.sign(v))
      assert.equal(Math.sign(incident.z),Math.sign(v))
      close(travel.z-z,.25*flow.z)
      if(v>0)assert.ok(load.w>.7&&flow.z>Math.abs(flow.y)*5)
    }
  })

  test(model+' follows sideslip, bank and gusts in world space while pod stations stay fixed',()=>{
    const a=createFlight('final',{model,wet:true,crosswind:-6})
    a.gustSample={up:3,gradient:0}
    a.pitch=.21
    a.yaw=-.58
    a.bank=.33
    a.air=forces(a)
    const {sample,root,travel,flow,incident,mount}=rig()
    cabinStep(a,.125)
    sample(a)
    const local=flow.clone().applyQuaternion(root.quaternion.clone().invert())
    close(local.x*.125,travel.x)
    close(local.y*.125,travel.y)
    close(local.z*.125,travel.z)
    const rain=new T.Vector3(a.crosswind-a.vx,3-a.vh-7,a.vs+a.wind).normalize()
    close(incident.distanceTo(rain),0)
    const axis=new T.Vector3(mount.x,mount.y,mount.z)
    for(const x of model==='a380'?[-25.7,-14.8,14.8,25.7]:[-21.8,-11.4,11.4,21.8]){
      for(const dz of [0,.74]){
        const point=root.localToWorld(new T.Vector3(x,-2.1,-5.1+dz))
        close(point.dot(axis)-mount.w,x)
      }
    }
  })
}

test('only entering rain feeds fresh beads, retained liquid runs off independently of wipers and heat',()=>{
  const a=createFlight('cruise',{wet:true}),{sample,load,travel}=rig()
  sample(a)
  assert.equal(load.length(),0)
  a.h=2400
  a.air=forces(a)
  cabinStep(a,2)
  sample(a)
  close(load.z,.5)
  const before=load.x,run=travel.clone()
  a.h=4100
  a.air=forces(a)
  a.system.instruments.windowHeat=true
  a.system.instruments.rainFilm=0
  cabinStep(a,.5)
  sample(a)
  close(load.z,0)
  assert.ok(load.x>0&&load.x<before)
  close(travel.w,run.w)
  assert.ok(travel.z>run.z)
  cabinStep(a,120)
  sample(a)
  assert.equal(load.length(),0)
  assert.equal(travel.length(),0)
  assert.equal(a.system.cabin.windowWater,undefined)
})

test('old saves remain read-only and long replay displacements wrap by complete pattern periods',()=>{
  const a=createFlight('takeoff',{wet:true}),{sample,load,travel}=rig()
  delete a.system.cabin.windowWater
  sample(a)
  assert.ok(load.x>0&&load.y>0)
  assert.equal(travel.length(),0)
  assert.equal(a.system.cabin.windowWater,undefined)
  cabinStep(a,.1)
  const film=a.system.cabin.windowWater
  Object.assign(film,{feedL:3.25,feedR:1.125,y:-2.125,z:1.3125})
  sample(a)
  const before=travel.clone()
  film.feedL+=32*500
  film.feedR+=32*500
  film.y-=128*50
  film.z+=128*700
  sample(a)
  close(travel.x,before.x)
  close(travel.y,before.y)
  close(travel.z,before.z)
  close(travel.w,before.w)
})
