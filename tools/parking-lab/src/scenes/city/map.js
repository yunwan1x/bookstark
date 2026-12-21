import {pose, list, stages, sector,LEN} from './route.js'
export const colors=['#5eebcb','#7dc6fc','#b69cff','#ffbf69','#9bdb8f','#ff9282']
export function trace(w=720,h=620,small=false){
 const k=Math.min(w/3680,h/3150), tr=(x,z)=>[(x-1460)*k+w/2,(z+330)*k+h/2]
 const p=d=>{const {x,z}=pose(d);return tr(x,z)}
 const xy=(x,z)=>tr(x,z).map(n=>n.toFixed(1)).join(',')
 let land='',dots='',road='',labels='',blocks=''
 let seed=742
 function rand(){seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const trail=(a,b,step=10)=>{let line='';for(let s=a;s<b;s+=step)line+=(s===a?'M':'L')+p(s).join(' ');return line+'L'+p(b).join(' ')}
 for(let r=0;r<21;r++){
  let x=rand()*w,y=rand()*h
  land+='<circle cx="'+x+'" cy="'+y+'" r="'+(16+rand()*66)+'" fill="#19473d" opacity=".48"/>'
 }
 for(let i=0;i<4;i++){
  const ox=[.12,.36,.64,.34][i]*w,oy=[.35,.15,.18,.85][i]*h
  blocks+='<g transform="translate('+ox+' '+oy+') rotate('+[-8,-17,12,-15][i]+')">'
  for(let j=-6;j<=5;j++)for(let q=-5;q<5;q++){
   if(Math.hypot(j,q)>4.7+rand()||rand()<.08)continue
   let u=j*32,v=q*28
   blocks+='<rect x="'+u+'" y="'+v+'" width="28" height="24" rx="2" fill="'+(rand()<.13?'#275347':'#233e47')+'" stroke="#2d4b55" stroke-width=".7"/>'
   for(let m=0;m<3;m++)blocks+='<rect x="'+(u+3+m*8)+'" y="'+(v+3)+'" width="6" height="'+(7+rand()*11)+'" fill="#2f505a" opacity=".75"/>'
  }
  blocks+='</g>'
 }
 let water='M'+xy(4200,180)+' C'+xy(2880,-80)+' '+xy(2610,335)+' '+xy(2395,261)+' C'+xy(2180,180)+' '+xy(2150,320)+' '+xy(2104,484)+' C'+xy(2030,745)+' '+xy(1020,-670)+' '+xy(-620,660)
 let river='<path d="'+water+'" fill="none" stroke="#1b4961" stroke-width="26"/><path d="'+water+'" fill="none" stroke="#3887a3" opacity=".34" stroke-width="21"/>'
 road='<path d="'+trail(0,LEN)+'" fill="none" stroke="#0b1d25" stroke-width="15"/>'
 for(let i=0;i<6;i++){
  const a=stages[i].start,b=stages[i+1]?.start||LEN
  road+='<path d="'+trail(a,b)+'" fill="none" stroke="'+colors[i]+'" stroke-width="7" stroke-linecap="round"/>'
  let s=[220,920,1750,3170,5010,5990][i]
  let [x,y]=p(s)
  dots+='<circle cx="'+x+'" cy="'+y+'" r="16.5" stroke="#10222c" stroke-width="3" fill="'+colors[i]+'"/><text x="'+x+'" y="'+(y+6)+'" fill="#071b24" font-family="Arial" font-weight="bold" text-anchor="middle" font-size="17">'+(i+1)+'</text>'
  let [dx,dy]=[[23,6],[6,40],[4,-27],[-14,34],[23,6],[-25,-22]][i]
  if(!small)labels+='<text x="'+(x+dx)+'" y="'+(y+dy)+'" font-size="17" fill="#fff" stroke="#142931" stroke-width="4" paint-order="stroke" text-anchor="'+(i===0||i===4?'start':i===3||i===5?'end':'middle')+'">'+stages[i].road+'</text>'
 }
 for(let i=0;i<2;i++){
  let [x,y]=p(i*LEN)
  dots+='<circle cx="'+x+'" cy="'+y+'" r="9" fill="#10212a" stroke="#fff" stroke-width="4"/><text x="'+(x+(i?-20:18))+'" y="'+(y+7)+'" text-anchor="'+(i?'end':'start')+'" font-size="18" font-weight="bold" stroke="#142931" stroke-width="4" paint-order="stroke" fill="#fff">'+(i?'接人点':'出发')+'</text>'
 }
 for(const row of list){
  const [x,y]=p(row.s)
  road+='<circle cx="'+x+'" cy="'+y+'" r="2" fill="#142831"/>'
 }
 const az='<g transform="translate('+(w-50)+',55)"><text x="0" y="-20" fill="#c8e1eb" text-anchor="middle" font-size="13">N</text><path d="M0 -10L-8 12 0 8 8 12Z" fill="#9cc4d1"/></g>'
 return {p,html:'<svg viewBox="0 0 '+w+' '+h+'" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="明珠路综合训练六段连续路线"><rect width="100%" height="100%" fill="#162f37"/>'+land+blocks+river+road+dots+labels+az+'</svg>'}
}
