import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {stepGlass,rainExposure} from '../src/sim/rain.js'
import {rainPaths} from '../src/render/rain.js'

for(const model of ['b748','a380']){
  test(model+' wet runway remains wet above the liquid layer and rain returns on descent',()=>{
    const a=createFlight('cruise',{model,wet:true}),d=a.system.instruments
    assert.equal(d.rainFilm,0)
    for(let i=0;i<360;i++)step(a)
    assert.equal(d.rainFilm+d.mist,0)
    assert.ok(a.wet)
    assert.deepEqual([1200,2400,3600].map(h=>rainExposure({...a,h})),[1,.5,0])
    a.h=500
    stepGlass(a,0)
    assert.equal(d.rainFilm,0)
    stepGlass(a,.5)
    assert.ok(d.rainFilm>.48&&d.rainFilm<.50)
    stepGlass(a,6)
    assert.ok(d.rainFilm>.999)
    // After a dry, conditioned cruise the first few seconds of
    // precipitation wet the outer face, not the warm cabin face.
    assert.equal(d.mist,0)
    assert.ok(d.glassClimate.dew<d.glassClimate.edge)
    a.h=5000
    stepGlass(a,1)
    assert.ok(d.rainFilm>.4&&d.rainFilm<.8)
    stepGlass(a,30)
    assert.ok(d.rainFilm<.001&&d.mist<.001)
    assert.equal(createFlight('final',{model,wet:true}).system.instruments.rainFilm,1)
  })
}
test('pane drains faster with airflow and powered heat, while defog acts on the inside',()=>{
  const residual=(q,heat=false,bus=true,n=120)=>{
    const a=createFlight('final',{wet:true}),d=a.system.instruments
    a.h=5000
    a.air.q=q
    a.system.bus=bus
    d.windowHeat=heat
    for(let i=0;i<n;i++)stepGlass(a,1/n)
    return d.rainFilm
  }
  assert.ok(residual(0)>residual(10000))
  assert.ok(residual(0,true)<residual(0))
  assert.equal(residual(0,true,false),residual(0))
  assert.ok(Math.abs(residual(4800)-residual(4800,false,true,1))<1e-10)
  const a=createFlight('final',{wet:true}),d=a.system.instruments
  d.defog=true
  stepGlass(a,5)
  assert.equal(d.mist,0)
  assert.equal(d.rainFilm,1)
})
test('bead coverage fades progressively at fixed time and returns without respawning tracks',()=>{
  const path=rainPaths()
  const visible=film=>{
    path.update(5,400,1,film)
    return path.beads.filter((v,i)=>i%4===3&&v>0).length
  }
  const full=visible(1),snapshot=path.beads.slice()
  const medium=visible(.5)
  assert.ok(full>medium&&medium>visible(.2))
  assert.equal(visible(0),0)
  assert.equal(visible(1),full)
  assert.deepEqual(path.beads,snapshot)
})
