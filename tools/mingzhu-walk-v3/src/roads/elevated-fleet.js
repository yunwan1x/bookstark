// Ambient traffic follows the actual rendered bridge spans, not an x/z road mask.
// Relief and surface Y are kept separately at both ends (stacked decks can share x/z).
// We only join motor-permitted adjoining lane ends at the same height and direction.
import {laneSplit, laneShift, directionLanes} from './street-navigation.js';

const cell=100,clamp=(v,a,b)=>Math.max(a,Math.min(v,b));
const key=(x,z)=>Math.floor(x/cell)+','+Math.floor(z/cell);
const hash=s=>{let v=2166136261;for(const c of String(s))v=Math.imul(v^c.charCodeAt(0),16777619);return v>>>0;};
const allowed=t=>!['private','no','customers','permit'].includes(t.motorcar??t.motor_vehicle??t.vehicle??t.access)&&(!t.tunnel||t.tunnel==='no');
const roadOK=t=>/^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|service)(?:_link)?$/.test(t);
const lerp=(a,b,f)=>a+(b-a)*f;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=(p,q,f)=>({x:lerp(p.x,q.x,f),z:lerp(p.z,q.z,f),deckY:lerp(p.deckY,q.deckY,f),deckHeight:lerp(p.deckHeight,q.deckHeight,f)});

export function elevatedFleet(roads,nav,ground,distribute){
  const joints=new Map(),lanes=[],sites=new Map(),covered=new Set();let slots=0;
  function joint(x,z,y,h){
    // Match surveyed nodes rather than joining ways which merely cross nearby.
    const k=Math.round(x*10)+','+Math.round(z*10),bucket=joints.get(k)??[];
    let j=bucket.find(p=>Math.abs(p.y-y)<.32&&Math.abs(p.h-h)<.32);
    if(!j){j={x,z,y,h,out:[]};bucket.push(j);joints.set(k,bucket);}
    return j;
  }
  function at(e,f,seed){
    const shift=laneShift(e.s,e.dir===1?0:1,seed);
    const x=lerp(e.a.x,e.b.x,f)-e.dz*shift,z=lerp(e.a.z,e.b.z,f)+e.dx*shift;
    return {x,z,deckY:lerp(e.a.y,e.b.y,f),deckHeight:lerp(e.a.h,e.b.h,f)};
  }
  for(const r of roads.values()){
    if(r.scenic||!roadOK(r.type)||!allowed(r.tags)||r.peak<.4&&!/motorway/.test(r.type))continue;
    const one=r.tags.oneway,forward=one!=='-1',back=one==='-1'||(!['yes','1','true'].includes(one)&&r.tags.junction!=='roundabout'&&r.type!=='motorway');
    const salt=hash(r.id);const raised=r.peak>1.2;
    // Continue at-grade motorway links in the same directed chain but do not
    // seed extra bridge cars on an unrelated flat motorway.
    let cursor=[0,1].map((_,i)=>14+((salt+i*19)%23)),previous=[];
    for(const p of r.parts){
      const a=joint(p.x,p.z,p.y,p.h),b=joint(p.x+p.dx*p.len,p.z+p.dz*p.len,p.y+p.dy,p.h+p.dh);
      if(a===b||p.width<3.1)continue;
      const n=clamp(p.lanes||Math.round(p.width/3.25),1,12);
      const nForward=forward&&!back?n:!forward?0:laneSplit(r.tags,n);
      const s={a:0,b:1,lanes:n,forwardLanes:nForward,width:p.width,forward,backward:back};
      for(const [k,dir,ok] of [[0,1,forward],[1,-1,back]]){
        if(!ok)continue;
        const e={a:dir===1?a:b,b:dir===1?b:a,dx:dir*p.dx,dz:dir*p.dz,dir,len:p.len,r,s};
        lanes.push(e);e.a.out.push(e);
        if(previous[k]){const prev=previous[k];if(dir===1&&prev.b===e.a)prev.along=e;
          if(dir===-1&&e.b===prev.a)e.along=prev;}
        previous[k]=e;
        const cnt=directionLanes(s,dir===1?0:1);
        for(;cursor[k]<p.at+p.len;cursor[k]+=r.type.endsWith('link')?34:30){
          if(!raised||!cnt)continue;
          const parity=Math.floor(cursor[k]/30)+k;const seed=(parity%cnt+.5)/cnt;
          const f=clamp((cursor[k]-p.at)/p.len,0,1),frac=dir===1?f:1-f,pos=at(e,frac,seed);
          if(pos.deckHeight<1.15)continue;
          const row={...pos,y:pos.deckY,heading:Math.atan2(e.dx,e.dz),way:r.id,name:r.name||'高架匝道',zone:'mixed',
            main:!r.type.endsWith('link'),elevated:true,id:340000000+slots++,fleetLane:seed,dir,edge:e,frac};
          const bin=key(pos.x,pos.z);let group=sites.get(bin);if(!group)sites.set(bin,group=[]);group.push(row);covered.add(r.id);
        }
      }
    }
  }
  function choices(e){
    if(e.to)return e.to;
    // No midspan crossing, U-turn or joining a different level at an overpass.
    return e.to=e.b.out.filter(o=>o.b!==e.a&&e.dx*o.dx+e.dz*o.dz>.36);
  }
  function groundSeed(e,seed,end){
    if(Math.abs(e.b.h)>.45||!nav?.nearby)return;
    let best;
    const row=nav.nearby({x:e.b.x,z:e.b.z,level:0},s=>s.way!==e.r.id&&!roads.has(s.way)&&roadOK(s.type),null,20);
    for(const {s,f,gap} of row){
      if(gap>2.5)continue;
      for(const [from,to,ok] of [[s.a,s.b,s.forward],[s.b,s.a,s.backward]]){
        if(!ok)continue;
        const a=nav.nodes[from],b=nav.nodes[to];
        if(Math.abs(a.elevation??0)>.45||Math.abs(b.elevation??0)>.45||(from===s.a?1-f:f)*s.len<1)continue;
        const dx=(b.x-a.x)/s.len,dz=(b.z-a.z)/s.len,alignment=e.dx*dx+e.dz*dz;
        if(alignment<.55)continue;
        const cost=gap+4*(1-alignment);
        if(!best||cost<best.cost)best={cost,way:s.way,heading:Math.atan2(dx,dz)};
      }
    }
    return best&&{...end,...best,fleetLane:seed,level:0};
  }
  // A source never wraps at a visible endpoint. Seed only where there is a
  // continuous itinerary, including a real low ramp-to-surface connection.
  function create(source,joinGround){
    const seed=source.fleetLane,id=source.id;
    const path=[];let atEnd=false,d=0,e=source.edge,f=source.frac,tail;
    function append(pos,meta){
      const prev=path.at(-1),step=prev?dist(prev,pos):0;
      if(prev&&step<.002)return;
      path.push({...pos,at:d+=step,...meta});
    }
    function meta(e){return {way:e.r.id,name:e.r.name,bridge:true,width:e.s.width};}
    append(at(e,f,seed),meta(e));
    function extend(){
      const out=choices(e);
      let next;
      if(out.length===1)next=out[0];
      if(out.length>1){
        // A minority use a real adjoining exit instead of following the mainline.
        const sorted=out.slice().sort((a,b)=>(b===e.along?4:0)-(a===e.along?4:0)+
          ((b.r.name===e.r.name?2:0)-(a.r.name===e.r.name?2:0))+
          (b.dx-a.dx)*e.dx+(b.dz-a.dz)*e.dz);
        const pick=hash(id+'/'+e.r.id+'/'+Math.round(e.b.x)+'/'+Math.round(e.b.z));
        next=sorted[pick%5===0?pick%sorted.length:0];
      }
      const end=at(e,1,seed);
      if(!next){
        append(end,meta(e));const g=groundSeed(e,seed,end);
        if(g&&joinGround)tail=joinGround(g);
        atEnd=true;return;
      }
      const start=at(next,0,seed),mid=point(end,start,.5);
      const blendA=Math.min(4,(1-f)*e.len*.36),blendB=Math.min(4,next.len*.36);
      if(blendA>.01)append(at(e,1-blendA/e.len,seed),meta(e));
      append(mid,meta(e));if(blendB>.01)append(at(next,blendB/next.len,seed),meta(next));
      e=next;f=blendB/e.len;
    }
    function ensure(v){for(let n=0;n<2048&&!atEnd&&d<v;n++)extend();}
    ensure(255);if(atEnd&&!tail&&d<254)return null;
    function sample(v){
      if(tail&&v>=d){
        const p=tail.at(v-d);
        // A true surface course uses the normal terrain height resolver.
        // Do not carry the bridge/start seed's old deckY across onto the ground.
        const {deckY,deckHeight,deckRise,pitch,...q}=p;
        return {...q,bridge:!!q.bridge};
      }
      v=clamp(v,0,d);let lo=0,hi=path.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(path[mid].at<=v)lo=mid;else hi=mid;}
      const a=path[lo],b=path[hi],ratio=a===b?0:(v-a.at)/(b.at-a.at);
      const q={...point(a,b,ratio),way:b.way,name:b.name,width:b.width,bridge:true};
      return distribute?distribute(q,seed):q;
    }
    function pose(v){
      v=Math.max(0,v);ensure(v+12);
      // Keep a short history for look-behind queries on an indefinitely roaming course.
      if(path.length>256&&path[96].at<v-100)path.splice(0,96);
      if(tail&&v>=d)return sample(v);
      const p=sample(v),a=sample(Math.max(0,v-.85)),b=sample(v+.85),c=sample(v+6.5);
      const heading=dist(a,b)>.001?Math.atan2(b.x-a.x,b.z-a.z):Math.atan2(e.dx,e.dz);
      const delta=Math.atan2(c.x-b.x,c.z-b.z)-heading;
      const grade=(b.deckY??ground(b.x,b.z))-(a.deckY??ground(a.x,a.z));
      return {...p,deckRise:p.deckHeight,heading,pitch:Math.atan2(grade,Math.max(.05,dist(a,b))),turn:Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))),
        // At a clipped map boundary come to rest; no teleports or cross-deck flips.
        limit:atEnd&&!tail?Math.sqrt(4.2*Math.max(0,d-v-.5)):undefined,
        visible:true};
    }
    return {at:pose,preview:pose,total:Infinity};
  }
  function sources(player,initial){
    const x=player.x,z=player.z,i=Math.floor(x/cell),j=Math.floor(z/cell),out=[];
    for(let a=i-3;a<=i+3;a++)for(let b=j-3;b<=j+3;b++)for(const p of sites.get(a+','+b)??[]){
      const dx=x-p.x,dz=z-p.z,n=Math.hypot(dx,dz);
      if(n<(initial?18:166)||n>(initial?195:253)||!initial&&(dx*p.edge.dx+dz*p.edge.dz)/n<.26)continue;
      const cost=n+(p.main?0:5)+p.id%11;out.push([cost,p]);
    }
    return out.sort((a,b)=>a[0]-b[0]).map(row=>row[1]);
  }
  function nearby(player,radius=150){
    const x=player.x,z=player.z,r2=radius*radius;
    for(let i=Math.floor((x-radius)/cell);i<=Math.floor((x+radius)/cell);i++)
      for(let j=Math.floor((z-radius)/cell);j<=Math.floor((z+radius)/cell);j++)
        for(const p of sites.get(i+','+j)??[])if((p.x-x)**2+(p.z-z)**2<=r2)return true;
    return false;
  }
  return {sources,create,nearby,slots,ways:covered.size,links:lanes.length};
}
