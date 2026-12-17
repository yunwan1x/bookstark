import {exitDiagram,doorSignals,platformWayfinding} from './station-wayfinding.js';
import {platformPassengers} from './platform-passengers.js';
import {stationCirculation} from './station-circulation.js';
import {stationHall} from './station-hall.js';
import {stationRestroom} from './station-restroom.js';
import {stationLift} from './station-lift.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {interiorContact,interiorFinish} from '../buildings/interior-finishes.js';
import {line4Colors,metroLevels} from './metro-ride.js';

import {metroColors,metroLineTitle} from './drive-metro.js';

const lineColors={...metroColors,1:'#a5424b',2:'#2368a5',3:'#4c8367',4:line4Colors.sign,7:'#986900'};
const museumExit={label:'A',east:true,destination:'文博园西门',hint:'出站后在街区手记开启双馆步行线',detail:'从 A 口出站后向东北走，可到安徽文化博物园西门。街区手记的双馆步行线会接着指路。'};
const stationName=name=>name.endsWith('站')?name:name+'站';

function routePrint(stops,index,line,hint,[hall,platform]=metroLevels(stops[index],line)) {
  return (g,w,h)=>{
    g.save();g.scale(w/800,h/400);
    g.fillStyle='#eaece3';g.fillRect(0,0,800,400);g.fillStyle='#325552';g.fillRect(0,0,800,94);
    g.fillStyle='#f7f3e9';g.font='bold 44px sans-serif';g.fillText(metroLineTitle(line)+'　游戏停靠图',27,62);
    g.font='20px sans-serif';g.textAlign='right';g.fillText('LINE  '+line,768,59);
    const current=stops[index],start=Math.max(0,Math.min(index-2,stops.length-5)),span=stops.slice(start,start+5);
    const gap=665/Math.max(1,span.length-1);
    g.strokeStyle=lineColors[line]??lineColors[7];g.lineWidth=12;g.beginPath();g.moveTo(66,207);g.lineTo(66+gap*(span.length-1),207);g.stroke();
    span.forEach((s,i)=>{
      const x=66+i*gap;g.fillStyle=s===current?'#b15f3d':'#efefe5';
      g.beginPath();g.arc(x,207,s===current?14:10,0,2*Math.PI);g.fill();g.lineWidth=3;g.stroke();
      g.fillStyle='#273c38';g.font='bold 23px sans-serif';g.textAlign='center';g.fillText(s.name,x,i%2?252:164,gap-3);
    });
    g.textAlign='left';g.fillStyle='#486259';g.font='22px sans-serif';g.fillText('●  本站　'+current.name,25,316);
    g.fillStyle='#a2ad9f';g.fillRect(25,338,750,2);
    g.fillStyle='#41514c';g.font='21px sans-serif';g.fillText(hall+'  站厅　　　'+platform+'  站台　　　'+hint,25,377,750);g.restore();
  };
}
// Hefei Metro photo, 2026-09-24. The strip follows the game's way out, not a surveyed platform.
function southRailExit(T,materials,root){
  const strip=new T.Group();strip.name='合肥南站 · 出站乘坐高铁';
  strip.position.set(-21.2,-6.991,0);
  strip.rotation.set(-Math.PI/2,Math.PI/2,0,'YXZ');
  landmarkKit(T,materials,strip,()=>0).face(0,0,0,.68,4.8,(g,w,h)=>{
    g.fillStyle='#6e9ad9';g.fillRect(0,0,w,h);
    g.fillStyle=g.strokeStyle='#131e2d';g.lineWidth=10;
    for(const y of [29,58]){
      g.beginPath();g.moveTo(16,y+18);g.lineTo(w/2,y);g.lineTo(w-16,y+18);g.stroke();
    }
    g.font='bold 63px sans-serif';g.textAlign='center';g.textBaseline='middle';
    [...'出站乘坐高铁'].forEach((c,i)=>g.fillText(c,w/2,145+i*94));
  },0,false,96);
  root.add(strip);return strip;
}

export function stationDetails(T,parent,materials,stops,doors,makePerson,exits,playChime,media,playGate,system) {
  const root=new T.Group();root.name='明珠广场站 · 乘客服务';parent.add(root);
  const blocked=[];
  function kit(y){
    return landmarkKit(T,materials,root,()=>y,(x,z,hw,hd,h)=>blocked.push({x,z,y,hw,hd,h}));
  }
  const hall=kit(-7);
  const steel=interiorFinish(T,'steel');
  const perforated=interiorFinish(T,'perforatedSeat'),shade=interiorContact(T);
  let exitPage=-1,drawExit,drawLine,railExit;
  let activeStops=stops,activeIndex=Math.max(0,stops.findIndex(s=>s.surface==='metro')),activeLine=7,activeExits=exits;
  const signs=[],accessible=[];
  for(const x of [-22.5,-21.22]){
    hall.finishBox(steel,x,1.03,-6.86,.95,2.04,.64,'#b4bfbb');hall.box(x,.11,-6.80,1.02,.22,.83,'#717d7a');
    hall.plant(shade,x,.018,-6.83,1.27,1.04,1,'#ffffff',0,-Math.PI/2);
    hall.box(x,1.42,-6.524,.82,.87,.055,'#34484b');
    const repaint=hall.face(x,1.46,-6.49,.71,.53,printBoard({tag:'HEFEI METRO',title:'线路查询',sub:'票务服务　／　LINE 7',color:'#365e61',accent:'#e2e2b6'}),0,true);
    if(x===-22.5){drawExit=repaint;drawExit(exitDiagram(exits[0]));}
    else drawLine=repaint;
    hall.box(x,.91,-6.50,.56,.065,.19,'#3b4c49');hall.box(x+.23,1.03,-6.48,.115,.095,.036,'#738f7a');
    hall.solid(x,-6.83,.51,.41,2.09);
  }
  hall.box(-18.30,1.65,-7.27,3.79,1.95,.10,'#555f5c');
  const drawRoute=hall.face(-18.30,1.65,-7.207,3.68,1.83,routePrint(stops,activeIndex,7,'D1  明珠广场、欧风街'),0,true);
  // Fixed to the rear of the two information kiosks, clear of the fare-gate passages.
  for(const x of [-22.5,-21.22]){
    hall.box(x,.74,-7.20,.69,1.10,.043,'#879a92');
    for(let i=0;i<7;i++)hall.box(x,.53+i*.069,-7.229,.51,.023,.022,'#56665e');
  }
  for(const [i,x] of [-22.5,-21.22].entries()){
    hall.box(x,1.56,-7.22,.83,.82,.07,'#4c6266');
    media.indoor(root,x,-7+1.56,-7.27,Math.PI,.77,.72,[40,26][i],.90);
  }
  for(const [x,z] of [[-26.4,6.8],[23.5,-6.8]]){
    const side=Math.sign(z),yaw=side>0?Math.PI:0;
    hall.box(x,1.11,z,.48,2.21,.41,'#4c6966');
    hall.face(x,1.72,z-.218*side,.39,.36,printBoard({tag:'车站服务',title:'紧急呼叫',sub:'SOS',color:'#845040'}),yaw,true,128);
    hall.box(x+.58,.50,z,.37,.91,.35,'#788e83');
    hall.box(x+.58,.92,z,.39,.07,.37,'#46615b');
    accessible.push(hall.face(x+1.74,1.47,z-.085*side,1.82,.86,printBoard({tag:'7 号线 · B1',title:'← 无障碍电梯',sub:'去 B2 站台',color:'#33544f'}),yaw,true,256));
    hall.solid(x,z,.24,.21,2.22);
  }
  for(const x of [-41,-15,11,37]){
    hall.box(x,2.92,-.25,5.5,.63,.17,'#344a47');
    signs.push([x,hall.face(x,2.91,-.16,5.39,.55,printBoard({tag:'明珠广场站 · B1',title:x<0?'← D1　明珠广场　／　去站台 →':'← 去站台　／　A、B 出口 →',color:'#314943'}),0,true,384)]);
  }
  hall.finish();
  const northHall=new T.Group();northHall.name='南艳湖北站 · 游戏步行示意';northHall.visible=false;root.add(northHall);
  const northKit=landmarkKit(T,materials,northHall,()=>-7);
  northKit.box(-10.4,1.84,-7.24,4.8,1.63,.104,'#62746d');
  northKit.face(-10.4,1.84,-7.177,4.68,1.51,printBoard({tag:'地铁 7 号线 · 南艳湖北站',title:'B 口去南艳湖公园',
    sub:'游戏步行示意 · 公交接驳以实际导向为准',color:'#345447',accent:'#e3c769'}),0,true,512);
  northKit.finish();
  const platform=kit(-13);
  for(const x of [-36,-24,24,39]){
    // Raised, perforated station seats share a beam and leave both door aisles free.
    platform.plant(shade,x,.013,0,2.16,.86,1,'#ffffff',0,-Math.PI/2);
    for(let i=-1;i<=1;i++){
      const sx=x+i*.61;
      platform.finishBox(perforated,sx,.49,0,.54,.072,.46,'#c2cbc6');
      platform.finishBox(perforated,sx,.73,-.21,.54,.42,.066,'#c3cfc7',0,-.09);
    }
    platform.box(x,.37,0,1.85,.08,.10,'#677571');
    for(const d of [-.64,.64])platform.box(x+d,.19,0,.12,.36,.31,'#68756f');
    platform.solid(x,0,.91,.28,.99);
  }
  for(const x of [-22.52,40.48]){
    for(const [i,accent] of ['#5d7b70','#67736a'].entries()){
      const X=x+(i-.5)*.36;
      platform.finishBox(steel,X,.465,-.02,.351,.87,.38,'#b6c4ba');
      platform.box(X,.916,-.02,.37,.046,.41,accent);
      platform.box(X,.806,.179,.247,.112,.019,'#3d4a44');
      platform.face(X,.624,.179,.31,.118,printBoard({tag:'',title:i?'其他垃圾':'可回收物',color:accent}),0,false,128);
    }
    platform.plant(shade,x,.012,-.02,.96,.55,1,'#ffffff',0,-Math.PI/2);
    platform.solid(x,-.02,.365,.203,.95);
  }
  const directionBoards=platformWayfinding(T,root,materials.panel,doors);
  directionBoards(activeLine,stationName(stops[activeIndex].name),stops,activeIndex,lineColors[activeLine],metroLevels(stops[activeIndex],activeLine));
  const nextLabels=[-1,1].map((direction,i)=>{
    const x=i?-24.8:24.8,z=direction*2.36;
    platform.box(x,2.47,z,3.3,.83,.15,'#343f3f');
    for(const dx of [-1.12,1.12])platform.cyl(x+dx,2.98,z,.039,.39,.039,'#8e9994');
    const title=text=>{
      const next=activeStops[activeIndex+direction];
      return printBoard({tag:activeLine+' 号线  /  '+(i?'②':'①')+' 站台',title:text,
        sub:next?'下一站　'+next.name:'本方向区间终点',color:'#182c2c',accent:'#c6da9b'});
    };
    const repaint=platform.face(x,2.47,z-direction*.079,3.21,.75,title('候车'),direction>0?Math.PI:0,true);
    let last='';
    return (state)=>{
      const key=activeStops[activeIndex].surface+'/'+activeLine+'/'+state;
      if(key===last)return;last=key;repaint(title(state));
    };
  });
  platform.finish();
  const restroom=stationRestroom(T,materials,root,(x,z,hw,hd,h,active)=>blocked.push({x,z,y:-13,hw,hd,h,active}));
  const crowd=new T.Group();crowd.name='地铁客流';parent.add(crowd);
  const passengers=platformPassengers(T,crowd,materials,makePerson,doors);
  const concourse=stationHall(T,materials,root,makePerson,playGate,(x,z,hw,hd,h,active)=>blocked.push({x,z,y:-7,hw,hd,h,active}));
  const circulation=stationCirculation(T,materials,root,makePerson);
  const lift=stationLift(T,materials,parent,makePerson,playChime);
  const transferSigns=new Map();
  function transfer(station,target){
    const key=station+':'+target;
    if(target&&!transferSigns.has(key)){
        const color=lineColors[target],group=new T.Group(),[hallFloor]=metroLevels(activeStops[activeIndex],activeLine);
        group.name=`${stationName(station)} · 换乘 ${metroLineTitle(target)}`;parent.add(group);
        const signs=landmarkKit(T,materials,group,()=>-7);
        const heading=printBoard({tag:stationName(station)+'　'+hallFloor,title:`换乘 ${metroLineTitle(target)}`,sub:'换乘通道　/　Transfer',color});
        signs.box(-14.8,2.40,-3.94,3.8,.80,.13,'#36413d');
        signs.face(-14.8,2.40,-3.865,3.72,.73,heading,0,true,384);
        for(const x of [-16.65,-12.95])signs.box(x,1.29,-3.94,.115,2.57,.21,'#697b72');
        signs.box(-14.8,.021,-2.90,2.94,.026,1.64,color);
        signs.face(-21.1,2.7,-3.25,3.15,.78,printBoard({tag:hallFloor+' 站厅',title:`换乘 ${metroLineTitle(target)} →`,color}),-Math.PI/2,true,384);
        signs.finish();transferSigns.set(key,group);
    }
    for(const [name,signs] of transferSigns)signs.visible=!!target&&name===key;
  }
  const showSignal=doorSignals(T,root,materials.unit,doors,playChime);
  function station(line,route,index){
    if(line===activeLine&&route===activeStops&&index===activeIndex&&root.userData.ready)return;
    root.userData.ready=true;
    activeLine=line;activeStops=route;activeIndex=index;exitPage=-1;lift.reset();
    const stop=route[index],name=stationName(stop.name),isMingzhu=stop.surface==='metro',isMuseum=stop.surface==='museumStationA';
    const floors=metroLevels(stop,line),[hallFloor,platformFloor]=floors;
    const south=stop.surface==='southRailMetro'&&hallFloor==='B2';
    if(south&&!railExit)railExit=southRailExit(T,materials,root);
    if(railExit)railExit.visible=south;
    const isNanyanNorth=stop.surface==='nanyanNorthStationB';
    northHall.visible=isNanyanNorth;
    restroom.visible=stop.name==='图书馆'&&(line==3||line==4);
    activeExits=stop.exits??(isMingzhu?exits:isMuseum?[museumExit]:[{label:'地面',destination:name+'出口',hint:'按站厅出口标识返回街面'}]);
    activeExits=system?.guide(stop.name,activeExits)??activeExits;
    root.name=name+' · 乘客服务';
    directionBoards(line,name,route,index,lineColors[line]??lineColors[7],floors);
    concourse.setFloor(hallFloor);concourse.setSecurity(isMingzhu);circulation.setFloors(floors);lift.setFloors(floors);
    const streetExit=stop.exits?.find(item=>item.key===stop.surface);
    const brief=isMingzhu?'D1  明珠广场、欧风街':isMuseum?'A 口前往文博园西门':
      streetExit?streetExit.label+' 口  '+streetExit.destination:'随站厅标识出站';
    drawRoute(routePrint(route,index,line,brief,floors));
    drawExit(exitDiagram(activeExits[0]));
    drawLine(printBoard({tag:name,title:'线路查询',sub:line+' 号线　／　LINE '+line,color:'#365e61'}));
    const caption=isMingzhu?['← D1　明珠广场　／　去站台 →','← 去站台　／　A、B 出口 →']:
      isNanyanNorth?['← 查询 A–D 口　／　去站台 →','← 去站台　／　B 口南艳湖公园']:
      isMuseum?['← 去站台　／　A 口文博园 →','← 去站台　／　A 口文博园 →']:['← 出口　／　去站台 →','← 去站台　／　出口 →'];
    for(const [x,repaint] of signs)repaint(printBoard({tag:name+' · '+hallFloor,title:caption[x<0?0:1],color:'#314943'}));
    for(const repaint of accessible)repaint(printBoard({tag:line+' 号线 · '+hallFloor,title:'← 无障碍电梯',sub:'去 '+platformFloor+' 站台',color:'#33544f'}));
  }
  function train(direction,frame){
    const {clock,open,available,audible}=frame;
    crowd.visible=frame.platformVisible;
    if(root.visible)showSignal(direction,clock,open,available,audible);
    passengers.update(direction,frame);
    if(!root.visible)return;
    const state=!available?'区间终点':open>.87?frame.boarding?'车门已开':'终到 · 请下车':clock>=18.35&&clock<20?'关门发车':
      clock<7.9?'列车进站':clock<18.35?'请候车':'下班车　'+Math.max(1,Math.ceil(36+7-clock))+' 秒';
    nextLabels[direction===1?1:0](state);
  }
  const near=(x,y,z)=>Math.abs(y+7)<.25&&x>=-23.35&&x<=-20.44&&z>=-6.48&&z<-4.70;
  const label=x=>x<-21.86?'查询出口':'查询线路';
  const transferNear=(x,y,z)=>Math.abs(y+7)<.25&&Math.abs(x+14.8)<1.9&&z>-4.4&&z<-1.9;
  return {root,crowd,lift,near,train,label,transfer,station,transferNear,seatClaims:passengers.seats,hall:concourse.update,circulation:circulation.update,blocks:(x,y,z)=>blocked.some(b=>(!b.active||b.active())&&Math.abs(b.y-y)<.3&&Math.abs(b.x-x)<b.hw+.18&&Math.abs(b.z-z)<b.hd+.18),
    consult(x,toast){if(label(x)==='查询出口'){
      exitPage=(exitPage+1)%activeExits.length;const stop=activeExits[exitPage];drawExit(exitDiagram(stop));
      const title=(stop.label==='地面'?'地面出口':stop.label+(/^[A-Z0-9]+$/.test(stop.label)?' 口':''))+' · '+stop.destination;
      toast(title,stop.detail??(stop.east===undefined?'沿站厅出口标识返回街面。':
        '沿站厅'+(stop.east?'东':'西')+'侧标识出站。再次查询可切换出口。'));
      return stop.key;
    }
    const stop=activeStops[activeIndex],stations=activeStops.slice(Math.max(0,activeIndex-1),activeIndex+2).map(item=>item.name).join(' → ');
    const [hallFloor,platformFloor]=metroLevels(stop,activeLine);
    const detail=stop.surface==='metro'?'D1 口通往明珠广场、欧风街。去 B2 站台可从中部下楼，也可在站厅东侧搭乘无障碍电梯。':
      stations+'。从 '+hallFloor+' 站厅可下到 '+platformFloor+' 站台。'+(stop.surface==='museumStationA'?'去文博园从 A 口出站。':'');
    toast(stationName(stop.name)+' · '+activeLine+' 号线',detail+
      (restroom.visible?'游戏示意：从中间楼梯下到站台，沿原方向走到尽头可进入无障碍卫生间。':''));}};
}
