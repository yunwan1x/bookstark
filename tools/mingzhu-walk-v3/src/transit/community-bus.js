import {transitStop,boardingAt} from '../characters/behavior-mods.js';
import {commercialVehicle,shuttleDoor} from '../commerce/commercial.js';
import {fleetPrint} from '../vehicles/fleet-art.js';
import {busCabin} from './bus-cabin.js';
import {actor,streetBike,model,walk,seatActor} from '../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {easeSpeed,indicator,routeTurn} from '../traffic/traffic-flow.js';
import {turnLamps,rearBrakeLamp} from '../vehicles/vehicle-markings.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {characterReach} from '../characters/characters.js';

// North on the east Lianhua carriageway, then west on Furong. Return on the opposite carriageways.
const path=[
 [604,-25,0],[443,-24.4],[431,-24.4],[424,-27.5],[423.5,-39],[436.3,-146,1],[456.4,-313],
 [456.6,-319],[453.1,-324],[445,-325],[337.5,-326.1],[286.4,-330.6],[237.1,-350.2],[181,-397.9,2],
 [169,-408],[165,-408],[162,-404],[162.5,-397],[175,-385.5],[231.2,-339.4],[292.1,-317.3],[438,-317.3],
 [443,-315],[443.4,-310],[423,-149,3],[407.3,-29],[402,-20],[379.9,152],[374.8,192],[371.5,228],[370.1,240.9,4],[366.1,257],[364.5,265],
 [367.5,268],[383.1,268],[387.1,265],[387.6,241],[385.4,228],[388.5,192],[397.2,152],[416,-16],[417.2,-20.5],[438,-20.6],[603,-20.6],
 [625,-20.6],[628,-21.5],[628,-23.5],[625,-25],[604,-25]
];
const stopNames=['华地润园南门','莲花路（往正大）','正大广场北','莲花路（往润园）','明珠广场地铁换乘'];
const leg=path.slice(1).map(([x,z],i)=>{const [a,b]=path[i],dx=x-a,dz=z-b;return {x:a,z:b,length:Math.hypot(dx,dz),yaw:Math.atan2(dx,dz)};});
let sum=0;
for(const l of leg){l.from=sum;sum+=l.length;}
function at(distance){
  const d=(distance%sum+sum)%sum,l=leg.findLast(l=>l.from<=d),s=d-l.from;
  return {x:l.x+Math.sin(l.yaw)*s,z:l.z+Math.cos(l.yaw)*s,heading:l.yaw,halfLength:4.35};
}

export function busNetwork(lines){
  let local=lines[0];
  const riding=()=>lines.find(line=>line.aboard);
  const current=()=>riding()??local;
  return {
    lines,tour:lines.flatMap(line=>line.tour),
    get aboard(){return Boolean(riding());},get name(){return current().name;},
    get bus(){return current().bus;},get status(){return current().status;},
    get stops(){return current().stops;},
    step(dt,t,x,z,hidden){
      let nearest=Infinity;
      for(const line of lines){
        line.step(dt,t,x,z,hidden);
        const gap=Math.min(Math.hypot(x-line.bus.x,z-line.bus.z),...line.stops.map(s=>Math.hypot(x-s.px,z-s.pz)));
        if(gap<nearest){nearest=gap;local=line;}
      }
    },
    simulate(dt,t){current().simulate(dt,t);},
    blocks:(...args)=>lines.some(line=>line.blocks(...args)),
    prompt(x,z){return riding()?.prompt(x,z)??lines.find(line=>line.prompt(x,z))?.prompt(x,z)??'';},
    use(x,z,...args){return (riding()??lines.find(line=>line.prompt(x,z)))?.use(x,z,...args)??false;},
    reserve(stop){return riding()?.reserve(stop)??false;},
    alightIfRequested(exit,toast){riding()?.alightIfRequested(exit,toast);},
    reset(){for(const line of lines)line.reset();},
    view(...args){riding()?.view(...args);},
    movePassenger(...args){riding()?.movePassenger(...args);},
    sitPassenger(){return riding()?.sitPassenger()??false;},
    get cabin(){return riding()?.cabin;},
    get sound(){return this.aboard?{kind:'bus',speed:this.bus.speed}:null;},
    get active(){return this.aboard;},
    canReserve(id){return this.aboard&&this.stops.some(stop=>stop.id===id);},
  };
}
function paint(text){
  return (g,w,h)=>{g.fillStyle='#18302e';g.fillRect(0,0,w,h);g.fillStyle='#ffda7f';g.font='bold '+Math.floor(h*.62)+'px sans-serif';g.textBaseline='middle';g.fillText(text,w*.035,h*.53,w*.93);};
}
export function communityBus(ctx,scene,ground,signal,service,obstructed){
  const name=service?.name??'社区接驳',prefix=service?.prefix??'dailyBus';
  const campus=prefix==='qingyuanBus',tourCoach=prefix==='dashuBus';
  const length=service?.course.total??sum,location=service?.course.at??at;
  const destinations=service?.destinations??'润园南门　莲花路　正大广场';
  const totalStops=service?.stops.map(s=>s.name)??stopNames,height=service?.height??ground;
  const scale=service?.scale??1,halfLength=4.35*scale,halfWidth=1.19*scale,maxSpeed=service?.maxSpeed??13;
  const body=service?.body??'#78a89a',roof=service?.roof??'#cadaaf';let frontDisplay,lastFront;
  const {materials,T}=ctx;
  const textile=tourCoach?interiorFinish(T,'coachMoquette'):materials.shape;
  const root=model(ctx,scene,name+'巴士',p=>{
    p.box(0,.59,0,1.86,.30,8.37,'#31393d');p.box(0,.84,0,2.31,.21,8.42,'#9fbdad');
    p.box(0,2.824,0,2.31,.064,8.42,roof);
    for(const side of [-1,1]){
      for(const z of (side>0?[-4.13,-2.6,-1.09,.49,1.89,3.40,4.13]:[-4.13,-3.49,-2.63,-1.09,.49,2.218,3.081,4.13]))
        p.box(side*1.18,1.94,z,.084,1.26,.077,'#19252b');
    }
    frontDisplay=p.face(0,2.63,4.37,1.98,.35,paint(service?.front??(service?'湖区线　天鹅湖':'社区线　正大广场')),0,true,384);
    if(service){
      p.face(-1.239,2.48,.13,3.18,.27,paint(service.side??'湖区接驳　图书馆 ↔ 政务区'),-Math.PI/2,true,512);
      p.face(0,2.62,-4.352,1.96,.32,paint(name),Math.PI,true,256);
      for(const x of [-.55,.55])for(const z of [-2.7,-1.9,-1.1,-.30,.5,1.3]){
        p.rod(x,2.70,z,x,2.52,z,.027,'#d9ba6c');p.box(x,2.47,z,.125,.102,.035,'#e1c587');
      }
    }else{
      const route=paint('社区接驳 · 润园 / 正大');
      p.face(-1.234,2.55,-.64,2.86,.20,route,-Math.PI/2,true,384);
      p.face(1.234,2.60,-.56,2.28,.25,route,Math.PI/2,false,384);
      p.face(0,2.633,-4.354,1.86,.24,paint('社区接驳'),Math.PI,true,256);
      for(const side of [-1,1]){
        p.box(side*.84,.867,-4.365,.41,.064,.040,'#efe1ad');
        p.box(side*1.237,.875,-1.54,.021,.085,.18,'#d8a761');
      }
      const fleet=(g,w,h)=>{
        g.fillStyle='#a2c8a1';g.fillRect(0,0,w,h);g.fillStyle='#182c29';
        g.font='bold '+Math.round(h*.61)+'px sans-serif';g.textAlign='center';
        g.fillText('明珠 007',w/2,h*.72,w*.92);
      };
      for(const side of [-1,1])p.face(0,.865,side*4.373,.54,.155,fleet,side>0?0:Math.PI,false,128);
    }
    for(const side of [-1,1])for(const z of [-3.43,-2.34,-1.24,-.15,.94]){
      p.finishBox(textile,side*.76,1.08,z,.60,.12,.60,'#557e75');
      p.finishBox(textile,side*.76,1.37,z-.27,.60,.51,.091,'#688f81');
      p.cyl(side*.76,.88,z,.065,.35,.065,'#819990');
    }
    if(tourCoach){
      p.finishBox(interiorFinish(T,'rubberDeck'),0,.976,0,2.30,.028,8.38,'#747d75');
      p.box(.65,1.10,3.19,.40,.254,.41,'#515e55');
      p.finishBox(textile,.65,1.263,3.19,.61,.164,.61,'#54766c');
      p.finishBox(textile,.65,1.65,2.91,.59,.70,.154,'#5c766b',0,-.12);
      p.finishBox(textile,.65,2.02,2.86,.31,.21,.14,'#506a61',0,-.12);
      p.box(.29,1.51,3.19,.080,.076,.37,'#4e6259');
    }
    p.box(.68,1.54,3.65,.76,.17,.45,'#52625e');
    if(campus){
      p.box(0,1.28,3.94,2.20,.35,.47,'#445452');
      p.box(.65,1.09,3.06,.60,.17,.61,'#4d625c');
      p.box(.65,1.51,2.79,.59,.76,.15,'#425853',0,-.08);
      p.cyl(.65,1.69,3.67,.389,.048,.389,'#3b4a45',0,1.13);
      p.box(-.82,1.33,3.26,.22,.23,.16,'#d2c09a',0,-.22);
      p.box(-.82,1.45,3.28,.152,.019,.106,'#395b54',0,-.22);
    }
    for(const z of [-2.46,.92,2.06])p.cyl(-.94,1.82,z,.046,1.93,.046,'#d3b765');
    p.rod(-.92,2.72,-3.88,-.92,2.72,3.65,.046,'#d7c486');
  });
  const shell=commercialVehicle(T,'shuttle',body);
  root.add(shell);
  root.scale.setScalar(scale);
  const glass=new T.MeshStandardMaterial({color:0x496477,transparent:true,opacity:.29,depthWrite:false,roughness:.27});
  for(const [x,z,w,d] of [[0,4.25,2.29,.014],[0,-4.25,2.29,.014],[1.17,0,.012,8.35],[-1.17,-.21,.012,4.81],[-1.17,3.61,.012,1.04],[-1.17,-3.816,.012,.64]]){
    const mesh=new T.Mesh(materials.unit,glass);mesh.position.set(x,1.97,z);mesh.scale.set(w,1.15,d);root.add(mesh);}
  const doors=[2.65,-3.06].flatMap((z)=>[-1,1].map(side=>{
    const part=model(ctx,root,'玻璃车门',p=>{p.box(0,0,0,.07,1.79,.046,'#35504e');
      p.box(0,.77,side*.17,.073,.09,.37,'#38554e');});
    const pane=new T.Mesh(materials.unit,glass);pane.scale.set(.018,.994,.37);pane.position.set(0,.245,side*.184);part.add(pane);
    part.add(shuttleDoor(T,body,z,side));
    return {part,z,side};}));
  fleetPrint(T,root,'shuttle',name);
  const driver=actor(ctx,root,0);walk(driver,0,.63,1.16-driver.rig.thighL.position.y,3.12,0);for(const side of ['L','R']){driver.rig['thigh'+side].rotation.x=-1.42;driver.rig['shin'+side].rotation.x=1.39;}driver.rig.armL.rotation.x=-.81;driver.rig.armR.rotation.x=-.81;
  const cabin=busCabin(T,materials,root,ctx.seated,name,scale,service?.cameraSeat?.[1],!service);
  const wheels=shell.userData.wheels.map(i=>shell.children[i]);
  let dashboard;
  function driverConsole(){
    if(dashboard)return dashboard;
    const k=landmarkKit(T,materials,root,()=>0);
    k.box(.61,1.64,3.89,.86,.20,.55,'#3a4a49',0,-.12);
    k.box(.56,1.77,4.08,.61,.19,.20,'#364445');
    k.box(-.04,1.52,3.94,.24,.25,.42,'#4f5d57',0,-.12);
    for(const [i,color] of ['#ab5142','#a58b56','#649580'].entries())k.box(-.113+i*.072,1.667,3.819,.050,.028,.068,color,0,-.13);
    const repaint=k.face(.56,1.80,3.972,.54,.116,paint('0 km/h'),Math.PI,true,256);
    k.finish();
    const tilt=new T.Group(),wheel=new T.Group();
    tilt.rotation.x=.61;tilt.position.set(.61,1.84,3.67);root.add(tilt);tilt.add(wheel);
    const tyre=new T.Mesh(new T.TorusGeometry(.213,.021,8,24),new T.MeshStandardMaterial({color:0x333c3a,roughness:.73}));
    wheel.add(tyre);
    const spokes=landmarkKit(T,materials,wheel,()=>0);
    spokes.ball(0,0,0,.101,.101,.043,'#46534e');
    for(const a of [.15,2.23,4.34])spokes.rod(0,0,0,.205*Math.sin(a),.205*Math.cos(a),.004,.031,'#454e48');
    spokes.finish();
    let last='';
    dashboard={wheel,update(velocity,steer,open){
      wheel.rotation.z=-steer*1.4;
      const label=Math.round(Math.abs(velocity)*3.6)+' km/h '+(open>.08?' 门开':Math.abs(velocity)<.25?' N':velocity<0?' R':' D');
      if(label!==last){last=label;repaint(paint(label));}
    }};
    return dashboard;
  }
  const coachDashboard=tourCoach?driverConsole():null;
  const grip=tourCoach?{reach:characterReach(T),world:new T.Vector3()}:null;
  function coachDriver(time,steer,open){
    coachDashboard.update(bus.speed,steer,open);
    seatActor(driver,time,.65,3.15,0,.498);
    for(const [side,x] of [['L',-.184],['R',.184]]){
      coachDashboard.wheel.localToWorld(grip.world.set(x,.086,0));
      grip.reach(driver.rig,side,grip.world);
    }
  }
  const stops=service?service.stops.map(s=>({...s,id:s.stop})):
    path.slice(0,-1).flatMap(([x,z,id],i)=>id===undefined?[]:[{x,z,id,d:leg[i].from,yaw:leg[i].yaw}]).sort((a,b)=>a.id-b.id);
  for(const s of stops){
    s.name??=totalStops[s.id];
    const c=Math.cos(s.yaw),n=Math.sin(s.yaw);
    if(!service){s.px=s.x-c*4.6+n*2.65;s.pz=s.z+n*4.6+c*2.65;}
    const rear=service?.alightOffset??0;
    s.alight=[s.px-n*rear,s.pz-c*rear,s.yaw+Math.PI/2];
    s.root=new T.Group();s.root.position.set(s.px,ground(s.px,s.pz),s.pz);s.root.rotation.y=s.yaw+Math.PI/2;scene.add(s.root);
    const boardX=campus?-1.4:0,boardZ=campus?-.45:0;
    model(ctx,s.root,'接驳站牌',p=>{
      p.cyl(boardX,1.28,boardZ,.10,2.55,.10,'#6b8279');
      p.box(boardX,1.86,boardZ,1.68,1.04,.13,'#658074');
      p.face(boardX,2.10,boardZ+.076,1.60,.48,printBoard({tag:name+'  ·  游戏线路',title:s.name,sub:destinations,color:'#416656'}),0,false,384);
      s.paint=p.face(boardX,1.62,boardZ+.078,1.58,.27,paint('进站中'),0,true,256);
      p.face(boardX,1.95,boardZ-.078,1.58,.63,printBoard({tag:name,title:s.name,sub:'先下后上',color:'#416656'}),Math.PI,false,256);
      if(!service){p.bench(2.12,-.14,1.69);return;}
      for(const x of [.92,3.83]){
        p.box(x,1.42,-.54,.10,2.70,.113,'#576b67');p.box(x,1.42,.66,.10,2.70,.113,'#657873');
        p.box(x,.105,-.54,.19,.20,.19,'#9da49b');
      }
      p.box(2.37,2.75,.08,3.38,.116,1.63,'#6f817e',0,-.062);
      p.box(2.37,2.572,.52,2.96,.09,.074,'#e2e6ca');
      p.box(2.39,.10,.07,3.62,.16,2.01,'#a9ab9f');p.bench(2.35,-.36,2.09);
      for(let i=0;i<13;i++)p.box(.84+i*.245,.194,1.00,.194,.018,.16,'#c8a658');
      p.box(4.14,.55,-.50,.40,.83,.43,'#627873');p.box(4.14,.98,-.50,.44,.09,.47,'#506764');
      if(campus){
        p.box(1.57,.072,.26,7.15,.091,2.48,'#b9b9a8');
        p.box(1.57,.104,1.47,7.15,.13,.135,'#9b9d92');
        for(let i=0;i<13;i++)p.box(-1.65+i*.55,.122,.91,.013,.006,1.12,'#939688');
        p.box(2.36,2.56,.894,3.29,.20,.080,'#3e6059');
        p.face(2.37,2.56,.94,2.69,.143,paint('校园巴士　磬苑环线'),0,false,256);
        p.planter(2.43,-1.27,3.32,.58,s.id);
      }
    });
    if(service){
      const pane=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:0x8cadab,transparent:true,opacity:.26,roughness:.24,depthWrite:false}));
      pane.position.set(2.38,1.48,-.54);pane.scale.set(2.80,1.97,.032);s.root.add(pane);
      service.solid?.(s.px-Math.sin(s.yaw)*2.35-Math.cos(s.yaw)*.36,s.pz-Math.cos(s.yaw)*2.35+Math.sin(s.yaw)*.36,1.05,.30,1.06,s.yaw+Math.PI/2);
      if(campus){
        service.solid?.(s.px-n*2.43-c*1.27,s.pz-c*2.43+n*1.27,1.66,.29,.65,s.yaw+Math.PI/2);
        service.solid?.(s.px-n*boardX+c*boardZ,s.pz-c*boardX-n*boardZ,.11,.11,2.56,s.yaw+Math.PI/2);
      }
    }
  }
  const passengers=[actor(ctx,scene,1),actor(ctx,scene,3)];
  for(const p of passengers)p.group.visible=false;
  const transfer=service?null:stops[4],travellers=transfer?[actor(ctx,scene,1),actor(ctx,scene,2)]:[];
  const bikes=transfer&&model(ctx,scene,'换乘单车停车区',p=>{
    for(const z of [-1.4,-.7,0,.7,1.4]){p.rod(0,.09,z,0,.65,z,.044,'#768e86');p.rod(0,.65,z,.65,.65,z,.042,'#768e86');}
    p.face(0,1.88,0,1.48,.41,printBoard({tag:'交通接驳',title:'共享单车',sub:'地铁 D1　向西',color:'#4f7868'}),0,false,256);});
  const bx=transfer&&transfer.px-4.5,bz=transfer&&transfer.pz-4;if(bikes)bikes.position.set(bx,ground(bx,bz),bz);
  const bike=transfer&&streetBike(ctx,scene,'换乘骑走的共享车',false,0xd7ab4c);
  const riders=service?stops.map((s,i)=>{const p=actor(ctx,scene,i%4);p.group.name=name+'乘客';p.group.visible=false;return p;}):null;
  let transferTime=-1e4,atTransfer=false;
  const timetable=new Map(),turn={};
  const signals=turnLamps(T,root,'bus'),brakes=[-.91,.91].map(x=>rearBrakeLamp(T,root,{x,y:1.04,z:-4.383,width:.142,height:.095}));
  let d=0,speed=0,held=0,stop=0,next=1,aboard=false,requested=null,manual=null,terminus=0;
  const bus={x:stops[0].x,z:stops[0].z,heading:stops[0].yaw,halfLength,halfWidth,speed:0};
  bus.y=height(bus.x,bus.z,false);
  let boarding=transitStop(1,0);
  const rideTime=(s)=>Math.ceil(((s.d-d+length)%length)/(maxSpeed-.9)+(stop>=0?Math.max(0,boarding.dwell-held):0));
  function simulate(dt,t,waiting=false){
    if(manual)return;
    if(terminus>0){terminus=Math.max(0,terminus-dt);bus.braking=true;return;}
    if(stop>=0){
      if(!held)boarding=transitStop(signal.demand?.(bus.x,bus.z)??1,stop);
      held+=dt;bus.braking=held<1.3;
      if(held<boarding.dwell)return;
      stop=-1;held=0;
    }
    const target=stops[next],left=(target.d-d+length)%length,wet=signal.wet?.()??0,previous=speed;
    const cap=location(d+Math.max(4,speed*.72)).turn>.6?Math.min(maxSpeed,6.1):maxSpeed;
    const ahead=poseAt(d+Math.min(left,Math.max(1.15,speed*.41)));
    const room=waiting||!obstructed?.(ahead,bus);
    bus.exitAt=distance=>location(d+distance);
    const light=signal.speedLimit?.(t,bus,wet)??Infinity;
    const goal=room&&!signal(t,ahead,bus)?Math.min(cap*(1-.09*wet),Math.max(.64,Math.sqrt(4.38*left)),light):0;
    speed=easeSpeed(speed,goal,dt,1.95,3.95);
    const advance=Math.min(left,speed*dt),trial=poseAt(d+advance);
    if(signal(t,trial,bus)||(!waiting&&obstructed?.(trial,bus))){
      speed=bus.speed=0;bus.braking=true;return;
    }
    d=(d+advance)%length;Object.assign(bus,trial);bus.speed=speed;
    bus.braking=previous-speed>dt*.66||speed<.45&&goal<.42;
    if(left<=advance+.001){stop=next;next=(next+1)%stops.length;speed=bus.speed=0;held=0;bus.braking=true;}
  }
  function poseAt(distance){
    const p=location(distance);
    p.halfLength=halfLength;p.halfWidth=halfWidth;p.y=height(p.x,p.z,p.bridge);
    return p;
  }
  function closeStop(x,z){return stops.find(s=>Math.hypot(x-s.px,z-s.pz)<5.1);}
  function servicePassengers(time,x,z,overview){
    const c=Math.cos(bus.heading),s=Math.sin(bus.heading);
    const busPoint=(u,v)=>[bus.x+(c*u+s*v)*scale,bus.z+(-s*u+c*v)*scale];
    const fade=(a,b,f)=>a+(b-a)*f;
    function locate(rider,from,to,f,walkSpeed){
      const [X,Y,Z]=from,[A,B,C]=to;
      walk(rider,time,fade(X,A,f),fade(Y,B,f),fade(Z,C,f),Math.atan2(A-X,C-Z),walkSpeed);
    }
    for(const [i,rider] of riders.entries()){
      const source=stops[i],after=(i+1)%stops.length;
      const waiting=[source.px,ground(source.px,source.pz)+.14,source.pz];
      const [a,b]=busPoint(.72,-1.08),seat=[a,bus.y+.405*scale,b],front=busPoint(-1.26,2.63),rear=busPoint(-1.26,-3.06);
      const stopNear=Math.hypot(x-source.px,z-source.pz)<95;
      const leavingTime=campus?8:5;
      const boarding=stop===i&&held>=3,leaving=stop===after&&held<leavingTime,inBus=stop<0&&next===after;
      rider.group.visible=!overview&&((boarding||leaving||inBus)?root.visible:stopNear);
      if(!rider.group.visible)continue;
      const sit=()=>{
        walk(rider,time,...seat,bus.heading,0);
        for(const side of ['L','R']){rider.rig['thigh'+side].rotation.x=-1.42;rider.rig['shin'+side].rotation.x=1.39;}
      };
      if(inBus||boarding&&held>=9){sit();continue;}
      if(boarding){
        const step=[front[0],bus.y+.71*scale,front[1]],age=held-3;
        locate(rider,age<3.8?waiting:step,age<3.8?step:seat,age<3.8?age/3.8:(age-3.8)/2.2,.67);
      }else if(leaving){
        const door=[rear[0],bus.y+.71*scale,rear[1]],at=stops[after];
        const behind=campus?6.1:3.2,away=campus?.88:0;
        const X=at.px-Math.sin(at.yaw)*behind-Math.cos(at.yaw)*away,Z=at.pz-Math.cos(at.yaw)*behind+Math.sin(at.yaw)*away;
        const clear=[X,ground(X,Z)+.13,Z];
        locate(rider,held<1.6?seat:door,held<1.6?door:clear,held<1.6?held/1.6:(held-1.6)/(leavingTime-1.6),.68);
      }else{
        walk(rider,time,...waiting,source.yaw+Math.PI/2,0);
      }
    }
  }
  function step(dt,t,x,z,overview){
    if(manual)return;
    const X=bus.x,Z=bus.z,heading=bus.heading;
    simulate(dt,t);
    rollWheels(Math.hypot(bus.x-X,bus.z-Z),routeTurn(heading,bus.heading)*.19);
    root.visible=!overview&&(aboard||Math.hypot(x-bus.x,z-bus.z)<210);
    root.position.set(bus.x,bus.y+.09,bus.z);root.rotation.y=bus.heading;
    const toStop=(stops[next].d-d+length)%length;
    const fromStop=(d-stops[(next+stops.length-1)%stops.length].d+length)%length;
    const side=stop>=0?(held<2?-1:held>boarding.dwell-2.2?1:0):toStop<16?-1:fromStop<5?1:
      routeTurn(bus.heading,location(d+Math.max(5,bus.speed*1.32)).heading);
    signals.show(indicator(turn,t,side));
    for(const lamp of brakes)lamp.visible=!!bus.braking;
    if(root.visible&&service?.returnDisplay){
      const station=stop>=0?stop:next,front=station>=service.returnDisplay.from||stop<0&&next===0
        ?service.returnDisplay.text:service.front;
      if(front!==lastFront){frontDisplay(paint(front));lastFront=front;}
    }
    const activity=boardingAt(held,boarding.dwell),open=stop<0?0:activity.doors;
    for(const {part,z,side} of doors){part.position.set(-1.19,1.64,z+side*(.026+open*.50));}
    if(coachDashboard&&root.visible)coachDriver(t,routeTurn(heading,bus.heading)*3.8,open);
    for(const s of stops){s.root.visible=!overview&&Math.hypot(x-s.px,z-s.pz)<110;if(!s.root.visible)continue;
      const sign=stop===s.id?(held<3?'到站 · 先下后上':'到站 · '+activity.phase+(activity.phase==='上车'?' '+boarding.board+'人':'')+' '+Math.ceil(boarding.dwell-held)+'秒'):'约 '+rideTime(s)+' 秒到站';
      if(timetable.get(s.id)!==sign){s.paint(paint(sign));timetable.set(s.id,sign);}}
    cabin.update(t,stops,stop,next);
    if(service){
      servicePassengers(t,x,z,overview);
      // These two characters already belong to the service line; show
      // additional people from the demand tally at the boarding door.
      for(const [i,person] of passengers.entries()){
        const stopAt=stops[stop],age=held-(4.2+i*1.8);
        person.group.visible=!!stopAt&&root.visible&&boarding.board>=2+i*2&&age<4.4;
        if(!person.group.visible)continue;
        const c=Math.cos(bus.heading),s=Math.sin(bus.heading),offset=.85*(i+1);
        const X=stopAt.px-offset*s,Z=stopAt.pz-offset*c;
        const phase=Math.min(1,Math.max(0,age/3.25)),inside=Math.max(0,(age-3.25)/1.15);
        const dx=bus.x+(-1.31*c+2.63*s)*scale,dz=bus.z+(1.31*s+2.63*c)*scale;
        walk(person,t+i,X+(dx-X)*phase+c*inside*.91,ground(X,Z)+.14+phase*.46*scale,
          Z+(dz-Z)*phase-s*inside*.91,bus.heading+Math.PI*.5,age<0?0:.72);
      }
      return;
    }
    if(stop===4&&!atTransfer){transferTime=t;atTransfer=true;}if(stop!==4)atTransfer=false;
    const a=t-transferTime,nearTransfer=!overview&&Math.hypot(x-transfer.px,z-transfer.pz)<132;
    bikes.visible=bike.visible=nearTransfer;
    const [p0,z0]=[transfer.x-Math.cos(transfer.yaw)*1.22-Math.sin(transfer.yaw)*3,transfer.z+Math.sin(transfer.yaw)*1.22-Math.cos(transfer.yaw)*3];
    travellers.forEach((p,i)=>{const age=a-i*.83,walking=age>=0&&age<(i?20:50);
      p.group.visible=nearTransfer&&walking;
      const path=i?[[p0,z0],[transfer.px,transfer.pz-2],[bx,bz],[bx-12,bz-4]]:[[p0,z0],[transfer.px,transfer.pz-2],[353,244.7],[330,246],[316,249],[310.32,251.92]];
      let left=Math.max(0,age)*1.39,px=p0,pz=z0,yaw=0,segment=0;
      for(let j=1;j<path.length;j++){const [X,Z]=path[j],dx=X-px,dz=Z-pz,len=Math.hypot(dx,dz);
       segment=j;yaw=Math.atan2(dx,dz);const q=Math.min(1,left/len);px+=dx*q;pz+=dz*q;left-=len;if(q<1)break;}
      const riding=i&&segment===3;
      if(i){bike.position.set(riding&&walking?px:bx,ground(riding&&walking?px:bx,riding&&walking?pz:bz),riding&&walking?pz:bz);bike.rotation.y=riding?yaw:-1.4;}
      if(!walking)return;walk(p,t,px,ground(px,pz)+(riding?.8-p.rig.thighL.position.y:0),pz,yaw,riding?0:.77);
      if(riding)for(const s of ['L','R']){p.rig['thigh'+s].rotation.x=-1.2;p.rig['shin'+s].rotation.x=1.18;}
    });
    passengers.forEach((p,i)=>{p.group.visible=root.visible&&stop>=0&&(stop!==4||i!==0);if(!p.group.visible)return;
      const off=i===0?Math.min(1,held/3):1-Math.min(1,Math.max(0,held-3)/4);
      p.group.visible=i===0?held<7:held<7.2;const door=i===0?-3.02:2.63;
      const lx=-(.68+3.30*off),lz=door+(i===0?-1:1)*off*.77,c=Math.cos(bus.heading),n=Math.sin(bus.heading);
      const px=bus.x+c*lx+n*lz,pz=bus.z-n*lx+c*lz;
      walk(p,t+i,px,ground(px,pz)+.75*(1-off),pz,bus.heading+(i===0?-1:1)*Math.PI/2,.66);});
  }
  function rollWheels(distance,steer){
    wheels[1].rotation.order='YXZ';
    wheels[1].rotation.y=steer;
    shell.userData.roll(distance);
  }
  function takeDriver(id,clear){
    if(manual||aboard||service||!stops[id])return false;
    const p=poseAt(stops[id].d);
    if(!clear(p))return false;
    manual={...bus};
    Object.assign(bus,p,{speed:0,braking:true});
    for(const person of passengers.concat(travellers))person.group.visible=false;
    driverConsole();
    return true;
  }
  function moveDriver(p,t,open,arrived,target,firstPerson){
    const run=Math.hypot(p.x-bus.x,p.z-bus.z)*Math.sign(p.speed);
    Object.assign(bus,p);
    root.visible=true;root.position.set(bus.x,bus.y+.09,bus.z);root.rotation.y=bus.heading;
    driver.group.visible=!firstPerson;
    rollWheels(run,p.steer*.47);
    driverConsole().update(p.speed,p.steer,open);
    signals.show(indicator(turn,t,open>.05?-1:Math.abs(p.steer)>.3?Math.sign(p.steer):0));
    for(const lamp of brakes)lamp.visible=bus.braking;
    for(const {part,z,side} of doors)part.position.set(-1.19,1.64,z+side*(.026+open*.50));
    for(const s of stops){
      s.root.visible=Math.hypot(bus.x-s.px,bus.z-s.pz)<110;
      const sign=arrived===s.id?'到站 · 先下后上':target===s.id?'本班即将到站':'社区接驳';
      if(s.root.visible&&timetable.get(s.id)!==sign){s.paint(paint(sign));timetable.set(s.id,sign);}
    }
    cabin.update(t,stops,arrived,target,false);
  }
  function releaseDriver(atStop){
    if(!manual)return;
    if(atStop===null||atStop===undefined)Object.assign(bus,manual);
    else{
      d=stops[atStop].d;stop=atStop;next=(stop+1)%stops.length;
      held=12;terminus=2.6;speed=bus.speed=0;
    }
    manual=null;driver.group.visible=true;
    dashboard?.update(0,0,0);
    timetable.clear();
  }
  function driverRoute(from,to,spacing=9){
    const start=stops[from].d,end=stops[to].d,points=[];
    for(let run=start;run<end;run+=spacing)points.push({...location(run),d:run});
    points.push({...location(end),d:end});
    return points;
  }
  function reserve(target){
    if(!aboard||!stops.some(s=>s.id===target))return false;
    requested=target;
    return true;
  }
  function leave(s,exit){
    aboard=false;requested=null;
    exit(...s.alight);
  }
  return {name,stops,bus,course:service?.course??{points:path},step,simulate,reserve,takeDriver,moveDriver,releaseDriver,driverRoute,get manual(){return !!manual;},
    blocks(x,z,radius,y){if(y!==undefined&&Math.abs(bus.y-y)>1.8)return false;
      const dx=x-bus.x,dz=z-bus.z,c=Math.cos(bus.heading),n=Math.sin(bus.heading);
      return Math.abs(dx*c-dz*n)<halfWidth+radius&&Math.abs(dx*n+dz*c)<halfLength+radius;},get aboard(){return aboard;},
    get status(){return {stop,next,held,boarding,requested:requested!==null,requestedStop:requested,d,speed};},
    tour:stops.map(s=>({key:prefix+s.id,name:name+' · '+totalStops[s.id]+(prefix==='swanBus'&&s.id===0?'（图书馆站）':prefix==='swanBus'&&s.id===2?'（翡翠路）':''),
      spawn:service?[s.px+Math.sin(s.yaw)*2.35,s.pz+Math.cos(s.yaw)*2.35,s.yaw+Math.PI/2+.33]:[s.px,s.pz,s.yaw+Math.PI/2]})),
    prompt(x,z){if(manual)return '';if(aboard)return stop>=0?'下车 · '+totalStops[stop]:requested!==null?'已预约下车 · '+totalStops[requested]:'下一站下车';
      const s=closeStop(x,z);if(!s)return '';return stop===s.id&&!terminus?(held<3?'等待乘客下车':'乘坐'+name):'候车 · 等到下一班';},
    use(x,z,t,toast,exit){
      if(manual)return false;
      if(aboard){if(stop<0){reserve(next);toast('已按下车铃','下一站 '+totalStops[next]);}
        else{leave(stops[stop],exit);toast('已下车',totalStops[stop]);}return true;}
      const s=closeStop(x,z);if(!s)return false;
      if(stop!==s.id||terminus){
        if(terminus&&stop===s.id){toast('本班已到终点','请等下一班接驳车。');return true;}
        let wait=0;while(wait<1250&&stop!==s.id){simulate(.1,t+wait,true);wait+=.1;}
        service?.passTime?.(wait,bus);
        if(stop===s.id)toast('接驳车进站','请从前门上车，后门乘客先下。');
        else toast('接驳车尚未到站','可在站牌处继续候车。');
        return true;}
      if(held<3){toast('请稍候','后门乘客正在下车');return true;}
      cabin.reset();aboard=true;requested=null;toast('已上车','点击上方站点菜单，选择在哪一站下车。');return true;
    },
    alightIfRequested(exit,toast){
      if(!aboard||requested===null||stop!==requested||held<.9)return;
      const s=stops[stop];leave(s,exit);toast?.('已到站',s.name);
    },
    reset(){requested=null;aboard=false;},
    cabin,movePassenger:cabin.walkCabin,sitPassenger:cabin.sit,
    view(camera,offset,pitch){cabin.view(camera,offset,pitch,bus);},
  };
}
