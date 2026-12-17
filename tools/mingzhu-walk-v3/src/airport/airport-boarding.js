import {airportShift} from '../core/city-simulation.js';
import {counterMenu} from '../commerce/food-menu.js';
import {mealService} from '../commerce/meal-service.js';
import {airliner,airlines,airlineEmblem} from './airport-aircraft.js';
import {actor,seatActor,walk} from '../gameplay/daily-life.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';
import {venueContactShadow} from '../landmarks/venues/venue-walk.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

const PI=Math.PI;
const graphite='#354550',steel='#a0afb0',blue='#2c536c',cream='#e5e2d4';
export const loungeBounds=[20.19,11.35,44.98,30.02];
export const airportGates=airlines.map((airline,i)=>({
  airline,x:25.17+i*7.47,z:28.25,counter:4.4+4.1*i,
  flight:airline.code+['3496','5368','1566'][i],destination:['广州','上海','北京'][i],
}));
const flightStates=['值机中','候机中','登机中'];
const choose=(values,i)=>values[i%values.length];

function label(k,x,y,z,w,h,title,caption='',angle=0,ink=blue){
  return k.face(x,y,z,w,h,(g,W,H)=>{
    g.fillStyle=ink;g.fillRect(0,0,W,H);g.fillStyle='#f3efdc';
    g.textAlign='center';g.textBaseline='middle';g.font='bold '+Math.round(H*(caption?.37:.54))+'px sans-serif';
    g.fillText(title,W/2,caption?H*.37:H*.51,W*.94);
    if(caption){g.fillStyle='#becdd2';g.font=Math.round(H*.22)+'px sans-serif';g.fillText(caption,W/2,H*.76,W*.93);}
  },angle,true,432);
}

export function suitcase(k,x,y,z,color,carry=false){
  k.box(x,y+.276,z,.336,.47,.20,color);
  k.box(x,y+.276,z+.103,.292,.39,.016,color);
  for(const dx of [-.111,.111]){
    k.ball(x+dx,y+.04,z,.07,.076,.087,'#383a3c');
    k.box(x+dx*.63,y+(carry?.66:.53),z,.021,carry?.33:.09,.021,steel);
  }
  k.box(x,y+(carry?.834:.57),z,.184,.035,.042,graphite);
}

export function trolleys(k,x,z){
  for(let i=0;i<4;i++){
    const Z=z+i*.51;
    k.box(x,.27,Z,.59,.05,.72,steel);
    for(const side of [-1,1]){
      const X=x+side*.26;
      k.ball(X,.119,Z-.27,.097,.138,.138,graphite);
      k.ball(X,.105,Z+.25,.083,.12,.12,graphite);
      k.rod(X,.29,Z+.26,X,.96,Z+.37,.035,steel);
      k.rod(X,.30,Z+.22,X,.55,Z-.27,.032,steel);
    }
    k.box(x,.97,Z+.36,.61,.039,.047,blue);
  }
}

function loungeSeat(k,fabric,x,z,angle,shade){
  const c=Math.cos(angle),s=Math.sin(angle);
  const part=(X,y,Z,w,h,d,color,pitch=0)=>k.box(x+X*c+Z*s,y,z-X*s+Z*c,w,h,d,color,angle,pitch);
  k.finishBox(fabric,x,.47,z,.53,.09,.51,shade,angle);
  k.finishBox(fabric,x-.219*s,.737,z-.219*c,.528,.443,.104,shade,angle,-.168);
  part(0,.57,-.251,.55,.044,.073,steel);
  part(0,.342,0,.58,.052,.105,steel);
  for(const side of [-1,1]){
    part(side*.286,.545,.045,.033,.23,.035,steel);
    part(side*.286,.676,.047,.066,.041,.35,graphite);
  }
}

export function terminalBoarding(v,k,obstacles,makePerson,wallet){
  const cafe=wallet?mealService({wallet,key:'luogang-cafe',menu:'terminal',name:'骆岗航站楼咖啡',allowDine:false}):null;
  const seats=[],fixtures=[],shade=venueContactShadow(v);
  const stone=interiorFinish(v.T,'stone'),metal=interiorFinish(v.T,'steel');
  const fabric=interiorFinish(v.T,'seatVinyl'),wood=interiorFinish(v.T,'laminate');
  const terrazzo=interiorFinish(v.T,'gateTerrazzo'),acoustic=interiorFinish(v.T,'acoustic'),lamp=interiorLight(v.T);
  const carpet=interiorFinish(v.T,'terminalCarpet'),belt=interiorFinish(v.T,'conveyorRubber');
  const painted=interiorFinish(v.T,'powderCoat'),quartz=interiorFinish(v.T,'quartz');
  const block=(x,y,z,w,h,d,color)=>{
    k.box(x,y,z,w,h,d,color);k.plant(shade,x,.040,z,w*1.33,d*1.64,1,'#ffffff',0,-PI/2);obstacles.push([x-w/2,z-d/2,x+w/2,z+d/2]);
  };
  k.finishBox(terrazzo,32.6,-.080,20.36,25.45,.196,19.52,'#cecbbd');
  k.finishBox(acoustic,32.7,5.26,20.53,25.6,.27,19.68,cream);
  k.box(32.7,2.54,11.19,25.6,5.08,.32,'#afaead');
  k.box(45.11,2.54,20.52,.31,5.08,19.0,cream);
  k.box(32.7,.47,30.12,25.6,.94,.34,graphite);
  k.box(32.7,4.31,30.12,25.6,1.92,.34,'#a9b9b6');
  for(const [x,y,z,w,h,d] of [[20.46,2.54,24.02,.28,5.08,12.29],[20.46,2.54,11.87,.28,5.08,1.28]])k.box(x,y,z,w,h,d,cream);
  const windscreen=v.glass(0xabc7cc);
  k.finishBox(interiorFinish(v.T,'platformGranite'),30,-3.47,65,160,.34,92,'#a2aaa4');
  for(const [i,airline] of airlines.entries()){
    const jet=new v.T.Group();jet.position.set(2.1+42*i,-3.27,48+i*3.87);jet.rotation.y=.07;v.root.add(jet);
    airliner(v.T,v.materials,jet,airline);
    k.box(jet.position.x,-3.27,50.3,.17,.024,38,'#ae934d');
  }
  for(let x=21.4;x<44.8;x+=2.22){
    k.finishBox(metal,x,2.23,30.11,.057,2.63,.31,steel);
    const pane=v.mesh(v.root,v.materials.panel,windscreen,'候机厅 · 玻璃幕墙');
    pane.position.set(x+1.085,2.23,30.18);pane.rotation.y=PI;pane.scale.set(2.17,2.65,1);
  }
  for(const z of [12.8,17.6,22.4,27.2]){
    k.box(32.68,5.07,z,24.75,.14,.38,'#b2c0bd');
    for(let x=23.25;x<44;x+=4.71)k.finishBox(lamp,x,4.98,z,3.83,.065,.15,'#fff3dc');
  }
  k.finishBox(interiorFinish(v.T,'rubberDeck'),32.8,.026,19.95,23.6,.035,1.79,'#9aaba8');
  k.finishBox(carpet,32.8,.027,23.69,23.6,.021,4.93,'#c9d4de');
  for(const z of [21.23,26.15])k.finishBox(metal,32.8,.027,z,23.6,.026,.038,'#99a8b0');
  for(const z of [12.72,17.68])k.box(20.48,1.64,z,.42,3.28,.15,steel);
  k.box(20.48,3.24,15.2,.42,.14,5.10,steel);
  label(k,20.14,3.97,15.20,4.91,.65,'国内出发　A01–A03','DEPARTURES　／　候机区',-PI/2);
  label(k,20.75,3.82,15.20,4.94,.58,'值机大厅　／　出口','CHECK-IN  ›  EXIT',PI/2);
  label(k,30.63,3.29,11.36,6.75,.55,'候机区　　饮水　·　洗手间','GATES　 ･　 SERVICES');

  for(const [i,gate] of airportGates.entries()){
    const {x,airline,counter}=gate;
    block(counter,.53,12.58,2.38,1.06,.83,'#567382');
    k.finishBox(stone,counter,1.1,12.58,2.50,.10,.91,'#e3e3d9');
    k.box(counter-.52,1.31,12.44,.43,.28,.062,graphite);
    k.box(counter+.63,1.169,12.66,.32,.085,.28,'#303a3d');
    label(k,counter,2.43,12.39,2.19,.62,'0'+(i+1)+'　'+airline.name,gate.flight+'  '+gate.destination,0,airline.ink);
    k.box(counter-1.30,.045,12.24,.23,.085,1.49,graphite);
    for(const z of [13.75,16.27])for(const dx of [-1.28,1.28]){
      k.cyl(counter+dx,.49,z,.062,.95,.062,steel);
      k.cyl(counter+dx,.04,z,.25,.08,.25,graphite);
    }
    for(const dx of [-1.28,1.28])k.box(counter+dx,.798,15.01,.028,.059,2.5,'#365d75');
    k.box(counter,.019,15.35,1.02,.025,.039,'#dbca92');
    block(x,.574,29.22,1.32,1.148,.60,'#486574');
    k.box(x,1.18,29.22,1.42,.09,.73,'#a7b1ad');
    for(const dir of [-1,1]){
      k.finishBox(metal,x+dir*1.5,.559,28.7,.282,1.118,1.06,'#9faeae');
      k.box(x+dir*1.5,1.12,28.48,.267,.044,.31,'#325c5d');
      k.box(x+dir*1.02,2.18,30.0,.12,2.4,.105,graphite);
    }
    k.box(x,3.44,29.94,2.13,.115,.16,graphite);
    label(k,x,3.82,29.84,3.14,.62,gate.airline.gate+'　'+gate.destination,gate.flight+'  ·  '+airline.short,PI,airline.ink);
    label(k,x,.77,28.91,1.16,.32,gate.airline.gate,'',PI);
  }

  const board=k.face(8.50,4.29,12.29,11.45,2.34,departures(0),0,true,608);
  function departures(t){return (g,w,h)=>{
    g.fillStyle='#16303f';g.fillRect(0,0,w,h);
    g.fillStyle='#8ec0d0';g.fillRect(0,h*.23,w,2);
    g.font='bold '+Math.round(h*.135)+'px sans-serif';g.fillStyle='#eef2e7';
    g.fillText('国内出发　 DEPARTURES',w*.018,h*.168);
    g.textAlign='right';g.fillText('骆岗　 HFE',w*.979,h*.169);g.textAlign='left';
    g.font=Math.round(h*.10)+'px sans-serif';g.fillStyle='#a8c0c4';
    ['航班 FLIGHT','目的地 TO','登机口 GATE','状态 STATUS'].forEach((label,i)=>g.fillText(label,w*[.055,.275,.544,.762][i],h*.365));
    for(const [i,gate] of airportGates.entries()){
      const y=h*(.52+i*.177),state=flightStates[airportShift(t,i)];
      g.fillStyle=i%2?'#223c49':'#1e3644';g.fillRect(0,y-h*.111,w,h*.158);
      g.fillStyle='#e9eddd';g.font='bold '+Math.round(h*.133)+'px sans-serif';
      airlineEmblem(g,gate.airline,w*.036,y-h*.039,h*.131);
      g.fillText(gate.flight,w*.089,y);g.fillText(gate.destination,w*.275,y);g.fillText(gate.airline.gate,w*.554,y);
      g.fillStyle=state==='登机中'?'#f3d184':'#b3d4c5';g.fillText(state,w*.762,y);
    }
    g.textAlign='left';
  };}

  for(const x of [17.54,18.79])k.box(x,1.09,13.48,.18,2.18,.29,'#666f6d');
  k.box(18.165,2.19,13.48,1.43,.186,.29,steel);
  label(k,18.16,2.64,13.66,1.94,.36,'安全检查','SECURITY',0,blue);
  block(16.72,.54,13.64,.65,1.08,2.56,graphite);
  k.finishBox(belt,16.72,1.10,13.64,.561,.048,2.51,'#bbbbbb');
  for(const x of [16.406,17.034])k.finishBox(metal,x,1.13,13.64,.064,.101,2.59,steel);
  for(const z of [12.42,14.87])k.finishBox(metal,16.72,1.101,z,.60,.066,.09,steel);
  for(const x of [16.41,17.03])k.finishBox(painted,x,1.38,14.34,.13,.55,1.06,'#a7b7b4');
  k.finishBox(painted,16.72,1.68,14.34,.75,.16,1.06,'#b7c5c0');
  k.finishBox(belt,16.72,1.482,13.82,.47,.23,.035,'#9ba6a4');
  const trays=[0,1].map(i=>{
    const tray=new v.T.Group();v.root.add(tray);
    tray.name='安检传送带 · 行李托盘';
    const trayKit=v.kit(tray);
    trayKit.box(0,.025,0,.43,.050,.36,'#68828a');
    for(const x of [-.205,.205])trayKit.box(x,.052,0,.021,.054,.36,'#84979b');
    for(const z of [-.171,.171])trayKit.box(0,.052,z,.43,.054,.022,'#84979b');
    trayKit.box(0,.11,0,.315,.11,.242,i?'#8b6156':'#40556a',.14);
    trayKit.box(.021,.167,-.012,.112,.012,.027,'#b1a899',.14);
    return tray;
  });
  for(const x of [1.72,2.69]){
    block(x,.78,17.60,.50,1.56,.52,'#567079');
    k.box(x,1.40,17.72,.434,.355,.110,'#223b4b');
    k.box(x,1.38,17.782,.36,.233,.019,'#9dc8c7');
  }
  label(k,2.2,2.01,17.78,1.75,.31,'自助值机','',0);
  trolleys(k,-2.86,16.86);obstacles.push([-3.18,16.46,-2.52,18.78]);

  for(const z of [15.14,22.35,25.00])for(const x of [25.3,31.44,37.58]){
    const towards=z>24?PI:0,upholstery=z<17?'#3a555f':'#3a4950';
    for(let i=0;i<4;i++){
      const X=x+(i-1.5)*.613;
      loungeSeat(k,fabric,X,z,towards,upholstery);
      seats.push({x:X,z,yaw:towards,available:i===0&&z===22.35});
    }
    for(const X of [x-.89,x+.89]){
      k.rod(X,.075,z-.22,X,.322,z,.047,steel);k.rod(X,.075,z+.22,X,.322,z,.047,steel);
    }
    k.plant(shade,x,.040,z,2.84,1.26,1,'#ffffff',0,-PI/2);
    obstacles.push([x-1.21,z-.28,x+1.21,z+.28]);
  }
  for(const x of [28.36,34.51]){
    block(x,.34,22.48,1.0,.68,.72,'#4d646c');
    k.box(x,.69,22.48,1.06,.085,.78,'#abb5a8');
    for(const dx of [-.23,.23]){
      k.box(x+dx,.752,22.43,.15,.066,.196,graphite);
      for(const side of [-1,1])k.box(x+dx+side*.031,.791,22.43,.025,.012,.039,'#b7d2d1');
    }
    label(k,x,1.17,22.45,1.2,.30,'充电座','POWER');
  }
  block(38.25,.54,12.53,4.23,1.08,2.12,'#7a6853');
  k.finishBox(quartz,38.25,1.127,12.53,4.29,.10,2.15,'#eee4d9');
  k.finishBox(wood,38.25,.63,13.602,3.92,.57,.065,'#c9b088');
  label(k,38.25,2.57,11.405,4.25,.61,'咖啡　·　简餐','COFFEE & SNACKS',0,'#5a473a');
  let cafeScreen;
  if(cafe){
    k.face(37.59,1.88,11.395,2.52,.73,counterMenu('terminal','咖啡与简餐','#805d44'),0,true,432);
    cafeScreen=k.face(39.97,1.88,11.397,1.62,.61,(g,w,h)=>g.fillRect(0,0,w,h),0,true,384);
  }
  for(const x of [36.72,36.97,37.21,38.97,39.16]){
    k.cyl(x,1.286,13.05,.118,.206,.118,'#ebe5d4');
    k.cyl(x,1.399,13.05,.135,.032,.135,'#776859');
  }
  k.box(39.54,1.441,12.3,.78,.51,.48,'#485352');
  k.box(39.54,1.46,12.556,.70,.35,.045,steel);
  for(const x of [39.35,42.03]){
    k.cyl(x,.719,16.9,.91,.082,.91,'#a18768');
    k.cyl(x,.358,16.9,.073,.666,.073,graphite);
    k.cyl(x,.032,16.9,.61,.06,.61,graphite);
    k.cyl(x+.115,.826,16.9,.093,.150,.09,'#ecd7b5');
    for(const side of [-1,1]){
      k.cyl(x+side*.67,.427,16.9,.355,.114,.355,'#8b715b');
      k.cyl(x+side*.67,.207,16.9,.071,.364,.071,graphite);
      k.cyl(x+side*.67,.029,16.9,.312,.053,.312,graphite);
    }
    obstacles.push([x-.91,16.46,x+.91,17.34]);
  }
  for(const z of [23.64,25.45]){
    const x=21.74;
    for(const side of [-1,1]){
      const yaw=PI/2,X=x+side*.29;
      k.cyl(X,.323,z-.16,.619,.055,.619,graphite,yaw,PI/2);
      k.cyl(X+side*.037,.323,z-.16,.501,.034,.501,steel,yaw,PI/2);
      k.cyl(X,.132,z+.303,.19,.044,.19,graphite,yaw,PI/2);
      k.rod(X,.238,z+.26,X,.64,z+.01,.027,steel);
      k.rod(X,.318,z-.17,X,.94,z-.24,.033,steel);
      k.box(X,.735,z+.013,.079,.058,.382,graphite);
    }
    k.box(x,.462,z,.51,.062,.493,graphite);
    k.box(x,.725,z-.233,.50,.388,.055,blue);
    obstacles.push([x-.38,z-.47,x+.38,z+.48]);
  }
  label(k,20.648,1.91,24.53,2.37,.49,'无障碍服务','ASSISTANCE',PI/2);
  label(k,33.81,2.33,11.382,2.13,.51,'母婴室　／　卫生间','NURSERY　 RESTROOM');
  block(42.36,.626,12.28,.74,1.252,.87,'#7b9193');
  k.box(42.36,1.28,12.29,.78,.074,.9,'#bec8c3');
  k.rod(42.31,1.31,12.3,42.39,1.53,12.44,.029,steel);
  label(k,42.35,2.19,11.414,1.83,.44,'饮用水','WATER');
  block(44.14,.50,24.00,.63,1,.72,'#809597');
  for(const x of [43.98,44.31])k.box(x,.997,24.00,.234,.037,.437,graphite);

  for(const [x,z,col] of [[24.0,14.48,'#7b464b'],[31.1,22.91,'#45576b'],[37.8,25.42,'#637a74'],[41.86,24.87,'#2e3840']])suitcase(k,x,0,z,col);
  const ctx={seated:makePerson};
  const seated=seats.filter((s,i)=>!s.available&&i%3===1).map((s,i)=>({...s,person:actor(ctx,v.root,i+2)}));
  seated.forEach((s,i)=>{s.person.group.name='候机旅客';seatActor(s.person,i,s.x,s.z,s.yaw);});
  function still(x,z,yaw,name,i){
    const person=actor(ctx,v.root,i);person.group.name=name;walk(person,0,x,0,z,yaw);
    return {person,x,z,yaw};
  }
  for(const [i,gate] of airportGates.entries()){
    fixtures.push(still(gate.counter,11.79,0,'值机工作人员',i),still(gate.counter+.37,14.48,PI,'值机旅客',i+4));
    fixtures.push(still(gate.x,29.62,PI,'登机口工作人员',i+1));
  }
  fixtures.push(still(17.05,12.34,0,'安检工作人员',2),still(38.68,12.09,0,'航站楼餐饮店员',3));
  const active=airportGates.flatMap((gate,i)=>[
    [[gate.counter+.22,16.58],[16.06+i*.21,16.28],[18.78,15.65],[21.28,15.55],[22.02,19.63],[gate.x-1.63,19.76],[gate.x-1.98,26.49],[gate.x-1.18,28.36]],
    [[gate.x+1.83,27.06],[gate.x+1.68,20.0],[41.39+i*.07,19.61],[41.49,14.28],[39.01,14.33]],
  ]).map((points,i)=>{
    const person=actor(ctx,v.root,i+4),bag=new v.T.Group();v.root.add(bag);
    person.group.name='手提行李旅客';
    const bk=v.kit(bag);suitcase(bk,0,0,0,choose(['#43505b','#70504f','#748a92','#77938a'],i),true);
    return {person,bag,path:pathLine(points),offset:i*7.9};
  });
  let lastPhase=-1;
  function update(time,toast){
    cafe?.update(toast,cafeScreen);
    const t=time,phase=Math.floor(t/18);
    if(phase!==lastPhase){board(departures(t));lastPhase=phase;}
    for(const [i,tray] of trays.entries()){
      const travel=(t*.23+i*1.22)%2.44;
      tray.visible=travel>.22&&travel<1.79;
      tray.position.set(16.72,1.126,12.29+travel);
    }
    for(const {person,x,z,yaw} of fixtures)walk(person,time,x,0,z,yaw,0);
    for(const {person,x,z,yaw} of seated)seatActor(person,time,x,z,yaw);
    for(const {person,path,offset,bag} of active){
      const hold=4.5,travel=path.length/.99,cycle=(t+offset)%(travel*2+hold*2);
      const back=cycle>=travel+hold,progress=back?(travel*2+hold-cycle):cycle;
      const [x,z,yaw]=path.at(Math.max(0,Math.min(path.length,progress*.99)));
      const heading=yaw+(back?PI:0),motion=progress>0&&progress<travel?.59:0;
      walk(person,time,x,0,z,heading,motion);
      bag.position.set(x+Math.cos(heading)*.39-Math.sin(heading)*.4,0,z-Math.sin(heading)*.39-Math.cos(heading)*.4);
      bag.rotation.y=heading;
    }
  }
  return {seats:seats.filter(s=>s.available),update,cafe,
    cafeRegister:[37.21,14.14],cafePickup:[39.62,14.14],
    get status(){return {travelers:seated.length+active.length+airportGates.length,moving:active.length,occupiedSeats:seated.length,gates:airportGates.length};}};
}
