import {test} from 'node:test'
import assert from 'node:assert/strict'
import {earthGrid,mercatorOrigin,paintTiles,canUpdateTerrain,terrainBed} from '../src/render/earth-grid.js'
import {earthRadius} from '../src/sim/globe.js'
import {createFlight} from '../src/sim/flight.js'
import {worldView} from '../src/sim/world-view.js'
import {projection} from '../src/sim/regions.js'
import {rateLimit} from '../src/ui/route-panel.js'

test('terrain follows Earth curvature across the date line and clears the airport',()=>{
  const longitudes=[]
  const source={sample(lat,lon){longitudes.push(lon);return 130}}
  const p=mercatorOrigin(25,179.99)
  const {positions,indices}=earthGrid(p,410000,22000,20,source)
  assert.ok(longitudes.some(v=>v<0)&&longitudes.some(v=>v>0))
  assert.equal(indices.length,2400)
  assert.ok(Math.hypot(positions[660],positions[661]-130,positions[662])<1e-6)
  assert.ok(positions[1]<-20000)
  for(let i=0;i<positions.length;i+=3){
    const r=Math.hypot(positions[i],positions[i+1]+earthRadius,positions[i+2])
    assert.ok(Math.abs(r-earthRadius-130)<.01)
  }
  const {height}=earthGrid(p,410000,22000,20,source,{x:0,z:0})
  assert.equal(height[220],-65)
  assert.equal(height[0],130)
})

test('coarse images are drawn before children on both sides of the date line',()=>{
  const calls=[]
  const ctx={fillRect(){},drawImage(image,x){calls.push([image,x])}}
  const tiles=[{image:'right',x:0,y:4,z:3},{image:'left',x:7,y:4,z:3},{image:'parent',x:3,y:2,z:2}]
  paintTiles({width:1024,getContext:()=>ctx},tiles,mercatorOrigin(-1,180),300000)
  assert.deepEqual(calls.map(c=>c[0]),['parent','right','left'])
  assert.ok(calls[1][1]>511&&calls[2][1]<0)
})

test('cross-airport inspection stays near the plane and handover restricts acceleration',()=>{
  const a=createFlight('circuit',{route:true})
  Object.assign(a,{x:714000,s:1312000,h:10660,grounded:false})
  const cam=worldView(a,null,{proj:projection(a.region),surface:()=>0})
  cam.step(.1,{ahead:1,across:1})
  assert.ok(Math.hypot(cam.state.x-a.x,cam.state.s-a.s)<50)
  a.journey.auto=true
  assert.equal(rateLimit(a),128)
  a.journey.auto=false
  assert.equal(rateLimit(a),16)
  a.journey.auto=true
  a.route.remaining=90000
  assert.equal(rateLimit(a),16)
  assert.equal(rateLimit(createFlight('circuit')),16)
})

test('late terrain cannot rise through a low aircraft and the airport transition is shared',()=>{
  const a=createFlight('circuit',{route:true})
  const low={sample:()=>35},high={sample:()=>600}
  Object.assign(a,{x:20000,s:0,h:180})
  assert.equal(canUpdateTerrain(a,low,high),false)
  assert.equal(canUpdateTerrain(a,high,low),false)
  a.h=1200
  assert.equal(canUpdateTerrain(a,low,high),true)
  const field=mercatorOrigin(32,119)
  for(const d of [0,9000,12000,15000,20000]){
    const {height}=earthGrid(field,410000,22000,4,high,{x:d,z:0})
    assert.equal(height[12],terrainBed(600,d))
  }
})
