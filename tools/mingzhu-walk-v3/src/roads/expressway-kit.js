// Calibration notes and dated sources are in DISTRICT-GENERATION.md.
// The survey is a prior for sizing scenery. Never invent a posted limit,
// change a turn, or derive a physical road's width from this distribution.
import {city} from '../core/city-kit.js';

function quantile(hist,fallback){
  const xs=Object.entries(hist??{}).map(([x,n])=>[Number(x),n]).sort((a,b)=>a[0]-b[0]);
  let n=xs.reduce((s,[,w])=>s+w,0)/2;
  for(const [value,w] of xs)if((n-=w)<=0)return value;
  return fallback;
}
export function guideProfile(type,tags,samples){
  const sample=samples?.[type],ramp=type.endsWith('_link');
  const speed=Number(tags.maxspeed)||quantile(sample?.maxspeed,ramp?40:type==='motorway'?100:80);
  const lanes=Number(tags.lanes)||quantile(sample?.lanes,ramp?1:3);
  return {speed,lanes,spacing:ramp?180:speed>=100?640:480,
    // Keep about 2.5 s between the last board and the split at nominal speed.
    decision:Math.round(speed/3.6*2.5/5)*5,
    advance:ramp?[[300,200,100]]:[[500,400,300,200,150],[1000,900,800],[2000]]};
}

export function signHardware(r,p,kind,id){
  const wide=p.width>=11||p.lanes>=3||p.width>=9&&r.profile.lanes>=3;
  const narrow=p.width<7;
  const split=kind==='fork'||kind==='advance';
  const choices=narrow?['arm','brace']:wide||split?['truss','beam']:['beam','brace'];
  // Structural family and finish repeat on the same corridor. Lamp brackets
  // and rear bracing can differ between individual installations.
  const corridor=r.type+'/'+(r.name||r.id);
  return {frame:city.pick(corridor,'guide-frame/'+kind,choices),
    steel:city.pick(corridor,'guide-steel',['#b5beb9','#aab6b9','#cad1cd','#99acb0']),
    lamps:city.pick(id,'guide-light',[true,false])};
}

// Channel widths and island size are in metres. Sample counts remain
// separate from the number that fits around a particular OSM approach.
export const plazaDimensions={etc:3.5,mixed:3.2,wide:4.5,island:2.2,shoulder:.5};
const examples={
  '金寨路收费站':{in:6,out:9,style:'cable',letters:'#efc569',depth:29},
  '集贤路收费站':{in:8,out:12,style:'wing',letters:'#c33625',depth:19},
  '包河大道收费站':{in:8,out:12,style:'beam',letters:'#c33625',depth:22},
};
const families=['beam','wing','cable'];
const clip=(x,a,b)=>Math.min(b,Math.max(a,x));
const ease=x=>x*x*(3-2*x);
export const toLocal=(p,x,z)=>({u:-(x-p.x)*p.dz+(z-p.z)*p.dx,v:-(x-p.x)*p.dx-(z-p.z)*p.dz});
export const toWorld=(p,u,v)=>[p.x-p.dz*u-p.dx*v,p.z+p.dx*u-p.dz*v];

// Measure usable land once on each side. A connecting way often starts
// inside the toll footprint, so exclude only the links through this booth.
export function plazaSpace(p,nav,blocked){
  const cap={left:48,right:48};
  const point={x:p.x,z:p.z};
  const links=nav.nearby(point,s=>s.type==='motorway_link',null,24);
  const same=new Set(links.filter(n=>n.gap<4).map(n=>n.s.way));
  same.add(p.way);
  const around=nav.nearby(point,s=>!same.has(s.way),null,128).filter(n=>n.gap<68);
  function conflict(x,z){
    if(blocked?.(x,z))return true;
    return around.some(({s})=>{
      const a=nav.nodes[s.a],b=nav.nodes[s.b],X=x-a.x,Z=z-a.z,dx=b.x-a.x,dz=b.z-a.z;
      const f=clip((X*dx+Z*dz)/(s.len*s.len),0,1);
      if(Math.abs(a.elevation+(b.elevation-a.elevation)*f-p.h)>5)return false;
      const clear=s.type==='motorway'?9:s.type==='motorway_link'?4.7:6;
      return (X-dx*f)**2+(Z-dz*f)**2<clear**2;
    });
  }
  for(const side of [-1,1]){
    for(let d=5;d<48;d+=1){
      if([-18,-15,-12,-9,-6,-3,0,3,6,9,12,15,18].some(v=>conflict(...toWorld(p,side*d,v)))){
        cap[side<0?'left':'right']=d-.4;break;
      }
    }
  }
  return cap;
}

// Leave the through lane on the surveyed car route. Try all left/right
// splits before reducing island widths or giving up a requested channel.
function fitChannels(cap,base,seed,truck){
  const {wide,etc,mixed,shoulder}=plazaDimensions;
  for(let count=base;count>0;count--){
    const manual=count===1||truck?1:Math.max(1,Math.round(count*city.pick(seed,'plaza-mixed',[.25,1/3,.4])));
    for(const island of [plazaDimensions.island,2,1.8]){
      let best;
      for(let pivot=0;pivot<count;pivot++){
        const lanes=[],islands=[0];
        for(let i=0;i<count;i++){
          const label=i>=count-manual?'ETC / 人工':truck&&i===count-2?'ETC 货车':'ETC 客车';
          const w=i===pivot?wide:label.includes('人工')?mixed:etc;
          const x=islands.at(-1)+(island+w)*.5;
          lanes.push({x,w,label});islands.push(x+(island+w)*.5);
        }
        const shift=lanes[pivot].x;
        for(const l of lanes)l.x-=shift;
        for(let i=0;i<islands.length;i++)islands[i]-=shift;
        const left=islands[0]-island/2-shoulder,right=islands.at(-1)+island/2+shoulder;
        if(count>1&&(-left>cap.left||right>cap.right))continue;
        if(!best||Math.abs(left+right)<Math.abs(best.left+best.right))best={lanes,islands,island,left,right};
      }
      if(best)return best;
    }
  }
}

export function plazaLayout(p,all,nav,ground,roads,existing,blocked,spaces){
  const seed=p.name==='收费站'?p.osm:p.name,ref=examples[p.name]??{};
  const style=ref.style??city.pick(seed,'plaza-roof',families);
  const base=ref[p.flow]??city.pick(seed,'plaza-size',[4,6,8]);
  const fitted=existing&&p.name==='金寨路收费站';
  let cap;
  if(fitted){
    const theta=existing.angle,sign=p.flow==='in'?1:-1;
    p.dx=Math.cos(theta)*sign;p.dz=-Math.sin(theta)*sign;
    const [x,z]=existing.centre;
    const local=toLocal(p,x,z);
    p.x-=p.dx*local.v;p.z-=p.dz*local.v;
    p.y=ground(p.x,p.z);
    cap={left:-local.u-.4,right:existing.span/2+local.u-.2};
  }else{
    cap={...(spaces?.get(p)??plazaSpace(p,nav,blocked))};
    for(const other of all){
      if(p===other)continue;
      const {u,v}=toLocal(p,other.x,other.z);
      if(Math.abs(v)>70||Math.abs(u)>100)continue;
      const side=u<0?'left':'right',outer=u<0?'right':'left';
      // The carriageway squeezed by a building can use more of the
      // central reserve. Both directions compute complementary shares.
      const opposite=spaces?.get(other);
      const bias=opposite&&other.name===p.name?clip((opposite[outer]-cap[outer])*.25,-9,9):0;
      cap[side]=Math.min(cap[side],Math.abs(u)/2-2+bias);
    }
  }
  const channels=fitChannels(cap,base,seed,p.name==='金寨路收费站'&&p.flow==='in');
  const {left,right}=channels;
  const shell={style,base,...channels,depth:ref.depth??city.pick(seed,'plaza-depth',[18,20,22]),
    roof:city.pick(seed,'plaza-cladding',['#aebfce','#bccbd1','#c7caca']),
    glass:city.pick(seed,'plaza-glass',['#234759','#29515a','#345167']),
    letters:ref.letters??city.pick(seed,'plaza-letters',['#d44934','#efc569']),fitted:!!fitted};
  // Raise the table just enough to span uneven terrain at the booth line.
  for(const x of channels.islands)for(const v of [-12,0,12])
    p.y=Math.max(p.y,ground(...toWorld(p,x,v))+p.h);
  const approach=[];
  // Project the directed carriageway onto the transverse profiles, so
  // even a bend immediately beyond the canopy merges into its own road.
  for(const r of roads.values()){
    if(r.type!=='motorway_link')continue;
    for(const s of r.parts){
      const a=toLocal(p,s.x,s.z),b=toLocal(p,s.x+s.dx*s.len,s.z+s.dz*s.len);
      if(Math.min(a.v,b.v)>135||Math.max(a.v,b.v)<-135||Math.min(Math.abs(a.u),Math.abs(b.u))>45)continue;
      if((s.dx*p.dx+s.dz*p.dz)*(r.tags.oneway==='-1'?-1:1)<.52)continue;
      approach.push({a,b,s});
    }
  }
  const extent=p.name==='包河大道收费站'?81:108;
  const rows=[],ways=new Set([p.way]);
  for(let v=-extent;v<=extent;v+=3){
    let best=Infinity,u=0,h=p.h,way=p.way;
    for(const {a,b,s} of approach){
      const t=clip((v-a.v)/(b.v-a.v),0,1);
      const x=a.u+t*(b.u-a.u),d=Math.abs(v-a.v-t*(b.v-a.v))*4+Math.abs(x);
      if(d>=best)continue;
      best=d;u=x;h=s.h+t*s.dh;way=s.id;
    }
    ways.add(way);
    // The nearest end of the raised Jinzhai approach retains its deck grade.
    const start=15;
    const f=ease(clip((Math.abs(v)-start)/(extent-start),0,1));
    const spread=fitted?ease(clip((Math.abs(v)-start)/53,0,1)):f;
    const center=u*ease(clip((Math.abs(v)-12)/21,0,1));
    const level=fitted?h*clip((Math.abs(v)-10)/35,0,1):h;
    rows.push({v,center,level,left:center+left*(1-spread)-p.width*.5*spread,
      right:center+right*(1-spread)+p.width*.5*spread,spread});
  }
  return {...shell,rows,extent,ways:[...ways]};
}

export function plazaTrack(p,v){
  const {rows,extent}=p.layout;
  if(Math.abs(v)>extent)return;
  const f=(v+extent)/3,i=Math.min(Math.floor(f),rows.length-2),a=rows[i],b=rows[i+1];
  const value=k=>a[k]+(b[k]-a[k])*(f-i);
  return {left:value('left'),right:value('right'),center:value('center'),level:value('level'),spread:value('spread')};
}
// Fill dips under the booths, fading the correction to zero along the
// original road. The same elevation drives the mesh and vehicle tyres.
export function plazaRise(p,r,terrain){
  return r.level+Math.max(0,p.y-p.h-terrain)*(1-r.spread);
}
// Keep the strategic route on OSM. Expand only its passage through a plaza,
// so the driving controller and local traffic follow the painted fan.
function throughPlaza(path,plaza){
  const {lanes,extent,ways,rows}=plaza.layout;
  let enter=-1,leave=-1,first,last;
  for(let i=1;i<path.length;i++){
    if(!ways.includes(path[i].way))continue;
    const a=toLocal(plaza,path[i-1].x,path[i-1].z),b=toLocal(plaza,path[i].x,path[i].z);
    if(b.v>=a.v||a.v< -extent||b.v>extent)continue;
    if(enter===-1){enter=i;first=a;}
    leave=i;last=b;
  }
  if(enter<0||first.v<0||last.v>0)return path;
  const start=toLocal(plaza,path[0].x,path[0].z);
  const here=plazaTrack(plaza,start.v);
  const inside=here&&here.spread<.8&&start.u>=here.left&&start.u<=here.right&&start.v>=0;
  const wanted=inside?(start.u-here.center)/(1-here.spread):0;
  const penalty=l=>Math.abs(l.x-wanted)+(inside||l.label==='ETC 客车'?0:8);
  const lane=lanes.reduce((a,b)=>penalty(a)<=penalty(b)?a:b);
  const out=inside?[path[0]]:path.slice(0,enter);
  const from=inside?start.v:Math.min(extent,first.v),to=Math.max(-extent,last.v);
  const add=r=>{
    const [x,z]=toWorld(plaza,r.center+lane.x*(1-r.spread),r.v),a=out.at(-1);
    if(Math.hypot(x-a.x,z-a.z)>.45)out.push({x,z,way:plaza.way,name:plaza.name});
  };
  add({...plazaTrack(plaza,from),v:from});
  for(let j=rows.length-1;j>=0;j--){
    const r=rows[j];
    if(r.v<from&&r.v>to)add(r);
  }
  add({...plazaTrack(plaza,to),v:to});
  if(last.v< -extent-.45)out.push(path[leave]);
  return out.concat(path.slice(leave+1));
}
export function plazaPhysics(plazas,ground){
  const byWay=new Map();
  for(const p of plazas)for(const id of p.layout.ways){
    if(!byWay.has(id))byWay.set(id,[]);
    byWay.get(id).push(p);
  }
  return {
    route(path){
      const crossed=new Set();
      for(const q of path)for(const p of byWay.get(q.way)??[])crossed.add(p);
      for(const p of crossed)path=throughPlaza(path,p);
      return path;
    },
    // A vehicle's own lane seed stays fixed when its controller samples
    // ahead to check following distance, steer, brake or move its camera.
    distribute(q,seed){
      for(const p of byWay.get(q.way)??[]){
        const {u,v}=toLocal(p,q.x,q.z),r=plazaTrack(p,v);
        if(!r||r.spread>=1||Math.abs(u-r.center)>6)continue;
        const lanes=p.layout.lanes;
        const lane=lanes[Math.min(lanes.length-1,Math.floor(seed*lanes.length))];
        [q.x,q.z]=toWorld(p,r.center+lane.x*(1-r.spread),v);
        break;
      }
      return q;
    },
    pace(x,z,y){
      for(const p of plazas){
        if(Math.abs(x-p.x)>100||Math.abs(z-p.z)>100)continue;
        const {u,v}=toLocal(p,x,z),r=plazaTrack(p,v);
        if(!r||u<r.left||u>r.right||Math.abs(v)>62)continue;
        const surface=ground(x,z);
        if(Math.abs(y-surface-plazaRise(p,r,surface))>2)continue;
        return 5.4+Math.max(0,Math.abs(v)-14)*.22;
      }
      return Infinity;
    },
    level(x,z,y,reach){
      for(const p of plazas){
        if(Math.abs(p.x-x)>140||Math.abs(p.z-z)>140)continue;
        const {u,v}=toLocal(p,x,z),r=plazaTrack(p,v);
        if(r&&u>=r.left&&u<=r.right){
          const h=plazaRise(p,r,ground(x,z));
          if(Math.abs(y-h)<=reach)return h;
        }
      }
    },
    blocked(x,z,y,driving){
      for(const p of plazas){
        if(Math.abs(p.x-x)>53||Math.abs(p.z-z)>53)continue;
        const {u,v}=toLocal(p,x,z),pad=driving?1.02:.34;
        if(Math.abs(v)<12+pad&&Math.abs(p.y-ground(x,z)-y)<2.2&&p.layout.islands.some(a=>Math.abs(u-a)<p.layout.island*.5+pad))return true;
      }
      return false;
    }
  };
}
