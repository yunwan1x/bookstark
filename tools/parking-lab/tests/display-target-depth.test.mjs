import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const out=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)out.format='module'
  return out
}})
// The production renderer imports a 2-D fallback path at module load. It is
// unrelated to render-target creation; Node has no native Path2D constructor.
globalThis.Path2D??=class Path2D {}
const {composite}=await import('../src/rendering/render.js')
hook.deregister()
test('only colour-only parking screens omit the multisample depth resolve',()=>{
  for(const samples of [0,2,4])for(const float of [false,true]){
    const {feeds}=composite(float,samples)
    for(const [i,rt] of feeds.entries()){
      assert.equal(rt.depthBuffer,true);assert.equal(rt.samples,samples)
      assert.equal(rt.resolveDepthBuffer,i<3)
      if(i>=3){
        rt.setSize(rt.width*2,rt.height*2)
        assert.equal(rt.depthBuffer,true);assert.equal(rt.resolveDepthBuffer,false)
      }
      rt.dispose()
    }
  }
})
