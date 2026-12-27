import * as T from 'three'
import {feet} from '../sim/aero.js'
import {apuReady} from '../sim/overhead.js'
import {group,mesh,box} from './primitives.js'
import {rounded} from './interior-materials.js'
import {weld} from './airframe-geometry.js'
import {mat,surface,dial,label,plate,line,green,amber,cyan,ivory} from './deck-parts.js'

// Coordinates on each engraved plate start at its upper left. Translucent
// legends and raised key faces share a texture. Mechanical rims and guards
// are independent of the panel light and still visible with a dead bus.
function housing(root){
  const frame=group(root)
  const liner=mat(0x62584c,.88,.04,'leather'),metal=mat(0x5f5044,.48,.36)
  const alloy=mat(0x938976,.39,.58),seal=mat(0x201a18,.83),trim=mat(0x382f2b)
  mesh(frame,rounded(1820,730,26,8),liner,0,111,-46)
  mesh(frame,rounded(1456,524,28,9),trim,0,5,-24)
  mesh(frame,rounded(1246,468,21,6),metal,0,0,-13)
  mesh(frame,rounded(1226,454,15,4),seal,0,0,-9)
  for(const side of [-1,1]){
    mesh(frame,rounded(33,498,32,7),liner,side*728,0,-17)
    mesh(frame,rounded(12,483,17,3),alloy,side*620,0,-5)
    mesh(frame,rounded(10,475,12,3),seal,side*633,0,-7)
    mesh(frame,rounded(64,295,12,4),seal,side*676,0,-8)
    mesh(frame,rounded(1200,8,9,2),alloy,0,side*232,-6)
    for(let i=-14;i<=14;i++)box(frame,metal,side*676,9.5*i,-1,56,5,9).rotation.x=.46
    for(const sign of [-1,1]){
      mesh(frame,rounded(62,70,12,3),metal,side*676,sign*190,-6)
      for(const dy of [-20,20]){
        const pin=mesh(frame,new T.CylinderGeometry(7,8,5,6),alloy,side*676,sign*190+dy,1)
        pin.rotation.x=Math.PI/2
        box(frame,seal,side*676,sign*190+dy,4,8,1.5,1).rotation.z=dy*.026
      }
    }
  }
  weld(frame)
}
function panel(root,x,y,w,h,bind,model){
  const node=group(root,x,222-y-h/2)
  if(model)node.userData.model=model
  const draw=surface(node,w,h,2,-5,8)
  const rims=group(node),seal=mat(0x201a18),edge=mat(0x938976,.42,.51)
  for(const side of [-1,1]){
    box(rims,edge,0,side*(h/2-1),.5,w-2,1.4,1.8)
    for(const end of [-1,1]){
      const x=side*(w/2-9),y=end*(h/2-10)
      const pin=mesh(rims,new T.CylinderGeometry(4,5,2.8,12),edge,x,y,1.2)
      pin.rotation.x=Math.PI/2
      box(rims,seal,x,y,2.65,6.4,1.35,.5).rotation.z=.68*side*end
    }
  }
  function button(px,py,key,name){
    const dx=px-w/2,dy=h/2-py
    for(const side of [-1,1]){
      mesh(rims,rounded(4,54,6,1),seal,dx+29*side,dy,3)
      mesh(rims,rounded(2.6,52,3,1),edge,dx+29*side,dy,6)
      box(rims,seal,dx,dy+side*26,1,57,3,2)
    }
    bind(node,dx,dy,4,76,78,'aux:'+key,name)
  }
  function rotary(px,py,key,name){
    const dx=px-w/2,dy=h/2-py
    const knob=dial(node,dx,dy,22,mat(0xc6b7a0))
    bind(node,dx,dy,13,89,86,'rot:'+key,name)
    return knob
  }
  return {node,draw,button,rotary,finish:()=>weld(rims)}
}
function heading(c,name,w){
  label(c,name,w/2,18,13)
  for(const s of [-1,1])line(c,w/2+s*(name.length*4.3+12),18,w/2+s*(w/2-19),18,ivory,1)
}
function route(c,x,y,X,Y,live){
  line(c,x,y,X,Y,'#211e1b',5)
  line(c,x,y,X,Y,live?green:'#ad9f87',live?2.8:1.7)
}
function valve(c,x,y,open,live){
  c.fillStyle='#302f2b';c.beginPath();c.arc(x,y,12,0,7);c.fill()
  c.strokeStyle=live?green:ivory;c.lineWidth=1.5;c.stroke()
  line(c,x-(open?0:9),y-(open?9:0),x+(open?0:9),y+(open?9:0),live?green:ivory,2.5)
}
function key(c,a,x,y,title,on,active,standby=false){
  const airbus=a.model==='a380',lit=a.system.bus
  label(c,title,x,y-36,11)
  c.keyLayout?.push([x,y,54,50])
  plate(c,x-27,y-25,54,50)
  const lens=airbus?'#182127':'#2b2926'
  c.fillStyle=lens
  for(const v of [-1,1])c.fillRect(x-22,y+v*10-8,44,16)
  line(c,x-23,y,x+23,y,'#888782',.8)
  if(lit){
    if(on&&!active&&!standby)label(c,airbus?'FAULT':'INOP',x,y-10,10,amber)
    else if(active)label(c,airbus?'ON':'RUN',x,y-10,10,green)
    else if(standby&&on)label(c,'ARM',x,y-10,10,cyan)
    if(!on)label(c,'OFF',x,y+10,11,airbus?ivory:amber)
  }
  if(!airbus&&on)for(const d of [-2,2])line(c,x-12,y+10+d,x+12,y+10+d,ivory,2.5)
}
function windowText(c,x,y,w,name,value,color=green){
  label(c,name,x,y-22,10)
  plate(c,x-w/2,y-13,w,26)
  label(c,value,x,y,15,color,'center','monospace')
}
function electric(root,bind){
  const supply=panel(root,-412,0,388,160,bind),gens=panel(root,-412,165,388,279,bind)
  supply.button(65,86,'external','外接地面电源')
  supply.button(323,86,'apuGen','APU 发电机')
  const xs=[53,147,241,335]
  xs.forEach((x,i)=>gens.button(x,213,'gen'+(i+1),(i+1)+' 号发电机'))
  supply.finish();gens.finish()
  return (a,light)=>{
    const s=a.system,o=s.overhead,apu=apuReady(s),airbus=a.model==='a380'
    supply.draw([a.model,s.bus,s.battery,o.external,o.apuGen,apu,Math.round(s.apuSpeed*100)].join(),c=>{
      heading(c,airbus?'ELEC':'ELECTRICAL',388)
      key(c,a,65,86,'EXT PWR',o.external,o.external)
      key(c,a,323,86,'APU GEN',o.apuGen,apu&&o.apuGen,!apu)
      windowText(c,194,61,96,'APU   %',s.bus?String(Math.round(s.apuSpeed*100)):'')
      windowText(c,194,117,96,'BATTERY',s.bus?s.battery?'ON':'OFF':'',s.battery?green:ivory)
      for(const x of [65,323])route(c,x,114,x,160,x===65?o.external:apu&&o.apuGen)
    },light)
    gens.draw([a.model,s.bus,s.gen,o.external,o.apuGen,apu,...o.generators,...o.hz].join(),c=>{
      heading(c,airbus?'AC BUS':'MAIN AC BUS',388)
      for(const x of [65,323])route(c,x,0,x,77,x===65?o.external:apu&&o.apuGen)
      const live=o.online.includes(true)||o.external||apu&&o.apuGen
      route(c,53,77,335,77,live)
      windowText(c,194,49,100,'',s.bus?live?'AC ON':'BAT ONLY':'',live?green:amber)
      for(const [i,x] of xs.entries()){
        const on=o.online[i]
        route(c,x,77,x,155,on)
        valve(c,x,114,on,on)
        key(c,a,x,213,(airbus?'VFG ':'IDG ')+(i+1),o.generators[i],on)
        plate(c,x-35,246,70,22)
        if(s.bus)label(c,on?o.hz[i]+' Hz':'—',x,257,11,on?green:ivory)
      }
    },light)
  }
}

function distribution(root,bind){
  const packs=['b748','a380'].map((model,i)=>{
    const p=panel(root,0,0,424,124,bind,model)
    const xs=i?[111,313]:[111,212,313]
    xs.forEach((x,j)=>p.button(x,78,'pack'+(j+1),'空调组件 '+(j+1)))
    p.finish()
    return {p,xs}
  })
  const air=panel(root,0,129,424,315,bind)
  const xs=[60,161,263,364]
  xs.forEach((x,i)=>air.button(x,265,'bleed'+(i+1),(i+1)+' 号发动机引气'))
  air.button(111,77,'apuBleed','APU 引气')
  air.button(313,77,'crossfeed','引气交输阀')
  air.finish()
  return (a,light)=>{
    const s=a.system,o=s.overhead,apu=apuReady(s),airbus=a.model==='a380'
    for(const {p,xs} of packs){
      p.node.visible=p.node.userData.model===a.model
      if(!p.node.visible)continue
      p.draw([s.bus,s.start.includes(true),...o.packs,...o.active].join(),c=>{
        heading(c,airbus?'AIR COND':'AIR CONDITIONING',424)
        xs.forEach((x,i)=>{
          key(c,a,x,78,'PACK '+(i+1),o.packs[i],o.active[i],s.start.includes(true))
          route(c,x,106,x,124,o.active[i])
        })
      },light)
    }
    air.draw([a.model,s.bus,apu,o.apuBleed,o.crossfeed,o.left,o.right,...o.bleeds,...o.flow,...o.active].join(),c=>{
      for(const x of [111,313]){
        const left=x===111,on=left?o.left:o.right
        route(c,x,0,x,32,on)
        route(c,x,32,x+(left?-76:76),32,on)
        route(c,x+(left?-76:76),32,x+(left?-76:76),141,on)
        route(c,x+(left?-76:76),141,212,141,on)
      }
      if(!airbus){
        route(c,212,0,212,7,o.active[1])
        route(c,212,29,212,141,o.active[1])
      }
      label(c,airbus?'AIR':'BLEED AIR',212,18,13)
      route(c,111,105,111,141,apu&&o.apuBleed&&s.bus)
      key(c,a,111,77,'APU BLEED',o.apuBleed,apu&&o.apuBleed,!apu)
      key(c,a,313,77,airbus?'X BLEED':'ISOLATION',o.crossfeed,o.crossfeed)
      c.save();c.translate(212,141);c.rotate(Math.PI/2);valve(c,0,0,o.crossfeed,s.bus&&o.crossfeed&&(o.left||o.right));c.restore()
      xs.forEach((x,i)=>{
        route(c,x,141,x,215,o.flow[i])
        valve(c,x,180,o.flow[i],o.flow[i])
        key(c,a,x,265,'ENG '+(i+1),o.bleeds[i],o.flow[i])
      })
    },light)
  }
}

function scale(c,x,y,lo,hi){
  for(let n=-6;n<=6;n++){
    const t=n*.36,ux=Math.sin(t),uy=-Math.cos(t)
    line(c,x+ux*31,y+uy*31,x+ux*(n%3?35:39),y+uy*(n%3?35:39),ivory,n%3?1:2)
  }
  label(c,lo,x-43,y+32,10)
  label(c,hi,x+43,y+32,10)
}
function environment(root,bind){
  const temp=panel(root,412,0,388,207,bind),press=panel(root,412,212,388,232,bind)
  const cockpit=temp.rotary(99,148,'cockpitSet','驾驶舱温控'),cabin=temp.rotary(289,148,'cabinSet','客舱温控')
  press.button(95,169,'automatic','自动增压')
  const valveKnob=press.rotary(286,164,'outflow','手动排气阀')
  temp.finish();press.finish()
  return (a,light)=>{
    const s=a.system,o=s.overhead,airbus=a.model==='a380'
    cockpit.rotation.z=(23-o.cockpitSet)*.31
    cabin.rotation.z=(23-o.cabinSet)*.31
    valveKnob.rotation.z=o.automatic?0:(50-o.outflow)*.0432
    temp.draw([a.model,s.bus,o.cockpitSet,o.cabinSet,o.cockpitTemp.toFixed(1),o.cabinTemp.toFixed(1)].join(),c=>{
      heading(c,airbus?'TEMP':'ZONE TEMPERATURE',388)
      line(c,194,39,194,187,'#d3c4ab',.7)
      for(const [x,name,set,actual] of [[99,airbus?'CKPT':'FLT DECK',o.cockpitSet,o.cockpitTemp],[289,'CABIN',o.cabinSet,o.cabinTemp]]){
        windowText(c,x,68,145,name+'    SET / ACT   °C',s.bus?set+' / '+actual.toFixed(1):'')
        scale(c,x,148,'COOL','WARM')
      }
    },light)
    const ft=Math.round(o.altitude*feet/10)*10,rate=Math.round(o.rate/10)*10
    press.draw([a.model,s.bus,ft,rate,o.delta.toFixed(1),o.automatic,o.outflow].join(),c=>{
      heading(c,airbus?'CAB PRESS':'PRESSURIZATION',388)
      windowText(c,72,70,96,'CAB ALT   FT',s.bus?String(ft):'',ft>10000?amber:green)
      windowText(c,194,70,103,'RATE   FT/MIN',s.bus?String(rate):'')
      windowText(c,316,70,96,'DIFF   PSI',s.bus?o.delta.toFixed(1):'')
      line(c,15,96,373,96,'#c6b194',1)
      key(c,a,95,169,airbus?'MODE SEL':'AUTO PRESS',o.automatic,o.automatic)
      if(s.bus)label(c,o.automatic?'AUTO':'MAN',95,211,11,o.automatic?green:amber)
      scale(c,286,164,'SHUT','OPEN')
      label(c,'OUTFLOW',286,111,10)
      if(s.bus&&!o.automatic)label(c,o.outflow+'%',286,213,10,cyan)
    },light)
  }
}
export function expandedOverhead(root,bind){
  housing(root)
  const effects=[electric(root,bind),distribution(root,bind),environment(root,bind)]
  return (a,light)=>{for(const fn of effects)fn(a,light)}
}
