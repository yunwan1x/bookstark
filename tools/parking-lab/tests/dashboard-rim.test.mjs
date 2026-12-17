import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {makeVision}=await import('../src/mirrors/visibility.js')
const {cabinOcclusion,frontGroundBlind}=await import('../src/cockpit/cabin-occlusion.js')
const {makeField}=await import('../src/training/field.js')
const {wheelRotor,wheelMount,wheelColumn}=await import('../src/cockpit/dashboard.js')
const {driverCamera}=await import('../src/mirrors/optics.js')
const {PerspectiveCamera,Raycaster,Vector3,Scene}=await import('three')
hook.deregister()
const home={x:0,z:0,yaw:0}
const low={...defaultEye(),seat:14,height:-10,side:-10,displayAspect:1.6,currentGaze:true,look:0,headPitch:0,expand:-1,camera:true}
const su7=driverCars.find(c=>c.id==='su7')
test('校准面板正前方地面盲区包含低坐姿的方向盘遮挡，转头时仍测正前方',t=>{
  let count=0
  for(const car of driverCars)for(const seat of [-14,0,14])for(const height of [-10,0,12])for(const side of [-10,0,10]){
    const cfg={...low,seat,height,side}
    const d=frontGroundBlind(car,cfg)
    const x=-.21*car.w+side/100,z=-car.l/2-d
    const see=makeVision({},car,home,cfg)
    assert.ok(Number.isFinite(d))
    assert.equal(see.direct(x,z+.001,0),false)
    assert.equal(see.direct(x,z-.001,0),true)
    assert.equal(frontGroundBlind(car,{...cfg,look:.9,headPitch:.25}),d)
    count++
  }
  // Use a known low, flat training bonnet to isolate the wheel itself.
  // The SU7's higher, measured bonnet now hides that point on its own.
  const cfg={...low,side:0,seat:-14},flat={...su7,id:'flat'}
  const d=frontGroundBlind(flat,cfg)
  assert.ok(d>6.37&&d<6.4)
  const cam=driverCamera(new PerspectiveCamera(),home,flat,cfg,1.6)
  const ray=cabinOcclusion(flat,cfg,cam.position)
  const point=[cam.position.x,0,-flat.l/2-6]
  assert.equal(ray(...point),false)
  assert.equal(ray.wheel(...point),true)
  assert.equal(frontGroundBlind({...flat,eye:.94},{...cfg,seat:14,height:0}),Infinity)
  assert.ok(frontGroundBlind(su7,cfg)>d)
  t.diagnostic(JSON.stringify({count,lowSeatM:d}))
})

test('海豹 DM-i 低坐姿下机盖与雨刷之间露出的第一段地面决定前方盲区',()=>{
  const car=driverCars.find(c=>c.id==='sealdmi')
  const cfg={...low,seat:-14}
  const visible=makeVision({},car,home,cfg)
  const seen=d=>visible.direct(-.21*car.w+cfg.side/100,-car.l/2-d,0)
  assert.deepEqual([10.9,11.02,11.25,12.25].map(seen),[false,true,false,true])
  const d=frontGroundBlind(car,cfg)
  assert.ok(d>10.9&&d<11.02)
  assert.equal(seen(d-.001),false)
  assert.equal(seen(d+.001),true)
})

test('车内看屏幕要经过方向盘，放大后摄和纯镜头覆盖不受影响',()=>{
  // At this low seat the narrower sport grip only overlaps the left
  // edge below the top scan line. Check both sides and the old edge.
  const blocked=[-4,5,0],corner=[-4.23,5.3,.4],clear=[-3.8,5.3,.4]
  const view=makeVision({},su7,home,low)
  assert.equal(view(...blocked),0)
  assert.equal(view.rearDisplay(...blocked),null)
  assert.equal(view.rear(...corner),false)
  assert.ok(makeVision({},su7,home,{...low,expand:3}).rear(...corner))
  assert.ok(view.rear(...clear))
  assert.ok(view.rear(-4,5.3,.8))
  assert.ok(view.rear(-3.8,5.3,.8))
  for(const option of [{expand:3},{currentGaze:false},{seat:0,side:0,height:0}]){
    assert.ok(makeVision({},su7,home,{...low,...option}).rear(...blocked),JSON.stringify(option))
  }
  assert.equal(makeVision({},su7,home,{...low,camera:false,expand:3}).rear(...blocked),false)
})
test('轮圈、转向柱和轮毂的视线截断与实际三角面相交一致',t=>{
  const ray=new Raycaster(),cam=new PerspectiveCamera(),target=new Vector3()
  let hits=0,count=0
  for(const car of driverCars){
    const mount=wheelMount(car),{rotor,spokes}=wheelRotor(null,car)
    // Browser checks the texture alpha separately, this checks all solid parts.
    rotor.remove(spokes)
    mount.add(rotor,wheelColumn())
    for(const wheel of [-car.lock,13.7,180,car.lock]){
      const cfg={...low,wheel,neck:true,headPitch:-.22,eyeSide:wheel<0?-1:1}
      rotor.rotation.z=-wheel*Math.PI/180
      mount.updateMatrixWorld(true)
      driverCamera(cam,home,car,cfg,cfg.displayAspect)
      const occ=cabinOcclusion(car,cfg,cam.position)
      const forward=cam.getWorldDirection(new Vector3())
      for(let i=0;i<11;i++)for(let j=0;j<9;j++){
        ray.setFromCamera({x:(i+.25)/5.5-1,y:(j+.45)/4.5-1},cam)
        ray.near=cam.near/ray.ray.direction.dot(forward)
        ray.far=4
        const first=ray.intersectObject(mount,true)[0]
        ray.ray.at(4,target)
        assert.equal(occ.wheel(target.x,target.y,target.z),!!first)
        if(first){
          // Visibility must only consider the segment up to the target.
          ray.ray.at(first.distance-1e-6,target)
          assert.equal(occ.wheel(target.x,target.y,target.z),false)
          hits++
        }
        count++
      }
    }
  }
  assert.ok(hits>0&&hits<count)
  t.diagnostic(JSON.stringify({count,hits}))
})
test('原地转向、单镜曲率或镜面偏移改变时盲区缓存会更新',()=>{
  const scene=new Scene(),update=makeField(scene),layout={},tex=scene.children[0].material.map
  const cfg={...low,camera:false,cut:.3,mirrorFit:[[0,0,0,1000],[0,0,0,0],[0,0,0,1200]]}
  const draw=wheel=>update(true,cfg,layout,su7,{pose:home,wheel},{x:0,z:0,sx:14,sz:12},()=>0)
  draw(0)
  const before=tex.version
  draw(0);assert.equal(tex.version,before)
  draw(180);assert.equal(tex.version,before+1)
  cfg.mirrorFit[2][3]=1500
  draw(180);assert.equal(tex.version,before+2)
  cfg.mirrorFit[0][0]=3
  draw(180);assert.equal(tex.version,before+3)
})
