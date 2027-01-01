import {worldView,worldPin} from '../sim/world-view.js'
import {halfWidth} from '../sim/orbit.js'
import {places} from '../sim/places.js'
import {terrainStatus} from './route-panel.js'
import {rad} from '../sim/regions.js'
import {localToGeo,geoToLocal} from '../sim/globe.js'
import {paintTiles,mercatorOrigin,wrapped} from '../render/earth-grid.js'

const metres=m=>m>100000?Math.round(m/1000).toLocaleString('en-US')+' km':Math.round(m).toLocaleString('en-US')+' m'
const coordinate=(n,pos,neg)=>Math.abs(n).toFixed(2)+'°'+(n>=0?pos:neg)
const degrees=d=>String(Math.round(d)%360).padStart(3,'0')+'°'

// A moving north-up map for the Earth view between the airport atlases.
function routeLocator(canvas,geo,a,cam){
  const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const map=document.createElement('canvas')
  map.width=map.height=w
  let last,range,revision
  canvas.onclick=e=>{
    if(!last)return
    const box=canvas.getBoundingClientRect()
    const u=last.u+((e.clientX-box.left)/box.width-.5)*range*2/last.scale
    const v=last.v+((e.clientY-box.top)/box.height-.5)*range*2/last.scale*h/w
    const q=geoToLocal(a.region,Math.atan(Math.sinh(Math.PI*(1-2*v)))/rad,360*wrapped(u-.5))
    cam.locate(q.x,q.s)
  }
  return pose=>{
    const p=localToGeo(a.region,cam.state.x,cam.state.s)
    const center=mercatorOrigin(p.lat,p.lon),plane=mercatorOrigin(a.route.lat,a.route.lon)
    const radius=Math.max(65000,cam.state.range*1.7)
    const generation=geo.tiles.status().revision
    if(!last||range!==radius||revision!==generation||Math.hypot(wrapped(last.u-center.u),last.v-center.v)*center.scale>radius*.01){
      revision=generation
      last=center
      range=radius
      paintTiles(map,geo.tiles.tiles,last,range)
    }
    c.drawImage(map,0,(h-w)/2)
    c.fillStyle='#00152b40';c.fillRect(0,0,w,h)
    c.fillStyle='white';c.font='bold 22px Arial';c.fillText('N',11,25)
    c.save()
    c.translate(w/2,h/2)
    c.strokeStyle='white';c.lineWidth=2
    c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.stroke()
    c.save();c.rotate(pose.heading*rad)
    c.fillStyle='#b5f3ff8c';c.beginPath();c.moveTo(0,0);c.lineTo(-24,-54);c.lineTo(24,-54);c.closePath();c.fill();c.restore()
    const px=w*last.scale/(2*range)
    c.translate(wrapped(plane.u-last.u)*px,(plane.v-last.v)*px)
    c.rotate(a.yaw+a.region.bearing*rad)
    c.fillStyle='#ffcb40';c.strokeStyle='#1b242c'
    c.beginPath();c.moveTo(0,-13);c.lineTo(10,9);c.lineTo(0,5);c.lineTo(-10,9);c.closePath()
    c.stroke();c.fill();c.restore()
  }
}

// A small north-up locator. It reuses the terrain atlas already decoded in RAM.
function locator(canvas,geo,a,cam){
  const {width:w,height:h}=canvas,c=canvas.getContext('2d')
  const base=document.createElement('canvas')
  base.width=w;base.height=h
  const b=base.getContext('2d')
  b.imageSmoothingQuality='high'
  b.drawImage(geo.photo,0,0,w,h)
  b.fillStyle='rgba(7,22,33,.25)'
  b.fillRect(0,0,w,h)
  const point=({x,s})=>{
    const [u,v]=geo.proj.uv(x,s)
    return [u*w,v*h]
  }
  const runway=[point({x:0,s:0}),point({x:0,s:a.region.length})]
  b.beginPath()
  b.moveTo(...runway[0]);b.lineTo(...runway[1])
  b.lineCap='round';b.strokeStyle='#0c1c29';b.lineWidth=9;b.stroke()
  b.strokeStyle='white';b.lineWidth=5;b.stroke()
  b.fillStyle='white';b.font='bold 23px sans-serif';b.fillText('N',14,29)
  canvas.onclick=e=>{
    const rect=canvas.getBoundingClientRect()
    const q=geo.proj.local((e.clientX-rect.left)/rect.width,(e.clientY-rect.top)/rect.height)
    cam.locate(q.x,q.s)
  }
  return pose=>{
    c.drawImage(base,0,0)
    const [x,y]=point(cam.state)
    c.save()
    c.translate(x,y)
    const t=pose.heading*rad
    // Atlas pixels can be rectangular on the in-game locator.
    c.rotate(Math.atan2(Math.sin(t)*w/geo.proj.width,Math.cos(t)*h/geo.proj.height))
    c.beginPath();c.moveTo(0,0);c.lineTo(-29,-52);c.lineTo(29,-52);c.closePath()
    const g=c.createLinearGradient(0,0,0,-52)
    g.addColorStop(0,'#a3f5ffba');g.addColorStop(1,'#9ef5ff19')
    c.fillStyle=g;c.fill()
    c.beginPath();c.arc(0,0,12,0,Math.PI*2)
    c.lineWidth=4;c.strokeStyle='#bff6ff';c.stroke()
    c.restore()
    c.save()
    c.translate(...point(cam.state.plane))
    c.rotate(a.yaw+a.region.bearing*rad)
    c.beginPath();c.moveTo(0,-13);c.lineTo(9,9);c.lineTo(0,5);c.lineTo(-9,9);c.closePath()
    c.strokeStyle='#30200d';c.lineWidth=3;c.stroke();c.fillStyle='#ffbe37';c.fill()
    c.restore()
  }
}

// The inset chart keeps a fixed meridian and does not repeat the Mercator
// poles. A click can therefore move directly to the hidden hemisphere.
function globeLocator(canvas,geo,a,cam,drawLocal){
  const localClick=canvas.onclick
  const ctx=canvas.getContext('2d'),{width:w,height:h}=canvas
  const aircraft=localToGeo(a.region,a.x,a.s)
  let global=false,base
  canvas.onclick=e=>{
    if(!global)return localClick(e)
    const rect=canvas.getBoundingClientRect()
    const lon=(e.clientX-rect.left)/rect.width*360-180
    const lat=90-(e.clientY-rect.top)/rect.height*180
    cam.visit(lat,lon,Math.max(28000,cam.state.range*.38))
  }
  return pose=>{
    global=pose.mix>=.5&&!!geo.orbit?.image
    if(!global)return drawLocal(pose)
    if(!base){
      base=document.createElement('canvas')
      base.width=w;base.height=h
      const b=base.getContext('2d')
      b.imageSmoothingQuality='high'
      b.drawImage(geo.orbit.image,0,0,w,h)
      b.fillStyle='#162d4366';b.fillRect(0,0,w,h)
      b.fillStyle='white';b.font='bold 22px Arial';b.fillText('N',11,25)
    }
    ctx.drawImage(base,0,0)
    const point=({lat,lon})=>[(lon+180)*w/360,(90-lat)*h/180]
    ctx.beginPath();ctx.arc(...point(aircraft),7,0,Math.PI*2)
    ctx.fillStyle='#ffd266';ctx.fill()
    const [x,y]=point(pose.fix)
    ctx.strokeStyle='#c3faff';ctx.lineWidth=3
    for(const dx of [-w,0,w]){
      ctx.beginPath();ctx.arc(x+dx,y,13,0,Math.PI*2)
      ctx.moveTo(x+dx-22,y);ctx.lineTo(x+dx-8,y)
      ctx.moveTo(x+dx+8,y);ctx.lineTo(x+dx+22,y)
      ctx.moveTo(x+dx,y-22);ctx.lineTo(x+dx,y-8)
      ctx.moveTo(x+dx,y+8);ctx.lineTo(x+dx,y+22);ctx.stroke()
    }
  }
}

export function worldPanel($,close){
  const panel=$('worldPanel'),stage=$('scene'),touches=new Map()
  const buttons=[...panel.querySelectorAll('[data-world]')]
  let cam,drawMap,orbit=false,clean=false,world,airport,selected
  const place=$('worldPlace')
  for(const [i,p] of places.entries())place.add(new Option(p.name,String(i)))
  place.onchange=()=>{
    selected=places[place.value]
    if(selected){
      const span=mercatorOrigin(selected.lat,selected.lon).scale/1024
      cam.visit(selected.lat,selected.lon,span*.76/(2*halfWidth*Math.max(1,aspect())))
    }
    place.value=''
    place.blur()
  }
  stage.addEventListener('dblclick',e=>{
    if(!cam)return
    const b=stage.getBoundingClientRect()
    cam.aim((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height,aspect())
  })
  const aspect=()=>stage.clientWidth/stage.clientHeight
  function pick(name){
    selected=null
    cam.preset(name,aspect())
  }
  function mode(turn){
    orbit=turn
    $('worldTurn').setAttribute('aria-pressed',String(turn))
    $('worldTurn').textContent=turn?'环绕':'平移'
  }
  for(const button of buttons)button.onclick=()=>pick(button.dataset.world)
  $('worldReturn').onclick=close
  $('worldTurn').onclick=()=>mode(!orbit)
  $('worldNorth').onclick=()=>cam.north(aspect())
  // After a fast drag Chromium may suppress the next synthetic click.
  // The compass can respond directly to a tap without toggling twice.
  $('worldNorth').addEventListener('touchend',e=>{
    if(!cam||e.touches.length)return
    const t=e.changedTouches[0]
    if(!$('worldNorth').contains(document.elementFromPoint(t.clientX,t.clientY)))return
    e.preventDefault()
    cam.north(aspect())
  },{passive:false})
  $('worldPlus').onclick=()=>cam.zoom(.68)
  $('worldMinus').onclick=()=>cam.zoom(1/.68)
  const changed=()=>{
    if(!cam)return
    if(cam.state.fit&&cam.state.id)pick(cam.state.id)
    cam.state.dirty=true
  }
  new ResizeObserver(changed).observe(stage)
  function reset(){
    for(const id of touches.keys())if(stage.hasPointerCapture(id))stage.releasePointerCapture(id)
    touches.clear()
  }
  window.addEventListener('blur',reset)
  stage.addEventListener('webglcontextlost',reset)
  function release(e){touches.delete(e.pointerId)}
  for(const name of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(name,release)
  stage.addEventListener('contextmenu',e=>{if(cam)e.preventDefault()})
  function down(e){
    if(touches.size>=2)return
    stage.setPointerCapture(e.pointerId)
    touches.set(e.pointerId,{x:e.clientX,y:e.clientY,turn:orbit!==!!(e.button||e.shiftKey)})
  }
  function move(e){
    const p=touches.get(e.pointerId)
    if(!p)return
    const dx=e.clientX-p.x,dy=e.clientY-p.y
    if(touches.size===2){
      const other=[...touches.values()].find(v=>v!==p)
      const a=Math.hypot(other.x-p.x,other.y-p.y),b=Math.hypot(other.x-e.clientX,other.y-e.clientY)
      if(a>8&&b>8)cam.zoom(a/b)
      cam.drag(dx*.5,dy*.5,stage.clientHeight,!p.turn)
    }else cam.drag(dx,dy,stage.clientHeight,p.turn)
    p.x=e.clientX;p.y=e.clientY
  }
  function pin(el,q){
    el.hidden=!q||q.u<.055||q.u>.945||q.v<.15||q.v>.97
    if(el.hidden)return
    el.style.left=q.u*100+'%'
    el.style.top=q.v*100+'%'
  }
  function draw(pose){
    const {plane,person,id}=cam.state
    const here=person&&worldPin(pose,person,aspect())
    const jet=worldPin(pose,plane,aspect())
    const near=here&&jet&&Math.abs(here.u-jet.u)*stage.clientWidth<85&&Math.abs(here.v-jet.v)*stage.clientHeight<59
    pin($('worldPerson'),here)
    pin($('worldJet'),!near&&jet?.depth>340&&jet)
    const {lat,lon}=pose.fix,global=pose.mix>=.5
    if(selected&&(Math.abs(lat-selected.lat)>.22||Math.abs(lon-selected.lon)>.22))selected=null
    $('worldAirport').textContent=global?(pose.range>8000000?'地球':selected?.name||'全球地景'):airport
    $('worldHeight').textContent=metres(pose.altitude)
    $('worldDrag').textContent=global?'拖动旋转 · 双击定位 · 滚轮缩放':'拖动平移 · 右键环绕 · 滚轮缩放'
    $('globeInfo').hidden=!global
    if($('spaceCredit'))$('spaceCredit').hidden=!pose.mix
    if(global){
      $('worldCoord').textContent=coordinate(lat,'N','S')+'　'+coordinate(lon,'E','W')
      const globe=world.orbit
      const status=globe?.status()
      $('worldTiles').textContent=globe?.failed?'地景不可用':globe?.ready?terrainStatus(status):'载入地景…'
      $('worldResolution').hidden=!!status?.pending||!globe?.overzoom(pose)
    }
    $('worldHeading').textContent=degrees(pose.heading)
    $('worldNeedle').style.transform='rotate('+-pose.heading+'deg)'
    for(const button of buttons)button.classList.toggle('current',id===button.dataset.world)
    drawMap(pose)
    cam.state.dirty=false
  }
  return {
    get active(){return !!cam},
    enter(a,w,geo){
      clean=$('app').classList.contains('clean')
      $('app').classList.remove('clean')
      $('app').classList.add('survey')
      panel.hidden=false
      mode(false)
      world=geo
      cam=worldView(a,w,geo)
      pick(cam.state.id)
      $('worldHere').hidden=!w
      airport=a.region.airport+' · '+a.region.runway
      $('worldReturn').textContent=w?'返回步行':'返回飞行'
      drawMap=(a.route&&geo.tiles?routeLocator:locator)($('worldMap'),geo,a,cam)
      drawMap=globeLocator($('worldMap'),geo,a,cam,drawMap)
      $('worldReturn').focus({preventScroll:true})
    },
    leave(){
      reset()
      world.endObservation?.()
      if($('spaceCredit'))$('spaceCredit').hidden=true
      cam=drawMap=world=null
      $('worldMap').onclick=null
      panel.hidden=true
      $('app').classList.remove('survey')
      $('app').classList.toggle('clean',clean)
    },
    tick(dt,keys,render,a,walk){
      cam.step(dt,keys)
      if((cam.state.dirty||render.terrainChanged?.())&&render.available()){
        const pose=cam.pose()
        if(pose.mix>0){
          const globe=world.observe?.()
          if(globe&&!globe.ready&&!globe.failed)return
        }
        render.frame(a,'world',false,false,false,walk,pose)
        draw(pose)
      }
    },
    down,move,
    wheel(e){cam.zoom(Math.exp(Math.max(-1.45,Math.min(1.45,e.deltaY*(e.deltaMode?.055:.0028)))))}
  }
}
