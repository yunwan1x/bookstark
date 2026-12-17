import {maneuver} from '../vehicles/auto-travel.js';
import {roadDistance,taxiDistance,taxiFare} from './taxi-network.js';
import {approachSpeed,easeSpeed,indicator,routeTurn} from '../traffic/traffic-flow.js';

const clamp=(f,min,max)=>Math.max(min,Math.min(max,f));
const shift=(p,lateral)=>({...p,x:p.x-Math.cos(p.heading)*lateral,z:p.z+Math.sin(p.heading)*lateral});
const seated=trip=>trip?.stage==='riding';
const activeOrder=trip=>trip&&trip.stage!=='leaving';
const el=id=>document.getElementById(id);

export function taxiMotion(trip,dt,time,poseAt,blocked,signal){
  const old=trip.pose,remaining=trip.goal-trip.run,speedLimit=trip.phaseLimit??13.6,wet=signal.wet?.()??0;
  const lookDistance=Math.min(remaining,Math.max(5,trip.speed*1.29+2));
  const peek=poseAt(trip.run+lookDistance);
  const laneLimit=peek.width<5.8?7.0:peek.width<8.1?10.2:13.6;
  let obstruction=Infinity;
  for(let gap=Math.min(lookDistance,1.6);gap<=lookDistance;gap=Math.min(lookDistance,gap+2.25)){
    if(blocked(poseAt(trip.run+gap),old)){obstruction=gap;break;}
    if(gap===lookDistance)break;
  }
  old.exitAt=distance=>poseAt(Math.min(trip.goal,trip.run+distance));
  const light=signal.speedLimit?.(time,old,wet)??Infinity;
  const crossing=signal(time,poseAt(trip.run+Math.min(remaining,Math.max(1,trip.speed*.31))),old);
  let traffic=Number.isFinite(obstruction);
  const limit=Math.min(speedLimit,laneLimit,Math.sqrt(Math.max(0,remaining)*5.4),peek.bend>.40?5.6:13.6)*(1-.09*wet);
  const toward=crossing?0:Math.min(limit,light,approachSpeed(obstruction-.83,0,3.49-.77*wet,.43));
  const previous=trip.speed;
  trip.speed=easeSpeed(previous,toward,dt,2.46,4.55);
  const next=Math.min(trip.goal,trip.run+trip.speed*dt),p=poseAt(next);
  const red=signal(time,p,old),occupied=blocked(p,old);
  traffic||=occupied;
  if(red||occupied)trip.speed=0;
  else{trip.run=next;trip.pose=p;}
  trip.pose.speed=trip.speed;
  trip.paused=crossing||red||light<limit-.25?'等待红灯':traffic?'等待车流':'';
  trip.braking=previous-trip.speed>dt*.82||trip.speed<.84;
  const signalState=(trip.turn??={});
  const laneChange=trip.early&&remaining<18||trip.stage==='approach'&&remaining<16&&trip.goal>15;
  trip.blink=indicator(signalState,time,laneChange?-1:routeTurn(old.heading,peek.heading));
  if(trip.goal-trip.run<.11&&!crossing&&!red&&!traffic){
    trip.speed=0;trip.pose=poseAt(trip.goal);trip.pose.speed=0;trip.run=trip.goal;return true;
  }
  return false;
}

export function cityTaxi({network,world,roaming,player,account,charge,height,blocked,signal,clear,canStop,
  toast,audio,navigate,onOpen,onBoard,onDrop,walkTo,onPavement}){
  const phone=el('taxi-phone'),button=el('taxi-btn'),destination=el('taxi-destination'),hud=el('taxi-hud');
  const call=el('taxi-call'),cancel=el('taxi-cancel'),summary=el('taxi-summary'),origin=el('taxi-origin');
  const options=network.sites,byKey=new Map(options.map(site=>[site.key,site]));
  let booking,trip=null,focused,pickupKey='',lastPaint=-1,quoted;

  function nearest(p){
    if(booking)return {site:booking.from,distance:taxiDistance(booking.from.walk,p)};
    let site=null,distance=Infinity;
    for(const s of options){
      const d=taxiDistance(p,s.walk);
      if(d<distance){distance=d;site=s;}
    }
    return {site,distance};
  }
  const eligible=p=>p.outside&&!p.driving&&!p.cycling&&!p.overview&&!p.photo&&Math.abs(p.level)<.58;
  function quote(p){
    const pickup=nearest(p),to=booking?.to??byKey.get(destination.value);
    const road=booking?.road??(pickup.site&&to&&network.route(pickup.site,to));
    const store=account(),price=road?(store.taxiRides?taxiFare(road.length):0):0;
    return {...pickup,to,road,price,available:store.cash>=price};
  }
  const amount=q=>q.price?'¥'+q.price:'首次免车费';
  function info(t){
    if(t.stage==='approach')return (t.paused?t.paused+' · ':'')+'离上车点 '+roadDistance(t.goal-t.run);
    if(t.stage==='waiting')return '请从靠人行道一侧上车';
    if(t.stage==='riding')return (t.paused||t.pose.street||'沿路线行驶')+' · '+roadDistance(t.goal-t.run);
    return '';
  }
  function refresh(p){
    const near=nearest(p),order=activeOrder(trip),site=order?trip.from:near.site,distance=near.distance;
    if(booking){
      if(pickupKey!==booking.from.key){
        destination.replaceChildren(new Option(booking.to.name,booking.to.key));pickupKey=booking.from.key;
      }
    }else if(site?.key!==pickupKey){
      const previous=destination.value;
      destination.replaceChildren(...options.filter(s=>s!==site).map(s=>new Option(s.name,s.key)));
      if(byKey.has(previous)&&previous!==site?.key)destination.value=previous;
      pickupKey=site?.key??'';
    }
    if(order&&[...destination.options].some(option=>option.value===trip.to.key))destination.value=trip.to.key;
    quoted=order?trip:quote(p);
    origin.textContent=order?trip.from.name:site?.name??'附近暂无候车点';
    destination.disabled=Boolean(order||booking);
    call.hidden=Boolean(order);cancel.hidden=!order;
    if(order){
      summary.textContent=info(trip)+(seated(trip)?'':' · '+amount(trip));
      cancel.textContent=seated(trip)?(trip.seek||trip.early?'已请求靠边停车':'提前下车'):'取消叫车';
      cancel.disabled=Boolean(trip.seek||trip.early);
      return;
    }
    if(!eligible(p)){
      summary.textContent='在街面步行时，可以前往附近候车点叫车。';
      call.textContent='呼叫出租车';call.disabled=true;return;
    }
    if(!booking&&distance>48){
      summary.textContent=site?'候车点距你 '+roadDistance(distance):'地图上暂无可用候车点';
      call.disabled=!site;call.textContent='导航到候车点';return;
    }
    summary.textContent=quoted.road?roadDistance(quoted.road.length)+' · '+amount(quoted)+
      (quoted.available?(quoted.price?' · 上车扣费':''):' · 游戏币不足'):'请选择可到达的目的地';
    if(booking)summary.textContent+=' · 上车前步行约 '+Math.ceil(distance)+' 米 · 下车后约 '+booking.away+' 米';
    call.disabled=!quoted.road||!quoted.available;
    call.textContent='呼叫出租车';
  }
  function close(){if(phone.open)phone.close();}
  function toPlace(item){
    if(activeOrder(trip)){open();return;}
    const p=player(),[x,z]=item.coords;
    const stops=network.curbs(p.x,p.z,'附近路边');
    const goals=network.curbs(x,z,item.text);
    const near=nearest(p);
    if(near.distance<45)stops.unshift(near.site);
    const last=options.filter(s=>taxiDistance(s.walk,{x,z})<120).sort((a,b)=>taxiDistance(a.walk,{x,z})-taxiDistance(b.walk,{x,z}));
    // Compare both directions of travel. A slightly longer walk often
    // avoids a long loop around a divided road or a difficult U-turn.
    let best=Infinity,quote;
    const candidates=[];
    for(const from of stops)for(const to of goals.concat(last)){
      const direct=taxiDistance(from.bay,to.bay);
      if(direct<22)continue;
      const away=Math.ceil(taxiDistance(to.walk,{x,z}));
      const foot=3.4*away+4.5*taxiDistance(from.walk,p);
      candidates.push({from,to,away,foot,bound:direct+foot});
    }
    let checked=0;
    for(const {from,to,foot,away,bound} of candidates.sort((a,b)=>a.bound-b.bound)){
      if(bound>=best||(quote&&checked>=6))break;
      checked++;
      const road=network.route(from,to);
      if(!road||road.length+foot>=best)continue;
      best=road.length+foot;quote={from,to,road,item,away};
    }
    if(quote){booking=quote;pickupKey='';open();return;}
    toast('附近没有连通的安全上下车点','请靠近地面道路后再叫车，或选择步行。');
  }
  function open(){
    if(phone.open){close();return;}
    focused=document.activeElement;onOpen();phone.showModal();button.setAttribute('aria-expanded','true');
    refresh(player());el('taxi-close').focus({preventScroll:true});
  }
  phone.addEventListener('close',()=>{if(booking){pickupKey='';booking=null;}button.setAttribute('aria-expanded','false');if(focused?.offsetParent)focused.focus({preventScroll:true});});
  el('taxi-close').onclick=close;button.onclick=open;hud.onclick=open;
  destination.onchange=()=>refresh(player());

  function poseAt(distance){
    const p=trip.course.at(distance);
    let slide=0;
    if(trip.early)slide=.77*clamp(1-(trip.goal-distance)/15,0,1);
    if(trip.merge!==undefined)slide=.77*clamp(1-(distance-trip.merge)/9,0,1);
    const q=slide?shift(p,slide):p;
    return {...q,y:height(q.x,q.z,q.bridge),halfLength:2.22,halfWidth:.96};
  }
  function roll(course,at=0,end=course.length){
    Object.assign(trip,{course,run:at,goal:end,speed:0,braking:true,paused:'',stalled:0,avoid:null,planning:null,waitSince:null,rejoining:false});
    trip.pose=poseAt(at);trip.pose.speed=0;
  }
  function request(){
    const p=player(),q=quote(p);
    if(!eligible(p)||activeOrder(trip)||!q.site)return;
    if(!booking&&q.distance>48){navigate(q.site);close();return;}
    if(!q.road||!q.available){refresh(p);return;}
    const inbound=network.approach(q.site,point=>{
      const car={...point,y:height(point.x,point.z,point.bridge),halfLength:2.22,halfWidth:.96};
      return !blocked(car,null,p);
    });
    if(!inbound){toast('这个候车点暂时无车','可前往附近另一处候车点。');return;}
    trip={stage:'approach',item:booking?.item,from:q.site,to:q.to,road:q.road,price:q.price,phaseLimit:10.6};
    roll(inbound.road,inbound.starting);
    close();
    if(trip.item&&q.distance>4.2)walkTo({task:true,text:'步行至上车点',coords:[q.site.walk.x,q.site.walk.z]});
    toast('司机已接单',trip.from.name+' · '+amount(trip));audio.playDoorChime();
  }
  call.onclick=request;
  function depart(site){
    let route=null;
    const nearby=options.filter(other=>other!==site).sort((a,b)=>taxiDistance(site.bay,a.bay)-taxiDistance(site.bay,b.bay));
    for(const other of nearby){route=network.route(site,other);if(route)break;}
    if(!route){trip=null;return;}
    Object.assign(trip,{stage:'leaving',early:null,seek:false,phaseLimit:10.8});
    roll(route,0,Math.min(route.length,98));
  }
  function cancelOrder(){
    if(!activeOrder(trip))return;
    if(seated(trip)){earlyStop();close();return;}
    if(trip.stage==='waiting')depart(trip.from);
    else{trip.stage='leaving';trip.cancelAtPickup=true;}
    close();toast('已取消叫车','车费未扣除。');
  }
  cancel.onclick=cancelOrder;
  function earlyStop(){
    if(!seated(trip)||trip.seek||trip.early)return;
    trip.seek=true;trip.seekAt=-Infinity;
    toast('司机正在找停靠位置','靠边停稳后会下车。');
  }
  function findExit(pose){
    if(pose.bridge||!canStop(pose))return null;
    for(const side of [3.45,4.1,5.0,2.76]){
      const q=shift(pose,side);
      if(clear(q.x,q.z))return q;
    }
    return null;
  }
  function seekStop(p){
    if(!trip.seek||trip.avoid||p.t-trip.seekAt<.55)return;
    trip.seekAt=p.t;
    for(let advance=Math.max(12,trip.speed*1.75);advance<70&&trip.run+advance<trip.goal-8;advance+=7.5){
      const distance=trip.run+advance,pose=poseAt(distance),land=findExit(pose);
      if(pose.bend>.20||!land)continue;
      trip.early={land};trip.seek=false;trip.goal=distance;return;
    }
  }
  function drop(){
    const early=trip.early,stop=early?.land??trip.to.walk,yaw=trip.pose.heading;
    const title=early?.walk?'前方拥堵，已就近下车步行':early?'已在路边下车':'已到达 '+trip.to.name;
    const item=trip.item,paid=trip.price,site=early||trip.to.dynamic?null:trip.to.key;
    if(early){
      Object.assign(trip,{stage:'leaving',merge:trip.run,early:null,seek:false,phaseLimit:10.8,
        goal:Math.min(trip.course.length,trip.run+94)});
    }else depart(trip.to);
    onDrop(stop.x,stop.z,yaw-Math.PI*.5,site);
    if(item&&(!early||early.walk)&&Math.hypot(stop.x-item.coords[0],stop.z-item.coords[1])>3)walkTo(item);
    toast(title,paid?'车费 ¥'+paid+' · 已结算':'已使用首次免车费');
    audio.playDoorChime();
  }
  function canBoard(p){
    return trip?.stage==='waiting'&&eligible(p)&&taxiDistance(p,trip.from.walk)<5.15;
  }
  function prompt(p){
    if(seated(trip))return trip.seek||trip.early?'等待靠边停车':'请求靠边下车';
    if(canBoard(p))return '上出租车';
    const closest=nearest(p);
    return !activeOrder(trip)&&eligible(p)&&closest.distance<2.0?'叫车':'';
  }
  function use(p){
    if(seated(trip)){earlyStop();return true;}
    if(canBoard(p)){
      if(!charge(trip.road.length,trip.price)){
        toast('无法结算车费','余额或免费乘车状态已变更，请重新叫车。');depart(trip.from);return true;
      }
      Object.assign(trip,{stage:'riding',phaseLimit:13.6});roll(trip.road);
      lastPaint=-Infinity;el('game-toast').hidden=true;
      onBoard();audio.playDoorChime();return true;
    }
    return false;
  }
  // Use the same bounded steering arcs as the player's navigator when two
  // vehicles are facing one another. Waiting for a light is never a blockage.
  function navigateJam(dt,p){
    const t=trip;
    if(!t.item||t.stage==='leaving'||t.early||t.pose.bridge)return false;
    if(t.speed>.2)t.waitSince=null;
    if(t.speed<=.1&&(t.paused==='等待车流'||t.paused==='等待通行')){
      t.waitSince??=p.t;
      // A long-standing queue near the destination can be served from
      // this kerb. Never end a ride in traffic, on a bridge or at a signal.
      const [x,z]=t.item.coords;
      if(seated(t)&&p.t-t.waitSince>18&&(t.seek||Math.hypot(x-t.pose.x,z-t.pose.z)<115)){
        const land=findExit(t.pose);
        if(land&&onPavement({...t.pose,...land,halfWidth:.38,halfLength:.38})){
          t.early={land,walk:!t.seek};t.seek=false;t.avoid=null;drop();return true;
        }
      }
    }else t.waitSince=null;
    if(!t.avoid&&(t.seek||t.goal-t.run<10))return false;
    function body(s){
      return {...t.pose,...s,heading:s.heading??t.pose.heading,y:height(s.x,s.z,false)};
    }
    function clear(a,b){
      const next=body(b);
      return network.onSurface(next)&&onPavement(next)&&!blocked(next,body(a),p);
    }
    if(t.avoid){
      const target=t.avoid[0],old=t.pose,d=taxiDistance(target,old);
      const f=Math.min(1,dt*2.7/Math.max(.001,d)),ang=target.heading-old.heading;
      const x=old.x+(target.x-old.x)*f,z=old.z+(target.z-old.z)*f;
      const next=body({x,z,heading:old.heading+Math.atan2(Math.sin(ang),Math.cos(ang))*f});
      const red=signal(p.t,next,old);
      if(red||!clear(old,next)){
        t.speed=old.speed=0;t.braking=true;t.paused=red?'等待红灯':'等待通行';
        // A new queue may have moved into the manoeuvre. Search again from
        // the current pose without snapping back to the base centreline.
        if(!red&&t.waitSince!=null&&p.t-t.waitSince>5){
          t.avoid=null;t.stalled=6;t.paused='等待车流';t.rejoining=true;
        }
        return true;
      }
      t.speed=next.speed=2.7;t.pose=next;t.braking=false;t.paused='绕过堵点';
      t.blink=indicator(t.turn??={},p.t,Math.sign(Math.sin(ang)));
      if(f===1){
        t.avoid.shift();
        if(!t.avoid.length){t.avoid=null;t.run=t.resume;t.stalled=0;t.paused='';}
      }
      return true;
    }
    if(t.paused!=='等待车流'||t.speed>.1){t.stalled=0;t.planning=null;return false;}
    if((t.stalled+=dt)<5.5)return !!t.rejoining;
    if(!t.planning){
      const points=[];
      for(let d=4;d<=Math.min(t.goal-t.run,44);d+=4)points.push({...poseAt(t.run+d),resume:t.run+d});
      t.planning=maneuver({points,at:0,retries:0},{...t.pose,bodyYaw:t.pose.heading},clear);
    }
    for(let i=0;i<32;i++){
      const {done,value}=t.planning.next();
      if(!done)continue;
      t.planning=null;t.stalled=0;
      const join=value?.findIndex(q=>!q.motion)??-1;
      if(join<1)break;
      const last=value[join-1],goal=value[join];
      if(taxiDistance(last,goal)>5.4||Math.cos(last.heading-goal.heading)<.54)break;
      const n=Math.max(1,Math.ceil(taxiDistance(last,goal)/.5)),path=value.slice(0,join);
      for(let j=1;j<=n;j++){
        const q={...goal,x:last.x+(goal.x-last.x)*j/n,z:last.z+(goal.z-last.z)*j/n};
        if(!clear(path.at(-1),q))return !!t.rejoining;
        path.push(q);
      }
      t.avoid=path;t.resume=goal.resume;t.rejoining=false;return true;
    }
    return !!t.rejoining;
  }
  function update(dt,p,night,backSeat){
    if(trip){
      if(trip.stage==='leaving'&&!trip.roaming&&(!trip.retry||taxiDistance(trip.retry,trip.pose)>4)){
        const course=roaming?.create(trip.pose);
        if(course)Object.assign(trip,{course,run:0,goal:Infinity,merge:undefined,roaming:true});
        else trip.retry=trip.pose;
      }
      if(trip.roaming&&taxiDistance(p,trip.pose)>300){trip=null;world.show(null,p,dt,night,false);return;}
      if(seated(trip))seekStop(p);
      if(trip.stage==='waiting'){
        if(p.t>trip.waitUntil)depart(trip.from);
      }else if(!navigateJam(dt,p)&&taxiMotion(trip,dt,p.t,poseAt,(next,old)=>blocked(next,old,p),signal)){
        if(trip.stage==='approach'){
          trip.stage='waiting';trip.waitUntil=p.t+96;lastPaint=-Infinity;
          if(p.street&&taxiDistance(p,trip.from.walk)<105){
            toast('出租车已到上车点',trip.from.name+' · 靠人行道上车');
            audio.playDoorChime();
          }
        }else if(trip.stage==='riding')drop();
        else if(trip.cancelAtPickup){trip.cancelAtPickup=false;depart(trip.from);}
        else trip=null;
      }
    }
    world.show(trip,p,dt,night,backSeat);
    if(p.t-lastPaint<.20&&p.t>=lastPaint)return;
    lastPaint=p.t;
    const order=activeOrder(trip);
    hud.hidden=!order||!p.street||p.overview||p.photo;
    if(!hud.hidden){
      el('taxi-hud-title').textContent=seated(trip)?'前往 '+trip.to.name:trip.stage==='waiting'?'出租车已到':'出租车前往上车点';
      el('taxi-hud-next').textContent=info(trip);
    }
    if(phone.open)refresh(p);
  }
  return {use,prompt,update,open,toPlace,close,earlyStop,travel(){if(!seated(trip))trip=null;close();},
    view(camera,orbit,pitch,backSeat){world.view(camera,trip,orbit,pitch,backSeat);},
    get active(){return phone.open;},get aboard(){return seated(trip);},
    get body(){return trip?.pose;},get trip(){return trip;},
  };
}
