import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {rainHaze,showerRange} from '../src/sim/rain.js'
const {outputFiles}=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {landingCones} from './src/render/light-cones.js'
    export {dispose} from './src/render/primitives.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,landingCones,dispose}=await import('data:text/javascript;base64,'+
  Buffer.from(outputFiles[0].contents).toString('base64'))

const wet={density:rainHaze(.000185,{wet:true},0),contact:0,rain:1}
const cloud={density:.025,contact:1,rain:0}
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`)
const position=obj=>obj.getWorldPosition(new T.Vector3())
function install(wide,quality=1){
  const frame=new T.Group(),rack=new T.Group(),parent=new T.Group()
  const camera=new T.PerspectiveCamera(52,16/9,2,94000)
  frame.add(rack)
  frame.position.y=5.5
  camera.position.set(80,22,80)
  const lamps=[]
  for(const side of [-1,1])for(const x of [4.644,5.069]){
    const edge=wide?-10.97+.692*(x-4.63):-7.16+.69*(x-4)
    const lamp=new T.Sprite()
    lamp.position.set(x*side,wide?-1.09:-1.113,edge-.183)
    lamp.updateMatrix()
    lamp.matrixAutoUpdate=false
    lamps.push(lamp)
    rack.add(lamp)
  }
  const update=landingCones(parent,lamps,quality)
  return {frame,lamps,parent,camera,beams:parent.children,draw:air=>update(frame,camera,air)}
}

for(const wide of [false,true])test((wide?'A380':'747')+' paired emitters retain actual lens offsets and body attitude in the cockpit',()=>{
  const {frame,camera,beams,lamps,draw}=install(wide)
  frame.position.set(268349,1130,-2676554)
  frame.rotation.set(.102,-1.52,-.31,'YXZ')
  camera.position.copy(frame.localToWorld(new T.Vector3(0,wide?1.68:4.08,-32)))
  frame.visible=false
  camera.near=45
  draw(cloud)
  assert.equal(beams.length,2)
  for(const [i,beam] of beams.entries()){
    assert.ok(beam.visible&&!beam.frustumCulled)
    const u=beam.material.uniforms
    assert.ok(u.flightDeck.value&&u.nearEye.value<1)
    const toWorld=({value:p})=>beam.localToWorld(new T.Vector3(p.x,p.y,-p.z))
    near(toWorld(u.leftLens).distanceTo(position(lamps[i*2])),0)
    near(toWorld(u.rightLens).distanceTo(position(lamps[i*2+1])),0)
    near(toWorld(u.eye).distanceTo(camera.position),0)
    const axis=new T.Vector3(0,0,-1).applyQuaternion(beam.quaternion)
    const target=new T.Vector3(0,-.098,-1).normalize().applyQuaternion(frame.quaternion)
    near(axis.distanceTo(target),0)
  }
  frame.visible=true
  camera.near=9
  draw(cloud)
  assert.ok(beams.every(b=>b.frustumCulled&&!b.material.uniforms.flightDeck.value))
  assert.equal(beams[0].material.uniforms.nearEye.value,9)
})

for(const wide of [false,true])test((wide?'A380':'747')+' first side frame follows the current aircraft, even with a frozen light rack',()=>{
  const {frame,camera,beams,lamps,draw}=install(wide)
  const rack=lamps[0].parent
  rack.position.set(.024,.1,-.16)
  rack.updateMatrix()
  rack.matrixAutoUpdate=false
  frame.position.z=-460.3544819
  frame.updateMatrixWorld(true)
  camera.position.set(127,2.3,-384)
  frame.position.set(1.34,5.31,-562.413652)
  frame.rotation.set(.035,-.095,.024,'YXZ')
  const xform=new T.Matrix4().compose(frame.position,frame.quaternion,frame.scale)
  for(let pass=0;pass<2;pass++){
    draw(wet)
    for(const [i,beam] of beams.entries()){
      const lampsNow=lamps.slice(i*2,i*2+2).map(l=>l.position.clone().applyMatrix4(rack.matrix).applyMatrix4(xform))
      const center=lampsNow[0].clone().lerp(lampsNow[1],.5)
      assert.ok(beam.visible)
      near(beam.position.distanceTo(center),0)
      assert.equal(rack.matrixAutoUpdate,false)
    }
    frame.updateMatrixWorld(true)
  }
})

test('a shower matches the 5% visibility range, clears in dry air and follows each circuit without leaving a stale beam',()=>{
  const {draw,lamps,beams,camera}=install(false)
  const [port,starboard]=beams
  assert.ok(beams.every(b=>!b.visible))
  draw(wet)
  assert.ok(beams.every(b=>b.visible))
  const u=port.material.uniforms,air=u.medium.value
  near(Math.exp(-air.x*showerRange),.05)
  near(air.y,air.x)
  const shower=air.z
  lamps[0].visible=false
  draw(wet)
  assert.ok(port.visible&&u.leftLens.value.w===0&&u.rightLens.value.w===1)
  lamps[1].visible=false
  draw(wet)
  assert.ok(!port.visible&&starboard.visible)
  for(const lamp of lamps)lamp.visible=false
  draw(cloud)
  assert.ok(beams.every(b=>!b.visible))
  for(const lamp of lamps)lamp.visible=true
  draw({rain:0,contact:0,density:.00092})
  assert.ok(beams.every(b=>!b.visible))
  draw(cloud)
  assert.ok(port.visible&&air.z>shower&&u.leftLens.value.w===1)
  camera.position.set(0,8,800)
  draw(cloud)
  assert.ok(beams.every(b=>!b.visible))
  camera.position.set(0,-1,12)
  draw(wet)
  assert.ok(beams.every(b=>!b.visible))
})

test('finite shafts are closed depth-tested frusta and share one disposable buffer per aircraft',()=>{
  for(const low of [false,true]){
    const {beams,parent}=install(false,low?.75:1)
    const geometry=beams[0].geometry
    let shapes=0,materials=0
    geometry.addEventListener('dispose',()=>shapes++)
    for(const beam of beams){
      assert.equal(beam.renderOrder,102)
      assert.equal(beam.layers.mask,1)
      assert.equal(beam.geometry,geometry)
      const m=beam.material
      assert.equal(m.side,T.BackSide)
      assert.ok(m.depthTest&&!m.depthWrite&&m.transparent)
      assert.equal(m.blending,T.AdditiveBlending)
      m.addEventListener('dispose',()=>materials++)
    }
    const {position,interval}=geometry.attributes
    const point=i=>new T.Vector3().fromBufferAttribute(position,geometry.index.getX(i))
    assert.equal(position.count/8,low?5:8)
    let last=0
    for(let i=0;i<geometry.index.count;i+=36){
      const v=geometry.index.getX(i),lo=interval.getX(v),hi=interval.getY(v)
      near(lo,last)
      assert.ok(hi>lo)
      last=hi
      const centre=new T.Vector3(0,0,-.5*(lo+hi))
      for(let k=i;k<i+36;k+=3){
        const a=point(k),ab=point(k+1).sub(a),ac=point(k+2).sub(a)
        assert.ok(ab.cross(ac).dot(a.sub(centre))>0)
      }
    }
    near(last,203)
    dispose(parent)
    assert.equal(shapes,1)
    assert.equal(materials,2)
  }
})
