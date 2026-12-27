import {heavyPanel} from './heavy-panel.js'
import {heavyHandback} from './heavy-duty.js'
import {phases,workHint,workLabel,atBay,nextBay} from './heavy-work.js'
import {heavyRestriction,heavyTarget} from './navigation.js'
import {conditions} from './weather.js'
import {driveHint} from './access.js'
import {streetAdvisory} from './street-events.js'
import {routeAtlas} from './atlas.js'
import {doorLock,handbackHint} from './bus-duty.js'
import {clockLabel,metres,previewRoute,itineraries,coachItineraries,garageStop} from './navigation.js'
const coachWarning='地库限高 · 公交禁止驶入'
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value}
export function journeyPanel({app,notify,roadAudio,exit,freeze,lift,coachChange,coachDoor,coachButton,dismount}){
  const dispatch=heavyPanel({freeze,coachButton,coachDoor,coachChange,dismount})
  const dispatchPanel=()=>dispatch.open(layout)
  const places=()=>layout.session.bus?.heavy?[...layout.session.bus.stations,...layout.net.places]:layout.net.places
  const bar=document.createElement('div')
  bar.id='freePanel';bar.hidden=true
  bar.innerHTML='<button id="freeRoute" title="目的地与地图 (M)"><span id="freeLimit"></span><span><b></b><small></small></span></button><button id="freeAct" hidden></button>'
  const coach=document.createElement('div')
  coach.id='coachPanel';coach.hidden=true
  coach.innerHTML='<span></span><button data-door="front">前门 K</button><button data-door="middle">中门 L</button><button data-handback>交车 J</button>'
  for(const b of coach.querySelectorAll('[data-door]'))b.onclick=()=>coachDoor(b.dataset.door)
  coach.querySelector('[data-handback]').onclick=()=>coachChange()
  const rig=document.createElement('div')
  rig.id='rigBar'
  rig.hidden=true
  rig.innerHTML='<button data-rig="panel" title="调度、车辆与检修 (U)"><b></b><small></small></button><button data-rig="engine">启动 5</button><button data-rig="front"></button><button data-rig="middle"></button>'
  for(const b of rig.children){
    const cmd=b.dataset.rig
    b.onclick=()=>cmd==='panel'?dispatchPanel():coachButton(cmd)
  }
  app.append(bar,coach,rig)
  const map=document.createElement('dialog')
  map.id='freeMap'
  map.innerHTML='<header><div><strong>自由行驶路网</strong><small></small></div>'+
    '<div class="skyOptions"><div role="group" aria-label="天气">'+
      conditions.map(w=>'<button data-sky="'+w.id+'">'+w.name+'</button>').join('')+'</div>'+
      '<label>时段<select aria-label="切换行驶时段"><option value="">切换时段</option><option value="22500">清晨 06:15</option>'+
      '<option value="43200">正午 12:00</option><option value="63900">黄昏 17:45</option><option value="72000">夜晚 20:00</option></select></label></div>'+
    '<button data-close>继续驾驶</button></header>'+
    '<div class="cabinControls" role="group" aria-label="驾驶室与声音">'+
    '<button data-cabin="window" title="切换左前窗（逗号键）"></button>'+
    '<button data-cabin="air" title="前挡风玻璃除雾（句号键）">前挡除雾</button>'+
    '<button data-cabin="sound" title="切换行车声（Shift+M）"></button>'+
    '<input data-gain type="range" min="0" max="100" aria-label="行车声音量"><output data-percent></output></div>'+
    '<div id="freeTrips" aria-label="推荐路线"></div><main><section><canvas aria-label="实时路线图，滚轮或双指缩放，拖动平移"></canvas><div class="mapTools"><button data-plus aria-label="放大地图">＋</button><button data-minus aria-label="缩小地图">−</button><button data-locate aria-label="回到车辆位置">◎</button></div><div class="mapModes" aria-label="地图范围"><button data-mode="guide">导览</button><button data-mode="city">街区</button><button data-mode="world">全图</button></div></section>'+
    '<div class="destinations"><b>导航目的地</b><div class="mapKey"><i></i>城市<i></i>高速<i></i>老街</div><div id="freePlaces"></div><p></p><button data-go>开始导航</button><button data-cancel>取消导航</button></div></main>'+
    '<div class="tripActions"><button data-coach>公交接班 Shift+B</button><button data-heavy="coach">长途大巴 · 长青客运站</button><button data-heavy="stake">四轴货车 · 西郊物流园</button><button data-dispatch>调度台 U</button><button data-lift>从电梯口步行取车</button><button data-exit>保存并返回练习</button></div>'
  document.body.append(map)
  const query=id=>map.querySelector(id)
  const limit=bar.querySelector('#freeLimit'),title=bar.querySelector('b'),sub=bar.querySelector('small'),action=bar.querySelector('#freeAct')
  const atlas=routeAtlas(query('canvas'),choose)
  query('[data-plus]').onclick=()=>atlas.zoom(1.6)
  query('[data-minus]').onclick=()=>atlas.zoom(.625)
  query('[data-locate]').onclick=()=>{mode='world';showMap();atlas.locate()}
  let layout,goal,remaining,stamp=-1,mode='guide'
  const active=()=>!!layout&&(map.open||dispatch.active)
  function showMap(reset=false){
    const {net,session:q}=layout,pose=q.vehicle.pose
    const stops=goal?[goal,...remaining]:[]
    const heavy=q.bus?.heavy
    const blocked=heavy?stops.map(p=>heavyRestriction(net,p)).find(Boolean):q.bus&&stops.some(garageStop)&&coachWarning
    const route=blocked?null:previewRoute(net,q.info,pose.yaw,stops,heavy||!!q.bus)
    const keys=stops.map(p=>p.key).join(' ')
    for(const b of query('#freeTrips').children)b.setAttribute('aria-pressed',String(b.dataset.trip===keys))
    const stations=heavy?[...q.bus.stations,...net.places.filter(p=>['service','fuel','forecourt'].includes(p.key)).map(p=>heavyTarget(net,p))]:[]
    atlas.show(net,pose,route?.path,heavy?heavyTarget(net,goal):goal,mode,reset,stations)
    for(const b of query('.mapModes').children)b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
    for(const b of query('#freePlaces').children)b.setAttribute('aria-pressed',String(goal?.key===b.dataset.key))
    const summary=remaining.length?stops.map(p=>p.label).join(' → '):route?.label
    const unavailable=q.info?.road.kind==='highway'?'当前车道没有通往目的地的出口':'请回到道路附近再试'
    const desc=goal?(route?metres(route.total)+' · '+summary:unavailable):'选推荐路线或单个目的地，途中随时可以改道。'
    set(query('p'),blocked||desc)
    query('[data-go]').disabled=!route
    query('[data-cancel]').hidden=!q.destination
    const reason=heavy?heavyHandback(q.bus,layout):q.bus&&handbackHint(q.bus)
    for(const b of map.querySelectorAll('[data-heavy]')){
      b.hidden=!!q.bus
      const d=q.heavyFleet?.[b.dataset.heavy]
      if(d)set(b,d.spec.name+' · '+(d.metres||d.phase!=='free'?'继续驾驶':d.stations[0].label))
    }
    query('[data-dispatch]').hidden=!heavy
    set(query('[data-coach]'),q.bus?(heavy?'交车 J':'交还公交 J')+(reason?' · '+reason:''):q.duty?'回到公交 Shift+B':'明珠路 · 公交接班 Shift+B')
    query('[data-lift]').hidden=!(q.vehicle.gear==='P'&&Math.hypot(pose.x,pose.z-6.15)<.6)
  }
  function choose(p,keepView=false){
    goal=p;remaining=[]
    if(!keepView&&mode==='city'&&p.z< -2310)mode='world'
    showMap(!keepView)
    query('[data-key][aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function syncCabin(){
    if(!layout)return
    const {air,bus}=layout.session
    const glass=query('[data-cabin=window]'),fan=query('[data-cabin=air]'),audio=query('[data-cabin=sound]')
    glass.hidden=fan.hidden=!!bus
    set(glass,'左前窗 · '+(air.target===1?'全开':air.target?'微开':'关闭'))
    glass.setAttribute('aria-pressed',String(!!air.target))
    fan.setAttribute('aria-pressed',String(air.defog))
    set(fan,'前挡除雾 · '+(air.defog?'开':'关'))
    audio.setAttribute('aria-pressed',String(roadAudio.on))
    set(audio,'行车声 · '+(roadAudio.on?'开':'关'))
    const level=Math.round(roadAudio.level*100)
    query('[data-gain]').value=level
    set(query('[data-percent]'),level+'%')
  }
  function changeCabin(key){
    const {air,bus}=layout.session
    if(bus&&key!=='sound')return
    if(key==='window')air.target=air.target===0?.36:air.target===1?0:1
    if(key==='air')air.defog=!air.defog
    if(key==='sound'){
      if(!roadAudio.on&&!roadAudio.level)roadAudio.levelTo(.58)
      roadAudio.toggle(syncCabin)
    }
    syncCabin()
    if(!map.open)notify(query('[data-cabin='+key+']').textContent)
  }
  for(const b of map.querySelectorAll('[data-cabin]'))b.onclick=()=>changeCabin(b.dataset.cabin)
  query('[data-gain]').oninput=e=>{
    roadAudio.levelTo(Number(e.target.value)/100)
    if(!!roadAudio.level!==roadAudio.on)roadAudio.toggle(syncCabin)
    syncCabin()
  }
  function shortcut(e){
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey)return false
    const key=e.shiftKey&&e.key.toLowerCase()==='m'?'sound':
      e.code==='Comma'||e.key===','?'window':e.code==='Period'||e.key==='.'?'air':null
    if(!key||layout.session.bus&&key!=='sound')return false
    e.preventDefault()
    if(!e.repeat)changeCabin(key)
    return true
  }
  function syncSky(){
    const q=layout.session
    set(query('small'),clockLabel(q.seconds)+'　·　行驶 '+((q.bus?.metres??q.metres)/1000).toFixed(2)+' 公里')
    for(const b of map.querySelectorAll('[data-sky]'))b.setAttribute('aria-pressed',String(b.dataset.sky===q.weather))
  }
  for(const b of map.querySelectorAll('[data-sky]'))b.onclick=()=>{
    layout.session.weather=b.dataset.sky
    syncSky()
    layout.persist()
  }
  query('select').onchange=e=>{
    if(!e.target.value)return
    layout.session.seconds=Number(e.target.value)
    e.target.value=''
    syncSky()
    layout.persist()
  }
  function open(){
    if(!layout||map.open)return
    const q=layout.session
    goal=q.destination;remaining=q.remaining
    const d=q.bus
    const trips=d?.heavy?[
      ...d.stations.map(p=>[p.label,p.key]),
      ['经云栖服务区','service '+d.stations[1].key],
      ['云栖加油站','fuel'],['东枢纽环线','highway far '+d.stations[0].key]
    ]:q.bus?coachItineraries:itineraries
    fillPlaces()
    for(const [i,b] of [...query('#freeTrips').children].entries()){
      b.hidden=!trips[i]
      if(b.hidden)continue
      const [label,keys]=trips[i]
      set(b,label);b.dataset.trip=keys
    }
    for(const b of query('#freePlaces').children){
      const p=places().find(p=>p.key===b.dataset.key)
      const blocked=d?.heavy?heavyRestriction(layout.net,p):d&&garageStop(p)&&coachWarning
      b.disabled=!!blocked
      b.title=blocked||''
      set(b,blocked?p.label+' · '+(d?.heavy?blocked:'限高'):p.label)
    }
    if(mode==='city'&&(q.vehicle.pose.z< -2310||goal?.z< -2310))mode='world'
    freeze(true)
    syncCabin()
    syncSky()
    map.showModal()
    showMap()
  }
  function close(){
    atlas.hide()
    if(map.open)map.close()
    // A touch on the dialog can leave its button focused until the next frame.
    if(map.contains(document.activeElement))document.activeElement.blur()
    freeze(false)
  }
  map.oncancel=e=>{e.preventDefault();close()}
  map.onkeydown=e=>{
    if(!map.open||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
    if(shortcut(e))return
    const key=e.key.toLowerCase()
    const change=key==='b'&&e.shiftKey||key==='j'&&layout.session.bus
    if(!change&&key!=='m'&&key!=='b')return
    e.preventDefault();e.stopPropagation()
    if(change)query('[data-coach]').click()
    else close()
  }
  query('[data-close]').onclick=close
  query('[data-dispatch]').onclick=()=>{close();dispatchPanel()}
  for(const b of map.querySelectorAll('[data-heavy]'))b.onclick=()=>{close();coachChange(b.dataset.heavy)}
  for(const b of query('.mapModes').children)b.onclick=()=>{mode=b.dataset.mode;showMap(true)}
  query('[data-coach]').onclick=()=>{close();coachChange()}
  query('[data-exit]').onclick=()=>{close();exit()}
  query('[data-lift]').onclick=()=>{close();lift()}
  query('[data-go]').onclick=()=>{layout.navigate(goal,remaining);close()}
  query('[data-cancel]').onclick=()=>{layout.navigate(null);close()}
  bar.querySelector('#freeRoute').onclick=open
  for(const [label,keys] of itineraries){
    const b=document.createElement('button')
    b.textContent=label;b.dataset.trip=keys
    b.onclick=()=>{
      const next=b.dataset.trip.split(' ').map(k=>places().find(p=>p.key===k))
      goal=next.shift();remaining=next
      mode='guide'
      showMap(true)
    }
    query('#freeTrips').append(b)
  }
  function act(){
    if(layout?.session.bus?.heavy&&!layout.net.express.actionLabel)return coachButton('work')
    if(!layout||!layout.net.express.actionLabel)return
    const m=layout.net.express.action(layout.session)
    if(m)notify(m)
  }
  action.onclick=act
  function attach(l){
    if(map.open)close()
    dispatch.close()
    layout=l;stamp=-1;mode='guide';goal=null;remaining=[]
    app.classList.toggle('journey',!!l)
    coach.hidden=true
    app.classList.remove('coachDuty')
    bar.hidden=!l
    rig.hidden=true
    app.classList.remove('rigDuty')
    fillPlaces()
  }
  function fillPlaces(){
    const list=query('#freePlaces');list.replaceChildren()
    if(!layout)return
    const rank='base gate school bus shops yard alley pickup bridge south qing bin service fuel charge emergency highway far'.split(' ')
    const order=p=>p.heavy?-1:rank.indexOf(p.key)<0?100:rank.indexOf(p.key)
    for(const p of [...places()].sort((a,b)=>order(a)-order(b))){
      const b=document.createElement('button')
      b.textContent=p.label;b.dataset.key=p.key
      b.onclick=()=>choose(p)
      list.append(b)
    }
  }
  function update(){
    const {net,session:q}=layout
    const heavy=q.bus?.heavy?q.bus:null
    const d=heavy?null:q.bus
    if(rig.hidden===!!heavy){
      rig.hidden=!heavy
      app.classList.toggle('rigDuty',!!heavy)
      stamp=-1
    }
    if(coach.hidden===!!d){
      coach.hidden=!d
      app.classList.toggle('coachDuty',!!d)
      stamp=-1
    }
    if(q.time-stamp<.09)return
    if(d){
      const locked=doorLock(d)
      coach.toggleAttribute('data-locked',locked)
      const message=locked?handbackHint(d):
        d.state.gear==='P'&&d.atStop?'可开门上下客':Math.abs(d.state.v*3.6).toFixed(0)+' km/h'
      set(coach.firstElementChild,d.model.routeNumber+' 路 · '+message)
      for(const b of coach.querySelectorAll('[data-door]')){
        const key=b.dataset.door
        b.setAttribute('aria-pressed',String(d[key+'Open']))
        b.dataset.moving=d[key]>0&&d[key]<1?'yes':'no'
      }
    }
    if(heavy){
      const [panel,ignition,front,middle]=rig.children
      const c=heavy.heavy==='coach'
      set(panel.firstChild,(c?'大巴':'高栏')+' · '+phases[heavy.phase]+'　U')
      set(panel.lastChild,workHint(heavy))
      set(ignition,heavy.engine?'熄火 5':'启动 5')
      set(front,c?'前门 K':'左门 K');set(middle,c?'中门 L':'右门 L')
      for(const b of [ignition,front,middle])b.setAttribute('aria-pressed',String(!!heavy[b===ignition?'engine':b.dataset.rig+'Open']))
    }
    stamp=q.time
    const road=q.info?.road,ex=net.express,s=q.vehicle
    const garage=road?.kind==='garage',home=q.destination?.key==='base'
    const bay=garage&&Math.hypot(s.pose.x,s.pose.z-6.15)<.75
    const returning=home||Math.sin(s.pose.yaw)<-.6
    const hint=bay&&s.gear==='P'?(home?'已回到 026 · 停稳可下车  Y':'踩刹车 + F 挂 D · M 地图'):
      returning?(bay?'026 车位 · 停稳挂 P':'地下车库 · 返回 026 车位'):'向右驶出 · 沿坡道上行'
    const gate=q.gates[Math.sin(s.pose.yaw)<0?1:0]
    const access=gate.side*s.pose.z<.2?'请靠右驶入本车道':
      gate.angle>=.92?'已抬杆 · 请慢行':gate.wait?'正在抬杆 · 请稍候':'靠右慢行 · 车牌识别'
    const tip=d&&road?.id==='ramp'?coachWarning:ex.message||(garage?hint:road?.id==='ramp'&&s.pose.x>83&&s.pose.x<109?
      access:streetAdvisory(q.info,s)||q.route?.label||driveHint(layout))
    set(limit,String(road?.limit||10))
    limit.classList.toggle('over',Math.abs(s.v)*3.6>(road?.limit||10)+1)
    set(title,(road?.name||'自由行驶')+'　'+clockLabel(q.seconds))
    set(sub,tip)
    const work=heavy&&(heavy.operation||atBay(heavy,nextBay(heavy)))&&workLabel(heavy)
    const label=ex.actionLabel||work
    set(action,label?label+'  T':'')
    action.hidden=!label
  }
  return {attach,active,open,dispatchPanel,update,close,act,shortcut,changeCabin}
}
