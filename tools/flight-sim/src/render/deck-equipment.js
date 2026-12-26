import {annunciations} from '../sim/guidance.js'
import {emergencyOn,seatBelts,servicePower} from '../sim/cabin.js'
import * as T from 'three'
import {rounded} from './interior-materials.js'
import {group,mesh,box} from './primitives.js'
import {dark,tan,nickel,mat,label,ivory,green,amber,cyan,pad,surface,keycap,line,plate,dial} from './deck-parts.js'

const modeKnobs=[
  ['speed','IAS',116,42,'目标空速'],['heading','HDG',206,42,'目标航向'],
  ['altitude','ALT',294,58,'目标高度'],['vs','V/S',385,58,'目标升降率']
]
const buttons=[
  ['fd','F/D',21,20,'飞行指引'],['at','A/T',21,53,'自动油门'],
  ['cmd','CMD',62,20,'自动驾驶'],['app','APP',62,53,'预位航向道与下滑道'],
  ['hdg','HDG',164,20,'保持所选航向'],['direct','DIR',164,53,'直飞本场进近点'],
  ['alt','ALT',248,20,'保持所选高度'],['vs','V/S',248,53,'按所选升降率飞行'],
  ['ga','TO/GA',438,20,'起飞推力或复飞爬升'],['manual','DISC',438,53,'断开自动驾驶和自动油门']
]
export function modePanel(root,bind){
  const w=462,h=74
  const draw=surface(root,w,h,3.5,-6,5)
  const knobs=modeKnobs.map(([key,name,x,width,title])=>{
    const obj=dial(root,x-w/2,-14,12.8,mat(tan))
    bind(root,x-w/2,-3,14,width+7,62,'dial:'+key,title+' · 滚动或上下拖动，点击左右半边微调')
    return obj
  })
  for(const [key,name,x,y,title] of buttons)bind(root,x-w/2,h/2-y,2,34,26,key,title)
  return (a,light)=>{
    const p=a.ap, power=a.system.bus
    const [,roll,vertical]=annunciations(a).active
    const lit={cmd:p.cmd,fd:p.fd,at:p.at,app:p.mode==='APP',hdg:roll==='HDG',
      direct:roll==='DIR',alt:vertical==='ALT',vs:vertical==='VS',ga:p.mode==='GA'||p.mode==='TO'}
    modeKnobs.forEach(([key],i)=>knobs[i].rotation.z=-p[key]*[.16,.12,.0016,.0016][i])
    draw([power,p.mode,roll,vertical,p.cmd,p.at,p.fd,p.speed,p.heading,p.altitude,p.vs].join(),c=>{
      for(const x of [41,83,142,183,229,266,344,418])line(c,x,2,x,72,'#271c1699')
      for(const [key,name,x,y] of buttons)keycap(c,name,x,y,30,21,power&&lit[key],7.8)
      for(const [key,name,x,width] of modeKnobs){
        label(c,name,x,7,7.3)
        plate(c,x-width/2,13,width,17)
        if(power)label(c,(key==='vs'&&p.vs>0?'+':'')+pad(p[key],key==='altitude'?5:key==='vs'?1:3),
          x,22,13.8,'#f0f8ff','center','monospace')
        for(let i=-5;i<=5;i++){
          const v=i*.45
          line(c,x+15*Math.sin(v),51-15*Math.cos(v),x+17*Math.sin(v),51-17*Math.cos(v),'#f0e1c787',.8)
        }
      }
    },light)
  }
}

export function cabinPanel(root,bind){
  const w=666,h=65,draw=surface(root,w,h,3,-9,7)
  const selects=[['belts','SEAT BELTS','系好安全带',66,['OFF','AUTO','ON']],
    ['emergency','EMER LIGHTS','应急照明',196,['OFF','ARM','ON']]]
  const knobs=selects.map(([code,,title,x])=>{
    bind(root,x-w/2,0,6,119,58,code,title)
    return dial(root,x-w/2-23,-7,13,mat(0xcab798))
  })
  const buttons=[['call:0','FWD','呼叫前舱'],['call:1','MID','呼叫中舱'],['call:2','AFT','呼叫后舱'],
    ['call:3','ALL','全舱呼叫'],['pa','PA','旅客广播']]
  const px=i=>307+i*76
  buttons.forEach(([code,,title],i)=>bind(root,px(i)-w/2,-6,2,65,43,code,title))
  return (a,light)=>{
    const s=a.system.cabin,power=servicePower(a),active=[seatBelts(a),emergencyOn(a)]
    knobs.forEach((knob,i)=>knob.rotation.z=(1-s[selects[i][0]])*.94)
    draw([power,s.belts,s.emergency,s.crewEmergency,...s.calls,s.remaining>0,...active].join(),c=>{
      for(const x of [131,262,574])line(c,x,6,x,h-6,'#c8b49b73',1)
      selects.forEach(([key,name,,x,states],i)=>{
        label(c,name,x,11,9.5)
        plate(c,x+3,26,44,20)
        label(c,states[s[key]],x+25,37,9.3,power||active[i]?green:ivory)
        if(power||active[i])label(c,active[i]?(i&&s.crewEmergency?'CABIN ON':'ON'):i&&s.emergency===0?'DISARM':'',x+25,54,7.2,amber)
      })
      label(c,'ATTENDANT CALL',420,12,10)
      label(c,'CABIN',611,12,10)
      buttons.forEach(([,name],i)=>keycap(c,name,px(i),39,55,28,power&&(i===4?s.remaining>0:i===3?s.calls.every(Boolean):s.calls[i]),10))
    },light)
  }
}

const switches=[
  ['battery','BATTERY','蓄电池'],['gen','GEN BUS','发电机汇流条'],['hydPump','HYD PUMP','液压泵'],
  ['feed:0','PUMP 1','1 号发动机供油'],['feed:1','PUMP 2','2 号发动机供油'],
  ['feed:2','PUMP 3','3 号发动机供油'],['feed:3','PUMP 4','4 号发动机供油'],
  ['landing','LANDING','着陆灯'],['nav','NAV','航行灯'],['beacon','BEACON','防撞信标']
]
export function overhead(root,bind){
  const w=898,h=139
  const draw=surface(root,w,h,2.5,-13,11)
  const keys=switches.map(([key,name,title],index)=>{
    const x=43+index*80
    const mount=group(root,x-w/2,-8)
    mount.userData.knob=13
    for(const [radius,depth,segments,finish] of [
      [14,1,36,mat(0x181819)],[12,3.8,6,mat(nickel,.29,.69)],
      [9.4,4.4,32,mat(0xbab19d,.33,.62)],[7.8,4.9,32,mat(0x1d1c1a)]
    ]){
      const ring=mesh(mount,new T.CylinderGeometry(radius*.953,radius,depth,segments),finish,0,0,depth/2)
      ring.rotation.x=Math.PI/2
    }
    const lever=group(mount,0,0,4)
    const shaft=mesh(lever,new T.CylinderGeometry(4,5,18,12),mat(0xc6b7a0,.26,.54),0,0,10)
    shaft.rotation.x=Math.PI/2
    const cap=mesh(lever,new T.CylinderGeometry(6,6,15,16),mat(index<2?0x922d20:0xe2ceab),0,0,25)
    cap.rotation.x=Math.PI/2
    bind(root,x-w/2,0,8,64,115,key,title)
    return lever
  })
  const knob=dial(root,399,-8,20,mat(tan))
  bind(root,399,0,14,74,117,'dial:brightness','仪表亮度 · 滚轮或拖动调整')
  return (a,light)=>{
    const sys=a.system
    const state=switches.map(([key],i)=>key.startsWith('feed')?sys.feed[i-3]:sys[key])
    state.forEach((on,i)=>keys[i].rotation.x=on?-.69:.74)
    knob.rotation.z=2.6-sys.lamps*3.9
    draw([sys.bus,...state,Math.round(sys.hyd*100)].join(),c=>{
      for(const [title,x,w] of [['ELECTRICAL',3,160],['HYD',163,80],['FUEL CONTROL',243,320],['EXTERIOR LIGHTS',563,240],['PANEL',803,89]]){
        c.strokeStyle='#bba58b72';c.lineWidth=.85;c.strokeRect(x+2,4,w-4,130)
        label(c,title,x+w*.5,17,10.7)
        line(c,x+8,27,x+w-8,27,'#e6cba88a')
      }
      for(const [i,[key,title]] of switches.entries()){
        const x=43+i*80
        label(c,title,x,39,9)
        plate(c,x-21,105,42,16)
        if(sys.bus)label(c,i===2?Math.round(sys.hyd*100)+' %':state[i]?'ON':'OFF',x,114,9.2,state[i]?green:amber)
        label(c,'ON',x-22,58,7)
        label(c,'OFF',x-22,93,7)
      }
      label(c,'DISPLAYS',848,39,9);label(c,'DIM    BRT',848,115,9)
    },light)
  }
}

export function pedestal(root,bind){
  const w=282,h=262,draw=surface(root,w,h,3,0,11)
  const link=group(root)
  const levers=[]
  const black=mat(0x212123),silver=mat(0xd2c5b2,.38,.57),cream=mat(0xcab89a,.5,.08)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*36
    const arm=group(link,x,-52,0)
    // Mechanical throttle arms rotate around the shaft; only their caps are
    // draggable. The transparent hit area follows the projected arc.
    mesh(arm,rounded(10,10,104,2.1),black,0,0,52)
    mesh(arm,rounded(7.9,12,79,1.5),silver,0,0,56)
    mesh(arm,rounded(15,14,14,2),black,0,0,89)
    const cap=group(arm,0,0,105)
    const grip=mesh(cap,new T.CylinderGeometry(14.2,14.2,32,36),cream)
    grip.rotation.z=Math.PI/2
    for(const s of [-1,1]){
      const collar=mesh(cap,new T.CylinderGeometry(15.14,15.14,1.14,32),silver,s*13.7,0,0)
      collar.rotation.z=Math.PI/2
    }
    const tag=group(cap,0,0,14.35)
    surface(tag,17,14,4,0,0)(i,c=>{
      const ivory=c.createLinearGradient(0,0,0,14)
      ivory.addColorStop(0,'#d1b998');ivory.addColorStop(1,'#baa789')
      c.fillStyle=ivory;c.fillRect(0,0,17,14)
      label(c,i+1,8.5,7.5,12,'#271e19')
    })
    mesh(cap,rounded(27,9,8,1.85),black,0,12,2)
    bind(cap,0,0,15,31,37,'power:'+i,'油门 '+(i+1)+' · 上推加速，下拉减速')
    levers.push({arm,cap})
  }
  const levels=[
    ['spoilers','SPD BRK',-110,'扰流板预位'],['flaps','FLAP',107,'襟翼 · 点击切换或拖动选档']
  ]
  const handles=levels.map(([key,txt,x,desc])=>{
    const handle=group(root,x,0,9)
    mesh(handle,rounded(31,21,17,3.4),cream)
    const tag=group(handle,0,0,9)
    surface(tag,29,15,4,0,0)(txt,c=>{
      c.fillStyle='#d1bc98';c.fillRect(0,0,34,17)
      label(c,txt,14.5,7.5,6.2,'#221a13')
    })
    bind(handle,0,0,9,38,30,key,desc)
    return handle
  })
  const lower=[['reverse','REV','反推'],['linked','LINK','联动四台油门'],['autobrake','A/B','自动刹车档位'],['brake','BRAKE','保持刹车'],['gear','GEAR','收放起落架']]
  lower.forEach(([id,text,desc],i)=>bind(root,(i-2)*53,-106,4,49,33,id,desc))
  return (a,light)=>{
    const s=a.system
    for(const [i,{arm,cap}] of levers.entries()){
      const angle=.23+s.levers[i]*1.22
      arm.rotation.x=-angle
      cap.rotation.x=angle
    }
    handles[0].position.y=s.spoiler>0?-52:s.spoilerArm?16:48
    handles[1].position.y=49-a.flapTarget*3.4
    draw([s.bus,s.spoilerArm,s.rto,s.autobrake,s.linked,s.reverse,a.brake,a.gearTarget,Math.round(a.throttle*100),a.flapTarget].join(),c=>{
      label(c,'SPEED BRAKE',32,16,7.5);label(c,'THRUST',141,16,9);label(c,'FLAPS',249,16,8)
      plate(c,65,32,152,172,false,5)
      for(let i=0;i<4;i++){
        const x=87+36*i
        plate(c,x-7,57,14,138)
        for(const edge of [-1,1])line(c,x+7.8*edge,57,x+7.8*edge,195,'#82746aaa',1.2)
        for(let j=0;j<10;j++)line(c,x-13,62+j*13,x-9,62+j*13,'#b6aaa4')
      }
      if(s.bus)label(c,Math.round(a.throttle*100)+' %',141,43,10,green,'center','monospace')
      for(const x of [31,248])plate(c,x-5,67,10,130)
      for(const [text,x,y] of [['OFF',56,82],['ARM',56,115],['UP',56,183],[0,227,82],[10,227,116],[20,227,150],[30,227,184]])label(c,text,x,y,6.9)
      const active=[s.reverse,s.linked,s.autobrake||s.rto,a.brake,a.gearTarget]
      lower.forEach(([key,txt],i)=>keycap(c,i===2?s.rto?'RTO':'A/B '+(s.autobrake||'OFF'):txt,35+i*53,237,46,28,s.bus&&active[i],9.2))
    },light)
  }
}
