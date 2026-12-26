import {offset,cell,rand} from '../city/geom.js'
import {photoUV} from './blocks-materials.js'
import {contact} from './pavement.js'

// Infill between the loading sheds. The enclosure begins behind the
// continuous public footway. Nothing on the apron extends into the road.
export function cargoYard(b,p,side,i){
  const pt=(x,y,d)=>offset(p,side*x,y,side*d)
  const pose=(x,h,d)=>{
    const [X,y,z]=pt(x,h,d)
    return {x:X,y,z,yaw:p.yaw}
  }
  const box=(x,y,d,w,h,l,c,m='metal')=>b.cuboid(pose(x,y,d),w,h,l,c,m)
  const panel=(x,y,d,h,l,tex,c,uv)=>b.quad('blockPhoto',pt(x,y,d+l/2),pt(x,y,d-l/2),
    pt(x,y+h,d-l/2),pt(x,y+h,d+l/2),c,photoUV(tex,uv))
  const lot=i+(side>0?0:2)
  const trim=[0x42636c,0x765947,0x496056,0x896055][lot]
  const tile=(x,y,d,w,h,l,c)=>box(x,y,d,w,h,l,c,'stone')
  tile(29,.012,0,41,.20,23.92,0x918f86)
  // The dispatch office has a recessed window, a metal canopy, a door
  // with a glazed upper panel, external cooling unit and a curb step.
  const office=lot%2?7.5:-7.5
  tile(13,1.79,office,5.3,3.43,6.65,0xcec9ba)
  panel(10.32,.16,office,3.26,6.58,'plaster',0xc7c2ac)
  tile(10.22,.25,office,.8,.31,6.8,0x85897e)
  box(12.73,3.64,office,6.96,.32,7.3,trim)
  box(9.26,3.6,office,.12,.12,7.35,0xdad4b6)
  for(const d of [-1.7,0]){
    const z=office+d
    box(10.24,1.96,z,.22,1.77,1.59,0x2f4243)
    panel(10.12,1.19,z,1.52,1.41,'towers',0x82a09e,cell(0,2))
    box(10.06,1.08,z,.53,.12,1.74,0xccccbd)
    box(10.08,1.9,z,.079,1.53,.071,0x7f8481)
  }
  box(10.24,1.56,office+1.92,.25,2.42,1.18,0x3c5152)
  panel(10.1,1.51,office+1.92,1.14,.92,'shop',0x929c96,cell(3,4))
  panel(10.05,.54,office-2.23,.59,.86,'notice',0xe2ded8)
  box(9.95,2.96,office-1.98,.55,.56,.96,0xc7c8be)
  panel(9.64,2.73,office-1.98,.45,.86,'kit',0xbabeb7,cell(0,4))
  contact(b,pose(10,0,office),2.3,4.4,.145,.85)

  // Sliding steel gate with twin guide rails, bollards and an inset
  // pedestrian wicket. Each yard has its own remaining opening.
  const span=10.5+lot*1.25,mid=office>0?-3.8:-2.4
  for(const d of [-11.7,-6.1,4.42,11.73]){
    tile(9.07,1.18,d,.54,2.25,.54,0x858982)
    tile(9.07,2.39,d,.65,.16,.65,0xb4b4a9)
  }
  for(const h of [.37,.99,1.83,2.03])box(9.2,h,mid,.091,.086,span,0x545e5d)
  for(let j=0;j<=span;j+=.34)box(9.18,1.144,mid-span*.5+j,.049,1.73,.07,trim)
  panel(9.11,.73,mid,1.08,2.06,'notice',0xffebce)
  for(const d of [-9.98,-5.5,3.78])for(let j=0;j<5;j++)box(8.78,.22+j*.18,d,.19,.18,.19,j%2?0x413b34:0xe8af34,'enamel')
  // Stacked ISO containers with ribbing, corner castings and depot codes.
  const palette=[0x31596a,0x92503b,0x5b756c,0xb19b76,0x685048]
  for(let j=0;j<3;j++){
    const d=-6.34+j*6.39
    for(let q=0;q<(j===lot%3?1:2);q++){
      const y=.13+q*2.63
      const c=palette[(j+lot+q)%palette.length]
      box(19,y+1.3,d,2.44,2.59,6.07,c)
      for(let t=-2.86;t<=2.9;t+=.267)box(17.74,y+1.31,d+t,.095,2.38,.11,c)
      for(const h of [.086,2.51])box(17.76,y+h,d,.19,.159,6.12,0x373f42)
      for(const u of [-2.97,2.97])box(17.76,y+1.3,d+u,.2,2.59,.13,c)
      panel(17.64,y+1.86,d+2,.49,1.13,'notice',0xbebbb4)
      panel(17.63,y+.12,d,.24,5.86,'brick',0x885f44)
    }
  }
  // A taller rear row closes the sight line past the canopy at a bend.
  const top=14+rand(i,side)*6
  tile(55,top/2,0,15,top,54,0x878e91)
  for(let j=-2;j<=2;j++)panel(47.4,.09,j*10.77,top-.13,10.72,'blocks',0xb0c2c5,cell((lot+j+4)%4,2))
  box(55,top+.25,0,15.6,.5,54.53,trim)
  for(let j=0;j<3;j++)box(54,top+1.05,j*12-14,6,1.83,5.21,0xa4a8a1)
  for(let j=0;j<3;j++){
    const u=-4.4+j*2.32
    const x=12.8+rand(j,lot)
    for(let h=0;h<4+j;h++)box(x,.19+h*.14,u,1.35,.084,1.04,0x867156,'teak')
    contact(b,pose(x,0,u),1.6,1.5,.136,.76)
  }
}
