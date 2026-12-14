const pickups=[
  ['taxiMingzhu','明珠广场站',306,251,'1209430389',1],
  ['taxiRunyuan','华地润园南门',620,-31,'88779522',-1,2.67],
  ['taxiMall','正大广场北侧',184,-384,'739699331',1],
  ['taxiArena','奥体中心东侧',443,-1969,'290630475',1],
  ['taxiSams','山姆经开店南侧',1202,257,'1209430389',1],
  ['taxiOufeng','欧风街北海路',159,-47,'88779522',-1],
  ['taxiCulture','安徽文化博物园西侧',-754.2,-2639.3,'318704721',1],
  ['taxiSwan','天鹅湖站祁门路',54,-3321,'513484706',1],
  ['taxiFeicui','翡翠公园站',-2904.6,-388.1,'1254877121',1],
  ['taxiQingyuan','安徽大学磬苑南侧',-3353.6,2173.2,'feicui-road-324909396-0',1],
  ['taxiNanyan','南艳湖西门',2719.6,1900.8,'nanyan-road-1305650558-0',1],
  ['taxiLuogang','骆岗公园庐州大道侧',7090,-925,'873176114',1],
  ['taxiSouth','合肥南站 P4 网约车区',6530,-2050,'1182468552',-1],
  ['taxiLeijie','罍街南区水阳江路',6098,-4415,'92356541',1],
  ['taxiZoo','合肥野生动物园东门',-4966,-5865,'512320975',1],
  ['taxiOldTown','淮河路步行街东口',6748,-9437,'123094835',1],
];

export const taxiFare=metres=>Math.min(89,8+Math.ceil(metres*.0025));
const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
export const taxiDistance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const mix=(a,b,t)=>a+(b-a)*t;
const bearing=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);
const turn=(a,b)=>Math.atan2(Math.sin(b-a),Math.cos(b-a));
const side=(p,yaw,d)=>({...p,x:p.x-Math.cos(yaw)*d,z:p.z+Math.sin(yaw)*d});
export const roadDistance=m=>m>=1000?(m/1000).toFixed(1)+' 公里':Math.max(0,Math.round(m/5)*5)+' 米';

function roadPoint(a,b,f){return {x:mix(a.x,b.x,f),z:mix(a.z,b.z,f)};}
function onRoad(p,a,b,min=0,max=1){
  const dx=b.x-a.x,dz=b.z-a.z;
  return clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz),min,max);
}
function recordStop(row,segments,nodes,details,widthFor,clear){
  const [key,name,x,z,way,direction,preferredClearance]=row,anchor={x,z};
  const options=segments.filter(edge=>edge.len>13&&edge.way===way&&(direction>0?edge.forward:edge.backward))
    .map(edge=>{
      const a=nodes[edge.a],b=nodes[edge.b],pad=Math.min(.30,6.5/edge.len);
      const f=onRoad(anchor,a,b,pad,1-pad);
      return {edge,a,b,f,gap:taxiDistance(roadPoint(a,b,f),anchor)};
    }).sort((a,b)=>a.gap-b.gap);
  for(const {edge,a,b,f,gap} of options){
    if(gap>125)break;
    for(const shift of [0,-9,9,-18,18,-29,29]){
      if(f+shift/edge.len<.08||f+shift/edge.len>.92)continue;
      const road=roadPoint(a,b,f+shift/edge.len);
      const yaw=bearing(a,b)+(direction<0?Math.PI:0),wide=widthFor(edge.type,details[way]??{});
      const offset=Math.max(.63,wide*.5-1.06);
      const bay={...side(road,yaw,offset),heading:yaw};
      for(const extra of preferredClearance?[preferredClearance,2.1]:[1.48,2.1,.97,2.67]){
        const walk=side(road,yaw,wide*.5+extra);
        if(clear(walk.x,walk.z)&&clear(walk.x+Math.sin(yaw)*.7,walk.z+Math.cos(yaw)*.7)){
          return {key,name,road:{...road,way,direction},bay,walk,yaw,width:wide};
        }
      }
    }
  }
  return null;
}

function courseFrom(nodes,from,to,laneWidth,bridges){
  if(!nodes||nodes.length<2)return null;
  const centres=nodes.filter((v,i)=>i===0||taxiDistance(v,nodes[i-1])>.25);
  if(centres.length<2)return null;
  const offset=centres.map((p,i)=>{
    const old=centres[Math.max(i-1,0)],next=centres[Math.min(i+1,centres.length-1)];
    const heading=i===0?from.yaw:i===centres.length-1?to.yaw:bearing(old,p);
    const bend=i===0||i===centres.length-1?0:turn(heading,bearing(p,next));
    const width=laneWidth(p.way),lateral=clamp(width*.23,.62,1.74);
    const xy=i===0?from.bay:i===centres.length-1?to.bay:side(p,heading+bend*.5,lateral);
    return {...xy,name:p.name,width,bridge:bridges.has(p.way),bend:Math.abs(bend)};
  });
  const points=[offset[0]];
  for(let i=1;i<offset.length-1;i++){
    const p=offset[i],a=offset[i-1],b=offset[i+1],before=taxiDistance(a,p),after=taxiDistance(p,b);
    const edge=Math.min(5.5,before*.29,after*.29);
    if(p.bend<.24||edge<.48){points.push(p);continue;}
    const enter=roadPoint(p,a,edge/before),leave=roadPoint(p,b,edge/after);
    for(let j=0;j<=6;j++){
      const t=j/6,u=1-t;
      points.push({...p,x:u*u*enter.x+2*u*t*p.x+t*t*leave.x,z:u*u*enter.z+2*u*t*p.z+t*t*leave.z});
    }
  }
  points.push(offset.at(-1));
  const leg=[0];
  for(let i=1;i<points.length;i++)leg.push(leg.at(-1)+taxiDistance(points[i-1],points[i]));
  const length=leg.at(-1);
  if(length<8)return null;
  function point(distance){
    const d=clamp(distance,0,length);
    let low=0,high=points.length-1;
    while(low+1<high){const mid=(low+high)>>1;if(d>=leg[mid])low=mid;else high=mid;}
    const a=points[low],b=points[high],f=(d-leg[low])/(leg[high]-leg[low]||1);
    return {...roadPoint(a,b,f),street:b.name,width:b.width,bridge:a.bridge||b.bridge};
  }
  function at(d){
    const here=point(d),ahead=point(d+1.4),back=point(d-1.4);
    const heading=d<.04?from.yaw:d>length-.04?to.yaw:bearing(back,ahead);
    const bend=d+8<length?Math.abs(turn(heading,bearing(ahead,point(d+7.1)))):0;
    return {...here,heading,bend};
  }
  return {points,at,length};
}

export function taxiNetwork(nav,details,bridges,widthFor,valid,clear,curb=clear){
  const allowed=new Set();
  const laneWidths=new Map();
  for(const edge of nav.segments){
    laneWidths.set(edge.way,widthFor(edge.type,details[edge.way]??{}));
    const a=nav.nodes[edge.a],b=nav.nodes[edge.b],steps=Math.ceil(edge.len/57);
    let inside=true;
    for(let i=0;i<=steps;i++){
      const p=roadPoint(a,b,i/steps);
      if(!valid(p.x,p.z,.15)){inside=false;break;}
    }
    if(inside)allowed.add(edge);
  }
  const sites=pickups.map(row=>recordStop(row,nav.segments,nav.nodes,details,widthFor,clear)).filter(Boolean);
  // Reuse the surveyed stop fitting rules for map requests. Work only
  // with the local index, never snap a passenger to an elevated road.
  function curbs(x,z,name){
    const choices=[],seen=new Set();
    for(const {s} of nav.nearby({x,z},s=>allowed.has(s)&&!details[s.way]?.noCurb&&s.len>14&&!bridges.has(s.way)&&
       !/^(motorway|trunk)|link/.test(s.type)&&laneWidths.get(s.way)>5.5,undefined,14)){
      if(seen.has(s))continue;seen.add(s);
      for(const direction of [1,-1]){
        if(!(direction>0?s.forward:s.backward))continue;
        const key='pickup-'+s.a+'-'+s.b+'-'+direction+'-'+Math.round(x)+'-'+Math.round(z);
        const site=recordStop([key,name,x,z,s.way,direction],[s],nav.nodes,details,widthFor,curb);
        if(!site||!valid(site.walk.x,site.walk.z,1)||!valid(site.bay.x,site.bay.z,4))continue;
        site.dynamic=true;
        choices.push(site);
      }
    }
    return choices.sort((a,b)=>taxiDistance(a.walk,{x,z})-taxiDistance(b.walk,{x,z})).slice(0,4);
  }
  const cache=new Map();
  function route(from,to){
    if(from===to)return null;
    const key=from.key+'>'+to.key;
    if(cache.has(key))return cache.get(key);
    const nodes=nav.route(from.road,to.road,s=>allowed.has(s));
    const lane=courseFrom(nodes,from,to,way=>laneWidths.get(way)??6,bridges);
    const road=lane&&lane.points.every(p=>valid(p.x,p.z,.25))?lane:null;
    if(!from.dynamic&&!to.dynamic)cache.set(key,road);
    return road;
  }
  function approach(to,free=()=>true){
    for(const from of sites.filter(n=>n!==to).sort((a,b)=>taxiDistance(a.bay,to.bay)-taxiDistance(b.bay,to.bay))){
      const road=route(from,to);
      if(!road)continue;
      for(let starting=Math.max(0,road.length-(to.dynamic?78:150));starting>=0;starting-=12){
        if(taxiDistance(road.at(starting),to.bay)>74&&free(road.at(starting))&&free(road.at(starting+5)))return {road,starting};
        if(road.length-starting>250)break;
      }
    }
    return null;
  }
  // Only use paved, same-level streets for a local manoeuvre.
  function onSurface(p){
    return nav.nearby(p,s=>allowed.has(s)&&!details[s.way]?.noCurb&&!bridges.has(s.way)&&s.width>=5.4,null,4)
      .some(({gap,s})=>gap+safety<=s.width*.5);
  }
  const safety=1.06;
  return {sites,route,approach,curbs,onSurface};
}
