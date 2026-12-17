import {addPrivateCycles,privateId,extraBadges,cycleShift} from './two-wheel.js';
import {seedOf} from '../core/city-simulation.js';

// Handlebar, tyre and saddle envelopes are shared by family. These are game
// silhouettes inspired by product ranges, not exact reproductions or fleet data.
export const cycles=[
 ['街骑','#e3b939','step','basket'],['轻行','#548fba','step','rack'],
 ['青桔','#3eab94','round','helmet'],['松果','#d5af37','bar','helmet'],
 ['雅迪','#a5abb5','bar','trunk'],['爱玛','#e6c6b7','round','seat'],
 ['九号','#404953','open','rack'],['小牛','#e2e7de','open','trunk'],
 ['新日','#973e44','round','trunk'],['小鹿','#e99345','child','training'],
 ['星星','#74b7c8','child','basket'],['中国邮政','#28765d','parcel','mail'],
 ['京东物流','#c23c32','parcel','mail'],['顺丰速运','#38424b','parcel','mail'],
 ['雅迪','#8daba3','round','seat'],['爱玛','#d0b06c','bar','trunk'],
 ['九号','#e3e7eb','open','rack'],['小牛','#a94437','open','rack']
].map(([brand,paint,frame,fit],id)=>({id,brand,paint,frame,fit,
 electric:id>=2&&frame!=='child',private:id>3,child:frame==='child',trike:frame==='parcel'}));

addPrivateCycles(cycles);
export function residentRide(seed,zone,shift='day',mode){
 return cycles[privateId(seed,zone,shift,mode)];
}
export function rideProfile(key,zone,shift,personal=false){
 const seed=seedOf(key),pick=seedOf(key+'/frame');
 const share=!personal&&seed%100<(zone==='business'||zone==='school'?19:zone==='park'||zone==='lake'?12:9);
 const style=share?cycles[pick%4]:residentRide(pick,zone,shift);
 const type=share?style.id:(style.electric?2:0)+(seed>>>8)%2;
 const speed=(style.pace??(style.electric?4.55:3.35))*(.90+((seed>>>13)%21)*.01);
 return {style:style.id,type,speed,outfit:(seed>>>19)%12};
}
export {cycleShift};
export function baySpec(id,count,key,kind,zone,fleetSeed=0){
 const seed=seedOf(key??'street/'+id);
 const family=kind==='plaza'||kind==='park'||zone==='school'||zone==='home'||zone==='lake';
 // The original bays were built for shared bikes only. Retain every
 // rental ID and the paved footprint, with a minimum pitch of 74 cm.
 const span=count*.89;
 const personal=key?Math.max(1,Math.floor(count*(family?.42:.34))):Math.floor(count/5);
 const rent=key?count-personal:count,pitch=span/(rent+personal);
 const types=Array.from({length:rent+personal},(_,i)=>{
  if(!key){
   if(i<rent)return i<Math.ceil(count*(.49+.09*(id%3)))?id%2:2+id%2;
   const choice=seedOf(fleetSeed+'/original/'+id+'/'+i);
   return privateId(choice,zone,'day',personal===2?i===rent:undefined);
  }
  const k=seedOf(key+'/'+i);
  if(i<rent)return i<Math.max(1,Math.floor(rent*.45))?seed%2:2+(seed>>>5)%2;
  if(family&&i===count-1&&(kind==='park'||kind==='plaza'||k%3===0))return 9+k%2;
  return privateId(seedOf(fleetSeed+'/bay/'+k),kind==='park'?'park':zone);
 });
 return {types,rent,seed,family,span,pitch};
}

// One shared sheet for frame, rear case, courier box and basket lettering.
// The last row stays white for unprinted triangles in the same merged mesh.
const badges=cycles.slice(0,18).concat(extraBadges.map((brand,i)=>({brand,id:18+i,paint:'#91a9b4'})));
export const badgeRows=Math.ceil(badges.length/4)+1;
let sheet;
export function cyclePaint(T){
 if(!sheet){
  const c=document.createElement('canvas');c.width=768;c.height=64*badgeRows;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  g.textAlign='center';g.textBaseline='middle';
  for(const {id,brand,paint,trike,child} of badges){
   g.save();g.translate(id%4*192,Math.floor(id/4)*64);
   g.fillStyle=paint;g.fillRect(3,3,186,58);
   g.fillStyle='#152a38';g.fillRect(6,6,180,52);
   g.fillStyle=child?'#ffe585':trike?'#f3ce84':'#f8f8e7';
   g.beginPath();g.moveTo(12,44);g.lineTo(22,20);g.lineTo(32,20);g.lineTo(22,44);g.fill();
   g.font='bold 38px "Noto Sans CJK SC",sans-serif';g.fillText(brand,104,33,139);g.restore();
  }
  sheet=new T.CanvasTexture(c);sheet.colorSpace=T.SRGBColorSpace;sheet.anisotropy=4;
 }
 return new T.MeshStandardMaterial({map:sheet,vertexColors:true,roughness:.54,metalness:.18});
}

export function cycleTrim(spec,{box,bulb,rod,decal},coarse){
 const {paint:p,frame,fit,trike,child,electric}=spec;
 const dark='#28353c',rim='#bbc5c2',ivory='#f6e7cf';
 if(trike){
  box(dark,0,.397,-.87,.95,.115,1.48);
  box('#d9e0de',0,1.023,-.98,1.01,1.17,1.24);
  box(p,0,1.166,-.98,1.031,.62,1.26);
  box('#e3e8e5',0,1.628,-.98,1.06,.072,1.30);
  rod(rim,-.54,.299,-.96,.54,.299,-.96,.113);
  for(const side of [-1,1]){
   const x=side*.49;
   box(dark,x,.65,-.96,.2,.056,.68);
   box('#c7392b',side*.38,.504,-1.617,.17,.094,.034);
   box(rim,x,1.03,-1.617,.038,1.11,.036);
   box('#ecf0e1',x,1.441,.39,.041,1.065,.043,-.21);
   box(rim,x,1.44,-.288,.04,1.1,.04);
   decal(side*.518,1.19,-.98,.96,.31,side*Math.PI/2);
   box(rim,side*.188,1.04,-1.622,.019,1.02,.019);
   for(let i=0;i<5;i++)box('#8d989b',side*.508,.77+i*.159,-.98,.019,.014,1.19);
   box(p,x,1.942,.082,.05,.098,.97);
  }
  box(p,0,1.983,.082,1.046,.093,1.0);
  box(dark,0,1.006,-1.615,.016,1.11,.016);
  decal(0,1.25,-1.64,.79,.26,Math.PI);
  return;
 }
 if(child){
  rod(p,0,.63,-.2,0,.72,.39,.059);
  box(ivory,.071,.35,-.29,.093,.146,.56);
  if(fit==='training')for(const s of [-1,1]){
   rod(rim,0,.35,-.548,.322*s,.114,-.565,.035);
   rod('#393f49',s*.29,.11,-.565,s*.36,.11,-.565,.22);
   rod(ivory,s*.28,.11,-.565,s*.37,.11,-.565,.098);
  }
 }
 if(!electric){
  if(fit==='rack')box(dark,0,.791,-.61,.22,.036,.33);
  decal(0,.82,.789,.27,.092,0);return;
 }
 if(frame==='round'){
  bulb(p,0,1.005,.495,.299,.263,.212);rod(rim,0,1.008,.555,0,1.008,.615,.184);
  rod('#fff6ce',0,1.008,.61,0,1.008,.634,.154);
 }else{
  box(dark,0,1.007,.536,.332,.122,.14,-.1);
  box('#ffefd0',0,1.012,.61,frame==='open'?.183:.3,.043,.021);
 }
 if(frame==='open'){
  for(const s of [-1,1])rod(p,.11*s,.43,.05,.068*s,.92,.418,.056);
  box(dark,0,.602,-.32,.32,.336,.32);
 }else for(const s of [-1,1])bulb(p,.152*s,.58,-.38,.113,.269,.58,-.09);
 if(fit==='trunk'){
  box(dark,0,.793,-.718,.40,.041,.42);bulb(p,0,.951,-.72,.467,.328,.416);
  box(dark,0,.93,-.721,.446,.044,.386);box('#cc4838',0,.957,-.922,.31,.035,.025);
 }else if(fit==='seat'){
  bulb('#585151',0,.854,-.715,.33,.108,.324);
  box(p,0,1.007,-.85,.296,.31,.088,.12);
  for(const s of [-1,1])rod(dark,.139*s,.87,-.584,.139*s,1.015,-.81,.041);
 }else if(fit==='rack')box(rim,0,.796,-.72,.278,.045,.349);
 if(!coarse){
  for(const s of [-1,1])decal(.213*s,.6,-.4,.272,.092,s*Math.PI/2);
  if(frame!=='open')decal(0,.83,.79,.265,.088,0);
  if(fit==='helmet')for(const s of [-1,1])box(ivory,.165*s,.50,-.09,.011,.041,.33);
 }
}

// Three delivery stops on a continuous loop. Use traffic time, so a
// red light or a blocked lane also pauses the current delivery stop.
export function parcelShift(period,offset,sample){
 const stops=[[0,6,'网点装件'],[.24,4.5,'交付快件'],[.55,5,'交付快件'],[.79,4.5,'交付快件']];
 const duration=period+stops.reduce((sum,v)=>sum+v[1],0);
 return time=>{
  let t=((time+offset)%duration+duration)%duration;
  for(const [i,[progress,wait,order]] of stops.entries()){
   const next=period*progress;
   if(t<next)return {...sample(t),order:'快递派送',parcels:4-i};
   if(t<next+wait)return {...sample(next),speed:0,order,parcels:i?4-i:0};
   t-=wait;
  }
  return {...sample(t),order:'返回网点',parcels:0};
 };
}
