import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {projection,regions} from '../src/sim/regions.js'
import {sideOf} from '../src/sim/taxiways.js'

const bundle=await build({
  stdin:{contents:"export * as T from 'three';export {worldScenery} from './src/render/world-scenery.js'",resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,worldScenery}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

for(const region of Object.values(regions))test(region.id+' survey loads the visible apron on demand and retires only its own resources',t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const original=globalThis.document,tiles=[]
  const ctx=new Proxy({},{get:(o,k)=>o[k]??(()=>ctx)})
  globalThis.document={createElement:()=>{
    const tile={getContext:()=>ctx}
    tiles.push(tile)
    return tile
  }}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const scene=new T.Group(),terminal=new T.Group(),atlasMix={value:0},map=new T.Texture()
  const ground=new T.Mesh(new T.PlaneGeometry(),new T.MeshBasicMaterial({map}))
  ground.material.userData.atlasMix=atlasMix
  scene.add(ground,terminal)
  const update=worldScenery(scene,{ground,proj:projection(region)},{region},region.id==='hk')
  const camera=new T.PerspectiveCamera(49,region.id==='hk'?16/9:9/16,.8,94000)
  camera.rotation.x=-Math.PI/2
  const x=sideOf(region)*554.5
  function look(across,y){
    camera.position.set(across,y,-region.length/2)
    update({y},camera)
  }
  update(null,camera)
  look(-x,52)
  assert.equal(scene.children.length,2)
  look(-x*10,1320)
  assert.equal(tiles.length,0)
  assert.equal(atlasMix.value,.94)
  const layers=scene.children.at(-1),coast=layers.children[0]
  assert.equal(coast.material.map,map)
  look(x,52)
  assert.equal(atlasMix.value,0)
  assert.equal(coast.visible,false)
  const apron=layers.children[1],tile=tiles[0]
  assert.deepEqual([tile.width,tile.height],[1280,4096])
  assert.equal(apron.position.x,x)
  const retired=[]
  for(const asset of [map,apron.material.map,apron.geometry,apron.material,coast.geometry,coast.material])
    asset.addEventListener('dispose',()=>retired.push(asset))
  update(null)
  assert.equal(layers.visible,false)
  t.mock.timers.tick(2000)
  look(x,705)
  t.mock.timers.tick(8000)
  assert.equal(atlasMix.value,.47)
  assert.equal(tiles.length,1)
  assert.equal(retired.length,0)
  // A long pan releases the high-resolution sheet while keeping the coast.
  look(-x*10,1320)
  t.mock.timers.tick(8000)
  assert.equal(retired.length,3)
  assert.ok(retired.includes(apron.material.map))
  assert.deepEqual([tile.width,tile.height],[0,0])
  assert.ok(coast.visible&&coast.parent===layers)
  update(null)
  t.mock.timers.tick(8000)
  assert.equal(retired.length,5)
  assert.ok(!retired.includes(map))
  assert.deepEqual(scene.children,[ground,terminal])
  look(x,1320)
  assert.equal(tiles.length,2)
  update(null)
  update.dispose()
  update.dispose()
  t.mock.timers.tick(8000)
  assert.equal(tiles[1].width,0)
  assert.equal(atlasMix.value,0)
  assert.equal(retired.length,5)
  assert.deepEqual(scene.children,[ground,terminal])
})
