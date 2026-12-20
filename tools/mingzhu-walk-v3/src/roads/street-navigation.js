// The packaged street centerlines and OSM travel directions also drive the dispatch map.
const drivable=new Set(['primary','secondary','tertiary','residential','unclassified','service','living_street','trunk','primary_link','secondary_link','tertiary_link','trunk_link','motorway','motorway_link']);
const metric=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
export class MinHeap {
  items=[];
  push(value){let i=this.items.length;this.items.push(value);
    while(i>0){const p=(i-1)>>1;if(this.items[p][0]<=value[0])break;this.items[i]=this.items[p];i=p;}this.items[i]=value;
  }
  pop(){const root=this.items[0],tail=this.items.pop();if(!this.items.length)return root;
    let i=0;while(i*2+1<this.items.length){let c=i*2+1;if(c+1<this.items.length&&this.items[c+1][0]<this.items[c][0])c++;
      if(this.items[c][0]>=tail[0])break;this.items[i]=this.items[c];i=c;}this.items[i]=tail;return root;
  }
}
// 合肥市重点局 · 2023-01-17 https://www.thepaper.cn/newsDetail_forward_21601670
// B2 has two three-lane motor carriageways. Surface links remain available;
// the B1 walking ring has no surveyed portals in this graph. Do not snap
// pedestrians, bicycles or roadside pickup pins onto the B2 fast lanes.
export function alignFanhua(details,tunnels){
  for(const id of ['1209430390','1209430392']){
    const deck=tunnels.get(id),tags=details[id];
    if(deck?.site!==0||deck.lanes!==3||tags?.tunnel!=='yes'||tags.oneway!=='yes')continue;
    details[id]={...tags,lanes:String(deck.lanes),width:deck.width,foot:'no',bicycle:'no',noCurb:true};
  }
}
export function streetNavigation(features,details={},bridges=new Set(),profile='car'){
  const ids=new Map(),nodes=[],segments=[],grid=new Map(),cell=96;
  const bicycle=profile==='bicycle',foot=profile==='foot';
  const paths=new Set(['pedestrian','path','footway','steps','cycleway']);
  const key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
  // Only ramps at matching elevations connect the two decks. Keep the
  // zero-height key shared with the original surface network.
  function vertex(x,z,elevation=0){const k=x+','+z+','+elevation;let id=ids.get(k);if(id!==undefined)return id;
    id=nodes.length;ids.set(k,id);nodes.push({x,z,elevation,edges:[]});return id;}
  for(const [kind,id,name,type,level,points] of features){
    if(kind!=='road'||!drivable.has(type)&&!(bicycle&&type==='cycleway')&&!(foot&&paths.has(type))||(level!==0&&!bridges.has(id)))continue;
    const tags=details[id]??{};
    if(tags.access==='private'||(foot?tags.foot==='no'||/^(trunk|motorway)/.test(type):bicycle?tags.bicycle==='no'||type.startsWith('motorway')||
      type.startsWith('trunk')&&tags.bicycle!=='yes':tags.motor_vehicle==='no'))continue;
    const lanes=roadLanes(tags,+tags.width||4.6),forwardLanes=laneSplit(tags,lanes);
    const forward=foot||tags.oneway!=='-1',backward=foot||tags.oneway==='-1'||(!['yes','1','true'].includes(tags.oneway)&&tags.junction!=='roundabout');
    for(let i=1;i<points.length;i++){
      const a=vertex(...points[i-1]),b=vertex(...points[i]);if(a===b)continue;
      const A=nodes[a],B=nodes[b],len=metric(A,B),s={a,b,len,ordinal:segments.length,name:name||'支路',way:id,type,forward,backward,lanes,forwardLanes};
      if(tags.tidal||tags.priority||tags.frontage||tags['turn:lanes']||tags['turn:lanes:forward']||tags['turn:lanes:backward'])s.policy=tags;
      segments.push(s);
      if(forward)A.edges.push([b,s]);if(backward)B.edges.push([a,s]);
      const steps=Math.max(1,Math.ceil(len/(cell*.45))),seen=new Set();
      for(let j=0;j<=steps;j++){const f=j/steps,k=key(A.x+(B.x-A.x)*f,A.z+(B.z-A.z)*f);
        if(seen.has(k))continue;seen.add(k);if(!grid.has(k))grid.set(k,[]);grid.get(k).push(s);}
    }
  }
  // All costs are >= the length of the edge, keeping the Euclidean A* bound admissible.
  // Install after construction of fixed timetables. Walking/cycling have their own graphs.
  let traffic;
  function setTraffic(model){traffic=model;}
  function price(s,from){return traffic?traffic.cost(s,from):foot&&!paths.has(s.type)?1.18:1;}
  function nearby(p,allow,link,limit=6){const found=new Set();
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)for(const s of grid.get(key(p.x+i*cell,p.z+j*cell))??[])found.add(s);
    return [...found].filter(s=>(p.way===undefined||s.way===p.way)&&(!allow||allow(s))).map(s=>{const A=nodes[s.a],B=nodes[s.b],dx=B.x-A.x,dz=B.z-A.z;
      const f=Math.max(0,Math.min(1,((p.x-A.x)*dx+(p.z-A.z)*dz)/(s.len*s.len)));
      const point={x:A.x+dx*f,z:A.z+dz*f};
      const elevation=A.elevation+(B.elevation-A.elevation)*f;
      return {s,f,point,elevation,gap:metric(p,point)};
    }).filter(e=>(p.level==null||bridges.has(e.s.way)&&!String(e.s.way).startsWith('deck-')||Math.abs(e.elevation-p.level)<1.1)&&(!link||link(p,e.point))).sort((a,b)=>a.gap-b.gap).slice(0,limit);
  }
  // A temporary obstruction may cut a long segment in half. Test the actual
  // travelled portion (including snaps) so either unobstructed half is usable.
  function* plan(start,end,allow,reach=8,link,tree){
    if(traffic&&start.vehicle){
      const {width,height}=start.vehicle,filter=allow;
      allow=s=>(!filter||filter(s))&&s.width>=width+.16&&s.clearance>=height+.08;
    }
    const limit=reach>8?32:6;
    const from=tree?.from??nearby(start,allow,link,limit),to=nearby(end,allow,link,limit);if(!from.length||!to.length)return null;
    const candidates=(list,point)=>list.filter(e=>e.gap<=list[0].gap+(point.way===undefined?reach:.06)&&e.gap<130);
    const permits=(point,direction)=>point.direction===undefined||point.direction===direction;
    const starts=candidates(from,start),targets=candidates(to,end);
    const heap=new MinHeap(),cost=tree?.cost??new Map(),prev=tree?.prev??new Map(),ends=new Map();
    let best=Infinity,result=null;
    for(const b of targets){
      for(const [id,len,ok,direction] of [[b.s.a,b.f*b.s.len,b.s.forward,1],[b.s.b,(1-b.f)*b.s.len,b.s.backward,-1]]){
        if(!ok||!permits(end,direction)||link&&!link(nodes[id],b.point))continue;const rest=len*price(b.s,id)+b.gap*2;
        if(!ends.has(id)||ends.get(id).rest>rest)ends.set(id,{b,rest});}
    }
    for(const a of starts){
      for(const b of targets)if(a.s===b.s&&(!link||link(a.point,b.point))&&((a.f<=b.f&&a.s.forward&&permits(start,1)&&permits(end,1))||
        (a.f>=b.f&&a.s.backward&&permits(start,-1)&&permits(end,-1)))){
        const d=a.gap*2+Math.abs(a.f-b.f)*a.s.len*price(a.s,a.f<=b.f?a.s.a:a.s.b)+b.gap*2;if(d<best){best=d;result={direct:[a,b]};}}
      if(tree)continue;
      for(const [id,len,ok,direction] of [[a.s.b,(1-a.f)*a.s.len,a.s.forward,1],[a.s.a,a.f*a.s.len,a.s.backward,-1]]){
        if(!ok||!permits(start,direction)||link&&!link(a.point,nodes[id]))continue;const d=a.gap*2+len*price(a.s,direction===1?a.s.a:a.s.b);if((cost.get(id)??Infinity)<=d)continue;
        cost.set(id,d);prev.set(id,{a});heap.push([d+metric(nodes[id],end),id,d]);}
    }
    if(tree)for(const [id,terminal] of ends){
      const d=cost.get(id);
      if(d!==undefined&&d+terminal.rest<best){best=d+terminal.rest;result={id,b:terminal.b};}
    }
    let expanded=0;
    while(heap.items.length){
      if(link&&++expanded%64===0)yield;
      const [rank,id,d]=heap.pop();if(rank>=best)break;if(d!==cost.get(id))continue;
      const terminal=ends.get(id);if(terminal&&d+terminal.rest<best){best=d+terminal.rest;result={id,b:terminal.b};}
      for(const [v,s] of nodes[id].edges){if(allow&&!allow(s)||link&&!link(nodes[id],nodes[v]))continue;const n=d+s.len*price(s,id);if(n>=(cost.get(v)??Infinity))continue;
        cost.set(v,n);prev.set(v,{id,s});heap.push([n+metric(nodes[v],end),v,n]);}
    }
    if(!result)return null;const points=[];
    function append(p,name,way,segment,from){
      if(!points.length||metric(points.at(-1),p)>.4)points.push(way===undefined?{x:p.x,z:p.z,name}:{x:p.x,z:p.z,name,way,...(traffic&&segment?{segment,from}:{})});
    }
    if(start.way===undefined)append(start,'');
    if(result.direct){const [a,b]=result.direct;for(const snap of result.direct)append(snap.point,snap.s.name,snap.s.way,snap.s,a.f<=b.f?a.s.a:a.s.b);}
    else{let v=result.id;const tail=[];while(prev.get(v).id!==undefined){const p=prev.get(v);tail.push([nodes[v],p.s,p.id]);v=p.id;}
      const a=prev.get(v).a;append(a.point,a.s.name,a.s.way);append(nodes[v],a.s.name,a.s.way,a.s,v===a.s.b?a.s.a:a.s.b);
      for(const [p,s,from] of tail.reverse())append(p,s.name,s.way,s,from);append(result.b.point,result.b.s.name,result.b.s.way,result.b.s,result.id);}
    if(end.way===undefined)append(end,'目的地');
    return points;
  }
  function route(start,end,allow,reach){
    // With no transient blockers plan() completes synchronously.
    return plan(start,end,allow,reach).next().value;
  }
  // One fixed origin, many destinations. Keep the same directional snaps and
  // path reconstruction as plan(). Yield while building the two search radii.
  function* carIndex(start,allow){
    if(traffic&&start.vehicle){
      const {width,height}=start.vehicle,filter=allow;
      allow=s=>(!filter||filter(s))&&s.width>=width+.16&&s.clearance>=height+.08;
    }
    const trees=new Map();
    for(const reach of [8,45]){
      const from=nearby(start,allow,null,reach>8?32:6);
      const starts=from.filter(e=>e.gap<=from[0].gap+reach&&e.gap<130);
      if(reach===45&&starts.length===trees.get(8).starts.length){
        trees.set(reach,trees.get(8));continue;
      }
      const heap=new MinHeap(),cost=new Map(),prev=new Map();
      trees.set(reach,{from,starts,cost,prev});
      for(const a of starts){
        for(const [id,len,ok] of [[a.s.b,(1-a.f)*a.s.len,a.s.forward],[a.s.a,a.f*a.s.len,a.s.backward]]){
          const d=len*price(a.s,id===a.s.b?a.s.a:a.s.b)+a.gap*2;
          if(!ok||(cost.get(id)??Infinity)<=d)continue;
          cost.set(id,d);prev.set(id,{a});heap.push([d,id]);
        }
      }
      let steps=0;
      while(heap.items.length){
        if(++steps%128===0)yield;
        const [d,id]=heap.pop();if(cost.get(id)!==d)continue;
        for(const [v,s] of nodes[id].edges){
          const n=d+s.len*price(s,id);if(n>=(cost.get(v)??Infinity)||allow&&!allow(s))continue;
          cost.set(v,n);prev.set(v,{id,s});heap.push([n,v]);
        }
      }
    }
    return {route:(_,end,_allow,reach=8)=>plan(start,end,allow,reach,null,trees.get(reach)).next().value};
  }
  function onRoad(x,z,width){
    return nearby({x,z})[0]?.gap<width;
  }
  // Compute the reversible component once, using a compact reverse adjacency
  // table. A line crossing a viaduct is never a ground-level junction.
  let pickup;
  function publicStreets(){
    if(pickup)return pickup;
    const n=nodes.length,flags=new Uint8Array(n),queue=new Uint32Array(n);
    const seed=nearby({x:0,z:0},s=>!s.way.startsWith('yard-'))[0]?.s.a;
    if(seed==null)return [];
    const offsets=new Uint32Array(n+1);
    for(const v of nodes)for(const [b] of v.edges)offsets[b+1]++;
    for(let i=1;i<=n;i++)offsets[i]+=offsets[i-1];
    const incoming=new Uint32Array(offsets[n]),cursor=offsets.slice();
    for(let a=0;a<n;a++)for(const [b] of nodes[a].edges)incoming[cursor[b]++]=a;
    for(const bit of [1,2]){
      let count=0;
      const visit=i=>{if(!(flags[i]&bit)){flags[i]|=bit;queue[count++]=i;}};
      visit(seed);
      for(let k=0;k<count;k++){
        const i=queue[k];
        if(bit===1){for(const [b] of nodes[i].edges)visit(b);}
        else for(let j=offsets[i];j<offsets[i+1];j++)visit(incoming[j]);
      }
    }
    pickup=segments.filter(s=>flags[s.a]===3&&flags[s.b]===3&&s.len>=3.5&&
      !nodes[s.a].elevation&&!nodes[s.b].elevation&&!details[s.way]?.noCurb&&!s.way.startsWith('deck-')&&
      !s.type.endsWith('_link')&&!/^(motorway|trunk)$/.test(s.type));
    return pickup;
  }
  function streetPoint(x,z,allowed,rows=publicStreets()){
    let best=Infinity,snap;
    for(const s of rows){
      const a=nodes[s.a],b=nodes[s.b],dx=b.x-a.x,dz=b.z-a.z;
      const t=Math.min(.94,Math.max(.06,((x-a.x)*dx+(z-a.z)*dz)/(s.len*s.len)));
      const X=a.x+dx*t,Z=a.z+dz*t,d=(X-x)**2+(Z-z)**2;
      if(d>=best||allowed&&!allowed(s,X,Z))continue;
      best=d;snap={x:X,z:Z,way:s.way,name:s.name,profile:roadLabel(s),heading:Math.atan2(dx,dz)+(s.forward?0:Math.PI),gap:Math.sqrt(d)};
    }
    return snap;
  }
  // The existing centreline bins serve localized city life without duplicating the road atlas.
  function segmentsIn(x0,z0,x1,z1){
    const result=new Set();
    for(let i=Math.floor(x0/cell);i<=Math.floor(x1/cell);i++)for(let j=Math.floor(z0/cell);j<=Math.floor(z1/cell);j++)
      for(const segment of grid.get(i+','+j)??[])result.add(segment);
    return result;
  }
  return {route,plan,segments,nodes,onRoad,nearby,segmentsIn,carIndex,setTraffic,streetPoint,publicStreets};
}
export function directions(points,minTurnDistance=8,incoming=null){
  let length=0,turn='',until=0;let bearing=incoming;
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],distance=metric(a,b),angle=Math.atan2(b.x-a.x,b.z-a.z);
    if(!turn&&bearing!==null&&distance>3&&length>minTurnDistance){const delta=Math.atan2(Math.sin(angle-bearing),Math.cos(angle-bearing));
      if(Math.abs(delta)>.58){turn=(Math.abs(delta)>2.55?'掉头':delta>0?'左转':'右转')+'进入'+(b.name||'支路');until=length;}}
    length+=distance;if(distance>3)bearing=angle;
  }
  let look=points.at(-1);for(const p of points.slice(1)){if(metric(points[0],p)>5){look=p;break;}}
  return {length,turn,until,look};
}

// Lane indices increase left to right in the direction of travel. Both the
// renderer and route followers use the packaged count of this carriageway.
export function roadLanes(tags,width){
  const n=Number(tags?.lanes);
  return Number.isInteger(n)&&n>0?n:Math.max(1,Math.round(width/3.25));
}
export function laneSplit(tags,n){
  if(tags?.oneway==='-1')return 0;
  if(['yes','1','true'].includes(tags?.oneway)||tags?.junction==='roundabout')return n;
  if(n===1)return 1; // shared access lane
  const f=Number(tags?.['lanes:forward']),b=Number(tags?.['lanes:backward']);
  return f>0&&f<n?f:b>0&&b<n?n-b:Math.ceil(n/2);
}
export function roadLabel(s){
  const road=s.policy?.frontage?'辅路':s.way.startsWith('yard-')?'院内路':
    ({primary:'主干路',secondary:'次干路',tertiary:'支路',residential:'居住区道路',service:'内部路'})[s.type]??'连接路';
  const one=s.forward!==s.backward;
  const count=s.lanes===1&&!one?'单车道会车':(one?'单向':'双向')+s.lanes+'车道';
  const extra=s.policy?.tidal?(s.policy.activeFlow?' · 潮汐道开放':' · 潮汐道关闭'):s.policy?.priority?' · 公交优先':'';
  return road+' · '+count+extra;
}
export function lanePeriod(minute,weekend){
  if(weekend)return 0;
  return minute>=420&&minute<540?1:minute>=1020&&minute<1140?-1:0;
}
export function directionLanes(s,from){
  if(!s.lanes||s.lanes===1)return 1;
  if(s.policy?.tidal)return Math.floor(s.lanes/2)+Number(s.policy.activeFlow===(from===s.b?-1:1));
  return from===s.b?s.lanes-s.forwardLanes:s.forwardLanes;
}
export function laneShift(s,from,seed=.5,alternate=false,bus=false,movement){
  if(!s.width||s.lanes<=1||!s.lanes)return 0;
  const n=directionLanes(s,from);
  if(n<1)return 0;
  const available=s.policy?.priority?Math.max(1,n-1):n;
  let i=Math.min(available-1,Math.max(0,Math.floor(seed*available)));
  const directions=s.approaches?.[from];
  if(movement&&directions?.length===n){
    const action=movement==='through'?'straight':movement;
    const eligible=lane=>lane==='all'||lane?.toLowerCase().includes(action);
    if(!eligible(directions[i])){
      let best=Infinity;
      const initial=i;
      for(let j=0;j<available;j++)if(eligible(directions[j])&&Math.abs(j-initial)<best){
        best=Math.abs(j-initial);i=j;
      }
    }
  }
  if(movement&&s.policy){
    const turns=(s.policy[from===s.b?'turn:lanes:backward':'turn:lanes:forward']??
      (s.forward!==s.backward?s.policy['turn:lanes']:null))?.split('|');
    if(turns?.length===n){
      let best=Infinity,preferred=i;
      for(let j=0;j<available;j++){
        if(turns[j].split(';').includes(movement)&&Math.abs(j-i)<best){
          best=Math.abs(j-i);preferred=j;
        }
      }
      i=preferred;
    }
  }
  if(bus&&s.policy?.priority)i=n-1;
  else if(alternate&&available>1)i+=i<available/2?1:-1;
  return s.width*(.5-(n-i-.5)/s.lanes);
}

// The road graph retains its exact junctions. Ease from the selected lane
// to the next one on each approach and preserve the start, end and toll fans.
export function driveLanePath(points){
  if(points.length<2)return points;
  const edges=points.map((q,i)=>{
    const a=points[i-1],s=q.segment;
    if(!a||!s||q.local||!s.width||s.lanes<2||s.width/s.lanes<2.5)return;
    const dx=q.x-a.x,dz=q.z-a.z,len=Math.hypot(dx,dz);
    if(len<.4)return;
    return {dx:dx/len,dz:dz/len,len,u:laneShift(s,q.from,.49,false,false,'through'),s,from:q.from};
  });
  const route=[points[0]];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i],e=edges[i],next=edges[i+1];
    if(!e){route.push(b);continue;}
    const dot=next?e.dx*next.dx+e.dz*next.dz:0;
    const turn=next?e.dz*next.dx-e.dx*next.dz:0;
    // Select the outer/inner lane before a right/left turn on a long approach.
    const movement=!next?'through':dot<-.8?'reverse':Math.abs(turn)>.45?(turn>0?'left':'right'):'through';
    const entry=e.len>36&&movement!=='through'?laneShift(e.s,e.from,movement==='right'?1:0,false,false,movement):e.u;
    const shift=(f,u)=>({...b,x:a.x+f*(b.x-a.x)-e.dz*u,z:a.z+f*(b.z-a.z)+e.dx*u});
    if(e.len>28){
      const lead=Math.min(.32,Math.max(9,Math.abs(e.u)*4)/e.len);
      if(!edges[i-1]||Math.abs(e.u-edges[i-1].u)>.12||entry!==e.u)route.push(shift(lead,e.u));
      if(!next||dot<.94||Math.abs(e.u-next.u)>.12||entry!==e.u)route.push(shift(1-lead,entry));
    }
    if(!next||dot<.67){route.push(b);continue;}
    // Intersection of offset line normals with a bounded miter on bends.
    const u=(e.u+next.u)*.5/(1+dot);
    route.push({...b,x:b.x-(e.dz+next.dz)*u,z:b.z+(e.dx+next.dx)*u});
  }
  return route;
}
