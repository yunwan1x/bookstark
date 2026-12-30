import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {surfaceFinish} from './src/render/finish.js'
    export {flapFinish} from './src/render/flap-finish.js'
    export {cloudReflection} from './src/render/windshield-finish.js'
    export {cumulusLight} from './src/render/cumulus.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.svg':'empty','.bin':'empty'}
})
const {T,surfaceFinish,flapFinish,cloudReflection,cumulusLight}=await import('data:text/javascript;base64,'+
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

async function prepare(mode){
  const night=mode==='rain',sunset=mode==='sunset',hangar=mode==='bay'
  const cloudLight={value:new T.Vector2(0,1)}
  const solarVector={value:sunset?new T.Vector3(-29,9.29,-124):new T.Vector3(74,112,-48)}
  const skyControl={cloudLight,solarVector,ceilingMap:{value:night?new T.Texture():null},
    shower:{value:new T.Vector3()},coast:{value:new T.Texture()}}
  const m={}
  for(const role of ['body','nacelle','glass','wing','fin'])m[role]=new T.MeshPhysicalMaterial({clearcoat:.48})
  for(const role of ['intake','leading','pylon','spoiler','frame'])m[role]=new T.MeshStandardMaterial()
  const parts={...m,flap:flapFinish(m)}
  const hold={value:.17},door={value:.23}
  await surfaceFinish(m,{dusk:night,sunset,hangar,skyControl,hold,door,sky:new T.Texture(),
    ridge:new T.Texture(),environment:new T.Texture(),model:sunset?'a380':'b748'})
  const shaders={}
  for(const [role,mat] of Object.entries(parts)){
    const shader={...T.ShaderLib[mat.isMeshPhysicalMaterial?'physical':'standard'],uniforms:{}}
    mat.onBeforeCompile(shader)
    assert.ok(!shader.fragmentShader.includes('undefined'))
    shaders[role]=shader
  }
  return {m,shaders,cloudLight,solarVector,hold,door}
}

for(const mode of ['day','sunset'])test(mode+' remote solar shadow, immersion and cloud exit share one live aircraft exposure',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const {m,shaders,cloudLight,solarVector,hold,door}=await prepare(mode)
  const {body,wing,glass}=shaders
  assert.equal(body.uniforms.holdOpen,hold)
  assert.equal(body.uniforms.boarding,door)
  assert.equal(body.uniforms.filmSun,solarVector)
  assert.equal(glass.uniforms.glassSun,solarVector)
  assert.equal(glass.uniforms.glassCloud,cloudLight)
  assert.ok(body.fragmentShader.includes(cloudReflection))
  assert.ok(glass.fragmentShader.includes(cloudReflection))
  for(const [role,{uniforms,fragmentShader:fs}] of Object.entries(shaders)){
    if(role==='glass')continue
    assert.equal(uniforms.filmCloud,cloudLight,role)
    assert.equal(fs.split('uniform vec2 filmCloud;').length,2,role)
    assert.match(fs,/#include <lights_fragment_begin>[\s\S]*reflectedLight.directSpecular\*=solarResponse;[\s\S]*clearcoatSpecularDirect\*=solarResponse;[\s\S]*#include <lights_fragment_maps>/)
    assert.doesNotMatch(fs,/reflectedLight\.(directDiffuse|indirectDiffuse|indirectSpecular)\*=/)
  }
  for(const {fragmentShader:fs} of [wing,shaders.leading]){
    assert.match(fs,/vec3 spark=[^;]*patchTone\*facing\*filmCloud.y;/)
    assert.match(fs,/float angleTint=[^;]*\*horizonView;/)
  }
  for(const {fragmentShader:fs} of [body,shaders.nacelle]){
    assert.match(fs,/horizonView\+solarAmber\*filmCloud.y/)
    assert.match(fs,/float warmBounce=[^;]*\*filmCloud.y;/)
  }
  assert.match(glass.fragmentShader,/cloudReflection\(ray,evening\),glassCloud.x/)
  assert.equal(glass.fragmentShader.includes('sunsetLight(ray,glassSun)*glassCloud.y*skyView'),mode==='sunset')
  assert.ok(shaders.flap.fragmentShader.includes('roughnessFactor*dull'))
  assert.ok(shaders.frame.fragmentShader.includes('frameUV-vec2(2.,0.)'))
  assert.ok(body.fragmentShader.includes('holdOpen'))

  // A uniform, optically thick bank begins at 1455 m. At 1380 m the
  // aircraft is outside it but sees the sun through it. All stations
  // are above the 1370 m upper end of view.js's local-sky crossfade.
  const field={width:4,data:new Uint8Array(64).fill(255)}
  const offset=new T.Vector2(),plane=new T.Vector3()
  const controls={bus:true,instruments:{dome:.48,flood:.32,dimPfd:.3,dimNd:.6,dimSys:.6}}
  const formula=body.fragmentShader.match(/float solarResponse=filmCloud.y\/\(([.\d]+)\+([.\d]+)\*filmCloud.y\);/)
  assert.ok(formula)
  for(const h of [1380,2100,3900]){
    const light=cumulusLight(field,offset,plane.setY(h),solarVector.value,mode==='sunset')
    cloudLight.value.set(light.contact,light.through)
    m.syncWindshield({system:controls})
    assert.equal(glass.uniforms.glassCloud.value.x,h===2100?1:0)
    if(h===1380)assert.ok(wing.uniforms.filmCloud.value.y<.06)
    if(h===3900)assert.equal(wing.uniforms.filmCloud.value.y,1)
    assert.deepEqual(glass.uniforms.glassCabin.value.toArray(),[.48,.32,.5])
    const beam=cloudLight.value.y
    const response=beam/(Number(formula[1])+Number(formula[2])*beam)
    assert.ok(Math.abs(response*(.15+.85*beam)-beam)<1e-12)
  }
  controls.bus=false
  m.syncWindshield({system:controls})
  assert.equal(glass.uniforms.glassCabin.value.length(),0)
})

test('hangar fixtures and rain-night apron lighting bypass fair-weather beam correction',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  for(const mode of ['bay','rain']){
    const {m,shaders}=await prepare(mode)
    for(const shader of Object.values(shaders))assert.ok(!shader.fragmentShader.includes('solarResponse'))
    assert.equal(shaders.glass.uniforms.glassCloud,undefined)
    assert.equal(shaders.glass.fragmentShader.includes('return ceiling(radiance,ray);'),mode==='rain')
    assert.equal(shaders.glass.fragmentShader.includes('vec3 roof=texture2D'),mode==='bay')
    assert.equal(typeof m.syncAirframeWet==='function',mode==='rain')
    assert.equal(shaders.body.fragmentShader.includes('vec3 wetRun('),mode==='rain')
  }
})
