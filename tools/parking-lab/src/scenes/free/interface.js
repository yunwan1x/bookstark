import {clockLabel,metres,previewRoute,itineraries} from './navigation.js'
const set=(el,value)=>{if(el.textContent!==value)el.textContent=value}
const tint=r=>r.kind==='alley'?'#cf864a':r.kind==='highway'||r.kind==='service'||r.kind==='toll'?'#47af89':'#6095c1'

function mapView(canvas,net,pose,path,goal,all){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const span=all?12300:3730,k=Math.min(w/span,h/(all?12300:2530))
  const centre=all?[1450,-5320]:[1310,-928]
  const x=p=>(p.x-centre[0])*k+w/2,z=p=>(p.z-centre[1])*k+h/2
  c.fillStyle='#112a32';c.fillRect(0,0,w,h)
  c.strokeStyle='#203b42';c.lineWidth=1
  for(let j=0;j<w;j+=46){c.beginPath();c.moveTo(j,0);c.lineTo(j,h);c.stroke()}
  for(let j=0;j<h;j+=46){c.beginPath();c.moveTo(0,j);c.lineTo(w,j);c.stroke()}
  c.lineCap=c.lineJoin='round'
  function edge(r,a,b,width,col){
    c.beginPath();c.lineWidth=width;c.strokeStyle=col
    const first=r.pose(a),end=r.pose(b)
    c.moveTo(x(first),z(first))
    for(const p of r.points)if(p.s>a&&p.s<b)c.lineTo(x(p),z(p))
    c.lineTo(x(end),z(end));c.stroke()
  }
  for(const r of net.roads)edge(r,0,r.length,all?5:9,tint(r))
  for(const e of path||[])edge(e.road,Math.min(e.a,e.b),Math.max(e.a,e.b),all?4:6,'#ffdb8d')
  function dot(p,r,col){
    c.beginPath();c.arc(x(p),z(p),r,0,Math.PI*2);c.fillStyle=col;c.fill()
  }
  const pins=[]
  c.font='bold 22px "Microsoft YaHei",sans-serif';c.lineWidth=7;c.textBaseline='middle'
  for(const p of net.places){
    if(!(all?['service','emergency','base','highway','qing','far']:['base','school','yard','alley','bridge','pickup','bus','shops','qing','bin','south']).includes(p.key))continue
    const a=x(p),b=z(p)
    dot(p,6,'#e7eee8')
    const dy=p.key==='qing'? -22:p.key==='base'?31:p.key==='shops'? -27:p.key==='alley'?68:p.key==='far'? -26:p.key==='south'?33:0
    const left=['school','bridge','pickup','emergency'].includes(p.key)
    const tx=dy?a:left?a-17:a+17
    c.textAlign=dy?'center':left?'right':'left'
    c.strokeStyle='#112a32';c.strokeText(p.label,tx,b+dy)
    c.fillStyle='#deedec';c.fillText(p.label,tx,b+dy)
    const len=c.measureText(p.label).width
    pins.push({p,a,b,x:tx+(dy?0:left?-len/2:len/2),y:b+dy,len})
  }
  if(goal)dot(goal,11,'#ffbf59')
  c.save();c.translate(x(pose),z(pose));c.rotate(pose.yaw)
  c.fillStyle='white';c.strokeStyle='#117765';c.lineWidth=5
  c.beginPath();c.moveTo(0,-20);c.lineTo(14,14);c.lineTo(0,8);c.lineTo(-14,14);c.closePath()
  c.stroke();c.fill();c.restore()
  return pins
}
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
  map.innerHTML='<header><div><strong>自由行驶</strong><small></small></div><button data-close>继续驾驶</button></header>'+
    '<div id="freeTrips" aria-label="推荐路线"></div><main><section><canvas width="810" height="670" aria-label="实时道路与路线图"></canvas><button data-area>切换全图</button></section>'+
    '<div class="destinations"><b>导航目的地</b><div id="freePlaces"></div><p></p><button data-go>开始导航</button><button data-cancel>取消导航</button></div></main>'+
    '<div class="tripActions"><button data-coach>公交接班 Shift+B</button><button data-lift>从电梯口步行取车</button><button data-exit>保存并返回练习</button></div>'
  document.body.append(map)
  const query=id=>map.querySelector(id)
  const limit=bar.querySelector('#freeLimit'),title=bar.querySelector('b'),sub=bar.querySelector('small'),action=bar.querySelector('#freeAct')
  let layout,all,goal,remaining,pins=[],stamp=-1
  const active=()=>!!layout&&map.open
  function showMap(){
    const {net,session:q}=layout,pose=q.vehicle.pose
    const stops=goal?[goal,...remaining]:[]
    const route=previewRoute(net,q.info,pose.yaw,stops)
    const keys=stops.map(p=>p.key).join(' ')
    for(const b of query('#freeTrips').children)b.setAttribute('aria-pressed',String(b.dataset.trip===keys))
    pins=mapView(query('canvas'),net,pose,route?.path,goal,all)
    set(query('[data-area]'),all?'查看街区':'查看全图')
    for(const b of query('#freePlaces').children)b.setAttribute('aria-pressed',String(goal?.key===b.dataset.key))
    const summary=remaining.length?stops.map(p=>p.label).join(' → '):route?.label
    const desc=goal?(route?metres(route.total)+' · '+summary:'请回到道路附近再试'):'选推荐路线或单个目的地，途中随时可以改道。'
    set(query('p'),desc)
    query('[data-go]').disabled=!route
    query('[data-cancel]').hidden=!q.destination
    set(query('[data-coach]'),q.bus?'交还公交 J':q.duty?'回到公交 Shift+B':'明珠路 · 公交接班 Shift+B')
    query('[data-lift]').hidden=!(q.vehicle.gear==='P'&&Math.hypot(pose.x,pose.z-6.15)<.6)
  }
  function choose(p){
    goal=p;remaining=[];all=p.z< -2090||layout.session.vehicle.pose.z< -2090
    showMap()
  }
  query('canvas').onclick=e=>{
    const canvas=e.currentTarget,rect=canvas.getBoundingClientRect()
    const k=Math.min(rect.width/canvas.width,rect.height/canvas.height)
    const x=(e.clientX-rect.left-rect.width/2)/k+canvas.width/2
    const y=(e.clientY-rect.top-rect.height/2)/k+canvas.height/2
    const pin=pins.find(o=>Math.hypot(o.a-x,o.b-y)<14)||
      pins.find(o=>Math.abs(x-o.x)<o.len*.5+4&&Math.abs(y-o.y)<14)
    if(pin)choose(pin.p)
  }
  function open(){
    if(!layout||map.open)return
    const q=layout.session
    goal=q.destination;remaining=q.remaining
    all=q.vehicle.pose.z< -2090||goal?.z< -2090
    freeze(true)
    set(query('small'),clockLabel(q.seconds)+'　·　行驶 '+(q.metres/1000).toFixed(2)+' 公里')
    showMap()
    map.showModal()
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
  query('[data-area]').onclick=()=>{all=!all;showMap()}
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
      all=goal.z< -2090||layout.session.vehicle.pose.z< -2090
      showMap()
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
    for(const p of l.net.places){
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
