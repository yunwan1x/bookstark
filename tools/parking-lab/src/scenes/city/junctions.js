import {tactile} from './kerb.js'
import {junctions,crossStop,edge,far,armLength,pose,clamp} from './route.js'
import {point,offset,rand} from './geom.js'
import {foliageAt} from './greenery.js'
import {sideStreet} from './side-street.js'
import {footway} from './cycleway.js'
import {trackCorner} from './cycle-paving.js'

const paint=0xfffdf2,yellow=0xffc33d
const outer=(u,side)=>side>0?edge(u):-far(u)
const kerb=.154
const surface=0xe1e3e7
const cycle=0xc06b65
const rampH=.029
export const opening=(u,side)=>junctions.find(j=>(!j.side||side===j.side)&&Math.abs(u-j.s)<j.half+j.r)

// Work in the local coordinates of each arm. One rolled edge and the
// adjacent paving share vertices with the through street, including where
// the extra right-turn lane ends. A flat rectangular slab would cut across
// the dropped kerb and float on sloping approaches.
function corner(b,j,side,dir){
 if(j.key==='centre')return trackCorner(b,j,dir,side)
 const {s,half,r}=j,n=12
 const end=s+dir*(half+r)
 const u=outer(end,side)
 const at=(d,x,y)=>point(s+dir*d,side*x,y)
 const samples=[]
 for(let i=0;i<=n;i++){
   const a=i*Math.PI*.5/n,d=half+r-r*Math.sin(a)
   const x=u+r-r*Math.cos(a),wall=outer(s+dir*d,side)
   const h=j.key?Math.min(kerb,rampH+Math.max(0,Math.abs(d-j.walk)-1.52)*.166):kerb
   samples.push({d,x,wall,h})
 }
 const section=(id,p,q,k,m,tint,y,z=y,scale=2.55)=>{
   const a=k(p),c=m(p),d=k(q),e=m(q)
   b.quad(id,at(p.d,a,y(p)),at(p.d,c,z(p)),at(q.d,e,z(q)),at(q.d,d,y(q)),tint,
     [a/scale,p.d/scale,c/scale,p.d/scale,e/scale,q.d/scale,d/scale,q.d/scale])
 }
 const constant=v=>()=>v
 for(let i=1;i<=n;i++){
   const p=samples[i-1],q=samples[i]
   const x=v=>v.x,h=v=>v.h
   section('road',p,q,v=>v.wall,x,surface,constant(0),constant(0),5.2)
   if(s>4400&&s<5500)continue
   section('pave',p,q,x,constant(u+6.08),0xe1e3e6,h,constant(kerb))
   section('slab',p,q,x,x,0xd7dad8,constant(0),h)
   section('slab',p,q,x,v=>v.x+.16,0xe6e5df,v=>v.h+.006)
   if(j.key&&p.h<.06&&q.h<.06)
     section('pave',p,q,v=>v.x+.29,v=>v.x+.68,0xf4bf70,v=>v.h+.027)
   if(p.d<=half+r-.24)b.slash(s+dir*p.d,side*(p.x-.22),s+dir*q.d,side*(q.x-.22),.118)
 }
 if(!j.key)return
 for(const [d,x] of [[half+r-.2,.45],[half+.86,3.64],[half+.28,4.79]]){
   const v=s+dir*d,l=side*(u+x)
   b.box(v,l,.48,.129,.81,.129,0x34454b,'post')
   for(const y of [.67,.78])b.box(v,l,y,.135,.062,.135,0xf6e9d5,'post')
 }
}

// The same circular arc as the front of the left-turn queue. The pocket
// fits one car beyond the zebra, with a fresh stop bar at its far end.
function waitingArea(b,s){
 const radius=15.8,origin=s-14
 const at=(d,u)=>{
   const theta=d/radius
   return [origin+(radius+u)*Math.sin(theta),(radius+u)*Math.cos(theta)-radius]
 }
 const stripe=(a,u,z,v,width,color=paint)=>b.slash(...at(a,u),...at(z,v),width,color,.009,'turnPaint')
 for(const side of [-1,1]){
   for(let d=4.18;d<10.33;d++)stripe(d,side*1.61,d+.5,side*1.61,.15,side<0?yellow:paint)
   for(let d=12.7;d<29;d+=3)stripe(d,side*1.61,d+1.43,side*1.61,.136)
 }
 stripe(10.7,-1.64,10.7,1.64,.345)
 stripe(5.86,.39,8.81,.39,.227)
 stripe(8.81,.445,8.81,-.58,.23)
 const pt=(d,u)=>point(...at(d,u),.018)
 b.quad('turnPaint',pt(8.34,-.48),pt(8.8,-1.23),pt(8.86,-1.23),pt(9.35,-.48),paint)
 // When lane one carries through traffic the changeable lane board,
 // waiting-pocket paint and left-arrow signal all switch together.
 let pocket
 b.live.push(q=>{
   pocket??=b.root.getObjectByName('turnPaint')
   pocket.visible=q.leftOnly
 })
}

// Interrupt the planting at a flush refuge and carry the dashed cycle
// crossing right across the junction. The yellow paving is out of the
// turning envelope, clear of the wheel tracks on both carriageways.
function refugeIsland(b,u,d){
 const lo=-3.98,hi=-2.07
 b.strip('pave',u-2.04,u+2.04,lo,hi,.023,0xffbf43,.75)
 for(const a of [lo+.17,hi-.17])b.line(u-1.97,u+1.97,a,.17,0xf9dc7b,'pave',.028)
 for(const sign of [-1,1]){
   const v=u+d*sign*2.37
   b.box(v,-3.047,.124,1.785,.24,.608,0xc6c1ad,'slab')
   for(let k=-2;k<=2;k++)b.box(v,-3.047+k*.347,.251,.342,.023,.616,k%2?0xffc13d:0x383631)
 }
}

function cycleCrossing(b,j,d){
 const v=j.s+d*(j.half-1.32),main=j.key==='centre'
 const from=main?footway(v,-1):-(crossStop(j,-1)-3.65),to=main?footway(v,1):crossStop(j,1)-3.65
 for(const side of [-1,1])for(let x=Math.ceil(from);x<to;x+=2)b.bar(v+side,x,Math.min(x+1,to),.098,paint,.013)
 // White bicycle stencils are oriented to the riders, including on the
 // outbound pavement. Instanced riders travel on this exact axis.
 for(const x of main?[-15.33,7.2]:[from+2.1,to-2.1]){
   const pt=(delta,a)=>point(v-d*a,x-d*delta,.017)
   b.quad('cycleInk',pt(-1,-.67),pt(-1,.67),pt(1,.67),pt(1,-.67),0xfbfbf9)
 }
 for(const side of [-1,1]){
   const x=side*(crossStop(j,side)-(main?2.48:5.12))
   const a=v-d*1.01,z=v+d*1.01
   for(const u of [a,z])for(let i=0;i<5;i++){
     const k=x+side*1.96*i
     b.bar(u,k,k+side,.087,paint,.014)
   }
 }
}

function arterial(b,j){
 waitingArea(b,j.s)
 for(let d of [-1,1])refugeIsland(b,j.s+d*j.walk,d)
 for(const x of [1.8,5.4,9]){
   for(let u=j.s-9.6;u<j.s+9;u+=3)b.line(u,u+1.47,x,.137)
 }
 // Return guide around the outer right corner.
 const bend=t=>[j.s-12.6+10.8*Math.sin(t),14.4+10.8*(1-Math.cos(t))]
 for(let i=2;i<10;i+=2)b.slash(...bend(i*.15),...bend(i*.15+.137),.126)
}

function centreCircle(b){
 const v=5650,pt=(i,r)=>point(v+r*Math.sin(i*Math.PI/16),-1.86+r*Math.cos(i*Math.PI/16),.016)
 for(let i=0;i<32;i++){
   b.quad('paint',pt(i,1.04),pt(i,1.23),pt(i+1,1.23),pt(i+1,1.04),paint)
   b.quad('paint',pt(i,.49),pt(i,.627),pt(i+1,.627),pt(i+1,.49),paint)
 }
}

function crosswalk(b,j){
 const {s,walk}=j
 for(const d of [-1,1]){
   const u=s+d*walk,l=far(u),r=edge(u)
   if(j.rows===2)cycleCrossing(b,j,d)
   const west=footway(u,-1),east=footway(u,1)
   const stripes=Math.round((east-west)/.925)
   for(let i=0;i<stripes;i++){
     const x=west+(i+.5)*(east-west)/stripes
     if(j.key==='centre'&&x> -4.24&&x< -1.88)continue
     b.line(u-1.91,u+1.91,x,.474,paint,'paint',j.key==='centre'?.016:.008)
   }
   if(d>0)b.bar(u+3.19,l+.27,-(s===6030?2.06:j.key==='centre'?4.27:3.17),.365)
   else b.bar(u-3.02,-1.68,r-.26,.365)
 }
}

// Match the mouth metre by metre, then continue along the tangent of
// each corner. Following the main route's curvature this far sideways
// can fold the next street back onto itself on the inside of a bend.
function nextBlock(b,{s,half},side,length){
 const at=(d,x,h)=>{
   const k=clamp(d,-half,half)
   return offset(pose(s+k,side*x,h),0,0,d-k)
 }
 const strip=(id,x,z,h,tint,scale,a=-56,t=56)=>{
   for(let u=a;u<t;){
     const v=u< -half?-half:u<half?u+1:t
     b.quad(id,at(u,x,h),at(u,z,h),at(v,z,h),at(v,x,h),tint,
       [x/scale,u/scale,z/scale,u/scale,z/scale,v/scale,x/scale,v/scale])
     u=v
   }
 }
 strip('grass',98,length+58,-.43,0xb5bca1,8)
 strip('road',length,length+12,0,surface,5.2)
 strip('pave',length+12,length+18,kerb,0xe5e8ec,2.55)
 strip('paint',length+5.91,length+6.09,.008,yellow,1)
 strip('paint',length+11.61,length+11.75,.008,paint,1)
 strip('paint',length+.25,length+.39,.008,paint,1,-56,-half)
 strip('paint',length+.25,length+.39,.008,paint,1,half,56)
 b.line(side>0?s-half:s,side>0?s:s+half,side*(length-1.6),.28)
 for(let i=-5;i<=5;i++){
   const size=9+rand(s+i,side)*5
   const [x,y,z]=at(i*8.7,length+14,.12+size/2)
   foliageAt(b,{x,y,z,yaw:pose(s).yaw},size,Math.abs(i)%3,.7,0xd5e2ca)
 }
}

function arm(b,j,side){
 const {s,half,r,key,rows}=j
 for(const dir of [-1,1])corner(b,j,side,dir)
 // Sweep the whole width of the side road. Buildings, drains and stop
 // lines then remain parallel in both directions, even at a tapered entry.
 const length=armLength(j),end=side*length
 const limit=x=>side*outer(x,side)
 b.strip('road',s-half,s+half,side>0?limit:end,side>0?end:limit,0,surface,1,5.2)
 const stop=key?crossStop(j,side)-2.95:0
 const start=key?stop+.63:outer(s+half,side)+r
 if(s>350){
   const stripes=rows===2?[-.128,.128]:[0]
   for(const d of stripes)b.bar(s+d,start*side,end,.132,yellow)
 }
 for(const d of [-1,1]){
   const mouth=side*footway(s+d*(half+r),side)
   const begin=side*(mouth+(key==='centre'?5.78:r))
   const v=s+half*d
   if(!j.rural){
     const t=v+6*d,l=Math.min(t,v),h=Math.max(t,v)
     b.strip('pave',l,h,Math.min(begin,end),Math.max(begin,end),kerb,0xe5e8ec,1,2.55)
     b.bar(v+d*.1,begin,end,.2,0xe4e4de,kerb+.004,'slab')
     b.quad('slab',point(v,begin),point(v,end),point(v,end,kerb),point(v,begin,kerb),0xd4d6da)
     tactile(b,begin,end,(x,k)=>point(v+d*(1.985+.33*k),x,kerb+.006))
   }
   b.bar(v-d*.25,key==='centre'?side*mouth:begin,end,.115)
   if(!key)continue
   const arterial=3.6*rows
   b.bar(s+d*arterial,start*side,end,.149)
   if(rows===2){
     const u=s+d*3.6
     b.bar(u,start*side,side*(start+22),.146)
     for(let x=start+26;x<length-6;x+=9)b.bar(u,x*side,(x+3)*side,.143)
   }
   // Short coloured waiting areas on the cycle approaches. The coloured
   // surface stops at the crossing rather than covering the zebra.
   const stripe=s+d*(arterial+half-.26)*.5
   const apron=key==='centre'?side*start:begin
   b.strip('pave',stripe-1.01,stripe+1.01,Math.min(apron,side*(start+19)),Math.max(apron,side*(start+19)),.005,cycle,.5,3)
   for(let x=start+3;x<length-6;x+=9)b.bar(s+d*(arterial+.23),x*side,(x+2.5)*side,.113)
   for(let lane=0;lane<rows;lane++){
     const u=s+d*(1.8+lane*3.6),z=d*side>0?1:-1
     for(const dist of [9,35]){
       const x=(start+dist)*side,tip=x-z*side*2
       b.bar(u,x+z*side*2,tip,.216)
       for(const k of [-1,1])b.slash(u,tip,u+k*.55,tip+z*side*1.24,.195)
     }
   }
 }
 if(!j.rural)nextBlock(b,j,side,length)
 if(key){
   const from=stop-4.51,to=stop-.92
   for(let d=-half+.54;d<half-.19;d+=.9)b.bar(s+d,side*from,side*to,.473)
   b.line(Math.min(s,s+side*(half-.18)),Math.max(s,s+side*(half-.18)),side*stop,.32)
 }
 if(s===269){
   for(let k=-1;k<=1;k++){
     b.box(s+k*2.63,-4.7,.49,.65,.94,2.55,0xd4cec0,'slab')
     b.box(s+k*2.63,-4.7,1.11,.12,.31,2.53,0xce4e28)
     for(let y=-1;y<2;y++)b.box(s+k*2.63+y*.82,-4.35,.62,.073,.425,.39,0xcd5736)
   }
   b.face('hazard',s-4,-4.68,1.22,2,.45,0xffffff,.8)
 }
}

export function intersections(b,a,z){
 for(const j of junctions){
   if(j.s<a||j.s>=z)continue
   if(j.key)crosswalk(b,j)
   if(j.key==='centre')arterial(b,j)
   if(j.s===5650)centreCircle(b)
   for(const side of [-1,1])if(!j.side||side===j.side){arm(b,j,side);sideStreet(b,j,side)}
 }
}
