import {track,crossing,trackCentre,trackPoint,trackRun,divider,roadside,footway} from './cycleway.js'
import {point,rand} from './geom.js'
import {rise} from './route.js'
import {verge,foliage} from './greenery.js'

const white=0xfff9ed,brick=0xff8975,yellow=0xffcf58
const {begin,end,width,bed}=track
const half=width/2
const curb=.154
const ink=.018
const grey=0xd8d9d5

// The bicycle template is drawn looking along the path. Reverse the
// stencil as well as the arrow on the returning half of each track.
function legend(b,s,side){
 for(const dir of [-1,1]){
   const at=(d,a)=>point(s+dir*d,trackCentre(s+dir*d,side)+dir*(width/4+a),ink)
   b.quad('cycleInk',at(-2,-.68),at(-2,.68),at(.14,.68),at(.14,-.68),white)
   b.quad('paint',at(.45,-.093),at(.45,.093),at(1.58,.093),at(1.58,-.093),white)
   b.quad('paint',at(1.44,-.411),at(1.44,.411),at(2.31,.014),at(2.31,-.014),white)
 }
}

function separator(b,s,t,side){
 const u=s+.5,inner=a=>roadside(a,side),outer=a=>divider(a,side)+side*bed
 const limit=(a,z)=>side>0?[a,z]:[z,a]
 b.strip('grass',s,t,...limit(inner,outer),.134,0x9b986b)
 const gap=s%2===0?.012:0
 for(const [f,d] of [[inner,side],[outer,-side]]){
   const lip=a=>f(a)+d*.165
   b.wall('slab',s,t,f,0,curb,0xb6b7ad,1)
   b.strip('slab',s+gap,t,...(d>0?[f,lip]:[lip,f]),curb,grey)
 }
 const w=Math.abs(outer(u)-inner(u)),span=Math.abs(u-crossing.s)
 const size=(.77+.35*rand(s,side))*(.41+.59*rise(16,37,span))
 const n=Math.ceil(w/2.2)
 for(let i=0;i<n;i++)verge(b,u,inner(u)+side*w*(i+.5)/n,side,w/n,size)
 if(s===begin||t===end){
   const v=s===begin?s:t
   b.bar(v,inner(v),outer(v),.175,grey,curb,'slab')
   b.quad('slab',point(v,inner(v)),point(v,outer(v)),point(v,outer(v),curb),point(v,inner(v),curb),grey)
 }
}

// Work in centreline distance around the two quarter turns. These side
// streets let bikes reach the neighbourhood without entering the viaduct.
function turnout(b,at,sign,side){
 const s=at+sign*12,edge=roadside(at,side)
 const a=Math.min(at,s),z=Math.max(at,s)
 const back=edge+side*35
 b.strip('pave',a,z,Math.min(edge,back),Math.max(edge,back),0,0xd9d6ca,1,2.55)
 b.curb(a,z,edge+side*.19,.38,curb,grey,'slab',1)
 for(let d=0;d<trackRun;){
   const t=Math.min(d+(d<10?.5:1),trackRun)
   const mark=(id,l,r,h,color)=>{
     const p=(v,x)=>{const k=trackPoint(at+sign*v,side,x);return point(k.s,k.x,h)}
     b.quad(id,p(d,l),p(d,r),p(t,r),p(t,l),color,[l/4,d/4,r/4,d/4,r/4,t/4,l/4,t/4])
   }
   mark('road',-half,half,.009,brick)
   for(const x of [-half+.15,half-.15])mark('paint',x-.046,x+.046,ink,white)
   if(d%4<2)mark('paint',-.053,.053,ink,yellow)
   d=t
 }
 // Taper the adjacent footways into the paved entrance, leaving a clear
 // corridor along the full width of the curved red surface.
 for(const [v,d,from] of [[s,-sign,0],[at,sign,bed+width]]){
   const top=edge+side*from,to=top+side*5.76
   const ramp=(k,x)=>point(v+d*k,x,curb*(1-k/1.44))
   b.quad('pave',ramp(0,top),ramp(0,to),ramp(1.44,to),ramp(1.44,top),0xe1e2da,[0,0,2.26,0,2.26,.56,0,.56])
   b.bar(v+.38*d,top,to,.32,0xebbf70,.124,'pave')
 }
 for(const k of [1.22,10.78])for(let j=0;j<10;j++){
   const x=edge+side*(14.4+j*2.1),v=at+sign*k
   foliage(b,v,x,0,1.56+rand(j,k)*.64,10,.33,0xe4ecc7)
 }
}

export function cyclePaving(b,s,side){
 if(s===begin||s===end)turnout(b,s,s===begin?-1:1,side)
 if(s<begin||s>=end)return
 const t=s+1,x=a=>trackCentre(a,side),d=Math.abs(s+.5-crossing.s)
 if(d>=16)separator(b,s,t,side)
 if(d>=14){
   b.strip('road',s,t,a=>x(a)-half,a=>x(a)+half,.009,brick,1,3.7)
   if(s%5<2||d<37)b.line(s,t,x,.105,yellow,'paint',ink)
   if(d===21.5||d>33&&(s+side*7)%45===0)legend(b,s,side)
 }
 if(d>=14||s%2===0)for(const dir of [-1,1])
   b.line(s,t,a=>x(a)+dir*(half-.154),d>=14?.094:.166,white,'paint',ink)
 if(s===crossing.s)for(const dir of [-1,1]){
   const u=s-dir*track.stop
   b.bar(u,x(u),x(u)+dir*(half-.13),.264,white,ink)
 }
}

// Flush crossing through the planted separator. The two kerb ramps
// descend on different axes. No pole or bollard stands in either lane.
export function trackCorner(b,j,dir,side){
 const {s,half:arm,walk,r}=j,u=s+dir*(arm+r)
 const base=side*footway(u,side),inner=side*roadside(u,side)
 const at=(d,x,y)=>point(s+d*dir,x*side,y)
 const bed=base-width
 const end=arm+r
 for(let i=arm;i<end;i++){
   const a=s+dir*i,z=s+dir*(i+1)
   const limit=v=>roadside(v,side)
   b.strip('road',Math.min(a,z),Math.max(a,z),side>0?limit:-base,side>0?base:limit,0,0xe1e3e7)
 }
 // Cap the island with a rounded end behind the pedestrian crossing.
 const mid=(inner+bed)/2,rx=(bed-inner)/2
 const top=at(end,mid,curb)
 for(let k=0;k<12;k++){
   const ring=(n,y)=>at(end-1.42*Math.sin(n*Math.PI/12),mid-rx*Math.cos(n*Math.PI/12),y)
   b.quad('slab',ring(k,0),ring(k+1,0),ring(k+1,curb),ring(k,curb),grey)
   b.quad('slab',ring(k,curb),ring(k+1,curb),top,top,grey)
 }
 // The side-street crossing meets the outer footway beyond the bikes.
 const knots=[0,.68,1.13,4.64,5.78]
 for(let x=1;x<knots.length;x++)for(let d=arm;d<end;d++){
   const a=knots[x-1],z=knots[x]
   const h=(v,l)=>.02+(curb-.02)*rise(0,1.8,v-arm)*rise(0,1.58,l+(v-walk>1.7?v-walk-1.7:0))
   const p=(v,l)=>at(v,base+l,h(v,l))
   b.quad('pave',p(d,a),p(d,z),p(d+1,z),p(d+1,a),0xe8e8e4,[a/2.55,d/2.55,z/2.55,d/2.55,z/2.55,(d+1)/2.55,a/2.55,(d+1)/2.55])
   if(d===arm)b.quad('slab',at(d,base+a,0),at(d,base+z,0),p(d,z),p(d,a),grey)
   if(x===1)b.quad('slab',at(d,base,0),at(d+1,base,0),p(d+1,0),p(d,0),grey)
 }
 b.bar(s+dir*(arm+.38),side*(base+1.66),side*(base+4.65),.342,0xebbf70,.043,'pave')
}
