import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {base} from './src/render/deck-parts.js'
    export * from './src/render/pane-mist.js'
    export {exteriorWindshield} from './src/render/windshield-finish.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'empty'}
})
const {T,base,cockpitMist,paneMist,mistOptics,exteriorWindshield}=await import(
  'data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'))

test('the cold margin advances towards the centre, leaving a residual film when the pane warms',()=>{
  const {sync,uniforms:u}=paneMist()
  const g={pane:27,edge:23,dew:17,fogCentre:0,fogEdge:.72,flow:0,heat:0}
  const d={glassClimate:g}
  const widths=[]
  for(const dew of [17,23,25,26,28]){
    g.dew=dew
    assert.ok(sync(d,false))
    const p=u.dewProfile.value
    assert.equal(p.x,dew-g.pane)
    assert.equal(p.y,dew-g.edge)
    widths.push(p.z)
  }
  assert.ok(widths.every((x,i)=>i===0||x>widths[i-1]))
  assert.ok(widths.at(-1)>.15&&widths[0]<.08)
  g.flow=1
  g.fogCentre=.96
  sync(d,false)
  const flooded=u.dewProfile.value.w
  g.fogCentre=.18
  sync(d,false)
  assert.ok(flooded<.2&&u.dewProfile.value.w>.9)
  g.dew=12
  assert.ok(sync(d,false))
  assert.deepEqual(u.dewWater.value.toArray(),[.18,.72,1,0])
  g.fogCentre=g.fogEdge=0
  assert.equal(sync(d,false),false)
})

test('legacy scalar mist survives a view change and resets on a fresh aircraft',()=>{
  const {sync,uniforms:u}=paneMist(),d=Object.freeze({mist:.47,windowHeat:true,defog:true})
  assert.ok(sync(d,true))
  const width=u.dewSize.value.x
  assert.ok(sync(d,false))
  assert.ok(width>u.dewSize.value.x)
  assert.deepEqual(u.dewWater.value.toArray(),[.47,.47,0,0])
  assert.ok(u.dewProfile.value.toArray().every(Number.isFinite))
  assert.equal(sync(undefined,true),false)
  assert.deepEqual(u.dewWater.value.toArray(),[0,0,0,0])
})

function inside(t){
  const mist=cockpitMist(base),{geometry,material}=mist.glass
  t.after(()=>{geometry.dispose();material.dispose()})
  return mist
}

test('residual condensate survives a dry exterior and scatters the current ambient colour',t=>{
  const {glass,update}=inside(t),u=glass.material.uniforms
  const a=createFlight('takeoff'),s=a.system
  s.bus=false
  Object.assign(s.instruments,{mist:.34,glassClimate:undefined,rainFilm:0})
  update(a,false,{forward:.75,day:true},false)
  assert.ok(glass.visible)
  assert.ok(u.mistSky.value.z>u.mistSky.value.x)
  update(a,true,{forward:.75,warm:true},true)
  assert.ok(u.mistSky.value.x>u.mistSky.value.z)
  const mat=new T.MeshPhysicalMaterial(),environment=new T.Texture()
  t.after(()=>{mat.dispose();environment.dispose()})
  const sync=exteriorWindshield(mat,{hangar:true,environment}),shader={...T.ShaderLib.physical,uniforms:{}}
  mat.onBeforeCompile(shader)
  sync(a)
  assert.equal(shader.uniforms.faceWater,undefined)
  assert.deepEqual(shader.uniforms.dewWater.value.toArray(),[.34,.34,0,0])
  assert.deepEqual(shader.uniforms.dewWater.value.toArray(),u.dewWater.value.toArray())
})

test('one depth-tested layer covers both station apertures inside the blades and below the lining',t=>{
  const {glass}=inside(t)
  const {geometry,material,position}=glass
  const k=base/(base-position.z)
  geometry.computeBoundingBox()
  const {min,max}=geometry.boundingBox
  assert.ok(Math.abs(836+k*min.x)<.001&&Math.abs(k*max.x-836)<.001)
  assert.ok(470.5-k*(position.y+max.y)<0&&470.5-k*(position.y+min.y)>480)
  assert.ok(position.z> -94&&position.z< -67)
  assert.ok(material.depthTest&&!material.depthWrite&&material.transparent)
  assert.ok(glass.renderOrder>1&&glass.renderOrder<2)
  assert.ok(Object.values(material.uniforms).every(u=>!u.value?.isTexture))
  assert.ok(material.fragmentShader.includes(mistOptics))
  assert.doesNotMatch(material.fragmentShader,/sampler|gl_FragCoord|wiper|\btime\b/)
})

for(const model of ['b748','a380']){
  test(model+' uses the same deposit, airflow and heat on both faces independently of the wiper and bus',t=>{
    const a=createFlight('takeoff',{model,wet:true}),s=a.system,d=s.instruments
    const climate={pane:22,edge:18,dew:20,fogCentre:.16,fogEdge:.76,flow:.29,heat:.14}
    Object.assign(d,{glassClimate:climate,mist:.76,rainFilm:1,dome:.7,flood:.6})
    const deck=inside(t),u=deck.glass.material.uniforms
    const mat=new T.MeshPhysicalMaterial(),sky=new T.Texture()
    const sync=exteriorWindshield(mat,{sky,model,dusk:true,skyControl:{ceilingMap:{value:sky}}})
    const shader={...T.ShaderLib.physical,uniforms:{}}
    mat.onBeforeCompile(shader)
    const v=shader.uniforms
    t.after(()=>{v.wiperHistory.value.dispose();mat.dispose();sky.dispose()})
    assert.ok(shader.fragmentShader.includes(mistOptics))
    assert.match(shader.fragmentShader,/backing=mix\(fogReturn,backing,clearFraction\)/)
    assert.match(shader.fragmentShader,/opening\*clearFraction\*clearFraction/)
    assert.ok(shader.fragmentShader.indexOf('float clearFraction=')<shader.fragmentShader.indexOf('float clearBand='))
    const read=wide=>{
      const before=structuredClone(d)
      deck.update(a,wide,{through:.1,ramp:.7},false)
      sync(a)
      assert.deepEqual(d,before)
      assert.equal(u.mistOverview.value,+wide)
      for(const key of ['dewWater','dewProfile','dewSize'])
        assert.deepEqual(u[key].value.toArray(),v[key].value.toArray())
      assert.equal(v.faceWater.value,d.rainFilm)
      return u.dewWater.value.toArray()
    }
    s.bus=true
    const initial=read(false)
    assert.deepEqual(initial,[.16,.76,.29,.14])
    assert.ok(u.mistCabin.value.x>0)
    const skyBefore=u.mistSky.value.clone()
    s.bus=false
    Object.assign(d,{windowHeat:true,defog:true,wiperL:3,rainFilm:0})
    a.time+=20
    assert.deepEqual(read(true),initial)
    assert.ok(u.mistSky.value.equals(skyBefore))
    assert.ok(skyBefore.z<.06&&skyBefore.z/skyBefore.x<1.1)
    assert.equal(u.mistCabin.value.length(),0)
    assert.ok(deck.glass.visible)
    s.bus=true
    Object.assign(climate,{flow:.94,heat:.7,fogCentre:0})
    assert.deepEqual(read(false),[0,.76,.94,.7])
    climate.fogEdge=0
    d.mist=0
    d.rainFilm=.93
    read(true)
    assert.ok(!deck.glass.visible)
  })
}
