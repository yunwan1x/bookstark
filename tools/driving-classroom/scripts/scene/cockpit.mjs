import * as T from 'three'
import {group,box,ring,rod,tube,oval,panel,mesh,material,bright,disk,PI,H,fold} from './kit.mjs'
import {glyphs} from '../../src/scene/plates.js'
import {steeringPad} from './steering.mjs'
import {tilt,hub} from '../../src/model/optics.js'
const leather=material('Leather',0x25262a,.439,.035)
const thread=material('Stitch',0x939494,.71,.014),black=material('Control',0x16171a,.53,.05)
const deep=material('Dial',0x0c1014,.6,0),silver=material('Satin',0xafb2b6,.276,.66)
const edge=material('Chrome',0xb9c4ce,.186,.95),matte=material('Black',0x171a1d,.55)
const ivory=bright('Etch',0xe2e7ea,.33),red=bright('Pointer',0xff6335,.62)
const turquoise=bright('DashGreen',0x60dbbe,.8)
function type(g,m,text,x,y,z,h,weight=.111){
  const spacing=.80*h
  for(let i=0;i<text.length;i++){
    const cx=x+(i-text.length/2+.5)*spacing
    for(const path of glyphs[text[i]]||[])for(let j=0;j<path.length-2;j+=2){
      const x1=(+path[j]-3)*h*.09,y1=(4.5-path[j+1])*h/9
      const x2=(+path[j+2]-3)*h*.09,y2=(4.5-path[j+3])*h/9
      box(g,m,[Math.hypot(x2-x1,y2-y1)+h*weight*.48,h*weight,.00021],[cx+(x1+x2)/2,y+(y1+y2)/2,z],0,[0,0,Math.atan2(y2-y1,x2-x1)])
    }
  }
}
export function cockpit(parent,low){
  const rotor=group(parent,'Rotor')
  const radius=.174
  ring(rotor,leather,radius,.0179,[0,0,0],[],low?68:112,low?12:22)
  for(const s of [-1,1]){
    ring(rotor,black,.1583,.00091,[0,0,s*.0083],[],84,6)
    const n=low?56:96
    for(let j=0;j<n;j++){
      const a=2*PI*j/n
      if(Math.abs(Math.sin(a))<.164||Math.sin(a)<-.966)continue
      const r=.1583,b=a+.034
      rod(rotor,thread,low?.00066:.00046,[Math.cos(a)*r,Math.sin(a)*r,s*.0093],[Math.cos(b)*(r+.0021),Math.sin(b)*(r+.0021),s*.01259],5)
    }
  }
  steeringPad(rotor,low,{leather,black,silver,edge,thread,type})
  // A contrasting leather seam at 12 o'clock stays attached while steering.
  const witness=material('LeatherMark',0xdbd6ca,.62,.022)
  for(const a of [-.018,0,.018])ring(rotor,witness,.018,.00175,[radius*Math.sin(a),radius*Math.cos(a),0],[0,H,0],16,5)
  // The ring itself remains circular and concentric.
  for(const angle of [.94,-.94,2.24,-2.24]){
    const p=group(rotor,'Join',[Math.sin(angle)*radius,Math.cos(angle)*radius,0],[0,0,-angle])
    ring(p,black,.018,.0007,[0,0,0],[0,H,0],18,5)
  }
  fold(rotor)
  const interior=group(parent,'Controls')
  disk(interior,black,.056,.17,[hub[0],hub[1]-.043,hub[2]-.106],[H+tilt,0,0])
  for(const d of [-1,1]){
    const stalk=group(interior,'Stalk',[hub[0],.873,-1.928],[0,d<0?PI:0,.051])
    rod(stalk,matte,.012,[.035,0,0],[.194,.003,.009])
    for(let j=0;j<3;j++)rod(stalk,black,.0174,[.152+j*.019,0,.011],[.17+j*.019,.001,.011],18)
    for(let j=0;j<3;j++)box(stalk,ivory,[.008,.0023,.034],[.165+.017*j,.002,.01])
  }
  const gauges=group(interior,'InstrumentPanel',[-.342,.936,-1.966],[-.197,0,0])
  box(gauges,deep,[.291,.126,.019],[0,0,-.015],.009)
  for(const s of [-1,1]){
    const dial=group(gauges,'Gauge',[s*.083,0,0])
    disk(dial,deep,.057,.012,[0,0,0],[H,0,0],48)
    ring(dial,edge,.056,.0025,[0,0,.006])
    ring(dial,black,.049,.002,[0,0,.01])
    const ticks=s<0?40:44
    for(let k=0;k<=ticks;k++){
      const a=(k/ticks-.5)*4.46
      const major=k%(s<0?5:4)===0
      if(major)type(dial,s<0&&k>=35?red:ivory,String(s<0?k/5:k*5),Math.sin(a)*.034,Math.cos(a)*.034,.011,.0051,.13)
      const r=major?.044:.0467
      box(dial,s<0&&k>=34?red:ivory,[major?.0022:.00093,major?.009:.004,.001],[Math.sin(a)*r,Math.cos(a)*r,.011],0,[0,0,-a])
    }
    type(dial,ivory,s<0?'X1000 RPM':'KM/H',0,-.021,.01,s<0?.00325:.00387,.101)
    const needle=group(parent,s===1?'SpeedPointer':'TachPointer')
    const pointer=group(needle,'Marker')
    box(pointer,red,[.0021,.049,.0014],[0,.017,0])
    fold(pointer)
    disk(dial,matte,.006,.005,[0,0,.013],[H,0,0])
  }
  box(gauges,black,[.045,.037,.003],[0,.013,0])
  // A raised rim around the recessed radio, in line with the centre vents.
  const consoleDeck=group(interior,'Audio',[.027,.861,-1.886],[-.465,0,0])
  box(consoleDeck,black,[.112,.059,.003],[0,0,0],.001)
  box(consoleDeck,deep,[.104,.049,.002],[0,0,.002],.001)
  type(consoleDeck,turquoise,'FM',-.036,.013,.0034,.005,.105)
  type(consoleDeck,turquoise,'87',-.006,.003,.0034,.013,.095)
  type(consoleDeck,turquoise,'5',.012,.003,.0034,.013,.095)
  box(consoleDeck,turquoise,[.0018,.0018,.0004],[.0052,-.0028,.0034])
  type(consoleDeck,turquoise,'MHZ',.032,.001,.0034,.0047)
  for(let i=0;i<12;i++)box(consoleDeck,i<4?turquoise:matte,[.005,.0011,.0004],[(i-5.5)*.0066,-.014,.0034])
  // A restrained set of physical radio controls. The legends and grip
  // ridges remain part of the panel, including in an offline camera close-up.
  for(const d of [-1,1]){
    const x=.077*d
    disk(consoleDeck,matte,.011,.009,[x,-.014,.001],[H,0,0],28)
    ring(consoleDeck,silver,.0105,.00084,[x,-.014,.0054],[],30,5)
    box(consoleDeck,thread,[.0012,.0038,.0004],[x,-.0078,.0059])
    for(const k of [0,1]){
      const y=.011+.011*k
      box(consoleDeck,black,[.026,.009,.003],[x,y,.001],.0015)
      box(consoleDeck,thread,[.009,.0012,.0004],[x,y,.0027])
    }
  }
  for(let k=1;k<=6;k++){
    const x=(k-3.5)*.0176
    box(consoleDeck,black,[.0168,.009,.0027],[x,-.033,-.0009],.0007)
    type(consoleDeck,thread,String(k),x,-.033,.00069,.0037,.163)
  }
  const hazard=group(interior,'Hazard',[.036,.96,-1.963],[-.34,0,0])
  box(hazard,matte,[.022,.019,.005],[0,0,0],.002)
  for(const s of [-1,1])box(hazard,red,[.0013,.012,.0007],[s*.003,0,.003],0,[0,0,s*.53])
  box(hazard,red,[.013,.0013,.0007],[0,-.005,.003])
  for(let i=0;i<2;i++){
    const x=i?.11:-.038
    const rim=group(interior,'DialTrim',[x,.742,-1.855],[-.258,0,0])
    disk(rim,black,.017,.007,[0,0,0],[H,0,0])
    ring(rim,silver,.016,.0012,[0,0,.003],[],32,5)
    box(rim,ivory,[.0012,.005,.00041],[0,.0104,.0036])
  }
  const hvac=group(interior,'Climate',[.036,.743,-1.854],[-.274,0,0])
  for(let i=0;i<4;i++){
    const x=(i-1.5)*.022
    box(hvac,black,[.0208,.016,.003],[x,-.001,0],.002)
    box(hvac,i===1?turquoise:thread,[.004,.001,.0004],[x,.003,.0018])
    if(i===1)type(hvac,ivory,'AC',x,-.0025,.0018,.0038)
    else for(let n=0;n<3;n++)box(hvac,thread,[.0007,.004,.0005],[x+(n-1)*.0026,-.0025,.0018],0,[0,0,.32])
  }
  for(const d of [-1,1])box(gauges,turquoise,[.013,.0012,.001],[d*.009,.026,.007])
  for(let j=0;j<3;j++){
    const x=.008+j*.1
    disk(interior,black,.033,.033,[x-.1,.72,-1.902],[H-.29,0,0])
    ring(interior,silver,.031,.0028,[x-.1,.727,-1.885],[-.29,0,0])
  }
  const pedals=[[-.313,.325,-2.13],[-.176,.318,-2.148]]
  fold(interior)
  for(const [i,pos] of pedals.entries()){
    const pedal=group(parent,i===0?'ServiceBrake':'Throttle',pos)
    rod(pedal,black,.01,[0,.105,-.088],[0,0,0])
    box(pedal,matte,[i?.051:.107,i?.107:.066,.019],[0,0,0],.008)
    for(let j=-2;j<=2;j++)box(pedal,black,[i?.039:.084,.004,.004],[0,j*.011,.01])
    fold(pedal)
  }
  const gear=group(parent,'GearIndicator')
  for(const [i,j,x,y] of [[.009,.0017,0,.006],[.009,.0017,0,.001],[.0016,.014,-.004,0],[.0016,.006,.004,.003]])box(gear,ivory,[i,j,.001],[x,y,0])
  fold(gear)
  const leg=group(parent,'GearLeg')
  box(leg,ivory,[.0016,.009,.001],[.002,-.003,0],0,[0,0,.61]);fold(leg)
  const drive=group(parent,'GearDrive')
  for(const [u,v,x,y] of [[.008,.0016,0,.006],[.008,.0016,0,-.006],[.0016,.013,-.004,0],[.0016,.009,.004,0]])
    box(drive,ivory,[u,v,.001],[x,y,0])
  fold(drive)
  const idle=group(parent,'GearNeutral')
  for(const a of [-1,1])box(idle,ivory,[.0016,.013,.001],[.004*a,0,0])
  box(idle,ivory,[.0015,.014,.001],[0,0,0],0,[0,0,.6]);fold(idle)
}
