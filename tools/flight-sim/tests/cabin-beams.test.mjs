import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const source=await build({
  stdin:{contents:`
    export * as T from 'three'
    export * from './src/render/cabin-beams.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,cabinBeams,windowSources,seatedSources}=await import('data:text/javascript;base64,'+Buffer.from(source.outputFiles[0].contents).toString('base64'))
const near=(x,y)=>assert.ok(Math.abs(x-y)<1e-10,x+' vs '+y)

function cabin(){
  const scene=new T.Scene(),inside=new T.Group()
  const source=(x,y,z,scale=1)=>{
    const lamp=new T.DirectionalLight(0xffffff,scale)
    lamp.position.set(x,y,z)
    lamp.userData.fullOutput=scale
    scene.add(lamp)
    return lamp
  }
  // Do not assume that WebGL's light sort order is the same as the scene.
  const side=source(-1,0,0,.94),sun=source(0,1,0,2.85),other=source(.6,0,.8,1.04)
  sun.userData.offset=sun.position.clone()
  const beams=inside.userData.cabinBeams=cabinBeams(scene,inside)
  return {inside,beams,sun,side,other}
}

test('the airport lamps remain below the overcast and sunlight crosses it only once',()=>{
  const {beams,sun,side,inside}=cabin()
  const [left,over,right]=beams.local.value
  beams.update({through:0,ramp:1})
  assert.equal(over.w,0)
  assert.equal(left.w,1)
  assert.equal(right.w,1)
  sun.intensity=2.85*(.15+.85*.7)
  beams.update({through:.7,ramp:0})
  assert.equal(left.w,0)
  assert.equal(right.w,0)
  near(over.w*sun.intensity,2.85*.7)
  inside.rotation.set(.1,-1.2,.43,'YXZ')
  side.intensity=.94*.45
  beams.update({through:.7,ramp:.45})
  near(left.w*side.intensity,.94*.45)
  const d=new T.Vector3().copy(left).applyQuaternion(inside.quaternion)
  near(d.distanceTo(side.position),0)
  beams.update(null)
  assert.deepEqual(beams.local.value.map(ray=>ray.w),[0,0,0])
})

test('a figure crossing the sill blends exterior and aperture visibility per source and keeps the face pass',()=>{
  const {beams,inside}=cabin()
  beams.update({through:0,ramp:1})
  const m=new T.MeshStandardMaterial()
  m.onBeforeCompile=shader=>{shader.uniforms.face={value:1}}
  const sync=seatedSources(m,inside)
  const shader={...T.ShaderLib.standard,uniforms:{}}
  m.onBeforeCompile(shader)
  assert.equal(shader.uniforms.face.value,1)
  assert.equal(shader.uniforms.cabinAxes,beams.axes)
  assert.match(shader.fragmentShader,/directLight.color\*=cabinOpening/)
  const seat={inside:0,sample:ray=>+!!(ray.x<0)}
  const visible=shader.uniforms.riderBeam.value
  sync(seat,false)
  assert.deepEqual(visible.toArray(),[1,1,1])
  sync({...seat,inside:.5},false)
  assert.deepEqual(visible.toArray(),[1,.5,.5])
  sync({...seat,inside:1},true)
  assert.deepEqual(visible.toArray(),[1,0,0])
  // The two side lamps come from different directions. A window on
  // the left does not guarantee a ray towards the front right is clear.
  sync({x:-1.5,z:-26.617,scale:1},false)
  assert.ok(visible.x>0)
  assert.equal(visible.y,0)
  for(const name of ['standard','lambert']){
    const panel={...T.ShaderLib[name],uniforms:{}}
    windowSources(panel,beams)
    assert.equal(panel.uniforms.windowBeam,beams.local)
    assert.match(panel.fragmentShader,/windowLight\(point,ray.xyz\)/)
    assert.match(panel.fragmentShader,/directLight.color\*=cabinOpening/)
  }
})
