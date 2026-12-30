import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const output=await build({
  stdin:{contents:"export * as T from 'three';export * from './src/render/shuttle-finish.js'",resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty'}
})
const {T,shuttleGlass,runningGear}=await import('data:text/javascript;base64,'+Buffer.from(output.outputFiles[0].contents).toString('base64'))

test('shuttle reflection reuses a stationary view and restores the main pass on errors',()=>{
  const scene=new T.Scene(),bus=new T.Group(),eye=new T.PerspectiveCamera()
  scene.userData.sky=new T.Texture()
  const people=scene.userData.rampPeople=new T.Group()
  scene.add(bus,people)
  bus.position.set(-187,0,-956)
  eye.position.set(-197,2.1,-965)
  const glass=shuttleGlass(bus,false)
  const target={},device={
    shadowMap:{autoUpdate:true},getRenderTarget:()=>target,
    setRenderTarget(rt){this.current=rt},
    render(){assert.ok(!bus.visible&&!people.visible);this.frames++},frames:0
  }
  const draw=()=>scene.userData.shuttleMirror(device,eye)
  draw()
  assert.equal(device.frames,0)
  bus.userData.inspect=true
  draw();draw()
  assert.equal(device.frames,1)
  assert.equal(device.current,target)
  eye.aspect=1.8;eye.updateProjectionMatrix()
  draw()
  assert.equal(device.frames,2)
  assert.ok(people.visible)
  people.visible=false
  eye.position.x++
  device.render=()=>{throw Error('capture interrupted')}
  assert.throws(draw,/capture interrupted/)
  assert.ok(bus.visible&&device.shadowMap.autoUpdate)
  assert.equal(device.current,target)
  assert.equal(people.visible,false)
  eye.position.x--
  device.render=()=>device.frames++
  draw()
  assert.equal(device.frames,3)
  glass.dispose()
  assert.equal(scene.userData.shuttleMirror,undefined)
})

test('the wheel face, front and rear lights and steps stay within their atlas cells',()=>{
  const root=new T.Group(),step=new T.Group()
  const {wheel}=runningGear(root,false,step)
  const check=(geo,right,upper)=>{
    const uv=geo.attributes.uv
    for(let i=0;i<uv.count;i++){
      const x=uv.getX(i),y=uv.getY(i)
      assert.ok(x>0&&x<1&&y>0&&y<1)
      assert.equal(x>.5,right)
      assert.equal(y>.5,upper)
    }
  }
  check(wheel,false,true)
  check(root.children[0].geometry,true,true)
  check(step.children[0].geometry,true,false)
  wheel.computeBoundingSphere()
  assert.ok(Math.abs(wheel.boundingSphere.radius-.48)<.005)
})
