import test from 'node:test'
import assert from 'node:assert/strict'
import {fleet,drivable} from '../src/vehicles/fleet.js'
import {suspensionFor,passengerRide} from '../src/physics/suspension.js'
import {roadSuspension} from '../src/physics/road-suspension.js'
import {createState,step} from '../src/physics/motor.js'
import {wheelLoad} from '../src/physics/tire-load.js'
import {parkingBodyPose} from '../src/physics/parking-drive.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {gateHumps} from '../src/scenes/free/road-features.js'
import {chassis,cabinPose} from '../src/scenes/highway/highway-chassis.js'

const close=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,a+' vs '+b)
const cars=fleet.filter(drivable),g=9.80665
const seal=cars.find(c=>c.id==='sealdmi')
const level={x:0,y:0,z:0,yaw:0,gradeAngle:0,bankAngle:0}
const four=()=>[0,0,0,0]
function planar(q,car){
  for(const a of [q.z,q.v])close((a[1]-a[0])/car.track,(a[3]-a[2])/car.rearTrack,1e-9)
}

test('settled loads close the vertical force and both moments, in either direction and on a bank',()=>{
  for(const car of cars){
    const p=suspensionFor(car)
    const {front,cg,mass}=p
    for(const ax of [-6,0,3])for(const ay of [-4,0,4]){
      const s={pose:{gradeAngle:-.1,bankAngle:.032}}
      const weight=mass*g*Math.cos(.1)*Math.cos(.032)
      for(let i=0;i<240;i++)passengerRide(s,car,p,ax,ay,1/120)
      const {force,delta}=s.support,[fl,fr,rl,rr]=force
      close(fl+fr+rl+rr,weight)
      close((weight*front-fl-fr)*car.wb,mass*cg*ax)
      close(.5*((fl-fr)*car.track+(rl-rr)*car.rearTrack),mass*cg*ay)
      assert.ok(Math.sign(s.rollMotion)===Math.sign(ay)&&Math.sign(s.pitchMotion)===Math.sign(ax))
      for(let j=0;j<4;j++){
        const staticN=mass*g*.5*(j<2?front:1-front)
        close(staticN+delta[j]*(j<2?p.frontK:p.rearK),force[j])
        assert.ok(force[j]>0)
      }
    }
  }
})

test('each axle can use its measured static data without changing wheel-speed calibration',()=>{
  const car={...seal,tireLoad:{frontKg:1044,rearKg:916,frontK:232,rearK:208,frontCirc:2100,rearCirc:2090}}
  const p=suspensionFor(car),s={}
  const before=wheelLoad(car)
  passengerRide(s,car,p,0,0,1/120)
  close(s.support.force[0],522*g);close(s.support.force[3],458*g)
  for(const d of s.support.delta)close(d,0)
  for(let i=0;i<240;i++)passengerRide(s,car,p,-6,0,1/120)
  const transfer=p.mass*6*p.cg/(2*car.wb)
  close(s.support.delta[0],transfer/232000)
  close(s.support.delta[3],-transfer/208000)
  assert.deepEqual(wheelLoad(car),before)
  assert.equal(suspensionFor({...car,custom:true}),undefined)
  assert.equal(suspensionFor({id:'coach',heavy:'coach'}),undefined)
})

test('drive and reverse braking load opposite axles, with a small rebound and no drift at rest',()=>{
  const l={freeDrive:true,obstacles:[],start:level,session:{weather:'clear'}}
  for(const car of cars)for(const sign of [-1,1]){
    const s={...createState(l,car),v:sign*3,gear:sign>0?'D':'R',hold:false}
    const q=[],p=suspensionFor(car)
    for(let i=0;i<420;i++){
      step(s,l,car,{brake:1,realistic:true},1/120)
      q.push(sign*s.pitchMotion)
      const {force,delta}=s.support
      close(force.reduce((a,b)=>a+b),p.mass*g)
      assert.ok(force.every(f=>f>=0))
      if(i===28){
        assert.ok(sign*delta[0]>0&&sign*delta[2]<0)
        close(force[0],force[1]);close(force[2],force[3])
        const sample=parkingBodyPose(s,{view:0})
        assert.equal(sample.support,s.support)
        assert.equal(parkingBodyPose(s,{view:0,measure:true}),s.pose)
        assert.equal(parkingBodyPose(s,{view:2,sensorCapture:true}),s.pose)
      }
    }
    const nose=-Math.min(...q),returnPeak=Math.max(...q)
    assert.ok(nose>.005&&nose<.045)
    assert.ok(returnPeak>0&&returnPeak<.12*nose)
    assert.equal(s.pitchMotion,0);assert.equal(s.pitchRate,0)
    assert.equal(parkingBodyPose(s,{view:0}),s.pose)
  }
})

test('simultaneous pedal and steering demands do not introduce negative tyre loads or stale samples',()=>{
  for(const car of cars){
    const p=suspensionFor(car),s={}
    for(let i=0;i<360;i++){
      const old=s.support,values=old?.force.slice()
      passengerRide(s,car,p,i<180?-30:20,Math.floor(i/90)%2?16:-16,1/120)
      if(old)assert.deepEqual(old.force,values)
      const {force}=s.support
      close(force.reduce((a,b)=>a+b),p.mass*g)
      assert.ok(force.every(f=>Number.isFinite(f)&&f>=0))
      assert.ok(Math.abs(s.rollMotion)<.1&&Math.abs(s.pitchMotion)<.05)
    }
  }
})

test('manual and assisted road chassis transfer load to the outside and share the cabin frame',()=>{
  for(const car of cars)for(const manual of [false,true]){
    const ego={...level,a:-2,v:10,wheel:0,s:0}
    const h=chassis(car,ego,0)
    if(manual)h.drive(.01,.1,.03,level)
    else h.steer(.01,level,{...level,z:-.1},.003)
    const [fl,fr,rl,rr]=ego.support.force
    assert.ok(fl>fr&&rl>rr)
    assert.ok(ego.rollMotion>0&&ego.pitchMotion<0)
    assert.equal(cabinPose(ego).support,ego.support)
    chassis(car,ego,0)
    assert.equal(ego.support,undefined)
    assert.equal(ego.rollRate,0);assert.equal(ego.pitchRate,0)
  }
})

test('one-sided hump has independent contact and hub travel at matching 30, 45, 60 and 120 Hz input times',()=>{
  const net=makeNetwork(),{s:at,x}=gateHumps[0]
  const l={net,freeDrive:true,start:net.get('ramp').pose(at-2.56,x-1.24),obstacles:[],session:{weather:'clear'}}
  const p=suspensionFor(seal)
  function drive(hz){
    const s={...createState(l,seal),gear:'D',v:3.2,hold:false}
    const out=[]
    let lag=0,peak=0
    const crest=[0,0,0,0]
    for(let i=1;i<=5*hz;i++){
      step(s,l,seal,i<=2.4*hz?{gas:.082}:{brake:1},1/hz)
      const q=s.roadRide,{force,delta}=s.support
      if(q){
        planar(q,seal)
        // The left wheels cross a separate grate 850 mm before the hump.
        for(const j of [0,2])if(q.tyres[j+1]>0)close(q.tyres[j],0)
        for(let j=0;j<4;j++){
          crest[j]=Math.max(crest[j],q.tyres[j])
          const k=j<2?p.frontK:p.rearK
          const normal=.5*p.mass*g*(j<2?p.front:1-p.front)
          close(force[j],Math.max(0,normal+delta[j]*k))
          assert.ok(q.hubs[j]<.07&&q.hubs[j]>-.012)
        }
        peak=Math.max(peak,q.bank)
        lag=Math.max(lag,q.tyres[1]-q.hubs[1])
      }
      // Exact coincident timestamps, including the non-divisor 45 Hz.
      if(i%(hz/15)===0)out.push([s.v,q?.heave||0,q?.bank||0,s.pitchMotion,...force])
    }
    close(crest[0],.014);close(crest[2],.014)
    for(const j of [1,3])assert.ok(crest[j]>.038&&crest[j]<=.043)
    assert.ok(peak>.006&&peak<.02&&lag>.01&&lag<.025)
    assert.equal(s.roadRide,undefined)
    assert.equal(s.v,0)
    return out
  }
  const reference=drive(120)
  for(const hz of [30,45,60]){
    const result=drive(hz)
    for(const [i,row] of result.entries())for(const [j,value] of row.entries())
      close(value,reference[i][j],[.002,.00004,.00004,.00004][j]??30)
  }
})

test('a single raised corner shares the static load with its diagonal, with no residual pitch or roll moment',()=>{
  const net=makeNetwork(),{s:at,x}=gateHumps[0]
  for(const car of cars){
    const front=car.wb+car.rear-car.l*.5
    const l={net,freeDrive:true,start:net.get('ramp').pose(at-front,x-1.24),obstacles:[],session:{weather:'clear'}}
    const s=createState(l,car),p=suspensionFor(car),q=s.roadRide
    assert.equal(q.active,false)
    planar(q,car)
    close(q.tyres[1],.043)
    const weight=p.mass*g*Math.cos(s.pose.gradeAngle)*Math.cos(s.pose.bankAngle)
    for(let j=0;j<5;j++){
      step(s,l,car,{brake:1},.1)
      assert.equal(s.roadRide,q)
      const [fl,fr,rl,rr]=s.support.force
      close(fl+fr,p.front*weight)
      close(rl+rr,(1-p.front)*weight)
      close((fr-fl)*car.track+(rr-rl)*car.rearTrack,0)
      assert.ok(fr>fl+300&&rl>rr+300)
      for(let i=0;i<4;i++){
        const ks=(.5*p.mass*(i<2?p.front:1-p.front)-p.hub)*p.ride**2
        close(ks*(q.hubs[i]-q.z[i]),(q.tyres[i]-q.hubs[i])*(i<2?p.frontK:p.rearK))
      }
    }
  }
})

test('a static steering sweep changes the support at the edge of the hump without rolling or striking it',()=>{
  const net=makeNetwork(),{s:at,x}=gateHumps[0]
  const l={net,freeDrive:true,start:net.get('ramp').pose(at-seal.wb-seal.rear+seal.l/2-.18,x-1.24),
    obstacles:[],session:{weather:'clear'}}
  const s=createState(l,seal),pose={...s.pose},initial=s.roadRide.tyres[1]
  for(let i=0;i<120;i++)step(s,l,seal,{target:seal.lock,held:true},1/60)
  assert.equal(s.wheel,seal.lock)
  assert.equal(s.roadRide.steer,s.wheel)
  assert.ok(s.roadRide.tyres[1]>initial+.003)
  assert.deepEqual(s.pose,pose)
  assert.deepEqual(s.roll,four())
  assert.equal(s.roadHit,undefined)
})

test('after a small step the unforced seven-degree suspension only dissipates energy at 120 Hz',()=>{
  for(const car of cars){
    const p=suspensionFor(car)
    const energy=q=>q.z.reduce((sum,x,i)=>{
      const ms=.5*p.mass*(i<2?p.front:1-p.front)-p.hub
      return sum+.5*(ms*q.v[i]**2+p.hub*q.rates[i]**2+
        ms*p.ride**2*(q.hubs[i]-x)**2+(i<2?p.frontK:p.rearK)*q.hubs[i]**2)
    },0)
    let q=roadSuspension(p,{},car,null,[0,.012,0,0],four(),0)
    let e=energy(q)
    assert.ok(e>1)
    for(let i=0;i<300;i++){
      q=roadSuspension(p,{},car,q,four(),four(),1/120)
      planar(q,car)
      const next=energy(q)
      assert.ok(next<=e+1e-9)
      e=next
    }
    assert.equal(e,0)
    assert.equal(q.active,false)
  }
})

test('braking across a raised right wheel uses the remaining jounce travel before the crown reaches the tub',()=>{
  const net=makeNetwork(),{s:at,x}=gateHumps[0]
  // Conservative vertical travel from radial sections of the three
  // rendered front tubs, including the outer shoulder of the tyre.
  const clearance={sealdmi:.046,su7:.031,golf:.047}
  for(const car of cars){
    const l={net,freeDrive:true,start:net.get('ramp').pose(at-2.56,x-1.24),obstacles:[],session:{weather:'clear'}}
    const s={...createState(l,car),gear:'D',v:4.6,hold:false}
    let max=0
    for(let i=0;i<420;i++){
      step(s,l,car,{brake:.78,realistic:true,held:true},1/120)
      const q=s.roadRide
      if(!q)continue
      planar(q,car)
      const body=parkingBodyPose(s,{view:2})
      const front=(car.wb+car.rear-.5*car.l)*(body.gradeAngle-s.pose.gradeAngle)
      const right=.5*car.track*(body.bankAngle-s.pose.bankAngle)
      const travel=q.tyres[1]-s.support.delta[1]-q.heave-front-right
      max=Math.max(max,travel)
    }
    assert.ok(max>.024&&max<clearance[car.id],car.id+' '+max)
    assert.equal(s.v,0)
    assert.ok(!s.roadRide?.active)
  }
})
