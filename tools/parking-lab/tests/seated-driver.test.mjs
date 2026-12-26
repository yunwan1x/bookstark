import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFile} from 'node:fs/promises'
import {driverCars} from '../src/controls/drivers.js'
import {seatLimits} from '../src/controls/seat-limits.js'
import {driverMotion} from '../src/driver/motion.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {GLTFLoader}=await import('../vendor-local/examples/jsm/loaders/GLTFLoader.js')
const {driverActor}=await import('../src/walk/driver.js')
const {cabinDriver}=await import('../src/driver/cabin.js')
const {seatedDriver}=await import('../src/driver/seated.js')
const {makeDriverLap}=await import('../src/cockpit/driver-lap.js')
hooks.deregister()

test('pressing the brake at rest, deceleration, steering, bumps and shoulder checks give different poses',()=>{
  const {p,advance}=driverMotion()
  const run=(n,data)=>{for(let i=0;i<n;i++)advance(1/60,data,{})}
  run(30,{gear:'D',v:0,braking:true,gas:1})
  assert.equal(p.lean,0)
  assert(p.foot>.99&&p.brake>.99&&!p.gas)
  run(40,{gear:'D',v:8,wheel:54,gas:.65})
  assert(p.sway<0&&p.gas>.6&&p.foot<.01)
  run(1,{gear:'D',v:6,braking:true,pose:{y:.05}})
  assert(p.lean>0&&p.bump>0)
  run(25,{gear:'D',indicatorLever:1})
  assert(p.yaw<-.6&&p.gesture==='signal')
  run(65,{gear:'D',indicatorLever:2})
  assert(p.yaw>.7)
  run(46,{gear:'R'})
  assert(p.reverse>.95&&p.yaw>1.75)
  run(80,{gear:'D'})
  assert(p.reverse<.002&&Math.abs(p.yaw)<.002)
})

test('guided belt actions survive bursts of switch inputs and reset clears the action queue',()=>{
  const {p,advance,play,reset}=driverMotion()
  reset(false)
  play('cool');play('warm');play('window');play('belt',true)
  for(let i=0;i<200;i++)advance(1/60,{},{})
  assert.equal(p.belt,1)
  assert.equal(p.gesture,'')
  play('release',true)
  for(let i=0;i<60;i++)advance(.02,{},{})
  assert.equal(p.belt,0)
  play('window');play('cool');reset()
  advance(.1,{},{})
  assert.equal(p.belt,1)
  assert.equal(p.gesture,'')
})

async function model(key){
  const bytes=await readFile(new URL('../assets/drivers/'+key+'.glb',import.meta.url))
  const {self,createImageBitmap}=globalThis
  try{
    globalThis.self=globalThis
    globalThis.createImageBitmap=async()=>({width:1,height:1,close(){}})
    return (await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'')).scene
  }finally{Object.assign(globalThis,{self,createImageBitmap})}
}

// Cast from the strap toward the windshield. A hit on the skinned
// torso would mean the strap disappeared inside the jacket or sweater.
function assertVisibleBelt(driver,body){
  const {index,attributes:{skinIndex}}=body.geometry
  const torso=body.skeleton.bones.map(b=>/^(hips|spine|chest)/.test(b.name))
  const strap=driver.belt.group.children[0].geometry.attributes.position
  const rays=[12,13,14,24,25,26,27,28].map(row=>{
    const center=new T.Vector3().fromBufferAttribute(strap,row*8+3)
    center.lerp(new T.Vector3().fromBufferAttribute(strap,row*8+4),.5)
    return new T.Ray(center,new T.Vector3(0,0,-1))
  })
  const verts=[],hit=new T.Vector3()
  const read=i=>verts[i]??=body.getVertexPosition(i,new T.Vector3()).applyMatrix4(body.matrixWorld)
  for(let i=0;i<index.count;i+=3){
    const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
    if(!torso[skinIndex.getX(a)]&&!torso[skinIndex.getX(b)]&&!torso[skinIndex.getX(c)])continue
    const v1=read(a),v2=read(b),v3=read(c)
    for(const ray of rays)assert.equal(ray.intersectTriangle(v1,v2,v3,false,hit),null)
  }
}

for(const car of driverCars)for(const key of ['jacket','knit']){
  test(car.id+' / '+key+' restraint stays outside the shirt while reaching at both seat stops',async()=>{
    const actor=driverActor(await model(key)),lap=makeDriverLap(car)
    const {p}=driverMotion(),driver=seatedDriver(actor,car,lap)
    const {min,max}=seatLimits(car)
    for(const [seat,height,gesture,belt=1] of [
      [-14,min,'window'],[0,0,'cool'],[14,max,'screen'],[0,0,'belt',.86],[0,0,'release',.78]
    ]){
      const cfg={seat,height,occupant:{show:true,pose:p}}
      Object.assign(p,{gesture,reach:1,belt,foot:.5})
      lap.update({},cfg);driver.update({},cfg,p,'side')
      assertVisibleBelt(driver,actor.body)
    }
  })
  test(car.id+' / '+key+' relaxed wrists stay by the thighs through steering and pedal travel at all four seat stops',async()=>{
    const actor=driverActor(await model(key)),lap=makeDriverLap(car)
    const {p}=driverMotion(),cfg={occupant:{show:true,pose:p}}
    const driver=seatedDriver(actor,car,lap),{min,max}=seatLimits(car)
    const pt=new T.Vector3(),line=new T.Line3()
    const restPose=new Map()
    assert.deepEqual(driver.group.children,[actor.model,driver.belt.group])
    assert(!driver.group.getObjectByName('Left grip')&&!driver.group.getObjectByName('Right grip'))
    const [,,rest,brake,gas]=lap.group.children
    const brakeZ=brake.position.z,gasZ=gas.position.z
    for(const [seat,height] of [[-14,min],[-14,max],[0,0],[14,min],[14,max]]){
      Object.assign(cfg,{seat,height})
      restPose.clear()
      for(const foot of [0,.5,1])for(const wheel of [-car.lock,-224,-40,0,84,234,car.lock]){
        Object.assign(p,{foot,gas:+!foot,brake:+!!foot})
        const s={wheel}
        lap.update(s,cfg);driver.update(s,cfg,p,'side')
        assert(Math.abs(brake.position.z-brakeZ+(foot===1?.024:0))<1e-6)
        assert(Math.abs(gas.position.z-gasZ+(!foot?.018:0))<1e-6)
        for(const {arm,leg,d} of actor.sides){
          assert(arm.tip.getWorldPosition(pt).distanceTo(arm.target)<.001)
          leg.upper.getWorldPosition(line.start)
          leg.lower.getWorldPosition(line.end)
          const distance=pt.distanceTo(line.closestPointToPoint(pt,true,new T.Vector3()))
          assert(distance<.17&&distance>.085)
          assert(pt.y<arm.upper.getWorldPosition(new T.Vector3()).y-.095)
          const key=foot+'/'+d
          if(!restPose.has(key))restPose.set(key,pt.clone())
          assert(pt.distanceTo(restPose.get(key))<1e-6,'steering must not lift a wrist')
          assert(leg.tip.getWorldPosition(pt).distanceTo(leg.target)<.001)
          const x=d===1?rest.position.x:T.MathUtils.lerp(gas.position.x,brake.position.x,foot)
          assert(Math.abs(leg.target.x-lap.group.position.x-x)<.001)
        }
      }
    }
    Object.assign(cfg,{seat:0,height:0})
    for(const gesture of ['belt','window','screen','warm','gear','start','brake','check','release']){
      Object.assign(p,{gesture,reach:1,belt:.5})
      lap.update({},cfg);driver.update({},cfg,p,'side')
      for(const {arm} of actor.sides)assert(arm.tip.getWorldPosition(pt).distanceTo(arm.target)<.001)
      const strap=driver.belt.group.children[0].geometry.attributes.position
      assert(driver.belt.group.visible&&strap.array.every(Number.isFinite))
    }
    driver.update({wheel:106},cfg,p,'hands')
    assert(!actor.model.visible&&!driver.belt.group.visible)
    driver.update({},cfg,p,'driver')
    assert(actor.model.visible&&driver.belt.group.visible)
    driver.update({},cfg,p,'feet')
    assert(!driver.belt.group.visible)
  })
}

for(const key of ['jacket','knit'])test(key+' boards directly from a hidden walker without a second fetch or a frame of empty cabin',async()=>{
  const car=driverCars[0],lap=makeDriverLap(car),cabin=new T.Group()
  const glass=new T.Group(),back=new T.Group()
  glass.name='Laminated front glass';back.name='Passenger backrest'
  cabin.add(glass,back)
  const seat=cabinDriver({},cabin,car,lap),actor=driverActor(await model(key))
  const before=actor.body.skeleton.bones.map(b=>[b.position.clone(),b.quaternion.clone(),b.scale.clone()])
  let disposed=0
  actor.key=key;actor.dispose=()=>disposed++
  actor.pose({time:1.5,travel:3,motion:.7,sit:.86,lean:.4,duck:.33})
  actor.model.position.set(3,.045,-4);actor.model.rotation.y=2.7;actor.model.visible=false
  assert(seat.board(actor))
  actor.body.skeleton.bones.forEach((b,i)=>{
    const [p,q,s]=before[i]
    assert(b.position.distanceTo(p)<1e-6&&b.quaternion.angleTo(q)<1e-6&&b.scale.distanceTo(s)<1e-6,b.name)
  })
  assert(actor.model.visible)
  const eye=new T.PerspectiveCamera(),cfg={occupant:{show:true,pose:driverMotion().p,key,view:'side'}}
  lap.update({},cfg)
  assert.equal(seat.prepare({},cfg,eye,1.75),'side')
  assert.equal(cabin.getObjectByName('DriverMesh'),actor.body)
  assert(!glass.visible)
  seat.finish()
  assert(glass.visible)
  assert(!seat.board({key}))
  cfg.occupant.view='driver'
  assert.equal(seat.prepare({},cfg,eye,1.75),'driver')
  assert(glass.visible)
  seat.finish()
  seat.dispose();seat.dispose()
  assert.equal(disposed,1)
  assert(!cabin.getObjectByName('DriverMesh'))
})
