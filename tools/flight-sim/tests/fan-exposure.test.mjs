import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {advanceFan,fanN1} from '../src/sim/fan.js'

const {outputFiles}=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {makeTurbofan} from './src/render/turbofan.js'
    export {fanSweep} from './src/render/fan-exposure.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,makeTurbofan,fanSweep,dispose}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))
const tau=Math.PI*2
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`)
const materials=()=>new Proxy({},{get:(o,key)=>o[key]??=new T.MeshStandardMaterial()})
function shader(mesh){
  const {vertexShader,fragmentShader}=T.ShaderLib.standard
  const source={vertexShader,fragmentShader,uniforms:{}}
  mesh.material.onBeforeCompile(source)
  return source
}

test('the exposure tracks one 1/60 s shaft increment across wrap, cutoff, windmill and idle',()=>{
  const a={air:{airspeed:0,alpha:0,beta:0},spool:[0,0,0,1],
    system:{windmill:[0,0,12,0],fanIdle:[0,1,0,1],fanAngle:Array(4).fill(tau-.1)}}
  for(let i=0;i<4;i++){
    const start=a.system.fanAngle[i]
    advanceFan(a,i,1/60)
    near((a.system.fanAngle[i]-start+tau)%tau,fanSweep(fanN1(a,i)))
  }
})

for(const count of [18,24])test(count+' blades blend into a lit, swept intake without changing the idle triangle budget',()=>{
  const m=materials(),root=new T.Group(),make=makeTurbofan(m,count===24)
  const {blades,expose,blur,spiral}=make(root,0,0,0),other=make(root,4,0,0)
  const part=mat=>blades.children.find(o=>o.material===mat)
  const budget=()=>blades.children.reduce((sum,o)=>sum+(o.visible?o.geometry.index.count/3:0),0)
  const stationary=budget()
  assert.equal(blur.geometry,other.blur.geometry)
  assert.equal(spiral.geometry,other.spiral.geometry)
  assert.notEqual(blur.material,other.blur.material)
  assert.notEqual(spiral.material,other.spiral.material)
  assert.ok(blur.material.isMeshStandardMaterial&&spiral.material.isMeshStandardMaterial)
  const fan=shader(blur),paint=shader(spiral)
  assert.match(fan.fragmentShader,/roughnessFactor-=.*sampleWeights/)
  assert.match(paint.fragmentShader,/#include <common>[\s\S]*float markCoverage/)
  assert.equal(paint.uniforms.markIntervals.value,shader(other.spiral).uniforms.markIntervals.value)
  const {position,normal,uv}=blur.geometry.attributes
  let minZ=Infinity,maxZ=-Infinity
  for(let i=0;i<position.count;i++){
    const r=Math.hypot(position.getX(i),position.getY(i))
    assert.ok(r>=.3579&&r<=1.3811)
    assert.ok(normal.getZ(i)<-.1)
    near(Math.hypot(normal.getX(i),normal.getY(i),normal.getZ(i)),1)
    const width=uv.getY(i)*tau*r/count
    assert.ok(width>.00799&&width<.01401)
    minZ=Math.min(minZ,position.getZ(i))
    maxZ=Math.max(maxZ,position.getZ(i))
  }
  assert.ok(minZ<-.11&&maxZ>.05)
  other.expose(.4,100)
  expose(1.2,21)
  near(blades.rotation.z,1.2)
  near(fan.uniforms.bladePasses.value,count*fanSweep(21)/tau)
  near(paint.uniforms.shaftSweep.value,fanSweep(21))
  assert.ok(blur.visible&&blur.material.depthWrite&&blur.receiveShadow&&blur.castShadow)
  assert.ok(spiral.visible&&spiral.receiveShadow&&!spiral.material.depthWrite)
  assert.ok(part(m.spin).visible&&!part(m.white).visible&&!part(m.fan).visible&&!part(m.fanEdge).visible)
  assert.equal(budget(),stationary)
  expose(1.3,2)
  assert.ok(blur.visible&&blur.material.opacity>0&&blur.material.opacity<1)
  assert.ok(part(m.fan).visible&&part(m.fanEdge).visible&&!blur.material.depthWrite)
  expose(1.4,0)
  assert.ok(!blur.visible&&!spiral.visible&&part(m.white).visible)
  assert.equal(budget(),stationary)
  near(blades.rotation.z,1.4)
  assert.ok(other.blur.visible&&other.spiral.visible)
  near(shader(other.spiral).uniforms.shaftSweep.value,fanSweep(100))
  let releases=0
  paint.uniforms.markIntervals.value.addEventListener('dispose',()=>releases++)
  dispose(root)
  assert.equal(releases,1)
})

test('unwrapped spiral intervals preserve the projected paint area through the polar seam',()=>{
  const root=new T.Group(),m=materials()
  const {blades,spiral}=makeTurbofan(m)(root,0,0,0)
  const {index,attributes:{position:p}}=blades.children.find(o=>o.material===m.white).geometry
  const cross=(i,j)=>p.getX(i)*p.getY(j)-p.getY(i)*p.getX(j)
  let staticArea=0
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    staticArea+=.5*Math.abs(cross(a,b)+cross(b,c)+cross(c,a))
  }
  const {data,width}=shader(spiral).uniforms.markIntervals.value.image
  let sweptArea=0,wrap=false
  for(let i=0;i<width;i++){
    const theta=j=>2.59+8.42*(data[j]*256+data[j+1])/65535
    const from=theta(4*i),to=theta(4*i+2)
    assert.ok(to>=from&&to-from<tau)
    wrap||=from<tau&&to>tau
    sweptArea+=(i+.5)*(to-from)*(.25/width)**2
  }
  assert.ok(wrap)
  assert.ok(Math.abs(sweptArea/staticArea-1)<.01)
  dispose(root)
})
