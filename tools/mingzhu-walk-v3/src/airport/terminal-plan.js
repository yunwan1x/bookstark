// Terminal coordinates use +z towards the runway, x along the departure frontage.
// All dimensions, including the walkable interior, use metres.
const pi=Math.PI,abs=Math.abs;
export const core=-401,front=-162,doors=[90,45,0,-45,-90];
// Fictional Luogang T2. Only modelled levels belong in the lift. A curb
// needs BOTH an outside landing and an inside door; 2F has neither here.
// The prototype's separate 4F check-in frontage is not this 3F deck.
// The game-scale 4F balcony sits only above the check-in frontage.
// Keep it off the curb list until a separate 4F landing exists outside.
export const checkHall={y:21,label:'值机与托运',half:94,start:front+.5,end:-110};
export const onCheckHall=(x,z,pad=.6)=>Math.abs(x)<checkHall.half-pad&&z>checkHall.start+pad&&z<checkHall.end-pad;
export const terminalFloors=[
 {y:0,label:'到达与行李',curb:0,exit:'地面交通'},
 {y:6.8,label:'登机与中转'},
 {y:14.2,label:'国内出发与值机',curb:14.18,exit:'出发高架'},
 checkHall
];
export const levels=terminalFloors.map(f=>f.y);
export const atriumLevels=levels.filter(y=>y!==checkHall.y);
export const curbs=terminalFloors.filter(f=>f.curb!=null);
export const frontLabel=f=>(levels.indexOf(f.y)+1)+'F '+f.label;
export function curbDoors({at,center,axis}){
 return curbs.flatMap(f=>doors.map((_,index)=>{
  const [x,z]=at(...worldDoor(index,center));
  // Keep all legacy place IDs, in particular airportT2 on the upper deck.
  const primary=index===2,key=primary&&f.curb?'airportT2':'airportT2Door'+index+(f.curb?'Upper':'');
  return {key,kind:'hubAir',index,x,z,exitYaw:axis.yaw-Math.PI/2,y:f.y,curb:f.curb,
   name:'骆岗机场 T2 · '+frontLabel(f)+' · '+(index+1)+' 号门'};
 }));
}
export function outsideDoorAt(entry,x,z,level){
 return entry.find(e=>Math.abs(level-e.curb)<=(e.curb ? .7 : .65)&&Math.hypot(x-e.x,z-e.z)<4.05);
}
export function insideDoorAt(entry,p){
 return entry.find(e=>e.y===p.y&&Math.hypot(p.x-doors[e.index],p.z-front-2.4)<4);
}
export const fingers=[-104,-52,0,52,104].map((deg,i)=>({
 i,a:deg*pi/180,length:[239,218,188,218,239][i],width:21,label:['云','风','星','月','霞'][i]+'廊'
}));
export const xy=(a,d,u=0)=>[d*Math.sin(a)+u*Math.cos(a),d*Math.cos(a)-u*Math.sin(a)];
// Fictional Luogang T2. Each pier has a pair of opposed, fixed-direction
// travelators. d runs from the atrium to the gates; u is the lateral offset.
export const walkway={start:84,end:142,width:2,speed:1.65};
const axes=fingers.map(({a})=>{
 const x=Math.sin(a),z=Math.cos(a);
 return {x,z,back:{x:-x,z:-z}};
});
// A rail blocks walking (null); ordinary floor (undefined) never carries
// anyone. Return shared unit vectors so looking around cannot reverse a belt.
export function walkwayAt(x,z,y){
 if(y!==levels[1])return;
 const {start,end,width}=walkway,clearance=.3;
 for(const axis of axes){
  const d=x*axis.x+z*axis.z;
  if(d<start||d>end)continue;
  const u=x*axis.z-z*axis.x;
  if(abs(u)>width+clearance)continue;
  if(abs(u)<clearance||abs(u)>width-clearance)return null;
  return u<0?axis:axis.back;
 }
}
export function carryOnWalkway(p,dt,free){
 if(p.seated||dt<=0)return;
 const dir=walkwayAt(p.x,p.z,p.y);
 if(!dir)return;
 const x=p.x+dir.x*walkway.speed*dt,z=p.z+dir.z*walkway.speed*dt;
 if(free(x,z,p.y)!==null){p.x=x;p.z=z;}
}
const smoothMax=(a,b,r)=>Math.max(a,b)+Math.max(0,r-abs(a-b))**2/(4*r);
// Round the two landside corners, leaving a straight glazed facade at all five doors.
export function forecourt(a){
 const c=-Math.cos(a),s=abs(Math.sin(a));
 if(c<=0)return 0;
 const w=119,h=-front,r=28;
 if(s*h<(w-r)*c)return h/c;
 const shoulder=w-43*Math.max(0,1-c/.36)**2;
 if(c*w<(h-r)*s)return shoulder/s;
 const u=(w-r)*s+(h-r)*c;
 return u+Math.sqrt(Math.max(0,r*r-((w-r)*c-(h-r)*s)**2));
}
export function rim(a){
 const cos=Math.cos(a);
 let radius=88;
 // A broad landside lobe joins the five glass fingers without sharp valleys.
 if(cos<0)radius=smoothMax(radius,forecourt(a),8);
 for(const f of fingers){
  const delta=a-f.a,c=Math.cos(delta),s=abs(Math.sin(delta));
  if(c<.5)continue;
  const d=f.length-f.width,w=f.width;
  const span=d*s<w*c?d*c+Math.sqrt(Math.max(0,w*w-d*d*s*s)):w/s;
  radius=smoothMax(radius,span,42);
 }
 return radius;
}
export const insideHall=(x,z,pad=.54)=>Math.hypot(x,z)<rim(Math.atan2(x,z))-pad;
export const height=(x,z)=>30.3+17.6*Math.exp(-(x*x+z*z)/7500)+1.47*Math.cos(6*Math.atan2(x,z))*Math.min(1,Math.hypot(x,z)/66)-2.4*Math.min(1,Math.hypot(x,z)/185);
const standLength=port=>port?36:54;
// Same visual bridge in both scenes. Stand (x,z) maps to hall (-z,length+x).
export function pierBridge(s){
 const length=standLength(s.port),anchor=s.length*.35+11.7,h=s.wide?4.48:3.24;
 const reach=length-anchor,rise=levels[1]-h;
 return {length,anchor,h,reach,offset:5,mid:6,arm:12.2,deck:(levels[1]+h)/2,
  slope:Math.atan2(rise,reach),tube:Math.hypot(reach,rise)+1.83,yaw:-Math.atan2(s.wide?1.25:2.79,11.58)};
}
export const wingGates=fingers.flatMap(f=>{
 const row=[];
 for(const side of [-1,0,1]){
  const end=f.length,along=end-31;
  const [x,z]=xy(f.a,side?along:end,side*f.width);
  const angle=side?f.a+side*pi/2:f.i===0||f.i===4?f.a:0;
  const [X,Z]=xy(angle,standLength(side));
  const [A,B]=xy(f.a,side?along:end-6,side*15);
  row.push({wing:f.i,port:side,angle,face:[x,z],stand:[x+X,z+Z],gatePoint:[A,B],label:f.label});
 }
 return row;
});
export const worldDoor=(index,center)=>[core+front-6,center-doors[index]];
