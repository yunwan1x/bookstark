import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
const T=await import('three')
const {makeLayout}=await import('../src/scenes/garage/layout.js')
const {buildOutdoor}=await import('../src/scenes/outdoor/outdoor-world.js')
const {courtyard}=await import('../src/scenes/outdoor/courtyard.js')
hook.deregister()
globalThis.Path2D??=class Path2D {lineTo(){}}

const atlas={width:1254,height:1254}
const colours=[0xeceae6,0xe7bc57,0xb7b4ab]
const tileSettings=t=>['wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy',
  'internalFormat','format','type','generateMipmaps','premultiplyAlpha','flipY',
  'unpackAlignment','colorSpace','channel'].map(k=>t[k])
function stubPaint(build){
  const old=globalThis.document,crops=[],noop=()=>{},gradient=()=>({addColorStop:noop})
  globalThis.document={createElement(){
    const canvas={width:300,height:150}
    const brush=new Proxy({createRadialGradient:gradient,createLinearGradient:gradient,
      drawImage(image,...rect){if(image===atlas)crops.push({canvas,rect})}},{get:(o,k)=>o[k]??noop})
    canvas.getContext=()=>brush
    return canvas
  }}
  let root
  try{root=build()}finally{globalThis.document=old}
  const mats=new Map()
  root.traverse(o=>{
    const list=Array.isArray(o.material)?o.material:[o.material]
    for(const m of list)if(m?.map)mats.set(m.color.getHex(),m)
  })
  return {root,crops,mats}
}
const world=textures=>stubPaint(()=>buildOutdoor(new T.Scene(),makeLayout(16),textures))
const used=({mats})=>colours.map(c=>mats.get(c))

test('curb, tactile strip and courtyard threshold share exactly one unchanged atlas crop, not a Texture or UV transform',()=>{
  const result=world({paving:atlas})
  const [curb,tactile,threshold]=used(result)
  assert.ok(curb&&tactile&&threshold)
  const maps=[curb.map,tactile.map,threshold.map]
  assert.equal(new Set(maps).size,3)
  assert.equal(new Set(maps.map(t=>t.source)).size,1)
  assert.equal(new Set(maps.map(t=>t.matrix)).size,3)
  assert.deepEqual([curb.bumpScale,tactile.bumpScale,threshold.bumpScale],[.018,.008,.015])
  for(const m of [curb,tactile,threshold])assert.equal(m.map,m.bumpMap)
  assert.deepEqual(result.crops.filter(({rect})=>rect[0]===3&&rect[1]===3).map(c=>c.rect),
    [[3,3,621,621,0,0,621,621]])
  assert.deepEqual(result.crops.map(({rect})=>rect.slice(0,2)).sort(),[[3,3],[3,630],[630,3],[630,630]].sort())
  assert.equal(maps[0].image,result.crops.find(({rect})=>rect[0]===3&&rect[1]===3).canvas)
  for(const tex of maps){
    assert.equal(tex.image.width,621);assert.equal(tex.image.height,621)
    assert.deepEqual(tileSettings(tex),tileSettings(maps[0]))
  }
  assert.equal(maps[0].colorSpace,T.SRGBColorSpace)
  assert.equal(maps[0].wrapS,T.RepeatWrapping)
  assert.equal(maps[0].wrapT,T.RepeatWrapping)
  assert.equal(maps[0].anisotropy,8)
  assert.equal(maps[0].generateMipmaps,true)
  assert.equal(maps[0].minFilter,T.LinearMipmapLinearFilter)
  tactile.map.offset.x=.125;tactile.map.updateMatrix()
  assert.equal(curb.map.offset.x,0);assert.equal(threshold.map.offset.x,0)
  assert.notDeepEqual(tactile.map.matrix.elements,curb.map.matrix.elements)
})
test('isolated courtyard fallback, atlas-less worlds and per-world texture ownership survive disposal',()=>{
  const result=world({paving:atlas}),a=used(result),b=used(world({paving:atlas}))
  assert.notEqual(a[0].map.source,b[0].map.source)
  assert.notEqual(a[0].map.image,b[0].map.image)
  const disposed=[]
  for(const [i,m] of [...a,...b].entries())m.map.addEventListener('dispose',()=>disposed.push(i))
  a[0].map.dispose();a[2].map.dispose()
  assert.deepEqual(disposed,[0,2])
  assert.equal(a[1].map.image,a[0].map.image)
  assert.notEqual(a[1].map.image,b[1].map.image)
  a[1].map.dispose()
  assert.deepEqual(disposed,[0,2,1])
  assert.equal(b[0].map.image.width,621)
  const solo=stubPaint(()=>{
    const root=new T.Group(),ceiling=new T.Group()
    const yards=courtyard(root,ceiling,{paving:atlas},[],{theme:'street'})
    yards.build({x:0,z:0,w:8,l:.36});yards.finish()
    return root
  })
  assert.equal(solo.crops.length,1)
  const fallback=used(solo)[2].map
  assert.deepEqual(tileSettings(fallback),tileSettings(b[2].map))
  assert.notEqual(fallback.source,b[2].map.source)
  assert.deepEqual(solo.crops[0].rect,[3,3,621,621,0,0,621,621])
  const absent=used(world({}))
  for(const m of absent){
    assert.ok(m.map.isDataTexture)
    assert.deepEqual([...m.map.image.data],[160,160,160,255])
  }
})
