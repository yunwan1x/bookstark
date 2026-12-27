import test from 'node:test'
import assert from 'node:assert/strict'
import {regions} from '../src/sim/regions.js'
import {firstHall} from '../src/sim/walk.js'
import {apronX,canChangeStand,canReachStand,exitIndex,lane,linkAt,noseArmFor,
  onPavement,radius,routePoint,sideOf,stands,taxiLines,taxiRoute} from '../src/sim/taxiways.js'

for(const region of Object.values(regions))for(const model of ['b748','a380']){
  const side=sideOf(region)
  test(region.airport+' '+model+' stand geometry, lead-in tracks and exits',()=>{
    const a={region,model,yaw:0,s:250,vx:0,vs:6,ground:{}}
    const tracks=taxiLines(region,a).slice(-stands.length)
    assert.ok(stands.length>=6)
    assert.deepEqual(stands.slice(0,2).map(p=>p.s),[226,366])
    // Allow space for a 66 m curb projection and the parked jets facing it.
    assert.ok(firstHall(region)-stands.at(-1).s>=66+100)
    for(const [i,{s,id}] of stands.entries()){
      assert.equal(id,'P'+(i+1))
      if(i)assert.ok(s-stands[i-1].s>=90)
      const stop=[side*(apronX+noseArmFor(a)),s],push=[side*lane,s+radius]
      assert.deepEqual(tracks[i][0],push)
      assert.deepEqual(tracks[i].at(-1),stop)
      for(const [x,z] of tracks[i])assert.ok(onPavement(region,x,z))
      assert.ok(!onPavement(region,-stop[0],s))
      a.ground.stand=i
      const exit=exitIndex(a)
      assert.ok(canReachStand(a,exit,i))
      if(i<2)assert.equal(exit,1)
      if(exit>1)assert.ok(!canReachStand(a,exit-1,i))
      const inbound=taxiRoute(a,true,exit,i)
      assert.deepEqual(inbound.at(-1),stop)
      for(const [x,z] of inbound)assert.ok(onPavement(region,x,z))
      const outbound=taxiRoute({...a,yaw:Math.PI},false,0,i)
      const hit=routePoint(outbound,...push)
      assert.ok(Math.hypot(hit.px-push[0],hit.ps-push[1])<1e-6)
      assert.equal(Math.cos(hit.heading),-1)
    }
  })
  test(region.airport+' '+model+' stand changes respect the committed exit and both turns',()=>{
    const a={region,model,grounded:true,x:side*lane,yaw:Math.PI,ground:{afterLanding:true,exit:1,stand:0}}
    a.s=linkAt(region,1,side)-radius+noseArmFor(a)
    assert.ok(canChangeStand(a,1))
    assert.ok(!canChangeStand(a,5))
    a.ground.stand=5
    assert.ok(canChangeStand(a,0)) // recovery after an early manual exit
    a.ground.exit=2
    a.s=stands[5].s+radius+6+noseArmFor(a)
    assert.ok(canChangeStand(a,1))
    a.s-=2
    assert.ok(!canChangeStand(a))
    a.ground.stand=0
    assert.ok(!canChangeStand(a,5))
    assert.ok(canChangeStand(a,1))
    a.ground.afterLanding=false
    assert.ok(!canChangeStand(a))
  })
}
