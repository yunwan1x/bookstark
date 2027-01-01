import {secured,startTurn,turnViews,turnStatus} from './sim/player-turn.js'
import {drawWindProfile} from './ui/wind-profile.js'
import {transferAction,transferCommand} from './sim/stand-transfer.js'
import {serviceAction,commandService} from './sim/baggage-service.js'
import {canRequestArrival,requestArrival} from './sim/taxi-traffic.js'
import {trackedJet,trafficPhase,blockedApproach,canDrill,drillTarget,taxiingArrival,bayStatus} from './sim/departure-traffic.js'
import {sampleSurface} from './sim/radio-height.js'
import {cabinView} from './sim/cabin-views.js'
import {rolloutPanel} from './ui/rollout.js'
import {routePanel,rateLimit} from './ui/route-panel.js'
import {walkTools} from './ui/walk-tools.js'
import {terminalMap} from './ui/terminal-map.js'
import {worldPanel} from './ui/world-view.js'
import {stops,terminalLabel,deckNames} from './sim/terminal.js'
import {boardingCount,passengerCount,trackingView} from './sim/passengers.js'
import {stands,canChangeStand} from './sim/taxiways.js'
import {atStand} from './sim/runway.js'
import {paintRain} from './render/rain.js'
import {fleetPanel} from './ui/fleet.js'
import {replayPanel} from './ui/debrief.js'
import {restoreFleet,paintFor,airliners} from './sim/brands.js'
import {recordStep} from './sim/recorder.js'
import {restoreSettings,restoreHistory,weatherNames,flightLogger,planLabels,launchFlight} from './ui/preferences.js'
import {loadFinishes} from './render/interior-materials.js'
import { servicePanel,showPA } from './ui/service-panel.js'
import { cabinStep,endCabinService } from './sim/cabin.js'
import { worldPoint,cockpitDoorZ,canLeave,walkState,walkStep,walkAction,interiorRoute,interact,placeAt,walkGuidance,footX } from './sim/walk.js'
import {leaveInFlight,returnToFlight,cabinFlightStep,cabinReadout} from './sim/flight-walk.js'
import { deckInput } from './ui/deck-input.js'
import {seatStrip} from './ui/seat-strip.js'
import {seatChange,stationPointers} from './ui/seat-change.js'
import {deckTouch} from './ui/deck-touch.js'
import { flightdeck } from './render/flightdeck.js'
import { command,cockpitText } from './sim/systems.js'
import {journeyHUD,departureHUD,departureCue,climbCue,guidanceOnRight,setCueLine} from './ui/departure.js'
import {openPause,closePause} from './ui/pause.js'
import { cues, landingHUD } from './ui/landing.js'
import { renderer } from './render/view.js'
import { clock, scenarios, step as advanceFlight, parkedResult, continueTaxi, secureAircraft } from './sim/flight.js'
import { feet,fieldConditions } from './sim/aero.js'
import { instruments, analysisPanel, heading } from './ui/instruments.js'
import { controls } from './ui/input.js'
import { cabinOverview } from './ui/cabin.js'
import { planner } from './ui/map.js'
import { sound } from './ui/sound.js'
import panel from '../assets/panel.webp'

const $=id=>document.getElementById(id)
const app=$('app'), display=instruments($('gauges')), showMap=planner($('map')), audio=sound()
const cabin=cabinOverview($('cabin'))
function load(key,fallback){
  try{return JSON.parse(localStorage.getItem('flightSim.'+key))??fallback}catch{return fallback}
}
function store(key,data) {
  try{localStorage.setItem('flightSim.'+key,JSON.stringify(data))}catch{message('本次记录仅在当前窗口保留')}
}
const config=restoreSettings(load('settings',{}),matchMedia('(pointer:coarse)').matches)
const fleet=restoreFleet(load('fleet',{}))
const logs=restoreHistory(load('history',[]))
let deck,seat='pilot',walk=null
let a,world,render,stats,view,advance,frameID,lastTime,lastUI,noticeTimer
let page='home',paused=false,ratio=1,busy=false,analysis=false
let pauseAfterLoad=false,contextLost=false,recoveryID
const graphicsStatus=$('graphicsStatus')
const input=controls($('flight'),onAction)
const stage=$('scene'),station=seatChange($('seats'),$('deckHits'))
const pointers=stationPointers(stage,$('deckHits'))
const glassTouch=deckTouch(stage,$('deckHits'),change=>deck.pinch(change),(dx,dy)=>deck.pan(dx,dy))
const survey=worldPanel($,toggleWorld)
const trackPanel=routePanel($,planner)
const walkBar=walkTools($)
const guide=$('terminalGuide'),openMap=terminalMap($,hud)
$('terminalMap').onclick=()=>{
  if(!walk||paused||guide.open||$('terminalMap').hidden)return
  app.classList.remove('clean')
  input.set(true,true)
  openMap(a,walk)
}
guide.onclose=()=>{lastTime=performance.now();input.set(page==='flight'&&!paused&&!busy,!!walk)}
const services=servicePanel($('servicePanel'),operate,zone=>{deck.guest=zone;render.centerCabin()})
const deckKeys=deckInput($('deckHits'),$('deckTip'),()=>page==='flight'&&!paused&&!walk||page==='hangar'?a:null,
  message,()=>{if(!busy)hud()},()=>view==='cockpit'&&seat!=='passenger'&&!$('deckHits').inert,focusDisplay)
const names={profile:'侧面',walk:'步行',external:'外部跟随',cockpit:'机长视角',wing:'机翼视角',engine:'发动机',side:'跑道侧拍',tail:'机尾低机位',terminal:'机场观察'}
const credit=$('mapCredit').innerHTML
$('credits').innerHTML=credit+' · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a><br>Contains modified Copernicus Sentinel data 2016. Mapzen Terrain Tiles · SRTM / GMTED2010 · NOAA'
$('credits').innerHTML+='<br>机长模型　<a href="https://mint.gg/free-3d-models/airline-pilot-character" target="_blank" rel="noopener">Mint · Airline Pilot Character</a> · CC0'
$('credits').innerHTML+='<br>NASA Earth Observatory · Blue Marble / Black Marble · NASA GSFC SVS'
$('panel').src=panel
const replay=replayPanel($('debrief'))
const keyLabels=[...document.querySelectorAll('#keys [data-label],#departControls [data-ground]')].map(el=>[el,el.textContent])
function persistFleet(){store('fleet',fleet)}
const showroom=fleetPanel(fleet,{
  persist:persistFleet,active:()=>page==='hangar'&&!busy,
  model(id){fleet.model=id;persistFleet();showroom.summary();begin({hangar:true})},
  paint(d){
    a.livery=d
    render.repaint(d)
    if(!['external','profile','engine'].includes(view))setView('external')
    redrawHangar()
  },
  resize(){
    if(page==='hangar'&&!busy){render.resize();redrawHangar()}
  },
  notice:message
})
$('homePaint').onclick=()=>navigate('hangar')
for(const [i,stand] of stands.entries())$('standChoice').add(new Option(stand.id+' · 登机口 G0'+(i+1),i))
$('stage').add(new Option('香港 → 东京羽田 · 跨场航线','haneda'))
const flightPlan=id=>id==='haneda'?{...scenarios.circuit,route:true,name:'香港 → 东京羽田'}:scenarios[id]
$('routeLink').onclick=()=>navigate('plan','haneda')
for(const [key,p] of Object.entries(scenarios))$('stage').add(new Option(p.name,key))

// In the touch cockpit, reserve space above the windscreen for transient
// feedback. The flight cue (including warnings) remains visible alongside it.
function placeNotice(){
  const host=app.classList.contains('touchDeck')&&!walk&&!paused&&!analysis?$('advice'):app
  if($('notice').parentElement!==host)host.append($('notice'))
}
function placeDeckMessages(){
  deckKeys.messages(app,$('notice'),$('paCaption'),page==='flight'&&!walk&&!paused&&view==='cockpit'&&seat!=='passenger')
}
function message(text) {
  clearTimeout(noticeTimer)
  placeNotice()
  $('notice').textContent=text
  $('notice').hidden=false
  placeDeckMessages()
  noticeTimer=setTimeout(()=>$('notice').hidden=true,4000)
}
function summary(){
  showroom.summary()
  const [name,time]=weatherNames[config.weather]
  $('skyName').textContent=name
  $('skyName').parentElement.dataset.weather=config.weather
  $('clockName').textContent='◷　'+time
  const start=flightPlan(config.route?'haneda':config.id)
  const labels=planLabels(start)
  const link=$('routeLink')
  link.firstElementChild.textContent=start.route?'编辑航线 ›':'规划跨场航线 ›'
  link.classList.toggle('selectedRoute',!!start.route)
  document.querySelector('#home .places').classList.toggle('localRunway',!start.full)
  const points=document.querySelectorAll('.places>div')
  for(const [i,point] of points.entries()){
    point.querySelector('b').textContent=labels[i][0]
    point.querySelector('span').textContent=labels[i][1]
  }
  $('circuit').hidden=!!start.full
  $('onlineTerrain').checked=!!config.onlineTerrain
  const detail=start.route?start.region.runway+' → '+scenarios.final.region.runway:
    start.descent?({manual:'手动',auto:'辅助着陆',challenge:'偏航挑战'})[config.lesson]:
    start.h?Math.round(start.h*feet)+' ft':start.region.runway
  const stand=start.full?stands[config.stand]?.id:''
  const entry=start.route?({walk:'步行登机',manual:'手动飞行',auto:'全程辅助'})[config.routeStart||'auto']:''
  $('selected').textContent=[start.name,detail,stand,entry].filter(Boolean).join(' · ')
  soundState()
  $('seatMotion').value=config.motion||'normal'
  $('quality').value=config.quality
  $('initialView').value=config.view
  $('directControl').checked=config.direct
  $('assist').checked=config.assist
  $('mobile').checked=config.mobile
}
function settings(){
  config.motion=$('seatMotion').value
  config.quality=Number($('quality').value)
  config.view=$('initialView').value
  config.direct=$('directControl').checked
  config.assist=$('assist').checked
  config.mobile=$('mobile').checked
  config.onlineTerrain=$('onlineTerrain').checked
  store('settings',config)
}
$('settings').addEventListener('change',settings)
function soundState(){
  $('sound').classList.toggle('muted',!config.audio)
  $('sound').setAttribute('aria-pressed',String(config.audio))
}
$('sound').onclick=()=>{
  config.audio=!config.audio
  if(config.audio)audio.unlock()
  soundState()
  store('settings',config)
}
if(!document.fullscreenEnabled)$('expand').hidden=true
$('expand').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen()
    else await app.requestFullscreen()}catch{message('当前浏览器不支持全屏')}
}
// Keep the physical result visible beside its inputs. During a pointer
// drag the thumb must stay under the finger, even when the next line is
// clipped. Reveal the whole group on keyboard focus or after release.
let fieldOffset
function revealField(e){
  const slider=e.currentTarget
  if(e.type==='focus'&&!slider.matches(':focus-visible'))return
  keepFieldVisible(slider)
}
function keepFieldVisible(slider){
  requestAnimationFrame(()=>{
    const area=$('fieldAtmosphere'),list=area.parentElement,active=document.activeElement
    if(page!=='plan'||area.matches(':active'))return
    // Zooming the chart can blur the range. Follow the last observation
    // across a rotation only while the pilot has left the list in place.
    if(slider?active!==slider:list.scrollTop!==fieldOffset)return
    const box=list.getBoundingClientRect(),head=$('weather').labels[0].getBoundingClientRect().top
    const values=$('fieldConditions').getBoundingClientRect()
    if(!area.contains(active)){
      if(active!==document.body&&active!==$('map'))return
      if(Math.abs(head-box.top)>values.height)return
    }
    // Keep both runway wind controls together when the taller layout
    // accommodates them. A short landscape viewport prioritises QNH/ISA.
    const wind=$('crosswind').getBoundingClientRect().bottom
    const bottom=wind-head+4<=box.height?wind:values.bottom
    if(bottom-head+4<=box.height){
      if(head<box.top+2||bottom>box.bottom-2)
        list.scrollTop+=head-box.top-Math.min(10,(box.height-(bottom-head))/2)
    }else if(area.contains(active)){
      if(area.clientHeight+24<=box.height)area.scrollIntoView({block:'nearest'})
      else active.scrollIntoView({block:'center'})
    }
    fieldOffset=list.scrollTop
  })
}
window.addEventListener('resize',()=>{
  if(page==='plan')keepFieldVisible()
})
for(const id of ['qnh','isaOffset']){
  const slider=$(id)
  slider.addEventListener('focus',revealField)
  slider.addEventListener('change',revealField)
  slider.addEventListener('pointerup',revealField)
}
function reportField(){
  const p=flightPlan($('stage').value)
  const info=fieldConditions(p.region,Number($('qnh').value),Number($('isaOffset').value))
  $('fieldTemp').textContent=Math.round(info.celsius)+' °C'
  $('fieldPA').textContent=Math.round(info.pressureAltitude*feet)+' ft'
  $('fieldDA').textContent=Math.round(info.densityAltitude*feet)+' ft'
}
$('isaOffset').oninput=()=>{
  reportField()
  const delta=Number($('isaOffset').value)
  $('isaValue').textContent=(delta>0?'+':'')+delta+' °C'
}
$('qnh').oninput=()=>{
  $('qnhValue').textContent=$('qnh').value+' hPa'
  reportField()
}
$('gust').oninput=()=>$('gustValue').textContent=Number($('gust').value)?$('gust').value+' kt':'关闭'
$('shear').oninput=()=>{
  const n=Number($('shear').value)
  $('shearValue').textContent=n?(n>0?'增加逆风 ':'增加顺风 ')+Math.abs(n)+' kt':'无风差'
}
const alongLabel=n=>(n<0?'顺风 ':'逆风 ')+Math.abs(n)+' kt'
$('wind').oninput=()=>$('windSpeed').textContent=alongLabel(Number($('wind').value))
$('crossShear').oninput=()=>{
  const n=Number($('crossShear').value)
  $('crossShearValue').textContent=n?(n>0?'向右增加 ':'向左增加 ')+Math.abs(n)+' kt':'无风差'
}
$('crosswind').oninput=()=>{
  const n=Number($('crosswind').value)
  $('crossSpeed').textContent=(n>0?'从左吹来 ':n<0?'从右吹来 ':'')+Math.abs(n)+' kt'
}
function windPreview(){
  drawWindProfile($('windProfile'),flightPlan($('stage').value).region,key=>Number($(key).value))
}
for(const key of ['wind','crosswind','shear','crossShear'])$(key).addEventListener('input',windPreview)
function map(){
  windPreview()
  reportField()
  const p=flightPlan($('stage').value)
  $('lessonLabel').hidden=$('lesson').hidden=!p.descent
  $('routePlan').hidden=!p.route
  $('standLabel').hidden=$('standChoice').hidden=!p.full
  const labels=planLabels(p)
  const airports=document.querySelectorAll('.itinerary>div')
  for(const [i,el] of airports.entries()){
    const [code,name]=labels[i]
    el.innerHTML=code+' <small>'+name+(p.route?' · '+(i?scenarios.final.region.runway+' · 到达':p.region.runway+' · 出发'):p.full?' · '+p.region.runway+(i?' · 返回':' · 出发'):'')+'</small>'
  }
  const model=$('planModel').value
  $('planPaint').textContent=paintFor(fleet,model).name
  showMap({...p,model,s:p.full?stands[Number($('standChoice').value)].s:p.s}).catch(()=>message('卫星图不可用'))
}
$('planModel').onchange=$('standChoice').onchange=map
$('stage').onchange=()=>{
  $('weather').value=({cruise:'sunset',final:'night'})[$('stage').value]||'day'
  map()
}
$('accept').onclick=()=>{
  fleet.model=$('planModel').value
  persistFleet()
  config.stand=Number($('standChoice').value)
  config.lesson=$('lesson').value
  config.route=$('stage').value==='haneda'
  config.id=config.route?'circuit':$('stage').value
  config.routeStart=$('routeStart').value
  config.weather=$('weather').value
  config.isaOffset=Number($('isaOffset').value)
  config.qnh=Number($('qnh').value)
  config.gust=Number($('gust').value)
  config.crossShear=Number($('crossShear').value)
  config.shear=Number($('shear').value)
  config.wind=Number($('wind').value)
  config.crosswind=Number($('crosswind').value)
  store('settings',config)
  navigate('home')
}
const logFlight=flightLogger(logs,()=>store('history',logs))
function weatherForm(settings){
  $('weather').value=settings.weather
  for(const key of ['isaOffset','qnh','shear','crossShear','gust','wind','crosswind']){
    $(key).value=settings[key]??(key==='qnh'?1013:0)
    $(key).oninput()
  }
  windPreview()
}
function history(){
  $('history').replaceChildren()
  if(!logs.length)$('history').textContent='还没有飞行记录。结束飞行后会保存最近 30 次摘要。'
  for(const l of logs){
    const p=document.createElement('p'),b=document.createElement('b')
    b.textContent=l.name+'　'+l.result
    p.append(b,document.createElement('br'),l.date,document.createElement('br'),l.seconds+' 秒 · '+l.distance+' km · 最高 '+l.height+' ft')
    if(l.details)p.append(document.createElement('br'),l.details)
    if(l.aircraft)p.append(document.createElement('br'),l.aircraft)
    if(l.conditions){
      const c=l.conditions,button=document.createElement('button')
      const signed=n=>n>0?'+'+n:n
      const report=weatherNames[c.weather][0]+' · QNH '+c.qnh+' · ΔISA '+signed(c.isaOffset)+' °C'
      const wind=alongLabel(c.wind)+' · 侧风 '+signed(c.crosswind)+' · 风差 '+signed(c.shear)+' kt'+(c.crossShear?' · 侧风差 '+signed(c.crossShear)+' kt':'')+(c.gust?' · 阵风 '+c.gust+' kt':'')
      button.textContent='将天气带入飞行计划　›'
      button.onclick=()=>{
        navigate('plan')
        weatherForm(c)
      }
      p.append(document.createElement('br'),report,document.createElement('br'),wind,button)
    }
    if(l.track){
      const link=document.createElement('button')
      link.textContent='航迹回放　›'
      link.onclick=()=>replay.open(l)
      p.append(link)
    }
    $('history').append(p)
    if(l.rollout)$('history').append(rolloutPanel(l.rollout))
  }
}
function navigate(next,stage) {
  if(busy)return
  replay.close()
  if(next==='hangar')return begin({hangar:true})
  if(page==='flight')logFlight(a)
  cancelAnimationFrame(frameID)
  input.set(false)
  audio.update(a,false)
  render?.clear()
  world=null
  show(next)
  summary()
  if(next==='plan'){
    // Restore the committed aircraft only on entry. Refreshing Home or
    // toggling sound while planning must leave the pending choice intact.
    $('planModel').value=fleet.model
    $('stage').value=stage??(config.route?'haneda':config.id)
    $('routeStart').value=config.routeStart||'auto'
    $('standChoice').value=config.stand
    $('lesson').value=config.lesson
    weatherForm(config)
    map()
    fieldOffset=undefined
    $('plan').querySelector('.sidebar').scrollTop=0
  }
  if(next==='record')history()
}
function show(next) {
  pointers.change()
  glassTouch.clear()
  station.end()
  closePause()
  trackPanel.reset()
  if(next!=='plan')showMap.clear?.()
  if(survey.active)survey.leave()
  guide.close()
  walk=null
  $('servicePanel').hidden=$('paCaption').hidden=true
  app.classList.remove('walking','onboard','touchDeck')
  $('walkPanel').hidden=true
  if(next!=='flight'&&next!=='hangar'){
    cancelAnimationFrame(recoveryID)
    graphicsStatus.hidden=true
  }else graphicsStatus.hidden=!contextLost
  input.suspend(!graphicsStatus.hidden)
  page=app.dataset.page=next
  showroom.show(page==='hangar')
  app.classList.remove('clean')
  document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==page)
  document.querySelectorAll('nav button').forEach(btn=>btn.classList.toggle('current',btn.dataset.page===page||(page==='plan'&&btn.dataset.page==='home')))
  document.querySelector('header').hidden=page==='flight'
  $('landing').hidden=['flight','hangar','plan'].includes(page)
  $('source').hidden=!['plan','flight'].includes(page)
  $('deck').hidden=$('rain').hidden=true
  deckKeys.hide()
  $('notice').hidden=true
}
document.querySelectorAll('button[data-page]').forEach(btn=>btn.onclick=()=>navigate(btn.dataset.page))

function dismissInspectIntro(){
  // The first actual reading replaces this one-time hint. Keep aircraft
  // messages, even when they arrive while inspecting a control.
  if($('notice').textContent.startsWith('只读已开启'))$('notice').hidden=true
}
$('deckHits').addEventListener('pointerdown',dismissInspectIntro,true)
$('deckHits').addEventListener('focusin',dismissInspectIntro)
function inspectDeck(active){
  if(!active)dismissInspectIntro()
  glassTouch.clear()
  if(active)deckKeys.cancelDrags()
  $('inspectDeck').textContent=active?'只读':'说明'
  $('inspectDeck').classList.toggle('current',active)
  $('inspectDeck').setAttribute('aria-pressed',String(active))
  $('deckHits').classList.toggle('inspecting',active)
}
$('inspectDeck').onclick=()=>{
  const active=!$('deckHits').classList.contains('inspecting')
  inspectDeck(active)
  if(active)message(config.mobile?'只读已开启 · 轻点看说明，拖动平移，双指缩放，飞行继续':'只读已开启 · 点驾驶舱部件只看说明，飞行继续')
}
let previousSeat='wide'
function focusDisplay(screen){
  if(page!=='flight'||busy||paused||walk||view!=='cockpit'||seat==='passenger')return
  const target=({attitude:'standby',compass:'standby',cdu:'fmc'})[screen]||screen
  if(['pilot','wide','modes','power','left','right','radios'].includes(seat))previousSeat=seat
  chooseSeat(seat===target?previousSeat:target)
  hud()
}
function chooseSeat(id){
  pointers.change()
  glassTouch.clear()
  seat=app.dataset.seat=id
  $('flight').classList.toggle('guidanceRight',guidanceOnRight(view,id,a.region))
  if(['pilot','wide'].includes(id))previousSeat=id
  const guest=id==='passenger'
  if(guest||view!=='cockpit'||page!=='flight')inspectDeck(false)
  $('inspectDeck').hidden=guest
  deck.select(guest?'pilot':id)
  deck.guest=null
  $('servicePanel').hidden=!guest
  $('deckHits').hidden=view!=='cockpit'||page==='hangar'||guest
  if(page==='flight'&&view==='cockpit'&&!guest)station.begin()
  else station.end()
  if(guest){
    deckKeys.hide()
    services.open(a)
  }
  $('camera').textContent=guest?'客舱观察':names[view]
  const close=!['pilot','wide'].includes(id)
  const touchDeck=config.mobile&&view==='cockpit'&&page==='flight'&&!close
  if(close||touchDeck!==app.classList.contains('touchDeck'))input.releaseButtons()
  app.classList.toggle('touchDeck',touchDeck)
  placeNotice()
  app.classList.toggle('focused',close)
  placeDeckMessages()
  selectSeatButton(id)
}
// The page can go into the background while the first cabin, airport or
// flight is loading. Apply that pause after the new controls are ready,
// even if the player has already switched back to the tab.
function finishLoading(){
  busy=false
  if(!pauseAfterLoad)return
  pauseAfterLoad=false
  if(page==='flight'&&!paused)pause(true)
}
async function visitSeat(id){
  if(busy||paused||view!=='cockpit'||page!=='flight')return
  if(id==='passenger'){
    busy=true
    $('loading').hidden=false
    try{
      await render.prepareCabin(a)
      if(a.ended)return
      chooseSeat(id)
    }catch(error){console.error(error);message('客舱加载失败');return}
    finally{$('loading').hidden=true;finishLoading()}
  }else chooseSeat(id)
  hud()
}
const selectSeatButton=seatStrip($('seats'),visitSeat)
function setView(next) {
  inspectDeck(false)
  deckKeys.cancelDrags()
  view=next
  updatePerspective()
  delete $('scene').dataset.camera
  $('seats').hidden=view!=='cockpit'||page==='hangar'
  chooseSeat(page==='hangar'?'wide':'pilot')
  document.querySelectorAll('[data-camera]').forEach(btn=>btn.classList.toggle('current',btn.dataset.camera===view))
  render.resetOrbit(page==='hangar',next,analysis,a.region)
  if(view==='cockpit')display(a)
  if(page==='hangar'&&!busy)redrawHangar()
}
function updatePerspective(){
  const first=walk?walk.first:view==='cockpit'
  app.dataset.perspective=first?'first':'third'
  for(const id of ['perspective','person']){
    const button=$(id)
    button.textContent=first?'第一人称':'第三人称'
    button.title='切换到'+(first?'第三人称':'第一人称')+'（V）'
  }
  $('worldPerspective').textContent=first?'第三人称':'第一人称'
}
function togglePerspective(){
  if(busy||paused||guide.open)return
  if(survey.active)toggleWorld()
  if(walk){
    walk.follow=false
    walk.first=!walk.first
    if(walk.ride)walk.ride.first=walk.first
    updatePerspective()
  }else{
    if(analysis){
      analysis=false
      $('details').hidden=true
      $('aero').classList.remove('current')
    }
    setView(view==='cockpit'?'external':'cockpit')
  }
  if(page==='flight')hud()
}
$('perspective').onclick=$('worldPerspective').onclick=togglePerspective
document.addEventListener('keydown',e=>{
  if(page!=='hangar'||e.code!=='KeyV'||e.repeat||e.ctrlKey||e.altKey||e.metaKey||
    e.target.closest?.('input,textarea,select,[contenteditable]'))return
  e.preventDefault()
  togglePerspective()
})
function redrawHangar() {
  if(page!=='hangar'||busy)return
  cancelAnimationFrame(frameID)
  frameID=requestAnimationFrame(tick)
}
// A paused flight has no animation loop to notice the new aspect.
// Repaint only the frozen view. Do not advance controls, sound or time.
function resizeStillView(){
  if(contextLost)return
  if(page!=='flight'||!paused||busy||!world)return redrawHangar()
  cancelAnimationFrame(frameID)
  frameID=requestAnimationFrame(function redraw(){
    if(contextLost||page!=='flight'||!paused||busy||!world)return
    if(!render.available()){
      frameID=requestAnimationFrame(redraw)
      return
    }
    render.frame(a,view,analysis&&$('lines').checked,false,analysis&&$('vectors').checked,walk)
    deckKeys.hide()
  })
}
function invalidateDeck(){
  // Refitting the active seat changes the picking map, even when the
  // player never changed stations. Retire any held contacts as well.
  if(page==='flight'&&!busy&&!paused&&!walk&&!survey.active&&view==='cockpit'&&seat!=='passenger'){
    pointers.change()
    glassTouch.clear()
    station.begin()
  }
}
window.addEventListener('resize',()=>{
  invalidateDeck()
  resizeStillView()
})
stage.addEventListener('webglcontextlost',event=>{
  event.preventDefault()
  contextLost=true
  cancelAnimationFrame(recoveryID)
  graphicsStatus.textContent='图形设备中断，等待恢复…'
  graphicsStatus.hidden=page!=='flight'&&page!=='hangar'
  input.suspend(!graphicsStatus.hidden)
  audio.update(a,false)
  invalidateDeck()
  deckKeys.hide()
})
stage.addEventListener('webglcontextrestored',()=>{
  contextLost=false
  if(!graphicsStatus.hidden){
    graphicsStatus.textContent='正在恢复三维画面…'
    // Also poll a paused flight or static view without advancing its clock.
    recoveryID=requestAnimationFrame(function presented(){
      if(!render.needsRepaint&&(page==='hangar'||render.frameComplete())){
        graphicsStatus.hidden=true
        input.suspend(false)
        lastTime=performance.now()
      }else recoveryID=requestAnimationFrame(presented)
    })
  }
  invalidateDeck()
  // Three.js restores its state in this event. Defer drawing to the next
  // animation frame, including a paused cockpit and the static hangar.
  resizeStillView()
})
document.querySelectorAll('[data-camera]').forEach(btn=>btn.onclick=()=>setView(btn.dataset.camera))
function rain() {
  if(rain.ready)return
  const el=document.createElement('canvas')
  el.width=1440;el.height=840
  paintRain(el)
  deck.rain(el)
  rain.ready=true
}

async function begin({hangar=false,practice=false,explore=false,boarding=false,terminal=false,taxiStart=false,quickStart=false}={}) {
  if(busy)return
  busy=true
  closePause()
  cancelAnimationFrame(frameID)
  input.set(false)
  audio.update(a,false)
  if(page==='flight')logFlight(a)
  const loading=$('loading')
  loading.hidden=false
  // A warm start reuses the HUD across flights. Remove the old stand and
  // arrival actions before the new aircraft's textures are decoded.
  for(const id of ['departurePanel','landingCoach','journeyPanel','trimBar','cueLine'])$(id).hidden=true
  deckKeys.hide()
  if(hangar){
    loading.dataset.hangar=fleet.model
    loading.style.setProperty('--preview',$('landing').style.getPropertyValue('--apron'))
    loading.textContent='正在装载机库 · '+airliners[fleet.model]+' · '+paintFor(fleet).name
  }
  try{
    if(hangar){
      // Let the newly selected aircraft and livery reach the screen before
      // decoding meshes or compiling a fresh set of shaders.
      await new Promise(done=>requestAnimationFrame(()=>setTimeout(done,0)))
    }else if(config.audio)audio.unlock()
    const id=boarding?(scenarios[config.id].region.id==='tokyo'?'circuitJP':'circuit'):config.id
    const launched=launchFlight({...config,id,model:fleet.model},{hangar,practice,explore,taxiStart,quickStart})
    const weather=launched.weather
    a=launched.a
    a.launch.boarding=boarding
    a.launch.terminal=terminal
    a.livery=await showroom.ready(paintFor(fleet))
    a.aircraft=airliners[fleet.model]+' · '+a.livery.name
    const isAirbus=a.model==='a380'
    $('a380Note').hidden=!isAirbus
    for(const [label,original] of keyLabels)label.textContent=cockpitText(a,original)
    if(!hangar)recordStep(a)
    if(hangar){a.flaps=a.flapTarget=0}
    show(hangar?'hangar':'flight')
    if(!deck){
      const [finishes]=await Promise.all([loadFinishes(),cabin.ready,$('panel').decode()])
      deck=flightdeck($('gauges'),$('panel'),$('cabin'),deckKeys,finishes)
    }
    render??=renderer($('scene'),deck)
    world=await render.open(a,weather,config.quality,hangar)
    sampleSurface(a,world.surface)
    if(a.wet)rain()
    analysis=false
    setPaused(false)
    ratio=1
    $('readout').replaceChildren()
    $('cueLine').hidden=true
    $('speed').textContent='1×'
    $('aero').classList.remove('current')
    $('details').hidden=true
    $('touch').hidden=!config.mobile
    setView(hangar?'external':practice||a.route?'cockpit':config.view)
    input.set(!hangar)
    stats=analysisPanel($('stats'),$('trend'))
    advance=clock()
    if(a.route&&!boarding&&a.launch.routeStart!=='walk'){
      if(a.launch.routeStart==='auto'){
        const reason=command(a,'journey')
        if(reason)message(reason)
      }
    }else if(explore||a.full&&!taxiStart)await enterWalk(terminal?'curb':boarding?'gate':a.full?'stairs':'apron')
    // A new flight can start on the same page just after taxi-in. Publish
    // its own guidance before dropping the loading screen, even while
    // the first 3D frame is still waiting for a graphics submission.
    if(!hangar&&!walk)flightGuidance()
    lastTime=performance.now()
    lastUI=0
    if(hangar)tick(performance.now())
    else frameID=requestAnimationFrame(tick)
  }catch(e){
    console.error(e)
    render?.clear()
    world=null
    show('home')
    message('无法启动三维场景，请确认已开启 WebGL 2 和硬件加速。')
  }finally{
    loading.hidden=true
    if(hangar){
      delete loading.dataset.hangar
      loading.style.removeProperty('--preview')
      loading.textContent='准备地景…'
    }
    finishLoading()
  }
}
async function enterWalk(place){
  await render.prepareWalk(a)
  if(!secureAircraft(a))throw Error('无法完成停机程序')
  walk=walkState(a,place)
  $('terminalMap').hidden=!a.full||!atStand(a)
  for(const name of ['gate','bridge','entrance']){
    document.querySelector('[data-place="'+name+'"]').hidden=!a.full||!atStand(a)
  }
  if(a.full&&place==='flightdeck'&&(a.launch.boarding||a.launch.taxiStart||a.ground.afterLanding)&&atStand(a)){
    walk.jetway=true
    walk.boardTime=72
  }
  walk.first=true
  showWalker()
  if(a.ground.afterLanding&&secured(a)&&!a.ground.serviced){
    beginTurn()
    walk.turn.autoExit=place==='flightdeck'
  }
  else if(place==='flightdeck')interiorRoute(walk,false)
  if(place==='door'&&!walk.turn)walk.auto={target:footX-.92,up:false}
  hud()
}
const groundHelp=$('walkHelp').textContent
function showWalker(){
  const airborne=!!walk.onboard
  clearTimeout(noticeTimer)
  $('notice').hidden=true
  app.classList.toggle('onboard',airborne)
  $('returnSeat').hidden=$('cabinFlight').hidden=!airborne
  $('walkHelp').textContent=airborne?'飞机以 1× 继续飞行。WASD 步行，拖动环顾，V 切换人称，O 打开世界视角。点「走去主舱」会沿过道走到内梯并下楼，可随时接管。按 E 自动走回驾驶舱，抵达后再按 E 入座。按 J 可立即回座。':groundHelp
  if(airborne){
    $('terminalMap').hidden=true
    trackPanel.close()
    $('speed').textContent='1×'
    ratio=1
  }
  setPaused(false)
  analysis=false
  $('walkPanel').hidden=false
  $('details').hidden=true
  $('walkPad').hidden=!config.mobile
  app.classList.add('walking')
  app.classList.remove('clean')
  walkBar.reset()
  $('aero').classList.remove('current')
  deckKeys.hide()
  setView('walk')
  input.set(true,true)
  audio.update(a,false)
}
async function leave(){
  if(busy||walk||page!=='flight'||survey.active)return
  const airborne=!a.grounded&&!a.ended
  if(airborne&&paused)return
  if(!airborne&&!canLeave(a)){message(a.full?'收油停稳、设置驻车后可停机离座':'飞机停稳、收油并放下起落架后可离座');return}
  busy=true
  if(paused)closePause()
  cancelAnimationFrame(frameID)
  input.set(false)
  $('loading').hidden=false
  try{
    if(airborne){
      await render.prepareOnboard(a)
      const transfer=leaveInFlight(a)
      if(transfer.error){message(transfer.error);input.set(true);return}
      walk=transfer.walk
      showWalker()
      hud()
    }else await enterWalk(a.full||a.model==='a380'?'flightdeck':'door')
  }catch(e){
    console.error(e)
    if(walk?.onboard)resumeFlying()
    if(paused)openPause(a,walk)
    message('步行场景加载失败')
    input.set(!paused)
  }finally{
    $('loading').hidden=true
    finishLoading()
    lastTime=performance.now()
    if(!paused)frameID=requestAnimationFrame(tick)
  }
}
function resumeFlying(reason){
  if(!walk?.onboard)return
  const relief=walk.control==='relief'
  returnToFlight(a,walk)
  walk=null
  app.classList.remove('walking','onboard','clean')
  $('walkPanel').hidden=$('cabinFlight').hidden=$('returnSeat').hidden=true
  $('touch').hidden=!config.mobile
  input.set(!paused)
  setView('cockpit')
  if(!a.ended)message(reason||(relief?'已回座 · 手动操纵':a.journey?.auto?'已回座 · 全程辅助继续':'已回座 · 自动驾驶继续'))
  lastUI=0
  hud()
}
function beginTurn(){
  const turn=walk.savedTurn??startTurn(a)
  if(!turn)return
  walk.auto=null
  walk.spotter=walk.follow=false
  walk.turn=turn
  turn.paused=false
}
function leaveTurn(){
  if(walk.turn.transfer?.stage==='done'){
    walk.savedTurn=null
    if(a.ground.afterLanding)a.ground.serviced=true
  }else walk.savedTurn=walk.turn
  const resume=walk.turn.autoExit&&walk.zone==='upper'
  walk.turn.autoExit=false
  walk.turn=null
  if(resume)interiorRoute(walk,false)
  else if(!a.full&&walk.zone==='cabin')walk.auto={target:footX-.92,up:false}
  hud()
}
function walkInteract(){
  if(!walk||paused)return
  if(walk.turn){leaveTurn();return}
  if(walk.follow||walk.spotter){walk.spotter=walk.follow=false;hud();return}
  if(interact(walk,a)){
    if(walk.onboard){resumeFlying();return}
    if(a.full)a.launch.boarding=walk.jetway
    endCabinService(a)
    walk=null
    app.classList.remove('walking')
    $('walkPanel').hidden=true
    if(parkedResult(a))continueTaxi(a)
    input.set(true)
    ratio=1
    $('speed').textContent='1×'
    $('touch').hidden=!config.mobile
    setView('cockpit')
  }
  hud()
}
function advice(){
  if(a.warning)return a.warning+' · 检查姿态与空速'
  if(a.air.stall&&!a.grounded)return '迎角过大 · 推杆降低机头'
  if(a.system.bus&&a.terrainRisk)return a.terrainRisk.urgent?'地形警告 · 拉起':'前方地形 · 检查离地高度'
  const occupied=a.system.bus&&blockedApproach(a)
  if(occupied)return '跑道占用 · '+occupied.id+' · 复飞'
  if(a.system.bus&&a.grounded&&a.taxiConflict)return '滑行冲突 · '+a.taxiConflict+' · 检查周围交通'
  if(a.system.instruments.speedWarning)return a.system.instruments.speedWarning.startsWith('FLAP')?'襟翼超速 · 检查空速与构型':'起落架超速 · 检查空速与构型'
  if(a.system.brakeReason&&a.time<a.system.brakeUntil)return '减速板指令取消 · '+a.system.brakeReason
  if(!a.grounded&&a.system.spoiler>.005&&!a.system.hyd)return '液压不足 · 减速板未收回'
  if(!config.assist&&!a.practice)return ''
  if(a.journey?.note)return a.journey.note
  if(a.ground.guide)return '沿黄线滑往 '+(a.ground.afterLanding?'机位 P'+(a.ground.stand+1):a.region.runway)+' · 余 '+Math.round(a.ground.remaining)+' m'
  if(a.journey?.auto&&!a.ground.tug)return a.grounded?
    a.touch?'自动制动 · 即将脱离跑道':a.ground.sequence?'顺序启动四台发动机 · 可用 '+rateLimit(a)+'× 加速':a.ground.taxi?'准备滑行 · 经 A1 进入 '+a.region.runway:'监控起飞速度 · 自动抬轮':
    a.ap.mode==='APP'?cues(a,config.mobile):a.route?'香港 → 东京羽田　·　X 手动接管':'本场绕飞  ·  '+a.region.airport+'  '+a.region.runway+'  ·  X 手动接管'
  if(a.route&&!a.grounded&&!a.journey?.auto){
    const cue=climbCue(a)
    if(cue)return cue
  }
  if(a.route&&!a.grounded&&a.route.remaining>58000&&!a.air.stall)
    return '飞往羽田　·　目标航迹 '+(Math.round(a.route.course)%360)+'°T　·　'+(a.route.toFix<280000?'准备进近':'巡航目标 FL350')
  const cue=departureCue(a,config.mobile)||cues(a,config.mobile)||climbCue(a)
  if(cue)return cue
  if(a.time<8)return '← → 转弯　·　↓ ↑ 调整俯仰　·　C 切换机位'
  return ''
}
function hud(){
  trackPanel.draw(a,world?.tiles,analysis||paused||walk||page!=='flight')
  showPA($('paCaption'),a,page==='flight'&&!paused)
  if(seat==='passenger'&&!walk)services.draw(a)
  const airborne=!a.grounded&&!a.ended
  $('leave').hidden=!!walk||!airborne&&!canLeave(a)
  $('leave').textContent=airborne?'起身去客舱':a.system.idle.some(Boolean)?'停机离座':'离座'
  $('leave').title=airborne?'J 起身步行 · 保持自动驾驶或由副驾驶临时代飞':'停稳后按 J 离座'
  if(walk){
    const turn=walk.turn
    $('walkRow').classList.toggle('turning',!!turn)
    $('ownTurn').hidden=!!turn||walk.onboard||!secured(a)
    $('ownTurn').textContent=walk.savedTurn?'继续本机接机':a.ground.afterLanding?'本机接机':'本机接机演练'
    $('turnView').hidden=!turn
    $('turnPause').hidden=!turn||turn.transfer?.stage==='done'
    if(turn){
      $('turnView').textContent=turnViews[(turn.angle+1)%turnViews.length]
      $('turnPause').textContent=turn.paused?'继续接机':'暂停接机'
    }
    $('walkCabin').hidden=!walk.onboard||walk.zone==='cabin'||!!walk.auto
    const inside=walk.zone==='terminal'
    const traffic=!walk.onboard&&Math.abs(a.x)>230&&trackedJet(a)
    if(!traffic)walk.spotter=false
    const inbound=taxiingArrival(a)
    const bus=walk.spotter&&traffic.transfer
    $('busView').hidden=!bus
    if(bus)$('busView').textContent=['近看摆渡车','查看车尾','近看客梯','机位全景'][bus.camera]
    else if(inbound?.transfer)inbound.transfer.camera=0
    const stairs=walk.spotter&&transferAction(traffic)
    $('stairsAction').hidden=!stairs
    if(stairs)$('stairsAction').textContent=stairs
    const actionLabel=walk.spotter&&serviceAction(traffic)
    $('bagAction').hidden=!actionLabel
    if(actionLabel)$('bagAction').textContent=actionLabel
    $('bayFollow').hidden=!walk.spotter||!inbound||!a.taxiTraffic.some(t=>!t.clear)
    $('bayFollow').textContent=inbound?.watch?'跟拍离场':'跟拍入位'
    $('arrivalDrill').hidden=!walk.spotter||!canRequestArrival(world.barriers,a)
    const drill=walk.spotter&&drillTarget(a)
    $('rejectDrill').hidden=!canDrill(drill)
    $('rejectDrill').textContent=drill?.drill?'取消中断':'中断演练'
    $('rejectDrill').setAttribute('aria-pressed',String(!!drill?.drill))
    $('spotter').hidden=!traffic
    $('spotter').textContent=walk.spotter?'停止跟拍':'离场跟拍'
    $('spotter').classList.toggle('current',!!walk.spotter)
    const subject=!inside&&walk.jetway&&trackingView(walk.boardTime,walk.distance)
    if(!subject)walk.follow=false
    $('followGuest').hidden=!subject
    $('followGuest').textContent=walk.follow?'返回步行':'跟拍旅客'
    $('followGuest').classList.toggle('current',!!walk.follow)
    $('where').textContent=walk.follow?'廊桥跟拍':({gate:'登机口 G0'+(a.ground.stand+1),bridge:'登机廊桥',entrance:'航站楼入口',upper:a.model==='a380'?'上层客舱':'上层商务舱',internal:'内楼梯',cabin:'主客舱',stairs:'登机梯',hall:'候机厅',apron:'机场地面'})[walk.zone]
    $('reboard').hidden=inside||!walk.jetway||a.ground.afterLanding
    const action=walkAction(walk)
    $('meters').textContent=!walk.auto&&walk.jetway&&['gate','bridge','entrance'].includes(walk.zone)?
      (a.ground.afterLanding?'已抵达':'已登机 '+boardingCount(walk.boardTime)+' / '+passengerCount):walkGuidance(walk,action)
    const finished=a.journey?.phase==='done'
    $('completion').hidden=!finished
    if(finished){
      $('completion').textContent='航程完成　'+a.region.airport+' · P'+(a.ground.stand+1)+'　'+Math.floor(a.time/60)+' 分钟　接地 '+Math.round(a.landing.rate*feet*60)+' ft/min'
      logFlight(a)
    }
    $('walkHint').textContent=walk.follow?'滚轮调整距离　移动或拖动返回步行':walk.auto?'自动步行中 · 用方向键或拖动视角接管':'WASD 移动　Shift 快走　拖动环顾　V 切换人称'
    const notice=$('terminalNotice')
    notice.hidden=!inside||!walk.notice||walk.time>=walk.noticeUntil
    if(!notice.hidden)notice.textContent=walk.notice
    if(inside){
      $('where').textContent=terminalLabel(walk)
      $('meters').textContent=deckNames[walk.level]
      $('walkHint').textContent=(walk.auto?.terminal?'前往'+stops[walk.auto.terminal][4]+' · 移动接管':'WASD 移动　拖动环顾')+'　M 地图'
    }
    if(walk.onboard){
      const door=cockpitDoorZ(walk.wide)
      if(walk.zone==='upper'&&walk.z<door+.05)$('where').textContent='驾驶舱'
      if(!walk.auto&&walk.zone==='upper')$('meters').textContent='舱门 '+Math.round(Math.hypot(walk.x,walk.z-door))+' m'
      $('cabinFlight').textContent=cabinReadout(a,walk)
      const atFork=walk.wide&&walk.zone==='upper'&&walk.z>door+1.5&&walk.z<-26.8&&Math.abs(walk.x)<.8
      $('walkHint').textContent=walk.auto?'自动步行中 · 移动或拖动接管':atFork?'向左或向右进入侧过道　J 回座':'WASD 行走　拖动环顾　V 切换人称　J 回座'
    }
    const pos=walk.zone==='apron'&&worldPoint(a,walk.x,walk.z)
    const atRoad=pos&&Math.abs(Math.abs(pos.x)-553)<15&&pos.z< -68&&pos.z> -887
    const atSock=pos&&Math.abs(Math.abs(pos.x)-79)<16&&Math.abs(Math.min(-pos.z,a.region.length+pos.z)-338)<16
    if(atSock)$('where').textContent='风向袋'
    if(atRoad)$('where').textContent='地勤道'
    if(walk.spotter){
      $('where').textContent=traffic.id
      const state=traffic===inbound?bayStatus(traffic):
        traffic.exit?(traffic.blocked?'等待避让':'脱离 '+traffic.exit.id):
        traffic.phase==='entry'&&traffic.blocked?'暂停进入':trafficPhase[traffic.phase]
      $('meters').textContent=(traffic.drill?'演练 · ':'')+state+' · '+Math.round(traffic.speed*1.94384)+' kt'
      $('walkHint').textContent='移动或拖动返回步行'
    }
    if(turn){
      $('where').textContent=(a.model==='a380'?'A380':'747-8')+' · P'+(a.ground.stand+1)
      $('meters').textContent=(turn.paused?'暂停 · ':'')+turnStatus(turn)
      $('walkHint').textContent=turnViews[turn.angle]+' · '+a.livery.name
      $('terminalNotice').hidden=true
    }
    walkBar.location(atRoad?'service':atSock?'windsock':walk.zone)
    audio.walk(a,page==='flight'&&!paused&&!survey.active&&graphicsStatus.hidden&&config.audio,walk,render.listenerDistance(),world.barriers)
    if(app.dataset.perspective!==(walk.first?'first':'third'))updatePerspective()
    $('walkAct').textContent=(config.mobile?'':'E　')+(turn?'返回步行':walk.follow||walk.spotter?'返回步行':action)
    return
  }
  const round=Math.round
  const fields=[['油门',round(a.throttle*100)+'%'],['IAS',round(a.air.ias)+' kt'],['ALT',round((a.h+a.region.elevation)*feet)+' ft'],['HDG',heading(a)+'°'],['俯仰',round(a.pitch*180/Math.PI)+'°']]
  $('readout').innerHTML=fields.map(([k,v])=>'<span>'+k+' <b>'+v+'</b></span>').join('')
  flightGuidance()
  if(analysis)stats(a)
  placeDeckMessages()
  deckKeys.update()
  const passenger=seat==='passenger'&&view==='cockpit'
  const seatView=passenger?cabinView(a.model,deck.guest):null
  audio.update(a,page==='flight'&&!paused&&graphicsStatus.hidden&&config.audio,passenger?'cabin':view,render?.listenerDistance(),seatView?.z??-32,seatView?.side,seatView?.upper)
}
function flightGuidance(){
  const focused=app.classList.contains('focused')
  $('gear').textContent='轮 '+(a.gear!==a.gearTarget?'⋯':a.gearTarget?'↓':'↑')
  $('flaps').textContent='襟翼 '+Math.round(a.flaps)+'°'
  landingHUD(a,analysis,focused)
  departureHUD(a,analysis||focused||paused)
  journeyHUD(a,analysis||focused||paused)
  $('trimBar').hidden=!a.direct||a.ap.cmd||analysis||focused||paused
  $('trimAngle').textContent='配平 '+(a.trim*180/Math.PI).toFixed(1)+'°'
  setCueLine($('cueLine'),focused?'':cockpitText(a,advice()))
  $('cueLine').hidden=!$('cueLine').textContent||analysis||paused
}
function restoreRate(){
  if(a.route&&ratio>rateLimit(a)){
    ratio=rateLimit(a)
    $('speed').textContent=ratio+'×'
  }
  if(a.journey?.auto)a.journey.resetRate=true
  else if(a.journey?.resetRate){
    ratio=1
    $('speed').textContent='1×'
    a.journey.resetRate=false
  }
}
// Keep the active seat, orbit, boarding route and physics clock intact. Only
// the inspection camera reads input while the world panel is open.
function toggleWorld(){
  if(page!=='flight'||busy||paused||guide.open)return
  pointers.change()
  glassTouch.clear()
  if(survey.active){
    survey.leave()
    if(!walk&&view==='cockpit'&&seat!=='passenger')station.begin()
    input.set(true,!!walk)
    lastTime=performance.now()
    lastUI=0
  }else{
    station.end()
    deckKeys.hide()
    audio.update(a,false)
    $('notice').hidden=true
    input.set(true,false,true)
    survey.enter(a,walk,world)
  }
}
$('worldFlight').onclick=$('worldWalk').onclick=toggleWorld
function step(a,axes,surface){
  advanceFlight(a,axes,surface,world.obstacles)
  recordStep(a)
}
function tick(now){
  // Never integrate an unseen stretch of flight or overwrite the first
  // recovered frame's fence while waiting for it to become visible.
  if(contextLost||!graphicsStatus.hidden&&!render.needsRepaint){
    lastTime=now
    if(page==='flight'&&!paused)frameID=requestAnimationFrame(tick)
    return
  }
  if(guide.open){
    if(!graphicsStatus.hidden&&render.needsRepaint&&render.available())
      render.frame(a,view,false,false,false,walk)
    lastTime=now
    frameID=requestAnimationFrame(tick)
    return
  }
  const dt=graphicsStatus.hidden?Math.max(0,(now-lastTime)/1000):0
  lastTime=now
  if(survey.active){
    survey.tick(dt,input.survey(),render,a,walk)
    frameID=requestAnimationFrame(tick)
    return
  }
  const hangar=page==='hangar'
  if(!paused&&walk){
    const axes=input.walk()
    if(axes.ahead||axes.across||axes.look)walk.spotter=walk.follow=false
    if(walk.onboard){
      let reason=''
      advance(dt,()=>{
        if(!reason)reason=cabinFlightStep(a,walk,axes,world)
        else if(!a.ended)step(a,{},world.surface)
      })
      if(reason)resumeFlying(reason)
      if(a.ended){logFlight(a);pause(true)}
    }else advance(dt,()=>{walkStep(walk,a,axes,1/120,world.barriers);cabinStep(a,1/120)})
  }else if(!paused&&!hangar){
    restoreRate()
    const axes={...input.read(),...deckKeys.axes()}
    const takeover=a.journey?.auto&&Object.values(axes).some(Boolean)
    const managed=a.route&&a.journey?.auto
    const limit=managed?()=>a.ended?0:a.journey.auto?rateLimit(a):1:null
    advance(dt,()=>step(a,axes,world.surface),takeover?1:ratio,limit)
    restoreRate()
    if(a.ended){logFlight(a);pause(true)}
  }
  if(view==='cockpit'&&seat!=='passenger')display(a)
  if(!contextLost&&(hangar||paused||render.available())){
    // available() polls the software device without blocking. A newly
    // requested view may still sit behind the fence from the old one.
    station.beforeFrame(render.framePending)
    render.frame(a,view,analysis&&$('lines').checked,hangar,analysis&&$('vectors').checked,walk)
    if(!hangar&&!paused)station.afterFrame(render.framePending)
  }
  if(hangar){
    $('scene').dataset.aircraft=a.model
    $('scene').dataset.paint=a.livery.id
    if(['external','profile','engine'].includes(view))showroom.snapshot($('scene'),view)
  }
  if(!hangar&&(lastUI===0||now-lastUI>=90)){hud();lastUI=now}
  if(!paused&&!hangar)frameID=requestAnimationFrame(tick)
}
// A native modal keeps Tab, screen readers and switches off live flight
// controls, including the terminal map, ground tools and cabin controls.
$('overlay').oncancel=e=>{e.preventDefault();pause(false)}
function setPaused(value){
  walkBar.close()
  if(value){
    pointers.change()
    glassTouch.clear()
  }else closePause()
  paused=value
  $('servicePanel').inert=$('seats').inert=value
}
function pause(value,keys=false){
  if(page!=='flight'||busy)return
  if(survey.active)toggleWorld()
  if(value===paused||!value&&a.ended&&!walk)return
  if(!value&&paused){
    cancelAnimationFrame(frameID)
    lastTime=performance.now()
    frameID=requestAnimationFrame(tick)
  }
  if(value){guide.close();cancelAnimationFrame(frameID);app.classList.remove('clean')}
  setPaused(value)
  input.set(!paused,!!walk)
  if(value)deckKeys.hide()
  hud()
  if(value){
    openPause(a,walk,keys)
    if(!graphicsStatus.hidden&&render.needsRepaint)resizeStillView()
  }
}
function operate(key,value){
  if(page!=='flight'||busy||paused||walk||a.ended||!graphicsStatus.hidden)return
  const msg=command(a,key,key==='control'&&config.mobile?'touch':value)
  restoreRate()
  if(msg)message(msg)
  hud()
}
$('assistLand').onclick=()=>operate(a.touch?'brake':a.ap.cmd?'manual':'assist')
$('flight').addEventListener('click',e=>{
  const data=e.target.dataset.ground
  if(!data||paused||walk)return
  const [key,value]=data.split(':')
  if(key==='stand'){
    for(let n=1;n<stands.length;n++){
      const index=(a.ground.stand+n)%stands.length
      if(canChangeStand(a,index)){operate(key,index);return}
    }
  }
  operate(key,Number(value))
})
$('continueTaxi').onclick=()=>{
  if(!parkedResult(a))return
  continueTaxi(a)
  pause(false)
}
$('goAround').onclick=()=>operate(a.touch?'reverse':'ga')
const systemKeys={KeyD:'speedBrake',KeyF:'flaps',KeyG:'gear',KeyR:'reverse',KeyB:'autobrake',KeyL:'assist',KeyM:'control',KeyT:'at',KeyK:'parking',KeyI:'idle',KeyU:'ga',KeyX:'manual'}
function onAction(code){
  if(page!=='flight'||busy)return false
  if(walk&&code==='Escape'&&walkBar.close()){
    $('walkMore').focus({preventScroll:true})
    return true
  }
  if(walk&&['KeyO','KeyH','KeyJ','KeyE','KeyM'].includes(code))walkBar.close()
  if(guide.open){
    if(code==='KeyM'||code==='Escape'){guide.close();return true}
    return false
  }
  if(!paused&&!walk&&!survey.active&&code==='Escape'&&!app.classList.contains('focused')&&trackPanel.close())return true
  if(survey.active){
    if(code==='KeyO'||code==='Escape')toggleWorld()
    else if(code==='KeyV')togglePerspective()
    else if(code==='KeyH')app.classList.toggle('clean')
    else if(code==='KeyP')pause(true)
    else return false
    return true
  }
  if(code==='KeyP'||code==='Escape'){pause(!paused);return true}
  if(paused)return false
  if(code==='KeyO'){toggleWorld();return true}
  if(code==='KeyV'||walk&&code==='KeyC'){togglePerspective();return true}
  if(walk){
    if(code==='KeyJ'&&walk.onboard){resumeFlying();return true}
    else if(code==='KeyH')app.classList.toggle('clean')
    else if(code==='KeyM')$('terminalMap').click()
    else if(code==='KeyE')walkInteract()
    else return false
    hud()
    return true
  }
  if(code==='KeyJ'){leave();return true}
  if(code==='KeyC')setView(({cockpit:'external',external:'wing',wing:'engine',engine:'side',side:'tail',tail:'terminal',terminal:'cockpit'})[view])
  else if(code==='KeyH')app.classList.toggle('clean')
  else if(code==='wide'){
    if(view!=='cockpit'){analysis=false;$('details').hidden=true;$('aero').classList.remove('current');setView('cockpit')}
    chooseSeat(seat==='pilot'?'wide':'pilot')
  }else if(systemKeys[code])operate(systemKeys[code])
  else if(code==='KeyA'){
    analysis=!analysis
    $('details').hidden=!analysis
    $('aero').classList.toggle('current',analysis)
    if(analysis||view==='external')setView('external')
  }else return false
  return true
}
$('aero').onclick=$('hideDetails').onclick=()=>onAction('KeyA')
$('pause').onclick=()=>pause(true)
$('resume').onclick=()=>pause(false)
$('camera').onclick=()=>onAction('KeyC')
$('gear').onclick=()=>onAction('KeyG')
$('flaps').onclick=()=>onAction('KeyF')
$('speed').onclick=()=>{
  if(page!=='flight'||busy||paused||walk||a.ended)return
  ratio=ratio>=rateLimit(a)?1:ratio*2
  $('speed').textContent=ratio+'×'
}
$('exit').onclick=$('quit').onclick=()=>navigate('home')
$('help').onclick=()=>pause(true,true)
$('start').onclick=()=>begin()
$('taxiStart').onclick=()=>begin({taxiStart:true})
$('circuit').onclick=()=>{
  config.id=scenarios[config.id].region.id==='tokyo'?'circuitJP':'circuit'
  begin()
}
$('terminalStart').onclick=()=>begin({boarding:true,terminal:true})
$('boarding').onclick=()=>begin({boarding:true})
$('ownTurn').onclick=()=>{
  if(!walk||walk.onboard||paused||survey.active||!secured(a))return
  beginTurn()
  hud()
}
$('turnView').onclick=()=>{
  if(!walk?.turn||paused||survey.active)return
  walk.turn.angle=(walk.turn.angle+1)%turnViews.length
  hud()
}
$('turnPause').onclick=()=>{
  if(!walk?.turn||paused||survey.active)return
  walk.turn.paused=!walk.turn.paused
  hud()
}
$('busView').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  const p=trackedJet(a)?.transfer
  if(p){p.camera=(p.camera+1)%4;hud()}
}
$('stairsAction').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  if(transferCommand(trackedJet(a)))hud()
}
$('bagAction').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  if(commandService(trackedJet(a)))hud()
}
$('bayFollow').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  const t=taxiingArrival(a)
  if(t)t.watch=!t.watch
  hud()
}
$('arrivalDrill').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  if(requestArrival(world.barriers,a))hud()
}
$('rejectDrill').onclick=()=>{
  if(!walk?.spotter||paused||survey.active)return
  const jet=drillTarget(a)
  if(!canDrill(jet))return
  jet.drill=!jet.drill
  hud()
}
$('spotter').onclick=()=>{
  if(!walk||paused||walk.onboard||survey.active||!trackedJet(a))return
  walk.auto=null
  walk.follow=false
  walk.spotter=!walk.spotter
  hud()
}
$('followGuest').onclick=()=>{
  if(!walk||paused||!walk.jetway)return
  walk.auto=null
  walk.spotter=false
  walk.follow=!walk.follow
  hud()
}
$('reboard').onclick=()=>{if(walk&&!paused){walk.boardTime=0;hud()}}
$('explore').onclick=()=>begin({explore:true})
$('leave').onclick=$('leaveAfter').onclick=leave
$('person').onclick=togglePerspective
$('walkCabin').onclick=()=>{
  if(!walk?.onboard||paused||survey.active||walk.auto||walk.zone==='cabin')return
  interiorRoute(walk,false)
  hud()
}
$('returnSeat').onclick=()=>{if(!paused&&!survey.active)resumeFlying()}
$('walkAct').onclick=walkInteract
$('walkPause').onclick=()=>pause(true)
$('walkExit').onclick=()=>navigate('home')
document.querySelectorAll('[data-place]').forEach(el=>el.onclick=()=>{
  if(!walk||paused||survey.active)return
  walk.spotter=walk.follow=false
  placeAt(a,walk,el.dataset.place)
  hud()
})
$('reset').onclick=$('restart').onclick=()=>begin(a.launch)
$('practice').onclick=$('restartFinal').onclick=()=>begin({practice:true})
$('launchHangar').onclick=()=>begin({quickStart:true})
document.addEventListener('visibilitychange',()=>{
  if(!document.hidden)return
  if(busy)pauseAfterLoad=true
  else pause(true)
})
new ResizeObserver(resizeStillView).observe(stage)
stage.onpointerdown=e=>{
  if(survey.active)return survey.down(e)
  if(paused||$('deckHits').inert)return
  stage.setPointerCapture(e.pointerId)
  if(!walk&&view==='cockpit'&&seat!=='passenger')glassTouch.start(e)
}
stage.onpointermove=e=>{
  if(survey.active)return survey.move(e)
  if(pointers.owns(e)&&stage.hasPointerCapture(e.pointerId)&&!$('deckHits').inert){
    if(walk){
      walk.auto=null
      walk.spotter=walk.follow=false
      walk.yaw+=e.movementX*.005
      walk.pitch=Math.max(-1.19,Math.min(1.18,walk.pitch-e.movementY*.004))
    }else if(seat==='passenger'&&view==='cockpit')render.turnCabin(e.movementX,e.movementY)
    else if(view==='cockpit'){
      if(!glassTouch.move(e))deck.pan(e.movementX/stage.clientWidth,e.movementY/stage.clientHeight)
    }
    else render?.drag(e.movementX,e.movementY)
    redrawHangar()
  }
}
stage.onwheel=e=>{
  if(survey.active){e.preventDefault();survey.wheel(e);return}
  if($('deckHits').inert)return
  if(walk)walk.distance=Math.max(1.63,Math.min(10,walk.distance*Math.exp(e.deltaY*.001)))
  else if(view==='cockpit'&&seat!=='passenger'){deck.zoom(Math.exp(-e.deltaY*.001));redrawHangar()}
  else if(view==='external'||view==='profile'||view==='side'||view==='tail'||view==='terminal'){render?.zoom(Math.exp(e.deltaY*.001));redrawHangar()}}
show('home')
summary()
if(app.hasAttribute('data-starting')){
  app.dataset.starting='preview'
  showroom.prepareHome().finally(()=>{
    delete app.dataset.starting
    $('loading').hidden=true
    $('loading').textContent='准备地景…'
    app.inert=false
  })
}
