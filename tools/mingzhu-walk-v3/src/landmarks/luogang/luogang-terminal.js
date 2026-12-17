import {prepareAerial} from '../../world/flight-city.js';
import {airliner,airlines} from '../../airport/airport-aircraft.js';
import {airportCabin} from '../../airport/airport-cabin.js';
import {airportGates,loungeBounds,terminalBoarding} from '../../airport/airport-boarding.js';
import {airportArrivals,arrivalsBounds,arrivalsPassage} from '../../airport/airport-arrivals.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine} from '../parks/feicui-lake.js';
import {venueScene,venueWalker,venueMap,inRect,venueContactShadow} from '../venues/venue-walk.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';

const bounds=[-20.2,-18.6,20.2,21.0];
const displays=[
  {x:-12.6,z:8.0,label:'切换机场与公园地图'},
  {x:0,z:.40,label:'聆听航站楼故事'}, // In front of the model plinth, not inside its collision box.
  {x:13.4,z:-2.7,label:'翻阅旧航班牌'},
];

// Old hall exhibit, not the fictional terminal: https://www.ctnews.com.cn/chanye/m/content/2026-03/26/content_185397.html
function airportMap(g,w,h,map,modern){
  g.fillStyle='#1d383f';g.fillRect(0,0,w,h);
  const runway=map.originalRunway??map.runway; // Shared flight map extends the runway for gameplay.
  const scale=Math.min((w-85)/2640,(h-77)/2690),ox=w*.49-7440*scale,oz=h*.52-(-140)*scale;
  function trace(points,fill,width=0){
    g.beginPath();points.forEach(([x,z],i)=>g[i?'lineTo':'moveTo'](x*scale+ox,z*scale+oz));
    if(width){g.strokeStyle=fill;g.lineWidth=width;g.stroke();}
    else{g.fillStyle=fill;g.fill();}
  }
  if(modern){
    for(const ring of map.gardens)trace(ring,'#5e8070');
    for(const ring of map.lawn)trace(ring,'#8eac75');
    for(const ring of Object.values(map.water))trace(ring,'#79afb5');
    for(const [,type,path] of Object.values(map.trails))if(type!=='steps')trace(path,'#c3c2a3',.58);
  }else{
    trace(runway,'#b6b5a4',12);
    trace(runway,'#ece0b4',1.25);
  }
  trace(map.terminal,'#e0c787');
  g.fillStyle='#eee8d7';g.font='bold '+Math.round(w*.042)+'px sans-serif';
  g.fillText(modern?'骆岗公园 · 园博园':'原骆岗机场',w*.045,h*.13);
  g.font=Math.round(w*.026)+'px sans-serif';g.fillText('旧航站楼',7610*scale+ox+10,(-102)*scale+oz-12);
  if(modern){
    trace(map.hangar,'#e0c787');
    g.fillText('大机库',map.hangar[4][0]*scale+ox-16,map.hangar[4][1]*scale+oz+21);
    g.fillText('全向信标台',map.beacon[0]*scale+ox-63,map.beacon[1]*scale+oz+19);
  }else{
    for(const [i,p] of runway.entries())g.fillText(i?'32':'14',p[0]*scale+ox+11,p[1]*scale+oz+2);
  }
  g.fillText(modern?'公园示意 · 梦想大草坪与健身步道':'旧机场示意 · 原跑道与航站楼',w*.045,h*.945);
}

export function luogangTerminal(T,materials,entry,makePerson,audio,map,wallet){
  prepareAerial();
  const v=venueScene(T,materials,entry,0x849599),k=v.kit(),obstacles=[];
  const terrazzo=interiorFinish(T,'terminalTerrazzo'),steel=interiorFinish(T,'steel'),wood=interiorFinish(T,'laminate');
  const acoustic=interiorFinish(T,'acoustic'),lamp=interiorLight(T);
  const stone=interiorFinish(T,'platformGranite'),shade=venueContactShadow(v);
  v.sky.groundColor.set(0xaab4ad);
  const add=(x,y,z,w,h,d,color,finish=stone)=>{
    k.finishBox(finish,x,y,z,w,h,d,color);
    k.plant(shade,x,.022,z,w*1.16+.16,d*1.20+.17,1,'#ffffff',0,-Math.PI/2);
    obstacles.push([x-w/2,z-d/2,x+w/2,z+d/2]);
  };
  k.finishBox(terrazzo,0,-.091,1.10,42.2,.214,41.6,'#c9c3ae');
  k.finishBox(acoustic,0,8.26,1.0,42.2,.36,41.6,'#e2dfd1');
  for(const s of [-1,1])k.finishBox(terrazzo,s*7.81,.018,1.1,.34,.024,38.9,'#8e9a92');
  for(const side of [-1,1]){
    if(side<0){
      const [,near,,far]=arrivalsPassage;
      for(const [a,b] of [[-19.30,near],[far,21.50]])k.box(-20.5,4.11,(a+b)/2,.32,8.3,b-a,'#b6bdb3');
      k.box(-20.5,5.80,(near+far)/2,.32,4.97,far-near,'#b6bdb3');
      v.board(k,-20.28,3.68,(near+far)/2,4.35,.59,'模拟到达','行李转盘 01','航空体验','#365762',Math.PI/2);
    }
    else{
      k.box(20.5,4.11,-3.22,.32,8.3,31.92,'#b6bdb3');
      k.box(20.5,4.11,19.88,.32,8.3,3.88,'#b6bdb3');
      k.box(20.5,5.80,15.29,.33,4.97,5.38,'#b6bdb3');
    }
    for(let z=-16;z<21;z+=5.5){
      add(side*18.71,3.70,z,.59,7.4,.59,'#d1cfc1');
      k.finishBox(steel,side*18.71,.123,z,.632,.246,.632,'#adb7b0');
      k.box(side*20.30,5.67,z,.043,3.05,4.56,'#719396');
      k.finishBox(steel,side*20.26,5.67,z,.04,3.13,.065,'#b3bcb0');
      k.finishBox(lamp,side*9.85,7.59,z,4.98,.079,.13,'#fff4de');
      if(side<0)k.finishBox(steel,0,7.79,z,41,.21,.37,'#a9b2ad');
    }
    k.box(side*10.9,4.10,21.34,19.0,8.22,.37,'#bdc3b7');
    for(let i=0;i<7;i++)k.box(side*(1.87+i*2.54),2.63,21.11,2.29,4.26,.06,'#729397');
    k.box(side*5.6,1.0,20.50,2.2,.05,.17,'#dad2b6');
  }
  k.box(0,4.07,-18.87,41.4,8.38,.30,'#bcc0a9');
  k.box(0,5.91,-18.68,16.1,.86,.13,'#426578');
  v.board(k,0,5.93,-18.600,14.8,.65,'从机场到城市公园','原骆岗机场 · 航站楼记忆','城市建设馆','#426578');
  v.board(k,0,4.21,20.88,5.5,.57,'返回停机坪','骆岗公园','出口','#46615a',Math.PI);
  add(0,.36,-7.62,14.4,.72,14.30,'#566f75');
  k.box(0,.739,-7.80,.115,.022,12.76,'#e8dcbc');
  for(let i=0;i<8;i++)for(const x of [-5.84,5.84])k.box(x,.741,-1.65-i*1.62,.30,.012,.72,'#cbc4a2');
  const exhibit=new T.Group();exhibit.name='航站楼 · 1 比 3 客机展品';
  exhibit.position.set(0,.75,-7.8);exhibit.scale.setScalar(.356);v.root.add(exhibit);
  airliner(T,materials,exhibit,airlines[1]);
  v.board(k,0,.93,-.434,4.7,.35,'民航客机模型','飞行记忆','展品','#385663');

  add(-12.7,1.98,1.7,5.78,3.96,.38,'#455960');
  const showMap=k.face(-12.7,2.24,1.904,5.45,2.38,(g,w,h)=>airportMap(g,w,h,map,false),0,true,640);
  k.box(-12.7,.78,2.54,3.67,.087,.37,'#8b8d7d');
  add(13.41,2.6,-4.35,9.39,5.16,.42,'#53615c');
  const flightPages=[['合肥 → 北京','合肥 → 上海','合肥 → 广州'],['合肥 → 西安','合肥 → 昆明','合肥 → 青岛']];
  function departures(entries){return (g,w,h)=>{
    g.fillStyle='#253a3f';g.fillRect(0,0,w,h);g.fillStyle='#f5d183';
    g.font=`bold ${Math.floor(h*.145)}px monospace`;g.fillText('出发航班　　历史展陈',w*.07,h*.20);
    g.fillStyle='#f5ebce';g.font=`${Math.floor(h*.135)}px monospace`;
    for(const [i,text] of entries.entries()){
      g.fillText(text,w*.09,h*(.43+.18*i));g.fillText('骆岗',w*.81,h*(.43+.18*i));
    }
  };}
  const showFlights=k.face(13.41,2.92,-4.12,8.73,3.24,departures(flightPages[0]),0,true,480);
  for(const side of [-1,1])for(const z of [10.8,15.5]){
    if(side>0)continue;
    k.bench(side*15.2,z,5.8);obstacles.push([side*15.2-2.9,z-.29,side*15.2+2.9,z+.34]);
    k.plant(shade,side*15.2,.022,z,6.09,.96,1,'#ffffff',0,-Math.PI/2);
    k.planter(side*15.2,z-1.8,6.5,.74,Math.round(z));
  }
  add(-10.85,.55,14.05,7.2,1.1,1.86,'#85785d');
  k.finishBox(wood,-10.85,1.11,14.05,7.32,.13,2,'#c5b78f');
  v.board(k,-10.85,1.54,14.47,3.72,.30,'参观服务','机场记忆 · 展览导览','航站楼','#405b5f');

  const entryGuide=new T.Group();entryGuide.name='航站楼 · 展陈与模拟登机分流';v.root.add(entryGuide);
  const entryKit=v.kit(entryGuide);
  transitBoard(entryKit,entryGuide,-4.36,16.23,0,{title:'旧航站楼 · 参观与航空体验',rows:[['↑','机场历史展陈'],['→','模拟值机与候机'],['↖','模拟到达 · 行李提取']],color:'#43636a',width:2.72,height:1.62,level:1.69});
  obstacles.push([-5.61,16.05,-3.09,16.38]);
  tactileStrip(entryKit,[[1.58,18.95],[1.58,15.61],[4.02,13.52]],.029);
  entryKit.finish();
  const thresholdPeople=arrivingPeople({T,materials,seated:makePerson},v.root,()=>0,[
    {name:'航站楼 · 入口参观者',waitingName:'航站楼 · 查看参观导向',points:[[-6.27,18.77],[-6.01,18.07],[-4.62,17.22]],wait:4.6,facing:Math.PI,height:()=>0},
    {name:'航站楼 · 前往候机区的旅客',points:[[1.67,18.85],[2.10,17.12],[3.34,16.64]],case:true,wait:2.9,offset:3.6,height:()=>0},
  ],2);

  const visitors=[[-16.7,18.0],[-9.3,8.9],[8.2,8.0],[17.8,-10.2]].map(([x,z],i)=>{
    const visitor=actor({seated:makePerson},v.root,i);visitor.group.name='航站楼参观者';
    const path=pathLine([[x,z],[x<0?-8.45:8.43,6.01],[x<0?-8.35:8.37,-12.61]]);
    return {visitor,path,offset:8.4*i};
  });
  const desk=actor({seated:makePerson},v.root,1);desk.group.name='航站楼志愿者';
  walk(desk,0,-9.15,0,12.62,0,0);
  const boarding=terminalBoarding(v,k,obstacles,makePerson,wallet),arrivals=airportArrivals(v,obstacles,makePerson);
  const threshold=[19.85,12.92,21.17,17.38];
  const walker=venueWalker(v,[0,18.4,2.64],(x,z)=>
    (inRect(x,z,bounds,.31)||inRect(x,z,loungeBounds,.18)||inRect(x,z,threshold)||
      inRect(x,z,arrivalsBounds,.24)||inRect(x,z,arrivalsPassage))&&
    !obstacles.some(rect=>inRect(x,z,rect,-.24))?0:null),p=walker.p;
  let modern=false,page=0,cabin=null,pass=null,activeGate=null,loungeSeat=null,bag=null,timeAtTerminal=0;
  const close=(x,z,r)=>Math.hypot(p.x-x,p.z-z)<r;
  const nearby=()=>displays.find(item=>close(item.x,item.z,2.75));
  const nearCounter=()=>airportGates.find(gate=>close(gate.counter,14.35,1.0));
  const nearGate=()=>airportGates.find(gate=>close(gate.x,gate.z,1.72));
  const nearSeat=()=>boarding.seats.find(seat=>close(seat.x,seat.z+.62,.64));
  const cafeRegister=()=>boarding.cafe&&close(...boarding.cafeRegister,1.02);
  const cafePickup=()=>boarding.cafe?.pickup&&close(...boarding.cafePickup,1.02);
  const checkedBag=()=>bag&&!bag.claimed;
  const counterPrompt=counter=>pass!==counter?'领取 '+counter.airline.gate+' 登机牌':checkedBag()?'查看托运凭证':'托运行李';
  const claim=()=>arrivals.nearby(p.x,p.z);
  const outside=()=>p.z>19&&Math.abs(p.x)<3.6;
  function prompt(){
    if(cabin)return cabin.prompt;
    if(loungeSeat)return '离开候机座椅';
    const reclaim=claim();if(reclaim)return arrivals.prompt(reclaim);
    if(cafePickup())return boarding.cafe.pickup;
    if(cafeRegister())return boarding.cafe.prompt;
    const gate=nearGate(),counter=nearCounter();
    return gate?'登机 '+gate.airline.gate:counter?counterPrompt(counter):
      nearSeat()?'在候机区入座':nearby()?.label??(outside()?'返回停机坪':'');
  }
  function stand(){
    const seat=loungeSeat;loungeSeat=null;
    walker.place(seat.x,seat.z+.62,0);
  }
  function use(toast){
    if(cabin)return cabin.use(toast);
    if(loungeSeat){stand();return true;}
    const reclaim=claim();
    if(reclaim){arrivals.use(reclaim,toast);audio.playDoorChime();return true;}
    if(cafePickup()&&boarding.cafe.collect(toast))return true;
    if(cafeRegister()){boarding.cafe.ask(toast);return true;}
    const gate=nearGate(),counter=nearCounter(),seat=nearSeat();
    if(gate){
      activeGate=gate;pass=gate;
      cabin=airportCabin(T,materials,entry,map,gate.airline,makePerson,audio,flown=>{
        if(flown&&checkedBag()&&bag.gate===gate&&bag.arrivedAt==null){
          bag.arrivedAt=timeAtTerminal;
          toast('已进入模拟到达','到左侧到达厅的 01 转盘提取行李 '+bag.tag+'。');
        }
        cabin.dispose();cabin=null;activeGate=null;walker.place(gate.x,gate.z-.60,Math.PI);
        audio.playDoorChime();
      });
      toast(gate.airline.gate+' · '+gate.airline.name,'沿廊桥进入飞机。');audio.playDoorChime();return true;
    }
    if(counter){
      if(pass!==counter){
        pass=counter;
        toast(counter.flight+' · '+counter.destination,'登机口 '+counter.airline.gate+'。再次互动可托运行李。');
      }else if(checkedBag())toast('行李牌 '+bag.tag,'凭证对应 '+bag.gate.airline.gate+'，模拟到达后前往 01 转盘。');
      else{
        bag={tag:counter.airline.code+'-'+counter.flight.slice(2),gate:counter,arrivedAt:null,claimed:false};
        toast('已托运行李 '+bag.tag,'在 '+counter.airline.gate+' 体验起飞，返回后沿到达导向去 01 转盘。');
      }
      audio.playDoorChime();return true;
    }
    if(seat){loungeSeat=seat;walker.place(seat.x,seat.z+.02,seat.yaw,0,0,true);return true;}
    const item=nearby();
    if(!item)return !outside();
    if(item===displays[0]){
      modern=!modern;showMap((g,w,h)=>airportMap(g,w,h,map,modern));
      toast(modern?'骆岗公园':'机场时期',modern?'沿老跑道可以走健身步道，原停机坪改成了生态草坪。':'图中长直线是原跑道，东侧是旧航站楼。');
    }else if(item===displays[1])toast('从机场到公园','2013 年老机场停航，2023 年公园开放。旧航站楼保留了“合肥”二字，楼内有城市建设馆和航空科普馆。');
    else{page=(page+1)%flightPages.length;showFlights(departures(flightPages[page]));toast('旧航班牌','已翻到下一页。');}
    audio.playDoorChime();return true;
  }
  const zones=[[...bounds,'#737d78',''],[-20,1.1,-8.1,10,'#596e70','机场与公园'],
    [-7.2,-14.9,7.2,-.53,'#536e79','客机展台'],[8.1,-4.2,19.7,5.0,'#6b8782','旧航班牌'],
    [2.2,11.94,14.2,16.46,'#587b83','值机'],[...loungeBounds,'#738d86','候机厅'],
    [...arrivalsBounds,'#687f85','取行李'],[...arrivalsPassage,'#687f85','']];
  const inLounge=()=>p.x>loungeBounds[0];
  const inArrivals=()=>p.x<arrivalsBounds[2];
  v.finish();
  function quick(where,toast){
    if(cabin?.flying||boarding.cafe?.active)return;
    const gate=activeGate??pass??airportGates[0];
    if(where==='lounge'){
      if(cabin){cabin.dispose();cabin=null;activeGate=null;}
      loungeSeat=null;
      walker.place(gate.x,gate.z-.99,0);
      toast('模拟候机厅 · '+gate.airline.gate,'沿候机厅步行可换登机口，或选择乘机、驾驶。');
      return;
    }
    if(!cabin){
      loungeSeat=null;walker.place(gate.x,gate.z-.60,0);
      use(toast);
    }
    if(where==='passenger'){
      cabin.positionAt(0,6.01,Math.PI);
      cabin.use(toast);cabin.use(toast);
    }else if(where==='pilot'){
      cabin.positionAt(0,12.04,0);cabin.use(toast);
    }
  }
  return {visit:entry,use,quick,
    get shopping(){return !!boarding.cafe?.active;},
    flightKey:(code,repeat)=>cabin?.flightKey(code,repeat),
    get flightSound(){return cabin?.flightSound??null;},
    get soundRoom(){return cabin?'cabin':'airport';},
    get flightCamera(){return cabin?.flightCamera;},get flying(){return !!cabin?.flying;},
    orbit(...args){(cabin??walker).orbit(...args);},
    positionAt(...args){if(cabin)cabin.positionAt(...args);else{loungeSeat=null;walker.place(...args);}},
    get position(){return cabin?cabin.position:walker.position;},get prompt(){return prompt();},
    get mode(){return cabin?.mode??(inArrivals()?'旧航站楼 · 模拟到达':inLounge()?'旧航站楼 · 模拟候机':'旧航站楼 · 城市建设馆');},
    get detail(){return cabin?.detail??(inArrivals()?'01 行李转盘。沿黄色等候线核对行李牌。':cafeRegister()||cafePickup()?boarding.cafe.detail:loungeSeat?'F 离座，W 起身。':inLounge()?
      'A01 南航　·　A02 东航　·　A03 国航。靠近登机口按 F。':
      (pass?pass.flight+'　'+pass.destination+'　登机口 '+pass.airline.gate+'　→':'左侧看新旧地图，右侧可体验模拟值机与候机。'));},
    get status(){return {modern,page};},
    get airport(){return {gate:activeGate?.airline.gate??null,code:activeGate?.airline.code??null,pass:pass?.airline.gate??null,
      stage:inArrivals()?'arrivals':inLounge()?'lounge':'terminal',seat:!!loungeSeat,terminal:boarding.status,
      baggage:arrivals.status,...cabin?.status};},
    frame(renderer,aspect,keys,dt,time,toast){
      timeAtTerminal=time;
      if(cabin){cabin.frame(renderer,aspect,keys,dt,time);return;}
      if(loungeSeat&&(keys.has('KeyW')||keys.has('ArrowUp')))stand();
      if(!boarding.cafe?.active)walker.step(keys,dt);
      boarding.update(time,toast);arrivals.update(p,time,bag);
      thresholdPeople(p,time);
      for(const {visitor,path,offset} of visitors){
        const run=(time*.85+offset)%(2*path.length),back=run>path.length;
        const [x,z,yaw]=path.at(back?2*path.length-run:run);
        walk(visitor,time,x,0,z,yaw+(back?Math.PI:0),.51);
      }
      walker.look(renderer,aspect,dt);
    },
    drawMap(g){
      if(cabin)cabin.drawMap(g);
      else venueMap(g,p,zones,[arrivalsBounds[0],-18.6,45,30.02],'骆岗 · 航站楼',[
        ...displays.map(s=>[s.x,s.z,'#e8cb8d']),...airportGates.map(s=>[s.x,s.z,'#e9d98e']),[-29.79,-7.59,'#e9d98e'],
      ]);
    },
    dispose(){cabin?.dispose();boarding.cafe?.dispose();v.dispose();},
  };
}
