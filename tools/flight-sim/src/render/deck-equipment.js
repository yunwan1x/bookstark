import {fcuJoints,fcuReadout} from './a380-fcu.js'
import {hasReverser} from '../sim/aero.js'
import {annunciations,headingText} from '../sim/guidance.js'
import {emergencyOn,seatBelts,servicePower} from '../sim/cabin.js'
import * as T from 'three'
import {weld} from './airframe-geometry.js'
import {rounded} from './interior-materials.js'
import {group,mesh,box} from './primitives.js'
import {dark,tan,nickel,mat,label,ivory,green,amber,cyan,pad,surface,keycap,line,plate,dial} from './deck-parts.js'

// A raised socket surrounds the glass or key without covering its legend.
// Batch the small hardware by finish, including the inset locking screws.
export function panelHardware(root){
  const body=group(root),metal=mat(nickel,.39,.56),edge=mat(0x363330,.44),rubber=mat(0x161619,.81)
  function bezel(x,y,w,h,z=2,r=1.4){
    for(const side of [-1,1]){
      box(body,rubber,x,y+side*(h/2+r*.65),z*.33,w+r*3,r*1.7,z*.66)
      box(body,edge,x,y+side*(h/2+r*.53),z*.5,w+r*2,r,z)
      box(body,edge,x+side*(w/2+r*.5),y,z*.5,r,h,z)
    }
  }
  function screw(x,y,r=1.9){
    const pin=mesh(body,new T.CylinderGeometry(r*.82,r,1.16,12),metal,x,y,.61)
    pin.rotation.x=Math.PI/2
    box(body,rubber,x,y,1.23,r*1.35,.46,.12).rotation.z=.4+Math.sin(x*1.5+y*.061)
  }
  return {body,bezel,screw,edge,metal,rubber,finish:()=>weld(body)}
}

const modeKnobs=[
  ['speed','IAS',116,42,'目标空速'],['heading','HDG',206,42,'目标航向'],
  ['altitude','ALT',294,58,'目标高度'],['vs','V/S',385,58,'目标升降率']
]
const buttons=[
  ['fd','F/D',21,20,'飞行指引'],['at','A/T',21,53,'自动油门'],
  ['cmd','CMD',62,20,'自动驾驶'],['app','APP',62,53,'预位航向道与下滑道'],
  ['hdg','HDG',164,20,'保持所选航向'],['direct','DIR',164,53,'直飞进近点'],
  ['alt','ALT',248,20,'保持所选高度'],['vs','V/S',248,53,'按所选升降率飞行'],
  ['ga','TO/GA',438,20,'起飞推力或复飞爬升'],['manual','DISC',438,53,'断开自动驾驶和自动油门']
]
const airbusKeys={fd:'FD',at:'A/THR',cmd:'AP 1',app:'APPR',ga:'TOGA'}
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
    const p=a.ap, power=a.system.bus,airbus=a.model==='a380'
    const [,roll,vertical]=annunciations(a).active
    const lit={cmd:p.cmd,fd:p.fd,at:p.at,app:p.mode==='APP',hdg:roll==='HDG',
      direct:roll==='DIR',alt:vertical==='ALT',vs:vertical==='VS',ga:p.vertical==='GA'||p.vertical==='TO'}
    modeKnobs.forEach(([key],i)=>knobs[i].rotation.z=-p[key]*[.16,.12,.0016,.0016][i])
    // The knob follows the exact heading. Only the rounded digits are
    // painted on the face, even when DIR updates the bearing continuously.
    const hdg=headingText(p.heading)
    draw([airbus,power,p.mode,roll,vertical,lit.ga,p.cmd,p.at,p.fd,p.speed,hdg,p.altitude,p.vs].join(),c=>{
      if(airbus)fcuJoints(c)
      else for(const x of [41,83,142,183,229,266,344,418])line(c,x,2,x,72,'#271c1699')
      for(const [key,name,x,y] of buttons)keycap(c,airbus?airbusKeys[key]??name:name,x,y,30,21,power&&lit[key],airbus&&key==='at'?7:7.8)
      for(const [key,name,x,width] of modeKnobs){
        const value=key==='heading'?hdg:(key==='vs'&&p.vs>0?'+':'')+pad(p[key],key==='altitude'?5:key==='vs'?1:3)
        if(airbus){fcuReadout(c,key,name,x,width,String(value),power);continue}
        label(c,name,x,7,7.3)
        plate(c,x-width/2,13,width,17)
        if(power)label(c,value,x,22,13.8,'#f0f8ff','center','monospace')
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
  const frame=panelHardware(root),airbusKeys=group(root)
  const rocker=mat(0x15191d),steel=mat(0x656362,.42,.5)
  for(const x of [-287,-207,113,353]){
    box(frame.body,frame.rubber,x,0,.46,1.85,129,.89)
    for(const sign of [-1,1])frame.screw(x+4.1,sign*59)
  }
  const keys=switches.map(([key,name,title],index)=>{
    const x=43+index*80
    const mount=group(root,x-w/2,-8)
    mount.userData.knob=13
    const dx=x-w/2
    frame.bezel(dx,-43.5,42,16,2.23)
    // The Airbus panel uses a square annunciator with a recessed push
    // face. On the 747 the toggle and its guard rails occupy this socket.
    mesh(airbusKeys,rounded(39,34,5,2.6),rocker,dx,-8,2.5)
    mesh(airbusKeys,rounded(35,30,4,2.1),steel,dx,-8,5)
    const face=group(airbusKeys,dx,-8,7.1)
    const paint=surface(face,32,27,4,0,0)
    const guards=group(mount)
    if(index<2||index>=7){
      const guard=mat(index<2?0x8a3025:0x69645f,.41,.33)
      for(const s of [-1,1]){
        box(guards,guard,16.2*s,0,6.2,2.6,31,12.4)
        mesh(guards,rounded(4,33,3.2,1.12),guard,16.2*s,0,12.5)
      }
      weld(guards)
    }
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
    return {lever,mount,paint}
  })
  frame.finish()
  weld(airbusKeys)
  const knob=dial(root,399,-8,20,mat(tan))
  bind(root,399,0,14,74,117,'dial:brightness','仪表亮度 · 滚轮或拖动调整')
  return (a,light)=>{
    const sys=a.system
    const state=switches.map(([key],i)=>key.startsWith('feed')?sys.feed[i-3]:sys[key])
    const airbus=a.model==='a380'
    airbusKeys.visible=airbus
    state.forEach((on,i)=>{
      const {mount,lever,paint}=keys[i]
      mount.visible=!airbus
      lever.rotation.x=on?-.69:.74
      if(airbus)paint([sys.bus,on].join(),c=>{
        plate(c,0,0,32,27,false,1.8)
        line(c,3,13.5,29,13.5,'#7e8e93',.52)
        label(c,on?'ON':'OFF',16,on?7.4:20.4,7.7,sys.bus?(on?cyan:ivory):'#9ba8ae')
      },light)
    })
    knob.rotation.z=2.6-sys.lamps*3.9
    draw([airbus,sys.bus,...state,Math.round(sys.hyd*100)].join(),c=>{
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
        if(!airbus){
          label(c,'ON',x-24,58,7)
          label(c,'OFF',x-24,93,7)
        }
      }
      label(c,'DISPLAYS',848,39,9);label(c,'DIM    BRT',848,115,9)
    },light)
  }
}

// Print the number on the curved grip. After the quarter turn, texture V
// runs to the left and U runs upward across the front of the cylinder.
function numberedGrip(cream,number){
  const el=document.createElement('canvas')
  el.width=256;el.height=96
  const c=el.getContext('2d')
  c.fillStyle='#fff';c.fillRect(0,0,el.width,el.height)
  c.setTransform(0,el.height/32,-el.width/(2*Math.PI*14.2),0,el.width/2,el.height/2)
  label(c,number,0,.5,12,'#271e19')
  const material=cream.clone()
  material.map=new T.CanvasTexture(el)
  material.map.colorSpace=T.SRGBColorSpace
  material.map.anisotropy=4
  return material
}

export function pedestal(root,bind){
  const w=282,h=262,draw=surface(root,w,h,3,0,11)
  const link=group(root),track=panelHardware(root)
  track.bezel(0,13,152,172,4.3,2.27)
  // Keep the travel slots and their moving grips outboard of the detent legends.
  const levels=[
    ['spoilers','SPD BRK',-117,'点击切换预位，飞行中下拉减速'],['flaps','FLAP',114,'襟翼 · 点击切换或拖动选档']
  ]
  for(const [,,x] of levels)track.bezel(x,-1,10.25,130,2.71)
  for(const x of [-81,81]){
    for(const y of [-75,91])track.screw(x,y,2.21)
    box(track.body,track.metal,x,11,1.24,1.34,151,2.54)
  }
  for(let j=-2;j<=2;j++){
    const x=j*36
    box(track.body,track.edge,x,5,2.09,5.74,140,4.16)
    box(track.body,track.metal,x,5,4.18,1.66,139,.38)
  }
  for(const x of [-54,-18,18,54]){
    for(const s of [-1,1])box(track.body,track.metal,x+s*7.63,5,1.23,1.64,139,2.46)
    for(const y of [-62,72])box(track.body,track.rubber,x,y,1.86,15,3.59,3.72)
  }
  for(let i=0;i<5;i++)track.bezel((i-2)*53,-106,45.4,27.5,2.37)
  track.finish()
  const levers=[]
  const black=mat(0x212123),silver=mat(0xd2c5b2,.38,.57),cream=mat(0xcab89a,.5,.08)
  const barrel=new T.CylinderGeometry(14.2,14.2,32,36,1,false,-Math.PI)
  // Both end caps sample a blank portion of the print.
  const {normal,uv}=barrel.attributes
  for(let i=0;i<uv.count;i++)if(Math.abs(normal.getY(i))>.9)uv.setX(i,uv.getX(i)*.25)
  for(let i=0;i<4;i++){
    const x=(i-1.5)*36
    const arm=group(link,x,-52,0)
    // Mechanical throttle arms rotate around the shaft; only their caps are
    // draggable. The transparent hit area follows the projected arc.
    mesh(arm,rounded(10,10,104,2.1),black,0,0,52)
    mesh(arm,rounded(7.9,12,79,1.5),silver,0,0,56)
    mesh(arm,rounded(15,14,14,2),black,0,0,89)
    const cap=group(arm,0,0,105)
    const grip=mesh(cap,barrel,numberedGrip(cream,i+1))
    grip.rotation.z=Math.PI/2
    for(const s of [-1,1]){
      const collar=mesh(cap,new T.CylinderGeometry(15.14,15.14,1.14,32),silver,s*13.7,0,0)
      collar.rotation.z=Math.PI/2
    }
    bind(cap,0,0,15,31,37,'power:'+i,'油门 '+(i+1)+' · 上推加速，下拉减速')
    // The moving paddle sits beyond the drag rectangle, and follows
    // the main arm's arc. Both outer paddles are 747-only hit targets.
    const latch=group(cap,0,12,3)
    latch.name='reverse-'+i
    if(i===0||i===3)latch.userData.model='b748'
    for(const side of [-1,1]){
      mesh(latch,rounded(2.6,24,4.4,.94),silver,side*9,4,0)
      const pin=mesh(latch,new T.CylinderGeometry(2.17,2.17,1.8,12),silver,side*10,16.2,6.2)
      pin.rotation.x=Math.PI/2
    }
    mesh(latch,rounded(28.3,12.5,10,2.29),black,0,16.5,1)
    weld(latch)
    surface(group(latch,0,16.5,6.06),16,8,4,0,0)('REV',c=>{
      c.fillStyle='#232528';c.fillRect(0,0,16,8)
      label(c,'REV',8,4,5.4,'#f0ead4')
    })
    bind(latch,0,16.5,6.1,28.3,14,'reverse','反推手柄 '+(i+1)+' · 切换反推')
    levers.push({arm,cap,latch})
  }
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
    const airbus=a.model==='a380'
    for(const [i,{arm,cap,latch}] of levers.entries()){
      latch.visible=hasReverser(a,i)
      latch.position.y=(airbus?16:12)+s.reversePower*10
      latch.rotation.x=s.reversePower*.5
      const angle=.23+s.levers[i]*1.22
      arm.rotation.x=-angle
      cap.rotation.x=angle
    }
    handles[0].position.y=s.flightBrake?16-34*s.flightBrake:s.spoiler>.4?-52:s.spoilerArm?16:48
    handles[1].position.y=49-a.flapTarget*3.4
    draw([a.model,s.bus,s.spoilerArm,s.rto,s.autobrake,s.linked,s.reverse,a.brake,a.gearTarget,Math.round(a.throttle*100),a.flapTarget].join(),c=>{
      label(c,'SPEED BRAKE',32,16,7.5);label(c,'THRUST',141,16,9);label(c,'FLAPS',249,16,8)
      plate(c,65,32,152,172,false,5)
      for(let i=0;i<4;i++){
        const x=87+36*i
        plate(c,x-7,57,14,138)
        for(const edge of [-1,1])line(c,x+7.8*edge,57,x+7.8*edge,195,'#82746aaa',1.2)
        for(let j=0;j<10;j++)line(c,x-13,62+j*13,x-9,62+j*13,'#b6aaa4')
      }
      if(s.bus)label(c,Math.round(a.throttle*100)+' %',141,43,10,green,'center','monospace')
      for(const [,,x] of levels)plate(c,x+w/2-5,67,10,130)
      for(const [text,x,y] of [['OFF',53,82],['ARM',53,115],['1/2',53,149],['UP',53,183],[0,227,82],[10,227,116],[20,227,150],[30,227,184]])label(c,text,x,y,x===53?6.15:6.9)
      const active=[s.reverse,s.linked,s.autobrake||s.rto,a.brake,a.gearTarget]
      lower.forEach(([key,txt],i)=>keycap(c,i===2?s.rto?'RTO':'A/B '+(s.autobrake||'OFF'):airbus&&key==='reverse'?'REV 2·3':txt,35+i*53,237,46,28,s.bus&&active[i],9.2))
    },light)
  }
}
