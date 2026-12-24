import {commercialVehicle} from '../commerce/commercial.js';
import {fleetPrint,fleetSeed} from '../vehicles/fleet-art.js';
import {cycleModel as fleetGeometry,cyclePaint,residentRide} from '../vehicles/shared-cycles.js';
import {advanceGait} from '../characters/characters.js';
import {closingShift} from './block-activities.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';

const clamp=(n)=>Math.max(0,Math.min(1,n));
export const stages=['清晨','午间','黄昏','夜间'];
const skies=['dawn','sunny','dusk','night'];
const clockMarks=[360,630,1050,1350,1800];
// The same clock runs in shops, on the street and inside vehicles.
import {climate} from '../world/district-mods.js';
export const day={
  time:0,offset:150,start:null,stage:1,days:0,matchOverride:null,
  tick(t){if(this.start===null)this.start=t;this.time=Math.max(0,t-this.start);
    const elapsed=this.time+this.offset;this.days=Math.floor(elapsed/600);
    this.stage=((Math.floor(elapsed/150)%4)+4)%4;climate.sync(this);},
  select(i){this.offset=Math.floor((this.time+this.offset)/600)*600+i*150-this.time;this.stage=i;climate.sync(this);},
  get within(){return ((this.time+this.offset)%150+150)%150;},
  get minute(){const start=clockMarks[this.stage],end=clockMarks[this.stage+1];return (start+(end-start)*this.within/150)%1440;},
  get match(){return this.matchOverride??(this.days%2===0);},
  get sky(){return skies[this.stage];}
};
export function shipment(time){
  const batch=Math.floor(time/96),t=time%96;
  return {batch,t,loading:clamp((t-12)/15),shelving:clamp((t-28)/49),
    stock:t<77?1:t<86?Math.min(6,2+Math.floor(t-77)):Math.max(1,6-Math.floor((t-86)/2)),lot:t<77?batch:batch+1};
}
export function model(ctx,parent,name,draw){
  const g=new ctx.T.Group();g.name=name;parent.add(g);
  const k=landmarkKit(ctx.T,ctx.materials,g,()=>0);draw(k);k.finish();return g;
}
// Shared luggage frame: shell, paired wheels/handle rails, and grip. Each
// profile keeps its own authored parts and order; placement, animation and
// collision remain with the passenger or baggage-system owner.
// Rows are [primitive, local x, y, z, width, height, depth, optional fixed paint].
function airportCase(carry){
  return {
    shell:[['box',0,.276,0,.336,.47,.20],['box',0,.276,.103,.292,.39,.016]],
    side:[['ball',.111,.04,0,.07,.076,.087,'#383a3c'],
      ['box',.111*.63,carry?.66:.53,0,.021,carry?.33:.09,.021,'#a0afb0']],
    grip:['box',0,carry?.834:.57,0,.184,.035,.042,'#354550']
  };
}
const luggageProfiles={
  street:{
    shell:[['box',0,.329,0,.376,.536,.266],['box',0,.062,0,.335,.072,.235,'#454950'],['box',0,.606,0,.346,.057,.247]],
    side:[['box',.13,.700,-.094,.022,.285,.025,'#aab2ab'],
      ['ball',.141,.048,-.085,.066,.095,.070,'#303b3f'],['ball',.141,.048,.085,.066,.095,.070,'#303b3f'],
      ['box',.106,.216,.136,.063,.32,.013,'#5a6265'],['box',.106,.394,.136,.063,.32,.013,'#5a6265']],
    grip:['box',0,.854,-.094,.303,.050,.048,'#3b4548']
  },
  south:{
    shell:[['box',0,.32,0,.35,.60,.238],['box',0,.62,0,.315,.062,.21]],
    side:[['box',.103,.69,-.078,.027,.28,.027,'#969fa2'],['ball',.14,.062,.065,.063,.099,.059,'#43494c']],
    grip:['box',0,.83,-.073,.241,.058,.045,'#3c474a']
  },
  airport:airportCase(false),airportExtended:airportCase(true)
};
// The existing two-argument call continues to draw the original street case.
export function rollingCase(k,color,style='street',x=0,y=0,z=0){
  const {shell,side,grip}=luggageProfiles[style];
  function part([kind,u,h,v,w,H,d,paint],sign=1){
    k[kind](u?x+u*sign:x,y+h,v?z+v:z,w,H,d,paint??color);
  }
  for(const item of shell)part(item);
  for(const sign of [-1,1])for(const item of side)part(item,sign);
  part(grip);
}
export function actor(ctx,parent,style,child=false,role){
  const person=ctx.seated(style,child,role);parent.add(person.group);return person;
}
const gaitByActor=new WeakMap();
export function walk(person,t,x,y,z,yaw,motion=0,strideLimit=1){
  if(!gaitByActor.has(person))gaitByActor.set(person,{});
  person.group.position.set(x,y,z);person.group.rotation.y=yaw;
  const gait=advanceGait(gaitByActor.get(person),t,x,z,motion,person.group.scale.y*(person.stride??1));
  gait.walk=Math.min(gait.walk,strideLimit);
  person.pose(gait);
}
export function seatActor(person,t,x,z,yaw,offset=.498-.878*(person.stride??1),bend=1){
  walk(person,t,x,offset,z,yaw,0);
  const r=person.rig;
  if(r)for(const suffix of ['L','R']){
    const thigh=r['thigh'+suffix],shin=r['shin'+suffix],foot=r['foot'+suffix];
    if(thigh)thigh.rotation.x+=(-1.54-thigh.rotation.x)*bend;
    if(shin)shin.rotation.x+=(1.54-shin.rotation.x)*bend;
    if(foot)foot.rotation.x*=1-bend;
  }
}

export function visitAt(stops,time){
  const end=stops.findIndex(([at])=>time<at);
  const i=end<0?stops.length-1:Math.max(1,end);
  const [from,x,z,facing,activity]=stops[i-1], [to,X,Z]=stops[i];
  const progress=clamp((time-from)/(to-from)), moving=Math.hypot(X-x,Z-z)>.04;
  const target=facing??Math.atan2(X-x,Z-z), previous=stops[i-2]??stops.at(-2);
  const heading=previous[3]??Math.atan2(x-previous[1],z-previous[2]);
  const delta=target-heading, turn=clamp((time-from)*3.4);
  const yaw=heading+Math.atan2(Math.sin(delta),Math.cos(delta))*turn*turn*(3-2*turn);
  return {x:x+(X-x)*progress,z:z+(Z-z)*progress,yaw,moving,activity,progress};
}

export function shoppingCart(k){
  const wire='#aab8b6', frame='#94a5a3';
  for(const side of [-1,1]){
    const x=side*.29;
    for(const z of [-.32,.35]){
      k.cyl(x,.089,z,.174,.077,.174,'#3a4040',0,0,Math.PI/2);
      k.cyl(x+side*.040,.089,z,.081,.016,.081,frame,0,0,Math.PI/2);
      k.rod(x,.17,z,x,.465,z,.031,frame);
    }
    k.rod(x,.24,-.36,x,.27,.42,.037,frame);
    k.rod(x,.47,-.30,x,1.01,-.48,.043,frame);
    for(let r=0;r<5;r++){
      const h=.48+r*.081, front=.32+r*.034;
      k.rod(x,h,-.32-r*.02,x,h,front,r===4?.029:.017,wire);
    }
    for(let r=0;r<8;r++){
      const z=-.31+r*.089;
      k.rod(x,.48,z,x,.81,z+z*.22,.013,wire);
    }
  }
  for(let i=0;i<5;i++){
    const x=(i-2)*.111;
    k.rod(x,.48,-.32,x,.48,.33,.016,wire);
    const h=.48+i*.081, z=.32+i*.034;
    k.rod(-.29,h,z,.29,h,z,.020,wire);
    k.rod(-.29,h,-z,.29,h,-z,.020,wire);
  }
  k.rod(-.33,1.01,-.48,.33,1.01,-.48,.057,'#315f80');
}

const bicycleStyles=new WeakMap();
export function streetBike(ctx,parent,name,electric,colour,zone,instance=0){
 const {T}=ctx;
 if(!bicycleStyles.has(T))bicycleStyles.set(T,{paint:cyclePaint(T),variants:new Map()});
 const style=zone?residentRide((fleetSeed^colour^Math.imul(instance,2654435761))>>>0,zone,zone==='school'?'school':'day',electric):null;
 const {paint,variants}=bicycleStyles.get(T),key=style?.id??(electric+':'+colour);
 if(!variants.has(key))variants.set(key,fleetGeometry(T,electric,style?.paint??colour,true,false,style));
 const bike=new T.Mesh(variants.get(key),paint);bike.name=name;parent.add(bike);return bike;
}
export function cycleModel(k){
  const steel='#48565a',yellow='#e3ae44';
  for(const z of [-.62,.62]){
    k.cyl(0,.30,z,.53,.09,.53,'#343d40',Math.PI/2,Math.PI/2);
    k.cyl(0,.30,z,.32,.103,.32,'#adb8ae',Math.PI/2,Math.PI/2);}
  k.box(0,.42,0,.31,.13,.91,yellow);k.rod(0,.4,.48,0,1.08,.54,.07,steel);
  k.box(0,1.08,.54,.55,.055,.065,steel);k.box(0,.75,-.18,.33,.14,.45,'#403e39');
  k.box(0,.90,-.56,.54,.49,.51,yellow);k.box(0,1.16,-.56,.57,.05,.54,'#483f35');
}
export function cage(k,loaded=true){
  k.box(0,.22,0,.82,.12,1.02,'#83938f');
  for(const x of [-.37,.37])for(const z of [-.48,.48]){
    k.box(x,1.0,z,.035,1.56,.035,'#aeb9b6');k.ball(x,.105,z,.115,.18,.18,'#373e40');}
  for(let y=.48;y<1.81;y+=.25){k.box(0,y,-.48,.77,.026,.029,'#a2ada8');
    for(const x of [-.37,.37])k.box(x,y,0,.027,.026,.97,'#a2ada8');}
  if(loaded)for(let i=0;i<6;i++){let y=.45+Math.floor(i/2)*.35,z=(i%2-.5)*.46;
    k.box(0,y,z,.69,.33,.43,'#ae976c');k.box(.01,y+.03,z+.218,.38,.14,.009,'#d5e2bb');}
}
export function location(key,name,x,z,yaw,build,away=5){
  return {key,name,x,z,yaw,spawn:[x+Math.sin(yaw)*away,z+Math.cos(yaw)*away,yaw+Math.PI],build};
}
function retail(k,ctx){
  const close=closingShift(k,ctx);
  const {root,floor}=ctx,originY=floor(0,0),steam=[];
  k.box(0,.48,0,1.55,.87,.66,'#778984');k.box(0,.95,0,1.66,.07,.74,'#bbc6ba');
  k.face(0,.56,.337,1.34,.44,printBoard({tag:'街坊早点',title:'现蒸小笼',sub:'早市  ·  手作面点',color:'#734a39'}),0,false,256);
  for(const y of [1.06,1.20,1.34])k.cyl(-.31,y,0,.58,.13,.58,'#c29b67');
  const lid=model(ctx,root,'蒸笼盖',p=>{p.cyl(0,0,0,.60,.074,.60,'#b69260');p.rod(-.06,.04,0,.06,.09,0,.032,'#79684b');});
  const vapor=new ctx.T.MeshBasicMaterial({color:0xf6f4e7,transparent:true,opacity:.24,depthWrite:false});
  for(let i=0;i<5;i++){const v=new ctx.T.Mesh(ctx.materials.ball,vapor);root.add(v);steam.push(v);}
  for(const x of [1.03,2.16])k.box(x,.85,0,.046,1.68,.53,'#54716a');
  for(const y of [.28,.84,1.4])k.box(1.59,y,0,1.17,.048,.56,'#b99f76');
  k.face(1.59,1.61,.02,1.03,.27,printBoard({title:'骑手取餐',tag:'取件区',sub:'核对尾号',color:'#345b50'}),0,false,256);
  const bags=model(ctx,root,'午餐外卖',p=>{for(let i=0;i<3;i++){const x=1.29+i%2*.53,y=.46+Math.floor(i/2)*.56;p.box(x,y,.08,.29,.33,.26,'#b79466');p.rod(x-.055,y+.15,.07,x,y+.23,.07,.019,'#7f6952');}});
  const order=model(ctx,root,'骑手领取的纸袋',p=>{p.box(0,0,0,.28,.32,.23,'#b99063');
    for(const x of [-.061,.061])p.rod(x,.16,0,x*.6,.23,0,.014,'#78684d');
    p.box(0,.045,.118,.11,.089,.009,'#ede6d6');});
  const table=model(ctx,root,'折叠夜市桌',p=>{p.box(0,0,0,1.60,.085,.74,'#b58e67');
    for(const s of [-1,1]){p.rod(s*.65,-.76,.28,s*.29,0,-.23,.047,'#606a63');p.rod(s*.28,-.76,-.28,s*.64,0,.23,.047,'#606a63');}});
  const seats=[-1,1].map(s=>model(ctx,root,'收摊木凳',p=>{p.box(0,0,0,.38,.065,.38,'#97836b');for(const a of [-1,1])for(const b of [-1,1])p.box(a*.14,-.20,b*.14,.041,.39,.041,'#5a665c');}));
  const lamp=model(ctx,root,'摊档灯串',p=>{for(let i=0;i<6;i++)p.ball(-3+i*.31,2.07-.08*Math.sin(i*.63),.02,.115,.17,.115,'#ffe7a1');});
  k.rod(-3.15,.06,0,-3.15,2.17,0,.045,'#6d7468');k.rod(-3.15,2.17,0,-1.18,2.12,0,.025,'#454b45');k.rod(-1.18,2.12,0,-1.18,0,0,.045,'#6d7468');
  const staff=actor(ctx,root,0),courier=actor(ctx,root,2);
  const moto=model(ctx,root,'取餐电动车',cycleModel);
  return {update(t,dt,near){
    close(t);const phase=day.stage,f=day.within,trip=t%15,moving=trip<4?1-clamp(trip/4):clamp((trip-6)/4);
    lid.position.set(-.31,originY+1.46+(phase===0?.21*(.5+.5*Math.sin(t*1.25)):0),0);lid.rotation.z=phase===0?.12*Math.sin(t*1.25):0;
    steam.forEach((v,i)=>{v.visible=phase===0;const f=(i/5+t*.56)%1;v.scale.setScalar(.06+.21*f);v.position.set(-.31+Math.sin(f*4+i)*.075,originY+1.48+f*.73,.08);});
    bags.visible=phase===1;lamp.visible=phase===2;courier.group.visible=moto.visible=phase===1&&near<55;
    const px=1.62+moving*1.55,pz=.77+moving*.63;
    walk(courier,t,px,floor(px,pz),pz,trip<4?-1.97:trip<6?Math.PI:trip<10?1.18:-.9,trip<4||trip>=6&&trip<10?.68:0);
    const carrying=trip>=5.5&&trip<11;order.visible=phase===1;order.rotation.y=carrying?courier.group.rotation.y:0;
    if(trip<5.5)order.position.set(1.82,originY+1.035,.11);
    else if(carrying){order.position.set(px-.19,floor(px,pz)+.77,pz-.05);courier.rig.forearmR.rotation.x=-.74;}
    else order.position.set(3.89,floor(3.45,1.45)+1.34,1.10);
    if(trip>=4&&trip<5.5){courier.rig.armR.rotation.x=-1.10;courier.rig.forearmR.rotation.x=-.59;}
    moto.position.set(3.45,floor(3.45,1.45),1.45);moto.rotation.y=-.9;
    const open=phase===2?clamp(f/3):phase===3?1-clamp(f/4):0;
    table.position.set(-2.18,originY+.81,.52);table.rotation.x=(1-open)*1.27;
    seats.forEach((s,i)=>{s.position.set(-2.55+i*.78,originY+.45+(1-open)*.44,.52+open*.82);s.rotation.z=(1-open)*Math.PI;});
    walk(staff,t,phase>1?-2.6:-.22,originY,-.57,phase>1?.25:0);staff.rig.forearmR.rotation.x=-.76+.25*Math.sin(t*1.9);
  }};
}
function loadingDock(k,ctx){
  const {root,floor}=ctx;
  k.box(0,1.96,-.40,8.3,3.88,.6,'#b7b9aa');
  k.box(-1.72,1.41,-.064,2.1,2.77,.15,'#33474b');
  for(let i=0;i<10;i++)k.box(1.38,.20+i*.30,-.03,2.77,.28,.14,'#82908c');
  const leaf=model(ctx,root,'收货通道滑门',p=>{p.box(0,1.34,0,1.99,2.62,.072,'#829797');p.box(0,1.71,.044,1.43,.45,.016,'#b2c4bd');p.box(.78,1.02,.065,.034,.24,.029,'#405651');});
  k.solid(0,-.4,4.15,.30,3.9);
  for(let i=0;i<5;i++)for(const x of [-.20,2.85])k.box(x,.032,1.2+i*1.4,.09,.02,.84,'#c8ab62');
  k.face(-1.72,3.08,-.04,2.21,.42,printBoard({tag:'收货通道',title:'员工入口',sub:'生鲜物流',color:'#31556a'}),0,false,256);
  for(const x of [-3.34,3.35]){k.cyl(x,.53,.60,.14,1.06,.14,'#dcb65a');k.cyl(x,.58,.60,.145,.28,.145,'#414e50');}
  const truck=commercialVehicle(ctx.T,'truck',0x446d79);
  truck.name='倒库配送车';truck.scale.z=.86;root.add(truck);
  fleetPrint(ctx.T,truck,'truck','仓储配送');
  let lastDistance;
  const cart=model(ctx,root,'收货笼车',cage),worker=actor(ctx,root,1);
  return {update(t){const s=shipment(day.time),n=s.t;const dist=n<11?11*(1-clamp(n/11)):n>31?11*clamp((n-31)/12):0;
    leaf.position.set(-1.72-1.99*Math.sin(Math.PI*clamp((n-13)/19)),floor(-1.72,0),.025);
    truck.userData.roll(dist-(lastDistance??dist));lastDistance=dist;
    truck.visible=n<44;truck.position.set(1.25,floor(1.25,3.40+dist),3.40+dist);
    const f=s.loading,x=1.20-2.92*clamp(f*1.8),z=1.55-2.8*clamp((f-.42)/.58);
    cart.visible=worker.group.visible=n>=11&&n<28;cart.position.set(x,floor(x,z)+.025,z);walk(worker,t,x,floor(x,z+.58),z+.58,-Math.PI,.64);
  }};
}
export function warehouseDelivery(ctx){
  const {root}=ctx,cart=model(ctx,root,'饮料补货笼车',cage),worker=actor(ctx,root,1);
  const rack=model(ctx,root,'饮品补货端架',p=>{
    p.box(0,.15,0,1.92,.21,.82,'#947f60');
    p.face(0,1.68,-.32,1.65,.43,printBoard({tag:'A 区  ·  当日到货',title:'气泡水',sub:'330 mL × 12　整件陈列',color:'#315b75'}),0,false,256);});
  rack.position.set(4.6,0,-34.35);
  const packs=Array.from({length:6},(_,i)=>model(ctx,rack,'补货整箱',p=>{const x=(i%3-1)*.57,y=.43+Math.floor(i/3)*.36;
    p.box(x,y,0,.54,.34,.65,'#92b8aa');p.box(x,y,.33,.44,.15,.014,'#e3e9cb');for(let j=0;j<3;j++)p.cyl(x-.14+j*.14,y+.181,0,.10,.041,.11,'#a8c5b7');}));
  const door=model(ctx,root,'收货门',p=>{p.box(0,1.32,0,2.02,2.63,.10,'#627c7e');p.box(0,1.67,.063,.44,.43,.035,'#a4c1ba');});
  door.position.set(.62,0,-123.75);
  return ()=>{const s=shipment(day.time),f=s.shelving;
    cart.visible=worker.group.visible=s.t>=28&&s.t<83;
    const run=f*94.75,x=.62+Math.max(0,run-90.75),z=-123.75+Math.min(90.75,run),turn=run>=90.75;
    cart.position.set(x,0,z);cart.rotation.y=turn?Math.PI/2:0;walk(worker,day.time,x-(turn?.72:0),0,z-(turn?0:.74),cart.rotation.y,f<1?.75:0);door.rotation.y=-1.32*Math.sin(Math.PI*clamp((s.t-27)/10));
    packs.forEach((g,i)=>g.visible=i<s.stock);};
}
export const dailySites=[
  location('dailyMall','正大广场 · 街坊早点与夜摊',99.2,-348.8,.8,retail),
  location('dailyOufeng','欧风街 · 街坊食档',147.0,-50.28,-.18,retail),
  {...location('dailyDock','山姆 · 后场收货口',1212,79.8,Math.PI,loadingDock),spawn:[1218.4,68.4,-.52]}
];
