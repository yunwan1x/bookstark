import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {regions} from '../src/sim/regions.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {boxes} from './src/render/primitives.js'
    export {tubing} from './src/render/structures.js'
    export {floodBar,floodWash,floodOptics} from './src/render/apron-flood.js'
    export {airfieldLights} from './src/render/airport.js'
    export {wetReflections} from './src/render/airfield.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,boxes,tubing,floodBar,floodWash,floodOptics,airfieldLights,wetReflections}=
  await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const near=(a,b,eps=.00015)=>assert.ok(Math.abs(a-b)<eps,a+' vs '+b)
const read=(attribute,i)=>new T.Vector3().fromBufferAttribute(attribute,i)

function install(r,dusk,h=28){
  const side=r.id==='hk'?-1:1,x=side*(h===28?230:810),z=-1017
  const root=new T.Group(),lenses=[]
  const parts={dusk,solids:[],beams:[],bulbs:[],lights:[[92,11,-231,12,.08,.11,0xffd792]]}
  floodBar(parts,lenses,x,h,z,side)
  tubing(root,new T.MeshLambertMaterial(),parts.beams)
  const cases=root.children[0]
  const faces=boxes(root,new T.MeshBasicMaterial(),parts.lights)
  floodWash(root,faces,lenses,r.length)
  const wash=root.getObjectByName('Apron floodlight footprints')
  return {root,parts,side,x,z,lenses,cases,faces,wash}
}

for(const r of Object.values(regions)){
  test(r.airport+' mounts four lenses on the sloping housings, aimed at near and far apron bays',()=>{
    for(const h of [24,28]){
      const {x,z,side,lenses,cases,faces,wash}=install(r,true,h)
      assert.equal(lenses.length,4)
      assert.equal(faces.count,5)
      assert.equal(wash.geometry.index.count,24)
      const m=new T.Matrix4(),c=new T.Matrix4()
      const {apronAxis}=faces.geometry.attributes
      near(read(apronAxis,0).length(),0)
      for(const [i,{index,origin,aim,power}] of lenses.entries()){
        faces.getMatrixAt(index,m)
        cases.getMatrixAt(i+1+Math.floor(i/2),c)
        const centre=new T.Vector3().setFromMatrixPosition(m)
        const normal=new T.Vector3(side,0,0).transformDirection(m)
        near(normal.y,-.36/Math.hypot(.77,.36))
        near(centre.addScaledVector(normal,.019).distanceTo(origin),0)
        // The optical centre is 37 mm outside the front of the .76 m case.
        const local=origin.clone().applyMatrix4(c.invert())
        near(Math.abs(local.x)*.76,.417)
        near(local.y,0)
        near(local.z,0)
        near(power,1.25)
        near(read(apronAxis,index).distanceTo(aim),0)
        near(aim.length(),1)
        assert.ok(aim.y<0&&aim.x*side>0)
        const hit=origin.clone().addScaledVector(aim,-origin.y/aim.y)
        near((hit.x-x)*side,i%2?15:26)
        near(hit.z-z,(i<2?-1:1)*(i%2?12:23))
        const {position}=wash.geometry.attributes
        for(let j=4*i;j<4*i+4;j++){
          assert.ok(position.getX(j)*side>203&&position.getX(j)*side<906)
          assert.ok(-position.getZ(j)>=58.5&&-position.getZ(j)<=r.length-58.5)
        }
      }
    }
  })
}

test('daylight retains the steel and the other terminal light instances without the flood draw',()=>{
  const day=install(regions.hk,false),night=install(regions.hk,true)
  assert.deepEqual(day.parts.solids,night.parts.solids)
  assert.deepEqual(day.cases.instanceMatrix.array,night.cases.instanceMatrix.array)
  assert.equal(day.wash,undefined)
  assert.equal(day.faces.geometry.attributes.apronAxis,undefined)
  assert.equal(day.parts.bulbs.length,0)
  assert.equal(day.faces.count,1)
  assert.deepEqual(day.faces.instanceMatrix.array,night.faces.instanceMatrix.array.slice(0,16))
  assert.deepEqual(day.faces.instanceColor.array,night.faces.instanceColor.array.slice(0,3))
})

test('flare, wash and streak share source geometry, power, beam cutoff and atmospheric path',()=>{
  const r=regions.tokyo
  const {root,parts,lenses,faces,wash}=install(r,true)
  airfieldLights(root,r,true,parts.bulbs)
  wetReflections(root,parts.bulbs,true,r.length)
  const points=root.children.filter(o=>o.isPoints)
  assert.equal(points.length,1)
  const glow=points[0],streak=root.children.at(-1)
  const g=glow.geometry.attributes,w=wash.geometry.attributes,s=streak.geometry.attributes
  assert.equal(g.floodAim.count,g.position.count)
  assert.equal(s.floodAim.count,s.position.count)
  for(const [i,{origin,aim,tint,power}] of lenses.entries()){
    near(read(g.position,i).distanceTo(origin),0)
    near(read(g.floodAim,i).distanceTo(aim),0)
    near(g.indicator.getX(i),0)
    near(g.power.getX(i),power)
    const colour=new T.Vector3().fromArray(new T.Color(tint).toArray())
    near(read(g.color,i).distanceTo(colour),0)
    colour.multiplyScalar(power)
    for(let j=4*i;j<4*i+4;j++){
      near(read(w.origin,j).distanceTo(origin),0)
      near(read(s.position,j).distanceTo(origin),0)
      near(read(w.aim,j).distanceTo(aim),0)
      near(read(s.floodAim,j).distanceTo(aim),0)
      near(read(w.color,j).distanceTo(colour),0)
      near(read(s.color,j).distanceTo(colour),0)
    }
  }
  // No flood metadata on taxi, runway or PAPI emitters in the shared draws.
  assert.ok(g.floodAim.array.subarray(12).every(value=>value===0))
  assert.ok(s.floodAim.array.subarray(48).every(value=>value===0))
  const shader={vertexShader:T.ShaderLib.basic.vertexShader}
  faces.material.onBeforeCompile(shader)
  assert.ok(shader.vertexShader.includes('apronBeam(apronAxis,ray)'))
  for(const item of [glow,wash,streak]){
    assert.ok(item.material.fog)
    assert.ok(item.material.vertexShader.includes(floodOptics))
    assert.ok(item.material.vertexShader.includes(',fogDensity)'))
  }
  assert.ok(wash.material.fragmentShader.includes('apronBeam(axis,ray)'))
  assert.equal(streak.material.uniforms.apronLength.value,r.length)
  assert.ok(streak.material.fragmentShader.includes('dFdx(grid)'))
  assert.notEqual(streak.material.uniforms.fogDensity,wash.material.uniforms.fogDensity)
  assert.notEqual(wash.material.uniforms.fogDensity,glow.material.uniforms.fogDensity)
})
