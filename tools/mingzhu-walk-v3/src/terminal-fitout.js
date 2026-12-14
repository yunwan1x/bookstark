import {hubFinish,panel,pivot,cloud,steel,charcoal} from './hub-kit.js';
import {interiorFinish} from './interior-finishes.js';
import {suitcase} from './airport-boarding.js';
import {timetable} from './hub-interior.js';
import {levels,front,fingers,xy} from './terminal-plan.js';
import {airlineEmblem} from './airport-aircraft.js';

const pi=Math.PI,blue='#103554',gold='#ffc85f',green='#127061',brass='#ae8151',Y=levels[1],Z=levels[2];
const colors=[green,blue,'#86442d'];
export const floors=['到达与行李','登机与中转','出发与值机'];
export const lifts=[[-30,-59],[30,-59],[11,-132],[-69,-96],[69,-96]];
export const claims=[-89,-34,34,89];
export const stores=['云端咖啡','庐州茶馆','徽州伴手礼','空港书店','旅行便利','贵宾休息室'];
export function fittings(v,plan,gates){
 const {T}=v,k=v.kit(),glass=hubFinish(T,'glass'),marble=interiorFinish(T,'polishedLobbyStone');
 const metal=interiorFinish(T,'steel'),upholstery=interiorFinish(T,'seatVinyl');
 const conveyor=interiorFinish(T,'conveyorRubber'),counter=interiorFinish(T,'laminate');
 const lanes=[],seats=[],blocks=[],belts=[],panels=[],counters=[],shops=[],security=[];
 function block(x,z,w,d,y){blocks.push({x,z,w:w/2+.24,d:d/2+.24,y});}
 function sign(x,y,z,width,title,sub='',tint=blue,angle=pi){
  k.box(x,y,z,width+.18,1.84,.24,charcoal,angle);
  k.face(x+.131*Math.sin(angle),y,z+.131*Math.cos(angle),width,1.73,panel(title,sub,tint),angle,true,640);
 }
 function bench(x,z,a,y,tint){
  const local=(u,t)=>[x+u*Math.cos(a)+t*Math.sin(a),z-u*Math.sin(a)+t*Math.cos(a)];
  for(let j=-2;j<=2;j++){
   const [u,w]=local(j*.82,0);
   k.finishBox(upholstery,u,y+.46,w,.76,.14,.64,tint,a);
   const [X,W]=local(j*.82,-.31);
   k.finishBox(upholstery,X,y+.77,W,.75,.72,.13,tint,a,-.13);
   k.finishBox(metal,X,y+.27,W,.18,.54,.32,steel,a);
   seats.push({x:u,z:w,angle:a,y});block(u,w,.74,.74,y);
  }
 }
 // Curved galleries overlook a compass rose on the arrivals floor.
 k.cyl(0,.012,0,26,.045,26,blue);
 for(let i=0;i<24;i++){
  const a=i*pi/12,[x,z]=xy(a,7.19);
  k.box(x,.043,z,i%6?.18:.61,.035,i%6?7:10,gold,a);
 }
 for(const y of levels){
  for(let z=-156;z< -34;z+=4){
   for(const u of [-11,11])k.box(u,y+.007,z,.2,.023,3.61,brass);
   k.box(0,y+.006,z,z< -80?174:98,.018,.031,'#c3b7a8');
  }
  for(const x of [-90,-45,0,45,90])sign(x,y+4.86,-149,13.7,(levels.indexOf(y)+1)+'F    '+floors[levels.indexOf(y)],'↑  中央大厅    |    ↓  地面交通',colors[levels.indexOf(y)]);
  for(const [x,z]of lifts){
   k.finishBox(glass,x,y+3.03,z,5.4,6.05,4.6,steel);
   k.finishBox(metal,x,y+2.09,z-2.31,3.72,4.18,.071,'#bec7c2');k.box(x,y+1.9,z-2.36,.09,3.8,.12,charcoal);
   k.box(x+2.24,y+1.54,z-2.37,.31,.71,.12,blue);
   sign(x,y+4.76,z-2.51,5.5,'⇅  电梯    '+(levels.indexOf(y)+1)+'F','1 到达   2 登机   3 出发',colors[levels.indexOf(y)]);
   block(x,z,5.4,4.61,y);
  }
  for(const side of [-1,1]){
   const x=side*18;
   sign(x,y+4.36,-44,13,y===Z?'↓ 安检后到 2F':y?'←  B01 — B15  →':'↑  C01 / C02','中央庭院  ·  CENTRAL COURT',colors[levels.indexOf(y)]);
  }
 }
 // Two banks of inclined moving stairs meet on the circular mezzanine.
 for(const side of [-1,1])for(let i=0;i<2;i++){
  const a=levels[i],b=levels[i+1],x=side*(i?43:36);
  for(let j=0;j<44;j++){
   const f=(j+.5)/44;
   k.finishBox(metal,x,a+(b-a)*f-.13,-10+20*f,3.14,.26,.472,'#889698');
   k.box(x,a+(b-a)*f,-10.2+20*f,3.1,.05,.063,gold);
  }
  for(const d of [-1,1]){
   k.box(x+1.58*d,(a+b)/2+.44,0,.133,1.17,21.35,steel,0,-Math.atan2(b-a,20));
   k.rod(x+1.58*d,a+1.15,-10,x+1.58*d,b+1.15,10,.13,charcoal);
  }
 }
 for(let j=0;j<3;j++){
  const x=(j-1)*70,tint=colors[j];
  const rows=t=>gates.slice(j*6,j*6+6).map(s=>[s.flight,s.destination,s.gate,plan.state(s,t).stage]);
  for(const y of [Y,Z]){
   k.box(x,y+6.88,-104,17.1,6.6,.31,blue);
   panels.push(timetable(k,x,y+6.9,-104.18,16.9,6.48,'航班动态    FLIGHTS',rows));
   for(const a of [-1,1])k.box(x+7.41*a,y+2,-104,.26,4,.27,steel);
   for(const u of [-2.2,2.2]){
    k.finishBox(marble,x+u,y+1.07,-105,1.21,2.21,1.1,cloud);
    k.face(x+u,y+1.53,-105.58,1.07,.91,panel('自助值机','CHECK IN',tint),pi,true,208);
    block(x+u,-105,1.28,1.17,y);
   }
  }
 }
 for(const [j,s] of gates.entries()){
  const x=(j<9?-1:1)*(16+8.6*(j%9)),z=-118;
  counters.push({x,z:z-1.68,s});
  k.finishBox(counter,x,Z+.58,z,4.56,1.16,1.16,s.accent);k.finishBox(marble,x,Z+1.23,z,4.66,.11,1.27,cloud);
  k.finishBox(conveyor,x-2.85,Z+.275,z,1.33,.55,2.4,charcoal);
  k.box(x+.86,Z+1.52,z-.19,.81,.52,.108,charcoal);
  k.box(x,Z+2.36,z+.53,.151,4.73,.146,steel);
  k.face(x,Z+3.17,z+.425,5.78,1.78,(g,w,h)=>{
   panel(s.gate+'    '+s.airline.short,s.flight+'  /  '+s.destination,s.airline.stripe)(g,w,h);
   airlineEmblem(g,s.airline,w*.12,h*.32,h*.45);
  },pi,true,384);
  block(x-.51,z,5.91,1.34,Z);
  lanes.push({x,count:3,level:Z,pose:(t,i)=>({x:x+.56,z:z-2.37-1.35*i,h:0,s:0,y:Z})});
 }
 for(const side of [-1,1]){
  for(let j=0;j<5;j++){
   const x=side*(6+j*6),z=-75;
   k.finishBox(metal,x,Z+.51,z,1.68,1.02,6.85,'#536676');
   k.box(x,Z+1.4,z,1.94,1.33,2.79,steel);
   k.box(x,Z+1.38,z-1.46,1.24,.78,.11,charcoal);
   k.box(x+side*2.53,Z+2.53,z,2.36,.36,.67,blue);
   for(const d of [1.44,3.62])k.box(x+side*d,Z+1.27,z,.19,2.62,.65,blue);
   k.box(x+side*2.53,Z+2.33,z,.65,.12,.69,'#5deda4');block(x,z,1.81,6.98,Z);
   security.push([x+side*2.53,z]);
  }
 }
 sign(0,Z+4.3,-78,18.5,'↑   安检与登机    SECURITY','B 区 2F    /    C 区 1F');
 for(const [i,name]of stores.entries()){
  const a=(i-2.5)*.81,[x,z]=xy(a,63);
  const c=colors[i%3],angle=a+pi;
  k.finishBox(counter,x,Z+2.26,z,14,4.56,6,c,angle);
  const [u,w]=xy(a,59.88);k.finishBox(glass,u,Z+1.73,w,13.38,3.41,.22,cloud,angle);
  const [U,W]=xy(a,59.6);sign(U,Z+4.21,W,13,name,i===5?'LOUNGE':'HEFEI   ·   T2',c,angle);
  block(x,z,12.6,8,Z);const [X,D]=xy(a,56.2);shops.push({x:X,z:D,name});
 }
 // Walking loops on the rim of the central atrium, away from the lift shafts.
 for(let i=0;i<2;i++){
  const dir=i?1:-1;
  lanes.push({x:0,level:Z,count:8,pose(t,j){
   const a=dir*(t*.032+j*pi/4);
   const [x,z]=xy(a,32.3+2.22*i);
   return {x,z,h:a+dir*pi/2,s:.84,y:Z};
  }});
 }
 for(const f of fingers){
  const a=f.a,seq=gates.filter(g=>g.wing===f.i);
  const [x,z]=xy(a,79);sign(x,Y+5.3,z,14,f.label+'    '+seq[0].gate+' – '+seq.at(-1).gate,'↑    BOARDING    登机口',blue,a+pi);
  const [u,w]=xy(a,113);
  k.finishBox(conveyor,u,Y+.085,w,4,.152,58,'#58646a',a);
  for(const b of [-1,1]){
   const [X,W]=xy(a,113,b*2.02);
   k.box(X,Y+.45,W,.16,.86,58,steel,a);
   for(let j=0;j<5;j++){
    const [l,r]=xy(a,103+j*9,b*10.62);bench(l,r,a+b*pi/2,Y,f.i%2?blue:green);
   }
  }
  lanes.push({x:u,level:Y,count:6,pose(t,i){
   const fwd=i%2===0,[x,z]=xy(a,75+(fwd?1:-1)*(((t*1.75+i*14)%70)-35),fwd?-1:1);
   return {x,z,h:a+(fwd?0:pi),s:.76,y:Y};
  }});
 }
 for(const s of gates.filter(s=>!s.remote)){
  const [x,z]=s.gatePoint,angle=s.angle??0;
  const [u,d]=xy(angle,2.55);
  k.box(x+u,Y+.61,z+d,3.86,1.22,1.17,s.accent,angle);
  sign(x+u,Y+3.72,z+d,7.31,s.gate+'    '+s.destination,s.flight+'   '+s.airline.short+'    '+s.model,blue,angle+pi);
 }
 for(const x of [-8,8]){
  k.finishBox(glass,x,2.16,46,6.74,4.38,.29,steel);
  sign(x,4.58,45,9,x<0?'C01   机坪摆渡':'C02   机坪摆渡','SHUTTLE BUS',green);
 }
 for(const [i,x]of claims.entries()){
  const z=-94;
  block(x,z,22,5.66,0);
  k.finishBox(conveyor,x,.45,z,22,.84,5.66,charcoal);k.finishBox(metal,x,.92,z,19,.33,3.16,steel);
  for(let j=-21;j<22;j++)k.box(x+j*.51,.882,z,.037,.025,5.47,'#b5bbbe');
  sign(x,4.48,z,11,'0'+(i+1)+'   行李提取','BAGGAGE CLAIM',green);
  for(let j=0;j<9;j++){
   const b=pivot(T,v.root,'行李箱');suitcase(v.kit(b),0,0,0,['#337283','#b45343','#236754','#464451'][j%4]);belts.push({b,x,j});
  }
 }
 for(const y of levels)for(const x of [-91,-51,-5,5,51,91]){
  lanes.push({x,level:y,count:5,pose(t,j){
   const forward=j%2===0,z=((t*1.24+8.6*j)%43);
   return {x:x+(forward?.73:-.98),z:forward?z-159:-117-z,h:forward?0:pi,s:1,y};
  }});
 }
 return {seats,lanes,panels,belts,blocks,counters,shops,security};
}
