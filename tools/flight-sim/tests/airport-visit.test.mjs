import assert from 'node:assert/strict'
import {test} from 'node:test'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const output=await build({
  stdin:{contents:`export * as T from 'three'
    export {airportVisit} from './src/render/airport-visit.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm'
})

const {T,airportVisit}=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'))

function counter(...items){
  const counts=items.map(()=>0)
  items.forEach((item,i)=>{
    const free=item.dispose.bind(item)
    item.dispose=()=>{counts[i]++;free()}
  })
  return n=>assert.deepEqual(counts,counts.map(()=>n))
}

const hk={id:'hk'},tokyo={id:'tokyo'}

test('a new station mounts atomically and retains passengers and shared resources',async()=>{
  const scene=new T.Scene(),cabin=new T.Group()
  scene.add(cabin)
  const shared=new T.BufferGeometry(),map=new T.Texture(),skin=new T.MeshBasicMaterial({map})
  const skeleton=new T.Skeleton(),seated=new T.SkinnedMesh(shared,skin)
  seated.skeleton=skeleton
  cabin.add(seated)
  const plane=new T.BoxGeometry(),gate=new T.MeshBasicMaterial()
  const geometry=new T.BufferGeometry(),tile=new T.Texture()
  const mat=new T.MeshBasicMaterial({map:tile})
  const batch=new T.InstancedMesh(geometry,mat,2),standing=new T.SkinnedMesh(geometry,skin)
  standing.skeleton=new T.Skeleton()
  const floor=new T.WebGLRenderTarget(32,32),mirror=new T.WebGLRenderTarget(64,64)
  const freed=counter(geometry,tile,mat,batch,standing.skeleton,floor,mirror)
  const next=counter(plane,gate),held=counter(shared,map,skin,skeleton)
  const departure=await airportVisit(scene,hk,{},async (root,own)=>{
    assert.equal(root.parent,null)
    assert.ok(root.userData.visit)
    root.add(new T.Mesh(plane,[gate,mat]),batch,standing,new T.Mesh(shared,skin))
    own(floor)
    own(floor)
    own(mirror)
    return {root,label:'boarding'}
  })
  assert.equal(departure.region,hk)
  assert.equal(departure.label,'boarding')
  let proceed
  const wait=new Promise(y=>{proceed=y})
  const arrival=airportVisit(scene,tokyo,{},async root=>{
    root.add(new T.Mesh(plane,gate))
    await wait
    return {root}
  })
  await Promise.resolve()
  assert.deepEqual(scene.children,[cabin,departure.root])
  freed(0)
  proceed()
  const destination=await arrival
  departure.retire()
  departure.retire()
  assert.equal(departure.root.children.length,0)
  assert.deepEqual(scene.children,[cabin,destination.root])
  freed(1)
  next(0)
  held(0)
  destination.retire()
  next(1)
  held(0)
})

test('detached fields, the cabin library and custom shaders retain borrowed textures',async()=>{
  const scene=new T.Scene(),field=new T.Group()
  const [road,sign,stone,mask,light,paint,privateTile]=Array.from({length:7},()=>new T.Texture())
  const original=counter(road,sign,stone,mask,light,paint)
  const tile=counter(privateTile)
  const surface=new T.MeshBasicMaterial({map:road})
  surface.userData.textures=[sign]
  field.add(new T.Mesh(new T.PlaneGeometry(),surface))
  const glass=new T.ShaderMaterial({uniforms:{mask:{value:mask},images:{value:[light,paint]}}})
  scene.add(new T.Mesh(new T.PlaneGeometry(),glass))
  const visit=await airportVisit(scene,hk,{fields:[field],shared:[stone]},root=>{
    const material=new T.MeshBasicMaterial({map:road})
    material.userData.textures=[sign,stone,mask,light,paint,privateTile]
    root.add(new T.Mesh(new T.PlaneGeometry(),material))
  })
  visit.retire()
  tile(1)
  original(0)
})

test('failed arrival rolls back its mirror and geometry while keeping the previous terminal',async()=>{
  const scene=new T.Scene(),material=new T.MeshBasicMaterial()
  const old=await airportVisit(scene,hk,{},root=>{
    root.add(new T.Mesh(new T.PlaneGeometry(),material))
    return {root}
  })
  const mirror=new T.WebGLRenderTarget(48,32),geometry=new T.PlaneGeometry()
  const held=counter(material),rollback=counter(mirror,geometry)
  await assert.rejects(airportVisit(scene,tokyo,{},async (root,own)=>{
    own(mirror)
    root.add(new T.Mesh(geometry,material))
    throw Error('arrival assets')
  }),/arrival assets/)
  rollback(1)
  held(0)
  assert.deepEqual(scene.children,[old.root])
  assert.equal(old.root.children.length,1)
  old.retire()
  held(1)
  assert.equal(scene.children.length,0)
})
