import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(s,c,next){return next(s==='three'?vendor:s,c)}})
const {PerspectiveCamera,Scene}=await import('three')
const {contactLight}=await import('../src/scenes/showroom/showroom-contact.js')
hook.deregister()

test('展车接触阴影共用一次实车深度，切换细节、横竖屏和异常中断时恢复原渲染目标',()=>{
  const base=new Scene(),body=new Scene(),camera=new PerspectiveCamera()
  const old={},calls=[]
  let current=old,fail=false,screen
  const renderer={
    capabilities:{maxSamples:2},
    getRenderTarget:()=>current,
    setRenderTarget:t=>{current=t},
    clear(){},
    render(scene,c){
      assert.equal(c,camera)
      calls.push([scene,current])
      if(fail&&scene===body)throw Error('draw interrupted')
      if(scene!==base&&scene!==body)screen=scene
    }
  }
  const contact=contactLight(renderer,camera)
  let shared
  for(const [w,h] of [[1366,769],[390,844],[1024,640]]){
    calls.length=0
    camera.aspect=w/h
    camera.setViewOffset(w,h,w*.2,h*.2,w*.6,h*.6)
    contact.draw(base,body,w,h)
    assert.equal(current,old)
    assert.equal(calls.length,3)
    const [[floor,target],[shell,again],[post,dest]]=calls
    assert.equal(floor,base)
    assert.equal(shell,body)
    assert.equal(post,screen)
    assert.equal(dest,old)
    assert.notEqual(target,old)
    assert.equal(target,again)
    assert.equal(target.samples,2)
    shared??=target
    assert.equal(shared,target)
    const {uniforms:u}=screen.material
    assert.equal(u.photo.value,target.texture)
    assert.equal(u.distanceTex.value,target.depthTexture)
    assert.equal(u.inverseLens.value,camera.projectionMatrixInverse)
    assert.deepEqual(u.size.value.toArray(),[w,h])
    assert.deepEqual([target.width,target.height],[w,h])
  }
  // The directional taps contribute to the same occlusion sum.
  // There is no second full-screen filter or extra normal attachment.
  const src=screen.material.fragmentShader
  assert.equal((src.match(/shadowTap\(normal,[xy][pm],pitch\)/g)||[]).length,4)
  assert.match(src,/for\(int i=4;i<16;i\+\+\)/)
  assert.match(src,/cross\(xp-xm,yp-ym\)/)
  fail=true
  assert.throws(()=>contact.draw(base,body,1024,640),/draw interrupted/)
  assert.equal(current,old)
  const resources=[screen.geometry,screen.material,shared],disposed=[]
  for(const r of resources)r.addEventListener('dispose',()=>disposed.push(r))
  contact.dispose()
  assert.equal(disposed.length,3)
  for(const r of resources)assert.ok(disposed.includes(r))
})
