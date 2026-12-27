import {progress} from '../sim/nav-progress.js'
import {rad} from '../sim/regions.js'

// The accelerated clock still runs every 120 Hz step. Reduce the rate
// before the approach and as soon as the pilot takes over.
export function rateLimit(a){
  if(!a.route)return a.full?16:4
  if(!a.journey?.auto)return 16
  return a.route.remaining>90000?128:16
}
const coord=(n,positive,negative)=>Math.abs(n).toFixed(3)+'° '+(n>=0?positive:negative)
export function terrainStatus(state){
  if(!state)return '内置地景'
  const {online,pending,available=0,fromCache=0,unavailable=0,backoff}=state
  if(!online)return available?'离线缓存 '+available:'内置地景'
  if(unavailable||backoff)return available?'部分回退 · '+available+' 块':'已回退内置地景'
  if(pending)return available?'更新中 · '+available+' 块':'加载地景…'
  if(!available)return '内置地景'
  return '在线 '+available+(fromCache?' · 缓存 '+fromCache:'')
}

const azimuth=d=>String((Math.round(d)%360+360)%360).padStart(3,'0')+'°T'
export function routeReadings(a){
  const r=a.route,area=a.ground.afterLanding||!!a.touch
  const data=progress(a),speed=Math.hypot(a.vs,a.vx)
  const actual=speed>.5?azimuth(a.region.bearing+Math.atan2(a.vx,a.vs)/rad):'—'
  const [major,minor]=data.ete.split(':')
  const estimate=data.ete==='--:--'?'—':data.eteLabel==='ETE H:M'?
    major+' 小时 '+minor+' 分':major+' 分 '+minor+' 秒'
  return {
    eta:area?'已着陆':estimate,
    track:area?'羽田 34L':actual+' / '+azimuth(r.course),
    speed:Math.round(speed*3.6)+' km/h',
    fuel:data.fuel.toFixed(1)+' t',
    coord:coord(r.lat,'N','S')+'　'+coord(r.lon,'E','W'),
    fraction:area?1:Math.min(1,Math.max(0,1-r.remaining/r.total))
  }
}
export function routePanel($,planner){
  const node=$('routeHud'),button=$('routeToggle'),card=$('routeCard')
  let map,last=-Infinity
  function close(){
    if(card.hidden||node.hidden)return false
    card.hidden=true
    button.setAttribute('aria-expanded','false')
    return true
  }
  button.onclick=()=>{
    if(close())return
    card.hidden=false
    button.setAttribute('aria-expanded','true')
    map??=planner($('routeMap'))
    last=-Infinity
  }
  function draw(a,tiles,hidden){
    const r=a?.route
    node.hidden=!!(hidden||!r)
    if(node.hidden)return
    const area=a.ground.afterLanding||a.touch
    $('routeDistance').textContent=area?'RJTT · 34L':r.remaining<10000?(r.remaining/1000).toFixed(1)+' km':Math.round(r.remaining/1000).toLocaleString('en-US')+' km'
    if(!map||card.hidden||performance.now()-last<350)return
    last=performance.now()
    const active=map
    map({route:r,region:a.region,yaw:a.yaw}).catch(()=>{
      if(map===active)$('routeTerrain').textContent='底图不可用'
    })
    $('routeTerrain').textContent=terrainStatus(tiles?.status())
    const info=routeReadings(a)
    $('routeProgress').value=info.fraction
    $('routePercent').textContent=Math.floor(info.fraction*100)+'%'
    $('routeSpeed').textContent=info.speed
    $('routeETA').textContent=info.eta
    $('routeTrack').textContent=info.track
    $('routeFuel').textContent=info.fuel
    $('routeCoord').textContent=info.coord
  }
  function reset(){
    map?.dispose?.()
    map=null
    node.hidden=card.hidden=true
    button.setAttribute('aria-expanded','false')
  }
  return {draw,close,reset}
}
