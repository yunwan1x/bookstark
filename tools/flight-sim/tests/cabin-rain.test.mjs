import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {createFlight,step} from '../src/sim/flight.js'
import {cabinStep} from '../src/sim/cabin.js'
import {forces} from '../src/sim/aero.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' != '+b)
const water=a=>a.system.cabin.windowWater

test('at rest rain moves down, then changes direction continuously as the aircraft accelerates',()=>{
  const a=createFlight('takeoff',{wet:true})
  const film=water(a)
  assert.ok(film.left>0&&film.right>0)
  cabinStep(a,1)
  assert.ok(film.y<0)
  close(film.z,0)
  close(film.feedL,film.left)
  close(film.feedR,film.right)
  const before={...film}
  a.vs=72
  a.air=forces(a)
  cabinStep(a,0)
  assert.deepEqual(film,before)
  cabinStep(a,.1)
  assert.ok(film.vz>Math.abs(film.vy)*6)
  close(film.z,before.z+.1*film.vz)
  close(film.y,before.y+.1*film.vy)
  assert.ok(film.left<before.left)
  a.vs=-15
  a.air=forces(a)
  cabinStep(a,.1)
  assert.ok(film.vz<0)
})

test('side wind feeds the windward pane without creating axial runback',()=>{
  const a=createFlight('takeoff',{wet:true,crosswind:9})
  const b=createFlight('takeoff',{wet:true,crosswind:-9})
  assert.ok(water(a).left>water(a).right)
  close(water(a).left,water(b).right)
  close(water(b).left,water(a).right)
  close(water(a).vz,0)
  a.yaw=Math.PI/2
  a.air=forces(a)
  cabinStep(a,1)
  assert.ok(water(a).left>water(a).right)
  cabinStep(a,120)
  close(water(a).left,water(a).right)
  assert.ok(water(a).vz<0)
})

test('crabbing removes the windward bias and equal relative gusts produce equal runoff',()=>{
  const a=createFlight('final',{wet:true,crosswind:9})
  close(water(a).left,water(a).right)
  a.bank=.35
  a.gustSample={up:2,gradient:0}
  const b=structuredClone(a)
  b.vh-=2
  delete b.gustSample
  for(const flight of [a,b]){
    flight.air=forces(flight)
    cabinStep(flight,1)
  }
  assert.ok(water(a).right>water(a).left)
  assert.deepEqual(water(a),water(b))
})

test('film survives cloud exit independently of cockpit controls and dries with no active camera',()=>{
  const dry=createFlight('takeoff')
  cabinStep(dry,1)
  assert.equal(water(dry),undefined)
  const a=createFlight('cruise',{wet:true})
  assert.equal(water(a),undefined)
  a.h=500
  a.air=forces(a)
  cabinStep(a,.1)
  assert.ok(water(a).left>0&&water(a).left<.1)
  cabinStep(a,8)
  const wet={...water(a)}
  a.h=4200
  a.air=forces(a)
  a.system.instruments.windowHeat=true
  a.system.instruments.defog=true
  const copy=structuredClone(a)
  copy.system.instruments.windowHeat=false
  copy.system.instruments.defog=false
  cabinStep(a,1)
  for(let k=0;k<120;k++)cabinStep(copy,1/120)
  assert.ok(water(a).left<wet.left&&water(a).left>0)
  assert.equal(wet.feedL,water(a).feedL)
  assert.equal(wet.feedR,water(a).feedR)
  for(const key of ['left','right','y','z'])close(water(a)[key],water(copy)[key])
  cabinStep(a,120)
  assert.equal(water(a),undefined)
})

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {windowRain} from './src/render/window-rain.js'
    export {passengerCabin} from './src/render/passenger.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,windowRain,passengerCabin}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

test('larger drops run ahead of small beads, stop on pause, and wrap after scaling the actual displacement',()=>{
  const a=createFlight('takeoff',{wet:true}),film=water(a)
  const rain=windowRain(),tracks=rain.uniforms.paneTracks.value
  rain.sync(film)
  close(tracks.length(),0)
  cabinStep(a,1.5)
  rain.sync(film)
  assert.ok(tracks.w<tracks.y&&tracks.y<0)
  close(tracks.y,.625*film.y)
  close(tracks.w,1.125*film.y)
  const paused=tracks.clone()
  rain.sync(film)
  assert.deepEqual(tracks,paused)
  a.vs=72
  a.air=forces(a)
  cabinStep(a,1)
  rain.sync(film)
  assert.ok(tracks.z>tracks.x&&tracks.x>0)
  // A single step across either cell seam may move the wrapped coordinate
  // through zero. Its signed displacement must still match the airflow.
  const modulo=x=>x-16*Math.floor((x+8)/16)
  for(const at of [16/.625,16/1.125,32,128,-32,-128]){
    rain.sync({...film,z:at-.001,y:-at+.001})
    const prev=tracks.clone()
    rain.sync({...film,z:at+.001,y:-at-.001})
    close(modulo(tracks.x-prev.x),.002*.625)
    close(modulo(tracks.z-prev.z),.002*1.125)
    close(modulo(tracks.y-prev.y),-.002*.625)
    close(modulo(tracks.w-prev.w),-.002*1.125)
  }
  rain.sync(null)
  close(tracks.length(),0)
})

// Reference the first real panel of each deck. At a 55° look angle a
// 17 px displacement from a corner would collect the opaque trim. Both
// filtered samples must stay inside, even one texel beyond their centres.
function checkCornerSamples(pane,source){
  assert.match(source,/float span=length\(basis\*stepPx\)\+clearance\*abs\(dot\(dw,stepPx\)\);\s*stepPx\*=min\(1\.,clearance\/max\(\.000001,span\)\)/)
  const {position,uv}=pane.geometry.attributes
  const v=i=>new T.Vector3().fromBufferAttribute(position,i)
  const angle=55*Math.PI/180,focal=580,distance=.32
  const dx=.99*(uv.getX(1)-uv.getX(0))/.098/v(0).distanceTo(v(1))*distance/focal/Math.cos(angle)
  const dy=1.51*(uv.getY(3)-uv.getY(0))/.151/v(0).distanceTo(v(3))*distance/focal
  const clearance=.396-Math.hypot(.26,.26)-1.5*(dx+dy)
  assert.ok(clearance>0)
  for(const sign of [-1,1]){
    const dw=sign*Math.tan(angle)/focal
    const rim=(x,y)=>Math.hypot(.26+dx*x/(1+dw*x),.26+dy*y/(1+dw*x))-.396
    const span=Math.hypot(12*dx,12*dy)+clearance*Math.abs(12*dw)
    const step=12*Math.min(1,clearance/span)
    assert.ok(rim(12,12)>0)
    for(const tap of [step,.72*step])assert.ok(rim(tap+1,tap+1)<0)
  }
}

for(const model of ['b748','a380'])test(model+' shares the live water state across both decks without moving the wet glass on redraw',t=>{
  const a=createFlight('final',{model,wet:true})
  for(let i=0;i<15;i++)step(a)
  assert.ok(water(a).z>0)
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const ctx={fillRect(){},fillText(){},createRadialGradient(){return {addColorStop(){}}}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  const finish=(name,options)=>new T.MeshStandardMaterial(options)
  const root=passengerCabin(new T.Group(),[new T.Texture(),new T.Texture(),null,finish],0,model)
  const upper=root.children.find(o=>o.userData.rows)
  const channels=[root,upper].map(deck=>{
    const pane=deck.children.find(o=>o.material?.isMeshBasicMaterial&&o.material.transparent&&o.material.map&&o.material.forceSinglePass&&!o.isInstancedMesh)
    const shader={...T.ShaderLib.basic,uniforms:{}}
    pane.material.onBeforeCompile(shader)
    assert.match(shader.fragmentShader,/if\(rim>=0\.\)discard;[\s\S]*diffuseColor=wetLaminate/)
    // The cabin-only shader receives the same aperture coordinates as the
    // trim. The exterior PBR shader still needs its normal tone mapping.
    assert.match(shader.fragmentShader,/vec2 paneDrops\([\s\S]*#if defined\(USE_MAP\) && !defined\(STANDARD\)[\s\S]*#undef TONE_MAPPING[\s\S]*#define wetLaminate.*p,rim\)/)
    assert.match(shader.fragmentShader,/vec2 p=\(vMapUv-[\s\S]*float rim=length\([\s\S]*diffuseColor=wetLaminate/)
    assert.match(shader.fragmentShader,/sRGBTransferEOTF\(texture2D\(paneOutside/)
    checkCornerSamples(pane,shader.fragmentShader)
    return shader.uniforms
  })
  assert.equal(channels[0].paneFlow,channels[1].paneFlow)
  assert.equal(channels[0].paneLoad,channels[1].paneLoad)
  assert.equal(channels[0].paneTracks,channels[1].paneTracks)
  const before={...water(a)}
  root.userData.sync(a,false)
  root.userData.sync(a,true)
  assert.deepEqual(water(a),before)
  assert.deepEqual(channels[0].paneLoad.value.toArray(),[before.left,before.right,before.feedL/32,before.feedR/32])
  assert.deepEqual(channels[0].paneFlow.value.toArray(),[before.z,before.y,before.vz,before.vy])
  delete a.system.cabin.windowWater
  root.userData.sync(a,false)
  assert.equal(channels[0].paneLoad.value.length(),0)
  assert.equal(channels[1].paneFlow.value.length(),0)
  assert.equal(channels[0].paneTracks.value.length(),0)
})

test('only a wet window close-up captures the main buffer, recycling on resize, dry-out and exit',()=>{
  const lens=windowRain(),{paneOutside,paneSize}=lens.uniforms
  const film=water(createFlight('takeoff',{wet:true}))
  let w=1000,h=560,target=null,copies=0,disposed=0
  const renderer={
    getRenderTarget:()=>target,
    getDrawingBufferSize:v=>v.set(w,h),
    copyFramebufferToTexture:image=>{
      assert.equal(image.isFramebufferTexture,true)
      assert.equal(image.minFilter,T.LinearFilter)
      assert.equal(image.generateMipmaps,false)
      assert.equal(image.image.width,w)
      assert.equal(image.image.height,h)
      copies++
    }
  }
  lens.sync(film)
  lens.capture(renderer)
  lens.refraction(true)
  target={}
  lens.capture(renderer)
  assert.equal(copies,0)
  target=null
  lens.capture(renderer)
  const original=paneOutside.value
  original.addEventListener('dispose',()=>disposed++)
  lens.capture(renderer)
  assert.equal(copies,2)
  assert.equal(original,paneOutside.value)
  target={}
  lens.capture(renderer)
  assert.equal(paneSize.value.x,0)
  target=null
  ;[w,h]=[390,844]
  lens.capture(renderer)
  assert.equal(copies,3)
  assert.equal(disposed,1)
  assert.deepEqual(paneSize.value.toArray(),[390,844])
  assert.notEqual(original,paneOutside.value)
  lens.sync(null)
  lens.capture(renderer)
  assert.equal(copies,3)
  assert.equal(paneOutside.value,null)
  lens.sync(film)
  w=3840
  h=2160
  lens.capture(renderer)
  assert.equal(copies,3)
  w=960
  h=540
  lens.capture(renderer)
  lens.refraction(false)
  lens.capture(renderer)
  assert.equal(copies,4)
  assert.equal(paneOutside.value,null)
  assert.equal(paneSize.value.length(),0)
})
