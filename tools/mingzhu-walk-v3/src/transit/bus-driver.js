import {actor,seatActor,walk} from '../gameplay/daily-life.js';

export const busShifts=[
  {key:'to-mall',name:'润园南门 → 正大广场',from:0,to:2,pay:46},
  {key:'to-metro',name:'莲花路 → 明珠广场地铁',from:3,to:4,pay:32},
];
export const smoothRunBonus=12;
export const busPreset={id:'bus',maxFwd:12.2,maxSport:12.2,maxRev:3.2,wheelbase:4.1,viewHeight:2.27};

const clamp=n=>Math.max(0,Math.min(1,n));
const mix=(a,b,f)=>a+(b-a)*f;
const wrap=angle=>Math.atan2(Math.sin(angle),Math.cos(angle));
const distance=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const seats=[[.76,-3.43],[-.76,-2.34],[.76,-1.24],[-.76,-.15],[.76,.94],[-.76,.94]];

export function busDocked(p,s){
  const c=Math.cos(s.yaw),n=Math.sin(s.yaw),x=p.x-s.x,z=p.z-s.z;
  return Math.abs(x*c-z*n)<=2.15&&Math.abs(x*n+z*c)<=3.6&&Math.abs(wrap(p.heading-s.yaw))<.38;
}

export function busDriver({ctx,scene,ground,line,clear,enter,leave,go,paid,toast,chime}){
  const {T}=ctx,bus=line.bus;
  const hud=document.getElementById('bus-duty-hud'),title=hud.querySelector('strong');
  const detail=hud.querySelector('small'),arrow=hud.querySelector('i');
  let pending=null,run=null,riders,lastSpeed=0,door=0;
  const boardDuration=4.9;
  const chevrons=new T.InstancedMesh(new T.BoxGeometry(.14,.030,.58),
    new T.MeshBasicMaterial({color:0xe2c166,transparent:true,opacity:.72,depthWrite:false}),6);
  const dock=new T.InstancedMesh(new T.BoxGeometry(.105,.037,1),
    new T.MeshBasicMaterial({color:0xa5d7b7,transparent:true,opacity:.76,depthWrite:false}),4);
  const pose=new T.Object3D();
  chevrons.name='公交班次 · 行经路段';dock.name='公交班次 · 靠站停车框';
  chevrons.visible=dock.visible=false;chevrons.frustumCulled=dock.frustumCulled=false;
  scene.add(chevrons,dock);

  function assign(key){
    const shift=busShifts.find(s=>s.key===key);
    if(!shift||run)return false;
    pending=shift;
    if(!go(line.tour[shift.from].key)){
      pending=null;toast('当前乘车中','下车后可前往公交始发站。');return false;
    }
    toast('公交班次已安排','到 '+line.stops[shift.from].name+' 站牌旁按 F 接班。');
    return true;
  }
  function canTake(p){
    if(!pending||!p.outside||p.driving||p.cycling||p.overview||p.photo||Math.abs(p.level)>.65)return false;
    const s=line.stops[pending.from];
    return Math.hypot(p.x-s.px,p.z-s.pz)<5.4;
  }
  function finish(stop){
    const s=line.stops[stop??run.shift.from];
    line.releaseDriver(stop);
    run=null;door=lastSpeed=0;
    for(const person of riders)person.group.visible=false;
    hud.hidden=true;
    chevrons.visible=dock.visible=false;
    leave(...s.alight);
  }
  function cancel(){
    if(!run){pending=null;return;}
    finish(null);
    toast('已结束公交班次','可在城市委托重新安排班次。');
  }
  hud.querySelector('button').onclick=cancel;

  function prompt(player){
    if(!run)return canTake(player)?'接班开公交':'';
    if(run.payRetry)return '结算班次';
    if(run.closing)return '车门关闭中';
    if(run.service)return run.service.age<boardDuration?'乘客上下车中':run.target===run.shift.to?'关门交班':'关门发车';
    if(busDocked(bus,line.stops[run.target])&&Math.abs(bus.speed)<.26)return '开门上下客';
    return '靠站提示';
  }
  function settle(){
    const {target,shift,smooth,completed}=run;
    if(!paid(shift.key,smooth)){
      run.closing=false;run.payRetry=true;
      toast('班次待结算','账本刚更新，请再按 F 交班。');
      return;
    }
    const wage=shift.pay+(smooth?smoothRunBonus:0);
    finish(target);toast('公交交班完成',(completed+1)+' 站 · 工资 ¥'+wage);
  }
  function use(player){
    if(!run){
      if(!canTake(player))return false;
      if(!line.takeDriver(pending.from,clear)){
        toast('等候班车就位','站位上有车辆，请稍等再接班。');
        return true;
      }
      const shift=pending;
      pending=null;
      riders??=Array.from({length:seats.length},(_,i)=>{
        const person=actor(ctx,scene,(i+1)%5);person.group.name='公交班次乘客';return person;
      });
      run={shift,target:shift.from,completed:0,aboard:[],smooth:true,service:null,release:0,cursor:0,
        points:line.driverRoute(shift.from,shift.to)};
      door=lastSpeed=0;enter(bus);chime();
      toast('已接班 · '+shift.name,'停稳按 F 开门。W/S 前后，A/D 转向，空格制动，V 切换视角。');
      return true;
    }
    if(run.payRetry){settle();return true;}
    if(run.closing)return true;
    const {target,shift,service,aboard}=run,s=line.stops[target];
    if(service){
      if(service.age<boardDuration)return true;
      run.aboard=service.staying.concat(service.boarding);
      run.service=null;run.release=.52;
      if(target===shift.to)run.closing=true;
      else{run.completed++;run.target++;}
      chime();
      return true;
    }
    if(!busDocked(bus,s)||Math.abs(bus.speed)>=.26||run.release>0){
      toast('请靠站停稳','将车停入绿色框，车头沿站牌方向，再按 F 开门。');
      return true;
    }
    const leaving=target===shift.to?aboard.slice():aboard.slice(0,Math.min(2,aboard.length));
    const staying=aboard.filter(i=>!leaving.includes(i));
    const available=seats.map((_,i)=>i).filter(i=>!aboard.includes(i));
    const boarding=target===shift.to?[]:available.slice(0,target===shift.from?3:2);
    run.service={age:0,leaving,staying,boarding};
    chime();
    return true;
  }

  function mark(batch,i,x,z,yaw,length){
    pose.position.set(x,ground(x,z)+.116,z);
    pose.rotation.y=yaw;pose.scale.set(1,1,length);pose.updateMatrix();batch.setMatrixAt(i,pose.matrix);
  }
  function local(x,z){
    const c=Math.cos(bus.heading),n=Math.sin(bus.heading);
    return [bus.x+x*c+z*n,bus.z-x*n+z*c];
  }
  function drawGuide(s,yaw){
    const {points}=run;
    const present=points[run.cursor],lookAhead=points.slice(run.cursor,run.cursor+7);
    let closest=0;
    for(let i=1;i<lookAhead.length;i++)if(distance(bus,lookAhead[i])<distance(bus,lookAhead[closest]))closest=i;
    if(distance(bus,lookAhead[closest])<18)run.cursor+=closest;
    const targetGap=distance(bus,s),pathHint=points[Math.min(points.length-1,run.cursor+2)];
    const destination=targetGap<30||pathHint.d>=s.d?s:pathHint;
    arrow.style.transform='rotate('+wrap(Math.atan2(destination.x-bus.x,destination.z-bus.z)-yaw)+'rad)';
    chevrons.count=0;
    for(const q of points.slice(run.cursor+1,run.cursor+6)){
      if(q.d>=s.d-4||distance(bus,q)>57)continue;
      const c=Math.cos(q.heading),n=Math.sin(q.heading),i=chevrons.count;
      if(i===6)break;
      for(const side of [-1,1])mark(chevrons,chevrons.count++,q.x+c*.16*side,q.z-n*.16*side,q.heading-side*.54,1);
    }
    chevrons.visible=chevrons.count>0;chevrons.instanceMatrix.needsUpdate=true;
    dock.visible=targetGap<65;
    if(dock.visible){
      const c=Math.cos(s.yaw),n=Math.sin(s.yaw);
      for(const [i,side] of [-1,1].entries()){
        mark(dock,i,s.x+c*side*1.6,s.z-n*side*1.6,s.yaw,9.7);
        mark(dock,i+2,s.x+n*side*4.86,s.z+c*side*4.86,s.yaw+Math.PI/2,3.19);
      }
      dock.instanceMatrix.needsUpdate=true;
    }
    return {targetGap,remain:Math.max(targetGap,s.d-present.d+distance(bus,present))};
  }
  function anyone(time,s){
    const {service,aboard,target,shift}=run;
    const {age=0,leaving=[],staying=aboard,boarding=seats.map((_,i)=>i).filter(i=>!aboard.includes(i)).slice(0,target===shift.to?0:target===shift.from?3:2)}=service??{};
    for(const [i,person] of riders.entries()){
      const exit=leaving.indexOf(i),entry=boarding.indexOf(i);
      const inside=staying.includes(i);
      person.group.visible=inside||exit>=0||entry>=0&&distance(bus,s)<60;
      if(!person.group.visible)continue;
      const [sx,sz]=local(...seats[i]),seatY=bus.y+.09+1.143-person.rig.thighL.position.y;
      const settle=()=>seatActor(person,time,sx,sz,bus.heading,seatY);
      if(inside){settle();continue;}
      const n=Math.sin(s.yaw),c=Math.cos(s.yaw),leaves=exit>=0;
      const [dx,dz]=local(-1.19,leaves?-3.06:2.65),doorY=bus.y+.77;
      const [cx,cz]=leaves?[s.px-n*(3.5+exit*.67),s.pz-c*(3.5+exit*.67)]:
        [s.px+n*entry*.43-c*entry*.26,s.pz+c*entry*.43+n*entry*.26];
      const curbY=ground(cx,cz)+.115;
      const part=leaves?clamp((age-.21-exit*.31)/1.98):clamp((age-(leaving.length?1.76:.37)-entry*.34)/1.98);
      if(!leaves&&part>=1){settle();continue;}
      if(leaves&&part>=1&&age>3.8){person.group.visible=false;continue;}
      const [a,b,e]=leaves?[sx,sz,seatY]:[cx,cz,curbY];
      const [x,z,y]=leaves?[cx,cz,curbY]:[sx,sz,seatY];
      const before=part<.55,f=before?part/.55:(part-.55)/.45;
      const A=before?a:dx,B=before?b:dz,E=before?e:doorY;
      const X=before?dx:x,Z=before?dz:z,Y=before?doorY:y;
      walk(person,time,mix(A,X,f),mix(E,Y,f),mix(B,Z,f),Math.atan2(X-A,Z-B),part>0&&part<1?.70:0);
    }
  }
  function update(dt,time,position,firstPerson,cameraYaw){
    if(!run)return;
    const {service,target}=run,s=line.stops[target];
    if(service)service.age+=dt;
    run.release=Math.max(0,run.release-dt);
    door=service?clamp(service.age/.48):clamp(run.release/.52);
    const braking=position.braking||(lastSpeed-Math.abs(position.speed))/Math.max(.01,dt)>1.6;
    lastSpeed=Math.abs(position.speed);
    line.moveDriver({...position,braking},time,door,service?target:-1,target,firstPerson);
    if(run.closing&&!run.release){settle();if(!run)return;}
    anyone(time,s);
    const {remain}=drawGuide(s,cameraYaw);
    const text=(service?'停靠 ':'下一站 ')+s.name+' · '+run.completed+'/'+(run.shift.to-run.shift.from+1);
    if(title.textContent!==text)title.textContent=text;
    const instruction=run.payRetry?'车门已合 · 按 F 结算':run.closing?'正在关门交班':service?(service.age<boardDuration?'乘客上下车 · '+Math.ceil(boardDuration-service.age)+' 秒':
      target===run.shift.to?'按 F 关门交班':'按 F 关门发车'):
      busDocked(bus,s)?'停稳按 F 开门　·　车内 '+run.aboard.length+' 人':Math.max(1,Math.round(remain))+' 米　·　车内 '+run.aboard.length+' 人';
    if(detail.textContent!==instruction)detail.textContent=instruction;
    hud.hidden=false;
  }
  return {assign,prompt,use,update,cancel,
    travel(){if(run)cancel();pending=null;},
    impact(loss){if(run&&loss>1.85)run.smooth=false;},
    get active(){return Boolean(run);},
    get locked(){return Boolean(run&&(run.service||run.release>0||run.closing||run.payRetry));},
    get body(){return bus;},
    get state(){return run?{target:run.target,stops:run.completed,service:run.service?.age??null,
      riders:run.aboard.length,door,locked:this.locked,smooth:run.smooth}:null;},
  };
}
