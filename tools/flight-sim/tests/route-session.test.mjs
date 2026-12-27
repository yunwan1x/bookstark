import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clock,createFlight} from '../src/sim/flight.js'
import {routePanel,routeReadings,terrainStatus,rateLimit} from '../src/ui/route-panel.js'
import {flightLogger} from '../src/ui/preferences.js'
import {feet} from '../src/sim/aero.js'
import {regions,rad} from '../src/sim/regions.js'
import {worldView} from '../src/sim/world-view.js'
import {earthGrid,mercatorOrigin} from '../src/render/earth-grid.js'

test('a slow frame is rescaled within one physical step on the approach and on loss of assistance',()=>{
  for(const expected of [0,1,16]){
    const a=createFlight('circuit',{route:true})
    a.journey.auto=true
    const integrate=clock()
    let steps=0
    integrate(.25,()=>{
      if(++steps===960){
        a.route.remaining=89999
        if(expected===1)a.journey.auto=false
        if(!expected)a.ended='结束'
      }
    },128,()=>a.ended?0:a.journey.auto?rateLimit(a):1)
    assert.equal(steps,960+Math.floor(.1875*120*expected))
    integrate(0,()=>steps++)
    assert.equal(steps,960+Math.floor(.1875*120*expected))
  }
})

test('estimate disappears while parked or moving away, and readouts use actual track',()=>{
  const a=createFlight('circuit',{route:true})
  assert.equal(routeReadings(a).eta,'—')
  a.grounded=false
  a.vs=240
  let info=routeReadings(a)
  assert.match(info.eta,/3 小时 \d\d 分/)
  assert.match(info.track,/071°T/)
  assert.equal(info.speed,'864 km/h')
  a.vs=-240
  assert.equal(routeReadings(a).eta,'—')
  a.touch={}
  assert.equal(routeReadings(a).eta,'已着陆')
  assert.equal(routeReadings(a).fraction,1)
})

test('close and reopen keeps one chart, resetting a flight releases it even while paused',()=>{
  const elements={},$=id=>elements[id]??={hidden:true,setAttribute(){}}
  let opened=0,disposed=0,draws=0
  const chart=routePanel($,()=>{
    opened++
    const draw=async()=>{draws++}
    draw.dispose=()=>{disposed++}
    return draw
  })
  const a=createFlight('circuit',{route:true})
  chart.draw(a,null,false)
  $('routeToggle').onclick()
  chart.draw(a,null,false)
  assert.ok(chart.close())
  $('routeToggle').onclick()
  chart.draw(a,null,false)
  assert.equal(opened,1)
  assert.equal(draws,2)
  assert.equal(disposed,0)
  chart.draw(a,null,true)
  assert.ok(!chart.close())
  chart.reset()
  assert.equal(disposed,1)
  assert.ok($('routeCard').hidden)
})

test('terrain indicators reflect current coverage and blacklist, not earlier successes',()=>{
  const state={loaded:100,cached:3,online:true,available:18,fromCache:4}
  assert.match(terrainStatus(state),/18 · 缓存 4/)
  assert.match(terrainStatus({...state,online:false}),/离线缓存 18/)
  assert.match(terrainStatus({...state,unavailable:4,pending:1}),/部分回退/)
  assert.match(terrainStatus({...state,backoff:true,available:0}),/回退内置/)
  assert.equal(terrainStatus({online:false}),'内置地景')
})

test('summary uses MSL across the frame change and preserves legacy relative circuit heights',()=>{
  const logs=[],save=flightLogger(logs,()=>{})
  const a=createFlight('circuit',{route:true})
  for(const region of [regions.hk,regions.tokyo]){
    a.time+=5
    a.region=region
    a.maxHeight=35000/feet-region.elevation
    save(a)
    assert.equal(logs[0].height,35000)
  }
  const local=createFlight('circuit')
  Object.assign(local,{maxHeight:200,time:5})
  save(local)
  assert.equal(logs[0].height,Math.round(200*feet))
})

test('inspection uses its own elevation for terrain clearance while the aircraft is paused',()=>{
  const a=createFlight('circuit',{route:true})
  const camera=worldView(a,null,{surface:()=>15,cameraSurface:()=>840,proj:{uv:()=>[0,0]}})
  camera.locate(100,500)
  assert.equal(camera.state.y,840)
  assert.equal(a.h,0)
})

test('rebuilding the spherical grid in place does not drift at the date line or overwrite indices',()=>{
  const n=40
  const elevation=(lat,lon)=>300+80*Math.sin(lat*rad)+60*Math.cos(lon*rad)
  const sampleUV=(u,v)=>elevation(Math.atan(Math.sinh(Math.PI*(1-2*v)))/rad,(u-.5)*360)
  let buffer,ids
  for(const lon of [110,174,179.9,-179,134]){
    const args=[mercatorOrigin(31.2,lon),410000,16895,n]
    const reference=earthGrid(...args,{sample:elevation})
    const grid=earthGrid(...args,{sampleUV},null,buffer)
    if(buffer){
      assert.equal(buffer,grid)
      assert.equal(ids,grid.indices)
    }
    ids=grid.indices
    buffer=grid
    for(const key of ['positions','indices','height','uv'])assert.deepEqual(grid[key],reference[key])
  }
})
