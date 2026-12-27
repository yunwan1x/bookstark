import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {passengerPose} from '../src/sim/passengers.js'
import {regions} from '../src/sim/regions.js'
import {apronX,stands,sideOf} from '../src/sim/taxiways.js'
import {gateAlignment,worldPoint} from '../src/sim/walk.js'

const bundle=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {travellers} from './src/render/travellers.js'
    export {jetway,bridgeFitter} from './src/render/jetway.js'
  `,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.bin':'binary'}
})
const {T,jetway,bridgeFitter,travellers}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
function near(p,q){
  assert.ok(Math.hypot(p.x-q.x,p.z-q.z)<.00002,JSON.stringify([p,q]))
}

for(const region of Object.values(regions))for(const model of ['b748','a380']){
  test(region.airport+' '+model+' fixed gate and articulated L1 bridge on repeated docking',t=>{
    const old=globalThis.document
    const ctx={fillRect(){},fillText(){},createRadialGradient:()=>({addColorStop(){}})}
    globalThis.document={createElement:()=>({getContext:()=>ctx})}
    t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
    const bridge=jetway(new T.Group(),{region,model},{3:(_,options)=>new T.MeshStandardMaterial(options)})
    const fit=bridgeFitter(bridge)
    const carpet=bridge.getObjectByName('Bridge woven carpet').geometry.attributes.position
    const glass=bridge.getObjectByName('Laminated safety glass').geometry.attributes.position
    const hood=bridge.getObjectByName('L1 retractable canopy').geometry.attributes.position
    const steel=bridge.getObjectByName('Boarding bridge steel')
    const saved=[carpet,glass,hood].map(p=>p.clone())
    const matrices=steel.instanceMatrix.array.slice()
    for(const [stand,{s}] of stands.entries()){
      const side=sideOf(region),nominal={region,model,x:side*apronX,s,yaw:side*Math.PI/2,ground:{stand}}
      for(const k of [-1,1,0]){
        const a=Object.freeze({...nominal,x:nominal.x+4.4*k,s:s-3.4*k,yaw:nominal.yaw+.12*k})
        const dock=gateAlignment(a)
        fit(dock)
        for(const [x,z] of [[-12,-140],[12.5,-42.9],[-12,-54]]){
          const local=dock.fixed(x,z)
          near(worldPoint(a,local.x,local.z),worldPoint(nominal,x,z))
        }
        near(dock.bridge(-12,-30.2),{x:-12,z:-30.2})
        near(dock.bridge(-12,-54),dock.fixed(-12,-54))
        for(const [i,p] of [carpet,glass,hood].entries()){
          for(let j=0;j<p.count;j++){
            near({x:p.getX(j),z:p.getZ(j)},dock.bridge(saved[i].getX(j),saved[i].getZ(j)))
            assert.equal(p.getY(j),saved[i].getY(j))
          }
        }
        for(let j=0;j<steel.count;j++){
          const at=j*16+12
          near({x:steel.instanceMatrix.array[at],z:steel.instanceMatrix.array[at+2]},dock.bridge(matrices[at],matrices[at+2]))
        }
        if(!k)assert.deepEqual(steel.instanceMatrix.array,matrices)
      }
    }
  })
}

test('the same passenger crosses the fixed reader, telescope and cabin without changing seat position',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const root=new T.Group(),tick=await travellers(root,new T.Texture())
  const index=3,model=tick.sources[index].model
  const a={region:regions.hk,x:-321,s:769,yaw:-Math.PI/2+.119,ground:{stand:5}}
  const dock=gateAlignment(a)
  for(const time of [0,4,13,21,29,36,60]){
    tick({zone:'bridge',boardTime:time,x:0,z:-54},dock)
    const p=passengerPose(index,time)
    near(model.getWorldPosition(new T.Vector3()),dock.bridge(p.x,p.z))
  }
  tick({airborne:true,boardTime:74,x:0,z:0})
  near(model.getWorldPosition(new T.Vector3()),passengerPose(index,74))
})
