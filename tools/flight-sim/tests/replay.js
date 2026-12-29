// Only tests/review.mjs includes this file. It is excluded from the product.
window.fleetReview=(model,id)=>{
  fleet.model=model
  if(id)fleet[model]=id
  if(page==='hangar'&&a.model===model)render.repaint(a.livery=paintFor(fleet))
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
window.review=async (camera,action)=>{
  if(!camera)return
  const station=camera.startsWith('seat-')?camera.slice(5):null
  if(station)camera='cockpit'
  const until=(predicate,axes={})=>{
    for(let i=0;i<120*120&&!predicate();i++) {
      if(a.ended)throw Error(a.ended)
      step(a,typeof axes==='function'?axes():axes,world.surface)
    }
    if(!predicate())throw Error('Condition timed out')
  }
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
  if(station){chooseSeat(station);config.assist=true}
  const wantClean=!analysis&&(!station||action==='clean')
  if(page==='flight' && app.classList.contains('clean')!==wantClean)onAction('KeyH')
  if(page==='flight')hud()
  if(view==='cockpit')display(a)
  render.frame(a,view,analysis,page==='hangar',false)
  await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
  return {view,time:+a.time.toFixed(2),ias:Math.round(a.air.ias),feet:Math.round(a.h*feet),bank:Math.round(a.bank*180/Math.PI),station:Math.round(a.s)}
}

// Keep the world, camera and instruments fixed. Advance only the clock
// observed by the flight deck so windscreen motion can be checked in isolation.
window.glassFrame=offset=>{
  const draw=deck.draw
  deck.draw=(renderer,state)=>draw(renderer,{...state,time:state.time+offset})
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

window.boardingScene=async(model,airport,weather,mobile=false)=>{
  window.showHome()
  window.fleetReview(model,model==='a380'?'chinasouthernairlines':'cola')
  Object.assign(config,{id:airport,stand:0,weather,mobile,audio:false})
  await begin({boarding:true})
  cancelAnimationFrame(frameID)
  if(!walk?.jetway)throw Error('Unable to start a connected gate')
  await new Promise(r=>setTimeout(r,300))
}
window.boardingFrame=async([place,x,z,tx,tz,angle=0,boardTime=0,clean=true,first=true,follow=false])=>{
  app.classList.toggle('clean',clean)
  const yaw=Math.atan2(tx-x,z-tz)
  const height=place==='gate'?5.6:place==='bridge'?4.96+.64*Math.min(1,Math.max(0,(-30.2-z)/23.8)):
    place==='entrance'?5.6*Math.min(1,Math.max(0,(-42.9-z)/9.6)):place==='apron'?0:4.96
  const {walk:w}=await window.walkFrame(place,0,{jetway:true,first,x,z,yaw,facing:yaw,height,pitch:angle,boardTime,follow})
  return {zone:w.zone,x:w.x,z:w.z,boardTime:w.boardTime,boarded:boardingCount(w.boardTime),camera:follow?trackingView(boardTime,w.distance):undefined}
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

window.countDraws=()=>{
  const gl=document.querySelector('#scene').getContext('webgl2')
  const names=['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']
  let n=0
  const methods=names.map(k=>gl[k])
  names.forEach((k,i)=>{gl[k]=function(...args){n++;return methods[i].apply(this,args)}})
  try{window.simulate(0)}finally{names.forEach((k,i)=>{gl[k]=methods[i]})}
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
