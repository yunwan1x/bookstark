import {blockedApproach} from '../sim/departure-traffic.js'
import {configurationSpeed,maximumIAS,supportSpeed} from '../sim/speed-limits.js'
import {radioHeight} from '../sim/radio-height.js'
import {drawEngineDisplays} from './engine-display.js'
export {engineGauge,systemRows,fuelFlow} from './engine-display.js'
import {drawAirMap,drawRose,airFrame,windData,ndField} from './air-map.js'
import {drawSurface} from './surface-map.js'
import { feet,knots,baroRate,jet,indicatedHeight,clamp } from '../sim/aero.js'
import {takeoffSpeeds} from '../sim/runway.js'
import {headingOf,headingText,approaching,deviation,annunciations,manualFlare} from '../sim/guidance.js'
import {rad} from '../sim/regions.js'

const round=Math.round
export const heading=a=>headingText(headingOf(a))

// The trajectory is ground-referenced, unlike aerodynamic beta. Project
// onto the same pitch scale as the horizon, then roll the whole vector.
export function flightPathMarker(a){
  if(a.grounded||a.ap.fd||a.ap.cmd)return null
  const speed=Math.hypot(a.vs,a.vx)
  if(speed<25)return null
  const delta=Math.atan2(a.vx,a.vs)-a.yaw
  const drift=Math.atan2(Math.sin(delta),Math.cos(delta))
  const slope=Math.atan2(a.vh,speed)
  const x=drift*3.2/rad,y=(a.pitch-slope)*3.2/rad
  if(Math.hypot(x,y)>42)return null
  const c=Math.cos(a.bank),s=Math.sin(a.bank)
  return {x:x*c+y*s,y:y*c-x*s,drift,slope}
}

// A standalone display draws immediately. The 3D deck consumes only the
// latest request, once, when Three actually renders a visible screen.
const atlases=new WeakMap()
export const bindInstrumentAtlas=canvas=>atlases.get(canvas)?.()

// Three-column training display. Airbus order puts vertical before lateral.
export function flightModes(a){
  const f=annunciations(a)
  if(a.model!=='a380')return f
  const names={'THR REF':'TOGA','TO/GA':'TOGA',VS:'V/S',SPD:'SPEED'}
  const order=row=>[row[0],row[2],row[1]].map(mode=>names[mode]??mode)
  return {active:order(f.active),armed:order(f.armed)}
}

// Relative QNH adjustment at the local reference atmosphere. Radio height
// and the path computer continue to use physical height above the runway.
export const baroAltitude=a=>indicatedHeight(a)*feet
export function instruments(canvas) {
  // Keep the original logical hit coordinates, supersample the occupied
  // part of the display atlas only. UVs are defined by panelScreens.
  canvas.width=2130
  canvas.height=404
  // This canvas is a texture source. Chromium can avoid synchronising a
  // GPU-backed 2D surface with WebGL on each full-resolution upload.
  const c=canvas.getContext('2d',{willReadFrequently:true})
  let bound=false,pending,blank=false
  function reset(){
    c.setTransform(2,0,0,2,-1148,-1240)
    blank=false
  }
  reset()
  canvas.addEventListener?.('contextrestored',reset)
  const white='#f1f5fe',green='#62f196',cyan='#74dff9',violet='#fc73f1',black='#040913'
  const yellow='#ffda4e',amber='#ffb54d'
  function text(str,x,y,size=14,color=white,align='center') {
    c.font='600 '+size+'px monospace'
    c.fillStyle=color
    c.textAlign=align
    c.fillText(str,x,y)
  }
  function rect(x,y,w,h,color) { c.fillStyle=color;c.fillRect(x,y,w,h) }
  function line(x,y,x1,y1,color=white,width=1) {
    c.beginPath();c.moveTo(x,y);c.lineTo(x1,y1);c.lineWidth=width;c.strokeStyle=color;c.stroke()
  }
  function ring(x,y,r,from=0,to=Math.PI*2,color=white) {
    c.beginPath();c.arc(x,y,r,from,to);c.strokeStyle=color;c.lineWidth=1.4;c.stroke()
  }
  function outline(points,fill,stroke,width=1){
    c.beginPath()
    for(const [x,y] of points)c.lineTo(x,y)
    c.closePath()
    if(fill){c.fillStyle=fill;c.fill()}
    if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke()}
  }

  // Each tape is anchored to its actual value. Selected values never
  // displace live digits and retain an edge pointer while in range.
  function tape(a,speed,airbus){
    const x=speed?579:742,w=speed?42:40,edge=speed?x+w:x,sign=speed?-1:1
    const unit=speed?20:100,value=speed?a.air.ias:baroAltitude(a)
    const selected=speed?(a.ap.at&&a.ap.limitedSpeed||a.ap.speed):a.ap.altitude
    const top=667,mid=724,bottom=790,step=32
    const marker=airbus?cyan:violet
    const offset=n=>mid+(value-n)*step/unit
    const face=airbus?'#364249':'#212e3c'
    rect(x,top,w,bottom-top,face)
    text(selected,x+w/2,662,12,marker)
    line(edge,top,edge,bottom,white,1.25)
    line(x,top,x+w,top,white)
    line(x,bottom,x+w,bottom,white)
    c.save();c.beginPath();c.rect(x,top,w,bottom-top);c.clip()
    const count=speed?2:5
    for(let i=-3;i<=3;i++){
      const n=(Math.floor(value/unit)+i)*unit
      if(speed&&n<0)continue
      const yy=offset(n)
      if(yy>=top+6&&yy<=bottom-6&&Math.abs(yy-mid)>16)
        text(n,edge+sign*7,yy+3.5,speed?12:10,white,speed?'right':'left')
      for(let j=0;j<count;j++){
        const y=yy-j*step/count
        if(y<top-2||y>bottom+2)continue
        line(edge,y,edge+sign*(j?3:6),y,white,j?1:1.35)
      }
      if(!speed&&n%500===0&&yy+6>=top-2&&yy+6<=bottom+2)line(x+9,yy+6,x+w-1,yy+6,white,1.25)
    }
    if(speed){
      const limit=maximumIAS(a)
      const next=configurationSpeed(a).next
      if(airbus&&!a.grounded&&next&&next<limit){
        const y=offset(next)
        if(y>top+3&&y<bottom-3){
          line(edge-9,y-2,edge,y-2,amber,1.5)
          line(edge-9,y+2,edge,y+2,amber,1.5)
        }
      }
      if(!a.grounded){
        const low=supportSpeed(a)
        const caution=clamp(offset(low*1.12),top,bottom)
        const floor=clamp(offset(low),top,bottom)
        if(caution<floor)rect(edge-4,caution,4,floor-caution,amber)
        if(floor<bottom){
          rect(edge-5,floor,5,bottom-floor,black)
          for(let y=floor;y<bottom;y+=8)rect(edge-5,y,5,4,'#fc4545')
        }
      }
      const start=clamp(offset(limit),top,bottom)
      if(start>top){
        rect(edge-5,top,5,start-top,black)
        for(let y=start;y>top;y-=8)rect(edge-5,y-4,5,4,'#fd5043')
      }
    }
    c.restore()
    const left=speed?x-1:x+3,right=speed?x+w-3:x+w+1
    const tip=edge-sign*3,inner=edge+sign*3
    outline([[left,mid-11],[right,mid-11],...(speed?[[inner,mid-6],[tip,mid],[inner,mid+6]]:[]),
      [right,mid+11],[left,mid+11],...(!speed?[[inner,mid+6],[tip,mid],[inner,mid-6]]:[])],black,white,1.3)
    const digits=String(round(value))
    text(digits,(left+right)/2,mid+5,digits.length>=5?11.7:14,airbus?green:white)
    if(speed&&value>=30&&Math.abs(a.iasRate)>=.6){
      // Project ten seconds at the current filtered acceleration.
      const y=clamp(offset(value+10*a.iasRate),top+3,bottom-3)
      const dir=Math.sign(a.iasRate),u=edge+3
      const tint=airbus?yellow:green
      line(u,mid,u,y,tint,1.75)
      for(const k of [-1,1])line(u,y,u+3*k,y+dir*5,tint,1.75)
    }
    const bug=offset(selected)
    if(bug>top+4&&bug<bottom-4){
      const p=edge-sign*5
      line(p,bug-5,edge,bug,marker,2);line(edge,bug,p,bug+5,marker,2)
    }
  }

  function headingScale(a,airbus){
    const h=headingOf(a),target=a.ap.heading
    const delta=((target-h+540)%360)-180
    c.save();c.beginPath();c.rect(628,781,105,17);c.clip()
    rect(628,781,105,17,airbus?'#303f48':'#112033')
    for(let i=-3;i<=3;i++){
      const tick=Math.floor(h/5)*5+i*5,x=682+(tick-h)*4.3
      line(x,781,x,tick%10?784:787,white)
      if(tick%10===0)text(headingText(tick).slice(0,2),x,796,10)
    }
    const x=682+delta*4.3,color=airbus?cyan:violet
    outline([[x-4,781],[x+4,781],[x,787]],color)
    line(682,781,682,790,yellow,2)
    c.restore()
  }

  function attitude(a) {
    const airbus=a.model==='a380',cue=airbus?green:violet,app=approaching(a)
    const p=a.ap,fma=flightModes(a)
    for(const [i,x] of [611,684,758].entries()){
      text(fma.active[i],x,633,12,green)
      text(fma.armed[i],x,646,10,airbus?cyan:white)
      if(i<2)line(x+36,624,x+36,648,'#84949d')
    }
    if(!airbus)line(580,648,789,648,'#677a90',.8)
    if(p.cmd||p.fd)text(p.cmd?airbus?'AP 1':'CMD':'FD',640,661,11,airbus?white:green)
    c.save()
    c.translate(684,724)
    c.beginPath()
    if(airbus)c.arc(0,0,55,0,Math.PI*2)
    else c.rect(-57,-57,114,112)
    c.clip()
    c.save();c.rotate(-a.bank);c.translate(0,a.pitch/rad*3.2)
    rect(-370,-370,740,370,airbus?'#167ec0':'#1c60bd')
    rect(-370,0,740,370,airbus?'#a76f40':'#964927')
    line(-290,0,290,0,white,1.7)
    c.restore()
    c.beginPath();c.rect(-49,-40,98,82);c.clip()
    c.rotate(-a.bank);c.translate(0,a.pitch/rad*3.2)
    for(let i=-32;i<=32;i++){
      const pitch=i*2.5,y=-8*i
      if(!i||Math.abs(a.pitch/rad-pitch)>22)continue
      const major=i%4===0,len=major?21:i%2===0?11:5
      if(!major&&Math.abs(pitch)>30)continue
      line(-len,y,len,y,white,major?1.35:1)
      if(major)for(const sign of [-1,1]){
        text(Math.abs(pitch),sign*30,y+3.5,10)
        if(!airbus)line(len*sign,y,len*sign,y+Math.sign(i)*3,white)
      }
    }
    c.restore()

    // The bank pointer rotates with the horizon. Its base shifts
    // independently to report aerodynamic sideslip.
    c.save();c.translate(684,724)
    for(const d of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
      c.save();c.rotate(d*rad)
      if(!d)outline([[-4,-65],[4,-65],[0,-58]],airbus?yellow:white)
      else if(Math.abs(d)===45)outline([[-2.3,-58],[2.3,-58],[0,-62]],white)
      else line(0,Math.abs(d)%30?-61:-65,0,-56,white,1.5)
      c.restore()
    }
    c.rotate(-a.bank)
    outline([[0,-56],[4,-49],[-4,-49]],black,airbus?yellow:white,1.5)
    const slip=clamp(-a.air.beta/rad*2,-16,16)
    rect(slip-5,-47,10,2.3,Math.abs(slip)>12?amber:white)
    c.restore()
    tape(a,true,airbus);tape(a,false,airbus)

    // Independently commanded pitch and bank axes. Suppress the pitch bar
    // only on manual flare, maintaining the lateral reference.
    if(p.fd&&!a.grounded){
      const dx=clamp((p.cmdBank-a.bank/rad)*1.3,-39,39)
      const dy=clamp(-(p.cmdPitch-a.pitch/rad)*3.2,-39,39)
      for(const [color,width] of [[black,3.6],[cue,2.1]]){
        if(!manualFlare(a))line(651,724+dy,717,724+dy,color,width)
        line(684+dx,694,684+dx,754,color,width)
      }
    }
    if(a.terrainRisk){
      rect(653,681,62,16,black)
      text(a.terrainRisk.urgent?"PULL UP":"TERRAIN",684,693,12,a.terrainRisk.urgent?"#ff5544":amber)
    }else if(blockedApproach(a)){
      rect(653,681,62,16,black)
      text('RWY OCC',684,693,12,'#ff5544')
    }
    const marker=flightPathMarker(a)
    if(marker){
      const x=684+marker.x,y=724+marker.y
      for(const [color,width] of [[black,3.1],[green,1.5]]){
        c.beginPath();c.arc(x,y,4.4,0,2*Math.PI)
        c.strokeStyle=color;c.lineWidth=width;c.stroke()
        for(const k of [-1,1])line(x+k*4.4,y,x+k*10,y,color,width)
        line(x,y-4.4,x,y-8,color,width)
      }
    }
    const ref=airbus?yellow:white
    for(const sign of [-1,1]){
      const out=684+sign*43,elbow=684+sign*(airbus?18:14)
      outline([[out,722],[elbow,722],[elbow,731],[elbow+sign*3,731],[elbow+sign*3,726],[out,726]],black,ref,1.35)
    }
    outline([[681,721],[687,721],[687,727],[681,727]],black,yellow,1.4)
    if(app){
      const off=clamp(deviation(a)*1.9,-50,50),along=clamp(a.x*1.41,-43,43)
      for(let i=-2;i<=2;i++){
        if(i){ring(735,724+22*i,1.65);ring(684+20*i,789,1.65)}
      }
      line(730,724,740,724,yellow,1.5);line(684,784,684,794,yellow,1.5)
      for(const [x,y] of [[735,724+off],[684-along,789]])
        outline([[x,y-5],[x+4,y],[x,y+5],[x-4,y]],violet,black,.7)
    }else headingScale(a,airbus)
    if(a.grounded&&!a.touch&&!a.ground.rejected&&a.flaps>=9.99){
      const v=takeoffSpeeds(a)
      for(const [name,kn] of [['1',v.v1],['R',v.vr],['2',v.v2]]){
        const y=724+(a.air.ias-kn)*1.6
        if(y<671||y>787)continue
        line(617,y,623,y,green,2)
        text(name,627,y+3,10,green)
      }
    }
    if(!a.grounded&&radioHeight(a)*feet<2500){
      const ra=round(radioHeight(a)*feet)
      rect(658,765,52,14,'#06121bd9')
      text('RA '+ra,684,776,11,airbus?green:white)
    }
    // Expanded near zero for fine control on final approach.
    const rate=round(baroRate(a)*60*feet)
    const vsY=n=>724-Math.sign(n)*Math.min(53,Math.log2(1+Math.abs(n)/1000)*19)
    for(const n of [-6000,-4000,-2000,-1000,-500,0,500,1000,2000,4000,6000]){
      const y=vsY(n)
      line(784,y,n%1000?787:n?789:792,y,n?white:yellow,1.2)
    }
    line(793,724,784,vsY(rate),airbus?green:white,1.9)
    text(a.air.stall?'STALL':'M '+a.air.mach.toFixed(2),601,814,11,a.air.stall?'#ff5544':green)
    text('V/S',645,814,10,cyan)
    text((rate>0?'+':'')+rate,713,814,12,white,'right')
    const d=a.system.instruments
    // Teaching cue only. Compare with the simulated airfield bulletin.
    const mismatch=radioHeight(a)*feet<2500&&Math.abs((d?.baro??1013)-(a.qnh??1013))>=5
    const color=mismatch?'#ffb54d':airbus?cyan:green
    if(mismatch)text('QNH '+a.qnh,760,800,9,color)
    if(d?.std){
      outline([[744,803],[776,803],[776,817],[744,817]],'transparent',color,1)
      text('STD',760,814,11,color)
      if(!mismatch&&d.preset!==1013)text('PRE '+d.preset,762,800,9,cyan)
    }else text((d?.baro??1013)+' hPa',760,814,11,color)
  }
  function compass(a) {
    c.save();c.translate(924,781)
    c.beginPath();c.rect(-104,-158,208,195);c.clip()
    const nd=a.system.instruments?.nd,airbus=a.model==='a380'
    if(nd===1||nd===2)drawRose(c,a,text,line,nd===2)
    else if(a.grounded)drawSurface(c,a,text)
    else{
      const {range}=airFrame(a)
      c.setLineDash([4,4])
      for(const d of [118/3,236/3]){
        ring(0,0,d,-2.98,-.16,airbus?'#7296a8':'#748098')
        text(round(range*d/118*10)/10,-.80*d,-.6*d+3,10,cyan)
      }
      c.setLineDash([])
      ring(0,0,118,-2.95,-.19,white)
      const hdg=headingOf(a)
      for(let i=-12;i<=12;i++){
        const mark=(Math.floor(hdg/5)*5+i*5+360)%360
        c.save();c.rotate((mark-hdg)*rad)
        line(0,-118,0,mark%10?-113:-109)
        if(mark%30===0)text(mark/10||36,0,-96,13)
        c.restore()
      }
      drawAirMap(c,a,text,line)
    }
    const mag=airbus?white:green,gs=round(Math.hypot(a.vs,a.vx)*knots)
    text(ndField(a).airport,-100,-145,12,mag,'left')
    text('RW '+ndField(a).runway,-100,-131,11,cyan,'left')
    text('GS',44,-145,10,white,'left')
    text(gs+' KT',100,-145,11,mag,'right')
    text('TAS '+round(a.air.airspeed*knots),100,-131,11,white,'right')
    if(airbus)line(-24,-133,24,-133,white)
    else outline([[-23,-155],[-23,-133],[-6,-133],[0,-127],[6,-133],[23,-133],[23,-155]],null,white)
    text(heading(a)+'°',0,-138,17,airbus?green:white)
    if(airbus)outline([[0,-126],[-4,-132],[4,-132]],yellow)
    const wind=windData(a)
    text(wind.speed?wind.from+'°/'+wind.speed+' KT':'---°/0 KT',-100,34,10,white,'left')
    if(wind.speed){
      c.save();c.translate(-25,30);c.rotate(wind.relative)
      line(0,-6,0,6,white,1.4)
      line(0,6,-3,2,white,1.4);line(0,6,3,2,white,1.4);c.restore()
    }
    text('MAG',6,34,10,green)
    text('HDG '+headingText(a.ap.heading),100,34,11,airbus?cyan:violet,'right')
    c.restore()
  }
  const draw={c,rect,line,text,ring,outline,white,green,cyan,violet,black,amber,yellow}
  function paint(a){
    c.clearRect(574,620,1065,202)
    if(!a.system.bus)return
    rect(574,620,1065,202,a.model==='a380'?'#020c12':'#060a10')
    attitude(a);compass(a);drawEngineDisplays(a,draw)
  }
  atlases.set(canvas,()=>{
    bound=true
    return ()=>{
      if(!pending)return false
      const a=pending
      pending=null
      if(blank&&!a.system.bus)return false
      paint(a)
      blank=!a.system.bus
      return true
    }
  })
  return a=>{
    if(bound)pending=a
    else paint(a)
  }
}

export function analysisPanel(stats,graph) {
  const history=[]
  graph.width=520;graph.height=96
  graph.setAttribute('aria-label','最近 12 秒的升阻比变化')
  const c=graph.getContext('2d')
  c.scale(2,2)
  return a=>{
    const f=a.air
    const ratio=f.drag>1?f.lift/f.drag:0
    const values=[
      ['真空速',(f.airspeed*knots).toFixed(1)+' kt'],['地速',(Math.hypot(a.vs,a.vx)*knots).toFixed(1)+' kt'],
      ['迎角',(f.alpha/rad).toFixed(1)+'°'],['侧滑角',(f.beta/rad).toFixed(1)+'°'],['马赫数',f.mach.toFixed(2)],
      ['升力',round(f.lift/1000)+' kN'],['阻力',round(f.drag/1000)+' kN'],
      ['载荷系数',(f.lift/(jet.g*a.mass)).toFixed(2)+' g'],['升阻比',ratio.toFixed(2)]
    ]
    stats.innerHTML=values.map(([k,v])=>'<div>'+k+'<b>'+v+'</b></div>').join('')
    const span=12
    if(!history.length||history.at(-1)[0]!==a.time)history.push([a.time,ratio])
    while(history[0][0]<a.time-span)history.shift()
    const low=Math.floor(Math.min(...history.map(p=>p[1])))-1
    const high=Math.ceil(Math.max(...history.map(p=>p[1])))+1
    c.clearRect(0,0,260,48)
    c.fillStyle='#0d1d2a66';c.fillRect(0,3,260,44)
    c.strokeStyle='#c6e7fc25';c.lineWidth=.6;c.beginPath()
    for(let i=0;i<=12;i++){
      c.moveTo(30+i*19,3);c.lineTo(30+i*19,47)
    }
    for(let y=3;y<=47;y+=11){c.moveTo(30,y);c.lineTo(258,y)}
    c.stroke()
    c.fillStyle='#bad0df';c.font='10px monospace'
    c.fillText(high,1,12);c.fillText(low,1,46)
    c.strokeStyle='#ffbd22';c.lineWidth=1.8;c.lineJoin='round';c.beginPath()
    let y
    for(const [time,r] of history){
      y=47-44*(r-low)/(high-low)
      c.lineTo(258-(a.time-time)*19,y)
    }
    c.stroke();c.beginPath();c.arc(258,y,2,0,Math.PI*2)
    c.fillStyle='#ffbd22';c.fill()
  }
}
