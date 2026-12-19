import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {driverCars} from '../src/controls/drivers.js'
import {practicePedals} from '../src/controls/pedal-force.js'
import {createState,step} from '../src/physics/motor.js'
import {driveClock} from '../src/controls/driving-input.js'

const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
const part=(a,z)=>src.slice(src.indexOf(a),src.indexOf(z,src.indexOf(a)))
function live(gear,percent,wall=false){
  const layout={start:{x:0,z:0,yaw:0},obstacles:[]},car=driverCars.at(-1)
  if(wall)layout.obstacles.push({x:0,z:(gear==='R'?1:-1)*(car.l/2+.117),w:10,l:.2,name:'test wall'})
  const counts={steps:0,refreshes:0,cues:0}
  const c={counts,updateParkingCues(){counts.cues++},parkingImpact(){},parkAlerts:{quiet(){}},practicePedals,step(...args){counts.steps++;return step(...args)},driveClock,layout,car,s:{...createState(layout,car),gear},
    cfg:{returnMode:2,creep:false,gasPercent:percent,brakePercent:percent},requestAnimationFrame(){},captureEyes:()=>({}),
    // halt() releases real cockpit holds before sampling the final pedal frame.
    // The VM has no HTML controls, but must represent that production boundary.
    cockpit:{clears:0,clear(){this.clears++}},
    freeLook:{tick(){},cancel(){}},driving:{gripping:()=>false,cancel(){}},quick:null,isLocked:()=>false,
    assisted(){},refresh(){counts.refreshes++},notify(){},observeTrial(){},selectedSignals:()=>0,supportsWipers:()=>false,
    document:{hidden:false},clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),localCars:new Map()}
  runInNewContext(`
    const controls={gas:new Set(),brake:new Set(),left:new Set(),right:new Set()},brakes=controls.brake
    const actions=new Set(),trial={},paused=false,highway=null,dirty=false,warnUntil=0
    let history=[],film=null,clock=0,lookTime=0,brakeTap=false,dir=1,fixedAngle=false,dragTarget=false,lockTarget=null
    ${part('function release(name)','\n')}
    ${part('function halt(','function reset(')}
    ${part('function action(key,on)','function startHighway(')}
    ${part('const driveUntil=driveClock','async function start()')}
    record(true)
    globalThis.hist=()=>history.map(f=>[f.t,f.gas,f.braking])
  `,c)
  c.frames=()=>JSON.parse(JSON.stringify(c.hist()))
  return c
}

test('live pedals at rest record press and final release once, retain long holds and exclude other held sources',()=>{
  for(const gear of ['P','N','R','D'])for(const pct of [25,100]){
    const c=live(gear,pct),held=pct===100?true:pct/100
    c.tick(0);c.inputAction('brake',true,'keyboard',0)
    c.inputAction('brake',true,'touch',10)
    for(let t=10;t<=7600;t+=20)c.tick(t)
    c.inputAction('brake',false,'keyboard',7600)
    assert.equal(c.frames().length,2)
    c.inputAction('brake',false,'touch',7600)
    c.halt()
    const frames=c.frames()
    assert.deepEqual(frames.map(a=>a.slice(1)),[[false,false],[false,held],[false,false]])
    assert.ok(frames[2][0]-frames[1][0]>7.5)
  }
})
test('drive, brake to a stop, release and immediately replay never leaves fractional brake lit',()=>{
  for(const gear of ['R','D'])for(const pct of [25,100]){
    const c=live(gear,pct)
    c.tick(0);c.inputAction('gas',true,'w',0)
    for(let t=10;t<=500;t+=10)c.tick(t)
    c.inputAction('gas',false,'w',500);c.inputAction('brake',true,'s',500)
    for(let t=510;t<=2000;t+=10)c.tick(t)
    assert.equal(c.s.v,0)
    c.inputAction('brake',false,'s',2000);const before=c.frames();c.halt()
    assert.deepEqual(c.frames(),before)
    assert.deepEqual(before.at(-1).slice(1),[false,false])
    assert.equal(before.at(-2)[2],pct===100?true:pct/100)
  }
})
test('rapid press/release in one simulation frame does not resurrect the pedal; blur records only one release',()=>{
  const c=live('P',45)
  c.inputAction('brake',true,'s',0);c.inputAction('brake',false,'s',0)
  c.tick(0);c.tick(20);c.tick(40)
  assert.deepEqual(c.frames().map(a=>a[2]),[false,.45,false])
  c.inputAction('brake',true,'s',50);c.halt();c.halt()
  assert.equal(c.cockpit.clears,2)
  assert.deepEqual(c.frames().map(a=>a[2]),[false,.45,false,.45,false])
})

test('P and N held-brake physics and radar run on unchanged frames without triggering new drawing; R/D still refresh',()=>{
  for(const gear of ['P','N','R','D']){
    const c=live(gear,100);c.tick(0);c.inputAction('brake',true,'keyboard',0)
    c.tick(20);c.tick(40)
    const before={...c.counts}
    for(let t=60;t<=1240;t+=20)c.tick(t)
    assert.equal(c.counts.steps-before.steps,60)
    assert.ok(c.counts.cues-before.cues>=60)
    assert.equal(c.counts.refreshes-before.refreshes,'PN'.includes(gear)?0:60)
    const release=c.counts.refreshes
    c.inputAction('brake',false,'keyboard',1240)
    assert.ok(c.counts.refreshes>release)
  }
})

test('a solid wall constrains speed without releasing the real pedal, changing gear or enabling auto-hold',()=>{
  for(const gear of ['D','R'])for(const pct of [25,35,100]){
    const c=live(gear,pct,true)
    c.inputAction('gas',true,'w',0)
    for(let t=0;t<=1000;t+=10)c.tick(t)
    assert.ok(c.s.hit);assert.equal(c.s.v,0)
    const frames=c.frames()
    assert.deepEqual(frames.at(-1).slice(1),[pct===100?true:pct/100,false])
    assert.equal(c.s.hold,false);assert.equal(c.s.gear,gear)
    const x=c.s.pose.x,z=c.s.pose.z
    for(let t=1010;t<=4500;t+=10)c.tick(t)
    assert.deepEqual(c.frames(),frames) // no fabricated pedal event or stuck-key history spam
    assert.ok(Math.hypot(c.s.pose.x-x,c.s.pose.z-z)<1e-7)
    c.inputAction('gas',false,'w',4500)
    assert.deepEqual(c.frames().at(-1).slice(1),[false,false])
  }
})
