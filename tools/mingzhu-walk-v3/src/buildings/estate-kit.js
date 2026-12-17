import {city} from '../core/city-kit.js';
import {heldPlot,estateZone,precinct,roll} from '../world/district-mods.js';

// A neighbourhood shares its finishes and planting rhythm. Different
// buildings pick compatible parts by footprint and use, never by visit order.
const estates=[
 ['巷里',['#f2ebd9','#e6dbc7','#e4d6b8'],'#ab6448','#633f30','#d3c3a6','osmanthus','brick_wall_003','concrete'],
 ['红瓦',['#e7dfd5','#efe9de','#ddc8b7'],'#924538','#734539','#d4bc99','camphor','brick_wall_005','pavers'],
 ['桂园',['#eddac0','#d6bf9d','#e5d0b0'],'#846254','#705244','#d2c5ac','osmanthus','brick_wall_003','pavers'],
 ['梧桐',['#d9cac1','#dcc3a8','#e0d7c8'],'#906049','#5b4a3c','#c4bbb0','goldenrain','brick_wall_005','asphalt'],
 ['湖岸',['#d2dede','#eceee8','#c9d3d4'],'#50687a','#354855','#b4c1c3','camphor','concrete_wall_004','asphalt'],
 ['云庭',['#ebe8df','#d4d3cb','#d9dadd'],'#66717a','#3c4951','#c7c4bc','maple','concrete_wall_004','pavers'],
 ['书院',['#eedfc9','#e0cdb3','#d8beaa'],'#984c39','#674535','#d5c8ac','ginkgo','brick_wall_003','concrete'],
 ['厂院',['#b8c6c9','#c0b3ad','#d7d7d0'],'#465763','#3a4347','#b2b1ab','camphor','concrete_wall_004','concrete'],
 ['银湾',['#e1e7e6','#c7d6db','#a9c3cd'],'#416b7b','#2a475b','#d4d3c9','camphor','concrete_wall_004','pavers'],
 ['棠里',['#e4c3aa','#d2997b','#f2dbbf'],'#9c5940','#55423e','#cab89a','ginkgo','brick_wall_005','concrete'],
 ['竹庭',['#e5e2ce','#ccc9af','#dbd1b9'],'#436151','#493e35','#cabf9c','osmanthus','brick_wall_003','pavers'],
 ['星港',['#b9c0ca','#ccc9cf','#a5b0bb'],'#365573','#2b3853','#afb6b9','maple','concrete_wall_004','asphalt'],
].map(([name,walls,accent,metal,stone,tree,brick,paving],id)=>({id,name,walls,accent,metal,stone,tree,brick,paving}));
const pools={village:[0,1,6],dense:[2,3,4,5],old:[0,1,3],home:[0,1,2,3,4,5],mixed:[0,1,2,3,4,5],hospital:[4,5],business:[4,5,3],lake:[4,5,2],park:[1,2,5],industry:[3,7],works:[6,7],school:[6,1]};
function palette(x,z){
 const zone=estateZone(x,z),block=Math.floor(x/160)*10000+Math.floor(z/160);
 const local=pools[zone]??pools.mixed,d=precinct(x,z);
 const limited=['industry','works','hospital','school'].includes(zone);
 const group=limited?local:roll(block,'local',6)===0?local:d.estates;
 return estates[city.pick(block,'estate',group)];
}
export function courtAt(x,z,pad=0){
 if(!heldPlot(x-pad,z-pad,x+pad,z+pad))return palette(x,z);
}
export function yardStreet(group,path){
 if(group!=='home'&&group!=='loop')return;
 for(let i=0;i<path.length;i++){
  const [u,v]=path[i],[a,b]=path[Math.max(i-1,0)];
  if(heldPlot(Math.min(u,a)-3,Math.min(v,b)-3,Math.max(u,a)+3,Math.max(v,b)+3))return;
 }
 return palette(...path[0]);
}
export function yardBed(x,z,group){
 if(group!==0&&group!==3||x>430&&x<820&&z>-330&&z<-20)return;
 return courtAt(x,z,2);
}
export function frontage(d){
 if(!d.zone||d.spec||d.bay||!d.width)return;
 return courtAt(d.x,d.z,Math.max(2,d.width/2));
}
export function shellStyle(ring,height,family){
 if(family<0||height<3.5)return;
 let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
 for(const [x,z] of ring){
  left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,z);bottom=Math.max(bottom,z);
 }
 if(heldPlot(left,top,right,bottom))return;
 const x=(left+right)*.5,z=(top+bottom)*.5;
 const group=palette(x,z),seed=Math.round(x*4)+'/'+Math.round(z*4);
 const home=family===0||family===1;
 const light=home?group.walls:family===2?estates[7].walls:family===4?estates[6].walls:estates[4].walls;
 const wall=parseInt(city.pick(seed,'exterior',light).slice(1),16);
 const bay=home?city.pick(seed,'bay',height<24?[2.9,3.2,3.45]:[3.15,3.45,3.72]):[0,0,5.6,3.55,3.75,2.7][family]||3.6;
 const mode=home?(height<24?1:height>=54?3:2):family===2?4:family===4?5:6;
 return {group,wall,bay,mode,seed};
}

// A hipped roof uses the surveyed eaves and places the ridge on the
// centre line. Never extrapolate a slope across a concavity or courtyard.
export function hipRoof(ring,h,look){
 // Air tiles omit the repeated first vertex. Both representations must
 // produce identical eaves and ridges when the camera changes altitude.
 if(!look||look.mode!==1||h<6.5||h>22||(ring.length!==4&&ring.length!==5))return;
 if(ring.length===5&&(ring[0][0]!==ring[4][0]||ring[0][1]!==ring[4][1]))return;
 const {id}=look.group;
 const village=id===10;
 if(id>1&&!village&&city.pick(look.seed,'pitch',[0,1,2]))return;
 let sign=0,short=Infinity,long=0,index=0;
 for(let j=0;j<4;j++){
  const [a,b]=ring[j],[c,d]=ring[(j+1)%4],[e,f]=ring[(j+2)%4];
  const len=Math.hypot(c-a,d-b),side=Math.hypot(e-c,f-d);
  const cross=(c-a)*(f-d)-(d-b)*(e-c);
  if(len<5||cross*sign<0||Math.abs(cross)<.89*len*side)return;
  sign=cross;short=Math.min(short,len);
  if(len>long){long=len;index=j;}
 }
 if(short>22||long>96)return;
 const base=h-Math.min(short*.185,h*.18,2.65),f=Math.min(.44,.42*short/long);
 const [A,B,C,D]=[0,1,2,3].map(j=>{const [x,z]=ring[(j+index)%4];return [x,base,z];});
 const point=t=>[(A[0]+D[0])*.5*(1-t)+(B[0]+C[0])*.5*t,h,(A[2]+D[2])*.5*(1-t)+(B[2]+C[2])*.5*t];
 const U=point(f),V=point(1-f);
 const slopes=[[A,B,V],[A,V,U],[B,C,V],[C,D,U],[C,U,V],[D,A,U]];
 if(sign>0)for(const face of slopes)face.reverse();
 const color=city.pick(look.seed,'tile-roof',village||id===0?[0x4a4745,0x4d5151,0x635b52]:id<2?[0x904636,0xa14e3a,0x9c5841]:[0x675b53,0x525d66,0x7a564a]);
 return {slopes,base,color};
}

// Use the same filtered recesses on the two street renderers. The integer
// part of the existing per-wall seed carries the architecture family.
export const estateRelief=`
vec3 estateDetail(vec3 base,vec2 uv,vec2 px,float style,float lodMix){
 if(style<.5||lodMix<.01)return base;
 vec2 p=fract(uv);
 float bay=mod(floor(uv.x),3.);
 float sill=1.-smoothstep(.065,.085+px.y,abs(p.y-.132));
 float rim=1.-smoothstep(.018,.035+px.y,abs(p.y-.221));
 float mullion=1.-smoothstep(.024,.044+px.x,min(p.x,1.-p.x));
 float fade=lodMix*(1.-smoothstep(.038,.21,max(px.x,px.y)));
 vec3 col=base;
 if(style<3.5){
  float inset=step(1.,floor(uv.y))*step(bay,style<1.5?.5:1.1);
  float glass=smoothstep(.16,.23+px.y,p.y)*(1.-smoothstep(.76,.84+px.y,p.y));
  float stripe=mullion*step(1.,bay);
  col*=1.-inset*glass*.21+stripe*.19;
  vec3 panel=style<1.5?vec3(.31,.17,.125):style<2.5?vec3(.45,.37,.26):vec3(.11,.185,.23);
  col=mix(col,panel,inset*sill*.58);
  col*=1.+rim*(inset*.30+.09);
  if(style>2.5)col=mix(col,panel,.27*stripe);
 }else{
  float fin=style<4.5?.16:style<5.5?.26:.38;
  col=mix(col,vec3(.113,.145,.165),mullion*fin);
  col*=1.+rim*.17-sill*(style<4.5?.09:.19);
 }
 return mix(base,col,fade);
}
`;
