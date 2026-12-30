import {aircraftWind,windProfile,windVector} from '../sim/wind.js'
import {fanN1} from '../sim/fan.js'
import {brakeCaution} from '../sim/brake-heat.js'
import {jet,knots,jetFor,clamp,hasReverser} from '../sim/aero.js'
import {rad} from '../sim/regions.js'

const round=Math.round
export function engineGauge(a,i){
  const s=a.system
  const on=s.idle[i]>0&&s.feed[i]&&s.tank[i]>0
  const n1=fanN1(a,i)
  const reverse=hasReverser(a,i)&&s.reversePower>0?(s.reversePower===1?'REV':'TRANS'):''
  return {on,n1,reverse}
}

export function fuelFlow(a,i){
  const s=a.system
  return s.idle[i]===1&&s.feed[i]&&s.tank[i]>0?(.17+1.92*a.spool[i]**1.6)*3600*jetFor(a).thrust/jet.thrust:0
}
export function systemRows(a){
  const s=a.system,g=a.ground
  const gear=['GEAR',a.gear>=.999?'DOWN':a.gear<=.01?'UP':'TRANSIT']
  const pct=n=>round(n*100)+'%'
  const angle=n=>(n/rad).toFixed(1)+'°'
  switch(s.instruments?.sysPage){
    case 1:return [...s.tank.map((n,i)=>['T'+(i+1),(s.feed[i]?'ON ':'OFF ')+(n/1000).toFixed(2)+' t']),
      ['FOB',(s.tank.reduce((u,v)=>u+v,0)/1000).toFixed(2)+' t'],['FF',round(s.tank.reduce((sum,_,i)=>sum+fuelFlow(a,i),0))+' kg/h']]
    case 2:return [['HYD',pct(s.hyd)],['AIL',pct(s.aileron)],['ELEV',pct(s.elevator)],['RUD',pct(s.rudder)],
      ['SPLR',pct(s.spoiler)],['TRIM',angle(a.trim)]]
    case 5:{
      const axes=aircraftWind(a)
      return [...windProfile(a).map(r=>[r.height?r.height+' M':'FIELD',r.label]),
        ['NOW',windVector(a.wind,a.crosswind,a.region.magnetic).label],
        [axes.head<0?'TAIL':'HEAD',round(Math.abs(axes.head)*knots)+' kt'],
        ['CROSS',(Math.abs(axes.cross)*knots<.5?'':axes.cross>0?'L ':'R ')+round(Math.abs(axes.cross)*knots)+' kt']]
    }
    case 4:return [['HEAD',round(a.wind*knots)+' kt'],['CROSS',round(a.crosswind*knots)+' kt'],
      ['UP',(a.gustSample?.up??0).toFixed(2)+' m/s'],['RHO',a.air.density.toFixed(3)+' kg/m³'],
      ['AOA',angle(a.air.alpha)],['L/W',(a.air.lift/(jet.g*a.mass)).toFixed(2)]]
    case 3:return [gear,['NWS',angle(g.steer)],['BRK L',pct(g.brake[0])],['BRK R',pct(g.brake[1])],
      ['TEMP L',round(g.temps[0])+'°C'],['TEMP R',round(g.temps[1])+'°C']]
    default:return [gear,['FLAPS',round(a.flaps)+'°'],['THR',pct(a.throttle)],
      ['BRAKE',s.parking?'PARK':s.rto?'RTO':a.brake?'ON':s.autobrake?'ARM '+s.autobrake:'OFF'],
      ['MACH',a.air.mach.toFixed(3)],['MASS',(a.mass/1000).toFixed(1)+' t']]
  }
}

// Retain the four independent engine hit regions. The secondary rows
// report quantities the simulator models, without inventing EGT or N2.
export function drawEngineDisplays(a,draw){
  const {c,text,line,rect,ring,outline,white,green,cyan,violet,black,amber}=draw
  const s=a.system,airbus=a.model==='a380',detail=s.instruments?.n1Page===1
  const digits=airbus?green:white,label=airbus?white:cyan
  const rev=s.reversePower
  const mode=rev>0?(rev===1?'REV':'TRANS'):a.ap.at&&a.ap.limitedSpeed?'SPD LIM':a.ap.at?(a.ap.thrust||'SPD'):a.throttle>.93?'TO':a.throttle<.01?'IDLE':'MAN'
  const caption=airbus?({'THR REF':'TOGA',SPD:'SPEED'}[mode]||mode):mode
  text(airbus?'ENG':'EICAS',1195,639,12,label,'left')
  text('N1 %',1296,639,14,cyan)
  text(caption,1410,639,12,mode==='TRANS'?amber:green,'right')
  if(detail)text('LEVER %',1296,650,10,cyan)
  const sat=a.air.temperature
  text('SAT '+round(sat-273.15)+'°C',1195,651,10,digits,'left')
  text('TAT '+round(sat*(1+.2*a.air.mach**2)-273.15)+'°C',1410,651,10,digits,'right')
  const dialY=686,r=22
  const angle=pct=>airbus?(-199+2.16*pct)*rad:(-90+2.35*pct)*rad
  for(let i=0;i<4;i++){
    const x=1214+i*54
    const {on,n1,reverse}=engineGauge(a,i)
    const tint=on?digits:amber,target=s.levers[i]
    text(airbus?'E'+(i+1):i+1,x,659,12,label)
    const point=(value,d)=>[x+Math.cos(angle(value))*d,dialY+Math.sin(angle(value))*d]
    // A filled swept arc on the Boeing display, an open scale on Airbus.
    if(!airbus&&n1>0){
      c.beginPath();c.moveTo(x,dialY);c.arc(x,dialY,r,angle(0),angle(n1));c.closePath()
      c.fillStyle=on?'#68727c':'#79562b';c.fill()
    }
    ring(x,dialY,r,angle(0),angle(100),on?white:amber)
    for(let k=0;k<=100;k+=10){
      line(...point(k,k%20?20:18),...point(k,r),white,k%20?.8:1.25)
    }
    ring(x,dialY,r+.3,angle(97),angle(102),'#ff5749')
    line(...point(100,16),...point(100,24),'#ff5749',1.9)
    if(on&&!reverse){
      const command=21+79*target
      line(...point(command,18),...point(command,25),violet,2.2)
    }
    line(x,dialY,...point(n1,18.5),tint,2.2)
    ring(x,dialY,1.5,0,Math.PI*2,tint)
    if(airbus){
      text('0',x-17,701,9)
      text('10',x+17,701,9)
    }else{
      // The zero and reference markings flank the open quadrant.
      text('0',x-6,674,9)
      text('10',x-17,694,8)
      c.strokeStyle=on?'#b7cad5':amber;c.lineWidth=.9;c.strokeRect(x-22,712,44,17)
    }
    text(!airbus&&!on&&n1<.05?'OFF':n1.toFixed(1),x,725,14,tint)
    const state=s.start[i]?'START':!on?'OFF':reverse
    if(state){
      const color=state==='REV'?green:amber
      if(airbus&&reverse&&on){
        c.strokeStyle=color;c.lineWidth=1;c.strokeRect(x-21.5,733,43,15)
      }
      if(airbus||detail||on||s.start[i]||n1>=.05)text(state,x,745,12,color)
    }else if(detail)text(round(target*100)+'%',x,745,12,cyan)
    const thrust=round(a.air.engines[i]/1000)
    text(detail?(s.tank[i]/1000).toFixed(2):thrust,x,774,14,detail&&!s.feed[i]?amber:tint)
    text(round(fuelFlow(a,i)),x,808,14,tint)
  }
  text(detail?'TANK  t':'THRUST  kN',1296,758,11,cyan)
  text('FF  kg/h',1296,792,11,cyan)
  drawSystems(a,draw)
}

// The six rows preserve the original clickable areas. Diagram positions
// follow actual deflections and quantities, independent of lever targets.
function drawSystems(a,draw){
  const {c,text,line,rect,ring,outline,white,green,cyan,black,amber}=draw
  const g=a.ground,s=a.system,airbus=a.model==='a380'
  const page=s.instruments?.sysPage||0,legend=airbus?white:cyan
  const digits=airbus?green:white,dim='#81919e',x=1538
  const rows=systemRows(a)
  function gear(y,tint){
    const down=a.gear>=.999,stowed=a.gear<=.01
    for(const [dx,dy] of [[0,-5],[-22,3],[-8,6],[8,6],[22,3]]){
      const px=x+dx,py=y+dy
      if(airbus){
        outline([[px-5,py-4],[px+5,py-4],[px,py+4]],down?green:null,stowed?dim:tint)
      }else{
        c.strokeStyle=stowed?dim:tint;c.lineWidth=1;c.strokeRect(px-4,py-4,8,8)
        if(down)rect(px-2.5,py-2.5,5,5,green)
      }
      if(!down&&!stowed)line(px-3,py-3,px+3,py+3,amber,1.4)
    }
  }
  function hinge(y,angle,command){
    const point=d=>[x+24*Math.cos(d),y+24*Math.sin(d)]
    outline([[x-29,y],[x-24,y-3],[x-3,y-1],[x-3,y+2],[x-23,y+2]],null,white)
    ring(x,y,1.8)
    line(x,y,...point(angle),green,2.5)
    if(command!==undefined){
      for(const deg of [0,10,20,30])line(...point(deg*rad),x+28*Math.cos(deg*rad),y+28*Math.sin(deg*rad),dim)
      if(Math.abs(command-angle)>.01)line(x,y,...point(command),cyan,1)
    }
  }
  function wheel(y,value,color){
    for(const d of [-1,1]){
      ring(x+d*9,y,7,0,2*Math.PI,dim)
      if(value>0)ring(x+d*9,y,5,-Math.PI/2,-Math.PI/2+Math.PI*2*clamp(value,0,1),color)
      line(x+d*9-2,y,x+d*9+2,y,white)
    }
  }
  function tank(i,y){
    // Keep the valve clear of the full right-aligned "OFF 00.00 t" field.
    const l=x-52,r=l+31,sign=i<2?-1:1,level=clamp(s.tank[i]/Math.max(1,s.fuel),0,1)
    const ok=s.feed[i]&&s.tank[i]>0
    const color=ok?green:amber
    // Fuel quantity is relative to the load at scenario start.
    outline([[l,y-6],[r,y-6],[r,y+4],[r-4,y+6],[l+4,y+6],[l,y+4]],null,white)
    rect(sign<0?r-2-27*level:l+2,y-4,27*level,8,'#34876d')
    const p=r+11
    line(r,y,p-6,y,dim);ring(p,y,6,0,Math.PI*2,color)
    if(ok)line(p-6,y,p+6,y,color,1.8)
    else line(p,y-6,p,y+6,color,1.8)
  }
  function controls(i,y,tint){
    if(i===0){
      ring(x,y,9,0,Math.PI*2,tint)
      line(x,y,x-7*Math.cos(s.hyd*Math.PI),y-7*Math.sin(s.hyd*Math.PI),tint,2)
      text(s.hydPump?'ON':'OFF',x+14,y+3,10,s.hydPump?green:amber,'left')
    }else if(i<4){
      const def=[0,s.aileron,s.elevator,s.rudder][i]
      const u=x+24*clamp(def,-1,1)
      for(const d of [-24,-12,0,12,24])line(x+d,y-6,x+d,y+(d?d%24?0:5:7),d?dim:white)
      outline([[u-4,y+7],[u+4,y+7],[u,y-2]],black,green,1.6)
    }else if(i===4){
      for(let j=-2;j<=2;j++){
        const u=x+10*j
        line(u-4,y+4,u+4,y+4,white)
        if(s.spoiler>.01)outline([[u-4,y+3],[u+4,y+3],[u,y+3-11*s.spoiler]],green)
      }
    }else hinge(y,-a.trim)
  }
  for(let i=0;i<6;i++){
    const [name,val]=rows[i],y=640+30*i
    const caution=name==='TAIL'||val==='TRANSIT'||page===1&&i<4&&(!s.feed[i]||!s.tank[i])||
      page===2&&!i&&s.hyd<.35||page===3&&i>3&&g.temps[i-4]>=brakeCaution
    const tint=caution?amber:val==='DOWN'?green:digits
    text(name,1452,y+5,13,legend,'left')
    text(val,1630,y+5,page===1&&i<4?13:14,tint,'right')
    if(name==='GEAR')gear(y,tint)
    else if(page===1&&i<4)tank(i,y)
    else if(page===2)controls(i,y,tint)
    else if(page===3){
      if(i===1){
        c.save();c.translate(x,y);c.rotate(g.steer)
        for(const d of [-4,4]){c.strokeStyle=green;c.lineWidth=1.4;c.strokeRect(d-2,-7,4,14)}
        line(-2,0,2,0,white);c.restore()
      }else if(i<4)wheel(y,g.brake[i-2],green)
      else wheel(y,g.temps[i-4]/brakeCaution,tint)
    }else if(page===5&&i<4&&val!=='CALM'){
      const angle=(parseInt(val)-a.region.magnetic)*rad-a.yaw
      c.save();c.translate(x,y);c.rotate(angle)
      line(0,-9,0,9,cyan,2);line(0,9,-5,3,cyan,2);line(0,9,5,3,cyan,2)
      c.restore()
    }else if(page===4&&i!==3){
      const fraction=[a.wind/16,a.crosswind/10,(a.gustSample?.up??0)/3,0,a.air.alpha/.35,a.air.lift/(jet.g*a.mass)-1][i]
      line(x-19,y,x+19,y,dim)
      line(x,y-5,x,y+5,white)
      line(x,y,x+19*clamp(fraction,-1,1),y,green,3)
    }else if(!page){
      if(i===1)hinge(y-4,a.flaps*rad,a.flapTarget*rad)
      if(i===2)for(let j=0;j<4;j++){
        const u=x+(j-1.5)*12,v=y+7-14*s.levers[j]
        line(u,y-7,u,y+7,dim,1.2)
        line(u-4,v,u+4,v,green,2.6)
      }
      if(i===3)wheel(y,Math.max(...g.brake),green)
    }
    if(i===3)line(1452,y+15,1630,y+15,dim,.8)
  }
  const title=['STATUS','FUEL','F/CTL','WHEEL','AIR DATA','WIND'][page]
  text(airbus?'ECAM':'EICAS',1452,815,11,legend,'left')
  text(title,1630,815,12,legend,'right')
  if(airbus)line(1630-title.length*7.3,817,1630,817,white)
}
