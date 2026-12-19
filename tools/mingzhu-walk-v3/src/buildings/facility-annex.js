import {precinct,roll} from '../world/district-mods.js';
import {parkedFleet} from '../commerce/commercial.js';
import {actor,walk,visitAt,day} from '../gameplay/daily-life.js';
import {surface,prop} from '../world/city-props.js';

const pi=Math.PI,white='#f2f2df',dark='#263842',steel='#8c9999',yellow='#ecaf4d';
export function annexName(f){
 if(f?.type==='school')return f.scale==='幼儿园'?'户外活动场':'操场与球场';
 if(f?.type==='industry')return '货运装卸区';
 if(f?.garage)return f.type==='hospital'?'B1 转运停车区':'B1 地下车库';
}
// Pedestrians have stops as well as travel legs. Clock, role and wing
// determine attendance. The centre of the hall stays clear of queues.
export function floorTraffic(ctx,landing,level){
 const {entry,makePerson,v,motion}=ctx,f=entry.facility;
 if(!f)return;
 const {type}=f,school=type==='school';
 const employee=type==='industry'||type==='office';
 const n=school||type==='mall'||type==='hospital'?2:1;
 for(let i=0;i<n;i++){
  const id=(entry.seed+level*7+i)%131;
  const person=actor({seated:makePerson},v.root,i?{staff:id}:id%6,school&&!i&&['小学','幼儿园'].includes(f.scale),employee||i?'staff':'adult');
  const side=i?1:-1,desk=side*1.29,near=landing.D-2.72,far=-landing.D+1.55;
  const door=landing.doors[(id%Math.ceil(landing.doors.length/2))*2+i]??landing.doors[i];
  const speed=type==='industry'?1.41:school?1.33:1.09;
  const points=[],stop=(x,z,pause,heading)=>{
   const last=points.at(-1);
   const at=last?last[0]+Math.hypot(last[1]-x,last[2]-z)/speed:0;
   points.push([at,x,z,heading],[at+pause,x,z]);
  };
  stop(desk,near,school?2:4,0);stop(side*.84,door.z,.05);
  stop(side*2.07,door.z,i?3:6,side*pi/2);stop(side*.84,door.z,.05);
  stop(side*.84,far,type==='hospital'?1.8:4,pi);stop(desk,near,1,0);
  motion(time=>{
   const hour=day.minute/60;
   person.group.visible=type==='hospital'||type==='hotel'||(school?hour>=7&&hour<19:type==='mall'?hour>=10&&hour<22:hour>=7&&hour<21);
   if(!person.group.visible)return;
   const pos=visitAt(points,(time+id*3.1)%points.at(-1)[0]);
   walk(person,time,pos.x,0,pos.z,pos.yaw,pos.moving?.76:0);
  });
 }
}

export function facilityAnnex(ctx,label,back){
 const {v,k,entry,block,spot,makePerson,motion}=ctx,{type,tone}=entry.facility;
 const {box:B,cyl:C,rod:R}=k,school=type==='school',industry=type==='industry';
 const W=school?12:10,D=school?17:12,H=industry?4.7:3.65;
 const zones=[[-W,-D,W,D,school?'#5f836f':'#59686a',label],[-2,D-2.4,2,D,tone,'返回']];
 k.finishBox(surface(v.T,'concrete_wall_004',10),0,-.1,0,2*W,.2,2*D,school?'#b85e48':'#838c89');
 if(school){
  const small=entry.facility.scale==='幼儿园';
  v.scene.background.set(day.stage===3?'#283857':'#acd5e0');
  B(0,-.227,0,125,.23,132,'#759447');
  for(const sign of [-1,1]){
   B(0,-.073,sign*(D+1.57),2*W+6,.126,3.26,'#adac98');
   B(sign*(W+.47),-.07,0,1.13,.128,2*D,'#b5b7ae');
   for(let j=-2;j<=2;j++){
    const X=sign*(25+Math.sin(j*4)*4),Z=j*12.8,h=10+Math.cos(j*6+entry.seed)*4;
    B(X,h*.5-.12,Z,8,h,11,'#c4b598');
    for(let i=0;i<Math.floor(h/3.1);i++)B(X-4*sign,1.83+i*3.1,Z,.16,1.61,9.73,'#577383');
   }
  }
  B(0,.01,0,15.4,.02,25.4,'#36796e');
  B(0,.028,0,14.8,.012,.065,white);
  for(let j=0;j<44;j++){
   const a=j*2*pi/44,b=(j+1)*2*pi/44;
   R(Math.sin(a)*1.92,.034,Math.cos(a)*1.92,Math.sin(b)*1.92,.034,Math.cos(b)*1.92,.054,white);
  }
  for(const s of [-1,1]){
   for(let j=0;j<4;j++){
    B(s*(7.47+j*1.13),.025,0,.063,.021,32,white);
    B(0,.025,s*(12.4+j*1.13),21.78,.021,.065,white);
   }
   for(let i=-5;i<=5;i++){
    const x=(W+.76)*s,z=i*3.1;
    B(x,1,z,.068,2,.066,dark);R(x,1.94,z,x,1.94,z+3.1,.08,dark);
    C(x+s*1.25,1.55,z,.34,3.1,.34,'#806647');k.leaves(x+s*1.25,3.34,z,4.9,4,.88);
   }
   B(0,3.8,s*(D+5.4),28,7.6,4.6,'#bf8463');
   for(const y of [.53,3.81,7.57])B(0,y,s*(D+2.93),28.46,.26,.52,white);
   for(let i=-6;i<=6;i++)for(let h=0;h<=1;h++){
    const y=2.05+3.41*h;
    B(i*2,y,s*(D+2.98),.06,1.9,.098,steel);
    B(i*2,y+.38,s*(D+2.98),1.55,.056,.106,steel);
    B(i*2,y-.97,s*(D+2.96),1.72,.14,.38,white);
   }
   for(let j=-6;j<=6;j++)for(let f=0;f<2;f++)B(j*2,2.05+3.41*f,s*(D+3.04),1.49,1.8,.11,'#455965');
   if(!small){
    for(let j=0;j<2;j++)B((j-.5)*4.66,.03,s*9.48,.068,.017,4.95,white);
    B(0,.033,s*7,4.69,.017,.07,white);
    for(let j=0;j<28;j++) {
     const arc=j*pi/28;
     R(6.52*Math.cos(arc),.03,s*(11.03-6.52*Math.sin(arc)),6.52*Math.cos(arc+pi/28),.03,s*(11.03-6.52*Math.sin(arc+pi/28)),.068,white);
    }
    B(0,1.57,s*11.89,.14,3.14,.14,tone);B(0,3.46,s*11.67,1.81,1.07,.09,white);
    for(let j=0;j<16;j++)R(Math.sin(j*pi/8)*.27,3.035,s*11.27+Math.cos(j*pi/8)*.27,Math.sin((j+1)*pi/8)*.27,3.035,s*11.27+Math.cos((j+1)*pi/8)*.27,.042,'#c6432c');
    block(0,s*11.89,.24,.24);
   }
   k.bench(6.45*s,.65,2.3,-s*pi/2);block(6.45*s,.65,.79,2.3);
  }
  for(let j=0;j<3;j++){
   const runner=actor({seated:makePerson},v.root,(entry.seed+j)%4,small||entry.facility.scale==='小学','adult');
   motion(time=>{
    const t=(time*2.5+30*j)%92;
    runner.group.visible=day.stage!==3;
    walk(runner,time,t<28?-9:t<46?t-37:t<74?9:83-t,0,t<28?t-14:t<46?14:t<74?60-t:-14,t<28?0:t<46?pi/2:t<74?pi:-pi/2,1);
   });
  }
  const ball=v.mesh(v.root,v.materials.ball,v.material({color:0xd68743}),'操场篮球');
  ball.scale.setScalar(.33);let start=-10,time=0,shots=0;
  motion(t=>{
   time=t;const p=(time-start)/1.42;
   ball.position.set(0,p<1?.19+2.85*p+8*p*(1-p):p<1.5?3.04-11.4*(p-1)**2:.19,-6.6-(p<1?4.67*p:p<1.5?4.67:0));
  });
  spot(0,-6.6,small?'玩皮球':'练习投篮',toast=>{if(time-start>=1.5){start=time;toast(label,'练习 '+(++shots)+' 次');}},2);
  zones.push([-2,-7.4,2,-5.8,'#d48956','练习']);
 }else{
  const style=precinct(entry.x,entry.z),tariff=2+entry.seed%5;
  const equipment=roll(entry.seed,'B1',3);
  if(!industry){
   // Overhead signs and cable trays never narrow the central drive.
   const stripe=equipment===2?style.trim:style.ink;
   for(const a of [-1,1]){
    B(a*1.366,H-.424,6.165,.058,.85,.053,steel);
    B(a*.41,H-.581,0,.067,.099,23.61,a===1?stripe:steel);
    B(a*.91,.021,9.944,.073,.019,2.765,style.trim);
   }
   B(0,2.81,6.17,3.22,.632,.132,dark);
   v.board(k,0,2.809,6.25,3.114,.564,'← A    P    B →',style.name+' · '+(type==='hospital'?'转运区':'访客停车'),'B1',stripe);
  }
  if(!industry){
   const X=1.96,Z=D-2.13;
   B(X,.917,Z,.826,1.811,.676,dark);B(X,1.046,Z+.341,.68,1.346,.057,tone);
   v.board(k,X,1.34,Z+.382,.63,.447,'停车自助机','¥ '+tariff+' / 小时','模拟计费',tone);
   block(X,Z,.86,.79);
   let hours=0;
   spot(X-.7,Z+.65,'估算停车费',toast=>{
    hours=hours%6+1;
    toast('模拟停车 '+hours+' 小时 · ¥'+hours*tariff,'再次互动增加一小时 · 仅展示，不扣款');
   },1.27);
  }
  const bays=[];
  B(0,H+.08,0,W*2,.16,D*2,'#b5b8b3');
  for(const s of [-1,1]){
   B(W*s,H/2,0,.19,H,2*D,'#c5c8bc');B(0,H/2,D*s,W*2,H,.17,'#bfbbb2');
   for(let j=-2;j<=2;j++){
    const z=j*4.17;
    B(3.02*s,.022,z,.085,.023,3.55,yellow);
    B(s*5.4,H-.32,z,8.6,.33,.44,'#aeaba3');
    B(s*7.93,H-.57,z,.028,.25,.068,steel);
    B(2.54*s,H-.13,z,2.38,.097,.29,white);
    if(j===-2||j===2){B(s*3.7,H/2,z-.85,.46,H,.46,tone);block(s*3.7,z-.85,.46,.46);}
   }
   R(s*7.93,H-.71,-D,s*7.93,H-.71,D,.149,'#a84631');
   const zone=s<0?'A':'B',charging=!industry&&s===(entry.seed%2?1:-1);
   for(let j=-3;j<=2;j++)B(6.67*s,.019,3.29*j+1.645,5.91,.028,.063,charging?'#5dc4a9':white);
   if(!industry)v.board(k,6.38*s,2.46,-D+.18,3.87,.821,zone+' 区 · '+(charging?'新能源':'访客停车'),type==='hospital'?'优先转运':'请沿箭头通行','B1',charging?'#206d5b':tone);
   for(let j=-1;j<=1;j++){
    const x=6.53*s,z=6.57*j;
    for(const edge of [-1,1])if(industry)B(x+edge*.7,.084,z-3.25,.62,.152,.21,yellow);
    else B(x+s*2.41,.084,z+edge*.67,.18,.152,.63,yellow);
    if(!industry){
     const empty=j!==0&&j===s,band=charging?'#327555':style.ink;
     B(6.51*s,H-.961,z,.309,.174,.496,dark);
     B(6.51*s,H-.963,z+.254,.268,.122,.027,empty?'#69f5ad':'#ff765a');
     B(6.51*s,H-.628,z,.059,.593,.064,steel);
     B(s*9.84,1.976,z,.098,.921,2.481,band);
     v.board(k,s*9.767,1.954,z,2.304,.795,'B1 · '+zone+'0'+(j+2),empty?'空位':'已停放',charging?'充电区':'停车区',band,-s*pi/2);
     if(equipment===1)for(const q of [-1,1])B(s*9.769,1.093,z+q*1.325,.098,2.143,.197,style.trim);
    }
    if(charging&&j){
     const u=s*9.45;
     B(u,.805,z,.51,1.61,.7,white);B(u-s*.27,1.14,z,.045,.45,.49,'#26766d');
     R(u,1.22,z+.39,u,.35,z+.59,.052,dark);R(u,.35,z+.59,u,.35,z+.21,.052,dark);
     block(u,z,.65,1.18);
     spot(u-s*.61,z+1.13,'查看充电终端',toast=>toast(zone+' 区 · 充电点',j===s?'车位空闲':'车位已占用'),1.23);
    }
    const mode=industry?'truck':type==='hospital'&&s<0&&j===0?'ambulance':'car';
    if(j!==0&&j===s)continue;
    const variant=Math.abs(entry.seed+j+2*s)%5;
    if(mode==='car'){
     bays.push({x,y:.024,z,heading:-s*pi/2,site:entry.seed,suv:variant%2===0,electric:charging,
       color:[0x537286,0xa84837,0xc1c6bf,0x425753,0x586180][variant]});
    }else{
     const vehicle=parkedFleet(v.T,mode,variant);
     vehicle.position.set(x,.024,z);v.root.add(vehicle);
     if(!industry)vehicle.rotation.y=-s*pi/2;
    }
    block(x,z,industry?2.19:4.58,industry?6.1:2.19);
    if(mode!=='car')spot(x-s*(industry?1.5:2.62),z,industry?'核对货单':'查看转运车',toast=>toast(label,industry?'入库 • 装卸 • 分拣':'院内接驳车辆展示'));
   }
  }
  if(bays.length)v.materials.parkCars(v.scene,bays);
  if(industry)for(let i=0;i<4;i++){
   prop(k,'cardboard_box_01',-2+i*1.2,0,-D+1,1.04,.85,.91);
   block(-2+i*1.2,-D+1,1.04,.91);
  }
  for(const side of [-1,1]){
   B(side*1.12,.031,2.55,.097,.019,13.3,white);
   B(side*.267,.031,-3.6,.134,.012,1.14,white,-side*.54);
   B(side*W,.84,0,.235,.34,D*2,tone);
  }
  B(0,.031,-3.01,.107,.011,2.32,white);
  v.sky.intensity=2.37;v.sky.groundColor.setHex(0xaea79a);
  v.board(k,0,2.54,-D+.16,4.2,.89,label,entry.name,'后勤通道',tone);
  const worker=actor({seated:makePerson},v.root,{staff:entry.seed},false,'staff');
  motion(time=>walk(worker,time,2.49,0,7*Math.sin(time*.18),Math.cos(time*.18)>0?0:pi,.73));
 }
 for(const s of [-1,1])B(s*1.37,1.51,D-.23,.13,3.02,.15,tone);
 v.board(k,0,2.73,D-.27,2.75,.73,'返回门厅',entry.name,'1F',tone,pi);
 spot(0,D-.86,'返回门厅',back,1.95);
 return {W,D,zones,walls:[],startX:school?1.46:0};
}

// Indoor traversal between paired wings. The far exit resolves the original
// world door, so leaving the building always returns to the correct street.
export function skyBridge({entry,v,k,spot},back){
 const link=entry.facility.bridge,D=link.distance*.5,W=2.16,steps=Math.ceil(2*D/2.63);
 const {box:B}=k;
 k.finishBox(surface(v.T,'floor_tiles_06',6),0,-.09,0,2*W,.18,2*D,'#fdfbed');
 B(0,-4.38,0,50,.23,D*2+44,'#667858');
 B(0,3.33,0,W*2,.21,2*D,white);
 for(const i of [-1,1]){
  B(i*W,.48,0,.15,.96,D*2,entry.facility.tone);
  B(i*W,1.038,0,.23,.116,D*2,steel);
  B(i*.81,.011,0,.12,.016,D*2,entry.facility.tone);
  B(0,1.55,D*i,W*2,3.13,.09,'#566d77');
  for(const s of [-1,1])B(.62*s,1.28,D*i,1.15,2.56,.131,'#81979e');
  for(let j=0;j<=steps;j++){
   const z=D*(j*2/steps-1);
   B(i*W,2,z,.16,2.55,.098,steel);
   if(i>0)B(0,3.156,z,.93,.073,.3,'#fff4be');
   B(i*19,-1,z,4.63,16+j%4*1.74,2*D/steps,'#c1bcb2');
   for(let l=0;l<4;l++)B(i*16.61,l*2.62-2,z,.26,1.64,1.79,'#536e7c');
   k.leaves(i*8,-.6,z,5.86,4.83,1.6);
  }
 }
 for(const s of [-1,1]){
  const target=s===1?'返回原楼':'进入'+link.label;
  v.board(k,0,2.54,s*(D-.128),2.84,.73,target,'院内通道','2F',entry.facility.tone,s===1?pi:0);
  spot(0,s*(D-.76),target,s===1?back:entry.crossBridge,1.68);
 }
 return {W,D,zones:[[-W,-D,W,D,'#417675','连廊']],walls:[]};
}
