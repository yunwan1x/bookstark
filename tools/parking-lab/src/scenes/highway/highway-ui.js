import {bindWiperPanel} from '../../controls/wiper-panel.js'
import {setWiperMode,stepWiper} from '../../controls/wipers.js'
import {LEFT,RIGHT,BOTH,HALF_FLASH_MS,operateSignal,selectedSignals,litSignals} from '../../vehicles/turn-indicators.js'
import {selectHeadlamp,selectRearFog} from '../../controls/headlamp-panel.js'
import {supportsSealHeadlamps,supportsSealCabinLights} from '../../vehicles/sealdmi-control-lamps.js'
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
export const highwayTitle=icon('road')+'<span>高速巡航</span>'

// A deliberate glance centres the mirror and narrows the automatic field of
// view. Dragging away restores peripheral vision without altering any saved
// FOV, optical surface, head position, or the resolution of a mirror feed.
export function highwayFov(cfg,aspect,focus=0){
  if(!cfg.autoFov)return cfg.fov
  const field=Math.min(106,Math.max(65,89+22*(aspect-1)))
  return 2*Math.atan(Math.tan(field*Math.PI/360)/(1+focus))*180/Math.PI
}

export function highwayTrip({app,car,renderer,cfg,refresh,focus,exit,notify,save,impactHUD,hasWipers=false,cancelHorn,enableCockpitSound,screenMedia}){
  const sim=createHighway(car),sound=highwaySound()
  const mirrors=cfg.mirror.map(([yaw,pitch],i)=>i!==1&&!yaw&&!pitch?[(i-1)*3.35,2.85]:[yaw,pitch])
  const layout={highway:true,outdoor:true,outdoorKind:'expressway',parked:[],bays:[],start:{...sim.ego}}
  // The calling scene supplies hasWipers only for the unmodified stock DM-i.
  const headlamps=hasWipers&&supportsSealHeadlamps(car,layout)
  const readingLights=hasWipers&&supportsSealCabinLights(car,layout)
  const state={gear:'D',highway:sim,hold:false,roll:sim.ego.rolling}
  const root=document.createElement('section')
  root.id='highwayControls'
  root.setAttribute('aria-label','高速自动巡航')
  root.innerHTML=`
    <div class="hwBar hwTop">
      <div class="hwPod hwRoute">
        ${button('Exit','返回停车练习 (Esc)','left','<span>停车练习</span>')}
        <span class="hwSep"></span><span class="hwKm">0.0 km</span>
      </div>
      <div class="hwPod hwTools">
        ${button('View','切换驾驶位与跟车视角 (V)','eye','<span>车外</span>')}
        ${hasWipers?button('Wipers','车灯与设备（转向、双闪、雨刷）','wiper'):''}
        ${button('Hud','抬头显示 (U)','hud')}
        ${button('Sound','开启行车声音','muted')}
        ${button('Hide','隐藏界面 (H)','hide')}
      </div>
    </div>
    <div class="hwBar hwBottom">
      <div class="hwPod hwGaze" aria-label="转头看镜">
        <button title="左后视镜 (J)" data-gaze="0">左镜</button>
        <button title="车内后视镜 (K)" data-gaze="1">内镜</button>
        <button title="右后视镜 (L)" data-gaze="2">右镜</button>
        <button title="视线回正 (0)" data-gaze="-1" hidden>回正</button>
      </div>
      <div class="hwPod hwPilot">
        ${button('Pause','暂停 (空格)','pause')}
        <span class="hwActual"></span>
        <div class="hwInfo"><strong></strong><small></small></div>
        <span class="hwSep"></span>
        ${button('Slow','巡航设定减 5 km/h (↓)','minus')}
        <span class="hwLimit" aria-label="巡航设定"><small>设定</small><b></b><small>km/h</small></span>
        ${button('Fast','巡航设定加 5 km/h (↑)','plus')}
      </div>
    </div>
    ${hasWipers?`<section id="hwWiperPanel" hidden aria-label="高速车灯与设备">
      <strong>转向灯</strong><div class="wiperModes" role="group" aria-label="转向和双闪">
        <button data-road-signal="1">← 左转 (Q)</button><button data-road-signal="3">△ 双闪 (X)</button><button data-road-signal="2">右转 (E) →</button>
      </div>
      ${headlamps?'<strong>前照灯</strong><div class="wiperModes" role="group" aria-label="前照灯"><button data-road-beam="off">关闭</button><button data-road-beam="low">近光</button><button data-road-beam="high">远光</button></div>':''}
      ${readingLights?'<strong>阅读灯</strong><div class="wiperModes" role="group" aria-label="前排阅读灯"><button data-reading="1">左</button><button data-reading="2">右</button></div>':''}
      <div data-wipers></div></section>`:''}
    <div id="hwStopped" hidden>已暂停</div>
    <div id="hwTip" hidden></div>
  `
  const $=q=>root.querySelector(q)
  const text=(node,str)=>{if(node.textContent!==str)node.textContent=str}
  let screenWidth,screenHeight,screenDpr
  const pausedTag=$('#hwStopped'),status=$('.hwInfo strong'),detail=$('.hwInfo small'),target=$('.hwLimit b'),odometer=$('.hwKm')
  const actual=$('.hwActual'),tip=$('#hwTip')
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
  function setWiperPanel(open){
    if(!wipePanel)return
    wipePanel.hidden=!open
    wipeButton.setAttribute('aria-expanded',String(open))
  }
  if(wipeButton){
    setWiperPanel(false)
    wipeButton.setAttribute('aria-controls','hwWiperPanel')
    wipeButton.onclick=()=>setWiperPanel(wipePanel.hidden)
  }
  function outsideWipers(e){if(wipePanel&&!wipePanel.hidden&&!wipePanel.contains(e.target)&&!wipeButton.contains(e.target))setWiperPanel(false)}
  if(wipePanel)app.addEventListener('pointerdown',outsideWipers,true)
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
    if(id==='camera'){camera(cfg.view?0:2);return true}
    if(!hasWipers)return false // Only the stock DM-i has these interactive controls.
    if(id==='cruise'){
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
    b.setAttribute('aria-label',title);b.title=title;b.innerHTML=icon(shape)
    b.setAttribute('aria-pressed',String(name==='Pause'?paused:name==='Sound'?sound.enabled:clean))
  }
  function pause(value=!paused){
    paused=value
    if(paused){cancelHorn?.();sound.stopWarnings()}
    signal('Pause',paused?'继续巡航 (空格)':'暂停 (空格)',paused?'play':'pause')
    pausedTag.hidden=!paused
    if(paused&&clean)hide()
    sound.update(sim,!paused,state.blink,selectedSignals(state))
    refresh()
  }
  function hide(){
    setWiperPanel(false)
    clean=!clean
    root.classList.toggle('clean',clean)
    signal('Hide',clean?'显示界面 (H)':'隐藏界面 (H)',clean?'show':'hide')
    refresh()
  }
  function camera(view){
    turn=attention=null
    cfg.view=view;cfg.orbit=0;cfg.expand=-1
    cfg.look=cfg.headPitch=0
    text($('#hwView span'),view?'驾驶位':'车外')
    $('.hwGaze').hidden=!!view
    refresh()
  }
  function gaze(i){
    if(cfg.view)camera(0)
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
  $('#hwExit').onclick=exit
  $('#hwPause').onclick=()=>pause()
  $('#hwView').onclick=()=>camera(cfg.view?0:2)
  $('#hwHide').onclick=hide
  $('#hwFast').onclick=()=>setSpeed(5)
  $('#hwSlow').onclick=()=>setSpeed(-5)
  $('#hwSound').onclick=async()=>{
    try{
      // Touch pointerdown does not unlock sound on every mobile browser.
      // This completed tap is the highway's visible cold-start audio path.
      // Unlock synchronously in the gesture, not after awaiting road audio.
      if(hasWipers&&!sound.enabled)enableCockpitSound?.()
      await sound.toggle()
      signal('Sound',sound.enabled?'关闭行车声音':'开启行车声音',sound.enabled?'sound':'muted')
      sound.update(sim,!paused,state.blink,selectedSignals(state))
    }catch{notify('当前浏览器无法播放行车声音')}
  }
  for(const b of root.querySelectorAll('[data-gaze]'))b.onclick=()=>gaze(+b.dataset.gaze)
  function key(e){
    const k=e.key.toLowerCase()
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(wipers?.key(e))return
    if(!e.repeat&&!e.target?.isContentEditable&&!e.target?.closest?.('input,textarea,select,[contenteditable]')){
      const bits=k==='q'?LEFT:k==='e'?RIGHT:k==='x'?BOTH:0
      if(bits&&control('signal',bits)){e.preventDefault();return}
      if(k==='o'&&control('beam',e.shiftKey?'dip':'power')){e.preventDefault();return}
    }
    if(k==='escape'&&wipePanel&&!wipePanel.hidden){setWiperPanel(false);wipeButton.focus();return}
    if(k===' '||k.startsWith('arrow'))e.preventDefault()
    if(k==='arrowup'||k==='+')return setSpeed(5)
    if(k==='arrowdown'||k==='-')return setSpeed(-5)
    if(e.repeat)return
    if(k==='escape'){
      if(cfg.expand>=0){cfg.expand=-1;refresh()}
      else if(clean)hide()
      else if(cfg.look||cfg.headPitch)gaze(-1)
      else exit()
    }else if(k===' ')pause()
    else if(k==='h')hide()
    else if(k==='u')hud.click()
    else if(k==='v')camera(cfg.view?0:2)
    else if(k==='0')gaze(-1)
    else if(['j','k','l'].includes(k))gaze('jkl'.indexOf(k))
  }
  function advance(dt){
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
    initial=false
    return true
  }
  function draw(){
    screenWidth=app.clientWidth;screenHeight=app.clientHeight;screenDpr=window.devicePixelRatio
    const {ego,gap,time}=sim
    if(hasWipers)stepWiper(state,time*1000,0)
    const selected=signalPhase()
    Object.assign(state,{pose:cabinPose(ego),v:ego.v,wheel:ego.wheel,gap,braking:ego.brake,gas:ego.a>.08})
    sound.update(sim,!paused,state.blink,selected)
    const speed=Math.round(ego.v*3.6)
    const action=paused?'已暂停':sim.status
    text(status,action)
    actual.hidden=!cfg.view&&Math.abs(cfg.look)<.25&&Math.abs(cfg.headPitch)<.15
    text(actual,speed+' km/h')
    const lead=shownLeader(sim)
    const lane=lead?['左道','中道','右道'][Math.round(lead.offset/3.75)+1]:''
    text(detail,lead?lane+'前车 '+Math.round(gap)+' m':'自动巡航')
    text(odometer,(ego.s/1000).toFixed(1)+' km')
    const zoom=cfg.expand>=0
    hud.hidden=!!cfg.view||zoom
    inside.hidden=cfg.view!==0||zoom;shrink.hidden=!zoom
    root.classList.toggle('hwZoom',zoom)
    if(zoom){tip.hidden=true;setWiperPanel(false);if(clean)hide()}
    $('[data-gaze="-1"]').hidden=!(cfg.look||cfg.headPitch)
    const d=ego.s
    // Gentle head movement in metres. Vibration follows travel, never wall time.
    const ride={
      y:.00125*Math.sin(d*.278)+.00056*Math.sin(d*.984)+.0003*Math.sin(d*1.72),
      x:-.0039*ego.lateralLoad,
      z:.004*ego.a
    }
    const config={...cfg,highway:true,stopped:paused,ride,mirror:mirrors,camera:false,assist:false,coach:false,xray:false,measure:null,
      headPitch:cfg.headPitch+.064*Math.max(0,1-3*Math.abs(cfg.look))+.00055*Math.sin(d*.372)-.31*ego.pitchMotion,
      fov:highwayFov(cfg,app.clientWidth/app.clientHeight,focusAmount())}
    if(!cfg.view&&cfg.expand<0&&!paused)config.cockpitMedia=screenMedia?.()
    renderer.draw(state,config,layout,car)
  }
  renderer.load(layout,car)
  app.append(root);app.classList.add('highwayMode')
  camera(0);setSpeed(0)
  tip.textContent=matchMedia('(pointer:coarse)').matches?'自动跟车和变道 · 拖动画面转头':'自动跟车和变道 · ↑ ↓ 调速 · 拖动转头'
  tip.hidden=false
  hintTimer=setTimeout(()=>{tip.hidden=true},4200)
  return {advance,draw,key,pause,control,adjustMirror,mirrorAngles:()=>mirrors.map(row=>[...row]),getControls:()=>({
    paused,hazards:!!state.hazards,indicatorLever:state.indicatorLever||0,signalBits:litSignals(state),
    wiperMode:state.wiperMode||'off',headlampMode:state.headlampMode||'off',rearFog:!!state.rearFog,readingLights:state.readingLights||0
  }),cancelTurn(){turn=null},dispose(){
    cancelHorn?.()
    if(wipePanel)app.removeEventListener('pointerdown',outsideWipers,true)
    sim.onPlayerContact=sim.onPlayerSeparate=null;clearTimeout(hintTimer);sound.dispose()
    root.remove();app.classList.remove('highwayMode')
  }}
}
