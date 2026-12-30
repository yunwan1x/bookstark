import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {turnCamera} from '../src/sim/player-turn.js'

const bundle=await build({
  stdin:{contents:"export * as T from 'three';export {floorReflection} from './src/render/reflection.js'",resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,floorReflection}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function setup(){
  const eye=new T.PerspectiveCamera(54,16/9,.8,94000)
  const floor=new T.Mesh(),scene=new T.Scene(),sun=new T.DirectionalLight()
  sun.castShadow=true
  sun.shadow.map={}
  scene.add(sun,floor)
  const paving=floor.userData.apronMaterial=new T.MeshStandardMaterial()
  const mirror=floorReflection(floor,true,true)
  const shader={fragmentShader:T.ShaderLib.standard.fragmentShader,uniforms:{}}
  paving.onBeforeCompile(shader)
  const target={},device={
    shadowMap:{enabled:true,autoUpdate:true,needsUpdate:true},
    size:new T.Vector2(1100,619),color:new T.Color(0xa8cfda),alpha:.68,target,
    getRenderTarget(){return this.target},
    setRenderTarget(value){this.target=value},
    getClearColor(v){return v.copy(this.color)},
    getClearAlpha(){return this.alpha},
    setClearColor(color,alpha){this.color.set(color);this.alpha=alpha},
    getDrawingBufferSize(v){return v.copy(this.size)},
    passes:[],
    render(scene,reflected){
      assert.equal(floor.visible,false)
      assert.equal(reflected.layers.mask,2)
      assert.equal(shader.uniforms.apronMirror.value,null)
      assert.equal(shader.uniforms.apronDepth.value,null)
      this.passes.push({shadow:{...this.shadowMap},target:this.target,camera:reflected.clone()})
      if(this.fail)throw Error('capture interrupted')
    }
  }
  const draw=(time,visible=true,service=true)=>mirror.draw(device,scene,eye,visible,null,time,service)
  function track(seconds){
    const v=turnCamera({x:-325,s:226,yaw:-Math.PI/2},{angle:6,seconds},eye.aspect)
    eye.position.set(v.x,v.y,-v.s)
    eye.rotation.set(-v.dip,-v.yaw,0,'YXZ')
  }
  track(30)
  return {mirror,target,floor,sun,eye,draw,device,track,uniforms:shader.uniforms}
}

test('slow tug tracking uses a bounded cache without freezing the rain or surviving a camera cut',()=>{
  const {draw,device,track,eye,uniforms,mirror}=setup()
  for(let i=0;i<3;i++){track(30+i/60);draw(30+i/60)}
  assert.equal(device.passes.length,1)
  assert.equal(uniforms.rainTime.value,30+2/60)
  track(30.1)
  draw(30.1)
  draw(30.1)
  assert.equal(device.passes.length,2)
  eye.position.x+=.008
  draw(30.1) // even a small change at paused time needs a new capture
  eye.rotation.y+=.1
  draw(30.105)
  eye.position.z+=.25
  draw(30.11)
  draw(29)
  assert.equal(device.passes.length,6)
  draw(29,false)
  assert.equal(uniforms.reflectApron.value,0)
  draw(29)
  assert.equal(device.passes.length,7)
  draw(29,true,false)
  draw(29,true,false)
  assert.equal(device.passes.length,9)
  mirror.dispose()
})

test('the apron pass keeps its pixel budget and reconstructs reflected tyre height in both orientations',()=>{
  const {draw,device,eye,uniforms,mirror}=setup()
  for(const [width,height] of [[1100,619],[390,844]]){
    device.size.set(width,height)
    eye.aspect=width/height
    eye.updateProjectionMatrix()
    draw(30)
    const {target,camera}=device.passes.at(-1)
    assert.ok(target.width*target.height<=608*342)
    assert.ok(Math.abs(target.width/target.height-eye.aspect)<.01)
    assert.equal(uniforms.apronDepth.value,target.depthTexture)
    assert.ok(target.depthTexture.isDepthTexture)
    assert.equal(uniforms.apronMirror.value,target.texture)
    camera.updateMatrixWorld()
    eye.updateMatrixWorld()
    const {x:n,y:f}=uniforms.apronClip.value
    const floor=eye.getWorldDirection(new T.Vector3())
    floor.multiplyScalar(-eye.position.y/floor.y).add(eye.position)
    const zFloor=-floor.clone().applyMatrix4(eye.matrixWorldInverse).z
    for(const h of [0,.027,.41,1.75]){
      const hit=floor.clone().sub(camera.position).multiplyScalar(1+h/eye.position.y).add(camera.position)
      const z=hit.project(camera).z*.5+.5
      const depth=n*f/((1-z)*f+z*n)
      assert.ok(Math.abs(h-eye.position.y*(depth/zFloor-1))<1e-8)
    }
  }
  assert.equal(device.passes.length,2)
  mirror.dispose()
  assert.equal(uniforms.reflectApron.value,0)
})

test('low quality and dormant views bind no attachments and flight restores full clipping range',()=>{
  const {draw,device,eye,uniforms,mirror}=setup()
  draw(0,false,false)
  assert.equal(device.passes.length,0)
  assert.equal(uniforms.apronDepth.value,null)
  assert.equal(uniforms.apronMirror.value,null)
  draw(1)
  assert.equal(uniforms.apronClip.value.y,105)
  draw(1,true,false)
  assert.equal(uniforms.apronClip.value.y,eye.far)
  draw(1,false,false)
  assert.equal(uniforms.apronDepth.value,null)
  assert.equal(uniforms.apronMirror.value,null)
  draw(1)
  assert.equal(device.passes.length,3)
  assert.equal(uniforms.apronClip.value.y,105)
  assert.ok(uniforms.apronDepth.value.isDepthTexture)
  mirror.dispose()
  assert.equal(uniforms.apronDepth.value,null)
  assert.equal(uniforms.apronMirror.value,null)
})

test('mirror reuses a ready PCF map and restores the previous target, shadow flags and visibility on errors',()=>{
  const {draw,device,floor,target,sun,uniforms,mirror}=setup()
  sun.shadow.map=null
  draw(29)
  assert.equal(device.passes[0].shadow.autoUpdate,true)
  sun.shadow.map={}
  const original={...device.shadowMap}
  floor.visible=false
  device.fail=true
  assert.throws(()=>draw(30),/capture interrupted/)
  assert.equal(device.passes[1].shadow.autoUpdate,false)
  assert.equal(device.passes[1].shadow.needsUpdate,false)
  assert.deepEqual(device.shadowMap,original)
  assert.equal(floor.visible,false)
  assert.equal(device.target,target)
  assert.equal(device.alpha,.68)
  assert.equal(device.color.getHex(),0xa8cfda)
  assert.equal(uniforms.reflectApron.value,0)
  device.fail=false
  draw(30)
  assert.equal(device.passes.length,3)
  assert.equal(uniforms.reflectApron.value,1)
  mirror.dispose()
})

test('wet receivers request one capture from their own colour pass after the shadow map exists',()=>{
  const {mirror,target,floor,eye,device,uniforms,draw}=setup()
  const scene=floor.parent,apron=floor.userData.apronMaterial
  const fire=(m,camera=eye)=>m.onBeforeRender(device,scene,camera)
  const original=apron.onBeforeRender,passes=device.passes
  const active={face:3,mip:1}
  device.getActiveCubeFace=()=>active.face
  device.getActiveMipmapLevel=()=>active.mip
  device.setRenderTarget=(target,face=0,mip=0)=>{device.target=target;Object.assign(active,{target,face,mip})}
  const render=device.render
  device.render=function(scene,reflected){
    // Even a receiver submitted by a nested scene cannot sample its own
    // target or cause a second draw.
    fire(apron,reflected)
    render.call(device,scene,reflected)
  }
  mirror.prepare(eye,null,15)
  fire(apron,eye.clone())
  assert.equal(passes.length,0)
  assert.equal(uniforms.apronMirror.value,null)
  fire(apron)
  fire(floor.material)
  assert.equal(passes.length,1)
  assert.equal(passes[0].shadow.autoUpdate,false)
  assert.equal(passes[0].shadow.needsUpdate,false)
  assert.equal(uniforms.rainTime.value,15)
  assert.equal(uniforms.apronMirror.value,passes[0].target.texture)
  assert.deepEqual(active,{face:3,mip:1,target})
  mirror.prepare(eye,null,16)
  // Cull every receiver, then return to an interior view.
  draw(17,false,false)
  fire(floor.material)
  assert.equal(passes.length,1)
  assert.equal(uniforms.apronMirror.value,null)
  device.fail=true
  mirror.prepare(eye,null,18)
  assert.throws(()=>fire(floor.material),/capture interrupted/)
  assert.equal(uniforms.reflectApron.value,0)
  assert.deepEqual(active,{face:3,mip:1,target})
  assert.equal(device.shadowMap.needsUpdate,true)
  device.fail=false
  fire(apron)
  assert.equal(passes.length,2)
  mirror.prepare(eye,null,19)
  fire(floor.material)
  assert.equal(passes.length,3)
  assert.equal(passes[2].camera.far,eye.far)
  mirror.prepare(eye,null,20)
  mirror.dispose()
  assert.notEqual(apron.onBeforeRender,original)
  fire(apron)
  assert.equal(passes.length,3)
})
