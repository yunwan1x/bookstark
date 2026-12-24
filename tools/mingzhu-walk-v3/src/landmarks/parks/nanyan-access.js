import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printBoard,printMarquee,reflectiveBollard} from '../landmark-kit.js';
import {shoreMaterial} from '../swan/swan-lake.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';

export const nanyanNorthMetro={name:'南艳湖北',surface:'nanyanNorthStationB',
  keys:['nanyanNorthStationA','nanyanNorthStationB','nanyanNorthStationC','nanyanNorthStationD'],
  exits:[
    ['A','皖投云锦台',true,'始信路东侧 · 石门路北侧 · 无障碍电梯'],
    ['B','南艳湖公园',true,'石门路侧 · 游戏步行示意'],
    ['C','佳通轮胎',false,'始信路西侧 · 无障碍电梯'],
    ['D','佳元工业纤维',false,'始信路西侧 · 石门路北侧'],
  ].map(([label,destination,east,hint])=>({key:'nanyanNorthStation'+label,label,destination,east,hint,
    detail:label==='B'?'游戏内可沿石门路步行；公告接驳站名为南艳湖北站东，未核实与 B 口的对应。':hint+'。再次查询可切换出口。'})),
};

const access=[
  [[2211.8,953.4],[2210.4,947.5],[2210.15,933.5],[2212.5,924.2],[2217.0,918.5],[2224.3,914.5],[2252.2,914.7],[2329.2,914.2],[2410.9,913.0]],
  [[2428.8,912.0],[2445.5,911.9],[2448.4,910.5],[2451.9,910.5],[2455.0,911.9],
    [2499.8,913.5],[2510.4,916.2],[2516.7,923.9],[2523.6,939.0]],
  [[2551.5,939.0],[2562.7,933.5],[2577.3,929.4],[2596.6,932.7],[2610.6,929.0]],
];
const crossings=[[access[0].at(-1),access[1][0]],[access[1].at(-1),access[2][0]]];
const stationBlue='#35546a',parkGreen='#345e51';
const parkGateBollard={shaft:[.51,.14,.94],band:[.85,.15,.062]};

function crossing(T,k,ends){
  const path=pathLine(ends),paint=interiorFinish(T,'powderCoat');
  for(let s=1.55;s<path.length-1.3;s+=.84){
    const [x,z,yaw]=path.at(s);
    k.finishBox(paint,x,.139,z,3.15,.013,.43,'#e2e0d1',yaw);
  }
  for(const t of [0,path.length]){
    const [x,z,yaw]=path.at(t),dir=t?-1:1;
    tactileStrip(k,[[x-Math.sin(yaw)*dir*.75,z-Math.cos(yaw)*dir*.75],[x,z]],.152);
  }
  return path;
}

function shelter(T,root,k,x,z){
  const metal=interiorFinish(T,'steel');
  const glass=new T.MeshPhysicalMaterial({color:0xa3c2bf,transparent:true,opacity:.28,metalness:.0,roughness:.21,depthWrite:false});
  const trim='#485f63';
  k.finishBox(interiorFinish(T,'outdoorPavers'),x,.118,z,8.25,.12,3.63,'#b3b9ae');
  k.finishBox(metal,x,3.03,z-.12,8.13,.11,2.83,'#849e9d');
  k.box(x,2.82,z-1.45,8.17,.32,.21,trim);
  for(const u of [-3.72,0,3.72]){
    k.finishBox(metal,x+u,1.49,z+1.14,.108,2.99,.126,'#748380');
    k.solid(x+u,z+1.14,.10,.12,3.0);
  }
  for(const u of [-1.86,1.86]){
    k.finishBox(glass,x+u,1.62,z+1.14,3.59,2.28,.024,'#e6e8dc');
    k.box(x+u,.54,z+1.15,3.66,.11,.085,trim);
    k.box(x+u,1.91,z+1.118,3.6,.044,.020,'#e2dfcc');
    k.solid(x+u,z+1.14,1.80,.07,2.81);
  }
  const title=printMarquee({tag:'换乘',title:'南艳湖北站东',sub:'BUS',color:stationBlue,accent:'#d9bc6b'},4.05/.27);
  k.face(x,2.82,z-1.567,4.05,.27,title,Math.PI,true,512);
  k.bench(x-.88,z+.48,2.75,Math.PI);
  transitBoard(k,root,x+3.02,z+.41,Math.PI,{title:'南艳湖北站接驳专线',rows:[['→','东华园 · 近湖苑'],['→','福禄园 · 安庐小区'],['←','地铁 7 号线 B 口']],color:stationBlue,width:1.31,height:1.15,level:1.62});
  return {x:x-.88,z:z+.48,yaw:Math.PI,stand:[x-.88,z-.30]};
}

export function nanyanAccess(ctx,parent,ground,solid){
  const {T,materials}=ctx,root=new T.Group();root.name='南艳湖北站 B 口 · 公园步行接驳';parent.add(root);
  const kit=landmarkKit(T,materials,root,ground,solid);
  const paving=shoreMaterial(T,'stone'),curb=interiorFinish(T,'outdoorPavers',0xa6b2a6);
  const lineMaterial=new T.MeshStandardMaterial({color:0xc8b57e,roughness:.94,side:T.DoubleSide});
  const paths=access.map((points,i)=>{
    const path=pathLine(points),width=i===2?1.69:1.62;
    pathStrip(T,root,i===2?'清潭路 · 入园步道':'石门路 · 地铁出口步行道',path,width,(x,z)=>ground(x,z)+.156,paving);
    for(const side of [-1,1]){
      const edge=points.map(([x,z],j)=>{
        const a=points[Math.max(0,j-1)],b=points[Math.min(points.length-1,j+1)],yaw=Math.atan2(b[0]-a[0],b[1]-a[1]);
        return [x+side*width*Math.cos(yaw),z-side*width*Math.sin(yaw)];
      });
      pathStrip(T,root,'人行道缘石',pathLine(edge),.071,(x,z)=>ground(x,z)+.174,curb);
    }
    return path;
  });
  const cross=crossings.map(ends=>crossing(T,kit,ends));
  for(const [a,b] of [[[2211.1,950.6],[2210.4,947.1]],[[2225.5,914.0],[2234.5,914.04]]]){
    pathStrip(T,root,'地铁口条形盲道',pathLine([a,b]),.19,(x,z)=>ground(x,z)+.161,lineMaterial);
  }
  const seats=[shelter(T,root,kit,2260.8,917.55)];
  for(const [i,x] of [2249,2256,2267,2277,2291,2302,2315].entries()){
    const z=923.85+(i%3)*1.18;
    kit.tree(x,z,6.8+(i%3)*.63,i%4?'camphor':'plane',520+i);
    kit.shrub(x+1.24,z-.36,1.7,.76,1.2,'osmanthus',925+i);
  }
  const signs=[
    [2216.6,945.9,-.17,'南艳湖北站 B 口',[['↑','南艳湖公园 · 步行'],['↑','石门路公交接驳']],stationBlue],
    [2405.1,917.5,-Math.PI/2,'石门路',[['↑','清潭路过街'],['↓','地铁 B 口 · 公交']],stationBlue],
    [2520.8,944.7,-Math.PI/2,'清潭路人行横道',[['↑','过街进入南艳湖公园'],['↓','石门路 · 地铁 B 口']],parkGreen],
    [2582.6,925.1,-Math.PI/2,'南艳湖公园',[['↑','北岸湿地 · 环湖跑道'],['↓','清潭路 · 石门路']],parkGreen],
    [2604.1,934.3,-Math.PI/2,'南艳湖公园步行口',[['↑','北岸湿地 · 智慧跑道'],['↓','清潭路 · 地铁接驳']],parkGreen],
  ];
  for(const [x,z,yaw,title,rows,color] of signs)transitBoard(kit,root,x,z,yaw,{title,rows,color,width:1.7,height:1.04,level:1.58});
  for(const z of [926.1,931.9]){
    reflectiveBollard(kit.cyl,2607.3,z,'#a8b2a2','#ded1a4',parkGateBollard);
  }
  const lightSites=[];
  for(const [i,[x,z]] of [[2229.5,917.0],[2285.3,917.2],[2334.3,917.4],[2377.3,917.0],
    [2469.2,916.9],[2508.0,921.0],[2559.0,938.8],[2585.0,933.2],[2604.5,925.2]].entries()){
    kit.cyl(x,2.23,z,.092,4.4,.092,'#627478');kit.box(x,4.407,z-.18,.23,.10,.55,'#61757a');
    kit.box(x,4.347,z-.27,.156,.021,.35,'#f1e4b9');lightSites.push({x,z:z-.27,y:ground(x,z)+4.35,kind:'path'});
    if(i%2===0)kit.tree(x+.8,z+2.1,5.1+(i%3)*.57,i<6?'camphor':'ginkgo',2191+i);
  }
  kit.finish();
  const people=arrivingPeople(ctx,root,ground,[
    {name:'地铁 B 口 · 出站乘客',points:[...access[0].slice(0,7),[2253.2,914.8]],offset:7,pace:1.4},
    {name:'石门路 · 公交乘客',waitingName:'南艳湖北站东 · 候车乘客',points:[[2251.3,914.6],[2255.3,915],[2261.2,916.0]],offset:6,wait:12},
    {name:'石门路 · 前往地铁',points:[[2276.2,914.7],[2266.0,914.4],[2245.8,914.6],[2226,914.4]],offset:10,pace:1.23},
    {name:'公园入口 · 散步游客',waitingName:'公园入口 · 查看导视',points:[[2608.3,929.1],[2597,933.4],[2583.3,930.7]],offset:4,wait:4.3},
  ],7);
  const crossingPhase=(time,i)=>{
    const path=cross[i],span=path.length/1.37,cycle=2*span+9;
    const t=(time+i*8.7)%cycle,reverse=t>=span+3,step=reverse?cycle-t-3:t;
    const [x,z,yaw]=path.at(Math.max(0,Math.min(path.length,step*1.37)));
    return {x,z,yaw:yaw+(reverse?Math.PI:0),moving:step>0&&step<span};
  };
  const pedestrians=cross.map(()=>actor(ctx,root,0));
  return {root,paths,cross,lightSites,seats,
    views:{nanyanNorthStationB:{label:'南艳湖北站 B 口 · 游戏步行点',pose:[2211.8,953.4,Math.atan2(2207-2211.8,973.1-953.4)]},
      nanyanNorthBus:{label:'南艳湖北站东 · 公交接驳',pose:[2256.5,914.5,1.06]},
      nanyanNorthCross:{label:'清潭路 · 南艳湖人行横道',pose:[2521.2,938.0,Math.PI/2]},
      nanyanNorthPark:{label:'南艳湖 · 清潭路步行入口',pose:[2601.8,929.7,1.54]}},
    update(player,t){
      root.visible=!player.overview&&player.x>2070&&player.x<2745&&player.z>772&&player.z<1110;
      if(!root.visible)return;
      people(player,t);
      for(const [i,person] of pedestrians.entries()){
        const p=crossingPhase(t,i);
        person.group.visible=Math.hypot(p.x-player.x,p.z-player.z)<87;
        person.group.name=p.moving?'清潭路片区 · 行人过街':'清潭路片区 · 等候过街';
        if(person.group.visible)walk(person,t,p.x,ground(p.x,p.z)+.118,p.z,p.yaw,p.moving?.63:0);
      }
    },
    yielding(time,next,previous){
      if(!previous)return false;
      for(const [i,path] of cross.entries()){
        const [x,z]=path.at(path.length*.5);
        if(Math.abs(next.z-z)>15||Math.abs(next.x-x)>22)continue;
        const p=crossingPhase(time,i);if(!p.moving)continue;
        const sn=Math.sin(next.heading),cs=Math.cos(next.heading),dx=p.x-next.x,dz=p.z-next.z;
        const ahead=dx*sn+dz*cs,lateral=Math.abs(dx*cs-dz*sn);
        if(ahead>-.12&&ahead<(next.halfLength??2)+1.60&&lateral<(next.halfWidth??1)+.58&&
          Math.hypot(dx,dz)<=Math.hypot(p.x-previous.x,p.z-previous.z)+.01)return true;
      }
      return false;
    },
  };
}
