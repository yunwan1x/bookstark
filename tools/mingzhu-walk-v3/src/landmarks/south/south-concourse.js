import {platformScene} from '../../transit/rail-yard.js';
import {southHall} from '../../transit/rail-landmarks.js';
import {actor,model,seatActor,walk} from '../../gameplay/daily-life.js';
import {pathLine} from '../parks/feicui-lake.js';
import {coachDoor,coachSpacing,railShift,southPassengerTrain} from './south-rail.js';
import {railCabin,railCoaches} from '../../transit/rail-cabin.js';
import {clamp01,inRect,venueMap,venueScene,venueWalker,venueContactShadow} from '../venues/venue-walk.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {arrivalBounds,arrivalGrade,arrivalMarks,arrivalStair,arrivalZones,arrivalsLevel,southArrivals} from './south-arrivals.js';

const upper=4.72,transfer=arrivalsLevel,platform=1.22;
const lobby=[-30.8,-10.5,30.8,40.2],waiting=[-30.8,-34.7,30.8,8.95],trackside=[-192,-66.1,192,-49.4];
const stairs=[[-13.8,8.88,-8.0,18.5],[8.0,8.88,13.8,18.5]];
const ramp=[23.7,24.3,29.1,35.9];
const surfaces=[lobby,waiting,arrivalBounds,trackside];
const colors={ink:'#344651',metal:'#849399',stone:'#d3d2c9',tile:'#9faaa9',gold:'#e0c288',rail:'#64777c',panel:'#b4beb9'};
const origin=[0,36.6,Math.PI];
const lines=[['观景01','合肥南站往返','12A'],['G1936','上海虹桥','10A'],['G7682','杭州东','11B'],['G1749','武汉','16A']];
const boardX=car=>8.7145-car*coachSpacing;
const boardingDoors=Array.from({length:railCoaches},(_,i)=>boardX(i));

function boardArt(state,minute){
  return (g,w,h)=>{
    const f=h/360;g.save();g.scale(w/760,f);g.fillStyle='#152935';g.fillRect(0,0,760,360);
    g.fillStyle='#2d4c5e';g.fillRect(0,0,760,61);g.fillStyle='#e8eddf';
    g.font='bold 42px sans-serif';g.fillText('出发列车',24,44);
    g.font='22px sans-serif';g.fillText('模拟车次  /  DEPARTURES',426,39);
    g.fillStyle='#89a9af';g.font='22px sans-serif';g.fillText('车次　　　终到站　　　　　检票口　　　　状态',25,101);
    for(let i=0;i<lines.length;i++){
      const y=123+i*56,[train,to,gate]=lines[i];
      if(i%2===0){g.fillStyle='#223743';g.fillRect(12,y,736,54);}
      g.font='bold 29px monospace';g.fillStyle='#e8dcad';g.fillText(train,27,y+37);
      g.font='26px sans-serif';g.fillStyle='#e4e9da';g.fillText(to,185,y+37);
      g.fillText(i===0?'12A':gate,411,y+37);
      g.fillStyle=i===0&&(state.door>.78)?'#90ddaa':i===0?'#e9cf91':'#acbfbb';
      g.fillText(i===0?state.phase:'候车',543,y+37);
    }
    g.fillStyle='#9fb3b2';g.font='18px sans-serif';g.fillText('合肥南站　游戏时间 '+minute,24,350);g.restore();
  };
}
function chair(k,fabric,shade,x,z,length,yaw=0,openSeats){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  const b=(u,y,v,...rest)=>k.box(x+c*u+s*v,y,z-s*u+c*v,...rest,yaw);
  const pad=(u,y,v,...rest)=>k.finishBox(fabric,x+c*u+s*v,y,z-s*u+c*v,...rest,yaw);
  k.plant(shade,x,.012,z,length*1.13,1.09,1,'#ffffff',yaw,-Math.PI/2);
  b(0,.27,0,length,.08,.52,'#68767e');
  for(const dx of [-length*.39,length*.39])b(dx,.21,0,.13,.42,.57,'#78868b');
  for(let i=0;i<Math.floor(length/.54);i++){
    const u=(i+.5-Math.floor(length/.54)*.5)*.54;
    pad(u,.46,0,.49,.084,.54,openSeats?'#20558c':'#687f8a');pad(u,.795,-.245,.49,.59,.091,openSeats?'#28649e':'#7e959e');
    if(openSeats)openSeats.push({x:x+c*u,z:z-s*u,yaw});
    else b(u-.249,.65,-.035,.036,.028,.43,'#a8b2ad');
  }
}
function baggage(ctx,root,index){
  return model(ctx,root,'旅客拉杆箱',k=>{
    const color=['#697b88','#a36760','#4a575e','#ae946a'][index%4];
    k.box(0,.32,0,.35,.60,.238,color);k.box(0,.62,0,.315,.062,.21,color);
    for(const s of [-1,1]){
      k.box(s*.103,.69,-.078,.027,.28,.027,'#969fa2');
      k.ball(s*.14,.062,.065,.063,.099,.059,'#43494c');
    }
    k.box(0,.83,-.073,.241,.058,.045,'#3c474a');
  });
}
function stairsModel(k,stone,steel,[x0,z0,x1,z1],bottom,top,stepStart){
  const length=z1-z0,w=x1-x0,x=(x1+x0)*.5;
  const n=Math.round(Math.abs(top-bottom)/.155);
  for(let i=0;i<n;i++){
    const z=z1-(i+.5)*length/n,y=bottom+(top-bottom)*(i+.5)/n;
    k.finishBox(stone,x,y-.115,z,w,.25,length/n+.025,i%2?'#b1bbba':'#bdc5c3');
    k.finishBox(steel,x,y+.014,z+.48*length/n,w,.021,.037,i===0?'#d3ad62':'#71818b');
  }
  for(const X of [x0+.067,x1-.067]){
    for(let i=0;i<8;i++){
      const f=i/7,z=z1-length*f,y=bottom+(top-bottom)*f;
      k.box(X,y+.57,z,.079,1.15,.079,'#71868a');
    }
    k.rod(X,top+1.13,z0,X,bottom+1.13,z1,.071,'#60747b');
    k.rod(X,top+.43,z0,X,bottom+.43,z1,.040,'#9eaba8');
  }
  k.box(x,stepStart+.018,z1+.38,w,.036,.72,colors.gold);
}

export function southConcourse(T,materials,entry,makePerson,audio,clock,enterMetro,leaveTransfer,railView){
  const v=venueScene(T,materials,entry,0xc1d5df),k=v.kit(),crowd={T,materials,seated:makePerson};
  const floor=interiorFinish(T,'railGranite'),stone=interiorFinish(T,'platformGranite');
  const waitingFloor=interiorFinish(T,'railPolished'),liner=interiorFinish(T,'railLiner');
  const steel=interiorFinish(T,'steel'),fabric=interiorFinish(T,'seatVinyl');
  const platformSeat=interiorFinish(T,'perforatedSeat'),ribs=interiorFinish(T,'ribbedMetal');
  const acoustic=interiorFinish(T,'acoustic'),tactile=interiorFinish(T,'tactile'),lamp=interiorLight(T);
  const concrete=interiorFinish(T,'concrete'),quartz=interiorFinish(T,'quartz');
  const glazing=v.glass(0xbcd6e2);
  const shade=venueContactShadow(v);
  v.camera.far=172;v.camera.updateProjectionMatrix();v.sky.intensity=1.93;v.key.intensity=1.80;
  const physical=[[],[],[],[]],isSouth=entry.key.endsWith('SouthDoor');
  function solid(level,x,y,z,w,h,d,color,finish=steel){
    k.finishBox(finish,x,y,z,w,h,d,color);
    k.plant(shade,x,[.017,upper+.011,transfer+.011,platform+.011][level],z,w*1.12+.21,d*1.21+.21,1,'#ffffff',0,-Math.PI/2);
    physical[level].push([x-w/2,z-d/2,x+w/2,z+d/2]);
  }
  function pane(x,y,z,w,h,yaw=0){
    k.box(x,y,z,w,h,.095,'#9eb5b8',yaw);
    k.box(x,y+.5,z-Math.cos(yaw)*.055,w*.84,h*.39,.036,'#b9cbd0',yaw);
  }
  function guide(x,y,z,w,h,title,sub,badge,color,angle=0){
    return k.face(x,y,z,w,h,(g,W,H)=>{
      g.fillStyle=color;g.fillRect(0,0,W,H);
      g.strokeStyle='#e3e3c86b';g.lineWidth=2;g.strokeRect(4,4,W-8,H-8);
      g.fillStyle='#dace9b';g.font=`700 ${Math.round(H*.20)}px sans-serif`;g.fillText(badge,W*.033,H*.31);
      g.fillStyle='#f0efe3';g.font=`700 ${Math.round(H*.44)}px "Noto Sans CJK SC",sans-serif`;
      g.fillText(title,W*.033,H*.81,W*.53);
      g.fillStyle='#dbdfd7';g.font=`500 ${Math.round(H*.22)}px "Noto Sans CJK SC",sans-serif`;
      g.textAlign='right';g.fillText(sub,W*.968,H*.67,W*.38);g.textAlign='left';
    },angle,true,Math.max(384,Math.min(1350,Math.ceil(w*128/h))));
  }
  for(const [left,near,right,far] of [[-30.9,-10.45,23.65,40.3],[29.14,-10.45,30.9,40.3],
    [23.65,-10.45,29.14,24.24],[23.65,35.94,29.14,40.3]]){
    const x=(left+right)*.5,z=(near+far)*.5,w=right-left,d=far-near;
    k.finishBox(floor,x,-.027,z,w,.078,d,'#c4c7c5');
    k.box(x,-.19,z,w,.32,d,colors.tile);
  }
  k.finishBox(waitingFloor,0,upper-.038,-12.88,61.8,.076,43.76,'#c3cbd3');
  for(const x of [-3.64,3.64])k.finishBox(waitingFloor,x,upper-.006,-12.88,.21,.016,43.76,'#929fa3');
  const [stairLeft,stairTop,stairRight,stairBottom]=arrivalStair;
  for(const [x,z,X,Z] of [[-31.75,-66.75,31.75,stairTop],[-31.75,stairTop,stairLeft,-49.35],[stairRight,stairTop,31.75,-49.35]]){
    k.finishBox(stone,(x+X)*.5,platform-.095,(z+Z)*.5,X-x,.190,Z-z,'#b9c3c0');
  }
  k.box(0,upper-.235,-12.95,62.2,.438,43.77,'#9ea6a3');
  southHall(T,k,upper);
  k.finishBox(acoustic,0,12.63,2.68,62.6,.29,75.5,'#e2e4de');
  for(const s of [-1,1]){
    k.box(s*31.12,6.35,2.93,.24,12.67,74.72,'#b5bdb5');
    for(let z=-32;z<39;z+=5.1){
      k.finishBox(steel,s*30.85,5.89,z,.71,11.78,1.03,'#aebbbd');
      for(const offset of [.9,-.9])pane(s*30.65,7.75,z+offset,1.61,3.15,s*Math.PI/2);
      k.box(s*28.30,11.99,z,5.36,.65,.33,'#83979e');
    }
  }
  for(const z of [-30,-24,-18,-12,-6,0,6,12,18,24,30,36]){
    k.box(0,12.10,z,60.4,.38,.21,colors.rail);
    k.box(0,12.16,z,41,.067,.11,'#d8e3d4');
    for(const x of [-8.6,8.6]){
      k.box(x,12.03,z,12.19,.12,.44,'#d1dfd2');
      k.finishBox(lamp,x,11.83,z+.19,11.8,.05,.122,'#f8f3e5');
    }
  }
  for(const x of [-18,-7.0,7.0,18])for(const z of [-27,-8,6.5,28.7]){
    const level=z>8.95?0:upper;
    solid(level?1:0,x,5.68,z,.84,11.36,.85,level?'#cdd3d9':'#bdc5be',level?liner:stone);
    k.finishBox(steel,x,level+.145,z,.869,.29,.88,'#a9b6b7');
  }
  for(const z of [40.55,-34.94]){
    k.finishBox(stone,0,2.40,z,62,4.80,.24,'#9fafab');
    k.finishBox(acoustic,0,11.43,z,62,2.28,.24,'#dadfd8');
    for(const y of [4.86,7.67,10.28])k.box(0,y,z,62,.095,.25,'#899eaa');
    for(let x=-29;x<=29;x+=3.22){
      const glass=v.mesh(v.root,materials.panel,glazing,'候车厅 · 夹胶玻璃');
      glass.position.set(x,7.56,z);glass.scale.set(3.22,5.52,1);
      k.finishBox(steel,x+1.57,7.54,z,.12,5.57,.18,'#aebcc2');
    }
  }
  k.finishBox(stone,0,-.35,48.0,83,.647,14.8,'#9ca6a9');
  k.finishBox(steel,0,3.12,50.72,82,.21,1.93,'#b0bdc2');
  for(let x=-36;x<=36;x+=12)k.finishBox(steel,x,1.52,50.72,.25,3.19,.42,'#a1adb2');
  for(const [x,width] of [[-22.43,16.8],[0,15.81],[22.43,16.8]]){
    k.box(x,upper+.61,8.86,width,1.15,.095,'#749299');
    k.box(x,upper+1.2,8.87,width,.051,.071,colors.rail);
  }
  for(const path of stairs)stairsModel(k,stone,ribs,path,0,upper,0);
  stairsModel(k,stone,steel,ramp,0,transfer,0);
  stairsModel(k,stone,steel,arrivalStair,transfer,platform,transfer);
  const westX=(stairLeft+stairRight)*.5,westZ=(stairTop+stairBottom)*.5,westY=(platform+transfer)*.5;
  const westWidth=stairRight-stairLeft,westRun=stairBottom-stairTop;
  const westPitch=Math.atan2(platform-transfer,westRun),westLength=Math.hypot(westRun,platform-transfer);
  const wallTile=interiorFinish(T,'enamel');
  for(const side of [-1,1]){
    const x=westX+side*(westWidth*.5+.18);
    k.finishBox(wallTile,x,westY+1.54,westZ,.27,3.68,westLength+1.23,'#c4ccc6',0,westPitch);
    k.finishBox(steel,x-side*.139,westY+.20,westZ,.022,.21,westLength+.27,'#6a8389',0,westPitch);
    k.finishBox(lamp,westX+side*1.27,westY+3.08,westZ,.088,.047,westLength-.55,'#f2eddf',0,westPitch);
  }
  k.finishBox(acoustic,westX,westY+3.244,westZ,westWidth+.68,.237,westLength+.28,'#cbd4c9',0,westPitch);
  k.finishBox(tactile,westX,platform+.018,stairTop-.58,westWidth,.04,.34,'#cfaa65');
  const arrivals=southArrivals(v,makePerson,platform,boardingDoors);

  const orientation=isSouth?'南进站口':'北进站口';
  guide(0,3.80,40.32,10.7,1.04,orientation,'返回合肥南站广场','1F','#375e58',Math.PI);
  guide(0,5.70,15.68,13.2,1.20,'候车厅　↑','验票安检　／　2F 出发层','铁路客运','#405b70');
  guide(25.96,2.68,35.21,6.5,.86,'换乘大厅　↓','地铁 · 公交 · 出租','B1','#345664');
  guide(26.06,transfer+1.08,23.64,4.59,.50,'到达大厅　↑','地铁与广场','B1','#426568');

  k.box(0,10.12,1.98,11.26,4.34,.40,'#657781');
  const clockCanvas=k.face(0,10.11,2.192,10.92,4.15,boardArt(railShift(10),clock()),0,true,768);
  guide(17.55,upper+2.89,-26.9,8.5,1.05,'12A　检票口','右侧下行至站台','2F','#38536b');
  guide(-19,upper+2.2,-28.14,7.3,.98,'10A　11A','饮水处 · 10A旁母婴室','2F','#506678');
  guide(0,upper+2.15,-6.23,4.54,.48,'服务台','检票 · 候车 · 换乘','2F','#56736e');
  guide(-18,2.1,23.12,6.9,.66,'自助售票','查询站内动线','1F','#566e70');
  guide(25.26,platform+2.15,-50.02,5.5,.77,'返回候车厅','扶梯及楼梯','1F 站台','#496b67',Math.PI);
  for(const x of [-18,-16.33,-14.66]){
    solid(0,x,1.03,21.12,1.1,2.06,.53,'#b6c2c3');
    k.box(x,1.43,21.43,.71,.58,.045,'#607e88');k.box(x,.85,21.43,.28,.12,.03,'#5b6767');
  }
  const waitingDeck=new T.Group();waitingDeck.position.y=upper;v.root.add(waitingDeck);
  const waitingSeats=v.kit(waitingDeck),restRow=[];
  for(const s of [-1,1]){
    solid(0,s*4.6,.53,18.72,1.18,1.06,3.42,'#93a7a7');
    k.box(s*4.6,1.062,18.72,1.23,.11,3.38,'#4b5e63');
    k.box(s*4.6,1.53,17.81,1.34,1.15,1.45,'#98a9a6');
    k.box(s*4.6,1.41,18.56,.89,.74,.032,'#4f6169');
    for(let j=0;j<3;j++)k.box(s*4.63,.95,19.29-j*.44,.44,.093,.34,'#c4c9c0');
    k.box(s*1.45,.96,18.9,.12,1.92,.18,'#6d8486');
    for(const x of [3.0,6.8,11.8])k.box(s*x,1.09,21.12,.098,1.20,.102,'#829596');
    k.box(s*6.75,1.28,21.12,8.10,.050,.10,'#677b81');
    for(const [x,z] of [[6,-17],[18,-17],[6,-25.8],[18,-25.8],[23,-7.6],[23,-2.31]]){
      // Empty east row faces -Z; use the actual cushion centres, not the aisle or an occupied row.
      chair(waitingSeats,fabric,shade,s*x,z,4.26,z< -8?0:Math.PI,s*x===23&&z===-7.6?restRow:null);
      physical[1].push([s*x-2.13,z-.31,s*x+2.13,z+.34]);
    }
  }
  // Keep the blue vinyl; all eight shared armrests and seatback caps
  // join the existing brushed steel batch, within the original east row.
  const arm=(x,z)=>{
    k.finishBox(steel,x,upper+.65,z+.035,.038,.028,.43,'#c5cdd0');
    k.finishBox(steel,x,upper+.47,z+.11,.032,.34,.047,'#adbcc1');
  };
  for(const [i,{x,z}] of restRow.entries()){
    arm(x-.27,z);
    if(!i)arm(x+.27,z);
    k.finishBox(steel,x,upper+.364,z,.24,.112,.14,'#81929c');
    k.finishBox(steel,x,upper+1.086,z+.245,.49,.024,.096,'#c5cdd0');
  }
  // Xinhua, Hefei South, 2025-01-14: light charging counter, dark insets
  // and padded chairs. Use a free face of a game column, not a surveyed bay.
  const deskX=18,deskZ=-7.23,chairZ=-6.42;
  solid(1,deskX,upper+.785,deskZ,2.04,.078,.68,'#f5fbff',interiorFinish(T,'rollingEnamel'));
  k.finishBox(steel,deskX,upper+.377,deskZ-.14,1.34,.754,.34,'#dddeda');
  k.finishBox(lamp,deskX,upper+.698,deskZ+.303,1.44,.046,.041,'#ffdfb1');
  k.finishBox(steel,deskX,upper+.733,deskZ+.29,1.98,.027,.096,'#bdc6ca');
  // Simple plug symbol without another canvas or imported artwork.
  k.box(deskX,upper+1.32,-7.556,.34,.34,.03,'#205783');
  for(const [x,y,w,h] of [[0,1.32,.138,.088],[0,1.248,.028,.071],[-.04,1.396,.025,.069],[.04,1.396,.025,.069]])
    k.box(deskX+x,upper+y,-7.535,w,h,.015,'#e7edf0');
  for(const side of [-1,1]){
    const x=deskX+side*.46;
    k.finishBox(steel,x,upper+.831,deskZ,.22,.015,.126,'#9aa1a4');
    for(const u of [-.052,.052])k.box(x+u,upper+.839,deskZ,.04,.005,.017,'#101719');
    waitingSeats.finishBox(fabric,x,.455,chairZ,.47,.103,.46,'#b1b5b8');
    waitingSeats.finishBox(fabric,x,.743,chairZ+.216,.47,.484,.074,'#ced3d9');
    k.plant(shade,x,upper+.012,chairZ,.83,.91,1,'#ffffff',0,-Math.PI/2);
    for(const u of [-.248,.248]){
      k.finishBox(steel,x+u,upper+.334,chairZ-.154,.026,.664,.034,'#acb7be');
      k.finishBox(steel,x+u,upper+.655,chairZ+.034,.03,.028,.41,'#c1c9ca');
      k.finishBox(steel,x+u,upper+.343,chairZ+.222,.026,.686,.034,'#adbbbf');
    }
    physical[1].push([x-.27,chairZ-.235,x+.27,chairZ+.26]);
  }
  solid(1,0,upper+.55,-7.08,5.8,1.10,1.68,'#285a7a');
  k.finishBox(quartz,0,upper+1.1,-7.08,5.94,.10,1.82,'#e5ebdf');
  // 2F inquiry canopy, compressed to the game desk. Public photo: ctdsb.net/c1716_202301/1632712.html
  for(const x of [-1.95,1.95])k.cyl(x,upper+1.77,-7.08,.18,1.25,.18,'#a5b1b7');
  k.cyl(0,upper+2.44,-7.08,5.80,.10,1.68,'#e2e7e4');
  k.cyl(0,upper+2.51,-7.08,5.78,.055,1.66,'#e3ac54');
  k.cyl(0,upper+2.83,-7.08,5.76,.60,1.64,'#116571');
  for(const x of [-17.5,17.5]){
    solid(1,x,upper+.65,-32.15,8.65,1.30,.9,'#8a9b9d');
    for(let j=-2;j<=2;j++)k.box(x+j*1.57,upper+1.07,-32.12,.95,.23,.89,'#becac4');
  }

  const service=new T.Group();service.name='二层候车厅 · 饮水与行李整理';v.root.add(service);
  const services=v.kit(service),waterX=-27.65,waterZ=-20.15;
  services.finishBox(steel,waterX,upper+.81,waterZ,1.86,1.61,.76,'#adbbbd');
  services.finishBox(quartz,waterX,upper+1.02,waterZ+.36,1.73,.085,.55,'#e1e3dd');
  services.box(waterX,upper+.87,waterZ+.49,1.44,.22,.104,'#657679');
  for(const s of [-1,1]){
    const x=waterX+s*.46;
    services.rod(x,upper+1.065,waterZ+.20,x,upper+1.29,waterZ+.24,.035,'#849fa0');
    services.rod(x,upper+1.28,waterZ+.23,x,upper+1.247,waterZ+.43,.036,'#a3b1ad');
    for(let j=0;j<4;j++)services.box(x+(j-1.5)*.055,upper+1.062,waterZ+.47,.024,.013,.29,'#8c9b9a');
    services.box(x,upper+1.36,waterZ+.38,.22,.095,.026,s>0?'#849c8e':'#a66452');
  }
  guide(waterX,upper+1.83,waterZ+.41,1.74,.34,'饮水处','热水 · 常温','便民服务','#416877');
  physical[1].push([waterX-.96,waterZ-.41,waterX+.96,waterZ+.65]);
  const lx=-25.1,lz=-20.31;
  services.finishBox(steel,lx,upper+.38,lz,1.83,.74,.74,'#839e9c');
  services.finishBox(quartz,lx,upper+.77,lz,1.88,.067,.78,'#c4cfca');
  services.box(lx,upper+.69,lz-.34,1.75,.10,.061,'#b4bdb8');
  guide(lx,upper+1.13,lz-.29,1.56,.27,'行李整理台','离开时请检查随身物品','便民服务','#526971');
  physical[1].push([lx-.94,lz-.40,lx+.94,lz+.40]);
  services.finish();

  const seated=[[-18.81,-17,0],[-17.73,-17,0],[22.73,-2.31,Math.PI]].map(([x,z,yaw],i)=>{
    const person=actor(crowd,v.root,i+1);person.group.name='二层候车厅 · 入座旅客';
    const bag=baggage(crowd,v.root,i+2);bag.position.set(x+Math.cos(yaw)*.25+Math.sin(yaw)*.71,upper,z+Math.cos(yaw)*.71-Math.sin(yaw)*.25);
    bag.rotation.y=yaw+.13;return {person,bag,x,z,yaw};
  });

  const train=southPassengerTrain(T,materials,v.root);
  let yard;
  const trackZ=-68.57;
  for(const [x,X] of [[-46.6,stairLeft-.055],[stairRight+.055,46.6]])k.box((x+X)*.5,2.38,-49.03,X-x,2.38,.44,'#758d98');
  k.box(0,3.60,-49.02,94,.17,.55,'#a5b1af');
  for(let x=-44;x<45;x+=4.4)if(x+1.99<stairLeft||x-1.99>stairRight)k.box(x,2.58,-49.25,3.97,1.66,.11,'#91a3ab');
  for(let i=0;i<railCoaches;i++){
    const x=boardX(i);
    guide(x,platform+2.88,-64.04,2.69,.604,String(i+1).padStart(2,'0')+' 车','靠近车门登车','12A','#224e78');
    for(const a of [-1,1])k.box(x+a*.93,platform+4.65,-64.04,.041,3.59,.039,'#546169');
  }
  const platformDeck=new T.Group();platformDeck.position.y=platform;v.root.add(platformDeck);
  const platformSeats=v.kit(platformDeck);
  for(const x of [-19,-7,6]){
    chair(platformSeats,platformSeat,shade,x,-51.3,3.66,Math.PI);
    physical[3].push([x-1.88,-51.67,x+1.88,-50.98]);
    guide(x,platform+2.42,-49.30,3.61,.64,'12A · 候车','请站黄线以内','站台','#425e6b',Math.PI);
  }

  const visitors=Array.from({length:11},(_,i)=>{
    const s=i%2?-1:1,x=s*(4.7+i%4*2.0),high=i>=6;
    const coordinates=high?[[s*10,6.2],[s*9,-8.3],[s*(15.0+i%3),-21.2],[s*14.1,-29.7]]:
      [[x,38],[x*.68,26.4],[s*4.64,22.6],[s*2.17,17.7],[s*8.4,15.6]];
    return {person:actor(crowd,v.root,i%4),bag:baggage(crowd,v.root,i),
      path:pathLine(coordinates),height:high?upper:0,offset:i*7.37,speed:.83+(i%3)*.12};
  });
  const railPeople=Array.from({length:5},(_,i)=>{
    const person=actor(crowd,v.root,(i+4)%4);
    person.group.name='高铁上车旅客';
    return person;
  });
  let screened=false,shift=railShift(10),surface='entrance',speaker='',timetable='';
  let fromPlatform=false,openLane=-1,arrivalExited=false;
  const onSlope=(x,z,[left,near,right,far])=>x>=left+.16&&x<=right-.16&&z>=near-.35&&z<=far+.28;
  const walker=venueWalker(v,origin,(x,z,y)=>{
    for(const path of stairs)if(y>=-.12&&onSlope(x,z,path))
      return upper*clamp01((path[3]-z)/(path[3]-path[1]));
    if(y<.42&&onSlope(x,z,ramp))return transfer*clamp01((ramp[3]-z)/(ramp[3]-ramp[1]));
    if((surface==='platform'||fromPlatform&&!arrivalExited)&&onSlope(x,z,arrivalStair))return arrivalGrade(z,platform);
    const level=y>3?1:y< -1?2:y>.80?3:0;
    if(level===3&&yard&&!yard.free(trackZ-z,x))return null;
    if(level===3&&z>stairTop-.05&&z<stairBottom&&Math.abs(x-westX)<westWidth*.5+.55)return null;
    if(level===2)return arrivals.floor(x,z,arrivalExited?-1:openLane);
    if(!inRect(x,z,surfaces[level],.24)||physical[level].some(b=>inRect(x,z,b,-.23)))return null;
    if(level===0&&!screened&&z<19.56)return null;
    return [0,upper,transfer,platform][level];
  }),p=walker.p;
  let cabin=null,insideTrain=false,returnedUntil=0,stationTime=0;
  const near=(x,z,d)=>Math.hypot(x-p.x,z-p.z)<d;
  const openSeat=()=>p.y===upper&&restRow.find(s=>Math.abs(s.x-p.x)<=.27&&s.z-p.z>.53&&s.z-p.z<1.6);
  const atDesk=()=>p.y===upper&&p.seated&&p.z===chairZ&&Math.abs(Math.abs(p.x-deskX)-.46)<.001;
  const deskNotice=()=>'12A '+(shift.door>=.90?'可下站台':'等候检票');
  const boardingCar=()=>surface==='platform'&&p.y>.8&&p.y<1.6&&p.z< -64.94
    ?boardingDoors.findIndex(x=>Math.abs(p.x-x)<1.42):-1;
  const returned=()=>stationTime<returnedUntil;
  const canBoard=()=>returned()||shift.door>.86&&shift.t<46.7;
  const inArrival=()=>p.y< -1||surface==='arrival'&&onSlope(p.x,p.z,arrivalStair);
  const arrivalAction=()=>p.y< -3.0?arrivals.target(p.x,p.z,fromPlatform&&!arrivalExited,openLane):null;
  function target(){
    if(p.y>4&&near(17.5,-29.6,4.0))return 'gate';
    if(p.y>4&&Math.abs(p.x-waterX)<.95&&p.z>waterZ+.65&&p.z<waterZ+2.1)return 'water';
    if(p.y===upper&&Math.abs(p.z-chairZ)<.43&&Math.abs(Math.abs(p.x-deskX)-1.47)<.35)return 'charge';
    if(p.y>4&&near(0,-4.65,3.1))return 'help';
    if(surface==='platform'&&near(25.4,-52.08,3.2))return 'up';
    if(boardingCar()>=0)return 'board';
    if(p.y<.22&&p.y>-.2&&!screened&&p.z>=19.5&&p.z<24.0&&Math.abs(p.x)<3.7)return 'entry';
    if(p.y<.22&&p.y>-.2&&p.z>37.7&&Math.abs(p.x)<8.0)return 'outside';
    return '';
  }
  const prompts={charge:'坐到充电台旁',water:'查看饮水服务',gate:'12A · 前往站台',help:'咨询候车厅服务台',up:'返回二层候车厅',entry:'通过检票安检口',outside:'返回广场'};
  function setSurface(next){
    surface=next;
    if(next==='platform'){
      yard??=platformScene(v,{name:'合肥南站',service:lines[0][0],number:'12',level:platform,trackZ,doors:boardingDoors});
      fromPlatform=false;openLane=-1;arrivalExited=false;}
    audio.playDoorChime();
  }
  const zones=[
    [[...lobby,'#788b8b','进站厅'],[-8,18,8,24,'#6c817d','安检'],[...ramp,'#715d7d','换乘 ↓']],
    [[...waiting,'#708a8c','候车厅'],[13,-33,22,-27,'#a39377','12A']],
    arrivalZones,
    [[...trackside,'#718792','1F 站台'],[-192,-66,192,-64.7,'#ad9b73','']],
  ];
  v.finish();
  return {visit:entry,orbit(...args){(insideTrain?cabin:walker).orbit(...args);},positionAt:walker.place,
    use(toast){
      if(insideTrain){
        const car=cabin.use(toast);
        if(Number.isInteger(car)){
          if(cabin.status.arrived||cabin.status.driven)returnedUntil=stationTime+13.5;
          insideTrain=false;walker.place(boardX(car),-65.54,0,0,platform);
          setSurface('platform');toast('已到 12A 站台','沿西侧标识下到 B1 出站，或从东侧返回二层候车厅。');
        }
        return true;
      }
      if(atDesk()){walker.place(deskX+Math.sign(p.x-deskX)*1.47,chairZ,p.yaw,0,upper);return true;}
      if(p.y===upper&&p.seated){walker.place(p.x,p.z-1,p.yaw,p.pitch,upper);return true;}
      const seat=openSeat();
      if(seat){walker.place(seat.x,seat.z,seat.yaw,0,upper,true);return true;}
      const arrival=arrivalAction();
      if(arrival){
        if(arrival.key==='exitGate'){
          openLane=arrival.lane;audio.playGateScan();toast('出站票已核对','请穿过亮绿灯的通道。');
        }else if(arrival.key==='arrivalMap'){
          toast('到达大厅 · 交通指引','东侧公交、客运中心，西侧出租车，仅作方位指引。游戏可去南北广场、P4 或地铁。');
        }else if(arrival.key==='arrivalHelp'){
          toast('到达厅服务台','实站 1、5 号线同向同台。游戏里走 1 或 4 号线入口，在 B2 站厅打开「乘车指南」，选「换乘 5号线」再跟标识走。');
        }else if(arrival.line)enterMetro(arrival.line,arrivalExited);
        else leaveTransfer(arrival.key,arrival.title);
        return true;
      }
      const key=target();
      if(key==='outside')return false;
      if(key==='entry'){screened=true;audio.playDoorChime();toast('安检已通过','从两侧楼梯上到二层候车厅。');}
      if(key==='charge'){
        const side=Math.sign(p.x-deskX);
        walker.place(deskX+side*.46,chairZ,Math.PI+side*.19,-.206,upper,true);return true;
      }
      if(key==='water')toast('候车厅饮水处','这里有热水和常温水。母婴室在 10A 检票口旁，仅提供指引。');
      if(key==='help')toast('候车厅服务台','检票口在大厅北侧。地面通往北广场和地铁口。始发公交在到达厅东侧，游戏内仅作指引，不能乘坐。');
      if(key==='gate'){
        if(shift.door<.90){toast('12A 检票口',shift.phase+'。车门开启后下站台。');}
        else{walker.place(21.6,-54.0,-2.38,.068,platform);setSurface('platform');}
      }
      if(key==='board'){
        if(!canBoard()){toast('12A 观景车',shift.phase+'。请在黄线以内等待开门。');return true;}
        cabin??=railCabin(T,materials,entry,makePerson,audio,railView,{fullSouth:true,driveSouth:true});
        cabin.board(boardingCar(),returned()?35:shift.t);insideTrain=true;audio.playDoorChime();
        toast('已登上站场观景车','可自由换座。想试驾驶，去 01 车首端；正常乘车仍从 01 或 02 车下。');
      }
      if(key==='up'){walker.place(21.6,-26.5,0,0,upper);setSurface('waiting');}
      return true;
    },
    get position(){return insideTrain?cabin.position:walker.position;},
    get transportView(){return insideTrain?cabin.transportView:null;},
    get railEye(){return insideTrain?cabin.windowPose:null;},
    get southCab(){return insideTrain?cabin.driving:null;},
    get compassYaw(){return insideTrain?cabin.compassYaw:p.yaw;},
    get prompt(){
      if(insideTrain)return cabin.prompt;
      if(atDesk())return deskNotice()+' · 起身';
      if(p.y===upper&&p.seated)return '起身';
      if(openSeat())return '坐下候车';
      const arrival=arrivalAction();if(arrival)return arrival.label;
      const key=target();return key==='board'?(canBoard()?'登上 '+String(boardingCar()+1).padStart(2,'0')+' 车':'查看开门状态'):prompts[key]??'';
    },
    get mode(){return insideTrain?cabin.mode:surface==='platform'?'合肥南站 · 1F 站台':p.y>3?'合肥南站 · 2F 候车厅':inArrival()?'合肥南站 · B1 到达层':'合肥南站 · '+orientation;},
    get detail(){
      if(insideTrain)return cabin.detail;
      if(atDesk())return '便民充电台 · 观景01 · '+deskNotice()+'。按 F 起身。';
      if(p.y===upper&&p.seated)return '已入座 · 拖动环顾，按 F 起身。';
      if(surface==='platform')return (returned()?'观景车已回站':shift.phase)+'。01、02 车门可登车。西侧下楼出站，东侧返回候车厅。';
      if(p.y>3)return '查看出发大屏，12A 开始检票时可下到站台。';
      if(inArrival())return '沿到达层导视，前往地铁、南北广场或 P4 网约车区。';
      return screened?'安检后沿两侧楼梯去候车厅。':'正前方验票安检，右侧下坡通往 B1 换乘大厅。';
    },
    get transitSound(){return insideTrain?cabin.sound:null;},
    get soundRoom(){return insideTrain?'rail':'station';},
    get status(){return {shift,screened,surface:insideTrain?'coach':surface,ride:insideTrain?cabin.status:null,fromPlatform,openLane,arrivalExited};},
    dispose(){cabin?.dispose();railView.reset();train.dispose();v.dispose();},
    frame(renderer,aspect,keys,dt,t){
      stationTime=t;
      if(insideTrain){cabin.frame(renderer,aspect,keys,dt,t);return;}
      walker.step(keys,dt);shift=railShift(t+10);
      if(surface==='platform'&&p.y<.58&&onSlope(p.x,p.z,arrivalStair)){surface='arrival';fromPlatform=true;}
      if(fromPlatform&&!arrivalExited&&openLane>=0&&arrivals.throughGates(p.z)){arrivalExited=true;}
      if(fromPlatform&&!arrivalExited&&p.y>=platform-.09&&p.z<=stairTop+.22){
        surface='platform';fromPlatform=false;openLane=-1;
      }
      arrivals.update(p,t,shift.t,fromPlatform&&!arrivalExited,openLane,dt);
      const now=shift.trip+' '+shift.phase+' '+clock();
      if(now!==timetable){timetable=now;clockCanvas(boardArt(shift,clock()));}
      if(surface==='platform'&&speaker!==shift.phase&&shift.door>.1&&shift.door<.88)audio.playDoorChime();
      speaker=shift.phase;
      yard?.update(surface==='platform',t);
      train.root.visible=surface==='platform'&&(shift.visible||returned());
      train.root.position.set(boardX(0)-coachDoor+(returned()?0:shift.offset),platform-1.50,trackZ);
      train.root.rotation.y=Math.PI/2;train.door(returned()?1:shift.door);
      for(const {person,bag,path,height,offset,speed} of visitors){
        const run=(t*speed+offset)%(2*path.length),reverse=run>path.length;
        const [x,z,a]=path.at(reverse?2*path.length-run:run),yaw=a+(reverse?Math.PI:0);
        person.group.visible=bag.visible=surface!=='platform';
        if(!person.group.visible)continue;
        walk(person,t,x,height,z,yaw,.57);
        bag.position.set(x+Math.cos(yaw)*.28-Math.sin(yaw)*.49,height,z-Math.sin(yaw)*.28-Math.cos(yaw)*.49);
        bag.rotation.set(-.13,yaw,0);
      }
      for(const {person,bag,x,z,yaw} of seated){
        person.group.visible=bag.visible=p.y>3.2&&Math.hypot(p.x-x,p.z-z)<39;
        if(person.group.visible)seatActor(person,t,x,z,yaw,upper-.373);
      }
      railPeople.forEach((person,j)=>{
        const i=j+3,from=26.8+i*1.39,active=shift.t>from&&shift.t<from+5.8;
        const ease=clamp01((shift.t-from)/5.8);
        const x=boardX(i%railCoaches)+1-ease,z=(1-ease)*7.68-66.66;
        person.group.visible=surface==='platform'&&shift.t<from+5.8;
        if(person.group.visible)walk(person,t,x,platform,z,Math.PI,active?.62:0);
      });
      walker.look(renderer,aspect,dt);
    },
    drawMap(g){
      if(insideTrain){cabin.drawMap(g);return;}
      const index=surface==='platform'?3:p.y>3?1:inArrival()?2:0;
      venueMap(g,p,zones[index],surfaces[index],['合肥南站 1F','合肥南站 2F','合肥南站 B1','合肥南站站台'][index],index===2?arrivalMarks:[]);
    },
  };
}
