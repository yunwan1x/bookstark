import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {rainPaths} from '../src/render/rain.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {parkedAircraft} from './src/render/ramp-jets.js'
    export {seatBlock} from './src/render/city.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'empty'}
})
const {T,parkedAircraft,seatBlock}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

test('both fleet print orientations, tail seams, tyre contact and freighter glazing',t=>{
  const scales=[]
  const c=new Proxy({scale:x=>scales.push(x)},{get:(obj,key)=>obj[key]??(()=>{})})
  const original=globalThis.document
  globalThis.document={createElement:()=>({getContext:()=>c})}
  t.after(()=>{if(original)globalThis.document=original;else delete globalThis.document})
  const group=new T.Group()
  parkedAircraft(group,[0,1,2].map(i=>[0,0,0,1,i,i]),{tails:new T.Texture(),operations:new T.Texture()})
  assert.deepEqual(scales,[1,1,-1,-1,1,1,-1,-1,1,1,-1,-1,1,1,-1,-1])
  assert.equal(group.children.length,8)
  for(const i of [0,3,6]){
    const body=group.children[i].geometry,tail=group.children[i+1].geometry
    body.computeBoundingBox();tail.computeBoundingBox()
    assert.equal(body.boundingBox.max.y,tail.boundingBox.max.y)
    assert.ok(Math.abs(body.boundingBox.min.y)<1e-6)
    assert.ok(tail.attributes.uv.array.every(v=>v>=0&&v<=1))
  }
  const {position,color}=group.children[6].geometry.attributes
  const pane=new T.Color(0x122031)
  let count=0
  for(let i=0;i<position.count;i++){
    if(Math.abs(color.getX(i)-pane.r)>1e-6)continue
    const x=position.getX(i),y=position.getY(i),z=position.getZ(i)
    assert.ok(x>=4.85&&x<8.31)
    const front=x<5.8,f=front?(x-2.8)/3:(x-5.8)/7.2
    const distance=Math.hypot(y-(front?6.6+.95*f:7.55+.25*f),z)
    assert.ok(Math.abs(distance-(front?.12+1.82*f:1.94+.28*f))<.04)
    count++
  }
  assert.equal(count,40)
})

test('sloping waterfront foundations cover all rotated corners without moving the roof',()=>{
  for(const angle of [0,.19,.38,.78]){
    const surface=(x,s)=>26+.34*(x-9200)-.16*(s-24400)
    const block=[9200,26+12*.37,-24400,45,12*1.26,52,0xffffff,angle]
    const top=block[1]+block[4]/2
    seatBlock(block,surface)
    assert.ok(Math.abs(block[1]+block[4]/2-top)<1e-8)
    for(const u of [-22.5,22.5])for(const v of [-26,26]){
      const corner=new T.Vector3(u,0,v).applyAxisAngle(new T.Vector3(0,1,0),angle)
      assert.ok(block[1]-block[4]/2<surface(block[0]+corner.x,-block[2]-corner.z))
    }
  }
})

test('rain highlights respond to the light without moving drops or changing their direction',()=>{
  const {beads,axes,update}=rainPaths()
  update(3,3600,0)
  const dim=beads.slice()
  assert.ok(update(3,3600,1))
  assert.equal(update(3,3600,1),false)
  for(let i=0;i<beads.length;i+=4){
    assert.deepEqual(beads.slice(i,i+3),dim.slice(i,i+3))
    assert.ok(dim[i+3]>0&&dim[i+3]<beads[i+3])
  }
  for(const q of [350,2200*58/(255-58),3600]){
    update(5,q)
    for(let i=0;i<beads.length;i+=4){
      if(Math.abs(beads[i])<3)continue
      if(q===350)assert.ok(axes[i/2]*beads[i]<0)
      else if(q===3600)assert.ok(axes[i/2]*beads[i]>0)
      else assert.ok(Math.abs(axes[i/2])<1e-6)
    }
  }
})
