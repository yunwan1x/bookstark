import {countLinks,linkAt,taxiLines,stands} from '../sim/taxiways.js'
import {projection,rad} from '../sim/regions.js'
import {readTiles} from '../render/terrain.js'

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
  strip(475,side*230,L-548,3,'#b96753')
  strip(107,side*305.5,358,205,'#878c8e')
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
  let revision=0,region,photo,departure,zoom=1
  el.tabIndex=0
  el.setAttribute('aria-label','机场卫星底图与跑道、滑行道示意，按加减键缩放，按 0 复位')
  function draw(){
    if(!photo||!el.clientWidth)return
    const density=Math.max(1.5,Math.min(3,window.devicePixelRatio))
    const width=el.clientWidth,height=el.clientHeight
    el.width=width*density;el.height=height*density
    const c=el.getContext('2d'),proj=projection(region)
    c.scale(density,density)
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
    c.drawImage(photo,-u*proj.width,-v*proj.height,proj.width,proj.height)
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
    c.fillStyle='#10202bcf';c.beginPath();c.roundRect(width-58,16,40,126,8);c.fill()
    c.textAlign='center';c.fillStyle='white';c.font='bold 13px sans-serif'
    c.fillText('▲',width-38,33);c.fillText('N',width-38,49)
    c.font='22px sans-serif';c.fillText('+',width-38,84);c.fillText('−',width-38,127)
  }
  function adjust(direction){
    zoom=direction?Math.max(.7,Math.min(2,zoom*1.25**direction)):1
    draw()
  }
  el.addEventListener('keydown',e=>{
    if(['+','=','-','0'].includes(e.key))adjust(e.key==='0'?0:e.key==='-'?-1:1)
  })
  el.addEventListener('click',e=>{
    if(e.offsetX<el.clientWidth-58||e.offsetX>el.clientWidth-18||e.offsetY<16||e.offsetY>142)return
    adjust(e.offsetY<58?0:e.offsetY<100?1:-1)
  })
  new ResizeObserver(draw).observe(el)
  return async start=>{
    departure=start;zoom=1
    const r=start.region
    if(region===r&&photo)return draw()
    const id=++revision
    photo=null
    region=r
    const tiles=await readTiles(r)
    if(id===revision){photo=tiles.photo;draw()}
  }
}
