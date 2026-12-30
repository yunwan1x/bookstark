import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/rain-volume.js'
    export {attenuateGlow} from './src/render/primitives.js'
    export {weatherNoise,cloudErosion} from './src/render/weather-layer.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,attenuateGlow,rainBank,rainIllumination,cloudVisibility,cloudChase,fitCloudChase,rainVolume,weatherNoise,cloudErosion}=
  await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'))

test('wet-night turbulence is repeatable and changes with height',()=>{
  const first=cloudErosion(32),second=cloudErosion(32)
  assert.ok(first.isData3DTexture&&first.format===T.RGFormat)
  assert.equal(first.wrapR,T.RepeatWrapping)
  assert.deepEqual(first.image.data,second.image.data)
  assert.notDeepEqual(first.image.data.slice(0,2048),first.image.data.slice(2048,4096))
  first.dispose()
  second.dispose()
})

test('bank boundaries follow the map with continuous entry and exit',()=>{
  const map=weatherNoise()
  for(const [x,z] of [[0,0],[4140,-24500],[-140,10],[10000,-11800]]){
    const at=h=>rainBank(map.image,x,z,h)
    assert.equal(at(170).weight,0)
    assert.equal(at(600).contact,0)
    const {base,crest}=at(0)
    assert.ok(base<crest)
    assert.equal(at((base+crest)/2).contact,1)
    assert.equal(at(4200).contact,0)
    assert.equal(at(21000).weight,0)
    for(let h=600;h<4200;h++){
      const delta=at(h+1).contact-at(h).contact
      assert.ok(Math.abs(delta)<.004)
      if(h<base)assert.ok(delta>=0)
      if(h>crest)assert.ok(delta<=0)
    }
  }
  map.dispose()
})

test('storm pass respects the live off-axis projection, device budget and target ownership',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(52,1.6,2,50000)
  scene.fog=new T.FogExp2(0x223344,.0001)
  const weather=weatherNoise(),layer=rainVolume(scene,weather,.75,true)
  const root=new T.Group(),coat=new T.MeshStandardMaterial(),rubber=new T.MeshLambertMaterial()
  const lamp=new T.SpriteMaterial(),glow=new T.MeshBasicMaterial({blending:T.AdditiveBlending})
  root.add(new T.Mesh(new T.BoxGeometry(),[coat,rubber,glow]),new T.Sprite(lamp))
  coat.customProgramCacheKey=()=>'paint'
  coat.onBeforeCompile=shader=>{shader.uniforms.paint={value:true}}
  const lampKey=lamp.customProgramCacheKey(),glowKey=glow.customProgramCacheKey()
  layer.attach(root)
  layer.attach(root)
  assert.equal(lamp.customProgramCacheKey(),lampKey)
  assert.equal(glow.customProgramCacheKey(),glowKey)
  assert.equal(coat.customProgramCacheKey(),'paint-cloud-path')
  const compile=(material,name)=>{
    const shader={...T.ShaderLib[name],uniforms:{}}
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/vFogDepth=length/)
    assert.match(shader.fragmentShader,/cloudSample\(scatterField/)
    assert.match(shader.fragmentShader,/mix\(v.a,1.,cloudScreen.z\)/)
    return shader.uniforms
  }
  const air=compile(coat,'standard'),gear=compile(rubber,'lambert')
  assert.equal(air.paint.value,true)
  assert.equal(air.cloudScreen,gear.cloudScreen)
  assert.equal(air.scatterField,gear.scatterField)
  assert.equal(air.scatterField.value,null)
  const original={},state={target:original},calls=[]
  const device={
    getRenderTarget:()=>state.target,
    setRenderTarget:value=>state.target=value,
    getDrawingBufferSize:size=>size.set(390,844),
    render(pass){
      calls.push({material:pass.children[0].material,target:state.target})
    }
  }
  const sample=h=>{
    camera.position.set(4140,h,-24500)
    layer.prepare(camera,{x:0,y:0})
    layer.draw(device,camera)
  }
  sample(0)
  assert.equal(calls.length,0)
  camera.setViewOffset(1672,941,60,12,755,765)
  camera.rotation.set(-.28,1.7,.02,'YXZ')
  sample(1700)
  assert.equal(state.target,original)
  assert.ok(scene.fog.density>.003)
  const {target,material}=calls[0]
  assert.equal(target.height,216)
  assert.ok(target.width<target.height)
  assert.deepEqual(material.uniforms.invProj.value.elements,camera.projectionMatrixInverse.elements)
  assert.equal(material.uniforms.turbulence.value.image.width,32)
  assert.equal(material.uniforms.turbulence.value.image,layer.erosion)
  assert.equal(air.scatterField.value,target.texture)
  assert.ok(air.cloudScreen.value.z>.95)
  assert.equal(air.cloudScreen.value.x,1/390)
  assert.equal(air.cloudScreen.value.y,1/844)
  sample(6000)
  assert.equal(calls[1].target,target)
  assert.equal(air.scatterField.value,null)
  assert.equal(air.cloudScreen.value.z,0)
  device.render=()=>{throw Error('interrupted')}
  assert.throws(()=>sample(1000),/interrupted/)
  assert.equal(state.target,original)
  device.getActiveCubeFace=()=>3
  device.getActiveMipmapLevel=()=>2
  device.setRenderTarget=(value,face,mip)=>{
    state.target=value
    if(value===target)throw Error('bind failed')
    assert.equal(face,3)
    assert.equal(mip,2)
  }
  assert.throws(()=>sample(1900),/bind failed/)
  assert.equal(state.target,original)
  const released=[]
  for(const value of [target,material,material.uniforms.turbulence.value,weather])
    value.addEventListener('dispose',()=>released.push(value))
  layer.dispose()
  assert.equal(air.scatterField.value,null)
  assert.equal(scene.children.length,0)
  assert.equal(released.length,3)
  assert.ok(!released.includes(weather))
  weather.dispose()
})

test('additive apron pools, shore lamps and aircraft halos never add fog colour',()=>{
  for(const name of ['basic','points','sprite']){
    const shader={...T.ShaderLib[name]}
    attenuateGlow(shader)
    assert.match(shader.vertexShader,/vFogDepth=length\(mvPosition\.xyz\)/)
    assert.match(shader.fragmentShader,/gl_FragColor\.a\*=exp/)
    assert.doesNotMatch(shader.fragmentShader,/#include <fog_fragment>/)
  }
})

test('deep cloud extinguishes the far wing and culls only scenery outside the useful range',()=>{
  const far=94000
  for(const cover of [.27,.48,.74]){
    assert.deepEqual(cloudVisibility({cover,contact:0},far),{density:0,far})
    let clip=far
    for(let i=1;i<=100;i++){
      const next=cloudVisibility({cover,contact:i/100},far)
      assert.ok(next.far<=clip&&next.far>370)
      assert.ok(next.far===far||Math.exp(-((next.far*next.density)**2))<.00001)
      clip=next.far
    }
  }
  const {density}=cloudVisibility({cover:.72,contact:1},far)
  assert.ok(Math.exp(-((50*density)**2))<.05)
  assert.ok(Math.exp(-((3*density)**2))>.98)
})

test('the same overhead water column attenuates the sun for outside and cabin views',()=>{
  const map=weatherNoise(),sun=new T.Vector3(74,112,-48),offset={x:74,y:-3}
  const eye=new T.Vector3(4140,0,-24500)
  const sample=h=>rainIllumination(map.image,offset,eye.setY(h),sun)
  assert.ok(sample(0).through<.5)
  assert.equal(sample(0).ramp,1)
  assert.equal(sample(2030).ramp,0)
  assert.equal(sample(2030).contact,1)
  assert.equal(sample(4600).through,1)
  assert.equal(sample(4600).high,1)
  const mid=sample(2400)
  const shifted=rainIllumination(map.image,{x:0,y:0},eye.clone().sub(new T.Vector3(74,0,-3)),sun)
  assert.deepEqual(mid,shifted)
  map.dispose()
})

test('paused cloud targets are invalidated by wind, lighting, projection, resize and GPU restore',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(61,16/9,.25,94000)
  scene.fog=new T.FogExp2(0x263446,.00017)
  const weather=weatherNoise(),sun=new T.Vector3(.3,.6,-.54)
  const layer=rainVolume(scene,weather,.75,true,sun)
  const domElement=new EventTarget()
  let calls=0,width=640
  const device={
    domElement,
    getRenderTarget:()=>null,setRenderTarget(){},
    getDrawingBufferSize:size=>size.set(width,360),
    render(){calls++}
  }
  camera.position.set(450,3190,480)
  const draw=(x=0)=>{
    scene.fog.density=.00017
    scene.fog.color.setHex(0x263446)
    camera.far=94000
    camera.far=layer.prepare(camera,{x,y:4})
    camera.updateProjectionMatrix()
    layer.draw(device,camera)
  }
  draw();draw()
  assert.equal(calls,1)
  draw(1)
  assert.equal(calls,2)
  camera.rotation.x+=.006
  draw(1)
  sun.z+=.2
  draw(1)
  camera.setViewOffset(640,360,120,40,400,250)
  draw(1)
  width=480
  draw(1)
  assert.equal(calls,6)
  domElement.dispatchEvent(new Event('webglcontextrestored'))
  draw(1);draw(1)
  assert.equal(calls,7)
  layer.dispose()
  weather.dispose()
})

test('dense local mist and the distant layer converge to the same scattered light',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(64,1,.1,94000)
  scene.fog=new T.FogExp2(0x263446,.00017)
  const weather=weatherNoise(),layer=rainVolume(scene,weather,1,true)
  const {veilFog,obscured}=scene.children[0].material.uniforms
  assert.equal(veilFog.value,scene.fog.color)
  const measure=h=>{
    scene.fog.density=.00017
    scene.fog.color.setHex(0x263446)
    camera.position.set(4140,h,-24500)
    layer.prepare(camera,{x:0,y:0})
    return {mix:obscured.value,colour:veilFog.value.clone()}
  }
  assert.equal(measure(0).mix,0)
  const middle=measure(1580),upper=measure(2500)
  assert.ok(middle.mix>.9)
  assert.ok(upper.colour.b>middle.colour.b)
  assert.equal(measure(5400).mix,0)
  layer.dispose()
  weather.dispose()
})

test('automatic chase framing closes in without changing extinction, manual zoom or the pilot camera',()=>{
  const f=x=>Math.tan(x*Math.PI/360)
  const clear=cloudChase(97,41,1,0)
  assert.deepEqual(clear,{distance:97,fov:41})
  let last=97
  for(let i=0;i<=500;i++){
    const next=cloudChase(97,41,1,i*.00008)
    assert.ok(next.distance>=44&&next.distance<=last+1e-8&&last-next.distance<.78)
    assert.ok(Math.abs(f(next.fov)*next.distance-f(41)*97)<1.e-8)
    last=next.distance
  }
  const tail=cloudChase(111,24,1,.038)
  assert.ok(tail.distance<50&&tail.fov>40)
  for(const aspect of [1,.39]){
    const follow=zoom=>cloudChase(97*zoom/aspect,41,zoom,.033)
    assert.ok(follow(.63).distance>=44&&follow(1).distance<50)
    assert.ok(follow(2).distance>follow(1).distance)
    assert.ok(follow(1).fov<=106)
  }
})

test('a close chase keeps the nearer wing and tail within a portrait or landscape frame',()=>{
  const root=new T.Group(),target=root.position.set(1420,1820,-17890)
  for(const wide of [false,true])for(const aspect of [390/844,16/9]){
    const range=97/Math.max(.39,Math.min(1,aspect/1.58))
    const {distance,fov}=cloudChase(range,41,1,.038)
    for(const bank of [-.42,.27])for(let n=0;n<36;n++){
      const camera=new T.PerspectiveCamera(fov,aspect,1,94000)
      root.rotation.set(.13,-1.2,bank,'YXZ')
      const angle=n*Math.PI/18
      camera.position.set(Math.sin(angle),.21,Math.cos(angle)).setLength(distance).add(target)
      camera.lookAt(target)
      const before=camera.position.clone()
      fitCloudChase(camera,root,wide,.6,.5)
      assert.ok(camera.position.equals(before)&&camera.fov===fov)
      fitCloudChase(camera,root,wide,1,1-distance/range)
      assert.ok(camera.fov>=fov&&camera.fov<=118.001)
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
      for(const side of [-1,1])for(const station of wide?
        [[39.9,6,17.9],[15.2,4.8,35.8],[0,18.6,34.1]]:
        [[34.3,5,16.6],[14,3.2,36],[0,13.9,36.2]]){
        const p=new T.Vector3(...station)
        p.x*=side
        p.applyQuaternion(root.quaternion).add(target).project(camera)
        assert.ok(Math.max(Math.abs(p.x),Math.abs(p.y))<.926)
      }
    }
  }
})

test('a portrait camera shifts sideways before resorting to a distant fogged silhouette',()=>{
  const camera=new T.PerspectiveCamera(106,390/844,.1,94000),root=new T.Group()
  camera.position.set(23,10,38)
  camera.lookAt(root.position)
  const origin=camera.position.clone(),right=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion)
  const axial=new T.Vector3(0,0,1).applyQuaternion(camera.quaternion)
  fitCloudChase(camera,root,true,1,.84)
  const change=camera.position.clone().sub(origin)
  const slide=Math.abs(change.dot(right))
  assert.ok(slide>.25&&slide<=9.0001,slide)
  assert.ok(change.dot(axial)>=0)
  assert.ok(camera.fov<=118.001)
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
  for(const s of [1,-1])for(const tip of [[39.9*s,6,17.9],[15.2*s,4.8,35.8]]){
    const p=new T.Vector3(...tip).project(camera)
    assert.ok(Math.abs(p.x)<.926&&Math.abs(p.y)<.926)
  }
})

test('switching between weather scenes cannot carry edits or disposal across the shared noise seeds',()=>{
  for(const create of [weatherNoise,()=>cloudErosion(32),()=>cloudErosion(64)]){
    const a=create(),b=create()
    const first=a.image.data[7]
    a.image.data[7]=255-first
    a.dispose()
    const c=create()
    assert.notEqual(b.image.data.buffer,c.image.data.buffer)
    assert.equal(b.image.data[7],first)
    assert.equal(c.image.data[7],first)
    b.dispose()
    c.dispose()
  }
})
