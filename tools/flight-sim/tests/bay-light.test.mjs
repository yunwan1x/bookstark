import {test} from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {ocean} from './src/render/ocean.js'
    export {bayFlow,seaWaves} from './src/render/bay-light.js'
    export {runwayOptics} from './src/render/runway-lights.js'
    export {airfieldLights} from './src/render/airport.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.bin':'empty','.webp':'empty'}
})
const {T,ocean,bayFlow,seaWaves,runwayOptics,airfieldLights,dispose}=
  await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const near=(a,b,tol=.00001)=>assert.ok(Math.abs(a-b)<tol,a+' vs '+b)
const tokyo=regions.tokyo
const plane={x:0,s:-1260,time:40,wind:6,crosswind:-2}

function waterScene(t,region=tokyo,weather='night',route=false){
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>({
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),putImageData(){}
  })})}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const scene=new T.Scene(),sun=new T.Vector3(74,112,-48)
  scene.fog=new T.FogExp2(0x263446,.000185)
  const sea=ocean(scene,region,weather,route,sun),surface=scene.children[0]
  t.after(()=>{sea.dispose();dispose(scene)})
  return {sea,scene,surface,sun}
}

test('34L reflections use every seaward approach aperture, its blank reverse and all three lamps per quay group',t=>{
  const {sea,scene,surface}=waterScene(t,tokyo,'night',true)
  // As in view.open(), the field and harbour arrive after the water.
  airfieldLights(scene,tokyo,true,[])
  const source=scene.children.find(o=>o.isPoints),direct=source.geometry.attributes
  const lamps=[],colors=[]
  for(let i=-2;i<=8;i++)if(Math.abs(i)>=2&&i!==5)for(const dx of [-9,0,9]){
    lamps.push(i*112+dx,3.6,138)
    colors.push(...new T.Color(i%3?0xffbd75:0xd3e7ff).toArray())
  }
  // A further city lamp on a building must not be projected on this pier.
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.Float32BufferAttribute([...lamps,380,32,138],3))
  geom.setAttribute('color',new T.Float32BufferAttribute([...colors,1,0,0],3))
  scene.add(new T.Points(geom,new T.PointsMaterial({opacity:.79})))
  sea.update(plane)
  const water=scene.getObjectByName('34L bay reflections')
  assert.ok(surface.renderOrder<source.renderOrder&&surface.renderOrder<water.renderOrder)
  assert.equal(water.material.depthWrite,false)
  assert.ok(water.material.forceSinglePass)
  assert.ok(source.material.vertexShader.includes(runwayOptics))
  assert.ok(water.material.vertexShader.includes(runwayOptics))
  assert.ok(water.material.vertexShader.includes('runwayLight(color,bounce,'))
  assert.ok(water.material.vertexShader.includes('runwayLight(color,eyeRay,'))
  assert.ok(surface.material.fragmentShader.includes(seaWaves))
  assert.ok(water.material.fragmentShader.includes(seaWaves))
  const reflected=water.geometry.attributes
  let n=0,crossbar=0
  for(let i=0;i<direct.position.count;i++){
    const z=direct.position.getZ(i)
    if(z<=138||direct.runwayFace.getW(i)!==4)continue
    if(z===300)crossbar++
    for(let j=0;j<4;j++,n++){
      for(const k of ['getX','getY','getZ']){
        near(reflected.position[k](n),direct.position[k](i))
        near(reflected.color[k](n),direct.color[k](i)*direct.power.getX(i))
        assert.equal(reflected.runwayFace[k](n),0)
      }
      assert.equal(reflected.runwayFace.getW(n),4)
    }
  }
  assert.equal(crossbar,21)
  assert.equal(n,146*4)
  for(let i=0;i<lamps.length;i+=3,n+=4){
    near(reflected.position.getX(n),lamps[i])
    near(reflected.position.getY(n),lamps[i+1])
    near(reflected.position.getZ(n),lamps[i+2])
    for(let j=0;j<3;j++)near(reflected.color.array[3*n+j],colors[i+j]*.79)
    assert.equal(reflected.runwayFace.getW(n),0)
  }
  assert.equal(n,reflected.position.count)
  assert.equal(water.geometry.index.count,167*6)
})

test('mirror intersection follows off-axis and reversed eyes in the translated airport frame',t=>{
  const {sea,scene,surface}=waterScene(t)
  airfieldLights(scene,tokyo,true,[])
  sea.update(plane)
  const receiver=scene.getObjectByName('34L bay reflections')
  const camera=new T.PerspectiveCamera()
  const matrix=new T.Matrix4().makeRotationY(.63).setPosition(147,2.4,-178)
  const light=new T.Vector3().fromBufferAttribute(receiver.geometry.attributes.position,0)
  const h=light.y-surface.position.y
  near(h,5.91)
  for(const z of [1450,-160])for(const x of [-88,73]){
    const eye=new T.Vector3(x,39,z)
    camera.position.copy(eye).applyMatrix4(matrix)
    camera.lookAt(light.clone().applyMatrix4(matrix))
    camera.updateMatrixWorld()
    const mv=new T.Matrix4().multiplyMatrices(camera.matrixWorldInverse,matrix)
    const ray=light.clone().applyMatrix4(mv).negate().applyMatrix3(new T.Matrix3().setFromMatrix4(mv).transpose())
    near(ray.distanceTo(eye.clone().sub(light)),0)
    assert.equal(ray.z>0,z>0)
    const bounce=ray.clone().setY(-2*h-ray.y)
    const peak=light.clone().addScaledVector(bounce,-h/bounce.y)
    near(peak.y,surface.position.y)
    near(peak.distanceTo(light)+peak.distanceTo(eye),bounce.length())
    const reflected=bounce.normalize().reflect(new T.Vector3(0,1,0))
    near(reflected.distanceTo(eye.sub(peak).normalize()),0)
  }
})

test('wind drives wave slope and advection on the simulation clock across camera-only frames',()=>{
  const value=new T.Vector3(),advance=bayFlow(value)
  advance({time:0,wind:0,crosswind:0})
  near(value.z**2,.003)
  advance({time:10,wind:33,crosswind:24,windLayer:{head:4,cross:-3,delta:18}})
  near(value.z**2,.003+.00512*5)
  const before=value.clone()
  advance({time:10,x:450,s:1200})
  assert.deepEqual(value,before)
  advance({time:12})
  near(value.x,1.2*before.x)
  near(value.y,1.2*before.y)
  advance({time:10})
  near(value.distanceTo(before),0)
  advance({time:10,wind:-5,crosswind:0})
  near(value.distanceTo(before),0)
  advance({time:11})
  near(value.x,before.x)
  assert.ok(value.y<before.y)
})

test('the first remote view has surface wind, and boarding time continues without a phase jump',t=>{
  const {sea,scene,surface}=waterScene(t)
  airfieldLights(scene,tokyo,true,[])
  const distant={...plane,x:37122,s:84560,windLayer:{head:4,cross:-3,delta:12}}
  const anchor={x:125,s:-1190}
  sea.update(distant,anchor,47)
  const u=surface.material.uniforms,flow=u.seaFlow.value
  assert.equal(u.time.value,47)
  assert.ok(scene.getObjectByName('34L bay reflections').visible)
  near(flow.z**2,.003+.00512*5)
  near(flow.x,-3*.24*47)
  near(flow.y,4*.24*47)
  const before=flow.clone()
  sea.update(distant,distant,47)
  assert.deepEqual(flow,before)
  sea.update(distant,anchor,49)
  near(flow.x,-3*.24*49)
  assert.equal(distant.time,40)
})

test('camera cuts preserve the single lamp batch, fog, wave texture and ownership on teardown',t=>{
  const {sea,scene,surface}=waterScene(t)
  airfieldLights(scene,tokyo,true,[])
  sea.update(plane)
  const glints=scene.getObjectByName('34L bay reflections')
  const u=surface.material.uniforms
  for(const key of ['waves','time','density','seaFlow'])assert.equal(glints.material.uniforms[key],u[key])
  const frozen=u.seaFlow.value.clone()
  scene.fog.density=.002
  sea.update({x:500000,s:200,time:plane.time})
  assert.equal(glints.visible,false)
  near(glints.material.uniforms.density.value,.002)
  assert.deepEqual(u.seaFlow.value,frozen)
  sea.update(plane)
  assert.ok(glints.visible)
  assert.equal(scene.children.filter(o=>o.name===glints.name).length,1)
  assert.equal(glints.position.length(),0)
  const released=[]
  for(const item of [glints.geometry,glints.material,u.waves.value])item.addEventListener('dispose',()=>released.push(item))
  sea.dispose()
  sea.dispose()
  sea.update(plane)
  assert.equal(scene.getObjectByName(glints.name),undefined)
  assert.equal(released.length,3)
  assert.equal(new Set(released).size,3)
})

for(const [region,weather] of [[regions.hk,'night'],[tokyo,'day'],[tokyo,'sunset']])
  test(region.id+' '+weather+' keeps its existing sea pass without the night inlet batch',t=>{
    const {sea,scene,surface,sun}=waterScene(t,region,weather)
    airfieldLights(scene,region,weather==='night',[])
    const count=scene.children.length
    sea.update(plane)
    assert.equal(scene.children.length,count)
    assert.equal(surface.material.uniforms.solarVector.value,sun)
  })
