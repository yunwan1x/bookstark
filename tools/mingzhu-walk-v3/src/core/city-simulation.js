import {directionLanes,laneShift,lanePeriod} from '../roads/street-navigation.js';
// The roster is virtual. Only occupied observation cells need mutable state.
// Demand is expressed in game units, never as observed population or live traffic.
const weights={
 //                   dawn  day  dusk night     cars   people
 home:               [ .96,.47, 1.0, .34,       15,   24],
 business:           [ .87,.94,1.13, .37,       19,   38],
 school:             [1.16,.58, .93, .11,       11,   45],
 hospital:           [ .92,1.0, .68, .47,       15,   31],
 industry:           [1.03,.82, .78, .32,       17,   11],
 works:              [ .85,.92, .56, .14,        9,    7],
 lake:               [ .42,.64, .92, .24,        5,   18],
 park:               [ .72,.64, .97, .21,        4,   24],
 old:                [ .71,.95,1.03, .35,       10,   35],
 mixed:              [ .77,.79, .91, .29,       11,   23],
};
const clamp=(n,a=0,b=1)=>Math.min(b,Math.max(a,n));
export const lod=(metres,flight=false)=>flight?3:metres<=100?0:metres<=500?1:metres<=2000?2:3;
export function seedOf(id){
 let n=2166136261;
 for(const c of String(id))n=Math.imul(n^c.charCodeAt(0),16777619);
 n=Math.imul(n^(n>>>16),0x7feb352d);
 return (n^(n>>>15))>>>0;
}
export function randomStream(id){
 let n=seedOf(id);
 return ()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
}
export function airportShift(t,i=0){return (Math.floor(t/18)+i)%3;}
export function citySimulation(data,nav,details,width,ground=()=>0){
 const frame=data.context;
 const [west,north]=frame?.origin??[0,0];
 function protectedAt(x,z){
  if(!frame)return false;
  const i=Math.floor((x-west)/frame.step),j=Math.floor((z-north)/frame.step);
  if(i<0||j<0||i>=frame.n||j>=frame.n)return true;
  const row=frame.holds[j];
  if(!row)return false;
  for(let n=0;n<row.length;n+=2){
   if(i<row[n])return false;
   if(i<row[n+1])return true;
  }
  return false;
 }
 function contextAt(x,z){
  if(!frame)return;
  const step=frame.step*frame.n/frame.bands;
  const i=Math.floor((x-west)/step),j=Math.floor((z-north)/step);
  if(i<0||j<0||i>=frame.bands||j>=frame.bands)return;
  const value=frame.profile[j*frame.bands+i];
  return {built:(value&7)/7,green:((value>>3)&7)/7,rough:((value>>6)&7)/7,field:((value>>9)&7)/7};
 }
 const step=data.tile, cells=new Map(),destinations={},hubs=[],congestion=new Map();
 const key=(x,z)=>Math.floor(x/step)*10000+Math.floor(z/step);
 function register(k,zone='mixed'){
  const i=Math.round(k/10000),j=k-i*10000;
  const x=(i+.5)*step,z=(j+.5)*step,context=contextAt(x,z),hint=frame?.zones[k];
  if(zone==='mixed'&&hint&&!protectedAt(x,z))zone=hint;
  const factor=context?clamp(.75+.42*context.built-.14*context.field-.07*context.green,.54,1.17):1;
  const cell={id:k,x,z,zone,context,base:factor*(.83+seedOf(k)%35/100),load:.8,cars:0,people:0,links:[]};
  cells.set(k,cell);return cell;
 }
 for(const [k,id] of data.tiles)register(k,data.palette[id]);
 const at=(x,z)=>cells.get(key(x,z));
 const totals={vehicles:0,pedestrians:0,roads:nav.segments.length,landTiles:cells.size};
 const zoneTotals=new Map();
 const reversible=new Set();
 const heights=new Float32Array(nav.nodes.length);
 for(let i=0;i<heights.length;i++){
  const p=nav.nodes[i];heights[i]=ground(p.x,p.z)+(p.elevation??0);
 }
 for(const s of nav.segments){
  const a=nav.nodes[s.a],b=nav.nodes[s.b],k=key((a.x+b.x)/2,(a.z+b.z)/2);
  const block=cells.get(k)??register(k),tags=details[s.way]??{};
  if(s.policy?.tidal)reversible.add(s.policy);
  Object.defineProperty(s,'block',{value:block,configurable:true});
  const wide=width(s),limit=parseFloat(tags.maxspeed),height=parseFloat(tags.maxheight);
  if(wide>=5.6&&s.len>22&&!a.elevation&&!b.elevation&&!tags.bridge&&!tags.tunnel&&
     /^(primary|secondary|tertiary|residential|unclassified)$/.test(s.type)){
   (block.routes??=[]).push(s);
  }
  // A wide two-way centreline does not guarantee a second same-direction lane.
  s.passable=wide>=6.7&&s.forward!==s.backward&&s.lanes>=2&&!tags.bridge&&!tags.tunnel&&
    !/link/.test(s.type)&&!a.elevation&&!b.elevation&&tags.change!=='no'&&!tags['turn:lanes']&&!tags['turn:lanes:forward']&&!tags['turn:lanes:backward'];
  // Route grade follows the same deck and terrain that the vehicle drives.
  s.grade=clamp((heights[s.b]-heights[s.a])/s.len,-.25,.25);
  s.width=wide;
  s.clearance=Number.isFinite(height)?height:Infinity;
  s.limit=limit>0?limit/3.6:/^motorway|^trunk/.test(s.type)?22:/^primary|^secondary/.test(s.type)?14:/service|living/.test(s.type)?5.6:10;
  s.penalty=String(s.way).startsWith('yard-')?1:tags.frontage?.17:wide<4.2?.26:/^service|living_street/.test(s.type)?.12:0;
  if(wide>=3.4&&!a.elevation&&!b.elevation)(destinations[block.zone]??=[]).push(s.forward?b:a);
 }
 // Calls are evaluated on the same clock as the services. A transfer
 // target is a point on a nearby legal road, never the platform or pier.
 const calls=[],ranks=[],depots=[];
 function addHub(kind,x,z,radius,call){
  if(!Number.isFinite(x+z))return;
  const hub={kind,x,z,demand:0};hubs.push(hub);last='';
  let closest=radius*1.14;
  const ring=Math.ceil(closest/step)+1;
  for(let u=-ring;u<=ring;u++)for(let v=-ring;v<=ring;v++){
    const b=at(x+u*step,z+v*step);if(!b)continue;
    const gap=Math.hypot(b.x-x,b.z-z);
    if(gap<radius)b.links.push({hub,weight:1-gap/radius});
    for(const s of b.routes??[]){
      const node=nav.nodes[s.forward?s.b:s.a],d=Math.hypot(node.x-x,node.z-z);
      if(d>=closest)continue;
      closest=d;hub.approach={x:node.x,z:node.z};
    }
  }
  if(call){calls.push({hub,call});sampled=-1;}
 }
 let stage=1,wet=0,clock=0,revision=0,last='',lastScan=-Infinity;
 let sampled=-1,connections=0;
 function advance(day,rain,rail,t=day.time){
  clock=day.time+(day.start??0);
  if(sampled!==Math.floor(t/4)){
    sampled=Math.floor(t/4);
    for(const {hub,call} of calls){
      const next=call(t);
      if(next!==hub.flow){hub.flow=next;connections++;}
    }
  }
  const stamp=[day.days,day.stage,Math.floor(day.minute/15),day.match,rain,rail,airportShift(clock),connections].join('/');
  if(stamp===last)return;
  last=stamp;stage=day.stage;wet=+rain;revision++;
  const weekend=day.days%7>=5;
  const period=lanePeriod(day.minute,weekend);
  for(const t of reversible)t.activeFlow=period*t.tidal;
  ranks.length=depots.length=0;
  for(const hub of hubs){
   hub.demand=hub.flow??(hub.kind==='rail'?(rail?.73:.14):hub.kind==='airport'?(airportShift(clock)===2?.53:.21):
    hub.kind==='metro'?(stage===0||stage===2?.34:stage===3?.035:.16):
    hub.kind==='dock'?(stage===1&&!rain?.29:.055):hub.kind==='freight'?(stage===3?.22:.41):
    day.match&&stage===2?1.02:0);
   if(hub.approach&&hub.demand>.27)(hub.kind==='freight'?depots:ranks).push(hub.approach);
  }
  totals.vehicles=totals.pedestrians=0;zoneTotals.clear();
  for(const b of cells.values()){
   const w=weights[b.zone]??weights.mixed;
   const leisure=/lake|park|old/.test(b.zone),work=/industry|school/.test(b.zone);
   let value=w[stage]*(weekend?(work?.44:leisure?1.32:.91):1);
   for(const {hub,weight} of b.links)value+=hub.demand*weight;
   b.load=clamp(value*(1+wet*.13)*b.base,.08,1.95);
   b.cars=Math.round(w[4]*b.load);
   b.people=Math.round(w[5]*value*b.base*(rain?leisure?.42:.74:1));
   totals.vehicles+=b.cars;totals.pedestrians+=b.people;
   let bucket=zoneTotals.get(b.zone);
   if(!bucket)zoneTotals.set(b.zone,bucket={tiles:0,vehicles:0,pedestrians:0});
   bucket.tiles++;bucket.vehicles+=b.cars;bucket.pedestrians+=b.people;
  }
 }
 function* sources(x,z){
  const k=key(x,z);
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
   const b=cells.get(k+10000*i+j);
   if(!b?.routes||b.load<.2)continue;
   const n=Math.min(b.routes.length,Math.ceil(b.load*2));
   for(let r=0;r<n;r++){
    const id=seedOf(b.id+'/fleet/'+r);
    const s=b.routes[id%b.routes.length];
    const reverse=!s.forward||s.backward&&!!(id&64),a=nav.nodes[reverse?s.b:s.a],e=nav.nodes[reverse?s.a:s.b];
    const heading=Math.atan2(e.x-a.x,e.z-a.z),f=.34+.32*((id>>>10)%117)/116;
    const side=laneShift(s,reverse?s.b:s.a,(id%997)/997);
    const X=a.x+(e.x-a.x)*f-Math.cos(heading)*side,Z=a.z+(e.z-a.z)*f+Math.sin(heading)*side;
    const gap=Math.hypot(x-X,z-Z);
    if(gap>105&&gap<215)yield {x:X,z:Z,heading,id:id%100000000+10000,zone:b.zone,way:s.way};
   }
  }
 }
 function destination(random,duty){
  if(duty?.service==='出租'&&ranks.length&&random()<.63)return ranks[Math.floor(random()*ranks.length)];
  if(duty?.goal==='industry'&&depots.length&&random()<.55)return depots[Math.floor(random()*depots.length)];
  const purpose=destinations[duty?.goal];
  if(purpose?.length&&random()<.78)return purpose[Math.floor(random()*purpose.length)];
  const zones=stage===0?['business','school','industry','hospital']:stage===2?['home','home','old','business']:
   stage===3?['home','home','mixed']:['business','park','hospital','mixed'];
  const list=destinations[zones[Math.floor(random()*zones.length)]]??nav.nodes;
  return list[Math.floor(random()*list.length)];
 }
 const demand=(x,z)=>at(x,z)?.load??.7;
 // Observe actual queues per directed segment. Ignore the other carriageway and deck.
 function observe(poses){
  if(clock>=lastScan&&clock-lastScan<1.4)return;
  lastScan=clock;
  const counts=new Map();
  for(const p of typeof poses==='function'?poses():poses){
   if(!p||!Number.isFinite(p.heading)||Math.abs(p.speed??15)>4)continue;
   const nearest=nav.nearby({x:p.x,z:p.z,level:p.level??(p.bridge?5:0)},s=>s.width>2.4);
   for(const {s,gap} of nearest){
    if(gap>s.width*.5+1)continue;
    const a=nav.nodes[s.a],b=nav.nodes[s.b];
    const dot=((b.x-a.x)*Math.sin(p.heading)+(b.z-a.z)*Math.cos(p.heading))/s.len;
    if(Math.abs(dot)<.8||!(dot>0?s.forward:s.backward))continue;
    const d=dot>0?s.a:s.b;
    let pair=counts.get(s);
    if(!pair)counts.set(s,pair={});
    pair[d]=(pair[d]??0)+1;break;
   }
  }
  for(const [s,row] of congestion)if(row.until<=clock||row.until>clock+30)congestion.delete(s);
  for(const [s,row] of counts)if(Math.max(...Object.values(row))>=2)congestion.set(s,{...row,until:clock+10});
  revision++;
 }
 const queue=(s,from)=>Math.min(3,(congestion.get(s)?.[from]??0)*.45);
 function cost(s,from){
  const density=Math.max(0,s.block.load-.8);
  const grade=from===s.b?-s.grade:s.grade;
  const capacity=Math.sqrt(Math.max(1,directionLanes(s,from)-(s.policy?.priority??0)));
  return 1+s.penalty+(.43*density+queue(s,from))/capacity+wet*(s.width<5?.15:.04)+
   Math.max(0,grade-.025)*1.6+Math.max(0,-grade-.045)*(wet?2:.8);
 }
 function estimate(path){
  let seconds=0,jam=0;
  for(let i=1;i<path.length;i++){
   const a=path[i-1],b=path[i],d=Math.hypot(b.x-a.x,b.z-a.z),s=b.segment;
   const factor=s?cost(s,b.from):1;
   if(factor>1.4)jam+=d;
   seconds+=d*factor/Math.min(12,s?.limit??8);
  }
  return {seconds:Math.ceil(seconds),jam:Math.round(jam)};
 }
 return {cells,at,protectedAt,contextAt,totals,zoneTotals,hubs,sources,addHub,advance,observe,demand,destination,queue,cost,estimate,
  get wet(){return wet;},get stage(){return stage;},get revision(){return revision;}};
}
