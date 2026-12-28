import {test} from 'node:test'
import assert from 'node:assert/strict'
import {launchFlight} from '../src/ui/preferences.js'
import {createFlight} from '../src/sim/flight.js'
import {worldView,worldPin} from '../src/sim/world-view.js'
import {earthRadius as R,localToGeo,geoToLocal,inverse} from '../src/sim/globe.js'
import {tangentBasis,sunVector,halfWidth,globeRange,maxRange,surfacePoint} from '../src/sim/orbit.js'
import {mapWindow,patchPosition} from '../src/render/orbit-map.js'
import {projection} from '../src/sim/regions.js'

function view(flight=createFlight('circuit')){
  return worldView(flight,null,{proj:projection(flight.region),surface:()=>0})
}
const near=(a,b,delta=1e-6)=>assert.ok(Math.abs(a-b)<delta,a+' and '+b+' differ')
test('the globe fits between both screen edges in landscape, portrait and square viewports',()=>{
  for(const aspect of [.32,.45,.63,1,1.76,2.39]){
    const range=globeRange(aspect)
    const diameter=R/Math.sqrt(range*(range+2*R))/halfWidth
    assert.ok(diameter/Math.min(aspect,1)>.68)
    assert.ok(diameter/Math.min(aspect,1)<.80)
    const cam=view()
    cam.preset('earth',aspect)
    near(cam.pose().range,range)
    near(cam.pose().dip,Math.PI/2)
    near(cam.pose().heading%360,0)
  }
})

for(const route of [false,true]){
  test((route?'airborne route':'airport')+' orbital zoom is reversible, respects the aircraft, and crosses both former ceilings',()=>{
    const a=createFlight('circuit',{route})
    if(route)Object.assign(a,{s:1200000,x:387000,h:10670,grounded:false})
    const cam=view(a),snapshot=structuredClone(a)
    cam.preset('plane')
    const before=cam.pose()
    let last=0,partial=0
    for(let i=0;i<200;i++){
      cam.zoom(1.08)
      const p=cam.pose()
      if(p.mix>0&&p.mix<1)partial++
      assert.ok(Number.isFinite(p.altitude)&&p.altitude>=last)
      last=p.altitude
      const pin=worldPin(p,cam.state.plane,1.65)
      near(pin.u,.5)
      near(pin.v,.5)
    }
    assert.ok(partial>=10)
    near(cam.pose().range,maxRange)
    cam.zoom(before.range/cam.state.range)
    near(cam.pose().y,before.y)
    near(cam.pose().x,before.x)
    near(cam.pose().dip,before.dip)
    for(let i=0;i<120;i++)cam.step(.1,{lift:1,run:true})
    near(cam.pose().range,maxRange)
    cam.visit(-33.8,151)
    cam.preset('plane')
    assert.deepEqual(cam.pose(),before)
    assert.deepEqual(a,snapshot)
  })
}
test('geographic picking round-trips through the tangent and view transforms, sky and backside have no marker',()=>{
  const cam=view(),aspect=1.7
  for(const [lat,lon] of [[0,0],[22,113.9],[80,-179.95],[-89,179.7],[90,30]]){
    cam.visit(lat,lon,globeRange(aspect))
    cam.rotate(.87,0)
    const p=cam.pose()
    for(const [u,v] of [[.5,.5],[.6,.38],[.38,.71]]){
      const fix=surfacePoint(p,u,v,aspect)
      const local=geoToLocal(p.region,fix.lat,fix.lon)
      const pin=worldPin(p,{...local,y:-p.region.elevation},aspect)
      near(pin.u,u);near(pin.v,v)
    }
    assert.equal(surfacePoint(p,.01,.01,aspect),null)
    assert.equal(worldPin(p,{...geoToLocal(p.region,-lat,lon+180),y:0},aspect),null)
    cam.aim(0,0,aspect)
    near(cam.pose().range,p.range)
    const hit=surfacePoint(p,.57,.52,aspect)
    cam.aim(.57,.52,aspect)
    near(cam.pose().fix.lat,hit.lat)
    near(cam.pose().fix.lon,hit.lon)
  }
})
test('panning crosses both the antimeridian and poles without clamping or flipping direction on the next step',()=>{
  const cam=view()
  cam.visit(0,179.95,320000)
  cam.step(.1,{across:1})
  assert.ok(cam.pose().fix.lon< -179)
  for(const lat of [-89.98,89.98]){
    cam.visit(lat,20,390000)
    const heights=[]
    for(let i=0;i<4;i++){
      cam.step(.1,{ahead:Math.sign(lat)})
      heights.push(Math.abs(cam.pose().fix.lat))
    }
    assert.ok(heights.every((n,i)=>!i||n<heights[i-1]))
    const {region,fix}=cam.pose(),loc=localToGeo(region,cam.state.x,cam.state.s)
    near(inverse(fix.lat,fix.lon,loc.lat,loc.lon).distance,0)
  }
})
test('local tile sampling wraps the Pacific smoothly and the sun stays in the Earth frame',()=>{
  const c=mapWindow({lat:13,lon:179.999},29000)
  const {x,y}=patchPosition(c,{lat:13,lon:-179.999})
  near(y,.5)
  assert.ok(x>.5&&x<.51)
  const origin={lat:22.32,lon:113.97}
  const up=tangentBasis(origin.lat,origin.lon).slice(3,6)
  const dot=period=>sunVector(origin,period).reduce((s,n,i)=>s+n*up[i],0)
  assert.ok(dot('day')>.5)
  near(dot('sunset'),0)
  assert.ok(dot('night')<-.4)
})
test('observation respects explicit network opt-in on airport and route launches',()=>{
  for(const route of [false,true]){
    for(const onlineTerrain of [false,true,'true',undefined]){
      const {a}=launchFlight({id:'circuit',weather:'day',wind:0,crosswind:0,route,onlineTerrain})
      assert.equal(!!a.launch.onlineTerrain,onlineTerrain===true)
    }
  }
})

test('offline centre imagery and online detail have progressively finer footprints',async()=>{
  const {places}=await import('../src/sim/places.js')
  const {imageResolution}=await import('../src/render/orbit-map.js')
  const {tileXY}=await import('../src/render/geo-source.js')
  for(const place of places){
    const block=imageResolution(place,[])
    const district=imageResolution({...place,lon:place.lon+.1},[])
    const [x,y]=tileXY(place.lat,place.lon,14).map(Math.floor)
    const live=imageResolution(place,[{x,y,z:14}])
    near(block,.25*district)
    near(live,.5*block)
  }
  assert.ok(imageResolution({lat:88,lon:21},[])>9000)
})
