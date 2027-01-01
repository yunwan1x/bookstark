import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const output=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {releaseUploads,dispose} from './src/render/primitives.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm'
})
const {T,releaseUploads,dispose}=await import('data:text/javascript;base64,'+
  Buffer.from(output.outputFiles[0].contents).toString('base64'))

test('loss retires shared uploads once without unmounting actors, textures or CPU listeners',()=>{
  const scene=new T.Scene(),inactive=new T.Group(),properties=new WeakMap()
  const shared=new T.Texture(),sky=new T.Texture(),film=new T.Texture(),wave=new T.Texture()
  scene.environment=sky
  const geo=new T.BoxGeometry(),mat=new T.MeshStandardMaterial({map:shared})
  const row=new T.InstancedMesh(geo,mat,2),actor=new T.SkinnedMesh(geo,mat)
  actor.skeleton=new T.Skeleton([new T.Bone()])
  actor.skeleton.computeBoneTexture()
  const bones=actor.skeleton.boneTexture
  scene.add(row,actor)
  inactive.visible=false
  const mirror=new T.WebGLRenderTarget(10,10),parked=new T.WebGLRenderTarget(8,8)
  const shader=new T.ShaderMaterial({uniforms:{maps:{value:[wave,mirror.texture,shared]}}})
  inactive.add(new T.Mesh(geo,shader))
  properties.set(mat,{uniforms:{extra:{value:film}}})
  const uploads=[geo,row,bones,shared,sky,film,wave,mirror,parked]
  const seen=new Map()
  for(const r of [...uploads,mat,shader,mirror.texture]){
    r.addEventListener('dispose',()=>seen.set(r,1+(seen.get(r)||0)))
  }
  for(let cycle=1;cycle<=2;cycle++){
    releaseUploads({properties},[scene,actor,inactive,null],[sky,parked,mirror.texture])
    for(const item of uploads)assert.equal(seen.get(item),cycle,item.type||item.uuid)
    assert.equal(seen.size,uploads.length)
    assert.equal(actor.parent,scene)
    assert.equal(actor.skeleton.boneTexture,bones)
    assert.equal(mat.map,shared)
    assert.equal(row.count,2)
  }
  dispose(scene)
  assert.equal(seen.get(mat),1,'normal retirement still owns material callbacks')
})
