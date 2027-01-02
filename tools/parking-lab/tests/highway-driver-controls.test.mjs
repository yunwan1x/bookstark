import test from 'node:test'
import assert from 'node:assert/strict'
import {cockpitSound} from '../src/controls/cockpit-sound.js'
import {journeySound} from '../src/controls/journey-sound.js'
import {highwayTrip} from '../src/scenes/highway/highway-ui.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {trafficDisplay} from '../src/scenes/highway/highway-monitor.js'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {LEFT,RIGHT,BOTH,litSignals} from '../src/vehicles/turn-indicators.js'

// The production trip, keyboard/button handlers, automatic pilot and render
// state run unmodified. No GPU, real AudioContext or network is required.
class El{
  nodes=new Map()
  dataset={}
  attrs=new Map()
  hidden=false
  classList={add(){},remove(){},toggle(){}}
  querySelector(q){if(!this.nodes.has(q))this.nodes.set(q,new El());return this.nodes.get(q)}
  querySelectorAll(q){
    const values=q==='[data-road-signal]'?['1','3','2']:q==='[data-wipe]'?['mist','off','auto','low','high']:q==='[data-gaze]'?['0','1','2','-1']:[]
    return values.map(v=>{
      const el=this.querySelector(q+v)
      el.dataset[q==='[data-road-signal]'?'roadSignal':q==='[data-wipe]'?'wipe':'gaze']=v
      return el
    })
  }
  setAttribute(k,v){this.attrs.set(k,v)}
  getAttribute(k){return this.attrs.get(k)}
  append(el){this.child=el}
  addEventListener(){}
  removeEventListener(){}
  remove(){}
  click(){return this.onclick?.()}
}
function open(t,hasWipers=true,hasSignals=hasWipers){
  const globals=['document','window','matchMedia'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)])
  t.after(()=>{for(const [k,descriptor] of globals){if(descriptor)Object.defineProperty(globalThis,k,descriptor);else delete globalThis[k]}})
  const doc=new El(),app=new El()
  doc.createElement=()=>new El()
  doc.getElementById=id=>doc.querySelector('#'+id)
  globalThis.document=doc;globalThis.window={devicePixelRatio:1}
  globalThis.matchMedia=()=>({matches:false})
  const cfg={...defaultEye(),view:0,expand:-1,headPitch:0,look:0,hud:true,mirror:[[0,0],[0,0],[0,0]]}
  let state,poseCfg,cancel=0,unlocks=0
  const renderer={load(){},draw(s,c){state=s;poseCfg=c}}
  const trip=highwayTrip({app,roadAudio:journeySound(cockpitSound(),assert.fail,cfg),car:driverCars.find(c=>c.id===(hasWipers?'sealdmi':'su7')),renderer,
    cfg,refresh(){},focus(){},exit(){},notify(){},save(){},hasWipers,hasSignals,cancelHorn(){cancel++},enableCockpitSound(){unlocks++}})
  t.after(()=>trip.dispose())
  app.clientWidth=800;app.clientHeight=600
  trip.draw()
  const key=(name,extras={})=>{
    const e={key:name,preventDefault(){this.prevented=true},...extras}
    trip.key(e);return !!e.prevented
  }
  return {trip,app,renderer,parkCfg:cfg,get state(){return state},get config(){return poseCfg},key,get cancel(){return cancel},get unlocks(){return unlocks}}
}
test('failed frames retry at the same station and resume driving automatically after a rebuild',t=>{
  const {trip,app,state,renderer}=open(t)
  t.mock.method(console,'error',()=>{})
  const reload=t.mock.method(renderer,'load')
  const error=Error('interrupted frame'),sim=state.highway
  trip.advance(.01);trip.advance(.2);trip.draw()
  const s=sim.ego.s
  trip.frameError(error)
  assert.equal(trip.ready(200),true)
  assert.equal(trip.advance(.28),true)
  assert.equal(sim.ego.s,s)
  assert.equal(trip.draw(),true)
  assert.equal(reload.mock.callCount(),0)
  trip.advance(.04)
  assert.ok(sim.ego.s>s)
  const here=sim.ego.s
  trip.frameError(error,230);trip.frameError(error,250)
  assert.equal(trip.ready(400),false)
  assert.equal(trip.getControls().paused,false)
  assert.equal(app.child.querySelector('#hwGraphics').hidden,false)
  assert.ok(trip.ready(500))
  trip.advance(.28)
  assert.equal(trip.draw(),true)
  assert.equal(reload.mock.callCount(),1)
  assert.equal(state.highway,sim)
  assert.equal(sim.ego.s,here)
  assert.ok(app.child.querySelector('#hwGraphics').hidden)
  trip.advance(.04)
  assert.ok(sim.ego.s>here)
  assert.equal(trip.draw(),false)
  assert.equal(reload.mock.callCount(),1)
})
test('repeated rebuild failures back off, wait for visibility and preserve a pause requested during recovery',t=>{
  const {trip,state,renderer,key}=open(t)
  t.mock.method(console,'error',()=>{})
  const error=Error('device busy')
  let attempts=0
  t.mock.method(renderer,'load',()=>{if(++attempts===1)throw error})
  trip.advance(.01);trip.advance(.2);trip.draw()
  const {time,ego}=state.highway,station=ego.s
  trip.frameError(error,0);trip.frameError(error,10)
  assert.equal(trip.ready(259),false)
  assert.equal(trip.ready(260),true)
  trip.advance(.28)
  assert.throws(()=>trip.draw(),error)
  trip.frameError(error,300)
  key(' ')
  assert.equal(trip.ready(1299),false)
  document.hidden=true
  assert.equal(trip.ready(1500),false)
  document.hidden=false
  assert.ok(trip.ready(1600))
  assert.equal(trip.advance(.28),true)
  assert.equal(trip.draw(),true)
  assert.equal(attempts,2)
  assert.equal(trip.getControls().paused,true)
  trip.advance(.28)
  assert.equal(state.highway.time,time)
  assert.equal(ego.s,station)
  key(' ')
  trip.advance(.04)
  assert.ok(ego.s>station)
})
test('context recovery displays the current station before resuming traffic',t=>{
  const {trip,app,state,renderer}=open(t)
  trip.advance(.01);trip.advance(.2);trip.draw()
  const s=state.highway.ego.s
  let status='lost'
  renderer.queue={poll:()=>status,submit(){},clear(){}}
  assert.equal(trip.ready(10),false)
  assert.equal(app.child.querySelector('#hwGraphics').hidden,false)
  status=undefined
  assert.equal(trip.ready(4000),true)
  trip.advance(.28);assert.equal(trip.draw(),true)
  assert.equal(state.highway.ego.s,s)
  assert.ok(app.child.querySelector('#hwGraphics').hidden)
  trip.advance(.04)
  assert.ok(state.highway.ego.s>s)
})
test('a context loss during backoff supersedes the pending reload, without waiting for the old deadline',t=>{
  const {trip,state,renderer}=open(t)
  t.mock.method(console,'error',()=>{})
  const error=Error('device interrupted')
  trip.advance(.01);trip.advance(.2);trip.draw()
  const s=state.highway.ego.s
  const reload=t.mock.method(renderer,'load')
  trip.frameError(error,0);trip.frameError(error,10)
  let status='lost'
  renderer.queue={poll:()=>status,submit(){},clear(){}}
  assert.equal(trip.ready(15),false)
  status=undefined
  assert.equal(trip.ready(30),true)
  trip.advance(.28)
  assert.equal(trip.draw(),true)
  assert.equal(state.highway.ego.s,s)
  assert.equal(reload.mock.callCount(),0)
  trip.advance(.04)
  assert.ok(state.highway.ego.s>s)
})
test('Seal highway red triangle, X and Q/E use a shared simulator-time bitmask, without steering the car',t=>{
  const {trip,app,state:s,key}=open(t)
  const sim=s.highway,button=app.child.querySelectorAll('[data-road-signal]').find(b=>+b.dataset.roadSignal===BOTH)
  const at=ms=>{sim.time=ms/1000;trip.draw();return litSignals(s)}
  assert.equal(button.getAttribute('aria-pressed'),'false')
  assert.equal(key('X',{repeat:true}),false)
  assert.equal(key('x',{ctrlKey:true}),false)
  assert.equal(key('q',{target:{isContentEditable:true}}),false)
  assert.equal(key('x',{target:{closest:()=>({})}}),false)
  assert.equal(trip.getControls().hazards,false)
  button.click()
  assert.equal(button.getAttribute('aria-pressed'),'true')
  assert.equal(at(0),BOTH)
  assert.equal(at(389),BOTH)
  assert.equal(at(390),0)
  assert.equal(at(610),0)
  assert.equal(key('e'),true)
  assert.equal(at(650),0,'moving a lever while hazards are on must not restart the flasher')
  assert.equal(at(780),BOTH)
  sim.ego.signal=-1 // Pilot plans a left change while hazards take priority.
  assert.equal(at(1170),0,'new pilot intent must not restart hazards')
  assert.equal(key('x'),true)
  assert.equal(button.getAttribute('aria-pressed'),'false')
  assert.equal(at(1170),RIGHT,'manual lever overrides pilot left')
  assert.equal(sim.ego.signal,-1)
  assert.equal(key('e'),true)
  assert.equal(at(1180),LEFT,'release the lever to reveal the current pilot signal')
  assert.equal(sim.ego.signal,-1)
  assert.equal(at(1570),0)
  assert.equal(trip.control('signal',99),false)
  assert.equal(s.gear,'D')
})
test('stock highway cockpit controls route real wipers; changing view or pausing never shifts the pilot',t=>{
  const env=open(t),{trip,state:s}=env
  assert.equal(s.highway.target,105)
  assert.ok(trip.control('cruise',5));assert.equal(s.highway.target,110)
  assert.equal(trip.control('cruise',99),false)
  for(let i=0;i<7;i++)trip.control('cruise',5)
  assert.equal(s.highway.target,120,'physical cruise dial uses the same upper bound as the +/- UI')
  for(let i=0;i<10;i++)trip.control('cruise',-5)
  assert.equal(s.highway.target,80,'same lower bound as the +/- UI')
  assert.equal(trip.control('wiper','mist'),true)
  assert.equal(s.wiperActive,true)
  s.highway.time=.3;trip.draw();assert.ok(s.wiperStroke>0)
  assert.equal(trip.control('wiper','low'),true)
  assert.equal(trip.getControls().wiperMode,'low')
  assert.equal(trip.control('wiper','rear'),false)
  assert.equal(trip.control('gear','R'),false)
  assert.equal(trip.control('signal',BOTH),true)
  assert.equal(trip.control('camera'),true)
  trip.draw();assert.equal(env.config.view,2)
  assert.equal(trip.getControls().hazards,true)
  const before=env.cancel
  trip.pause(true)
  assert.ok(env.cancel>before,'held horn cancelled on pause/blur')
  assert.ok(trip.getControls().paused);assert.equal(s.gear,'D')
  trip.pause(false);assert.equal(trip.getControls().paused,false)
  const c=env.cancel;trip.dispose();assert.ok(env.cancel>c)
})
test('changing switches during an actual automatic lane change leaves the uninterrupted reference trajectory intact',t=>{
  const {trip,state:s}=open(t),sim=s.highway,ref=createHighway(driverCars.find(c=>c.id==='sealdmi'))
  let seen=false,returned=false
  trip.control('signal',BOTH)
  for(let i=0;i<800;i++){
    sim.tick(.1);ref.tick(.1);trip.draw()
    assert.deepEqual([sim.ego.s,sim.ego.offset,sim.ego.lane,sim.ego.signal,sim.status,sim.target],
                     [ref.ego.s,ref.ego.offset,ref.ego.lane,ref.ego.signal,ref.status,ref.target])
    if(!seen&&sim.ego.signal){
      seen=true
      trip.control('signal',BOTH)
      const expected=sim.ego.signal<0?LEFT:RIGHT
      assert.equal(litSignals(s),expected,'turning hazards off restores live pilot turn without restarting the manoeuvre')
      trip.control('signal',BOTH)
    }else if(seen&&!sim.ego.signal){returned=true;break}
  }
  assert.ok(seen&&returned,'pilot completed its signalled pass during the test')
})
test('stock signal controls also work without the Seal rain sensor or lamp panel',t=>{
  const {trip,key,state:s,app}=open(t,false,true)
  const buttons=app.child.querySelectorAll('[data-road-signal]')
  assert.equal(buttons.length,3)
  assert(key('q'))
  assert.equal(s.indicatorLever,LEFT)
  assert.equal(litSignals(s),LEFT)
  assert(key('e'))
  assert.equal(s.indicatorLever,RIGHT)
  buttons.find(b=>+b.dataset.roadSignal===BOTH).click()
  assert.equal(litSignals(s),BOTH)
  assert(key('x'))
  assert.equal(litSignals(s),RIGHT)
  assert.equal(trip.control('wiper','low'),false)
  assert.equal(trip.control('beam','low'),false)
  assert.equal(s.highway.ego.signal,0)
})

test('unsupported/non-stock highway cars keep automatic lamps and reject manual overrides',t=>{
  const {trip,key,state:s}=open(t,false)
  s.highway.ego.signal=1;trip.draw()
  assert.equal(litSignals(s),RIGHT)
  assert.equal(key('x'),false);assert.equal(key('e'),false)
  assert.equal(trip.control('wiper','low'),false)
  assert.equal(trip.control('signal',BOTH),false)
  assert.equal(trip.control('cruise',5),false)
  assert.equal(trip.control('beam','low'),false)
  assert.equal(trip.control('reading',1),false)
  assert.equal(trip.control('rearFog','toggle'),false)
  assert.equal(trip.adjustMirror(0,3,-3),false)
  assert.equal(litSignals(s),RIGHT)
})
test('highway beam master, beam lever and both reading lights remain independent of hazards',t=>{
  const {trip,key,state:s}=open(t)
  assert.equal(trip.control('beam','high'),false,'no high beam while master is off')
  assert.equal(trip.control('rearFog','on'),false)
  assert.equal(trip.getControls().rearFog,false)
  assert.ok(key('o'));assert.equal(trip.getControls().headlampMode,'low')
  assert.ok(trip.control('rearFog','on'));assert.equal(trip.getControls().rearFog,true)
  assert.ok(key('O',{shiftKey:true}));assert.equal(s.headlampMode,'high')
  assert.equal(s.rearFog,true);assert.ok(trip.control('rearFog','off'))
  assert.equal(s.rearFog,false);assert.ok(trip.control('rearFog','toggle'))
  trip.control('reading',1);assert.equal(s.readingLights,1)
  trip.control('signal',BOTH);trip.control('reading',2);trip.draw()
  assert.equal(s.readingLights,3);assert.equal(litSignals(s),BOTH)
  trip.control('reading',1);assert.equal(s.readingLights,2)
  assert.equal(trip.control('reading',3),false)
  assert.ok(trip.control('power'));assert.equal(s.headlampMode,'off')
  assert.equal(trip.getControls().rearFog,false)
  assert.equal(trip.getControls().readingLights,2)
  assert.equal(key('o',{target:{isContentEditable:true}}),false)
})
test('the mirror selector adjusts only the corresponding highway optical frame, independently of parked calibration',t=>{
  const {trip,parkCfg,...env}=open(t)
  assert.deepEqual(parkCfg.mirror,[[0,0],[0,0],[0,0]])
  const initial=trip.mirrorAngles()
  assert.deepEqual(initial,[[-3.35,2.85],[0,0],[3.35,2.85]])
  assert.ok(trip.adjustMirror(0,-40,40))
  assert.ok(trip.adjustMirror(2,.5,-1))
  assert.equal(trip.adjustMirror(1,1,1),false,'door keys do not tilt the central interior mirror')
  assert.equal(trip.adjustMirror(0,Infinity,0),false)
  trip.draw()
  assert.deepEqual(trip.mirrorAngles(),[[-12,12],[0,0],[3.85,1.85]])
  assert.deepEqual(env.config.mirror,trip.mirrorAngles())
  assert.deepEqual(parkCfg.mirror,[[0,0],[0,0],[0,0]])
  const copy=trip.mirrorAngles();copy[0][0]=0;assert.equal(trip.mirrorAngles()[0][0],-12)
})
test('highway centre map shows two actual hazard lamps without changing its navigation lane hint',t=>{
  const {trip,state:s}=open(t),sim=s.highway
  sim.traffic.length=0;sim.ego.signal=-1
  const colors=[],routes=[]
  const ctx=new Proxy({createLinearGradient(){return {addColorStop(){}}},fill(){colors.push(this.fillStyle)},lineTo(x,y){routes.push([x,y])}},
    {get:(o,k)=>o[k]??(()=>{})})
  function lamps(){colors.length=routes.length=0;trafficDisplay(ctx,sim,litSignals(s));return [colors.filter(c=>c==='#ffbe4e').length,JSON.stringify(routes)]}
  trip.draw()
  const [single,route]=lamps()
  assert.equal(single,1)
  trip.control('signal',BOTH);trip.draw()
  assert.deepEqual(lamps(),[2,route])
  sim.time=.40;trip.draw()
  assert.deepEqual(lamps(),[0,route])
  assert.equal(sim.ego.signal,-1)
})
test('only real flasher edges generate a highway click when sound is enabled, even without an automatic turn',async t=>{
  const env=open(t),{trip,state:s,app}=env,events=[]
  const old=Object.getOwnPropertyDescriptor(globalThis,'AudioContext')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'AudioContext',old);else delete globalThis.AudioContext})
  function param(){return {setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}}}
  function node(){return {setPeriodicWave(){},connect(){},disconnect(){},start(){},stop(){},gain:param(),frequency:param(),Q:param(),delayTime:param(),pan:param()}}
  globalThis.AudioContext=class{
    state='running';currentTime=0;sampleRate=64;destination={}
    createPeriodicWave(){}
    createGain=node;createBiquadFilter=node;createDelay=node;createStereoPanner=node;createBufferSource=node
    createOscillator(){const n=node();n.frequency.setValueAtTime=f=>events.push(f);return n}
    createBuffer(){return {duration:4,getChannelData:()=>new Float32Array(64)}}
    async resume(){}close(){}
  }
  assert.equal(s.highway.ego.signal,0)
  const ready=app.child.querySelector('#hwSound').click()
  assert.equal(env.unlocks,1,'the visible highway tap must also unlock cabin sounds before its first await')
  await ready
  trip.draw()
  trip.control('signal',BOTH);trip.draw();trip.draw()
  s.highway.time=.40;trip.draw();trip.draw()
  s.highway.time=.80;trip.draw()
  trip.control('signal',BOTH);trip.draw()
  assert.deepEqual(events,[1260,960,1260],'both hazard sides share one audible relay')
  const mode=trip.getControls().mode
  assert.ok(env.key('m',{shiftKey:true}))
  assert.equal(app.child.querySelector('#hwSound').getAttribute('aria-pressed'),'false')
  assert.equal(env.parkCfg.roadVolume,0)
  assert.equal(trip.getControls().mode,mode,'Shift + M must not also switch the pilot')
  assert.ok(env.key('m',{shiftKey:true}))
  assert.equal(env.parkCfg.roadVolume,60)
})

test('keyboard takeover, overlapping keys and explicit mode changes clear held controls',t=>{
  const {trip,app,state:s,key}=open(t,false)
  const sim=s.highway,up=key=>trip.keyUp({key})
  assert.equal(key('a',{ctrlKey:true}),false)
  assert.equal(key('w',{target:{isContentEditable:true}}),false)
  assert.equal(sim.mode,'auto')
  key('d');key('ArrowRight');up('d')
  assert.equal(trip.getControls().mode,'assist')
  key('ArrowUp');up('ArrowUp')
  assert.equal(sim.target,110)
  sim.tick(.4)
  assert.ok(sim.ego.wheel>0)
  key('s');up('ArrowRight')
  sim.tick(.4)
  assert.equal(sim.mode,'manual')
  assert.ok(sim.ego.brake)
  up('s')
  key('ArrowUp');sim.tick(.8)
  assert.ok(sim.ego.a>0)
  assert.equal(sim.target,110)
  key('m')
  assert.equal(sim.mode,'auto')
  assert.equal(app.child.querySelector('#hwAuto').getAttribute('aria-pressed'),'true')
  key('w',{repeat:true})
  assert.equal(sim.mode,'auto')
  key('m');key('m')
  assert.equal(sim.mode,'manual')
  up('ArrowUp')
  app.child.querySelector('#hwAuto').click()
  assert.equal(sim.mode,'auto')
})

test('independent touch, cockpit and wheel holds release on cancellation or pause',t=>{
  const {trip,app,state:s}=open(t)
  const sim=s.highway,pad=id=>app.child.querySelector('#hw'+id)
  const down=(id,pointerId)=>{
    const b=pad(id)
    b.setPointerCapture=()=>{}
    b.onpointerdown({pointerId,button:0,preventDefault(){}})
  }
  trip.turnWheel(trip.wheel())
  assert.equal(sim.mode,'auto')
  trip.turnWheel(-5)
  sim.tick(.3)
  assert.equal(sim.mode,'assist')
  assert.equal(trip.wheel(),-5)
  trip.turnWheel(null)
  down('Right',1);down('Gas',2)
  sim.tick(.45)
  assert.equal(sim.mode,'manual')
  assert.ok(trip.wheel()>0&&sim.ego.a>0)
  assert.equal(trip.control('cruise',5),false)
  pad('Right').onpointercancel({pointerId:1})
  pad('Gas').onlostpointercapture({pointerId:2})
  trip.hold('brake',true,'touch:3')
  sim.tick(.3)
  assert.equal(trip.wheel(),0)
  assert.ok(sim.ego.brake)
  trip.pause(true)
  down('Gas',4)
  trip.pause(false)
  sim.tick(.8)
  assert.ok(!sim.ego.brake&&sim.ego.a<0)
  assert.equal(pad('Gas').getAttribute('aria-pressed'),'false')
})

test('高速主线右转驶入云栖，检查车位前 270 米踩油门接管时车速与画面姿态保持有效',t=>{
  const {trip,app,state}=open(t)
  const sim=state.highway,card=app.child.querySelector('#hwStopCard')
  // Replay the touch timing on a slow display, including the partial frame.
  trip.advance(0)
  for(let i=0;i<56;i++)trip.advance(.25)
  trip.advance(.106)
  trip.hold('right',true,'touch:1')
  for(let i=0;i<12;i++)trip.advance(.25)
  trip.draw()
  assert.equal(sim.mode,'assist')
  assert.equal(card.querySelector('strong').textContent,'云栖服务区')
  assert.match(card.querySelector('small').textContent,/前方检查车位\s+270 m/)
  const station=sim.ego.s
  trip.hold('right',false,'touch:1')
  trip.hold('gas',true,'touch:2')
  for(let i=0;i<6;i++){
    trip.advance(.25);trip.draw()
    const {x,y,z,yaw,gradeAngle,bankAngle}=state.pose
    assert.ok([state.v,state.wheel,x,y,z,yaw,gradeAngle,bankAngle].every(Number.isFinite))
    assert.match(app.child.querySelector('.hwActual').textContent,/^\d+ km\/h$/)
  }
  assert.equal(sim.mode,'manual')
  assert.ok(sim.ego.s>station+10)
})

test('模式、工具和灯光面板互斥，Esc 先收起，手动接管同步更新模式',t=>{
  const {app,key}=open(t)
  const el=id=>app.child.querySelector('#hw'+id)
  el('Mode').click()
  assert.equal(el('Pilot').hidden,false)
  el('More').click()
  assert.equal(el('Pilot').hidden,true)
  assert.equal(el('Tray').hidden,false)
  el('Wipers').click()
  assert.equal(el('Tray').hidden,true)
  assert.equal(el('WiperPanel').hidden,false)
  key('Escape')
  assert.equal(el('WiperPanel').hidden,true)
  el('Mode').click()
  el('Assist').click()
  assert.equal(el('Pilot').hidden,true)
  assert.equal(el('Mode strong').textContent,'辅助')
  key('w')
  assert.equal(el('Mode strong').textContent,'手动')
  key('g')
  assert.equal(el('Hide').getAttribute('aria-pressed'),'true')
  key('Escape')
  assert.equal(el('Hide').getAttribute('aria-pressed'),'false')
})

test('the pilot menu switches itineraries and hides the selector during manual driving',t=>{
  const {trip,app,state:{highway:sim}}=open(t)
  const el=id=>app.child.querySelector(id)
  sim.tick(.1);trip.draw()
  assert.equal(el('.hwChoices').hidden,false)
  assert.match(el('#hwTurn').textContent,/G40/)
  el('#hwThrough').click();trip.draw()
  assert.equal(sim.network.through,true)
  assert.equal(el('#hwThrough').getAttribute('aria-pressed'),'true')
  el('#hwTurn').click();trip.draw()
  assert.equal(sim.network.through,false)
  sim.setMode('manual');trip.draw()
  assert.equal(el('.hwChoices').hidden,true)
})

test('select the first interchange only while there is still a common approach',t=>{
  const {trip,app,state:{highway:sim}}=open(t)
  const el=id=>app.child.querySelector(id)
  const before={...sim.ego}
  el('#hwSite-stack').click();trip.draw()
  assert.equal(sim.network.current.design.id,'stack')
  assert.equal(el('#hwSite-stack').getAttribute('aria-pressed'),'true')
  assert.deepEqual(sim.ego,before)
  sim.tick(45);trip.draw()
  assert.equal(el('.hwLayouts').hidden,true)
  el('#hwSite-semi').click()
  assert.equal(sim.network.current.design.id,'stack')
})

test('主线、收费车道不能开门，停车带需要双闪，停稳下车期间只推进周围交通',t=>{
  const {trip,key,app,state:s}=open(t,false)
  const select=id=>{app.child.querySelector('#hw'+id).click();trip.draw()}
  assert.ok(!trip.walkContext())
  assert.ok(key('b'))
  select('ToToll')
  assert.ok(!trip.walkContext())
  select('AtEmergency')
  assert.ok(!trip.walkContext())
  assert.ok(key('t'))
  assert.ok(s.hazards)
  const exit=trip.walkContext()
  assert.ok(exit.site.refuge)
  exit.park()
  assert.equal(s.gear,'P')
  const sim=s.highway,station=sim.ego.s
  const v=sim.traffic[0],before=v.s
  exit.observe(.55)
  assert.equal(sim.ego.s,station)
  assert.notEqual(v.s,before)
  exit.resume()
  assert.equal(s.gear,'D')
  select('AtService')
  assert.equal(s.hazards,false)
  assert.equal(trip.walkContext().site.kind,'service')
  app.child.querySelector('#hwLeave').click()
  assert.ok(s.highway.stops.departing)
})
