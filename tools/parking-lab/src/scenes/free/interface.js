import {routeAtlas} from './atlas.js'
import {clockLabel,metres,previewRoute,itineraries} from './navigation.js'
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value}
export function journeyPanel({app,notify,exit,freeze,lift,coachChange,coachDoor}){
  const bar=document.createElement('div')
  bar.id='freePanel';bar.hidden=true
  bar.innerHTML='<button id="freeRoute" title="目的地与地图 (M)"><span id="freeLimit"></span><span><b></b><small></small></span></button><button id="freeAct" hidden></button>'
  const coach=document.createElement('div')
  coach.id='coachPanel';coach.hidden=true
  coach.innerHTML='<span></span><button data-door="front">前门 K</button><button data-door="middle">中门 L</button><button data-handback>交车 J</button>'
  for(const b of coach.querySelectorAll('[data-door]'))b.onclick=()=>coachDoor(b.dataset.door)
  coach.querySelector('[data-handback]').onclick=()=>coachChange()
  app.append(bar,coach)
  const map=document.createElement('dialog')
  map.id='freeMap'
  map.innerHTML='<header><div><strong>自由行驶路网</strong><small></small></div><button data-close>继续驾驶</button></header>'+
    '<div id="freeTrips" aria-label="推荐路线"></div><main><section><canvas aria-label="实时路线图，滚轮或双指缩放，拖动平移"></canvas><div class="mapTools"><button data-plus aria-label="放大地图">＋</button><button data-minus aria-label="缩小地图">−</button><button data-locate aria-label="回到车辆位置">◎</button></div><div class="mapModes" aria-label="地图范围"><button data-mode="guide">导览</button><button data-mode="city">街区</button><button data-mode="world">全图</button></div></section>'+
    '<div class="destinations"><b>导航目的地</b><div class="mapKey"><i></i>城市<i></i>高速<i></i>老街</div><div id="freePlaces"></div><p></p><button data-go>开始导航</button><button data-cancel>取消导航</button></div></main>'+
    '<div class="tripActions"><button data-coach>公交接班 Shift+B</button><button data-lift>从电梯口步行取车</button><button data-exit>保存并返回练习</button></div>'
  document.body.append(map)
  const query=id=>map.querySelector(id)
  const limit=bar.querySelector('#freeLimit'),title=bar.querySelector('b'),sub=bar.querySelector('small'),action=bar.querySelector('#freeAct')
  const atlas=routeAtlas(query('canvas'),choose)
  query('[data-plus]').onclick=()=>atlas.zoom(1.6)
  query('[data-minus]').onclick=()=>atlas.zoom(.625)
  query('[data-locate]').onclick=()=>{mode='world';showMap();atlas.locate()}
  let layout,goal,remaining,stamp=-1,mode='guide'
  const active=()=>!!layout&&map.open
  function showMap(reset=false){
    const {net,session:q}=layout,pose=q.vehicle.pose
    const stops=goal?[goal,...remaining]:[]
    const route=previewRoute(net,q.info,pose.yaw,stops)
    const keys=stops.map(p=>p.key).join(' ')
    for(const b of query('#freeTrips').children)b.setAttribute('aria-pressed',String(b.dataset.trip===keys))
    atlas.show(net,pose,route?.path,goal,mode,reset)
    for(const b of query('.mapModes').children)b.setAttribute('aria-pressed',String(mode===b.dataset.mode))
    for(const b of query('#freePlaces').children)b.setAttribute('aria-pressed',String(goal?.key===b.dataset.key))
    const summary=remaining.length?stops.map(p=>p.label).join(' → '):route?.label
    const desc=goal?(route?metres(route.total)+' · '+summary:'请回到道路附近再试'):'选推荐路线或单个目的地，途中随时可以改道。'
    set(query('p'),desc)
    query('[data-go]').disabled=!route
    query('[data-cancel]').hidden=!q.destination
    set(query('[data-coach]'),q.bus?'交还公交 J':q.duty?'回到公交 Shift+B':'明珠路 · 公交接班 Shift+B')
    query('[data-lift]').hidden=!(q.vehicle.gear==='P'&&Math.hypot(pose.x,pose.z-6.15)<.6)
  }
  function choose(p,keepView=false){
    goal=p;remaining=[]
    if(!keepView&&mode==='city'&&p.z< -2310)mode='world'
    showMap(!keepView)
    query('[data-key][aria-pressed=true]')?.scrollIntoView({block:'nearest'})
  }
  function open(){
    if(!layout||map.open)return
    const q=layout.session
    goal=q.destination;remaining=q.remaining
    if(mode==='city'&&(q.vehicle.pose.z< -2310||goal?.z< -2310))mode='world'
    freeze(true)
    set(query('small'),clockLabel(q.seconds)+'　·　行驶 '+(q.metres/1000).toFixed(2)+' 公里')
    map.showModal()
    showMap(true)
  }
  function close(){
    if(map.open)map.close()
    freeze(false)
  }
  map.oncancel=e=>{e.preventDefault();close()}
  map.onkeydown=e=>{
    if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return
    if(['m','b'].includes(e.key.toLowerCase())){e.preventDefault();e.stopPropagation();close()}
  }
  query('[data-close]').onclick=close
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
      const next=keys.split(' ').map(k=>layout.net.places.find(p=>p.key===k))
      goal=next.shift();remaining=next
      mode='guide'
      showMap(true)
    }
    query('#freeTrips').append(b)
  }
  function act(){
    if(!layout||!layout.net.express.actionLabel)return
    const m=layout.net.express.action(layout.session)
    if(m)notify(m)
  }
  action.onclick=act
  function attach(l){
    if(map.open)close()
    layout=l;stamp=-1
    app.classList.toggle('journey',!!l)
    coach.hidden=true
    app.classList.remove('coachDuty')
    bar.hidden=!l
    const list=query('#freePlaces');list.replaceChildren()
    if(!l)return
    const rank='base gate school bus shops yard alley pickup bridge south qing bin service fuel charge emergency highway far'.split(' ')
    const order=p=>rank.indexOf(p.key)<0?100:rank.indexOf(p.key)
    for(const p of [...l.net.places].sort((a,b)=>order(a)-order(b))){
      const b=document.createElement('button')
      b.textContent=p.label;b.dataset.key=p.key
      b.onclick=()=>choose(p)
      list.append(b)
    }
  }
  function update(){
    const {net,session:q}=layout
    const d=q.bus
    if(coach.hidden===!!d){
      coach.hidden=!d
      app.classList.toggle('coachDuty',!!d)
      stamp=-1
    }
    if(q.time-stamp<.09)return
    if(d){
      const message=d.model.hold>=0&&d.model.hold<5.35?'正在上下客':d.front||d.middle?'联锁停车':
        d.state.gear==='P'&&d.atStop?'可开门上下客':Math.abs(d.state.v*3.6).toFixed(0)+' km/h'
      set(coach.firstElementChild,d.model.routeNumber+' 路 · '+message)
      for(const b of coach.querySelectorAll('[data-door]')){
        const key=b.dataset.door
        b.setAttribute('aria-pressed',String(d[key+'Open']))
        b.dataset.moving=d[key]>0&&d[key]<1?'yes':'no'
      }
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
    const tip=ex.message||(garage?hint:road?.id==='ramp'&&s.pose.x>83&&s.pose.x<109?
      access:q.route?.label||(d?'G 精简界面 · 停稳挂 P 交车':'M 地图 / 公交 · Y 下车'))
    set(limit,String(road?.limit||10))
    limit.classList.toggle('over',Math.abs(s.v)*3.6>(road?.limit||10)+1)
    set(title,(road?.name||'自由行驶')+'　'+clockLabel(q.seconds))
    set(sub,tip)
    set(action,ex.actionLabel?ex.actionLabel+'  T':'')
    action.hidden=!ex.actionLabel
  }
  return {attach,active,open,update,close,act}
}
