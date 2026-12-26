import {portal,windsock} from './portals.js'
import {plates} from './signs.js'
import {avenue,edge,rise,list,signals,center,median,speedPlates} from './route.js'
import {point} from './geom.js'
import {white,yellow} from './pavement.js'
import {arm,base,part,pole,gantry,signPlate,panel,steel} from './roadside.js'
import {junctionLights} from './signals.js'
function curbPlate(b,key,s,x,y=2.76,w=2.32,h=.86){
 pole(b,s+.187,x,y+h*.33)
 panel(b,key,s,x,y,w,h)
}
function sign(b,it){
 let {s,key}=it
 const {shape,ratio}=plates[key]
 let x=edge(s)+.85,y=2.71,w=shape==='triangle'?1.36:shape==='rect'?1.12:1.14
 let h=w/ratio
 // Only the variable insert needs a second mesh. Every other face,
 // including the repeaters, is cut from the static sign atlas.
 if(key==='S67'||key==='S65'){
   const lane=key==='S67'?3.6:14.4
   signPlate(b,key,s,lane,6.58,2.02,1.616)
   return
 }
 if(key==='S76'){
   busBoard(b,s)
   return
 }
 if(key==='S161'){
   chevron(b,s,3.6*(1-rise(3930,4020,s))-3.35)
   return
 }
 if(key==='S4'||key==='S3'){
  // Stand on the mouth of the one-way street, behind its curved kerb.
  s-=1.35;x=key==='S4'?3.675:-3.675
  w=h=1.222;y=2.52
 }else if(key==='S62'){x=2.72;y=2.81;h=1.26;w=1.12}
 else if(key==='S48')x=2.72
 else if(key==='S0'||key==='S1'){y=2.46;h=key==='S1'?1.05:1.24;w=1.25}
 else if(key==='S116'){w=1.4;h=1.26}
 else if(key==='S38'||key==='S60'){
   x=key==='S38'?-.01:3.6;w=h=1.68;y=6.16
   if(key==='S38')gantry(b,s+.238,-2.42,edge(s)+.55,6.33)
   signPlate(b,key,s,x,y,w,h);return
 }else if(key==='S191'){x=edge(s)+.66;y=3.04;w=1.46;h=1.67}
 else if(key==='S190'){x=edge(s)+.87;y=2.36}
 else if(key==='S64'){y=2.63;w=h=1.23;pole(b,804.23,-2.43,2.93);signPlate(b,key,804.05,-2.43,2.63,1.21,1.21)}
 else if(key==='S31'||key==='S32'){y=2.95;w=h=1.25}
 else if(key==='S55'){x=center(s)-median(s)*.5;y=1.77;w=h=.87}
 else if(key==='S20'){y=3.94}
 else if(key==='S13'){y=2.69}
 else if(key==='S35'||key==='S5'||key==='S8'){
   // This restriction is for the entrance, not the through lanes.
   x=edge(s)+4.12
   const turn=1.13
   const t=key==='S35'?s+3:key==='S8'?s-4.5:s-3.12
   y=key==='S35'?3.04:2.42
   pole(b,t+.163*Math.cos(turn),x+.163*Math.sin(turn),y+.271)
   signPlate(b,key,t,x,y,1.02,1.02,turn)
   return
 }else if(key==='S194'){x=edge(s)+3.58;y=2.38;w=h=.92}
 else if(s>2340&&s<4410){w*=1.23;h=w/ratio;x=edge(s)+.96;y=2.92}
 if(key!=='S13')pole(b,s+.164,x,y+h*.23)
 signPlate(b,key,s,x,y,w,h)
 if(key==='S31'||key==='S32'){
  panel(b,key+'extent',s,x,y-.952,1.61,.455)
 }
 if(key==='S117')panel(b,'school',s,x,y-.916,1.12,.451)
}
function chevron(b,s,x){
 pole(b,s+.176,x,2.14)
 signPlate(b,'S161',s,x,1.925,1.69,.834)
}
function busBoard(b,s){
 const x=edge(s)+.82
 arm(b,s+.244,x,2.21-x,6.56)
 signPlate(b,'S76',s,3.6,6.56,2.19,1.75)
 part(b,base(s+.22,3.6),0,5.91,0,.125,1.76,.124,steel)
 panel(b,'bus',s,3.6,5.405,2.44,.456)
}
function arrow(b,s,x,dir=0,len=4.78){
 if(dir===0){
  b.line(s,s+len*.74,x,.258)
  b.piece('paint',s+len*.53,s+len,x-.53,x+.53,x-.011,x+.011,.011,white)
 }else{
  // Continuous radius into the turn. The broad triangular tip points
  // across the road, rather than looking like a broken straight arrow.
  const r=.56,y=s+len*.737,pt=(u,v)=>point(y+v,x+dir*u,.011)
  b.line(s,y-r,x,.278)
  for(let i=0;i<6;i++){
    const arc=(j,radius)=>{const t=j*Math.PI/12;return pt(r-radius*Math.cos(t),-r+radius*Math.sin(t))}
    b.quad('paint',arc(i,r+.139),arc(i,r-.139),arc(i+1,r-.139),arc(i+1,r+.139),white)
  }
  b.quad('paint',pt(r,-.139),pt(.67,-.139),pt(.67,.139),pt(r,.139),white)
  b.quad('paint',pt(.655,-1.031),pt(1.361,-.02),pt(1.361,.02),pt(.655,1.031),white)
 }
}
function paintWords(b,s,x,word,h=2.4,w=1.38){
 for(let i=0;i<word.length;i++){let t=s-i*(h+.56);b.piece('ink'+word[i],t,t+h,x-w*.5,x+w*.5,x-w*.5,x+w*.5,.011,0xf8f9ec)}
}
function yellowBox(b,s,t,l,r){
 let n=t-s
 for(let x of [l,r])b.line(s,t,x,.182,yellow)
 for(let p of [s,t])b.bar(p,l,r,.182,yellow)
 for(let d=l-n;d<r;d+=3.15){
  let y0=Math.max(0,l-d),y1=Math.min(n,r-d)
  if(y1-y0<.2)continue
  for(let side of [1,-1]){
   let x0=d+y0,x1=d+y1
   if(side<0){x0=l+r-x0;x1=l+r-x1}
   b.slash(s+y0,x0,s+y1,x1,.137,yellow)
  }
 }
}
// Paired yellow X and direction symbols sit together on the approach.
// They are in road coordinates so the bend does not skew the arrow.
function restriction(b,s,uturn){
  const ink=(u,x,v,y,w=.205)=>b.slash(s+u,x,s+v,y,w,yellow,.015)
  for(const d of [-1,1])ink(0,-.75+d*.502,3.98,-.75-d*.502)
  if(uturn){
    ink(0,1.15,3.32,1.15)
    const arc=i=>[3.32+.52*Math.sin(i*Math.PI/12),.63+.52*Math.cos(i*Math.PI/12)]
    for(let i=0;i<12;i++)ink(...arc(i),...arc(i+1))
    ink(3.32,.11,1.5,.11)
    b.piece('paint',s+.68,s+1.68,.087,.133,-.22,.46,.017,yellow)
  }else{
    ink(.04,.263,2.63,.263)
    ink(2.58,.23,3.43,1.05)
    b.piece('paint',s+3.19,s+3.97,.524,1.143,1.275,1.307,.013,yellow)
  }
}
function speedTable(b){
  for(const u of [0,3.6,-4.81,-8.41]){
    const dir=Math.sign(u+.01)
    // Split each triangle at the slope change so it conforms to the crest.
    for(let i=-1;i<=1;i++)for(let k=0;k<3;k++){
      const x=u+i*.947
      const edge=(j,d)=>point(748+dir*j+(dir<0?6:0),x+d*(3-j)*.119,.017)
      b.quad('paint',edge(k,-1),edge(k,1),edge(k+1,1),edge(k+1,-1),white)
    }
  }
}
function reflectors(b,s){
  if(s%12===0){
    for(const x of [-1.43,1.8,5.46]){
      b.box(s,x,.018,.121,.031,.13,0x6f726b,'trim')
      b.box(s-.042,x,.027,.093,.033,.052,x<0?yellow:0xe2edfc,'glow')
    }
  }
}
function marking(b,it){
 const {id,s}=it
 if(id===0){
   for(let u of [s,s+.55])b.bar(u,-1.72,1.66,.252)
   paintWords(b,s-6.33,0,'停',3.77,1.84)
 }else if(id===1){
   for(let u of [s,s+.58])for(let j=-1.61;j<1.68;j+=.84)b.bar(u,j,j+.53,.247)
   b.bar(s-2,-1.055,1.055,.19)
   for(let side of [-1,1])b.slash(s-2,side*1.04,s-5.67,0,.171)
 }else if(id===2||id===3){
   // The yellow curb is swept along both the top and vertical face in pavement.js.
   for(let j=s+12;j<s+(id===2?161:108);j+=33)if(Math.abs(j-5850)>6)b.box(j,edge(j)+.45,.61,.135,1.03,.135,0x718082,'post')
 }else if(id===4){
   // The nose and chevrons use the real two-branch geometry in freeway().
   for(let j=0;j<3;j++){
    const u=3986+j*1.37,l=3.6*(1-rise(3930,4020,u))-3.16
    b.box(u,l,.58,.88,1.1,1.246,0xf7aa22)
    b.box(u,l,.72,.89,.22,1.25,0xe8e9db)
   }
 }else if(id===5){
   yellowBox(b,s,s+20,-10.42,5.22)
 }else if(id===6){
   for(let t=s;t<1821;t+=4.08)for(let k of [-1,1])b.slash(t,k*1.01,t+1.82,k*1.764,.175)
   b.line(1710,1828,-1.692,.146)
   for(let t of [1715,1759,1798,1821]){
     for(const x of [3.6,7.2,10.8])arrow(b,t,x)
     arrow(b,t,14.4,1)
   }
 }else if(id===7){
   for(let t of [1990,2060,2130]){
    for(let x of [0,3.6,7.2,10.8])arrow(b,t,x)
   }
 }else if(id===8){
   for(let t=s;t<3690;t+=3.1){
    for(let c of [0,3.6])for(let k of [-1,1]){
     let x=c+k*1.57
     b.quad('paint',point(t,x,.011),point(t+.58,x-k*.313,.011),point(t+2.45,x-k*.313,.011),point(t+1.87,x,.011),white)
    }
   }
 }else if(id===9){
   for(let a of [s,s+14,s+24])for(let j=0;j<2;j++)for(let x=-1.48;x<5.01;x+=.86)b.bar(a+j*.84,x,x+.57,.292)
   for(let t of [765,782])for(let k of [-1,1]){
    b.slash(t,0,t+2.49,k*.697,.144);b.slash(t+2.49,k*.697,t+4.98,0,.144)
   }
 }else if(id===10){
   for(let x of [0,3.6])arrow(b,1502,x)
 }else if(id===11){
   arrow(b,4623,0)
 }else if(id===12){
   paintWords(b,979,6.98,'公交站',1.81,1.25)
   b.line(970,1010,5.47,.145)
 }else if(id===13){
   for(let t of [1094,1172,1258])paintWords(b,t,3.6,'公交专用',2.95,1.52)
   for(let t of [1130,1242,1315])arrow(b,t,0)
 }else if(id===14){
   for(let j of [0,50,100]){
    const t=s+j
    curbPlate(b,'gap'+j,t,7.72,2.44,2.31,1.2)
    for(let x of [0,3.6])for(let u of [t,t+1.5])for(let k of [-1,1])b.slash(u,x+k*1.32,u+1.45,x,.311)
   }
 }else if(id===33){
   for(let k of [-1,1]){
     b.slash(2096,5.4,2138,5.4+k*.586,.159,yellow)
     for(let j=0;j<12;j++){
       const u=2101+3.1*j
       b.slash(u,5.4,u+1.34,5.4+k*.0137*(u-2096),.173,yellow)
     }
   }
   for(const s of [2138.9,2140.1,2141.3]){
     b.box(s,5.4,.48,.731,.93,.848,0xffac16)
     b.box(s,5.4,.58,.763,.177,.852,0x25282a)
   }
 }else if(id===18||id===24){
   restriction(b,s,id===24)
 }else if(id===32){
   speedTable(b)
 }else if(id===15){
   for(let x=-10.15;x<5.28;x+=.92)b.line(s-2.55,s+2.55,x,.475)
   b.bar(s-3.81,-1.61,5.18,.297)
   b.bar(s+3.81,-9.99,-3.23,.297)
 }
}
function cabinet(b,s){
 const x=edge(s)+.82
 b.box(s,x,.222,.68,.136,1.47,0x868888,'slab')
 b.box(s,x,.917,.568,1.26,1.34,0x77877b,'post')
 b.box(s,x,1.571,.63,.057,1.415,0x576b68,'post')
 for(const d of [-1,1]){
   const u=s+d*.33
   b.box(u,x-.292,.928,.025,1.17,.631,0x97a597,'trim')
   b.box(u-d*.24,x-.318,.947,.049,.18,.03,0x323c3f,'trim')
   for(let i=0;i<5;i++)b.box(u,x-.308,.445+i*.055,.011,.017,.417,0x434e48,'trim')
 }
 b.box(s,x-.081,1.228,.195,.133,1.355,0xe5ba50,'trim')
}
export function furniture(b,a,z){
 function at(s,cb){if(s>=a&&s<z)cb(s)}
 for(const s of [77.65,223.3,357.2,702.8,772.2,1018.4,5813,6230,6420.7])at(s,()=>cabinet(b,s))
 for(let it of list)at(it.s,()=>{if(it.sign)sign(b,it);else marking(b,it);b.feature(it.key)})
 for(let [s,id,x,y,w,h] of [[60,'street',3.31],[262,'work',-5.88,2.34,2.8,1.06],[559,'north',3.99],[989,'station',9.41,3.16,2.52,.94],[1444,'roadTitle',edge(1444)+1.42],[1595,'vms',edge(1595)+1.64,2.96,3.08,1.14],[1895,'tide',edge(1895)+1.68,3.27,3.16,1.2],[2614,'remain',8.64,3.1,3.51,1.34],[4460,'river',3.03],[4891,'br1',3.23],[5291,'br2',3.23],[6381,'east',edge(6381)+1.17,3.1,2.84,1.1]])at(s,()=>curbPlate(b,id,s,x,y,w,h))
 for(let [s,v] of speedPlates)at(s,()=>{let x=edge(s)+.75;pole(b,s+.164,x,3.01);signPlate(b,'max'+v,s,x,2.76,1.08,1.08)})
 at(1207,s=>busBoard(b,s))
 at(2983,()=>windsock(b))
 at(avenue.out,()=>portal(b,1))
 at(avenue.west,()=>portal(b,-1))
 at(2024,s=>{
   gantry(b,s+.25,-6.1,edge(s)+.82,6.8)
   panel(b,'towards',s,1.81,6.83,5.02,1.97)
   panel(b,'localRoute',s,9.02,6.83,5.02,1.97)
 })
 for(let s=Math.max(a,2496);s<Math.min(z,3800);s++)reflectors(b,s)
 for(const j of signals)at(j.s,()=>junctionLights(b,j))
 at(1612,s=>{
   const x=edge(s)+1.01
   arm(b,s+.216,x,-8.57,6.58)
   const mid=x-4.95
   panel(b,'lanesBoard',s,mid,6.58,7.19,2.473)
   panel(b,'ledleft',s-.149,mid-2.84,6.58,1.098,2.137,q=>q.leftOnly?'ledleft':'ledup')
 })
 for(const s of [1680,1810])at(s,()=>{
   const right=Math.max(6.3,edge(s)+.77)
   gantry(b,s+.244,-2.43,right,6.36)
   panel(b,'ledleft',s,0,6.58,1.78,1.68,q=>q.leftOnly?'ledleft':'ledup')
   for(let lane=1;lane<=4;lane++){
     if(lane===1&&s===1680||lane===4&&s===1810)continue
     signPlate(b,lane===4?'S65':'S67',s,lane*3.6,6.58,2.02,1.616)
   }
   // The detector windows face the monitored approaches.
   for(const x of [1.35,4.93,8.54,12.13,15.71]){
     const p=base(s+.21,x)
     part(b,p,0,6.959,0,.07,1.132,.08,steel)
     part(b,p,0,7.49,-.074,.225,.196,.554,0xcdd3d1)
     part(b,p,0,7.49,-.358,.172,.131,.025,0x1c2931)
     part(b,p,0,7.59,-.117,.248,.036,.646,0xb9c4c5)
   }
 })
 for(let s of [1975,2078])at(s,()=>{
   gantry(b,s+.22,-6.1,edge(s)+.78,6.61)
   panel(b,'ledx',s,-3.6,6.45,1.42,1.42)
   for(let x of [0,3.6,7.2,10.8])panel(b,'leddown',s,x,6.45,1.42,1.42)
 })
 for(let [s,l,r] of [[2298,'city','towards'],[3430,'main','first'],[3730,'main','second'],[3902,'main','branch']])at(s,()=>{
   gantry(b,s+.25,-2.51,7.29,6.78)
   panel(b,l,s,-.26,6.83,4.19,1.98)
   panel(b,r,s,4.12,6.83,4.19,1.98)
 })
 for(let s=4010;s<=4180;s+=27)at(s,()=>chevron(b,s,-2.85))
}
