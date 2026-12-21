import {avenue,edge,far} from './route.js'
import {offset} from './geom.js'
import {part,base,rod,panel} from './roadside.js'
import {foliage} from './greenery.js'

// The two local lanes and the opposite three run into covered cuts.
// Give each portal depth, side returns, a service roof and a planted
// taper. Only the two express lanes pass on the surface.
export function portal(b,side){
 const east=side>0,dir=east?0:Math.PI,s=east?avenue.out:avenue.west
 const split=east?5.4:-10.21,width=east?7.2:10.8
 const middle=split+side*width*.5,local=base(s,middle,0,dir)
 const edgeX=width*.5,depth=avenue.covered
 const walls=[0x838b90,0x586475,0x374453,0x253242,0x1f2938,0x192230,0x141c28,0x0d1420]
 const road=[0x343a42,0x282f39,0x232a33,0x1b222e,0x161e29,0x121a26,0x0b121b]
 const axis=z=>base(s+side*z,middle,0,dir)
 const box=(x,y,z,w,h,l,color,mat='trim')=>{
   const p=axis(z),[u,v,t]=offset(p,x,y)
   b.cuboid({x:u,y:v,z:t,yaw:p.yaw},w,h,l,color,mat)
 }
 // The entrance follows the grade. Continue the ceiling strips and
 // running lights into shadow so the cover has depth at driver height.
 for(let z=0;z<depth;z+=4){
   const i=z/4,v=z+2
   box(0,4.97,v,width+.73,.75,4.09,0x788288,'slab')
   box(0,5.5,v,width+.98,.353,4.11,0x465965)
   box(0,4.58,v,width-.23,.12,4.05,road[i],'glow')
   box(0,5.71,v,width-.25,.145,4.1,0x6c7953,'grass')
   for(const x of [-edgeX,edgeX])box(x,5.79,v,.362,.41,4.08,0xa6abaa,'slab')
   box(0,.021,v,width-.31,.036,4.04,road[i],'glow')
   for(const k of [-1,1]){
     const x=k*edgeX
     box(x,2.33,v,.44,4.82,4.12,0x999fa6,'slab')
     box(x-k*.232,2.27,v,.075,4.51,4.06,walls[i],'glow')
     box(x-k*.308,.384,v,.23,.87,4.06,i<3?0x899298:0x323d46,'glow')
     box(x-k*.28,2.29,z+.93,.112,4.47,.143,road[i],'glow')
     box(x-k*.286,2.77,v,.058,.186,4.035,i<3?0x3e829e:0x224258,'glow')
     box(x*.69,4.406,v,.164,.141,3.76,i<5?0xffeece:0xd5e4f1,'glow')
     box(x-k*.44,.56,v,.057,.088,.32,0xffe2a3,'glow')
   }
   for(let j=0;j<width/3.6-1;j++){
     box(3.6*(j+1)-edgeX,.052,v,.154,.014,2.24,i<3?0xcfd6d2:0x737e87,'glow')
   }
 }
 for(const k of [-1,1]){
   const x=k*edgeX
   // Delineate the nose on both sides with black and yellow stripes.
   box(x,.746,-.43,.503,1.538,.331,0x342e27)
   for(let j=0;j<4;j++){
     const p=(u,v)=>offset(local,x+u*.25,.096+j*.348+v+k*u*.126,-.607)
     b.quad('glow',p(-1,0),p(1,0),p(1,.174),p(-1,.174),0xffba2d)
   }
   box(x,3.04,-.21,.564,3.052,.436,0xb9bfc3,'slab')
 }
 box(0,2.28,depth-.22,width,4.77,.51,0x090f18,'glow')
 box(0,4.99,-.424,width+.86,1.014,.751,0x405464)
 box(0,5.61,-.47,width+1.09,.228,.964,0x909da3,'slab')
 for(let k=0;k<13;k++)for(const row of [.22,.74]){
   foliage(b,s+side*(1.31+k*2.39),split+side*(row*width+.4*Math.cos(k*3)),5.64,2.07+Math.sin(k)*.34,10,.21,0xe1efd7)
 }
 if(east){
   panel(b,'localTunnel',s-.883,9,5.02,3.67,.844)
   for(const x of [7.2,10.8])panel(b,'leddown',s-.818,x,4.104,.569,.55)
 }
}
export function splitStrip(b,s){
 const east=s>=avenue.out+avenue.covered&&s<avenue.out+112,west=s>=avenue.west-94&&s<avenue.west-avenue.covered
 if(!east&&!west)return
 const sign=east?1:-1,inner=east?5.398:-10.19,outside=east?edge:far
 const lo=east?inner:outside,hi=east?outside:inner
 b.strip('grass',s,s+1,lo,hi,.19,0xa7bf98,1)
 b.wall('slab',s,s+1,inner,0,.19,0xb2b4b5)
 b.line(s,s+1,inner,.19,0xc4c7c2,'slab',.191)
 b.line(s,s+1,inner-sign*.26,.136,0xf8fbf6)
 const space=Math.abs(outside(s)-inner)
 if(s%2===0&&space>1.54)foliage(b,s,inner+sign*.92,.145,1.5,10,.47,0xc8ddc7)
}

// A high mast and a tapered, loosely hanging fabric windsock.
export function windsock(b){
 const p=base(2983,edge(2983)+1.33)
 rod(b,p,[0,-.22,0],[0,6.16,0],.099,.051,0x879aa4)
 const at=(t,i)=>{
   const a=i*Math.PI/5,r=.34-.04*t
   return offset(p,-t*.586,6.1-t*t*.024+r*Math.cos(a),r*Math.sin(a)-t*.17)
 }
 for(let j=0;j<5;j++)for(let i=0;i<10;i++)
   b.quad('trim',at(j,i),at(j,i+1),at(j+1,i+1),at(j+1,i),j%2?0xf3e9d8:0xe25725)
 part(b,p,0,.077,0,.41,.31,.52,0x777c82)
}
