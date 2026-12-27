import test from 'node:test'
import assert from 'node:assert/strict'
import {movePanel} from '../src/sim/panel.js'
import {sound} from '../src/ui/sound.js'
import {createFlight,step,secureAircraft} from '../src/sim/flight.js'
import {command} from '../src/sim/systems.js'

function audioMock(t){
  const gains=[],oscillators=[]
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
    createBufferSource=node
    createBiquadFilter=node
    createGain(){const gain=param();gains.push(gain);return {...node(),gain}}
    createOscillator(){const o=node();oscillators.push(o);return o}
  }
  globalThis.AudioContext=Context
  globalThis.window={AudioContext:Context}
  t.after(()=>{delete globalThis.AudioContext;delete globalThis.window})
  const audio=sound()
  audio.unlock()
  return {audio,gains,oscillators}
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
