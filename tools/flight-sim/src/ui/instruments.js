import { feet,knots,jet,clamp } from '../sim/aero.js'
import {takeoffSpeeds} from '../sim/runway.js'
import {approaching,deviation,annunciations,manualFlare} from '../sim/guidance.js'
import {rad} from '../sim/regions.js'

const round=Math.round
const digits=(n)=>String(round(n)).padStart(3,'0')
const degrees=a=>((a/rad)%360+360)%360
export const heading=a=>digits(degrees(a.yaw+a.region.magnetic*rad)%360)

export function instruments(canvas) {
  const c=canvas.getContext('2d')
  const white='#edf4f9', green='#74df94', cyan='#8bddfa', violet='#f86eef', black='#080e1a'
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
  function tape(x,y,w,h,value,unit) {
    c.save()
    c.beginPath();c.rect(x,y,w,h);c.clip()
    rect(x,y,w,h,'#162742')
    const mid=y+h/2
    for (let j=-4;j<=4;j++) {
      const tick = Math.floor(value/unit)+j
      if (unit===20 && tick<0)continue
      const yy=mid+(value/unit-tick)*32
      const right=unit===20
      const edge=right?x+w:x
      text(tick*unit,x+w/2+(right?-2:2),yy+3,11)
      line(edge,yy,edge+(right?-5:5),yy)
      line(edge,yy+16,edge+(right?-3:3),yy+16)
    }
    rect(x,mid-12,w,24,black)
    c.strokeStyle=white;c.strokeRect(x+.5,mid-12,w-1,24)
    text(round(value),x+w/2,mid+5,14)
    c.restore()
  }
  function attitude(a) {
    c.save()
    c.translate(684,724)
    c.beginPath();c.rect(-57,-72,114,144);c.clip()
    c.rotate(-a.bank)
    c.translate(0,a.pitch/rad*3.2)
    rect(-230,-260,460,260,'#146bd3')
    rect(-230,0,460,260,'#854127')
    for(let i=-6;i<=6;i++){
      const y=16*i, len=i===0?200:i%2?12:23
      line(-len,y,len,y,white,i?1:2)
      if(i&&i%2===0)text(Math.abs(5*i),32,y+4,10)
    }
    c.restore()
    for(const d of [-45,-30,-20,-10,0,10,20,30,45]){
      c.save();c.translate(684,724);c.rotate(d*rad)
      line(0,-66,0,d%30?-62:-59,white,1.5)
      c.restore()
    }
    c.save();c.translate(684,724);c.rotate(-a.bank)
    c.beginPath();c.moveTo(0,-59);c.lineTo(4,-52);c.lineTo(-4,-52)
    c.fillStyle=white;c.fill();c.restore()
    line(641,724,669,724,'#ffcb3e',3)
    line(699,724,727,724,'#ffcb3e',3)
    rect(681,721,6,6,'#ffca31')
    tape(580,652,43,144,a.air.ias,20)
    tape(742,652,48,144,(a.h+a.region.elevation)*feet,100)
    if(a.ap.fd&&!a.grounded){
      const cueX=clamp((a.ap.cmdBank-a.bank/rad)*1.3,-44,44)
      const cueY=clamp(-(a.ap.cmdPitch-a.pitch/rad)*3.2,-49,49)
      if(!manualFlare(a))line(653,724+cueY,715,724+cueY,violet,2)
      line(684+cueX,696,684+cueX,752,violet,2)
    }
    if(approaching(a)){
      const off=clamp(deviation(a)*1.9,-55,55)
      for(let i=-2;i<=2;i++)ring(736,724+23*i,1.6)
      rect(733,721+off,6,6,violet)
      const along=clamp(a.x*1.41,-43,43)
      for(let i=-2;i<=2;i++)ring(684+20*i,790,1.6)
      rect(681-along,787,6,6,violet)
    }
    const fma=annunciations(a)
    for(const [i,x] of [611,684,758].entries()){
      text(fma.active[i],x,633,12,green)
      text(fma.armed[i],x,646,10,white)
      if(i<2)line(x+36,624,x+36,648,'#74808e')
    }
    if(a.ap.cmd||a.ap.fd)text(a.ap.cmd?'CMD':'FD',684,669,11,green)
    if(a.grounded&&!a.touch&&!a.ground.rejected&&a.flaps>=9.99){
      const v=takeoffSpeeds(a)
      for(const [name,kn] of [['1',v.v1],['R',v.vr],['2',v.v2]]){
        const y=724+(a.air.ias-kn)*1.6
        if(y<655||y>790)continue
        line(619,y,625,y,green,2)
        text(name,631,y+3,10,green)
      }
    }
    if(!a.grounded&&a.h*feet<2500)text('RA '+round(a.h*feet),684,778,11,white)
    text(round(a.vh*60*feet)+' FT/MIN',704,809,12,cyan)
    if(a.air.stall)text('STALL',611,809,12,'#ff5544')
  }
  function compass(a) {
    c.save();c.translate(924,781)
    c.beginPath();c.rect(-103,-157,206,177);c.clip()
    for(let d of [44,85,120])ring(0,0,d,-2.95,-.19,d===120?white:'#58677f')
    const hdg=degrees(a.yaw+a.region.magnetic*rad)
    for(let i=0;i<360;i+=5){
      c.save();c.rotate((i-hdg)*rad)
      line(0,-120,0,i%10?-115:-110)
      if(i%30===0)text(i/10,0,-96,13)
      c.restore()
    }
    c.save();c.rotate(-a.yaw)
    const cross=clamp(-a.x/18,-83,83)
    line(cross,21,cross,-123,violet,2)
    c.restore()
    line(-11,6,0,-7);line(0,-7,11,6);line(0,-7,0,10)
    text(heading(a)+'°',0,-138,18)
    text(a.region.airport+' '+a.region.runway,-91,-132,11,green,'left')
    text(round(Math.hypot(a.vs,a.vx)*knots)+' KT',92,-132,11,green,'right')
    c.restore()
  }
  function engines(a) {
    text('N1  %',1201,645,14,cyan,'left')
    const mode=a.system.reversePower>0?(a.system.reversePower===1?'REV':'TRANS'):a.ap.at?(a.ap.thrust||'SPD'):a.throttle>.93?'TO':a.throttle<.01?'IDLE':'MAN'
    text(mode,1388,645,13,green)
    a.spool.forEach((n,i)=>{
      const x=1214+i*54
      const on=a.system.idle[i]>0&&a.system.feed[i]&&a.system.tank[i]>0
      const n1=(on?21*a.system.idle[i]:0)+n*79
      rect(x-4,675,8,69,'#1a3646')
      for(let j=0;j<=5;j++)line(x+5,744-j*13.6,x+9,744-j*13.6,j===5?'#ff6969':white)
      text(i+1,x,756,10,cyan)
      rect(x-4,744-n1*.68,8,n1*.68,green)
      const target=a.system.levers[i]
      line(x-13,744-target*54-14,x+13,744-target*54-14,violet,2)
      text(on?n1.toFixed(1):'OFF',x,668,14,on?white:'#ff9739')
      text(round(a.air.engines[i]/1000),x,772,14)
    })
    text('THRUST    kN',1300,795,13,cyan)
    const labels=[['GEAR',a.gear>=.999?'DOWN':a.gear<=.01?'UP':'TRANSIT'],['FLAPS',round(a.flaps)+'°'],
      ['THR',round(a.throttle*100)+'%'],['BRAKE',a.system.parking?'PARK':a.system.rto?'RTO':a.brake?'ON':a.system.autobrake?'ARM '+a.system.autobrake:'OFF'],['MACH',a.air.mach.toFixed(3)],['MASS',(a.mass/1000).toFixed(1)+' t']]
    labels.forEach(([name,val],i)=>{
      text(name,1453,647+i*30,14,cyan,'left')
      text(val,1630,647+i*30,15,green,'right')
    })
  }
  return a=>{
    c.clearRect(0,0,1672,941)
    if(!a.system.bus)return
    attitude(a);compass(a);engines(a)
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
