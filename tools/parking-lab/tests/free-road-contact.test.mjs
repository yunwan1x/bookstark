import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {freeLayout} from '../src/scenes/free/journey.js'
import {coachSpec} from '../src/scenes/free/bus-duty.js'
import {roadFeatures,gateHumps,hump} from '../src/scenes/free/road-features.js'
import {roadWater} from '../src/scenes/free/road-water.js'
import {createState,step,shiftGear} from '../src/physics/motor.js'
import {parkingBodyPose} from '../src/physics/parking-drive.js'
import {setRoadGrip} from '../src/physics/road-contact.js'
import {freeArc,freeProfile} from '../src/physics/free-drive.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const r=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const {makeCar,suspendBody,resetSuspension}=await import('../src/vehicles/cars.js')
const {buildSlice}=await import('../src/scenes/free/street-model.js')
const {coats}=await import('../src/scenes/free/finishes.js')
const {bus}=await import('../src/scenes/city/people.js')
const {MeshBasicMaterial,Texture,Vector3,Quaternion,Euler,ShaderLib}=await import('three')
hooks.deregister()

const car=driverCars.find(c=>c.id==='sealdmi')
const {net,surface}=freeLayout(car,false,[],{getItem:()=>JSON.stringify({seed:24})})
const layout=(id,d,x,weather='clear')=>({net,surface,freeDrive:true,start:net.get(id).pose(d,x),obstacles:[],session:{weather}})
const close=(a,b,t=1e-8)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const front=car.wb+car.rear-car.l/2

test('both streamed gate humps have black and yellow rubber, metal fixings and a clear gap to the detector arrows',t=>{
  const r=net.get('ramp'),features=roadFeatures(r).filter(k=>k.kind==='hump')
  assert.equal(features.length,2)
  const library=new Proxy({},{get:(o,k)=>o[k]??=new MeshBasicMaterial({name:k})})
  const slice=buildSlice(library,r,{a:0,z:100,segments:r.stretches.filter(v=>v.m<100)})
  t.after(()=>slice.dispose())
  const {position:pos,color,level}=slice.root.getObjectByName('finish').geometry.attributes
  for(const {p,x,w,h,l} of features){
    const side=Math.sign(x),points=[]
    let black=0,yellow=0,fixings=0
    for(let i=0;i<pos.count;i++){
      const X=pos.getX(i),Y=pos.getY(i),Z=pos.getZ(i)
      if(Math.abs(X-p.x)>l*.501||Math.abs(Z-p.z)>w*.501||Y>.05)continue
      if(level.getX(i)===coats.get('metal')){fixings++;continue}
      if(level.getX(i)!==coats.get('rubber'))continue
      if(color.getX(i)>color.getZ(i)*2)yellow++
      else black++
      points.push([X,Y,Z])
      assert.ok(Z*side>=.25&&Z*side<=3.55)
      assert.ok((102-X)*side>10.04)
    }
    assert.ok(black>100&&yellow>100&&fixings>20)
    close(Math.max(...points.map(p=>p[1])),h+.002,1e-6)
    close(Math.max(...points.map(p=>p[2]))-Math.min(...points.map(p=>p[2])),w,1e-6)
    close(Math.max(...points.map(p=>p[0]))-Math.min(...points.map(p=>p[0])),l,1e-5)
  }
})

test('on a stopped front axle the body and wheels share the rise, but the collision and measurement planes remain fixed',()=>{
  const {s:at,x}=gateHumps[0],l=layout('ramp',at-front,x)
  const s=createState(l,car),q=s.roadRide
  assert.equal(q.active,false)
  close(q.tyres[0],hump.height);close(q.tyres[1],hump.height)
  assert.deepEqual(q.tyres.slice(2),[0,0])
  const body=parkingBodyPose(s,{view:0})
  assert.deepEqual(s.pose,createState({...l,net:null},car).pose)
  close(body.y,s.pose.y+q.heave*Math.cos(s.pose.gradeAngle))
  close(body.gradeAngle,s.pose.gradeAngle+q.pitch)
  close(body.bankAngle,0)
  assert.ok(body.y>0&&body.gradeAngle>0)
  for(const options of [{view:1},{view:0,sensorCapture:true},{view:2,measure:true}])
    assert.equal(parkingBodyPose(s,options),s.pose)
  step(s,l,car,{brake:1},1)
  assert.equal(s.roadRide,q)
  assert.equal(s.roadHit,undefined)
  const shell=makeCar(car),u=shell.userData
  const y=u.left.position.y,back=u.rearLeft.position.y
  shell.position.set(s.pose.x,s.pose.y,s.pose.z)
  shell.rotation.set(s.pose.gradeAngle,-body.yaw,s.pose.bankAngle,'YXZ')
  for(let i=0;i<10;i++)suspendBody(shell,body)
  close(u.sprung[0].position.y,q.heave)
  const origin=shell.localToWorld(u.sprung[0].position.clone())
  for(const k of ['x','y','z'])close(origin[k],body[k])
  close(u.left.position.y,y+hump.height)
  close(u.rearLeft.position.y,back)
  resetSuspension(shell)
  close(u.sprung[0].position.y,0);close(u.left.position.y,y)
  close(u.sprung[0].quaternion.w,1)
})

test('front and rear axles excite independent pulses, reversing changes the order and no motion leaks after a stop',()=>{
  for(const sign of [1,-1]){
    const {s:at,x}=gateHumps[0]
    const l=layout('ramp',at-sign*2.56,x)
    const s={...createState(l,car),gear:sign===1?'D':'R',hold:false,v:3.2*sign}
    const hits=[]
    let peak=0,up=0,dip=0
    for(let i=0;i<245;i++){
      const prev=s.roadHit
      step(s,l,car,{gas:.082},1/120)
      const q=s.roadRide
      if(q){
        peak=Math.max(peak,q.heave);up=Math.max(up,q.pitch);dip=Math.min(dip,q.pitch)
        close(q.bank,0)
      }
      if(prev!==s.roadHit){
        assert.ok(s.roadImpact>.1&&s.roadImpact<=1)
        assert.equal(s.roadKind,'hump')
        hits.push([q.mask,s.pose.x])
      }
    }
    assert.deepEqual(hits.map(h=>h[0]),sign>0?[1,2]:[2,1])
    close(Math.abs(hits[1][1]-hits[0][1]),car.wb,.04)
    assert.ok(peak>.01&&peak<.032&&up>.003&&dip<-.003)
    step(s,l,car,{brake:1},2)
    assert.equal(shiftGear(s,'P',false,true),undefined)
    step(s,l,car,{},2)
    assert.equal(s.roadRide,undefined)
    assert.equal(s.roadHit,2)
  }
})

test('one-sided ironwork moves only the loaded tyre, a centreline miss and an unpainted surface stay quiet',()=>{
  const f=roadFeatures(net.get('school')).find(v=>v.kind==='cover'&&v.s===144)
  for(const side of [-1,0,1]){
    const l=layout('school',f.s-front,f.x-side*car.track/2)
    const s=createState(l,car),q=s.roadRide
    if(!side){assert.equal(q,undefined);continue}
    close(q.tyres[side>0?1:0],.014)
    close(q.tyres[side>0?0:1],0)
    assert.ok(side*q.bank>0)
  }
  const l=layout('school',130,1.85),s={...createState(l,car),gear:'D',hold:false,v:12}
  step(s,l,car,{gas:.15},2)
  assert.equal(s.roadHit,undefined)
  assert.equal(s.roadRide,undefined)
})

test('wheelbase, frame rate and travel direction cannot skip a bridge joint at the free-driving limit',()=>{
  for(const side of [-1,1])for(const hz of [23,30,60,120]){
    const l=layout('G40',247-side*12,side*2.3)
    if(side<0)l.start.yaw+=Math.PI
    const s={...createState(l,car),gear:'D',hold:false,v:160/3.6}
    let peak=0
    for(let i=0;i<Math.ceil(.58*hz);i++){
      step(s,l,car,{gas:.27},1/hz)
      peak=Math.max(peak,Math.abs(s.roadRide?.heave||0))
    }
    assert.equal(s.roadKind,'joint')
    assert.equal(s.roadHit,2)
    assert.ok(peak>.0001&&peak<.005)
  }
})

test('ramp grate and patched asphalt drive different strikes, without changing the dry wheel path',()=>{
  for(const [id,kind,at,x] of [['ramp','grate',6.255,1.8],['school','patch',53.69,3.87-car.track/2]]){
    const l=layout(id,at-3.4,x),other={...l,net:null}
    const s={...createState(l,car),v:3,gear:'D',hold:false},dry=structuredClone(s)
    for(let i=0;i<72;i++){
      step(s,l,car,{gas:.16},1/30);step(dry,other,car,{gas:.16},1/30)
    }
    assert.deepEqual(s.pose,dry.pose)
    assert.deepEqual(s.roll,dry.roll)
    assert.equal(s.roadKind,kind)
    assert.equal(s.roadHit,2)
    assert.equal(dry.roadHit,undefined)
  }
})

function brakeDistance(id,at,weather,hz,vehicle=car){
  const l=layout(id,at,1.85,weather)
  const s={...createState(l,vehicle),gear:'D',hold:false,v:25}
  let dist=0
  for(let i=0;i<10*hz&&s.v;i++){
    const from=s.pose
    step(s,l,vehicle,{brake:1},1/hz)
    dist+=Math.hypot(s.pose.x-from.x,s.pose.y-from.y,s.pose.z-from.z)
  }
  assert.equal(s.v,0);assert.ok(s.hold)
  return dist
}
test('dry, residual film and rain have distinct braking envelopes while the sheltered tunnel stays dry',()=>{
  const results=[]
  for(const hz of [20,30,59,120]){
    const m=['clear','wet','rain'].map(weather=>brakeDistance('school',100,weather,hz))
    assert.ok(m[0]<m[1]&&m[1]<m[2])
    if(results.length)for(let i=0;i<3;i++)close(m[i],results[0][i],.05)
    results.push(m)
  }
  const dry=brakeDistance('G3',740,'clear',30)
  for(const weather of ['wet','rain'])close(brakeDistance('G3',740,weather,30),dry)
  for(const c of [...driverCars,coachSpec]){
    assert.ok(brakeDistance('school',100,'rain',30,c)>brakeDistance('school',100,'clear',30,c))
  }
})

test('a puddle takes a little more wet grip. Grade, shelter and a change back to clear remain local to the vehicle',()=>{
  const l=layout('school',100,1.85,'rain')
  const s={...createState(l,car),v:25},p=freeProfile(l,car).road
  const contact=(road,at,x)=>{
    s.pose=road.pose(at,x)
    setRoadGrip(s,l,p,.9,net.nearest(s.pose.x,s.pose.z,s.pose.y))
    return p.grip
  }
  const street=net.get('school')
  let wet,damp
  for(let d=90;d<150;d+=.1){
    const pose=street.pose(d,1.85),info=net.nearest(pose.x,pose.z,pose.y)
    const water=roadWater(info,'rain')
    if(water>.9)wet=contact(street,d,1.85)
    if(water===0)damp=contact(street,d,1.85)
  }
  assert.ok(wet<damp&&wet>damp*.8&&damp<.9)
  for(const [id,d] of [['ramp',26],['garage',16],['G3',790],['G3south',5670]])
    close(contact(net.get(id),d,1.67),.9)
  for(const site of [...net.express.sites,net.pumps]){
    if(site.refuge)continue
    s.pose=site.toll?site.world(47.25,0):site.world(57,92)
    setRoadGrip(s,l,p,.9,{road:site.road})
    close(p.grip,.9)
  }
  l.session.weather='clear'
  close(contact(street,125,1.85),.9)
  assert.equal(s.roadWet,0)
})

test('water softens a road-speed turn, limits the saturated arc in either direction and preserves parking geometry',()=>{
  for(const dir of [-1,1])for(const speed of [1,25])for(const demand of [12,car.lock]){
    function arc(weather){
      const l=layout('school',100,1.85,weather)
      const s={...createState(l,car),gear:'D',hold:false,v:speed},p=freeProfile(l,car)
      setRoadGrip(s,l,p.road,p.road.grip,net.nearest(s.pose.x,s.pose.z,s.pose.y))
      freeArc(s,car,p,dir*demand,speed,0)
      assert.equal(Math.sign(s.pathCurvature),dir)
      return Math.abs(s.pathCurvature)
    }
    const clear=arc('clear'),rain=arc('rain')
    if(speed>1)assert.ok(rain<clear)
    else close(clear,rain)
  }
})


test('the operated city bus carries its cab and mirrors on the sprung frame while both wheel batches follow each hub',t=>{
  const old=globalThis.document
  const gradient=()=>({addColorStop(){}})
  const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:5})},
    {get:(o,k)=>o[k]??(()=>{})})
  globalThis.document={createElement:()=>({getContext:()=>ctx})}
  t.after(()=>{if(old)globalThis.document=old;else delete globalThis.document})
  const coach=bus(12,new Texture(),0,{},{}),ground=coach.getObjectByName('公交轮组')
  const [tread,face]=ground.children.map(mesh=>mesh.material).slice(0,2).map(material=>{
    const shader={...ShaderLib.lambert,uniforms:{}}
    material.onBeforeCompile(shader)
    assert.match(shader.vertexShader,/transformed.y\+=busHub\(hubLift\)/)
    return shader.uniforms
  })
  assert.equal(tread.hubLift,face.hubLift)
  assert.equal(tread.hubRoll,face.hubRoll)
  const cover=roadFeatures(net.get('school')).find(f=>f.kind==='cover'&&f.s===144)
  const l=layout('school',cover.s-3.255,cover.x-coachSpec.track/2)
  const s=createState(l,coachSpec)
  assert.deepEqual(s.roadRide.tyres,[0,.014,0,0])
  Object.assign(s,{pitchMotion:.012,rollMotion:-.008,roll:[-.4,-.5,-.3,-.2]})
  Object.assign(s.pose,{gradeAngle:.058,bankAngle:-.045,yaw:1.53})
  const body=parkingBodyPose(s,{view:0})
  const check=(o,p)=>{
    const attitude=new Quaternion().setFromEuler(new Euler(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ'))
    close(o.getWorldPosition(new Vector3()).distanceTo(new Vector3(p.x,p.y,p.z)),0)
    close(Math.abs(o.getWorldQuaternion(new Quaternion()).dot(attitude)),1)
  }
  for(let i=0;i<3;i++){
    coach.userData.drive(5,true,1,3,0,.05,.2,0,s)
    check(coach,body);check(ground,s.pose)
    assert.deepEqual(tread.hubLift.value.toArray(),s.roadRide.tyres)
    assert.deepEqual(face.hubRoll.value.toArray(),s.roll)
  }
  coach.userData.drive(5,false,2)
  assert.deepEqual(face.hubLift.value.toArray(),[0,0,0,0])
  assert.deepEqual(face.hubRoll.value.toArray(),[0,0,0,0])
  close(ground.position.length(),0)
  close(ground.quaternion.w,1)
})
