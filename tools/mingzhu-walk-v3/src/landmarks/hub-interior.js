import {interiorFinish} from '../buildings/interior-finishes.js';
import {actor,walk,seatActor} from '../gameplay/daily-life.js';
import {hubFinish,panel,pivot,steel,cloud,charcoal,ocean} from './hub-kit.js';
import {suitcase} from '../airport/airport-boarding.js';

export function concourse(v,{width,depth,y=0,rise=15,color=ocean,doors=[0],title,custom=false,exitBoard}){
 const {T}=v,k=v.kit(),glass=hubFinish(T,'glass'),floor=interiorFinish(T,'railGranite');
 const upholstery=interiorFinish(T,'perforatedSeat'),ceiling=interiorFinish(T,'acoustic'),metal=interiorFinish(T,'steel');
 const bounds=[],seats=[],D=depth/2,W=width/2;
 const block=(x,z,w,d,level=y)=>bounds.push([x-w/2-.29,x+w/2+.29,z-d/2-.29,z+d/2+.29,level]);
 function bench(x,z,angle,tint=color){
  const t=Math.cos(angle);
  k.box(x,y+.298,z,4.15,.11,.27,steel);
  for(let i=-2;i<=2;i++){
   const u=x+.78*i;
   k.finishBox(upholstery,u,y+.446,z,.75,.118,.59,tint);
   k.finishBox(upholstery,u,y+.784,z-t*.28,.745,.678,.095,tint,0,-t*.106);
   k.box(u-.37,y+.64,z,.043,.054,.56,steel);
   seats.push({x:u,z,angle});
  }
  for(const u of [-1.43,1.43])k.box(x+u,y+.174,z,.24,.35,.67,steel);
  block(x,z,4.22,.83);
 }
 for(let i=0;i<Math.ceil(width/8);i++){
  const x=-W+(i+.5)*width/Math.ceil(width/8),w=width/Math.ceil(width/8);
  for(let j=0;j<6;j++)k.finishBox(floor,x,y-.094,-D+(j+.5)*depth/6,w+.018,.19,depth/6+.005,cloud);
  k.finishBox(glass,x,y+rise*.49,-D,w,rise,.28,steel);
  for(const sign of [-1,1]){
   k.box(x-w/2,y+rise/2,D*sign,.176,rise,.24,steel);
   for(let j=1;j<4;j++)k.box(x,y+rise*j/4,D*sign,w,.109,.26,steel);
  }
  if(custom)continue;
  const height=rise+1.62*Math.cos(x/9);
  for(let j=0;j<10;j++){
   const z=-D+(j+.5)*depth/10,h=height+1.13*Math.cos(z/5);
   k.finishBox(ceiling,x,y+h,z,w+.03,.48,depth/10+.12,j%3===1?'#c3dbe3':cloud);
   for(let s=-1;s<=1;s++)k.box(x+s*w*.319,y+h-.34,z,.15,.4,depth/10,'#be9876');
   if(j%2===0)k.box(x,y+h-.51,z,.37,.102,depth/10-.57,'#fffbe1');
  }
  if(i%3===1&&!doors.some(door=>Math.abs(door-x)<4)){
   for(const side of [-1,1]){
    const z=side*D*.717;
    k.cyl(x,y+height*.42,z,.36,height*.84,.59,steel);
    for(const a of [-1,1])for(const b of [-1,1])k.rod(x,y+height*.638,z,x+a*3.96,y+height-.29,z+b*3.96,.175,cloud);
    block(x,z,.83,.83);
   }
  }
 }
 for(const t of [-1,1])k.finishBox(glass,W*t,y+rise/2,0,.32,rise+2,depth,cloud);
 for(const x of doors){
  k.box(x,y+2.42,-D+.3,10,4.86,.65,charcoal);
  for(let i=-2;i<=2;i++)k.finishBox(glass,x+i*1.83,y+1.99,-D+.682,1.74,3.86,.058,cloud);
  k.face(x,y+4.37,-D+.68,8,.88,exitBoard??panel('↓  出口   EXIT     地面交通  ･  出租车','',color),0,true,512);
  k.box(x,y+.016,-D+3,.34,.02,6,'#d0a04d');
 }
 k.face(0,y+rise*.54,-D+.49,24,2.92,panel(title,'TRANSPORT   ·   EXIT',color),0,true,768);
 function board(x,z,text,caption,dir=Math.PI,w=8,bg=color){
  const h=y+4.16;
  k.box(x,h,z,w+.12,1.37,.18,bg);
  for(const offset of [-.41,.41])k.cyl(x+w*offset,y+rise/2+2.11,z,.044,rise-4.14,.044,charcoal);
  k.face(x,h,z+Math.cos(dir)*.10,w,1.32,panel(text,caption,bg),dir,true,512);
 }
 // Shared waiting-room stock, including serial ticket positions and kiosks.
 function counter(x,z,i,name,subtitle,bg=color){
  k.finishBox(metal,x,y+.58,z,3.4,1.16,1.07,bg);k.finishBox(floor,x,y+1.19,z,3.5,.109,1.2,white);
  k.box(x+.66,y+1.44,z-.23,.75,.48,.113,charcoal);
  k.box(x-1.92,y+.17,z,.55,.36,1.72,'#45525a');
  k.box(x,y+2.62,z+.41,3.66,.97,.14,charcoal);
  k.face(x,y+2.62,z+.331,3.55,.91,panel(name,subtitle,bg),Math.PI,true,448);
  for(const sign of [-1,1])for(const u of [1.5,3.78]){
   k.cyl(x+1.42*sign,y+.49,z-u,.054,.99,.054,steel);
   k.cyl(x+1.42*sign,y+.046,z-u,.196,.08,.196,charcoal);
   if(u===1.5)k.box(x+1.42*sign,y+.88,z-2.64,.025,.076,2.28,bg);
  }
  block(x,z,4.2,1.33);
 }
 const white=cloud;
 return {k,bounds,seats,bench,board,counter,block,free(X,Z,Y=y){
  return Math.abs(X)<W-.47&&Math.abs(Z)<D-.86&&!bounds.some(([l,r,b,t,h])=>Math.abs(h-Y)<.55&&X>l&&X<r&&Z>b&&Z<t);
 }};
}
export function hallPeople(v,makePerson,y,lanes,seats,max=24){
 const group=pivot(v.T,v.root,'旅客 · 排队、行走和候乘');
 const people=Array.from({length:max},(_,i)=>{
  const a=actor({seated:makePerson},group,i%4);
  const bag=pivot(v.T,group,'随身行李');
  suitcase(v.kit(bag),0,0,0,['#c48246','#37627a','#9e5140','#344249'][i%4],true);
  return {a,bag};
 });
 function update(p,t){
  const near=[];
  for(const l of lanes){
   if((l.level??y)!==p.y)continue;
   const count=typeof l.count==='function'?l.count(t):l.count;
   for(let i=0;i<count;i++){
    const q=l.pose(t,i),d=Math.hypot(p.x-q.x,p.z-q.z);
    if(d>=1.42&&d<91)near.push({y:l.level??y,...q,d,i});
   }
  }
  near.sort((a,b)=>a.d-b.d);
  let n=0;
  for(const {x,z,h,s,y:Y=y,i} of near){
   if(n>=max)break;
   const {a,bag}=people[n++];
   a.group.visible=true;walk(a,t,x,Y,z,h,s);
   bag.visible=i%3!==2;bag.position.set(x+.38*Math.cos(h)-.27*Math.sin(h),Y,z-.38*Math.sin(h)-.27*Math.cos(h));bag.rotation.y=h;
  }
  for(let i=1;p.y===y&&i<seats.length&&n<max;i+=3){
   const seat=seats[i];if(Math.hypot(seat.x-p.x,seat.z-p.z)>34)continue;
   const {a,bag}=people[n++];a.group.visible=true;bag.visible=false;
   seatActor(a,t,seat.x,seat.z,seat.angle,y+.49-.878*(a.stride??1));
  }
  for(let i=n;i<max;i++)people[i].a.group.visible=people[i].bag.visible=false;
  return n;
 }
 return update;
}
export function timetable(k,x,y,z,w,h,title,rows,angle=Math.PI){
 function draw(t){return (g,W,H)=>{
  const list=rows(t),step=H/(list.length+1.7);
  g.fillStyle='#102331';g.fillRect(0,0,W,H);
  g.fillStyle='#12597a';g.fillRect(0,0,W,step*1.34);
  g.textBaseline='middle';g.textAlign='left';g.fillStyle='#fff';g.font='bold '+Math.floor(step*.77)+'px sans-serif';g.fillText(title,W*.036,step*.68,W*.78);
  g.fillStyle='#ffe49b';g.font='bold '+Math.floor(step*.52)+'px monospace';g.fillText('模拟班次',W*.817,step*.7,W*.17);
  list.forEach(([a,b,c,d],i)=>{
   const Y=step*(1.98+i);
   if(!(i%2)){g.fillStyle='#1d3548';g.fillRect(0,Y-step*.48,W,step*.95);}
   g.font='bold '+Math.round(step*.59)+'px sans-serif';
   for(const [j,label] of [a,b,c,d].entries()){
    g.fillStyle=['#fbfaf3','#eefaff','#ffda77',/登机|检票|上客|靠泊/.test(d)?'#81edbd':'#cad9e7'][j];
    g.fillText(label,W*[.037,.31,.55,.73][j],Y,W*[.246,.216,.157,.245][j]);
   }
  });
 };}
 const repaint=k.face(x,y,z,w,h,draw(0),angle,true,896);
 let last='';
 return t=>{const key=rows(t).map(r=>r.join('')).join();if(key!==last){repaint(draw(t));last=key;}};
}
