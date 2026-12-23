import {actor,seatActor,walk} from '../../gameplay/daily-life.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printBoard,binBodyAndLid} from '../landmark-kit.js';
import {nanyanShore} from './nanyan-terrain.js';
import {insideRing} from './qingyuan-terrain.js';
import {shoreMaterial} from '../swan/swan-lake.js';

export const greenwayIds=['1305654353','1524525777','1524525778'];
const colors=[['紫',0x7c648a],['蓝',0x567b95],['黄',0xa79159],['绿',0x567f64],['红',0x945c51]];
const retreats=[[403,'西岸'],[979,'南岸'],[1660,'体育园湖岸'],[2340,'白鹭洲'],[3100,'北塘'],[3824,'北岸湿地']];

const northBinProfile={body:{y:.48,w:.34,h:.83,d:.36},lid:{y:.91,w:.35,h:.04,d:.37}};
const shift=(x,z,yaw,u,v=0)=>[x+u*Math.cos(yaw)+v*Math.sin(yaw),z-u*Math.sin(yaw)+v*Math.cos(yaw)];
function offset(points,distance){
  return points.map(([x,z],i)=>{
    const a=points[(i+points.length-2)%(points.length-1)],b=points[(i+1)%(points.length-1)];
    return shift(x,z,Math.atan2(b[0]-a[0],b[1]-a[1]),distance);
  });
}

function findLayBy(course,meters,ground,boundary,trees){
  for(const change of [0,7,-7,15,-15,25,-25,39,-39,63,-63]){
    const s=meters+change,[x,z,heading]=course.at(s);
    for(const side of [-1,1]){
      const yaw=heading-side*Math.PI/2;
      const [X,Z]=shift(x,z,heading,side*6.62),[wx,wz]=shift(X,Z,yaw,0,2.36);
      const pad=[[-3.38,-2.08],[3.38,-2.08],[-3.38,2.47],[3.38,2.47]];
      const height=ground(X,Z);
      if(![...pad.map(([u,v])=>shift(X,Z,yaw,u,v)),[wx,wz]].every(([a,b])=>
        insideRing(boundary,a,b)&&nanyanShore(a,b,20)>2.8&&Math.abs(ground(a,b)-height)<.35))continue;
      if(trees.some(t=>Math.hypot(t.x-X,t.z-Z)<4.05))continue;
      return {s,x:X,z:Z,yaw,approach:[shift(x,z,heading,side*2.76),[wx,wz],[X,Z]]};
    }
  }
  throw Error('南艳湖环湖驿站缺少陆面点位 '+meters);
}

function pavilion(T,k,root,ground,site,name,index,course,color){
  const {x,z,yaw,approach,s}=site;
  const at=(u,v)=>shift(x,z,yaw,u,v);
  const part=(u,h,v,w,d,l,c)=>{
    const [X,Z]=at(u,v);k.box(X,h,Z,w,d,l,c,yaw);
  };
  const post='#4f655d',edge='#88988d';
  pathStrip(T,root,name+'驿站 · 步道接引',pathLine(approach),1.36,(x,z)=>ground(x,z)+.132,shoreMaterial(T,'stone'));
  part(0,.08,-.12,6.55,.15,4.38,'#aeb7a3');
  part(0,2.91,-.10,6.58,.146,4.33,'#8b9786');
  part(0,2.80,1.99,6.46,.19,.16,post);
  for(const u of [-3.0,3.0])for(const v of [-1.88,1.72]){
    const point=at(u,v);part(u,1.40,v,.115,2.81,.115,post);part(u,.151,v,.21,.294,.21,edge);
    k.solid(point[0],point[1],.10,.10,2.81);
  }
  for(let i=-8;i<=8;i++)part(i*.366,2.79,-.38,.088,.086,3.66,i%2?'#a3825e':'#b5956c');
  const [bx,bz]=at(-.66,-1.10),stand=at(-.66,-.23);
  k.bench(bx,bz,3.10,yaw);
  const [tapX,tapZ]=at(2.35,-1.07);
  k.finishBox(interiorFinish(T,'steel'),tapX,.58,tapZ,.71,1.11,.54,'#b9c6b9',yaw);
  part(2.35,1.148,-1.07,.68,.075,.57,'#91a49b');
  part(2.35,1.209,-1.23,.588,.067,.052,'#789389');
  part(2.35,1.29,-1.28,.040,.22,.046,'#aabdb9');
  part(2.35,1.398,-1.22,.040,.038,.18,'#aabdb9');
  k.solid(tapX,tapZ,.35,.28,1.22,0,yaw);
  for(const [i,paint] of ['#53776e','#686f62'].entries()){
    const u=-2.6+i*.37,v=-1.10,[X,Z]=at(u,v);
    if(name==='北岸湿地')binBodyAndLid(part,u,v,northBinProfile,paint,edge);
    else {
      part(u,.48,v,.34,.83,.36,paint);part(u,.91,v,.35,.04,.37,edge);
    }
    k.solid(X,Z,.17,.18,.91,0,yaw);
  }
  const [tx,tz]=at(0,2.087);
  k.face(tx,2.80,tz,4.69,.30,printBoard({tag:'南艳湖公园 · '+String(index+1).padStart(2,'0'),title:name+'驿站',color}),yaw,true,512);
  const [sx,sz]=at(1.83,1.06),[px,pz]=at(1.83,1.125),[u,v]=at(1.83,1.78);
  part(1.83,.61,1.06,.12,1.22,.14,post);part(1.83,1.40,1.06,1.28,.68,.13,post);
  k.solid(sx,sz,.64,.08,1.75,0,yaw);
  const title=name+' · 环湖里程',sub='本段 '+(s/1000).toFixed(2)+' 公里 · 全程 '+(course.length/1000).toFixed(2)+' 公里。驿站有饮水点、座椅和垃圾分类。';
  k.face(px,1.40,pz,1.22,.61,printBoard({tag:'智慧运动 · 环湖全程',title:(s/1000).toFixed(2)+' 公里',sub:'饮水 · 座椅 · 分类回收',color}),yaw,true,310);
  const [lx,lz]=at(.2,1.78);
  part(.2,2.675,1.78,1.0,.065,.12,'#e7e1b8');
  return {seat:{x:bx,z:bz,yaw,stand},info:{x:u,z:v,title,sub},light:{x:lx,z:lz,y:ground(lx,lz)+2.65,kind:'path'}};
}

export function nanyanGreenway(ctx,parent,data,ground,solid,trees){
  const {T,materials}=ctx,root=new T.Group();root.name='南艳湖 · 五色环湖跑道';parent.add(root);
  const points=greenwayIds.flatMap((id,i)=>data.trails[id][1].slice(i?1:0));
  const course=pathLine(points),run=pathLine(offset(points,-1.71)),walkway=pathLine(offset(points,1.12));
  const paint=new T.MeshStandardMaterial({color:0xd3d6cc,roughness:.92,side:T.DoubleSide});
  const asphalt=cityFinish(new T.MeshStandardMaterial({color:0x647173,side:T.DoubleSide,roughness:.94}),'asphalt');
  pathStrip(T,root,'南艳湖 · 环湖散步道',walkway,1.63,(x,z)=>ground(x,z)+.107,asphalt);
  for(const [i,[label,shade]] of colors.entries()){
    const surface=shoreMaterial(T,'sand');surface.color.setHex(shade);
    const from=run.length*i/colors.length,to=run.length*(i+1)/colors.length;
    pathStrip(T,root,label+'色塑胶跑道',run,1.20,(x,z)=>ground(x,z)+.109,surface,[from,to]);
  }
  for(const lane of [-2.90,-.52,2.73])pathStrip(T,root,'环湖步道 · 边线',pathLine(offset(points,lane)),.034,(x,z)=>ground(x,z)+.113,paint);
  const k=landmarkKit(T,materials,root,ground,solid);
  const shelters=retreats.map(([s,name],i)=>pavilion(T,k,root,ground,findLayBy(course,s,ground,data.boundary,trees),name,i,course,'#385e51'));
  for(const [i,[s]] of retreats.entries()){
    const shadeTrees=['camphor','plane','willow','camphor','ginkgo'];
    for(const [j,step] of [-56,-39,-23,-13,13,27,44,63].entries()){
      const [x,z,yaw]=course.at(s+step),side=j%2?1:-1,[X,Z]=shift(x,z,yaw,side*(4.92+j%3*.51));
      if(!insideRing(data.boundary,X,Z)||nanyanShore(X,Z,13)<1.8||trees.some(t=>Math.hypot(t.x-X,t.z-Z)<4.25))continue;
      const h=6.8+(i+j*2)%5*.58,kind=shadeTrees[(i+j)%shadeTrees.length];
      k.tree(X,Z,h,kind,5182+i*13+j);trees.push({x:X,z:Z,h});
      if(j%3===0)k.shrub(X+.9,Z+.74,1.9,.69,1.42,'osmanthus',5182+i*23+j);
    }
  }
  for(let s=0;s<course.length;s+=500){
    const [x,z,yaw]=course.at(s),[X,Z]=shift(x,z,yaw,-2.15);
    k.face(X,.115,Z,1.4,.48,printBoard({tag:'南艳湖',title:(s/1000).toFixed(1)+' KM',color:'#445956'}),yaw,false,192);
    const panel=root.children.at(-1);panel.rotation.set(-Math.PI/2,yaw,0,'YXZ');
  }
  k.finish();
  const slots=Array.from({length:38},(_,i)=>({s:(i+.37)*course.length/38,pace:i%3?2.27+i%5*.12:1.19,runner:i%3!==0}));
  const occupants=shelters.map(()=>null);
  function update(player,t){
    for(const [i,s] of slots.entries()){
      const [x,z,yaw]=course.at((s.s+t*s.pace)%course.length),visible=!player.overview&&Math.hypot(x-player.x,z-player.z)<103;
      if(visible){
        s.actor??=actor(ctx,root,i%4,!s.runner&&i%4===0,s.runner?'athlete':undefined);
        s.actor.group.visible=true;s.actor.group.name=s.runner?'南艳湖绿道 · 跑友':'南艳湖绿道 · 散步行人';
        const [X,Z]=shift(x,z,yaw,s.runner?-1.26-i%3*.36:.76+i%3*.47);
        walk(s.actor,t,X,ground(X,Z)+.113,Z,yaw,s.runner?.94:.53);
      }else if(s.actor)s.actor.group.visible=false;
    }
    for(const [i,{seat}] of shelters.entries()){
      const active=!player.overview&&Math.hypot(seat.x-player.x,seat.z-player.z)<62&&(t+i*14)%50<29;
      if(active){
        const guest=occupants[i]??=actor(ctx,root,i%4);
        guest.group.visible=true;guest.group.name='南艳湖驿站 · 休息游客';
        const [x,z]=shift(seat.x,seat.z,seat.yaw,-.91);
        seatActor(guest,t,x,z,seat.yaw,ground(x,z)+.596-.865*(guest.stride??1));
      }else if(occupants[i])occupants[i].group.visible=false;
    }
  }
  const north=shelters.at(-1).info;
  return {course,shelters,update,lightSites:shelters.map(s=>s.light),
    view:{nanyanRunway:{label:'南艳湖 · 北岸智慧跑道',pose:[north.x,north.z,shelters.at(-1).seat.yaw+Math.PI]}},
    rest(x,z){return shelters.map(s=>s.seat).find(s=>Math.hypot(x-s.stand[0],z-s.stand[1])<1.05);},
    read(x,z){return shelters.map(s=>s.info).find(s=>Math.hypot(x-s.x,z-s.z)<1.23);},
  };
}
