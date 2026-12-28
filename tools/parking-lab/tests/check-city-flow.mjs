// Optional longer stress run. One fixed observer keeps the urban district
// on the visible clock including all intersections. Skip the separate
// highway rows, whose much greater speeds need different event thresholds.
import assert from 'node:assert/strict'
import {makeNetwork} from '../src/scenes/free/network.js'
import {configureStreets} from '../src/scenes/free/streets.js'
import {addExpress} from '../src/scenes/free/express.js'
import {createTraffic} from '../src/scenes/free/traffic.js'
import {overlaps} from '../src/scenes/free/traffic-flow.js'

const dt=.05,seconds=Number(process.argv[2]??600)
assert.ok(seconds>=1&&Number.isFinite(seconds))
const seeds=process.argv.length>3?process.argv.slice(3).map(Number):[7,1,24]
for(const seed of seeds){
  const net=configureStreets(makeNetwork(addExpress),seed)
  const simulation=createTraffic(net,seed)
  simulation.highways.length=0
  const observer=net.get('garage').pose(12,16)
  const last=simulation.city.map(v=>({speed:v.v,moved:0}))
  let worst=0,stop=0,contact=0,jump=0,stuck=0,earliest
  for(let frame=1;frame<=Math.round(seconds/dt);frame++){
    simulation.update(observer,dt)
    for(let i=0;i<last.length;i++){
      const v=simulation.city[i],prev=last[i]
      const slowdown=prev.speed-v.v
      if(v.v>.01)prev.moved=frame
      const idle=frame-prev.moved
      const hit=v.near?.find(o=>overlaps(v,o,0))
      if(hit)contact++
      if(slowdown>.38)jump++
      if(idle===Math.round(100/dt))stuck++
      if(hit||slowdown>.38||idle>=100/dt)
        earliest??={frame,id:v.id,road:v.road?.id,local:v.local,other:hit?.id,slowdown,idle}
      worst=Math.max(worst,slowdown)
      stop=Math.max(stop,idle*dt)
      prev.speed=v.v
    }
  }
  const result={seed,vehicles:last.length,seconds,contact,jump,stuck,
    maxSpeedLoss:+worst.toFixed(5),maxStationarySeconds:+stop.toFixed(2),earliest}
  console.log(JSON.stringify(result))
  if(contact||jump||stuck||!last.length)process.exitCode=1
}
