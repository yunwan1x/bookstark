import {laneShift} from '../roads/street-navigation.js';
// Build turns lazily from the same directed roads as the driving navigator.
// A route is a moving window of metres, independent of the traffic clock.
// Look-ahead for braking and turn signals must never roll a new route.
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const delta=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a,b,t)=>({x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t});
const minor=s=>/^(service|living_street|residential)$/.test(s.type);

export function roamingTraffic(nav,{simulation,width,bridges,inside,distribute,allowRoad,minWidth=3.4,random=Math.random}){
  const {nodes,nearby}=nav,cache=new Map();
  function edge(s,from){
    let pair=cache.get(s);
    if(!pair)cache.set(s,pair=[]);
    const side=+(from===s.b);
    if(pair[side])return pair[side];
    const to=side?s.a:s.b,a=nodes[from],b=nodes[to],w=width(s);
    const legal=w>=minWidth&&inside(b.x,b.z)&&(!allowRoad||allowRoad(s));
    return pair[side]={from,to,s,w,heading:bearing(a,b),live:legal?undefined:false};
  }
  function exits(e){
    if(!e.out)e.out=nodes[e.to].edges.filter(([id])=>id!==e.from)
      .map(([,s])=>edge(s,e.to)).filter(t=>Math.abs(delta(e.heading,t.heading))<2.48);
    return e.out;
  }
  // Prove that a directed edge can reach a circuit without reversing.
  // Iterative traversal avoids deep recursion on long chains of street points.
  function viable(start){
    if(start.live!==undefined)return start.live;
    const stack=[start];start.open=true;
    while(stack.length){
      const last=stack.at(-1),next=exits(last).find(t=>t.live!==false);
      if(!next){last.live=last.open=false;stack.pop();continue;}
      if(next.open||next.live){
        for(const t of stack){t.live=true;t.open=false;}
        break;
      }
      next.open=true;stack.push(next);
    }
    return start.live;
  }
  function join(p){
    const options=[];
    for(const {s,gap,f} of nearby(p)){
      if(gap>Math.max(7,width(s)*.65+1.6))continue;
      for(const from of [s.forward?s.a:null,s.backward?s.b:null]){
        if(from===null)continue;
        const e=edge(s,from),angle=Math.abs(delta(p.heading,e.heading));
        if(angle>1.18||!viable(e))continue;
        const run=(from===s.a?1-f:f)*s.len;
        options.push({e,cost:angle*10+gap+(run<.4?2:0)});
      }
    }
    return options.sort((a,b)=>a.cost-b.cost)[0]?.e;
  }
  function create(p,bus=false,duty){
    let current=join(p);
    if(!current)return;
    let goal,remaining=0,change;
    function blend(d){
      if(!change)return 0;
      const f=Math.max(0,Math.min(1,(d-change.begin)/change.length));
      return change.start+(change.end-change.start)*f*f*(3-2*f);
    }
    const recent=[],path=[{...p,at:0}],lane=p.fleetLane??random();
    function pick(){
      const here=nodes[current.to];
      if(remaining<=0||distance(here,goal)<200){
        // A random point on the packaged city map guides the next few km.
        goal=simulation?.destination(random,duty)??nodes[Math.floor(random()*nodes.length)];remaining=1700+random()*4400;
      }
      const aim=bearing(here,goal);
      let best=-Infinity,choice;
      for(const t of exits(current)){
        if(!viable(t))continue;
        const turn=Math.abs(delta(current.heading,t.heading));
        const staying=p.fleetLane!==undefined&&t.s.name===current.s.name&&turn<.82;
        const score=(staying?3.8:0)+1.65*Math.cos(t.heading-aim)-.53*turn-(minor(t.s)?1.55:0)
          -(recent.includes(t.to)?9:0)+2.6*random()-(simulation?.queue(t.s,t.from)??0);
        const weight=duty?.trailer?score-(minor(t.s)?14:0)-turn*3.3-(t.w<6?3:0):score;
        if(weight>best){best=weight;choice=t;}
      }
      recent.push(current.from);if(recent.length>96)recent.shift();
      remaining-=choice.s.len;
      return choice;
    }
    const offset=(e,alt=false,movement='through')=>laneShift(e.s,e.from,lane,alt,bus,movement);
    const changeBy=e=>e.s.passable?offset(e,true)-offset(e):0;
    function vertex(){
      const prev=current,next=pick(),a=nodes[current.to];
      const bend=delta(prev.heading,next.heading),yaw=prev.heading+bend*.5;
      const movement=Math.abs(bend)>2.5?'reverse':Math.abs(bend)<.55?'through':bend>0?'left':'right';
      const shift=(offset(prev,false,movement)+offset(next))*.5;
      const deltaLane=(changeBy(prev)+changeBy(next))*.5;
      current=next;
      return {x:a.x-Math.cos(yaw)*shift,z:a.z+Math.sin(yaw)*shift,
        // Alternate lane centre at each vertex. Both choices converge when
        // the next section narrows. The underlying itinerary never changes.
        altX:-Math.cos(yaw)*deltaLane,altZ:Math.sin(yaw)*deltaLane,
        multi:prev.s.passable&&next.s.passable&&prev.s.way===next.s.way&&Math.abs(bend)<.1&&a.edges.length===1,
        bridge:bridges.has(prev.s.way)||bridges.has(next.s.way),width:prev.w,limit:prev.s.limit,name:prev.s.name,way:prev.s.way};
    }
    function append(point,meta){
      const last=path.at(-1),step=distance(last,point);
      if(step>.035)path.push({...meta,...point,at:last.at+step});
    }
    let a=p,b=vertex();
    // The initial position is the actual lane position of the vehicle.
    for(let i=0;i<5&&distance(p,b)<3;i++)b=vertex();
    function extend(){
      const c=vertex(),before=distance(a,b),after=distance(b,c);
      const trim=Math.min(duty?.trailer?13:6,before*.42,after*.42);
      if(trim>.22&&Math.abs(delta(bearing(a,b),bearing(b,c)))>.075){
        const u=mix(b,a,trim/before),v=mix(b,c,trim/after);
        append(u,b);
        for(let i=1;i<=6;i++){
          const t=i/6;
          append(mix(mix(u,b,t),mix(b,v,t),t),b);
        }
      }else append(b,b);
      a=b;b=c;
    }
    function sample(d){
      let low=0,high=path.length-1;
      while(high-low>1){const mid=(low+high)>>1;if(path[mid].at<=d)low=mid;else high=mid;}
      const u=path[low],v=path[high];
      const q={...v,...mix(u,v,Math.max(0,(d-u.at)/(v.at-u.at)))};
      if(q.altX||q.altZ){
        const f=Math.min(1,Math.max(0,(d-u.at)/(v.at-u.at)));
        const x=(u.altX??0)*(1-f)+v.altX*f,z=(u.altZ??0)*(1-f)+v.altZ*f;
        q.x+=x*blend(d);q.z+=z*blend(d);q.altX=x;q.altZ=z;
      }
      return distribute?.(q,lane)??q;
    }
    function at(d){
      d=Math.max(0,d);
      while(path.at(-1).at<d+112)extend();
      if(path.length>120&&path[60].at<d-45)path.splice(0,60);
      const q=sample(d),before=sample(Math.max(0,d-1.6)),after=sample(d+1.6);
      const yaw=bearing(before,after),heading=d<5?p.heading+delta(p.heading,yaw)*d/5:yaw;
      const turn=Math.abs(delta(heading,bearing(after,sample(d+7))));
      return {...q,heading,turn,bend:turn,visible:true};
    }
    // Change only on a continuous, straight, one-way section. Probe the blind
    // spot and closing rear traffic before signalling and beginning to merge.
    function pass(d,old,others,clear){
      if(!old.multi||old.bridge||old.turn>.06||change&&d<change.begin+change.length+28)return 0;
      const s=Math.sin(old.heading),c=Math.cos(old.heading);
      const start=blend(d),end=1-start,side=(old.altX*c-old.altZ*s)*(end-start);
      if(Math.abs(side)<2.83||Math.abs(side)>4.2)return 0;
      let lead=false;
      for(const p of others){
        if(Math.abs(old.y-p.y)>1.8)continue;
        const dx=p.x-old.x,dz=p.z-old.z,run=dx*s+dz*c,across=dx*c-dz*s;
        if(Math.abs(across)<1.48&&run>9&&run<29&&Math.cos(p.heading-old.heading)>.93&&
           old.speed>(p.speed??0)+1.3)lead=true;
        if(Math.abs(across-side)<2.55&&run>-Math.max(12,((p.speed??0)-old.speed)*3+8)&&run<33)return 0;
      }
      if(!lead)return 0;
      const begin=d+Math.max(2,old.speed*.58),length=Math.max(15+old.speed*.69,Math.abs(side)*5.7);
      for(let r=d;r<begin+length+10;r+=2.25){
        const p=at(r);
        if(!p.multi||p.bridge||p.way!==old.way||Math.abs(delta(old.heading,p.heading))>.085||
          !clear({...old,x:p.x+p.altX*(end-start),z:p.z+p.altZ*(end-start)}))return 0;
      }
      change={start,end,begin,length,side:Math.sign(side)};
      return change.side;
    }
    function changing(d){return change&&d<change.begin+change.length?change.side:0;}
    return {at,pass,changing,total:Infinity,
      preview:d=>d<=path.at(-1).at?sample(d):null};
  }
  return {create};
}
