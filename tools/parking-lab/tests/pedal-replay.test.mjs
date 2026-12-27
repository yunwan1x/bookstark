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
  const c={counts,walk:null,occupant:null,settleViewAt:0,updateParkingCues(){counts.cues++},parkingImpact(){},parkAlerts:{quiet(){}},practicePedals,step(...args){counts.steps++;return step(...args)},driveClock,layout,car,s:{...createState(layout,car),gear},
    cfg:{returnMode:2,creep:false,gasPercent:percent,brakePercent:percent},requestAnimationFrame(){},captureEyes:()=>({}),
    // halt() releases real cockpit holds before sampling the final pedal frame.
    // The VM has no HTML controls, but must represent that production boundary.
    cockpit:{clears:0,clear(){this.clears++}},cancelTouches:null,
    freeLook:{tick(){},cancel(){}},driving:{gripping:()=>false,cancel(){}},quick:null,isLocked:()=>false,
    assisted(){},refresh(){counts.refreshes++},notify(){},observeTrial(){},selectedSignals:()=>0,supportsWipers:()=>false,
    document:{hidden:false},clamp:(x,a,b)=>Math.max(a,Math.min(b,x)),localCars:new Map()}
  runInNewContext(`
    const performance={now:()=>then}
    const controls={gas:new Set(),brake:new Set(),left:new Set(),right:new Set()},brakes=controls.brake
    const actions=new Set(),trial={},paused=false,highway=null,dirty=false,warnUntil=0
    let history=[],film=null,clock=0,lookTime=0,brakeTap=false,dir=1,fixedAngle=false,dragTarget=false,lockTarget=null
    ${part('const currentCar=','\n')}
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
  for(const gear of ['R','D'])for(const pct of [25,100])for(const realistic of [false,true]){
    const c=live(gear,pct)
    c.cfg.realistic=realistic
    c.tick(0);c.inputAction('gas',true,'w',0)
    for(let t=10;t<=500;t+=10)c.tick(t)
    if(realistic)assert.equal(Math.sign(c.s.pitchMotion),gear==='D'?1:-1)
    c.inputAction('gas',false,'w',500);c.inputAction('brake',true,'s',500)
    for(let t=510;t<=2000;t+=10)c.tick(t)
    assert.equal(c.s.v,0)
    if(realistic){
      assert.equal(c.s.pitchMotion,0)
      const {refreshes}=c.counts
      for(let t=2010;t<=2200;t+=10)c.tick(t)
      assert.equal(c.counts.refreshes,refreshes)
    }
    c.inputAction('brake',false,'s',realistic?2200:2000);const before=c.frames();c.halt()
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

test('all gears keep held-brake physics and radar live, draw steering and release, and skip identical frames',()=>{
  for(const gear of ['P','N','R','D']){
    const c=live(gear,100);c.tick(0);c.inputAction('brake',true,'keyboard',0)
    c.tick(20);c.tick(40)
    const before={...c.counts}
    for(let t=60;t<=1240;t+=20)c.tick(t)
    assert.equal(c.counts.steps-before.steps,60)
    assert.ok(c.counts.cues-before.cues>=60)
    assert.equal(c.counts.refreshes-before.refreshes,0)
    c.inputAction('right',true,'arrow',1240)
    const turning=c.counts.refreshes
    c.tick(1260);c.tick(1280)
    assert.ok(c.s.wheel>0)
    assert.ok(c.counts.refreshes>=turning+2)
    c.inputAction('right',false,'arrow',1280)
    const release=c.counts.refreshes
    c.inputAction('brake',false,'keyboard',1280)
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
    const x=c.s.pose.x,z=c.s.pose.z,before={...c.counts}
    for(let t=1010;t<=4500;t+=10)c.tick(t)
    assert.equal(c.counts.steps-before.steps,350)
    assert.ok(c.counts.cues-before.cues>=350)
    assert.equal(c.counts.refreshes,before.refreshes)
    assert.deepEqual(c.frames(),frames) // no fabricated pedal event or stuck-key history spam
    assert.ok(Math.hypot(c.s.pose.x-x,c.s.pose.z-z)<1e-7)
    c.inputAction('gas',false,'w',4500)
    assert.ok(c.counts.refreshes>before.refreshes)
    assert.deepEqual(c.frames().at(-1).slice(1),[false,false])
  }
})

test('a contact starts and ends with fresh frames, even at zero speed',()=>{
  const c=live('D',100,true)
  c.tick(0);c.inputAction('gas',true,'w',0)
  for(let t=20;t<=1000;t+=20)c.tick(t)
  assert.ok(c.s.rigid.still&&c.s.hit)
  const before=c.counts.refreshes
  c.s.contact={part:'右前角',name:'other wall'}
  c.tick(1020)
  assert.equal(c.counts.refreshes,before+1)
  c.inputAction('brake',true,'s',1020)
  const edge=c.counts.refreshes
  c.tick(1040)
  assert.ok(c.s.hold&&!c.s.hit)
  assert.equal(c.counts.refreshes,edge+1)
  c.tick(1060);c.tick(1080)
  assert.equal(c.counts.refreshes,edge+1)
  c.inputAction('left',true,'arrow',1080)
  const turning=c.counts.refreshes
  c.tick(1100)
  assert.ok(c.s.wheel<0&&c.counts.refreshes>turning)
})

test('原地转向结束后只申请一次高清静帧，不改变回放内容',()=>{
  const c=live('D',100)
  c.tick(0)
  c.inputAction('right',true,'arrow',0)
  let now=0
  while(c.s.wheel<c.car.lock&&now<2400)c.tick(now+=20)
  assert.equal(c.s.wheel,c.car.lock)
  assert.equal(c.settleViewAt,now+420)
  const before=c.counts.refreshes,frames=c.frames()
  for(let dt=20;dt<=400;dt+=20)c.tick(now+dt)
  assert.equal(c.counts.refreshes,before)
  for(let dt=420;dt<=1600;dt+=20)c.tick(now+dt)
  assert.equal(c.counts.refreshes,before+1)
  assert.equal(c.settleViewAt,0)
  assert.deepEqual(c.frames(),frames)
})
test('holding the steering key at full lock while stopped refreshes only when the wheel changes',()=>{
  for(const gear of ['D','R']){
    const c=live(gear,100)
    c.tick(0);c.inputAction('right',true,'arrow',0)
    for(let t=20;t<=2400;t+=20)c.tick(t)
    assert.equal(c.s.wheel,c.car.lock)
    const before=c.counts.refreshes
    c.tick(2420);c.tick(2440)
    assert.equal(c.counts.refreshes,before)
    c.inputAction('right',false,'arrow',2440)
    c.inputAction('left',true,'arrow',2440)
    const edge=c.counts.refreshes
    c.tick(2460)
    assert.ok(c.s.wheel<c.car.lock&&c.counts.refreshes>edge)
  }
})


test('walking advances its own clock without driving, polling pedals or recording a manoeuvre',()=>{
  const c=live('P',100),prior=c.frames(),durations=[]
  c.walk={active:true,tick(dt){durations.push(dt)}}
  c.tick(0);c.tick(100);c.tick(300)
  assert.deepEqual(durations,[0,.1,.2])
  assert.deepEqual(c.frames(),prior)
  assert.equal(c.counts.steps,0)
  assert.equal(c.counts.cues,0)
})
