import {deckNames,stops,fixtures,navigateTerminal,stairs} from '../sim/terminal.js'
import {placeAt} from '../sim/walk.js'

const zones=[
  [[0,21,'停车场'],[0,54,'站台'],[0,85,'快线售票']],
  [[0,30,'入境'],[0,54,'行李提取'],[0,69,'海关'],[-18,84,'接机厅'],[28,83,'问讯'],[26,99,'出租车'],[-22,99,'巴士']],
  [[-40,5,'G07'],[0,5,'登机口'],[40,5,'G08'],[-41,28,'休息室'],[-15,30,'免税店'],[12,32,'餐厅'],[0,42,'出境'],[0,54,'安检'],[0,70,'值机托运'],[0,95,'出发入口']]
]
export function terminalMap($,refresh){
  const modal=$('terminalGuide'),canvas=$('floorPlan'),g=canvas.getContext('2d')
  let w,a,l,id,pins
  function paint(){
    const rect=(x,d,b,h,color)=>{
      g.fillStyle=color;g.fillRect(x-b,d-h,b*2,h*2)
    }
    const dot=(x,d,r,c)=>{
      g.fillStyle=c;g.beginPath();g.arc(x,d,r,0,Math.PI*2);g.fill()
    }
    g.setTransform(8,0,0,8,464,24)
    rect(0,52,58,55,'#0a1824')
    rect(0,48,54,48,'#1e3749')
    if(l)rect(0,100,54,3.6,'#2c4255')
    for(const r of fixtures[l])rect(...r,'#39596d')
    for(const [x,d,top] of stairs)if(l===top||l===top-1){
      for(let i=0;i<11;i++)rect(x+1,d+.5+i,2,.38,'#7898a2')
    }
    g.font='500 3.25px system-ui,sans-serif';g.textAlign='center';g.textBaseline='middle'
    for(const [x,d,text] of zones[l]){
      rect(x,d,g.measureText(text).width/2+.87,2.22,'#102737dc')
      g.fillStyle='#cee2e8';g.fillText(text,x,d)
    }
    pins=Object.keys(stops).filter(k=>stops[k][0]===l)
    for(const k of pins){
      const [,x,d]=stops[k]
      dot(x,d,1.62,'#11202f')
      dot(x,d,1.14,w.stamps?.[k]?'#7ed9ae':'#dae2ed')
    }
    const [,x,d]=stops[id]
    dot(x,d,3.55,'#ffc34c55');dot(x,d,2.18,'#ffc34c')
    if(l===w.level&&['terminal','gate'].includes(w.zone)){
      const u=w.zone==='gate'?0:w.x+12,v=w.zone==='gate'?0:-w.z-92
      dot(u,v,1.67,'white');dot(u,v,1.25,'#00bded')
      g.translate(u,v);g.rotate(-w.yaw)
      g.fillStyle='#58defb';g.beginPath();g.moveTo(-1,2);g.lineTo(0,3.6);g.lineTo(1,2);g.fill()
    }
  }
  function select(key){
    id=key
    $('destinations').querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.stop===key))
    $('routeName').textContent=stops[key][4]
    const enabled=!w.ride&&!w.ramp&&['terminal','gate'].includes(w.zone)
    $('walkTo').disabled=!enabled
    $('routeNote').textContent=enabled?(key==='curb'||key==='transit'?'直接到达此处会重新开始旅客流程。':'沿通道自动步行，移动或拖动视角可接管。'):'可直接到达，或在航站楼平层开始步行导航。'
    paint()
  }
  function switchTo(level,key){
    l=level
    modal.querySelectorAll('[data-floor]').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.floor===l))
    const list=$('destinations')
    list.replaceChildren()
    for(const [name,[floor,,,,title]] of Object.entries(stops))if(floor===l){
      const b=document.createElement('button')
      b.dataset.stop=name
      b.textContent=(w.stamps?.[name]?'✓ ':'')+title
      b.onclick=()=>select(name)
      list.append(b)
    }
    select(key||['rail','immigration','kiosk'][l])
  }
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.x)*116/r.width-58,d=(e.clientY-r.y)*109/r.height-3
    const distance=k=>Math.hypot(stops[k][1]-x,stops[k][2]-d)
    const best=pins.slice().sort((a,b)=>distance(a)-distance(b))[0]
    if(distance(best)<8)select(best)
  }
  for(const b of modal.querySelectorAll('[data-floor]'))b.onclick=()=>switchTo(+b.dataset.floor)
  $('closeGuide').onclick=()=>modal.close()
  $('jumpTo').onclick=()=>{placeAt(a,w,id);w.first=true;modal.close();refresh()}
  $('walkTo').onclick=()=>{
    if(navigateTerminal(w,id)){modal.close();refresh()}
    else $('routeNote').textContent='当前路线不通，可换个位置或直接到达。'
  }
  return (flight,walk)=>{
    w=walk;a=flight
    $('terminalCode').textContent=a.region.airport+'   /   TERMINAL'
    const key=w.auto?.terminal
    switchTo(key?stops[key][0]:w.level,key)
    modal.showModal()
  }
}
