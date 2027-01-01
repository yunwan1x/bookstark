import test from 'node:test'
import assert from 'node:assert/strict'
import {movePanel} from '../src/sim/panel.js'
import {walkState,walkStep,placeAt} from '../src/sim/walk.js'
import {sound} from '../src/ui/sound.js'
import {createFlight,step,secureAircraft} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'

function audioMock(t){
  const gains=[],oscillators=[],starts=[],sources=[]
  let ctx
  const param=()=>({
    value:1,
    setValueAtTime(value){this.value=value;this.target=value},
    setTargetAtTime(value){this.target=value},
    exponentialRampToValueAtTime(value){this.target=value}
  })
  const node=()=>({connect:n=>n,start(){},stop(time=0){this.until=time},frequency:param()})
  class Context {
    currentTime=0
    sampleRate=8
    createBuffer(){return {getChannelData:()=>new Float32Array(24)}}
    constructor(){ctx=this}
    createBufferSource(){
      const source=node()
      source.start=(...args)=>{
        if(args.length===3){starts.push(args[0]);sources.push(source)}
      }
      return source
    }
    createBiquadFilter=node
    createGain(){const gain=param();gains.push(gain);return {...node(),gain}}
    createOscillator(){const o=node();oscillators.push(o);return o}
  }
  globalThis.AudioContext=Context
  globalThis.window={AudioContext:Context}
  t.after(()=>{delete globalThis.AudioContext;delete globalThis.window})
  const audio=sound()
  audio.unlock()
  return {audio,gains,oscillators,starts,ctx,sources}
}

test('cold start and restart do not leak wind or engine noise',t=>{
  const {audio,gains}=audioMock(t)
  const [bus,wind,engine]=gains
  const a=createFlight('start')
  audio.update(a,true)
  assert.ok(bus.target>0&&gains.slice(1).every(g=>g.value===0))
  command(a,'startup')
  for(let i=0;i<13*120;i++)step(a)
  audio.update(a,true)
  assert.ok(engine.target>0&&gains[6].target>0)
  assert.ok(secureAircraft(a))
  audio.update(a,true)
  assert.ok(gains.slice(1).every(g=>g.target===0))
  const b=createFlight('cruise')
  audio.update(b,true)
  assert.ok(wind.value>0&&engine.value>0)
  audio.update(b,false)
  assert.equal(bus.target,0)
  audio.update(createFlight('start'),true)
  assert.ok(gains.slice(1).every(g=>g.value===0))
})

test('pause, power loss and restart stop cabin tones without replaying them',t=>{
  const {audio,oscillators}=audioMock(t)
  const a=createFlight('takeoff')
  command(a,'parking') // Keep the automatic belt sign off across power restoration.
  audio.update(a,true)
  for(const reason of ['pause','power','restart']){
    command(a,'call',0)
    audio.update(a,true)
    const tone=oscillators.at(-1),count=oscillators.length
    assert.ok(tone.until>0)
    if(reason==='power'){command(a,'battery');command(a,'gen')}
    audio.update(reason==='restart'?createFlight('start'):a,reason!=='pause')
    assert.equal(tone.until,0)
    if(reason==='power'){command(a,'battery');command(a,'gen')}
    audio.update(a,true)
    assert.equal(oscillators.length,count)
  }
})

test('restoring power with the automatic belt sign active sounds exactly one new tone',t=>{
  const {audio,oscillators}=audioMock(t)
  const a=createFlight('takeoff')
  audio.update(a,true)
  const before=oscillators.length
  command(a,'battery')
  command(a,'gen')
  audio.update(a,true)
  assert.equal(oscillators.length,before)
  command(a,'battery')
  audio.update(a,true)
  audio.update(a,true)
  assert.equal(oscillators.length,before+1)
})

test('airflow follows speed, engines and their wakes attenuate at an outside listener',t=>{
  const {audio,gains}=audioMock(t)
  const [bus,wind,engine,shaft]=gains
  const a=createFlight('bay')
  audio.update(a,true,'cockpit',30)
  const inside=engine.target,airflow=wind.target
  audio.update(a,true,'cockpit',350)
  assert.equal(engine.target,inside)
  audio.update(a,true,'external',60)
  const close=[wind.target,engine.target,shaft.target]
  audio.update(a,true,'external',300)
  assert.ok(wind.target<close[0]&&engine.target<close[1]&&shaft.target<close[2])
  audio.update(a,true,'terminal',30000)
  assert.ok(engine.target<inside*.01&&wind.target<airflow*.01)
  audio.update(a,false,'engine',18)
  assert.equal(bus.target,0)
  audio.update(a,true,'cockpit')
  assert.equal(engine.value,inside)
  audio.update(createFlight('cruise'),true,'cockpit')
  assert.ok(wind.target>airflow)
})

test('reverse rumble tracks deployed sleeves, engine spool and stow',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('final',{auto:true})
  for(let i=0;i<120*45;i++)step(a)
  audio.update(a,true)
  const reverse=gains[7]
  assert.equal(reverse.target,0)
  assert.equal(command(a,'reverse'),'')
  for(let i=0;i<120*3;i++)step(a)
  audio.update(a,true)
  const near=reverse.target
  assert.ok(near>0)
  audio.update(a,true,'terminal',3000)
  assert.ok(reverse.target<near*.1)
  command(a,'reverse')
  for(let i=0;i<120*8;i++)step(a)
  audio.update(a,true)
  assert.equal(reverse.target,0)
})

test('local receiver self-test obeys channel, monitor level and listener position',t=>{
  const {audio,oscillators}=audioMock(t)
  const a=createFlight(),d=a.system.instruments
  audio.update(a,true)
  const n=oscillators.length
  movePanel(a,'monitor')
  audio.update(a,true)
  assert.equal(oscillators.length,n+1)
  assert.equal(oscillators.at(-1).frequency.value,1050)
  movePanel(a,'radio1Swap')
  audio.update(a,true)
  assert.equal(oscillators.length,n+1)
  movePanel(a,'squelch')
  movePanel(a,'check')
  audio.update(a,true)
  assert.equal(oscillators.at(-1).type,'sawtooth')
  movePanel(a,'handset')
  audio.update(a,true,'external')
  assert.equal(oscillators.length,n+2)
  movePanel(a,'check')
  audio.update(a,true)
  assert.equal(oscillators.at(-1).frequency.value,730)
  d.volume=0
  movePanel(a,'check')
  audio.update(a,true)
  assert.equal(oscillators.length,n+3)
})

test('wheel noise follows contact, listener distance, wet rollout and restart',t=>{
  const {audio,gains}=audioMock(t)
  const [rolling,rubber]=gains.slice(8)
  for(const wet of [false,true]){
    const a=createFlight('final',{auto:true,wet})
    audio.update(a,true)
    assert.equal(rolling.value+rubber.value,0)
    for(let i=0;i<7200&&!a.ground.scrub;i++)step(a)
    audio.update(a,true,'external',25)
    const near=rubber.target
    assert.ok(rolling.target>0&&near>0)
    audio.update(a,true,'external',1500)
    assert.ok(rubber.target<near*.1)
    for(let i=0;i<720;i++)step(a)
    audio.update(a,true,'cabin')
    assert.ok(rolling.target>0)
    assert.ok(wet?rubber.target>.001:rubber.target<.001)
  }
})

test('wheel impacts reach the closest seats most strongly, even with camera motion off',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('final',{auto:true})
  a.motion='off'
  const level=z=>{
    audio.update(a,true,'cabin',0,z)
    return gains[10].target
  }
  assert.equal(level(0),0)
  for(let i=0;i<7200&&!a.touch;i++)step(a)
  assert.ok(level(3)>level(-28))
  for(let i=0;i<1200&&!a.ground.nose;i++)step(a)
  assert.ok(level(-28)>level(12))
  audio.update(createFlight('start'),true)
  assert.equal(gains[10].value,0)
})

test('window seats weight the nearest engine pair, keep equal power balanced and track wind',t=>{
  const {audio,gains}=audioMock(t),a=createFlight('cruise')
  const hear=(side,z=10)=>{
    audio.update(a,true,'cabin',0,z,side)
    return {wind:gains[1].target,engine:gains[2].target,left:gains[3].target,right:gains[6].target}
  }
  const left=hear(-1),right=hear(1)
  assert.ok(left.left>left.right&&right.right>right.left)
  assert.ok(Math.abs(left.engine-right.engine)<1e-9)
  assert.ok(left.wind>hear(0).wind&&hear(0).engine>hear(0,-27).engine)
  a.spool[0]=a.spool[1]=0
  assert.ok(hear(1).engine>hear(-1).engine)
})

test('walking across the aisle and up stairs changes the mix continuously',t=>{
  const {audio,gains}=audioMock(t),a=createFlight('cruise')
  Object.assign(a.ground,{rumble:1,scrub:1})
  a.seatMotion.mainPulse=1
  function hear(x,h){
    audio.update(a,true,'cabin',0,0,x,h)
    return gains.map(g=>g.target)
  }
  const center=hear(0,0),left=hear(-.5,0),right=hear(.5,0),window=hear(1,0)
  assert.ok(left[3]>center[3]&&center[3]>right[3])
  assert.ok(center[1]<right[1]&&right[1]<window[1])
  assert.deepEqual(window,hear(1.5,-1))
  const stairs=hear(0,.5),upper=hear(0,1)
  for(const i of [2,3,8,9,10])assert.ok(center[i]>stairs[i]&&stairs[i]>upper[i])
  assert.deepEqual(upper,hear(0,2))
})

test('outside listeners neither hear nor replay passenger calls',t=>{
  const {audio,oscillators}=audioMock(t),a=createFlight('takeoff')
  audio.update(a,true,'cabin')
  command(a,'call',0)
  audio.update(a,true,'cabin')
  const bell=oscillators.at(-1),total=oscillators.length
  audio.update(a,true,'cockpit')
  audio.update(a,true,'cabin')
  assert.ok(bell.until>0)
  audio.update(a,true,'external')
  assert.equal(bell.until,0)
  command(a,'call',1)
  audio.update(a,true,'external')
  audio.update(a,true,'cabin')
  assert.equal(oscillators.length,total)
})

test('steps use surface-specific filters, fire once and cannot leak across pause, follow or reboarding',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('start'),w={zone:'cabin',x:0,z:0,height:4.96,first:true,time:0}
  const listen=()=>audio.walk(a,true,w,4)
  listen()
  const count=gains.length
  w.time=w.footTime=.3
  w.footZone=w.zone
  listen()
  assert.equal(gains.length,count+2)
  listen()
  assert.equal(gains.length,count+2)
  audio.walk(a,false,w,4)
  w.time=w.footTime=.85
  listen()
  assert.equal(gains.length,count+2)
  w.follow=true
  w.time=w.footTime=1.1
  listen()
  w.follow=false
  listen()
  assert.equal(gains.length,count+2)
  w.time=2
  w.footTime=1.4
  listen()
  assert.equal(gains.length,count+2)
  w.time=w.footTime=2.1
  w.zone=w.footZone='bridge'
  listen()
  assert.equal(gains.length,count+4)
  audio.update(a,true,'cockpit')
  listen()
  assert.equal(gains.length,count+4)
})

for(const model of ['b748','a380'])test(model+' APU pitch tracks spool, ventilation follows delivered air and unloads for start',t=>{
  const {audio,gains,oscillators}=audioMock(t)
  const a=createFlight('start',{model}),vent=gains[11],apu=gains[12],pitch=oscillators[4].frequency
  const hear=(z=-24)=>audio.update(a,true,'cabin',0,z)
  const run=n=>{for(let i=0;i<n*120;i++)step(a)}
  hear()
  assert.equal(vent.target+apu.target,0)
  movePanel(a,'external')
  command(a,'apu')
  run(5)
  hear()
  assert.ok(apu.target>0&&vent.target===0)
  const half=pitch.target
  run(6)
  hear()
  assert.ok(pitch.target>half&&vent.target>0)
  const full=vent.target,front=apu.target
  hear(17)
  assert.ok(apu.target>front)
  movePanel(a,'pack1')
  hear()
  const count=a.system.overhead.packs.length
  assert.ok(Math.abs(vent.target/full-(count-1)/count)<1e-8)
  movePanel(a,'pack1')
  assert.equal(command(a,'engine',0),'')
  hear()
  assert.equal(vent.target,0)
  assert.ok(apu.target>0)
  audio.update(a,true,'external',10)
  assert.equal(vent.target,0)
  assert.ok(apu.target>front)
  audio.update(createFlight('start'),true)
  assert.equal(apu.value+vent.value,0)
})

test('L1 transition is continuous, and an enclosed bridge attenuates the apron',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('takeoff')
  const at=(zone,x,jetway,z=-27.7)=>{
    audio.walk(a,true,{zone,jetway,x,z,height:4.96,time:1},30)
    return [gains[2].target,gains[11].target]
  }
  for(const jetway of [false,true]){
    const entry=jetway?'bridge':'stairs'
    const left=at(entry,-3.06001,jetway),right=at('cabin',-3.05999,jetway)
    for(const i of [0,1])assert.ok(Math.abs(left[i]-right[i])<.0001)
    assert.ok(at(entry,-5,jetway)[1]<left[1]&&left[1]<at('cabin',-1,jetway)[1])
  }
  assert.ok(at('bridge',-5,true)[0]<at('stairs',-5,false)[0])
  assert.ok(at('gate',-12,true,-60)[0]<at('bridge',-12,true,-29)[0])
})

for(const model of ['b748','a380'])test(model+' slow UI frames preserve footfalls across stalls without duplicates',t=>{
  const {audio,starts,ctx}=audioMock(t)
  const a=createFlight('start',{model})
  for(const stride of [10,30,39]){
    const w=walkState(a,'apron')
    const listen=()=>audio.walk(a,true,w,4)
    listen()
    starts.length=0
    const strikes=[]
    for(let i=1;i<=stride*24;i++){
      walkStep(w,a,{ahead:1,run:true},1/120)
      if(w.footTime===w.time)strikes.push(w.time)
      if(i%stride===0){
        ctx.currentTime+=stride/120
        listen()
        listen()
      }
    }
    const impacts=starts.filter((_,i)=>i%2===0)
    assert.ok(strikes.length>5)
    assert.ok(w.previousSteps.length<=2)
    assert.equal(starts.length,strikes.length*2,'at '+stride+' ticks per update')
    assert.ok(impacts.every((v,i)=>!i||v-impacts[i-1]>.09))
  }
})

test('a shortcut cancels pending shoe sounds at both the terminal and the cabin',t=>{
  const {audio,starts,sources}=audioMock(t)
  const a=createFlight('circuit'),w=walkState(a,'cabin')
  const listen=()=>audio.walk(a,true,w,4)
  listen()
  for(const place of ['curb','cabin']){
    const before=starts.length
    for(let i=0;i<360;i++){
      walkStep(w,a,{ahead:1},1/120)
      if(w.footTime===w.time)break
    }
    listen()
    assert.equal(starts.length,before+2)
    placeAt(a,w,place)
    listen()
    assert.equal(starts.length,before+2)
    assert.equal(w.footTime,undefined)
    assert.equal(w.phase,0)
    assert.equal(w.previousSteps.length,0)
    assert.ok(sources.every(src=>src.until===0))
  }
})

test('shower noise follows altitude and shelter, not runway moisture or engine distance',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('start',{wet:true}),rain=gains[14]
  const at=(zone,x,z,jetway=true)=>{
    audio.walk(a,true,{zone,x,z,height:0,time:1,jetway},80)
    return rain.target
  }
  const apron=at('apron',0,0),bridge=at('bridge',-12,-28),hall=at('gate',-12,-72)
  assert.ok(apron>bridge&&bridge>hall&&hall>0)
  const cabin=at('cabin',0,-12)
  audio.update(a,true,'cockpit')
  const pilot=rain.target
  assert.ok(pilot>cabin&&cabin>0)
  a.h=2400
  audio.update(a,true,'cockpit')
  assert.equal(rain.target,pilot*.5)
  a.h=9900
  audio.update(a,true,'cockpit')
  assert.equal(rain.target,0)
  a.wet=false
  a.h=0
  assert.equal(at('apron',0,0),0)
})

test('air brake noise follows actual extension and dynamic pressure',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('cruise'),buffet=gains[15]
  audio.update(a,true,'wing')
  assert.equal(buffet.target,0)
  a.system.spoiler=.32
  audio.update(a,true,'wing')
  const full=buffet.target
  assert.ok(full>0)
  a.air.q*=.25
  audio.update(a,true,'wing')
  assert.ok(buffet.target>0&&buffet.target<full)
})

test('spotter hears thrust rise and returns to the original listener on exit',t=>{
  const {audio,gains}=audioMock(t)
  const a=createFlight('circuit'),w=walkState(a,'stairs')
  const jet={turn:0,s:121,x:116,h:0,speed:0,spool:.13}
  a.taxiTraffic=[jet]
  w.spotter=true
  const level=gains[16]
  audio.walk(a,true,w,60)
  const idle=level.target
  jet.spool=.95
  audio.walk(a,true,w,60)
  assert.ok(idle>0&&level.target>idle)
  jet.spool=0
  audio.walk(a,true,w,60)
  assert.equal(level.target,0)
  w.spotter=false
  audio.walk(a,true,w,60)
  assert.equal(level.target,0)
})

test('wiper voices use actual motion, release during intermittent dwell and stop before leaving the seat',t=>{
  const {audio,ctx}=audioMock(t)
  const a=createFlight('takeoff',{model:'b748',wet:true}),s=a.system
  const sources=[],create=ctx.createBufferSource.bind(ctx)
  ctx.createBufferSource=()=>{
    const node=create()
    sources.push(node)
    return node
  }
  audio.update(a,true)
  movePanel(a,'wiperL')
  audio.update(a,true)
  assert.equal(sources.length,0,'a command alone cannot make a sound')
  function frames(n){
    for(let k=0;k<n;k++){
      step(a,{brake:true})
      ctx.currentTime=a.time
      audio.update(a,true)
    }
  }
  frames(80)
  assert.equal(sources.length,1)
  frames(98)
  assert.ok(s.wiperDrive.motors[0].wait>0)
  assert.ok(sources[0].until<a.time)
  frames(432)
  assert.equal(sources.length,2)
  movePanel(a,'wiperR',3)
  frames(3)
  assert.equal(sources.length,3)
  audio.update(a,true,'external')
  assert.ok(sources.slice(1).every(src=>src.until<a.time+.1))
  audio.update(a,true)
  assert.equal(sources.length,5)
  audio.update(null,false)
  assert.ok(sources.slice(3).every(src=>src.until<a.time+.1))
})
