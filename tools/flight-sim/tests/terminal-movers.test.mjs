import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'

const bundle=await build({
  stdin:{resolveDir:resolve('.'),contents:`
    export * as T from 'three'
    export {movers} from './src/render/terminal-movers.js'`},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,movers}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
const close=(x,y)=>assert.ok(Math.abs(x-y)<1e-5,x+' vs '+y)
function scene(level){
  const root=new T.Group(),parts=[],signs=[]
  const add=(...p)=>parts.push(p)
  const tick=movers({root,hk:level===2,box:add,round:add,tube:add,post:add,sign:(...args)=>signs.push(args)},level)
  return {root,tick,parts,signs,steps:root.getObjectByName('Terminal moving treads'),
    marks:root.getObjectByName('Handrail safety marks')}
}
function centre(batch,i){
  const m=new T.Matrix4()
  batch.getMatrixAt(i,m)
  assert.ok(m.elements.every(Number.isFinite))
  const size=new T.Vector3().setFromMatrixScale(m)
  const {x,y,z}=new T.Vector3().setFromMatrixPosition(m)
  return {x,y,d:-z,size}
}
const l2=scene(2),l1=scene(1)
test('only departing storeys own flights, with two dynamic batches each',()=>{
  const basement=scene(0)
  basement.tick(3,{})
  assert.equal(basement.root.children.length,0)
  for(const [hall,count] of [[l2,258],[l1,66]]){
    assert.equal(hall.root.children.length,4)
    assert.equal(hall.steps.count,count)
    assert.equal(hall.root.children.filter(m=>m.isInstancedMesh).length,2)
    assert.equal(hall.steps.material.map.generateMipmaps,true)
    assert.ok(hall.parts.flat(2).every(v=>Number.isFinite(v)||typeof v==='string'))
  }
})
test('step centres follow precisely the four L2 and two L1 ramps without leaving the openings',()=>{
  for(const [hall,start,rise,starts] of [[l2,126,5.6,[[26,19],[28,19],[-42,64],[-40,64]]],[l1,0,4.8,[[-42,64],[-40,64]]]]){
    for(const t of [0,.217,1.562,25.914,503.777]){
      hall.tick(t,{})
      for(const [j,[u,d]] of starts.entries()){
        let total=0
        for(let i=0;i<33;i++){
          const p=centre(hall.steps,start+j*33+i)
          close(p.x,u)
          close(p.y+p.size.y/2,.019-rise*(p.d-d)/12)
          assert.ok(p.d-p.size.z/2>=d-.0001&&p.d+p.size.z/2<=d+12.0001)
          close(p.size.x,1.396)
          total+=p.size.z
        }
        assert.ok(total>11.93&&total<12)
      }
    }
  }
})
test('both belts run outward at .85 metres per second under guard panels',()=>{
  l2.tick(.1)
  const before=[centre(l2.steps,9),centre(l2.steps,72)]
  l2.tick(.4)
  for(const [i,index] of [9,72].entries()){
    const p=centre(l2.steps,index)
    close(p.d,12)
    close(p.y+p.size.y/2,.019)
    close(p.x-before[i].x,(i?1:-1)*.85*.3)
    assert.ok(Math.abs(p.x)>5&&Math.abs(p.x)<36)
  }
})
test('paired stairs and handrail markers move in opposite directions at .58 horizontal m/s',()=>{
  for(const [hall,first,mark] of [[l2,126,24],[l1,0,0]]){
    for(const [j,dir] of [1,-1].entries()){
      const index=first+j*33+12,m=mark+j*12+6
      hall.tick(.1)
      const step=centre(hall.steps,index),stripe=centre(hall.marks,m)
      hall.tick(.4)
      close(centre(hall.steps,index).d-step.d,.58*.3*dir)
      close(centre(hall.marks,m).d-stripe.d,.58*.3*dir)
    }
  }
})
test('guard glazing stays outside the tread and direction boards point to the next level',()=>{
  for(const [hall,labels] of [[l2,['L1','L2']],[l1,['B1','L1']]]){
    const p=hall.root.getObjectByName('Conveyor balustrades').geometry.attributes.position
    for(let i=0;i<p.count;i++){
      const x=p.getX(i),d=-p.getZ(i)
      if(d<16)close(Math.abs(d-12),.849)
      else close(Math.min(...[26,28,-42,-40].map(u=>Math.abs(u-x))),.849)
    }
    for(const text of labels)assert.ok(hall.signs.some(q=>q[5]===text))
    assert.equal(hall.signs.filter(q=>q[5]==='↑').length,hall.signs.filter(q=>q[5]==='−').length)
  }
})

test('first review • upper deck guards enclose both wells without blocking the shared L1 exit',()=>{
  for(const [hall,ends] of [[l2,[76,31]],[l1,[]]]){
    const rails=hall.parts.filter(q=>q[1]===1.126)
    assert.deepEqual(rails.filter(q=>q[3]===4.07).map(q=>q[2]),ends)
    const sides=rails.filter(q=>q[5]===12)
    assert.equal(sides.length,hall===l2?4:2)
    for(const [x] of sides)assert.ok(Math.min(Math.abs(x-27),Math.abs(x+41))>2)
  }
})

test('conveyor tread grooves, worn crowns and paint use distinct linear material maps',()=>{
  const material=l2.steps.material
  assert.equal(material.map.colorSpace,T.SRGBColorSpace)
  assert.equal(material.normalMap.colorSpace,T.NoColorSpace)
  assert.equal(material.aoMap,material.roughnessMap)
  assert.equal(material.roughnessMap,material.metalnessMap)
  const normal=material.normalMap.image.data,orm=material.aoMap.image.data
  const i=(64*512+178)*4
  assert.ok(normal[i-4]<128&&normal[i+4]>128)
  assert.ok(orm[i+1]<orm[i-144*4+1])
  assert.ok(orm[i+2]>orm[2])
  const skirt=l2.root.getObjectByName('Conveyor skirts and soffits')
  assert.equal(skirt.material.map.wrapS,T.RepeatWrapping)
  const uv=skirt.geometry.attributes.uv
  assert.ok(Array.from(uv.array).some(v=>v===31))
  assert.ok(l2.parts.some(q=>q.includes('brushed')))
})
