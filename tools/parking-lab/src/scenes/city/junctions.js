import {junctions,crossStop,edge,far} from './route.js'
import {point} from './geom.js'
import {sideStreet} from './side-street.js'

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

function crosswalk(b,j){
 const {s,walk}=j
 for(const d of [-1,1]){
   const u=s+d*walk,l=far(u),r=edge(u)
   const stripes=Math.round((r-l)/.925)
   for(let i=0;i<stripes;i++){
     const x=l+(i+.5)*(r-l)/stripes
     b.line(u-1.91,u+1.91,x,.474)
   }
   if(d>0)b.bar(u+3.19,l+.27,-(s===6030?2.06:3.17),.365)
   else b.bar(u-3.02,-1.68,r-.26,.365)
 }
}

function arm(b,j,side){
 const {s,half,r,key,rows}=j
 for(const dir of [-1,1])corner(b,j,side,dir)
 // Sweep the whole width of the side road. Buildings, drains and stop
 // lines then remain parallel in both directions, even at a tapered entry.
 const end=side*136
 const limit=x=>side*outer(x,side)
 b.strip('road',s-half,s+half,side>0?limit:end,side>0?end:limit,0,surface,1,5.2)
 const stop=key?crossStop(j,side)-2.95:0
 const start=key?stop+.63:outer(s+half,side)+r
 if(s>350){
   const stripes=rows===2?[-.128,.128]:[0]
   for(const d of stripes)b.bar(s+d,start*side,end,.132,yellow)
 }
 for(const d of [-1,1]){
   const mouth=outer(s+d*(half+r),side)
   const begin=side*(mouth+r)
   const v=s+half*d
   const urban=s<4400||s>5510
   if(urban){
     const t=v+6*d,l=Math.min(t,v),h=Math.max(t,v)
     b.strip('pave',l,h,Math.min(begin,end),Math.max(begin,end),kerb,0xe5e8ec,1,2.55)
     b.bar(v+d*.1,begin,end,.2,0xe4e4de,kerb+.004,'slab')
     b.quad('slab',point(v,begin),point(v,end),point(v,end,kerb),point(v,begin,kerb),0xd4d6da)
     b.bar(v+d*1.64,begin,end,.34,0xf3bb5f,kerb+.006,'pave')
   }
   b.bar(v-d*.25,begin,end,.115)
   if(!key)continue
   const arterial=3.6*rows
   b.bar(s+d*arterial,start*side,end,.149)
   if(rows===2){
     const u=s+d*3.6
     b.bar(u,start*side,side*(start+22),.146)
     for(let x=start+26;x<128;x+=9)b.bar(u,x*side,(x+3)*side,.143)
   }
   // Short coloured waiting areas on the cycle approaches. The coloured
   // surface stops at the crossing rather than covering the zebra.
   const stripe=s+d*(arterial+half-.26)*.5
   b.strip('pave',stripe-1.01,stripe+1.01,Math.min(begin,side*(start+19)),Math.max(begin,side*(start+19)),.005,cycle,.5,3)
   for(let x=start+3;x<124;x+=9)b.bar(s+d*(arterial+.23),x*side,(x+2.5)*side,.113)
   for(let lane=0;lane<rows;lane++){
     const u=s+d*(1.8+lane*3.6),z=d*side>0?1:-1
     for(const dist of [9,35]){
       const x=(start+dist)*side,tip=x-z*side*2
       b.bar(u,x+z*side*2,tip,.216)
       for(const k of [-1,1])b.slash(u,tip,u+k*.55,tip+z*side*1.24,.195)
     }
   }
 }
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
   for(const side of [-1,1])if(!j.side||side===j.side){arm(b,j,side);sideStreet(b,j,side)}
 }
}
