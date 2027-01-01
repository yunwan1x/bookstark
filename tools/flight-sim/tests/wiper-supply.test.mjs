import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createFlight} from '../src/sim/flight.js'
import {stepGlass} from '../src/sim/rain.js'
import {recovery,hasWiperTrail,park} from '../src/sim/wipers.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,`${a} != ${b}`)
function afterPass(model='b748'){
  const a=createFlight('takeoff',{model,wet:true}),s=a.system
  a.air.q=0
  Object.assign(s.instruments,{wiperL:2,windowHeat:false})
  stepGlass(a,.73) // LOW reaches the outer stop
  s.bus=false
  return a
}
function fraction(a,index=159,side=0){
  const drive=a.system.wiperDrive
  return recovery(drive.motors[side],index,drive,a.air.q)
}

for(const model of ['b748','a380']){
  test(model+' an unsupplied wiped strip stays clear while the remaining film drains',t=>{
    const a=afterPass(model),s=a.system,d=s.instruments,drive=s.wiperDrive
    const fixed=structuredClone(drive.motors),partial=fraction(a,20)
    assert.equal(fraction(a),0)
    assert.ok(partial>0&&partial<1)
    a.h=3600
    stepGlass(a,3)
    close(d.rainFilm,Math.exp(-.13*3))
    assert.deepEqual(drive.motors,fixed)
    assert.equal(fraction(a),0)
    assert.equal(fraction(a,159,1),1)
    close(fraction(a,20),partial)
    assert.ok(fraction(a,20)*d.rainFilm<partial)
    assert.ok(hasWiperTrail(drive))
    const previous=d.rainFilm*recovery(drive.motors[0],159,drive.time,0)
    t.diagnostic(JSON.stringify({model,secondsOutOfRain:3,previous,cleared:d.rainFilm*fraction(a),
      unswept:d.rainFilm*fraction(a,159,1),pressure:a.air.q,bus:s.bus}))
    assert.ok(previous>.67)

    // Save after a gap longer than the full-shower recovery time.
    const restored=s.wiperDrive=JSON.parse(JSON.stringify(drive))
    assert.deepEqual(restored,drive)
    a.air.q=9800
    stepGlass(a,0)
    assert.deepEqual(restored,drive)
    stepGlass(a,.5)
    assert.equal(fraction(a),0)
    close(fraction(a,20),partial)
    assert.ok(d.rainFilm<.52)
    a.h=0
    stepGlass(a,.6)
    assert.ok(fraction(a)>0&&fraction(a)<1)
    stepGlass(a,2.4)
    assert.equal(fraction(a),1)
    assert.equal(hasWiperTrail(restored),false)
    assert.deepEqual(restored.motors,fixed)
  })
}

test('only new rain supplies cleared samples, including under acceleration and on a dead bus',()=>{
  function collect(height,q){
    const a=afterPass()
    a.h=height
    a.air.q=q
    stepGlass(a,.72)
    const amount=fraction(a)
    // Changing pressure after the exposure cannot alter what was deposited.
    a.h=4500
    a.air.q=q?0:7200
    stepGlass(a,1)
    close(fraction(a),amount)
    return amount
  }
  const dry=collect(3600,7200),half=collect(2400,0),full=collect(0,0)
  assert.equal(dry,0)
  close(half,.15*.15*(3-2*.15))
  close(full,.3*.3*(3-2*.3))
  assert.ok(full<collect(0,3600))
})

test('a dried pane and dry motor operation leave no ghost streak when re-entering rain',()=>{
  const a=afterPass(),s=a.system
  a.h=4200
  stepGlass(a,60)
  assert.equal(s.instruments.rainFilm,0)
  assert.equal(hasWiperTrail(s.wiperDrive),false)
  s.bus=true
  s.instruments.wiperR=3
  stepGlass(a,.29)
  assert.ok(s.wiperDrive.motors[1].angle>park)
  s.bus=false
  a.h=500
  stepGlass(a,.5)
  assert.ok(s.instruments.rainFilm>.48)
  assert.equal(hasWiperTrail(s.wiperDrive),false)
  for(const side of [0,1])for(let i=0;i<160;i++)assert.equal(fraction(a,i,side),1)
})

test('active heat and airflow remove residual water without refilling a wiped strip',()=>{
  function remaining(q,heat,bus){
    const a=afterPass(),s=a.system
    s.instruments.wiperL=0
    s.bus=true
    stepGlass(a,.73) // return to park while still in rain
    const before=fraction(a,125)
    assert.ok(before>0&&before<1)
    a.h=3950
    a.air.q=q
    s.bus=bus
    s.instruments.windowHeat=heat
    stepGlass(a,3)
    close(fraction(a,125),before)
    assert.equal(fraction(a,0),0)
    return s.instruments.rainFilm*before
  }
  const still=remaining(0,false,true)
  close(remaining(0,true,false),still)
  assert.ok(remaining(0,true,true)<still)
  assert.ok(remaining(4800,false,true)<still)
})

test('sub-frame deposition at blade crossings agrees with fixed physics ticks',()=>{
  function run(count){
    const a=createFlight('takeoff',{wet:true})
    Object.assign(a.system.instruments,{wiperL:2,wiperR:3})
    for(const [height,q] of [[0,0],[2400,4100],[3700,6100],[1700,790]]){
      a.air.q=q
      a.h=height
      for(let i=0;i<count;i++)stepGlass(a,.6/count)
    }
    return a
  }
  const fast=run(1),fixed=run(72)
  close(fast.system.instruments.rainFilm,fixed.system.instruments.rainFilm)
  for(const side of [0,1])for(let i=0;i<160;i++)close(fraction(fast,i,side),fraction(fixed,i,side))
})

test('timestamp-only saved drives migrate without a new wipe or a water jump',()=>{
  const a=afterPass(),drive=a.system.wiperDrive
  delete drive.rainDose
  for(const m of drive.motors){delete m.doseAtWipe;delete m.lastDose}
  const old=structuredClone(drive)
  a.h=4200
  a.air.q=5900
  stepGlass(a,0)
  assert.deepEqual(drive,old)
  const expected=recovery(drive.motors[0],20,drive.time,a.air.q)
  close(fraction(a,20),expected)
  stepGlass(a,3)
  close(fraction(a,20),expected)
  assert.equal(fraction(a),0)
  assert.deepEqual(drive.motors[0].wiped,old.motors[0].wiped)
  assert.deepEqual(JSON.parse(JSON.stringify(drive)),drive)
})
