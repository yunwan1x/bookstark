// District-wide *ground* demand. This is simulated activity, not a real-time traffic census.
// Reuse the drive graph's tile index: no second all-city pass or resident actor per street.
import {directionLanes,laneShift} from '../roads/street-navigation.js';
const major=new Set(['primary','secondary','trunk','motorway']);
const middle=new Set(['tertiary','unclassified','primary_link','secondary_link','trunk_link','tertiary_link','motorway_link']);
const minor=new Set(['residential','living_street','service']);
const forbidden=v=>['no','private','customers','delivery','permit','agricultural','forestry'].includes(v);
const closed=v=>v!=null&&v!==''&&v!=='no'&&v!=='0';
const tileSize=96,cacheLimit=72;
// A documented one-way single lane fits the stocked 2.04 m SUV; never apply this to a two-way passing lane.
const slimOneWay=s=>s.forward!==s.backward&&s.lanes===1;
export function groundStreetRank(s,nav,tags,bridges){
  const t=tags[s.way]??{};
  if(s.width<(slimOneWay(s)?3.2:3.4)||s.way==='325126419'||/^(?:yard|deck)-/.test(s.way)||bridges?.has(s.way)||
    nav.nodes[s.a].elevation||nav.nodes[s.b].elevation||closed(t.bridge)||closed(t.tunnel)||+t.layer!==0&&Number.isFinite(+t.layer)||
    forbidden(t.access)||forbidden(t.motor_vehicle)||forbidden(t.motorcar)||forbidden(t.vehicle)||t.area==='yes'||
    t.highway==='construction'||/^(?:driveway|parking_aisle|emergency_access|alley)$/.test(t.service??''))return 0;
  // Avoid through traffic in unnamed access roads serving an individual building.
  if(s.type==='service'&&(!s.name||s.name==='支路'||t.access==='destination'))return 0;
  return major.has(s.type)?3:middle.has(s.type)?2:minor.has(s.type)?1:0;
}
export function localGroundBudget(rank,smooth,minute){
  if(!rank)return 0;
  const day=minute>=360&&minute<1350;
  return (smooth?[0,7,12,16]:[0,10,17,22])[rank]-(day?0:[0,3,4,6][rank]);
}
export function cityGroundFeed(nav,tags,bridges){
  const cache=new Map(),allows=s=>groundStreetRank(s,nav,tags,bridges);
  function tile(i,j){
    const key=i+','+j;let entries=cache.get(key);
    if(entries){cache.delete(key);cache.set(key,entries);return entries;}
    entries=[];const x0=i*tileSize,z0=j*tileSize;
    // The margin includes a lane centre lying across a tile boundary from its centreline.
    for(const s of nav.segmentsIn(x0-24,z0-24,x0+tileSize+24,z0+tileSize+24)){
      const rank=allows(s);if(!rank||s.len<13||s.width<(slimOneWay(s)?3.2:4.2))continue;
      for(const [from,to,permitted] of [[s.a,s.b,s.forward],[s.b,s.a,s.backward]]){
        if(!permitted)continue;
        const n=nav.nodes[from],m=nav.nodes[to],sn=(m.x-n.x)/s.len,cs=(m.z-n.z)/s.len;
        const lanes=Math.min(rank===3?2:1,directionLanes(s,from));if(!lanes)continue;
        for(let k=0;k<lanes;k++){
          const lane=(k+.42)/lanes,offset=laneShift(s,from,lane),spacing=[0,72,53,38][rank];
          const first=s.len<35?s.len*.5:10+(s.ordinal*7+k*11+(from===s.b?15:0))%18;
          for(let run=first,slot=0;run<s.len-5;run+=spacing,slot++){
            const x=n.x+sn*run-cs*offset,z=n.z+cs*run+sn*offset;
            if(Math.floor(x/tileSize)!==i||Math.floor(z/tileSize)!==j)continue;
            // Distinct from legacy int IDs; a deterministic exact JS integer at this map scale.
            const id=1e12+s.ordinal*65536+(from===s.b?32768:0)+k*8192+slot;
            entries.push({id,x,z,heading:Math.atan2(sn,cs),way:s.way,name:s.name,zone:s.block?.zone??'mixed',fleetLane:lane,main:rank===3,rank,citywide:true});
          }
        }
      }
    }
    if(cache.size>=cacheLimit)cache.delete(cache.keys().next().value);
    cache.set(key,entries);return entries;
  }
  function select(player,initial){
    const x=player.x,z=player.z,r=initial?188:248,list=[],side=[];let rank=0;
    for(let i=Math.floor((x-r)/tileSize);i<=Math.floor((x+r)/tileSize);i++)for(let j=Math.floor((z-r)/tileSize);j<=Math.floor((z+r)/tileSize);j++){
      for(const p of tile(i,j)){
        const dx=x-p.x,dz=z-p.z,d=Math.hypot(dx,dz);if(d>r)continue;
        if(d<115)rank=Math.max(rank,p.rank);
        if(d<(initial?16:165))continue;
        const approach=(dx*Math.sin(p.heading)+dz*Math.cos(p.heading))/(d||1);
        if(!initial&&approach<.27)continue;
        const score=d+(3-p.rank)*9+(initial?p.id%11:-32*approach);
        (p.rank===1?side:list).push([score,p]);
      }
    }
    list.sort((a,b)=>a[0]-b[0]);side.sort((a,b)=>a[0]-b[0]);
    // A visible residential street beside an artery gets an occasional resident car, not the entire arterial quota.
    const sources=[];let h=0,k=0;
    while(h<list.length||k<side.length){
      if(k<side.length&&(h===list.length||sources.length%5===3))sources.push(side[k++][1]);else sources.push(list[h++][1]);
    }
    return {rank:rank||Math.min(1,sources.length),sources};
  }
  return {allows,select,get cachedTiles(){return cache.size;}};
}
