import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {bindWiperPanel} from '../src/controls/wiper-panel.js'
import {setWiperMode,stepWiper,supportsWipers} from '../src/controls/wipers.js'
function rig(enabled=true){
  let now=0
  const state={},events=[],keys=['mist','off','auto','low','high']
  const buttons=keys.map(k=>({dataset:{wipe:k},setAttribute(n,s){this[n]=s}}))
  const el={querySelectorAll:()=>buttons}
  const ui=bindWiperPanel(el,{state:()=>state,supported:()=>enabled,changed:()=>events.push(now),now:()=>now++})
  return {buttons,el,ui,state,events}
}
test('touch and keyboard share the supported front wiper motor, with editing, repeat and retired model guards',()=>{
  const {ui,el,state,events,buttons}=rig()
  const event=(extra={})=>({key:'i',preventDefault(){},...extra})
  assert.equal(el.hidden,false);assert.equal(buttons[1]['aria-pressed'],'true')
  ui.key(event());assert.equal(state.wiperMode,'auto');assert.equal(buttons[2]['aria-pressed'],'true')
  buttons[3].onclick();assert.equal(state.wiperMode,'low')
  for(const flags of [{repeat:true},{metaKey:true},{altKey:true},{ctrlKey:true},{target:{isContentEditable:true}},{target:{closest:()=>({})}}])
    assert.equal(ui.key(event(flags)),false)
  assert.equal(state.wiperMode,'low')
  buttons[4].onclick();assert.equal(state.wiperMode,'high')
  buttons[1].onclick();assert.equal(state.wiperMode,'off')
  assert.equal(ui.key(event({shiftKey:true})),true);assert.equal(state.wiperActive,true)
  assert.equal(state.wiperMode,'off');assert.ok(events.length>=5)
  const absent=rig(false)
  for(const b of absent.buttons)b.onclick()
  assert.equal(absent.el.hidden,true);assert.equal(absent.ui.key(event()),false);assert.deepEqual(absent.state,{})
})
test('production parking tick records one complete stationary brake-held MIST including return to park; dry AUTO is idle',()=>{
  const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  const live=src.slice(src.indexOf('let then=0\nfunction tick('),src.indexOf('async function start()'))
  const record=src.slice(src.indexOf('function record(reset='),src.indexOf('function reset(rebuild='))
  const ctx={walk:null,occupant:null,settleViewAt:0,stepWiper,setWiperMode,supportsWipers,updateParkingCues(){}}
  runInNewContext(`
    const layout={},s={pose:{x:0,z:0,yaw:0},v:0,gear:'D'},car={id:'sealdmi'},localCars=new Map()
    const brakes=new Set(['p1']),actions=new Set(['brake']),brakeTap=false,freeLook={tick(){}},document={hidden:false}
    const ticks=[],cockpit={indicator:bits=>ticks.push(bits)},film=null,highway=null,paused=false,dirty=false,warnUntil=0
    const gaze=null,isLocked=()=>false,advanceSignals=()=>false,selectedSignals=()=>0
    const driveUntil=()=>{},captureEyes=()=>({}),refresh=()=>{},requestAnimationFrame=()=>{}
    const pedalFrame=(tap=false)=>({gas:actions.has('gas'),braking:actions.has('brake')||tap})
    const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
    let history=[],clock=0,lookTime=0
    ${record}
    ${live}
    setWiperMode(s,'mist',0);record(true)
    for(let t=0;t<=1600;t+=20)tick(t)
    globalThis.frames=history.map(f=>[f.wiperStroke,f.gear,f.braking,f.t])
    const count=history.length
    setWiperMode(s,'auto',1600)
    for(let t=1620;t<=3500;t+=20)tick(t)
    globalThis.tickSignals=ticks;globalThis.dry=history.length===count&&!s.wiperActive&&s.wiperStroke===0
  `,ctx)
  const frames=JSON.parse(JSON.stringify(ctx.frames))
  assert.equal(frames[0][0],0);assert.equal(frames.at(-1)[0],0)
  assert.ok(frames.some(f=>f[0]>.99));assert.ok(frames.length>40)
  assert.ok(frames.every(f=>f[1]==='D'&&f[2]))
  assert.ok(frames.at(-1)[3]>=1.18&&frames.at(-1)[3]<=1.23)
  assert.ok(ctx.tickSignals.length>100&&ctx.tickSignals.every(n=>n===0))
  assert.equal(ctx.dry,true)
})
