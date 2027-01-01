import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {stepGlass,rainExposure,glassDrift} from '../src/sim/rain.js'
import {rainPaths} from '../src/render/rain.js'
import {build} from 'esbuild'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {advanceWipers,wiperDrive,sweepBefore} from '../src/sim/wipers.js'
import {streakMask} from '../src/render/rain-streak.js'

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

test('outside the shower no sliding bead respawns, even after a seat or save change',()=>{
  const a=createFlight('takeoff',{model:'a380',wet:true}),d=a.system.instruments
  const tracks=rainPaths()
  d.windowHeat=false
  a.h=3800
  a.air.q=0
  let previous
  for(let i=0;i<=270;i++){
    if(i)stepGlass(a,1/60)
    const t=6+i/60
    tracks.update(t,0,1,d.rainFilm,0,d.rainGap)
    const now=tracks.beads.filter((v,j)=>j%4===3)
    if(previous)for(let j=0;j<now.length;j++)assert.ok(now[j]<=previous[j]+1e-6)
    if(i===94){
      const old=JSON.parse(JSON.stringify(d)),other=rainPaths()
      other.update(t,0,1,old.rainFilm,0,old.rainGap)
      assert.deepEqual(other.beads,tracks.beads)
      assert.ok(now.some(v=>v>0))
    }
    previous=now
  }
  assert.ok(d.rainFilm>.3)
  assert.ok(previous.every(x=>x===0))
  a.h=400
  stepGlass(a,1)
  assert.equal(d.rainGap,0)
  tracks.update(11.5,0,1,d.rainFilm,0,d.rainGap)
  assert.ok(tracks.beads.some((v,i)=>i%4===3&&v>.1))
})

function interrupted(seconds=4.5){
  const a=createFlight('takeoff',{model:'a380',wet:true}),d=a.system.instruments
  a.time=6
  d.windowHeat=false
  a.air.q=0
  const tracks=rainPaths()
  const at=(h,dt)=>{
    a.h=h
    stepGlass(a,dt)
    a.time+=dt
    tracks.update(a.time,0,1,d.rainFilm,0,d.rainGap)
    return tracks.beads.filter((v,j)=>j%4===3)
  }
  at(3800,seconds)
  return {a,d,tracks,at}
}
const visible=alpha=>alpha.filter(a=>a>0).length
test('a trace of water cannot restart a pane of spent tracks in one tick',t=>{
  const {d,at}=interrupted()
  assert.ok(d.rainFilm>.5&&d.rainGap>=4.4)
  const edge=at(3599,1/120)
  assert.equal(visible(edge),0)
  assert.ok(d.rainGap.dose>0&&d.rainGap.dose<1e-8)
  const first=at(400,1/120),building=at(400,.065),wet=at(400,.95)
  t.diagnostic(JSON.stringify({edge:visible(edge),first:visible(first),building:visible(building),wet:visible(wet)}))
  assert.ok(visible(first)<5)
  assert.ok(visible(first)<visible(building)&&visible(building)<visible(wet))
  assert.ok(visible(wet)>200)
  assert.equal(d.rainGap,0)
})

test('a brief interruption preserves attached beads without feeding dry tracks',()=>{
  const {d,at}=interrupted(.36)
  const before=at(3800,0)
  const edge=at(3599,1/120)
  assert.ok(visible(before)>100)
  for(let i=0;i<before.length;i++){
    if(!before[i])assert.equal(edge[i],0)
    assert.ok(edge[i]<=before[i]+1e-6)
    if(before[i]>.1)assert.ok(edge[i]>.07)
  }
  const snapshot=JSON.stringify(d.rainGap)
  assert.deepEqual(at(400,0),edge)
  assert.equal(JSON.stringify(d.rainGap),snapshot)
  let previous=at(2400,.2)
  for(let i=0;i<266;i++){
    const alpha=at(4000,1/60)
    for(let j=0;j<alpha.length;j++)assert.ok(alpha[j]<=previous[j]+1e-6)
    previous=alpha
  }
  assert.equal(visible(previous),0)
})

test('mixed water supply is bounded, survives old saves and is independent of replay step size',()=>{
  const fine=interrupted(),coarse=interrupted()
  assert.equal(typeof fine.d.rainGap,'number')
  let frames
  for(const [h,count] of [[3599,1],[2400,185],[4200,62],[1830,92],[3100,442],[1270,39]]){
    for(let i=0;i<count;i++)frames=fine.at(h,1/120)
    const fast=coarse.at(h,count/120)
    for(let j=0;j<frames.length;j++)assert.ok(Math.abs(frames[j]-fast[j])<1e-6)
    const restored=JSON.parse(JSON.stringify(fine.d)),other=rainPaths()
    other.update(fine.a.time,0,1,restored.rainFilm,0,restored.rainGap)
    assert.deepEqual(other.beads,fine.tracks.beads)
    assert.ok(restored.rainGap.history.length<=530)
  }
  const history=fine.d.rainGap.history
  fine.at(2400,80)
  assert.equal(fine.d.rainGap.history,history)
  assert.equal(history.length,530)
  assert.ok(fine.tracks.beads.every(Number.isFinite))
})

test('a moving bead cannot cross a swept angular or radial edge and reappear in the same life',()=>{
  const drive=wiperDrive(),s={bus:true,instruments:{wiperL:2}}
  const lens=[[836,255.5,100,250,1]]
  advanceWipers(drive,s,.73,0)
  s.bus=false
  advanceWipers(drive,s,1,0)
  const alpha=(dx,dy,x=165,y=50,age=.65)=>streakMask({x:-x,y,dx:-dx,dy,age,period:3.5},lens,drive,0,1,.12)
  assert.equal(alpha(0,0),0)
  assert.equal(alpha(0,-90),0)
  assert.equal(alpha(130,0),0)
  assert.equal(alpha(-110,0),0)
  assert.equal(alpha(130,-55,261,25),1)
  assert.equal(alpha(-30,-2,74,7),1)
  // A later generation outside the fan does not inherit the old strike.
  assert.equal(alpha(10,-3,272,-18,.01),1)
  // The fine film may recover; the struck bead must not.
  advanceWipers(drive,s,2.45,1)
  assert.equal(streakMask({x:-165,y:52,dx:-122,dy:0,age:.98,period:4.4},lens,drive,0,1,.12),0)
})

test('the fast return stroke cannot overwrite a strike before a bead left the fan',t=>{
  const lens=[[836,255.5,100,250,1]],s={bus:true,instruments:{wiperL:3}}
  for(const rain of [0,1]){
    const drive=wiperDrive()
    const mask=(angular,d=drive)=>{
      const age=(1.2+d.time)/3.5,slide=age*(.28+.72*age)
      const bead=angular?{x:-200,y:51,dx:0,dy:-190*slide}:{x:-205,y:50,dx:-160*slide,dy:0}
      return streakMask({...bead,age,period:3.5},lens,d,0,1,.12)
    }
    advanceWipers(drive,s,.415,rain)
    const outward=drive.motors[0].wiped[19]
    for(const angular of [false,true])assert.equal(mask(angular),0)
    advanceWipers(drive,s,.415,rain)
    const saved=JSON.parse(JSON.stringify(drive)),left=saved.motors[0]
    assert.ok(outward<.12&&left.wiped[19]>.7)
    assert.ok(Math.abs(sweepBefore(left,19,.415)-outward)<1e-9)
    for(const angular of [false,true])assert.equal(mask(angular,saved),0)
    t.diagnostic(JSON.stringify({rain,outward,returning:left.wiped[19],history:left.spans}))
    // A legacy snapshot only has the second pass. Both trajectories
    // had already left by then, so this pass alone cannot explain the hit.
    delete left.spans
    for(const angular of [false,true])assert.equal(mask(angular,saved),1)
    for(let i=0;i<1200;i++)advanceWipers(drive,s,1/120,rain)
    assert.equal(drive.motors[0].spans.length,4)
  }
})

test('compact stroke records split at power and speed changes, with a hard size limit',()=>{
  const drive=wiperDrive(),s={bus:true,instruments:{wiperL:3}}
  advanceWipers(drive,s,.2,0)
  const m=drive.motors[0],original=m.wiped[19]
  s.bus=false
  advanceWipers(drive,s,.4,0)
  s.bus=true
  s.instruments.wiperL=2
  advanceWipers(drive,s,1.31,0)
  assert.equal(m.spans.length,8)
  assert.ok(Math.abs(sweepBefore(m,19,.6)-original)<1e-9)
  for(let i=0;i<150;i++){
    s.instruments.wiperL=2+(i%2)
    advanceWipers(drive,s,.015,0)
  }
  assert.ok(m.spans.length<=64)
  assert.deepEqual(JSON.parse(JSON.stringify(drive)),drive)
})

test('a dry crossing with crosswind does not revive wiped tracks after a camera change or replay',async t=>{
  const root=fileURLToPath(new URL('..',import.meta.url))
  const bundle=await build({
    stdin:{contents:"export {sweepRain} from './src/render/wipers.js'",resolveDir:root},
    alias:{three:resolve(root,'../../static/vendor/three/0.185.1/three.module.min.js')},
    bundle:true,write:false,format:'esm',platform:'node',loader:{'.webp':'empty','.glb':'empty'}
  })
  const {sweepRain}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].contents).toString('base64'))
  const alpha=paths=>paths.beads.filter((_,j)=>j%4===3)
  let restored=0,revived=0,prior=0,brighter=0,checks=0
  for(const model of ['b748','a380'])for(const wide of [false,true]){
    for(const [q,wind] of [[0,-18],[0,18],[5400,-18],[5400,18]]){
      const a=createFlight('takeoff',{model,wet:true}),s=a.system,d=s.instruments
      Object.assign(a,{h:3900,time:6,crosswind:wind,yaw:0,vx:0})
      Object.assign(d,{wiperL:2,wiperR:2,windowHeat:false})
      a.air.q=q
      stepGlass(a,.73)
      a.time+=.73
      s.bus=false
      const paths=rainPaths(),old=rainPaths()
      delete old.swept // original centre-only coverage
      const lateral=glassDrift(a)
      let last,legacy
      for(let i=0;i<=220;i++){
        if(i){stepGlass(a,1/60);a.time+=1/60}
        paths.update(a.time,q,1,d.rainFilm,lateral,d.rainGap)
        old.update(a.time,q,1,d.rainFilm,lateral,d.rainGap)
        sweepRain(a,wide,paths)
        sweepRain(a,wide,old)
        const now=alpha(paths),before=alpha(old)
        if(last)for(let j=0;j<now.length;j++){
          checks++
          if(!last[j]&&now[j])revived++
          if(now[j]>last[j]+1e-6)brighter++
          if(!legacy[j]&&before[j])prior++
        }
        if(i===23||i===79){
          const flight={model,time:a.time,air:{q},system:JSON.parse(JSON.stringify(s))}
          const copy=rainPaths(),panel=flight.system.instruments
          copy.update(a.time,q,1,panel.rainFilm,lateral,panel.rainGap)
          sweepRain(flight,!wide,copy)
          sweepRain(flight,wide,copy)
          assert.deepEqual(copy.beads,paths.beads)
          assert.equal(sweepRain(a,wide,paths),false)
          restored++
        }
        last=now
        legacy=before
      }
      assert.equal(visible(last),0)
    }
  }
  t.diagnostic(JSON.stringify({checks,restored,prior,revived,brighter}))
  assert.ok(prior>10)
  assert.equal(revived,0)
  assert.equal(brighter,0)
})
