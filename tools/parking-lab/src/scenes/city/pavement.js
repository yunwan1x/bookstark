import {seam,wheelPath} from './ground-shade.js'
import {kerbstone,tactile} from './kerb.js'
import {splitStrip} from './portals.js'
import {pose,pickupBay,edge,median,far,express,lanes,tidal,center,pinch,crossStreets,clamp,rise,kerbHeight} from './route.js'
import {railSection,railFinish} from '../highway/highway-scenery-materials.js'
import {opening,intersections} from './junctions.js'
import {hedge} from './greenery.js'
import {inPlaza,track,footway} from './cycleway.js'
import {cyclePaving} from './cycle-paving.js'
import {cell,point,offset} from './geom.js'
export const yellow=0xffc33d,white=0xfffcf1
export const conflict=(s,width=10,side=0)=>crossStreets.some(a=>Math.abs(a-s)<width&&!(a===145&&side<0||a===269&&side>0))
export const ramp=s=>s>=3930&&s<4410
export const rampLine=s=>3.6*lanes(s)-1.86
export const west=s=>ramp(s)?rampLine(s)-.46-3.21*rise(4290,4410,s):far(s)
export const bridge=s=>s>=4946&&s<5012||s>=5346&&s<5412
export const expressZone=s=>s>2340&&s<4365
export const roadR=s=>1.86+lanes(s)*3.6
const {abs,sin,cos}=Math
function state(s){
 if(s<520)return 0
 if(ramp(s))return 2
 if(s>=1970&&s<2180)return 3
 if(s>4696&&s<4853||s>4934&&s<=5025||s>5334&&s<=5425)return 4
 if(s>=4575&&s<=4690)return 5
 return 1
}
function sidewalk(b,s,t,side,offsetX){
 const l=a=>offsetX(a)+side*.09,span=side<0?5.76:5.78
 const r=a=>offsetX(a)+side*span
 const yellowing=side>0&&(s>=5790&&s<5960||s>=6340&&s<6450&&(s-6340)%8<4)
 const h=.154
 const driveway=side>0&&s>=5846&&s<5855
 const ramp=driveway||s>=805&&s<811
 if(ramp){
   // A rolled kerb and warning surface on both sides of the bus crossing.
   const patch=(id,a,z,tint,raise=0)=>{
     const at=(u,x)=>point(u,offsetX(u)+side*x,kerbHeight(x)+raise)
     const uv=(u,x)=>[(offsetX(u)+side*x)/2.55,u/2.55]
     b.quad(id,at(s,a),at(s,z),at(t,z),at(t,a),tint,[...uv(s,a),...uv(s,z),...uv(t,z),...uv(t,a)])
   }
   patch('slab',0,.17,0xedeeee)
   patch('pave',.17,1.41,0xe5ebf1)
   patch('pave',1.41,span,0xe5ebf1)
   if(!driveway)tactile(b,s,t,(u,k)=>{
     const x=.31+.36*k
     return point(u,offsetX(u)+side*x,kerbHeight(x)+.007)
   },true)
   b.wall('slab',s,t,offsetX,0,kerbHeight(0),0xe3e8ec,1)
   for(const u of driveway?[5846,5855]:[805,811])if(u===s||u===t){
     const at=(x,y)=>point(u,offsetX(u)+side*x,y)
     b.quad('slab',at(0,.029),at(.17,.029),at(1.41,h),at(0,h),0xd9d9d2)
   }
 }else{
   b.strip('pave',s,t,side>0?l:r,side>0?r:l,h,0xe5ebf1,1,2.55)
   kerbstone(b,s,t,offsetX,side,h+.005)
 }
 if(yellowing&&!driveway){
   b.strip('curbLine',s,t,a=>offsetX(a)-.03,a=>offsetX(a)+.165,h+.009,yellow,1)
   b.wall('curbLine',s,t,a=>offsetX(a)-.014,.02,h+.014,yellow,1)
  }
 if(s%36===(side>0?16:27)&&!yellowing&&!conflict(s,12,side)){
   const x=offsetX(s)-side*.112
   b.piece('kit',s,s+.51,x-.092,x+.092,x-.092,x+.092,.003,0xc4c7cb,cell(1,3))
 }
 if(!conflict(s,12,side)){
  // Guide pedestrians past the outer end of parked bicycles.
  tactile(b,s,t,(u,k)=>point(u,offsetX(u)+side*(1.98+.33*k),h+.004))
  seam(b,s,t,offsetX,-side*.42,.004,ramp?.12:.42)
  if(!ramp)seam(b,s,t,u=>offsetX(u)+side*.17,side*.12,.158,.22)
 }
}
function bridgeEnd(b,s,x,side,dir){
 b.box(s,x,.723,.526,1.473,.674,0x958d79,'slab')
 b.box(s,x,1.46,.596,.107,.712,0xd5cdbd,'slab')
 b.box(s,x,1.54,.499,.084,.622,0xbbac96,'slab')
 // Opposite hatching on the piers frames the clear width of the deck.
 const p=pose(s,x)
 const at=(u,h)=>offset(p,(u-.5)*side*.46,h,.344*dir)
 b.quad('solid',at(0,.125),at(1,.125),at(1,1.355),at(0,1.355),0x2b302d)
 for(let i=0;i<4;i++){
   const y=.136+i*.293
   const stripe=(u,h)=>offset(p,(u-.5)*side*.451,h+u*.201,.349*dir)
   b.quad('glow',stripe(0,y),stripe(1,y),stripe(1,y+.131),stripe(0,y+.131),0xefb82c)
 }
}
function stoneRail(b,s,t,side,f){
 b.curb(s,t,f,.427,.326,s%2?0xaba396:0xa89e8a,'slab',1)
 for(const [y,width,height,tint] of [[.39,.26,.126,0x7f796d],[1.022,.19,.132,0x9a9489],[1.121,.253,.073,0xc5bfb3]]){
   for(const sign of [-1,1])b.wall('slab',s,t,u=>f(u)+width*sign*.5,y-height*.5,y+height*.5,tint,1)
   b.line(s,t,f,width,tint,'slab',y+height*.5)
 }
 for(const u of [s+.276,s+.734])b.box(u,f(u),.706,.132,.534,.113,0xa29b87,'slab')
 if(!bridge(s-1)||!bridge(t)){
   const entering=!bridge(s-1),u=entering?s+.161:t-.161
   bridgeEnd(b,u,f(u),side,entering?-1:1)
   if(side>0)b.bar(u,west(u)+.096,edge(u)-.093,.103,0x343732,.006,'solid')
 }else if(s%2===0){
   b.box(s,f(s),.824,.292,1.015,.264,0xada596,'slab')
   b.box(s,f(s),.431,.362,.219,.334,0x958875,'slab')
   b.box(s,f(s),1.27,.359,.102,.346,0xd9cdbb,'slab')
   b.box(s,f(s),1.364,.275,.095,.253,0xc1b9aa,'slab')
 }
}
function rails(b,s,t,side,fn,stone=false){
 const f=a=>fn(a)+side*.19
 if(stone)return stoneRail(b,s,t,side,f)
 b.curb(s,t,f,.383,.23,0xbbbbb4,'slab',1)
 // Survey the folded rail in the road's frame, preserving the actual
 // surface height for fasteners and rain marks over the full grade.
 const a=pose(s,f(s)-side*.135),z=pose(t,f(t)-side*.135)
 const station=((s%4)+4)%4
 const uv=[2,station/4,3,station/4,3,(station+1)/4,2,(station+1)/4]
 for(let j=1;j<railSection.length;j++){
   const [l,y]=railSection[j-1],[r,h]=railSection[j]
   b.quad('rail',offset(a,l*side,y),offset(a,r*side,h),offset(z,r*side,h),offset(z,l*side,y),railFinish[j-1],uv)
   const rail=b.parts.get('rail')
   ;(rail.level??=[]).push(a.y,a.y,z.y,z.y)
 }
 if(s%4===0){
   const x=f(s)+side*.041
   b.box(s,x,.58,.132,.78,.143,0x778386,'post')
   b.box(s,x-side*.081,.748,.121,.215,.16,0x697479,'post')
   b.box(s,x,.255,.228,.064,.231,0x717777,'post')
   if(s%12===0){
     b.box(s,x,.99,.14,.214,.09,0xc0c2b9,'post')
     b.box(s-.052,x,.997,.11,.153,.02,side===1?0xf4f3da:0xfdb844,'glow')
   }
 }
}
const islandGap=s=>s>=805&&s<812||opening(s+.5,1)||opening(s+.5,-1)
// Cast end stones terminate each planting bed before the crossing.
// The straight sides and the curved kerb meet on the same pair of vertices.
function endStone(b,s,dir,h){
 const r=median(s)*.5,p=pose(s,center(s)-r),d=1-r
 const at=(x,y,z)=>offset(p,x,y,z*dir)
 const mid=at(0,h,d),n=12
 const point=(i,y,lift=0)=>{
   const a=Math.PI*i/n
   return at((r+lift)*cos(a),y,d+(r+lift)*sin(a))
 }
 b.quad('slab',at(-r,h,0),at(r,h,0),at(r,h,d),at(-r,h,d),0xd0d1cc)
 for(const x of [-r,r])b.quad('slab',at(x,0,0),at(x,h,0),at(x,h,d),at(x,0,d),0xc1c5c1)
 for(let i=0;i<n;i++){
   const j=i+1,a=point(i,h),c=point(j,h)
   b.quad('slab',point(i,-.01),point(j,-.01),c,a,0xbabdb8,[0,0,.18,0,.18,.34,0,.34])
   b.quad('slab',a,c,mid,mid,0xd0d1cc,[.44,0,.59,0,.5,.61,.5,.61])
   if(i<2||i>9)continue
   const tile=(id,low,high,out,c)=>b.quad(id,point(i,low,out),point(j,low,out),
     point(j,high,out),point(i,high,out),c)
   tile('solid',.052,.212,.006,0x343739)
   if(i===3||i===5||i===6||i===8)tile('glow',.073,.188,.012,0xffb427)
 }
}
function med(b,s,t){
 if(median(s)<.05||s>=805&&s<812)return
 let a=x=>center(x)-median(x),z=x=>center(x)
 const high=expressZone(s),h=high?.33:.257
 if(!high&&median(s)>.86){
  if(islandGap(s-1))return endStone(b,t,-1,h)
  if(islandGap(t))return endStone(b,s,1,h)
 }
 b.strip('slab',s,t,a,z,h,0xd3d6d8,1)
 for(const f of [a,z]){
  const joint=!high&&s%2===0?s+.014:s
  if(joint>s)b.wall('slab',s,joint,f,0,h,0x6e7370,1)
  b.wall('slab',joint,t,f,0,h,s%4===0?0xbabdbb:0xc8cbc9,1)
 }
 if(median(s)<.86)return
 if(expressZone(s)){
  b.curb(s,t,x=>center(x)-.56,.45,.93,0xc1c5c2,'slab',1)
  if(s%2===0){
    const x=z(s)-.56
    b.box(s,x,.96,.339,.067,.183,0x536665,'post')
    b.box(s,x,1.264,.24,.62,.087,0x286858,'solid',.28)
    b.box(s-.052,x,1.257,.036,.527,.03,0x317c67,'post',.28)
  }
 }else{
  b.strip('grass',s,t,x=>a(x)+.103,x=>z(x)-.103,h+.009,0x8b795d,1)
  hedge(b,s)
 }
}
function roadways(b,s,t){
 const k=state(s),left=k===2?west:far
 splitStrip(b,s)
 b.strip('road',s,t,left,edge,0,0xe1e3e7,1,5.2,!bridge(s)&&!expressZone(s)&&!conflict(s,4))
 if((s<2200||s>5570)&&s%57===27&&!conflict(s,18)){
   const x=.39*(s%2?-1:1)
   b.piece('kit',s,s+.68,x-.34,x+.34,x-.34,x+.34,.003,0xc5c8cb,cell(0,3))
 }
 // Uneven saw cuts, tessellated at the same spacing as the road.
 if((s<2120||s>5600)&&!conflict(s,19)){
   const u=s%83
   if(u>=33&&u<36){
     const cut=[.15,.04,0,.11],end=[.79,.94,1,.78],i=u-33
     const x=roadR(s)-1.55
     const at=(j,side)=>point(s+j-i,x+(side?end:cut)[j],.005)
     b.quad('repair',at(i,0),at(i,1),at(i+1,1),at(i+1,0),0x929597,[0,i/3,.31,i/3,.31,(i+1)/3,0,(i+1)/3])
   }
 }
 // A pair of darker wheel tracks.
 if(!opening(s+.5,1)&&!opening(s+.5,-1)){
  for(let i of [-.77,.77])wheelPath(b,s,t,a=>i+(k===2?3.6*lanes(a):0))
  if(lanes(s)>.9&&k!==2)for(let x of [2.84,4.36])wheelPath(b,s,t,x)
 }
 for(let side of [-1,1]){
  const f=side===1?edge:left,sign=side===1?1:-1
  const deflect=bridge(s)
  if(s>=track.begin&&s<=track.end)cyclePaving(b,s,side)
  if(!opening((s+t)/2,side)){
   if(deflect||expressZone(s)){if(!(side===-1&&s>=3930&&s<3984))rails(b,s,t,side,f,deflect)}
   else if(s>=track.begin&&s<track.end)sidewalk(b,s,t,side,u=>footway(u,side))
   else if(inPlaza(s))seam(b,s,t,f,-side*.28,.004,.36)
   else if(s<4415||s>5530)sidewalk(b,s,t,side,f)
   else {
    b.strip('slab',s,t,a=>f(a)-.2,a=>f(a)+.2,.025,0x95928b,1)
    if(s%12===0&&!conflict(s,14)&&![4460,4477,4627,4750,4891,4920,5291,5320].some(k=>Math.abs(k-s)<3)){
      const x=f(s)+sign*.343
      b.box(s,x,.354,.14,1.18,.12,0xf2f0e0)
      b.box(s,x,.714,.155,.268,.135,0x252a2c)
      b.box(s,x,.759,.159,.066,.143,side===1?0xffcc64:0xe2e4da,'glow')
    }
   }
   if(!(s>=805&&s<811)&&!(side===1&&(s>=5790&&s<5960||s>=6330&&s<6450))){
    if(side===1&&(pickupBay(s+.5)>0||s>=950&&s<1030||s>=3080&&s<3210||s>=4740&&s<4800)){
     b.line(s,t,a=>edge(a)-.25,.144)
     if(s%5<=1)b.line(s,t,a=>edge(a)-(edge(a)-roadR(a))-.05,.13)
    }else if(!(side===1&&s>=2142&&s<2254||side===-1&&s>1390&&s<=1484))b.line(s,t,a=>f(a)-sign*(expressZone(s)?(side>0?1.02:.28):.268),.124)
   }
  }
 }
 if(s>=805&&s<812||s>340&&(opening(s+.5,1)||opening(s+.5,-1)))return
 if(k===2){
   if(s>=4320)b.line(s,t,rampLine,.15,yellow)
   return
 }
 if(s>520&&k!==4){
  if(k===5){
   b.line(s,t,-1.735,.128,yellow)
   if(s%6<4)b.line(s,t,-2.02,.128,yellow)
  }else if(k===3){
   if((s-1970)%7<4)for(let x of [-1.99,-1.73,-5.59,-5.33])b.line(s,t,x,.135,yellow)
  }else if(median(s)>.08){
   med(b,s,t)
   b.line(s,t,a=>center(a)+.24,.127,yellow)
   b.line(s,t,a=>center(a)-median(a)-.24,.127,yellow)
   if(tidal(s)>.05&&s<1970||s>2180&&tidal(s)>.05)b.line(s,t,-1.86,.14,yellow)
  }else if(s>=5480&&s<5580){
   if(s%9<4)b.line(s,t,center,.139,yellow)
  }else if(s>=5670&&s<5780){
   for(const dx of [-.131,.131])b.line(s,t,u=>center(u)+dx,.143,yellow)
  }else b.line(s,t,center,.139,yellow)
 }
 if(k===3)med(b,s,t)
 if(lanes(s)>.51){
   // Terminate each dashed lane at the actual taper, then lock its
   // alignment before the stop bar. The outside lane turns right.
   if(s>=1410&&s<2142)for(const x of [5.4,9,12.6]){
     if(x+1>edge(s)||x>12&&s>1828||x===5.4&&s>=2096)continue
     const change=x===12.6&&s<1705
     if(s>=1705&&s<1828||x===5.4&&s>=2077||(change?s%2===0:s%9<3))b.line(s,t,x,.153)
   }
   if(s>=1484&&s<2200)for(let n=2;n<5;n++){
     const line=u=>center(u)-median(u)-3.60*n
     if(line(s)>far(s)+1&&(s>=1860&&s<1948||s%9<3))b.line(s,t,line,.151)
   }
   const solid=s>=1286&&s<1340||s>=1710&&s<1844||s>=3840
   if(s>=1490&&s<1602){
    b.line(s,t,1.93,.144)
    if(s%7<4)b.line(s,t,1.67,.144)
   }else if(s>=3760&&s<3840){
    if((s-3760)%6<3)b.line(s,t,1.8,.305)
   }else if(s>=1080&&s<1290){
    if((s-1080)%15<10)b.line(s,t,1.8,.225)
   }else if(solid||s%(expressZone(s)?15:9)<(expressZone(s)?6:3))b.line(s,t,1.8,.152)
   if(s>=1860&&s<1948||s%(expressZone(s)?15:9)<(expressZone(s)?6:3))b.line(s,t,a=>center(a)-median(a)-3.60,.136)
 }
}
// Continue the left expressway on an independent tangent beyond the ramp gore.
function freeway(b,start,end){
 const o=pose(3930),westbound=(s,x,h=0)=>{const u=s-3930;return offset(o,x-.00194*u*u,h+u*o.pitch-.000034*u*u,u)}
 const rr=(id,s,t,l,r,h,col=0xffffff)=>b.quad(id,westbound(s,l,h),westbound(s,r,h),westbound(t,r,h),westbound(t,l,h),col,[l/5,s/5,r/5,s/5,r/5,t/5,l/5,t/5])
 for(let s=Math.max(start,3930);s<Math.min(4500,end);s++){
  let t=s+1
  rr('road',s,t,-11.63,1.80,0,0xe1e3e7)
  for(let x of [-11.3,-3.27,-1.64,1.57])rr('paint',s,t,x-.075,x+.075,.012,x>-4&&x<0?yellow:white)
  if(s%15<6)rr('paint',s,t,-6.7,-6.54,.012)
  for(let x of [-11.5,-2.42,1.73]){
   let h=x===1.73&&s<3985?0:.98
   if(h){rr('slab',s,t,x-.146,x+.146,h)
    for(let k of [-.145,.145])b.quad('slab',westbound(s,x+k,-1),westbound(t,x+k,-1),westbound(t,x+k,h),westbound(s,x+k,h),0xc2c4c0)}
  }
  if(s<3992){
   const cross=(n,t,h)=>{let A=westbound(n,1.8,h),B=point(n,west(n),h);return A.map((v,j)=>v+(B[j]-v)*t)}
   b.quad('road',cross(s,0,0),cross(s,1,0),cross(t,1,0),cross(t,0,0),0xdfddd9,[0,s/5,1,s/5,1,t/5,0,t/5])
   if(s>=3943&&s<3987&&s%4===0){
    for(let d of [.03,.97])b.quad('paint',cross(s,.5,.015),cross(s+2,d,.015),cross(s+2.68,d,.015),cross(s+.68,.5,.015),white)
   }
  }
 }
}
export function pavement(b,a,z){
 for(let s=a;s<z;s++)roadways(b,s,s+1)
 intersections(b,a,z);freeway(b,a,z)
}
