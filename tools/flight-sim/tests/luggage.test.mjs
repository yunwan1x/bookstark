import test from 'node:test'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {build} from 'esbuild'
import {passengerPose} from '../src/sim/passengers.js'
import {bridgeY} from '../src/sim/boarding.js'
import {doorZ} from '../src/sim/walk.js'

// Exercise the same rig, case, grip and wheel transforms used in the
// terminal. The image loader is the only substituted part.
const result=await build({
  stdin:{contents:`export * as T from 'three'
    export {travellers} from './src/render/travellers.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,platform:'node',format:'esm',loader:{'.bin':'binary','.webp':'empty'}
})
const {T,travellers}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

test('rolling cases clear legs, L1 and the footwell while the wheels follow the bridge',async t=>{
  t.mock.method(T.TextureLoader.prototype,'loadAsync',async()=>new T.Texture())
  const root=new T.Group(),tick=await travellers(root,new T.Texture())
  const actors=root.children.filter(o=>o.children.some(c=>c.isSkinnedMesh)&&o.children.length>2)
  const v=new T.Vector3(),toCase=new T.Matrix4(),palm=new T.Vector3()
  const cases=[]
  for(const [index,base] of actors.entries()){
    const bag=base.getObjectByName('carry-on')
    if(!bag)continue
    const model=base.children.find(c=>c.isSkinnedMesh),p=model.geometry.attributes.position
    const wheels=bag.children.filter(c=>c.geometry?.type==='CylinderGeometry')
    const legs=[],grip=[]
    for(let i=0;i<p.count;i++){
      if(p.getY(i)<=.716&&i%4===0)legs.push(i)
      if(p.getX(i)<-.229&&Math.abs(p.getY(i)-.867)<.038)grip.push(i)
    }
    assert.equal(wheels.length,4)
    assert.ok(legs.length>500&&grip.length>0)
    cases.push({index,model,bag,wheels,legs,grip,bar:bag.getObjectByName('carry-on-grip')})
  }
  assert.equal(cases.length,4)
  let checked=0,door=0,stow=0,parked=0,maxWheel=0,maxGrip=0
  function check(time,turnsOnly){
    tick({boardTime:time,zone:'cabin',x:0,z:0})
    root.updateMatrixWorld(true)
    for(const {index,model,bag,wheels,legs,grip,bar} of cases){
      const p=passengerPose(index,time)
      if(turnsOnly&&(p.step===0||p.step===1))continue
      const frame='traveller '+index+' at '+time+' s'
      checked++
      toCase.copy(bag.matrixWorld).invert().multiply(model.matrixWorld)
      for(const i of legs){
        model.getVertexPosition(i,v).applyMatrix4(toCase)
        // Conservative rectangular envelope includes the rounded corners.
        if(Math.abs(v.x)<.1775&&Math.abs(v.z)<.113&&v.y>.0645&&v.y<.5575)
          assert.fail('leg in case '+frame+' '+v.toArray())
      }
      if(!p.step){
        palm.set(0,0,0)
        for(const i of grip)palm.add(model.getVertexPosition(i,v))
        palm.divideScalar(grip.length).applyMatrix4(model.matrixWorld)
        maxGrip=Math.max(maxGrip,palm.distanceTo(bar.getWorldPosition(v)))
      }else if(p.step===1)parked++
      else stow++
      for(const wheel of wheels){
        wheel.getWorldPosition(v)
        maxWheel=Math.max(maxWheel,Math.abs(v.y-.039-bridgeY(v.z)))
      }
      for(const s of [-1,1])for(const end of [-1,1]){
        v.set(s*.178,.55,end*.113).applyMatrix4(bag.matrixWorld)
        if(v.x>=-4.1&&v.x<=-3.06){
          door++
          assert.ok(Math.abs(v.z-doorZ)<.415,frame+' at L1')
        }
        const cabin=v.z>-26.42&&v.z< -15.88||v.z>-6.98&&v.z< -3.17
        if(cabin&&v.z<p.row-1.023)assert.ok(v.x> -1.515&&v.x<-.736,frame+' in aisle')
        if(p.step&&(v.x< -1.515||v.x>-.736))
          assert.ok(v.z>p.row-1.023&&v.z<p.row-.771,frame+' between footrest and console')
      }
    }
  }
  // Retain the original 884 observations and sample the brief turns at 40 Hz.
  for(let i=0;i<=220;i++)check(i/4,false)
  for(let i=1600;i<=2100;i++)if(i%10)check(i/40,true)
  t.diagnostic(JSON.stringify({checked,door,stow,parked,maxWheel,maxGrip}))
  assert.ok(door>0&&stow>120&&parked>0)
  assert.ok(maxWheel<.005,'wheel clearance '+maxWheel)
  assert.ok(maxGrip<.023,'crossbar outside palm '+maxGrip)
})
