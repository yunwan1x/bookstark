import * as T from 'three'
import {group,mesh,boxes} from './primitives.js'
import {surfaceBatch} from './structures.js'
import {strut,weld} from './airframe-geometry.js'
import {rounded} from './interior-materials.js'
import {contact,label,line,plate,keycap} from './deck-parts.js'
import {alertState} from '../sim/panel.js'
import {wipers} from './wipers.js'

const steel=0x8195a6,blue=0x4e6379,dark=0x202c39,black=0x111820
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t)

// Sweep the reveal from a single shared mullion line down to a rounded
// glazing gasket. Adjacent panes meet even where the shell changes taper.
function pane(shell,glass,bolts,metal,side,index,[a,b],[c,d]){
  const point=(u,v,depth)=>{
    const p=mix(mix(a,b,v),mix(c,d,v),u)
    const angle=side*Math.min(Math.PI/2,(index-1+u)*.765)
    return [p[0]-Math.sin(angle)*depth,p[1],p[2]+Math.cos(angle)*depth]
  }
  let prev
  const ring=(x,y,r,h,color)=>{
    const row=[]
    for(let j=0;j<4;j++){
      const cx=j===0||j===3?1-x-r:x+r,cy=j<2?1-y-r:y+r
      for(let k=0;k<=6;k++){
        const t=(j+k/6)*Math.PI/2
        row.push(point(cx+r*Math.cos(t),cy+r*Math.sin(t),h))
      }
    }
    if(prev)for(let i=0;i<row.length;i++){
      const n=(i+1)%row.length
      shell.quad(prev[i],prev[n],row[n],row[i],color)
    }
    prev=row
  }
  ring(0,0,0,0)
  ring(.006,.008,.008,.024,0x15212c)
  ring(.011,.013,.011,.032,0x8697a6)
  ring(.059,.062,.036,.038,blue)
  ring(.069,.072,.044,.031,steel)
  ring(.076,.079,.046,.015,0x405164)
  ring(.081,.084,.048,-.017,dark)
  ring(.085,.089,.05,-.023,0x7b8690)
  ring(.097,.102,.058,-.027,black)
  const centre=point(.5,.5,-.027)
  for(let i=0;i<prev.length;i++)glass.quad(centre,prev[i],prev[(i+1)%prev.length],centre)
  for(const u of [.032,.968])for(const v of [.076,.51,.926]){
    strut(bolts,metal,point(u,v,.034),point(u,v,.041),.009,.007)
  }
}

// Printed fixed legends and raised switch guards on the central overhead.
// Its shallow wedge follows the rising centreline above the crew seats.
function roofPanel(root,finish){
  const frame=group(root,0,1.982,-2.535)
  frame.rotation.x=1.266
  const paper=document.createElement('canvas')
  paper.width=960;paper.height=480
  const c=paper.getContext('2d')
  const keys=[],pins=[]
  const unit=.000946
  const chip=(x,y,w,h,z,d,tint)=>keys.push([(x-480)*unit,(240-y)*unit,z,w*unit,h*unit,d,tint])
  c.fillStyle='#16222c';c.fillRect(0,0,960,480)
  const rows=[['ELEC','HYD','FUEL','AIR','COND'],['ANTI ICE','EXT LT','INT LT','SIGNS','WIPER'],['ADIRS','FLT CTL','OXYGEN','CARGO','CALLS']]
  const label=(s,x,y,size)=>{
    c.fillStyle='#eceddb';c.font='bold '+size+'px Arial';c.textAlign='center'
    c.fillText(s,x,y)
  }
  for(let j=0;j<3;j++)for(let i=0;i<5;i++){
    const x=192*i,y=160*j
    const grad=c.createLinearGradient(x,y,x+180,y+160)
    grad.addColorStop(0,'#768696');grad.addColorStop(1,'#394c5c')
    c.fillStyle=grad;c.fillRect(x+2,y+2,188,156)
    c.strokeStyle='#c3cccd';c.strokeRect(x+6,y+6,180,148)
    label(rows[j][i],x+96,y+24,14)
    for(const s of [-1,1])for(const v of [-1,1])
      pins.push([(x+96+s*83-480)*unit,(240-y-80+v*71)*unit,.002,.009,.009,.005,0xa8b0b1])
    const rotary=(i+j)%3===1
    for(let k=0;k<4;k++){
      const u=x+36+k*40
      label(k+1,u,y+47,10)
      c.fillStyle='#19222a';c.fillRect(u-17,y+49,34,37)
      chip(u,y+67,26,27,.005,.009,black)
      chip(u,y+72,16,2,.010,.002,k===0?0x729aa9:0xa1aaa4)
      if(rotary)continue
      c.fillStyle='#253441';c.fillRect(u-14,y+97,28,41)
      chip(u,y+118,10,22,.013,.026,j===0&&i===2?0x94312d:0xb5bec1)
      chip(u+14,y+118,3,48,.006,.012,dark)
    }
    if(rotary)for(const k of [-1,1]){
      const u=x+96+k*41
      c.beginPath();c.arc(u,y+119,24,0,Math.PI*2)
      c.fillStyle='#273647';c.fill();c.stroke()
      pins.push([(u-480)*unit,(121-y)*unit,.015,.038,.038,.03,0x9ca6ac])
      chip(u,y+112,4,17,.031,.003,black)
    }
  }
  const map=new T.CanvasTexture(paper)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  mesh(frame,new T.PlaneGeometry(960*unit,480*unit),finish('polymer',{map,roughness:.59,emissiveMap:map,emissive:0x585b5d}))
  mesh(frame,rounded(.958,.486,.11,.021),finish('polymer',{color:dark}),0,0,-.056)
  boxes(frame,finish('polymer'),keys)
  boxes(frame,finish('alloy'),pins,new T.CylinderGeometry(.5,.5,1,12).rotateX(Math.PI/2))
}

export function airbusShell(root,finish,add,shell,glass){
  const bolts=group(root),metal=finish('alloy',{color:0xb0b6bb}),seal=finish('rubber',{color:black})
  const shades=finish('polymer',{color:0x1b2836,roughness:.46})
  for(const s of [-1,1]){
    const stations=[
      [[0,1.107,-3.84],[0,1.977,-3.44]],
      [[s*1.13,1.123,-3.51],[s*1.025,2.001,-3.17]],
      [[s*1.56,.96,-2.69],[s*1.45,1.941,-2.55]],
      [[s*1.66,.955,-1.51],[s*1.515,1.901,-1.48]],
      [[s*1.74,1.03,0],[s*1.57,1.88,0]]
    ]
    for(let i=1;i<stations.length;i++){
      const [a,b]=stations[i-1],[c,d]=stations[i]
      const base=p=>[p[0],0,p[2]]
      shell.quad(base(a),base(c),c,a,0x435466)
      if(i<4)pane(shell,glass,bolts,metal,s,i,stations[i-1],stations[i])
      else shell.quad(a,c,d,b,blue)
      // Moulded headlining rises sharply at the seal, then flattens.
      const curve=([x,y,z],t)=>[x*(1-t),y+(2.244-y)*(1-(1-t)**4),z]
      let prev=0
      for(const [t,tint] of [[.046,0x1e2d3b],[.083,0x354653],[.156,0x566776],[.268,0x637687],[.347,0x576a7c],[.357,0x2e3d4d],[.365,0x7c8b99],[.62,0x536579],[1,0x2e3e51]]){
        shell.quad(curve(b,prev),curve(d,prev),curve(d,t),curve(b,t),tint)
        prev=t
      }
      if(i<4)strut(bolts,seal,curve(d,.04),curve(d,.125),.007)
    }
    const shade=mesh(root,rounded(.63,.021,.256,.01),shades,s*.926,2.072,-2.623)
    shade.rotation.set(.23,-s*.205,-s*.185)
    strut(bolts,metal,[s*.613,2.099,-2.81],[s*1.211,1.985,-2.685],.011)
    strut(bolts,seal,[s*.612,2.103,-2.81],[s*.558,2.14,-2.82],.022)
    // Raised document tray and shallow cup recess beside the side stick.
    add(s*1.417,.867,-2.019,.33,.045,1.018,0x687b8c)
    add(s*1.425,.892,-1.84,.251,.016,.498,black)
    for(const d of [-1,1])add(s*1.425+d*.126,.913,-1.84,.017,.041,.524,steel)
    strut(bolts,metal,[s*1.419,.891,-2.234],[s*1.419,.897,-2.234],.069)
    strut(bolts,seal,[s*1.419,.897,-2.234],[s*1.419,.898,-2.234],.062)
    // The locking knob, latches and stops sit on the rear of the window.
    add(s*1.533,1.341,-1.522,.058,.19,.038,dark)
    strut(bolts,metal,[s*1.501,1.302,-1.538],[s*1.479,1.412,-1.617],.014)
  }
  weld(bolts)
  roofPanel(root,finish)
}

// Curved shells, shoulder harnesses and head restraints share the same
// scanned textile, leather and brushed metal as the passenger cabin.
export function airbusSeats(root,finish,add){
  const seats=group(root),leather=finish('leather',{color:0x263443}),welt=finish('leather',{color:0x101820})
  const trim=finish('polymer',{color:0x27323c}),alloy=finish('alloy',{color:0x9cabb7})
  const wool=finish('wool',{color:0x41566c}),belt=finish('wool',{color:0x151b21}),shadow=finish('rubber',{color:0x080e16})
  const pad=(mat,x,y,z,w,h,d,r,angle=0)=>mesh(seats,rounded(w,h,d,r,5),mat,x,y,z).rotation.x=angle
  for(const s of [-1,1]){
    const x=s*.823
    contact(root,x,.009,-2.167,.95,1.234,.86).rotation.x=-Math.PI/2
    add(x,.211,-2.16,.424,.34,.44,black)
    add(x,.406,-2.16,.478,.059,.533,dark)
    pad(welt,x,.461,-2.168,.515,.094,.593,.042)
    pad(wool,x,.52,-2.165,.498,.106,.581,.046)
    pad(leather,x,.893,-1.967,.532,.833,.187,.085,.13)
    pad(wool,x,.903,-2.032,.473,.806,.157,.074,.13)
    pad(welt,x,.936,-1.883,.493,.748,.112,.051,.13)
    pad(trim,x,.939,-1.863,.47,.72,.104,.05,.13)
    pad(shadow,x,1.273,-1.91,.47,.086,.161,.036,.13)
    pad(welt,x,1.421,-1.898,.433,.238,.164,.06,.147)
    pad(wool,x,1.43,-1.913,.424,.219,.162,.053,.147)
    pad(leather,x,1.425,-1.824,.367,.194,.034,.016,.147)
    contact(root,x,1.189,-1.772,.428,.201,.62).rotation.x=.13
    pad(shadow,x,1.139,-1.771,.188,.039,.011,.005,.13)
    pad(alloy,x,1.143,-1.763,.152,.009,.007,.003,.13)
    for(const d of [-1,1]){
      const shoulder=x+d*.176
      add(x+d*.186,.037,-2.156,.044,.058,1.145,steel)
      add(x+d*.186,.069,-2.156,.026,.008,1.126,black)
      strut(seats,alloy,[x+d*.127,1.257,-1.915],[x+d*.127,1.398,-1.895],.013)
      pad(trim,x+d*.253,.699,-2.094,.047,.235,.213,.021)
      pad(welt,x+d*.253,.818,-2.186,.079,.071,.467,.035)
      pad(leather,x+d*.253,.844,-2.177,.073,.033,.451,.015)
      // The webbing rolls over each shoulder and feeds the retractor.
      const band=surfaceBatch(),path=[
        [1.006,-2.099],[1.253,-2.008],[1.308,-1.941],[1.319,-1.84],
        [1.288,-1.782],[1.223,-1.764],[.974,-1.792],[.895,-1.803]]
      for(let i=1;i<path.length;i++){
        const edge=(k,f)=>[shoulder+d*(k-4)*.004+f*.026,...path[k]]
        band.quad(edge(i-1,-1),edge(i-1,1),edge(i,1),edge(i,-1),0xffffff,[0,0,.19,0,.19,.64,0,.64])
      }
      mesh(seats,band.geometry(),belt)
      pad(shadow,shoulder,.929,-1.81,.081,.132,.042,.015,.13)
      pad(alloy,shoulder,1.017,-1.777,.064,.049,.007,.003,.13)
      add(shoulder,1.018,-1.77,.048,.027,.008,black)
    }
  }
  belt.side=T.DoubleSide
  weld(seats)
}

// Both glare-shield wings share one texture. The inboard selectors use
// exactly the same mode, range and pressure settings as the pilot station.
const dialX=[81,222,396],ink='#e2ecf1'
function efisFace(c,s,d,powered,alert,flash){
  const at=x=>s>0?x:800-x
  const bg=c.createLinearGradient(0,0,0,132)
  for(const [t,color] of [[0,'#162430'],[.13,'#425567'],[.52,'#677c91'],[.94,'#475d71'],[1,'#1f303f']])bg.addColorStop(t,color)
  c.fillStyle=bg;c.fillRect(0,0,800,132)
  const screw=(x,y)=>{
    const lens=c.createRadialGradient(x-1.3,y-2,.1,x,y,5)
    lens.addColorStop(0,'#ced4da');lens.addColorStop(.73,'#697887');lens.addColorStop(1,'#0d1720')
    c.fillStyle=lens;c.beginPath();c.arc(x,y,5,0,Math.PI*2);c.fill()
    line(c,x-2,y+2,x+2,y-2,'#1c2731',1.7)
  }
  for(const x of [6,302,498,700,795]){
    const u=at(x)
    line(c,u,1,u,131,'#0a1a28',3)
    line(c,u+2,1,u+2,131,'#b4c2cb',1)
    for(const y of [10,122])screw(u+s*(x===795?-7:7),y)
  }
  for(const [i,name] of ['CSTR','WPT','VOR.D','NDB','ARPT'].entries())
    keycap(c,name,at(44+i*53),23,48,28,false,11)
  const modes=['MAP','ROSE','LS'],ranges=['AUTO','3','6','10','20','40']
  for(const [i,x] of dialX.entries()){
    const u=at(x),y=87
    const g=c.createRadialGradient(u,y,13,u+6,y+6,43)
    g.addColorStop(0,'#06131f');g.addColorStop(.71,'#091525dd');g.addColorStop(1,'#07182900')
    c.fillStyle=g;c.fillRect(u-49,y-47,101,98)
    for(let j=-6;j<=6;j++){
      const a=j*.393,dx=Math.sin(a),dy=-Math.cos(a),r=j%3?34:37
      line(c,u+dx*30,y+dy*30,u+dx*r,y+dy*r,ink,j%3?1:2.1)
    }
    if(i<2){
      const values=i?ranges:modes
      for(const [j,v] of values.entries()){
        const a=4.4*(j/(values.length-1)-.5)
        label(c,v,u+Math.sin(a)*53,y-Math.cos(a)*41,10.4,ink)
      }
      label(c,i?'RANGE':'MODE',u,121,11,ink)
    }
  }
  const baro=at(396)
  plate(c,baro-45,7,90,31)
  if(powered)label(c,d.baro===1013?'STD':String(d.baro),baro,23,22,'#ffcf9c','center','monospace')
  label(c,'QNH',at(464),27,12,ink)
  keycap(c,'FD',at(332),71,37,32,powered&&d.fd,13)
  keycap(c,'LS',at(332),108,37,30,powered&&d.nd===2,13)
  keycap(c,'STD',at(462),85,40,31,powered&&d.baro===1013,11)
  for(const [i,legend] of ['WARNING','CAUTION'].entries()){
    const u=at(552+i*89)
    plate(c,u-41,23,82,86,false,6)
    const lit=flash?(i?'#f89817':'#fa2718'):i?'#382e23':alert?'#803224':'#3b2225'
    if(flash){c.shadowColor=lit;c.shadowBlur=14}
    const lens=c.createLinearGradient(u,31,u,98)
    lens.addColorStop(0,flash?'#ffe0a5':'#655456')
    lens.addColorStop(.22,lit);lens.addColorStop(.82,lit);lens.addColorStop(1,'#11171e')
    c.fillStyle=lens;c.fillRect(u-34,30,68,70);c.shadowBlur=0
    const text=flash?'#fff':i?'#c69f66':'#c28781'
    label(c,'MASTER',u,55,13,text)
    label(c,legend,u,75,13,text)
  }
  for(const [i,name] of ['CHRONO','SIDE STICK'].entries())keycap(c,name,at(748),39+54*i,68,38,false,10)
}

export function airbusGlare(room,finish,add){
  // Project the two articulated wipers onto the sloping left and right
  // windscreens. The cockpit and cabin share the same motor phase.
  const pivots=group(room),move=wipers(pivots,true)
  const faces=surfaceBatch(),knobs=[],marks=[],bolsters=group(room)
  const leather=finish('leather',{color:0x303b48,roughness:.71})
  const welt=finish('rubber',{color:0x141c24})
  mesh(bolsters,rounded(1.007,.049,.61,.022,5),leather,0,1.189,-3.089)
  mesh(bolsters,rounded(.964,.012,.026,.005),welt,0,1.167,-2.791)
  for(const s of [-1,1]){
    const post=pivots.children[s>0?1:0]
    post.matrixAutoUpdate=false
    post.matrix.set(s*.00173,-s*.00009,0,s*.094,0,.00136,0,1.205,.000504,.00059,.0018,-3.823,0,0,0,1)
    const yaw=-s*.16
    const p=(x,y,h=0)=>[s*(.866+.00098723*(x-400)-.15932*h),1.105+.001*(66-y),-2.776+.00015932*(x-400)+.98723*h]
    const l=s>0?0:800,r=800-l
    faces.quad(p(l,132),p(r,132),p(r,0),p(l,0),0xffffff,[0,s<0?.5:0,1,s<0?.5:0,1,s<0?1:.5,0,s<0?1:.5])
    add(s*.869,1.106,-2.795,.828,.148,.036,dark,yaw)
    const lip=mesh(bolsters,rounded(.852,.052,.503,.024,5),leather,s*.868,1.18,-3.003)
    lip.rotation.set(0,yaw,-s*.019,'YXZ')
    mesh(bolsters,rounded(.827,.013,.035,.006),welt,s*.86,1.161,-2.771).rotation.y=yaw
    mesh(bolsters,rounded(.819,.017,.05,.008),welt,s*.864,1.04,-2.787).rotation.y=yaw
    for(let i=0;i<7;i++)add(s*.748,1.211,-3.139+i*.017,.301,.003,.008,black,yaw)
    for(const x of dialX){
      for(const [z,d,h,col] of [[.005,.058,.01,black],[.013,.048,.009,steel],[.022,.043,.018,0x293743],[.034,.039,.009,0x9babb4]]){
        knobs.push([...p(x,87,z),d,d,h,col,yaw])
      }
      marks.push({position:p(x,87,.0395),yaw})
    }
  }
  weld(bolsters)
  boxes(room,finish('polymer'),knobs,new T.CylinderGeometry(.468,.5,1,24).rotateX(Math.PI/2))
  const ticks=new T.InstancedMesh(new T.BoxGeometry(.004,.017,.003),finish('rubber',{color:black}),marks.length)
  room.add(ticks)
  const temp=new T.Object3D(),sheet=document.createElement('canvas')
  sheet.width=1600;sheet.height=528
  const ctx=sheet.getContext('2d'),map=new T.CanvasTexture(sheet)
  ctx.scale(2,2)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
  const face=new T.MeshBasicMaterial({map,toneMapped:false})
  mesh(room,faces.geometry(),face)
  let previous
  return a=>{
    move(a)
    const {instruments:d,bus}=a.system,m=alertState(a)
    const flash=!!m&&m!==d.acknowledged&&(m==='TEST'||a.time%1<.6)
    const state=[bus,m,flash,d.nd,d.range,d.baro,a.ap.fd].join()
    face.color.setScalar(bus?Math.max(.46,d.backlight):.26)
    if(previous===state)return
    previous=state
    for(const s of [-1,1]){
      ctx.save()
      if(s>0)ctx.translate(0,132)
      efisFace(ctx,s,{...d,fd:a.ap.fd},bus,m,flash)
      ctx.restore()
    }
    map.needsUpdate=true
    const angles=[2.2*(1-d.nd),2.2*(1-d.range/2.5),.081*(1013-d.baro)]
    marks.forEach(({position,yaw},i)=>{
      temp.position.set(...position)
      temp.rotation.set(0,yaw,angles[i%3],'YXZ')
      temp.translateY(.009)
      temp.updateMatrix()
      ticks.setMatrixAt(i,temp.matrix)
    })
    ticks.instanceMatrix.needsUpdate=true
  }
}
