import {parkingDamage} from './physics/body-damage.js'
import {journeySound} from './controls/journey-sound.js'
import {availableCoach,takeCoach,returnCoach,toggleDoor,doorLock,coachSpec} from './scenes/free/bus-duty.js'
import {roadUnder,settleRoad} from './physics/road-contact.js'
import {freeLayout} from './scenes/free/journey.js'
import {takeHeavy,leaveHeavy,heavyCommand,heavyDoor,parkedHeavy} from './scenes/free/heavy-duty.js'
import {driveLock} from './scenes/free/heavy-work.js'
import {journeyPanel} from './scenes/free/interface.js'
import {exitRestriction} from './scenes/free/access.js'
import {driverPanel} from './driver/panel.js'
import {pickupLayout,parkedInBay} from './driver/trip.js'
import {walkGuide} from './walk/guide.js'
import {bindWalk} from './walk/walk.js'
import {bindSealCockpit} from './controls/seal-cockpit.js'
import {supportsSealHeadlamps,supportsSealCabinLights} from './vehicles/sealdmi-control-lamps.js'
import {supportsHeadlamps} from './vehicles/su7-headlamps.js'
import {supportsWipers,stepWiper} from './controls/wipers.js'
import {practicePedals,pedalPresets} from './controls/pedal-force.js'
import {bindEquipment} from './controls/vehicle-equipment.js'
import {BOTH,operateSignal,advanceSignals,selectedSignals,cancelOnReturn,HALF_FLASH_MS} from './vehicles/turn-indicators.js'
import {movementText} from './vehicles/drive-status.js'
import {highwayTrip,highwayTitle,cityTitle} from './scenes/highway/highway-ui.js'
import {damageCamera,initialOrbit} from './vehicles/exterior.js'
import {bindDriving,bindGearPedals,menus,bindGlance,driveClock} from './controls/driving-input.js'
import {quickSteering,precisionTurns} from './controls/quick-steer.js'
import {bindFreeLook} from './controls/free-look.js'
import {showFrame} from './rendering/sensor-view.js'
import {humanSettings} from './controls/human-profile.js'
import {humanPanel,calibrationLab} from './ui/lab-panel.js'
import {createMeasure} from './training/measure.js'
import {headControls} from './camera/head.js'
import {lookAtMirror,kerbMirror} from './mirrors/optics.js'
import {placeGaze,placeLesson} from './training/lesson-placement.js'
import {adjustSeat} from './controls/adjust-seat.js'
import {seatLimits} from './controls/seat-limits.js'
import {driverCars,baseDriver,defaultEye,driverPreferences,restoreDriver,profileFor,adaptiveFov,setDriverDisplays} from './controls/drivers.js'
import {localCars} from './vehicles/mod-mesh.js'
import {showCars} from './scenes/showroom/showroom.js'
import {setupPractice} from './training/practice.js'
import {readout} from './cockpit/steering-readout.js'
import {calibrationForm} from './cockpit/steering.js'
import {newAttempt,observeTrial,resultText,evaluateTrial,hintFor,reverseAngle,randomStart,unwind} from './training/training.js'
import {setObstacle,practiceProp,fits,warningRange} from './training/risk.js'
import {setupDimensions,routeWarnings} from './physics/dimensions.js'
import {milestones,laneGuide} from './training/lesson.js'
import {adjacentScene,bindScenePick,sceneMenu,sceneTitle,siteInfo} from './ui/scene-picker.js'
import {scenes,makeLayout} from './scenes/garage/layout.js'
import {angles,assess,curvature} from './physics/physics.js'
import {createState,shiftGear,step,demoFrames,nearest,forecast} from './physics/motor.js'
import {makeRenderer,blind} from './rendering/render.js'
import {svg} from './ui/icons.js'
import {openMarks,updateMarks} from './ui/marks.js'
import {cockpitSound} from './controls/cockpit-sound.js'
import {parkingAlertSession} from './controls/obstacle-audio.js'
import {collisionWarning} from './ui/collision-warning.js'
import {parkingZones} from './physics/parking-zones.js'
import {parkingSonar} from './physics/parking-sonar.js'
import {createOutdoorCard} from './training/coach-card.js'
import {carMetrics} from './scenes/outdoor/outdoor-layout.js'

const $=q=>document.querySelector(q), $$=q=>[...document.querySelectorAll(q)]
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
const cm=x=>Math.round(x*100)+' cm',speed=s=>(Math.abs(s.v)*3.6).toFixed(1)
const degrees=a=>(Math.abs(a)*180/Math.PI).toFixed(1)+'°'
const cfg={...defaultEye(),...pedalPresets({}),miniOnLook:matchMedia('(any-pointer: coarse)').matches,cut:.8,coach:false,modsOnly:false,view:0,look:0,headPitch:0,orbit:-.62,expand:-1,parkingQuality:1,realistic:true,autoDip:false,radarZones:true,creep:true,returnMode:2,mirrorSize:0,assist:false,extraTracks:false,camera:false,xray:false}
cfg.hud=true;cfg.warningVolume=65;cfg.roadVolume=60
// A precise angle is a held command. A drag target is just the last motion
// of the hand, which can finish after pointerup because the rack is limited.
let highway,walk,occupant,journey
let fixedAngle=false,dragTarget=false
let index=0,car=driverCars[0],layout,s,renderer,dirty=true,lockTarget=null,dir=1
let practice,head,measure,guideLane,driving,menu,quick,freeLook,outdoorCard,equipment,cockpit,cancelTouches
let kerbLook=false
let panel='',mirror=0,history=[],film=null,rate=1,clock=0,lookTime=0,warnUntil=0,paused=false
const controls={gas:new Set(),left:new Set(),right:new Set(),brake:new Set()}
const brakes=controls.brake
let actions=new Set(),brakeTap=false,tuneLook
function release(name){controls[name].clear();actions.delete(name)}
let trial=newAttempt(),standard,quiz=null,quizScore={right:0,count:0},examScore={right:0,count:0}
const assisted=()=>{if(cfg.exam&&!trial.submitted)trial.assisted=true}
const isLocked=()=>!!walk?.active||!!highway||paused||!!quiz||trial.submitted
const lessonHint=()=>warnings[index]?'仅手动练习 · '+warnings[index]:cfg.exam?'独立练习的起点有变化。请自行观察，停稳挂 P 后提交。':layout===standard?hintFor(index,layout,car):'本段从变化后的起点接管。请根据当前车位线、车头方向和镜面判断，标准示范的起打位置可能不适用。'
const refresh=()=>{dirty=true}
let settleViewAt=0
const carSound=cockpitSound({hint:notify,outside:()=>cfg.view!==0})
const roadAudio=journeySound(carSound,notify,cfg,()=>{save();refresh()})
const sonarDistance=parkingSonar(),zones=parkingZones()
const proximity=$('#parkingZone'),hazardPanel=$('#hazard')
const parkAlerts=parkingAlertSession({radar:carSound.radar,impact:carSound.impact,silence:carSound.silenceWarnings})
const impactHUD=collisionWarning($('#collisionWarning'))
let soundFocused=true
function alertLevel(){
  return soundFocused&&!document.hidden&&!film&&!isLocked()&&!panel&&!menu?.active()&&
    !measure?.active&&!document.body.classList.contains('showroom')&&carSound.ready?cfg.warningVolume/100:0
}
function updateParkingCues(now){
  // One common case is a stationary wheel or bumper pressed against the
  // same wall for many frames. Share the per-object clearance query.
  let last,clear
  function separated(o){
    if(o!==last){last=o;clear=!layout.obstacles.includes(o)||s.gap>.06||nearest(s.pose,layout,currentCar(),null,s.wheel,[o])>.06}
    return clear
  }
  const enabled=(!layout.freeDrive||Math.abs(s.v)<3.5)&&cfg.radarZones&&!cfg.exam&&!film&&!panel&&!quiz&&!measure?.active&&!trial.submitted&&cfg.view!==3
  const reading=enabled?zones(s,layout,currentCar()):null
  if(now!==undefined){
    const hidden=!reading||!!s.hit||!!s.rigid?.still||paused
    if(proximity.hidden!==hidden)proximity.hidden=hidden
    const message=hidden?'':reading.label+' · '+cm(reading.distance)
    // The prediction already displays forward/reverse travel. Keep a
    // separate side clearance on that same panel when paths differ.
    const side=hidden||reading.label.endsWith('方')?'':message
    if(side!==hazardPanel.dataset.zone)hazardPanel.dataset.zone=side
    if(!hidden){
      if(proximity.textContent!==message)proximity.textContent=message
      const level=reading.distance<.25?'close':reading.distance<.55?'near':'clear'
      if(proximity.dataset.level!==level)proximity.dataset.level=level
    }
  }
  parkAlerts.update(s,layout.freeDrive&&Math.abs(s.v)>3.5?0:alertLevel(),()=>enabled?(reading?.distance??Infinity):sonarDistance(s,layout,currentCar()),separated)
  impactHUD.prune(separated)
  if(now!==undefined)impactHUD.draw(now)
}
function parkingImpact(object,normalMps,hit,frame,slide){
  if(!layout.session?.bus&&!localCars.has(car.id))parkingDamage(s,car,object,normalMps,hit,frame,slide)
  parkAlerts.contact(object,normalMps,alertLevel)
  impactHUD.parking(object,normalMps,hit)
}
let warnings=[]
const currentCar=()=>layout?.session?.bus?layout.session.car:car
const state=()=>film?film.frames[film.i]:s
// A lesson or replay can be many metres away from the live practice car.
// Aim the external camera from the pose currently on the timeline.
const parkingOrbit=()=>layout.freeDrive?0:initialOrbit(state().pose,car,layout,$('#world').clientWidth/Math.max(1,$('#world').clientHeight))
function captureEyes(){
  const {look,headPitch,seat,side,height,fov,convex,radius,mirror,camera,cut}=cfg
  const expand=cfg.view===0?cfg.expand:-1
  return {...humanSettings(cfg),look,headPitch,seat,side,height,fov,autoFov:cfg.autoFov,autoDip:cfg.autoDip,convex,radius,mirror:mirror.map(a=>a.slice()),camera,cut,
    inspection:expand>=0?{expand,kerb:expand===2&&kerbLook}:null}
}
function restoreEyes(eyes){
  if(!eyes)return
  const {inspection,mirror,...driver}=eyes
  Object.assign(cfg,driver,{mirror:mirror.map(a=>a.slice())})
  if(film)film.inspection=inspection
  cfg.expand=cfg.view===0?(inspection?.expand??-1):-1
  kerbLook=cfg.expand===2&&!!inspection?.kerb
}
function leaveFilm(){
  if(!film)return
  head.close()
  const {prev,initialEyes}=film
  film=null
  view(prev)
  restoreEyes(initialEyes)
  setObstacle(layout,s.prop)
}
// Recreate the same optical pose on a synchronous mark pick as on the
// previous driving frame. Never overwrite the calibrated carrier angles.
function applyMirrorView(settings,st,inspected){
  const normal=settings.view===0&&settings.expand<0
  settings.kerb=kerbLook||!!inspected?.kerb||
    !!(settings.autoDip&&st.gear==='R'&&normal&&!measure.active&&!panel&&!quiz&&!settings.unassisted)
  if(settings.kerb)settings.mirror=kerbMirror(car,settings)
  return settings
}
const markApi=settings=>({dipped:settings?.kerb,sight:renderer.sight,lookAtMirror:i=>lookAtMirror(car,cfg,i),config:cfg,localCars,film:!!film,onAssist:assisted,car,layout,index,s:state(),close,refresh,notify,flat:renderer.flat,
  pause(){if(film)takeover();halt()},
  capture(){
    const st=state()
    renderer.draw(st,applyMirrorView({...cfg},st),layout,car)
    return $('#world')
  },
  restore(snapshot){
    close();beginSegment(snapshot)
  }})
function notify(msg,ms=2550,source=''){
  warnUntil=performance.now()+ms
  $('#notice').dataset.source=source
  $('#notice').classList.remove('score');$('#notice').innerText=msg;$('#notice').hidden=false
}
// Each vehicle keeps its own settings. Keep the old top-level fields for V3 readers.
let profiles={}
function switchCar(next){
  cockpit?.reset()
  save()
  const profile=profileFor(next,profiles)
  car=profile.car
  setDriverDisplays(cfg,car,profiles)
  Object.assign(cfg,profile.eyes);limitSeat()
}
function limitSeat(){
  let {min,max}=seatLimits(car)
  if(min>0||max<0){
    const base=baseDriver(car)
    const eye=base?.eye
    const alternative={...car,eye}
    const range=seatLimits(alternative)
    car=range.min<=0&&range.max>=0?alternative:base||driverCars[0]
    ;({min,max}=seatLimits(car))
  }
  cfg.height=clamp(cfg.height,min,max)
}
function save(){
  if(car.id!=='sealdmi'){cfg.generalHud=cfg.hud;cfg.generalCamera=cfg.camera}
  const prefs=driverPreferences(car,{...cfg,...film?.initialEyes},profiles)
  try{localStorage.setItem('b2prefs',JSON.stringify(prefs))}catch{}
}
function halt(exitLook=true){
  layout?.roadAudio?.quiet();parkAlerts.quiet()
  cancelTouches?.()
  cockpit?.clear()
  quick?.close()
  freeLook?.cancel(exitLook!==false)
  driving?.cancel()
  const stopped=!film&&(s.v!==0||!s.hold)
  for(const name in controls)release(name)
  brakeTap=false;lockTarget=null;dragTarget=false;s.returnMotion=null;delete s.rigid;s.v=0;s.hold=true
  delete s.traction;delete s.brakeRise;delete s.axleThrust;delete s.releaseDrag
  // A stopped tyre can still be on top of a grate or speed hump. Retain
  // settled heights, and remove only residual motion when parking mid-bounce.
  // At handover the session has already selected the incoming vehicle.
  if(s.roadRide?.active)settleRoad(s,s===layout.session?.duty?.state?layout.session.duty.spec||coachSpec:car,roadUnder(layout,s.pose),0)
  delete s.pitchMotion;delete s.rollMotion;delete s.pitchRate;delete s.rollRate
  delete s.support
  if(!s.wheel)fixedAngle=false
  if(film)film.play=false
  if(stopped){
    assisted()
    record()
    if(history.length)history.at(-1).autoStopped=true
  }else if(!film)recordPedalEdge()
  refresh()
}
const pedalFrame=(tap=false)=>practicePedals(cfg,actions.has('gas'),actions.has('brake')||tap)
function record(reset=false,orderGap=.025){
  if(layout?.freeDrive){if(reset)history=[];return}
  if(reset){history=[];clock=lookTime=0}
  else{
    clock+=lookTime;lookTime=0
    if(history.at(-1)?.t>=clock)clock+=orderGap
  }
  // The one-step brakeTap latch is an integration aid. It must not
  // reapply a pedal that the learner already released in recorded frames.
  history.push({...s,...pedalFrame(),pose:{...s.pose},t:clock,eyes:captureEyes(),blindRisk:false})
  if(history.length>7200)history.shift()
}
function recordPedalEdge(){
  const last=history.at(-1)
  if(!last||film)return
  const {gas,braking}=pedalFrame()
  // Tie-break simultaneous controls without inserting a visible 25 ms hold.
  if(last.gas!==gas||last.braking!==braking)record(false,.000001)
}
function stockHeadlamps(){
  const mod=localCars.has(car.id)
  return supportsHeadlamps(car,layout,mod)||supportsSealHeadlamps(car,layout,mod)
}
function reset(rebuild=false,exam=false,pickup=false,travel=false){
  delete cfg.damageCheck
  roadAudio.release()
  if(layout?.freeDrive){layout.persist();journey.attach(null)}
  settleViewAt=0
  occupant?.reset()
  parkAlerts.reset();impactHUD.reset()
  equipment?.close()
  kerbLook=false
  if(film)leaveFilm()
  close()
  fitFov()
  if(rebuild||!standard){
    warnings=routeWarnings(car,cfg.modsOnly,[...localCars.keys()])
    standard=makeLayout(index,car,cfg.modsOnly,[...localCars.keys()])
    standard.includeMirrors=true
    guideLane=standard.narrowLane&&!warnings[index]?laneGuide(standard,car):null
  }
  const prev=layout
  setObstacle(standard,null)
  layout=exam&&!warnings[index]?randomStart(standard,car,index):null
  cfg.exam=!!layout
  if(pickup)layout=pickupLayout(car,cfg.modsOnly,[...localCars.keys()])
  quiz=null;trial=newAttempt(cfg.exam?'独立练习':'自由练习')
  if(travel){
    let storage
    try{storage=localStorage}catch{}
    layout=freeLayout(car,cfg.modsOnly,[...localCars.keys()],storage)
    layout.siteDesc='自由行驶 · 地库、老街、市区和高速均可往返。按 M 查看地图。'
  }
  if(!layout)layout=standard
  layout.roadAudio=roadAudio
  if(prev!==layout||rebuild)renderer.load(layout,car)
  setObstacle(layout,null);cfg.look=cfg.headPitch=0;head?.close();outdoorCard?.reset()
  s=createState(layout,car);film=null;fixedAngle=false;halt()
  if(pickup)s.gear='P'
  if(travel){
    if(stockHeadlamps()&&['off','low','high'].includes(layout.session.lights))s.headlampMode=layout.session.lights
    if(layout.session.resumeHeavy){
      const restored=takeHeavy(layout,s,layout.session.resumeHeavy)
      if(typeof restored!=='string')s=restored
      else layout.session.resumeError=restored
    }
    layout.advance(s,0)
    journey.attach(layout)
    cfg.view=0
  }
  cfg.expand=-1;cfg.look=0;cfg.orbit=parkingOrbit()
  record(true)
  cfg.autoOrbit=cfg.orbit
  dir=Math.sign(standard.route[0].wheel)||1
  warnUntil=0;$('#notice').hidden=true
  $('#fleetBtn strong').textContent=car.name
  const number=!cfg.exam&&!layout.exit&&!layout.outdoor&&layout.target.id
  const label=travel?'自由行驶':pickup?'B2 移车 · 026':sceneTitle(index)+(number?' · '+number:'')
  const sceneName=$('#scenePick span')
  sceneName.textContent=label
  if(number){
    const brief=sceneTitle(index).replace('侧','').replace('突出柱','柱凸')
    sceneName.dataset.brief=(brief.length>3?brief.replace('入库',''):brief)+' '+number
  }else delete sceneName.dataset.brief
  $('#scenePick').setAttribute('aria-label','场景 · '+label)
  if(cfg.exam){
    view(0)
    if(renderer.flat)assisted()
    notify('随机起点 · 停稳挂 P 后提交。调用辅助视图将记为辅助练习。',3500)
  }else if(travel&&layout.session.bus?.heavy)notify('已恢复'+currentCar().name+' · 5 启动 · U 调度台',4800)
  else if(travel)notify(layout.session.resumeError|| (layout.session.restored?'已恢复上次停放位置 · M 地图':'B2 · 026　向右出库 · M 选大巴或货车'),3600)
  else if(warnings[index])notify('当前场景仅供手动练习 · '+warnings[index],4600)
  else if(exam)notify('此配置未找到已验算的随机路线，已恢复标准起点。')
  resumeClock()
  refresh()
}
function view(which){
  delete cfg.damageCheck
  occupant?.adjustView()
  cockpit?.clear();cockpit?.closeMedia()
  kerbLook=false
  quick?.close();freeLook?.cancel()
  driving?.cancel()
  if(quiz&&!quiz.answered&&which===3)return
  if(which!==0&&!film&&panel!=='garage')assisted()
  if(which===2&&cfg.view!==2&&panel!=='garage'&&cfg.orbit===cfg.autoOrbit){
    cfg.orbit=cfg.autoOrbit=parkingOrbit()
  }
  cfg.view=renderer.flat?1:which
  cfg.expand=cfg.view===0?(film?.inspection?.expand??-1):-1
  kerbLook=cfg.expand===2&&!!film?.inspection?.kerb
  refresh()
}
function meter(el,val){
  el.value=val
  el.style.setProperty('--pct',(el.value-el.min)/(el.max-el.min||1)*100+'%')
}
function close(){
  cockpit?.closePicker();cockpit?.closeMedia()
  driving?.cancel()
  menu?.close()
  if(panel==='tune'&&tuneLook){Object.assign(cfg,tuneLook);tuneLook=null}
  if(panel==='garage'){
    cfg.orbit=cfg.autoOrbit=parkingOrbit()
    cfg.closeCar=false
    view(returnTo)
  }
  panel='';paused=false
  delete document.body.dataset.panel
  document.body.classList.remove('panel','precision','showroom')
  $('#panel').hidden=true;$('#options').replaceChildren()
  if($('#app').inert){
    $('#app').inert=false
    $('#scenePick').focus({preventScroll:true})
  }
  refresh()
}
function show(title,type){
  quick?.close();freeLook?.cancel()
  if(panel===type){close();return false}
  close();panel=type;parkAlerts.quiet()
  if(type!=='precision'){halt();paused=true}
  document.body.dataset.panel=type
  document.body.classList.add('panel')
  document.body.classList.toggle('precision',type==='precision')
  $('#panel').hidden=false;$('#panel').scrollTop=0
  $('h2').innerText=title
  return true
}
const options=$('#options')
const goalLabel=()=>layout.exit?'出库达标区':layout.target.id+' 号车位'
// Paint the destination before synchronous world construction and shader uploads.
function enterScene(title,load){
  const overlay=$('#sceneLoading')
  if(overlay.open)return
  overlay.querySelector('span').textContent='正在进入 · '+title
  overlay.oncancel=e=>e.preventDefault()
  overlay.showModal()
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    try{load()}
    finally{requestAnimationFrame(()=>overlay.close())}
  }))
}
function switchScene(next){
  enterScene(sceneTitle(next),()=>{index=next;reset(true)})
}
function stepScene(step){
  if(panel||menu.active()||film||quiz||cfg.exam||measure.active||cfg.expand>=0||trial.mode==='分段练习')return
  if(s.v||actions.size||!s.hold)return notify('停稳后再切换场景')
  switchScene(adjacentScene(index,step))
}
function selectScene(){
  if(film)leaveFilm()
  if(!show('切换场景','scene'))return
  $('#app').inert=true
  $('#close').focus({preventScroll:true})
  const m=layout.outdoor?carMetrics(car):null
  const carStrip=m?`<div class="carPhysicsStrip"><b>${car.name}</b> · 车长 ${car.l.toFixed(2)} m · 轴距 ${car.wb.toFixed(2)} m · 满舵内轮差 <b>${m.innerDiff.toFixed(2)} m</b> · 外前角扫掠半径 <b>${m.outerFront.toFixed(2)} m</b></div>`:''
  const highwayEntry=renderer.flat?'':'<button id="highwayMenu" aria-label="进入高速驾驶">'+highwayTitle+'</button><button id="cityMenu" aria-label="进入综合训练，下班接人">'+cityTitle+'</button>'
  const freeEntry=renderer.flat?'':'<button id="freeMenu"><span>自由行驶</span><small>地库 · 胡同 · 城市 · 高速　→</small></button>'
  const stepButton=(n,icon,label)=>'<button data-step="'+n+'" aria-label="'+label+'" title="'+label+' · '+sceneTitle(adjacentScene(index,n))+'">'+svg(icon)+'</button>'
  options.innerHTML='<div class="sceneStep">'+stepButton(-1,'left','上一场景')+'<strong>'+sceneTitle(index)+'</strong>'+stepButton(1,'right','下一场景')+'</div>'+
    sceneMenu(index,warnings,freeEntry+highwayEntry)+
    '<div class="practiceModes"><button id="examStart">独立练习</button><button id="blindQuiz">观察题</button><button id="startDemo">看示范</button></div>'+
    '<details><summary>场地尺寸与练习要点</summary><p class="siteInfo">'+siteInfo(layout)+'</p>'+carStrip+'<p>'+lessonHint()+'</p>'+
    '<p>独立练习先隐藏轨迹线、口诀卡片和定位读数，出库保留固定达标区。提交后显示四边余量与接触记录。观察题可切换视角判断锥桶是否挡路。</p>'+
    '<p>本次使用 · 独立无接触 '+examScore.right+' / '+examScore.count+'　观察答对 '+quizScore.right+' / '+quizScore.count+'</p></details>'
  for(const b of options.querySelectorAll('[data-step]'))b.onclick=()=>switchScene(adjacentScene(index,+b.dataset.step))
  if(freeEntry)$('#freeMenu').onclick=()=>layout.freeDrive?close():enterScene('自由行驶',()=>reset(true,false,false,true))
  if(highwayEntry)$('#cityMenu').onclick=()=>enterScene('综合训练',()=>startHighway(true))
  if(highwayEntry)$('#highwayMenu').onclick=()=>enterScene('高速驾驶',startHighway)
  for(const tab of options.querySelectorAll('.sceneTabs button[data-env]')){
    tab.onclick=()=>{
      const env=tab.dataset.env
      for(const b of options.querySelectorAll('.sceneTabs button[data-env]')){
        const on=b.dataset.env===env
        b.classList.toggle('active',on);b.setAttribute('aria-selected',String(on))
      }
      for(const p of options.querySelectorAll('[data-env-panel]'))p.hidden=p.dataset.envPanel!==env
    }
  }
  for(const item of options.querySelectorAll('[data-scene]')){
    item.onclick=()=>switchScene(Number(item.dataset.scene))
  }
  $('#startDemo').hidden=$('#examStart').hidden=!!warnings[index]
  $('#examStart').onclick=()=>reset(false,true)
  $('#blindQuiz').onclick=startQuiz
  $('#startDemo').onclick=()=>{if(layout!==standard||quiz)reset();play(true)}
}
function startQuiz(){
  index=1;reset(true)
  // Draw each question independently. Grade the actual swept path below.
  const sign=Math.random()<.5?-1:1
  const offset=Math.random()<.5?.12+Math.random()*.69:car.w/2+.39+Math.random()*.36
  const prop=practiceProp(sign*offset,s.pose.z+car.l/2+.95+Math.random()*.73,.8)
  if(!fits(layout,car,s,prop))return notify('该车型没有合适的出题位置')
  setObstacle(layout,prop);s.prop=prop;s.gap=nearest(s.pose,layout,car,null,s.wheel)
  const report={}
  forecast(s,layout,car,report)
  quiz={blocked:report.distance<=2,report,answered:false}
  view(0);record(true);refresh()
}
function answerQuiz(blocked){
  if(!quiz||quiz.answered)return
  quiz.answered=true;quiz.correct=blocked===quiz.blocked
  quizScore.count++;quizScore.right+=Number(quiz.correct)
  view(renderer.flat?1:3);cfg.cut=.8;refresh()
}
function submitTrial(){
  if(!cfg.exam||trial.submitted||film)return
  if(s.v||s.gear!=='P')return notify('停稳并挂入 P 挡后提交')
  if(!trial.moved)return notify('请先自行驾驶一段，再提交')
  const result=evaluateTrial(trial,s,car,layout.target)
  if(!trial.assisted){examScore.count++;examScore.right+=Number(result.independent)}
  trial.submitted=true;halt();close()
}
function syncTrial(st,err){
  const bar=$('#taskBar')
  const showQuiz=!!quiz&&!film
  const showExam=cfg.exam&&!film
  const segment=trial.mode==='分段练习'&&!film
  bar.hidden=!!panel||(!showQuiz&&!showExam&&!segment)
  $('#taskSubmit').hidden=!showExam
  $('#taskSubmit').textContent=trial.submitted?'下一题':'提交'
  $('#blocked').hidden=$('#clearWay').hidden=!showQuiz||quiz.answered
  $('#another').hidden=!showQuiz||!quiz.answered
  $('#quitTask').hidden=!showExam&&!showQuiz&&!segment
  $('#drive').inert=!!quiz||trial.submitted
  $('[data-view="3"]').disabled=!!quiz&&!quiz.answered
  $('#app').classList.toggle('question',!!quiz)
  $('#taskTitle').textContent=showQuiz?(quiz.answered?
    (quiz.correct?'判断正确':'再看一次')+' · '+(quiz.blocked?'约 '+quiz.report.distance.toFixed(2)+' m 后碰锥桶':'锥桶在路径外')+'　'+quizScore.right+'/'+quizScore.count:
    '直退 2 m，锥桶会挡路吗？'):segment?'分段练习':showExam?(trial.assisted?'辅助练习':'独立练习')+(trial.submitted?' · 已提交':''):''
  const tip=$('#turnCoach')
  const standardHelp=!warnings[index]&&!quiz&&!cfg.exam&&!film&&!panel&&cfg.coach&&cfg.view!==3&&cfg.expand<0&&layout===standard
  tip.hidden=true
  if(standardHelp&&guideLane&&!st.prop){
    tip.textContent=guideLane(st,err)
    tip.hidden=!tip.textContent
  }else if(standardHelp&&index===2&&st.gear==='R'){
    tip.hidden=false
    const aim=reverseAngle(layout,car)
    const text=st.wheel<0?'向左打满 · 平行时停稳回正':'车头左摆 '+aim.toFixed(1)+'° 时停稳反打'
    tip.textContent=text+'　当前 '+(-err.angle).toFixed(1)+'°'
  }
}

function range(name,label,lo,hi,value,fmt,change){
  const row=document.createElement('div')
  row.innerHTML='<label for="'+name+'">'+label+'<output></output></label><input id="'+name+'" type="range" min="'+lo+'" max="'+hi+'">'
  const el=row.querySelector('input')
  if(name.startsWith('mirror'))el.step='.5'
  el.oninput=()=>{update(+el.value);change(+el.value);save();refresh()}
  function update(x){meter(el,x);row.querySelector('output').innerText=fmt(x)}
  update(value);options.append(row)
}
function check(label,key){
  const node=document.createElement('label')
  node.innerHTML=label+'<input type="checkbox">'
  const el=node.lastElementChild
  el.checked=cfg[key]
  if(key==='extraTracks'){node.id='extraTrackOption';node.hidden=!cfg.assist}
  el.onchange=()=>{
    cfg[key]=el.checked
    if(key==='assist')$('#extraTrackOption').hidden=!cfg.assist
    save();refresh()
  }
  options.append(node)
}
function seg(items,selected,onselect){
  const node=document.createElement('div');node.className='seg'
  items.forEach((name,i)=>{
    const b=document.createElement('button');b.textContent=name
    b.classList.toggle('active',selected===i);b.onclick=()=>onselect(i);node.append(b)
  })
  options.append(node)
  return node
}
let returnTo=0
function galleryAngles(){
  return [0,car.id==='sealdmi'?-.524:-.74,-Math.PI/2,-2.636,-Math.PI]
}
function syncGallery(){
  const group=$('#carAngles'),details=$('#detailView')
  const angles=galleryAngles(),zoom=!!cfg.closeCar
  const captions=zoom?['前脸','前灯','轮毂','尾灯','车尾']:['正面','前侧','侧面','后侧','车尾']
  group.toggleAttribute('data-close',zoom)
  for(const [i,b] of Array.from(group.children).entries()){
    if(b.textContent!==captions[i])b.textContent=captions[i]
    b.setAttribute('aria-pressed',String(Math.abs(Math.cos(angles[i])-Math.cos(cfg.orbit))<.001))
  }
  const label=zoom?'看整车':'看细节'
  if(details.textContent!==label)details.textContent=label
  details.setAttribute('aria-pressed',String(zoom))
}
function garage(){
  if(film)leaveFilm()
  if(panel!=='garage')returnTo=cfg.view
  if(!show('选择车辆','garage'))return
  document.body.classList.add('showroom')
  view(2)
  const angles=galleryAngles(),group=$('#carAngles'),details=$('#detailView')
  cfg.orbit=angles[1]
  cfg.closeCar=false
  group.hidden=details.hidden=renderer.flat
  group.replaceChildren(...angles.map((a,i)=>{
    const b=document.createElement('button')
    b.type='button'
    b.dataset.angle=i
    b.onclick=()=>{cfg.orbit=a;refresh()}
    return b
  }))
  details.onclick=()=>{
    cfg.closeCar=!cfg.closeCar
    if(cfg.closeCar){
      const error=u=>Math.abs(Math.cos(u)-Math.cos(cfg.orbit))
      const closest=angles.reduce((a,b)=>error(b)<error(a)?b:a)
      cfg.orbit=Math.sin(cfg.orbit)>0?-closest:closest
    }
    refresh()
  }
  syncGallery()
  const light=$('#lightSwitch')
  light.hidden=renderer.flat
  const lighting=()=>{
    light.textContent=cfg.studio?'展台灯光':'自然光'
    light.setAttribute('aria-pressed',String(!cfg.studio))
    light.title=cfg.studio?'切换到室外自然光':'切换到室内展台'
    light.setAttribute('aria-label','自然光预览')
  }
  lighting()
  light.onclick=()=>{cfg.studio=!cfg.studio;lighting();refresh()}
  function choose(c){
    const originalView=returnTo
    if(!baseDriver(c))return
    if(car!==c)switchCar(c)
    save();reset(true);view(originalView);garage()
  }
  showCars(car,choose,()=>{close();view(0)},renderer.flat,cfg.modsOnly,()=>{cfg.modsOnly=!cfg.modsOnly;choose(car)})
}
function fitFov(){
  // A recording owns its captured lens. A demonstration uses today's
  // screen all the way through rotation, timeline seeks and takeover.
  if(cfg.autoFov&&film?.mode!=='复盘')cfg.fov=adaptiveFov(window.innerWidth,window.innerHeight)
}
function fovSettings(){
  const buttons=seg(['自动','96°','104°','112°'],[0,96,104,112].indexOf(cfg.autoFov?0:cfg.fov),i=>{
    cfg.autoFov=i===0
    if(i===0)fitFov()
    else cfg.fov=[0,96,104,112][i]
    syncFovSettings();save();refresh()
  })
  buttons.id='fovButtons'
  buttons.setAttribute('role','group')
  buttons.setAttribute('aria-label','水平视野')
  Array.from(buttons.children).forEach((b,i)=>b.dataset.fov=[0,96,104,112][i])
  range('fov','水平视野',75,112,cfg.fov,n=>n+'°',n=>{cfg.fov=n;cfg.autoFov=false;syncFovSettings()})
  syncFovSettings()
}
function syncFovSettings(){
  const el=$('#fov')
  if(!el)return
  meter(el,cfg.fov)
  el.parentElement.querySelector('output').innerText=cfg.fov+'°'
  for(const button of $$('#fovButtons button')){
    const on=+button.dataset.fov===(cfg.autoFov?0:cfg.fov)
    button.classList.toggle('active',on)
    button.setAttribute('aria-pressed',String(on))
  }
}
function tune(){
  if(film)leaveFilm()
  if(!show('驾驶设置','tune'))return
  // Keep the live inputs and handlers intact when folding a section.
  function foldAfter(anchor,title,open=false){
    const group=document.createElement('details')
    const summary=document.createElement('summary')
    summary.textContent=title
    group.className='tuneGroup'
    group.open=open
    group.append(summary)
    while(anchor.nextSibling)group.append(anchor.nextSibling)
    options.append(group)
    return group
  }
  if(cfg.view!==3){
    tuneLook={look:cfg.look,headPitch:cfg.headPitch}
    view(0);cfg.look=cfg.headPitch=0
  }
  options.replaceChildren()
    options.insertAdjacentHTML('beforeend','<button class="choice" id="openGarage"><span>'+car.name+'<small>换车与模型来源</small></span>'+svg('right')+'</button>')
    $('#openGarage').onclick=garage
    if(!renderer.flat){
      const beforeView=options.lastElementChild
      fovSettings()
      check('转头时显示小方向盘','miniOnLook')
      const viewGroup=foldAfter(beforeView,'驾驶视野')
      options.insertAdjacentHTML('beforeend','<h3>驾驶画质</h3>')
      const quality=seg(['原画','均衡 30','流畅 45','优先 60'],cfg.parkingQuality,i=>{
        cfg.parkingQuality=i
        syncQuality();save();refresh()
      })
      quality.id='parkingQuality'
      quality.setAttribute('role','group')
      quality.setAttribute('aria-label','驾驶画质')
      function syncQuality(){
        Array.from(quality.children).forEach((button,i)=>{
          button.classList.toggle('active',cfg.parkingQuality===i)
          button.setAttribute('aria-pressed',String(cfg.parkingQuality===i))
        })
      }
      syncQuality()
      options.insertAdjacentHTML('beforeend','<p>停车与高速共用。数字为目标帧率，行驶时自动调整清晰度，停车或放大镜片后恢复原画质。</p>')
      options.append(viewGroup)
    }
    const beforeControl=options.lastElementChild
    options.insertAdjacentHTML('beforeend','<p>只设置按下按钮或按键时的模拟行程；松开不施力。默认全踩，不读取屏幕按压力，不影响高速驾驶。</p>')
    for(const [key,label] of [['gasPercent','油门行程'],['brakePercent','制动行程']]){
      range(key,label,25,100,cfg[key],n=>n+'%',n=>{cfg[key]=n})
    }
    options.insertAdjacentHTML('beforeend','<h3>方向盘松手回正</h3>')
    const modes=seg(['关闭','仅前进','前进和倒车'],cfg.returnMode,i=>{
      cfg.returnMode=i;fixedAngle=false;syncModes();save();refresh()
    })
    modes.id='returnMode'
    modes.setAttribute('role','group')
    modes.setAttribute('aria-label','方向盘松手回正')
    function syncModes(){
      Array.from(modes.children).forEach((button,i)=>{
        button.classList.toggle('active',cfg.returnMode===i)
        button.setAttribute('aria-pressed',String(cfg.returnMode===i))
      })
    }
    syncModes()
    options.insertAdjacentHTML('beforeend','<p>车辆滚动时渐回，倒车时模拟较弱的助力。停稳、按住轮圈或设定精确角度时保持。回正强度未经实车标定。</p>')
    const controlsGroup=foldAfter(beforeControl,'踏板力度与方向盘回正')
    options.insertAdjacentHTML('beforeend','<p>车长 '+car.l+' m　车宽 '+car.w+' m　轴距 '+car.wb+' m<br>前轮距 '+car.track+' m　'+(car.steeringMap?'自填曲线':'固定比估算 '+Number(car.ratio.toFixed(2))+'∶1')+'　限位 ±'+car.lock+'°<br>切换车型会重新开始练习。</p>')
    foldAfter(controlsGroup,'当前车辆尺寸与转向参数')
    const signed=n=>(n>0?'+':'')+n
    const dimensions=setupDimensions(options,car,candidate=>{
      car=candidate;limitSeat();save();reset(true);tune()
    },()=>{car=baseDriver(car);Object.assign(cfg,defaultEye());save();reset(true);tune()},cfg.modsOnly,[...localCars.keys()])
    calibrationLab(options,car,candidate=>{
      car=candidate; limitSeat();save();reset(true)
      notify('参数已保存 · '+car.name+' 已重置练习')
    },candidate=>{
      const draft=dimensions.readDraft()
      if(!draft)return false
      if(draft!==car){notify('请先应用或还原上方的车型尺寸');return false}
      return dimensions.accept(candidate)
    },renderer.flat)
    if(!renderer.flat&&!quiz&&!trial.submitted){
      $('#labLens').insertAdjacentHTML('beforeend','<p>按已应用的参数冻结当前画面，点选物体核对三维距离。</p><button class="wide" id="inspectRear">查看当前后摄帧</button>')
      $('#inspectRear').onclick=openFrame
    }
    const readDraft=calibrationForm(options,car,c=>{
      car=c;limitSeat();save();reset(true);tune()
    },dimensions)
  function fields(){
    // Keep the unsaved dimensions, curve inputs and validation messages in place.
    const curve=$('#curveForm')
    const seatOpen=$('#seatSettings')?.open,mirrorOpen=$('#mirrorSettings')?.open,aidsOpen=$('#aidSettings')?.open
    while(curve.nextSibling)curve.nextSibling.remove()
    if(!renderer.flat){
      const update=()=>{
        const distance=blind(car,cfg)
        $('#blind').innerText='车头前方地面盲区估算 '+(Number.isFinite(distance)?distance.toFixed(2)+' m':'超过 80 m')+'。调整座椅后，请重新检查内外后视镜。'
      }
      const syncEyes=humanPanel(options,car,cfg,()=>{update();save();refresh()})
      range('height','座椅高低 · 眼点离地',seatLimits(car).min,seatLimits(car).max,cfg.height,n=>Math.round(car.eye*100+n)+' cm',n=>{cfg.height=n;update();syncEyes(true)})
      range('seat','座椅前后',-14,14,cfg.seat,n=>n?(n>0?'前移 ':'后移 ')+Math.abs(n)+' cm':'默认',n=>{cfg.seat=n;update()})
      range('side','身体侧移',-10,10,cfg.side,n=>signed(n)+' cm',n=>{cfg.side=n;update();syncEyes()})
      options.insertAdjacentHTML('beforeend','<p id="blind"></p>');update()
      const seatGroup=foldAfter(curve,'座椅与眼点',seatOpen)
      seatGroup.id='seatSettings'
      options.insertAdjacentHTML('beforeend','<p>内镜为平面镜。锁定基准朝向后，切换外镜类型只改变曲率。取消锁定时会随镜型调整朝向。「座椅调镜」可修正三镜位置，单独指定的左右镜半径优先。平面模式下暂停凸面效果。</p>')
      const fixed=document.createElement('label')
      fixed.innerHTML='切换镜型时锁定当前基准朝向<input type="checkbox" id="holdAim">'
      fixed.lastElementChild.checked=!!cfg.mirrorBase
      fixed.lastElementChild.onchange=e=>{cfg.mirrorBase=e.target.checked?(cfg.convex?1:-1):0;save();refresh()}
      options.append(fixed)
      seg(['凸面外镜','平面外镜'],cfg.convex?0:1,i=>{cfg.convex=i===0;fields();save();refresh()})
      if(cfg.convex)range('curve','外镜默认曲率半径',100,200,cfg.radius,n=>(n/100).toFixed(2)+' m',n=>cfg.radius=n)
      options.insertAdjacentHTML('beforeend','<hr>')
      seg(['左镜','内镜','右镜'],mirror,i=>{
        mirror=i
        if(cfg.view===0)Object.assign(cfg,lookAtMirror(car,cfg,i))
        fields();refresh()
      })
      for(let i=0;i<2;i++)range('mirror'+i,i?'镜面俯仰':'镜面水平',-12,12,cfg.mirror[mirror][i],n=>signed(n)+'°',n=>{cfg.mirror[mirror][i]=n;if(cfg.view===0)Object.assign(cfg,lookAtMirror(car,cfg,mirror))})
      check('倒车影像与环视屏','camera')
      foldAfter(seatGroup,'后视镜与倒车影像',mirrorOpen).id='mirrorSettings'
    }else options.insertAdjacentHTML('beforeend','<p>当前浏览器无法使用 WebGL 2，已启用俯视练习。</p>')
    const beforeAids=options.lastElementChild
    if(!renderer.flat)check('练习读数与辅助提示','coach')
    check('按车型模拟低速动力、转向与车身起伏','realistic')
    check('倒车时右外镜自动下翻','autoDip')
    check('四角与侧面近距提示','radarZones')
    check('转向引导线与车位标记','assist');check('车外显示轮心与镜壳轨迹','extraTracks');check('松油门后低速蠕行','creep')
    foldAfter(beforeAids,'模拟与练习辅助',aidsOpen).id='aidSettings'
    options.insertAdjacentHTML('beforeend','<button class="wide" id="default">恢复默认坐姿与镜面</button><button class="wide primary" id="saved">保存并试驾</button>')
    $('#saved').onclick=()=>{
      const draft=readDraft()
      if(!draft)return
      if(draft!==car){car=draft;limitSeat();save();reset(true)}
      else{close();save()}
    }
    $('#default').onclick=()=>{Object.assign(cfg,defaultEye());fitFov();syncFovSettings();fields();refresh();save()}
  }
  fields()
}
function positionEditor(tab,entryRect){
  if(renderer.flat||film||quiz||trial.submitted||panel==='seat')return
  occupant?.adjustView()
  if(panel)close()
  const prev={view:cfg.view,expand:cfg.expand,look:cfg.look,headPitch:cfg.headPitch}
  halt();paused=true;panel='seat';cfg.view=0;cfg.look=cfg.headPitch=0
  const before=captureEyes()
  adjustSeat({cfg,car,tab,entryRect,refresh,meter,blind,finish:apply=>{
    if(!apply)restoreEyes(before)
    occupant?.applied(apply)
    panel='';paused=false
    Object.assign(cfg,prev)
    if(apply){
      save()
      if(JSON.stringify(captureEyes())!==JSON.stringify(history.at(-1)?.eyes))record()
      if(['seat','height','side'].some(k=>before[k]!==cfg[k])&&
         cfg.mirror.some((m,i)=>m.every((a,j)=>before.mirror[i][j]===a)))
        notify('坐姿已改变，请检查内后视镜和左右外后视镜')
    }
    refresh()
  }})
}
function guide(){
  if(!show('操作与看点','help'))return
  options.innerHTML='<h3>'+sceneTitle(index)+' · '+goalLabel()+'</h3><p class="siteInfo">'+siteInfo(layout)+'</p><p>'+lessonHint()+'</p>'+
  '<h3>键盘换挡</h3><p>停车练习和自由行驶中，松开油门，按住 S 或空格刹车至停稳。按 <b>F 前进（D 挡）</b>、<b>R 倒车</b>、<b>N 空挡</b> 或 <b>P 驻车</b>。D 键用于右转。从 P 挡挂出时要一直踩住刹车。</p>'+
  '<p>停稳后左右滑动左上角场景名，或按 [ / ] 切换相邻练习。点场景名可直接选场地或进入高速驾驶。按 G 精简或恢复界面。</p>'+
  '<h3>有柱和靠墙车位</h3><p>打开左上角场景菜单，按起点处车位在车身哪一侧选择左入库或右入库。车位宽度按白线中心计算。打开「测量」查看入口净宽，比较柱面或墙面与车位线之间的距离。转头看镜时也要留意另一侧的车头外摆。</p>'+
  '<h3>随机起点与观察题</h3><p>点左上角场景名，可选独立练习或观察题。独立练习中切换俯视、车外、盲区、精确转向（含数字键）、记点、复盘或行车中系统代停会记为辅助。结果按车身四角计算。每次分段重练单独计时和记录接触。</p>'+
  '<h3>驾驶位和后视镜</h3><p>按 U 或在「更多 → 驾驶辅助」里开关抬头显示。按 J、K、L 转头看左镜、内镜、右镜，再按一次或按 0 回正。在「更多 → 驾驶辅助」选择原车、大、加大。点镜片放大，长按可在松开后返回。放大右镜时，点「看路沿」临时下调镜面，点「恢复右镜」或收起即可恢复原角度。</p>'+
  '<p>点「更多 → 座椅调镜」拖动座椅图标调整前后和高低，或点放大镜面旁的「调镜」。选择一面镜，直接在镜片上拖动或展开微调。整车和放大显示共用同一块镜片。点完成按车型保存，取消会撤销本次调整。调节时车辆驻停。</p>'+
  '<h3>行车声</h3><p>首次按键或点按后，行车声随车速、油门和制动变化。按 Shift + M 开关，在「更多 → 驾驶辅助」分别调整行车音量和雷达／碰撞音量。</p>'+
  '<h3>换车</h3><p>点右上角「更多」里的「换车」，从 '+driverCars.length+' 款驾驶车中选择。各车分别保存坐姿、后视镜和转向设置。车库默认展示 6 款邻车。轩逸、ET5 和 MONA M03 仅作邻车，旧记录仍可查看。车库中可查模型许可和转向假设。换车会重置练习。</p>'+
  '<h3>先试一次</h3><p>点示范，再点起打、观察、回正或停稳，对照镜面与俯视图。点「从这里重练」可以接管车辆。四角入位、朝向误差不超过 5° 后，停车挂 P 挡完成练习。</p>'+
  '<h3>窄路侧方停车与出库</h3><p>两关在同一条窄路练习。入位时留意对排车与立柱，出库时交替观察前后车。虚线箭头标出出库达标区，驶离原车位并摆正，停稳挂 P 挡查看结果。量车位时仍以实体白线为准。</p>'+
  '<h3>后摄同帧核对</h3><p>在「更多」开启倒车影像，点中控屏放大后选择「同帧核对」，也可以从驾驶位校准里的后摄镜头进入。切换原图、距离和物体，点同一处核对表面。采样将暂停驾驶或回放，并计为使用辅助。采样采用最近像素，边缘与驾驶画面可能略有差异。</p>'+
  '<h3>盲区练习</h3><p>按 B 打开盲区透视。在地面和三种高度间切换，颜色表示该高度的测点能否看到，依次优先显示直视、后视镜、后摄，其余标红。上方预览显示所选朝向，拖动或调节转头角度能查看立柱遮挡。</p>'+
  '<p>颜色说明几何通视条件，不能证明已辨认目标。车辆停稳后点地图放置一个障碍，或点「车头外摆」「车尾矮桩」重置到预设练习。危险提示按当前方向盘角度预测，距离按后轴行程计算。障碍物标签取多个高度的可见性。关闭练习提示会隐藏距离读数和教学提示，近距离接触警示始终保留，复盘会恢复记录时的视角，可点「首次盲区风险」或「接触前」暂停检查，再转头对照。环视合成图不计入视野。</p>'+
  '<h3>怎么开</h3><p>挂好挡后松开刹车，按住 W 或油门起步，松开后以约 2.5 km/h 蠕行。按住刹车至停稳后自动驻停。单指或鼠标也可以按住刹车，拖到目标挡位再松开。</p>'+
  '<p>拖动轮圈或按 A、D 转向。松开后随车辆滚动逐渐回正，倒车回得较慢。按住轮圈可保持角度。点「回正」或按 C 主动回正。可在驾驶设置里更改松手回正方式。</p>'+
  '<p>车外视角可拖动小方向盘，转头时是否显示小盘可在驾驶设置中选择。点盘角，选左转或右转，再点半圈、一圈或打满。每次选择都是相对正中的目标角。点「精确转向」可输入任意角度，查看两前轮偏角。定角后点「松手」或重新抓盘即可解除。引导线按当前转角预测，两端随实际转角更新。</p>'+
  walkGuide()+
  '<h3>自由观察</h3><p>点「视角」里的「自由观察」或按 G。拖摇杆连续转头，松开保持。点快捷视角可以持续看镜或看向后方，长按松开回到先前方向。按 0 看正前方。按 G 或 Esc 退出观察。还可在风挡上按住鼠标右键拖动。</p>'+
  '<p>「驾驶设置」可选择水平视野或自行微调。自动模式横屏 104°、竖屏 96°。旧版已保存的视野保持原值。</p>'+
  '<p>点镜面放大。倒车影像和转向引导线默认关闭，在「更多 → 驾驶辅助」里可以分别打开。拖动前挡转头，松手保持。点「看前方」或双击前挡回正视线。点「视角」里的「转头」或按 H 选左右、回头、抬头、低头，设置时可直接拖动画面，按 0 回正视线。向下最多 40°，向上最多 35°。转身观察最远可看正后方，视角可达左右各 180°。开启绕颈转头时，大幅回头会近似模拟躯干转动。车外视角拖动可环绕，点「低机位」贴近车辆观察轮胎和车位线。低机位会避开障碍，空间不足时回到高位。点「记点」标记车窗或镜中的参照物。</p>'+
  '<p>点「测量」或按 M 暂停，选两点量距，或量高度、净距和多段总长。车外拖动画面旋转，双指或右键拖动平移，滚轮或双指缩放。测量记录保留到车辆移动或场景重置。按 Esc 返回。</p><h3>键盘</h3><p>方向键或 WASD 控制方向、油门和刹车。空格刹车，Q 左转向灯，E 右转向灯，X 双闪，C 回正，R 倒车，F 前进，P 驻车，V 切换视角，T 重置。数字 1 / 2 / 3 依次为半圈、一圈、一圈半，4 为打满，受当前车型限位约束。</p>'+
  '<hr><p>此工具模拟平地低速运动。按车身、镜壳和轮胎包络连续检测接触；低速碰撞按平面刚体的法向冲量、摩擦和偏心力矩响应。障碍及邻车固定，不模拟钣金变形。平面镜按虚眼投影，凸面镜用球面反射与单层深度图近似遮挡。内饰遮挡与车型均为模拟值，练习点位不能直接套用到真车。</p><h3>仿真依据</h3><p>场景与驾驶位使用 Three.js 透视相机、三维网格和射线拾取。车辆使用低速无侧滑运动学。开发验收用 CommonRoad 单轨模型复算前进、倒车和反打，用 Mitsuba 3 复算平面镜与球面镜反射。对照采用相同的模拟参数，未经过实车标定。</p>'
}
function grip(time){
  driveUntil(time)
  release('left');release('right')
  if(!dragTarget)lockTarget=null
  fixedAngle=false;s.returnMotion=null
  refresh()
}
function aim(deg,drag=false,time){
  if(film||isLocked())return
  if(!Number.isFinite(deg))return
  driveUntil(time)
  if(!drag){
    driving.cancel();release('left');release('right')
  }
  dragTarget=drag;fixedAngle=!drag&&deg!==0
  s.returnMotion=null
  if(deg!==0)dir=Math.sign(deg)
  lockTarget=clamp(deg,-currentCar().lock,currentCar().lock)
  if(Math.abs(deg)>currentCar().lock)notify('本车方向盘限位为 '+currentCar().lock+'°')
  refresh()
}
let syncReadout
function precision(){
  if(quiz||trial.submitted||film||!show('精确转向','precision'))return
  assisted()
  const pending=lockTarget??s.wheel
  if(pending)dir=Math.sign(pending)
  options.innerHTML=`<div id="dial"></div><div id="precControls">
  <div id="deg"><input id="degrees" aria-label="方向盘角度" type="number" inputmode="numeric" min="-${car.lock}" max="${car.lock}" step="any">°<span id="turns"></span></div>
  <input type="range" id="angleRange" min="-${car.lock}" max="${car.lock}" aria-label="转向角度">
  <div class="seg"><button>左转</button><button>右转</button></div>
  <div id="quick">${precisionTurns(car.lock).map(([angle,label])=>'<button data-angle="'+angle+'">'+label+'</button>').join('')}</div>
  <div id="steerBasis"></div>
  <div id="wheelStats">${['左','右'].map(label=>'<div><i aria-hidden="true"></i><span>'+label+'前轮<small></small></span><b></b></div>').join('')}</div>
  <div id="radius"></div><div id="returnRate"><span></span><button id="letGo" hidden>松手</button></div></div>
  <details id="angleGuide"></details>
  <div id="explain"><p>轴距 ${car.wb} m　前轮距 ${car.track} m　${car.steeringMap?"自填转向曲线":"固定比估算 "+Number(car.ratio.toFixed(2))+"∶1"}<br>方向盘每侧限位 ${car.lock}°。选择左右再填角度，负数直接向左。读数与轨迹跟随实际打角。</p>
  <p>绿线随行进方向描出车身两角，橙线显示另一端。预测按当前转角最多延伸 8 米，遇障碍截断。</p></div>
  <label>转向引导线<input type="checkbox" id="turnGuides"></label>
  <label id="extraLabel"><span><b>轮心</b>与<em>镜壳</em>轨迹 · 俯视 / 车外</span><input type="checkbox" id="extraPaths"></label>
  <button class="wide" id="goView">切换俯视与驾驶位</button>`
  syncReadout=readout(car,m=>aim(dir*m),()=>{
    tune()
    const form=$('#curveForm')
    form.open=true
    form.scrollIntoView({block:'center'})
  })
  driving.dial($('#dial'))
  $('#letGo').onclick=()=>{fixedAngle=false;refresh()}
  $('#degrees').oninput=e=>{if(e.target.value!=='')aim(+e.target.value<0?+e.target.value:dir*Number(e.target.value))}
  $('#degrees').onblur=()=>refresh()
  $('#degrees').onkeydown=e=>{if(e.key==='Enter')e.target.blur()}
  $('#angleRange').oninput=e=>aim(+e.target.value)
  $$('#precControls .seg button').forEach((b,i)=>b.onclick=()=>{dir=i?1:-1;aim(dir*Math.abs(lockTarget??s.wheel))})
  $$('#quick button').forEach(b=>b.onclick=()=>aim(dir*Number(b.dataset.angle)))
  $('#turnGuides').checked=cfg.assist
  $('#extraLabel').hidden=!cfg.assist
  $('#turnGuides').onchange=e=>{
    cfg.assist=e.target.checked
    $('#extraLabel').hidden=!cfg.assist
    save();refresh()
  }
  $('#extraPaths').checked=!!cfg.extraTracks
  $('#extraPaths').onchange=e=>{cfg.extraTracks=e.target.checked;if(cfg.extraTracks&&cfg.view!==2)view(1);save();refresh()}
  $('#goView').onclick=()=>view(cfg.view===1?0:1)
}
function syncPrecise(){
  const actual=s.wheel,target=lockTarget??actual,a=angles(car,actual)
  $('#dial .wheelFace').style.transform='rotate('+actual+'deg)'
  if(document.activeElement!==$('#degrees'))$('#degrees').value=Number(Math.abs(target).toFixed(2))
  meter($('#angleRange'),target)
  $('#turns').textContent=(Math.abs(actual)/360).toFixed(2)+' 圈'
  $$('#precControls .seg button').forEach((b,i)=>b.classList.toggle('active',dir===(i?1:-1)))
  $$('#quick button').forEach(b=>b.classList.toggle('active',Math.abs(target)===Number(b.dataset.angle)))
  syncReadout(dir,target,a)
  const k=curvature(car,actual)
  const back=unwind(car,actual,s.v)
  const angleLabel=deg=>(Number(Math.abs(deg).toFixed(2))?(deg<0?'左':'右'):'')+Number(Math.abs(deg).toFixed(2))+'°'
  const status=lockTarget!=null?'目标 '+angleLabel(target)+' · 实际 '+angleLabel(actual)
    :(fixedAngle?'定角 ':s.returnMotion?'松手回正中 ':'实际 ')+angleLabel(actual)
  $('#letGo').hidden=!fixedAngle||!cfg.returnMode
  $('#returnRate span').textContent=actual?status+'　按 C 回正需 '+back.seconds.toFixed(2)+' s'+(s.v?'，等速再行 '+back.travel.toFixed(2)+' m，偏转 '+Math.abs(back.yaw).toFixed(1)+'°':'，已停稳，可原地回正'):target?status:'方向盘已回正'
  const R=1/Math.abs(k)
  $('#radius').innerHTML=Math.abs(k)>.00001?'后轴中心半径 '+R.toFixed(2)+' m<br>外前轮中心 '+Math.hypot(R+car.track/2,car.wb).toFixed(2)+' m　外前角 '+Math.hypot(R+car.w/2,car.l-car.rear).toFixed(2)+' m':'直线行驶'
}
function changeGear(g,time,key){
  if(film||isLocked()||s.gear===g)return
  driveUntil(time)
  const warn=message=>notify(message,2550,'gear')
  if(occupant&&!occupant.canShift(g))return warn('请先按出行提示完成准备，再换挡')
  if(g!=='P'&&doorLock(layout.session?.bus))return warn('车门联锁 · 两扇门完全关闭才可挂挡')
  const locked=(g==='D'||g==='R')&&driveLock(layout.session?.bus)
  if(locked)return warn(locked)
  const reason=shiftGear(s,g,actions.has('gas'),brakes.size>0)
  if(reason){
    if(key&&s.gear==='P'&&!brakes.size)return warn('按住 S 或空格刹车，再按 '+key+' 挂入 '+g+' 挡')
    return warn(reason)
  }
  if($('#notice').dataset.source==='gear'){warnUntil=0;$('#notice').hidden=true}
  occupant?.shifted(g)
  updateParkingCues() // stop or change the leased tone on this input edge
  if(g==='R')cockpit?.closeMedia() // restoring the physical reversing display has priority
  clock+=.03;record();refresh()
}
function play(demo){
  if(quiz)return
  if(occupant?.active)return notify('完整出行期间暂停复盘和示范，结束后可恢复普通练习')
  if(demo&&layout!==standard)return notify('随机起点与标准示范不同。请在场景菜单选择观看标准示范。')
  if(demo&&warnings[index]){close();return notify('自定义车型暂停本场景示范 · '+warnings[index],4500)}
  if(!demo&&history.length<2)return notify('先试开一段，再回看你的轨迹')
  if(!demo){assisted();if(lookTime>0)record()}
  impactHUD.reset()
  close();halt()
  if(demo)setObstacle(layout,null)
  const frames=demo?demoFrames(layout,car).map(f=>({...f,eyes:{...captureEyes(),look:0,headPitch:0,inspection:null}})):history.map(f=>({...f,t:f.t-history[0].t}))
  film={frames,t:0,i:0,play:true,mode:demo?'示范':'复盘',prev:cfg.view,initialEyes:captureEyes()}
  warnUntil=0;restoreEyes(frames[0].eyes)
  $('#lesson').replaceChildren()
  if(demo){
    film.lessons=milestones(index,frames,layout)
    film.lessons.forEach(([i,label,tip],j)=>{
      const b=document.createElement('button');b.textContent=label
      b.onclick=()=>{
        film.play=false;jump(frames[i].t);view(0)
        film.focus=j;film.folded=false
        const el=$('#lessonTip')
        const d=assess(frames[i].pose,car,layout.target)
        el.innerHTML='<div class="lesson-title"><b>'+label+' · '+goalLabel()+'</b><button id="foldLesson" aria-label="收起讲解">收起</button></div><div>'+tip+'</div><span>车身与目标方向夹角 '+Math.abs(d.angle).toFixed(1)+'°　目标横向偏差 '+cm(Math.abs(d.lateral))+'</span><div class="lesson-buttons"><button id="compare">切换俯视 / 驾驶位</button><button id="storePoint">在这里记点</button></div>'
        $('#foldLesson').onclick=()=>{film.folded=true;refresh();b.focus({preventScroll:true})}
        b.setAttribute('aria-controls','lessonTip')
        $('#compare').onclick=()=>view(cfg.view===1?0:1)
        $('#storePoint').onclick=()=>{takeover();view(0);$('#mark').click()}
      }
      $('#lesson').append(b)
    })
  }else if(!renderer.flat){
    const unseen=frames.findIndex(f=>f.blindRisk)
    const touch=frames.findIndex(f=>f.hit||f.gap<.00001)
    function bookmark(i,label){
      if(i<0)return
      const button=document.createElement('button')
      button.textContent=label
      button.onclick=()=>{film.play=false;jump(frames[i].t);view(3)}
      $('#lesson').append(button)
    }
    bookmark(unseen,'首次盲区风险')
    if(touch>0){
      let before=touch-1
      while(before>0&&frames[before].t>frames[touch].t-.5&&frames[before-1].prop===frames[touch].prop)before--
      bookmark(before,'接触前')
    }
    bookmark(touch,'接触瞬间')
    restoreEyes(frames[0].eyes)
  }
  $('#seek').max=frames.at(-1).t;$('#duration').textContent=format(frames.at(-1).t)
  rate=1;view(!demo&&(film.prev===3||$('#lesson').childElementCount)?3:1)
}
function beginSegment(point){
  if(occupant?.active)return notify('完整出行中请先退出复盘，继续当前行程')
  parkAlerts.reset();impactHUD.reset()
  fixedAngle=false
  film=null;quiz=null;cfg.exam=false
  trial=newAttempt('分段练习')
  s={...point,pose:{...point.pose},hold:true,v:0}
  // A saved mark can come from a different browser time origin.
  if(selectedSignals(s)){s.indicatorBits=selectedSignals(s);s.indicatorEdge=performance.now()+HALF_FLASH_MS}
  if(s.wiperMode||s.wiperActive){
    s.wiperTick=performance.now()
    s.wiperDue=s.wiperTick
  }
  delete s.autoStopped;delete s.braking;delete s.gas
  setObstacle(layout,s.prop)
  s.gap=nearest(s.pose,layout,car,null,s.wheel)
  // A replay frame records any impact during its sweep. The vehicle can
  // already be clear by the time the new segment starts at its end pose.
  s.hit=s.gap===0||!!point.hit&&s.gap<=.00001
  if(s.hit)observeTrial(trial,s,0,false)
  else delete s.contact
  warnUntil=0;halt();record(true);refresh()
}
function takeover(){
  // A dipped replay frame is transient. Resume with the calibrated mirror.
  kerbLook=false;cfg.expand=-1
  beginSegment(state())
}
function jump(t){
  film.focus=null
  const f=film.frames
  film.t=clamp(t,0,f.at(-1).t)
  if(f.at(-1).t-film.t<1e-8)film.t=f.at(-1).t
  let i=film.i
  while(i<f.length-1&&f[i+1].t<=film.t)i++
  while(i&&f[i].t>film.t)i--
  film.i=i;if(i===f.length-1)film.play=false
  if(film.initialEyes)restoreEyes(f[i].eyes)
  refresh()
}
const format=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')+'.'+String(Math.floor(t*10+1e-7)%10)
function openFrame(){
  if(quiz||measure.active||renderer.flat||trial.submitted||$('#sensorView'))return
  const current=state(),wasPaused=paused
  const st={...current,pose:{...current.pose},...(!film&&pedalFrame())}
  const a=angles(car,st.wheel)
  const info={scene:sceneTitle(index),time:st.t??clock,pose:st.pose,gear:st.gear,
    wheelDeg:st.wheel,leftDeg:a.left*180/Math.PI,rightDeg:a.right*180/Math.PI,eyes:captureEyes()}
  const resume=()=>{paused=wasPaused;refresh()}
  assisted();halt();head.close();paused=true
  try{
    const frame=renderer.draw(st,{...cfg,sensorCapture:true,view:0,expand:3,camera:true,assist:false,measure:null},layout,car)
    showFrame(frame,car,info,resume)
  }catch(e){
    $('#sensorView')?.remove()
    resume();console.error(e);notify('当前无法核对后摄画面，请重试')
  }
}
function openMeasure(){
  if(panel||quiz||film||measure.active||trial.submitted)return
  assisted();halt();head.close();paused=true
  warnUntil=0
  measure.open({s,car,cfg,layout,scene:sceneTitle(index)})
}
function sync(){
  const viewport=layout.freeDrive?{viewportWidth:$('#world').clientWidth,viewportHeight:$('#world').clientHeight}:null
  equipment?.sync();cockpit?.sync()
  // Leave unchanged HUD nodes in place. Replacing them before the renderer
  // reads the canvas and mirror bounds can force layout on each frame.
  const setText=(node,value)=>{if(node.textContent!==value)node.textContent=value}
  const setMarkup=(node,html)=>{if(node.innerHTML!==html)node.innerHTML=html}
  fitFov()
  $('#sensorCheck').hidden=measure.active||cfg.expand!==3||!cfg.camera||!!quiz||!!panel||renderer.flat||trial.submitted
  const kerbButton=$('#kerbLook')
  kerbButton.hidden=cfg.expand!==2||measure.active||!!quiz||trial.submitted||!!panel
  if(cfg.expand!==2)kerbLook=false
  kerbButton.setAttribute('aria-pressed',String(kerbLook))
  setText(kerbButton,kerbLook?'恢复右镜':'看路沿')
  if(measure.active){$('#damageTools').hidden=true;$('#glance').hidden=true;freeLook.sync();measure.draw();return}
  // Leave the parking feeds when pulling away. Keep them throughout a
  // reverse manoeuvre, and leave the user's default untouched on exit.
  if(layout.freeDrive){
    const q=layout.session
    q.parkingScreen=s.gear==='R'||Math.abs(s.v)*3.6<(q.parkingScreen===false?8:12)
  }
  const camera=!layout.session?.bus&&cfg.camera&&(!layout.freeDrive||layout.session.parkingScreen)
  if(!camera&&cfg.expand>=3)cfg.expand=-1
  if(!camera)$('#monitor').hidden=true
  else if(cfg.expand===3)$('#monitor').hidden=false
  const st=state(),inside=cfg.view===0,normal=inside&&cfg.expand<0
  const canInspect=!st.v&&!film&&!quiz&&!panel&&!cfg.exam&&!trial.submitted&&!occupant?.active&&!layout.session?.bus&&cfg.expand<0
  if(cfg.damageCheck&&(!canInspect||cfg.view!==2))delete cfg.damageCheck
  const damageTools=$('#damageTools')
  const hideDamage=!canInspect||!(st.damage?.length||cfg.damageCheck)
  if(damageTools.hidden!==hideDamage)damageTools.hidden=hideDamage
  if(!damageTools.hidden){
    $('#damagePart').hidden=!cfg.damageCheck
    setText($('#damagePart'),cfg.damageCheck?.mark.part||'车身')
    $('#inspectDamage').hidden=renderer.flat||!!cfg.damageCheck&&!(st.damage?.length>1)
    setText($('#inspectDamage'),cfg.damageCheck?'下一处':'查看车损')
    $('#leaveDamage').hidden=!cfg.damageCheck
    $('#repairDamage').disabled=!st.damage?.length
    setText($('#repairDamage'),st.damage?.length?'修复车身':'已修复')
  }
  const glancing=normal&&(Math.abs(cfg.look)>.42||Math.abs(cfg.headPitch)>.24)
  $('#sideSpeed').hidden=!glancing&&cfg.expand<0
  const kmh=speed(st)
  setText($('#sideSpeed'),kmh+' km/h')
  head.sync(inside&&cfg.expand<0&&!panel&&!renderer.flat&&!trial.submitted)
  $('#app').classList.toggle('out',!inside)
  $('#app').classList.toggle('planView',cfg.view===1)
  // Keep pedal positions tied to the car even when the cabin is out of view.
  $('#app').classList.toggle('dmiCabin',car.id==='sealdmi')
  $('#app').classList.toggle('narrowLane',!!layout.narrowLane)
  $('#interior').hidden=!normal||!!layout.session?.bus;$('#shrink').hidden=cfg.expand<0
  $('#mirrorAdjust').hidden=cfg.expand<0||cfg.expand>2||!!quiz||!!film||trial.submitted||!!panel
  setMarkup($('#velocity'),'<span>'+st.gear+'</span><b>'+kmh+'</b><small>km/h</small>')
  setText($('#angle'),(Math.abs(st.wheel)<.5?'':st.wheel<0?'左':'右')+Math.round(Math.abs(st.wheel))+'°')
  $$('#gears button').forEach(b=>{
    const active=b.textContent===st.gear
    b.classList.toggle('active',active)
    if(b.getAttribute('aria-pressed')!==String(active))b.setAttribute('aria-pressed',String(active))
  })
  $$('[data-action]').forEach(b=>{
    const key=b.dataset.action,percent=key==='brake'?cfg.brakePercent:cfg.gasPercent
    b.classList.toggle('pressed',actions.has(key))
    const label=percent<100?percent+'%':undefined
    if(label!==b.dataset.strength){
      if(label){b.dataset.strength=label;b.setAttribute('aria-label',b.textContent+' · 模拟行程 '+label)}
      else {delete b.dataset.strength;b.removeAttribute('aria-label')}
    }
  })
  $$('[data-view]').forEach(b=>b.classList.toggle('active',+b.dataset.view===cfg.view))
  const err=assess(st.pose,car,layout.target)
  const stats=$('#stats')
  // This strip belongs to replay; prepare the first frame before showing it.
  if(film){
    const w=Math.round(Math.abs(st.wheel))
    stats.innerHTML='<span>'+film.mode+'</span><span>'+st.gear+'　'+speed(st)+' km/h</span><span>最近<b class="'+(st.gap<.4?'warn':'')+'">'+cm(st.gap)+'</b></span><span>'+(st.wheel<0?'左':'右')+w+'°</span><span class="extra">偏角<b>'+Math.abs(err.angle).toFixed(1)+'°</b></span>'
    if(stats.hidden)stats.hidden=false
  }else if(!stats.hidden)stats.hidden=true
  $('#lesson').hidden=!film||!$('#lesson').childElementCount||cfg.expand>=0
  const tip=$('#lessonTip')
  tip.hidden=film?.focus==null||film.folded||cfg.expand>=0
  $$('#lesson button').forEach((el,i)=>{
    const active=i===film?.focus
    el.classList.toggle('active',active)
    if(film?.lessons)el.setAttribute('aria-expanded',String(active&&!tip.hidden))
  })
  $('#measure').hidden=trial.submitted
  $('#drive').hidden=!!film||!!quiz;$('#film').hidden=!film;$('#tools').hidden=!!film||!!quiz
  if(film){
    $('#takeover').textContent=film.mode==='示范'&&film.i===film.frames.length-1?'从起点练习':'从这里重练'
    $('#playing').innerHTML=svg(film.play?'pause':'play')
    meter($('#seek'),film.t);$('#time').textContent=format(film.t)
    $('#rate').textContent=rate+'×'
  }
  if(panel==='precision')syncPrecise()
  $('#quickCamera').parentElement.hidden=renderer.flat
  $('#quickCamera').checked=cfg.camera
  $('#quickHud').parentElement.hidden=renderer.flat
  $('#quickHud').checked=cfg.hud
  $('#quickGuides').checked=cfg.assist
  $('#roadVolume').value=String(cfg.roadVolume)
  $('#roadLevel').value=cfg.roadVolume?cfg.roadVolume+'%':'静音'
  $('#warningVolume').value=String(cfg.warningVolume)
  $('#warningLevel').value=cfg.warningVolume?cfg.warningVolume+'%':'静音'
  $('#quickXray').checked=!!cfg.xray
  $('#viewToggle').hidden=renderer.flat
  setText($('#viewToggle span'),['视角','俯视','车外','盲区'][cfg.view])
  $('#moreToggle').hidden=!!film||!!quiz
  $('#seatAdjust').hidden=renderer.flat||!!film||!!quiz||trial.submitted
  $('#faceFront').hidden=$('#headBar').hidden||(!cfg.look&&!cfg.headPitch)
  const atEnd=film&&film.i===film.frames.length-1
  const coaching=cfg.coach&&(!cfg.exam||trial.assisted)
  if(warnUntil<=performance.now()||quiz||trial.submitted||st.gear==='P'&&trial.moved&&!film&&!layout.pickup&&$('#notice').dataset.source!=='gear'){
    let status=''
    if(film&&film.mode==='示范')status=atEnd?'示范结束 · 可从起点练习':''
    else if(!film&&trial.submitted)status=resultText(trial,st,car,layout.target)
    else if(film)status=st.autoStopped?'系统代停 · 失焦、触控中断或打开菜单':atEnd?'复盘结束 · 历史记录':''
    else if(quiz||layout.pickup||layout.freeDrive)status=''
    else if(cfg.exam)status=st.gear==='P'?'已驻停 · 提交后查看结果':''
    else if(st.gear==='P'&&st.hold&&trial.moved)status=resultText(trial,st,car,layout.target)
    else if(st.v===0&&err.inside&&Math.abs(err.angle)<=5&&(coaching||trial.moved)&&st.gear!=='P')status=(layout.exit?'已驶入达标区':'已停入目标位')+' · 挂 P 挡查看结果'
    $('#notice').classList.toggle('score',status.includes('车身距位线')||status.includes('车身距达标区边界'))
    $('#notice').hidden=!status;setText($('#notice'),status);warnUntil=0
  }
  syncTrial(st,err)
  if(panel==='garage')syncGallery()
  const settings={...cfg,...viewport,camera,unassisted:!!(cfg.exam&&!trial.assisted&&!film),showroom:panel==='garage',quiz:!!quiz&&!quiz.answered}
  // Dry steering and momentary gear changes in a tight space are part
  // of one manoeuvre. Only restore the full inspection view at rest.
  settings.manoeuvring=film?film.play&&!paused:!!settleViewAt
  // This momentary dip affects only the inspected glass. It neither changes
  // the seat calibration nor overwrites a saved mirror angle.
  const inspected=cfg.view!==0&&film?.inspection
  if(inspected)settings.expand=inspected.expand
  applyMirrorView(settings,st,inspected)
  const movement=movementText(st)
  if(!film&&(settings.quiz||!coaching&&cfg.view!==3&&panel!=='precision')){
    settings.coach=false
    if(settings.quiz||settings.unassisted)settings.assist=false
    setText($('#distance'),movement)
  }else{
    setMarkup($('#distance'),'<span class="'+(st.gap<.4?'warn':'')+'">最近 '+cm(st.gap)+'</span>　'+movement)
  }
  // Inset inspection views never participate in the blind-zone, sensor,
  // or marker passes. They sample the same glass at the driver's actual eye.
  if(normal&&!film&&!panel&&!quiz)settings.cockpitMedia=cockpit?.screen()
  const showGlass=!layout.session?.bus&&!occupant?.observing&&!settings.cockpitMedia&&normal&&!renderer.flat&&cfg.mirrorSize>0&&!cfg.look&&!cfg.headPitch&&
    !panel&&!film&&!quiz&&!trial.submitted&&!settings.unassisted&&!freeLook.active()
  $('#glance').hidden=!showGlass
  $('#glance').dataset.size=cfg.mirrorSize
  $('#glance').classList.toggle('withCamera',!!camera)
  $('#mirrorSizes').hidden=renderer.flat
  for(const b of $$('#mirrorSizes button')){
    const on=+b.dataset.size===cfg.mirrorSize
    b.setAttribute('aria-pressed',String(on))
  }
  if(showGlass)settings.glance=$$('#glance button')
  if(layout.freeDrive){
    journey.update()
    settings.assist=settings.xray=settings.coach=false
    settings.view=Math.min(2,settings.view)
    $('#hazard').hidden=$('#fieldLegend').hidden=$('#fieldControls').hidden=true
  }
  const analysis=layout.freeDrive?{}:practice(st,settings)
  if(!layout.freeDrive&&!film&&!renderer.flat&&!trial.submitted&&!quiz&&panel!=='seat'&&panel!=='tune'&&!$('#app').classList.contains('mark-mode')){
    if(JSON.stringify(captureEyes())!==JSON.stringify(history.at(-1)?.eyes))record()
    const risk=analysis.report
    history.at(-1).blindRisk=!!(risk&&risk.distance<warningRange&&risk.kind===0&&!st.hit&&st.gap>.00001)
  }
  const stage=renderer.draw(film?st:{...st,...pedalFrame()},settings,layout,car,analysis)
  if(cfg.damageCheck&&stage!=='damage'){
    delete cfg.damageCheck
    notify('车损位置被挡住了，请先驶离障碍物再查看')
    refresh()
  }
  if(!$('#faceFront').hidden)placeGaze($('#gazeActions'),normal)
  if(!tip.hidden)placeLesson(tip,normal)
  const heightView=$('#heightView')
  heightView.hidden=cfg.view!==2||!!panel||!!quiz||!!cfg.damageCheck
  heightView.setAttribute('aria-pressed',String(stage==='low'))
  heightView.textContent=!cfg.low?'低机位':stage==='low'?'返回高位':'空间不足 · 取消低机位'
  driving.sync(st,settings.viewportWidth,settings.viewportHeight)
  quick.sync(st)
  updateMarks(markApi(settings))
  freeLook.sync()
  outdoorCard?.sync({
    visible:!!layout.outdoor&&!layout.freeDrive&&!panel&&!quiz&&!cfg.exam&&!film&&!trial.submitted&&cfg.expand<0&&cfg.view!==3&&!measure.active&&!freeLook.active()&&!menu.active(),
    layout,car,s:st,xray:cfg.xray,glancing
  })
}
function action(key,on){
  if(on){
    if(isLocked()||film)return
    if(key==='gas'&&!['D','R'].includes(s.gear))return notify('请先挂入 R 或 D 挡')
    if(['left','right'].includes(key)){
      driving.cancel();dir=key==='right'?1:-1;lockTarget=null
      fixedAngle=dragTarget=false;s.returnMotion=null
    }
    actions.add(key)
  }else actions.delete(key)
  refresh()
}
function inputAction(name,on,id,time){
  const sources=controls[name]
  if(sources.has(id)===on)return
  driveUntil(time)
  if(on){
    if(film||isLocked()||name==='gas'&&brakes.size)return
    if(name==='gas'&&occupant?.active&&occupant.phase!=='road')return notify('请按出行提示完成准备，再起步')
    if(name==='brake'){release('gas');brakeTap=true}
    if(name==='gas'&&!['D','R'].includes(s.gear)){
      const keyboard=id==='w'||id==='arrowup'
      const hint=s.gear==='P'?'按住 S 或空格刹车，再按 F 前进或 R 倒车':'停稳后按 F 前进或 R 倒车'
      return notify(keyboard?hint:'请先挂入 R 或 D 挡',2550,'gear')
    }
    sources.add(id)
    if(sources.size===1)action(name,true)
  }else if(sources.delete(id)&&!sources.size)action(name,false)
  if(name==='brake'||name==='gas')recordPedalEdge()
}
function startHighway(city=false,entry=''){
  if(occupant?.active||layout.freeDrive)reset(true)
  occupant?.reset()
  cockpit?.clear();cockpit?.closeMedia()
  equipment?.close()
  kerbLook=false
  if(highway||renderer.flat||measure.active)return
  delete cfg.damageCheck
  $('#damageTools').hidden=true
  roadAudio.release()
  impactHUD.reset()
  if(film)leaveFilm()
  close();halt();head.close()
  $('#notice').hidden=true;warnUntil=0
  const parked={view:cfg.view,look:cfg.look,headPitch:cfg.headPitch,orbit:cfg.orbit,expand:cfg.expand}
  function exit(){
    driving.cancel()
    highway?.dispose();impactHUD.reset()
    highway=null
    occupant?.reset()
    Object.assign(cfg,parked)
    renderer.load(layout,car)
    resumeClock()
    fitFov();refresh()
  }
  function focus(i){
    occupant?.adjustView()
    const gaze=lookAtMirror(car,cfg,i)
    const same=Math.abs(gaze.look-cfg.look)+Math.abs(gaze.headPitch-cfg.headPitch)<.0001
    cfg.look=same?0:gaze.look
    cfg.headPitch=same?0:gaze.headPitch
  }
  highway=highwayTrip({roadAudio,city:city===true,entry,onWalk:walk.start,onDriver:show=>show===false?occupant?.close():occupant?.toggle(),app:$('#app'),car,renderer,cfg,refresh,focus,exit,notify,save,impactHUD,cancelDrive:()=>driving.cancel(),cancelHorn:()=>cockpit?.clear(),enableCockpitSound:()=>cockpit?.enableSound(),screenMedia:()=>cockpit?.screen(),hasWipers:supportsWipers(car,localCars.has(car.id)),
    hasSignals:driverCars.includes(car)&&!localCars.has(car.id)})
  refresh()
}
function walkContext(){
  if(highway)return highway.walkContext()
  if(panel||$('#sensorView')||measure.active||$('#sceneLoading').open||document.body.classList.contains('showroom'))return
  if(film||quiz||cfg.exam||trial.submitted||paused)return notify('请在普通练习中下车观察')
  driveUntil(performance.now())
  if(s.v!==0||s.rigid&&!s.rigid.still||actions.has('gas'))return notify('请松开油门，踩刹车停稳后再下车')
  const site=layout.freeDrive?layout.atSite(s.pose):null
  const blockedExit=layout.freeDrive&&exitRestriction(layout.session.info?.road,site)
  if(blockedExit)return notify(blockedExit)
  const alarm=site?.refuge&&!s.hazards
  const heavy=layout.session?.bus?.heavy&&layout.session.bus
  if(heavy?.operation)return notify('请等装卸、乘降或维修完成后再下车')
  return {car:currentCar(),layout,state:s,site,heavy,
    toggleSound:layout.freeDrive?()=>journey.changeCabin('sound'):null,
    coach:p=>layout.freeDrive&&(parkedHeavy(layout.session,p)||availableCoach(layout.session,p)),coachChange,
    lock:()=>heavyCommand(layout,'lock'),
    park(){
      menu.close();head.close()
      equipment.close();cockpit.closeMedia()
      if(heavy)heavy.walking=true
      if(alarm)operateSignal(s,BOTH,performance.now())
      halt()
      changeGear('P',performance.now())
      impactHUD.reset()
    },
    observe(dt,q){
      if(heavy){
        heavy.walkDoor=q.out.side===(heavy.heavy==='coach'?1:-1)?'front':'middle'
        heavy.walkOpening=['out','in'].includes(q.phase)?Math.max(0,Math.min(1,q.progress*5,(1-q.progress)*5)):0
      }
      if(layout.freeDrive)layout.advance(s,dt,q.person)
      if(selectedSignals(s))advanceSignals(s,performance.now())
    },
    resume(){
      if(heavy){heavy.walking=heavy.locked=false;heavy.walkOpening=0;layout.persist()}
      if(alarm&&s.hazards)operateSignal(s,BOTH,performance.now())
      resumeClock()
      if(selectedSignals(s))record()
      refresh()
    }}
}
function fullTrip(start=true){
  if(highway||renderer.flat)return
  if(start)index=1
  reset(true,false,start)
  view(0)
  if(start)occupant.begin()
}
function coachButton(cmd){
  if(!layout.session?.bus)return
  if(cmd==='park'){changeGear('P',performance.now());return}
  if(layout.session.bus.heavy&&['engine','belt','manual','retarder','up','down','work','rest','navigate','repair','tyre','engineFault','air','via','6','12','24','45','cases','steel','produce'].includes(cmd)){
    driveUntil(performance.now())
    const text=heavyCommand(layout,cmd)
    if(text)notify(text,3200)
    layout.persist()
    refresh()
    return
  }
  if(cmd==='horn'){
    carSound.press('coach')
    setTimeout(()=>carSound.release('coach'),370)
  }else if(cmd==='front'||cmd==='middle')coachDoor(cmd)
  else if(['P','R','N','D'].includes(cmd))changeGear(cmd,performance.now())
  else if(cmd==='lights'||cmd==='beam')equipment.headlamps.command(cmd==='beam'?'dip':'power')
  else if(cmd==='wipe')equipment.wipers.command('cycle')
  else equipment.command({left:1,right:2,hazard:BOTH}[cmd],performance.now())
  refresh()
}
function coachDoor(which){
  const d=layout.session?.bus
  if(!d)return
  driveUntil(performance.now())
  const message=d.heavy?heavyDoor(d,which):toggleDoor(d,which)
  if(message)notify(message)
  refresh()
}
function coachChange(candidate){
  if(!layout.freeDrive||panel||actions.has('gas'))return
  const q=layout.session
  const id=typeof candidate==='string'?candidate:candidate?.heavy
  const wasHeavy=q.bus?.heavy
  const next=wasHeavy?leaveHeavy(layout):q.bus?returnCoach(q):id?takeHeavy(layout,s,id):takeCoach(layout,s,candidate)
  if(typeof next==='string')return notify(next)
  halt()
  occupant?.close();roadAudio.quiet()
  s=next
  fixedAngle=false
  cfg.look=cfg.headPitch=cfg.orbit=cfg.autoOrbit=0
  cfg.expand=-1
  layout.advance(s,0)
  impactHUD.reset()
  parkAlerts.reset()
  view(0)
  refresh()
  layout.persist()
  if(q.bus?.heavy)return notify(currentCar().name+' · 5 启动 · 踩刹车 + F 挂 D · U 调度 · Y 下车',5600)
  if(wasHeavy)return notify('已回到原车 · 大车的位置与任务已保存')
  notify(q.bus?'公交接班 · K 前门  L 中门  ·  关门后踩刹车 + F 挂 D':'已回到原车 · 公交保留在交车处',3600)
}
function dismount(){
  if(layout.session?.bus&&!layout.session.bus.heavy)return coachChange()
  if(occupant?.active)occupant.leave()
  else walk.start($('#getOut'))
}
function initEvents(){
  walk=bindWalk({app:$('#app'),renderer,cfg,prepare:walkContext,notify,refresh})
  $('#getOut').hidden=!!renderer.flat
  $('#getOut').onclick=dismount
  journey=journeyPanel({roadAudio,coachChange,coachDoor,coachButton,dismount,app:$('#app'),notify,exit:()=>reset(true),
    lift:()=>walk.start($('#getOut'),null,true),
    freeze(on){
      cancelTouches?.()
      for(const key in controls)release(key)
      brakeTap=false;driving.cancel();menu.close()
      if(on){cockpit?.clear();parkAlerts.quiet();roadAudio.quiet()}
      if(!on)resumeClock()
      paused=on;refresh()
    }})
  window.addEventListener('pagehide',()=>layout?.persist?.())
  if(!renderer.flat)occupant=driverPanel({app:$('#app'),cfg,walk,refresh,notify,launch:fullTrip,
    air:()=>layout?.freeDrive&&!layout.session.bus?layout.session.air:null,
    available:()=>!layout?.session?.bus&&!panel&&!walk.active&&!$('#cityBook[open]')&&(!!highway||!film&&!quiz&&!cfg.exam&&!trial.submitted&&!measure.active)&&!$('#sceneLoading').open,
    front(){
      driving?.cancel()
      menu?.close()
      if(cfg.view||cfg.expand>=0)highway?highway.camera(0):view(0)
    },
    position:()=>({inside:parkedInBay(s.pose,car,layout.target),left:(layout.target.z-s.pose.z)*(Math.cos(s.pose.yaw)>0?-1:1)}),
    brake:on=>inputAction('brake',on,'ride',performance.now()),held:()=>brakes.size>0,
    adjust:()=>positionEditor(-1),shift:g=>changeGear(g,performance.now()),read:()=>s,highway:()=>highway})
  for(const b of $$('[data-driver-panel]')){
    b.hidden=!!renderer.flat
    b.onclick=()=>{menu.close();equipment.close();occupant?.toggle()}
  }
  equipment=bindEquipment({root:document,state:()=>s,
    available:()=>!!s&&!highway&&!renderer.flat&&!film&&!isLocked()&&!panel&&!measure?.active&&!localCars.has(car.id),
    onSignal:bits=>{if(supportsWipers(car,localCars.has(car.id)))cockpit?.manualSignal(bits)},
    wiperAvailable:()=>!!layout?.session?.bus||supportsWipers(car,localCars.has(car.id)),
    headlampAvailable:()=>!!layout?.session?.bus||stockHeadlamps(),changed:()=>{record();refresh()}})
  const sealCap=fn=>fn(car,highway?{highway:true}:layout,localCars.has(car.id))
  cockpit=bindSealCockpit({app:$('#app'),world:$('#world'),sight:()=>renderer.sight,sound:carSound,
    active:()=>!!s&&!layout?.session?.bus&&!renderer.flat&&!film&&!panel&&!measure?.active&&!menu?.active()&&!document.body.classList.contains('showroom')
      &&(highway?!highway.getControls().paused:!isLocked())&&supportsWipers(car,localCars.has(car.id)),
    inside:()=>cfg.view===0&&cfg.expand<0&&!occupant?.observing&&cfg.occupant?.power!==false,outside:()=>cfg.view!==0,highway:()=>highway,
    beamAvailable:()=>sealCap(supportsSealHeadlamps),readingAvailable:()=>sealCap(supportsSealCabinLights),
    gesture:name=>occupant?.play(name),equipment:()=>equipment,gear:changeGear,pedal:inputAction,read:()=>s,mirrors:()=>highway?.mirrorAngles?.()??cfg.mirror,
    mirrorStep:(i,[x,y])=>{if(highway)highway.adjustMirror?.(i,x,y);else{const m=cfg.mirror[i];m[0]=clamp(m[0]+x,-12,12);m[1]=clamp(m[1]+y,-12,12);save()}refresh()},
    changed:()=>{if(!highway&&!film&&s)record();refresh()},refresh,notify})

  // No sounds or background contexts before an actual user gesture. Touch
  // Safari can require the completed tap; a suspended context can be retried.
  let soundHint=false
  const unlockAudio=e=>{
    if(!e.isTrusted||document.hidden||carSound.ready||!roadAudio.on&&(highway||!cfg.warningVolume))return
    carSound.warm().then(ready=>{
      if(!ready&&!soundHint&&roadAudio.on&&(e.type==='click'||e.type==='keydown')){
        soundHint=true
        notify('行车声未启动，请轻点画面并检查浏览器声音权限')
      }
    })
  }
  for(const type of ['keydown','pointerdown','pointerup','click'])window.addEventListener(type,unlockAudio,true)
  $('#roadVolume').oninput=e=>{
    roadAudio.levelTo(Number(e.target.value)/100)
    if(roadAudio.on&&!carSound.ready)carSound.warm()
  }
  const level=$('#warningVolume')
  level.oninput=()=>{
    cfg.warningVolume=clamp(Number(level.value)||0,0,100)
    $('#warningLevel').value=cfg.warningVolume?cfg.warningVolume+'%':'静音'
    if(!cfg.warningVolume)parkAlerts.quiet()
    else if(!carSound.ready)carSound.warm()
  }
  level.onchange=save
  window.addEventListener('focus',()=>{soundFocused=true})
  window.addEventListener('pagehide',()=>{soundFocused=false;roadAudio.quiet();parkAlerts.quiet();if(highway)highway.pause(true)})
  window.addEventListener('pageshow',()=>{soundFocused=true;resumeClock()})
  $('#world').addEventListener('pointerdown',()=>highway?.cancelTurn())
  const quiet=$('#hudToggle')
  function toggleHud(){
    const on=$('#app').classList.toggle('hudQuiet')
    quiet.setAttribute('aria-pressed',String(on))
    const title=on?'恢复界面':'精简界面'
    quiet.setAttribute('aria-label',title)
    quiet.title=title+' (G)'
    quiet.innerHTML=svg(on?'showUI':'hideUI')
    refresh()
  }
  quiet.onclick=toggleHud
  const tabs=$('#toolTabs').querySelectorAll('button')
  for(const tab of tabs)tab.onclick=()=>{
    $('#moreMenu').classList.toggle('aids',tab.dataset.tools==='aids')
    for(const b of tabs)b.setAttribute('aria-pressed',String(tab===b))
    $('#moreMenu').scrollTop=0
  }
  $('#highwayStart').hidden=renderer.flat
  $('#highwayStart').innerHTML=highwayTitle
  $('#highwayStart').onclick=()=>enterScene('高速驾驶',startHighway)
  measure=createMeasure({renderer,refresh,exit(){paused=false;refresh()}})
  $('#sensorCheck').onclick=openFrame
  $('#measure').onclick=openMeasure
  head=headControls({cfg,meter,refresh,aimMirror:i=>lookAtMirror(car,cfg,i),pause:()=>{if(film)film.play=false}})
  function focus(i){
    occupant?.adjustView()
    const gaze=lookAtMirror(car,cfg,i)
    head.close()
    if(gaze.look===cfg.look&&gaze.headPitch===cfg.headPitch)head.change(0,0)
    else head.change(gaze.look*180/Math.PI,gaze.headPitch*180/Math.PI)
  }
  for(const b of $$('[data-focus-mirror]'))b.onclick=()=>focus(+b.dataset.focusMirror)
  $('#seatAdjust').hidden=renderer.flat
  $('#mirrorAdjust').onclick=()=>positionEditor(cfg.expand)
  $('#kerbLook').onclick=()=>{
    if(film)film.play=false
    kerbLook=!kerbLook
    if(film)film.inspection={expand:2,kerb:kerbLook}
    refresh()
  }
  $('#seatAdjust').onclick=()=>positionEditor(-1)
  $('#heightView').onclick=()=>{cfg.low=!cfg.low;refresh()}
  $('#inspectDamage').onclick=()=>{
    if(s.v||!s.damage?.length||film||isLocked())return
    const last=cfg.damageCheck,back=last?.back??cfg.view
    // A fresh impact may be against a wall. Keep the current driving view
    // if none of the other scars has a clear line of sight either.
    for(let j=1;j<=s.damage.length;j++){
      const index=((last?.index??-1)+j)%s.damage.length
      const mark=s.damage[index]
      if(index===last?.index||!damageCamera(s.pose,mark,layout.obstacles))continue
      view(2)
      cfg.damageCheck={index,back,mark,orbit:cfg.orbit}
      return
    }
    notify('车损位置被挡住了，请先驶离障碍物再查看')
  }
  $('#leaveDamage').onclick=()=>view(cfg.damageCheck?.back??2)
  $('#repairDamage').onclick=()=>{
    if(s.v||!s.damage?.length||film||isLocked())return
    delete s.damage
    record()
    refresh()
  }
  $('#blocked').onclick=()=>answerQuiz(true)
  $('#clearWay').onclick=()=>answerQuiz(false)
  $('#another').onclick=startQuiz
  $('#quitTask').onclick=()=>reset()
  $('#taskSubmit').onclick=()=>trial.submitted?reset(false,true):submitTrial()
  $$('i[data-icon]').forEach(el=>el.innerHTML=svg(el.dataset.icon))
  $$('[data-view]').forEach(b=>b.onclick=()=>view(+b.dataset.view))
  $('#fleetBtn').onclick=garage;$('#reset').onclick=()=>reset()
  const cancelSwipe=bindScenePick($('#scenePick'),{stepScene,selectScene})
  $('#sceneShade').onclick=close
  $('#tune').onclick=tune;$('#guide').onclick=guide;$('#close').onclick=close
  $('#mark').onclick=()=>{if(quiz)return;if(occupant?.active)return notify('完整出行期间暂停参照点练习');assisted();if(show('参照点练习','marks'))openMarks(markApi())}
  $('#precise').onclick=precision
  $('#demo').onclick=()=>play(true);$('#review').onclick=()=>play(false)
  $('#playing').onclick=()=>{if(film.i===film.frames.length-1)jump(0);film.play=!film.play;refresh()}
  $('#seek').oninput=e=>{film.play=false;jump(+e.target.value)}
  $('#rate').onclick=()=>{rate=rate===1?2:rate===2?.5:1;refresh()}
  $('#takeover').onclick=()=>{
    if(film.mode==='示范'&&film.i===film.frames.length-1){reset();view(0);return}
    takeover()
  };$('#leave').onclick=leaveFilm
  $$('[data-expand]').forEach(b=>b.onclick=e=>{
    const i=+b.dataset.expand
    if(i===3&&!cfg.camera||occupant?.observing)return
    if(e.detail&&i<3){
      const rect=$('#world').getBoundingClientRect()
      if(renderer.sight?.pick((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)?.i!==i)return
    }
    if(measure.active)return measure.expand(i)
    if(highway)highway.cancelTurn()
    if(film){film.play=false;film.inspection={expand:i,kerb:false}}
    driving.cancel();kerbLook=false;cfg.expand=i;refresh()
  })
  $('#shrink').onclick=()=>{
    if(highway){cfg.expand=-1;refresh();return}
    if(measure.active)measure.expand(-1)
    else{
      if(film){film.play=false;film.inspection=null}
      view(0)
    }
  }
  const selector=$$('#gears button'),gearKeys=new Map()
  for(const b of selector){
    const key=b.getAttribute('aria-keyshortcuts')
    gearKeys.set(key.toLowerCase(),b.textContent)
    b.title=b.textContent+' 挡 · '+b.dataset.label+'（按 '+key+'）'
    b.setAttribute('aria-label',b.title)
  }
  const cancelPedals=bindGearPedals(selector,$$('[data-action]'),{
    gear:()=>s.gear,brakeHeld:id=>id?brakes.has(id):brakes.size>0,change:changeGear,
    input:inputAction,cancel:halt,hit:(x,y)=>document.elementFromPoint(x,y)})
  cancelTouches=()=>{cancelSwipe();cancelPedals()}
  driving=bindDriving({cfg,renderer,vehicle:currentCar,coachButton,
    canDrive:()=>highway?!highway.getControls().paused:!measure.active&&!film&&!isLocked()&&!menu.active(),
    canLook:()=>!occupant?.observing&&!measure.active&&panel!=='seat'&&panel!=='marks'&&!menu.active(),
    target:()=>highway?highway.wheel():lockTarget??s.wheel,limit:()=>currentCar().lock,
    grip:t=>{if(!highway)grip(t)},aim:(d,t)=>highway?highway.turnWheel(d):aim(d,true,t),
    releaseWheel:()=>highway?.turnWheel(null),refresh,stop:()=>{if(!highway)halt()},
    editMirror:positionEditor,pauseFilm:()=>{if(film)film.play=false},
    front:()=>head.change(0,0)})
  bindGlance({cfg,refresh,driving})
  for(const b of $$('#mirrorSizes button'))b.onclick=()=>{
    cfg.mirrorSize=+b.dataset.size;save();refresh()
  }
  menu=menus({head,refresh,stop:()=>halt(false),clearPanel:()=>{if(panel)close()}})
  freeLook=bindFreeLook({cfg,renderer,refresh,menu,head,
    canUse:()=>!occupant?.observing&&!highway&&!renderer.flat&&cfg.view===0&&cfg.expand<0&&!panel&&!film&&!quiz&&!measure.active&&!trial.submitted&&!paused,
    aimMirror:i=>lookAtMirror(car,cfg,i)})
  quick=quickSteering({
    controls:()=>({side:dir,limit:currentCar().lock,fixed:fixedAngle,pending:lockTarget,canRelease:!!cfg.returnMode}),
    canUse:()=>!film&&!panel&&!isLocked()&&!measure.active&&!menu.active(),
    select:side=>{dir=side},
    steer:value=>{if(value)assisted();aim(value)},
    release:()=>{fixedAngle=false;refresh()},precise:precision,refresh})
  for(const [id,key] of [['quickGuides','assist'],['quickCamera','camera'],['quickHud','hud']]){
    $('#'+id).onchange=e=>{cfg[key]=e.target.checked;save();refresh()}
  }
  $('#quickXray').onchange=e=>{
    cfg.xray=e.target.checked
    if(cfg.xray&&cfg.view===0&&!renderer.flat)view(1)
    save();refresh()
  }
  outdoorCard=createOutdoorCard({
    el:$('#outdoorCard'),
    onToggleXray:()=>{
      cfg.xray=!cfg.xray
      if(cfg.xray&&cfg.view===0&&!renderer.flat)view(1)
      save();refresh()
    },
    onDemo:()=>play(true),
    onRefresh:refresh
  })
  $('#centerWheel').onclick=()=>{driving.cancel();aim(0)}
  const keys={a:'left',d:'right',w:'gas',s:'brake',arrowleft:'left',arrowright:'right',arrowup:'gas',arrowdown:'brake',' ':'brake'}
  window.onkeydown=e=>{
    if($('#sceneLoading').open||journey.active())return
    if(occupant?.key(e)){e.preventDefault();return}
    if(cockpit.keyDown(e))return
    if(highway)return highway.key(e)
    if($('#sensorView')||e.target.tagName==='TEXTAREA'&&e.key!=='Escape')return
    const k=e.key.toLowerCase()
    if(e.defaultPrevented||e.isComposing||e.target.isContentEditable||e.target.tagName==='SELECT')return
    if(e.metaKey||e.ctrlKey||e.altKey)return
    if(measure.active){measure.keydown(e);return}
    if(panel==='scene'){if(k==='escape')close();return}
    if(panel==='seat'){if(k==='escape')$('#seatCancel').click();return}
    if(menu.active()){
      if(k==='escape'){menu.close();return}
      if(e.target.tagName==='INPUT'&&e.target.closest('.fly'))return
      if(k==='h'&&menu.active()==='view'){head.open();return}
      if(k==='enter'||k==='tab'||k===' '&&e.target.closest('.fly'))return
      menu.close()
    }
    if(k==='y'&&!e.repeat&&e.target.tagName!=='INPUT'){
      e.preventDefault();dismount();return
    }
    if(!layout.freeDrive&&!panel&&k==='m'&&e.shiftKey&&e.target.tagName!=='INPUT'){
      e.preventDefault()
      if(!e.repeat)roadAudio.toggle(()=>notify('行车声 · '+(roadAudio.on?'开':'关')))
      return
    }
    if(layout.freeDrive&&!panel){
      if(e.target.tagName!=='INPUT'&&journey.shortcut(e))return
      if(layout.session.bus?.heavy&&e.target.tagName!=='INPUT'){
        const cmd={'5':'engine','6':'retarder','7':'manual','8':'belt','[':'down',']':'up',u:'panel'}[k]
        if(cmd){e.preventDefault();if(!e.repeat)cmd==='panel'?journey.dispatchPanel():coachButton(cmd);return}
      }
      if(k==='z'&&layout.session.bus){if(!e.repeat)carSound.press('key:Z');return}
      if((k==='b'&&e.shiftKey||layout.session.bus&&['j','k','l'].includes(k))&&e.target.tagName!=='INPUT'){
        e.preventDefault()
        if(!e.repeat)k==='j'||k==='b'?coachChange():coachDoor(k==='k'?'front':'middle')
        return
      }
      if(k==='m'||k==='b'){e.preventDefault();if(!e.repeat)journey.open();return}
      if(k==='t'){if(!e.repeat)journey.act();return}
    }
    if(k==='m'&&!e.repeat&&e.target.tagName!=='INPUT'){openMeasure();return}
    const moving=s.v!==0||!s.hold||actions.has('gas')||brakes.has(k)
    if((k===' '||k==='s'||k==='arrowdown'&&moving)&&!film&&!isLocked()){
      e.preventDefault()
      if(!e.repeat)inputAction('brake',true,k,e.timeStamp)
      return
    }
    if(film&&k===' '){e.preventDefault();if(!e.repeat&&!paused)$('#playing').click();return}
    if(equipment.key(e))return
    if(k==='escape'&&head.isOpen()){head.close();return}
    if(!panel&&cfg.view===0&&cfg.expand<0){
      if(k==='u'&&!renderer.flat&&!e.repeat&&e.target.tagName!=='INPUT'){$('#quickHud').click();return}
      if(['j','k','l'].includes(k)&&!e.repeat&&e.target.tagName!=='INPUT'){focus('jkl'.indexOf(k));return}
      if(k==='h'&&!e.repeat){menu.show('view');head.open();return}
      if(k==='0'){occupant?.adjustView();head.change(0,0);head.close();return}
    }
    if(e.target.tagName==='INPUT'&&k!=='escape'&&!(e.target.closest('#headBox')&&(['w','a','s','d','c'].includes(k)||gearKeys.has(k))))return
    if(!e.repeat&&!panel&&(k==='g'||k==='escape'&&$('#app').classList.contains('hudQuiet')&&cfg.expand<0&&!quick.active())){
      toggleHud();return
    }
    if(!e.repeat&&(k==='['||k===']')){stepScene(k==='['?-1:1);return}
    if(k==='escape'){if(quick.active())quick.close();else if(panel)close();else view(cfg.view);return}
    if(e.repeat||paused)return
    if(k==='v')view((cfg.view+1)%(layout.freeDrive?3:4))
    if(k==='b')view(cfg.view===3?0:3)
    if(k==='t'){reset();return}
    if(film)return
    if(keys[k]){e.preventDefault();inputAction(keys[k],true,k,e.timeStamp)}
    if(k==='c')aim(0,false,e.timeStamp)
    if(['1','2','3'].includes(k)&&!isLocked()){assisted();aim(dir*180*Number(k),false,e.timeStamp)}
    if(k==='4'&&!isLocked()){assisted();aim(dir*currentCar().lock,false,e.timeStamp)}
    if(gearKeys.has(k)){e.preventDefault();changeGear(gearKeys.get(k),e.timeStamp,k.toUpperCase())}
  }
  window.onkeyup=e=>{cockpit.keyUp(e);if(highway)return highway.keyUp(e);const key=e.key.toLowerCase();if(keys[key])inputAction(keys[key],false,key,e.timeStamp)}
  window.onblur=()=>{walk.release();soundFocused=false;roadAudio.quiet();parkAlerts.quiet();if(highway){driving.cancel();highway.pause(true)}else halt()}
  document.addEventListener('visibilitychange',()=>{
    if(!document.hidden)return resumeClock()
    layout?.roadAudio?.quiet()
    walk.release()
    if(highway){driving.cancel();highway.pause(true)}
    else halt()
  })
  new ResizeObserver(refresh).observe($('#viewport'))
  window.addEventListener('resize',()=>{fitFov();syncFovSettings();refresh()})
}
const driveUntil=driveClock(dt=>{
  if(!film&&!isLocked()&&(actions.size||brakeTap||s.v||s.pitchMotion||s.rollMotion||s.roadRide?.active||s.rigid&&!s.rigid.still||lockTarget!=null||!s.hold&&cfg.creep&&'RD'.includes(s.gear))){
    const before=s.wheel,prev=s.pose,previousSpeed=s.v,previousContact=s.hit&&s.contact
    const pitch=s.pitchMotion,roll=s.rollMotion,ride=s.roadRide
    const previousHold=s.hold,previousGap=s.gap,previousAcceleration=s.driveAcceleration,previousRoll=s.roll
    const previousRigid=s.rigid,previousLock=lockTarget,previousReturn=s.returnMotion,previousHit=s.hit
    const left=actions.has('left'),right=actions.has('right')
    const pedals=pedalFrame(brakeTap)
    const elapsed=step(s,layout,currentCar(),{steering:+right- +left,target:lockTarget,
      held:driving.gripping()||left||right||fixedAngle,returnMode:cfg.returnMode,
      releaseTarget:lockTarget!=null&&!fixedAngle&&lockTarget!==0,
      gas:pedals.gas,brake:pedals.braking,creep:cfg.creep,realistic:cfg.realistic&&!localCars.has(car.id),physicalContact:true,onImpact:parkingImpact,onSteerTouch:parkingImpact},dt)??dt
    if(s.indicatorLever)cancelOnReturn(s,before)
    if(lockTarget!=null&&s.targetReached){lockTarget=null;dragTarget=false}
    const moved=s.pose.x!==prev.x||s.pose.z!==prev.z
    const newContact=s.hit&&(!previousContact||previousContact.name!==s.contact?.name||previousContact.part!==s.contact?.part)
    const rocking=ride!==s.roadRide||(pitch||0)!==(s.pitchMotion||0)||(roll||0)!==(s.rollMotion||0)
    if(rocking||moved||before!==s.wheel||newContact||s.pose.yaw!==prev.yaw||s.v!==previousSpeed){
      if(!layout.freeDrive)observeTrial(trial,s,clock+lookTime+elapsed,moved)
      clock+=dt;record()
    }
    brakeTap=false
    updateParkingCues()
    // Pedal edges, signals, wipers and head motion dirty their own frames.
    // Physics, radar and the contact HUD keep running. A stopped chassis
    // alone isn't enough: recheck the contact, rack and all four wheels.
    const sameConstraint=previousRigid?.still&&s.rigid?.still&&previousHit===s.hit&&!newContact&&
      previousRoll?.every((angle,i)=>angle===s.roll?.[i])
    const resting=previousHit||s.hit||previousRigid||s.rigid?sameConstraint:s.hold
    const settled=!rocking&&resting&&!s.v&&!previousSpeed&&!moved&&s.pose.yaw===prev.yaw&&
      s.wheel===before&&s.hold===previousHold&&s.gap===previousGap&&s.driveAcceleration===previousAcceleration&&
      lockTarget===previousLock&&!s.returnMotion&&!previousReturn
    if(!settled){
      if(s.v||previousSpeed||s.wheel!==before||s.returnMotion)settleViewAt=performance.now()+420
      refresh()
    }
  }
})
let then=0
function tick(now){
  const previousTick=then
  const dt=clamp((now-then)/1000,0,.28);then=Math.max(then,now)
  if(walk?.active){
    walk.tick(dt)
    if(layout?.freeDrive&&layout.roadAudio?.on&&soundFocused&&!document.hidden)layout.roadAudio.update(layout,true,0)
    requestAnimationFrame(tick)
    return
  }
  if(highway){
    requestAnimationFrame(tick)
    try{
      if(!highway.ready(now)){
        // Account for a skipped GPU submission on the next accepted
        // frame. The normal 280 ms driving clock cap still applies.
        then=previousTick
        return
      }
      if(warnUntil&&now>=warnUntil){$('#notice').hidden=true;warnUntil=0}
      const changed=highway.advance(dt)
      if(!document.hidden)occupant?.step(dt,highway.driverState())
      impactHUD.draw(now)
      if(changed||dirty){
        dirty=false
        // Rebuilding GPU resources can take longer than a driving tick.
        // Start the next step at the end of the restored frame.
        if(highway.draw())then=performance.now()
      }
    }catch(error){highway.frameError(error)}
    return
  }
  if(layout?.freeDrive&&!document.hidden&&!paused){
    layout.advance(s,Math.min(dt,.1))
    refresh()
  }
  freeLook.tick(dt)
  // Preserve idle flash timing for actual driving replays, while rendering
  // only a changed edge. Old saved frames with no signals remain unlit.
  const flashing=!film&&!document.hidden&&selectedSignals(s)
  const signalEdge=flashing&&advanceSignals(s,now)
  const wiping=!film&&!document.hidden&&!(paused&&layout?.freeDrive)&&
    (layout?.session?.bus||supportsWipers(car,localCars.has(car.id)))&&stepWiper(s,now,layout?.session?.rain??0)
  const changed=signalEdge||wiping
  if(film?.play&&!paused)jump(film.t+dt*rate)
  const previous=history.at(-1)
  driveUntil(now)
  const audio=layout?.roadAudio
  if(audio?.on){
    if(!soundFocused||document.hidden||film||isLocked()||panel||measure.active||cfg.occupant?.power===false)audio.quiet()
    else if(layout.freeDrive)audio.update(layout,cfg.view!==0,cfg.view===0?cfg.look:0,pedalFrame())
    else audio.parking(s,car,pedalFrame(),layout.outdoor,cfg.view!==0)
  }
  if(!film&&!paused&&!document.hidden&&supportsWipers(car,localCars.has(car.id)))cockpit?.indicator(s.indicatorBits||0)
  updateParkingCues(now)
  // A held pedal (or a hand at full lock) is an input, not a displacement.
  // The physics step records any motion or actual steering change. Only
  // if it did not already record this frame, save the stationary flash
  // under the same brake/gear state, with its elapsed idle time.
  if(!film&&!isLocked()&&!document.hidden&&!s.v&&history.at(-1)===previous){
    const gaze=previous?.eyes
    // Preserve a sustained stationary pedal in simulation time, but
    // append a frame only when its state actually changes.
    if(previous?.braking||previous?.gas||previous?.headlampMode)lookTime+=dt
    else if(flashing||wiping||gaze?.look||gaze?.headPitch||gaze?.inspection)lookTime=Math.min(6,lookTime+dt)
    if(changed)record()
  }
  if(!document.hidden)occupant?.step(dt,film?state():{...s,...pedalFrame()})
  if(settleViewAt&&now>=settleViewAt){settleViewAt=0;refresh()}
  if(changed)refresh()
  if(dirty||warnUntil&&now>=warnUntil){dirty=false;sync()}
  requestAnimationFrame(tick)
}
// A hidden tab or a synchronous scene load can leave the next animation
// frame seconds behind. Traffic, walking and pedal integration share a start.
function resumeClock(){
  then=performance.now()
  driveUntil.reset(then)
}
async function start(){
  let retired,migrate
  try{
    const prefs=JSON.parse(localStorage.getItem('b2prefs'))
    if(prefs){
      const restored=restoreDriver(prefs)
      profiles=restored.profiles;car=restored.car;retired=restored.retired;migrate=restored.migrate
      Object.assign(cfg,restored.settings)
    }
  }catch{}
  cfg.generalHud=cfg.hud
  cfg.generalCamera=cfg.camera
  setDriverDisplays(cfg,car,profiles)
  limitSeat()
  const textures=Object.fromEntries(['wall','concrete','floor','asphalt','sky'].map(name=>[name,$('#'+name+'Tex')]))
  for(const img of document.querySelectorAll('img[data-highway]'))textures[img.dataset.highway]=img
  for(const img of document.querySelectorAll('img[data-city]'))textures['city_'+img.dataset.city]=img
  for(const img of document.querySelectorAll('img[data-practice]'))textures[img.dataset.practice]=img
  for(let i=1;i<=4;i++){const el=$(`#facade${i}Tex`);if(el)textures[`facade${i}`]=el}
  await Promise.all([$('#rim'),...Object.values(textures)].map(i=>i.decode()))
  renderer=makeRenderer($('#world'),null,textures)
  // A settled car may have no input or motion left to request a redraw.
  $('#world').addEventListener('webglcontextrestored',refresh)
  practice=setupPractice({cfg,api:()=>({s,renderer,layout,standard,car,film,panelType:panel,locked:!!quiz||trial.submitted,assisted,
    quietForecast:!isLocked()&&!measure?.active&&!menu?.active()&&!brakeTap&&!actions.size&&lockTarget==null&&
      !dragTarget&&!driving?.gripping()&&driverCars.includes(car)&&!localCars.has(car.id)}),save,refresh,notify,record,meter,view,reset})
  if(renderer.flat){cfg.view=1;$('#views').hidden=true}
  const qScene=Number(new URLSearchParams(location.search).get('scene'))
  if(Number.isInteger(qScene)&&qScene>=0&&qScene<scenes.length)index=qScene
  initEvents();reset(true,false,false,!renderer.flat&&location.hash==='#free')
  if(migrate)save()
  if(retired){
    notify(retired+' 暂停试驾，已切换到 '+car.name+'。原标定和记录保留。'+(renderer.flat?'当前为二维俯视。':''),5000)
  }else if(renderer.flat)notify('当前设备使用二维俯视模式')
  if(new URLSearchParams(location.search).get('mode')==='city'||location.hash==='#city')startHighway(true)
  else if(/^#(?:service|service-park|toll|etc|emergency|emergency-park)$/.test(location.hash))startHighway(false,location.hash.slice(1))
  else if(new URLSearchParams(location.search).get('mode')==='highway'||location.hash==='#highway')startHighway()
  else if(location.hash==='#pickup')fullTrip()
  tick(performance.now());$('#loading').hidden=true
  // Only before the first interaction in a new garage session. Stay clear
  // of the screen, mirrors and trial overlays as soon as practice begins.
  if(!highway&&!renderer.flat&&!layout.outdoor&&!retired&&index===0){
    try{if(localStorage.getItem('b2prefs')||localStorage.getItem('b2Started'))return}catch{}
    const hint=$('#firstDrive')
    hint.hidden=false
    const events=['pointerdown','keydown','click']
    function dismiss(){
      hint.hidden=true
      clearTimeout(timer)
      for(const event of events)window.removeEventListener(event,dismiss,true)
      try{localStorage.setItem('b2Started','1')}catch{}
    }
    for(const event of events)window.addEventListener(event,dismiss,true)
    const timer=setTimeout(dismiss,7000)
  }
}
start().catch(e=>{$('#loading').textContent='加载失败 · '+e.message;console.error(e)})
