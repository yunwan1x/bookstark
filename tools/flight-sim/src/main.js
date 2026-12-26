import {loadFinishes} from './render/interior-materials.js'
import { servicePanel,showPA } from './ui/service-panel.js'
import { cabinStep,endCabinService } from './sim/cabin.js'
import { canLeave,walkState,walkStep,walkAction,interiorRoute,interact,placeAt,doorZ,footX } from './sim/walk.js'
import { deckInput } from './ui/deck-input.js'
import { flightdeck } from './render/flightdeck.js'
import { command } from './sim/systems.js'
import {journeyHUD,departureHUD,departureCue,climbCue} from './ui/departure.js'
import { cues, landingHUD, landingReport } from './ui/landing.js'
import { renderer } from './render/view.js'
import { createFlight, clock, scenarios, step, parkedResult, continueTaxi, secureAircraft } from './sim/flight.js'
import { feet, knots } from './sim/aero.js'
import { instruments, analysisPanel, heading } from './ui/instruments.js'
import { controls } from './ui/input.js'
import { cabinOverview } from './ui/cabin.js'
import { planner } from './ui/map.js'
import { sound } from './ui/sound.js'
import apron from '../assets/apron.webp'
import panel from '../assets/panel.webp'

const $=id=>document.getElementById(id)
const app=$('app'), display=instruments($('gauges')), showMap=planner($('map')), audio=sound()
const cabin=cabinOverview($('cabin'))
const defaults={stand:0,lesson:'manual',id:'takeoff',weather:'day',wind:0,crosswind:0,direct:false,quality:1,view:'cockpit',assist:true,mobile:matchMedia('(pointer:coarse)').matches,audio:true}
function load(key,fallback){
  try{return JSON.parse(localStorage.getItem('flightSim.'+key))??fallback}catch{return fallback}
}
function store(key,data) {
  try{localStorage.setItem('flightSim.'+key,JSON.stringify(data))}catch{message('本次记录仅在当前窗口保留')}
}
let config={...defaults,...load('settings',{})}
if(!Object.hasOwn(scenarios,config.id))config={...defaults}
let logs=load('history',[])
if(!Array.isArray(logs))logs=[]
let deck,seat='pilot',walk=null
let a,world,render,stats,view,advance,frameID,lastTime,lastUI,noticeTimer
let page='home',paused=false,ratio=1,busy=false,analysis=false,logged=false
const input=controls($('flight'),onAction)
const services=servicePanel($('servicePanel'),operate,zone=>{deck.guest=zone;render.centerCabin()})
const deckKeys=deckInput($('deckHits'),$('deckTip'),()=>page==='flight'&&!paused&&!walk||page==='hangar'?a:null,
  message,()=>{if(!busy)hud()},()=>view==='cockpit'&&seat!=='passenger')
const names={walk:'步行',external:'外部跟随',cockpit:'机长视角',wing:'机翼视角',engine:'发动机',side:'跑道侧拍',tail:'机尾低机位',terminal:'机场观察'}
const weatherNames={day:['多云','16:20'],sunset:['黄昏','18:10'],night:['雨夜','20:40']}
const credit='<a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> · EOX IT Services GmbH · Copernicus 2016 · USGS'
$('credits').innerHTML=credit+' · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a><br>Contains modified Copernicus Sentinel data 2016. Mapzen Terrain Tiles · SRTM / GMTED2010 · NOAA'
$('credits').innerHTML+='<br>机长模型　<a href="https://mint.gg/free-3d-models/airline-pilot-character" target="_blank" rel="noopener">Mint · Airline Pilot Character</a> · CC0'
$('source').innerHTML=credit
$('landing').style.setProperty('--apron','url("'+apron+'")')
$('panel').src=panel
for(const [key,p] of Object.entries(scenarios))$('stage').add(new Option(p.name,key))

function message(text) {
  clearTimeout(noticeTimer)
  $('notice').textContent=text
  $('notice').hidden=false
  noticeTimer=setTimeout(()=>$('notice').hidden=true,4000)
}
function summary(){
  const [name,time]=weatherNames[config.weather]
  $('skyName').textContent=name
  $('clockName').textContent='◷　'+time
  const start=scenarios[config.id]
  const points=document.querySelectorAll('.places>div')
  for(const [i,point] of points.entries()){
    const jp=start.full?start.region.id==='tokyo':i===1
    point.querySelector('b').textContent=jp?'RJTT':'VHHH'
    point.querySelector('span').textContent=jp?'东京羽田':'香港国际'
  }
  $('circuit').hidden=!!start.full
  $('selected').textContent=start.name+'　·　'+(start.descent?({manual:'手动',auto:'辅助着陆',challenge:'偏航挑战'})[config.lesson]:start.h?Math.round(start.h*feet)+' ft':start.region.runway)
  $('sound').classList.toggle('muted',!config.audio)
  $('quality').value=config.quality
  $('initialView').value=config.view
  $('directControl').checked=config.direct
  $('assist').checked=config.assist
  $('mobile').checked=config.mobile
}
function settings(){
  config.quality=Number($('quality').value)
  config.view=$('initialView').value
  config.direct=$('directControl').checked
  config.assist=$('assist').checked
  config.mobile=$('mobile').checked
  store('settings',config)
}
$('settings').addEventListener('change',settings)
$('sound').onclick=()=>{
  config.audio=!config.audio
  if(config.audio)audio.unlock()
  summary()
  store('settings',config)
}
if(!document.fullscreenEnabled)$('expand').hidden=true
$('expand').onclick=async()=>{
  try{if(document.fullscreenElement)await document.exitFullscreen()
    else await app.requestFullscreen()}catch{message('当前浏览器不支持全屏')}
}
$('wind').oninput=()=>$('windSpeed').textContent=$('wind').value+' kt'
$('crosswind').oninput=()=>{
  const n=Number($('crosswind').value)
  $('crossSpeed').textContent=(n>0?'从左吹来 ':n<0?'从右吹来 ':'')+Math.abs(n)+' kt'
}
function map(){
  $('lessonLabel').hidden=$('lesson').hidden=!scenarios[$('stage').value].descent
  const p=scenarios[$('stage').value]
  $('standLabel').hidden=$('standChoice').hidden=!p.full
  const airports=document.querySelectorAll('.itinerary>div')
  for(const [i,el] of airports.entries()){
    const jp=p.full?p.region.id==='tokyo':i===1
    el.innerHTML=(jp?'RJTT <small>东京羽田 · 34L':'VHHH <small>香港国际 · 07R')+(p.full?i?' · 返回':' · 出发':'')+'</small>'
  }
  showMap(p.full?{...p,s:Number($('standChoice').value)?366:226}:p).catch(()=>message('卫星图不可用'))
}
$('standChoice').onchange=map
$('stage').onchange=()=>{
  $('weather').value=({cruise:'sunset',final:'night'})[$('stage').value]||'day'
  map()
}
$('accept').onclick=()=>{
  config.stand=Number($('standChoice').value)
  config.lesson=$('lesson').value
  config.id=$('stage').value
  config.weather=$('weather').value
  config.wind=Number($('wind').value)
  config.crosswind=Number($('crosswind').value)
  store('settings',config)
  navigate('home')
}
function logFlight(){
  if(logged||!a||a.time<1)return
  logged=true
  logs.unshift({date:new Date().toLocaleString('zh-CN'),name:a.name,seconds:Math.floor(a.time),
    height:Math.round(a.maxHeight*feet),distance:(a.distance/1000).toFixed(1),result:a.ended||(a.journey?.phase==='done'?'航程完成':a.landing?'已着陆':'结束飞行'),
    details:a.touch||a.landing?landingReport(a).stats.map(pair=>pair.join(' ')).join(' · '):''})
  logs=logs.slice(0,30)
  store('history',logs)
}
function history(){
  $('history').replaceChildren()
  if(!logs.length)$('history').textContent='还没有飞行记录。结束飞行后会保存最近 30 次摘要。'
  for(const l of logs){
    const p=document.createElement('p'),b=document.createElement('b')
    b.textContent=l.name+'　'+l.result
    p.append(b,document.createElement('br'),l.date,document.createElement('br'),l.seconds+' 秒 · '+l.distance+' km · 最高 '+l.height+' ft')
    if(l.details)p.append(document.createElement('br'),l.details)
    $('history').append(p)
  }
}
function navigate(next) {
  if(busy)return
  if(next==='hangar')return begin(true)
  if(page==='flight')logFlight()
  cancelAnimationFrame(frameID)
  input.set(false)
  audio.update(a,false)
  render?.clear()
  world=null
  show(next)
  summary()
  if(next==='plan'){
    $('stage').value=config.id
    $('standChoice').value=config.stand
    $('lesson').value=config.lesson
    $('wind').value=config.wind
    $('crosswind').value=config.crosswind
    $('crosswind').oninput()
    $('weather').value=config.weather
    $('wind').oninput()
    map()
  }
  if(next==='record')history()
}
function show(next) {
  walk=null
  $('servicePanel').hidden=$('paCaption').hidden=true
  app.classList.remove('walking')
  $('walkPanel').hidden=true
  page=app.dataset.page=next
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

function inspectDeck(active){
  $('inspectDeck').textContent=active?'只读':'说明'
  $('inspectDeck').classList.toggle('current',active)
  $('inspectDeck').setAttribute('aria-pressed',String(active))
  $('deckHits').classList.toggle('inspecting',active)
}
$('inspectDeck').onclick=()=>{
  const active=!$('deckHits').classList.contains('inspecting')
  inspectDeck(active)
  if(active)message('只读已开启 · 点驾驶舱部件只看说明，飞行继续')
  else if($('notice').textContent.startsWith('只读已开启'))$('notice').hidden=true
}
function chooseSeat(id){
  seat=app.dataset.seat=id
  const guest=id==='passenger'
  if(guest||view!=='cockpit'||page!=='flight')inspectDeck(false)
  $('inspectDeck').hidden=guest
  deck.select(guest?'pilot':id)
  deck.guest=null
  $('servicePanel').hidden=!guest
  $('deckHits').hidden=view!=='cockpit'||page==='hangar'||guest
  if(guest)services.open(a)
  $('camera').textContent=guest?'客舱观察':names[view]
  const close=!['pilot','wide'].includes(id)
  app.classList.toggle('focused',close)
  document.querySelectorAll('button[data-seat]').forEach(btn=>btn.classList.toggle('current',id===btn.dataset.seat))
}
async function visitSeat(id){
  if(busy||paused||view!=='cockpit'||page!=='flight')return
  if(id==='passenger'){
    busy=true
    $('loading').hidden=false
    try{await render.prepareCabin()}
    catch(error){console.error(error);message('客舱加载失败');return}
    finally{busy=false;$('loading').hidden=true}
    if(a.ended)return
  }
  chooseSeat(id)
  hud()
}
document.querySelectorAll('button[data-seat]').forEach(btn=>btn.onclick=()=>visitSeat(btn.dataset.seat))
function setView(next) {
  inspectDeck(false)
  view=next
  delete $('scene').dataset.camera
  $('seats').hidden=view!=='cockpit'||page==='hangar'
  chooseSeat(page==='hangar'?'wide':'pilot')
  document.querySelectorAll('[data-camera]').forEach(btn=>btn.classList.toggle('current',btn.dataset.camera===view))
  render.resetOrbit(page==='hangar',next,analysis)
  if(view==='cockpit')display(a)
  if(page==='hangar'&&!busy)redrawHangar()
}
function redrawHangar() {
  if(page!=='hangar'||busy)return
  cancelAnimationFrame(frameID)
  frameID=requestAnimationFrame(tick)
}
window.addEventListener('resize',redrawHangar)
document.querySelectorAll('[data-camera]').forEach(btn=>btn.onclick=()=>setView(btn.dataset.camera))
function rain() {
  if(rain.ready)return
  const el=document.createElement('canvas')
  el.width=1440;el.height=840
  const c=el.getContext('2d')
  for(let i=0;i<4500;i++){
    const x=Math.random()*1440,y=Math.random()*840, r=Math.random()**4*3.25+.43
    const drop=c.createRadialGradient(x+.2*r,y-.4*r,r*.02,x,y,r)
    drop.addColorStop(0,'#19253154');drop.addColorStop(.51,'#09112082')
    drop.addColorStop(.83,'#aac9e3b9');drop.addColorStop(1,'#cedcf000')
    c.save()
    c.translate(x,y)
    c.rotate((x-720)*-.0008)
    c.scale(1,1+Math.random()**4*3.2)
    c.translate(-x,-y)
    c.fillStyle=drop;c.fillRect(x-r,y-r,r*2,r*2)
    c.fillStyle='#ffe4cbd6';c.beginPath();c.arc(x+r*.27,y+r*.47,r*.32,0,Math.PI*2);c.fill()
    c.restore()
  }
  deck.rain(el)
  rain.ready=true
}

async function begin(hangar=false,practice=false,explore=false) {
  if(busy)return
  busy=true
  cancelAnimationFrame(frameID)
  input.set(false)
  audio.update(a,false)
  if(page==='flight')logFlight()
  $('loading').hidden=false
  try{
    if(!hangar&&config.audio)audio.unlock()
    const weather=hangar||practice?'day':config.weather
    const id=hangar||explore?'takeoff':practice?'final':config.id
    a=createFlight(id,{wind:practice||hangar?0:config.wind/knots,crosswind:practice||hangar?0:config.crosswind/knots,
      stand:config.stand,parked:explore||hangar,direct:!practice&&config.direct,wet:weather==='night',
      challenge:!practice&&config.lesson==='challenge',auto:!practice&&config.lesson==='auto'})
    a.practice=practice
    if(hangar){a.flaps=a.flapTarget=0}
    show(hangar?'hangar':'flight')
    if(!deck){
      const [finishes]=await Promise.all([loadFinishes(),cabin.ready,$('panel').decode()])
      deck=flightdeck($('gauges'),$('panel'),$('cabin'),deckKeys,finishes)
    }
    render??=renderer($('scene'),deck)
    world=await render.open(a,weather,config.quality,hangar)
    if(a.wet)rain()
    analysis=logged=false
    setPaused(false)
    ratio=1
    $('readout').replaceChildren()
    $('advice').hidden=true
    $('speed').textContent='1×'
    $('aero').classList.remove('current')
    $('details').hidden=$('overlay').hidden=true
    $('touch').hidden=!config.mobile
    setView(hangar?'external':practice?'cockpit':config.view)
    input.set(!hangar)
    stats=analysisPanel($('stats'),$('trend'))
    advance=clock()
    if(explore||a.full)await enterWalk(a.full?'stairs':'apron')
    lastTime=performance.now()
    lastUI=0
    frameID=requestAnimationFrame(tick)
  }catch(e){
    console.error(e)
    render?.clear()
    show('home')
    message('无法启动三维场景，请确认已开启 WebGL 2 和硬件加速。')
  }finally{
    $('loading').hidden=true
    busy=false
  }
}
async function enterWalk(place){
  await render.prepareWalk(a)
  if(!secureAircraft(a))throw Error('无法完成停机程序')
  walk=walkState(a,place)
  setPaused(false)
  analysis=false
  $('walkPanel').hidden=false
  $('overlay').hidden=$('details').hidden=true
  $('walkPad').hidden=!config.mobile
  app.classList.add('walking')
  app.classList.remove('clean')
  $('aero').classList.remove('current')
  deckKeys.hide()
  setView('walk')
  input.set(true,true)
  audio.update(a,false)
  if(place==='flightdeck')interiorRoute(walk,false)
  if(place==='door')walk.auto={target:footX-.92,up:false}
  hud()
}
async function leave(){
  if(busy||walk||page!=='flight')return
  if(!canLeave(a)){message(a.full?'滑至选定机位、设置驻车并关车后可离座':'飞机停稳、收油并放下起落架后可离座');return}
  busy=true
  cancelAnimationFrame(frameID)
  input.set(false)
  $('loading').hidden=false
  try{
    await enterWalk(a.full?'flightdeck':'door')
  }catch(e){
    console.error(e)
    message('步行场景加载失败')
    input.set(!paused)
  }finally{
    $('loading').hidden=true
    busy=false
    lastTime=performance.now()
    if(!paused)frameID=requestAnimationFrame(tick)
  }
}
function walkInteract(){
  if(!walk||paused)return
  if(interact(walk,a)){
    endCabinService(a)
    walk=null
    app.classList.remove('walking')
    $('walkPanel').hidden=true
    if(parkedResult(a)){continueTaxi(a);logged=false}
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
  if(!config.assist&&!a.practice)return ''
  if(a.journey?.note)return a.journey.note
  if(a.journey?.auto&&!a.ground.tug)return a.grounded?
    a.ground.guide?'沿黄线滑往 '+(a.ground.afterLanding?'机位 P'+(a.ground.stand+1):a.region.runway):a.touch?'自动制动 · 即将脱离跑道':a.ground.sequence?'顺序启动四台发动机 · 可用 16× 加速':'监控起飞速度 · 自动抬轮':
    a.ap.mode==='APP'?cues(a,config.mobile):'本场绕飞  ·  '+a.region.airport+'  '+a.region.runway+'  ·  X 手动接管'
  const cue=departureCue(a,config.mobile)||cues(a,config.mobile)||climbCue(a)
  if(cue)return cue
  if(a.time<8)return '← → 转弯　·　↓ ↑ 调整俯仰　·　C 切换机位'
  return ''
}
function hud(){
  showPA($('paCaption'),a,page==='flight'&&!paused)
  if(seat==='passenger'&&!walk)services.draw(a)
  $('leave').hidden=!!walk||!canLeave(a)
  $('leave').textContent=a.system.idle.some(Boolean)?'停机离座':'离座'
  $('continueTaxi').hidden=!!walk||!parkedResult(a)
  if(walk){
    $('where').textContent=({upper:'上层商务舱',internal:'内楼梯',cabin:'主客舱',stairs:'登机梯',hall:'候机厅',apron:'机场地面'})[walk.zone]
    $('meters').textContent=walk.zone==='upper'||walk.zone==='internal'?'驾驶舱 '+Math.round(walk.z+30)+' m':walk.zone==='cabin'?'前舱 '+Math.round(Math.abs(walk.z-doorZ))+' m':'客梯 '+Math.round(Math.hypot(walk.x-footX,walk.z-doorZ))+' m'
    const finished=a.journey?.phase==='done'
    $('completion').hidden=!finished
    if(finished){
      $('completion').textContent='航程完成　'+a.region.airport+' · P'+(a.ground.stand+1)+'　'+Math.floor(a.time/60)+' 分钟　接地 '+Math.round(a.landing.rate*feet*60)+' ft/min'
      logFlight()
    }
    $('walkHint').textContent=a.full&&walk.auto?'自动步行中 · 用方向键或拖动视角接管':'WASD 移动　Shift 快走　拖动环顾　C 切换视角'
    $('person').textContent=walk.first?'第一人称':'第三人称'
    $('walkAct').textContent=(config.mobile?'':'E　')+walkAction(walk)
    return
  }
  const round=Math.round
  const fields=[['油门',round(a.throttle*100)+'%'],['IAS',round(a.air.ias)+' kt'],['ALT',round((a.h+a.region.elevation)*feet)+' ft'],['HDG',heading(a)+'°'],['俯仰',round(a.pitch*180/Math.PI)+'°']]
  $('readout').innerHTML=fields.map(([k,v])=>'<span>'+k+' <b>'+v+'</b></span>').join('')
  $('gear').textContent='轮 '+(a.gear!==a.gearTarget?'⋯':a.gearTarget?'↓':'↑')
  $('flaps').textContent='襟翼 '+round(a.flaps)+'°'
  const focused=app.classList.contains('focused')
  landingHUD(a,analysis,focused)
  departureHUD(a,analysis||focused||paused)
  journeyHUD(a,analysis||focused||paused)
  $('trimBar').hidden=!a.direct||a.ap.cmd||analysis||focused||paused
  $('trimAngle').textContent='配平 '+(a.trim*180/Math.PI).toFixed(1)+'°'
  $('advice').textContent=focused?'':advice()
  $('advice').hidden=!$('advice').textContent||analysis||paused
  if(analysis)stats(a)
  deckKeys.update()
  audio.update(a,!paused&&config.audio)
}
function restoreRate(){
  if(a.journey?.auto)a.journey.resetRate=true
  else if(a.journey?.resetRate){
    ratio=1
    $('speed').textContent='1×'
    a.journey.resetRate=false
  }
}
function tick(now){
  const dt=Math.max(0,(now-lastTime)/1000)
  lastTime=now
  const hangar=page==='hangar'
  if(!paused&&walk){
    const axes=input.walk()
    advance(dt,()=>{walkStep(walk,a,axes,1/120,world.barriers);cabinStep(a,1/120)})
  }else if(!paused&&!hangar){
    restoreRate()
    const axes={...input.read(),...deckKeys.axes()}
    const takeover=a.journey?.auto&&Object.values(axes).some(Boolean)
    advance(dt,()=>step(a,axes,world.surface),takeover?1:ratio)
    restoreRate()
    if(a.ended){logFlight();pause(true)}
  }
  if(view==='cockpit'&&seat!=='passenger')display(a)
  if(hangar||paused||render.available())render.frame(a,view,analysis&&$('lines').checked,hangar,analysis&&$('vectors').checked,walk)
  if(!hangar&&(lastUI===0||now-lastUI>=90)){hud();lastUI=now}
  if(!paused&&!hangar)frameID=requestAnimationFrame(tick)
}
function setPaused(value){
  paused=value
  $('servicePanel').inert=$('seats').inert=value
}
function pause(value,keys=false){
  if(page!=='flight'||busy)return
  if(!value&&a.ended&&!walk)return
  if(!value&&paused){
    lastTime=performance.now()
    frameID=requestAnimationFrame(tick)
  }
  if(value){cancelAnimationFrame(frameID);app.classList.remove('clean')}
  setPaused(value)
  input.set(!paused,!!walk)
  $('overlay').hidden=!paused
  $('leaveAfter').hidden=!!walk||!canLeave(a)
  $('walkHelp').hidden=!walk
  $('resume').textContent=walk?'继续步行':'继续飞行'
  $('status').textContent=walk?'步行暂停':a.ended||(keys?'驾驶操作':'飞行暂停')
  $('resume').hidden=!walk&&!!a.ended
  $('keys').hidden=!!walk||!!a.ended
  const report=walk?{tip:'已步行 '+Math.round(walk.travel)+' 米',stats:[]}:landingReport(a)
  $('event').textContent=report.tip||'飞行 '+Math.floor(a.time)+' 秒 · '+(a.distance/1000).toFixed(1)+' km'
  $('landingStats').hidden=!report.stats.length
  $('landingStats').replaceChildren()
  for(const [label,value] of report.stats){
    const row=document.createElement('div'),b=document.createElement('b')
    b.textContent=value
    row.append(label,b)
    $('landingStats').append(row)
  }
  if(value)deckKeys.hide()
  hud()
}
function operate(key,value){
  if(page!=='flight'||busy||paused||walk||a.ended)return
  const msg=command(a,key,value)
  restoreRate()
  if(msg)message(msg)
  hud()
}
$('assistLand').onclick=()=>operate(a.touch?'brake':a.ap.cmd?'manual':'assist')
$('flight').addEventListener('click',e=>{
  const data=e.target.dataset.ground
  if(!data||paused||walk)return
  const [key,value]=data.split(':')
  operate(key,Number(value))
})
$('continueTaxi').onclick=()=>{
  if(!parkedResult(a))return
  continueTaxi(a)
  logged=false
  pause(false)
}
$('goAround').onclick=()=>operate(a.touch?'reverse':'ga')
const systemKeys={KeyF:'flaps',KeyG:'gear',KeyR:'reverse',KeyB:'autobrake',KeyL:'assist',KeyM:'control',KeyT:'at',KeyK:'parking',KeyI:'idle',KeyU:'ga',KeyX:'manual'}
function onAction(code){
  if(page!=='flight'||busy)return false
  if(code==='KeyP'||code==='Escape'){pause(!paused);return true}
  if(paused)return false
  if(walk){
    if(code==='KeyC'||code==='KeyV')walk.first=!walk.first
    else if(code==='KeyH')app.classList.toggle('clean')
    else if(code==='KeyE')walkInteract()
    else return false
    hud()
    return true
  }
  if(code==='KeyJ'){leave();return true}
  if(code==='KeyC')setView(({cockpit:'external',external:'wing',wing:'engine',engine:'side',side:'tail',tail:'terminal',terminal:'cockpit'})[view])
  else if(code==='KeyH')app.classList.toggle('clean')
  else if(code==='KeyV'){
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
$('speed').onclick=()=>{ratio=ratio>=(a.full?16:4)?1:ratio*2;$('speed').textContent=ratio+'×'}
$('exit').onclick=$('quit').onclick=()=>navigate('home')
$('help').onclick=()=>pause(true,true)
$('start').onclick=()=>begin()
$('circuit').onclick=()=>{
  config.id=scenarios[config.id].region.id==='tokyo'?'circuitJP':'circuit'
  begin()
}
$('explore').onclick=()=>begin(false,false,true)
$('leave').onclick=$('leaveAfter').onclick=leave
$('person').onclick=()=>onAction('KeyC')
$('walkAct').onclick=walkInteract
$('walkPause').onclick=()=>pause(true)
$('walkExit').onclick=()=>navigate('home')
document.querySelectorAll('[data-place]').forEach(el=>el.onclick=()=>{
  if(!walk||paused)return
  placeAt(a,walk,el.dataset.place)
  hud()
})
$('reset').onclick=$('restart').onclick=()=>begin(false,!!a?.practice)
$('practice').onclick=$('restartFinal').onclick=()=>begin(false,true)
$('launchHangar').onclick=()=>{config.id='takeoff';begin()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(true)})
const stage=$('scene')
stage.onpointerdown=e=>{if(!paused)stage.setPointerCapture(e.pointerId)}
stage.onpointermove=e=>{
  if(stage.hasPointerCapture(e.pointerId)){
    if(walk){
      walk.auto=null
      walk.yaw+=e.movementX*.005
      walk.pitch=Math.max(-1.19,Math.min(1.18,walk.pitch-e.movementY*.004))
    }else if(seat==='passenger'&&view==='cockpit')render.turnCabin(e.movementX,e.movementY)
    else if(view==='cockpit')deck.pan(e.movementX/stage.clientWidth,e.movementY/stage.clientHeight)
    else render?.drag(e.movementX,e.movementY)
    redrawHangar()
  }
}
stage.onwheel=e=>{
  if(walk)walk.distance=Math.max(1.63,Math.min(10,walk.distance*Math.exp(e.deltaY*.001)))
  else if(view==='cockpit'&&seat!=='passenger'){deck.zoom(Math.exp(-e.deltaY*.001));redrawHangar()}
  else if(view==='external'||view==='side'||view==='tail'||view==='terminal'){render?.zoom(Math.exp(e.deltaY*.001));redrawHangar()}}
show('home')
summary()
