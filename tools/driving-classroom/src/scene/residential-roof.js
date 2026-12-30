import {random,tint} from './outdoor-mesh.js'

// The road geometry and its random sequence must be independent of how
// much of the adjoining estate appears in the wide overhead shot.
const concrete=[.343,.347,.656,.655],fan=[.675,.678,.992,.988]
const pavers=[.509,.511,.991,.992]
const grating=[.341,.675,.654,.993]

export function estateMaterials(g){
  g.material('plant','MAP CURB ESTATE','metal')
  g.material('terrace','TERRACE ESTATE','resin')
  g.material('coping','BASIC ESTATE')
  g.material('conduit','RAIL ESTATE')
  g.material('curbstone','MAP CURB ESTATE','paving')
  g.material('garden','MAP ESTATE','bed')
  g.material('orchard','MAP LEAF ESTATE','spray')
}

function foliage(g,r,pt,d,u,y,radius,tone){
  const [x,,z]=pt(d,0,u)
  const a=r()*Math.PI*2
  for(let k=0;k<6;k++){
    const b=a+k*2.39996,dx=Math.cos(b),dz=Math.sin(b),s=radius*(.43+.232*r())
    const v=k%2*.5,h=y+radius*(.46-k*.096)
    const node=(i,j)=>[x+s*(dx*(i+.73)-dz*j),h+radius*(.14*j-.088*i),z+s*(dz*(i+.73)+dx*j)]
    g.quad('orchard',node(-1,-1),node(1,-1),node(1,1),node(-1,1),
      tint(tone,1.02-.057*k),[v+.009,.509,v+.49,.99])
  }
}

// A parapet, stair head and the service penetrations occupy actual space
// above the slab. Roof levels stay below the 22 m overhead camera.
export function terrace(g,side,start,length,b,h){
  const {box,pt,floor}=side
  const r=random(Math.floor((b+11)*4379+start*387))
  const x=b+4.07,z=start+length/2
  floor('terrace',x,z,8.04,length-.037,h+.01,tint(0x898581,.837+.215*r()))
  const rim=tint(0xbebbb1,.866+.21*r())
  for(const s of [-1,1]){
    const u=z+s*(length/2-.096)
    box('coping',x,h+.28,u,8.058,.56,.157,rim)
    box('coping',x,h+.575,u,8.08,.036,.187,0xada89d)
    const v=x+s*3.904
    box('coping',v,h+.286,z,.173,.573,length-.31,rim)
    box('coping',v,h+.59,z,.202,.039,length-.348,0xbab6ad)
    floor('plant',x+s*3.571,z+length/2-.479,.284,.3,h+.021,0x938e84,grating)
  }
  const sign=r()<.5?-1:1,stair=x+.69+r()*1.041,landing=z+sign*(length*.26-.33)
  const roof=h+2.29
  box('plant',stair,h+1.116,landing,2.86,2.232,3.341,0xc0c1ba,concrete)
  box('coping',stair,h+2.231,landing,3.074,.118,3.566,0x979388)
  floor('terrace',stair,landing,3.05,3.549,roof+.008,0x95938c)
  for(const dir of [-1,1]){
    box('coping',stair+dir*1.49,roof+.062,landing,.096,.124,3.55,0xbab3a8)
    box('coping',stair,roof+.062,landing+dir*1.713,2.904,.124,.098,0xbab3a8)
  }
  // Condenser units, pipe bends and short blocks supporting the lines.
  const pipe=x-2.425
  for(let j=0;j<7;j++)box('coping',pipe,h+.084,z+(j-3)*1.903,.525,.125,.147,0x777669)
  for(const s of [-1,1]){
    const d=pipe+s*.109
    g.rod(pt(d,h+.222,z-5.796),pt(d,h+.222,z+5.796),.071,.071,s<0?0x918d82:0xb0b1a9,6,'conduit')
  }
  const count=1+Math.floor(r()*3)
  for(let j=0;j<count;j++){
    const v=z-sign*(j*1.233+1.519),d=pipe+1.19
    box('coping',d,h+.093,v,1.181,.146,1.112,0x626163)
    box('conduit',d,h+.522,v,1.015,.722,.963,0xaeb2b2)
    floor('plant',d,v,1.016,.966,h+.887,0xd2d7d9,fan)
    box('conduit',pipe+.428,h+.275,v,.728,.071,.122,0x8d9094)
  }
  const many=r()<.5?4:1
  for(let j=0;j<many;j++){
    const d=x+2.62-(j%2)*1.595,v=z-sign*(length*.304-2.486*Math.floor(j/2))
    box('plant',d,h+.178,v,1.179,.335,2.057,0xb3a696,concrete)
    floor('garden',d,v,1.00,1.897,h+.355,0x887d61,[0,0,.737,.862])
    for(let k=-1;k<=1;k++)if(r()>.18)
      foliage(g,r,pt,d+.106*r(),v+.6*k,h+.613,.311+.241*r(),r()<.5?0xb5b875:0x93ab7e)
  }
  if(r()<.6){
    const v=landing-sign*.51
    box('conduit',stair-.279,roof+.101,v,.917,.18,1.143,0x5c5d5c)
    floor('plant',stair-.279,v,.868,1.075,roof+.196,0xb5aea2,grating)
  }
}

export function courtyard(g,side,dir){
  const {box,floor,pt}=side
  const r=random(dir>0?6142:37791)
  // Brick walks and mixed beds behind each row of flats, set back
  // from the fences. Buildings sit on the same continuous ground.
  floor('garden',21.82,0,37.72,106,-.043,0x8f986a,[0,0,12,33])
  floor('terrace',14.94,0,2.834,87,.013,0x917a6f)
  floor('terrace',24.04,0,3.73,89,.011,0x807f7b)
  for(let i=-3;i<=3;i++){
    const z=13.87*i+dir*2.73
    floor('terrace',21.83,z,20.37,1.765,.018,0x948775)
    for(const edge of [16.613,21.825,26.177]){
      const u=z+6.935
      box('curbstone',edge,.085,u,.189,.166,11.878,0xc4bbab,pavers)
      for(const s of [-1,1])
        box('curbstone',edge+.61,.087,u+s*5.89,1.392,.164,.114,0x989283,pavers)
    }
    for(let j=0;j<9;j++){
      const d=17.02+(j%3)*4.921+2.194*r()
      const v=z+2.07+Math.floor(j/3)*3.84+1.581*r()
      const radius=1.72+r()*1.697
      foliage(g,r,pt,d,v,3.83+1.392*r(),radius,r()<.4?0xa1b976:0x93b08a)
    }
  }
}
