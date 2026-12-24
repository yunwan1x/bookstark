import {hubFinish,panel,pivot,cloud,steel,charcoal} from '../landmarks/hub-kit.js';
import {interiorFinish,interiorContact} from '../buildings/interior-finishes.js';
import {suitcase} from './airport-boarding.js';
import {timetable} from '../landmarks/hub-interior.js';
import {levels,front,fingers,xy,walkway,terminalFloors,checkHall,atriumLevels} from './terminal-plan.js';
import {airlineEmblem} from './airport-aircraft.js';

const pi=Math.PI,blue='#103554',gold='#ffc85f',green='#127061',brass='#ae8151',Y=levels[1],Z=levels[2];
const F=checkHall.y,colors=[green,blue,'#86442d','#66462c'];
export const floors=terminalFloors.map(f=>f.label);
export const lifts=[[-30,-59],[30,-59],[11,-132],[-69,-96],[69,-96]];
const frontLifts=[lifts[2]];
export const liftsAt=y=>y===F?frontLifts:lifts;
export const claims=[-89,-34,34,89];
export const stores=['云端咖啡','庐州茶馆','徽州伴手礼','空港书店','旅行便利','贵宾休息室'];
// Public reference: Beijing Daxing, CAAC AC-158-CA-2025-01, photo A.7.
// Adapt the twin glass-sided belts to the existing game footprint. All
// fixtures use batched boxes; direction symbols need no sign textures.
export function fitWalkway(k,a,glass,conveyor){
 const {start,end,width,speed}=walkway,length=end-start,mid=(start+end)/2;
 for(const u of [-width,0,width]){
  const [x,z]=xy(a,mid,u);
  k.finishBox(glass,x,Y+.51,z,.098,.78,length,cloud,a);
  k.box(x,Y+.086,z,.154,.16,length,steel,a);
  k.box(x,Y+.934,z,.139,.103,length,charcoal,a);
 }
 for(const side of [-1,1]){
  const [x,z]=xy(a,mid,side*width/2);
  k.finishBox(conveyor,x,Y+.012,z,width-.14,.052,length,'#4b5458',a);
  for(const endSide of [-1,1]){
   const d=endSide<0?start:end;
   const [X,Z]=xy(a,d-endSide*.175,side*width);
   k.box(X,Y+.46,Z,.39,.884,.35,charcoal,a);
   // Up-arrow versus no-entry bar: readable without relying on colour.
   const entry=side===endSide;
   const mark=(du,h,w,t,color,roll=0,layer=.025)=>{
    const [u,v]=xy(a,d+endSide*layer,side*width+du);
    k.box(u,Y+h,v,w,t,.018,color,a,0,roll);
   };
   mark(0,.64,.342,.342,entry?'#148750':'#c23a32',0,.005);
   if(entry){
    mark(0,.615,.045,.18,cloud);
    for(const b of [-1,1])mark(.048*b,.695,.046,.14,cloud,b*pi/4);
   }else mark(0,.64,.234,.047,cloud);
   const [U,V]=xy(a,d+endSide*.31,side*width/2);
   k.box(U,Y+.019,V,width-.28,.024,.17,gold,a);
  }
 }
 return {x:Math.sin(a)*mid,level:Y,count:6,pose(t,i){
  const fwd=i%2===0,distance=(t*(speed+.76)+i*11)%(length+4);
  const [x,z]=xy(a,fwd?start-2+distance:end+2-distance,(fwd?-1:1)*width/2);
  return {x,z,h:a+(fwd?0:pi),s:.76,y:Y};
 }};
}
// Keep the half extents (10.37, 2.22) and lap period. Fold the path onto
// one quadrant, then reflect it back with unwrapped, tangent-facing yaw.
export function claimPose(a){
 const pi=Math.PI,q=pi/2,r=.65,X=10.37-r,Z=2.22-r;
 const half=Math.floor(a/pi),side=half%2?-1:1,t=a-half*pi;
 const d=Math.min(t,pi-t)*(Z+q*r+X)/q;
 let x=X+r,z=d,turn=0;
 if(d>=Z+q*r){
  turn=q;x=X-(d-Z-q*r);z=Z+r;
 }else if(d>Z){
  turn=(d-Z)/r;x=X+r*Math.cos(turn);z=Z+r*Math.sin(turn);
 }
 return [side*(t>q?-x:x),side*z,-half*pi-(t>q?pi-turn:turn)];
}
// A few shared, instanced fillets. The per-axis radii are fractions of
// each scaled part. Register geometry with this visit for normal disposal.
function fillet(v,rx,ry,rz){
 const b=new v.T.BoxGeometry(1,1,1,5,5,5),{position,normal,uv}=b.attributes;
 const point=position.array,r=[rx,ry,rz];
 for(let i=0;i<point.length;i+=3){
  const n=[0,1,2].map(j=>Math.round(point[i+j]*5-.5*Math.sign(point[i+j])));
  const len=Math.hypot(...n);
  for(let j=0;j<3;j++){
   point[i+j]=Math.sign(point[i+j])*(.5-r[j])+r[j]*n[j]/len;
   n[j]/=r[j];
  }
  const scale=Math.hypot(...n);
  normal.setXYZ(i/3,n[0]/scale,n[1]/scale,n[2]/scale);
 }
 const geo=v.geometry(point,b.index,uv.array);
 geo.setAttribute('normal',normal);
 b.dispose();
 return geo;
}
// One game-scale charging bay between the first two star-pier benches.
// CAAC AC-158-CA-2025-01, photo A.15-2: stepped wood top, open lower bay.
// The long axis of the timber runs across the bay, not through its depth.
function chargingBay(v,k,block,satin,upholstery,shadow){
 const x=10.62,z=107.5,wood='#dbb78c',ash=interiorFinish(v.T,'terminalAsh');
 const top=fillet(v,.027,.32,.052),pad=fillet(v,.135,.33,.135);
 const rail=(d,h,u,w,t,depth)=>k.finishBox(ash,x+d,Y+h,z+u,w,t,depth,wood,-pi/2);
 for(const [u,w,h] of [[-.73,1.18,.76],[.59,1.46,1.06]]){
  k.part(top,ash,x,Y+h-.03,z+u,w,.06,.66,wood,-pi/2);
  // Raised rear lip with actual cut-outs. Inset four satin bezels with
  // dark liners and paired sockets, rather than painting a flat white dash.
  rail(.29,h+.095,u,w,.19,.08);
  for(const edge of [.017,.173])rail(.23,h+edge,u,w,.034,.04);
  rail(.23,h+.095,u,w/2-.26,.122,.04);
  for(const b of [-1,1]){
   const leg=z+u+b*(w/2-.06),port=z+u+b*w/4;
   rail(.23,h+.095,u+b*(3*w/8+.065),w/4-.13,.122,.04);
   k.finishBox(satin,x+.234,Y+h+.095,port,.032,.122,.26,steel);
   k.box(x+.216,Y+h+.095,port,.006,.098,.234,'#384753');
   for(const a of [-1,1]){
    k.finishBox(satin,x+.211,Y+h+.095,port+a*.053,.006,.039,.069,cloud);
    k.box(x+.206,Y+h+.095,port+a*.053,.006,.023,.052,'#0c1821');
   }
   k.finishBox(satin,x+.02,Y+(h-.095)/2,leg,.49,h-.025,.095,steel);
   shadow(x+.02,Y-.032,leg,1.16,.42);
  }
 }
 block(x,z,.66,2.64,Y);
 // Two high stools only. Keep the lower side free of stools and footrails.
 for(const d of [.225,.955]){
  const cx=x-.84,cz=z+d;
  shadow(cx,Y-.032,cz,.88,.88);
  k.part(pad,satin,cx,Y-.002,cz,.39,.066,.39,steel);
  k.part(v.materials.round,satin,cx,Y+.35,cz,.076,.69,.076,steel);
  k.part(pad,satin,x-.75,Y+.245,cz,.23,.042,.31,steel);
  k.part(pad,satin,cx,Y+.674,cz,.402,.044,.402,steel);
  k.part(pad,upholstery,cx,Y+.73,cz,.43,.104,.43,'#82b3b6');
 }
 block(x-.84,z+.59,.43,1.16,Y);
 // Battery pictogram and gold bolt: no additional sign canvas or light.
 const mark=(dx,dy,dz,h,w,tint,pitch=0)=>k.box(x+dx,Y+1.45+dy,z+1+dz,.022,h,w,tint,0,pitch);
 mark(.27,0,0,.42,.55,blue);
 mark(.251,0,0,.235,.371,cloud);
 mark(.251,0,.20,.079,.052,cloud);
 mark(.232,0,0,.18,.32,blue);
 mark(.213,0,0,.032,.14,gold);
 for(const b of [-1,1])mark(.213,b*.037,-b*.033,.106,.034,gold,.66);
}
// 1F: the same four collision envelopes and the same moving suitcase groups.
// The dark belt sits on a narrower plinth, with a brushed skirt and rubber
// rub rail. The top seams turn with the existing rounded-rectangle path.
function claimFinish(v,k,satin,conveyor,shadow){
 const edge=fillet(v,.042,.16,.164),island=fillet(v,.021,.14,.13);
 const bumper=interiorFinish(v.T,'rubberDeck');
 return (x,z)=>{
  const wrap=(m,y,h,w,d,c)=>k.part(edge,m,x,y,z,w,h,d,c);
  wrap(bumper,.063,.126,21.76,5.42,'#87949a');
  wrap(satin,.425,.61,21.92,5.58,'#d9dfe1');
  wrap(bumper,.762,.086,22,5.66,'#737e86');
  wrap(satin,.84,.072,21.97,5.64,cloud);
  wrap(conveyor,.9,.058,21.77,5.45,'#f1f6ff');
  k.part(island,satin,x,.981,z,19,.208,3.16,steel);
  for(let j=0;j<120;j++){
   const [u,d,a]=claimPose(2*pi*j/120);
   k.finishBox(bumper,x+u,.929,z+d,1,.004,.015,'#39444a',a);
  }
  for(const b of [-1,1]){
   for(let j=-5;j<=5;j++){
    const u=x+j*1.8;
    shadow(u,.003,z+b*2.68,3.18,.82);
    k.finishBox(bumper,u,.426,z+b*2.79,.011,.55,.009,'#95989d');
   }
   for(let j=-1;j<=1;j++)shadow(x+b*10.77,.003,z+j*1.53,.91,2.96);
   k.finishBox(satin,x+b*4.14,5.785,z,.067,.79,.067,steel);
  }
 };
}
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
 // White check-in island fascias, smaller than the terminal they reference.
 // The short slab cannot cover the atrium or hang over the piers.
 const {half,start,end}=checkHall,depth=end-start,mid=(start+end)/2;
 const railPane=v.material({color:'#b3d6d8',transparent:true,opacity:.28,depthWrite:false,roughness:.26});
 k.finishBox(marble,0,F-.25,mid,2*half,.5,depth,cloud);
 for(const x of [-half,0,half]){
  const z=x?mid:end,w=x ? .12 : 2*half,d=x?depth:.12;
  k.finishBox(railPane,x,F+.57,z,w,1.16,d,cloud);
  k.box(x,F+1.17,z,w,.105,d,brass);
  k.box(x,F-.27,z,w+.02,.54,d+.02,cloud);
 }
 // Fill the short gap between the 3F shaft and the new soffit.
 k.box(lifts[2][0],F-.625,lifts[2][1],5.38,.25,4.58,steel);
 for(const x of [-63.3,-20.3,20.3,63.3]){
  k.box(x,F+3.89,-117.5,17.24,1.46,1.02,cloud);
  k.box(x,F+3.19,-118.03,17.18,.08,.06,gold);
 }
 // Low sill along the glazed frontage; no exterior platform here yet.
 k.box(0,F+.29,start+.05,2*half,.58,.22,steel);
 k.box(0,F+.61,start+.05,2*half,.07,.24,brass);
 sign(0,F+4.2,start,19,'4F   值机与托运','出口请乘前厅电梯至 1F 或 3F',colors[3],0);
 for(const y of levels){
  for(let z=-156;z<(y===F?end-1:-34);z+=4){
   for(const u of y===F?[-7,7]:[-11,11])k.box(u,y+.007,z,.2,.023,3.61,brass);
   if(y===0&&(z===-96||z===-92)){
    // End the two raised trim bars where the inset terrazzo starts.
    k.box(0,.006,z,41.74,.018,.031,'#c3b7a8');
    for(const b of [-1,1])k.box(b*61.5,.006,z,28.74,.018,.031,'#c3b7a8');
   }else k.box(0,y+.006,z,z< -80?174:98,.018,.031,'#c3b7a8');
  }
  if(y!==F)for(const x of [-90,-45,0,45,90]){
   // Viewed from the curb, +x is left. Only the front lift serves 4F.
   const guide=y===Y?'↑  中央大厅    |    电梯至 1F 地面交通':y===Z?
    '↑ 国内值机  |  '+(x<lifts[2][0]?'↖':'↗')+' 4F 前厅电梯  |  ↓ 出发高架':'↑  中央大厅    |    ↓  地面交通';
   sign(x,y+4.86,-149,13.7,(levels.indexOf(y)+1)+'F    '+floors[levels.indexOf(y)],guide,colors[levels.indexOf(y)]);
  }
  for(const [x,z]of liftsAt(y)){
   k.finishBox(glass,x,y+3.03,z,5.4,6.05,4.6,steel);
   k.finishBox(metal,x,y+2.09,z-2.31,3.72,4.18,.071,'#bec7c2');k.box(x,y+1.9,z-2.36,.09,3.8,.12,charcoal);
   k.box(x+2.24,y+1.54,z-2.37,.31,.71,.12,blue);
   sign(x,y+4.76,z-2.51,5.5,'⇅  电梯    '+(levels.indexOf(y)+1)+'F',x===lifts[2][0]?'1 到达  2 登机  3 出发  4 值机':'1 到达   2 登机   3 出发',colors[levels.indexOf(y)]);
   block(x,z,5.4,4.61,y);
  }
  if(y===F)continue;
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
    k.staticTransitPanel(x+u,y+1.53,-105.58,1.07,.91,{title:'自助值机',sub:'CHECK IN',bg:tint},pi,true,208);
    block(x+u,-105,1.28,1.17,y);
   }
  }
 }
 function desk(j,s,y){
  const x=(j<9?-1:1)*(16+8.6*(j%9)),z=-118;
  counters.push({x,z:z-1.68,s,y});
  k.finishBox(counter,x,y+.58,z,4.56,1.16,1.16,s.accent);k.finishBox(marble,x,y+1.23,z,4.66,.11,1.27,cloud);
  k.finishBox(conveyor,x-2.85,y+.275,z,1.33,.55,2.4,charcoal);
  k.box(x+.86,y+1.52,z-.19,.81,.52,.108,charcoal);
  k.box(x,y+2.36,z+.53,.151,4.73,.146,steel);
  k.face(x,y+(y===F?3.88:3.17),z+(y===F?-.035:.425),5.78,y===F?1.27:1.78,(g,w,h)=>{
   panel(s.gate+'    '+s.airline.short,s.flight+'  /  '+s.destination,s.airline.stripe)(g,w,h);
   airlineEmblem(g,s.airline,w*.12,h*.32,h*.45);
  },pi,true,384);
  block(x-.51,z,y===F?6.18:5.91,y===F?2.4:1.34,y);
  lanes.push({x,count:3,level:y,pose:(t,i)=>({x:x+.56,z:z-2.37-1.35*i,h:0,s:0,y})});
 }
 for(const [j,s] of gates.entries()){
  desk(j,s,Z);
  if([0,1,5,6].includes(j%9))desk(j,s,F);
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
  lanes.push(fitWalkway(k,a,railPane,conveyor));
  for(const b of [-1,1]){
   for(let j=0;j<5;j++){
    const [l,r]=xy(a,103+j*9,b*10.62);bench(l,r,a+b*pi/2,Y,f.i%2?blue:green);
   }
  }
 }
 const satin=interiorFinish(T,'terminalSatin'),contact=interiorContact(T);
 const shadow=(x,y,z,w,d)=>k.plant(contact,x,y,z,w,d,1,'#fff',0,-pi/2);
 chargingBay(v,k,block,satin,upholstery,shadow);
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
 const carousel=claimFinish(v,k,satin,conveyor,shadow);
 for(const [i,x]of claims.entries()){
  const z=-94;
  block(x,z,22,5.66,0);
  carousel(x,z);
  sign(x,4.48,z,11,'0'+(i+1)+'   行李提取','BAGGAGE CLAIM',green);
  for(let j=0;j<9;j++){
   const b=pivot(T,v.root,'行李箱');suitcase(v.kit(b),0,0,0,['#337283','#b45343','#236754','#464451'][j%4]);belts.push({b,x,j});
  }
 }
 for(const y of atriumLevels)for(const x of [-91,-51,-5,5,51,91]){
  lanes.push({x,level:y,count:5,pose(t,j){
   const forward=j%2===0,z=((t*1.24+8.6*j)%43);
   return {x:x+(forward?.73:-.98),z:forward?z-159:-117-z,h:forward?0:pi,s:1,y};
  }});
 }
 return {seats,lanes,panels,belts,blocks,counters,shops,security};
}
