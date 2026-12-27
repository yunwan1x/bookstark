import * as T from 'three'
import {group,mesh,boxes} from './primitives.js'
import {rounded} from './interior-materials.js'
import {surface,keycap,plate,label,line} from './deck-parts.js'
import {surfaceBatch} from './structures.js'
import {standby} from './standby.js'
import {cduPage,progress} from './cdu-pages.js'
import {instruments,bindInstrumentAtlas} from '../ui/instruments.js'
import {tuning} from '../sim/panel.js'

const black=0x151c23,edge=0x354556,blue=0x667d90,steel=0xabb9bd
const pale='#e4edf2',green='#68fda0',cyan='#6bdeff'
const slab=rounded(1,1,1,.066)
const ring=new T.CylinderGeometry(.443,.5,1,24).rotateX(Math.PI/2)
const batch=(root,parts,shape=slab)=>boxes(root,(root.userData.finish||root.parent.userData.finish)('polymer'),parts,shape)
const knobs={PFD:'dimPfd',ND:'dimNd',BRT:'dimSys',INTEG:'backlight',FLOOD:'flood',LOUD:'volume',VOL:'volume'}
function texture(canvas){
  const map=new T.CanvasTexture(canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// A baked recess and an engraved highlight sit just under each real knob.
function plateFace(parent,x,y,z,w,h,paint,scale=2){
  const root=group(parent,x,y,z)
  const parts=[],rotaries=[],pointers=[]
  root.userData.finish=parent.userData.finish
  root.userData.airbus={value:1}
  const draw=surface(root,w,h,scale,0,6)
  draw('paint',c=>{
    const bg=c.createLinearGradient(0,0,w*.42,h)
    bg.addColorStop(0,'#2d4051')
    bg.addColorStop(.34,'#728796')
    bg.addColorStop(.78,'#60788c')
    bg.addColorStop(1,'#405566')
    c.fillStyle=bg;c.fillRect(2,2,w-4,h-4)
    c.strokeStyle='#aab7bf';c.lineWidth=1;c.strokeRect(2,2,w-4,h-4)
    const row=(names,y,x=10,end=w-10,h=19)=>{
      const labels=names.split(' '),dx=(end-x)/labels.length
      labels.forEach((name,i)=>keycap(c,name,x+(i+.5)*dx,y,dx-2,h,false,Math.min(h*.54,1.43*dx/name.length)))
    }
    const dial=(name,u,v,r=12)=>{
      const x=u-w/2,y=h/2-v
      const g=c.createRadialGradient(u,v,r*.6,u+3,v+4,r*1.83)
      g.addColorStop(0,'#051120');g.addColorStop(1,'#08182800')
      c.fillStyle=g;c.fillRect(u-2*r,v-2*r,4.5*r,4.7*r)
      for(let j=-5;j<=5;j++){
        const dx=Math.sin(j*.45),dy=-Math.cos(j*.45)
        line(c,u+dx*r*1.25,v+dy*r*1.25,u+dx*r*1.49,v+dy*r*1.49,pale,1.4)
      }
      label(c,name,u,v-2*r,9,pale)
      rotaries.push([x,y,3,r*2.2,r*2.2,6,black],[x,y,10,2*r,2*r,11,0x778491],
        [x,y,16,r*1.68,r*1.68,4,steel])
      if(knobs[name])pointers.push([parts.length,knobs[name],x,y,r])
      parts.push([x,y+r*.37,18,2,r*.78,2,black])
    }
    paint(c,row,dial)
  })
  if(parts.length){
    batch(root,rotaries,ring)
    batch(root,parts).userData.pointers=pointers
  }
  return root
}

function keyboard(parent){
  const keys=plateFace(parent,365,32,4,204,397,(c,row,dial)=>{
    label(c,'KCCU',102,13,10)
    row('FMS ATC SURV EWD',33)
    row('DIR F-PLN PERF INIT',56)
    for(const [i,key] of ['1234567890','QWERTYUIOP','ASDFGHJKL','ZXCVBNM./'].entries())
      row(key.split('').join(' '),82+i*20,8+i*2,196-i*2,18)
    row('CLR SPACE ENT',165)
    line(c,8,182,196,182,pale)
    plate(c,50,197,104,96,true,13)
    for(let i=0;i<4;i++)row(['↑ ↓','← →','+ –','• /'][i],208+i*22,158,198)
    row('ESC',210,5,46)
    row('TAB',233,5,46)
    dial('BRT',26,275,10)
    row('ZOOM CLR MENU',314)
  })
  const grip=mesh(keys,new T.SphereGeometry(1,24,16),parent.userData.finish('rubber',{color:0x313d49}),0,-57,2)
  grip.scale.set(46,43,22)
  mesh(keys,rounded(164,58,34,15),parent.userData.finish('leather',{color:0x303b45}),0,-166,11)
  const other=keys.clone()
  other.position.x=-365
  parent.add(other)
}

// The throttle quadrant remains a separate, moving assembly. Its original
// 513 mm by 477 mm footprint is left clear between the two keyboards.
function consolePanels(room){
  const table=group(room,0,680,-2617)
  table.rotation.x=-Math.PI/2
  table.userData.finish=room.userData.finish
  // Inset the base under the lip. Keep the aft kick panel clear of the
  // full shoe stride from the doorway, including while the pilot turns.
  batch(table,[[0,-227,-349,922,1044,654,edge],[0,-262,-22,951,1066,36,black],
    ...[-1,1].flatMap(s=>[[s*468,-262,-10,19,1068,27,edge],[s*261,0,1,7,484,11,steel],
      [s*365,-194,-1,204,54,8,edge],[s*365,-193,5,175,36,12,black]])])
  keyboard(table)
  const radio=plateFace(table,365,-357,4,204,248,(c,row,dial)=>{
    label(c,'RMP',102,14,10)
    row('VHF HF TEL SQWK',34)
    plate(c,10,51,184,48)
    row('1 2 3',123,43,137)
    row('4 5 6',145,43,137)
    row('7 8 9',167,43,137)
    row('CLR 0 ENT',189,43,137)
    dial('VOL',22,143,10)
    dial('SEL',167,162,16)
    row('VHF1 VHF2 INT CAB',224)
  })
  table.add(radio.clone().translateX(-730))
  plateFace(table,0,-309,4,507,131,(c,row,dial)=>{
    label(c,'ENG    MASTER',253,13,10)
    for(let i=0;i<4;i++){
      const x=139+i*76
      label(c,i+1,x,30,12)
      plate(c,x-27,41,54,72,true)
      plate(c,x-7,46,14,62)
    }
    dial('MODE',58,72,19)
    dial('ECAM',452,72,19)
  })
  const master=Array.from({length:4},(_,i)=>{
    const toggle=group(table,(i-1.5)*76,-317,3)
    batch(toggle,[[0,0,17,10,11,34,steel],[0,0,34,38,17,18,black],[0,0,44,24,3,2,steel]])
    return toggle
  })
  plateFace(table,0,-434,4,507,113,(c,row,dial)=>{
    row('ENG BLEED PRESS ELEC HYD FUEL APU',26,61,446,22)
    row('COND DOOR WHEEL F/CTL VIDEO STS ALL',55,61,446,22)
    row('CLR RCL MORE CLR',88,61,446,21)
    for(const x of [28,479])dial('BRT',x,61,13)
  })
  for(const s of [-1,1])plateFace(table,s*349,-623,4,233,265,(c,row,dial)=>{
    row('CAB INT NAV MKR',28)
    for(let i=0;i<3;i++)for(let j=0;j<3;j++)
      dial(['VHF','HF','PA'][i]+(j+1),43+j*73,88+i*60,14)
    row('RESET CALL SEL',244)
  })
  plateFace(table,0,-623,4,460,265,(c,row,dial)=>{
    for(let j=0;j<4;j++)dial(['FLOOD','INTEG','CONSOLE','PRINT'][j],56+j*116,62,20)
    row('WX GAIN TILT AUTO SYS PRED',130,18,442,25)
    row('TERR GPWS GND CAM',177,18,442,25)
    plate(c,20,201,420,43)
  })
  batch(table,[[0,-777,1,926,36,16,blue],[0,-777,14,514,29,17,edge],[0,-777,23,349,9,4,black]])
  const radioText=frequencies(table)
  return a=>{
    radioText(a)
    master.forEach((toggle,i)=>toggle.rotation.x=a.system.feed[i]&&a.system.idle[i]>0?-.69:.69)
  }
}

function frequencies(table){
  const face=surfaceBatch(),canvas=document.createElement('canvas')
  canvas.width=720;canvas.height=88
  const c=canvas.getContext('2d'),map=texture(canvas)
  for(const [i,x] of [-365,365].entries()){
    const l=i*.5,r=l+.5
    face.quad([x-90,-330,5],[x+90,-330,5],[x+90,-286,5],[x-90,-286,5],0xffffff,[l,0,r,0,r,1,l,1])
  }
  const panel=mesh(table,face.geometry(),new T.MeshBasicMaterial({map,toneMapped:false}))
  let last
  return a=>{
    const d=a.system.instruments
    panel.material.color.setScalar(a.system.bus?a.system.lamps:0)
    const stamp=d.radio.map(r=>[r.active,r.standby]).join()
    if(last===stamp)return
    last=stamp
    c.fillStyle='#09151a'
    c.fillRect(0,0,720,88)
    d.radio.forEach((r,i)=>{
      const x=360*i
      for(const [key,value,u,ink] of [['ACTIVE',r.active,88,green],['STBY',r.standby,272,cyan]]){
        label(c,key,x+u,19,18,pale)
        label(c,tuning(value),x+u,54,32,ink,'center','monospace')
      }
    })
    map.needsUpdate=true
  }
}

function navigation(parent,quads){
  const canvas=document.createElement('canvas')
  canvas.width=896;canvas.height=268
  const c=canvas.getContext('2d',{willReadFrequently:true}),map=texture(canvas)
  const m=mesh(parent,quads.geometry(),new T.MeshBasicMaterial({map,toneMapped:false}))
  let target,last
  m.onBeforeRender=()=>{
    const a=target
    if(!a)return
    target=null
    const info=cduPage(a),p=progress(a)
    const pages=[[info[0]==='ACT RTE 1'?'F-PLN':info[0],info[2]],['PROGRESS',[
      ['DEST',p.dest.airport,'RWY',p.dest.runway],['DIST NM',p.distance,'BRG',p.bearing],
      ['GS KT',p.speed,p.eteLabel,p.ete],['FOB T',p.fuel.toFixed(1),'FLT NO',a.fmc.flightNo||'----']]]]
    const stamp=[a.system.bus,pages].join()
    if(last===stamp)return
    last=stamp
    c.fillStyle='#0c1518';c.fillRect(0,0,896,268)
    if(a.system.bus)pages.forEach(([title,rows],i)=>{
      const x=i*448
      c.fillStyle='#26363e';c.fillRect(x,0,448,30)
      label(c,'FMS   /   '+title,x+12,16,20,pale,'left','monospace')
      rows.forEach(([k,v,q,r],j)=>{
        const y=51+j*49
        for(const [name,value,u,align] of [[k,v,x+15,'left'],[q,r,x+432,'right']])if(name){
          label(c,name,u,y,17,cyan,align,'monospace')
          label(c,value,u,y+22,23,green,align,'monospace')
        }
      })
      line(c,x+10,234,x+438,234,cyan)
      label(c,'F-PLN     PERF     NAV     PROG',x+224,251,19,pale,'center','monospace')
    })
    map.needsUpdate=true
  }
  return a=>{target=a;m.material.color.setScalar(a.system.bus?a.system.lamps:0)}
}

export function a380Station(room,finish){
  // Local dimensions in mm, with the same mounting plane as the FCU.
  const root=group(room)
  root.scale.setScalar(.001)
  root.userData.finish=finish
  const board=group(root,0,806,-3028),lower=group(root,0,711,-2930)
  board.rotation.x=-.17
  lower.rotation.x=-1.22
  board.userData.finish=lower.userData.finish=finish
  const base=[],shelf=[],flight=surfaceBatch(),nd=surfaceBatch(),eng=surfaceBatch(),systems=surfaceBatch(),nav=surfaceBatch()
  function display(parts,faces,x,y,w,h,u,span){
    parts.push([x,y,-59,w+46,h+48,93,edge],[x,y,-14,w+30,h+30,20,black],
      [x,y,-6,w+10,h+11,9,0x070c10])
    for(const s of [-1,1]){
      parts.push([x+s*(w/2+11),y,-1,2,h+20,2,0x49515a])
      for(const d of [-1,1])parts.push([x+s*(w/2+8),y+d*(h/2+8),-2,5,5,6,steel])
    }
    const l=x-w/2,r=x+w/2,t=y+h/2,b=y-h/2
    faces.quad([l,b,0],[r,b,0],[r,t,0],[l,t,0],0xffffff,[u,0,u+span,0,u+span,1,u,1])
  }
  base.push([0,4,-93,2432,389,97,edge])
  for(const s of [-1,1]){
    display(base,flight,s*984,-5,288,270,0,222/1065)
    display(base,nd,s*649,-5,288,270,240/1065,219/1065)
    display(shelf,nav,s*310,0,268,157,s<0?0:.5,.5)
    base.push([s*820,-174,-25,689,25,95,blue],[s*820,-191,-13,688,16,133,black])
    for(let i=0;i<12;i++)base.push([s*(519+(i>5?57:0)+i*49),-168,25,33,12,12,black])
    plateFace(board,s*405,41,-12,124,255,(c,row,dial)=>{
      row('FD LS',23)
      dial('PFD',34,75)
      dial('ND',90,75)
      row('NORM',120)
      dial('BRT',62,178,17)
      row('XFR',229)
    })
    plateFace(board,s*1182,-8,-14,47,309,(c,row,dial)=>{
      for(let i=0;i<4;i++)dial(['LOUD','BRT','INTEG','MAP'][i],24,66+65*i,12)
    })
  }
  display(base,eng,0,45,285,207,611/1065,236/1065)
  display(shelf,systems,0,0,262,157,869/1065,196/1065)
  batch(board,base)
  batch(lower,shelf)
  plateFace(board,-252,50,-18,164,241,(c,row)=>{
    row('ISIS',18,32,132,14)
    for(let i=0;i<7;i++)for(const x of [19,143])plate(c,x-8,48+i*24,16,9)
  })
  const reserve=group(board,18,42,0)
  reserve.scale.setScalar(2)
  const backup=standby(reserve,true),repeaters=[]
  reserve.traverse(o=>{if(o.material?.isMeshBasicMaterial)repeaters.push(o)})
  const panel=plateFace(board,252,47,-16,165,247,(c,row,dial)=>{
    label(c,'AUTO BRK',82,16,11)
    row('LO MED MAX',40)
    line(c,9,64,156,64,pale)
    dial('BRK FAN',40,115,14)
    dial('ANTISKID',118,115,14)
    row('NORM ALTN',161)
    plate(c,43,185,80,39)
  })
  const gear=new T.MeshBasicMaterial({toneMapped:false})
  boxes(panel,gear,[[-20,-85],[0,-74],[20,-85]].map(([x,y])=>[x,y,1,13,8,3]))
  const sheet=document.createElement('canvas')
  const request=instruments(sheet),paint=bindInstrumentAtlas(sheet)
  const map=texture(sheet)
  const upload=()=>{if(paint())map.needsUpdate=true}
  function screen(parent,faces){
    const glass=new T.MeshBasicMaterial({map,toneMapped:false})
    mesh(parent,faces.geometry(),glass).onBeforeRender=upload
    return glass.color
  }
  const pfd=screen(board,flight),heading=screen(board,nd),engine=screen(board,eng),sys=screen(lower,systems)
  const update=consolePanels(root),pages=navigation(lower,nav)
  const lamps=new Set(),turn=[],mark=new T.Object3D()
  root.traverse(o=>{
    const m=o.material
    if(m?.isMeshStandardMaterial&&m.map?.isCanvasTexture)lamps.add(m)
    for(const [i,key,x,y,r] of o.userData.pointers||[]){
      let last
      turn.push(d=>{
        if(d[key]===last)return
        last=d[key]
        mark.rotation.z=2.25-last*(key==='volume'||key==='flood'?4.5:3.6)
        mark.position.set(x,y,18)
        mark.translateY(r*.37)
        mark.scale.set(2,r*.78,2)
        mark.updateMatrix()
        o.setMatrixAt(i,mark.matrix)
        o.instanceMatrix.needsUpdate=true
      })
    }
  })
  return a=>{
    const s=a.system,d=s.instruments,k=s.bus?s.lamps:0
    pfd.setScalar(k*d.dimPfd)
    heading.setScalar(k*d.dimNd)
    engine.setScalar(k*d.dimSys)
    sys.copy(engine)
    for(const rotate of turn)rotate(d)
    for(const m of lamps)m.color.setScalar(.33+.67*k*d.backlight)
    gear.color.setHex(a.gear>=.999?0x6aff97:a.gear>.01?0xffa341:0x14191e).multiplyScalar(k)
    // Keep the physical bezels while the standby LCDs are unpowered.
    for(const screen of repeaters)screen.visible=!!s.bus
    if(s.bus)backup(a,s.lamps)
    request(a);pages(a);update(a)
  }
}
