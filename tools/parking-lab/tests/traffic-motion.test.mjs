import assert from 'node:assert/strict'
import {test} from 'node:test'
import {driverCars} from '../src/controls/drivers.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {start,step} from '../src/scenes/city/drive.js'
import {vehicleStream} from '../src/scenes/city/flow.js'

// Use the production lane queues. A cruise control override on the left
// starts with little relative speed but rapidly consumes the braking room.
for(const car of driverCars)test(car.id+' emergency stop propagates to a held queue and the same follower restarts',()=>{
  const sim=createHighway(car)
  for(let i=0;i<42;i++)sim.tick(1)
  const e=sim.ego,back=sim.traffic.find(c=>c.id===1)
  const gap=()=>e.s-back.s-(e.l+back.l)/2
  assert.ok(e.v>28&&Math.abs(e.v-back.v)<1&&gap()>60&&gap()<90)
  sim.setInput({brake:true})
  let stopped=false,peak=0
  for(let i=0;i<165;i++){
    sim.tick(.1)
    peak=Math.max(peak,-back.a)
    if(back.v<.01)stopped=true
    if(stopped){
      assert.ok(back.v<.01&&back.brake)
      assert.ok(gap()>4.6&&gap()<5.4)
    }
    assert.ok(gap()>4.6)
  }
  assert.ok(stopped&&peak>2.55&&peak<=7.2)
  assert.equal(sim.contactCount,0)
  sim.setInput({gas:true})
  sim.tick(4)
  assert.ok(back.v>1&&!back.brake&&gap()>4.6)
})

test('replenishing a motorway lane honours a pass even as it recedes from a parked camera',()=>{
  const sim=createHighway(driverCars.find(c=>c.id==='sealdmi'))
  for(let i=0;i<236;i++)sim.tick(1)
  sim.setInput({brake:true})
  let pass=false
  for(let i=0;i<300;i++){
    sim.tick(.1)
    for(const c of sim.traffic){
      if(!c.signal||c.s-sim.ego.s<395)continue
      pass=true
      for(const other of sim.traffic)if(other.lane===c.lane+c.signal)
        assert.ok(Math.abs(c.s-other.s)-(c.l+other.l)/2>40)
    }
    assert.equal(sim.contactCount,0)
  }
  assert.ok(pass)
})

test('the signal queue opens without alternating acceleration and brake lamps on successive frames',()=>{
  const q=start(2,true),seen=new Map()
  let waiting=0,rolling=0
  for(let i=0;i<22000&&q.s<2050;i++){
    step(q)
    if(q.s<1330)continue
    for(const c of q.platoon){
      if(c.s<q.s-110||c.s>q.s+240)continue
      let last=seen.get(c.id)
      if(!last||last.frame!==i-1){
        last={flip:-Infinity}
        seen.set(c.id,last)
      }else{
        if(c.brake!==last.brake){
          assert.ok(i-last.flip>6,'short brake pulse on '+c.id+' near '+q.s)
          last.flip=i
        }
        // The fifth follower used to accelerate then brake repeatedly
        // despite a clear, steadily opening lane after the signal.
        if(c.id===505&&q.s>=1851&&q.s<=1880){
          assert.ok(!c.brake&&c.v>=last.v-1e-6&&c.v>9)
          rolling++
        }
      }
      if(c.id===505&&q.s>1740&&q.s<1760&&c.v===0&&c.brake)waiting++
      last.brake=c.brake;last.frame=i;last.v=c.v
    }
  }
  assert.ok(q.s>=2050&&waiting>60&&rolling>60)
})

test('Mingzhu Road traffic brakes, follows the turn and resumes behind the same car',()=>{
  const q=start()
  q.s=509
  let last=new Map(),waiting=false,release=false
  const turning=new Set()
  for(let i=0;i<480;i++){
    q.t=i*.1
    if(i===30)q.starts.stop=q.t
    const now=new Map()
    for(const c of vehicleStream(q)){
      if(c.id<21||c.id>84||c.s>595)continue
      const old=last.get(c.id)
      if(old){
        assert.ok(Math.abs(c.v-old.v)<.6)
        assert.ok(Math.abs(c.steerCurve-old.steerCurve)<.026)
        assert.ok(Math.abs((c.travel-old.travel)*10-(c.v+old.v)/2)<.32)
        if(old.v===0&&c.v>0)release=true
      }
      if(c.v===0&&c.brake)waiting=true
      if(c.steerCurve>.07&&c.yaw>3.2){
        assert.ok(c.v<=5.41&&c.steerCurve*c.v*c.v<3.1)
        assert.ok(c.signal===1&&c.turnTravel===c.yaw)
        turning.add(c.type)
      }
      now.set(c.id,c)
    }
    last=now
  }
  assert.ok(waiting&&release)
  assert.deepEqual(turning,new Set(['car','truck']))
})

test('oncoming bridge cars and side-street traffic accelerate from a braked standstill',()=>{
  for(const [at,key,id] of [[448,'stop',461],[4388,'side',466],[4748,'passing',17],[4855,'narrow',5],[5284,'priority',6]]){
    const q=start(16)
    q.s=at
    q.starts[key]=0
    let last
    for(let i=0;i<=40;i++){
      q.t=i*.1
      const v=vehicleStream(q).find(c=>c.id===id)
      if(!i)assert.ok(v.v===0&&v.brake)
      if(last){
        assert.ok(v.v>=last.v&&v.v-last.v<.4&&!v.brake)
        assert.ok(Math.abs((v.travel-last.travel)*10-(last.v+v.v)/2)<.05)
      }
      last=v
    }
    assert.ok(last.v>6)
  }
})

test('the departing bus steers left then right, and the curved viaduct maintains the indicated road speed',()=>{
  const q=start(8)
  const coach=u=>{
    q.s=u-8
    q.coachS=u
    return vehicleStream(q).find(c=>c.id===482)
  }
  assert.ok(coach(1006).steerCurve<0&&coach(1018).steerCurve>0)
  assert.ok(Math.abs(coach(1338).steerCurve-1/16.2)<.0001)
  assert.equal(coach(1360).steerCurve,0)
  const c=q.platoon[0]
  c.v=21.58
  const sample=s=>{
    c.s=s
    q.s=s-100
    return vehicleStream(q).find(v=>v.id===c.id+1)
  }
  for(const s of [3930,4085,4235,4347]){
    const a=sample(s),b=sample(s+c.v*.05)
    assert.ok(Math.abs(Math.hypot(b.x-a.x,b.y-a.y,b.z-a.z)/.05-c.v)<.015)
    assert.ok(a.steerCurve<0&&Math.abs((b.yaw-a.yaw)/(c.v*.05)-a.steerCurve)<.00003)
  }
})
