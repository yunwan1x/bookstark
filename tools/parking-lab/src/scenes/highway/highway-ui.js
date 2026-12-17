import {bindWiperPanel} from '../../controls/wiper-panel.js'
import {stepWiper} from '../../controls/wipers.js'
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

export function highwayTrip({app,car,renderer,cfg,refresh,focus,exit,notify,save,hasWipers=false}){
  const sim=createHighway(car),sound=highwaySound()
  const mirrors=cfg.mirror.map(([yaw,pitch],i)=>i!==1&&!yaw&&!pitch?[(i-1)*3.35,2.85]:[yaw,pitch])
  const layout={highway:true,outdoor:true,outdoorKind:'expressway',parked:[],bays:[],start:{...sim.ego}}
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
        ${hasWipers?button('Wipers','前雨刷档位 (I)','wiper'):''}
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
    ${hasWipers?'<section id="hwWiperPanel" hidden aria-label="高速雨刷"><div data-wipers></div></section>':''}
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
  const signal=(name,title,shape)=>{
    const b=$('#hw'+name)
    b.setAttribute('aria-label',title);b.title=title;b.innerHTML=icon(shape)
    b.setAttribute('aria-pressed',String(name==='Pause'?paused:name==='Sound'?sound.enabled:clean))
  }
  function pause(value=!paused){
    paused=value
    signal('Pause',paused?'继续巡航 (空格)':'暂停 (空格)',paused?'play':'pause')
    pausedTag.hidden=!paused
    if(paused&&clean)hide()
    sound.update(sim,!paused,state.blink)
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
  $('#hwExit').onclick=exit
  $('#hwPause').onclick=()=>pause()
  $('#hwView').onclick=()=>camera(cfg.view?0:2)
  $('#hwHide').onclick=hide
  $('#hwFast').onclick=()=>setSpeed(5)
  $('#hwSlow').onclick=()=>setSpeed(-5)
  $('#hwSound').onclick=async()=>{
    try{
      await sound.toggle()
      signal('Sound',sound.enabled?'关闭行车声音':'开启行车声音',sound.enabled?'sound':'muted')
      sound.update(sim,!paused,state.blink)
    }catch{notify('当前浏览器无法播放行车声音')}
  }
  for(const b of root.querySelectorAll('[data-gaze]'))b.onclick=()=>gaze(+b.dataset.gaze)
  function key(e){
    const k=e.key.toLowerCase()
    if(e.ctrlKey||e.metaKey||e.altKey)return
    if(wipers?.key(e))return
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
    if(ego.signal!==lastSignal){blinkStart=time;lastSignal=ego.signal}
    const blink=!!ego.signal&&(time-blinkStart)%.78<.39
    Object.assign(state,{pose:cabinPose(ego),v:ego.v,wheel:ego.wheel,gap,braking:ego.brake,gas:ego.a>.08,blink})
    sound.update(sim,!paused,blink)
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
    renderer.draw(state,config,layout,car)
  }
  renderer.load(layout,car)
  app.append(root);app.classList.add('highwayMode')
  camera(0);setSpeed(0)
  tip.textContent=matchMedia('(pointer:coarse)').matches?'自动跟车和变道 · 拖动画面转头':'自动跟车和变道 · ↑ ↓ 调速 · 拖动转头'
  tip.hidden=false
  hintTimer=setTimeout(()=>{tip.hidden=true},4200)
  return {advance,draw,key,pause,cancelTurn(){turn=null},dispose(){
    if(wipePanel)app.removeEventListener('pointerdown',outsideWipers,true)
    clearTimeout(hintTimer);sound.dispose()
    root.remove();app.classList.remove('highwayMode')
  }}
}
