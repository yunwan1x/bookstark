import {countLinks,linkAt,taxiLines,stands,apronStart,apronEnd} from '../sim/taxiways.js'
import {projection,rad} from '../sim/regions.js'
import {readTiles} from '../render/terrain.js'
import {routeTiles,routeMap} from './route-map.js'

// Chart axes are (s,x) in metres. Keep the geometry in sync with airfield,
// airport and concourse, including the displaced 07R threshold.
export function airfieldChart(c,r,a) {
  const hk=r.id==='hk',side=hk?-1:1,n=countLinks(r),L=r.length
  function strip(s,x,l,w,color) {
    c.fillStyle=color
    c.fillRect(s,x-w/2,l,w)
  }
  const gold='#efcf82',paint='#f2f5ee'
  strip(0,0,L,284,'#384c3daa')
  // The historical imagery and the simulated concourse use different footprints.
  strip(58.5,side*173.5,L-117,39,'#898c8e')
  strip(73,side*173.5,L-146,2,gold)
  strip(58.5,side*198,L-117,10,'#495560')
  strip(apronEnd+10,side*230,L-apronEnd-83,3,'#b96753')
  strip(apronStart,side*300.5,apronEnd-apronStart,215,'#878c8e')
  for(const sign of [-1,1]){
    strip(44.5,sign*116,L-89,34,'#878c8e')
    for(let i=0;i<n;i++){
      const s=linkAt(r,i,sign)
      c.beginPath()
      for(const [x,d] of [[30,-48],[61,-16],[87,-16],[99,-39],[99,39],[87,16],[61,16],[30,48]])
        c.lineTo(s+d,x*sign)
      c.fillStyle='#919494';c.fill()
      if(side===sign)strip(s-31,sign*143.5,62,21,'#919494')
    }
    for(const offset of [-14,0,14])strip(53,sign*(116+offset),L-106,offset?1:2,gold)
  }
  strip(0,0,L,r.width+14.8,'#82898e')
  strip(0,0,L,r.width,'#25313e')
  for(const sign of [-1,1]){
    strip(0,29.3*sign,L,2,paint)
    for(const reverse of [false,true]){
      const station=s=>reverse?L-s:r.threshold+s
      strip(station(.7)-1,0,2,60,paint)
      for(let i=0;i<8;i++)strip(station(23)-17,sign*(2.2+i*3.2),34,2,paint)
      for(const s of [150,300,450,600,750,900]){
        if(s===300)strip(station(s)-23,13*sign,46,6,paint)
        else for(let j=0;j<(s<300?3:s<=600?2:1);j++)
          strip(station(s)-11.5,sign*(10+j*2.9),23,2,paint)
      }
    }
  }
  for(const path of taxiLines(r,a)){
    c.beginPath()
    for(const [x,s] of path)c.lineTo(s,x)
    c.lineWidth=2;c.strokeStyle=gold;c.stroke()
  }
  c.save()
  c.fillStyle=gold;c.font='bold 38px sans-serif';c.textAlign='center'
  for(const {s,id} of stands){
    c.save()
    c.translate(s,side*382)
    c.rotate((90-r.bearing)*rad)
    c.fillText(id,0,12)
    c.restore()
  }
  c.restore()
  for(let s=r.threshold+118;s<L-109;s+=60)strip(s-15,0,30,2.5,paint)
}

export function planner(el) {
  let revision=0,region,photo,departure,zoom=1,wake,readingLocal=false
  let globe,frame,drag,manual,moved=false
  el.tabIndex=0
  const controller=new AbortController()
  const on=(type,fn,options)=>el.addEventListener(type,fn,{...options,signal:controller.signal})
  function draw(){
    if(!departure||!el.clientWidth||!el.clientHeight)return
    const density=Math.max(1.5,Math.min(3,window.devicePixelRatio))
    const width=el.clientWidth,height=el.clientHeight
    el.width=width*density;el.height=height*density
    const c=el.getContext('2d')
    c.scale(density,density)
    if(departure.route)frame=routeMap(c,width,height,globe,{flight:departure,zoom,manual})
    else airport(c,width,height)
    if(departure.route&&height<170){c.translate(width*.3,-6);c.scale(.7,.7)}
    c.fillStyle='#10202bcf';c.beginPath();c.roundRect(width-58,16,40,126,8);c.fill()
    c.textAlign='center';c.fillStyle='white';c.font='bold 13px sans-serif'
    c.fillText('▲',width-38,33)
    if(manual)c.fillStyle='#ffbe45'
    c.fillText(manual?'复位':'N',width-38,49)
    c.fillStyle='white'
    c.font='22px sans-serif';c.fillText('+',width-38,84);c.fillText('−',width-38,127)
  }
  function airport(c,width,height){
    const proj=projection(region)
    const inbound=!!departure.descent,airborne=!!departure.h
    // Keep the selected aircraft in view when zooming in.
    const focus=1/Math.max(1,zoom)
    const x=airborne?departure.x:departure.x+(-555-departure.x)*focus
    const s=departure.s+(inbound?(region.length-departure.s)/2:airborne?0:region.length*.5-departure.s)*focus
    const [u,v]=proj.uv(x,s)
    const rotation=(region.bearing-90)*rad
    // Fit the approach along its actual bearing, including label margins.
    const span=region.length-departure.s
    const scale=zoom*(inbound?Math.min(width/4800,height/6800,
      Math.max(width*.5,width-200)/(span*Math.abs(Math.cos(rotation))),
      Math.max(height*.5,height*.96-110)/(span*Math.abs(Math.sin(rotation)))):airborne?
      Math.min(width/11780,height/8570):Math.min(width/5190,height/3830))
    c.save()
    c.translate(width/2,height*.52)
    c.scale(scale,scale)
    c.imageSmoothingQuality='high'
    if(photo)c.drawImage(photo,-u*proj.width,-v*proj.height,proj.width,proj.height)
    c.fillStyle='rgba(10,24,37,.22)'
    c.fillRect(-width/scale,-height/scale,2*width/scale,2*height/scale)
    c.rotate(rotation);c.translate(-s,-x)
    airfieldChart(c,region,departure)
    c.translate(departure.s,departure.x)
    c.rotate((departure.yaw||0)*rad)
    c.scale(1/scale,1/scale)
    const end=airborne||departure.cold?0:(region.length-departure.s)*scale
    c.fillStyle='#ffb617';c.fillRect(0,-1.75,end,3.5)
    c.setLineDash([5,7]);c.lineWidth=2;c.strokeStyle='white'
    if(!departure.cold){c.beginPath();c.moveTo(end,0);c.lineTo(end+width+height,0);c.stroke()}
    const label=airborne?departure.name:region.airport+' · '+region.runway
    c.textAlign='center';c.font='bold 13px monospace'
    const w=c.measureText(label).width+22
    c.save()
    c.rotate(-rotation-(departure.yaw||0)*rad)
    c.fillStyle='#10202be8';c.beginPath();c.roundRect(-w/2,-47,w,27,4);c.fill()
    c.fillStyle='white';c.fillText(label,0,-29)
    c.restore()
    c.font='34px sans-serif';c.fillStyle='#ffb617';c.fillText('✈︎',0,11)
    c.restore()
  }
  // Panning or wheel zoom pins a geographic point, independent of subsequent
  // aircraft updates. The north control or full zoom-out resumes tracking.
  function pin(f,dx,dy){
    const [x,y]=f.centre
    const edge=Math.min(.5,el.clientHeight/(2*zoom*f.fit))
    manual={centre:[x+dx,Math.max(edge,Math.min(1-edge,y+dy))],fit:f.fit}
  }
  function adjust(direction,pointer){
    if(departure?.route){
      const old=zoom
      zoom=direction?Math.max(1,Math.min(16,zoom*1.6**direction)):1
      if(zoom===1)manual=null
      else if(pointer&&frame&&zoom!==old){
        const delta=(1-old/zoom)/frame.scale
        pin(frame,(pointer.offsetX-el.clientWidth/2)*delta,(pointer.offsetY-el.clientHeight/2)*delta)
      }
    }else zoom=direction?Math.max(.7,Math.min(2,zoom*1.25**direction)):1
    draw()
  }
  on('keydown',e=>{
    if(['+','=','-','0'].includes(e.key))adjust(e.key==='0'?0:e.key==='-'?-1:1)
  })
  on('click',e=>{
    if(moved)return
    const compact=departure?.route&&el.clientHeight<170,k=compact?.7:1
    const x=(el.clientWidth-e.offsetX)/k,y=(e.offsetY+(compact?6:0))/k
    if(x<18||x>58||y<16||y>142)return
    adjust(y<58?0:y<100?1:-1)
  })
  on('wheel',e=>{
    if(!departure?.route||!e.deltaY)return
    e.preventDefault();adjust(-Math.sign(e.deltaY),e)
  },{passive:false})
  on('pointerdown',e=>{
    moved=false
    if(!departure?.route||zoom===1||!frame||drag)return
    el.setPointerCapture(e.pointerId)
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,frame}
  })
  on('pointermove',e=>{
    if(!drag||drag.id!==e.pointerId)return
    const dx=drag.x-e.clientX,dy=drag.y-e.clientY
    if(!moved&&Math.hypot(dx,dy)<4)return
    moved=true
    pin(drag.frame,dx/drag.frame.scale,dy/drag.frame.scale)
    draw()
  })
  on('lostpointercapture',e=>{if(drag?.id===e.pointerId)drag=null})
  const visible=()=>el.clientWidth>0&&el.clientHeight>0
  const observer=new ResizeObserver(()=>{
    if(wake&&visible()){wake();wake=null}
    draw()
  })
  observer.observe(el)
  function dispose(){
    revision++
    wake?.()
    wake=null
    readingLocal=false
    el.setAttribute('aria-busy','false')
    globe?.dispose()
    if(photo)photo.width=photo.height=1
    // Free the backing store even if the next planner is hidden on a phone.
    if(el.width!==1||el.height!==1)el.width=el.height=1
    globe=photo=departure=drag=frame=null
    zoom=1;manual=null;moved=false
  }
  async function show(start){
    // Keep coordinates and yaw from the same update while the live
    // aircraft continues moving between map refreshes.
    if(start.route?.lat!=null)start={...start,route:{...start.route}}
    if(start.route&&departure?.route){departure=start;return draw()}
    const r=start.region
    if(!start.route&&region===r&&(photo||readingLocal)){departure=start;zoom=1;return draw()}
    dispose()
    departure=start;region=r
    const id=revision
    const title=start.route?'香港至羽田航线图，放大后拖动平移':'机场卫星底图与跑道、滑行道示意'
    el.setAttribute('aria-label',title+'，按加减键缩放，按 0 复位')
    if(el.style)el.style.touchAction=start.route?'none':''
    // Replace the old bitmap immediately. The current chart remains usable
    // while its matching satellite layer decodes, even if that layer fails.
    el.setAttribute('aria-busy','true')
    try{
      draw()
      if(start.route){
        const atlas=await routeTiles()
        if(id!==revision)return atlas.dispose()
        globe=atlas
      }else{
        // Phones hide the local map until rotation. Do not unpack a
        // 3072 × 2048 Hong Kong photo for a zero-sized scroll page.
        readingLocal=true
        if(!visible()){
          await new Promise(resolve=>{wake=resolve})
          if(id!==revision)return
        }
        const tiles=await readTiles(r,'plan')
        if(id!==revision){
          tiles.photo.width=tiles.photo.height=1
          return
        }
        photo=tiles.photo
      }
      draw()
    }catch(error){
      // A cancelled selection must not surface an error over the next map.
      if(id===revision)throw error
    }finally{
      if(id===revision){
        readingLocal=false
        el.setAttribute('aria-busy','false')
      }
    }
  }
  show.clear=dispose
  show.dispose=()=>{dispose();observer.disconnect();controller.abort()}
  return show
}
