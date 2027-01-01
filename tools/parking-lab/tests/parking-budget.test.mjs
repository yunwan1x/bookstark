import {advanceSignals,operateSignal,LEFT,RIGHT,BOTH} from '../src/vehicles/turn-indicators.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import {parkingBudget} from '../src/rendering/parking-budget.js'
import {driverCars,defaultEye,restoreDriver,driverPreferences} from '../src/controls/drivers.js'

const cockpit={view:0,expand:-1,look:0,headPitch:0,camera:true}
const car={v:1,gear:'D'}
test('原地打方向和短暂停车换挡保持渲染预算，结束观察恢复静帧画质',()=>{
  const b=parkingBudget(),turning={...cockpit,manoeuvring:true}
  const start=b.plan(car,turning,0,true)
  for(let i=1;i<80;i++){
    const s={...car,wheel:540-12*i,v:0,gear:i<40?'D':'R'}
    const frame=b.plan(s,turning,22*i,true)
    assert.equal(frame.width,start.width)
    if(i===40)assert.ok(frame.feed(0,7)&&frame.feed(1,7)&&frame.feed(2,7))
  }
  assert.equal(b.plan({...car,v:0},cockpit,1800,true),null)
})
test('the braking rebound finishes at driving cadence, then restores inspection precision',()=>{
  const b=parkingBudget()
  const stopped={...car,v:0,pitchMotion:-.007}
  assert.equal(b.plan(stopped,cockpit,0,true),null)
  const moving=b.plan(car,cockpit,30,true)
  const rebound=b.plan(stopped,cockpit,60,true)
  assert.equal(moving.width,rebound.width)
  assert.equal(b.plan({...stopped,pitchMotion:0},cockpit,90,true),null)
})

test('a glance prioritises the nearest visible mirror while peripheral glass never skips two frames',()=>{
  const b=parkingBudget()
  const c={...cockpit,look:.8}
  const previous=[true,true,true]
  let deferred=0
  for(let i=0;i<45;i++){
    const centre=Math.floor(i/9)%3
    const frame=b.plan(car,c,i*33,true)
    for(let j=0;j<3;j++){
      const now=frame.feed(j,24,centre)
      if(j===centre)assert.ok(now)
      assert.ok(now||previous[j])
      if(!now)deferred++
      previous[j]=now
    }
  }
  assert.ok(deferred>0)
})

test('a continuous scrape does not make every frame a first impact, and the hood avoids the shadow pass',()=>{
  const b=parkingBudget(),hit={...car,hit:true,contact:{name:'邻车',part:'左侧'}}
  b.plan(car,cockpit,0,true)
  const first=b.plan(hit,cockpit,30,true)
  assert.ok(first.hood&&first.shadow)
  let hood=0,shadow=0
  for(let i=2;i<10;i++){
    const frame=b.plan(hit,cockpit,30*i,true)
    assert.ok(!frame.hood||!frame.shadow&&!frame.glass)
    if(frame.hood)hood++
    if(frame.shadow)shadow++
  }
  assert.equal(hood,2)
  assert.equal(shadow,4)
  const newHit=b.plan({...hit,contact:{name:'墙面',part:'左前角'}},cockpit,300,true)
  assert.ok(newHit.hood&&newHit.shadow)
})
test('normal inspection and all non-driving passes bypass the moving budget',()=>{
  const b=parkingBudget()
  for(const cfg of [{view:1},{view:2},{expand:2},{expand:4},{measure:true},{sensorCapture:true},
    {quiz:true},{glance:[]},{showroom:true},{cockpitMedia:true},{parkingQuality:0}]){
    assert.equal(b.plan(car,{...cockpit,...cfg},100,true),null)
  }
  assert.equal(b.plan(car,cockpit,200,false),null)
  assert.equal(b.plan({...car,v:0},cockpit,200,true),null)
  assert.equal(b.plan(car,cockpit,201,true).compact,true)
})

test('first display, gear change, re-entry and inspection refresh the correct glass',()=>{
  const b=parkingBudget()
  const all=[0,1,2,3,4]
  let t=0
  const frame=(indices=all,c=cockpit,s=car)=>indices.filter(b.plan(s,c,t+=30,true).feed)
  assert.deepEqual(frame(),all)
  assert.deepEqual(frame(),[3,4])
  assert.deepEqual(frame(),[0,1,2])
  assert.deepEqual(frame([0,1,3,4]),[3,4])
  assert.deepEqual(frame(),[0,1,2])
  assert.deepEqual(frame(all,{...cockpit,look:.8}),all)
  assert.deepEqual(frame(all,cockpit,{...car,gear:'R'}),all)
  b.reset()
  assert.deepEqual(frame(),all)
  t+=500
  assert.deepEqual(frame(),all)
})

test('slow frames lower the pixel budget and recovery requires sustained headroom',()=>{
  const b=parkingBudget()
  let t=0
  function drive(n,interval){
    let plan
    for(let i=0;i<n;i++)plan=b.plan(car,cockpit,t+=interval,true)
    return plan.width
  }
  const initial=drive(1,30)
  assert.equal(drive(1,160),initial)
  assert.equal(drive(23,45),initial)
  const low=drive(1,45)
  assert.ok(low<initial)
  assert.equal(drive(95,16),low)
  assert.equal(drive(1,16),initial)
})

test('resizing the main canvas reuses compact feeds until the target format changes',()=>{
  const b=parkingBudget()
  let time=0
  function drive(n,interval){
    let plan,feeds
    for(let i=0;i<n;i++){
      plan=b.plan(car,cockpit,time+=interval,true)
      feeds=[0,1,2,3,4].filter(index=>plan.feed(index,24))
    }
    return {plan,feeds}
  }
  const start=drive(1,16)
  const up=drive(96,16)
  assert.ok(up.plan.width>start.plan.width&&up.plan.compact)
  assert.deepEqual(up.feeds,[0,1,2])
  assert.ok(!up.plan.hood&&!up.plan.glass)
  const finalCompact=drive(96,16)
  assert.ok(finalCompact.plan.compact)
  assert.deepEqual(finalCompact.feeds,[0,1,2])
  const full=drive(96,16)
  assert.equal(full.plan.compact,false)
  assert.deepEqual(full.feeds,[0,1,2,3,4])
  const down=drive(24,45)
  assert.ok(down.plan.compact&&down.plan.hood&&down.plan.glass)
  assert.deepEqual(down.feeds,full.feeds)
  assert.deepEqual(drive(24,45).feeds,[0,1,2])
})

test('quality target persists across vehicle changes and rejects invalid saves',()=>{
  for(const parkingQuality of [0,1,2,3]){
    const prefs=driverPreferences(driverCars[0],{...defaultEye(),parkingQuality},{})
    assert.equal(restoreDriver({...prefs,vehicleId:driverCars[1].id}).settings.parkingQuality,parkingQuality)
  }
  for(const parkingQuality of [undefined,'0',4,null])assert.equal(restoreDriver({parkingQuality}).settings.parkingQuality,undefined)
})

test('monitor panes stay on the same pose and lamp changes bypass the schedule',()=>{
  const b=parkingBudget()
  const frame=(t,s=car)=>b.plan(s,cockpit,t,true)
  frame(0).feed(3,8)
  frame(30).feed(3,8)
  const both=frame(60)
  assert.equal(both.feed(3,24),true)
  assert.equal(both.feed(4,24),true)
  const brake=frame(90,{...car,braking:true})
  assert.ok(brake.instruments&&brake.hood&&brake.floor&&brake.shadow&&brake.glass)
  assert.ok([0,1,2,3,4].every(i=>brake.feed(i,24)))
})
test('a slow device keeps a minimum driving resolution and never suppresses a feed for two consecutive frames',()=>{
  for(const camera of [true,false]){
    const b=parkingBudget(),last=Array(5).fill(true)
    for(let i=0;i<180;i++){
      const plan=b.plan(car,{...cockpit,camera},40*i,true)
      assert.ok(plan.width>=672)
      for(let j=0;j<5;j++){
        const update=plan.feed(j,24)
        assert.ok(last[j]||update)
        last[j]=update
      }
    }
  }
})

test('高速均衡优先保留主视角抗锯齿，驾驶模式和跟车视角改变时立即更新',()=>{
  const b=parkingBudget(),c={...cockpit,highway:true,camera:false}
  let t=0
  const drive=(mode,options={})=>b.plan({...car,v:28,highway:{mode}},{...c,...options},t+=26,true)
  const first=drive('auto')
  assert.ok(first.compact&&first.antialias)
  assert.equal(first.width,960)
  assert.ok(first.hood&&first.glass&&first.instruments)
  assert.deepEqual([0,1,2].filter(i=>first.feed(i,0)),[0,1,2])
  for(const mode of ['assist','manual','auto']){
    const change=drive(mode)
    assert.ok(change.hood&&change.instruments&&change.glass)
    const feeds=[0,1,2]
    assert.deepEqual(feeds.filter(i=>change.feed(i,0)),feeds)
    const a=drive(mode)
    for(const i of [0,2])assert.ok(a.feed(i,0))
    assert.equal(a.feed(1,0),!a.hood)
    const d=drive(mode)
    for(const i of [0,2])assert.ok(d.feed(i,0))
    assert.equal(d.feed(1,0),!d.hood)
    assert.notEqual(a.hood,d.hood)
  }
  assert.ok(drive('manual',{view:2}).hood)
  assert.ok(drive('manual').instruments)
  for(const opt of [{stopped:true},{expand:1},{parkingQuality:0}])assert.equal(drive('assist',opt),null)
  assert.equal(drive('assist',{parkingQuality:2}).antialias,false)
  assert.equal(drive('auto',{parkingQuality:3}).antialias,false)
  assert.equal(b.plan(car,cockpit,t+=33,true).width,832)
})

test('持续过载时错开镜面，打灯和回头仍优先显示，恢复余量后重启多采样',()=>{
  const b=parkingBudget(),c={...cockpit,highway:true,camera:false}
  let now=0
  const road={...car,v:28,highway:{mode:'manual'}}
  const drive=(dt=42,look=0)=>b.plan(road,{...c,look},now+=dt,true)
  drive()
  for(let i=0;i<47;i++)assert.ok(drive().antialias)
  assert.equal(drive().antialias,false)
  let prev=true,skipped=0
  for(let i=0;i<24;i++){
    const a=drive()
    const wing=a.feed(0,7)
    assert.equal(a.feed(2,7),wing)
    assert.ok(wing||prev)
    if(!wing)skipped++
    prev=wing
  }
  assert.ok(skipped>0)
  for(let i=0;i<24;i++){
    road.indicatorBits=i<12?1:0
    const f=drive(42,i<12?0:.8)
    assert.ok(f.feed(0,7)&&f.feed(2,7))
  }
  for(let i=0;i<143;i++)assert.equal(drive(16).antialias,false)
  assert.ok(drive(16).antialias)
})

test('高速连续掉帧降低像素预算，恢复清晰度需要持续余量',()=>{
  const b=parkingBudget(),c={...cockpit,highway:true,camera:false}
  let now=0
  const road={...car,v:28,highway:{mode:'manual'}}
  const drive=dt=>b.plan(road,c,now+=dt,true)
  const start=drive(30)
  for(let i=0;i<96;i++)assert.equal(drive(i%3===0?16.7:34).width,start.width)
  for(let i=0;i<24;i++)assert.equal(drive(33.33).width,start.width)
  for(let i=0;i<23;i++)drive(40)
  const lower=drive(40)
  assert.ok(lower.width<start.width&&lower.antialias)
  for(let i=0;i<95;i++)drive(16)
  assert.equal(drive(16).width,start.width)
  assert.equal(b.plan({...road,v:0},c,now+=30,true),null)
})

test('高速的连续超长帧不能卡在最高补绘负载，单次卡顿和恢复画质仍独立',()=>{
  const b=parkingBudget(),c={...cockpit,highway:true,camera:false}
  const state={...car,v:28,highway:{mode:'auto'},gap:25}
  let t=0
  const frame=dt=>b.plan(state,c,t+=dt,true)
  frame(0)
  for(const dt of [1800,30,225,29])assert.equal(frame(dt).width,960)
  let mirrors=0,hood=0,full=0
  for(let i=0;i<12;i++){
    const a=frame(200)
    mirrors+=[0,1,2].filter(j=>a.feed(j,7)).length
    if(a.hood)hood++
    if(a.antialias)full++
    if(i>0)assert.equal(a.width,672)
  }
  assert.ok(mirrors<=22&&hood<=5&&full===1,JSON.stringify({mirrors,hood,full}))
  const braked=b.plan({...state,braking:true},c,t+=300,true)
  assert.ok([0,1,2].every(i=>braked.feed(i,7)))
  let recovered
  for(let i=0;i<300;i++)recovered=frame(16)
  assert.ok(recovered.antialias&&recovered.width>=960)
})

test('自由行驶高速主路连续半秒长帧时错开三面镜片，打灯或制动恢复刷新',()=>{
  const b=parkingBudget(),c={...cockpit,freeDrive:true,onExpressway:true,camera:false}
  const drive={...car,v:26,gap:12}
  let t=0
  const frame=extra=>{
    const a=b.plan({...drive,...extra},c,t+=500,true)
    return [0,1,2].filter(i=>a.feed(i,7))
  }
  assert.equal(frame().length,3)
  assert.equal(frame().length,3)
  const staggered=[frame(),frame()]
  assert.ok(staggered.every(a=>a.length<3))
  assert.equal(new Set(staggered.flat()).size,3)
  assert.equal(frame({braking:true}).length,3)
  assert.equal(frame({indicatorLever:LEFT}).length,3)
})

test('流畅与优先档从连续超长帧恢复后，外后视镜也会退出错峰',()=>{
  for(const parkingQuality of [2,3]){
    const b=parkingBudget(),c={...cockpit,highway:true,camera:false,parkingQuality}
    const state={...car,v:28,highway:{mode:'auto'},gap:25}
    let t=0
    const side=dt=>b.plan(state,c,t+=dt,true).feed(0,7)
    side(0);side(180)
    assert.ok([side(180),side(180)].includes(false))
    for(let i=0;i<156;i++)side(16)
    assert.ok(side(16)&&side(16))
  }
})

test('city traffic continues moving at a red light, pause and the starting card still use full resolution',()=>{
  const b=parkingBudget(),c={...cockpit,highway:true,camera:false}
  const wait={...car,v:0,highway:{city:{s:0}}}
  assert.equal(b.plan(wait,c,0,true),null)
  wait.highway.city.s=1330
  const drive=b.plan({...wait,v:3},c,30,true)
  assert.equal(b.plan(wait,c,64,true).width,drive.width)
  assert.equal(b.plan(wait,{...c,stopped:true},94,true),null)
  assert.equal(b.plan({...wait,highway:{}},c,124,true),null)
})

test('自由行驶连续慢帧提前收紧预算，单帧抖动与后台恢复不降档，画质能回升',()=>{
  const b=parkingBudget(),c={...cockpit,freeDrive:true,parkingQuality:1}
  let time=0
  const frame=dt=>b.plan(car,c,time+=dt,true)
  assert.equal(frame(0).width,832)
  for(const dt of [57,16,65,1200,80,33,61])assert.equal(frame(dt).width,832)
  assert.equal(frame(59).width,672)
  for(let i=0;i<144;i++)assert.equal(frame(16).width,672)
  for(let i=0;i<380;i++)frame(16)
  assert.ok(frame(16).width>=832)
  assert.equal(b.plan(car,{...c,stopped:true},time+30,true),null)
})

test('从高速切入自由驾驶独立选择首帧分辨率，切回高速恢复原档',()=>{
  const b=parkingBudget(),c={...cockpit,parkingQuality:1}
  const drive=(free,t)=>b.plan(car,{...c,highway:!free,freeDrive:free},t,true)
  assert.equal(drive(false,0).width,960)
  assert.equal(drive(true,20).width,832)
  assert.equal(drive(true,88).width,832)
  assert.equal(drive(true,149).width,672)
  const back=drive(false,200)
  assert.equal(back.width,960)
  assert.ok(back.hood&&back.instruments&&back.shadow&&back.glass)
})

test('持续过载不连续触发五路补绘，倒车、刹车、近障碍、打灯及长暂停恢复强制刷新',()=>{
  const b=parkingBudget(),c={...cockpit,parkingQuality:1,freeDrive:true}
  let time=0
  const step=(changes={},dt=85)=>{
    const frame=b.plan({gear:'D',v:7,gap:3,...changes},c,time+=dt,true)
    return [0,1,2,3,4].map(i=>frame.feed(i,24))
  }
  assert.ok(step().every(Boolean))
  assert.ok(step().every(Boolean))
  let prev
  for(let i=0;i<12;i++){
    const now=step()
    assert.equal(now[3],now[4])
    assert.ok(!now.every(Boolean))
    if(prev)assert.ok(now.every((v,i)=>v||prev[i]))
    prev=now
  }
  for(const state of [{gear:'R'},{braking:true},{gap:.42},{indicatorBits:LEFT},{hit:true}]){
    for(let i=0;i<3;i++)assert.ok(step(state).every(Boolean))
  }
  step()
  assert.ok(step({},850).every(Boolean))
})

test('均衡画质下仪表上传与后摄及俯视图错开，同时保留换挡与近距离刷新',()=>{
  const b=parkingBudget(),c={...cockpit,parkingQuality:1,freeDrive:true}
  let time=0
  const step=(changes={})=>{
    const f=b.plan({gear:'D',v:6,gap:3,...changes},c,time+=34,true)
    const rear=f.feed(3,24)
    assert.equal(f.feed(4,24),rear)
    return [f.instruments,rear,f.glass]
  }
  for(let i=0;i<96;i++)step()
  const frames=Array.from({length:48},()=>step())
  for(let i=0;i<3;i++)assert.equal(frames.filter(f=>f[i]).length,12)
  for(const [digits,rear,glass] of frames)assert.ok(!digits||!rear&&!glass)
  assert.deepEqual(step({gear:'R'}),[true,true,true])
  for(let i=0;i<6;i++)assert.equal(step({gap:.26})[0],true)
})

test('free driving keeps all three mirrors live at rest, then refreshes immediately on leaving Park',()=>{
  const b=parkingBudget(),s={v:0,gear:'P'},view={...cockpit,freeDrive:true,parkingQuality:1}
  const updates=[]
  for(let i=0;i<96;i++){
    const plan=b.plan(s,view,i*32,true)
    const mirrors=[0,1,2].filter(j=>plan.feed(j,7))
    if(i>=72)updates.push({mirrors,hood:plan.hood})
  }
  for(let i=0;i<24;i+=3){
    assert.deepEqual(updates.slice(i,i+3).flatMap(f=>f.mirrors).sort(),[0,1,2])
  }
  assert.equal(updates.filter(f=>f.hood).length,3)
  const reverse=b.plan({...s,gear:'R'},view,96*32,true)
  assert.ok(reverse.hood&&[0,1,2].every(j=>reverse.feed(j,7)))
})

test('free driving staggers secondary captures without slowing reverse, inspection or close obstacles',()=>{
  const b=parkingBudget(),view={...cockpit,freeDrive:true,parkingQuality:1}
  const car={v:7,gear:'D',gap:1.6}
  let now=0
  function pass(state,extra={}){
    const t=b.plan({...car,...state},{...view,...extra},now+=34,true)
    const a=t.feed(3,24),c=t.feed(4,24)
    assert.equal(a,c)
    return {monitor:a,shadow:t.shadow,hood:t.hood}
  }
  for(let i=0;i<96;i++)pass()
  const run=Array.from({length:24},()=>pass())
  assert.equal(run.filter(f=>f.monitor).length,6)
  for(const k of ['shadow','hood'])assert.equal(run.filter(f=>f[k]).length,3)
  for(const [state,extra] of [[{gap:.2}],[{gear:'R',v:-2}],[{v:.62}],[{indicatorBits:1}],[{},{look:.43}]]){
    pass(state,extra)
    for(let i=0;i<4;i++){
      const a=pass(state,extra),c=pass(state,extra)
      assert.ok(a.monitor||c.monitor)
    }
  }
})

test('转向灯灭灯半周期仍保持同侧镜面刷新，高速自动变道和双闪也适用',()=>{
  for(const mode of ['freeDrive','highway'])for(const selected of [LEFT,RIGHT,BOTH]){
    const b=parkingBudget(),c={...cockpit,[mode]:true,camera:false,parkingQuality:1}
    const s={v:20,gear:'D',gap:2}
    if(mode==='highway')s.highway={mode:'auto',ego:{signal:0}}
    let t=0
    const frame=()=>{
      const q=b.plan(s,c,t+=30,true)
      return [0,1,2].map(i=>q.feed(i,7,1))
    }
    let skipped=0
    for(let i=0;i<120;i++)if(!frame()[0])skipped++
    assert.ok(skipped)
    if(s.highway&&selected!==BOTH)s.highway.ego.signal=selected===LEFT?-1:1
    else operateSignal(s,selected,t)
    for(let i=0;i<26;i++){
      if(s.highway)s.blink=i<13
      else advanceSignals(s,t)
      const mirrors=frame()
      if(selected&LEFT)assert.ok(mirrors[0])
      if(selected&RIGHT)assert.ok(mirrors[2])
    }
  }
})

test('straight pull-away cycles mirrors and preserves parking camera cadence and close hazard priority',()=>{
  const view={...cockpit,freeDrive:true,parkingQuality:1}
  const b=parkingBudget()
  let now=0
  const step=(changes={},config={})=>{
    const f=b.plan({gear:'D',gap:.94,wheel:0,v:.46,...changes},{...view,...config},now+=34,true)
    return [0,1,2,3,4].map(i=>f.feed(i,24))
  }
  for(let i=0;i<100;i++)step()
  const t=Array.from({length:12},()=>step())
  for(let i=0;i<5;i++)assert.equal(t.filter(x=>x[i]).length,i>=3?6:4)
  assert.ok(t.every(x=>x[3]===x[4]&&x.slice(0,3).filter(Boolean).length===1))
  for(const s of [{gap:.59},{wheel:34},{braking:true},{gear:'R'}]){
    step(s)
    const a=step(s),c=step(s)
    assert.ok(a.every((f,i)=>f||c[i]))
  }
  for(let i=0;i<5;i++)assert.ok(step({},{look:-.51})[0])
})

test('only low-budget straight driving uses the small peripheral grid, with immediate inspection priority',()=>{
  const b=parkingBudget(),view={...cockpit,freeDrive:true,parkingQuality:1}
  let t=0
  const plan=(state={},config={})=>b.plan({gear:'D',gap:1.8,wheel:0,v:7,...state},{...view,...config},t+=33,true)
  assert.equal(plan().peripheral,false)
  for(let i=0;i<90;i++)plan()
  assert.equal(plan().peripheral,true)
  assert.equal(plan({gear:'P',v:0}).peripheral,true)
  for(const change of [{gear:'R',v:-1},{gap:.4},{wheel:-45},{braking:true},{hit:true},{indicatorBits:LEFT}]){
    assert.equal(plan(change).peripheral,false)
  }
  for(const change of [{look:.42},{headPitch:-.23}])assert.equal(plan({},change).peripheral,false)
  assert.equal(plan({},{expand:0}),null)
  assert.equal(plan({},{freeDrive:false,highway:true}).peripheral,false)
})

test('automatic parking screen cutoff refreshes the instruments without synchronising every other camera',()=>{
  const view={...cockpit,freeDrive:true,parkingQuality:1}
  const b=parkingBudget()
  let t=0
  const sample=(camera,extra={})=>{
    const f=b.plan({gear:'D',gap:1.45,wheel:0,v:3.4,...extra},{...view,camera},t+=35,true)
    const count=[0,1,2].filter(i=>f.feed(i,7)).length
    const feeds=camera?[f.feed(3,24),f.feed(4,24)]:[]
    return {f,count,feeds}
  }
  for(let i=0;i<96;i++)sample(true)
  for(let i=0;i<6;i++){
    const off=sample(false)
    assert.equal(off.count,1)
    assert.ok(off.f.instruments)
    const on=sample(true,{v:2})
    assert.deepEqual(on.feeds,[true,true])
    assert.equal(on.count,1)
  }
  assert.equal(sample(false,{braking:true}).count,3)
  assert.equal(sample(true,{gear:'R',v:-1}).count,3)
})

test('straight ramp exit under sustained load reduces paired console draws, preserving reverse and hazard checks',()=>{
  const b=parkingBudget(),view={...cockpit,freeDrive:true,parkingQuality:1,onRamp:true}
  let t=0
  const sample=(extra={})=>{
    const f=b.plan({gear:'D',gap:1.4,wheel:0,v:.7,...extra},view,t+=36,true)
    const rear=f.feed(3,24)
    assert.equal(f.feed(4,24),rear)
    return rear
  }
  for(let i=0;i<96;i++)sample()
  assert.equal(Array.from({length:12},()=>sample()).filter(Boolean).length,3)
  for(const extra of [{gap:.4},{wheel:-21},{braking:true},{indicatorBits:1},{gear:'R',v:-.7}]){
    sample(extra)
    for(let i=0;i<6;i++){
      const a=sample(extra),c=sample(extra)
      assert.ok(a||c)
    }
  }
})

test('busy streets can reduce the straight-ahead workload and restore detail for a driver check',()=>{
  const b=parkingBudget(),view={...cockpit,freeDrive:true,parkingQuality:1,streetTraffic:true}
  let t=0
  const sample=(extra={},cfg={})=>b.plan({gear:'D',gap:1.8,wheel:0,v:6,...extra},{...view,...cfg},t+=35,true)
  for(let i=0;i<44;i++)assert.ok(sample().width>=672)
  for(let i=0;i<60;i++)sample()
  assert.equal(sample().width,560)
  for(const extra of [{gear:'R',v:-1},{gap:.4},{braking:true},{hit:true},{indicatorBits:LEFT},{wheel:23}])
    assert.equal(sample(extra).width,672)
  for(const cfg of [{look:.42},{headPitch:-.25},{streetTraffic:false}])assert.equal(sample({},cfg).width,672)
})

test('the extra ramp budget needs sustained pressure and exits immediately on inspection or close manoeuvres',()=>{
  const b=parkingBudget(),view={...cockpit,freeDrive:true,parkingQuality:1,onRamp:true}
  let t=0
  const sample=(extra={},cfg={},dt=35)=>b.plan({gear:'D',gap:.94,wheel:0,v:1,...extra},{...view,...cfg},t+=dt,true)
  for(let i=0;i<44;i++)assert.ok(sample().width>=672)
  for(let i=0;i<60;i++)sample()
  assert.equal(sample().width,560)
  const updates=()=>{
    const f=sample()
    return [0,1,2,3,4].filter(i=>f.feed(i,24))
  }
  updates()
  for(let i=0;i<3;i++){
    const cycle=Array.from({length:4},updates)
    assert.deepEqual(cycle.flat().sort(),[0,1,2,3,4])
    assert.ok(cycle.every(ids=>ids.length===1||ids.join(',')==='3,4'))
  }
  for(const extra of [{gear:'R',v:-1},{gap:.4},{braking:true},{hit:true},{indicatorBits:LEFT},{wheel:-23}]){
    assert.equal(sample(extra).width,672)
  }
  for(const cfg of [{look:.42},{headPitch:-.25},{onRamp:false}])assert.equal(sample({},cfg).width,672)
  for(let i=0;i<196;i++)sample({},{},16)
  assert.ok(sample().width>=672)
})
