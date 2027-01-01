import * as T from 'three'
import {group,mesh} from './primitives.js'
import {rounded} from './interior-materials.js'
import {weld} from './airframe-geometry.js'
import {mat,surface,label,line} from './deck-parts.js'
import {wiperIndex,wiperMarks} from '../sim/wipers.js'

// Clockwise from 12 o'clock, in radians. Visual fits, not rigging angles.
// The A380's legacy INT command lies between OFF and SLOW until moved.
const angle=(model,index)=>model==='a380'?index*1.02:1.13*(index/1.5-1)
export function setWiperShaft(shaft,model,mode){
  shaft.rotation.z=-angle(model,wiperIndex(model,mode))
  for(const grip of shaft.children)grip.visible=grip.userData.profile===model
}

// The grip and its inlaid index rotate together. The fixed retaining nut
// and the insulating washer stay on the plate.
export function wiperShaft(parent,x,y,r,side){
  const base=group(parent,x,y,0)
  base.userData.knob=r
  const shaft=group(base)
  shaft.name='Wiper selector '+side
  const ivory=mat(0xe2ceab,.46,.035),ink=mat(0x241b16,.72,.02)
  const metal=mat(0x938976,.39,.58)
  function turn(node,finish,profile,n=32){
    const curve=profile.map(([x,y])=>new T.Vector2(r*x,r*y))
    const part=mesh(node,new T.LatheGeometry(curve,n),finish,0,0,0)
    part.rotation.x=Math.PI/2
  }
  turn(base,ink,[[1.18,0],[1.18,.06],[1.13,.1],[.7,.1]])
  turn(base,metal,[[1.08,.08],[1.07,.15],[1,.2],[.72,.2]],12)
  for(const model of ['b748','a380']){
    const grip=group(shaft)
    grip.userData.profile=model
    const key=(material,x,y,z,w,h,d,bevel)=>{
      mesh(grip,rounded(w*r,h*r,d*r,bevel*r),material,x*r,y*r,z*r)
    }
    if(model==='a380'){
      turn(grip,ivory,[[.95,.16],[.95,.25],[.89,.33],[.85,.36],[0,.36]])
      // Flat paddle with a raised heel opposite the index.
      key(ivory,0,-.05,.58,.64,1.98,.72,.165)
      key(ivory,0,-.76,.6,.78,.52,.69,.13)
      key(ink,0,.51,.956,.163,.81,.043,.018)
    }else{
      turn(grip,ivory,[[.95,.16],[.96,.27],[.82,.68],[.76,.76],[.69,.79],[0,.79]])
      for(let i=0;i<12;i++){
        const a=i*Math.PI/6
        key(ivory,.88*Math.sin(a),.88*Math.cos(a),.415,.205,.18,.4,.063)
        grip.children.at(-1).rotation.z=-a
      }
      key(ivory,0,.083,.8,.456,1.62,.26,.105)
      key(ink,0,.437,.946,.18,.86,.041,.019)
    }
    weld(grip)
  }
  return shaft
}

// The compact captain camera keeps the original left control reachable.
// In the two-seat shell there is only one selector per side, mounted on
// the lower overhead rail and also visible from the side close-ups.
export function wiperScale(c,model,x,y,r,w,h,compact=false){
  const airbus=model==='a380',marks=wiperMarks(model)
  const font=compact?Math.min(w*.1,h*.091):11.3
  const ink='#f9edd7'
  if(!compact){
    c.save()
    c.translate(14,h/2)
    c.rotate(-Math.PI/2)
    label(c,'WIPER',0,0,12.4,ink)
    c.restore()
    line(c,24,9,24,h-9,ink,1.05)
    c.beginPath()
    c.arc(x,y,r*1.34,angle(model,0)-Math.PI/2,angle(model,marks.length-1)-Math.PI/2)
    c.lineWidth=1.25
    c.strokeStyle=ink
    c.stroke()
  }
  for(const [i,mark] of marks.entries()){
    const a=angle(model,i),dx=Math.sin(a),dy=-Math.cos(a)
    line(c,x+dx*r*1.14,y+dy*r*1.14,x+dx*r*1.54,y+dy*r*1.54,ink,compact?1:2)
    const ex=compact?w*(airbus?.39:.406):(airbus?48:40)
    const ey=compact?h*.39:35
    label(c,mark,x+dx*ex,y+dy*ey,font,ink)
  }
  if(compact)label(c,'WIPER',x,h*.9,Math.min(w*.131,h*.132))
}
export function wiperPanel(parent,bind,side){
  const w=148,h=78,r=15.6
  parent.name='Overhead windshield control '+side
  const draw=surface(parent,w,h,3,-6,7)
  const shaft=wiperShaft(parent,0,-6,r,side)
  const key='wiper'+side
  bind(parent,0,-3,11,w-5,h-7,'rot:'+key,(side==='L'?'机长':'副驾驶')+'风挡雨刷')
  return (a,light)=>{
    setWiperShaft(shaft,a.model,a.system.instruments[key])
    draw(a.model,c=>wiperScale(c,a.model,w/2,h/2+6,r,w,h),light*a.system.instruments.overhead)
  }
}
