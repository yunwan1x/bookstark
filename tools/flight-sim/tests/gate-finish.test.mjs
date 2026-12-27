import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {regions} from '../src/sim/regions.js'
import {sideOf} from '../src/sim/taxiways.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {concourse} from './src/render/concourse.js'
    export {waitingHall} from './src/render/airport-walk.js'
    export {groundFleet} from './src/render/ground-fleet.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.glb':'empty','.bin':'empty','.webp':'empty'}
})
const {T,concourse,groundFleet,waitingHall}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
const materials=new Proxy({},{get:(o,k)=>o[k]??=new T.Texture()})
function canvasStub(t){
  t.mock.method(T.TextureLoader.prototype,'load',()=>new T.Texture())
  const previous=globalThis.document
  t.after(()=>{if(previous)globalThis.document=previous;else delete globalThis.document})
  const ctx=new Proxy({createRadialGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
}
for(const r of Object.values(regions))test(r.id+' concourse vaults',t=>{
  canvasStub(t)
  const root=new T.Group()
  concourse(root,r,sideOf(r),false,[],materials)
  const roof=root.children.find(o=>o.material?.map===materials.airside&&o.material.roughness===.53)
  const wall=root.children.find(o=>o.material?.roughness===.23)
  const {position,normal}=roof.geometry.attributes
  const n=i=>new T.Vector3().fromBufferAttribute(normal,i)
  const p=i=>new T.Vector3().fromBufferAttribute(position,i)
  for(let i=0;i<position.count;i+=4){
    const face=p(i+1).sub(p(i)).cross(p(i+2).sub(p(i))).normalize()
    assert.ok(face.dot(n(i))>.99&&face.dot(n(i+1))>.99)
  }
  const next=4*Math.ceil(230/22)
  for(let j=1;j<12;j++)assert.ok(n(j*next).distanceTo(n((j-1)*next+1))<1e-6)
  const {color,uv}=wall.geometry.attributes
  for(let i=0;i<4*12*2*8;i+=8){
    assert.ok(color.getY(i)<color.getY(i+4))
    assert.equal(uv.getY(i+2),uv.getY(i+5))
  }
  assert.ok(uv.getX(0)<uv.getX(1)&&uv.getX(192)>uv.getX(193))
})

test('equipment tyres contact the apron at arbitrary vehicle headings',()=>{
  const root=new T.Group(),parts=[],lit=[],shade=[]
  const fleet=groundFleet(root,materials,parts,lit,shade,false)
  for(const [i,type] of ['bus','cart','tanker','tug','truck'].entries())fleet.vehicle(i*20,0,i*.71,type)
  fleet.wheel(110,0,1.25,.44)
  fleet.finish()
  const wheels=root.children.find(o=>o.geometry.type==='CylinderGeometry')
  const m=new T.Matrix4(),p=new T.Vector3(),color=new T.Color()
  const position=wheels.geometry.attributes.position
  const heights=[]
  for(let i=0;i<wheels.count;i++){
    wheels.getColorAt(i,color)
    if(color.getHex()!==0x202326)continue
    wheels.getMatrixAt(i,m)
    let low=Infinity
    for(let j=0;j<position.count;j++)low=Math.min(low,p.fromBufferAttribute(position,j).applyMatrix4(m).y)
    heights.push(low)
  }
  assert.equal(heights.length,23)
  assert.equal(root.children.length,3)
  assert.ok(heights.every(h=>Math.abs(h)<1e-6))
})

test('hall floor reflections align with strips and the furniture clears the centre aisle',t=>{
  canvasStub(t)
  const maps=[new T.Texture(),new T.Texture(),new T.Texture()]
  const hall=waitingHall(new T.Group(),{region:regions.hk},maps)
  const floor=hall.children.find(o=>o.material.roughness===.36)
  const shader={...T.ShaderLib.standard}
  floor.material.onBeforeCompile(shader)
  assert.match(shader.fragmentShader,/roofHit=tilePoint.xz-slope\*6.425/)
  assert.match(shader.fragmentShader,/deskHit=tilePoint.xz-slope\*\.985/)
  const pads=[],lights=[],readers=[]
  const m=new T.Matrix4()
  for(const o of hall.children.filter(o=>o.isInstancedMesh)){
    for(let i=0;i<o.count;i++){
      o.getMatrixAt(i,m)
      const size=new T.Vector3().setFromMatrixScale(m),p=new T.Vector3().setFromMatrixPosition(m)
      if(Math.abs(size.x-.059)<1e-5)pads.push(p)
      if(Math.abs(size.z-26)<1e-5)lights.push(p)
      if(Math.abs(size.x-.119)<1e-5)readers.push(p)
    }
  }
  assert.deepEqual(lights.map(p=>p.x),[-16,-8,0,8,16])
  assert.ok(lights.every(p=>Math.abs(p.y-floor.geometry.attributes.position.getY(0)-6.425)<1e-5))
  assert.equal(readers.length,5)
  assert.equal(pads.length,6*19)
  assert.ok(pads.every(p=>Math.abs(p.x)>4.91&&Math.abs(p.x)<17.3))
})
