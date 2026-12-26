import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {kit}=await import('../src/scenes/city/people.js')
const {cabinMesh}=await import('../src/scenes/city/bus-interior.js')
const {trim,polymerCoats}=await import('../src/scenes/city/bus-polymer.js')
const {switchBank}=await import('../src/scenes/city/bus-console.js')
hooks.deregister()

test('mouldings keep signed normal slopes and roughness in one small linear tile',async()=>{
  const data=await readFile(new URL('../assets/textures/city-polymer.webp',import.meta.url))
  const surface=sharp(data)
  const {width,height,channels}=await surface.metadata()
  assert.equal(channels,3)
  assert.equal(width,height)
  assert.ok(width<=512&&data.length<256*1024)
  const [x,y,roughness]=(await surface.stats()).channels
  for(const c of [x,y]){
    assert.ok(Math.abs(c.mean-128)<1&&c.stdev>6)
  }
  assert.ok(roughness.stdev>10)
})

test('interior uses a single indexed draw, with separate seats, panels, keycaps and seals',()=>{
  const cloth={},skin={}
  const {geometry:g,material:m}=cabinMesh(kit,true,cloth,skin)
  assert.equal(g.groups.length,0)
  assert.ok(g.index.array instanceof Uint16Array,`${g.attributes.position.count} cabin vertices`)
  assert.equal(m.map.image,cloth)
  const {coat,uv}=g.attributes
  const finishes=new Set(coat.array)
  const keys=[trim.key,trim.button,trim.plate,trim.rail,trim.seal,trim.bezel].map(t=>polymerCoats.get(t))
  assert.equal(new Set(keys).size,keys.length)
  for(const id of [1,2,...keys])assert.ok(finishes.has(id))
  let panels=0,shells=0
  for(let i=0;i<coat.count;i++){
    if(coat.getX(i)===polymerCoats.get(trim.plate)){
      assert.ok(Math.abs(uv.getX(i))<.11&&Math.abs(uv.getY(i))<.10)
      panels++
    }
    if(coat.getX(i)===polymerCoats.get(0x414b54)&&uv.getX(i)>=0)shells++
  }
  assert.ok(panels>0&&shells>0)
  const shader={...T.ShaderLib.phong,uniforms:{}}
  m.onBeforeCompile(shader)
  const tile=shader.uniforms.polymer.value
  assert.equal(tile.image,skin)
  assert.equal(tile.wrapS,T.RepeatWrapping)
  assert.equal(tile.wrapT,T.RepeatWrapping)
  assert.equal(tile.colorSpace,T.NoColorSpace)
  assert.ok(tile.generateMipmaps)
  assert.match(shader.fragmentShader,/texture2D\(polymer,/)
  let released=false
  tile.addEventListener('dispose',()=>{released=true})
  m.dispose()
  assert.ok(released)
  const far=cabinMesh(kit,false)
  assert.ok(!far.geometry.attributes.coat&&!far.material.map)
  assert.ok(far.geometry.index.count/3<300)
})

test('only the selected gear lens is lit, and a steady state reuses the same upload',t=>{
  const previous=globalThis.document
  const ctx={fillText(){},fillRect(){}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const {indicators,labels}=switchBank(new T.Group())
  const color=labels.geometry.attributes.color
  const on=i=>color.getY(4*(12+i))>.1
  for(const [i,gear] of ['P','R','N','D'].entries()){
    const state={gear,indicatorBits:1,wiperMode:'off',headlampMode:'off'}
    indicators(state)
    assert.deepEqual([0,1,2,3,4].map(on),[true,false,false,false,false])
    for(let k=0;k<4;k++)assert.equal(on(5+k),k===i)
    const v=color.version
    indicators(state)
    assert.equal(color.version,v)
  }
  indicators({gear:'D',indicatorBits:2,headlampMode:'high',wiperMode:'auto'})
  assert.deepEqual([0,1,2,3,4].map(on),[false,true,true,true,true])
})
