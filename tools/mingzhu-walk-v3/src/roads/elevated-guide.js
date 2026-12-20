// Plan on the directed car graph, then locate each support on the *rendered*
// bridge. Surveyed carriageways can have a different centre line and camber.
import {roadLanes} from './street-navigation.js';
import {guideProfile,signHardware,plazaLayout,plazaSpace,toLocal,plazaTrack} from './expressway-kit.js';

const built=new Map();
const isLink=t=>t.endsWith('_link');
const arterial=t=>t==='trunk'||t==='motorway';
const trafficDeck=t=>/^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)(?:_link)?$/.test(t);
const label=name=>name&&name!=='支路'?name.replace(/高架桥$/,'高架'):'';
const gap=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const highway=type=>type==='motorway'||type==='motorway_link';
const throughStreet=t=>arterial(t)||['primary','secondary','tertiary','unclassified'].includes(t);
const guideCode=(name,tags)=>{
  const codes=tags?.ref?.split(';').filter(s=>/^[GS]\d+$/i.test(s))??[];
  return codes.find(s=>s==='G4001'&&name==='合肥绕城高速')||codes[0];
};
const sourceId=id=>String(id).match(/^(?:(?:deck|fill|[a-z]+-road)-)?(\d+)(?:-\d+)?$/)?.[1];

export function recordBridge(id,type,s,u,width,lanes){
  if(!trafficDeck(type))return;
  if(!built.has(id))built.set(id,[]);
  built.get(id).push([s.x,s.z,s.rise,u.x,u.z,u.rise,width,lanes]);
}

function trace(id,name,type,tags,raw,ground,scenic){
  const parts=[];
  let length=0,peak=0;
  for(const [x,z,h,X,Z,H,width,lanes] of raw){
    const len=Math.hypot(X-x,Z-z);
    if(len<.01)continue;
    const y=ground(x,z)+h,dy=ground(X,Z)+H-y;
    parts.push({id,x,z,h,y,dy,dh:H-h,dx:(X-x)/len,dz:(Z-z)/len,len,width,lanes,at:length});
    length+=len;peak=Math.max(peak,h,H);
  }
  if(!length)return;
  function point(d,dir){
    const q=clamp(d,0,length);
    const p=parts.find(s=>s.at+s.len>=q)??parts.at(-1);
    const l=q-p.at,f=l/p.len;
    return {way:id,at:q,dir,x:p.x+l*p.dx,z:p.z+l*p.dz,y:p.y+f*p.dy,h:p.h+f*p.dh,
      dx:dir*p.dx,dz:dir*p.dz,width:p.width,lanes:p.lanes};
  }
  function closest(v){
    let dist=Infinity,at=0;
    for(const p of parts){
      const l=clamp((v.x-p.x)*p.dx+(v.z-p.z)*p.dz,0,p.len);
      const d=Math.hypot(v.x-p.x-l*p.dx,v.z-p.z-l*p.dz);
      if(d<dist){dist=d;at=p.at+l;}
    }
    return {at,dist};
  }
  return {id,name:label(name),type,tags,scenic,parts,length,peak,point,closest};
}

// Follow a ramp through unnamed connectors. A named primary road beyond
// a short service road is useful only while the route remains unambiguous.
function destination(nav,start,edge,details){
  const queue=[[start,edge,0,null]],seen=new Set(),found=[];
  for(let n=0;n<queue.length&&n<240;n++){
    const [from,[to,s],d,via]=queue[n];
    if(seen.has(to)||d>2600)continue;
    seen.add(to);
    const name=label(s.name);
    let first=via;
    if(throughStreet(s.type)&&name){
      const a=nav.nodes[from],b=ahead(nav,from,[to,s],90),dx=b.x-a.x,dz=b.z-a.z;
      const cardinal=Math.abs(dx)>Math.abs(dz)?(dx>0?'东':'西'):(dz>0?'南':'北');
      const road={name,type:s.type,way:s.way,d,cardinal,via:via?.name};
      if(arterial(s.type)||s.type==='primary'){found.push(road);continue;}
      first??=road;
    }
    // Local driveways, yards and service bays never act as through routes.
    const next=nav.nodes[to].edges.filter(([j,t])=>j!==from&&(isLink(t.type)||throughStreet(t.type)));
    if(first&&(next.length!==1||d-first.d>1000)){found.push(first);continue;}
    if(!next.length&&via)found.push(via);
    for(const pair of next)queue.push([to,pair,d+s.len,first]);
  }
  const target=found.sort((a,b)=>a.d-b.d)[0];
  const given=label(details[edge[1].way]?.destination?.split(';')[0]);
  const name=target?.name||given||label(edge[1].name);
  const route=target?.type==='motorway'?guideCode(name,details[target.way]):'';
  const high=target?.type==='motorway'||/高架|快速路/.test(name);
  return {name,route,via:target?.via,target:target?.way,cardinal:target?.cardinal,high};
}

// Compare both outbound tangents tens of metres past the nose. Ramp and
// through edge often start tangent or share the same first few metres.
function ahead(nav,start,edge,distance){
  let prev=start;
  for(let j=0;j<32;j++){
    const [id,s]=edge,p=nav.nodes[prev],q=nav.nodes[id];
    if(distance<=s.len)return {x:p.x+(q.x-p.x)*distance/s.len,z:p.z+(q.z-p.z)*distance/s.len};
    const next=q.edges.filter(([i])=>i!==prev);
    edge=next.find(([,r])=>r.way===s.way)??(next.length===1?next[0]:null);
    if(!edge)return q;
    prev=id;distance-=s.len;
  }
  return nav.nodes[prev];
}

export function roadLimits(tags){
  const badges=[];
  if(/^\d{1,3}$/.test(tags.maxspeed)&&Number(tags.maxspeed)>0)badges.push(tags.maxspeed+'');
  if(/^\d+(\.\d+)?$/.test(tags.maxheight)&&Number(tags.maxheight)>0)badges.push(tags.maxheight+'m');
  if(tags.hgv==='no')badges.push('禁货');
  return badges;
}

export function elevatedPlan(nav,features,source,transport,ground,authored=built,guidance={},widthOf,existing,blocked,withRoads){
  const roads=new Map(),lookup=new Map(),details=Object.create(source);
  const put=r=>{if(r){r.profile=guideProfile(r.type,r.tags,guidance.samples);roads.set(r.id,r);}};
  function attributes(id){
    const data=guidance.tags?.[sourceId(id)];
    if(data)details[id]={...data,...source[id]};
    return details[id]??{};
  }
  for(const [kind,id,name,type,level,points] of features){
    if(kind!=='road'||!authored.has(id)&&!highway(type))continue;
    const tags=attributes(id);
    if(authored.has(id)){
      put(trace(id,name,type,tags,authored.get(id),ground,false));
    }else if(level===0&&!tags.tunnel){
      // Motorways retain their guide system at grade, including the final
      // few metres between an elevated ramp and the toll plaza.
      const w=widthOf?.(type,tags)||+tags.width||+tags.lanes*3.25||(isLink(type)?4.5:11);
      const lanes=roadLanes(tags,w);
      put(trace(id,name,type,tags,points.slice(1).map(([X,Z],i)=>
        [points[i][0],points[i][1],0,X,Z,0,w,lanes]),ground,false));
    }
  }
  for(const [id,name,type,w,,pts] of transport.decks){
    const access=transport.access[id];
    if(access?.tunnel==='yes')continue;
    if(!access&&(!arterial(type)||!name))continue;
    if(!trafficDeck(type))continue;
    const tags={...attributes(id),...access};
    const lanes=roadLanes(access,w);
    put(trace(id,name,type,tags,pts.slice(1).map(([X,Z,H=0],i)=>
      [pts[i][0],pts[i][1],pts[i][2]??0,X,Z,H,w,lanes]),ground,!access));
  }
  const incoming=new Map();
  for(const s of nav.segments){
    if(!roads.has(s.way))continue;
    if(!lookup.has(s.way))lookup.set(s.way,[]);
    lookup.get(s.way).push(s);
    for(const [a,b,ok] of [[s.a,s.b,s.forward],[s.b,s.a,s.backward]])if(ok){
      if(!incoming.has(b))incoming.set(b,[]);
      incoming.get(b).push([a,s]);
    }
  }
  // A pier or a board must not run through a crossing flyover.
  const grid=new Map(),cell=x=>Math.floor(x/40);
  function index(x,z,X,Z,w,H,h){
    const dx=X-x,dz=Z-z,d2=dx*dx+dz*dz;
    if(!d2)return;
    const seg={x,z,dx,dz,d2,w,H,h};
    for(let i=cell(Math.min(x,X)-w-1);i<=cell(Math.max(x,X)+w+1);i++)
      for(let j=cell(Math.min(z,Z)-w-1);j<=cell(Math.max(z,Z)+w+1);j++){
        const key=i*4096+j;
        if(!grid.has(key))grid.set(key,[]);
        grid.get(key).push(seg);
      }
  }
  for(const raw of authored.values())for(const [x,z,h,X,Z,H,w] of raw)index(x,z,X,Z,w/2,H,h);
  for(const [,,,w,,p] of transport.decks)for(let i=1;i<p.length;i++)
    index(p[i-1][0],p[i-1][1],p[i][0],p[i][1],w/2,p[i][2],p[i-1][2]);
  function overhead(p){
    for(const off of [-.49,0,.49]){
      const x=p.x-p.dz*p.width*off,z=p.z+p.dx*p.width*off;
      for(const s of grid.get(cell(x)*4096+cell(z))??[]){
        const f=clamp(((x-s.x)*s.dx+(z-s.z)*s.dz)/s.d2,0,1);
        const dh=s.h+f*(s.H-s.h)-p.h;
        if(dh>1.2&&dh<10.1&&Math.hypot(x-s.x-f*s.dx,z-s.z-f*s.dz)<s.w+.8)return true;
      }
    }
    return false;
  }
  const plans=[],forks=[],ramps=new Map(),choices=[],plazas=[];
  function add(r,at,dir,kind,extra={},space=94){
    if(at<6||at>r.length-6)return;
    const p=r.point(at,dir);
    if((p.h<1.1&&!highway(r.type)&&kind!=='rampAhead')||p.width<3||overhead(p))return;
    // Keep sign posts clear of all splayed lanes, including those on a
    // neighbouring way. A short approach can have an overhead toll sign.
    for(const plaza of plazas){
      const {u,v}=toLocal(plaza,p.x,p.z),r=plazaTrack(plaza,v);
      if(!r||Math.abs(p.h-r.level)>4||u<r.left-p.width/2||u>r.right+p.width/2)continue;
      if(r.spread>.997)continue;
      if(kind!=='tollAhead'||plaza.osm!==extra.osm||v<40)return;
      p.width=Math.max(p.width,2*Math.max(u-r.left,r.right-u)+1.2);
    }
    if(plans.some(q=>Math.abs(q.y-p.y)<5&&gap(p,q)<(q.way===p.way?space:
      p.dx*q.dx+p.dz*q.dz>.65?Math.min(space,58):12)))return;
    const id=r.id+'/'+dir+'/'+kind+'/'+Math.round(at);
    const item={...p,id,kind,...signHardware(r,p,kind,id),name:r.name,motorway:r.type==='motorway',ref:guideCode(r.name,r.tags),
      limits:roadLimits(r.tags),scenic:r.scenic||!lookup.has(r.id),...extra};
    plans.push(item);return item;
  }
  // A toll road can be many kilometres long. Only a surveyed booth point
  // snapped to a drivable, one-way motorway link can generate a toll gate.
  for(const [osm,x,z,title,flow] of guidance.tolls??[]){
    let match;
    for(const r of roads.values()){
      if(r.type!=='motorway_link'||!lookup.has(r.id))continue;
      const s=lookup.get(r.id)[0];
      if(s.forward===s.backward)continue;
      const dir=s.forward?1:-1,{at,dist}=r.closest({x,z});
      const upstream=dir===1?at:r.length-at;
      const score=dist+(upstream<7?.35:0);
      if(dist<2.8&&(!match||score<match.score))match={r,dir,at,score};
    }
    if(!match)continue;
    const {r,dir,at}=match;
    const name=title?title.replace(/收费站$/,'')+'收费站':'收费站';
    const pos=r.point(at,dir);
    if(overhead(pos)||plans.some(q=>q.kind==='toll'&&gap(q,pos)<8))continue;
    const booth={...pos,id:'toll/'+osm,kind:'toll',name,osm,flow,scenic:false,limits:[]};
    plazas.push(booth);plans.push(booth);
  }
  const spaces=new Map(plazas.map(p=>[p,plazaSpace(p,nav,blocked)]));
  for(const p of plazas)p.layout=plazaLayout(p,plazas,nav,ground,roads,existing,blocked,spaces);
  for(const {way,dir,at,name,osm} of plazas){
    const r=roads.get(way);
    // Work backwards across OSM way cuts, but never through a choice of exits.
    const approaches=upstream(r,at,dir,true);
    for(const group of [[120,100,80,60,40],[300,250,200]]){
      for(const d of group){
        const spot=locate(approaches,d);
        if(spot&&add(spot.road,spot.at,spot.dir,'tollAhead',{name,osm,distance:d},65))break;
      }
    }
  }
  function upstream(road,at,dir,toll=false){
    const result=[],seen=new Set();
    let start=0;
    while(start<2150&&!seen.has(road.id)){
      seen.add(road.id);
      const len=dir===1?at:road.length-at;
      result.push({road,at,dir,start,end:start+len});
      start+=len;
      const spans=lookup.get(road.id);
      if(!spans?.length)break;
      const i=dir===1?spans[0].a:spans.at(-1).b;
      const links=(incoming.get(i)??[]).filter(([,s])=>{
        const prev=roads.get(s.way);
        return prev&&prev.type===road.type&&(toll||prev.name===road.name)&&s.way!==road.id;
      });
      if(links.length!==1||nav.nodes[i].edges.filter(([,s])=>roads.has(s.way)).length>1)break;
      const [,prev]=links[0],next=roads.get(prev.way);
      const from=road.point(dir===1?0:road.length,dir);
      dir=prev.b===i?1:-1;at=dir===1?next.length:0;
      const to=next.point(at,dir);
      if(gap(from,to)>5||Math.abs(from.y-to.y)>1.25)break;
      road=next;
    }
    return result;
  }
  function locate(path,d){
    const p=path.find(o=>d>=o.start&&d<o.end);
    if(!p)return;
    return {road:p.road,dir:p.dir,at:p.at-(d-p.start)*p.dir,chain:p.start,anchor:p.at};
  }
  for(const [i,ins] of incoming){
    const node=nav.nodes[i];
    for(const [from,s] of ins){
      const road=roads.get(s.way);
      if(road.peak<2.4&&!highway(road.type))continue;
      const out=node.edges.filter(([j,t])=>j!==from&&(isLink(t.type)||arterial(t.type)));
      if(out.length!==2||!out.some(([,r])=>isLink(r.type)))continue;
      const dir=s.b===i?1:-1,spot=road.closest(node);
      if(spot.dist>12)continue;
      const p=road.point(spot.at,dir);
      const offset=pair=>{const a=ahead(nav,i,pair,55);return (a.z-node.z)*p.dx-(a.x-node.x)*p.dz;};
      const pair=out.map(e=>({edge:e,lateral:offset(e)})).sort((a,b)=>a.lateral-b.lateral);
      if(pair[1].lateral-pair[0].lateral<.6)continue;
      const through=pair.find(b=>!isLink(b.edge[1].type)&&!isLink(s.type));
      const exits=pair.map(({edge,lateral},j)=>{
        const main=through?.edge===edge,way=edge[1].way;
        const dest=main?{name:label(edge[1].name)||road.name||'主线'}:destination(nav,i,edge,details);
        if(main&&road.type==='motorway')dest.route=guideCode(dest.name,road.tags);
        return {...dest,way,main,side:main?0:j?1:-1,lateral};
      });
      if(exits.some(b=>!b.name))continue;
      if(exits[0].name===exits[1].name){
        if(!exits.every(e=>e.cardinal)||exits[0].cardinal===exits[1].cardinal)continue;
        for(const e of exits)e.toward=e.cardinal;
      }
      const fork={way:road.id,dir,at:spot.at,node:i,exits};
      choices.push(fork);
    }
  }
  // Place the last decision first. Do not lead the driver past another exit
  // while counting down, even if the next link shares the same road name.
  function approach(f,kind,d,space){
    const path=upstream(roads.get(f.way),f.at,f.dir);
    for(const span of path){
      if(span.start>d+95)break;
      for(const prior of choices){
        if(prior===f||prior.way!==span.road.id||prior.dir!==span.dir)continue;
        const gap=(span.at-prior.at)*span.dir+span.start;
        if(gap>0&&gap<d+(kind==='advance'?110:35))return;
      }
    }
    const p=locate(path,d);
    return p&&add(p.road,p.at,p.dir,kind,{fork:f.node,exits:f.exits,distance:d,chain:p.chain,anchor:p.anchor},space);
  }
  for(const f of choices){
    const {decision}=roads.get(f.way).profile;
    for(const d of [decision,55,42,70,29,20,85,12])if(approach(f,'fork',d,50)){
      forks.push(f);
      for(const e of f.exits)if(!e.main){
        if(!ramps.has(e.way))ramps.set(e.way,[]);
        ramps.get(e.way).push({dest:e,node:f.node});
      }
      break;
    }
  }
  for(const f of forks){
    for(const group of roads.get(f.way).profile.advance){
      for(const d of group)if(approach(f,'advance',d,125))break;
    }
  }
  for(const r of roads.values()){
    if(!isLink(r.type)||r.peak<1.75&&!highway(r.type)||r.length<37)continue;
    const spans=lookup.get(r.id);
    if(!spans?.length)continue;
    const s=spans[0],dir=s.forward?1:-1;
    if(s.forward&&s.backward)continue;
    const start=dir===1?0:r.length,stop=r.length-start;
    const confirmations=ramps.get(r.id);
    if(confirmations){
      for(const {dest,node} of confirmations){
        const base=r.closest(nav.nodes[node]).at;
        const next=choices.find(f=>f.way===r.id&&f.dir===dir&&(f.at-base)*dir>1);
        const length=Math.abs((next?.at??stop)-base);
        if(length<27)continue;
        for(const d of [clamp(length*.38,20,145),.55*length,.72*length,.28*length,.82*length,.15*length]){
          if(add(r,base+d*dir,dir,'confirm',{dest,after:node},60))break;
        }
      }
      continue;
    }
    if(r.type==='motorway_link'&&r.length<120)continue;
    const dest=destination(nav,dir===1?s.a:spans.at(-1).b,
      dir===1?[s.b,s]:[spans.at(-1).a,spans.at(-1)],details);
    const h=r.point(stop,dir).h-r.point(start,dir).h;
    const enters=dest.high&&r.point(start,dir).h<2;
    const leaves=dest.target&&!dest.high&&r.point(stop,dir).h<2&&h< -1.5;
    const kind=enters?'entry':leaves?'exit':'ramp';
    for(const d of [clamp(r.length*.38,20,145),.55*r.length,.72*r.length,.28*r.length,.82*r.length,.15*r.length]){
      if(add(r,start+d*dir,dir,kind,{dest},70))break;
    }
  }
  // Simulated advance warnings follow the *actual* directed joins/curves.
  // They are intentionally unnumbered: imported way tags, not generator
  // heuristics, are the only possible source of posted speeds or exit IDs.
  for(const [i,ins] of incoming){
    const n=nav.nodes[i],through=ins.filter(([,s])=>arterial(s.type));
    if(!through.length||!n.edges.some(([,s])=>arterial(s.type)))continue;
    for(const [from,link] of ins){
      if(!isLink(link.type))continue;
      const rr=roads.get(link.way),d=link.b===i?1:-1,a=rr.closest(n);
      if(rr.scenic||rr.peak<1.4||a.dist>2.7)continue;
      const q=rr.point(a.at,d);
      const safe=through.map(([,s])=>roads.get(s.way)).filter(r=>!r.scenic&&r.id!==rr.id).find(r=>{
        const v=r.closest(n);return v.dist<2.7&&Math.abs(r.point(v.at,1).y-q.y)<.6;
      });
      if(!safe)continue;
      // Through traffic must continue forward out of the same merge nose.
      const exit=n.edges.some(([j,s])=>{
        const v=nav.nodes[j],len=Math.hypot(v.x-n.x,v.z-n.z);
        return j!==from&&arterial(s.type)&&len>.1&&((v.x-n.x)*q.dx+(v.z-n.z)*q.dz)/len>.5;
      });
      if(!exit)continue;
      const route=upstream(rr,a.at,d);
      for(const distance of [78,58,98,41,23]){
        const p=locate(route,distance);
        if(p&&add(p.road,p.at,p.dir,'mergeAhead',{decision:i,guide:safe.name||'主线',distance},64))break;
      }
    }
  }
  for(const r of roads.values()){
    if(r.scenic||r.peak<2.4||!isLink(r.type)||r.length<74)continue;
    const spans=lookup.get(r.id),one=r.tags.oneway;
    const dirs=spans?.length?(spans[0].forward?[1]:[]).concat(spans[0].backward?[-1]:[]):
      one==='-1'?[-1]:['yes','1','true'].includes(one)?[1]:[1,-1];
    for(const dir of dirs){
      const sample=l=>r.point(dir===1?l:r.length-l,dir);
      const start=sample(0),finish=sample(r.length);
      if(start.h<1.2&&finish.h>start.h+2){
        const target=r.name||'高架匝道';
        for(const l of [24,14,36,9,52])if(add(r,dir===1?l:r.length-l,dir,'rampAhead',{guide:target},65))break;
      }
      // Find a coherent bend sustained across three chords; ignore isolated
      // noisy survey vertices and never draw a warning beyond the bend.
      let placed=-Infinity;
      for(let l=36;l+36<r.length;l+=12){
        if(l-placed<320)continue;
        const a=sample(l-18),b=sample(l),c=sample(l+18),d=sample(l+36);
        const yaw=(u,v)=>Math.atan2(v.x-u.x,v.z-u.z);
        const angle=(u,v)=>Math.atan2(Math.sin(v-u),Math.cos(v-u));
        const t=angle(yaw(a,b),yaw(b,c)),u=angle(yaw(b,c),yaw(c,d));
        if(t*u<=0||Math.abs(t+u)<.47||Math.abs(t+u)>1.9)continue;
        for(const advance of [48,64,33,78]){
          const pos=l-advance;
          if(pos>6&&add(r,dir===1?pos:r.length-pos,dir,'bendAhead',{side:t+u>0?-1:1},85)){placed=l;break;}
        }
      }
    }
  }
  for(const r of roads.values()){
    if(!arterial(r.type)||r.peak<2.4&&!highway(r.type)||r.length<125)continue;
    const spans=lookup.get(r.id);
    const direction=spans?.length?spans[0].forward!==spans[0].backward?(spans[0].forward?1:-1):0:
      r.tags.oneway==='-1'?-1:['yes','1','true'].includes(r.tags.oneway)?1:0;
    if(!spans?.length&&(!r.name||r.length<240))continue;
    const dir=direction||1;
    const count=Math.max(1,Math.floor(r.length/(spans?.length?r.profile.spacing:780)));
    for(let j=0;j<count;j++){
      const kind=!direction||!spans?.length?'identity':j%3===1&&r.length>960?'led':'main';
      if(!r.name&&kind!=='led')continue;
      for(const delta of [0,63,-63,122,-122]){
        const a=r.length*(j+.5)/count+delta;
        if(add(r,dir===1?a:r.length-a,dir,kind,{both:!direction},kind==='identity'?320:175))break;
      }
    }
  }
  withRoads?.(roads);
  return {plans,forks,plazas};
}
