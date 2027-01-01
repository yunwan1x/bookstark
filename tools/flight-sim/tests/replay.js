// Only tests/review.mjs includes this file. It is excluded from the product.
window.fleetReview=(model,id)=>{
  fleet.model=model
  if(id)fleet[model]=id
  if(page==='hangar'&&a.model===model)render.repaint(a.livery=paintFor(fleet))
}
window.reviewQuality=quality=>{config.quality=quality}
window.weatherDefaults=state=>{
  if(!state)return structuredClone({config,fleet})
  Object.assign(config,state.config)
  Object.assign(fleet,state.fleet)
}
window.stopClock=()=>cancelAnimationFrame(frameID)
window.showHome=()=>{if(page!=='home')navigate('home')}
window.showPlan=async ()=>{
  navigate('plan')
  await showMap(scenarios[config.id])
}
window.setup=async (id,day=false,mobile=false,weather)=>{
  if(page!=='home')navigate('home')
  Object.assign(config,{id:id==='hangar'?'takeoff':id,assist:day,mobile,audio:false,weather:weather||(day?'day':({cruise:'sunset',final:'night'})[id]||'day')})
  await begin({hangar:id==='hangar'})
  cancelAnimationFrame(frameID)
  if(!world)throw Error('Could not start '+id)
  await new Promise(res=>setTimeout(res,250))
}
// Set the entry in the test bundle before createFlight computes velocity,
// trim, engine settings and air data. A static pose is not a flight start.
window.cloudFlightEntry=async mode=>{
  const preset=scenarios.bay
  scenarios.bay={...preset,h:3900,yaw:mode==='day'?147:90}
  try{await window.setup('bay',false,false,mode)}
  finally{scenarios.bay=preset}
}
window.cloudFlightFrame=seconds=>{
  window.simulate(seconds)
  const gl=$('scene').getContext('webgl2')
  const {time,x,s,h,yaw,pitch,vs,vx,vh,trim,throttle,ended,model}=a
  const {alpha,beta,airspeed}=a.air
  return {time,x,s,h,yaw,pitch,vs,vx,vh,trim,throttle,alpha,beta,airspeed,ended,model,seat,error:gl.getError(),lost:gl.isContextLost()}
}
// The review clock is stopped. Retire the submitted seat projection just
// as tick() would, without drawing an extra frame or advancing the flight.
window.finishReviewSeat=async ()=>{
  const hits=$('deckHits')
  if(!hits.inert||page!=='flight'||paused)return
  station.afterFrame(render.framePending)
  const deadline=performance.now()+90000
  while(hits.inert){
    if(performance.now()>deadline)throw Error('Seat projection timed out: '+seat)
    await new Promise(resolve=>requestAnimationFrame(resolve))
    if(render.available())station.beforeFrame(render.framePending)
  }
}
window.review=async (camera,action)=>{
  if(!camera)return
  const seatId=camera.startsWith('seat-')?camera.slice(5):null
  if(seatId)camera='cockpit'
  const until=(predicate,axes={})=>{
    for(let i=0;i<120*120&&!predicate();i++) {
      if(a.ended)throw Error(a.ended)
      step(a,typeof axes==='function'?axes():axes,world.surface)
    }
    if(!predicate())throw Error('Condition timed out')
  }
  if(action==='speed-up')until(()=>a.air.ias>=105,{throttle:1})
  if(action==='slow-down')until(()=>a.air.ias<85,{throttle:0,brake:true})
  if(action==='taxi')until(()=>a.air.ias>=19,{power:1})
  if(action==='rotate')until(()=>a.h>=5.8,()=>({power:1,pull:a.air.ias>=155&&a.pitchTarget<.17453?1:0}))
  if(action==='bank')until(()=>a.bank<-.225,{turn:-1})
  if(action==='level')until(()=>a.bank>-.036,{turn:1})
  if(action==='descend')until(()=>a.h<110)
  if(action==='response')for(let i=0;i<6;i++)step(a,{brake:true},world.surface)
  if(action==='nose')until(()=>a.ground.noseTime!=null&&a.time-a.ground.noseTime>.067,{brake:true})
  if(action==='rollout')until(()=>a.time-a.ground.noseTime>1.1,{brake:true})
  if(action==='main'||action==='impact')until(()=>a.touch&&a.time-a.touch.time>(action==='impact'?.067:.18),()=>({power:a.h<15.5?-1:0,pull:+(a.h<15.5&&!a.touch&&a.pitchTarget<.0785)}))
  if(action==='reverse'){
    command(a,'reverse')
    until(()=>a.system.reversePower===1&&a.time-a.touch.time>2.3,{brake:true})
  }
  if(action==='land')until(()=>a.touch && a.time-a.touch.time>.48,()=>({brake:!!a.touch}))
  setView(camera)
  cancelAnimationFrame(frameID)
  if(action==='traffic-view')render.drag(182,-9)
  if(action==='traffic-hold')render.drag(420,-9)
  if(action==='broadside')render.drag(137,-3)
  if(action==='port')render.drag(-307,-3)
  if(action==='gates'){render.drag(25,-22);render.zoom(.346)}
  if(action==='aero'){
    onAction('KeyA')
    for(let i=0;i<120*12;i++){
      step(a,i<150?{power:.32}:{},world.surface)
      if(i%12===0)stats(a)
    }
  }
  if(seatId){chooseSeat(seatId);config.assist=true}
  // Optical tests can request a clean canvas. During player acceptance,
  // keep the real cards and controls even when reusing those same views.
  const wantClean=!window.reviewPlayerUI&&!analysis&&(!seatId||action==='clean')
  if(page==='flight' && app.classList.contains('clean')!==wantClean)onAction('KeyH')
  if(page==='flight')hud()
  if(view==='cockpit')display(a)
  render.frame(a,view,analysis,page==='hangar',false)
  await window.finishReviewSeat()
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  return {view,time:+a.time.toFixed(2),ias:Math.round(a.air.ias),feet:Math.round(a.h*feet),bank:Math.round(a.bank*180/Math.PI),station:Math.round(a.s)}
}

// Keep the world, camera and instruments fixed. Advance only the clock
// observed by the flight deck so windscreen motion can be checked in isolation.
window.glassFrame=offset=>{
  const draw=deck.draw
  deck.draw=(renderer,state,...args)=>draw(renderer,{...state,time:state.time+offset},...args)
  try{render.frame(a,view,false,false,false)}
  finally{deck.draw=draw}
}
window.rideBrake=()=>{
  for(let i=0;i<12;i++)step(a,{brake:true},world.surface)
  window.simulate(0)
}
window.reviewAxes=()=>deckKeys.axes()
window.simulate=(seconds=0,paint=true)=>{
  for(let i=0;i<Math.round(seconds*120)&&!a.ended;i++){
    step(a,{...input.read(),...deckKeys.axes()},world.surface)
  }
  if(paint){
    hud()
    if(view==='cockpit')display(a)
    render.frame(a,view,false,false,false)
    if(a.ended){logFlight();pause(true)}
  }
  return {model:a.model,livery:a.livery.id,time:a.time,ap:a.ap,mode:seat,direct:a.direct,trim:a.trim,system:a.system,fmc:a.fmc,gear:a.gear,flaps:a.flapTarget,
    throttle:a.throttle,pitch:a.pitchTarget,rate:a.vh,h:a.h,x:a.x,s:a.s,touch:a.touch,ended:a.ended}
}

window.prepareExplore=async()=>{
  Object.assign(config,{audio:false,weather:'day',mobile:false})
  await begin({explore:true})
  cancelAnimationFrame(frameID)
  if(!walk)throw Error('Could not start airport walk')
}
window.walkFrame=async (place='',seconds=0,options={})=>{
  cancelAnimationFrame(frameID)
  if(place)placeAt(a,walk,place)
  if(walk)Object.assign(walk,options)
  for(let i=0;i<Math.round(seconds*120);i++){
    if(walk){
      walkStep(walk,a,input.walk(),1/120,world.barriers)
      cabinStep(a,1/120)
    }else step(a,input.read(),world.surface)
  }
  hud()
  if(view==='cockpit')display(a)
  render.frame(a,view,false,false,false,walk)
  await window.finishReviewSeat()
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
  return {walk,view,s:a.s,throttle:a.throttle}
}

window.tripFrame=(goal='',camera='',clean=false)=>{
  cancelAnimationFrame(frameID)
  if(camera)setView(camera)
  for(let i=0;goal&&i<1500*120&&!a.ended;i++){
    const phase=a.journey.phase
    if(phase===goal||(goal==='tug'&&a.ground.tug?.travel>42)||
      (goal==='taxiing'&&phase==='taxi'&&a.ground.guide&&a.ground.remaining>0&&a.ground.remaining<335)||
      (goal==='exit'&&phase==='return'&&Math.abs(a.x)>26)||
      (goal==='stand-in'&&phase==='return'&&Math.abs(a.x)>269))break
    step(a,{},world.surface)
  }
  app.classList.toggle('clean',clean)
  hud()
  if(view==='cockpit')display(a)
  render.frame(a,view,false,false,false,walk)
  return {phase:a.journey.phase,ended:a.ended,station:a.s,x:a.x,time:a.time,
    reason:a.journey.note,automatic:a.journey.auto,landing:a.landing,zone:walk?.zone}
}

import {cabinLight as reviewedCabinLight} from './sim/cabin.js'
let initialCabinService
window.boardingScene=async(model,airport,weather,mobile=false)=>{
  window.showHome()
  window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
  Object.assign(config,{id:airport,stand:0,weather,mobile,audio:false})
  await begin({boarding:true})
  cancelAnimationFrame(frameID)
  if(!walk?.jetway)throw Error('Unable to start a connected gate')
  initialCabinService=structuredClone(a.system.cabin)
  await new Promise(r=>setTimeout(r,300))
}
window.boardingFrame=async([place,x,z,tx,tz,angle=0,boardTime=0,clean=true,first=true,follow=false],service)=>{
  app.classList.toggle('clean',clean)
  // A boarding shot can seek in either direction. Reconstruct the cabin
  // clock at the passenger timestamp rather than freezing a dark, newly
  // connected cabin or inheriting the previous shot's lamp and rain state.
  // Leave explicitly interactive gate-light tests on their live controls.
  if(service){
    a.system.cabin=structuredClone(initialCabinService)
    if(service.level!=null){
      for(let i=0;i<3;i++)command(a,'lighting',4*i+service.level)
      command(a,'upperLight',service.level)
    }
    const ticks=Math.round(boardTime*120)
    for(let i=0;i<ticks;i++)cabinStep(a,1/120)
    walk.time=ticks/120
  }
  const yaw=Math.atan2(tx-x,z-tz)
  const height=place==='gate'?5.6:place==='bridge'?4.96+.64*Math.min(1,Math.max(0,(-30.2-z)/23.8)):
    place==='entrance'?5.6*Math.min(1,Math.max(0,(-42.9-z)/9.6)):place==='apron'?0:4.96
  const {walk:w}=await window.walkFrame(place,0,{jetway:true,first,x,z,yaw,facing:yaw,height,pitch:angle,boardTime,follow})
  const {bus,cabin}=a.system
  return {zone:w.zone,x:w.x,z:w.z,boardTime:w.boardTime,boarded:boardingCount(w.boardTime),
    lighting:{bus,external:cabin.external,levels:[...cabin.levels,cabin.upperLight],
      output:[0,1,2,3].map(i=>reviewedCabinLight(a,i))},
    camera:follow?trackingView(boardTime,w.distance):undefined}
}

window.gateTrip=async()=>{
  cancelAnimationFrame(frameID)
  const zones=[]
  const go=(target)=>{
    const action=walkAction(walk)
    walkInteract()
    for(let i=0;walk?.auto&&i<13000;i++){
      walkStep(walk,a,{},1/120,world.barriers)
      cabinStep(a,1/120)
    }
    if((walk?.zone||view)!==target)throw Error(action+' stalled '+JSON.stringify(walk))
    zones.push(target)
  }
  walk.follow=false
  placeAt(a,walk,'entrance')
  go('gate')
  go('cabin')
  go('upper')
  go('cockpit')
  if(!a.launch.boarding)throw Error('boarding mode lost on flight deck')
  hud()
  display(a)
  render.frame(a,view,false,false,false)
  return {zones,view,airport:a.region.id,model:a.model}
}

window.reviewRollout=async()=>{
  Object.assign(config,{lesson:'auto',crosswind:6})
  await window.setup('final',true)
  const result=window.simulate(110)
  if(result.ended!=='着陆完成')throw Error(result.ended||'rollout did not complete')
}

window.countDraws=(inWalk=false,pane)=>{
  const gl=document.querySelector('#scene').getContext('webgl2')
  const names=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']
  let n=0
  const methods=names.map(k=>gl[k])
  names.forEach((k,i)=>{gl[k]=function(...args){n++;return methods[i].apply(this,args)}})
  try{
    if(pane?.[0]==='world')window.fieldView(pane[1])
    else if(pane?.[0]==='flap')window.flapView(pane[1])
    else if(pane?.[0]==='fan')window.fanView(pane[1])
    else if(pane)window.paneView(...pane)
    else if(inWalk)render.frame(a,view,false,false,false,walk)
    else window.simulate(0)
  }finally{names.forEach((k,i)=>{gl[k]=methods[i]})}
  return n
}

window.gateLight=setting=>{
  command(a,'lighting',setting)
  for(let i=0;i<180;i++)cabinStep(a,1/120)
  return a.system.cabin.levels[0]
}

// Audit real audio source starts, including duplicate HUD refreshes.
window.strideReview=(interval=10)=>{
  const proto=AudioBufferSourceNode.prototype,start=proto.start
  let pulses=0,strikes=0
  proto.start=function(...args){
    if(args.length===3&&!this.loop)pulses++
    return start.apply(this,args)
  }
  const original=config.audio
  try{
    config.audio=true
    audio.unlock()
    placeAt(a,walk,'cabin')
    Object.assign(walk,{jetway:true,first:true,boardTime:72})
    hud()
    for(let i=1;i<=480;i++){
      walkStep(walk,a,{ahead:i<=360?1:0},1/120,world.barriers)
      cabinStep(a,1/120)
      if(walk.footTime===walk.time)strikes++
      if(i%interval===0||i===480){hud();hud()}
    }
    return {strikes,pulses}
  }finally{
    proto.start=start
    config.audio=original
    audio.update(a,false)
  }
}

window.glassReadout=()=>({model:a.model,height:a.h,wet:a.wet,film:a.system.instruments.rainFilm,mist:a.system.instruments.mist})
import {movePanel as reviewMovePanel} from './sim/panel.js'
window.openPressurePlan=()=>navigate('plan')
window.pressureSTD=()=>{reviewMovePanel(a,'std');window.simulate(0)}

window.standbyCut=restore=>{
  if(!restore)command(a,'battery')
  command(a,'gen')
  step(a)
  return {bus:a.system.bus,seconds:a.system.instruments.standby.seconds}
}
window.coneReview=async strong=>{
  Object.assign(config,{wind:strong?16:0,crosswind:strong?-5:0})
  await window.boardingScene(strong?'b748':'a380',strong?'circuit':'circuitJP','day',true)
  return window.walkFrame('windsock',0,{first:true})
}
window.fanFailure=(seconds,cut=false)=>{
  for(let i=0;i<seconds*120;i++)step(a,i===0&&cut?{cut:0}:{})
  const {fanAngle,windmill,fanIdle}=a.system
  return {windmill:windmill[0],phase:fanAngle[0],idle:fanIdle[0],thrust:a.air.engines[0]}
}

window.stopReview=async model=>{
  window.fleetReview(model)
  config.lesson='auto'
  await window.setup('final',true,true,'night')
  for(let i=0;i<120*110&&!a.ended&&(!a.touch||a.time-a.touch.time<6);i++)step(a,{},world.surface)
  return window.simulate(0)
}

window.weatherLog=()=>{
  const plan={...config,id:'final',weather:'night',qnh:977,wind:10,crosswind:-4,shear:12,gust:9,isaOffset:-7}
  const demo=launchFlight(plan).a
  for(let i=0;i<150;i++)advanceFlight(demo)
  logFlight(demo)
  navigate('record')
}

window.trajectoryReview=async()=>{
  Object.assign(config,{crosswind:9,lesson:'manual'})
  await window.setup('final',true)
  command(a,'fd')
  return a.ap.fd
}

window.ridgeReview=async()=>{
  await window.setup('city',true)
  for(let s=8000;s<35000;s+=500)for(let x=-13000;x<13000;x+=500){
    const ground=world.surface(x,s),ahead=world.surface(x,s+450)
    if(ahead<120||ahead-ground<90)continue
    Object.assign(a,{x,s,h:ahead-15,vs:122,vx:0,vh:0,yaw:0})
    step(a,{},world.surface)
    if(!a.ended&&a.terrainRisk?.urgent)return {ground,ahead,ra:a.h-a.surfaceHeight,risk:a.terrainRisk}
  }
  throw Error('No ridge for terrain check')
}
window.gustReview=async()=>{
  Object.assign(config,{gust:12,crosswind:4,wind:6})
  await window.setup('final',true)
  window.simulate(3)
}
window.queueReview=seconds=>{
  a.system.parking=true
  window.simulate(seconds,false)
  return a.taxiTraffic.map(({id,s,phase})=>({id,s,phase}))
}

window.departureReview=async (scenario,stage)=>{
  if(scenario){
    Object.assign(config,{lesson:'manual',route:false})
    await window.setup(scenario,true,false,'day')
    setView('external')
    if(!app.classList.contains('clean'))onAction('KeyH')
  }
  const ready=t=>t&&t.phase===stage&&(stage!=='entry'||Math.abs(t.turn)>1.52)&&(stage!=='climb'||t.h>18)
  for(let i=0;i<180*120&&!ready(a.taxiTraffic?.[0])&&!a.ended;i++)step(a,{},world.surface)
  const t=a.taxiTraffic[0]
  if(!ready(t))throw Error(JSON.stringify([stage,t.phase,a.time,a.x,a.ended,a.system.parking]))
  const x=t.x+23*Math.sin(t.turn),s=t.s+23*Math.cos(t.turn)
  const dx=stage==='entry'?24:55,ds=stage==='entry'?-63:32,dy=stage==='entry'?38:11
  const range=Math.hypot(dx,ds,dy)
  const observer={x:x+dx,s:s+ds,y:t.h+5+dy,range,dip:Math.asin(dy/range),yaw:Math.atan2(-dx,-ds),mix:0}
  render.frame(a,'external',false,false,false,null,observer)
  return [t.phase,a.time,t.x,t.s,t.h,t.speed]
}

window.rolloutReview=async(model,stage)=>{
  if(stage==='arm'){
    window.fleetReview(model)
    Object.assign(config,{lesson:'auto',crosswind:10})
    await window.setup('final',true,false,model==='a380'?'night':'day')
  }
  if(stage==='manual')step(a,{rudder:.1},world.surface)
  else for(let i=0;i<12000&&!a.ended;i++){
    if(stage==='arm'?a.ap.flare:a.touch&&a.time-a.touch.time>3)break
    step(a,{},world.surface)
  }
  return {model:a.model,flare:a.ap.flare,roll:!!a.ground.rollout,x:a.x}
}

// Short material review. Advance the ordinary ramp simulation, including
// chocks, baggage, door and passenger interlocks, before rendering close up.
window.busFinish=async (night,stairs=false)=>{
  await window.boardingScene(night?'b748':'a380',night?'circuit':'circuitJP',night?'night':'day',night)
  const advance=seconds=>{
    for(let i=0;i<seconds*120;i++)walkStep(walk,a,{},1/120,world.barriers)
  }
  advance(1)
  requestArrival(world.barriers,a)
  advance(night?491:363)
  const t=taxiingArrival(a)
  t.watch=walk.spotter=true
  commandService(t)
  advance(68)
  transferCommand(t)
  advance(31)
  transferCommand(t)
  advance(stairs?8:48)
  hud()
  if(stairs){
    for(let i=0;i<3;i++)document.getElementById('busView').click()
    await window.walkFrame()
    return t.transfer.camera
  }
  document.getElementById('busView').click()
  await window.walkFrame()
  return [t.transfer.camera,t.transfer.boarded]
}

// Material inspection at a pedestrian's height, centred on the front axle.
window.busAxle=async()=>{
  const t=taxiingArrival(a),b=t.transferBodies[1].body
  const side=Math.sign(b.x),dx=side*1.3,ds=4.2,dy=.65
  const range=Math.hypot(dx,ds,dy)
  render.frame(a,'external',false,false,false,null,{
    x:b.x+side*2.59+dx,s:-b.z+ds,y:1.42,range,dip:Math.asin(dy/range),yaw:Math.atan2(-dx,-ds),mix:0})
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
}

window.refreshTurnMirror=()=>{
  const angle=walk.turn.angle
  try{
    walk.turn.angle=5
    window.countDraws(true)
  }finally{walk.turn.angle=angle}
  return window.countDraws(true)
}

// A fixed pose isolates changes in the atmosphere. These stepped camera
// heights are visual fixtures only, never used to measure flight dynamics.
window.layerSample=({h,time=0})=>{
  a.h=h
  a.time=time
  render.frame(a,view,false,false,false)
  return {h,time,model:a.model,view,weather:a.conditions.weather}
}
window.layerSetup=async({phone,quality})=>{
  window.fleetReview(phone?'a380':'b748',phone?'chinasouthernairlines':'cola')
  Object.assign(config,{quality,wind:12,crosswind:6,lesson:'manual'})
  await window.setup('bay',false,phone,'night')
  if(!a.wet)throw Error('Missing shower')
}

// Actual fixed-step climb from the Hong Kong low-flight scenario. Use
// control inputs only. Do not assign altitude, velocity or film coverage.
window.weatherClimb=height=>{
  const limit=a.time+180
  while(a.h<height&&!a.ended&&a.time<limit){
    const target=(9.4+Math.max(-4,Math.min(3,(a.air.ias-245)*.085)))*Math.PI/180
    step(a,{throttle:1,pull:Math.max(-1,Math.min(1,(target-a.pitchTarget)*9))},world.surface)
  }
  if(a.ended||a.h<height)throw Error('Weather climb stopped at '+a.h+' m '+(a.ended||'timeout'))
  render.frame(a,view,false,false,false)
  return {h:a.h,t:a.time,film:a.system.instruments.rainFilm,ias:a.air.ias,wind:a.wind,model:a.model}
}

window.motionDraws=frames=>{
  for(let i=0;i<frames;i++){
    walkStep(walk,a,input.walk(),1/120,world.barriers)
    cabinStep(a,1/120)
  }
  const time=walk.turn.seconds
  const gl=$('scene').getContext('webgl2')
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
  const start=performance.now()
  const calls=window.countDraws(true)
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array(4))
  return {time,calls,ms:Math.round(performance.now()-start),error:gl.getError()}
}

// Hold the sunset elevation above the observer. The two neighbouring
// panorama repeats should retain clouds but contain no second solar disk.
window.solarBearing=offset=>{
  const yaw=Math.atan2(-29,124)+offset*Math.PI/180
  const distance=126
  const observer={x:a.x-distance*Math.sin(yaw),s:a.s-distance*Math.cos(yaw),y:a.h+12,
    range:distance,dip:-.045,yaw,mix:0}
  render.frame(a,'external',false,false,false,null,observer)
}

window.sceneryStep=frames=>{
  const gl=$('scene').getContext('webgl2')
  const pixel=new Uint8Array(4)
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  const start=performance.now()
  for(let i=0;i<frames;i++)step(a,{},world.surface)
  const calls=window.countDraws()
  gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
  return {time:a.time,calls,ms:Math.round(performance.now()-start),error:gl.getError()}
}

// The fixed camera circles the model's real glass. Use the same suspension
// and body pitch as airframe.update so the framing survives a model swap.
import {suspension as gearPose} from './sim/runway.js'
window.paneView=(side=1,dip=.35,range=3.8)=>{
  const wide=a.model==='a380'
  const z=wide?-33.45:-33.28,y=wide?1.74:3.4
  const p=worldPoint(a,side*.81,z*Math.cos(a.pitch)+y*Math.sin(a.pitch))
  const yaw=a.yaw+Math.PI+side*.57,d=range*Math.cos(dip)
  const observer={x:p.x-d*Math.sin(yaw),s:-p.z-d*Math.cos(yaw),
    y:gearPose(a).height+y*Math.cos(a.pitch)-z*Math.sin(a.pitch)+range*Math.sin(dip),range,dip,yaw,mix:0}
  render.frame(a,'external',false,false,false,null,observer)
  return {model:a.model,weather:a.conditions.weather,range,dip,side,time:a.time}
}

// Meter natural light with the same electrical load at every exposure.
// The heading and height changes are visual probes, not flight samples.
window.cabinLightPose=({height,yaw=0,dim=false,meter=false,framing})=>{
  if(framing){
    if(seat!=='pilot')throw Error('Pilot view required')
    deck.select('pilot')
    deck.pan(framing.x??0,framing.y??0)
    deck.zoom(framing.zoom??1)
  }
  if(dim){
    for(let i=0;i<3;i++)command(a,'lighting',4*i+1)
    command(a,'upperLight',1)
    for(let i=0;i<181;i++)cabinStep(a,1/120)
  }
  a.h=height
  a.yaw=yaw
  window.simulate(0)
  const {levels,upperLight}=a.system.cabin
  const {dome,flood}=a.system.instruments
  const pose={height,yaw,seat,model:a.model,light:[...levels,upperLight,dome,flood],t:a.time}
  if(meter){
    let root=world.ground
    while(root.parent)root=root.parent
    root.traverse(o=>{
      if(o.userData.cabinRay){
        const {cabinRay,cabinDay,cabinSky}=o.userData
        pose.ray=cabinRay.value.toArray()
        pose.reference=cabinDay
        pose.sky=[cabinDay+cabinSky.value.x,cabinDay+cabinSky.value.y]
      }
    })
    // Sidewall and headrest bands exclude the hand controls and sky.
    // Sample before the browser presents this back buffer.
    const gl=$('scene').getContext('webgl2'),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
    function band(x){
      const cols=Math.floor(.19*w),rows=Math.floor(.072*h)
      const pixels=new Uint8Array(cols*rows*4)
      gl.readPixels(Math.floor(x*w),Math.floor(.532*h),cols,rows,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      let sum=0
      for(let k=0;k<pixels.length;k+=4)sum+=pixels[k]+pixels[k+1]+pixels[k+2]
      return +(sum/(3*cols*rows)).toFixed(2)
    }
    pose.wall=[band(.14),band(.78)]
    pose.error=gl.getError()
  }
  return pose
}

// A full turn just above the airport and a second set of constant-bearing
// altitude samples separate world-space seams from livery changes.
window.domeView=({offset,height=0})=>{
  a.h=height
  const yaw=Math.atan2(-29,124)+offset*Math.PI/180
  const distance=124,dip=-.103
  const observer={x:a.x-distance*Math.sin(yaw),s:a.s-distance*Math.cos(yaw),
    y:height+13,range:distance,dip,yaw,mix:0}
  render.frame(a,'external',false,false,false,null,observer)
  return {yaw,offset,height,model:a.model,t:a.time}
}

// Explicit camera coordinates keep runway and apron light references fixed
// when the gear squats or the camera switches to a different aircraft.
window.landingEnd=()=>a.region.reverseThreshold??a.region.length
window.fieldView=pose=>{
  render.frame(a,'external',false,false,false,null,pose)
  return {h:a.h,model:a.model,time:a.time,region:a.region.id}
}
// Compare two renders on the same simulation tick. Mask only the glint
// geometry. Include both the approach lights and lamps on the seawall.
window.baySample=pose=>{
  const receiver=world.ground.parent.getObjectByName('34L bay reflections')
  const gl=$('scene').getContext('webgl2'),mask=receiver.layers.mask
  const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight
  function capture(layers){
    const block=new Uint8Array(w*h*4)
    receiver.layers.mask=layers
    window.fieldView(pose)
    gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,block)
    return block
  }
  try{
    const dark=capture(0),lit=capture(mask)
    let pixels=0,energy=0,peak=0
    for(let i=0;i<lit.length;i+=4){
      const gain=(lit[i]-dark[i])+(lit[i+1]-dark[i+1])+(lit[i+2]-dark[i+2])
      if(gain>2)pixels++
      energy+=Math.max(0,gain)
      peak=Math.max(peak,gain)
    }
    return {sources:receiver.geometry.index.count/6,flow:receiver.material.uniforms.seaFlow.value.toArray(),
      pixels,energy,peak,error:gl.getError()}
  }finally{receiver.layers.mask=mask}
}

// Move the actual detents and power switches. The drive must advance even
// when neither the exterior nor the cockpit is drawn between observations.
window.wipeReview=({frames=0,speed,cut=false,restore=false,params,dimmers})=>{
  if(cut){command(a,'gen');command(a,'battery')}
  if(restore)command(a,'battery')
  const {system:s}=a,panel=s.instruments
  if(speed)for(const [i,key] of ['wiperL','wiperR'].entries()){
    // Work in physical detents even on older builds which had four
    // positions on both aircraft. Reject unavailable settings explicitly.
    const delta=Math.sign(speed[i]-panel[key])
    for(let n=0;n<3&&speed[i]!==panel[key];n++)reviewMovePanel(a,key,delta)
    if(speed[i]!==panel[key])throw Error('Cannot select '+key+' mode '+speed[i])
  }
  for(let i=0;i<frames&&!a.ended;i++)step(a,{brake:true},world.surface)
  const keys=['dimPfd','dimNd','dimSys','backlight','overhead']
  if(dimmers)for(const [i,k] of keys.entries())reviewMovePanel(a,k,Math.round((dimmers[i]-panel[k])*20))
  if(params){
    if(view!=='external')setView('external')
    if(page==='flight')hud()
    window.paneView(...params)
  }
  const motors=s.wiperDrive?.motors
  return {model:a.model,time:a.time,bus:s.bus,film:panel.rainFilm,ended:a.ended,
    ...(params?{dimmers:keys.map(k=>panel[k]),view,cue:$('cueLine').textContent,visible:!$('cueLine').hidden}:{}),
    detents:[panel.wiperL,panel.wiperR],angles:motors?.map(m=>m.angle),
    lastSweep:motors?.map(m=>m.lastSweep)}
}

import {Euler as InspectionRotation,Vector3 as InspectionVector} from 'three'
import {fanN1 as inspectionN1} from './sim/fan.js'

// The camera rides on the same attitude and strut compression as the
// player aircraft. No separate preview aircraft or replacement materials.
function inspectPart({eye,target}){
  const pose=new InspectionRotation(a.pitch,-a.yaw,-a.bank,'YXZ')
  const local=p=>new InspectionVector(...p).applyEuler(pose)
  const origin=local(eye),d=local(target).sub(origin)
  window.fieldView({x:a.x+origin.x,s:a.s-origin.z,y:gearPose(a).height+origin.y,
    dip:-Math.atan2(d.y,Math.hypot(d.x,d.z)),yaw:Math.atan2(d.x,-d.z),range:d.length(),mix:0})
}
window.flapView=opts=>{
  a.flaps=opts.angle
  a.system.spoiler=opts.spoilers??0
  inspectPart(opts)
  return {model:a.model,angle:a.flaps,spoilers:a.system.spoiler,time:a.time}
}
window.fanView=opts=>{
  const frames=Math.max(opts.cut?1:0,Math.round((opts.seconds||0)*120))
  for(let k=0;k<frames&&!a.ended;k++){
    const axes={brake:a.grounded}
    if(opts.cut&&!k)axes.cut=0
    step(a,axes,world.surface)
  }
  if(a.ended)throw Error(a.ended)
  inspectPart(opts)
  const s=a.system
  return {model:a.model,time:a.time,n1:inspectionN1(a,0),phase:s.fanAngle[0],idle:s.fanIdle[0],windmill:s.windmill[0]}
}

// Observe the same sequence in the flight deck, chase and wing cameras.
// Switches are ordinary panel commands. The simulator drives all strobes.
window.lightSequence=({ticks=0,power,landing,beacon})=>{
  const s=a.system
  if(beacon!==undefined&&!!s.beacon!==beacon)command(a,'beacon')
  if(landing!==undefined&&!!s.landing!==landing)command(a,'landing')
  if(power!==undefined&&!!s.bus!==power){
    for(const intent of power?['battery','gen']:['gen','battery'])command(a,intent)
  }
  for(let i=0;i<ticks;i++)step(a,{},world.surface)
  window.simulate(0)
  return {t:a.time,h:a.h,model:a.model,bus:s.bus,landing:s.landing,nav:s.nav,beacon:s.beacon,
    phase:a.time%1.22,water:s.instruments.rainFilm,ended:a.ended}
}

// Same pilot eye height for both sides of a slow nose orbit. Compare
// exterior light output with the dome itself dark and with the bus cut.
window.paneOrbit=({angle=0,top=0,power=true})=>{
  const s=a.system,d=s.instruments
  reviewMovePanel(a,'dome',Math.round((top-d.dome)*20))
  if(!!s.bus!==power)for(const intent of power?['battery','gen']:['gen','battery'])command(a,intent)
  const wide=a.model==='a380'
  const y=wide?1.74:3.43,z=wide?-33.62:-33.77
  const subject=.25*Math.sin(angle)
  const eye=[subject+4.45*Math.sin(angle),y+.137,z-4.45*Math.cos(angle)]
  inspectPart({eye,target:[subject,y,z]})
  const gl=$('scene').getContext('webgl2')
  const w=Math.floor(gl.drawingBufferWidth/3),h=Math.floor(gl.drawingBufferHeight/5)
  const data=new Uint8Array(w*h*4)
  gl.readPixels(w,h*2,w,h,gl.RGBA,gl.UNSIGNED_BYTE,data)
  let sum=0
  for(let k=0;k<data.length;k+=4)sum+=data[k]+data[k+1]+data[k+2]
  return {model:a.model,bus:s.bus,dome:d.dome,weather:a.conditions.weather,angle,
    x:eye[0],z:eye[2],time:a.time,avg:sum/(w*h*3),error:gl.getError()}
}

// Separate the PCF depth draws from the wet mirror and main pass. Keep
// the real renderer and ray path and count after warming the requested view.
window.captureDevice=()=>{
  const draw=deck.draw
  let device
  deck.draw=function(renderer,...args){
    device=renderer
    return draw.call(this,renderer,...args)
  }
  try{render.frame(a,'cockpit',false,false,false)}
  finally{deck.draw=draw}
  window.surfaceTiming=seconds=>{
    if(seconds===null){delete window.surfaceTiming;return}
    window.simulate(seconds,false)
    const gl=device.getContext(),pixel=new Uint8Array(4)
    const drain=()=>gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel)
    drain()
    const log={},methods=['drawArrays','drawElements','drawElementsInstanced','drawArraysInstanced']
    let copies=0
    const reset=device.info.autoReset
    device.info.autoReset=false
    device.info.reset()
    const copy=gl.copyTexSubImage2D
    gl.copyTexSubImage2D=function(...args){copies++;return copy.apply(this,args)}
    const original=methods.map(name=>gl[name])
    for(const [i,name] of methods.entries())gl[name]=function(...params){
      const target=device.getRenderTarget()
      const key=target?target.width+'x'+target.height:'main'
      log[key]=(log[key]||0)+1
      return original[i].apply(this,params)
    }
    try{
      const start=performance.now()
      window.simulate(0)
      drain()
      const ms=Math.round(10*(performance.now()-start))/10
      return {t:a.time,ms,log,copies,triangles:device.info.render.triangles,submissions:device.info.render.calls,
        calls:Object.values(log).reduce((sum,v)=>sum+v,0),error:gl.getError(),
        buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],lost:gl.isContextLost(),
        ...device.info.memory,programs:device.info.programs.length}
    }finally{
      gl.copyTexSubImage2D=copy
      device.info.autoReset=reset
      methods.forEach((key,i)=>gl[key]=original[i])
    }
  }
}

// Paired fixed-step captures. Keep the HUD and stock cameras, advance the
// real landing controller and tyres, and never move the aircraft by hand.
window.runwayQueue=()=>{
  if(view!=='side')setView('side')
  for(let i=0;i<120*60&&!a.ended;i++){
    step(a,{brake:true},world.surface)
    const ac=a.taxiTraffic?.find(t=>t.id==='OC21')
    // VHHH 07R, line of sight of the right-hand runway camera. Wait
    // for the *first aircraft's fuselage*, not an arbitrary time cue.
    if(ac&&ac.s+23<a.s+149){
      window.simulate(0)
      return {t:a.time,x:a.x,s:a.s,traffic:[ac.id,ac.x,ac.s],airport:a.region.id,model:a.model,view}
    }
  }
  throw Error(a.ended||'Taxi traffic did not reach the near end of B')
}
window.arrivalFrame=(mode,goal)=>{
  function reached(){
    if(goal==='belly')return a.ground.afterLanding&&a.x>=3&&a.time%1.24>1.01
    if(goal==='beam')return a.ground.afterLanding&&a.yaw>=.55
    if(goal==='exit')return a.ground.afterLanding&&a.yaw>1.1
    if(goal==='link')return a.ground.afterLanding&&a.yaw>1.69
    if(goal==='parallel')return a.ground.afterLanding&&a.yaw>3
    if(goal==='short')return a.h<95
    return a.touch&&Math.round((a.time-a.touch.time)*120)>=goal
  }
  for(let i=0;i<120*200&&!a.ended&&!reached();i++)step(a,{},world.surface)
  if(a.ended||!reached())throw Error(a.ended||'Arrival phase timed out: '+goal)
  if(mode!==view)setView(mode)
  window.simulate(0)
  const g=a.ground
  return {model:a.model,livery:a.livery.id,t:a.time,h:a.h,s:a.s,x:a.x,yaw:a.yaw,bank:a.bank,pitch:a.pitch,
    speed:Math.hypot(a.vx,a.vs),touch:a.touch??a.landing,grounded:a.grounded,rebounds:g.rebounds,
    loads:g.loads,lastSpray:g.trail?.last,exit:g.exit,armed:g.exitArmed,guide:!!g.guide,
    gear:a.gear,lights:!!(a.system.bus&&a.system.landing),wet:a.wet,view}
}
