import {shade} from './ground-shade.js'
import {cell,offset,rand} from './geom.js'
import {pose,center,median} from './route.js'

const {sin,cos,PI}=Math
const leaves=Array.from({length:16},(_,i)=>cell(i,4,4,.002))
const tops=leaves.map(([l,v,r,,,t])=>[l,v+.052,r,v+.052,r,t,l,t])
const droop=leaves[15].slice(4).concat(leaves[15].slice(0,4))
const foliageTones=[0xe9f1d8,0xf8f1df,0xe3f4ef,0xfdeac2]

// All crowns are fixed in world space. Slanting the sprays adds volume in
// both the overhead view and reflections without a new material or draw.
function spray(b,p,width,height,kind,turn,ink,lean=0,uv=leaves[kind]){
 const u=width/2,v=height/2
 b.quad('leaf',offset(p,-u,-v,-lean,turn),offset(p,u,-v,-lean,turn),
   offset(p,u,v,lean,turn),offset(p,-u,v,lean,turn),ink,uv)
}
export function foliage(b,s,x,h,size,kind,rot,rgb){
 foliageAt(b,pose(s,x,h+size*.5),size,kind,rot,rgb)
}
export function foliageAt(b,p,size,kind,rot,rgb){
 const k=[1.12,.624,1.03,.905,1.13,.94,1.14,1.08][kind%8]
 for(const a of [rot,rot+PI*.5])spray(b,p,size*k,size,kind,a,rgb)
}

// Solid tapered limbs prevent a pair of photographic tree trunks from
// separating as the car drives past or turns to look out the side.
function limb(b,p,a,z,r,t,ink,count=6,material='bark'){
 const ring=(v,rad,i)=>{
   const grain=rand(i%count,p.x),k=rad*(.93+.17*grain)
   return offset(p,v[0]+cos(i*PI*2/count)*k,v[1]+(v[3]||0)*(grain-.5),v[2]+sin(i*PI*2/count)*k)
 }
 const shift=(p.x*.38+p.z*.117)%1
 const a1=a[1]*.26+shift,a2=z[1]*.26+shift
 let lo=ring(a,r,0),hi=ring(z,t,0)
 for(let j=1;j<=count;j++){
   const l=ring(a,r,j),u=ring(z,t,j)
   b.quad(material,lo,l,u,hi,ink,[a1,(j-1)/count,a1,j/count,a2,j/count,a2,(j-1)/count])
   // Soil and splash progressively dull the lower edge of whitewash.
   if(material==='slab'){
     const {c}=b.parts.get(material)
     for(let i=c.length-12;i<c.length-6;i++)c[i]*=.428
   }
   lo=l;hi=u
 }
}
function treePit(b,s,x,y){
 b.box(s,x,y+.012,1.16,.046,1.48,0xb9b7aa,'slab')
 // The grating lies flush with the sandstone. Only its top is exposed.
 const p=pose(s,x,y)
 const pit=(u,v)=>offset(p,u,.009,v)
 shade(b,pit(-1.07,-1.47),pit(1.07,-1.47),pit(1.07,1.47),pit(-1.07,1.47),.47)
 const root=(u,v)=>offset(p,u,.053,v)
 shade(b,root(-.59,-.71),root(.59,-.71),root(.59,.71),root(-.59,.71),.83)
 const plate=(u,v,w,l,h,id,c)=>b.quad(id,offset(p,u-w,h,v-l),offset(p,u+w,h,v-l),
   offset(p,u+w,h,v+l),offset(p,u-w,h,v+l),c)
 plate(0,0,.50,.655,.04,'grass',0x574938)
 for(const d of [-1,1]){
   plate(0,d*.574,.495,.064,.045,'solid',0x414944)
   for(let i=-2;i<=2;i++)plate(d*.355,i*.196,.145,.047,.048,'solid',0x46504d)
 }
}

// Sidewalk, bridge approach and side-street trees share one architecture.
// Keep low branches near the stem and spread the crown above bus height.
export function tree(b,s,x,y,height,pit=true,pruned=false){
 if(pit)treePit(b,s,x,y)
 const p=pose(s,x,y),seed=s+x*.863
 const angle=rand(seed)*PI*2
 const tint=foliageTones[Math.floor(rand(seed,1)*4)]
 const fork=[.202*cos(angle),height*(.267+.046*rand(seed,9)),.248*sin(angle)]
 // Both meshes share the same irregular ring. Leave the lowest
 // branches above the sidewalk after varying the trunk flare.
 const base=[0,-.038,0],collar=[.054*cos(angle),.837+.273*rand(seed,10),.066*sin(angle),.114]
 const r=height*(.015+.0039*rand(seed,11))
 limb(b,p,base,collar,r*1.29,r,pit?0xfbf7ea:0xa38b72,8,pit?'slab':'bark')
 limb(b,p,collar,fork,r,r*.716,0xbba188,8)
 // Prune the road-facing side of the crown on approaches to overhead
 // signs. Keep the planted row continuous and the through lanes visible.
 const lean=pruned?.68:0,lift=pruned?.062:0
 limb(b,p,fork,[.058+lean,height*.67,.15],r*.76,r*.17,0xa7917d,5)
 const kind=rand(seed,2)<.54?0:2
 const top=pose(s,x+lean,y+height*(.71+lift*.5))
 const radius=height*(.337+.065*rand(seed,3))*(pruned?.693:1)
 for(const a of [angle,angle+PI*.5])
   spray(b,top,radius*2.05,height*(.614-lift),kind,a,tint,.09,tops[kind])
 spray(b,pose(s,x+lean,y+height*.803),radius*1.72,height*.134,4,angle,tint,radius*.699)
 for(let j=0;j<4;j++){
   const a=angle+j*2.3999,d=radius*(.43+.24*rand(seed,j+4))
   const u=cos(a)*d+lean,v=sin(a)*d,h=height*(.507+.054*j+lift)
   limb(b,p,fork,[u,h,v],r*.526,r*.143,0xb0957a,4)
   const [px,py,pz]=offset(p,u,h+height*.085,v)
   spray(b,{x:px,y:py,z:pz,yaw:p.yaw},radius*1.04,height*.27,j%2?12:4,a+1.41,tint,d*.32)
 }
}

// Low, irregular curtains of leaves are reserved for the waterside. Keep
// this species away from the pavement, signs and bridge clearance.
export function willow(b,s,x,height){
 const p=pose(s,x,-.21),seed=s*.29+x
 const tint=rand(seed,3)>.51?0xe0ecbf:0xe7f1e1
 const fork=[-.28,height*.315,.31]
 limb(b,p,[0,-.05,0],fork,.247,.158,0x9f907b,8)
 for(let i=0;i<6;i++){
   const a=rand(seed)*PI+i*2.4,d=height*(.182+rand(seed,i)*.15)
   const tip=[d*cos(a),height*(.681+.155*rand(seed,10+i)),sin(a)*d]
   const mid=[-.31+.398*tip[0],height*.567,tip[2]*.47]
   limb(b,p,fork,mid,.086,.061,0x9b7e5e,4)
   limb(b,p,mid,tip,.061,.021,0x886e55,4)
   const [u,v,w]=tip
   const branch=(x,y,z)=>{const [px,py,pz]=offset(p,x,y,z);return {x:px,y:py,z:pz,yaw:p.yaw}}
   spray(b,branch(u*.69,v,w*.69),height*.42,height*.35,4,a+.17,tint,.73)
   for(let k=-1;k<=1;k++){
     const h=height*(.34+.226*rand(seed+i,k))
     const end=branch(u+k*.67*sin(a),v-h*.355,w-k*.67*cos(a))
     spray(b,end,height*.164,h,15,a+1.48+k*.56,tint,.39,droop)
   }
 }
}

// Broadleaf privet, bronze new growth and lower ground cover. The small
// variations follow the planted row, not the streaming tile boundaries.
export function hedge(b,s){
 const t=s+.5,x=center(t)-median(t)*.5
 const scale=.94+.12*sin(t*.245)+rand(s)*.09
 const bronze=sin(s*.38)>-.13
 const tone=foliageTones[Math.floor(rand(s,2)*4)]
 const p=pose(t,x,.255+.337*scale)
 for(const side of [-1,1]){
   spray(b,p,1.64,.89*scale,bronze?10:6,PI*.5+side*.394,tone,.071*side)
 }
 const a=rand(s,4)
 spray(b,pose(t+.14,x+.234,.469),1.35,.512,6,PI*.5+a*.22,0xdaebc3,.085)
 spray(b,pose(t-.09,x,.865*scale),1.32,.34,bronze?14:4,PI*.5,.75<a?0xffdda7:tone,.367)
 spray(b,pose(t+.14,x,.72*scale),.91,.68*scale,bronze?14:6,a*.29,tone,.151)
}

// Keep the avenue's side hedges below handlebar height. In the driver's
// sight triangle the planting drops away to a flush pedestrian refuge.
export function verge(b,s,x,side,width,scale){
 const seed=s+side*31,tone=foliageTones[Math.floor(rand(seed,8)*4)]
 const high=.38*scale,leaf=sin(seed*.144)>.36?10:6
 const trim=rand(seed,12)
 const top=pose(s,x,.166+high)
 for(const d of [-1,1]){
   const p=pose(s,x+d*width*.29,.113+high*.52)
   spray(b,p,1.47,high*1.55,leaf,PI*.5+d*.18,tone,d*.09)
 }
 spray(b,top,1.38+.47*trim,.265,leaf===6?4:14,PI*.5+.41*(trim-.5),tone,width*.33)
 if(trim>.32)spray(b,pose(s-.11,x,.107+high*.52),width*.87,high*1.53,leaf,.41,tone,.117)
 if(Math.floor(seed)%5===0)foliage(b,s,x,.121,high*1.78,leaf===6?4:10,.6,tone)
}
