import {edge,rise,list,signals} from './route.js'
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
 let x=edge(s)+.79,y=2.61,w=1.092,h=1.092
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
 pole(b,s+.164,x,y+h*.23)
 signPlate(b,key,s,x,y,w,h)
 if(key==='S31'||key==='S32'){
  const id=key+'extent'
  panel(b,id,s,x,y-.952,1.61,.455)
 }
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
   for(let j=s+12;j<s+(id===2?161:108);j+=33)b.box(j,edge(j)+.45,.61,.135,1.03,.135,0x718082,'post')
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
     arrow(b,t,3.6);arrow(b,t,7.2,1)
   }
 }else if(id===7){
   for(let t of [1990,2060,2130]){
    arrow(b,t,0);arrow(b,t,3.6)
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
 }else if(id===15){
   for(let x=-10.15;x<5.28;x+=.92)b.line(s-2.55,s+2.55,x,.475)
   b.bar(s-3.81,-1.61,5.18,.297)
   b.bar(s+3.81,-9.99,-3.23,.297)
 }
}
export function furniture(b,a,z){
 function at(s,cb){if(s>=a&&s<z)cb(s)}
 for(let it of list)at(it.s,()=>{if(it.sign)sign(b,it);else marking(b,it);b.feature(it.key)})
 for(let [s,id,x,y,w,h] of [[83,'street',3.81],[262,'work',-5.88,2.34,2.8,1.06],[559,'north',3.99],[989,'station',9.41,3.16,2.52,.94],[1444,'roadTitle',6.79],[1595,'vms',6.97,2.96,3.08,1.14],[1895,'tide',6.95,3.27,3.16,1.2],[2614,'remain',8.64,3.1,3.51,1.34],[4460,'river',3.03],[4891,'br1',3.23],[5291,'br2',3.23],[6381,'east',edge(6381)+1.17,3.1,2.84,1.1]])at(s,()=>curbPlate(b,id,s,x,y,w,h))
 for(let [s,v] of [[18,30],[616,40],[1430,50],[2340,60],[3875,60],[4196,40],[4627,30],[5605,40]])at(s,()=>{let x=edge(s)+.75;pole(b,s+.164,x,3.01);signPlate(b,'max'+v,s,x,2.76,1.08,1.08)})
 for(let s of [1061,1207])at(s,()=>{
  const x=edge(s)+.82
  arm(b,s+.244,x,2.21-x,5.95)
  panel(b,'bus',s,3.6,5.95,3.53,1.31)
 })
 for(const j of signals)at(j.s,()=>junctionLights(b,j))
 for(const s of [1680,1810])at(s,()=>{
   const right=Math.max(6.3,edge(s)+.77)
   gantry(b,s+.244,-2.43,right,6.36)
   panel(b,'ledleft',s,0,6.36,1.43,1.43,q=>q.leftOnly?'ledleft':'ledup')
   panel(b,'turnup',s,3.6,6.36,1.16,1.398)
   if(s>1700)panel(b,'turnright',s,7.2,6.36,1.16,1.398)
   // The detector windows face the monitored approaches.
   for(const x of s>1700?[.996,4.611,6.14]:[1.027,4.62]){
     const p=base(s+.21,x)
     part(b,p,0,6.805,0,.07,.392,.08,steel)
     part(b,p,0,7.02,-.074,.225,.196,.554,0xcdd3d1)
     part(b,p,0,7.016,-.358,.172,.131,.025,0x1c2931)
     part(b,p,0,7.116,-.117,.248,.036,.646,0xb9c4c5)
   }
 })
 for(let s of [1975,2078,2173])at(s,()=>{
   gantry(b,s+.22,-6.1,6.25,6.61)
   panel(b,'ledx',s,-3.6,6.45,1.42,1.42)
   for(let x of [0,3.6])panel(b,'leddown',s,x,6.45,1.42,1.42)
 })
 for(let [s,l,r] of [[2298,'city','towards'],[3430,'main','first'],[3730,'main','second'],[3902,'main','branch']])at(s,()=>{
   gantry(b,s+.25,-2.51,7.29,6.78)
   panel(b,l,s,-.26,6.83,4.19,1.98)
   panel(b,r,s,4.12,6.83,4.19,1.98)
 })
 for(let s=4010;s<=4180;s+=27)at(s,()=>{const x=-2.61;pole(b,s+.188,x,2.15);panel(b,'chev',s,x,1.87,.71,1.05)})
 at(3988,s=>{const x=3.6*(1-rise(3930,4020,s))-3.35;pole(b,s+.188,x,2.86);panel(b,'chev',s,x,2.32,.98,1.42)})
}
