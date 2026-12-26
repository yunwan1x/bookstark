// Only tests/review.mjs includes this file. It is excluded from the product.
window.stopClock=()=>cancelAnimationFrame(frameID)
window.showPlan=async ()=>{
  navigate('plan')
  await showMap(scenarios[config.id])
}
window.setup=async (id,day=false,mobile=false)=>{
  if(page!=='home')navigate('home')
  Object.assign(config,{id:id==='hangar'?'takeoff':id,assist:day,mobile,audio:false,weather:day?'day':({cruise:'sunset',final:'night'})[id]||'day'})
  await begin(id==='hangar')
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
  if(action==='main')until(()=>a.touch&&a.time-a.touch.time>.18,()=>({power:a.h<15.5?-1:0,pull:+(a.h<15.5&&!a.touch&&a.pitchTarget<.0785)}))
  if(action==='reverse'){
    command(a,'reverse')
    until(()=>a.system.reversePower===1&&a.time-a.touch.time>2.3,{brake:true})
  }
  if(action==='land')until(()=>a.touch && a.time-a.touch.time>.48,()=>({brake:!!a.touch}))
  setView(camera)
  cancelAnimationFrame(frameID)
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
  return {time:a.time,ap:a.ap,mode:seat,system:a.system,fmc:a.fmc,gear:a.gear,flaps:a.flapTarget,
    throttle:a.throttle,pitch:a.pitchTarget,rate:a.vh,h:a.h,x:a.x,s:a.s,touch:a.touch,ended:a.ended}
}

window.prepareExplore=async()=>{
  Object.assign(config,{audio:false,weather:'day',mobile:false})
  await begin(false,false,true)
  cancelAnimationFrame(frameID)
  if(!walk)throw Error('Could not start airport walk')
}
window.walkFrame=async (place='',seconds=0,options={})=>{
  cancelAnimationFrame(frameID)
  if(place)placeAt(a,walk,place)
  if(walk)Object.assign(walk,options)
  for(let i=0;i<Math.round(seconds*120);i++){
    if(walk)walkStep(walk,a,input.walk(),1/120,world.barriers)
    else step(a,input.read(),world.surface)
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
