import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {readFile} from 'node:fs/promises'
import {street,roadPolish} from '../src/render/terminal-curb.js'
const bundle=await build({
  stdin:{contents:`export * as T from 'three'
    export * from './src/render/station-lens.js'
    export {concourseFloor,reclaimRoof} from './src/render/terminal-shell.js'
    export {terminalLibrary} from './src/render/terminal-kit.js'
    export {finishLibrary} from './src/render/interior-materials.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'binary'}
})
const lighting=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const {T,terminalLibrary,finishLibrary,concourseFloor,stationLens,useStationLens}=lighting
async function library(t,wet=false){
  const old=globalThis.document
  t.after(()=>{globalThis.document=old})
  const ctx={scale(){},createRadialGradient(){return {addColorStop(){}}},drawImage(){},fillRect(){},fillText(){},save(){},restore(){},translate(){},
    getImageData(x,y,w,h){return {data:new Uint8Array(w*h*4).fill(128)}}}
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.mock.method(T.TextureLoader.prototype,'load',(_,done)=>{
    const image=new T.Texture()
    done(image)
    return image
  })
  t.mock.method(T.ImageLoader.prototype,'loadAsync',async()=>({width:1254,height:1254}))
  const lib=terminalLibrary({wet,model:'b748',region:{id:'hk'},ground:{stand:0},terminalMinutes:653,fmc:{flightNo:'CX700'}},
    finishLibrary({width:1254,height:1254}))
  await lib.ready
  return lib
}
test('R01 · distant airport buildings use a window atlas distinct from foliage',async t=>{
  const lib=await library(t),a=lib.make(new T.Group()),b=lib.make(new T.Group())
  const bytes=await readFile('assets/landside-facades.webp')
  assert.equal(bytes.subarray(8,12).toString(),'WEBP')
  assert.equal(bytes.readUInt16LE(26)&16383,1536)
  assert.equal(bytes.readUInt16LE(28)&16383,768)
  assert.notEqual(a.facades,a.trees)
  assert.equal(a.facades,b.facades)
  assert.equal(a.facades.anisotropy,8)
  assert.equal(a.facades.colorSpace,T.SRGBColorSpace)
  assert.ok(a.facades.flipY)
})

function road(wet=false,level=1){
  const root=new T.Group()
  street({T,root,night:wet,box(){},post(){},tube(){}},level)
  const obj=root.getObjectByName('Asphalt')
  const pass={on:{value:1},image:{value:new T.Texture()},size:{value:new T.Vector2(1024,576)}}
  const map=new T.Texture()
  map.wrapT=map.wrapS=T.RepeatWrapping
  roadPolish(obj,pass,wet,map)
  const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
  obj.material.onBeforeCompile(s)
  return {obj,s,map,pass,root}
}
test('R02 · kerbside surface samples a second scale of the runway aggregate at true road metres',()=>{
  for(const l of [1,2]){
    const {obj,s,map}=road(false,l)
    assert.equal(s.uniforms.asphaltMap.value,map)
    assert.equal(obj.material.map.repeat.x*2,obj.geometry.parameters.width)
    assert.equal(obj.material.map.repeat.y*2,obj.geometry.parameters.height)
    assert.equal(s.fragmentShader.match(/texture2D\(asphaltMap/g).length,2)
  }
})
import {wheelPath} from '../src/render/terminal-curb.js'
test('R03 · wear follows each deck’s vehicle track and the actual gully positions',()=>{
  for(const [level,near] of [[1,105.085],[2,104.79]]){
    for(const d of [near,109.06])for(let x=-53;x<=53;x++){
      assert.ok(wheelPath(x,d,level)<.01)
      for(const sign of [-1,1])assert.ok(wheelPath(x,d+.76*sign,level)>.06)
    }
    const a=road(false,level).obj.geometry.attributes.color
    const ix=109*(level===1?76:78)
    assert.ok(a.getX(ix+4)<a.getX(ix+8))
  }
})
test('R04 · water settles in irregular depressions, with sharper and darker wet islands',()=>{
  const wet=road(true),dry=road()
  for(const {obj,s,pass} of [wet,dry]){
    assert.ok(!obj.layers.isEnabled(4))
    assert.equal(s.uniforms.lanes,pass.image)
    assert.equal(s.uniforms.screenSize,pass.size)
    assert.match(s.fragmentShader,/textureSize\(lanes/)
    assert.match(s.fragmentShader,/clamp\(vec2\(st.x,1.-st.y\)/)
  }
  assert.match(wet.s.fragmentShader,/mix\(\.88,\.56,rain\)/)
  assert.doesNotMatch(dry.s.fragmentShader,/mix\(\.88,\.56,rain\)/)
  assert.notEqual(wet.obj.material.customProgramCacheKey(),dry.obj.material.customProgramCacheKey())
})

function sampleMaterial(lib,name,d,y=1,h=.1){
  const root=new T.Group(),k=lib.make(root,()=>{})
  k.box(.5,y,d,.08,h,.54,0xe3be56,name)
  k.finish()
  const mat=root.children[0].material
  const s={uniforms:{},vertexShader:'#include <uv_vertex>',fragmentShader:'#include <opaque_fragment>'}
  mat.onBeforeCompile(s)
  return {mat,s}
}
test('R05 · on-road paint receives aggregate abrasion, floor wayfinding stays intact',async t=>{
  const lib=await library(t)
  const lane=sampleMaterial(lib,'matte',105,.026,.01)
  const hall=sampleMaterial(lib,'matte',86,.026,.01)
  assert.equal(lane.s.uniforms.pigment.value,lib.tile)
  assert.ok(!hall.s.uniforms.pigment)
  assert.ok(lane.mat.roughness>hall.mat.roughness)
  assert.match(lane.s.fragmentShader,/texture2D\(pigment,roomPoint.xz/)
})
test('R06 · canopy can shade the tarmac and outer columns restrict the skylight',()=>{
  const lower=road().obj,upper=road(false,2).obj
  assert.ok(lower.receiveShadow&&upper.receiveShadow)
  assert.ok(!lower.castShadow&&!upper.castShadow)
  assert.ok(lower.material.envMapIntensity<upper.material.envMapIntensity)
  const c=lower.geometry.attributes.color
  assert.ok(c.getX(3*109+54)<c.getX(3*109+59))
  assert.ok(c.getX(12*109+60)>c.getX(68*109+60))
})
test('R07 · kerb slabs use metre-aligned filtered bevels on both levels',async t=>{
  const lib=await library(t)
  for(const m of ['stone','terrazzo']){
    const s=sampleMaterial(lib,m,99).s
    assert.match(s.fragmentShader,/roomPoint.z< -96.*roomPoint.z> -103.1/)
    assert.match(s.fragmentShader,/fwidth\(cell\)/)
    assert.match(s.fragmentShader,/roomPoint.xz\/1.5/)
  }
  assert.doesNotMatch(sampleMaterial(lib,'alloy',99).s.fragmentShader,/filterW/)
})
test('R08 · concourse glass picks up canopy luminaires only on upward reflected rays',async t=>{
  const lib=await library(t)
  const {s,mat}=sampleMaterial(lib,'glass',95)
  assert.ok(mat.transparent&&!mat.depthWrite)
  assert.match(s.fragmentShader,/normalize\(reflect/)
  assert.match(s.fragmentShader,/8.231,5\./)
  assert.match(s.fragmentShader,/rail\*canopy\*sunward/)
  assert.doesNotMatch(sampleMaterial(lib,'brushed',96).s.fragmentShader,/rail\*canopy/)
})

async function floors(t){
  const lib=await library(t)
  return [0,1,2].map(i=>{
    const root=new T.Group()
    concourseFloor(root,i,lib.tile,false).finish()
    const mat=root.children[0].material
    const s={uniforms:{},vertexShader:'#include <begin_vertex>',fragmentShader:'#include <opaque_fragment>'}
    mat.onBeforeCompile(s)
    return {mat,s}
  })
}
test('R09 · B1 concrete separates the three light rows from the dark parking bays',async t=>{
  const [carpark,pickup,departures]=await floors(t)
  for(const n of [10.93,28.8,40.8,8.075])assert.ok(carpark.s.fragmentShader.includes(n.toString()))
  for(const {s} of [pickup,departures])assert.doesNotMatch(s.fragmentShader,/poolB/)
  assert.match(carpark.s.fragmentShader,/smoothstep\(48.,52.,loc.y\)/)
})
test('R10 · tile joints scatter the mirror and high-incidence rays blur more than grazing rays',async t=>{
  const set=await floors(t)
  for(const {s} of set){
    assert.match(s.fragmentShader,/1\.38-\.51\*scuff\+\(\.49\+grain.g\)\*angle/)
    assert.match(s.fragmentShader,/1\.-\.75\*joint/)
    assert.ok(s.uniforms.rock.value.isTexture)
    assert.notEqual(s.uniforms.refl,s.uniforms.rock)
  }
  assert.ok(set[0].mat.roughness>set[2].mat.roughness)
})

function cameraRig({quality=1,fail=false,wet=false,level=1,width=1080,height=608}={}){
  const begin=new T.WebGLRenderTarget(),calls=[]
  let bound=begin
  const gpu={
    submissions:[],getContext(){return {flush:()=>this.submissions.push(calls.length)}},
    getDrawingBufferSize(v){return v.set(width,height)},extensions:{has:()=>true},
    getRenderTarget:()=>bound,setRenderTarget(t){bound=t},
    capabilities:{maxSamples:4},render(scene,camera){
      calls.push({output:bound,scene,camera,mat:scene.material})
      if(fail)throw Error('context lost')
    }
  }
  const lens=stationLens(gpu,quality),eye=new T.PerspectiveCamera(58,width/height,.058,19000)
  const draw=()=>lens.draw(new T.Scene(),eye,{level,z:-186},wet)
  return {begin,calls,gpu,lens,draw,eye}
}
test('R11 · one HDR exposure, restored frame target, fallback on fast quality or unsupported device',()=>{
  assert.ok(useStationLens(1,'terminal')&&useStationLens(1.5,'terminal'))
  for(const zone of ['gate','cabin','apron',undefined])assert.ok(!useStationLens(1,zone))
  assert.ok(!useStationLens(.75,'terminal'))
  assert.equal(stationLens({extensions:{has:()=>false}},1),undefined)
  const {draw,calls,begin,lens}=cameraRig()
  draw()
  assert.equal(calls[0].output.texture.type,T.HalfFloatType)
  assert.equal(calls.at(-1).output,begin)
  assert.equal(calls.at(-1).mat.uniforms.frame.value,calls[0].output.texture)
  assert.equal(calls.at(-1).mat.toneMapped,true)
  lens.dispose()
  const lost=cameraRig({fail:true})
  assert.throws(lost.draw,/context lost/)
  assert.equal(lost.gpu.getRenderTarget(),lost.begin)
  lost.lens.dispose()
})
test('R12 · depth attenuation follows true view distance at wide and narrow aspect ratios',()=>{
  for(const width of [360,1672]){
    const {eye,calls,draw,lens}=cameraRig({width})
    draw()
    const u=calls.at(-1).mat.uniforms
    assert.equal(calls[0].output.depthTexture,u.depthMap.value)
    for(const z of [.059,.95,8,68,125]){
      const point=new T.Vector3(.061*z,.013*z,-z).project(eye)
      const depth=(point.z+1)/2
      const restored=1/T.MathUtils.lerp(u.reciprocal.value.x,u.reciprocal.value.y,depth)
      assert.ok(Math.abs(restored-z)<1e-8)
      assert.ok(Math.abs(point.x*restored*u.ray.value.x-.061*z)<1e-8)
    }
    lens.dispose()
  }
})
test('R13 · both quality tiers trace creases against the real resolved depth, no second scene render',()=>{
  for(const [quality,count] of [[1,10],[1.5,16]]){
    const {calls,draw,lens,gpu}=cameraRig({quality,width:1081,height:609})
    draw()
    const [main,ao]=calls
    assert.equal(calls.filter(f=>f.scene.isScene).length,1)
    assert.equal(ao.output.width,541)
    assert.equal(ao.output.height,305)
    assert.deepEqual(gpu.submissions,[1])
    assert.equal(ao.output.texture.format,T.RGFormat)
    assert.equal(ao.output.texture.type,T.HalfFloatType)
    assert.equal(ao.mat.defines.STEPS,count)
    assert.equal(ao.mat.uniforms.depthMap.value,main.output.depthTexture)
    assert.equal(ao.output.texture,calls.at(-1).mat.uniforms.occlusionMap.value)
    assert.ok(!ao.mat.toneMapped)
    assert.match(ao.mat.fragmentShader,/abs\(a.z\)<abs\(b.z\)/)
    lens.dispose()
  }
})
test('R14 · upsampling rejects unrelated fore- and background depths on silhouettes',()=>{
  const {draw,calls,lens}=cameraRig()
  draw()
  const shader=calls.at(-1).mat.fragmentShader
  assert.match(shader,/texelFetch\(occlusionMap/)
  assert.match(shader,/size-1/)
  assert.match(shader,/\.019\+\.009\*z/)
  const weight=(z,a)=>1/(1+((z-a)/(.019+.009*z))**2)
  for(const z of [1,2,7,14]){
    assert.ok(weight(z,z+.003)>.98)
    assert.ok(weight(z,z+3)<.003)
  }
  lens.dispose()
})
test('R15 · small-area luminaire glare has its own mip chain and keeps sign lettering out of the blur',async t=>{
  const lib=await library(t,true)
  assert.ok(sampleMaterial(lib,'lit',105).mat.color.r>2)
  const {calls,lens,draw}=cameraRig({wet:true,width:1366,height:767})
  draw()
  const spots=calls[2],sink=calls.at(-1)
  assert.equal(spots.output.width,342)
  assert.equal(spots.output.height,192)
  assert.ok(spots.output.texture.generateMipmaps)
  assert.equal(spots.output.texture,sink.mat.uniforms.brightSpots.value)
  assert.match(spots.mat.fragmentShader,/smoothstep\(\.90,1\.84,peak\)/)
  assert.equal(sink.mat.uniforms.night.value,1)
  assert.ok(!spots.output.depthBuffer)
  lens.dispose()
})

function rafters(){
  const b=[]
  lighting.reclaimRoof({box:(...v)=>b.push(v)},5.2)
  return b
}
test('R16 · main girders line up with the 44 and 60 m columns, secondary ribs stop clear of both wells',()=>{
  const beams=rafters()
  assert.deepEqual(beams.filter(v=>v[4]===.582).map(v=>v[2]),[44,60])
  const ribs=beams.filter(v=>v[3]===.188)
  assert.equal(ribs.length,95)
  for(const [x,y,z,w,h,l] of beams){
    assert.ok(y-h/2>4.5&&y+h/2<=5.201)
    assert.ok(z-l/2>43&&z+l/2<61)
    assert.ok(Math.abs(x)+w/2<=54)
  }
})
test('R17 · lamps are segmented and recessed within the gaps, with 0.12 m clearance from the nearest girder',()=>{
  const lights=rafters().filter(v=>v[7]==='lit'&&v[5]>1)
  assert.equal(lights.length,48*9)
  assert.equal(new Set(lights.map(v=>v[0])).size,48)
  for(const [x,y,d,w,h,l] of lights){
    assert.ok(Math.abs(x-1.13*Math.round(x/1.13))>w*.5+.35)
    assert.ok(y-h/2>5.2-.258)
    assert.ok(Math.abs(d-52)+l/2<7.5375-.12)
  }
})
test('R18 · stone surrounds follow both rounded reclaim islands and retain the painted 3.706 m boundary',async t=>{
  const levels=await floors(t)
  const source=levels[1].s.fragmentShader
  assert.match(source,/abs\(loc.x\)-17\.,loc.y-52\./)
  assert.match(source,/delta.x-10\.5/)
  assert.match(source,/smoothstep\(3\.88-fw/)
  for(const level of [0,2])assert.doesNotMatch(levels[level].s.fragmentShader,/graphite/)
  for(const x of [-27.5,-6.5,6.5,27.5]){
    for(let i=0;i<=16;i++){
      const a=Math.PI*(i/16-.5)
      const u=x+Math.sign(x-Math.sign(x)*17)*3.706*Math.cos(a)
      const d=52+3.706*Math.sin(a)
      const distance=Math.hypot(Math.max(Math.abs(Math.abs(u)-17)-10.5,0),d-52)
      assert.ok(3.88-distance>.17&&distance>3.7)
    }
  }
})
import {reclaimPylon} from '../src/render/terminal-arrivals.js'
test('R19 · four readable, elevated number panels sit against each rounded housing clear of the display',()=>{
  for(const side of [-1,1]){
    const signs=[],body=[]
    reclaimPylon({round:(...a)=>body.push(a),box(){},sign:(...a)=>signs.push(a)},side*6.5,52,'01')
    assert.equal(body.length,5)
    assert.equal(new Set(signs.map(a=>a[7])).size,4)
    for(const [x,y,d,w,h,label,,face,bg,ink] of signs){
      assert.equal(label,'01')
      assert.ok(ink>0xeeeeee&&bg<0x303030)
      assert.ok(y-h/2>2.44&&y+h/2<3.34)
      assert.ok(Math.abs(x)+w/2<17-7.42-3.433/2)
      assert.ok(Math.abs(Math.hypot(x-side*6.5,d-52)-body[1][3]/2)<.005)
    }
  }
})
test('R20 · integer depth taps unproject to a single plane even on half-pixel and odd-size grids',()=>{
  for(const width of [1080,1081]){
    const {calls,draw,lens}=cameraRig({width})
    draw()
    const ao=calls[1].mat.fragmentShader
    assert.match(ao,/texelFetch\(depthMap,at,0\)/)
    assert.match(ao,/pointAt\(\(vec2\(at\)\+\.5\)\*pixel,z\)/)
    const {ray:{value:ray}}=calls[1].mat.uniforms
    const normal=new T.Vector3(.18,1,.087).normalize()
    function sample(x,y){
      const dir=new T.Vector3(((x+.5)*2/width-1)*ray.x,((y+.5)*2/608-1)*ray.y,-1)
      return dir.multiplyScalar(-1.63/dir.dot(normal))
    }
    for(let y=12;y<=214;y+=2){
      const x=340
      const p=sample(x,y)
      const n=sample(x+1,y).sub(p).cross(sample(x,y+1).sub(p)).normalize()
      assert.ok(n.dot(normal)>.999999)
      for(const offset of [-15,-4,7,23]){
        const d=sample(x+offset,y+offset).sub(p)
        assert.ok(Math.abs(n.dot(d))<1e-10)
      }
    }
    const released=[]
    for(const {output} of calls.slice(0,-1))output.addEventListener('dispose',()=>released.push(output))
    lens.dispose()
    assert.equal(released.length,3)
  }
})
test('R17 · 46 wall washers are centred between the ceiling ribs',async t=>{
  const spots=rafters().filter(v=>v[7]==='lit'&&v[5]<1)
  assert.equal(spots.length,46)
  const {s}=sampleMaterial(await library(t),'girder',44)
  assert.match(s.fragmentShader,/spot\*wall/)
  for(const [x,y,z] of spots){
    assert.ok(Math.abs((x-.565)/4.52-Math.round((x-.565)/4.52))<1e-7)
    assert.ok(Math.abs(Math.abs(z-52)-7.365)<1e-7)
  }
})
