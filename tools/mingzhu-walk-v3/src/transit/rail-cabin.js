import {vehicleCamera} from './ride-window.js';
import {actor,seatActor,walk} from '../gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {coachDoor,coachSpacing,railRidePhase} from '../landmarks/south/south-rail.js';
import {clamp01,inRect,venueContactShadow,venueMap,venueScene,venueWalker} from '../landmarks/venues/venue-walk.js';

const half=Math.PI/2,first=-14.30,pitch=1.42,rows=10;
const seats=[[-1.32,'A'],[-.925,'B'],[-.53,'C'],[.61,'D'],[1.20,'F']];
export const railCoaches=2;
const carriage=i=>-i*coachSpacing;
const number=n=>String(n+1).padStart(2,'0');
const seatName=s=>number(s.car)+' 车 '+number(s.row)+s.letter;
const upholsteryGeometry=new WeakMap();

function paddedSeat(T){
  if(upholsteryGeometry.has(T))return upholsteryGeometry.get(T);
  const geometry=new T.BoxGeometry(1,1,1,6,6,6),{position,normal}=geometry.attributes;
  const corner=new T.Vector3(),inner=new T.Vector3(),out=new T.Vector3(),core=.29;
  for(let i=0;i<position.count;i++){
    corner.fromBufferAttribute(position,i);
    inner.copy(corner).clampScalar(-core,core);
    out.subVectors(corner,inner).normalize();
    normal.setXYZ(i,out.x,out.y,out.z);
    inner.addScaledVector(out,.5-core);
    position.setXYZ(i,inner.x,inner.y,inner.z);
  }
  upholsteryGeometry.set(T,geometry);
  return geometry;
}

function cabinArt(g,w,h,left,right,color='#304b57'){
  g.fillStyle=color;g.fillRect(0,0,w,h);
  g.fillStyle='#d9e9e0';g.textBaseline='middle';g.font='bold '+Math.floor(h*.53)+'px sans-serif';
  g.fillText(left,w*.046,h*.50,w*.59);
  g.textAlign='right';g.fillStyle='#eac57e';g.fillText(right,w*.948,h*.50,w*.29);g.textAlign='left';
}

function coachFitout(v,index,materials){
  const {T}=v,k=v.kit(),Z=carriage(index);
  const {steel,rubber,acoustic,cloth,carpet,enamel,rib,lamp,shadow}=materials;
  const box=(x,y,z,...args)=>k.box(x,y,Z+z,...args);
  const part=(mat,x,y,z,...args)=>k.finishBox(mat,x,y,Z+z,...args);
  const gray='#ebece4',frame='#a7b3b1';
  const cabinSeats=[],doors=[];
  part(rubber,0,-.068,-8.14,3.22,.136,19.80,'#9ea8a8');
  part(carpet,0,-.006,-7.11,3.20,.023,15.40,'#e3e6e9');
  for(const z of [-14.80,.59])part(steel,0,.006,z,2.99,.022,.031,'#b3bfbe');
  part(acoustic,0,2.40,-8.14,3.18,.16,19.80,'#e1e4dd');
  for(const side of [-1,1]){
    part(enamel,side*1.59,.43, -7.86,.10,.86,15.98,gray);
    part(enamel,side*1.56,2.114,-7.86,.16,.397,15.98,gray);
    part(steel,side*1.56,.858,-7.86,.14,.037,15.98,frame);
    for(const [x,z,w] of [[1.59,-17.73,.86],[1.59,-15.91,.78],[1.59,-.29,1.23],[1.59,1.01,1.42]]){
      part(enamel,side*x,1.15,z,.107,2.30,w,gray);
    }
    box(side*.397,.011,-7.86,.024,.012,15.8,'#a4a18b');
    for(let row=0;row<rows;row++){
      const z=first+row*pitch;
      box(side*1.60,1.377,z+pitch*.5,.104,.99,.17,'#c2ccc8');
      box(side*1.567,1.815,z,.145,.060,1.23,frame);
      box(side*1.558,.894,z,.167,.065,1.23,frame);
      const window=v.mesh(v.root,v.materials.panel,materials.glazing,'动车 · 夹胶车窗');
      window.position.set(side*1.630,1.355,Z+z);
      window.rotation.y=-side*half;window.scale.set(1.27,.89,1);
      part(steel,side*1.24,1.936,z,.61,.054,1.39,'#bcc7c2');
      box(side*.954,1.986,z,.049,.102,1.39,'#a2aeaa');
      part(lamp,side*.96,2.27,z,.104,.044,1.36,'#fff8ee');
      if(row%3===1){
        const color=['#5d6d76','#9d6154','#a2a69e'][(row+index+(side>0))%3];
        box(side*1.24,2.08,z-.14,.39,.21,.59,color,side*.055);
        box(side*.998,2.09,z-.14,.044,.037,.145,'#56646a');
      }
    }
    for(const move of [-1,1]){
      const leaf=new T.Group(),join=Z+coachDoor;v.root.add(leaf);
      leaf.name='动车 · 车门';leaf.position.z=join;
      const door=v.kit(leaf);
      door.finishBox(enamel,side*1.593,1.146,0,.105,2.26,.64,'#cbd5d0');
      door.box(side*1.533,1.49,0,.026,.58,.345,'#657f89');
      door.box(side*1.522,1.002,move*.142,.024,.062,.086,'#bba266');
      doors.push({leaf,move,join,opens:side<0});
    }
    part(rib,side*1.44,.018,coachDoor,.36,.044,1.35,'#a5adb0');
    box(side*1.552,2.215,coachDoor,.083,.095,1.38,'#657d82');
    for(const u of [-.68,.68])box(side*1.552,1.12,coachDoor+u,.084,2.24,.086,'#849c9c');
  }
  for(const z of [1.71,-17.99]){
    for(const side of [-1,1])part(enamel,side*.982,1.14,z,1.11,2.28,.126,'#d6dcd3');
    box(0,2.196,z,.84,.179,.173,'#9aacab');
  }
  const padding=paddedSeat(T);
  for(let row=0;row<rows;row++){
    const z=first+row*pitch,tint=row%3?'#e9ecec':'#ccdbe2';
    for(const [x,letter] of seats){
      k.part(padding,cloth,x,.493,Z+z,.381,.145,.485,tint);
      k.part(padding,cloth,x,.869,Z+z-.229,.383,.723,.183,tint,0,-.11);
      k.part(padding,enamel,x,1.150,Z+z-.213,.318,.156,.187,index?'#d0dadb':'#e2dfd0',0,-.11);
      part(enamel,x,.864,z-.336,.284,.243,.030,'#c3cecd',0,-.11);
      box(x,.987,z-.359,.061,.016,.031,'#7d898c');
      box(x,.679,z-.342,.266,.146,.038,'#597079',0,-.11);
      box(x+.018,.245,z-.10,.093,.324,.356,'#688086');
      box(x-.185,.63,z,.025,.034,.395,'#929b95');
      if(letter==='C'||letter==='D')box(x+Math.sign(-x)*.178,.646,z-.029,.032,.041,.39,'#9baaa7');
      cabinSeats.push({x,z:Z+z,letter,car:index,row});
    }
    k.plant(shadow, .92,.003,Z+z,1.16,.82,1,'#fff',0,-half);
    k.plant(shadow,-.98,.003,Z+z,1.30,.82,1,'#fff',0,-half);
    const x=.24;
    k.face(x,2.167,Z+z+.24,.39,.105,(g,w,h)=>cabinArt(g,w,h,number(row),'座','#617477'),Math.PI,true,128);
  }
  part(enamel,1.18,1.13,-17.49,.69,2.23,.14,'#b6c8c4');
  box(1.22,1.19,-17.397,.065,.043,.045,'#6c7f83');
  k.face(1.18,1.60,Z-17.396,.48,.161,(g,w,h)=>cabinArt(g,w,h,'洗手间','WC'),0,true,224);
  box(1.24,.71,-15.58,.56,1.39,.40,'#a6b3b3');
  box(1.24,.911,-15.364,.405,.283,.062,'#425960');
  k.face(1.24,1.278,Z-15.355,.44,.13,(g,w,h)=>cabinArt(g,w,h,'饮水',''),0,true,192);
  for(const side of [-1,1]){
    box(side*.58,1.49,coachDoor-.71,.09,.31,.079,'#b99c60');
    part(lamp,side*.83,2.27,coachDoor,.62,.055,.25,'#fff7df');
  }
  const paint=k.face(0,2.082,Z+1.59,.84,.21,(g,w,h)=>cabinArt(g,w,h,number(index)+' 车',v.platform??'12A'),Math.PI,true,384);
  return {doors,seats:cabinSeats,paint};
}

function gangway(v,rib,rubber){
  const k=v.kit(),centre=-19.89;
  k.finishBox(rubber,0,-.034,centre,1.21,.068,3.72,'#a1adad');
  k.box(0,2.25,centre,1.28,.22,3.72,'#758487');
  for(const side of [-1,1]){
    k.finishBox(rib,side*.669,1.09,centre,.135,2.18,3.74,'#9ba7a7');
    for(let z=-21.50;z<-18.25;z+=.20)k.box(side*.602,1.07,z,.039,2.15,.052,'#738185');
  }
  k.finishBox(interiorLight(v.T),0,2.135,centre,.29,.046,2.86,'#fff8e5');
}

export function railCabin(T,kit,entry,makePerson,audio,viewWindow){
  const v=venueScene(T,kit,entry,0xc4d3db);
  const platform=viewWindow.platform??'12A',label=viewWindow.label??'动车',origin=viewWindow.origin??'合肥南站';
  const phase=t=>viewWindow.phase?.(t)??railRidePhase(t,viewWindow.limit);
  v.scene.background=null;v.sky.intensity=1.62;v.key.intensity=1.42;
  const shade=venueContactShadow(v);
  const materials={
    steel:interiorFinish(T,'steel'),rubber:interiorFinish(T,'rubberDeck'),acoustic:interiorFinish(T,'acoustic'),
    cloth:interiorFinish(T,'coachMoquette'),carpet:interiorFinish(T,'coachCarpet'),
    enamel:interiorFinish(T,'powderCoat'),rib:interiorFinish(T,'ribbedMetal'),
    lamp:interiorLight(T),glazing:v.glass(0xb7c9cf),shadow:shade,
  };
  v.platform=platform;
  const coaches=Array.from({length:railCoaches},(_,i)=>coachFitout(v,i,materials));
  gangway(v,materials.rib,materials.rubber);
  const chairs=coaches.flatMap(c=>c.seats),ctx={T,materials:kit,seated:makePerson};
  const crowd=chairs.filter((s,i)=>i%9===4||i%13===7).map((seat,i)=>{
    const person=actor(ctx,v.root,i%4);
    person.group.name='动车 · '+seatName(seat)+' 旅客';
    seat.occupied=true;
    return {seat,person,slot:i};
  });
  const bounds=[-1.58,-41.51,1.58,1.80],doors=coaches.flatMap(c=>c.doors);
  const pCase=(x,z)=>coaches.some((_,i)=>inRect(x,z,[-1.34,carriage(i)-17.90,1.34,carriage(i)-15.20],.07));
  const walker=venueWalker(v,[-.9,coachDoor,half],(x,z)=>{
    return pCase(x,z)||inRect(x,z,bounds,.142)&&Math.abs(x)<=.408?0:null;
  }),p=walker.p;
  const zones=coaches.map((_,i)=>[-1.46,carriage(i)-17.98,1.46,carriage(i)+1.75,
    i%2?'#68818d':'#526d7d',number(i)+' 车']);
  let time=0,ride=phase(time),boardedAt=0,seat=null,screen='',prevDoor=0;
  const atDoor=()=>coaches.findIndex((_,i)=>p.x<-.49&&Math.abs(p.z-(carriage(i)+coachDoor))<.93);
  const currentCoach=()=>p.z< -19.85?1:0;
  function nearSeat(){
    const side=Math.sign(Math.sin(p.yaw)),chooseWindow=Math.abs(Math.sin(p.yaw))>.55;
    const available=chairs.filter(c=>!c.occupied&&Math.abs(p.z-c.z)<.70&&(!chooseWindow||Math.sign(c.x)===side));
    return available.sort((a,b)=>(Math.abs(a.z-p.z)-Math.abs(b.z-p.z))*3+
      (Math.abs(a.x-p.x)-Math.abs(b.x-p.x))*(chooseWindow?-1:1))[0];
  }
  function stand(){
    walker.place(0,p.z,p.yaw,p.pitch);seat=null;
  }
  function use(notify){
    if(seat){stand();return;}
    const car=atDoor();
    if(car>=0){
      if(ride.door>.84&&(ride.arrived||time<46.8))return car;
      notify('车门锁定',ride.arrived?'正在开门，请稍等。':'列车回到 '+platform+' 站台后开门。');
      return;
    }
    const free=nearSeat();
    if(free){
      seat=free;
      const side=Math.sign(free.x);
      walker.place(free.x-side*.20,free.z+.077,side*(half-.16),-.09,0,true);
    }
  }
  v.finish();
  const transportView=vehicleCamera(T,'列车',24,.88);
  return {use,transportView,orbit(...args){(transportView.external?transportView:walker).orbit(...args);},dispose:v.dispose,
    board(car,start){
      time=boardedAt=start;seat=null;transportView.external=false;transportView.forward=false;prevDoor=0;
      ride=phase(time);
      walker.place(-.558,carriage(car)+coachDoor,.18,-.11);
    },
    get position(){return walker.position;},
    get windowPose(){return viewWindow.pose(ride.run);},
    get compassYaw(){return p.yaw+this.windowPose.yaw;},
    get status(){return {time,seat:seat?seatName(seat):null,car:currentCoach(),...ride};},
    get prompt(){
      if(seat)return '起身';
      if(atDoor()>=0)return ride.door>.84&&(ride.arrived||time<46.8)?'下车到 '+platform+' 站台':'查看车门状态';
      const open=nearSeat();
      return open?'入座 '+seatName(open):'';
    },
    get mode(){return label+' · '+number(currentCoach())+' 车'+(ride.speed>1?' · '+Math.round(ride.speed*3.6)+' km/h':'');},
    get detail(){return ride.phase+(transportView.forward?' · 线路前视，拖动环顾':seat?' · '+seatName(seat):' · 可走动换座，V 切换车外和线路前视');},
    get sound(){return {kind:'rail',speed:ride.speed};},
    frame(renderer,aspect,keys,dt,t){
      time+=dt;ride=phase(time);
      if((prevDoor>.64&&ride.door<.64)||(prevDoor<.28&&ride.door>.28&&ride.arrived))audio.playDoorChime();
      prevDoor=ride.door;
      if(transportView.external)return transportView.render(viewWindow,renderer,aspect,ride.run,t,ride.door);
      if(seat&&(keys.has('KeyW')||keys.has('ArrowUp')))stand();
      walker.step(keys,dt);
      for(const door of doors)door.leaf.position.z=door.join+door.move*(.319+(door.opens?ride.door*.66:0));
      const text=ride.phase+'/'+Math.round(ride.speed*3.6);
      if(text!==screen){
        screen=text;
        coaches.forEach(({paint},i)=>paint((g,w,h)=>cabinArt(g,w,h,ride.phase,ride.speed>1?Math.round(ride.speed*3.6)+' km/h':number(i)+' 车')));
      }
      for(const {seat:spot,person,slot} of crowd){
        const start=carriage(spot.car)+coachDoor;
        const entry=slot%4===0&&boardedAt<42&&time<47;
        const leave=ride.arrived&&slot%4===0;
        if(entry||leave){
          const k=entry?clamp01((time-boardedAt-slot*.17)/4.9):1-clamp01((time-118-slot*.14)/5.6);
          const moving=k>0&&k<1;
          person.group.visible=leave?k>0:time>=boardedAt+slot*.17;
          if(!person.group.visible)continue;
          const x=k<.81?mixPath(-1.35,0,k/.22):mixPath(0,spot.x,(k-.81)/.19);
          const z=mixPath(start,spot.z,clamp01((k-.22)/.59));
          if(moving)walk(person,t,x,0,z,entry?0:Math.PI,.59);
          else if(k===1)seatActor(person,t,spot.x,spot.z,.01,.55-person.rig.thighL.position.y);
          else walk(person,t,x,0,z,half,0);
        }else {person.group.visible=true;seatActor(person,t,spot.x,spot.z,0,.55-person.rig.thighL.position.y);}
      }
      walker.look(renderer,aspect,dt,(gpu,camera)=>{
        camera.rotateZ(Math.sin(t*6.1)*.0022*clamp01(ride.speed/15));
        const auto=gpu.autoClear;
        try{
          gpu.autoClear=false;
          gpu.clear();
          viewWindow.render(gpu,camera,ride.run,t);
          gpu.clearDepth();
          gpu.render(v.scene,camera);
        }finally{gpu.autoClear=auto;}
      });
    },
    drawMap(g){venueMap(g,p,zones,bounds,label+' · '+origin+'往返',coaches.map((_,i)=>[-1.34,carriage(i)+coachDoor,'#e9bd74']));},
  };
}

const mixPath=(a,b,k)=>a+(b-a)*clamp01(k);
