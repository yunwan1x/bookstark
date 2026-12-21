import {landmarkKit} from '../landmark-kit.js';
import {clamp01} from '../venues/venue-walk.js';
import {hubFinish} from '../hub-kit.js';
import {noses} from '../../world/transport-profiles.js';
import {streamline,vestibule,coachMark} from '../../vehicles/vehicle-shell.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {pathLine} from '../parks/feicui-lake.js';

const cycle=108;
const square=n=>n*n;
const smooth=n=>{n=clamp01(n);return n*n*(3-2*n);};
export function railShift(now){
  const t=(now%cycle+cycle)%cycle,trip=Math.floor(now/cycle);
  return {t,trip,visible:t<76,door:smooth((t-26)/1.4)*(1-smooth((t-47)/1.4)),
    offset:t<23?-488*square(1-t/23):t<51?0:528*square((t-51)/25),
    phase:t<23?'列车进站':t<27?'列车停稳':t<48?'正在检票':t<51?'即将发车':t<76?'列车驶离':'等待进站',
    next:t<51?51-t:cycle+51-t};
}

export const coachSpacing=23.5,coachDoor=-16.85,coachFloor=1.50;
export const southRideCoaches=6,southBoardingCars=2;

export function southTrack(map,railHeight){
  const west=map.rail['295054400:0'];
  const east=['395100152:0','395100150:0','395100149:0'];
  // The centre tracks have no room for a platform. The adjacent arrival
  // line joins the east lead at two shared survey nodes.
  const berth=map.rail['666132433:0'],join=map.rail['666132432:0'];
  const node=berth?.at(-1),junction=node&&join?.findIndex(([x,z])=>Math.hypot(x-node[0],z-node[1])<.2);
  const main=junction>=0?[...berth,...join.slice(junction+1)]:[...(west?.slice().reverse()??[]),...map.stationTrack];
  const course=pathLine([...main,...east.flatMap(id=>map.rail[id]??[])]);
  const start=course.locate(5974,junction>=0?-2234.7:-2213,42)??course.length*.42;
  function at(run){
    const d=Math.max(0,Math.min(course.length,start+run));
    const [x,z]=course.at(d),[a,b]=course.at(d-8),[c,f]=course.at(d+8);
    return {x,z,y:railHeight(x,z)+.18,yaw:Math.atan2(c-a,f-b)};
  }
  return {course,start,at,limit:Math.max(0,course.length-start-32)};
}

export function railRidePhase(time,limit){
  if(time<51){
    const door=smooth((time-26)/1.4)*(1-smooth((time-47)/1.4));
    return {run:0,speed:0,door,arrived:false,phase:time<47?'站台登车':'即将发车'};
  }
  if(time<82){
    const f=(time-51)/31;
    return {run:limit*smooth(f),speed:limit*6*f*(1-f)/31,door:0,arrived:false,phase:'驶向站场东侧'};
  }
  if(time<86)return {run:limit,speed:0,door:0,arrived:false,phase:'折返准备'};
  if(time<117){
    const f=(time-86)/31;
    return {run:limit*(1-smooth(f)),speed:limit*6*f*(1-f)/31,door:0,arrived:false,phase:'返回合肥南站'};
  }
  return {run:0,speed:0,door:smooth((time-117)/1.4),arrived:true,phase:'已返回合肥南站'};
}


const dispatchDoorTime=1.4;
const simDrive={max:26,drive:1.34,brake:2.12,drag:.08};
const up=1,down=-1;

// Game-only controls for the one rideable 12A consist. No outgoing dispatch or
// route selection: the original automatic service remains the sole clock
// before take-over and after an exact, stationary hand-back.
export function southCabDrive(limit,automatic=t=>railRidePhase(t,limit)){
  let hand=null,owner=0,used=false,brakeToStop=false,blocked=false;
  const held=new Map();
  const endpoint=(ride)=>ride.speed!==0?0:ride.run===0?up:ride.run===limit?down:0;
  const settled=ride=>ride.door===0||ride.door===1;
  const exact=()=>endpoint(hand);
  const canAct=(cab,ride)=>Number.isFinite(limit)&&limit>0&&cab===endpoint(ride)&&settled(ride);
  const setDoor=progress=>Math.max(0,Math.min(dispatchDoorTime,progress));
  const controls=()=>[...held.values()];
  function pause(){
    held.clear();
    if(hand?.speed>0)brakeToStop=true;
  }
  function take(cab,ride,matchTime){
    if(owner||!canAct(cab,ride))return false;
    if(!hand){
      hand={...ride,doorTime:ride.door*dispatchDoorTime,wantDoor:ride.door===1,
        elapsed:0,startedAt:matchTime,departed:false,
        arrivalAge:ride.arrived?Math.max(dispatchDoorTime,matchTime-117):null};
    }
    held.clear();owner=cab;used=true;brakeToStop=blocked=false;
    return true;
  }
  function stand(){
    if(!owner||!exact()||!settled(hand))return false;
    pause();owner=0;return true;
  }
  function stationDoor(){
    if(!owner||blocked||exact()!==up||!settled(hand))return false;
    hand.wantDoor=hand.door===0;
    return true;
  }
  function input(token,kind){
    if(!kind){held.delete(token);return;}
    if(owner&&!blocked&&(kind==='power'||kind==='brake'))held.set(token,kind);
  }
  function releaseTime(){
    if(!hand||!exact()||!settled(hand))return null;
    const resume=exact()===down?82:
      hand.arrived?hand.door===0?117:117+Math.max(dispatchDoorTime+1e-6,hand.arrivalAge??0):
      hand.door===1?Math.max(27.5,Math.min(hand.startedAt,46.25)):49;
    const a=automatic(resume);
    return a.run===hand.run&&a.speed===hand.speed&&a.door===hand.door&&a.arrived===hand.arrived?resume:null;
  }
  function release(){
    const resume=releaseTime();
    if(resume===null)return null;
    pause();owner=0;hand=null;blocked=brakeToStop=false;
    return resume;
  }
  function step(dt,allowInput=true){
    if(!hand)return;
    if(owner&&!allowInput)pause();
    blocked=!allowInput;
    const buttons=controls(),brake=brakeToStop||buttons.includes('brake');
    const requested=owner&&allowInput&&!brake&&buttons.includes('power');
    // Keep movement and door animation on the existing game clock, including
    // its bounded raf dt. Substep so the same braking envelope is used at a
    // slow browser frame rate; no teleport or reversal inside the route.
    let left=Math.max(0,Math.min(.1,dt));
    hand.elapsed+=left;
    while(left>1e-9){
      const h=Math.min(left,1/120),berth=exact(),power=requested&&(!berth||berth===owner);
      left-=h;
      const opening=berth===up&&hand.wantDoor&&!power;
      if(power&&berth===up)hand.wantDoor=false;
      const doorBefore=hand.doorTime;
      hand.doorTime=setDoor(doorBefore+(opening?h:-h));
      hand.door=smooth(hand.doorTime/dispatchDoorTime);
      if(hand.arrived)hand.arrivalAge+=h;
      if(!owner||doorBefore>0||hand.doorTime>0)continue;
      const end=owner===up?limit:0,distance=(end-hand.run)*owner,v=hand.speed,b=simDrive.brake;
      if(distance<=0)continue;
      // A legal next velocity leaves room for this frame's travel AND a full
      // subsequent brake. Automatically guard the physical end, even if
      // traction is still held. Service brake always wins over traction.
      const half=b*h*.5,cap=Math.max(0,Math.sqrt(Math.max(0,half*half+b*(2*distance-h*v)))-half);
      const vNext=Math.max(0,Math.min(simDrive.max,cap,v+h*(brake?-b:power?simDrive.drive:-simDrive.drag)));
      const move=(v+vNext)*h*.5;
      // Only the final sub-centimetre of an already almost stationary stop
      // can be snapped to its own end marker for exact door alignment.
      const park=distance-move<.0015&&vNext<.15;
      hand.run=park?end:hand.run+owner*Math.min(move,distance);
      hand.speed=park?0:vNext;
      if(move>0&&hand.run>0){
        hand.departed=true;hand.arrived=false;hand.arrivalAge=null;
      }
      if(park&&owner===down&&hand.departed){
        hand.arrived=true;hand.arrivalAge=0;hand.wantDoor=true;
      }
    }
    // An interrupted powered move comes to a stop without silently reapplying
    // keys that were held at interruption. New presses are accepted at rest.
    if(brakeToStop&&hand.speed===0){brakeToStop=false;held.clear();}
  }
  return {take,canAct,stand,stationDoor,release,step,input,pause,
    get owner(){return owner;},get used(){return used;},get active(){return !!hand;},
    get canRelease(){return releaseTime()!==null;},get canUseDoor(){return !!owner&&!blocked&&exact()===up&&settled(hand);},
    get station(){return hand?exact():0;},
    get flowTime(){return hand?hand.startedAt+hand.elapsed:0;},
    get leaveTime(){return 117+(hand?.arrivalAge??0);},
    get ride(){
      if(!hand)return null;
      const {run,speed,door,arrived,wantDoor}=hand,berth=exact();
      const phase=berth===up?(door<1&&wantDoor?'12A · 正在开门':door>0&&!wantDoor?'12A · 正在关门':
        arrived?'已返回合肥南站':'12A · 模拟驾驶待发'):
        berth===down?'东端停稳 · 换端折返':brakeToStop?'牵引中断 · 安全制动':
        owner===up?'手动驶向站场东侧':'手动返回合肥南站';
      return {run,speed,door,arrived,phase};
    },
    get status(){
      if(!hand)return null;
      const berth=exact(),direction=owner||berth;
      return {station:berth,owner,direction,elapsed:hand.elapsed,waiting:!owner,interrupted:brakeToStop,
        remaining:Math.max(0,direction===up?limit-hand.run:hand.run),ending:direction===up?'站场东端':'12A 站台'};
    },
  };
}

// Only the boardable 12A service uses the reduced set of passenger doors.
// Yard and regional trains keep the rolling stock's default behaviour.
export function southPassengerTrain(T,materials,parent){
  const train=southTrain(T,materials,parent,southRideCoaches,1,noses[0],southBoardingCars);
  train.door(0);
  return train;
}

export function southTrain(T,materials,parent,cars=4,scale=1,nose=noses[0],boardable=cars){
  const root=new T.Group();root.name='合肥南站 · 高速列车';root.scale.setScalar(scale);parent.add(root);
  root.userData.variant=nose.name;
  const lamp=interiorLight(T);
  const paint=interiorFinish(T,'rollingEnamel'),glass=hubFinish(T,'window');
  const enamel=interiorFinish(T,'enamel'),metal=interiorFinish(T,'steel'),ribs=interiorFinish(T,'ribbedMetal');
  const doors=[];
  const color={body:nose.skin,roof:'#c2ccd0',window:'#162834',blue:nose.ink,wheel:'#444a4f',join:'#525c65'};
  for(let i=0;i<cars;i++){
    const car=new T.Group();car.name='第 '+(i+1)+' 节车厢';car.position.z=-i*coachSpacing;root.add(car);
    const k=landmarkKit(T,materials,car,()=>0);
    k.finishBox(paint,0,1.10,-8.12,3.34,.80,19.64,color.body);
    k.finishBox(paint,0,3.87,-8.12,3.31,.55,19.64,color.body);
    k.finishBox(paint,0,3.355,-7.19,3.31,.51,17.77,color.body);
    k.finishBox(paint,0,1.673,-7.19,3.33,.354,17.77,color.body);
    coachMark(T,k,materials,i);vestibule(k,coachDoor,1.664,coachFloor,paint,metal,lamp);
    k.finishBox(metal,0,4.14,-8.12,2.64,.21,19.56,color.roof);
    k.box(0,2.46,-7.15,2.64,2.35,17.7,'#c5cbbe');
    k.finishBox(ribs,0,4.301,-7.32,1.98,.205,4.2,'#bec9cc');
    if(i===1||i===cars-2){
      k.box(0,4.34,-11.96,1.69,.185,1.84,color.wheel);
      for(const a of [-1,1]){
        k.rod(a*.41,4.39,-11.43,a*.41,5.12,-13.43,.064,color.wheel);
        k.rod(a*.41,5.12,-13.43,a*.41,5.87,-11.41,.052,color.wheel);
      }
      k.box(0,5.88,-11.41,2.1,.074,.19,color.wheel);
    }
    k.box(0,1.02,-8.12,2.74,.33,18.25,color.wheel);
    for(const z of [-14.6,-1.9]){
      k.box(0,.64,z,2.5,.59,2.6,color.wheel);
      for(const d of [-.79,.79])k.cyl(0,.45,z+d,.92,2.43,.92,color.wheel,Math.PI/2,Math.PI/2);
    }
    for(const side of [-1,1]){
      for(let j=0;j<11;j++){
        const z=-.85-1.40*j;
        k.box(side*1.663,2.50,z,.074,1.12,1.409,color.window);
        k.box(side*1.71,2.55,z,.048,.87,1.08,'#0a1720');
        k.finishBox(glass,side*1.735,2.57,z,.017,.735,.965,j%4===0?'#788e96':'#4d6b7c');
      }
      k.box(side*1.713,1.867,-7.20,.035,.134,17.69,color.blue);
      k.box(side*1.671,3.21,-7.19,.061,.317,17.72,color.body);
      k.box(side*1.675,1.03,-8.12,.04,.49,19.48,'#757f88');
      for(let j=0;j<8;j++)k.box(side*1.696,1.12,-16+j*2.26,.02,.69,.016,color.join);
      k.box(side*1.664,2.535,1.02,.071,1.08,1.42,color.window);
      k.box(side*1.664,2.535,-15.40,.071,1.08,1.35,color.window);
      for(const sign of [-1,1]){
        const leaf=new T.Group();car.add(leaf);
        const part=landmarkKit(T,materials,leaf,()=>0);
        part.finishBox(enamel,side*1.775,2.544,0,.075,2.044,.657,'#e4e9e8');
        part.box(side*1.817,2.50,0,.031,1.116,.657,color.window);
        part.finishBox(glass,side*1.837,2.64,0,.026,.707,.378,'#5e7e8e');
        part.box(side*1.817,1.867,0,.031,.134,.657,color.blue);
        part.box(side*1.824,2.55,-sign*.318,.028,2.057,.021,color.join);
        part.box(side*1.845,2.11,sign*.164,.024,.065,.106,color.blue);
        part.finish();doors.push({leaf,sign,opens:side<0&&i<boardable});
      }
      k.box(side*1.68,2.57,-17.784,.06,2.17,.461,color.body);
      k.box(side*1.68,2.53,-15.86,.06,2.05,.606,color.body);
    }
    k.box(0,2.35,-18.0,3.22,3.24,.19,color.body);
    k.box(0,2.40,1.72,3.26,3.29,.22,color.body);
    if(i>0)k.finishBox(ribs,0,2.46,3.72,2.29,2.65,4.1,color.join);
    if(i===0||i===cars-1){
      const front=i===0,cab=new T.Group();cab.position.z=front?1.78:-17.91;cab.rotation.y=front?0:Math.PI;car.add(cab);
      streamline(T,cab,nose,front);
    }
    k.finish();
  }
  let last=-1;
  return {root,door(value){
    if(Math.abs(last-value)<.002)return;
    last=value;for(const {leaf,sign,opens} of doors)leaf.position.z=coachDoor+sign*(.329+(opens?.67*value:0));
  },dispose(){}};
}
