// Appended to src/main.js by route-render.mjs in the local visual check.
// Advance the original integrator one tick at a time. Draw only checkpoints.
window.flyCheck=async(model,weather,onlineTerrain,mobile=false)=>{
  Object.assign(config,{id:'circuit',route:true,routeStart:'auto',weather,quality:1,
    stand:model==='b748'?0:5,view:'external',audio:false,mobile,onlineTerrain})
  fleet.model=model
  await begin()
  cancelAnimationFrame(frameID)
  if(!a?.journey?.auto)throw Error('Unable to start route')
  app.classList.add('clean')
}
window.flyUntil=async checkpoint=>{
  const {phase,remaining,time,goAround,chart,mode='external',tilt=0,yaw=0,ui=false}=checkpoint
  if(goAround){
    if(!a.ap.gs||!a.route.joined)throw Error('glideslope not captured for go-around')
    onAction('KeyU')
    if(!a.missed||a.journey.auto)throw Error('manual go-around did not disengage')
    if(command(a,'direct'))throw Error('DIR unavailable')
    const end=a.time+920
    while(!a.route.joined&&!a.ended&&a.time<end)step(a,{},world.surface)
    if(!a.clearedField||!a.route.joined||a.route.toFix>5000)throw Error('failed to recapture 34L '+[a.time,a.route.toFix,a.ended])
    hud()
    if($('tripPilot').hidden)throw Error('missing resume control')
    $('tripPilot').click()
    if(!a.journey.auto)throw Error('resume failed '+$('notice').textContent)
  }
  const goal=()=>goAround?true:phase?a.journey.phase===phase:remaining?a.route.remaining<remaining:a.time>=time
  let last=a.region
  while(!goal()&&a.time<16000&&a.journey.auto&&!a.ended){
    step(a,{},world.surface)
    if(a.region!==last){
      render.frame(a,view,false,false,false,null)
      last=a.region
    }
  }
  if(!goal())throw Error([a.time,a.journey.phase,a.journey.note,a.ended,a.ground.strike?.object,a.h,a.x,a.s].join(' / '))
  app.classList.toggle('clean',!ui)
  if(mode==='gate'){
    await enterWalk('gate')
    cancelAnimationFrame(frameID)
  }else{
    setView(mode)
    render.resetOrbit(false,mode)
    if(tilt||yaw)render.drag(yaw,tilt)
    if(mode==='cockpit')display(a)
  }
  if(chart)$('routeToggle').click()
  else trackPanel.close()
  hud()
  render.frame(a,view,false,false,false,walk)
  if(chart)await new Promise(r=>setTimeout(r,450))
  if(world.tiles.status().online){
    const end=performance.now()+32000
    while(world.tiles.status().pending&&performance.now()<end)await new Promise(r=>setTimeout(r,200))
    await new Promise(r=>setTimeout(r,600))
    render.frame(a,view,false,false,false,walk)
  }
  return {t:a.time,auto:a.journey.auto,toFix:a.route.toFix,phase:a.journey.phase,x:a.x,s:a.s,lat:a.route.lat,lon:a.route.lon,distance:a.distance,
    h:a.h,rem:a.route.remaining,airport:a.region.airport,atStand:atStand(a),strike:a.ground.strike,landing:a.landing,
    fuel:a.system.tank.reduce((x,y)=>x+y),terrain:world.surface(a.x,a.s),tiles:world.tiles.status()}
}
