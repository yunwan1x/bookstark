import {recordSpray,sprayTicks,sprayHz} from '../src/sim/wet-trail.js'
import {beaconPulse} from '../src/sim/beacon.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {axlesFor,trucksFor,wheelRadius} from '../src/sim/runway.js'
import {a380} from '../src/sim/models.js'

const result=await build({
  stdin:{contents:`
    export * as T from 'three'
    export {tyreSmoke,wheelSpray} from './src/render/spray.js'
    export {makeGear} from './src/render/undercarriage.js'`,resolveDir:resolve('.')},
  alias:{three:resolve('../../static/vendor/three/0.185.1/three.module.min.js')},
  bundle:true,write:false,format:'esm',platform:'node'
})
const {T,makeGear,tyreSmoke,wheelSpray}=await import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].contents).toString('base64'))

for(const model of ['a380','b748'])test(model+' shares rolling buffers and keeps hoses fixed to the truck',()=>{
  const m=new Proxy({},{get:(o,key)=>o[key]??=new T.MeshStandardMaterial()})
  const gear=makeGear(m,model==='a380')
  const a={model,gear:1,pitch:0,bank:0,h:0,system:{},ground:{angle:Array(5).fill(.28),steer:.07,bodySteer:.08}}
  const buffers=new Set()
  for(const [i,[x,z]] of trucksFor(a).entries()){
    const root=new T.Group(),pose=gear(root,x,z,!x)
    pose(a,i,0)
    const leg=root.children[0],truck=leg.children[0]
    const axles=truck.children.filter(o=>o.isGroup)
    assert.equal(axles.length,axlesFor(a,x).length)
    if(x){
      const hose=truck.children.find(o=>o.material===m.carbon)
      assert.ok(hose.geometry.attributes.position.count>350)
      root.updateMatrixWorld(true)
      const old=hose.matrixWorld.clone()
      a.ground.angle[i]=1.9
      pose(a,i,0)
      root.updateMatrixWorld(true)
      assert.deepEqual(hose.matrixWorld,old)
    }else{
      const badge=leg.children.find(o=>o.material?.color?.getHex()===0xb01b25)
      badge.geometry.computeBoundingBox()
      const b=badge.geometry.boundingBox
      assert.ok(b.min.x<-.57&&b.max.x>.57)
    }
    for(const axle of axles){
      const tyre=axle.children.find(o=>o.material===m.rubber).geometry
      const rim=axle.children.find(o=>o.material===m.white).geometry
      tyre.computeBoundingBox()
      rim.computeBoundingBox()
      assert.ok(Math.abs(tyre.boundingBox.max.y-wheelRadius(!x,a))<1e-5)
      assert.ok(rim.boundingBox.max.y<tyre.boundingBox.max.y*.5)
      assert.ok(rim.boundingBox.max.x>tyre.boundingBox.max.x)
      buffers.add(tyre)
    }
  }
  assert.equal(buffers.size,2)
  const {width,height,data}=m.rubber.map.image
  const level=y=>data[(Math.floor(y*height)*width+45)*4]
  assert.ok(level(.5)>level(.5375))
})

test('dry smoke stays over the runway, follows wind and releases its draw call',()=>{
  const scene=new T.Scene(),draw=tyreSmoke(scene),cloud=scene.children[0]
  const contact={time:1,x:-2,s:400,vx:0,vs:70,duration:.25,strength:1}
  const a={time:1.4,wind:0,crosswind:0,ground:{contacts:[null,contact,null,null,null]}}
  draw(a)
  const pos=cloud.geometry.attributes.position
  const x=pos.getX(0),z=pos.getZ(0)
  assert.ok(cloud.visible&&cloud.geometry.drawRange.count>0)
  Object.assign(a,{x:100,s:800,crosswind:5,wind:10})
  draw(a)
  assert.ok(Math.abs(pos.getX(0)-x-2)<.001&&Math.abs(pos.getZ(0)-z-4)<.001)
  a.time=3.1
  draw(a)
  assert.equal(cloud.visible,false)
  assert.equal(cloud.geometry.attributes.position,pos)
})

test('wet spray follows truck history through a turn, bounce, recontact and stop',()=>{
  const scene=new T.Scene(),draw=wheelSpray(scene,{model:'a380'})
  const a={time:10,x:0,s:600,yaw:0,pitch:.04,h:0,gear:1,crosswind:4,wind:0,
    grounded:true,system:{},ground:{loads:[0,.2,.1,.2]}}
  recordSpray(a,70)
  draw(a)
  const mist=scene.children[0],u=mist.material.uniforms
  const first=u.head.value*4
  assert.equal(u.loads.value[first],0)
  assert.ok(u.loads.value[first+1]>.19)
  a.grounded=false
  a.time+=1/sprayHz
  recordSpray(a,70)
  draw(a)
  assert.ok(mist.visible)
  assert.equal(u.loads.value[u.head.value*4+1],0)
  a.grounded=true
  a.time+=1/sprayHz
  a.yaw=.4
  recordSpray(a,70)
  draw(a)
  assert.equal(u.poses.value[first+2],0)
  assert.ok(u.poses.value[u.head.value*4+2]>.39)
  assert.equal(u.wind.value.x,4)
  a.time+=sprayTicks/sprayHz
  recordSpray(a,0)
  draw(a)
  assert.equal(mist.visible,false)
})

for(const model of ['b748','a380'])test(model+' both shoulders of each rear axle share a particle system with the wet mirror',()=>{
  const scene=new T.Scene(),a={model,time:1.15,x:0,s:475,yaw:.12,pitch:.05,h:0,gear:1,crosswind:-1,wind:2,
    grounded:true,system:{bus:true,beacon:true},ground:{loads:[0,.18,0,.2]}}
  const draw=wheelSpray(scene,a)
  recordSpray(a,73)
  draw(a)
  const mist=scene.getObjectByName('Main gear spray'),u=mist.material.uniforms
  assert.deepEqual(scene.children.map(o=>o.type),['Points'])
  assert.equal(scene.children.filter(o=>o.isPoints).length,1)
  assert.ok(mist.layers.isEnabled(0)&&mist.layers.isEnabled(1))
  const {position,seed}=mist.geometry.attributes
  assert.equal(position.count,4960)
  const track=model==='a380'?a380.mainHalfTrack:.595,width=model==='a380'?a380.mainHalfWidth:.2667
  const paths=new Map()
  for(let i=0;i<position.count;i++){
    const truck=seed.getX(i)
    const [x,z]=trucksFor(a)[truck],delta=position.getX(i)-x
    const rear=z+axlesFor(a,x).at(-1)
    assert.ok(Math.abs(position.getZ(i)-rear)<1e-5)
    assert.ok(Math.abs(Math.abs(Math.abs(delta)-track)-width)<1e-5)
    assert.ok(seed.getZ(i)*(delta-Math.sign(delta)*track)>0)
    const key=truck+'/'+position.getX(i)
    paths.set(key,(paths.get(key)||0)+1)
  }
  assert.equal(paths.size,16)
  assert.ok([...paths.values()].every(n=>n===310))
  for(const h of [844,320,540]){
    mist.onBeforeRender({getCurrentViewport:v=>v.set(0,0,390,h)})
    assert.equal(u.viewportHeight.value,h)
  }
  assert.equal(u.flash.value,1)
  for(const [time,top,bottom] of [[.1,true,false],[.75,false,false],[1.17,false,true],[1.31,true,false]]){
    a.time=time
    assert.equal(beaconPulse(a),top)
    assert.equal(beaconPulse(a,true),bottom)
  }
  a.time=1.15
  a.system.beacon=false
  draw(a)
  assert.equal(u.flash.value,0)
  a.system.beacon=true
  draw(a)
  const phase=u.phase.value
  a.system.bus=false
  draw(a)
  assert.equal(u.flash.value,0)
  assert.equal(u.phase.value,phase)
  a.time=0
  draw(a)
  assert.equal(mist.visible,false)
})
