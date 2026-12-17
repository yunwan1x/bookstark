import {streetNavigation} from '../../roads/street-navigation.js';

const bridges=new Set(['303060429','290510412']); // The two mapped Feicui Road bridge carriageways.
const busStopWays=[
  ['5120240723','526554834'], // 兴泰广场 near Tushuguan metro
  ['5120239852','526554799'], // 祁怀路口
  ['5120239853','526554801'], // 兴泰广场, northbound
  ['5120239889','115320975'], // 合肥广电中心
  ['5120239890','922874531'], // 合肥大剧院
  ['5195042352','536212430'], // 天鹅湖大酒店
];
const sectors=[
  ['祁门路',[[-1007,-3326,'526554834'],[-513,-3326,'526554799']]],
  ['湖西',[[-1100,-3490,'526554801'],[-835,-3910,'115320975'],[-900,-3960,'89635709'],[-1144,-3505,'303060221']]],
  ['市民广场',[[-345,-3930,'922874532'],[116,-4156,'536212367'],[30,-4455,'536212384'],[-95,-4165,'536212415']]],
  ['花亭湖路',[[635,-3688,'928930263'],[752,-3760,'306642694'],[820,-3958,'115307322'],[483,-3825,'swan-road-290517740-0']]],
  ['潜山路',[[444,-4186,'swan-road-115306296-0'],[949,-4478,'115306523'],[758,-4100,'306642694'],[842,-3958,'115307322']]],
];
const span=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const wrap=(value,total)=>(value%total+total)%total;
const mix=(a,b,f)=>a+(b-a)*f;
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);

export function laneCourse(points){
  const lengths=[0];
  for(let i=1;i<points.length;i++)lengths.push(lengths[i-1]+span(points[i-1],points[i]));
  const total=lengths.at(-1);
  function point(distance){
    const d=wrap(distance,total);let lo=0,hi=lengths.length-1;
    while(lo+1<hi){const m=(lo+hi)>>1;if(lengths[m]<=d)lo=m;else hi=m;}
    const a=points[lo],b=points[hi],f=(d-lengths[lo])/(lengths[hi]-lengths[lo]||1);
    const turn=(d-lengths[lo]<7?a.turn:0)||(lengths[hi]-d<8?b.turn:0)||0;
    return {x:mix(a.x,b.x,f),z:mix(a.z,b.z,f),bridge:Boolean(b.bridge),turn};
  }
  function at(distance){
    const p=point(distance),a=point(distance-1.1),b=point(distance+1.1);
    p.heading=bearing(a,b);return p;
  }
  const stops=points.slice(0,-1).flatMap((p,i)=>p.stop===undefined?[]:[{...p,d:lengths[i],yaw:at(lengths[i]).heading}]);
  return {at,total,stops,points};
}

export function laneLoop(nav,anchors,details,withStops,bridgeWays=bridges){
  const centres=[];
  for(const [i,a] of anchors.entries()){
    const leg=nav.route(a,anchors[(i+1)%anchors.length]);
    if(!leg||leg.length<2)return null;
    centres.push(...leg.slice(0,-1).map((p,j)=>withStops&&j===0?{...p,stop:i}:p));
  }
  const offsets=centres.map((c,i)=>{
    const old=centres.at(i-1),next=centres[(i+1)%centres.length];
    const first=bearing(old,c),second=bearing(c,next);
    const bend=Math.atan2(Math.sin(second-first),Math.cos(second-first));
    const yaw=first+bend*.5,side=Math.min(1.66,(Number(details[c.way]?.width)||6)*.225);
    return {x:c.x-Math.cos(yaw)*side,z:c.z+Math.sin(yaw)*side,stop:c.stop,
      bridge:bridgeWays.has(c.way),turn:Math.abs(bend)};
  });
  const rounded=[];
  for(const [i,p] of offsets.entries()){
    const a=offsets.at(i-1),b=offsets[(i+1)%offsets.length],prev=span(a,p),next=span(p,b);
    const shorten=Math.min(5.8,prev*.27,next*.27);
    if(p.stop!==undefined||p.turn<.16||shorten<.28){rounded.push(p);continue;}
    const entry={x:mix(p.x,a.x,shorten/prev),z:mix(p.z,a.z,shorten/prev)};
    const exit={x:mix(p.x,b.x,shorten/next),z:mix(p.z,b.z,shorten/next)};
    for(let j=0;j<=6;j++){
      const t=j/6,s=1-t;
      rounded.push({x:s*s*entry.x+2*s*t*p.x+t*t*exit.x,z:s*s*entry.z+2*s*t*p.z+t*t*exit.z,turn:p.turn,bridge:p.bridge});
    }
  }
  return laneCourse([...rounded,rounded[0]]);
}

export function swanMobility(roads,details,street){
  const nav=streetNavigation(roads,details,bridges);
  const busAnchors=busStopWays.map(([id,way])=>{
    const row=street.busStops.find(p=>p[4]===id);
    return row&&{x:row[0],z:row[1],name:row[3],way,id};
  });
  const course=busAnchors.every(Boolean)&&laneLoop(nav,busAnchors,details,true);
  let bus;
  if(course){
    course.stops.sort((a,b)=>a.stop-b.stop);
    const stops=course.stops.map((p,i)=>{
      const {name,id,x,z}=busAnchors[i],c=Math.cos(p.yaw),s=Math.sin(p.yaw);
      // Some mapped stop nodes sit in the carriageway. Put their waiting area behind the curb.
      const curb=Math.max(3.3,Math.min(6.2,-((x-p.x)*c-(z-p.z)*s)));
      return {...p,name,id,px:p.x-c*curb+s*2.30,pz:p.z+s*curb+c*2.30};
    });
    bus={name:'湖区接驳',prefix:'swanBus',destinations:'祁门路　天鹅湖　市民广场',course,stops};
  }
  const routes=sectors.flatMap(([name,anchors])=>{
    const loop=laneLoop(nav,anchors.map(([x,z,way])=>({x,z,way})),details,false);
    return loop&&loop.total>250?[{name,course:loop}]:[];
  });
  return {bus,routes};
}
