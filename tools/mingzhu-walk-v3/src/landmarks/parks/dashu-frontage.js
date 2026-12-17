import {actor,model,visitAt,walk,seatActor} from '../../gameplay/daily-life.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit} from '../landmark-kit.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {transitBoard,tactileStrip} from '../../transit/transit-frontage.js';

const PI=Math.PI;
const transform=(x,z,yaw)=>(u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
const pathSide=(path,run,side)=>{
  const [x,z,yaw]=path.at(run);
  return [...transform(x,z,yaw)(side,0),yaw];
};

function routeGraphic(path,labels,title,footer){
  const points=Array.from({length:63},(_,i)=>path.at(i*path.length/62));
  const xs=points.map(p=>p[0]),zs=points.map(p=>p[1]);
  const left=Math.min(...xs),top=Math.min(...zs),width=Math.max(...xs)-left,depth=Math.max(...zs)-top;
  return (g,w,h)=>{
    const project=([x,z])=>{
      const scale=Math.min(w*.55/Math.max(1,width),h*.49/Math.max(1,depth));
      return [w*.33+(x-left-width/2)*scale,h*.49+(z-top-depth/2)*scale];
    };
    g.fillStyle='#e3dfc9';g.fillRect(0,0,w,h);
    g.fillStyle='#345a46';g.fillRect(0,0,w,h*.195);
    g.font=`700 ${Math.round(h*.105)}px sans-serif`;g.fillStyle='#fff5de';
    g.fillText(title,w*.043,h*.139,w*.92);
    g.strokeStyle='#babb9b';g.lineWidth=1;
    for(let x=w*.041;x<w*.62;x+=w*.054){
      g.beginPath();g.moveTo(x,h*.215);g.lineTo(x,h*.786);g.stroke();
    }
    for(let y=h*.223;y<h*.80;y+=h*.096){
      g.beginPath();g.moveTo(w*.040,y);g.lineTo(w*.62,y);g.stroke();
    }
    g.strokeStyle='#577652';g.lineJoin='round';g.lineCap='round';g.lineWidth=Math.max(4,h*.018);
    g.beginPath();g.moveTo(...project(points[0]));points.slice(1).forEach(p=>g.lineTo(...project(p)));g.stroke();
    const colours=['#9e5a39','#547966','#788550','#415d54'];
    labels.forEach(([run,text],i)=>{
      const [x,z]=project(path.at(run)),line=h*(.31+.125*i);
      g.fillStyle=colours[i];g.beginPath();g.arc(x,z,h*.028,0,PI*2);g.fill();
      g.font=`bold ${Math.round(h*.048)}px sans-serif`;
      g.fillText(String(i+1),w*.66,line);
      g.fillStyle='#364c3c';g.font=`bold ${Math.round(h*.058)}px sans-serif`;
      g.fillText(text,w*.707,line,w*.268);
    });
    g.fillStyle='#657667';g.fillRect(w*.042,h*.82,w*.921,1);
    g.fillStyle='#415344';g.font=`bold ${Math.round(h*.052)}px sans-serif`;
    g.fillText(footer,w*.043,h*.92,w*.92);
  };
}

function restStation(ctx,parent,ground,solid,path,where,title,mapPath,marks,footer,pavers){
  const {T,materials}=ctx,[run,side]=where,[x,z,heading]=pathSide(path,run,side);
  const yaw=heading+PI/2,at=transform(x,z,yaw),root=new T.Group();root.name=title;parent.add(root);
  const kit=landmarkKit(T,materials,root,ground,solid);
  const oak=interiorFinish(T,'wood'),steel=interiorFinish(T,'steel'),stone=interiorFinish(T,'concrete');
  function box(u,y,v,w,h,d,tint,finish){
    const [X,Z]=at(u,v);
    if(finish)kit.finishBox(finish,X,y,Z,w,h,d,tint,yaw);
    else kit.box(X,y,Z,w,h,d,tint,yaw);
  }
  const porch=pathLine([at(0,-2.45),at(0,2.25)]);
  pathStrip(T,root,'山麓 · 石材等候平台',porch,3.17,(X,Z)=>ground(X,Z)+.103,pavers);
  pathStrip(T,root,'山麓 · 接入主步道',pathLine([at(.12,2.3),pathSide(path,run,-2.23).slice(0,2)]),1.25,(X,Z)=>ground(X,Z)+.104,pavers);
  const crown=ground(x,z)+2.88;
  box(0,2.945,-.04,6.32,.22,4.60,'#596962',steel);
  box(0,2.764,2.14,6.21,.38,.18,'#795f46',oak);
  for(const v of [-1.79,-1.05,-.31,.43,1.17,1.91])box(0,2.73,v,6.06,.10,.091,'#90714e',oak);
  for(const u of [-2.83,2.83])for(const v of [-1.86,1.81]){
    const [X,Z]=at(u,v),base=ground(X,Z),height=crown-base-.16;
    box(u,.18,v,.34,.34,.36,'#a39f90',stone);
    box(u,.21+height*.5,v,.155,height,.172,'#826448',oak);
    solid(X,Z,.111,.11,2.81,0,yaw);
  }
  box(0,2.668,1.98,4.95,.045,.071,'#ded6b2');
  box(-.77,1.60,-1.65,3.92,1.60,.121,'#a8946b',oak);
  for(const u of [-2.49,.92]){
    box(u,.47,-1.65,.12,.94,.13,'#6f735d',steel);
    solid(...at(u,-1.65),.09,.103,2.36,0,yaw);
  }
  const [mx,mz]=at(-.77,-1.576);
  kit.face(mx,1.602,mz,3.82,1.51,routeGraphic(mapPath,marks,title,footer),yaw,false,640);
  solid(...at(-.77,-1.65),1.93,.075,2.41,0,yaw);
  const [bx,bz]=at(1.68,-1.48);kit.bench(bx,bz,1.77,yaw);
  box(2.17,.60,.38,.58,1.02,.48,'#82938b',steel);
  box(2.17,1.11,.38,.63,.086,.55,'#899892',steel);
  box(2.17,1.167,.45,.322,.017,.305,'#4d605c');
  box(2.37,1.248,.223,.063,.205,.058,'#a6b3a9',steel);
  box(2.28,1.325,.26,.235,.053,.059,'#a6b3a9',steel);
  solid(...at(2.17,.38),.32,.275,1.31,0,yaw);
  const [vx,vz]=at(-2.20,1.85);kit.planter(vx,vz,.81,.57,67);
  kit.finish();

  const guest=actor(ctx,root,0),friend=actor(ctx,root,2);
  guest.group.name=title+' · 看路线的游客';friend.group.name=title+' · 长椅休息';
  model(ctx,guest.rig.torso,'登山背包',pack=>{
    pack.box(0,.251,-.173,.292,.42,.183,'#536b55');
    pack.ball(0,.445,-.163,.286,.165,.189,'#63806a');
    pack.box(0,.207,-.276,.243,.208,.047,'#725e47');
    for(const side of [-1,1]){
      pack.rod(side*.108,.38,-.193,side*.13,.48,.026,.037,'#585d4f');
      pack.rod(side*.13,.48,.026,side*.132,.18,.102,.036,'#5f6553');
    }
  });
  const atTrail=pathSide(path,run,-2.29).slice(0,2);
  const loop=[[0,...atTrail],[5,...at(-.65,2.10)],[9,...at(-.77,-.31),yaw+PI,'看导览'],
    [25,...at(-.77,-.31)],[29,...at(-.65,2.10)],[35,...atTrail,yaw],[47,...atTrail]];
  const [seatX,seatZ]=at(2.04,-1.40),[restX,restZ]=at(1.28,-1.40);
  const [rx,rz]=at(-.77,-.63);
  return {reading:{x:rx,z:rz,title,sub:footer},rest:{x:restX,z:restZ,yaw},center:[x,z],
    light:{x,z,y:crown-.16,kind:'path'},
    update(p,t){
      root.visible=p.overview||Math.hypot(p.x-x,p.z-z)<275;
      const show=!p.overview&&Math.hypot(p.x-x,p.z-z)<76;
      guest.group.visible=friend.group.visible=show;
      if(!show)return;
      const {x:X,z:Z,yaw:direction,moving,activity}=visitAt(loop,(t+12)%47);
      walk(guest,t,X,ground(X,Z)+.105,Z,direction,moving?.66:0);
      guest.group.userData.activity=activity??'往来';
      if(activity){
        guest.rig.head.rotation.x=-.085+.12*Math.sin(t);
        guest.rig.forearmR.rotation.x=-.7-.17*Math.sin(t*1.5);
      }
      seatActor(friend,t,seatX,seatZ,yaw,ground(seatX,seatZ)-.196);
      friend.rig.forearmL.rotation.x=-.61-.14*Math.sin(t*.6);
    },
  };
}

export function dashuFrontage(ctx,parent,ground,solid,main,north,metro){
  const {T,materials}=ctx,root=new T.Group();root.name='大蜀山 · 步道入口与地铁接续';parent.add(root);
  const pavers=cityFinish(new T.MeshStandardMaterial({color:'#a5a393',roughness:.91,side:T.DoubleSide}),'pavers');
  const [x,z]=metro,head=north.at(north.length).slice(0,2);
  const mouth=[x-1.37,z+6.85],turn=[-3951.4,-8027.5],crossing=[-3962.3,-8027.3],other=[-3972.28,-8027.22];
  const beyond=north.breaks.slice(0,-1).reverse().map(run=>north.at(run).slice(0,2));
  const route=pathLine([mouth,turn,crossing,other,[-3973.6,-8017.2],head,...beyond]);
  for(const points of [[mouth,turn,crossing],[other,[-3973.6,-8017.2],head]]){
    pathStrip(T,root,'C 口至半边街 · 人行铺装',pathLine(points),1.41,(X,Z)=>ground(X,Z)+.103,pavers);
  }
  const k=landmarkKit(T,materials,root,ground,solid);
  for(let i=0;i<8;i++){
    const sx=-3970.18+i*.83;
    k.box(sx,.128,-8027.27,.391,.017,2.56,'#dedbcc');
  }
  tactileStrip(k,[turn,crossing],.108);
  tactileStrip(k,[[-3973.15,-8020.2],other],.108);
  const dock=pathLine([mouth,turn,crossing,other,[-3973.6,-8017.2],head]);
  for(const [run,offset,back,title,rows] of [
    [1.5,2.16,false,'大蜀山站 C 口',[['↑','半边街'],['↑','森林公园北麓']]],
    [dock.length-2.8,-2.31,true,'半边街',[['↑','大蜀山站 C 口'],['↑','游园接驳站']]],
  ]){
    const [X,Z,Y]=pathSide(dock,run,offset);
    transitBoard(k,root,X,Z,Y+(back?0:PI),{title,rows,width:1.98,height:1.15,level:1.63,color:'#385949'});
  }
  k.finish();
  const rise=Math.round(ground(...main.at(main.length))-ground(...main.at(0)));
  const east=restStation(ctx,root,ground,solid,main,[10.6,-7.40],'东线徒步图',main,
    [[0,'东线登山口'],[163,'林间歇脚点'],[350,'蜀山二环路'],[main.length,'东侧观景点']],
    '游戏步道 '+Math.round(main.length)+' 米　起终点高差约 '+rise+' 米',pavers);
  const northService=restStation(ctx,root,ground,solid,north,[38,-9.87],'半边街游客服务',route,
    [[0,'大蜀山站 C 口'],[dock.length+95,'伴山路 · 半边街'],[route.length,'森林公园北麓']],
    '往地铁 C 口沿伴山路北行　／　北麓入口向南',pavers);
  return {readings:[east.reading,northService.reading],seats:[east.rest,northService.rest],
    lights:[east.light,northService.light],clearings:[east.center,northService.center],
    update(p,t){
      root.visible=p.overview||Math.hypot(p.x-x,p.z-z)<555||Math.hypot(p.x-east.center[0],p.z-east.center[1])<270;
      if(!root.visible)return;
      east.update(p,t);northService.update(p,t);
    },
  };
}
