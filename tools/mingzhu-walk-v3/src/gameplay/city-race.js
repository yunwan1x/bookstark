import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';

export const raceCourses=[
  {
    key:'streetRaceStart',name:'明珠全区计时赛',color:'#8bf2c6',
    start:{name:'山姆南广场起跑线',x:1202,z:263},
    checkpoints:[
      {name:'奥体东侧支路',x:448,z:-1961.2,width:4.5},
      {name:'欧风街 · 北海路',x:156.2,z:-38.2},
      {name:'山姆 · 繁华大道终点',x:1202,z:267.8},
    ],
  },
  {
    key:'streetRacePark',name:'明珠公园环线',color:'#ffd17d',
    start:{name:'华地润园南门起跑线',x:612,z:-26},
    checkpoints:[
      {name:'欧风街 · 北海路',x:156.2,z:-38.2},
      {name:'明珠广场 · 繁华大道',x:306,z:269.4},
      {name:'明珠公园 · 石门路',x:593.3,z:895.3},
      {name:'华地润园 · 北海路终点',x:612,z:-23.7},
    ],
  },
  {
    key:'streetRaceWest',name:'翠微街区环线',color:'#a5d7ff',
    start:{name:'翠微路东端起跑线',x:-1978,z:-674.8},
    checkpoints:[
      {name:'松林路',x:-2554.9,z:-470.8},
      {name:'西区 · 繁华大道',x:-2510,z:-379.7},
      {name:'翠微路东端终点',x:-1978,z:-671.6},
    ],
  },
];

const legacySaveKey='mingzhu.street-race.1';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const courseLength=points=>points.slice(1).reduce((total,p,i)=>total+distance(points[i],p),0);

export function raceTime(seconds){
  const tenths=Math.floor(seconds*10);
  return Math.floor(tenths/600)+':'+String(Math.floor(tenths/10)%60).padStart(2,'0')+'.'+tenths%10;
}

export function grade(seconds,courseMeters=7600){
  const goal=Math.round(courseMeters/21/5)*5;
  if(seconds<=goal)return 'S';
  if(seconds<=goal*4/3)return 'A';
  return seconds<=goal*11/6?'B':'C';
}

function readRecord(course){
  try{
    const saved=JSON.parse(localStorage.getItem(course.saveKey));
    if(saved?.seconds>0&&Number.isFinite(saved.seconds)&&Array.isArray(saved.splits)&&
      saved.splits.length===course.gates.length&&saved.splits.every((time,i)=>Number.isFinite(time)&&time>(saved.splits[i-1]??0))&&
      saved.splits.at(-1)===saved.seconds)return saved;
  }catch{}
  return null;
}

function prepareCourse(course,nav){
  const origins=[course.start,...course.checkpoints];
  const paths=course.checkpoints.map((point,i)=>nav.route(origins[i],point));
  if(paths.some(path=>!path||path.length<2))return null;
  const gates=course.checkpoints.map((point,index)=>{
    const route=paths[index];
    const entrance=route.findLastIndex(p=>distance(p,point)>17);
    const approach=route.slice(Math.max(0,entrance),-1).concat(point);
    const lastStraight=route.findLast(p=>distance(p,point)>4)??approach[0];
    const yaw=bearing(lastStraight,point);
    return {...point,yaw,approach,width:point.width??6};
  });
  const firstRoad=paths[0].find(p=>distance(p,course.start)>12)??gates[0];
  const start={...course.start,yaw:bearing(course.start,firstRoad),width:5.6};
  return {...course,start,gates,length:paths.reduce((total,path)=>total+courseLength(path),0),saveKey:legacySaveKey+'.'+course.key};
}

function mountGates(ctx,scene,ground,courses){
  const {T}=ctx;
  const gateColumn=new T.CylinderGeometry(.07,.11,1,8);
  const box=new T.BoxGeometry(1,1,1);
  const dark=new T.MeshStandardMaterial({color:0x25322e,roughness:.74});
  const lamp=new T.MeshBasicMaterial({color:0xffb455,toneMapped:false});
  const signalGeometry=new T.SphereGeometry(.115,10,6);
  const spawn=(course,site,index)=>{
    const isStart=index===-1,finish=index===course.gates.length-1;
    const label=isStart?'起跑线':finish?'终点线':'检查点 '+(index+1);
    const root=new T.Group();
    root.name=course.name+' '+label;
    root.position.set(site.x,ground(site.x,site.z),site.z);
    root.rotation.y=site.yaw;
    const color=new T.Color(course.color);
    const frame=new T.MeshStandardMaterial({color,emissive:color,emissiveIntensity:.35,roughness:.52});
    function mesh(geometry,material,x,y,z,scaleX,scaleY,scaleZ){
      const object=new T.Mesh(geometry,material);
      object.position.set(x,y,z);object.scale.set(scaleX,scaleY,scaleZ);root.add(object);
      return object;
    }
    for(const side of [-1,1]){
      const x=site.width*side;
      const base=ground(site.x+x*Math.cos(site.yaw),site.z-x*Math.sin(site.yaw))-root.position.y;
      mesh(gateColumn,dark,x,(4.7+base)/2,0,1,4.7-base,1);
      mesh(box,frame,x,2.60,0,.15,.43,.16);
      mesh(box,frame,x,4.70,0,.23,.23,.21);
    }
    mesh(box,frame,0,4.70,0,site.width*2+.16,.12,.22);
    mesh(box,dark,0,4.26,0,2.16,.75,.19);
    const kit=landmarkKit(T,ctx.materials,root,()=>0);
    const draw=printBoard({tag:course.name,title:label,color:'#243f39',accent:course.color});
    kit.face(0,4.27,-.11,2.12,.71,draw,Math.PI,true,256);
    kit.face(0,4.27,.11,2.12,.71,draw,0,true,256);
    kit.finish();
    const lights=isStart?[-.33,0,.33].map(x=>mesh(signalGeometry,lamp,x,3.74,-.09,1,1,1)):[];
    root.visible=false;scene.add(root);
    return {root,site,index,course,lights};
  };

  const markers=courses.flatMap(course=>[spawn(course,course.start,-1),...course.gates.map((site,i)=>spawn(course,site,i))]);
  return (player,course,phase,index,countdown)=>{
    for(const marker of markers){
      const {root,site,lights}=marker;
      const selected=course===marker.course;
      const activeGate=selected&&marker.index===(phase==='running'?index:-1);
      const previewStart=marker.index===-1&&phase==='idle';
      root.visible=player.outside&&!player.overview&&
        (activeGate||previewStart)&&distance(player,site)<(previewStart?115:235);
      if(root.visible)for(let i=0;i<lights.length;i++)lights[i].visible=phase==='countdown'&&i<countdown;
    }
  };
}

function sideOfGate(gate,point){
  return (point.x-gate.x)*Math.sin(gate.yaw)+(point.z-gate.z)*Math.cos(gate.yaw);
}

function crossesGate(gate,previous,player){
  if(!previous||player.speed<.5||Math.abs(player.level)>.75||distance(player,previous)>8)return false;
  const before=sideOfGate(gate,previous),after=sideOfGate(gate,player);
  if(before>=0||after<0)return false;
  const fraction=-before/(after-before);
  const x=previous.x+(player.x-previous.x)*fraction-gate.x;
  const z=previous.z+(player.z-previous.z)*fraction-gate.z;
  return Math.abs(x*Math.cos(gate.yaw)-z*Math.sin(gate.yaw))<gate.width;
}

export function createCityRace({ctx,scene,ground,nav,toast,audio}){
  const courses=raceCourses.map(course=>prepareCourse(course,nav)).filter(Boolean);
  const updateGates=mountGates(ctx,scene,ground,courses);
  let phase='idle',course=null,index=0,started=0,startAt=0,elapsed=0,countdown=0,previous=null;
  let record=null,result=null,splits=[];

  function reset(){
    phase='idle';index=0;previous=null;countdown=0;
  }
  function clearTimedRun(reason){
    if(phase!=='countdown'&&phase!=='running')return;
    reset();toast('计时赛中止',reason);
  }
  function accept(key){
    if(phase!=='idle')return false;
    course=courses.find(candidate=>candidate.key===key);
    if(!course)return false;
    result=null;phase='enroute';record=readRecord(course);
    toast(course.name,'驶往'+course.start.name+'，停车后按互动键发车。');
    return true;
  }
  function cancel(){
    if(phase==='idle')return false;
    reset();toast('已退出计时赛');return true;
  }
  function standingStart(player,canEnter){
    if(!canEnter||!player.outside||player.overview||!player.driving||Math.abs(player.speed)>=.85||Math.abs(player.level)>.75)return null;
    const options=phase==='idle'?courses:phase==='enroute'?[course]:[];
    return options.find(candidate=>distance(player,candidate.start)<8.5)??null;
  }
  function prompt(player,canEnter){
    const ready=standingStart(player,canEnter);
    return ready?(phase==='idle'?'参加计时赛':'开始倒数'):'';
  }
  function use(player,canEnter){
    const ready=standingStart(player,canEnter);
    if(!ready)return false;
    course=ready;result=null;record=readRecord(course);phase='countdown';
    startAt=player.t+3;countdown=3;elapsed=0;index=0;splits=[];previous=null;
    audio.playDoorChime();return true;
  }
  function finish(){
    const existing=readRecord(course);
    const newBest=!existing||elapsed<existing.seconds;
    result={key:course.key,seconds:elapsed,grade:grade(elapsed,course.length),newBest};
    if(newBest){
      record={seconds:elapsed,splits:[...splits]};
      try{localStorage.setItem(course.saveKey,JSON.stringify(record));}catch{}
    }
    reset();audio.playMissionComplete();
    toast(course.name+' · '+result.grade+' 级完赛',raceTime(elapsed)+(newBest?' · 个人新纪录':' · 个人最好 '+raceTime(existing.seconds)));
  }
  function passGate(){
    const time=record?.splits[index];
    const gap=Number.isFinite(time)?elapsed-time:null;
    splits.push(elapsed);index++;
    if(index===course.gates.length){finish();return;}
    audio.playDoorChime();
    const delta=gap===null?'':gap<0?' · 快 '+(-gap).toFixed(1)+' 秒':' · 慢 '+gap.toFixed(1)+' 秒';
    toast('通过检查点 '+index+'/'+course.gates.length,raceTime(elapsed)+delta);
  }
  function tick(player){
    if(phase==='countdown'){
      if(!player.outside||!player.driving||player.overview){clearTimedRun('回到起跑线可以重新参加。');}
      else if(distance(player,course.start)>9||Math.abs(player.speed)>1.2){
        phase='enroute';countdown=0;toast('请在起跑线停稳','重新按互动键倒数。');
      }else{
        const remaining=Math.ceil(startAt-player.t);
        if(remaining<=0){phase='running';started=startAt;audio.playMissionStart();}
        else if(remaining!==countdown)audio.playDoorChime();
        countdown=Math.max(0,remaining);
      }
    }
    if(phase==='running'){
      if(!player.outside||!player.driving||player.overview){clearTimedRun('回到起跑线可以重新参加。');}
      else{
        elapsed=Math.max(0,player.t-started);
        if(crossesGate(course.gates[index],previous,player))passGate();
        previous={x:player.x,z:player.z};
      }
    }
    updateGates(player,course,phase,index,countdown);
  }
  function route(player,target){
    if(phase!=='running')return nav.route(player,target);
    const along=sideOfGate(target,player);
    if(along<0&&along>-18&&distance(player,target)<19)return [player,target];
    const path=nav.route(player,target.approach[0]);
    return path?.concat(target.approach.slice(1))??null;
  }
  function snapshot(){
    const target=phase==='running'?course.gates[index]:phase==='idle'?null:course.start;
    return {phase,index,total:course?.gates.length??0,name:course?.name??'',key:course?.key,
      countdown,elapsed,targetPoint:target,target:target?.name??'',result};
  }
  function listings(){
    return courses.map(candidate=>{
      const best=readRecord(candidate)??(candidate===course?record:null);
      return {key:candidate.key,name:candidate.name,start:candidate.start,length:candidate.length,checkpoints:candidate.gates.length,
        best:best?.seconds??0,grade:best?grade(best.seconds,candidate.length):''};
    });
  }
  return {accept,cancel,use,tick,prompt,route,snapshot,listings,clearTimedRun,get active(){return phase!=='idle';}};
}
