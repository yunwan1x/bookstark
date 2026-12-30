import test from 'node:test'
import assert from 'node:assert/strict'
import {createFlight,step} from '../src/sim/flight.js'
import {forces,feet,knots,indicatedHeight} from '../src/sim/aero.js'
import {headingText} from '../src/sim/guidance.js'
import {rad} from '../src/sim/regions.js'
import {flightPathMarker,instruments,systemRows,engineGauge,fuelFlow,baroAltitude} from '../src/ui/instruments.js'
import {airFrame,windData} from '../src/ui/air-map.js'
import {surfaceFrame} from '../src/ui/surface-map.js'
import {describeDisplay} from '../src/ui/explain.js'

// Record drawing commands rather than rasterising. Positions here are the
// instrument atlas coordinates used by the deck hit tests, before doubling.
function recorder(){
  const words=[],lines=[],arcs=[],fills=[]
  let path=[],depth=0,clears=0
  const finite=(...args)=>assert.ok(args.every(Number.isFinite),'invalid coordinate '+args)
  const c={
    save(){depth++},restore(){assert.ok(--depth>=0)},
    translate:finite,rotate:finite,scale:finite,setTransform:finite,
    rect:finite,strokeRect:finite,clearRect(){clears++},
    fillRect(...args){finite(...args);fills.push([...args,this.fillStyle])},
    beginPath(){path=[]},closePath(){},clip(){},fill(){},setLineDash(){},
    moveTo(x,y){finite(x,y);path=[[x,y]]},
    lineTo(x,y){finite(x,y);path.push([x,y])},
    arc(...args){finite(...args);arcs.push(args)},
    stroke(){if(path.length===2)lines.push([...path.flat(),this.strokeStyle,this.lineWidth])},
    fillText(value,x,y){
      finite(x,y);assert.doesNotMatch(String(value),/NaN|undefined|Infinity/)
      words.push({value:String(value),x,y,color:this.fillStyle})
    }
  }
  const canvas={getContext:()=>c},draw=instruments(canvas)
  assert.deepEqual([canvas.width,canvas.height],[2130,404])
  return a=>{
    words.length=lines.length=arcs.length=fills.length=clears=0
    draw(a)
    assert.equal(depth,0)
    assert.equal(clears,1)
    return {words,lines,arcs,fills,values:words.map(w=>w.value)}
  }
}
for(const model of ['a380','b748']){
  test(model+' static and total air temperatures on powered engine display',()=>{
    const draw=recorder(),a=createFlight('cruise',{model,isaOffset:15})
    const {temperature:t,mach}=a.air
    const {values}=draw(a)
    assert.ok(values.includes('SAT '+Math.round(t-273.15)+'°C'))
    assert.ok(values.includes('TAT '+Math.round(t*(1+.2*mach**2)-273.15)+'°C'))
  })
  test(model+' selected versus actual values, baro, slip and manual flare cues',()=>{
    const draw=recorder(),a=createFlight('final',{model,crosswind:-4}),d=a.system.instruments
    const cue=model==='a380'?'#62f196':'#fc73f1'
    a.bank=5*rad
    a.air.beta=8*rad
    Object.assign(a.ap,{fd:true,cmd:false,cmdBank:-5,cmdPitch:a.pitch/rad+3,speed:161,altitude:3200})
    const alt=baroAltitude(a)
    d.baro+=5
    const {values,lines,fills}=draw(a)
    assert.ok(fills.some(([x,y,w,,color])=>x===-21&&y===-47&&w===10&&color==='#ffb54d'))
    for(const value of ['161','3200','1018 hPa',String(Math.round(alt+128.843)),'RA '+Math.round(a.h*feet),
      String(Math.round(a.air.ias)),String(Math.round((indicatedHeight(a,a.h+a.vh*.01)-indicatedHeight(a))*feet*6000))])assert.ok(values.includes(value),value)
    assert.ok(lines.some(([x,y,u,v,c])=>c===cue&&x===671&&x===u&&y<v))
    assert.ok(lines.some(([x,y,u,v,c])=>c===cue&&x===651&&u===717&&Math.abs(y-714.4)<.01&&v===y))
    a.h=10
    draw(a)
    assert.ok(!lines.some(([x,,u,,c])=>c===cue&&x===651&&u===717))
    assert.ok(lines.some(([x,,u,,c])=>c===cue&&x===671&&x===u))
    a.system.bus=false
    const dark=draw(a)
    assert.deepEqual([...dark.words,...dark.arcs,...dark.lines,...dark.fills],[])
  })

  test(model+' round N1 dials and calibrated fuel readings follow each engine independently',()=>{
    const a=createFlight('takeoff',{model}),draw=recorder(),s=a.system
    a.spool=[.1,.2,.5,.85]
    s.levers=[.05,.16,.74,.93]
    s.reversePower=1
    a.air=forces(a)
    const {arcs,words}=draw(a)
    // Boeing also fills a shorter sector up to each live needle.
    const sweep=model==='a380'?216:235
    const scales=arcs.filter(([,y,r,start,end])=>y===686&&r===22&&Math.abs((end-start)/rad-sweep)<1e-6)
    assert.deepEqual(scales.map(([x])=>x),[1214,1268,1322,1376])
    assert.deepEqual(words.filter(w=>w.y===745&&w.value==='REV').map(w=>w.x),model==='a380'?[1268,1322]:[1214,1268,1322,1376])
    for(let i=0;i<4;i++){
      const row=words.filter(w=>w.x===1214+i*54).map(w=>w.value)
      assert.ok(row.includes(engineGauge(a,i).n1.toFixed(1)))
      assert.ok(row.includes(String(Math.round(a.air.engines[i]/1000))))
      assert.ok(row.includes(String(Math.round(fuelFlow(a,i)))))
    }
    s.reversePower=0;s.feed[1]=false;s.instruments.n1Page=1
    const page=draw(a)
    assert.equal(fuelFlow(a,1),0)
    assert.ok(page.values.includes('36.8')&&page.values.includes('OFF'))
    assert.ok(page.values.includes('TANK  t')&&page.values.includes('FF  kg/h')&&page.values.includes('74%'))
    assert.ok(page.words.some(w=>w.x===1268&&w.y===808&&w.value==='0'))
    assert.match(describeDisplay(a,'n1-1')[2],/关车/)
  })

  test(model+' status schematics stay within all six Chinese row targets on every page',()=>{
    const draw=recorder(),a=createFlight('takeoff',{model}),s=a.system
    a.gear=.5;s.feed[2]=false;s.hyd=.28;s.rudder=-.6
    a.ground.temps=[491,115]
    for(let sysPage=0;sysPage<4;sysPage++){
      s.instruments.sysPage=sysPage
      const state=structuredClone(s),{words}=draw(a)
      for(const [i,[name,value]] of systemRows(a).entries()){
        const row=words.filter(w=>w.x>=1443&&w.y>=625+30*i&&w.y<655+30*i)
        assert.ok(row.some(w=>w.value===name))
        assert.ok(row.some(w=>w.value===value))
        assert.equal(describeDisplay(a,'system-'+i).length,3)
      }
      assert.ok(words.some(w=>w.value===['TRANSIT','OFF '+(s.tank[2]/1000).toFixed(2)+' t','28%','491°C'][sysPage]&&w.color==='#ffb54d'))
      assert.deepEqual(s,state)
    }
  })

  test(model+' ground scale, heading reference, wind direction and ND mode changes',()=>{
    const a=createFlight('takeoff',{model,crosswind:6}),d=a.system.instruments,draw=recorder()
    const wind=windData(a)
    assert.equal(wind.from,headingText(a.region.magnetic-90))
    assert.ok(Math.abs(wind.relative+Math.PI/2)<1e-8)
    assert.equal(wind.speed,Math.round(6*knots))
    for(let range=1;range<=5;range++){
      d.range=range
      const metres=100*2**(range-1)
      assert.ok(draw(a).values.includes(metres+' M'))
      assert.equal(surfaceFrame(a).scale,36/metres)
      assert.equal(airFrame(a).range,[0,3,6,10,20,40][range])
    }
    d.nd=1
    assert.ok(draw(a).values.includes('ROSE'))
    d.nd=2
    assert.ok(draw(a).values.includes('NO ILS'))
    const inbound=createFlight('inbound',{model})
    inbound.system.instruments.nd=2
    assert.ok(!draw(inbound).values.includes('NO ILS'))
    inbound.system.instruments.nd=0
    assert.ok(draw(inbound).values.includes('3 NM'))
  })
}

test('overspeed band responds to changing airspeed, without a stale takeoff bug',()=>{
  const a=createFlight('takeoff'),draw=recorder()
  a.air.ias=155
  const roll=draw(a)
  assert.ok(roll.words.some(w=>w.x===627&&w.value==='R'))
  assert.ok(!roll.fills.some(f=>f.at(-1)==='#fd5043'))
  a.ground.rejected=true
  assert.ok(!draw(a).words.some(w=>w.x===627&&w.value==='R'))
  a.grounded=false;a.air.ias=355
  const fast=draw(a)
  assert.ok(fast.fills.some(f=>f.at(-1)==='#fd5043'))
  a.air.ias=300
  assert.ok(draw(a).fills.some(f=>f.at(-1)==='#fd5043'))
  a.flaps=0;a.gear=a.gearTarget=0
  assert.ok(!draw(a).fills.some(f=>f.at(-1)==='#fd5043'))
  a.h=13000
  assert.ok(draw(a).fills.some(f=>f.at(-1)==='#fd5043'))
})

for(const model of ['b748','a380'])test(model+' IAS trend reflects acceleration, rejected takeoff and power loss',()=>{
  const draw=recorder(),a=createFlight('takeoff',{model})
  const arrow=()=>draw(a).lines.find(([x,y,u])=>x===624&&u===624&&y===724)
  assert.equal(arrow(),undefined)
  for(let i=0;i<6000&&a.air.ias<105;i++)step(a,{throttle:1})
  assert.ok(a.iasRate>1&&arrow()[3]<724)
  for(let i=0;i<6000&&a.air.ias>85;i++)step(a,{throttle:0,brake:true})
  assert.ok(a.iasRate< -1&&arrow()[3]>724)
  a.system.gen=a.system.battery=a.system.bus=false
  step(a)
  assert.equal(a.iasRate,0)
  assert.equal(arrow(),undefined)
})

for(const model of ['b748','a380'])test(model+' trajectory marker follows ground track and rolls with the horizon',()=>{
  const a=createFlight('final',{model,crosswind:4})
  assert.equal(flightPathMarker(a),null)
  a.ap.fd=false
  const m=flightPathMarker(a)
  assert.ok(Math.abs(m.slope/rad+3)<.001&&m.x>0&&m.y>0)
  assert.ok(Math.abs(a.air.beta)<1e-7)
  a.bank=Math.PI/2
  const tilted=flightPathMarker(a)
  assert.ok(Math.abs(tilted.x-m.y)<.001&&Math.abs(tilted.y+m.x)<.001)
  a.bank=0;a.yaw+=2*Math.PI
  assert.ok(Math.abs(flightPathMarker(a).x-m.x)<1e-8)
  a.grounded=true
  assert.equal(flightPathMarker(a),null)
})

test('runway occupancy cue excludes parallel traffic, offset flight and a missed approach',()=>{
  const a=createFlight('final'),draw=recorder()
  const t={id:'MD58',phase:'taxi'}
  a.taxiTraffic=[t]
  const cue=()=>draw(a).words.some(w=>w.value==='RWY OCC')
  assert.ok(!cue())
  t.phase='lined'
  assert.ok(cue())
  a.x=370
  assert.ok(!cue())
  a.x=0
  a.vh=2
  assert.ok(!cue())
  a.vh=-3
  t.clear=true
  assert.ok(!cue())
})
