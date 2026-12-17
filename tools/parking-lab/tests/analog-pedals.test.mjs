import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState, shiftGear, step} from '../src/physics/motor.js'

const empty={start:{x:0,z:0,yaw:0},obstacles:[]}
const max=7/3.6, idle=2.5/3.6
const fresh=(car,gear)=>({...createState(empty,car),gear})
const run=(s,car,input,seconds)=>{step(s,empty,car,input,seconds);return s}
const dist=s=>Math.hypot(s.pose.x,s.pose.z)
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} ≠ ${b}`)

for(const car of driverCars) for(const gear of ['D','R']){
  const sign=gear==='D'?1:-1
  test(`${car.id}/${gear}: positive accelerator demand is graded with and without creep`,()=>{
    for(const creep of [false,true]){
      const speeds=[],distances=[]
      for(const gas of [0,.1,.25,1]){
        const s=run(fresh(car,gear),car,{gas,creep},1)
        speeds.push(sign*s.v);distances.push(dist(s))
        assert.equal(s.hold,!gas)
        if(!gas)continue
        for(let i=0;i<5;i++)run(s,car,{gas,creep},1)
        close(sign*s.v,(creep?idle:0)+gas*(max-(creep?idle:0)))
      }
      for(let i=1;i<speeds.length;i++){
        assert.ok(speeds[i]>speeds[i-1]);assert.ok(distances[i]>distances[i-1])
      }
      close(speeds.at(-1),1.35);close(distances.at(-1),.675)
    }
  })
  test(`${car.id}/${gear}: service-brake dose grades stopping, overrides gas and holds at zero`,()=>{
    const stops=[]
    for(const brake of [.1,.25,1]){
      const moving=()=>Object.assign(fresh(car,gear),{hold:false,v:sign*max})
      const brakeOnly=run(moving(),car,{brake,creep:true},.2)
      const both=run(moving(),car,{gas:true,brake,creep:true},.2)
      assert.deepEqual(both,brakeOnly)
      const coasting=run(moving(),car,{creep:false},.2)
      assert.ok(Math.abs(both.v)<Math.abs(coasting.v))
      run(both,car,{gas:true,brake,creep:true},3)
      assert.equal(both.v,0);assert.equal(both.hold,true)
      stops.push(dist(both))
      close(dist(both),max*max/(2*(.9+brake*(3.4-.9))))
      const start={...both.pose}
      run(both,car,{creep:true},.2)
      assert.deepEqual(both.pose,start)
    }
    assert.ok(stops[0]>stops[1]&&stops[1]>stops[2]);close(stops[2],max*max/(2*3.4))
  })
  test(`${car.id}/${gear}: legacy endpoints and explicitly released creep mode are unchanged`,()=>{
    const a=fresh(car,gear),b=fresh(car,gear)
    for(const [gas,brake,creep,t] of [[true,false,true,.4],[false,false,true,.9],
      [true,false,true,2],[false,true,true,.2],[true,true,true,1],[false,false,false,1]]){
      run(a,car,{gas,brake,creep},t)
      run(b,car,{gas:Number(gas),brake:Number(brake),creep},t)
      assert.deepEqual(a,b)
    }
    const s=run(fresh(car,gear),car,{gas:.25,creep:true},.1)
    run(s,car,{creep:true},2);close(s.v,sign*idle)
    run(s,car,{creep:false},2);assert.equal(s.v,0);assert.ok(s.hold)
  })
}

test('inactive, invalid and clipped input cannot silently unlock Park; partial brake still cannot override gas',()=>{
  const car=driverCars[0]
  for(const value of [undefined,false,0,-.2,NaN,Infinity,-Infinity,'1',{},null]){
    const parked=fresh(car,'P')
    assert.match(shiftGear(parked,'D',false,value),/踩住刹车/);assert.equal(parked.gear,'P')
    const held=fresh(car,'R')
    run(held,car,{gas:value,creep:true},.5)
    assert.equal(held.v,0);assert.equal(dist(held),0);assert.equal(held.hold,true)
  }
  for(const gear of ['P','N']){
    const s=run(fresh(car,gear),car,{gas:.25,creep:true},2)
    assert.equal(s.v,0);assert.equal(dist(s),0)
  }
  const parked=fresh(car,'P')
  assert.match(shiftGear(parked,'D',.01,.25),/松开油门/)
  assert.equal(shiftGear(parked,'D',0,.25),undefined)
  run(parked,car,{gas:.25,brake:.0001,creep:true},.2)
  assert.equal(parked.hold,true);assert.equal(parked.v,0)
  assert.deepEqual(run(fresh(car,'R'),car,{gas:2},1),run(fresh(car,'R'),car,{gas:true},1))
})

test('light-input ramp and release preserve time-step invariance and do not decelerate faster than coasting',()=>{
  const car=driverCars.at(-1)
  for(const gear of ['D','R'])for(const creep of [true,false]){
    const state=()=>Object.assign(fresh(car,gear),{hold:false,v:(gear==='D'?1:-1)*max})
    const whole=run(state(),car,{gas:.25,creep},.25)
    const noGas=run(state(),car,{creep},.25)
    close(whole.v,noGas.v)
    const split=state()
    for(const [gas,brake,t] of [[.25,0,.25],[.1,0,.5],[0,.25,.5]]){
      if(gas!==.25)run(whole,car,{gas,brake,creep},t)
      for(let i=0;i<t*60;i++)run(split,car,{gas,brake,creep},1/60)
      close(whole.v,split.v);close(dist(whole),dist(split));close(whole.roll[0],split.roll[0])
    }
  }
})
