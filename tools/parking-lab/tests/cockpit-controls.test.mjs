import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {defaultEye,driverCars} from '../src/controls/drivers.js'
import {bindCockpitInput} from '../src/controls/cockpit-input.js'
import {cockpitSound} from '../src/controls/cockpit-sound.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){const r=next(name==='three'?vendor:name,ctx);if(name==='three'||ctx.parentURL===vendor)r.format='module';return r}})
const T=await import('three')
const {driverCamera}=await import('../src/mirrors/optics.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
const {sealDoor}=await import('../src/vehicles/sealdmi-trim.js')
const {wheelMount,wheelColumn,wheelRotor}=await import('../src/cockpit/dashboard.js')
const {makeDriverLap}=await import('../src/cockpit/driver-lap.js')
const {controlZone,hitControl}=await import('../src/cockpit/control-surfaces.js')
hook.deregister()
const car=driverCars.find(c=>c.id==='sealdmi')
test('3D switch mapping rejects off-axis continuation and nonmatching surface depth',()=>{
  const zone=controlZone('test',(x,y,d)=>[x,3+d,y+x*.35],0,0,.06,.04,.004)
  assert.equal(zone(new T.Vector3(.01,3.004,.0035)).id,'test')
  assert.equal(zone(new T.Vector3(.01,3.02,.0035)),null)
  assert.equal(zone(new T.Vector3(.06,3.004,.021)),null)
})
test('model physical positions match the hazard, volume, Park button and inclined crystal face; verify foremost face, not projection alone',t=>{
  const cabin=makeCabin(car)
  const r=new T.Raycaster()
  const get=(o,target)=>{
    r.set(o,target.clone().sub(o).normalize())
    const first=r.intersectObject(cabin,true)[0]
    return hitControl(first)?.id
  }
  cabin.updateMatrixWorld(true)
  const front=(x,z,h)=>{const p=new T.Vector3(x,.351*car.h+h,z);return get(p.clone().add(new T.Vector3(-.04,.26,.12)),p)}
  assert.equal(front(-.067,-.288,.007),'hazard')
  assert.equal(front(.083,-.197,.014),'volume')
  assert.equal(front(.051,-.197,.014),undefined,'drive MODE roller is not sound')
  assert.equal(front(.067,-.197,.014),undefined,'split between independent rollers')
  assert.equal(front(0,-.195,.014),'gearP')
  assert.equal(front(0,-.261,.073),'gear')
  assert.equal(front(-.067,-.265,.007),undefined)
  const block=new T.Mesh(new T.BoxGeometry(.14,.025,.13),new T.MeshBasicMaterial())
  block.position.set(-.077,.351*car.h+.065,-.268);cabin.add(block);cabin.updateMatrixWorld(true)
  assert.equal(front(-.067,-.288,.007),undefined)
})
test('three-way mirror island: left/right wings but never the child-unrelated door locks, fold cap or circular pad corners',()=>{
  const zones=[];let keys
  sealDoor({front:true,side:-1,start:-.8,end:1,joint:-.53,sill:.85,pad:[[0,.02,1]],
    sweep(){},bezel(){},door:(z,y,d)=>[d,y,z],zone:(id,map,...coords)=>{keys=map;zones.push(controlZone(id,map,...coords))}})
  const probe=(u,v,d)=>zones.map(f=>f(new T.Vector3(...keys(u,v,d)))).filter(Boolean).map(h=>h.id)
  assert.deepEqual(probe(.151,-.014,.00845),['mirrorLeft']);assert.deepEqual(probe(.151,.014,.00845),['mirrorRight'])
  assert.deepEqual(probe(.13,0,.010),['mirrorPad'])
  assert.deepEqual(probe(.145,.009,.010),['mirrorPad'])
  assert.deepEqual(probe(.154,0,.00845),[],'wing gap')
  for(const v of [-.014,.014])assert.deepEqual(probe(.171,v,.007),[],'door lock/unlock are not mirror selectors')
  assert.deepEqual(probe(.108,0,.006),[],'fold button is not a mirror selector')
})
test('physical hub and both actual fixed stalk shells active; rigid CPU model confirms no rotor from a press on a stalk',()=>{
  const mount=wheelMount(car),column=wheelColumn(),{rotor}=wheelRotor(null,car);mount.add(column,rotor)
  function id(mesh,x,y){mount.updateMatrixWorld(true);return hitControl({object:mesh,point:mesh.localToWorld(new T.Vector3(x,y,0))})?.id}
  const [hub,,spokes]=rotor.children
  assert.equal(id(hub,0,0),'horn')
  assert.equal(id(spokes,0,0),'horn')
  assert.equal(id(spokes,.135,0),undefined)
  for(const angle of [0,.6,2.4]){rotor.rotation.z=angle;assert.equal(id(spokes,.106,-.005),'volume');assert.equal(id(spokes,-.106,-.005),'cruise');assert.equal(id(spokes,.093,.003),'volumeUp');assert.equal(id(spokes,-.095,-.009),'cruiseDown')}
  for(const a of [0,.54,3.14]){rotor.rotation.z=a;assert.equal(id(column.children[1].children[0],0,0),'leftStalk');assert.equal(id(column.children[2].children[0],0,0),'rightStalk')}
  const lap=makeDriverLap(car)
  assert.equal(id(lap.group.getObjectByName('Brake pedal'),0,0),'brake')
  assert.equal(id(lap.group.getObjectByName('Accelerator pedal'),0,0),'gas')
  assert.equal(id(lap.group.getObjectByName('Footrest'),0,0),undefined)
})
test('Seal rear fog and headlamp sleeves are separate foremost physical hits on the fixed left stalk',()=>{
  const column=wheelColumn(true),lever=column.children[1],ray=new T.Raycaster()
  function pick(x){
    column.updateMatrixWorld(true)
    const pt=lever.localToWorld(new T.Vector3(x,0,.003))
    const from=lever.localToWorld(new T.Vector3(x,0,.12))
    ray.set(from,pt.sub(from).normalize())
    return hitControl(ray.intersectObject(column,true)[0])?.id
  }
  for(const on of [false,true]){
    column.userData.rings(on,on)
    assert.equal(pick(.1846),'rearFogRing');assert.equal(pick(.209),'mainLampRing');assert.equal(pick(.080),'leftStalk')
  }
  assert.equal(wheelColumn().getObjectByName('rearFogRing'),undefined)
  assert.equal(column.children[2].getObjectByName('rearFogRing'),undefined)
})
test('driver-camera rays really reach each ring past the opaque wheel rim in neutral and touch views',()=>{
  const cabin=makeCabin(car),mount=wheelMount(car),column=wheelColumn(true),lever=column.children[1]
  mount.add(column,wheelRotor(null,car).rotor);cabin.add(mount);cabin.updateMatrixWorld(true)
  const ray=new T.Raycaster(),camera=new T.PerspectiveCamera()
  for(const cfg of [{look:0,headPitch:0,aspect:16/9},{look:-.31,headPitch:-.42,aspect:16/9},{look:-.31,headPitch:-.42,aspect:.60}]){
    driverCamera(camera,{x:0,z:0,yaw:0},car,{...defaultEye(),...cfg},cfg.aspect)
    for(const [x,id] of [[.183,'rearFogRing'],[.188,'rearFogRing'],[.209,'mainLampRing']]){
      const ndc=lever.localToWorld(new T.Vector3(x,-.004,.016)).project(camera)
      assert.ok(Math.abs(ndc.x)<1&&Math.abs(ndc.y)<1)
      ray.setFromCamera(ndc,camera)
      assert.equal(hitControl(ray.intersectObject(cabin,true)[0])?.id,id,'do not raycast through the wheel')
    }
  }
})
test('touch cancel and multi-pointer ownership do not steer or click on cancelled or dragged-out controls',()=>{
 const ev={},capture=new Set(),held=[],commands=[],menus=[]
 const world={getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),addEventListener:(n,f)=>ev[n]=f,
   setPointerCapture:i=>capture.add(i),hasPointerCapture:i=>capture.has(i),releasePointerCapture:i=>capture.delete(i)}
 let hit='horn'
 const send=(type,i=1,x=50,y=50)=>ev[type]({type,pointerId:i,clientX:x,clientY:y,button:0,timeStamp:42,preventDefault(){},stopImmediatePropagation(){}})
 const input=bindCockpitInput({world,available:()=>true,pick:()=>hit&&{id:hit},command:(...a)=>commands.push(a),hold:(...a)=>held.push(a),open:(...a)=>menus.push(a)})
 send('pointerdown');hit='hazard';send('pointerdown',2);send('pointerup',2)
 assert.deepEqual(commands,[['signal',3]])
 send('pointercancel',1);assert.deepEqual(held.map(a=>a.slice(0,2)),[['horn',true],['horn',false]])
 hit='leftStalk';send('pointerdown',3);send('pointerup',3,50,30);assert.deepEqual(commands.at(-1),['signal',2])
 hit='rightStalk';send('pointerdown',4);send('pointerup',4,50,50);assert.equal(menus.at(-1)[0],'rightStalk')
 hit='hazard';send('pointerdown',5);hit=null;send('pointerup',5)
 assert.equal(commands.length,2)
 hit='rearFogRing';send('pointerdown',7);send('pointerup',7);assert.deepEqual(commands.at(-1),['rearFog','toggle'])
 send('pointerdown',7);send('pointerup',7,50,30);assert.deepEqual(commands.at(-1),['rearFog','on'])
 send('pointerdown',7);send('pointerup',7,50,70);assert.deepEqual(commands.at(-1),['rearFog','off'])
 send('pointerdown',7);send('pointercancel',7);assert.equal(commands.length,5)
 hit='mainLampRing';send('pointerdown',8);send('pointerup',8);assert.deepEqual(commands.at(-1),['beam','power'])
 hit='brake';send('pointerdown',6);input.clear();assert.equal(held.at(-1)[1],false);assert.equal(capture.size,0)
})
function audioMock(running=false){
 const trace={start:[],stop:[]}
 const param={setValueAtTime(){},exponentialRampToValueAtTime(){},cancelScheduledValues(){},setTargetAtTime(){}}
 let resume
 const node=()=>({connect(){},disconnect(){},gain:param,frequency:{...param},Q:{},start(){trace.start.push(this)},stop(){trace.stop.push(this)}})
 const ac={state:running?'running':'suspended',currentTime:.347,createGain:node,createOscillator:node,createBiquadFilter:node,
  resume:()=>new Promise(r=>{resume=()=>{ac.state='running';r()}})}
 return {ac,trace,unlock:()=>resume()}
}
test('cold first touch never honks after release, and mixed physical/key ownership does not retrigger or stick',async()=>{
 const {ac,trace,unlock}=audioMock();const horn=cockpitSound({create:()=>ac})
 horn.press('touch:1');horn.release('touch:1');unlock();await new Promise(queueMicrotask)
 assert.equal(trace.start.length,0);assert.equal(horn.sounding,false)
 horn.press('touch:2');horn.press('key:Z');horn.press('key:Z');assert.equal(trace.start.length,2)
 horn.release('touch:2');assert.equal(horn.sounding,true);assert.equal(horn.pressed,true)
 horn.release('key:Z');assert.equal(horn.sounding,false);assert.equal(horn.pressed,false);assert.equal(trace.stop.length,2)
 horn.press('key:Z');horn.clear();assert.equal(horn.sounding,false);assert.equal(trace.stop.length,4)
})
test('parking signal tick follows one effective flash edge (never one click per side or animation frame)',async()=>{
 const {ac,trace}=audioMock(true),sound=cockpitSound({create:()=>ac})
 sound.indicator(1);assert.equal(trace.start.length,0);await sound.enable()
 sound.indicator(1);sound.indicator(0);sound.indicator(3);sound.indicator(3);sound.indicator(1)
 assert.equal(trace.start.length,2)
})
