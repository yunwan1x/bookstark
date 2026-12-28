import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {bindHeadlampPanel,selectHeadlamp} from '../src/controls/headlamp-panel.js'
import {blocked,drivingPace} from '../src/vehicles/drive-status.js'

function rig(){
  let allowed=true,current={},changes=0
  const buttons=['off','low','high'].map(beam=>({dataset:{beam},setAttribute(k,v){this[k]=v}}))
  const el={querySelectorAll:()=>buttons}
  const ui=bindHeadlampPanel(el,{supported:()=>allowed,state:()=>current,changed:()=>changes++})
  return {buttons,el,ui,get state(){return current},set state(v){current=v},get changes(){return changes},set enabled(v){allowed=v;ui.sync()}}
}
const ev=(extra={})=>({key:'o',preventDefault(){this.prevented=true},...extra})
test('manual power and a distinct beam lever cannot latch high without low beam; native mirror and view shortcuts are left alone',()=>{
  const r=rig(),[off,low,high]=r.buttons
  assert.equal(high.disabled,true);assert.equal(high.onclick(),false)
  assert.equal(r.ui.key(ev({shiftKey:true})),false)
  for(const key of ['l','k','j','g','o'])for(const flags of (key==='o'?[{repeat:true},{ctrlKey:true},{metaKey:true},{altKey:true},{target:{isContentEditable:true}},{target:{closest:()=>({})}}]:[{}])){
    assert.equal(r.ui.key(ev({key,...flags})),false)
  }
  assert.equal(r.changes,0)
  const e=ev();assert.equal(r.ui.key(e),true);assert.ok(e.prevented);assert.equal(r.state.headlampMode,'low')
  assert.equal(high.disabled,false);assert.equal(low['aria-pressed'],'true')
  r.ui.key(ev({shiftKey:true}));assert.equal(high['aria-pressed'],'true')
  r.ui.key(ev({shiftKey:true}));assert.equal(low['aria-pressed'],'true')
  high.onclick();off.onclick();assert.equal(r.state.headlampMode,'off');assert.equal(high.disabled,true)
  for(const b of r.buttons){r.enabled=false;assert.ok(r.el.hidden);b.onclick();assert.equal(r.state.headlampMode,'off')}
  assert.equal(r.ui.key(ev()),false)
  r.enabled=true;r.state={};r.ui.sync();assert.equal(off['aria-pressed'],'true')
  assert.equal(selectHeadlamp(null,'low'),false)
})
test('stationary replay records only the switches; preserves low, high and off durations',()=>{
  const src=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
  const rec=src.slice(src.indexOf('function record(reset='),src.indexOf('function reset(rebuild='))
  const tick=src.slice(src.indexOf('let then=0\nfunction tick('),src.indexOf('async function start()'))
  const c={walk:null,occupant:null,settleViewAt:0,sel:selectHeadlamp,updateParkingCues(){}}
  runInNewContext(`
    const layout={},s={pose:{x:0,z:0,yaw:0},v:0,gear:'P'},brakeTap=false,pedalFrame=()=>({gas:false,braking:false})
    let history=[],clock=0,lookTime=0
    const film=null,highway=null,paused=false,dirty=false,warnUntil=0,freeLook={tick(){}},document={hidden:false},car={},localCars=new Map()
    const selectedSignals=()=>0,supportsWipers=()=>false,driveUntil=()=>{},isLocked=()=>false,requestAnimationFrame=()=>{},captureEyes=()=>({})
    const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
    ${rec}
    ${tick}
    const cmd=mode=>{if(sel(s,mode))record()}
    record(true);tick(0);cmd('low');for(let t=10;t<=2000;t+=10)tick(t)
    cmd('high');for(let t=2010;t<=2600;t+=10)tick(t)
    cmd('off');for(let t=2610;t<=2800;t+=10)tick(t)
    globalThis.result=history.map(f=>[f.headlampMode||'off',f.t,f.gear]);globalThis.elapsed=lookTime
  `,c)
  assert.deepEqual(JSON.parse(JSON.stringify(c.result.map(r=>r[0]))),['off','low','high','off'])
  assert.ok(c.result.every(r=>r[2]==='P'))
  assert.ok(Math.abs(c.result[2][1]-c.result[1][1]-2)<.001)
  assert.ok(Math.abs(c.result[3][1]-c.result[2][1]-.6)<.001)
  assert.ok(Math.abs(c.elapsed-.2)<.001)
})

test('the training centre status bar refreshes only on change, using four level blue or dipped green rays',async()=>{
  const {drawBeamTelltale}=await import('../src/cockpit/headlamp-telltale.js')
  const rows=[]
  function context(){
    let points=[],pos=null;const strokes=[]
    const c={strokes,save(){},restore(){},labels:[],fillText(value){this.labels.push(value)},translate(){},rotate(){},arc(){},
      fillRect(){this.paints=(this.paints??0)+1},beginPath(){points=[];pos=null},
      moveTo(x,y){pos=[x,y]},lineTo(x,y){if(pos)points.push([pos,[x,y]]);pos=[x,y]},
      stroke(){strokes.push([this.strokeStyle,points.slice()])}}
    return c
  }
  const T=new Proxy({},{get:()=>class {}})
  const src=readFileSync(new URL('../src/cockpit/dashboard.js',import.meta.url),'utf8')
  const c={T,drawBeamTelltale,blocked,drivingPace,wheelLeatherMat:()=>({}),document:{createElement(){
    const ctx=context();rows.push(ctx);return {getContext:()=>ctx}
  }},attach:()=>({rotation:{}})}
  runInNewContext(src.slice(src.indexOf('function screenBands('))+'\n globalThis.draw=screenBands(attach,{},1,.7,.48,false)',c)
  const paint=(mode,extra={})=>c.draw({headlampMode:mode,gear:'P',hold:true,...extra},{camera:false})
  paint('off');const before=rows[0].paints
  paint('low')
  assert.ok(rows[0].paints>before);const once=rows[0].paints;paint('low');assert.equal(rows[0].paints,once)
  paint('high');paint('off')
  const rays=rows[0].strokes.filter(([t,p])=>['#60a6ff','#65ed9a'].includes(t)&&p.length===4)
  assert.deepEqual(rays.map(([t])=>t),['#65ed9a','#60a6ff'])
  for(const [colour,segments] of rays)for(const [[x,y],[u,v]] of segments){assert.ok(u<x);assert.equal(v-y,colour==='#60a6ff'?0:8)}
  paint('off',{gear:'D',hold:false,v:1})
  assert.ok(rows[0].labels.includes('低速行驶'))
  rows[0].labels.length=0
  paint('off',{gear:'D',hold:false,v:10})
  assert.ok(rows[0].labels.includes('行驶中'))
  assert.ok(!rows[0].labels.includes('低速行驶'))
  assert.equal(rows[1].strokes.filter(([t])=>['#60a6ff','#65ed9a'].includes(t)).length,0)
})

test('production equipment menu connects stock underground SU7 controls, not mods, outdoors, highway or replays',async()=>{
  const {bindEquipment}=await import('../src/controls/vehicle-equipment.js')
  const {supportsHeadlamps}=await import('../src/vehicles/su7-headlamps.js')
  const make=key=>Object.fromEntries((key==='beam'?['off','low','high']:['mist','off','auto','low','high']).map(k=>[k,{dataset:{[key]:k},setAttribute(n,v){this[n]=v}}]))
  const beams=make('beam'),wipers=make('wipe'),beam={querySelectorAll:()=>Object.values(beams)},wipe={querySelectorAll:()=>Object.values(wipers)}
  const toggle={setAttribute(k,v){this[k]=v}},panel={hidden:true,querySelectorAll:()=>[],querySelector:q=>q==='[data-headlamps]'?beam:wipe}
  const root={querySelector:q=>q==='#equipmentToggle'?toggle:panel,addEventListener(){}}
  let car={id:'su7'},layout={},mod=false,live=true,s={},states=[]
  const ui=bindEquipment({root,state:()=>s,available:()=>live,wiperAvailable:()=>false,
    headlampAvailable:()=>supportsHeadlamps(car,layout,mod),changed:()=>states.push(s.headlampMode)})
  toggle.onclick();assert.equal(panel.hidden,false);assert.equal(beam.hidden,false);assert.equal(wipe.hidden,true)
  beams.high.onclick();beams.low.onclick();beams.high.onclick()
  assert.deepEqual(states,['low','high'])
  for(const [v,l,m,a] of [[{id:'sealdmi'},{},false,true],[{id:'su7',custom:true},{},false,true],[{id:'su7'},{},true,true],
      [{id:'su7'},{outdoor:true},false,true],[{id:'su7'},{highway:true},false,true],[{id:'su7'},{},false,false]]){
    ;[car,layout,mod,live,s]=[v,l,m,a,{}]
    ui.sync();beams.low.onclick();ui.key(ev())
    assert.equal(s.headlampMode,undefined)
    assert.ok(beam.hidden||panel.hidden)
  }
  assert.deepEqual(states,['low','high'])
})

test('only the stock SU7 gets manual beams in the 14 underground exercises in the 3 × 22 fleet grid',async()=>{
  const {driverCars}=await import('../src/controls/drivers.js')
  const {scenes,makeLayout}=await import('../src/scenes/garage/layout.js')
  const {supportsHeadlamps}=await import('../src/vehicles/su7-headlamps.js')
  let total=0,active=0
  for(const car of driverCars)for(const i of scenes.keys()){
    const layout=makeLayout(i,car)
    const expected=car.id==='su7'&&!scenes[i].outdoor
    assert.equal(supportsHeadlamps(car,layout),expected)
    assert.equal(supportsHeadlamps({...car,custom:true},layout),false)
    assert.equal(supportsHeadlamps(car,layout,true),false)
    assert.equal(supportsHeadlamps(car,{...layout,highway:true}),false)
    active+=+expected;total++
  }
  assert.deepEqual([active,total],[14,66])
})

test('自由驾驶两款原车菜单和快捷键共用灯光，普通训练、高速和 MOD 保持原范围',async()=>{
  const {supportsHeadlamps}=await import('../src/vehicles/su7-headlamps.js')
  const journey={freeDrive:true,outdoor:true}
  for(const id of ['su7','golf']){
    const car={id}
    assert.ok(supportsHeadlamps(car,journey))
    assert.equal(supportsHeadlamps(car,{...journey,highway:true}),false)
    assert.equal(supportsHeadlamps(car,{outdoor:true}),false)
    assert.equal(supportsHeadlamps(car,{}),id==='su7')
    assert.equal(supportsHeadlamps({...car,custom:true},journey),false)
    assert.equal(supportsHeadlamps(car,journey,true),false)
    const buttons=['off','low','high'].map(beam=>({dataset:{beam},setAttribute(n,v){this[n]=v}}))
    const opts={querySelectorAll:()=>buttons},state={gear:'R',braking:true,indicatorBits:3}
    const ui=bindHeadlampPanel(opts,{state:()=>state,supported:()=>supportsHeadlamps(car,journey),changed(){}})
    buttons[2].onclick();assert.equal(state.headlampMode,undefined)
    buttons[1].onclick();assert.equal(state.headlampMode,'low')
    assert.equal(ui.key({...ev(),shiftKey:true}),true)
    assert.equal(state.headlampMode,'high')
    assert.equal(buttons[2]['aria-pressed'],'true')
    buttons[0].onclick()
    assert.deepEqual(state,{gear:'R',braking:true,indicatorBits:3,headlampMode:'off'})
  }
})
