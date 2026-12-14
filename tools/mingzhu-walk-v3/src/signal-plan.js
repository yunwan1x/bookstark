// A plan starts with the pedestrian phase. The next plan is fixed before
// displaying a countdown across a boundary. No phase depends on render LOD.
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const mod=(t,n)=>(t%n+n)%n;
const through='straight';
export function trafficPeriod(minute){
  return minute>=1380||minute<360?'night':
    minute>=420&&minute<540||minute>=1020&&minute<1140?'rush':'day';
}
export function signalProgram(spec,period,load=[0,0]){
  const night=period==='night',rush=period==='rush';
  const split=spec.split.map(b=>b&&!night),right=spec.right.map(b=>b&&!night);
  const walk=spec.walk,clear=3;
  const leftTime=rush?10:8,rightTime=6;
  const fixed=walk+clear+10+split.filter(Boolean).length*(leftTime+5)+right.filter(Boolean).length*(rightTime+5);
  const total=Math.max(fixed+20,spec.major?(night?62:rush?100:94):(night?49:rush?78:72));
  const spare=total-fixed;
  const pressure=clamp((load[spec.primary]-load[1-spec.primary])*2,-6,6);
  const main=clamp(Math.round(spare*spec.share+pressure),10,spare-10);
  let start=walk+clear;
  function window(duration){
    const interval=[start,start+duration];start+=duration+5;return interval;
  }
  const bands=[];
  for(const axis of [spec.primary,1-spec.primary]){
    const straight=window(axis===spec.primary?main:spare-main);
    bands[axis]={straight,left:split[axis]?window(leftTime):straight,right:right[axis]?window(rightTime):straight};
  }
  return {period,walk,total,bands,demand:clamp(load[0]-load[1],-3,3)};
}
export function signalClock(spec,minute,queue){
  let current,next,origin,cycle;
  function plan(){
    return signalProgram(spec,trafficPeriod(minute()),queue());
  }
  function frame(t){
    if(!current||t<origin||t-origin>240){
      current=plan();next=current;
      cycle=Math.floor((t+spec.offset)/current.total);
      origin=t-mod(t+spec.offset,current.total);
    }
    while(t>=origin+current.total){
      origin+=current.total;cycle++;current=next;next=plan();
    }
    return {current,next,cycle,elapsed:t-origin};
  }
  function read(t,axis,dir=through){
    const {current,next,elapsed}=frame(t),clock=Math.floor(elapsed);
    const [start,stop]=current.bands[axis][dir];
    const state=clock<start?0:clock<stop?2:clock<stop+3?1:0;
    const end=clock<start?start:state===2?stop:state===1?stop+3:current.total+next.bands[axis][dir][0];
    return {state,seconds:end-clock,age:elapsed-start,pedestrian:elapsed<current.walk};
  }
  function pedestrian(t){
    const {current,elapsed}=frame(t),walk=elapsed<current.walk;
    return {walk,flashing:walk&&elapsed>=current.walk-3,seconds:(walk?current.walk:current.total)-Math.floor(elapsed)};
  }
  // Preserve already announced phases on a local walk checkpoint. Rebuild
  // using validated demand and period rather than trusting stored bands.
  function snapshot(t){
    const f=frame(t);
    return [Math.floor(f.elapsed),f.cycle,current.period,current.demand,next.period,next.demand];
  }
  function restore(t,data){
    if(!Array.isArray(data)||data.length!==6)return false;
    const [elapsed,index,a,q,b,r]=data;
    if(!Number.isSafeInteger(index)||!Number.isInteger(elapsed)||elapsed<0||
      ![a,b].every(p=>['day','night','rush'].includes(p))||
      ![q,r].every(v=>Number.isFinite(v)&&Math.abs(v)<=3))return false;
    const saved=signalProgram(spec,a,[q,0]);
    if(elapsed>=saved.total)return false;
    current=saved;next=signalProgram(spec,b,[r,0]);
    cycle=index;origin=Math.floor(t)-elapsed;
    return true;
  }
  return {frame,read,pedestrian,spec,snapshot,restore};
}

// Use the incoming segment nearest the stop line for both queue measurements
// and lane choice. Explicit OSM turns always take precedence over inference.
export function coordinateSignals(sites,{minute,nav,simulation}){
  const groups=new Map();
  for(const site of sites){
    const width=[0,0],split=[false,false],right=[false,false];
    let walk=8;
    for(const arm of site.arms){
      const axis=arm.axis;
      width[axis]=Math.max(width[axis],arm.inbound);
      if(arm.paint&1)walk=Math.max(walk,Math.ceil((arm.width+1.8)/1.22+3));
      if(arm.laneCount>=2&&arm.exits.has('left')&&arm.lanes.includes('left'))split[axis]=true;
      if(arm.laneCount>=4&&arm.lanes.includes('right')&&arm.cycleTrack)right[axis]=true;
      if(!nav||!arm.way)continue;
      const incoming=nav.nearby({x:arm.x,z:arm.z,level:0},s=>s.way===arm.way);
      for(const {s,gap} of incoming){
        if(gap>arm.width*.5+1)continue;
        const a=nav.nodes[s.a],b=nav.nodes[s.b];
        const cos=((b.x-a.x)*arm.sn+(b.z-a.z)*arm.cs)/s.len;
        const from=cos<0?s.a:s.b;
        if(Math.abs(cos)<.89||!(cos<0?s.forward:s.backward))continue;
        arm.incoming={s,from};
        (s.approaches??={})[from]=arm.lanes;
        break;
      }
    }
    if(site.fixture){
      // Original single circular heads have no protected-turn channel.
      split.fill(false);right.fill(false);
    }
    const primary=width[1]>width[0]?1:0;
    const focus=site.arms.find(a=>a.axis===primary);
    const share=clamp(width[primary]/(width[0]+width[1]),.5,.63);
    site.spec={primary,share,walk,split,right,major:width[primary]>=5.5,offset:0};
    const name=focus.roadName;
    if(!groups.has(name))groups.set(name,[]);
    groups.get(name).push(site);
  }
  // Coordinate consecutive intersections on a named corridor, breaking at
  // large gaps and sharp turns instead of linking remote streets by name.
  for(const [name,group] of groups){
    const base=group[0],first=base.arms.find(a=>a.roadName===name);
    const factor=Math.abs(first.sn)>Math.abs(first.cs)?Math.sign(first.sn):Math.sign(first.cs);
    const projection=s=>factor*(s.x*first.sn+s.z*first.cs);
    group.sort((a,b)=>projection(a)-projection(b));
    let run=[];
    const finish=()=>{
      if(!run.length)return;
      const major=run.some(s=>s.spec.major);
      const walk=Math.max(...run.map(s=>s.spec.walk));
      let distance=0;
      const seed=Math.round(Math.abs(run[0].x*.113+run[0].z*.07))%47;
      for(const [i,site] of run.entries()){
        const arm=site.arms.find(a=>a.roadName===name);
        const speed=clamp(arm.speed|| (major?48:34),22,66);
        if(i)distance+=Math.hypot(site.x-run[i-1].x,site.z-run[i-1].z)*3.6/speed;
        site.offset=seed-Math.round(distance);
        Object.assign(site.spec,{walk,major,offset:site.offset,corridor:name,coordinated:run.length>1});
        site.clock=signalClock(site.spec,minute,()=>{
          const load=[0,0];
          for(const a of site.arms)if(a.incoming)load[a.axis]+=simulation.queue(a.incoming.s,a.incoming.from);
          return load;
        });
      }
    };
    for(const site of group){
      const prev=run.at(-1);
      if(prev){
        const d=Math.hypot(site.x-prev.x,site.z-prev.z);
        if(d>1350||projection(site)-projection(prev)<d*.77){finish();run=[];}
      }
      run.push(site);
    }
    finish();
  }
}

// Inspect the route beyond this intersection, not merely the vehicle yaw
// while braking. A parked vehicle or a fixed route can fall back to its lane.
export function intendedTurn(arm,pose){
  if(pose.cycling)return through;
  if(arm.exits.size===1)return arm.exits.keys().next().value;
  if(arm.exits.has(pose.movement))return pose.movement;
  const exit=pose.exitAt?.(Math.hypot(pose.x-arm.cx,pose.z-arm.cz)+18)??pose.exitPoint;
  if(exit&&Math.hypot(exit.x-arm.cx,exit.z-arm.cz)>5){
    const p=exit;
    const angle=Math.atan2(p.x-arm.cx,p.z-arm.cz)-arm.yaw-Math.PI;
    const bend=Math.atan2(Math.sin(angle),Math.cos(angle));
    const dir=Math.abs(bend)<.66?through:bend>0?'left':'right';
    if(arm.exits.has(dir))return dir;
  }
  const u=(pose.x-arm.x)*arm.cs-(pose.z-arm.z)*arm.sn;
  const i=clamp(Math.floor((u/arm.inbound+.5)*arm.lanes.length),0,arm.lanes.length-1);
  const lane=arm.lanes[i];
  return lane==='reverse'?'left':lane==='left'||lane==='right'?lane:through;
}
