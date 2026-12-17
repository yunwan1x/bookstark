import {city} from '../../core/city-kit.js';
import {types} from './venue-data.js';

export function venueStyle(d){
 const type=types[d.spec];
 const key='venue/'+d.seed;
 const pick=(slot,choices)=>city.pick(key,slot,choices);
 const civic=['gallery','service','study'].includes(type.layout);
 const theatre=['stage','play'].includes(type.layout);
 const transport=['rail','air','coach'].includes(type.layout);
 const skin=theatre?'marquee':transport?'glass':civic?'fins':type.layout==='shop'?'awning':pick('shell',['glass','fins','frame']);
 const wall=pick('stone',civic?['#e1d5bf','#e7e5db','#bdb5a4']:['#bcc5c7','#e6dac5','#c4b4a2']);
 return {skin,wall,facility:d.facility,wood:city.room(d,'public').wood,tone:d.facility?.tone??type.tone,theme:d.facility?.wing??pick('show',type.themes),
  metal:pick('finish',['#bba073','#b2c5c7','#859590']),dark:theatre||type.layout==='tank',
  mirror:pick('side',[1,-1]),trims:pick('trim',[3,4,5]),type};
}

// Fit the surveyed frontage. Posts stay flush with the wall, above-ground
// projections have headroom. Never change the road, footprint or doorway.
export function venueFront(d,piece,span,w){
 const {tone,skin,wall,metal,trims}=venueStyle(d);
 const width=Math.min(span,11),half=width/2;
 const height=Math.max(3.1,Math.min(d.height-.18,skin==='fins'?10:7.2));
 if(height>3.4){
  const h=height-3.05;
  piece(0,3.05+h/2,.06,width,h,.15,wall);
  const count=Math.max(2,Math.floor(width/(skin==='glass'?1.36:1.82))),step=width/count;
  for(let j=0;j<count;j++){
   const x=-half+(j+.5)*step;
   piece(x,3.05+h/2,.15,step-.12,h*.78,.065,skin==='marquee'?tone:'#415d69');
   piece(x,3.05+h/2,.19,step-.12,.074,.055,metal);
   if(skin==='fins'||skin==='marquee')for(let t=0;t<trims;t++)
    piece(x+step*((t+.5)/trims-.5),3.05+h/2,.22,.055,h*.91,.26,skin==='marquee'?metal:wall);
  }
  piece(0,height,.15,width,.14,.3,tone);
 }
 const depth=skin==='glass'?1.9:skin==='awning'?1.1:1.33;
 piece(0,3.09,depth/2,width,.14,depth,metal);
 piece(0,3.05,depth,width,.18,.09,tone);
 for(const side of [-1,1])piece(side*(w/2-.04),1.23,.246,.079,2.46,.106,metal);
 if(skin==='awning'){
  const n=Math.ceil(width/.40);
  for(let i=0;i<n;i++)piece(-half+(i+.5)*width/n,2.91,depth,width/n,.21,.1,i%2?wall:tone);
 }else if(skin==='marquee'){
  for(let i=.18;i<width;i+=.26)piece(i-half,3.04,depth+.06,.092,.09,.09,'#ffe393');
 }else if(skin==='glass'){
  for(let i=-half+.25;i<half;i+=1.3)piece(i,2.97,depth/2,.06,.11,depth,'#466472');
 }
}

// Fit attachments to the measured wall. Supports are flush, landings
// and delivery aprons use existing surfaces and keep their full clearance.
export function facilityFront(d,B,span,door){
 const {type,tone,trim,tier,wing}=d.facility;
 const top=Math.min((d.height??d.levels*3.15)-.15,6.45+tier*1.7),half=span*.5;
 if(span<2||top<3.1)return;
 const posts=type==='office'||type==='hotel',shop=type==='mall',factory=type==='industry';
 const school=type==='school',hospital=type==='hospital';
 const edge=hospital&&wing==='急诊楼'?'#ad4838':factory?'#dfac40':tone;
 const depth=shop?1.75:posts?1.35:1.05+tier*.13;
 const wall=school?['#ae684c','#cfb58e','#bdb09b'][d.seed%3]:hospital?'#e9e8d9':factory?'#8c999e':'#c3b4a1';
 if(top>3.6){
  const h=top-3.09,n=Math.max(2,Math.round(span/(posts?1.13:1.75))),bay=span/n;
  B(0,3.09+h*.5,.082,span,h,.17,wall);
  for(let i=0;i<n;i++){
   const x=(i-(n-1)/2)*bay;
   B(x,3.09+h*.5,.193,bay*(school?.72:.92),h*(factory?.36:posts?.96:.75),.074,posts?'#334b5b':'#536e76');
   B(x,3.09+h*.54,.242,bay*.96,.064,.048,trim);
   B(x-bay*.46,3.09+h*.5,.244,.09,h,posts?.32:.126,posts?trim:wall);
  }
  if(h>1.5&&(hospital||shop||school)){
   B(0,top-.61,.315,1.34,1.23,.18,edge);
   if(hospital){B(0,top-.61,.42,.29,.9,.052,'#edfff5');B(0,top-.61,.42,.9,.29,.052,'#edfff5');}
   if(school)for(const side of [-1,1])B(side*.25,top-.61,.425,.48,.59,.055,'#fdf1ce',0,0,side*.16);
   if(shop)for(let j=-1;j<=1;j++)B(j*.31,top-.61,.425,.18,.73-.28*Math.abs(j),.07,'#f5db99',0,0,-.27);
  }
  if(tier>0&&h>2.1)B(0,3.45,.23,span,.22,.29,trim);
 }
 B(0,3.14,depth*.5,span,.11,depth,posts?'#343e45':trim);
 B(0,3.07,depth,span,.19,.095,edge);
 for(let j=0;j<Math.floor(span);j++){
  const x=.5+j-Math.floor(span)/2;
  B(x,3.035,depth*.5,.062,.105,depth-.1,posts?'#ffde92':factory?tone:'#eef4ec');
 }
 for(const s of [-1,1]){
  if(span>door+.7){
   const x=s*(half-.18);
   B(x,1.45,.18,.29,2.9,.21,posts?trim:tone);
   if(factory)for(let j=0;j<6;j++)B(x,.2+.21*j,.31,.25,.088,.036,'#eab343',0,0,.4);
   if(hospital||school)B(x,1.77,.31,.15,.92,.057,'#f3e6ce');
  }
  if(type==='hotel')for(let j=0;j<3;j++)B(s*(.18+.38*j),3.09,depth+.063,.14,.14,.04,'#ffdf90',0,0,.785);
 }
}
