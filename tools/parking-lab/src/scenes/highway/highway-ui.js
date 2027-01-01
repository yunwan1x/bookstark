import {highwayDamage} from '../../physics/body-damage.js'
import {stopPanel,bindStops} from './stop-ui.js'
import {bindWiperPanel} from '../../controls/wiper-panel.js'
import {setWiperMode,stepWiper} from '../../controls/wipers.js'
import {LEFT,RIGHT,BOTH,HALF_FLASH_MS,operateSignal,selectedSignals,litSignals} from '../../vehicles/turn-indicators.js'
import {selectHeadlamp,selectRearFog} from '../../controls/headlamp-panel.js'
import {supportsSealHeadlamps,supportsSealCabinLights} from '../../vehicles/sealdmi-control-lamps.js'
import {guidance,designs,firstExit} from './highway-junction.js'
import {createCity} from '../city/city-sim.js'
import {bindCity,cityModes} from '../city/city-ui.js'
import {createHighway} from './highway-sim.js'
import {shownLeader} from './highway-monitor.js'
import {cabinPose} from './highway-chassis.js'
import {highwaySound} from './highway-sound.js'
import {svg} from '../../ui/icons.js'

const paths={
  wiper:'M3 7q9-5 18 0l-2 8q-7-3-14 0zM5 16l9-6m-3 8 7-5',
  road:'M3 21 8 3M21 21 16 3M12 5v2m0 4v3m0 4v3',
  hud:'M2 18 5 6Q12 4 19 6L22 18Q12 16 2 18ZM9 13A3 3 0 0 1 15 13M12 13l1.5-2',
  pause:'M8 5v14M16 5v14',play:'M6 4v16l13-8Z',
  minus:'M5 12h14',plus:'M5 12h14M12 5v14',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8q4 4 0 8M19 5q7 7 0 14',
  muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  hide:'M3 9V4h5M16 4h5v5M3 15v5h5M21 15v5h-5',
  show:'M3 8h5V3M16 3v5h5M3 16h5v5M16 21v-5h5'
}
const icon=name=>paths[name]?'<svg aria-hidden="true" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[name]+'"/></svg>':svg(name)
const button=(id,label,name,text='')=>'<button type="button" id="hw'+id+'" aria-label="'+label+'" title="'+label+'">'+icon(name)+text+'</button>'
export const cityTitle='<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M12 22V2M3 4h15l4 4-4 4H3ZM12 15H5l-3 3 3 3h7"/></svg><span>综合训练</span>'
export const highwayTitle=icon('road')+'<span>高速驾驶</span>'

// A deliberate glance centres the mirror and narrows the automatic field of
// view. Dragging away restores peripheral vision without altering any saved
// FOV, optical surface, head position, or the resolution of a mirror feed.
export function highwayFov(cfg,aspect,focus=0){
  if(!cfg.autoFov)return cfg.fov
  const field=Math.min(106,Math.max(65,89+22*(aspect-1)))
  return 2*Math.atan(Math.tan(field*Math.PI/360)/(1+focus))*180/Math.PI
}

export function highwayTrip({roadAudio,city=false,entry='',onWalk,onDriver,app,car,renderer,cfg,refresh,focus,exit,notify,save,impactHUD,hasWipers=false,hasSignals=hasWipers,cancelDrive,cancelHorn,enableCockpitSound,screenMedia}){
  let sim=city?createCity(car):createHighway(car,{interchanges:true})
  const sound=highwaySound(roadAudio,car)
  const mirrors=cfg.mirror.map(([yaw,pitch],i)=>i!==1&&!yaw&&!pitch?[(i-1)*3.35,2.85]:[yaw,pitch])
  const layout={highway:true,city,outdoor:true,outdoorKind:city?'city':'expressway',parked:[],bays:[],start:{...sim.ego}}
  // The calling scene supplies hasWipers only for the unmodified stock DM-i.
  hasSignals=hasSignals||hasWipers
  const headlamps=hasWipers&&supportsSealHeadlamps(car,layout)
  const readingLights=hasWipers&&supportsSealCabinLights(car,layout)
  const state={gear:'D',highway:sim,hold:false,roll:sim.ego.rolling}
  const root=document.createElement('section')
  root.id='highwayControls'
  root.setAttribute('aria-label',city?'综合训练 · 下班接人':'高速驾驶')
  if(city)root.classList.add('cityTrip')
  root.innerHTML=`
    <div class="hwBar hwTop">
      <div class="hwPod hwRoute">
        ${button('Exit','返回停车练习 (Esc)','left')}
        <button id="hwMode" aria-controls="hwPilot" title="驾驶模式 (M)"><strong></strong>${icon('down')}</button>
        <span class="hwActual"></span>
        ${city?'<button id="cityGuide" aria-label="路线、图鉴与复盘 (B)"></button>':button('Stops','沿途设施练习 (B)','road','<span>沿途</span>')}
        ${button('Pause','暂停 (空格)','pause')}
      </div>
      <div class="hwPod hwTools">
        ${city?button('Walk','停稳后下车观察 (Y)','walk','<span>下车</span>'):''}
        ${button('View',city?'切换驾驶位、跟车与俯瞰视角 (V)':'切换驾驶位与跟车视角 (V)','eye','<span>车外</span>')}
        ${button('More','更多驾驶工具','more')}
        ${button('Hide','精简界面 (G / H)','hide')}
      </div>
    </div>
    ${city?'':stopPanel}
    <section id="hwPilot" class="hwPanel" hidden aria-label="驾驶模式">
      <div class="hwInfo"><strong></strong><small></small><span class="hwKm"></span></div>
      <div class="hwModes" role="group" aria-label="驾驶模式 (M)">
        <button id="hwAuto">自动<small>自动跟车、转向与变道</small></button>
        <button id="hwAssist">辅助<small>自己转向，自动跟车调速</small></button>
        <button id="hwManual">手动<small>自己控制方向、油门与刹车</small></button>
      </div>
      <div class="hwLayouts" role="group" aria-label="选择首个互通">
        <span>首个互通</span>
        ${designs.map(d=>'<button id="hwSite-'+d.id+'">'+d.name+'</button>').join('')}
      </div>
      <div class="hwChoices" role="group" aria-label="下个互通选路">
        <button id="hwThrough"></button><button id="hwTurn"></button>
      </div>
      <div class="hwCruise">
        ${button('Slow','巡航设定减 5 km/h (↓)','minus')}
        <span class="hwLimit" aria-label="巡航设定">巡航 <b></b> km/h</span>
        ${button('Fast','巡航设定加 5 km/h (↑)','plus')}
      </div>
    </section>
    <section id="hwTray" class="hwPanel" hidden aria-label="更多驾驶工具">
      <div class="hwGaze" aria-label="转头看镜">
        <button title="左后视镜 (J)" data-gaze="0">左镜</button>
        <button title="车内后视镜 (K)" data-gaze="1">内镜</button>
        <button title="右后视镜 (L)" data-gaze="2">右镜</button>
        <button title="视线回正 (0)" data-gaze="-1" hidden>回正</button>
      </div>
      <div class="hwSwitches">
        ${hasWipers?button('Wipers','车灯与设备（转向、双闪、雨刷）','wiper','灯光雨刷'):hasSignals?button('Wipers','转向灯与双闪','swap','转向灯'):''}
        ${button('Driver','驾驶员与座舱 (5)','seat','驾驶员')}
        ${button('Hud','抬头显示 (U)','hud','抬头显示')}
        ${button('Sound','开启行车声音','muted',city?'行车声':'声音')}
      </div>
    </section>
    <div class="hwBar hwDrive">
      <div class="hwPod hwSteer">
        <button id="hwLeft" aria-label="左转 (A)" title="左转 (A)">◀</button>
        <button id="hwRight" aria-label="右转 (D)" title="右转 (D)">▶</button>
      </div>
      <div class="hwPod hwPedals">
        <button id="hwBrake" title="刹车 (S)">刹车</button>
        <button id="hwGas" title="油门 (W)">油门</button>
      </div>
    </div>
    ${hasSignals?`<section id="hwWiperPanel" hidden aria-label="车灯与设备">
      <strong>转向灯</strong><div class="wiperModes" role="group" aria-label="转向和双闪">
        <button data-road-signal="1">← 左转 (Q)</button><button data-road-signal="3">△ 双闪 (X)</button><button data-road-signal="2">右转 (E) →</button>
      </div>
      ${headlamps?'<strong>前照灯</strong><div class="wiperModes" role="group" aria-label="前照灯"><button data-road-beam="off">关闭</button><button data-road-beam="low">近光</button><button data-road-beam="high">远光</button></div>':''}
      ${readingLights?'<strong>阅读灯</strong><div class="wiperModes" role="group" aria-label="前排阅读灯"><button data-reading="1">左</button><button data-reading="2">右</button></div>':''}
      ${hasWipers?'<div data-wipers></div>':''}</section>`:''}
    <div id="hwStopped" hidden>已暂停</div>
    <div id="hwGraphics" role="status" hidden></div>
    <div id="hwTip" hidden></div>
  `
  const $=q=>root.querySelector(q)
  const text=(node,str)=>{if(node.textContent!==str)node.textContent=str}
  let screenWidth,screenHeight,screenDpr
  const pausedTag=$('#hwStopped'),status=$('.hwInfo strong'),detail=$('.hwInfo small'),target=$('.hwLimit b'),odometer=$('.hwKm')
  const actual=$('.hwActual'),tip=$('#hwTip')
  const graphics=$('#hwGraphics')
  let failures=0,retryAt=0,contextLost=false
  function reportGraphics(message){
    if(graphics.hidden===!message&&(!message||graphics.textContent===message))return
    graphics.hidden=!message
    text(graphics,message)
  }
  function quietRoad(){
    sound.stopWarnings()
    cityUI?.silence()
    updateSound()
  }
  function ready(now){
    // Poll even during backoff. A restored context gets a fresh stage on
    // its first draw, so any queued rebuild of the old one is obsolete.
    const waiting=renderer.queue?.poll(now)
    if(waiting==='lost'){
      if(!contextLost){
        contextLost=true
        failures=retryAt=0
        quietRoad()
      }
      reportGraphics('图形设备正在恢复，车辆暂时停留在原位')
    }else if(failures||contextLost){
      return !waiting&&!document.hidden&&now>=retryAt
    }else if(waiting==='waiting'||waiting==='timeout'){
      // Keep the capped driving clock for slow but valid frames. In
      // particular don't force another full-resolution paint in pause.
      reportGraphics(paused?'':'等待显卡完成绘制，行驶暂缓')
    }else if(!waiting)reportGraphics('')
    return !waiting
  }
  function frameError(error,now=performance.now()){
    console.error('驾驶画面更新失败',Math.round(sim.ego.s),error)
    // One cheap retry first. Rebuild only after repeated failures and
    // space out expensive attempts. The trip's rAF owns all retries, so
    // exiting or changing scene leaves no delayed work behind.
    failures++
    if(failures>=2){
      retryAt=now+([250,1000,4000][failures-2]??15000)
      if(failures===2)quietRoad()
      reportGraphics(failures===2?'正在自动恢复画面，行程已保留':'画面暂时无法恢复，稍后自动重试')
    }
    refresh()
  }
  const hud=$('#hwHud')
  hud.setAttribute('aria-pressed',String(!!cfg.hud))
  hud.onclick=()=>{
    cfg.hud=!cfg.hud
    hud.setAttribute('aria-pressed',String(cfg.hud))
    save?.();refresh()
  }
  const wipeButton=$('#hwWipers'),wipePanel=$('#hwWiperPanel')
  const wipers=hasWipers?bindWiperPanel(wipePanel.querySelector('[data-wipers]'),{
    state:()=>state,supported:()=>true,now:()=>sim.time*1000,changed:refresh}):null
  const signalButtons=[...root.querySelectorAll('[data-road-signal]')]
  const beamButtons=[...root.querySelectorAll('[data-road-beam]')],readingButtons=[...root.querySelectorAll('[data-reading]')]
  function syncRoadControls(){
    for(const b of signalButtons){
      const value=+b.dataset.roadSignal
      b.setAttribute('aria-pressed',String(value===BOTH?!!state.hazards:value===state.indicatorLever))
    }
    const beam=state.headlampMode||'off'
    for(const b of beamButtons){
      b.setAttribute('aria-pressed',String(beam===b.dataset.roadBeam))
      b.disabled=beam==='off'&&b.dataset.roadBeam==='high'
    }
    for(const b of readingButtons)b.setAttribute('aria-pressed',String(!!(state.readingLights&+b.dataset.reading)))
    wipers?.sync()
  }
  for(const b of signalButtons)b.onclick=()=>control('signal',+b.dataset.roadSignal)
  for(const b of beamButtons)b.onclick=()=>control('beam',b.dataset.roadBeam)
  for(const b of readingButtons)b.onclick=()=>control('reading',+b.dataset.reading)
  syncRoadControls()
  const panels=[['Mode','Pilot'],['More','Tray'],...(city?[]:[['Stops','Facilities']]),...(hasSignals?[['Wipers','WiperPanel']]:[])].map(([trigger,id])=>{
    const button=$('#hw'+trigger),panel=$('#hw'+id)
    button.setAttribute('aria-controls','hw'+id)
    button.onclick=()=>showPanel(panel.hidden?panel:null)
    return {button,panel}
  })
  function showPanel(active){
    for(const {button,panel} of panels){
      panel.hidden=panel!==active
      button.setAttribute('aria-expanded',String(!panel.hidden))
    }
    if(active)tip.hidden=true
  }
  showPanel(null)
  function outsidePanel(e){
    const open=panels.find(p=>!p.panel.hidden)
    if(open&&!open.panel.contains(e.target)&&!open.button.contains(e.target))showPanel(null)
  }
  app.addEventListener('pointerdown',outsidePanel,true)
  let hintTimer,seen=false,attention=null
  function focusAmount(){
    if(turn)return turn.zoom
    if(!attention)return 0
    const angle=Math.hypot(cfg.look-attention.look,cfg.headPitch-attention.pitch)
    const k=Math.min(1,angle/.54)
    return attention.strength*(1-k*k*(3-2*k))
  }
  const inside=document.getElementById('interior'),shrink=document.getElementById('shrink')
  let paused=false,clean=false,initial=true,lastSignal=0,blinkStart=0,turn=null
  sim.onPlayerContact=e=>{
    highwayDamage(state,car,e)
    if(!paused&&!document.hidden){sound.impact(e.closingMps,(cfg.warningVolume??65)/100);impactHUD?.highway(e)}
  }
  sim.onPlayerSeparate=key=>impactHUD?.leave(key)
  function signalPhase(){
    const selected=selectedSignals(state),now=sim.time*1000
    if(selected!==lastSignal){lastSignal=selected;blinkStart=now}
    state.blink=!!selected&&(now-blinkStart)%(HALF_FLASH_MS*2)<HALF_FLASH_MS
    return selected
  }
  function control(id,value){
    if(id==='hud'){hud.click();return true}
    if(id==='camera'){nextCamera();return true}
    // The emergency exercise needs a hazard switch in every car. Keep
    // unrelated cockpit controls restricted to the fitted equipment.
    const emergency=sim.stops?.selected?.refuge||sim.stops?.place?.refuge&&sim.stops.inSpur
    if(!hasWipers&&!(id==='signal'&&(hasSignals||value===BOTH&&(emergency||state.hazards))))return false
    if(id==='cruise'){
      if(city||sim.mode==='manual')return false
      if(value!==5&&value!==-5)return false
      setSpeed(value);return true
    }else if(id==='signal'){
      if(!operateSignal(state,value,sim.time*1000))return false
      signalPhase()
    }else if(id==='wiper'){
      if(!['mist','off','auto','low','high','cycle'].includes(value))return false
      setWiperMode(state,value,sim.time*1000)
    }else if(id==='beam'||id==='power'){
      if(!headlamps||!selectHeadlamp(state,id==='power'?'power':value))return false
    }else if(id==='rearFog'){
      if(!headlamps||!selectRearFog(state,value))return false
    }else if(id==='reading'){
      if(!readingLights||!(value===1||value===2))return false
      state.readingLights=(state.readingLights||0)^value
    }else return false
    syncRoadControls();refresh();return true
  }
  const signal=(name,title,shape)=>{
    const b=$('#hw'+name)
    b.setAttribute('aria-label',title);b.title=title;b.innerHTML=icon(shape)+(name==='Sound'?(city?'行车声':'声音'):'')
    b.setAttribute('aria-pressed',String(name==='Pause'?paused:name==='Sound'?roadAudio.on:clean))
  }
  const modeLabel=$('#hwMode strong')
  const modes={auto:$('#hwAuto'),assist:$('#hwAssist'),manual:$('#hwManual')}
  const pads={left:$('#hwLeft'),right:$('#hwRight'),gas:$('#hwGas'),brake:$('#hwBrake')}
  const held=new Map()
  let angle=null,displayedMode
  function syncMode(){
    if(displayedMode===sim.mode)return
    displayedMode=sim.mode
    text(modeLabel,city?cityModes[sim.mode]:{auto:'自动',assist:'辅助',manual:'手动'}[sim.mode])
    for(const [mode,b] of Object.entries(modes))b.setAttribute('aria-pressed',String(mode===sim.mode))
    root.classList.toggle('hwManual',sim.mode==='manual')
    tip.hidden=true
  }
  function apply(){
    const keys=new Set(held.values())
    sim.setInput({steer:Number(keys.has('right'))-Number(keys.has('left')),angle,gas:keys.has('gas'),brake:keys.has('brake')})
    for(const [id,b] of Object.entries(pads))b.setAttribute('aria-pressed',String(keys.has(id)))
    syncMode()
    refresh()
  }
  function hold(id,on,owner){
    if(on){
      if(paused||held.has(owner))return
      held.set(owner,id)
    }else if(!held.delete(owner))return
    apply()
  }
  function turnWheel(value){
    if(paused||angle===value||(angle===null&&Math.abs(value-sim.ego.wheel)<.2))return
    angle=value
    apply()
  }
  function clearDrive(){
    held.clear();angle=null
    cancelDrive?.()
    apply()
  }
  function choose(mode){
    clearDrive()
    showPanel(null)
    sim.setMode(mode)
    syncMode()
  }
  for(const [mode,b] of Object.entries(modes))b.onclick=()=>choose(mode)
  for(const [id,b] of Object.entries(pads)){
    b.onpointerdown=e=>{
      if(paused||e.button!==0)return
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      hold(id,true,'pad:'+e.pointerId)
    }
    b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>hold(id,false,'pad:'+e.pointerId)
    b.oncontextmenu=e=>e.preventDefault()
  }
  syncMode()
  function pause(value=!paused){
    paused=value
    if(paused){clearDrive();cancelHorn?.();sound.stopWarnings();cityUI?.silence()}
    signal('Pause',paused?'继续驾驶 (空格)':'暂停 (空格)',paused?'play':'pause')
    pausedTag.hidden=!paused
    if(paused&&clean)hide()
    updateSound()
    refresh()
  }
  function hide(){
    showPanel(null)
    if(!clean)releasePads()
    clean=!clean
    root.classList.toggle('clean',clean)
    signal('Hide',clean?'恢复界面 (G / H)':'精简界面 (G / H)',clean?'show':'hide')
    refresh()
  }
  const overview=city?null:$('#hwOverview')
  let viewpoint=null
  function nearby(){
    const t=sim.stops
    return t?.inSpur&&Math.abs(t.distance)<125?t.place:null
  }
  function panorama(){
    const site=nearby()
    if(!site)return
    if(viewpoint){camera(viewpoint.previous);return}
    const previous=cfg.view
    camera(2)
    viewpoint={site,previous}
    refresh()
  }
  if(overview)overview.onclick=panorama
  function nextCamera(){camera(!cfg.view?2:city&&cfg.view===2?1:0)}
  function camera(view){
    if(cfg.occupant?.view==='hands')cancelDrive?.()
    viewpoint=null
    showPanel(null)
    turn=attention=null
    if(cfg.occupant)cfg.occupant.view='driver'
    cfg.view=view;cfg.orbit=0;cfg.expand=-1
    cfg.look=cfg.headPitch=0
    text($('#hwView span'),city&&view===2?'俯瞰':view?'驾驶位':'车外')
    $('.hwGaze').hidden=!!view
    refresh()
  }
  function gaze(i){
    if(cfg.view||cfg.occupant&&cfg.occupant.view!=='driver')camera(0)
    cfg.expand=-1
    if(turn?.i===i)i=-1
    const look=cfg.look,pitch=cfg.headPitch,zoom=focusAmount()
    if(i<0)cfg.look=cfg.headPitch=0
    else focus(i)
    const strength=i<0||(!cfg.look&&!cfg.headPitch)?0:[.72,.50,.95][i]
    attention=strength?{strength,look:cfg.look,pitch:cfg.headPitch}:null
    if(i>=0&&!seen){
      clearTimeout(hintTimer);seen=true
      tip.hidden=false
      tip.textContent='点镜面放大 · 点「回正」看前方'
      hintTimer=setTimeout(()=>{tip.hidden=true},2900)
    }else tip.hidden=true
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches){
      const excursion=Math.hypot(cfg.look-look,cfg.headPitch-pitch)
      const duration=Math.min(.74,.31+.327*excursion)
      turn={i,look,pitch,zoom,fromZoom:zoom,strength,to:cfg.look,end:cfg.headPitch,t:0,duration}
      cfg.look=look;cfg.headPitch=pitch
    }
    refresh()
  }
  function setSpeed(delta){
    if(city)return
    sim.setSpeed(sim.target+delta)
    text(target,String(sim.target))
    $('#hwSlow').disabled=sim.target<=80;$('#hwFast').disabled=sim.target>=120
    refresh()
  }
  function adjustMirror(i,dx,dy){
    if(!hasWipers||(i!==0&&i!==2)||!Number.isFinite(dx)||!Number.isFinite(dy))return false
    const glass=mirrors[i],stop=n=>Math.max(-12,Math.min(12,n))
    glass[0]=stop(glass[0]+dx);glass[1]=stop(glass[1]+dy)
    refresh();return true
  }
  const sites=$('.hwLayouts')
  const siteButtons=designs.map(({id})=>{
    const button=$('#hwSite-'+id)
    button.onclick=()=>{if(sim.network.select(id))refresh()}
    return button
  })
  let displayedSite
  const straight=$('#hwThrough'),turnButton=$('#hwTurn'),choices=$('.hwChoices')
  straight.onclick=()=>{sim.network.choose(true);refresh()}
  turnButton.onclick=()=>{sim.network.choose(false);refresh()}
  $('#hwExit').onclick=exit
  $('#hwPause').onclick=()=>pause()
  $('#hwView').onclick=()=>nextCamera()
  $('#hwHide').onclick=hide
  $('#hwFast').onclick=()=>setSpeed(5)
  $('#hwSlow').onclick=()=>setSpeed(-5)
  const syncSound=()=>signal('Sound',roadAudio.on?'关闭行车声音':'开启行车声音',roadAudio.on?'sound':'muted')
  function updateSound(selected=selectedSignals(state)){
    try{sound.update(sim,!paused&&!contextLost&&failures<2,state.blink,selected)}
    catch{
      sound.dispose();roadAudio.close();syncSound()
      notify('当前浏览器无法播放行车声音')
    }
  }
  syncSound()
  $('#hwSound').onclick=()=>{
    if(hasWipers&&!roadAudio.on)enableCockpitSound?.()
    const ready=roadAudio.toggle(syncSound)
    updateSound()
    return ready
  }
  for(const b of root.querySelectorAll('[data-gaze]'))b.onclick=()=>{showPanel(null);gaze(+b.dataset.gaze)}
  function releasePads(){
    for(const owner of held.keys())if(String(owner).startsWith('pad:'))hold(null,false,owner)
  }
  const keys={a:'left',d:'right',arrowleft:'left',arrowright:'right',w:'gas',s:'brake'}
  $('#hwDriver').onclick=()=>{showPanel(null);onDriver?.()}
  if(city)$('#hwWalk').onclick=()=>onWalk?.($('#hwWalk'))
  function restart(practice,parked){
    failures=retryAt=0;reportGraphics('')
    delete state.damage
    clearDrive();cancelHorn?.();impactHUD?.reset?.()
    showPanel(null)
    const previous=sim
    sim=createHighway(car,{interchanges:true,practice,parked})
    sim.onPlayerContact=previous.onPlayerContact
    sim.onPlayerSeparate=previous.onPlayerSeparate
    previous.onPlayerContact=previous.onPlayerSeparate=null
    Object.assign(state,{highway:sim,roll:sim.ego.rolling,gear:'D',hold:false,indicatorLever:0,
      hazards:practice==='emergency'&&!parked,blink:false})
    state.wiperActive=false;state.wiperMode='off';state.wiperStroke=0
    lastSignal=blinkStart=0;initial=true
    layout.start={...sim.ego}
    turn=attention=null
    if(clean)hide()
    camera(2)
    if(paused)pause(false)
    setSpeed(0);syncMode();syncRoadControls();signalPhase()
    tip.hidden=true;refresh()
  }
  const stopsUI=city?null:bindStops({$,read:()=>sim,state,restart,beginWalk:onWalk,control,choose,
    close:()=>showPanel(null),refresh,notify})
  function walkContext(){
    if($('#cityBook')?.open)return null
    if(city){
      if(sim.city.exam||sim.city.finish)return notify('考核或复盘期间不能下车')
      if(sim.mode==='auto')return notify('请先退出示范，停车后再下车')
      if(sim.ego.v!==0||sim.throttle)return notify('请松开油门，踩刹车停稳后再下车')
      if(sim.city.s>=2335&&sim.city.s<4350)return notify('快速路和匝道不能下车')
    }else{
      const t=sim.stops
      if(!t.inSpur)return notify('高速主线不能下车，可在「沿途」选择服务区或应急停车带')
      if(t.place.toll)return notify('收费车道不能下车，请留在车内')
      if(!t.canWalk()||sim.throttle)return notify('请在黄色停车框中对正并停稳')
      if(t.place.refuge&&!state.hazards)return notify('故障演练请先按 X 开启双闪')
    }
    const wasPaused=paused
    return {car,layout,state,site:sim.stops?.place,
      park(){
        showPanel(null)
        turn=attention=null
        pause(true)
        state.gear='P'
        state.hold=true
        if(!city)sim.ego.v=sim.ego.a=0
        Object.assign(state,{pose:cabinPose(sim.ego),v:0,wheel:sim.ego.wheel,braking:false,gas:false})
      },
      observe(dt,walk){
        if(!wasPaused)sim.observe(dt,city?walk.space.road(walk.person.x,walk.person.z):undefined)
        signalPhase()
      },
      resume(){
        if(sim.stops){sim.stops.door=0;sim.stops.visitor=sim.stops.walker=null}
        state.gear='D';state.hold=false
        pause(wasPaused)
      }}
  }
  function keyUp(e){hold(null,false,'key:'+e.key.toLowerCase())}
  function key(e){
    const k=e.key.toLowerCase()
    if(e.defaultPrevented||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||
      e.target?.isContentEditable||e.target?.closest?.('input,textarea,select,[contenteditable]'))return
    if(k==='m'&&e.shiftKey){
      e.preventDefault()
      if(!e.repeat)$('#hwSound').click()
      return
    }
    if(cityUI?.key(e,k)||wipers?.key(e))return
    if(k==='y'&&!e.repeat){e.preventDefault();onWalk?.($(city?'#hwWalk':'#hwStopAction'));return}
    if(!city&&!e.repeat){
      if(k==='o'&&nearby()){e.preventDefault();panorama();return}
      if(k==='b'){e.preventDefault();if(clean)hide();$('#hwStops').click();return}
      if(k==='t'){e.preventDefault();stopsUI.perform();return}
    }
    const manual=city||sim.mode==='manual'
    const action=keys[k]||(manual&&(k==='arrowup'?'gas':k==='arrowdown'?'brake':null))
    if(action){
      e.preventDefault()
      if(!e.repeat)hold(action,true,'key:'+k)
      return
    }
    if(!e.repeat){
      if(k==='m'){e.preventDefault();choose({auto:'assist',assist:'manual',manual:sim.city?.exam?'assist':'auto'}[sim.mode]);return}
      const bits=k==='q'?LEFT:k==='e'?RIGHT:k==='x'?BOTH:0
      if(bits&&control('signal',bits)){e.preventDefault();return}
      if(k==='o'&&control('beam',e.shiftKey?'dip':'power')){e.preventDefault();return}
    }
    if(k==='escape'){
      const open=panels.find(p=>!p.panel.hidden)
      if(open){showPanel(null);(open.button===wipeButton?$('#hwMore'):open.button).focus?.();return}
    }
    if(k===' '||k.startsWith('arrow'))e.preventDefault()
    if(!manual&&(k==='arrowup'||k==='+'))return setSpeed(5)
    if(!manual&&(k==='arrowdown'||k==='-'))return setSpeed(-5)
    if(e.repeat)return
    if(k==='escape'){
      if(cfg.expand>=0){cfg.expand=-1;refresh()}
      else if(clean)hide()
      else if(cfg.look||cfg.headPitch)gaze(-1)
      else exit()
    }else if(k===' ')pause()
    else if(k==='h'||k==='g')hide()
    else if(k==='u')hud.click()
    else if(k==='v')nextCamera()
    else if(k==='0')gaze(-1)
    else if(['j','k','l'].includes(k))gaze('jkl'.indexOf(k))
  }
  function advance(dt){
    // Redraw the same station first. A graphics interruption is separate
    // from a manual pause or the pause applied when the tab loses focus.
    if(failures||contextLost)return true
    const turning=!!turn
    if(turn){
      turn.t=Math.min(1,turn.t+dt/turn.duration)
      const mix=turn.t*turn.t*(3-2*turn.t)
      // Keep peripheral vision during most of the head turn. Settle on
      // the glass near the end and open the field early on the way back.
      const focus=turn.fromZoom<turn.strength?mix*mix:1-(1-mix)**2
      turn.zoom=turn.fromZoom+(turn.strength-turn.fromZoom)*focus
      cfg.look=turn.look+(turn.to-turn.look)*mix
      cfg.headPitch=turn.pitch+(turn.end-turn.pitch)*mix
      if(turn.t===1){cfg.look=turn.to;cfg.headPitch=turn.end;turn=null}
    }
    if(document.hidden)return false
    // A queued ResizeObserver can arrive after the first animation callback
    // on rotation. In pause, repaint changed optics without advancing traffic.
    if(paused)return turning||screenWidth!==app.clientWidth||screenHeight!==app.clientHeight||screenDpr!==window.devicePixelRatio
    if(!initial)sim.tick(dt)
    cityUI?.step()
    initial=false
    return true
  }
  function draw(){
    screenWidth=app.clientWidth;screenHeight=app.clientHeight;screenDpr=window.devicePixelRatio
    const {ego,gap,time}=sim
    if(city){
      state.roll=ego.rolling
      cityUI.draw()
    }
    if(hasWipers)stepWiper(state,time*1000,0)
    const selected=signalPhase()
    Object.assign(state,{pose:cabinPose(ego),v:ego.v,wheel:ego.wheel,gap,braking:ego.brake,gas:sim.mode==='manual'?sim.throttle:ego.a>.08})
    updateSound(selected)
    const speed=Math.round(ego.v*3.6)
    if(!city){
      if(viewpoint&&viewpoint.site!==nearby())camera(viewpoint.previous)
      overview.hidden=!nearby()
      text(overview,viewpoint?'返回':'全景')
      stopsUI.draw()
      const t=sim.stops
      sim.guidance=t.selected&&t.selected.s-ego.s> -116?'↗ '+t.selected.name:guidance(sim)
    }
    const h=sim.network.current,remaining=h?.s-ego.s
    sites.hidden=h?.s!==firstExit||!!h.side
    if(!sites.hidden&&displayedSite!==h.design){
      displayedSite=h.design
      siteButtons.forEach((button,i)=>button.setAttribute('aria-pressed',String(designs[i]===displayedSite)))
    }
    choices.hidden=!(sim.mode==='auto'&&remaining>300)
    if(!choices.hidden){
      text(straight,'↑ 直行 '+h.from[0])
      text(turnButton,'↗ 转入 '+h.to[0])
      straight.setAttribute('aria-pressed',String(sim.network.through))
      turnButton.setAttribute('aria-pressed',String(!sim.network.through))
    }
    const action=paused?'已暂停':sim.status
    text(status,action)
    text(actual,speed+' km/h')
    const lead=shownLeader(sim)
    const lane=lead?['左道','中道','右道','匝道'][Math.round(lead.offset/3.75)+1]:''
    text(detail,city?sim.guidance:lead?lane+'前车 '+Math.round(gap)+' m':sim.mode==='manual'?'手动驾驶':sim.mode==='assist'?'自行转向':'自动巡航')
    text(odometer,(ego.s/1000).toFixed(1)+' km')
    const zoom=cfg.expand>=0
    hud.hidden=!!cfg.view||zoom
    inside.hidden=cfg.view!==0||zoom;shrink.hidden=!zoom
    root.classList.toggle('hwZoom',zoom)
    if(zoom){
      if(held.size)releasePads()
      tip.hidden=true;if(panels.some(p=>!p.panel.hidden))showPanel(null)
      if(clean)hide()
    }
    $('[data-gaze="-1"]').hidden=!(cfg.look||cfg.headPitch)
    const d=ego.s
    // Gentle head movement in metres. Vibration follows travel, never wall time.
    const ride={
      y:.00125*Math.sin(d*.278)+.00056*Math.sin(d*.984)+.0003*Math.sin(d*1.72),
      x:-.0039*ego.lateralLoad,
      z:.004*ego.a
    }
    const config={...cfg,highway:true,stopped:paused,overview:viewpoint?.site,ride,mirror:mirrors,camera:false,assist:false,coach:false,xray:false,measure:null,
      headPitch:cfg.headPitch+.064*Math.max(0,1-3*Math.abs(cfg.look))+.00055*Math.sin(d*.372)-.31*ego.pitchMotion,
      fov:highwayFov(cfg,app.clientWidth/app.clientHeight,focusAmount())}
    if(!cfg.view&&cfg.expand<0&&!paused)config.cockpitMedia=screenMedia?.()
    const recovering=failures>0||contextLost
    if(failures>=2)renderer.load(layout,car)
    renderer.draw(state,config,layout,car)
    renderer.queue?.submit()
    failures=retryAt=0
    contextLost=false
    if(recovering)updateSound(selected)
    reportGraphics('')
    return recovering
  }
  renderer.load(layout,car)
  app.append(root);app.classList.add('highwayMode')
  const cityUI=city?bindCity({root,sim,refresh,choose,syncMode,pause,exit,cfg,save,notify,
    isPaused:()=>paused,closeMenus(){showPanel(null);onDriver?.(false)}}):null
  camera(0);setSpeed(0)
  if(!city&&entry)restart(entry.split('-')[0],entry.endsWith('-park'))
  else if(!city){
  tip.textContent=matchMedia('(pointer:coarse)').matches?'转向接管方向 · 踩踏板切到手动':'A / D 转向 · W / S 油门与刹车 · M 切换模式'
  tip.hidden=false
  hintTimer=setTimeout(()=>{tip.hidden=true},4200)
  }
  return {advance,draw,ready,frameError,key,keyUp,walkContext,camera,driverState:()=>state,hold,turnWheel,onHorn:sim.horn,wheel:()=>sim.ego.wheel,pause,control,adjustMirror,mirrorAngles:()=>mirrors.map(row=>[...row]),getControls:()=>({
    paused,mode:sim.mode,hazards:!!state.hazards,indicatorLever:state.indicatorLever||0,signalBits:litSignals(state),
    wiperMode:state.wiperMode||'off',headlampMode:state.headlampMode||'off',rearFog:!!state.rearFog,readingLights:state.readingLights||0
  }),cancelTurn(){turn=null},dispose(){
    renderer.queue?.clear()
    clearDrive();cancelHorn?.()
    app.removeEventListener('pointerdown',outsidePanel,true)
    sim.onPlayerContact=sim.onPlayerSeparate=null;clearTimeout(hintTimer);sound.dispose();roadAudio.release()
    cityUI?.dispose()
    root.remove();app.classList.remove('highwayMode')
  }}
}
