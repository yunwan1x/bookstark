import {atTick,phases,readTrack} from '../sim/recorder.js'
import {projection,rad,regions,chartRegion} from '../sim/regions.js'
import {readTiles} from '../render/terrain.js'
import {airfieldChart} from './map.js'
import {routeMap,routeTiles} from './route-map.js'

const amber='#ffbb34',cyan='#65dcff'
const round=Math.round
const pad=v=>String(v).padStart(2,'0')
function time(t){
  const s=Math.floor(t/120)
  return (s>=3600?Math.floor(s/3600)+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)
}

// North-up pixel coordinates. The chart uses metres along and right of
// the runway, while stored positions are decimetres in the opposite order.
export function trackFrame(region,points,w,h){
  const angle=(region.bearing-90)*rad,c=Math.cos(angle),s=Math.sin(angle)
  const local=([,x,d])=>[(d*c-x*s)/10,(d*s+x*c)/10]
  const coordinates=points.map(local)
  const xs=coordinates.map(p=>p[0]),ys=coordinates.map(p=>p[1])
  const left=Math.min(...xs),top=Math.min(...ys),right=Math.max(...xs),bottom=Math.max(...ys)
  const scale=Math.min(Math.max(1,w-92)/Math.max(520,right-left),Math.max(1,h-70)/Math.max(240,bottom-top))
  const x=w/2-scale*(left+right)/2,y=h/2-scale*(top+bottom)/2
  const pixel=([u,v])=>[x+u*scale,y+v*scale]
  return {x,y,angle,scale,route:coordinates.map(pixel),position:p=>pixel(local(p)),
    rotation:p=>angle+(p[5]-region.magnetic)*rad}
}

function line(c,color,width,vertices){
  c.beginPath()
  for(const v of vertices)c.lineTo(...v)
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function dot(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
}
function layer(canvas){
  const w=canvas.clientWidth,h=canvas.clientHeight
  const d=Math.min(2,window.devicePixelRatio||1)
  canvas.width=round(w*d);canvas.height=round(h*d)
  const c=canvas.getContext('2d')
  c.scale(d,d);c.lineJoin=c.lineCap='round'
  c.font='600 11px ui-monospace, monospace'
  return {c,w,h}
}

export function drawChart({c,w,h},r,pts,photo,aircraft,overview){
  if(aircraft?.route){
    const f=routeMap(c,w,h,photo,{pts})
    line(c,'#08141b99',5.5,f.route)
    line(c,'#ecf5ffdb',2,f.route)
    return f
  }
  const f=trackFrame(r,pts,w,h)
  c.fillStyle='#173345';c.fillRect(0,0,w,h)
  c.save()
  c.translate(f.x,f.y);c.scale(f.scale,f.scale)
  function raster(map,region){
    const pr=projection(region),[u,v]=pr.uv(0,0)
    c.imageSmoothingQuality='high'
    c.drawImage(map,-u*pr.width,-v*pr.height,pr.width,pr.height)
  }
  if(overview)raster(overview,chartRegion(r))
  if(photo)raster(photo,r)
  c.rotate(f.angle)
  airfieldChart(c,r,aircraft)
  c.restore()
  c.fillStyle='#05192857';c.fillRect(0,0,w,h)
  // Outline the entire recorded route. The foreground canvas adds progress.
  line(c,'#08141b99',5.5,f.route)
  line(c,'#ecf5ffdb',2,f.route)
  const marked=[]
  for(const [i,p] of pts.entries()){
    if(i&&p[6]===pts[i-1][6])continue
    const [x,y]=f.route[i]
    if(marked.some(([u,v])=>Math.hypot(u-x,v-y)<16))continue
    dot(c,x,y,4.6,'#122634');dot(c,x,y,2.9,cyan)
    marked.push([x,y])
  }
  // North and scale stay outside the route's fitted bounds.
  const unit=10**Math.floor(Math.log10(72/f.scale))
  const m=[5,2,1].find(n=>unit*n*f.scale<=72)*unit
  c.fillStyle='#071725cf';c.fillRect(8,h-35,88,29)
  c.fillStyle='white'
  c.fillText(m>=1000?m/1000+' km':m+' m',15,h-20)
  line(c,'white',1,[[15,h-16],[15,h-12],[15+m*f.scale,h-12],[15+m*f.scale,h-16]])
  dot(c,w-23,24,16,'#071725be')
  c.fillStyle='white';c.fillText('N',w-26,34)
  c.beginPath();c.moveTo(w-23,12);c.lineTo(w-18,23);c.lineTo(w-23,21);c.lineTo(w-28,23);c.fill()
  return f
}

export function drawPlane({c,w,h},f,pts,p){
  c.clearRect(0,0,w,h)
  const [x,y]=f.position(p)
  c.beginPath()
  for(let i=0;i<pts.length&&pts[i][0]<=p[0];i++)c.lineTo(...f.route[i])
  c.lineTo(x,y);c.strokeStyle=amber;c.lineWidth=3.2;c.stroke()
  dot(c,x,y,20,'#07152394')
  c.save();c.translate(x,y);c.rotate(f.rotation(p))
  c.beginPath()
  for(const [u,v] of [[17,0],[13,2],[5,2],[-3,15],[-6,15],[-2,2],[-11,1.5],[-14,5],[-16,5],[-15,0],[-16,-5],[-14,-5],[-11,-1.5],[-2,-2],[-6,-15],[-3,-15],[5,-2],[13,-2]])c.lineTo(u,v)
  c.closePath();c.strokeStyle='#10202e';c.lineWidth=2.5;c.stroke()
  c.fillStyle=amber;c.fill();c.restore()
}

export function plotSeries({c,w,h},pts){
  const start=pts[0][0],duration=pts.at(-1)[0]-start
  const tick=x=>start+Math.max(0,Math.min(1,(x-47)/(w-94)))*duration
  const x=t=>47+(w-94)*(t-start)/duration
  const baseline=h-19,span=baseline-10
  for(let i=0;i<=4;i++){
    const y=10+span*i/4
    line(c,'#92b8d527',1,[[47,y],[w-47,y]])
  }
  const n=Math.max(1,Math.floor((w-94)/95))
  c.fillStyle='#acc2d2';c.textAlign='center'
  for(let i=0;i<=n;i++){
    const t=start+duration*i/n
    c.fillText(time(t),x(t),h-3)
  }
  let last=-99
  for(const [i,p] of pts.entries()){
    if(i&&p[6]!==pts[i-1][6]&&x(p[0])-last>6){
      last=x(p[0])
      line(c,'#9ed4f237',1,[[last,10],[last,baseline]])
    }
  }
  const curves=[3,4].map((col,i)=>{
    const values=pts.map(p=>p[col]),color=i?amber:cyan
    const bottom=Math.min(0,...values),top=Math.max(i?10:100,...values)
    const y=v=>baseline-span*(v-bottom)/(top-bottom)
    c.fillStyle=color;c.textAlign=i?'left':'right'
    for(const v of [top,bottom])c.fillText(String(v),i?w-41:41,y(v)+4)
    line(c,color,2,pts.map(p=>[x(p[0]),y(p[col])]))
    return {col,color,y}
  })
  return {tick,x,curves,baseline}
}

function cursor({c,w,h},{x,curves,baseline},p){
  c.clearRect(0,0,w,h)
  const u=x(p[0])
  line(c,'#ebf6ffbe',1.4,[[u,5],[u,baseline+2]])
  for(const {col,color,y} of curves){
    dot(c,u,y(p[col]),5,'#0b1f2e')
    dot(c,u,y(p[col]),3.3,color)
  }
}

// Keep the replay clock independent of the live simulator and physics speed.
export function transport(pts,render){
  const start=pts[0][0],end=pts.at(-1)[0]
  let tick=start,frame=null,last=0,speed=1
  const paint=()=>render(atTick(pts,tick),frame!==null)
  function pause(){
    if(frame!==null)cancelAnimationFrame(frame)
    frame=null
  }
  function advance(now){
    tick=Math.min(end,tick+Math.max(0,now-last)*.12*speed)
    last=now
    frame=tick<end?requestAnimationFrame(advance):null
    paint()
  }
  function toggle(){
    if(frame!==null)pause()
    else{
      if(tick===end)tick=start
      last=performance.now()
      frame=requestAnimationFrame(advance)
    }
    paint()
  }
  function seek(value){
    tick=Math.min(end,Math.max(start,value))
    if(tick===end)pause()
    last=performance.now()
    paint()
  }
  return {toggle,seek,pause,paint,rate(value){speed=value}}
}

export function replayPanel(root){
  root.innerHTML=`
    <div class="db-title">
      <button class="db-back" type="button">‹　飞行记录</button>
      <strong>航迹回放</strong><span class="db-name"></span>
      <b class="db-code"></b>
    </div>
    <p class="db-error" role="status" hidden>这条记录缺少有效航迹，无法回放。</p>
    <div class="db-body">
      <div class="db-atlas">
        <canvas class="db-map" aria-label="卫星底图与完整航迹"></canvas>
        <canvas class="db-plane" aria-label="当前机位和已飞航迹"></canvas>
        <span class="db-phase"></span>
        <small class="db-credit"><a href="https://cloudless.eox.at" target="_blank" rel="noopener">EOxCloudless</a> · EOX IT Services GmbH · Copernicus 2016 · USGS</small>
        <small class="db-status"></small>
      </div>
      <aside class="db-side">
        <h3>航程阶段</h3>
        <div class="db-phases"></div>
      </aside>
      <div class="db-info">
        <div><span class="db-datum">相对高度 · FT</span><b class="db-alt"></b></div>
        <div><span>指示空速 · KT</span><b class="db-ias"></b></div>
        <div><span>磁航向</span><b class="db-hdg"></b></div>
        <div><span>垂直速度 · FPM</span><b class="db-vs"></b></div>
        <div><span>坡度</span><b class="db-bank"></b></div>
      </div>
      <div class="db-profile">
        <canvas class="db-series" aria-label="高度与空速随时间变化"></canvas>
        <canvas class="db-cursor" aria-hidden="true"></canvas>
      </div>
      <div class="db-controls">
        <button class="db-play" type="button"></button>
        <span class="db-time"></span>
        <input class="db-seek" type="range" step="1" aria-label="回放进度">
        <span class="db-end"></span>
        <select class="db-rate" aria-label="回放倍速">${[.5,1,2,4,8,16,32,64,128].map(n=>'<option value="'+n+'">'+n+'×</option>').join('')}</select>
      </div>
    </div>`
  const get=name=>root.querySelector('.db-'+name)
  const play=get('play'),seek=get('seek'),rate=get('rate'),back=get('back'),list=get('phases')
  const text=(name,value)=>{
    const el=get(name)
    if(el.textContent!==value)el.textContent=value
  }
  const history=document.getElementById('record')
  let session,clock,focus,profile
  const observer=new ResizeObserver(()=>session?.draw())
  function close(){
    if(root.hidden&&!session)return
    observer.disconnect()
    clock?.pause()
    session?.atlas?.dispose()
    session=clock=profile=null
    root.hidden=true
    if(history)history.inert=false
    list.replaceChildren()
    focus?.focus({preventScroll:true})
    focus=null
  }
  back.onclick=close
  root.onkeydown=e=>{
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}
  }
  play.onclick=()=>clock?.toggle()
  seek.oninput=()=>clock?.seek(Number(seek.value))
  rate.onchange=()=>clock?.rate(Number(rate.value))
  get('cursor').onclick=e=>{if(profile)clock.seek(profile.tick(e.offsetX))}
  function open(log){
    close()
    focus=document.activeElement
    const track=readTrack(log?.track)
    root.hidden=false
    if(history)history.inert=true
    get('body').hidden=!track
    get('error').hidden=!!track
    text('name',[log?.name,log?.aircraft].filter(Boolean).join('  ·  '))
    text('code','')
    back.focus({preventScroll:true})
    if(!track)return
    const pts=track.points,r=regions[track.region]
    const start=pts[0][0],end=pts.at(-1)[0]
    text('datum',track.msl?'海拔高度 · FT':'相对高度 · FT')
    text('code',track.route?'VHHH → RJTT':r.airport+'  /  '+r.runway)
    text('end',time(end))
    rate.value='1'
    seek.min=start;seek.max=end
    const events=[]
    let active,photo,overview,map,plane,marker
    for(const [i,p] of pts.entries()){
      if(i&&p[6]===pts[i-1][6])continue
      const button=document.createElement('button')
      button.type='button'
      button.innerHTML='<span>'+phases[p[6]]+'</span><time>'+time(p[0])+'</time>'
      button.onclick=()=>clock.seek(p[0])
      list.append(button)
      events.push({tick:p[0],button})
    }
    clock=transport(pts,(p,on)=>{
      const [t,,,alt,ias,hdg,phase,vs,bank]=p
      if(map)drawPlane(plane,map,pts,p)
      if(profile)cursor(marker,profile,p)
      seek.value=round(t)
      seek.setAttribute('aria-valuetext',time(t)+' · '+phases[phase])
      text('play',on?'Ⅱ  暂停':t===end?'↺  重播':'▶  播放')
      text('time',time(t))
      text('phase',phases[phase])
      text('alt',round(alt).toLocaleString('en-US'))
      text('ias',String(round(ias)))
      text('hdg',String(round(hdg)%360).padStart(3,'0')+'°')
      text('vs',String(round(vs)))
      text('bank',(round(bank)/10).toFixed(1)+'°')
      const row=events.findLast(e=>e.tick<=t).button
      if(row!==active){
        active?.removeAttribute('aria-current')
        active=row
        row.setAttribute('aria-current','step')
        const offset=row.offsetTop-list.scrollTop
        if(offset<0||offset+row.offsetHeight>list.clientHeight)list.scrollTop=row.offsetTop-list.clientHeight/2
        const left=row.offsetLeft-list.scrollLeft
        if(left<0||left+row.offsetWidth>list.clientWidth)list.scrollLeft=row.offsetLeft-list.clientWidth/2
      }
    })
    function draw(){
      if(!get('map').clientWidth)return
      map=drawChart(layer(get('map')),r,pts,photo,track,overview)
      plane=layer(get('plane'))
      profile=plotSeries(layer(get('series')),pts)
      marker=layer(get('cursor'))
      // A resize can switch the event list from vertical to horizontal.
      // Reposition the same active entry on the new axis as well.
      active?.removeAttribute('aria-current')
      active=null
      clock.paint()
    }
    const token=session={draw}
    observer.observe(get('atlas'))
    observer.observe(get('profile'))
    text('status','正在载入卫星图')
    get('credit').hidden=true
    draw()
    const loading=track.route?routeTiles():readTiles(r,true)
    loading.then(tiles=>{
      if(token!==session){tiles.dispose?.();return}
      if(track.route)token.atlas=tiles
      photo=track.route?tiles:tiles.photo
      overview=tiles.overview
      get('credit').hidden=false
      text('status','')
      draw()
    },()=>{
      if(token===session)text('status',track.route?'卫星图不可用 · 显示飞行航迹':'卫星图不可用 · 显示机场示意图')
    })
  }
  return {open,close}
}
