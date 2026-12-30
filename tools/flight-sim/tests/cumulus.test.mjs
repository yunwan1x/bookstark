import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {weatherNoise} from './src/render/weather-layer.js'
    export * from './src/render/cumulus.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,cumulusColumn,cumulusLight,cumulusVolume,weatherNoise}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

test('broken cumulus has gaps, a stable base and thicker growth under the late sky',()=>{
  const map=weatherNoise()
  let day=0,late=0,gaps=0,dense=0
  for(let x=-28000;x<=28000;x+=390)for(let z=-22000;z<32000;z+=455){
    const a=cumulusColumn(map.image,x,z,false),b=cumulusColumn(map.image,x,z,true)
    assert.ok(a.base>1440&&a.base<1740)
    assert.equal(a.base,b.base)
    assert.ok(a.crest>=a.base+169&&a.crest<=b.crest&&b.crest-b.base<=1941)
    day+=a.strength
    late+=b.strength
    if(!b.strength)gaps++
    if(a.strength>.9)dense++
  }
  assert.ok(gaps>50&&dense>50&&late>day)
  map.dispose()
})

test('light crosses the moving field along the solar bearing and clears above the tops',()=>{
  const sun=new T.Vector3(-29,9.29,-124),drift=new T.Vector2(700,-240)
  const p=new T.Vector3(4300,1770,-4550),map=weatherNoise()
  const sample=(offset,p,source=sun)=>cumulusLight(map.image,offset,p,source,true)
  const still=new T.Vector2()
  assert.deepEqual(sample(drift,p),sample(still,new T.Vector3(p.x-drift.x,p.y,p.z-drift.y)))
  const other=new T.Vector3(29,9.29,124)
  let difference=0,obscured=0
  for(let z=-16500;z<=16500;z+=370){
    p.setZ(z)
    const a=sample(still,p),b=sample(still,p,other)
    assert.equal(a.contact,b.contact)
    assert.ok(a.through>=0&&a.through<=1)
    if(a.contact>.8)obscured++
    difference+=Math.abs(a.through-b.through)
  }
  assert.ok(obscured>0&&difference>.1)
  assert.deepEqual(sample(still,p.setY(9000)),{contact:0,through:1})
  map.dispose()
})

test('a uniform column has the same optical depth for scaled sun vectors and soft margins',()=>{
  const field={width:4,data:new Uint8Array(4*4*4).fill(255)}
  const offset=new T.Vector2(),spot=new T.Vector3(0,2100,0)
  for(const dusk of [false,true]){
    const direction=dusk?new T.Vector3(-29,9.29,-124):new T.Vector3(74,112,-48)
    const light=p=>cumulusLight(field,offset,p,direction,dusk)
    const column=cumulusColumn(field,spot.x,spot.z,dusk)
    assert.deepEqual(column,{base:1455,crest:3395,strength:1})
    const lower=spot.clone().setY(column.base-62),upper=spot.clone().setY(column.crest+128)
    assert.equal(light(lower).contact,0)
    assert.deepEqual(light(upper),{contact:0,through:1})
    assert.equal(light(spot).contact,1)
    // The full-strength column starts to thin 215 m below its crest.
    const count=dusk?18:6,dy=(3850-spot.y)/count
    let path=0
    for(let i=0;i<count;i++){
      const altitude=spot.y+(i+.5)*dy
      path+=dy*(1-T.MathUtils.smoothstep(altitude,3180,3523))
    }
    const expected=Math.exp(-.00162*path*direction.length()/direction.y)
    const scaled=cumulusLight(field,offset,spot,direction.clone().multiplyScalar(.5),dusk)
    assert.ok(Math.abs(light(spot).through/expected-1)<1e-11)
    assert.deepEqual(light(spot),scaled)
  }
  field.data.fill(0)
  assert.deepEqual(cumulusLight(field,offset,spot,new T.Vector3(0,1,0),false),{contact:0,through:1})
})

test('interleaving cumulus samples keeps one paired colour and depth pass at each quality',()=>{
  for(const [quality,software,steps,limit] of [[.75,true,19,216],[1,true,32,320],[1,false,36,448],[1.5,false,52,672]]){
    const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,781/1687,.5,94000)
    scene.fog=new T.FogExp2(0xb7cadd,.00004)
    camera.position.set(0,3900,0)
    const layer=cumulusVolume(scene,quality,software,new T.Vector3(74,112,-48),false)
    let buffer=null,draws=0
    const device={
      getRenderTarget:()=>buffer,setRenderTarget(t){buffer=t},
      getDrawingBufferSize:v=>v.set(781,1687),
      render(pass){
        draws++
        assert.equal(pass.children[0].material.defines.STEPS,steps)
        assert.deepEqual([buffer.width,buffer.height],[Math.round(781*limit/1687),limit])
        const veil=scene.children[0].material
        assert.equal(veil.defines.CUMULUS_STRATA,quality<1?5:4)
        assert.equal(pass.children[0].material.defines.CUMULUS_STRATA,veil.defines.CUMULUS_STRATA)
        assert.equal(veil.uniforms.storm.value,buffer.textures[0])
        assert.equal(veil.uniforms.depthMap.value,buffer.textures[1])
      }
    }
    layer.prepare(camera,{x:0,z:0},0,camera.position)
    layer.draw(device,camera)
    layer.draw(device,camera)
    assert.equal(draws,1)
    assert.equal(buffer,null)
    layer.dispose()
  }
})

test('local convection reuses stationary views, carries cloud range and frees both render attachments',()=>{
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(57,16/9,.5,94000)
  scene.fog=new T.FogExp2(0xb7cadd,.00004)
  const sun=new T.Vector3(-29,9.29,-124),layer=cumulusVolume(scene,.75,true,sun,true)
  const flow={x:-2,z:9},plane=new T.Vector3(4100,2400,-7500)
  let target,calls=0,buffer,uniforms
  const device={
    getRenderTarget:()=>target,setRenderTarget(t){target=t},
    getDrawingBufferSize:v=>v.set(1024,576),
    render(pass){
      calls++
      buffer=target
      uniforms=pass.children[0].material.uniforms
    }
  }
  const draw=(h,time=0)=>{
    scene.fog.density=.00004
    scene.fog.color.setHex(0xb7cadd)
    camera.position.set(0,h,0)
    camera.far=94000
    camera.near=.5
    const light=layer.prepare(camera,flow,time,plane)
    camera.updateProjectionMatrix()
    layer.draw(device,camera)
    return light
  }
  const ground=draw(5)
  assert.equal(calls,0)
  assert.deepEqual(draw(9400),ground)
  assert.equal(calls,1)
  assert.equal(target,undefined)
  assert.equal(buffer.width,216)
  assert.equal(buffer.textures.length,2)
  assert.equal(buffer.textures[1].format,T.RGFormat)
  assert.equal(scene.children[0].material.uniforms.depthMap.value,buffer.textures[1])
  assert.equal(uniforms.turbulence.value.image.width,32)
  draw(9400)
  assert.equal(calls,1)
  draw(9400,11)
  assert.equal(calls,2)
  assert.deepEqual(uniforms.eye.value.toArray(),[22,9400,-99])
  draw(24500)
  assert.equal(calls,2)
  // Move the eye into the same dense, sun-obscured column as the wing.
  // The nearby fog should converge to the cool shaded side of the cloud.
  layer.weather.image.data.fill(255)
  camera.position.copy(plane)
  camera.far=94000
  const shaded=layer.prepare(camera,flow,0,plane)
  assert.equal(shaded.contact,1)
  assert.ok(shaded.through<.01)
  assert.equal(camera.far,460)
  assert.ok(scene.fog.color.b>Math.max(scene.fog.color.r,scene.fog.color.g))
  let returned=0
  for(const obj of [buffer,uniforms.turbulence.value,uniforms.weather.value,scene.children[0].material]){
    obj.addEventListener('dispose',()=>returned++)
  }
  layer.dispose()
  assert.equal(returned,4)
  assert.equal(scene.children.length,0)
})
