import {mirrors,tireRadius,tireWidth,referenceTracks} from '../physics/footprint.js'
import {advance,angles,corners,curvature,innerRadii,turnArcs} from '../physics/physics.js'
import {paintWallApron,protrudes} from '../scenes/garage/garage.js'

import {forecast} from '../physics/motor.js'
import {roundPost} from '../physics/vehicle-outline.js'
import {paintedBays} from '../scenes/garage/bay-paint.js'
// Orthographic plan for browsers without WebGL2. All geometry uses the same
// metre coordinates and clockwise heading as the driving model.
const mint='#7fffd3', pi=Math.PI
const glass=new Path2D('M-78 -84 Q-67 -123 0 -124 Q67 -123 78 -84 L78 103 Q65 146 0 146 Q-65 146 -78 103 Z')
const hull=new Path2D('M-91 -165 Q-91 -206 -69 -220 Q0 -241 69 -220 Q91 -206 91 -165 L91 170 Q91 219 75 226 Q0 237 -75 226 Q-91 219 -91 170 Z')
const bonnet=new Path2D('M-74 -120 L-64 -196 Q0 -221 64 -196 L74 -120 Q0 -153 -74 -120 Z')

function paint(c,path,fill,edge,width=1){
  c.fillStyle=fill;c.fill(path)
  if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke(path)}
}
function box(c,x,z,w,h,fill){
  c.fillStyle=fill;c.fillRect(x,z,w,h)
}
function wash(c,x,z,X,Z,...colors){
  const g=c.createLinearGradient(x,z,X,Z)
  colors.forEach((color,i)=>g.addColorStop(i/(colors.length-1),color))
  return g
}
function rectangle(c,x,z,w,h,color,width){
  c.strokeStyle=color;c.lineWidth=width;c.strokeRect(x,z,w,h)
}
function mark(c,text,x,z,size,fill){
  c.fillStyle=fill
  c.font='bold '+size+'px Arial,sans-serif'
  c.textAlign='center';c.textBaseline='middle'
  c.fillText(text,x,z)
}
function halo(c,x,z,rx,rz,color){
  c.save()
  c.translate(x,z);c.scale(rx,rz)
  const gradient=c.createRadialGradient(0,0,0,0,0,1)
  gradient.addColorStop(0,color);gradient.addColorStop(1,color.slice(0,7)+'00')
  box(c,-1,-1,2,2,gradient);c.restore()
}
function outdoorLot(c,layout,assist,measure){
  const spec=layout.outdoorSpec||{roads:[{x:-23,z:-9.1,w:46,l:18.2}]}
  box(c,-23.2,-9.3,46.4,18.6,'#21292d')
  box(c,-23,-9.1,46,18.2,spec.theme==='hutong'?'#5c5d58':'#6e736f')
  for(const sw of spec.sidewalks||[])box(c,sw.x,sw.z,sw.w,sw.l,'#7d817b')
  for(const r of spec.roads||[])box(c,r.x,r.z,r.w,r.l,'#3d454a')
  for(const ln of spec.dashedLines||[]){
    c.save();c.strokeStyle='#eef2ea88';c.lineWidth=.08;c.setLineDash([.5,.36])
    c.beginPath();c.moveTo(ln.x1,ln.z1);c.lineTo(ln.x2,ln.z2);c.stroke();c.restore()
  }
  for(const b of paintedBays(layout)){
    if(['hutong-90','hutong-slalom','deadend-uturn'].includes(layout.outdoorKind)&&b===layout.slot)continue
    const parallel=Math.abs(Math.cos(b.yaw))<.01
    const w=parallel?b.l:b.w,l=parallel?b.w:b.l
    c.save();c.translate(b.x,b.z)
    box(c,-w/2,-l/2,w,l,'#1b252a33')
    rectangle(c,-w/2,-l/2,w,l,'#e8ede596',.065)
    if(b.target&&assist){
      box(c,-w/2,-l/2,w,l,'#25edad2e')
      rectangle(c,-w/2,-l/2,w,l,mint,.075)
      mark(c,'P',0,.05,.82,'#ebfff9')
    }
    c.restore()
  }
  if(layout.exit&&!measure){
    const {x,z,w,l,yaw=0}=layout.target
    const parallel=Math.abs(Math.cos(yaw))<.01
    const rw=parallel?l:w,rl=parallel?w:l
    c.save();c.translate(x,z)
    box(c,-rw/2,-rl/2,rw,rl,'#25edad2e')
    c.setLineDash([.28,.13])
    rectangle(c,-rw/2,-rl/2,rw,rl,mint,.06)
    mark(c,layout.target.id||'驶出',0,.04,.65,'#eafff9')
    c.restore()
  }
  for(const w of layout.walls||[]){
    const fill=w.kind==='curb'?'#9da3a2':w.kind==='flowerbed'?'#3b693d':w.kind==='gate'?'#42545d':'#77746c'
    box(c,w.x-w.w/2,w.z-w.l/2,w.w,w.l,fill)
    rectangle(c,w.x-w.w/2,w.z-w.l/2,w.w,w.l,'#2b3033',.045)
  }
  for(const d of layout.decor||[]){
    c.save();c.translate(d.x,d.z);c.rotate(d.yaw||0)
    if(d.kind==='tree'){
      box(c,-d.w/2,-d.l/2,d.w,d.l,'#5a4c3f')
      c.beginPath();c.arc(0,0,.95,0,pi*2);c.fillStyle='#3c744370';c.fill()
    }else if(roundPost(d)){
      c.beginPath();c.arc(0,0,d.w/2,0,pi*2);c.fillStyle='#f2be32';c.fill()
      c.lineWidth=.025;c.strokeStyle='#1e2328';c.stroke()
    }else if(d.kind==='bollard'){
      box(c,-d.w/2,-d.l/2,d.w,d.l,'#f2be32');rectangle(c,-d.w/2,-d.l/2,d.w,d.l,'#1e2328',.04)
    }else{
      box(c,-d.w/2,-d.l/2,d.w,d.l,'#586772');rectangle(c,-d.w/2,-d.l/2,d.w,d.l,'#d2dfe6',.04)
    }
    c.restore()
  }
}
function xray2d(c,car,s){
  const k=curvature(car,s.wheel)
  if(Math.abs(k)<1e-4)return
  const p=s.pose,R=1/k,sign=Math.sign(R),absR=Math.abs(R),dir=Math.sign(s.v)||(s.gear==='R'?-1:1)
  const cs=Math.cos(p.yaw||0),sn=Math.sin(p.yaw||0)
  const pt=(lx,lz)=>[p.x+cs*lx-sn*lz,p.z+sn*lx+cs*lz]
  const rearZ=car.l/2-car.rear,frontZ=rearZ-car.wb
  const [ix,iz]=pt(R,rearZ),[rx,rz]=pt(0,rearZ),[flx,flz]=pt(-car.track/2,frontZ),[frx,frz]=pt(car.track/2,frontZ)
  const baseA=Math.atan2(rz-iz,rx-ix),{sweep,start:a0,end:a1}=turnArcs(car,R,baseA,dir)
  const {rear:rRi,front:rFi}=innerRadii(car,absR)
  c.save()
  c.beginPath();c.arc(ix,iz,rFi,a0,a1,sweep<0);c.arc(ix,iz,rRi,a1,a0,sweep>0);c.closePath()
  c.fillStyle='rgba(255,107,107,0.25)';c.fill()
  c.strokeStyle='rgba(132,241,203,0.65)';c.lineWidth=.04;c.setLineDash([.18,.12])
  for(const [x,z] of [[rx,rz],[flx,flz],[frx,frz]]){c.beginPath();c.moveTo(x,z);c.lineTo(ix,iz);c.stroke()}
  c.setLineDash([])
  const [ox,oz]=pt(-sign*car.w/2,-car.l/2),rOut=Math.hypot(ox-ix,oz-iz),aOut=Math.atan2(oz-iz,ox-ix)
  c.strokeStyle='#ffad30';c.lineWidth=.07;c.beginPath();c.arc(ix,iz,rOut,aOut,aOut+sweep,sweep<0);c.stroke()
  c.fillStyle=mint;c.beginPath();c.arc(ix,iz,.14,0,pi*2);c.fill()
  c.restore()
}
function lot(c,layout,assist,measure){
  if(layout.outdoor)return outdoorLot(c,layout,assist,measure)
  const lane=layout.aisle
  box(c,-23.2,-9.3,46.4,18.6,'#0e161c')
  box(c,-23,-9.1,46,18.2,wash(c,0,-9.1,0,9.1,'#29333b','#44515a','#54616a','#46535b','#29333b'))
  for(let x=-21;x<22;x+=3)box(c,x,-9.1,.02,18.2,'#17263344')
  for(let z of lane?[lane.left,lane.right]:[-3.4,3.4])box(c,-23,z-.035,46,.07,'#d5e3e555')
  for(let x=-20;x<=20;x+=5){
    halo(c,x,0,4,8,'#a1ccec1d')
    for(let z of lane?[lane.center,layout.slot.z]:[-3.3,3.3])halo(c,x,z,1.9,3,'#bbeeff1a')
  }
  for(let x of lane?[-15,16]:[-16,-6,4,14])for(let side of lane?[1]:[-1,1]){
    c.save();c.translate(x,lane?lane.center:side*1.15);c.scale(side,1)
    paint(c,new Path2D('M-1 -.09 L.4 -.09 .31 -.35 1 0 .31 .35 .4 .09 -1 .09Z'),'#d2dfe540')
    c.restore()
  }
  for(let b of layout.bays){
    const parallel=Math.abs(Math.cos(b.yaw))<.01
    const w=parallel?b.l:b.w,l=parallel?b.w:b.l
    c.save();c.translate(b.x,b.z)
    box(c,-w/2,-l/2,w,l,'#17293334')
    rectangle(c,-w/2,-l/2,w,l,'#d2dbdd96',.062)
    if(b.target&&assist){
      box(c,-w/2,-l/2,w,l,'#25edad30')
      rectangle(c,-w/2,-l/2,w,l,mint,.075)
      halo(c,0,0,w*.65,l*.65,'#39f8b332')
      for(let sx of [-1,1])for(let sy of [-1,1]){
        box(c,sx*(w/2+.06),sy*(l/2+.06),-sx*.53,-sy*.15,'#dcfff2')
        box(c,sx*(w/2+.06),sy*(l/2+.06),-sx*.15,-sy*.53,'#dcfff2')
      }
      c.beginPath();c.arc(0,0,.63,0,pi*2);c.strokeStyle=mint;c.lineWidth=.05;c.stroke()
      mark(c,'P',0,.055,.84,'#ebfff9')
    }
    mark(c,b.id,0,Math.sign(-b.z)*(l/2-.26),.32,b.target&&assist?mint:'#ffffffa5')
    c.restore()
  }
  if(layout.exit&&!measure){
    const {x,z,w,l}=layout.target
    c.save();c.translate(x,z)
    box(c,-l/2,-w/2,l,w,'#25edad30')
    c.setLineDash([.28,.13])
    rectangle(c,-l/2,-w/2,l,w,mint,.055)
    mark(c,'驶出',0,.05,.7,'#eafff9')
    for(const q of [-.3,.3])mark(c,'→',q*l,0,.96,mint)
    c.restore()
  }
  // Wall caps and striped guards, directly on the collision outlines.
  paintWallApron(c,layout)
  for(const {x,z,w,l} of layout.walls||[]){
    c.save();c.translate(x,z);c.scale(1,Math.sign(z))
    box(c,-w/2,-l/2,w,l,'#cbd6d5')
    box(c,-w/2+.035,-l/2,w-.07,l,'#73858b')
    for(let i=0;i<5;i++)box(c,-w/2,-l/2+i*.095,w,.095,i%2?'#172429':'#ffc654')
    c.restore()
  }
  for(let s of [-1,1]){
    box(c,-23.2,s*9.1,46.4,s*.2,'#8e9da2')
    box(c,23*s,-9.1,s*.2,18.2,'#8e9da2')
    for(let x=-22;x<23;x+=2)box(c,x,s*9.1,1,s*.2,'#465863')
  }
  for(const p of layout.pillars){
    c.save()
    c.translate(p.x,p.z)
    halo(c,0,.06,p.w*1.6,p.l*1.6,'#081119dc')
    c.beginPath();c.rect(-p.w/2,-p.l/2,p.w,p.l);c.clip()
    box(c,-p.w/2,-p.l/2,p.w,p.l,'#19242e')
    c.rotate(-pi/4)
    for(let x=-.9;x<1;x+=.24)box(c,x,-1,.12,2,'#ffc654')
    c.rotate(pi/4)
    if(!protrudes(layout,p))
      box(c,-p.w/2+.095,-p.l/2+.095,p.w-.19,p.l-.19,'#b9c6c7')
    c.restore()
  }
}

function vehicle(c,pose,car,s){
  const live=!!s
  for(const m of mirrors(pose,car)){
    c.save();c.translate(m.x,m.z);c.rotate(m.yaw)
    box(c,-m.w/2,-m.l/2,m.w,m.l,live?'#80f4ce':'#afc1c8')
    c.restore()
  }
  c.save();c.translate(pose.x,pose.z);c.rotate(pose.yaw)
  if(live){
    halo(c,0,0,car.w*1.16,car.l*.9,'#57fdd866')
    const steer=angles(car,s.wheel)
    for(const side of [-1,1]){
      c.save();c.translate(side*car.track/2,car.l/2-car.rear-car.wb)
      c.rotate(side<0?steer.left:steer.right)
      const tw=tireWidth(car),tr=tireRadius(car)
      box(c,-tw/2,-tr,tw,2*tr,'#081216')
      rectangle(c,-tw/2,-tr,tw,2*tr,mint,.03)
      c.restore()
    }
  }
  // Body artwork is laid out in centimetres on a 1.82 × 4.66 m template.
  c.scale(car.w/182,car.l/466)
  c.save();c.translate(3,9);c.scale(1.09,1.04)
  paint(c,hull,'#0b151f88','#08131b42',12)
  c.restore()
  const paintwork=live?'#ebf8ff':'#'+car.color.toString(16).padStart(6,'0')
  const gloss=wash(c,-91,0,91,0,'#06102388','#f0faff13','#ffffff52','#ffffff15','#14212e12','#101c23a1')
  paint(c,hull,paintwork,live?mint:'#09172088',live?5:2)
  paint(c,hull,gloss)
  paint(c,bonnet,'#f1faff13','#1725333b',1.8)
  paint(c,glass,wash(c,-76,-128,68,132,'#6a8895','#192633','#3b5361','#0b1621','#314753'),'#17212b',3)
  const roof=car.suv?119:76
  for(const side of [-1,1]){
    c.save();c.scale(side,1)
    paint(c,new Path2D('M58 -42 L77 -89 79 -79 80 102 64 78Z'),'#132331','#a4b9c274',2)
    box(c,62,12,17,7,'#0d171f')
    box(c,81,-66,2,135,'#10202c5f')
    for(let z of [-27,76])box(c,84,z,4,17,'#eaf6ff73')
    paint(c,new Path2D('M38 -215 Q72 -220 82 -196 L69 -200 46 -207Z'),'#f4fcff','#365062',2)
    paint(c,new Path2D('M30 219 L69 213 87 192 85 215 70 225 32 226Z'),live&&s.braking?'#ff3b24':'#bd3131','#7f241f',2)
    if(live&&s.gear==='R')box(c,33,218,14,5,'#fffbe9')
    c.restore()
  }
  const panel=new Path2D('M-59 -43 Q0 -64 59 -43 L65 '+roof+' Q0 '+(roof+18)+' -65 '+roof+' Z')
  paint(c,panel,paintwork,'#193041a0',3)
  paint(c,panel,gloss)
  box(c,-49,-28,98,51,wash(c,-49,-28,49,23,'#192733','#4a6272','#1a303a'))
  if(live){
    paint(c,new Path2D('M0 -24 L26 14 0 4 -26 14Z'),mint)
  }
  box(c,-20,220,40,6,'#234d85')
  if(live&&s.damage?.length){
    c.save();c.clip(hull)
    for(const mark of s.damage){
      c.save()
      c.translate(mark.x*182/car.w-mark.nx*8,mark.z*466/car.l-mark.nz*9)
      c.rotate(Math.atan2(mark.nx,-mark.nz))
      const radius=8+16*mark.wear+24*Math.abs(mark.drag)
      for(let i=0;i<5;i++){
        const start=-radius*(.74+.25*Math.sin(i*2.5))
        box(c,start,i*2.4-6,radius-start-3*i,2,i%2?'#c5bdb4':'#493f39')
      }
      c.restore()
    }
    c.restore()
  }
  c.restore()
}

function paths(c,layout,car,s,extra){
  if(!['D','R'].includes(s.gear))return
  const reverse=s.gear==='R',lines=[[],[],[],[]]
  const poses=forecast(s,layout,car)
  const blocked=poses.length<101
  for(const pose of poses)corners({...pose,w:car.w,l:car.l}).forEach((p,j)=>lines[j].push(p))
  c.save()
  c.lineCap='round';c.lineJoin='round'
  if(extra)referenceTracks(poses,car).forEach((pts,i)=>{
    c.beginPath()
    for(const p of pts)c.lineTo(p.x,p.z)
    c.lineWidth=.034;c.strokeStyle=i<4?'#7ccbff':'#ebadff';c.stroke()
  })
  for(const [i,line] of lines.entries()){
    const leading=reverse?i>=2:i<2
    c.beginPath()
    for(const p of line)c.lineTo(p.x,p.z)
    c.setLineDash(leading?[]:[.16,.14])
    c.lineWidth=.102;c.strokeStyle='#11252975';c.stroke()
    c.lineWidth=.056;c.strokeStyle=leading?'#65ffd8':'#ffb248';c.stroke()
    if(leading&&blocked){
      const p=line[line.length-1]
      c.beginPath();c.arc(p.x,p.z,.088,0,pi*2);c.fillStyle='#ff7049';c.fill()
    }
  }
  c.restore()
}

// Reserve space for the front overhang swinging out as the rear turns in.
// An unmoving camera also allows software-only browsers to reuse the asphalt,
// paint, columns and neighbouring cars between frames.
const stages=new WeakMap()
function stage(canvas,layout,car){
  let entry=stages.get(canvas)
  if(entry?.layout===layout&&entry.car===car)return entry
  const points=[...corners(layout.target),...corners({...car,...layout.start})]
  let pose=layout.start
  for(const {wheel,ds} of layout.route){
    for(let i=1;i<=24;i++){
      const p=advance(pose,car,wheel,ds*i/24)
      points.push(...corners({...car,...p}))
    }
    pose=advance(pose,car,wheel,ds)
  }
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
  const x0=Math.min(...xs)-.25,x1=Math.max(...xs)+.25
  const z0=Math.min(...zs)-.25,z1=Math.max(...zs)+.25
  entry={layout,car,x0,x1,z0,z1}
  stages.set(canvas,entry)
  return entry
}

export function plan(canvas,layout,car,s,assist,extra,measure=null,xray=false){
  const w=canvas.clientWidth,h=canvas.clientHeight
  if(!w||!h)return
  const ratio=Math.min(globalThis.devicePixelRatio||1,2)
  const W=Math.round(w*ratio),H=Math.round(h*ratio)
  if(canvas.width!==W)canvas.width=W
  if(canvas.height!==H)canvas.height=H
  const c=canvas.getContext('2d')
  c.setTransform(1,0,0,1,0,0)
  const portrait=w/h<=1.2
  const top=Math.min(h*.21,portrait?100:h<=560?43:69)
  const bottom=Math.min(h*.36,portrait?194:h<=560?97:143)
  // Anchor the composition on the starting manoeuvre. Expand it only when
  // the vehicle leaves those bounds, so backing in does not cause zooming.
  const cache=stage(canvas,layout,car)
  const points=corners({...car,...s.pose})
  const xs=points.map(p=>p.x),zs=points.map(p=>p.z)
  const x0=Math.min(cache.x0,...xs),x1=Math.max(cache.x1,...xs)
  const z0=Math.min(cache.z0,...zs),z1=Math.max(cache.z1,...zs)
  const scale=measure?h/measure.distance:Math.min(w/Math.max(10.4,x1-x0+1.25),(h-top-bottom)/Math.max(8,z1-z0+1.12))
  const centerX=measure?.center.x??(x0+x1)/2,centerZ=measure?.center.z??(z0+z1)/2
  const transform=[ratio*scale,0,0,ratio*scale,ratio*(w/2-scale*centerX),ratio*((measure?h/2:(h+top-bottom)/2)-scale*centerZ)]
  function background(layer){
    layer.setTransform(1,0,0,1,0,0)
    box(layer,0,0,W,H,'#172128')
    layer.setTransform(...transform)
    lot(layer,layout,assist,measure)
    for(const a of layout.parked){
      if(Math.abs(a.x-centerX)<w/(2*scale)+3)vehicle(layer,a,a)
    }
  }
  if(typeof OffscreenCanvas!=='undefined'&&W*H<=8000000){
    const key=[W,H,!!assist,!!measure,...transform].join(',')
    if(key!==cache.key){
      if(cache.layer?.width!==W||cache.layer?.height!==H)cache.layer=new OffscreenCanvas(W,H)
      background(cache.layer.getContext('2d'))
      cache.key=key
    }
    c.drawImage(cache.layer,0,0)
  }else{
    background(c)
  }
  c.setTransform(...transform)
  if(xray&&!measure)xray2d(c,car,s)
  if(assist)paths(c,layout,car,s,extra)
  if(s.prop){
    const p=s.prop
    c.save();c.translate(p.x,p.z);c.rotate(p.yaw)
    box(c,-p.w/2,-p.l/2,p.w,p.l,'#ec6529')
    rectangle(c,-p.w/2,-p.l/2,p.w,p.l,'#251619',.025)
    c.beginPath();c.arc(0,0,p.w*.308,0,2*pi)
    c.lineWidth=.058;c.strokeStyle='#fff9ea';c.stroke();c.restore()
  }
  vehicle(c,s.pose,car,s)
}
