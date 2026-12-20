import {pathLine,pathStrip} from '../landmarks/parks/feicui-lake.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../transit/transit-frontage.js';
import {pilotFootfall} from './footfall-pilot.js';

const cellSize=40;
const cell=(x,z)=>Math.floor(x/cellSize)+','+Math.floor(z/cellSize);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
const footKinds=new Set(['footway','pedestrian','path']);
const streetKinds=new Set(['primary','secondary','tertiary','residential','unclassified','living_street','service']);
const labels={
  home:['居民慢行入口','居民出入小区','住户在入口等候','#556a52'],
  shop:['沿街店铺','行人走向沿街店铺','顾客在门外等候','#805d44'],
  transit:['步行换乘','旅客走向出入口','旅客查看换乘导视','#3a596d'],
  park:['景区步行入口','游客走向入口','游客查看游览导视','#4d6551'],
  civic:['公共步行入口','访客走向入口','访客等候入场','#505e6e'],
  works:['人行通道','步行进入园区','园区职工在门旁等候','#62574a'],
};

export function pedestrianLinkSites(places,doors,buses){
  const anchors=[
    ['runyuanBlock3','home','华地润园 3 栋'],['huadiSouthGate','home','华地润园南门'],
    ['huadiWestParkingAisle','home','华地润园西门'],['lianhuaWestBlocks','home','莲花路住宅庭院'],
    ['mallWalk','shop','正大广场一号门'],['lianhuaMarketFrontage','shop','莲花路菜市场'],
    ['samsStationWalk','shop','山姆南门步行线'],['oufengShopWalk','shop','欧风街'],
    ['oldTownStreet','shop','淮河路步行街'],['westDaputou','shop','大铺头菜市场'],
    ['leijieGate','shop','罍街入口'],['leijieNightMarket','shop','罍街夜市'],
    ['swanLibrary','transit','图书馆站'],['swanA','transit','天鹅湖站 A 口'],
    ['feicuiParkStationB','transit','翡翠公园站 B 口'],['qingyuanExit3','transit','安大磬苑校区站'],
    ['nanyanUniversityB','transit','合肥大学站 B 口'],['nanyanSouthD','transit','南艳湖南站 D 口'],
    ['southRailMetro','transit','合肥南站地铁换乘'],['southNorthSquare','transit','合肥南站北广场'],
    ['southSouthSquare','transit','合肥南站南广场'],['luogangAirportGate','transit','骆岗机场入口'],
    ['botMetro-dashu-0','transit','大蜀山站'],['oldTownGate','park','逍遥津南门'],
    ['swanNorth','park','天鹅湖北岸'],['feicuiLakePlaza','park','翡翠湖广场'],
    ['nanyanWestCycle','park','南艳湖西岸'],['luogangTerminal','civic','骆岗旧航站楼'],
    ['luogangNorthCycle','park','骆岗公园骑行入口'],['dashuNorth','park','大蜀山半边街'],
    ['dashuEast','park','大蜀山东线登山口'],['zooEast','park','合肥野生动物园东门'],
    ['zooSouth','park','合肥野生动物园南门'],['botanicSouth','park','合肥植物园南门'],
    ['qingyuanSouth','civic','安徽大学磬苑南门'],['primaryEastGate','civic','明珠小学东门'],
    ['tianmenIndustry','works','天门湖工业园'],['shixin','works','始信路厂区沿街'],
    ['yupingIndustry','works','玉屏路厂区'],['lianhuaClinicParking','civic','莲花社区卫生服务中心'],
  ];
  const rail=new Set(anchors.filter(r=>r[1]==='transit'&&r[2].includes('站')&&!r[2].includes('广场')).map(r=>r[0]));
  const named=anchors.flatMap(([key,kind,name])=>places[key]?[{key,kind,name,pose:places[key],metro:rail.has(key),priority:true}]:[]);
  for(const stop of buses){
    const key=stop.key;
    if(/^(?:swan|qingyuan|luogang|pool|dashu)Bus/.test(key))
      named.push({key,kind:'transit',name:stop.name,pose:stop.spawn,priority:true});
  }
  for(const entry of doors.gates){
    const pose=doors.destinations.get(entry.key);
    if(pose)named.push({key:entry.key,kind:entry.kind==='rail'?'transit':'civic',name:entry.name,pose,priority:true});
  }
  const byBlock=new Map();
  for(const door of doors.shops){
    const key=Math.floor(door.x/410)+','+Math.floor(door.z/410),block=byBlock.get(key)??[];
    block.push({key:door.key,kind:'shop',name:door.name,pose:door.arrival,priority:false});byBlock.set(key,block);
  }
  const blocks=[...byBlock.values()];
  for(let i=0;blocks.some(block=>i<block.length);i++)for(const block of blocks)if(block[i])named.push(block[i]);
  return named;
}

function pathIndex(features,roadDetails,streets){
  const index=new Map();
  function add(x,z,X,Z,name,mapped){
    const length=Math.hypot(X-x,Z-z);
    if(length<1.1)return;
    const segment={x,z,dx:(X-x)/length,dz:(Z-z)/length,length,name,mapped};
    for(let a=Math.floor(Math.min(x,X)/cellSize);a<=Math.floor(Math.max(x,X)/cellSize);a++){
      for(let b=Math.floor(Math.min(z,Z)/cellSize);b<=Math.floor(Math.max(z,Z)/cellSize);b++){
        const key=a+','+b,rows=index.get(key)??[];
        rows.push(segment);index.set(key,rows);
      }
    }
  }
  for(const [kind,id,name,type,level,points] of features){
    if(kind!=='road'||level!==0||!footKinds.has(type))continue;
    const tags=roadDetails[id]??{};
    if(tags.bridge==='yes'||tags.access==='private'||tags.foot==='no')continue;
    for(let i=1;i<points.length;i++)add(...points[i-1],...points[i],name||'人行步道',true);
  }
  for(const way of streets.ways){
    const {name,tags,width,type}=way;
    if(!streetKinds.has(type)||tags.access==='private'||tags.foot==='no'||tags.bridge==='yes'||
      ['no','none','separate'].includes(tags.sidewalk)||!name)continue;
    for(const side of [-1,1]){
      const tag=side<0?'right':'left';
      if(['no','separate'].includes(tags['sidewalk:'+tag])||tags.sidewalk===(side<0?'left':'right'))continue;
      for(const s of way.segments){
        const edge=width*.5+1.62,u=s.dz*edge*side,v=-s.dx*edge*side;
        add(s.x+u,s.z+v,s.x+u+s.dx*s.len,s.z+v+s.dz*s.len,name+'人行道',false);
      }
    }
  }
  return (x,z)=>{
    const local=new Set(),a=Math.floor(x/cellSize),b=Math.floor(z/cellSize);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++)for(const s of index.get(i+','+j)??[])local.add(s);
    const targets=[];
    for(const s of local){
      const room=Math.min(s.length*.24,1.05),t=clamp((x-s.x)*s.dx+(z-s.z)*s.dz,room,s.length-room);
      const X=s.x+s.dx*t,Z=s.z+s.dz*t,distance=Math.hypot(X-x,Z-z);
      if(distance>=2.9&&distance<=22)targets.push({x:X,z:Z,distance,segment:s,along:t});
    }
    return targets.sort((a,b)=>a.distance-b.distance+(a.segment.mapped?-3.1:0)-(b.segment.mapped?-3.1:0)).slice(0,18);
  };
}

function pavementClear(path,half,ground,open){
  const n=Math.ceil(path.length/.76);
  let previous=null;
  for(let i=0;i<=n;i++){
    const [x,z,yaw]=path.at(i*path.length/n),dx=Math.cos(yaw)*half,dz=-Math.sin(yaw)*half;
    const h=ground(x,z);
    if(previous!==null&&Math.abs(previous-h)>path.length/n*.235)return false;
    previous=h;
    for(const side of [-1,0,1])if(!open(x+dx*side,z+dz*side))return false;
  }
  return true;
}

function sidewalkLanding(target,ground,open,occupied){
  const {segment:s,along}=target;
  const ends=[along,along];
  for(const [index,direction] of [[0,-1],[1,1]]){
    for(let i=1;i<=6;i++){
      const t=along+i*.77*direction,x=s.x+s.dx*t,z=s.z+s.dz*t;
      if(t<.34||t>s.length-.34||occupied(x,z,1.05)||
        ![-.81,0,.81].every(side=>open(x+s.dz*side,z-s.dx*side)))break;
      ends[index]=t;
    }
  }
  if(ends[1]-ends[0]<2.28)return null;
  const path=pathLine(ends.map(t=>[s.x+s.dx*t,s.z+s.dz*t]));
  return pavementClear(path,.81,ground,open)?path:null;
}

function plan(sites,features,roadDetails,streets,ground,open){
  const nearest=pathIndex(features,roadDetails,streets),selected=[],taken=new Map();
  const usedNear=(x,z,limit)=>{
    const a=Math.floor(x/cellSize),b=Math.floor(z/cellSize);
    for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
      if((taken.get(i+','+j)??[]).some(([X,Z])=>Math.hypot(X-x,Z-z)<limit))return true;
    }
    return false;
  };
  for(const site of sites){
    if(selected.length>=96)break;
    const [x,z,yaw,level=0]=site.pose,half=site.kind==='transit'?1.08:.91;
    if(Math.abs(level)>.25||!open(x,z)||usedNear(x,z,site.priority?7.4:13.5))continue;
    const targets=nearest(x,z);
    let choice;
    for(const t of targets){
      const s=t.segment,tangent=Math.abs(((x-t.x)*s.dx+(z-t.z)*s.dz)/t.distance);
      if(tangent>.79)continue;
      const [X,Z]=[t.x,t.z];
      if(usedNear(X,Z,2.35))continue;
      const approaches=[[[x,z],[X,Z]]];
      // Bring the paving to the public side of a station opening. Route
      // around the kiosk if the closest footway runs behind it.
      const sn=Math.sin(yaw),cs=Math.cos(yaw);
      const front=(a,b)=>open(a,b)&&(!site.metro||(a-x)*sn+(b-z)*cs<=.17||
        Math.abs((a-x)*cs-(b-z)*sn)>3.24||(a-x)*sn+(b-z)*cs>14);
      if(site.metro)for(const u of [-4.68,4.68])approaches.push([[x,z],[x-1.94*sn,z-1.94*cs],
        [x+u*cs-1.94*sn,z-u*sn-1.94*cs],[X,Z]]);
      if(t.distance>=8){
        const ahead=[x-Math.sin(yaw)*2.2,z-Math.cos(yaw)*2.2];
        const approach=(ahead[0]-x)*(X-x)+(ahead[1]-z)*(Z-z);
        if(approach>t.distance*.52)approaches.unshift([[x,z],ahead,[X,Z]]);
      }
      const landing=s.mapped?null:sidewalkLanding(t,ground,front,usedNear);
      if(!s.mapped&&!landing)continue;
      for(const points of approaches){
        const path=pathLine(points);
        if(path.length>(site.metro?33:24)||!pavementClear(path,half,ground,front))continue;
        const [a,b]=path.at(path.length*.58);
        if(!usedNear(a,b,1.85))choice={...site,points,path,half,target:t,landing};
        break;
      }
      if(choice)break;
    }
    if(!choice)continue;
    selected.push(choice);
    for(const path of [choice.path,choice.landing].filter(Boolean))for(let d=0;d<=path.length;d+=1.35){
      const [x,z]=path.at(d),key=cell(x,z),points=taken.get(key)??[];
      points.push([x,z]);taken.set(key,points);
    }
  }
  return selected;
}

export function pedestrianLinks(ctx,scene,features,roadDetails,streets,sites,{ground,open,solid,fixtureClear,huaiheWalk}){
  const {T,materials}=ctx;
  const root=new T.Group();root.name='楼门与人行步道连接';scene.add(root);
  const pavers=interiorFinish(T,'outdoorPavers',0xc0b8a6),granite=interiorFinish(T,'outdoorPavers',0xbac0bb);
  const concrete=interiorFinish(T,'concrete',0xb7b4a6),border=interiorFinish(T,'concrete',0x7f8278);
  const links=plan(sites,features,roadDetails,streets,ground,open),activity=[],benches=[];
  const occupied=new Set();
  for(const link of links){
    const {name,kind,half,points,path,target}=link,group=new T.Group();group.name=name+' · 步行连接';root.add(group);
    link.group=group;
    const finish=kind==='transit'||kind==='civic'?granite:kind==='works'?concrete:pavers;
    const grade=(x,z,s)=>ground(x,z)+.156+.036*Math.min(1,s/.88,(path.length-s)/.84);
    pathStrip(T,group,'入口铺装石边',path,half,grade,border);
    pathStrip(T,group,'入口步行铺装',path,half-.12,(x,z,s)=>grade(x,z,s)+.011,finish);
    if(link.landing){
      pathStrip(T,group,'路侧接续石边',link.landing,.81,(x,z)=>ground(x,z)+.173,border);
      pathStrip(T,group,'路侧接续人行道',link.landing,.71,(x,z)=>ground(x,z)+.183,finish);
    }
    const kit=landmarkKit(T,materials,group,ground,solid);
    if(kind==='transit'||kind==='civic'){
      const offset=.28,start=.68,end=path.length-.91;
      const side=s=>{const [x,z,y]=path.at(s);return [x+Math.cos(y)*offset,z-Math.sin(y)*offset];};
      if(end>1.45)tactileStrip(kit,[side(start),...path.breaks.filter(s=>s>start&&s<end).map(side),side(end)],.226,true);
    }
    const [title,role,waiting,color]=labels[kind],canFit=(x,z,margin)=>{
      return fixtureClear(x,z,margin)&&[[x,z],[x-margin,z],[x+margin,z],[x,z-margin],[x,z+margin]].every(p=>
        open(...p)&&links.every(other=>other.path.locate(...p,other.half+.26)===null&&
          (!other.landing||other.landing.locate(...p,1.10)===null))&&
        !occupied.has(Math.round(p[0]*.5)+','+Math.round(p[1]*.5)));
    };
    function beside(fractions,offset,margin){
      for(const fraction of fractions)for(const side of [-1,1]){
        const [cx,cz,yaw]=path.at(path.length*fraction);
        const x=cx+Math.cos(yaw)*offset*side,z=cz-Math.sin(yaw)*offset*side;
        if(canFit(x,z,margin))return {x,z,yaw,side};
      }
    }
    const moved=link.priority&&huaiheWalk?.board(link,canFit);
    const board=moved??(link.priority&&beside([.60,.43,.74],half+1.09,.65));
    if(board){
      const {x,z,yaw,side}=board;
      const rows=moved?huaiheWalk.guideRows(link,board):[[side>0?'→':'←',name],[side>0?'←':'→',target.segment.name]];
      transitBoard(kit,group,x,z,yaw-side*Math.PI*.5,{title,rows,color,width:1.34,height:.86,level:1.26});
      occupied.add(Math.round(x*.5)+','+Math.round(z*.5));link.sign=true;
    }
    const seat=link.priority&&path.length>7&&kind!=='works'&&beside([.34,.49],half+1.67,.99);
    if(seat){
      const {x,z,yaw,side}=seat;
      const face=yaw+(side===1?-Math.PI/2:Math.PI/2);
      kit.bench(x,z,1.76,face);occupied.add(Math.round(x*.5)+','+Math.round(z*.5));link.bench=true;
      const fx=x+Math.sin(face)*.95,fz=z+Math.cos(face)*.95;
      if(open(fx,fz))benches.push({x,z,yaw:face,fx,fz,stand:[fx,fz]});
    }
    if(link.priority&&path.length>5||link.kind==='shop'&&activity.length%3===0){
      activity.push({name,role,waiting,points,case:kind==='transit'});
    }
    kit.finish();group.visible=false;
  }
  const people=arrivingPeople(ctx,root,ground,activity.map((entry,i)=>({
    name:entry.name+' · '+entry.role,waitingName:entry.name+' · '+entry.waiting,
    points:entry.points.slice().reverse(),height:()=>.199,pace:.88+(i%4)*.085,
    wait:2.3+(i%4)*1.02,hide:4+(i%5)*.6,case:entry.case,
  })),10);
  let footfall;
  return {links,root,activity,benches,get footfall(){return footfall;},
    startFootfall(places,local){return footfall??=pilotFootfall(ctx,root,places,open,ground,
      local&&{...local,features,roadDetails,links,sites});},
    rest(x,z){return benches.find(b=>Math.hypot(x-b.fx,z-b.fz)<.72);},
    update(x,z,time,overview,{smooth=false,street=true}={}){
      root.visible=!overview;
      footfall?.update(x,z,time,overview||!street,smooth);
      if(overview)return;
      for(const link of links)link.group.visible=Math.hypot(x-link.points[0][0],z-link.points[0][1])<132;
      people({x,z,overview},time);
    }};
}
