import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {driveClock} from '../src/controls/driving-input.js'

const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
const part=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)))
const visibility=part("document.addEventListener('visibilitychange'",'new ResizeObserver(refresh)')
const frames=part('let then=0\nfunction tick(','async function start()')

function simulate(onFoot){
  const traffic=[],physics=[],listeners={}
  const ctx={
    document:{hidden:false,addEventListener:(type,fn)=>listeners[type]=fn},
    performance:{now:()=>60000},clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),
    walk:{active:onFoot,release(){},tick:dt=>traffic.push(dt)},highway:null,occupant:null,
    layout:{freeDrive:true,advance:(s,dt)=>traffic.push(dt)},s:{v:0},halt(){},
    freeLook:{tick(){}},refresh(){},requestAnimationFrame(){},updateParkingCues(){},
    driveUntil:driveClock(dt=>physics.push(dt)),selectedSignals:()=>0,supportsWipers:()=>false,
    car:{},localCars:new Map(),paused:false,film:null,history:[],isLocked:()=>false,
    lookTime:0,dirty:false,warnUntil:0,settleViewAt:0
  }
  runInNewContext(visibility+'\n'+frames,ctx)
  ctx.tick(100)
  traffic.length=0
  ctx.document.hidden=true;listeners.visibilitychange()
  ctx.document.hidden=false;listeners.visibilitychange()
  ctx.tick(60015);ctx.tick(60045)
  return {traffic,physics}
}

test('resumed driving and traffic use only the time since the tab became visible',()=>{
  const {traffic,physics}=simulate(false)
  assert.deepEqual(traffic,[.015,.03])
  assert.deepEqual(physics,traffic)
})

test('walking after a background interval does not skip a door animation or advance traffic by a long frame',()=>{
  const {traffic,physics}=simulate(true)
  assert.deepEqual(traffic,[.015,.03])
  assert.deepEqual(physics,[])
})

test('time spent synchronously rebuilding the highway never reaches the next driving step',()=>{
  const steps=[]
  const ctx={
    document:{hidden:false},performance:{now:()=>9000},clamp:(x,a,b)=>Math.min(b,Math.max(a,x)),
    requestAnimationFrame(){},walk:null,warnUntil:0,dirty:true,occupant:null,impactHUD:{draw(){}},
    highway:{ready:()=>true,advance(dt){steps.push(dt);return true},draw:()=>steps.length===1,frameError:assert.fail}
  }
  runInNewContext(frames,ctx)
  ctx.tick(100)
  ctx.tick(8990)
  ctx.tick(9016)
  assert.deepEqual(steps,[.1,0,.016])
})
