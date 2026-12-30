import {outdoorsKit,tint,random} from './outdoor-mesh.js'
import {strip} from './residential.js'
import {greenery} from './street.js'

const slab=[.51,.512,.992,.99],stone=[.011,.511,.481,.982],drain=[.338,.674,.658,.987]
const vent=[.014,.018,.309,.318],plaster=[.338,.342,.656,.66]

function offices(g,s,r,dir){
  const {box,wall,pt}=s
  // Recessed shopfronts face the pedestrian arcade beneath each tower.
  // Separate mullions, service doors, overhangs and side returns create
  // parallax along the full approach in the rear-view mirrors.
  for(let i=-6;i<=6;i++){
    const z=i*17.2+dir*4.36,b=5.94+.77*r()
    const tiers=i%3?2:1,h=tiers*12.5+3.7
    const metal=tint(0x859097,.81+.14*r()),frame=tint(0xbdb9b1,.84+.28*r())
    box('roof',b+5.381,h/2,z,10.32,h,16.76,0x9a958e)
    for(const side of [-1,1]){
      const at=z+8.32*side
      box('wall',b+.765,h*.47,at,1.897,.94*h,.68,frame,plaster)
      g.quad('office',pt(b,3.77,at),pt(b+9.2,3.77,at),pt(b+9.2,h,at),pt(b,h,at),0x94a4ab,[.014,0,.483,tiers*.636])
    }
    const u=Math.floor(r()*2)*.5,v=Math.floor(r()*2)*.5
    for(let k=0;k<tiers;k++)
      wall('office',b,z-8.197,z+8.197,3.7+k*12.5,3.7+(k+1)*12.5,0xcad1d7,[u+.006,v+.007,u+.492,v+.493])
    for(let k=0;k<=tiers*4;k++)box('ironwork',b-.027,3.74+k*3.118,z,.254,.174,16.57,metal)
    for(let k=-4;k<=4;k++)box('ironwork',b-.087,(h+3.7)/2,z+k*2.02,.312,h-3.7,.093,frame)
    for(let j=-1;j<=1;j++){
      const q=z+j*5.233,a=Math.floor(r()*2)*.5,c=Math.floor(r()*4)*.25
      if(i%3===1&&j===1){
        wall('wall',b+.076,q-2.634,q+2.636,.17,3.226,0xd1d2ce,plaster)
        wall('wall',b+.022,q-.981,q+.981,.18,2.556,0xc6cabb,vent)
      }else wall('shop',b+.079,q-2.618,q+2.618,.17,3.226,0xa2a8ad,[a+.012,c+.004,a+.49,c+.244])
      box('basic',b-.524,1.663,q-2.61,.462,3.05,.377,frame)
      for(const sign of [-1,1])box('ironwork',b-.071,1.708,q+.849*sign,.172,3.076,.048,metal)
    }
    box('ironwork',b-.24,.275,z,.618,.179,16.16,metal)
    box('basic',b-.704,3.394,z,2.189,.527,16.761,frame)
    box('ironwork',b-1.806,3.244,z,.136,.109,16.765,0x535857)
  }
}

const poles=[]
for(const dir of [-1,1]){
  for(let n=-9;n<=9;n++)poles.push({dir,z:10.399*n+dir*2.712+.851*Math.sin(n*1.265+dir)})
}
export function vergeSolids(w){
  return poles.map(({dir,z})=>({x:dir*(w+1.63),z,h:5.6,w:.69,l:.786}))
    .concat([-1,1].map(sign=>({x:sign*(w+5.1),z:0,w:.55,l:224,h:26})))
}
function avenueLights(g,p,z,dir){
  const {pt}=p,a=2.617
  const stalk=(from,to,r1,r2)=>g.rod(from,to,r1,r2,0x818588,10,'ironwork')
  stalk(pt(a,.12,z),pt(a,1.081,z),.167,.138)
  stalk(pt(a,.965,z),pt(a,7.81,z),.098,.067)
  stalk(pt(a,7.743,z),pt(-.855,8.308,z),.075,.042)
  stalk(pt(a,6.798,z),pt(.552,8.038,z),.043,.039)
  p.box('basic',-.913,8.276,z,.977,.112,.379,0x454950)
  p.box('basic',-1.021,8.213,z,.695,.02,.283,0xc5c7c3)
}
export const boulevard=(edge,width)=>args=>{
  const r=random(613),g=outdoorsKit(args)
  g.material('office','MAP FACADE OFFICES','glass')
  g.material('wall','MAP','metal')
  g.material('grate','MAP IRON','metal')
  // Ground under the office blocks and the courtyards beyond the roofs
  // is visible from the higher two-car review camera.
  g.floor('bed',0,0,190,276,-.172,0x879079,[0,0,26,36])
  for(const side of [-1,1])for(let j=-6;j<=6;j++){
    const street=edge+20.73,back=side*(street+6.29+.73*Math.sin(j))
    g.floor('paving',side*(street-3.7),j*17.2,7.47,17.2,.018,0x96928c,[0,0,2.5,5.73])
    g.box('roof',back,2.1,j*17.2,10.42,4.2,15.28,0x99958b)
    for(let m=0;m<3;m++)g.box('wall',back+1.74,4.53,j*17.2+3.2*m-5,1.9,.66,2.36,0x9e9f9e,vent)
  }
  g.floor('asphalt',0,0,edge*2+.43,274,0,0xa4a3a1)
  for(let n=-18;n<=18;n++)g.floor('paint',0,n*6.17,.144,2.41,.0029,0xf8f9f3)
  for(const dir of [-1,1]){
    const s=strip(g,0,dir*edge,dir),{box,wall,floor,pt}=s
    for(let i=-37;i<=37;i++){
      const z=i*3.18
      floor('paint',-.568,z,.125,3.178,.0031,0xe5e7e3)
      floor('paving',3.682,z,7.08,3.17,.14,tint(0xc8c8c4,.888+.119*r()),slab)
      floor('bed',1.597,z,1.438,3.189,.172,0xabb489,[0,0,1,1.77])
      for(const d of [.841,2.337])box('paving',d,.177,z,.089,.109,3.17,0xb3b0a9,stone)
      for(let j=-1;j<=1;j++){
        const center=z+j*1.06
        box('paving',.087,.0765,center,.174,.153,1.052,tint(0xc6c6bd,.928+.121*r()),stone)
        box('basic',.006,.032,center,.021,.064,1.058,0x656669)
      }
      if(i%4===0)floor('grate',-.237,z,.314,.673,.0041,0xb2b1ad,drain)
      for(let k=0;k<3;k++){
        const t=z+(k-1)*1.06,h=.534+.305*r(),q=1.22+.63*r()
        const tex=[.504,.506,.992,.992]
        wall('hedge',q,t-.876,t+.876,.133,h,tint(0xb8c593,.62+.275*r()),tex)
        g.quad('hedge',pt(q-.46,.13,t),pt(q+.54,.13,t+.37),pt(q+.54,h,t+.37),pt(q-.46,h,t),0x89a06a,tex)
      }
    }
    for(const v of poles)if(v.dir===dir)greenery(g,r,dir*(edge+1.637),v.z,.912+.233*r())
    for(let i=-3;i<=3;i++)avenueLights(g,s,i*31.197+dir*7.93,dir)
    offices(g,s,r,dir)
    for(let j=-3;j<=3;j++){
      const h=12+13*r(),z=(122+3*r())*dir,x=j*17.4-8.7
      g.quad('apt',[x,0,z],[x+17.4,0,z],[x+17.4,h,z],[x,h,z],0xb6b9b7)
    }
  }
  for(const [x,z] of [[2.92,39.299],[-.49,12.63],[-2.87,-19.87],[.437,-44.182]])
    g.floor('cover',x,z,.72,.72,.004,0x959592,[.003,.009,.493,.49])
  return g.finish()
}
