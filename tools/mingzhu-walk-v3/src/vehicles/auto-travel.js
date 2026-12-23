import {MinHeap} from '../roads/street-navigation.js';

const gap=(a,b)=>Math.hypot(b.x-a.x,b.z-a.z);
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));
const labels={car:'自动驾驶',bike:'自动骑行',foot:'自动步行'};
const here=(p)=>({x:p.x,z:p.z});
// Delay escalation until the obstruction persists. A signal stops the clock.
export function recoveryStage(seconds){
  if(seconds<3)return {limit:0,next:3,label:'等待通行'};
  if(seconds<6)return {limit:2,next:6,label:'寻找空车道'};
  if(seconds<10)return {limit:5,next:10,label:'寻找路肩空隙'};
  if(seconds<15)return {limit:40,next:15,label:'低速寻找绕行路线'};
  return {limit:40,next:Infinity,label:'重新规划路线'};
}

// Use the same footprint as driving. A tree, a queue or a gate rejects a
// candidate even in the most permissive stage. Keep choice of route local.
function detourProbe(clear,surface,limit){
  function weight(a,b,reach=Infinity){
    if(!surface)return 1;
    const d=gap(a,b),len=Math.min(d,reach),n=Math.ceil(len/.6);
    if(!n)return 1;
    const h=b.motion?b.heading:bearing(a,b);
    let total=0;
    for(let i=1;i<=n;i++){
      const f=i*len/(d*n),q=surface(a.x+(b.x-a.x)*f,a.z+(b.z-a.z)*f,h);
      if(q.cost>limit)return Infinity;
      total+=q.cost;
    }
    return total/n;
  }
  const free=(a,b,reach)=>{
    const soft=limit>=40;
    // As the steering turns, an outside rear corner may sweep the parked
    // car before the centre reaches the end of the 55 cm arc sample.
    if(b.motion&&Math.abs(wrap(b.heading-(a.heading??a.bodyYaw??b.heading)))>.01&&
      !clear(a,b,.015,soft))return false;
    return clear(a,b,reach,soft)&&Number.isFinite(weight(a,b,reach));
  };
  function crosses(a,b){
    if(!surface||limit<40)return false;
    const n=Math.max(1,Math.ceil(gap(a,b)/.45)),h=b.motion?b.heading:bearing(a,b);
    for(let i=0;i<=n;i++)if(surface(a.x+(b.x-a.x)*i/n,a.z+(b.z-a.z)*i/n,h).cost===40)return true;
    return false;
  }
  return {free,weight,crosses};
}

// A stopped lead vehicle on a straight can be passed without exploring a
// whole grid. Check both sides and the return arc before leaving the lane.
function* passQueue(t,p,free,weight){
  const current=t.points[t.at];
  if(current.local||gap(p,current)<3)return null;
  const h=bearing(p,current),s=Math.sin(h),c=Math.cos(h);
  if(Math.abs(wrap(h-p.bodyYaw))>.32)return null;
  let index=t.at;
  for(const span of [19,29,43,62]){
    for(;index<t.points.length;index++){
      const q=t.points[index],dx=q.x-p.x,dz=q.z-p.z;
      if(q.local||Math.abs(dx*c-dz*s)>.9)return null;
      if(dx*s+dz*c>=span)break;
    }
    if(index===t.points.length)return null;
    let best=Infinity,winner;
    for(const offset of [2.8,-2.8,3.6,-3.6,4.5,-4.5]){
      const path=[];
      let from=p,score=0;
      for(let n=1;n<=span*2;n++){
        const d=n*.5,u=Math.min(1,d/6,(span-d)/6),w=offset*u*u*(3-2*u);
        const b={x:p.x+s*d+c*w,z:p.z+c*d-s*w,local:true,motion:true,dir:1};
        b.heading=bearing(from,b);
        yield;
        if(!free(from,b))break;
        score+=gap(from,b)*weight(from,b);
        if(score+span-d>=best)break;
        path.push(b);from=b;
      }
      if(path.length===span*2&&score<best){winner=path;best=score;}
    }
    if(winner)return [...winner,...t.points.slice(index)];
  }
  return null;
}

// Search a small patch around an obstructed approach, spreading collision
// queries across frames. A road route, not this grid, handles long trips.
function* bypass(start,goal,mode,clear,budget,weight){
  const step=mode==='car'?2:mode==='bike'?1.35:1;
  const queue=new MinHeap(),best=new Map(),seen=new Set();
  queue.push([0,{...here(start),i:0,j:0,g:0}]);
  const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
  while(queue.items.length&&seen.size<budget){
    const [,a]=queue.pop(),key=a.i+':'+a.j;
    if(seen.has(key))continue;
    seen.add(key);
    if(gap(a,goal)<step*1.25&&clear(a,goal)){
      const out=[];
      for(let b=a;b.parent;b=b.parent)out.push({...here(b),g:b.g});
      out.reverse();
      const smooth=[];
      let from=start;
      for(let i=0;i<out.length;){
        let j=Math.min(out.length-1,i+7);
        while(j>i&&(!clear(from,out[j])||weight&&gap(from,out[j])*weight(from,out[j])>out[j].g-(from.g??0)+.05))j--;
        smooth.push(from=out[j]);i=j+1;
        yield;
      }
      return smooth;
    }
    for(const [di,dj] of directions){
      const i=a.i+di,j=a.j+dj,k=i+':'+j;
      if(seen.has(k)||Math.abs(i)>55||Math.abs(j)>55)continue;
      const b={i,j,x:start.x+i*step,z:start.z+j*step,parent:a};
      const turn=a.parent?Math.abs(wrap(bearing(a,b)-bearing(a.parent,a))):0;
      b.g=a.g+gap(a,b)*(weight?weight(a,b):1)+turn*(mode==='car'?1.55:.15);
      if(b.g>=(best.get(k)??Infinity))continue;
      yield;
      if(!clear(a,b))continue;
      best.set(k,b.g);queue.push([b.g+gap(b,goal)*1.15,b]);
    }
  }
  return null;
}

// Short-range Hybrid A*: nodes keep a continuous pose. Quantize only the
// visited key. Replay the tested arc samples instead of smoothing through curbs.
export function* maneuver(t,p,canDrive,weight){
 const goals=[],points=t.points;
 let prev=p,run=0,scan=9;
 for(let i=t.at;i<points.length&&run<100;i++){
  const q=points[i],d=gap(prev,q),h=bearing(prev,q);
  if(!q.motion){
   while(scan<=run+d&&scan<=100){
    const f=(scan-run)/(d||1);
    goals.push({x:prev.x+(q.x-prev.x)*f,z:prev.z+(q.z-prev.z)*f,h,index:i,along:scan});
    scan+=5;
   }
   if(i===points.length-1&&run+d<102)goals.push({...q,h,index:i,along:run+d,end:true});
  }else scan=run+d+3;
  prev=q;run+=d;
 }
 if(!goals.length)return null;
 if(t.retries)goals.splice(0,Math.min(goals.length-1,3*t.retries));
 const open=new MinHeap(),best=new Map(),start={...here(p),heading:p.bodyYaw,g:0,dir:1};
 const step=1.65,angle=Math.PI/8;
 open.push([0,start]);
 const budget=t.retries?1850:600;
 for(let n=0;open.items.length&&n<budget;){
  const [,a]=open.pop();
  const key=Math.round((a.x-p.x)/.84)+','+Math.round((a.z-p.z)/.84)+','+(Math.round(a.heading/angle)+16)%16;
  if(best.has(key))continue;
  best.set(key,a.g);n++;
  if(a!==start){
   for(const q of goals){
    const dist=gap(a,q);
    if(dist>1.4)continue;
    const next=points[q.index];
    if(!q.end&&(Math.abs(wrap(a.heading-q.h))>1.1||!canDrive(a,next,Math.min(3,gap(a,next)))))continue;
    const out=[];
    for(let v=a;v.parent;v=v.parent)out.push(...v.arc.slice().reverse());
    // The final arc may finish 1.4 m from a road pin. A booked bay
    // still requires the remaining, collision-checked alignment.
    if(q.end&&t.item?.exact&&dist>.14&&!canDrive(a,q))continue;
    return [...out.reverse(),...points.slice(q.index+(q.end&&(!t.item?.exact||dist<=.14)?1:0))];
   }
  }
  for(const dir of [1,-1])for(const steer of [0,-1,1]){
   yield;
   let from=a,metres=0;
   const arc=[];
   for(let i=1;i<=3;i++){
    const heading=wrap(a.heading+dir*steer*angle*i/3);
    const b={x:from.x+Math.sin(heading)*dir*step/3,z:from.z+Math.cos(heading)*dir*step/3,heading,dir,motion:true,local:true};
    if(!canDrive(from,b))break;
    metres+=step/3*(weight?weight(from,b):1);
    arc.push(b);from=b;
   }
   if(arc.length!==3)continue;
   const g=a.g+metres*(dir<0?1.7:1)+Math.abs(steer)*.28+(a.dir===dir?0:3);
   let estimate=Infinity;
   for(const q of goals)estimate=Math.min(estimate,gap(from,q)+Math.abs(wrap(from.heading-q.h))*1.7+q.along*.09);
   open.push([g+estimate*2.6,{...from,g,arc,parent:a}]);
  }
 }
 return null;
}

export function autoTravel({simulation,network,clear,hud,notify,arrive,speedLimit,carLanes,footSurface,placeWalk,footPace,surface,entrances,dropoff,cycleExit}){
  let trip=null;
  function stop(reason,detail){
    if(!trip)return;
    trip=null;hud(null);
    if(reason)notify(reason,detail);
  }
  function travelPoints(path,mode,target){
    const points=(mode==='car'&&carLanes?carLanes(path):path).slice(1);
    // A pin can be inside a venue. Cars and bikes stop at the road approach.
    if(mode!=='foot'&&points.length>1&&points.at(-1).way==null&&gap(points.at(-2),target)>(mode==='car'?3:2))points.pop();
    return points;
  }
  function measure(points){
    let remaining=0;
    for(let i=points.length-1;i>=0;i--){
      if(i+1<points.length)remaining+=gap(points[i],points[i+1]);
      points[i]={...points[i],after:remaining};
    }
    return points;
  }
  function preview(p,item,mode,index){
    // A scenery bookmark has a safe arrival, not a verified route to it.
    if(item.scenicView)return {error:'仅观景定位',detail:'请选择「传送」到岸边步道，未核验到岸路线。'};
    const [x,z]=item.coords,target={x,z},range=gap(p,target);
    if(!Number.isFinite(range))return {error:'地点坐标无效'};
    if(range<1.5)return {error:'已经在目的地附近',detail:item.text,here:true};
    const foot=mode==='foot',car=mode==='car';
    // The short straight preview between these ground pins crosses anlan-entry-pool.
    // Withhold only this automatic walk until a detour has been verified.
    if(foot&&p.level===0&&(item.coords[3]??0)===0&&!item.task&&!item.leg&&!item.exact&&!item.doors&&!item.roadPoint&&
       (item.key==='anlanLobby'&&x===872&&z===81.1&&gap(p,{x:840.7,z:72})<=.6||
        item.key==='anlanPorch'&&x===840.7&&z===72&&gap(p,{x:872,z:81.1})<=.6)){
      return {error:'前庭有水池，自动步行路线暂未核验',detail:'请留意来车，手动绕开水池。'};
    }
    const placePath=foot&&!item.task&&!item.leg&&!item.exact&&!item.doors&&!item.roadPoint&&footSurface&&
      placeWalk?.(p,item,footSurface);
    const direct=foot&&range<48||item.exact&&range<12;
    const net=direct||placePath?null:(index??network(mode));
    // The higher cost of campus streets discourages through traffic. It
    // must not move a building's own drop-off point to a parallel road.
    const way=!direct&&car&&(item.roadPoint?.way||item.building&&dropoff?.(item.seed));
    let path=placePath||(way&&net.route(p,{...target,way}));
    if(!path||path.length<2)path=direct?[here(p),target]:net.route(p,target);
    if(!path)path=net.route(p,target,null,45);
    if(car&&!direct&&!path&&!item.roadPoint&&range>130){
      const stop=network(mode).streetPoint?.(x,z);
      if(stop&&stop.gap<Math.min(range*.8,850))path=net.route(p,stop,null,45);
    }
    if(!path&&range<(foot?85:car?14:24))path=[here(p),target];
    if(!path||path.length<2){
      return {error:'未找到连通的路线',detail:foot?'请靠近街道后重试':'请先驶到附近道路，或改为步行'};
    }
    const points=travelPoints(path,mode,target);
    if(item.exact&&points.length&&gap(points.at(-1),target)>.15)points.push({...target,local:true});
    if(!foot&&gap(points.at(-1),target)>Math.max(6,range*.82)){
      if(range>48)return {error:'目的地附近没有可达车道',detail:'建议下车后选择自动步行'};
      // A venue across a forecourt can be closer on foot than the road snap.
      // Check it incrementally like any other leg. A passing vehicle should
      // not prevent starting the trip.
      points.splice(0,points.length,target);
    }
    return {target,points,distance:points.reduce((sum,b,i)=>sum+gap(points[i-1]??p,b),0),away:gap(points.at(-1),target)};
  }
  function start(p,item,mode,index){
    stop();
    const {target,points,error,detail}=preview(p,item,mode,index);
    if(error){notify(error,detail);return false;}
    const pullout=mode==='bike'&&cycleExit?.(p,points.find(q=>gap(p,q)>.94)??points[0],clear);
    trip={item,vehicle:p.vehicle,points:measure(pullout?[pullout,...points]:points),mode,target,at:0,retries:0,blocked:[],still:0,noProgress:0,probe:here(p),check:0,elapsed:0};
    hud(labels[mode],item.text,Math.ceil(points[0].after+gap(p,points[0])));
    return true;
  }
  // Walk forward along the original polyline, without changing it until a
  // collision-free connection has actually been found.
  function* reconnect(t,start,free=clear,weight,quick=false){
    const {points,mode}=t,car=mode==='car',stride=car?4:2.5;
    let a=start,along=0,scan=car?12:7.5,attempts=0;
    for(let i=t.at;i<points.length&&scan<=(car?72:45);i++){
      const b=points[i],len=gap(a,b),last=i===points.length-1;
      while(scan<=along+len||last){
        const f=Math.min(1,(scan-along)/(len||1));
        const spot=f>=1?b:{x:a.x+(b.x-a.x)*f,z:a.z+(b.z-a.z)*f};
        const heading=len?bearing(a,b):0;
        const probe={x:spot.x-.08*Math.sin(heading),z:spot.z-.08*Math.cos(heading)};
        yield;
        if(free(probe,spot)){
          const detour=free(start,spot)?[]:yield* bypass(start,spot,mode,free,quick?48:t.retries>0?1900:800,weight);
          if(detour){
            const suffix=points.slice(i+(f>=1?1:0));
            return [...detour.map(p=>({...p,local:true})),{...spot,local:true},...suffix];
          }
          // A wall can separate both sides of an apparently free waypoint.
          if(++attempts>=2)return null;
        }
        if(last&&f>=1)return null;
        scan+=stride;
        if(scan>(car?72:45))return null;
      }
      along+=len;a=b;
    }
    return null;
  }
  function remember(t,p,next,look){
    // Locate the obstruction, not the player or the far end of this street.
    let l=0,h=look;
    for(let i=0;i<5;i++){
      const mid=(l+h)/2;
      if(clear(p,next,mid))l=mid;else h=mid;
    }
    const f=h/Math.max(.001,gap(p,next));
    const point={x:p.x+f*(next.x-p.x),z:p.z+f*(next.z-p.z)};
    const radius=Math.min(t.mode==='car'?3.2:1.55,h*.8);
    t.blocked=t.blocked.filter(b=>b.until>t.elapsed&&gap(point,b)>radius).slice(-7);
    t.blocked.push({...point,radius,until:t.elapsed+120});
  }
  // A bus or parked car may occupy the final road projection. Try the other
  // side of the pin, but only accept a reachable stop on the roadway.
  function* alternateStop(t,p,net,free,weight){
    if(!net?.onRoad||t.item.exact||t.item.leg)return null;
    const angle=bearing(t.target,p);
    for(const offset of [0,1,-1,2,-2,3,-3,4]){
      const a=angle+offset*Math.PI/4;
      const radius=t.mode==='car'?2.9:2.35;
      const stop={x:t.target.x+Math.sin(a)*radius,z:t.target.z+Math.cos(a)*radius,local:true};
      yield;
      if(t.mode==='car'&&surface&&surface(stop.x,stop.z,a).cost>2)continue;
      if(!net.onRoad(stop.x,stop.z,4.2)||!free({x:stop.x-.06,z:stop.z},stop))continue;
      if(free(p,stop))return [stop];
      const detour=yield* bypass(p,stop,t.mode,free,170,weight);
      if(detour)return [...detour.map(v=>({...v,local:true})),stop];
    }
    // When the destination kerb stays occupied, try another projection of
    // the nearby road. A garage or a booked bay must keep its exact endpoint.
    if(t.mode==='car'&&surface&&net.nearby&&t.elapsed-t.wait>=22){
      const candidates=[];
      for(const {point,s,f} of net.nearby(t.target,null,null,12)){
        candidates.push(point);
        if(!s)continue;
        const A=net.nodes[s.a],B=net.nodes[s.b];
        for(let off=-24;off<=24;off+=2){
          if(!off)continue;
          const w=f+off/s.len;
          if(w>=0&&w<=1)candidates.push({x:A.x+(B.x-A.x)*w,z:A.z+(B.z-A.z)*w});
        }
      }
      candidates.sort((a,b)=>gap(a,t.target)-gap(b,t.target));
      for(const q of candidates){
        yield;
        if(gap(q,t.target)>24||gap(q,t.target)>=gap(p,t.target)-1||gap(p,q)<1.5)continue;
        if(surface(q.x,q.z,bearing(p,q)).cost<=2&&free(p,q))return [{...q,local:true,nearby:true}];
      }
    }
    return null;
  }
  function* recover(t,p,next,look,left){
    // Repeated contact at the same corner warrants a different street, even
    // if the grid keeps proposing the same geometrically valid shortcut.
    const repeat=t.lastContact&&gap(p,t.lastContact)<4&&t.elapsed-t.lastContact.time<24;
    t.contacts=repeat?t.contacts+1:1;
    t.lastContact={...here(p),time:t.elapsed};
    const car=t.mode==='car',foot=t.mode==='foot',waited=t.elapsed-t.wait,net=network(t.mode);
    // Try a nearby opening before taking a shortcut through a low hedge.
    // Do not grant permission to the rest of the road route.
    if(foot&&!next.cross&&!clear(p,next,look)&&clear(p,next,look,true)){
      const opening=yield* reconnect(t,p,clear,null,true);
      if(opening)return opening;
      return [{...next,cross:true},...t.points.slice(t.at+1)];
    }
    const stage=car?recoveryStage(waited):null;
    const {free,weight,crosses}=car?detourProbe(clear,surface,stage.limit):
      {free:foot?(a,b,reach)=>clear(a,b,reach,true):clear};
    // Revalidate the selected path after the multi-frame search. Never carry
    // a permission over to the untouched suffix of the city route.
    function* checked(points){
      if((!car&&!foot)||!points)return points;
      let from=p;
      for(const q of points){
        if(!q.local)break;
        yield;
        if(!free(from,q))return null;
        q.cross=foot||crosses(from,q);
        from=q;
      }
      return points;
    }
    // The gate is a physical opening. If traffic is standing on the
    // centreline, approach another point inside this same trigger.
    const gate=t.item.garage;
    if(car&&gate&&left<24&&gap(p,t.target)<21){
      const spots=[];
      for(const side of [0,-1.8,1.8])for(const depth of [-7,-9.8,-4]){
        const [x,z]=gate.at(side,depth);
        spots.push({x,z,local:true});
      }
      for(const q of spots.sort((a,b)=>gap(a,p)-gap(b,p))){
        yield;
        if(gap(p,q)<.3||!free(p,q))continue;
        const h=bearing(p,q),turn=wrap(gate.yaw-h);
        let safe=true;
        for(let i=0;i<=8;i++){
          const yaw=h+turn*i/8;
          if(!free({x:q.x-.04*Math.sin(yaw),z:q.z-.04*Math.cos(yaw)},q)){safe=false;break;}
          if(Math.cos(gate.yaw-yaw)>.32)break;
        }
        if(safe)return yield* checked([q]);
      }
    }
    if(car&&waited>=15){
      const route=yield* reroute(t,p,next,look,left,net);
      if(route)return route;
      if(waited>=22&&left<90&&entrances&&!t.item.exact&&!t.item.leg){
        for(const other of entrances(t.item)){
          yield;
          if(!other?.coords||other.key===t.item.key)continue;
          const [x,z]=other.coords;
          if(gap(t.target,{x,z})>220)continue;
          const otherRoute=yield* reroute(t,p,next,look,left,net,{x,z});
          if(!otherRoute)continue;
          t.item=other;t.target={x,z};
          notify('原入口受阻，改走附近入口',other.text);
          return otherRoute;
        }
      }
      if(waited>=22&&left<32&&gap(p,t.target)<32){
        const parking=yield* checked(yield* alternateStop(t,p,net,free,weight));
        if(parking)return parking;
      }
    }
    if(car){
      const lane=yield* checked(yield* passQueue(t,p,free,weight));
      if(lane)return lane;
      if(waited>=10){
        const detour=yield* checked(yield* reconnect(t,p,free,weight,true));
        if(detour)return detour;
      }
      const arc=yield* maneuver(t,p,free,weight);
      const route=yield* checked(arc);
      if(route)return route;
    }
    // A road centreline can end on the far side of several dividers. Find
    // an opening across the entire block before chasing intermediate pins.
    // The cheap geometry pass never authorizes movement. Recheck each leg
    // against live vehicles, temporary closures, gates and the player's car.
    if(foot&&footSurface&&gap(p,t.target)<54&&!t.item.doors){
      const path=yield* bypass(p,t.target,'foot',footSurface,2800);
      if(path){
        const route=yield* checked([...path,t.target].map(q=>({...q,local:true})));
        if(route)return route;
      }
    }
    // The next two road projections may both lie in a queue. On the final
    // walk, search for the actual door instead of repeatedly rejoining there.
    if(foot&&t.item.doors&&gap(p,t.target)<50){
      for(const goal of t.item.doors){
        if(!free({x:goal.x-.06,z:goal.z},goal))continue;
        const detour=yield* bypass(p,goal,'foot',free,t.retries?4200:1400);
        if(!detour)continue;
        const route=yield* checked([...detour,goal].map(q=>({...q,local:true})));
        if(!route)continue;
        t.target=goal;
        return route;
      }
    }
    if(t.contacts<=2||t.retries>0){
      const local=yield* checked(yield* reconnect(t,p,free,weight));
      if(local)return local;
    }
    if(t.mode!=='foot'&&left<15&&gap(p,t.target)<15&&waited>=(car?15:3)&&(!car||waited<22)){
      const parking=yield* checked(yield* alternateStop(t,p,net,free,weight));
      if(parking)return parking;
    }
    if(car)return null;
    return yield* reroute(t,p,next,look,left,net);
  }
  function* reroute(t,p,next,look,left,net,target=t.target){
    hud('重新规划路线',t.item.text,Math.ceil(left));
    yield;
    const other=target!==t.target;
    if(!other)remember(t,p,next,look);
    if(!net?.plan)return null;
    const link=(a,b)=>{
      const x=b.x-a.x,z=b.z-a.z,len2=x*x+z*z;
      for(const o of t.blocked){
        const dx=o.x-a.x,dz=o.z-a.z;
        const f=Math.max(0,Math.min(1,(dx*x+dz*z)/(len2||1)));
        if((dx-f*x)**2+(dz-f*z)**2<o.radius**2)return false;
      }
      return true;
    };
    for(const reach of [8,45]){
      const path=yield* net.plan({...p,vehicle:t.vehicle},target,null,reach,link);
      if(!path||path.length<2)continue;
      const points=travelPoints(path,t.mode,target);
      if(t.item.exact&&points.length&&gap(points.at(-1),target)>.15)points.push({...target,local:true});
      if(!points.length||gap(points.at(-1),target)>(other?25:Math.max(5,gap(t.points.at(-1),target)+2)))continue;
      // Let a queue clear before committing to a long one-way loop.
      const distance=points.reduce((n,b,i)=>n+gap(i?points[i-1]:p,b),0);
      // A short queue near an entrance can mask an entire one-way edge.
      // A closure there must not turn the final block into a multi-km tour.
      if(other?distance>400:distance>left*1.5+55&&(t.elapsed-t.wait<8||distance>left*2.4+310))continue;
      if(!clear(p,points[0],look))continue;
      return points;
    }
    return null;
  }
  function tick(p,dt){
    if(!trip||!(dt>0))return null;
    const t=trip,{mode,points}=t,car=mode==='car',foot=mode==='foot';
    const close=t.item.exact&&t.at===points.length-1?.24:car?1.45:foot?.58:.94;
    t.elapsed+=dt;
    while(t.at<points.length-1&&gap(p,points[t.at])<(points[t.at].motion?.0001:points[t.at].local ? .22 : close))t.at++;
    const next=points[t.at],d=gap(p,next),left=d+next.after;
    if(t.at===points.length-1&&d<(t.item.exact?.24:close)&&(!next.motion||d<.08)){
      const away=Math.round(gap(p,t.target));
      stop();arrive(t.item,away,mode);return null;
    }
    // A signal is temporary. Waiting must not start the obstacle search
    // or consume the no-progress timeout, even for a full pedestrian phase.
    function exitAt(distance){
      let a=p;
      for(let j=t.at;j<points.length;j++){
        const b=points[j],span=gap(a,b);
        if(span>distance)return {x:a.x+(b.x-a.x)*distance/span,z:a.z+(b.z-a.z)*distance/span};
        distance-=span;a=b;
      }
      return a;
    }
    let permitted=foot?Infinity:(speedLimit?.(p,exitAt)??Infinity);
    if(permitted<.16){
      t.wait=0;t.still=0;t.noProgress=0;t.search=null;t.probe=here(p);t.check=0;
      hud('路口等候放行',t.item.text,Math.ceil(left));
      return {heading:p.bodyYaw,speed:0,steer:0};
    }
    // Replan before a measured queue. A temporary signal or small saving
    // must not make the controller change streets back and forth.
    if(car&&simulation&&!next.local&&!t.wait&&!t.search&&left>90&&t.elapsed>=(t.poll??1)){
      t.poll=t.elapsed+5;
      const old=points.slice(t.at);
      if(old.slice(0,14).some(q=>q.segment&&simulation.queue(q.segment,q.from)>.75)){
        const fresh=preview(p,t.item,mode);
        if(fresh.points&&fresh.distance<=left*2.4+310&&simulation.estimate([p,...fresh.points]).seconds+6<simulation.estimate([p,...old]).seconds&&clear(p,fresh.points[0],6)){
          t.points=measure(fresh.points);t.at=0;t.check=t.still=t.noProgress=0;t.poll=t.elapsed+16;
          hud('已绕开缓行路段',t.item.text,Math.ceil(fresh.distance));return null;
        }
      }
    }
    const look=Math.min(d,car?5:2.5);
    if(gap(p,t.probe)>.35){t.probe=here(p);t.still=0;}
    else if(!t.wait&&!t.search)t.still+=dt;
    // Measure actual progress towards the current waypoint. Steering against
    // a corner can move the body without bringing it closer to its goal.
    if(t.track!==next||d<t.best-.22){t.track=next;t.best=d;t.still=0;t.noProgress=0;}
    else if(!t.wait&&!t.search)t.noProgress+=dt;
    const stuck=t.still>(car?2.9:1.6)||t.noProgress>(car?4.4:2.8);
    if(t.elapsed>=t.check){
      t.check=t.elapsed+.13;
      const blocked=!clear(p,next,look,!!next.cross);
      if(next.motion&&t.wait&&!blocked)t.noProgress=0;
      if(blocked||stuck){
        if(!t.wait){
          t.wait=t.elapsed;t.retryAt=t.elapsed+(car?3:.45);
          hud('等待通行',t.item.text,Math.ceil(left));
        }
      }else if(t.wait){
        // Moving traffic cleared while we waited or searched.
        t.wait=0;t.search=null;t.retries=0;t.still=0;t.noProgress=0;
      }
    }
    if(t.wait){
      const stage=car?recoveryStage(t.elapsed-t.wait):null;
      if(t.elapsed<t.retryAt)return null;
      // A large unfinished search must not tie up the controller beyond
      // its stage, especially on low frame rates in a busy intersection.
      if(car&&t.search&&t.elapsed-t.wait>=t.searchDeadline)t.search=null;
      if(!t.search){
        t.searchDeadline=car&&stage.next===Infinity&&t.elapsed-t.wait<22&&left<90&&!t.item.leg&&!t.item.exact?22:stage?.next;
        t.search=recover(t,{...here(p),bodyYaw:p.bodyYaw,heading:p.bodyYaw},next,look,left);
        hud(stage?.label??'正在绕行',t.item.text,Math.ceil(left));
      }
      const until=performance.now()+2;
      do{
        const result=t.search.next();
        if(!result.done)continue;
        t.search=null;
        if(result.value){
          t.points=measure(result.value);t.at=0;t.wait=0;t.still=0;t.noProgress=0;
          t.probe=here(p);t.retries=0;t.check=0;
        }else{
          // Keep the trip and the original route. Even during the retry
          // cooldown, check frequently for an opening in moving traffic.
          t.retries=Math.min(3,t.retries+1);
          t.retryAt=Math.min(t.elapsed+2**t.retries,car?t.wait+t.searchDeadline:Infinity);
          t.still=0;t.noProgress=0;
          hud('道路受阻，自动重试',t.item.text,Math.ceil(left));
        }
        return null;
      }while(performance.now()<until);
      return null;
    }
    const ground=car&&surface?.(p.x,p.z,p.bodyYaw);
    if(ground)permitted=Math.min(permitted,ground.auto??Infinity);
    const status=next.nearby?'驶向附近停车点':car&&next.local&&ground?.cost>=5?'低速借道 · '+ground.label:null;
    if(next.motion){
      const speed=Math.min(permitted,d/dt,next.dock?1.3:next.dir<0?2.1:4.5);
      const heading=wrap(bearing(p,next)+(next.dir<0?Math.PI:0));
      hud(next.dock?'移出车位':next.dir<0?'倒车调整':status??'绕行中',t.item.text,Math.ceil(left));
      return {heading,speed:next.dir*speed,steer:Math.max(-1,Math.min(1,wrap(heading-p.bodyYaw)*next.dir*5))};
    }
    const yaw=bearing(p,next),delta=wrap(yaw-p.bodyYaw),limit=(car?1.4:foot?5:2.45)*dt;
    const heading=wrap(p.bodyYaw+Math.max(-limit,Math.min(limit,delta)));
    const corner=points[t.at+1]&&Math.abs(wrap(bearing(next,points[t.at+1])-yaw))>.46;
    const roadSpeed=next.segment?.limit??12,grade=Math.abs(next.segment?.grade??0),wet=simulation?.wet??0;
    const cruise=car?Math.min(12,roadSpeed)*(1-.15*wet)/(1+grade*1.35):foot?3.45*(footPace?.(p.x,p.z)??1):p.electric?6.8:5.45;
    const desired=Math.min(permitted,cruise,Math.sqrt(2*(car?4-wet:3)*left),corner?Math.sqrt(5*d):Infinity);
    const speed=Math.min(Math.max(0,p.speed)+(car?3.2:5)*dt,desired)*Math.max(0,Math.cos(delta));
    // Pivot before pulling away from a wall; a wide arc would cut across it.
    const step=next.local&&Math.abs(delta)>.36?0:Math.min(speed*dt,d);

    hud(status??labels[mode],t.item.text,Math.ceil(left));
    return {heading,speed:step/dt||0,steer:Math.max(-1,Math.min(1,delta*1.5))};
  }
  function draw(ctx,p,x,z,scale){
    if(!trip)return;
    ctx.save();ctx.beginPath();
    ctx.moveTo(98+(p.x-x)*scale,98+(p.z-z)*scale);
    for(let i=trip.at;i<trip.points.length;i++){
      const v=trip.points[i];ctx.lineTo(98+(v.x-x)*scale,98+(v.z-z)*scale);
    }
    ctx.lineCap='round';ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#143d37';ctx.stroke();
    ctx.lineWidth=2;ctx.strokeStyle='#80ffe2';ctx.stroke();ctx.restore();
  }
  return {preview,start,stop,tick,draw,
   get crossingBeds(){return !!trip?.points[trip.at]?.cross;},
   get course(){return trip&&{points:trip.points,at:trip.at,title:trip.item.text};},
   get destination(){return trip?.item;},get active(){return !!trip;},get mode(){return trip?.mode;}};
}
