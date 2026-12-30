import {test} from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {createFlight} from '../src/sim/flight.js'

const built=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {deckOrigin,deckTransmission} from './src/render/windshield-depth.js'
    export {crewPass,crewProjection} from './src/render/crew-pass.js'
    export {exteriorWindshield} from './src/render/windshield-finish.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{
    '.webp':'empty','.bin':'empty','.glb':'empty','.svg':'empty'
  }
})
const {T,deckOrigin,deckTransmission,crewPass,crewProjection,exteriorWindshield}=await import(
  'data:text/javascript;base64,'+Buffer.from(built.outputFiles[0].contents).toString('base64'))
const near=(a,b,tol=1e-5)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)

function apparatus(wide,aspect=1.78){
  const main=new T.PerspectiveCamera(49,aspect,.6,12000)
  const root=new T.Group(),hull=new T.Group()
  root.add(hull)
  root.position.set(1340278,9095,-2497517)
  root.rotation.set(.048,-.864,-.21,'YXZ')
  const origin=new T.Vector3(...deckOrigin(wide))
  function aim(pos,target){
    main.position.copy(root.localToWorld(new T.Vector3(...pos).add(origin)))
    main.up.set(0,1,0).applyQuaternion(root.quaternion)
    main.lookAt(root.localToWorld(new T.Vector3(...target).add(origin)))
    main.updateProjectionMatrix()
  }
  aim([0,1.54,-8],[0,1.33,-2])
  const device={
    getDrawingBufferSize:v=>v.set(540*aspect,540),
    target:{texture:'outer'},face:3,mip:1,autoClear:false,
    color:new T.Color(0xf9efda),alpha:.349,draws:0,
    getRenderTarget(){return this.target},
    setRenderTarget(t,f=0,m=0){this.target=t;this.face=f;this.mip=m},
    getActiveCubeFace(){return this.face},getActiveMipmapLevel(){return this.mip},
    getClearAlpha(){return this.alpha},getClearColor(c){return c.copy(this.color)},
    setClearColor(c,alpha){this.color.set(c);this.alpha=alpha},
    clear(){assert.equal(this.alpha,0)},
    render(scene,camera){
      assert.ok(camera.isPerspectiveCamera)
      assert.ok(this.target.isWebGLRenderTarget)
      this.capture=this.target
      this.draws++
      this.scene=scene
      if(this.fail)throw Error('interrupted')
    }
  }
  return {main,root,plane:{root,hull},origin,device,aim}
}

for(const wide of [false,true]){
  const model=wide?'a380':'b748'
  test(model+' crew projection hits the true eye line after roll, yaw and a large route displacement',()=>{
    const lens=crewProjection(wide)
    for(const aspect of [390/844,1.78]){
      const {main,root,origin,device,aim}=apparatus(wide,aspect)
      const x=wide?.823:.846,z=wide?-2.28:-2.124
      for(const eye of [[.8,1.39,-7],[4,2,-4],[-5,1.78,-2.55]]){
        aim(eye,[x,1.38,z])
        assert.equal(lens.align(device,main,root),1)
        near(lens.eye.distanceTo(new T.Vector3(...eye)),0)
        for(const h of [1.28,1.42,1.52]){
          const point=new T.Vector3(x,h,z)
          const q=point.clone().applyMatrix4(lens.matrix)
          assert.ok(Math.abs(q.x)<1&&Math.abs(q.y)<1)
          const back=q.clone().unproject(lens.camera)
          near(back.distanceTo(point),0)
          const world=root.localToWorld(back.add(origin))
          const pixel=world.project(main)
          near(pixel.x,0)
          assert.ok(Math.abs(pixel.y)<.2)
        }
      }
      aim([0,1.58,17],[0,1.36,-2])
      assert.equal(lens.align(device,main,root),0)
      aim([0,1.58,-400],[0,1.36,-2])
      assert.equal(lens.align(device,main,root),0)
      aim([0,1.58,-7],[24,1.36,-3])
      assert.equal(lens.align(device,main,root),0)
    }
  })

  test(model+' cabin occupants obey walk state, lighting, quality, restoration and disposal',()=>{
    for(const quality of [.75,1]){
      // Each pass ends with both the overhead switch on and the bus off.
      // Compare each quality against its own powered, unlit departure.
      const a=createFlight('takeoff',{model})
      assert.equal(a.system.bus,true)
      assert.equal(a.system.instruments.dome,0)
      const {main,plane,device}=apparatus(wide)
      const {target,face,mip,alpha,autoClear}=device
      const color=device.color.clone(),occupied=new T.Group()
      let poses=0,released=0
      const pass=crewPass(wide,quality),u=pass.uniforms
      pass.setCrew({root:occupied,update(state){assert.equal(state,a);poses++}})
      const draw=(aboard=true,t=0)=>pass.draw(device,main,plane,a,aboard,.65,t)
      const assertRestored=()=>{
        assert.equal(device.target,target)
        assert.deepEqual([device.face,device.mip,device.alpha,device.autoClear],[face,mip,alpha,autoClear])
        assert.ok(device.color.equals(color))
      }
      draw(false)
      assert.ok(!occupied.visible)
      assert.equal(poses,0)
      assert.equal(u.crewMix.value,1)
      const first=device.capture
      assert.equal(first.width,quality===1?512:256)
      assert.equal(first.height,quality===1?192:96)
      assert.equal(u.crewImage.value,first.texture)
      first.addEventListener('dispose',()=>released++)
      const lamps=device.scene.children.filter(o=>o.isDirectionalLight)
      const lights=()=>lamps.reduce((s,v)=>s+v.intensity,0)
      const baseline=lights()
      a.system.instruments.dome=1
      draw(true)
      assert.ok(occupied.visible&&poses===1)
      assert.ok(lights()>baseline+1)
      a.system.bus=false
      draw(true)
      assert.ok(lights()<baseline)
      assert.equal(device.capture,first)
      assertRestored()
      device.fail=true
      assert.throws(()=>draw(),/interrupted/)
      assert.equal(u.crewMix.value,0)
      assertRestored()
      plane.hull.visible=false
      draw(true,2)
      assert.equal(released,0)
      draw(true,10)
      assert.equal(released,1)
      assert.equal(u.crewImage.value,null)
      plane.hull.visible=true
      device.fail=false
      draw(true,11)
      assert.notEqual(device.capture,first)
      device.capture.addEventListener('dispose',()=>released++)
      pass.dispose()
      pass.dispose()
      draw()
      assert.equal(released,2)
      assert.equal(u.crewImage.value,null)
      assert.equal(u.crewMix.value,0)
      assert.equal(device.scene.children.length,0)
    }
  })
}

test('crew is behind the wet laminate and glare shield and uses a distinct shader variant',()=>{
  const sky=new T.Texture(),m=new T.MeshPhysicalMaterial(),empty=new T.MeshPhysicalMaterial()
  const crew=crewPass(false,1)
  exteriorWindshield(empty,{sky})
  exteriorWindshield(m,{sky,crew,dusk:true,skyControl:{ceilingMap:{value:sky}}})
  assert.notEqual(m.customProgramCacheKey(),empty.customProgramCacheKey())
  const shader={...T.ShaderLib.physical,uniforms:{}}
  m.onBeforeCompile(shader)
  const source=shader.fragmentShader
  for(const [key,entry] of Object.entries(crew.uniforms))assert.equal(shader.uniforms[key],entry)
  assert.ok(source.includes(deckTransmission(false,true)))
  assert.ok(!deckTransmission(false).includes('crewImage'))
  const projected=source.indexOf('texture2D(crewImage')
  assert.ok(projected>0&&projected<source.indexOf('float hood='))
  assert.ok(projected<source.indexOf('vec3 backing=behindPane'))
  assert.ok(projected<source.indexOf('float clearBand='))
  shader.uniforms.wiperHistory.value.dispose()
  m.dispose()
  empty.dispose()
  crew.dispose()
  sky.dispose()
})
