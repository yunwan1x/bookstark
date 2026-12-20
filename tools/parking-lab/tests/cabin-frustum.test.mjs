import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {clipIndices,cabinFrustum}=await import('../src/rendering/cabin-frustum.js')
hooks.deregister()

test('clip by a shared separating plane, retaining crossings, near-edge padding, winding and order',()=>{
  const {planes}=new T.Frustum().setFromProjectionMatrix(new T.Matrix4())
  const xyz=new Float32Array([
    -4,-4,0, 4,-4,0, 0,4,0,     // all outside, triangle covers the view
    -2,0,0,-3,1,0,-1.01,1,0,    // within padding on one corner
    2,0,0,2,0,1,3,1,0,          // all right
    0,0,2,0,1,2,1,0,3           // all far
  ])
  const indices=new Uint32Array([6,7,8,2,1,0,9,10,11,4,5,3]),out=indices.slice(),codes=new Uint8Array(12)
  codes.fill(63)
  const n=clipIndices(planes,xyz,indices,codes,out)
  assert.deepEqual([...out.subarray(0,n)],[2,1,0,4,5,3])
  for(const kind of [6,16,20,22]){
    const surface=new Uint8Array(12)
    surface[7]=kind
    const kept=clipIndices(planes,xyz,indices,codes,out,surface)
    assert.deepEqual([...out.subarray(0,kept)],[6,7,8,2,1,0,4,5,3])
  }
})

test('only stable views reuse indices, depth covers identical geometry, and picking always recovers the full shell',()=>{
  const root=new T.Group(),source=new T.BufferGeometry(),eye=new T.PerspectiveCamera(75,1,.1,55)
  source.setAttribute('position',new T.Float32BufferAttribute([0,0,-1,0,.3,-1,.3,0,-1,0,0,1,0,.3,1,.3,0,1],3))
  source.setAttribute('stitchLength',new T.Uint16BufferAttribute(new Uint16Array(6),1))
  source.setIndex(Array.from({length:36000},(_,i)=>i%6))
  const m=new T.Mesh(source,new T.ShaderMaterial({side:T.DoubleSide}))
  root.add(eye,m)
  const cache=cabinFrustum(m)
  function pass(key='driver'){
    root.updateMatrixWorld(true)
    const geometry=cache.draw(key,eye,()=>{
      if(key==='driver'){
        const pre=m.children[0]
        assert.equal(pre.geometry,m.geometry)
        assert.equal(pre.material.colorWrite,false)
        assert.equal(pre.material.vertexShader,m.material.vertexShader)
        assert.equal(pre.material.side,m.material.side)
      }else assert.equal(m.children.length,0)
      return m.geometry
    })
    assert.equal(m.geometry,source)
    assert.equal(m.children.length,0)
    return geometry
  }
  assert.equal(pass(),source)
  const trimmed=pass()
  assert.equal(trimmed.attributes.position,source.attributes.position)
  assert.equal(trimmed.drawRange.count,18000)
  assert.deepEqual([...trimmed.index.array.subarray(0,3)],[0,1,2])
  const version=trimmed.index.version
  root.position.set(14,1,-42);root.rotation.y=2.7
  assert.equal(pass(),trimmed)
  assert.equal(trimmed.index.version,version)
  assert.equal(pass('centre'),source)
  assert.notEqual(pass('centre'),trimmed)
  eye.rotation.y=Math.PI
  assert.equal(pass(),source,'fall back during a head turn')
  assert.equal(pass(),trimmed)
  assert.ok(trimmed.index.version>version)
  assert.deepEqual([...trimmed.index.array.subarray(0,3)],[3,4,5])
  assert.throws(()=>cache.draw('driver',eye,()=>{throw Error('lost context')}),/lost context/)
  assert.equal(m.geometry,source)
  assert.equal(m.children.length,0)
  let disposed=0
  trimmed.addEventListener('dispose',()=>{disposed++;assert.equal(trimmed.attributes.position,undefined)})
  cache.dispose()
  assert.equal(disposed,1)
  assert.equal(source.index.count,36000)
  assert.ok(source.attributes.position)
})
