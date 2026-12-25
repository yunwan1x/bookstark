// The platform, approach and train use one frame. Local +z follows the train,
// x=0 is the occupied track and y=0 is the finished platform surface.
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {hubFinish,pivot} from '../landmarks/hub-kit.js';
import {southTrain,railShift,coachFloor} from '../landmarks/south/south-rail.js';
import {noses} from '../world/transport-profiles.js';

const pi=Math.PI, ivory='#eeeee7',nickel='#9ba7a8',coal='#44494a',yellow='#efa637',blue='#123c75',jade='#066054';
const stationStyle=name=>name==='合肥南站'?'south':name==='合肥西站'?'west':'local';
const code=name=>({合肥南站:'Hefeinan',合肥西站:'Hefeixi',肥西站:'Feixi',蜀山东站:'Shushandong',合肥站:'Hefei'})[name];
function signArt(name,sub,background,led=false){
 return (g,W,H)=>{
  g.fillStyle='#19242e';g.fillRect(0,0,W,H);
  g.fillStyle=background;g.fillRect(4,4,W-8,H-8);
  g.textAlign='center';g.textBaseline='middle';
  const line=(s,size,h,color)=>{
   g.fillStyle=color;g.font='bold '+Math.floor(size*H)+'px sans-serif';g.fillText(s,W/2,H*h,W*.936);
  };
  line(name,sub?.442:.617,sub?.343:.50,led?'#ffd865':'#fcfff6');
  if(sub)line(sub,.23,.766,led?'#79e99b':'#ebf6ff');
  if(led){
   g.fillStyle='rgba(8,16,20,.28)';
   for(let y=1;y<H;y+=3)g.fillRect(1,y,W-2,1);
  }
 };
}
// A yard's original fixed painters are closures over immutable text and ink.
// These placements run synchronously within one kit build. Preserve every
// separate face/texture/material and only reuse the exact same painter and
// pixel dimensions; no dynamic or repaintable board enters this cache.
const fixedYardSampling=['mapping','channel','wrapS','wrapT','wrapR','magFilter','minFilter','anisotropy',
 'internalFormat','format','type','normalized','generateMipmaps','mipmapsAutoUpdate','premultiplyAlpha','flipY',
 'unpackAlignment','colorSpace','matrixAutoUpdate','rotation','compareFunction'];
function fixedYardFaces(k,root){
 const byPainter=new WeakMap();
 const state=map=>[...fixedYardSampling.map(field=>map[field]),...map.offset.toArray(),
  ...map.repeat.toArray(),...map.center.toArray(),...map.matrix.toArray()];
 const fresh=(map,w,h)=>map?.isCanvasTexture&&
  (map.source?.isTextureSource===true||map.source?.isSource)&&
  map.version===1&&map.source.version===1&&map.source.dataReady&&!map.onUpdate&&!map.mipmaps.length&&
  map.source.data===map.image&&map.image.width===w&&map.image.height===h;
 function face(x,y,z,w,h,draw,angle=0,lit=false,resolution=768){
  const height=Math.max(128,Math.round(resolution*h/w)),key=JSON.stringify([resolution,height,lit]);
  const first=byPainter.get(draw)?.get(key);
  if(first&&first.map.source===first.source&&fresh(first.map,resolution,height)&&
    state(first.map).every((value,i)=>Object.is(value,first.state[i]))&&
    k.staticFaceFromSource(x,y,z,w,h,first.source,angle,lit,resolution))return;
  // A false preflight leaves the old independent drawing path intact.
  // Do not swallow errors: a failed placement may already have registered work.
  k.face(x,y,z,w,h,draw,angle,lit,resolution,true);
  const map=root.children.at(-1)?.material?.map;
  if(!first&&fresh(map,resolution,height)){
   let sizes=byPainter.get(draw);
   if(!sizes){sizes=new Map();byPainter.set(draw,sizes);}
   sizes.set(key,{map,source:map.source,state:state(map)});
  }
 }
 return {...k,face};
}
function suspended(k,x,z,y,top,width,height,art,both=true){
 for(const a of [-1,1])k.box(x+a*width*.344,(top+y)/2,z,.054,top-y,.058,coal);
 k.box(x,y,z,width+.08,height+.078,.174,'#23303a');
 for(const s of both?[-1,1]:[1])k.face(x,y,z+s*.092,width,height,art,s<0?pi:0,true,width>3?640:320);
}
function stationSigns(k,x,z,floor,name,number,service,west){
 const eng=code(name);
 const ink=west?jade:blue;
 const title=signArt([...name].join(' '),eng?eng+' Railway Station':'Railway Station',ink);
 const area=signArt(number,'站台  Platform',ink);
 const exit=signArt('↑  出站 换乘','Exit   /   Transfer',jade);
 const board=signArt(service+'   '+name+'往返','请在黄线内候车    •    注意站台间隙','#131c22',true);
 for(const sign of [-1,1]){
  const p=z+sign*13.2;
  suspended(k,x,p,floor+3.53,floor+6.22,4.53,.944,title);
  suspended(k,x+3.33,p,floor+3.53,floor+6.22,1.51,1.09,area);
  suspended(k,x+.85,z+sign*34,floor+3.55,floor+6.18,6.02,1.04,board);
  suspended(k,x+.164,z+sign*62,floor+3.57,floor+6.62,4.62,.85,exit);
  suspended(k,x,z+sign*104,floor+3.61,floor+6.6,4.51,.96,title);
 }
}
function lattice(k,x1,z1,x2,z2,h,rise,bays,thin=false){
 const dx=(x2-x1)/bays,dz=(z2-z1)/bays;
 const w=thin?.118:.155,color=thin&&rise<1?'#6e777c':ivory;
 for(const y of [h,h+rise])k.rod(x1,y,z1,x2,y,z2,w,color);
 for(let i=0;i<bays;i++){
  const x=x1+i*dx,z=z1+i*dz;
  k.rod(x,h,z,x+.5*dx,h+rise,z+.5*dz,w*.77,color);
  k.rod(x+.5*dx,h+rise,z+.5*dz,x+dx,h,z+dz,w*.77,color);
 }
}
// The high station bridge is solid. Beyond its ends, the canopies sit over
// the platform axes only, leaving long continuous daylight slots over the rails.
export function canopy(T,k,x,y,z,bay,length,name,{bridge=0,close=false,posts}={}){
 const style=stationStyle(name),south=style==='south',west=style==='west';
 const height=y+(south?7.91:7.38),light=interiorLight(T);
 const sheet=interiorFinish(T,'soffitMetal'),steps=Math.max(1,Math.round(length/25)),step=length/steps;
 const slot=south?2.54:west?1.84:3.76;
 const span=bay-slot,edge=span*.5;
 for(let i=0;i<steps;i++){
  const Z=z+(i+.5-steps/2)*step;
  const under=Math.abs(Z)<bridge;
  const roof=under?y+6.64:height;
  const col=under||west;
  if(col)k.box(x,(roof+y)/2,Z,.886,roof-y,.856,'#d0d4d1');
  else k.cyl(x,(roof+y)/2,Z,.678,roof-y,.678,'#e3e7e4');
  k.box(x,y+.293,Z,col?.94:.75,.586,col?.91:.75,'#89969a');
  posts?.(x,Z,col?.72:.62);
  if(under){
   k.finishBox(sheet,x,roof+.046,Z,bay+.012,.21,step+.011,'#abb3af');
   k.box(x,roof-.38,Z,bay,.72,1.153,'#afb8b5');
   for(const a of [-1,1]){
    k.box(x+bay*.286*a,roof-.296,Z,.65,.54,step+.018,'#a8b2b1');
    if(close)for(let j=-2;j<=2;j++)k.box(x+a*bay*.25,roof-.104,Z+j*step/5,bay*.5,.14,.142,'#c2c7c4');
   }
  }else{
   k.finishBox(sheet,x,roof,Z,span,.154,step+.02,ivory);
   k.box(x,roof+.144,Z,.394,.163,step+.016,'#9faeae');
   if(south){
    lattice(k,x-edge,Z,x+edge,Z,roof-1.46,1.32,8);
    if(close)lattice(k,x-edge,Z-step*.5,x+edge,Z-step*.5,roof-1.46,1.32,8);
   }else{
    k.box(x,roof-.424,Z,span,.746,.68,'#d3dada');
    k.box(x,roof-.779,Z,span,.091,.88,ivory);
   }
   for(const a of [-1,1]){
    k.box(x+edge*a,roof-.19,Z,.194,.5,step+.03,'#d9dfdf');
    if(south&&close)lattice(k,x+edge*.868*a,Z-step/2,x+edge*.868*a,Z+step/2,roof-1.41,1.25,7,true);
    if(close)for(let n=1;n<=6;n++)k.box(x+edge*a*n/7,roof-.126,Z,.062,.132,step,'#a4b0b1');
    k.box(x+edge*.988*a,roof-.46,Z,.168,.086,step,'#879694');
   }
  }
  for(const a of [-1,1]){
   k.box(x+3.38*a,roof-.966,Z,.168,.125,step,'#818b8b');
   for(const j of [-1,1]){
    k.finishBox(light,x+3.38*a,roof-1.052,Z+j*step*.25,.178,.069,step*.419,'#fff9da');
    if(close)k.box(x+3.38*a,roof-.496,Z+j*step*.24,.058,1.015,.048,'#879492');
   }
  }
 }
}
// Independent overhead equipment in the uncovered approaches. Avoid placing
// another mast on the running line at the high-speed platform edge.
export function headspan(k,x,y,z,width){
 const h=y+8.06;
 for(const s of [-1,1]){
  k.box(x+s*width/2,y+4.07,z,.24,8.14,.291,nickel);
  k.box(x+s*width/2,y+.42,z,.67,.86,.694,'#adaca4');
 }
 lattice(k,x-width/2,z,x+width/2,z,h,.837,Math.ceil(width/3.16),true);
}
function suspension(k,x,y,z,sign){
 k.rod(x+sign*2.14,y+7.23,z,x-.51*sign,y+6.77,z,.061,coal);
 k.rod(x+sign*2.14,y+6.10,z,x-.34*sign,y+6.74,z,.055,coal);
 k.box(x+sign*2.14,y+6.98,z,.1,2.18,.1,'#697476');
 k.cyl(x+sign*1.67,y+7.144,z,.171,.456,.171,'#455553',pi/2,pi/2);
 k.box(x,y+6.365,z,.033,.806,.036,coal);
}
function permanentWay(T,k,x,y,limit,close,parity){
 const top=y-coachFloor,H=top-.206;
 const steel=interiorFinish(T,'steel'),width=close?2.94:3.28;
 k.finishBox(hubFinish(T,'deck'),x,H-.177,0,4.68,.283,2*limit,'#8e877a');
 k.box(x,H-.051,0,width,.087,2*limit,'#88827a');
 const count=close?Math.floor(limit/.655):Math.floor(limit/1.32);
 for(let j=-count;j<count;j++){
  const z=limit*j/count;
  k.box(x,H+.018,z,2.59,.111,.247,j%3===0?'#9e9a91':'#b4b1a7');
  if(close&&Math.abs(z)<44)for(const a of [-1,1])k.box(x+.72*a,H+.084,z,.331,.073,.202,'#484744');
 }
 for(const a of [-1,1]){
  k.box(x+.7175*a,H+.133,0,.079,.133,2*limit,'#765d4c');
  k.finishBox(steel,x+.7175*a,top-.018,0,.093,.044,2*limit,'#b8c1c1');
  k.box(x+a*1.755,H+.118,0,.23,.226,2*limit,'#acaa9e');
 }
 k.box(x,top+5.968,0,.046,.043,limit*2,'#473e36');
 k.box(x,top+6.786,0,.039,.038,limit*2,'#534f46');
 for(let j=-5;j<=5;j++){
  suspension(k,x,top,j*48,parity);
  if(close)for(const n of [-2,-1,1,2])k.box(x,top+6.36,j*48+n*9.6,.019,.816,.022,coal);
 }
}

// Only draw a crossover in the open lead beyond two parallel platforms.
// It does not change the route graph used by the scheduled train.
export function crossover(k,x,y,z,direction=1,across=5){
 const L=53*direction;
 const at=t=>x+across*t*t*(3-2*t);
 for(let i=0;i<17;i++){
  const a=at(i/17),b=at((i+1)/17),dx=b-a,dz=L/17;
  for(const s of [-1,1])k.box((a+b)/2+.7175*s,y-.048,z+dz*(i+.5),.109,.125,Math.hypot(dx,dz)+.022,'#837262',Math.atan2(dx,dz));
  for(const f of [.2,.6])k.box(a+dx*f,y-.143,z+dz*(i+f),2.37,.119,.261,'#aaa497');
 }
}
function mastSignal(T,k,x,z,n){
 const h=1.52;
 k.box(x,-.86,z,.46,1.43,.49,'#b6b1a7');
 k.cyl(x,.52,z,.123,2.27,.123,nickel);
 k.box(x,h,z,.48,1.39,.217,'#293234');
 for(let i=0;i<3;i++){
  const y=h+.396-i*.396;
  k.box(x,y+.14,z,.312,.051,.437,'#222c2f');
  k.cyl(x,y,z,.247,.34,.247,'#172226',0,pi/2);
  if(i===n)k.finishBox(interiorLight(T),x,y,z,.146,.145,.357,n?'#ff6143':'#a5ffb3');
 }
}
function edge(T,k,x,z,length,side,near){
 k.box(x,.009,z,.212,.036,length,'#e5e3d9');
 k.box(x+side*.334,.016,z,.069,.021,length,'#a6a7a1');
 k.finishBox(interiorFinish(T,'tactile'),x+side*.716,.021,z,.574,.036,length,yellow);
 k.box(x+side*1.094,.015,z,.103,.026,length,'#ebad39');
 if(!near)return;
 for(let j=-60;j<=60;j++){
  k.box(x+side*.72,.043,j,.57,.008,.013,'#ba8030');
  if(j%2===0)k.box(x+side*.02,.031,j,.068,.008,.43,'#ad6055');
 }
}
function queueLine(k,x,z,n){
 for(const a of [-1,1]){
  const Z=z+a*1.46;
  k.box(x,.028,Z,1.73,.013,.045,'#258298');
  for(const b of [-1,1])k.box(x+.73,.028,Z+b*.106,.388,.014,.047,'#258298',-.58*b);
 }
 k.box(x,.029,z,1.19,.023,1.63,ivory);
 k.box(x,.045,z,1.122,.018,1.56,blue);
 // Embossed carriage digit. The colour strip remains visible from both ends.
 const bits=n===1?[1,2]:[0,1,6,4,3];
 for(const i of bits){
  const [dx,dz]=[[.35,0],[.18,.228],[-.18,.228],[-.35,0],[-.18,-.228],[.18,-.228],[0,0]][i];
  const flat=i===0||i===3||i===6;
  k.box(x+dx,.059,z+dz,flat?.081:.391,.012,flat?.516:.081,ivory);
 }
}
function backScene(k,h){
 for(let i=-7;i<=7;i++){
  const x=i*12.86,y=h+3+(i*i+27)%14;
  for(const d of [-1,1]){
   k.box(x,y*.5,d*297,11.4,y,8,'#abbec6');
   for(let j=2;j<y;j+=3.68)k.box(x,j,d*292.81,10.8,1.32,.56,'#91a8b8');
  }
  if(i<6){
   const u=-69-(i%3)*3,Z=x*2.6;
   k.box(u,y*.47,Z,14.4,y*.94,22.6,'#bec6c6');
   for(let j=2;j<y*.93;j+=3.4)k.box(u+7.22,j,Z,.34,1.76,21.6,'#849ca8');
  }
  k.box(86,y*.5,2*x,15,y,23,'#adbdc2');
  for(let j=2;j<y;j+=3.68)k.box(78.4,j,2*x,.47,1.32,21,'#95a8b4');
 }
}
// Create on first access to the platform. Hall visits never construct a yard.
export function platformScene(v,{name,service,number,doors,level,trackZ=0,passenger=true}){
 const {T}=v,south=name==='合肥南站',west=name==='合肥西站',style=stationStyle(name);
 const root=pivot(T,v.root,name+' · 站台与到发线',0,level,trackZ,south?pi/2:0);
 const k=v.kit(root),signs=passenger?fixedYardFaces(k,root):k,posts=[],length=390;
 const surf=interiorFinish(T,'railGranite'),light=interiorLight(T);
 const pitch=21,axis=-8,low=-1.82,depth=south?17.32:12.36;
 const floor=(left,right,z,l)=>{
  const x=(right+left)/2,w=right-left;
  k.box(x,-.821,z,w,1.55,l,'#9a9993');
  k.finishBox(surf,x,-.044,z,w,.088,l,south?'#c8ccc6':'#d2d4ce');
 };
 const own=low-depth/2;
 if(south){
  // The centre floor has a real cut-out to the B1 stairs in south-concourse.
  for(const a of [-1,1])floor(low-depth,low,a*(length/4+15.875),length/2-31.75);
  k.box(low-.37,-.807,0,.74,1.216,63.5,'#9d9a95');
 }else floor(low-depth,low,0,length);
 edge(T,k,low-.10,0,length,-1,true);
 if(!south)edge(T,k,low-depth+.10,0,length,1,true);
 for(let i=-46;i<=46;i++){
  k.box(own+(south?1.5:0),.009,i*1.21,south?depth-3.09:depth-.15,.011,.013,'#b2b8b3');
 }
 for(let i=1;i<=10;i++)k.box(low-1.21*i,.009,0,.011,.011,162,'#afb5b0');
 for(const [i,z] of doors.entries())queueLine(k,-3.77,z,i+1);
 if(passenger){
  canopy(T,k,own,0,0,south?25.3:pitch,length,name,{bridge:west?67:0,close:true,posts:(x,z,r)=>posts.push([x,z,r])});
  stationSigns(signs,axis+1.84,0,0,name,number,service,west);
  for(const a of [-1,1]){
   k.box(own,1.12,a*(length/2-1),depth-.47,.101,.08,nickel);
   for(let j=-4;j<=4;j++)k.box(own+j*1.4,.56,a*(length/2-1),.069,1.14,.069,nickel);
  }
 }
 if(passenger){
  // Column-side equipment leaves both boarding queues clear.
  const sorting=signArt('可回收     其他','Recycling    Other','#006a6a');
  for(const d of [-1,1])for(const offset of [13.49,61.98,110.9]){
   const Z=d*offset;
   k.box(own,.474,Z,1.22,.93,.567,'#acb7b5');
   k.box(own,.96,Z,1.25,.104,.604,'#576569');
   for(const s of [-1,1]){
    k.box(own+s*.28,.679,Z,.453,.184,.585,'#243235');
    k.box(own+s*.28,.324,Z,.475,.43,.584,s>0?'#586971':'#256976');
   }
   signs.face(own,.4,Z+d*.295,.94,.232,sorting,d<0?pi:0,true,256);
   posts.push([own,Z,.84]);
  }
 }
 if(!south){
  // Balustrades mark the walk back to the station concourse.
  for(const b of [-1,1]){
   k.box(-10+1.65*b,.56,-13,.096,1.12,9,'#86aabc');
   k.box(-10+1.65*b,1.146,-13,.113,.081,9,'#435a65');
  }
  k.box(-10,.028,-8.33,3.46,.034,.404,yellow);
  suspended(signs,-10,-8.67,3.13,6.34,3.9,.76,signArt('↑  返回候车厅','Waiting Hall',jade));
 }
 // One island serves each pair of neighbouring running lines.
 for(const b of (south?[0,1,2]:[-2,0,1,2])){
  const x=13+b*pitch,near=b===0||b===-2;
  floor(x-depthPeer/2,x+depthPeer/2,0,length);
  edge(T,k,x-depthPeer/2+.12,0,length,1,near);
  edge(T,k,x+depthPeer/2-.12,0,length,-1,false);
  if(passenger){
   canopy(T,k,x,0,0,pitch,length,name,{bridge:west?67:0,close:near});
   if(near){
    for(const s of [-1,1]){
     k.face(x-depthPeer/2+2.24,3.31,22*s,5.41,.938,signArt(name,code(name),west?jade:blue),-pi/2,true,512);
     for(const a of [-1,1])k.box(x-depthPeer/2+2.24,4.81,22*s+a*1.8,.071,2.98,.068,nickel);
    }
   }
  }
 }
 k.box(0,-1.965,0,235,.28,618,'#817f77');
 for(const x of [0,5,21,26,42,47,63,...(south?[]:[-16,-21,-37,-42])]){
  permanentWay(T,k,x,0,268,Math.abs(x)<22,x%pitch===0?1:-1);
  if(x<=26)for(const sign of [-1,1])mastSignal(T,k,x+1.88,190*sign,x===0?0:2);
 }
 for(const a of [-1,1]){
  crossover(k,0,-coachFloor,a*202,a);
  crossover(k,21,-coachFloor,a*202,a);
  for(const d of [200,240,266]){
   if(!south)headspan(k,-25.5,-coachFloor,a*d,43);
   headspan(k,south?8:18.5,-coachFloor,a*d,south?66:45);
   headspan(k,55,-coachFloor,a*d,28);
  }
 }
 backScene(k,5);
 // Contact strips across the concrete undercroft and daylight at its ends.
 if(west)for(const side of [-1,1]){
  k.box(19,6.857,side*61.5,76,.52,.745,'#b3b8b8');
  k.finishBox(light,own,5.91,side*10,.214,.071,18.09,'#fffadd');
 }
 const passing=passenger&&style!=='local'?southTrain(T,v.materials,root,5,1,noses[west?2:1]):null;
 if(passing){
  const layover=southTrain(T,v.materials,root,5,1,noses[west?1:2]);
  layover.root.position.set(west?-21:26,-coachFloor,-58);
  layover.root.rotation.y=pi;
  passing.root.rotation.y=pi;
  passing.root.position.set(21,-coachFloor,-42);
 }
 v.finish();v.camera.far=Math.max(345,v.camera.far);v.camera.updateProjectionMatrix();
 return {free(x,z){
  if(!south&&z<-8.36&&z>-17.73&&Math.abs(x+10)<1.93)return false;
  return posts.every(([u,w,r])=>Math.abs(x-u)>r||Math.abs(z-w)>r);
 },update(show,t){
  root.visible=show;
  if(!show||!passing)return;
  const q=railShift(t+33);
  passing.root.position.z=-46-q.offset;
  passing.root.visible=q.visible;
  passing.door(q.door);
 }};
}
const depthPeer=12.36;
