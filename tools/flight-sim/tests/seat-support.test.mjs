import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'

// Measure deformed vertices on the production rig, in metres.
const result=await build({
  stdin:{contents:`export * as T from 'three'
    export {captain} from './src/render/captain.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,captain}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))
import {riders,upperPassengers} from '../src/sim/cabin-riders.js'

test('business seats support both palms and keep both shoes planted through braking and turns',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  let maxGap=0,maxSlide=0
  const vertex=new T.Vector3()
  for(const seat of [...riders.filter(s=>s.party),...upperPassengers.b748]){
    const actor=await captain(seat.id),m=actor.model
    m.scale.setScalar(seat.scale)
    const p=m.geometry.attributes.position
    const poses=[
      {lean:0,tilt:0,dip:0,alert:0},
      {lean:.19,tilt:.077,dip:.042,alert:1},
      {lean:-.045,tilt:-.077,dip:-.012,alert:0}
    ]
    const feet=new Map()
    for(const [frame,ride] of poses.entries()){
      actor.pose({...seat,sit:1,phase:0,blend:0,time:frame*4.2,ride})
      m.updateMatrixWorld(true)
      for(const sign of [-1,1]){
        const palm=new T.Vector3(0,Infinity,0)
        let sole=Infinity
        for(let i=0;i<p.count;i++){
          const y=p.getY(i),x=sign*p.getX(i)
          if(x<0)continue
          if(y<.08){
            m.getVertexPosition(i,vertex).multiplyScalar(seat.scale)
            if(!frame)feet.set(i,vertex.clone())
            maxSlide=Math.max(maxSlide,vertex.distanceTo(feet.get(i)))
            sole=Math.min(sole,vertex.y)
          }
          if(x<.229||y>.905||y<.75)continue
          m.getVertexPosition(i,vertex).multiplyScalar(seat.scale)
          if(vertex.y<palm.y)palm.copy(vertex)
        }
        const block=seat.upper?Math.sign(seat.x)*1.154:seat.x< -1?-2.245:0
        const inner=(seat.x-block)*sign>0
        const x=inner?Math.abs(seat.x-block)-.072:.298
        assert.ok(Math.abs(palm.x*sign-x)<(inner?.069:.0455))
        assert.ok(palm.z>.02&&palm.z<(inner?.289:.322))
        assert.ok(Math.abs(sole)<.001)
        maxGap=Math.max(maxGap,Math.abs(palm.y-(inner?.8:.7725)))
      }
    }
  }
  t.diagnostic('Max palm error '+(maxGap*1000).toFixed(2)+' mm, shoe movement '+(maxSlide*1000).toFixed(2)+' mm')
  assert.ok(maxGap<.003)
  assert.ok(maxSlide<.0001)
})
