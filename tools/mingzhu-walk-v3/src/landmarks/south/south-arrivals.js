import {actor,model,rollingCase,seatActor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {line4Colors} from '../../metro/metro-ride.js';
import {clamp01,inRect} from '../venues/venue-walk.js';

export const arrivalsLevel=-3.65;
export const arrivalStair=[-28.65,-51.14,-22.45,-38.33];
const hall=[-30.78,-24.82,30.82,24.69];
const throat=[-29.17,-39.06,-14.43,-24.18];
export const arrivalBounds=[hall[0],throat[1],hall[2],hall[3]];
const gateZ=-31.45;
const lanes=[-27.52,-24.72,-21.94,-19.16,-16.36];
const metroDoors=[
  {key:'metro1',line:1,x:8.65,z:8.42,mark:'#bf5056',title:'1 号线',sub:'B3　望湖城 / 大东门'},
  {key:'metro4',line:4,x:22.90,z:8.42,mark:line4Colors.sign,title:'4 号线',sub:'B4　天鹅湖 / 图书馆'},
];
const links=[
  {key:'southNorthSquare',x:5.7,z:-22.99,angle:0,title:'北广场',sub:'返回地面广场'},
  {key:'southSouthSquare',x:-10.8,z:22.80,angle:Math.PI,title:'南广场',sub:'地面步行 / 接站等候'},
  {key:'southRideHub',x:29.10,z:-7.54,angle:-Math.PI/2,title:'P4 网约车区',sub:'前往接驳上车点'},
];
const waypoints=[
  [8.65,8.42,'#dd8385'],[22.9,8.42,line4Colors.display],[5.7,-22.99,'#79c0a4'],[-10.8,22.8,'#79c0a4'],[29.1,-7.54,'#79c0a4'],
];
export const arrivalZones=[
  [...hall,'#71848a','B1 到达大厅'],[...throat,'#80908a','到达西 1'],
  [-28.4,-32,-15.4,-31,'#b39c65',''],[8.1,7.4,9.2,8.4,'#bc5d68',''],[22.4,7.4,23.4,8.4,line4Colors.sign,''],
];
export const arrivalMarks=waypoints;

export function arrivalGrade(z,platform){
  const down=clamp01((z-arrivalStair[1])/(arrivalStair[3]-arrivalStair[1]));
  return platform*(1-down)+arrivalsLevel*down;
}

const nearby=(x,z,spot,r)=>Math.hypot(x-spot.x,z-spot.z)<r;
const signColor='#233d48', warm='#f4e7b6', stoneColor='#c9cac1', steelColor='#a1afaf';

function sign(k,x,y,z,w,h,heading,labels,{yaw=0,color=signColor,badge='B1'}={}){
  k.box(x,y,z,w+.066,h+.059,.103,'#586d74',yaw);
  k.face(x+Math.sin(yaw)*.058,y,z+Math.cos(yaw)*.058,w,h,(g,W,H)=>{
    g.fillStyle=color;g.fillRect(0,0,W,H);g.textBaseline='middle';
    const accent=W*(labels.length? .125:.16);
    g.fillStyle='#93afa7';g.fillRect(0,0,W,H*.036);
    g.fillStyle=warm;g.font=`700 ${Math.round(H*.40)}px sans-serif`;g.fillText(badge,W*.037,H*.51,accent-W*.057);
    g.fillStyle='#f4f4e9';g.font=`700 ${Math.round(H*.44)}px "Noto Sans CJK SC",sans-serif`;
    g.fillText(heading,accent,H*.51,W*(labels.length?.46:.77));
    g.font=`500 ${Math.round(H*.235)}px "Noto Sans CJK SC",sans-serif`;g.fillStyle='#cadcd7';g.textAlign='right';
    g.fillText(labels,W*.968,H*.53,W*.38);
  },yaw,true,576);
}

function raisedMap(k,x,y,z){
  k.box(x,y,z,2.96,1.64,.112,'#627277');
  k.face(x,y,z+.065,2.88,1.56,(g,W,H)=>{
    g.fillStyle='#e5e9e1';g.fillRect(0,0,W,H);
    g.fillStyle='#284555';g.fillRect(0,0,W,H*.23);g.fillStyle='#f0f5eb';
    g.font=`700 ${Math.round(H*.107)}px sans-serif`;g.fillText('合肥南站 · 到达层换乘',W*.046,H*.155,W*.91);
    const fields=[['B1','国铁到达 / 广场与接驳','#47746b'],['B2','轨道站厅','#49687a'],
      ['B3','1 号线 / 5 号线站台','#a8525b'],['B4','4 号线站台',line4Colors.sign]];
    fields.forEach(([floor,name,color],i)=>{
      const top=H*(.275+.148*i);
      g.fillStyle=color;g.fillRect(W*.053,top,W*.16,H*.105);g.fillStyle='#f8f4e4';
      g.font=`700 ${Math.round(H*.077)}px sans-serif`;g.fillText(floor,W*.083,top+H*.078);
      g.fillStyle='#294654';g.font=`500 ${Math.round(H*.081)}px sans-serif`;g.fillText(name,W*.255,top+H*.075,W*.69);
    });
    g.fillStyle='#526c73';g.font=`500 ${Math.round(H*.055)}px sans-serif`;
    g.fillText('国铁到达旅客按安检互信通道换乘',W*.055,H*.948,W*.90);
  },0,true,512);
}

function ticketGate(v,k,h,x,slate,steel,glass,index){
  for(const side of [-1,1]){
    const s=x+side*.88;
    k.finishBox(steel,s,h+.52,gateZ,.32,1.03,1.60,steelColor);
    k.finishBox(slate,s,h+1.04,gateZ,.338,.086,1.58,'#526476');
    k.box(s,h+.65,gateZ-.805,.15,.29,.023,'#526b75');
    k.box(s,h+1.045,gateZ-.51,.174,.022,.28,'#283940');
    k.box(s,h+1.061,gateZ-.51,.13,.015,.114,'#506e73');
  }
  const wings=[];
  for(const side of [-1,1]){
    const pivot=new v.T.Group();pivot.position.set(x+side*.69,h+.545,gateZ+.16);v.root.add(pivot);
    const panel=v.mesh(pivot,v.materials.panel,glass,'出站闸机 · 活动翼门');
    panel.scale.set(.68,.71,1);panel.position.x=-side*.34;
    wings.push({pivot,side});
  }
  const material=v.material({color:0xb87560,toneMapped:false},true);
  const status=v.mesh(v.root,v.materials.unit,material,'到达闸机状态 '+(index+1));
  status.scale.set(.16,.043,.029);status.position.set(x-.88,h+.86,gateZ-.814);
  status.userData.open=0;
  return {x,status,wings,amount:0};
}

function route(stops,speed){
  let time=0;
  return stops.flatMap(([x,z,wait=0,activity],i)=>{
    if(i)time+=Math.hypot(x-stops[i-1][0],z-stops[i-1][1])/speed;
    const end=[time,x,z,undefined,activity];
    if(!wait)return [end];
    time+=wait;return [end,[time,x,z]];
  });
}

export function southArrivals(v,makePerson,platform,doors){
  const {T,materials}=v,ctx={T,materials,seated:makePerson},h=arrivalsLevel;
  const deck=new T.Group();deck.name='合肥南站 · B1 到达大厅与换乘';v.root.add(deck);
  const k=v.kit(deck),gatesKit=v.kit(),colliders=[];
  const stone=interiorFinish(T,'platformGranite'),steel=interiorFinish(T,'steel');
  const acoustic=interiorFinish(T,'acoustic'),slate=interiorFinish(T,'powderCoat'),concrete=interiorFinish(T,'concrete');
  const tactile=interiorFinish(T,'tactile'),benchFinish=interiorFinish(T,'perforatedSeat'),lamp=interiorLight(T);
  function slab([left,near,right,far],base,thickness,finish,color){
    k.finishBox(finish,(left+right)*.5,base-thickness*.5,(near+far)*.5,right-left,thickness,far-near,color);
  }
  const throatSlab=[throat[0],throat[1],throat[2],hall[1]];
  slab(hall,h,.19,stone,'#c3c8bf');slab(throatSlab,h,.18,stone,'#b4c2bf');
  slab([hall[0],hall[1],hall[2],23.78],-.28,.16,acoustic,'#d3d8cf');
  slab(throatSlab,-.28,.16,acoustic,'#d3d8cf');
  const trim='#718591';
  const wallTile=interiorFinish(T,'enamel');
  function wall(x,z,w,d){
    k.finishBox(wallTile,x,h+1.61,z,w,3.22,d,stoneColor);
    k.finishBox(steel,x,h+.10,z,w+.009,.18,d+.009,trim);
  }
  wall(-30.85,-.07,.19,49.77);wall(30.93,-.07,.19,49.77);
  wall(-30.02,-24.94,1.38,.19);
  wall(8.18,-24.94,45.15,.19);wall(-29.24,-31.94,.16,14.31);wall(-14.37,-31.94,.16,14.31);
  wall(-4.15,24.83,53.1,.19);wall(30.14,24.83,1.58,.19);
  for(const x of [-26.3,-11.55,11.73,27.2])for(const z of [-18.2,-5.8,16.3]){
    k.finishBox(concrete,x,h+1.6,z,.79,3.21,.71,'#b2b8b1');
    k.finishBox(steel,x,h+.20,z,.82,.40,.74,'#78888b');
    colliders.push([x-.39,z-.36,x+.39,z+.36]);
  }
  for(const x of [-21.7,-7.3,7.3,21.7])for(let z=-21;z<23;z+=5.4){
    k.finishBox(acoustic,x,-.451,z,12.85,.109,.33,'#b1bcb2');
    k.finishBox(lamp,x,-.537,z,10.69,.045,.095,'#f0ebd9');
  }
  for(const z of [-36.56,-33.40,-28.60]){
    k.box(-22.3,-.56,z,13.6,.11,.29,'#a3b6b1');
    k.finishBox(lamp,-22.3,-.624,z,11.5,.057,.103,'#fff0d8');
  }
  for(let x=-11.8;x<12;x+=.29)k.finishBox(slate,x,-.474,-8.34,.112,.064,13.3,'#425059');
  for(const x of [-22.3,-15.8,-5.1,5.1,15.8,22.3]){
    k.finishBox(stone,x,h+.012,1.15,.15,.023,47.2,'#a6b1ad');
  }
  k.finishBox(tactile,-24.72,h+.016,-35.27,.37,.037,6.37,'#cfab63');
  k.finishBox(tactile,-19.20,h+.016,-21.45,10.79,.036,.36,'#d2b278');
  k.finishBox(tactile,-13.78,h+.018,-8.11,.36,.040,27.0,'#d4b16f');
  k.finishBox(tactile,4.45,h+.02,4.66,35.4,.038,.37,'#ceab68');
  for(const [x,heading,code,col] of [[-23.1,'←　北广场','地面','#528276'],[-11.9,'→　南广场','接站','#538176'],[3.5,'↑　地铁','1 · 4','#4b635e'],[19.0,'↑　P4','网约车','#596f86']]){
    k.face(x,h+.018,-17.5,3.68,.53,(g,W,H)=>{
      g.fillStyle=col;g.fillRect(0,0,W,H);g.fillStyle='#f4efe1';g.font=`700 ${Math.round(H*.53)}px sans-serif`;
      g.textBaseline='middle';g.fillText(heading,W*.073,H*.53,W*.64);g.font=`500 ${Math.round(H*.33)}px sans-serif`;g.fillText(code,W*.75,H*.53,W*.23);
    },0,true,384);
    deck.children.at(-1).rotation.set(-Math.PI/2,-Math.PI/2,0,'YXZ');
  }
  sign(k,-25.5,platform+2.23,-50.08,4.86,.60,'向前下楼出站','B1 到达层',{yaw:Math.PI,badge:'12A'});
  sign(k,-22.0,h+2.49,-34.03,12.6,.78,'到达西 1　↑','铁路出站',{yaw:Math.PI,badge:'B1'});
  sign(k,-22.0,h+2.54,-26.35,12.42,.72,'到达西 1','铁路到达 · 出站通道',{badge:'B1'});
  sign(k,-13.91,h+2.54,-19.55,9.50,.76,'↑　地铁与 P4','← 北广场　　南广场 →',{yaw:-Math.PI/2});
  sign(k,16.32,h+2.68,2.92,13.7,.75,'轨道交通换乘','B2　轨道站厅　↓');
  sign(k,-25.62,h+2.09,-6.18,3.9,.64,'西换乘厅','出租车 / 机场大巴',{yaw:Math.PI/2});
  for(const spot of metroDoors){
    const {x,z,mark,line,title,sub}=spot,wallZ=z-1.93;
    for(const side of [-1,1]){
      k.finishBox(slate,x+side*1.82,h+1.22,wallZ,.14,2.42,.71,trim);
      k.finishBox(steel,x+side*1.65,h+.64,z-.47,.088,1.28,3.33,steelColor);
    }
    k.finishBox(slate,x,h+1.3,wallZ-.49,3.56,2.58,.07,'#4d655f');
    sign(k,x,h+2.25,wallZ+.12,3.60,.66,title,sub,{badge:String(line),color:mark});
    k.finishBox(tactile,x,h+.026,z-.91,3.35,.041,.39,'#d8b570');
    k.finishBox(stone,x,h+.021,z-.47,3.33,.037,2.27,'#b5beb7');
    colliders.push([x-1.8,wallZ-.57,x+1.8,wallZ-.40]);
  }
  for(const [i,{x,z,angle,title,sub}] of links.entries()){
    const s=Math.sin(angle),c=Math.cos(angle),X=x-.95*s,Z=z-.95*c;
    k.finishBox(steel,X,h+1.07,Z,3.73,2.14,.12,'#869d9d',angle);
    k.finishBox(slate,X+.065*s,h+1.08,Z+.065*c,3.47,1.96,.017,'#aaafab',angle);
    k.finishBox(steel,X+.084*s,h+1.02,Z+.084*c,.09,1.88,.045,'#708585',angle);
    sign(k,X+.142*s,h+2.39,Z+.142*c,3.81,.65,title+'　↑',sub,{yaw:angle,color:'#38685f'});
    const wide=i===2?[X-.15,Z-1.86,X+.15,Z+1.86]:[X-1.86,Z-.15,X+1.86,Z+.15];
    colliders.push(wide);
  }
  const desk={x:-2.3,z:-5.83};
  k.finishBox(slate,desk.x,h+.52,desk.z,4.96,1.04,1.50,'#53776f');
  k.finishBox(interiorFinish(T,'quartz'),desk.x,h+1.08,desk.z,5.09,.092,1.61,'#e4e6d7');
  k.box(desk.x+.95,h+1.26,desk.z-.19,.60,.313,.065,'#314a57');
  sign(k,desk.x,h+2.27,desk.z,4.83,.54,'问询与接站','东侧公交 / 西侧出租',{badge:'B1',color:'#416960'});
  raisedMap(k,-6.57,h+1.40,-5.8);colliders.push([desk.x-2.55,desk.z-.83,desk.x+2.55,desk.z+.83],[-8.05,-5.95,-5.08,-5.66]);
  for(const x of [-6.32,-15.84,14.55]){
    const z=17.10;
    k.finishBox(benchFinish,x,h+.41,z,3.21,.105,.53,'#718990');
    k.finishBox(benchFinish,x,h+.73,z+.27,3.23,.48,.093,'#8ea0a0');
    for(const side of [-1,1]){
      k.finishBox(steel,x+side*1.26,h+.21,z,.11,.42,.45,steelColor);
      k.box(x+side*1.43,h+.69,z,.045,.07,.50,steelColor);
    }
    k.finishBox(steel,x-1.96,h+.47,z+.23,.37,.93,.48,'#7a8a89');
    k.box(x-1.96,h+.75,z-.025,.23,.089,.022,'#3c5259');
    colliders.push([x-1.62,z-.32,x+1.62,z+.40],[x-2.17,z-.04,x-1.73,z+.48]);
  }

  const gateGlass=v.glass(0xa1c7c5);
  const gates=lanes.map((x,i)=>ticketGate(v,gatesKit,h,x,slate,steel,gateGlass,i));
  const staff=actor(ctx,deck,2,false,'staff');staff.group.name='到达层问询人员';
  const seated=[[-5.71,17.10],[-16.32,17.10]].map(([x,z],i)=>({x,z,person:actor(ctx,deck,i+1),bag:luggage(deck,i+3)}));
  function luggage(group,i){
    const colors=['#5f6e7e','#9a635c','#627e74','#9b8a68'];
    return model(ctx,group,'到达旅客的行李箱',k=>rollingCase(k,colors[i%colors.length]));
  }
  function moving(group,i,name){
    const person=actor(ctx,group,i+1);person.group.name=name;
    return {person,bag:luggage(group,i)};
  }
  const rail=Array.from({length:3},(_,i)=>{
    const lane=i+1,gx=lanes[lane],stairX=-27.58+i*.84;
    const end=i===0?[8.65,8.4]:i===1?[5.7,-22.8]:[22.9,8.2];
    const path=route([[doors[i%doors.length]+(i===2?.6:0),-66.37],[doors[i%doors.length],-56.06],
      [stairX,-54.75],[stairX,-39.20],[gx,-33.05],[gx,gateZ-.91,.70,'刷票出站'],[gx,gateZ+1.31],
      [gx+1.44,-24.09],[-11.75,-16.65],end],1.49+i*.04);
    return {...moving(v.root,i,'高铁下车旅客'),path,lane,offset:27.82+i*1.61};
  });
  const ambience=[
    [[-24.92,-21.8],[-16.0,-17.9],[-10.8,-.8],[-7.7,16.05,2.3,'等候接站']],
    [[25.3,-19.4],[22.24,-11.5],[19.1,1.1],[22.9,8.42,2.1,'查看地铁指引']],
    [[-25.8,4.1],[-19.2,5.4],[-12.3,-2.1],[-6.65,-3.87,3.0,'查看换乘地图']],
    [[4.13,-22.9],[3.8,-16.3],[.4,-9.65],[-.98,-4.20,4.6,'向服务台问路']],
    [[-10.81,22.8],[-8.20,14.13],[-7.9,3.2],[8.65,8.4,3.4,'查看地铁指引']],
    [[-11.55,-18.02],[1.35,-16.7],[15.70,-12.7],[29.0,-7.60,3.9,'等候网约车']],
  ].map((points,i)=>({...moving(deck,i+4,'B1 到达与换乘旅客'),path:route(points,.97+i*.043),offset:i*10.7}));

  function move(guest,time,phase,y,reverse=false){
    const {x,z,yaw:forward,moving,activity}=visitAt(guest.path,phase),Y=y(z);
    const yaw=forward+(reverse?Math.PI:0);
    guest.person.group.visible=guest.bag.visible=true;
    guest.person.group.name=guest.lane!==undefined?'高铁下车旅客':activity?'到达厅 · '+activity:'B1 到达与换乘旅客';
    guest.person.group.userData.activity=activity??'步行';
    walk(guest.person,time,x,Y,z,yaw,moving?.67:0);
    const c=Math.cos(yaw),s=Math.sin(yaw),Z=z-s*.32-c*.53;
    guest.bag.position.set(x+c*.32-s*.53,y(Z),Z);guest.bag.rotation.set(moving?-.15:0,yaw,0);
    guest.person.rig.forearmR.rotation.x=activity==='刷票出站'?-1.13:.47;
    if(!moving)guest.person.rig.head.rotation.y=.32;
    return z;
  }
  function floor(x,z,openLane){
    if(!(inRect(x,z,hall,.23)||inRect(x,z,throat,.23)))return null;
    if(z<gateZ+.83&&z>gateZ-.83&&(openLane<0||Math.abs(x-lanes[openLane])>.59))return null;
    if(colliders.some(box=>inRect(x,z,box,-.24)))return null;
    return h;
  }
  function target(x,z,fromPlatform,openLane){
    if(fromPlatform&&z<gateZ-.35&&z>gateZ-2.44){
      const lane=lanes.findIndex(X=>Math.abs(X-x)<.89);
      if(lane>=0&&lane!==openLane)return {key:'exitGate',label:'刷票出站',lane};
    }
    const link=links.find(spot=>nearby(x,z,spot,1.58));
    if(link)return {...link,label:'前往'+link.title};
    const metro=metroDoors.find(spot=>nearby(x,z,spot,2.57));
    if(metro&&z>metro.z-.26)return {...metro,label:'前往 '+metro.line+' 号线'};
    if(Math.abs(x+6.57)<1.44&&z> -5.66&&z< -3.66)return {key:'arrivalMap',label:'查看到达层换乘图'};
    if(z>desk.z+.73&&nearby(x,z,desk,2.64))return {key:'arrivalHelp',label:'咨询到达厅服务台'};
    return null;
  }
  function update(p,t,shift,fromPlatform,openLane,dt){
    const below=p.y<.22,visible=p.y<platform+.13;
    deck.visible=visible;
    const active=new Set();
    for(const guest of rail){
      const phase=(shift-guest.offset+108)%108;
      guest.person.group.visible=guest.bag.visible=visible&&phase<guest.path.at(-1)[0];
      if(!guest.person.group.visible)continue;
      const position=move(guest,t,phase,z=>z>gateZ+.1?h:arrivalGrade(z,platform));
      if(Math.abs(position-gateZ)<1.86)active.add(guest.lane);
    }
    // The arrival gates open for the player and for passengers carrying a simulated rail ticket.
    for(const [i,gate] of gates.entries()){
      const enabling=active.has(i)||(fromPlatform&&openLane===i);
      gate.amount+=(Number(enabling)-gate.amount)*(1-Math.exp(-16*dt));
      for(const {pivot,side} of gate.wings)pivot.rotation.y=side*gate.amount*Math.PI*.47;
      gate.status.material.color.set(enabling?'#87d2a5':'#be816c');gate.status.userData.open=gate.amount;
    }
    staff.group.visible=below;if(below)walk(staff,t,desk.x,h,desk.z-1.12,0);
    for(const row of seated){
      row.person.group.visible=row.bag.visible=below;
      if(below){seatActor(row.person,t,row.x,row.z,Math.PI,h-.39);row.bag.position.set(row.x+.34,h,row.z-.55);}
    }
    for(const guest of ambience){
      const span=guest.path.at(-1)[0],elapsed=(t+guest.offset)%(span*2+20);
      guest.person.group.visible=guest.bag.visible=below&&elapsed<span*2;
      if(guest.person.group.visible){
        const reverse=elapsed>span;
        move(guest,t,reverse?span*2-elapsed:elapsed,()=>h,reverse);
      }
    }
  }
  return {floor,target,update,throughGates:z=>z>gateZ+1.06};
}
