import {actor,model,rollingCase,seatActor,walk} from '../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {interiorContact,interiorFinish} from '../buildings/interior-finishes.js';
import {windowGlass} from '../commerce/shop-materials.js';

// Waiting points sit beside the drivable carriageway along the mapped roads.
export const regionalSites={
  feicui:{name:'翡翠公园站 · 繁华大道',curb:[-2904.6,-382.4],person:[-2904.6,-388.1],yaw:-Math.PI/2},
  qingyuan:{name:'安大磬苑站 · 校园南门',curb:[-3348.4,2177.8],person:[-3353.6,2173.2],yaw:-.72},
  campusWest:{name:'合工大西门 · 环翠路',curb:[-2869.2,1046.8],person:[-2864.8,1045.5],yaw:-2.73},
  cultureWest:{name:'安徽文化博物园 · 西侧街口',curb:[-750.2,-2642.7],person:[-754.2,-2639.3],yaw:-.82},
  southP4:{name:'合肥南站 · P4 旅客接驳',curb:[6505.4,-2036.1],person:[6501,-2041.75],yaw:-1.394,
    pin:'southRideHub',route:'rail-airfield',place:'合肥南站',directions:'东侧 P4 · 网约车'},
  luogangGate:{name:'骆岗公园 · 北门接驳',curb:[7072.6,-704.8],person:[7065.8,-701.6],yaw:.008,
    pin:'luogangRideHub',route:'airfield-rail',place:'骆岗公园',directions:'大连路　／　园区北门'},
};
const fares=[
  {key:'lake-to-qingyuan',from:'feicui',to:'qingyuan',name:'湖畔返校',client:'返校的小许',
    pay:112,bonus:24,text:'我在翡翠公园站旁边等着，带我去安大磬苑南门。'},
  {key:'campus-training',from:'campusWest',to:'qingyuan',name:'训练前的碰头',client:'校队领队阿楠',
    pay:80,bonus:18,text:'来工大西门接我，送到磬苑南门。我从南门换校园巴士去体育场。'},
  {key:'campus-to-mall',from:'qingyuan',to:'mall',name:'周末采购',client:'宿舍管理员陈老师',
    pay:164,bonus:28,text:'请在磬苑南门接我，送到正大广场北边。我去给宿舍买些日用品。'},
  {key:'museum-to-lake',from:'cultureWest',to:'feicui',name:'展览结束后',client:'文博园志愿者小唐',
    pay:134,bonus:26,text:'展厅收了馆，我在文博园西边。想去翡翠公园站附近见朋友。'},
  {key:'rail-airfield',from:'southP4',to:'luogangGate',name:'南站接站 · 前往骆岗',client:'带行李的许青',
    pay:86,bonus:22,luggage:true,text:'刚到合肥南站，我在 P4 蓝区 6 号候车（游戏示意）。请带我和这只箱子去骆岗公园北门。'},
  {key:'airfield-rail',from:'luogangGate',to:'southP4',name:'骆岗接客 · 前往南站',client:'要赶高铁的周宁',
    pay:86,bonus:22,luggage:true,text:'我在大连路候车棚边，帮我带上行李去合肥南站 P4。'},
];
export const regionalFares=fares.map((fare,index)=>({...fare,type:'ride',index}));
const byKey=new Map(regionalFares.map(fare=>[fare.key,fare]));
export function regionalFare(key,premium=false){
  const fare=byKey.get(key);
  return fare&&{...fare,pay:fare.pay+(premium?18:0)};
}

export function transferPose(site){
  const [x,z]=site.person;
  return [x,z,Math.atan2(site.curb[0]-x,site.curb[1]-z)];
}

export function transferAt(x,z){
  return Object.values(regionalSites).find(s=>s.route&&Math.hypot(x-s.person[0],z-s.person[1])<3.08);
}

// The example colour/number is not a real reservation. Read the existing
// luggage job, never complete a pickup or invent an arriving car here.
function p4Status(job){
  if(job?.mode!=='regional')return 0;
  if(job.route==='rail-airfield')return job.step==='pickup'?1:2;
  return job.route==='airfield-rail'&&job.step==='dropoff'?3:0;
}
function p4Waiting(k,solid){
  // Flank the boarding route; the traveller and the rolling case need the
  // full central opening for all accepted curb alignments.
  for(const u of [-2.05,4.58]){
    for(const end of [-.63,.63]){
      k.box(u+end,.52,1.90,.106,.96,.106,'#486878');
      k.box(u+end,.88,1.90,.114,.116,.114,'#f5d577');
    }
    for(const y of [.47,1])k.box(u,y,1.90,1.36,.074,.08,'#72939b');
    solid(u,1.90,.70,.068,1.04);
  }
  k.box(0,.13,0,2.45,.016,1.84,'#327e9b');
  for(const side of [-1,1])k.box(side*1.16,.143,0,.068,.009,1.75,'#ebe7c4');
  k.box(0,.143,-.85,2.28,.009,.068,'#ebe7c4');
}

// P4 material study, not a survey of the indoor hall. Preserve both bench colliders.
function p4Seat(k,T,u){
  const chrome=interiorFinish(T,'steel'),seat=interiorFinish(T,'perforatedSeat');
  const x=Math.sign(u)*1.91;
  for(const side of [-1,1]){
    const leg=x+side*.87;
    k.finishBox(chrome,leg,.325,-2.68,.094,.41,.148,'#899499');
    k.finishBox(chrome,leg,.143,-2.68,.133,.047,.436,'#abb6b8');
  }
  k.finishBox(chrome,x,.50,-2.68,2.30,.10,.10,'#697984');
  for(let i=-2;i<=2;i++){
    const a=x+i*.46;
    k.finishBox(seat,a,.59,-2.68,.445,.076,.44,'#c7d1d1');
    k.finishBox(seat,a,.831,-2.868,.445,.447,.063,'#bfced2',0,-.10);
    k.finishBox(chrome,a,.580,-2.464,.442,.035,.024,'#6b858e');
  }
}

function canopy(ctx,group,site,ground,register){
  const {T,materials}=ctx,[x,z,yaw]=transferPose(site),s=Math.sin(yaw),c=Math.cos(yaw);
  const root=new T.Group();root.position.set(x,ground(x,z),z);root.rotation.y=yaw;group.add(root);
  const k=landmarkKit(T,materials,root,()=>0),steel=interiorFinish(T,'powderCoat');
  const p4=site===regionalSites.southP4;
  const finish=interiorFinish(T,'outdoorPavers'),frame=p4?'#dee3df':'#6f8685';
  const solid=(u,v,w,d,h)=>register(x+u*c+v*s,z-u*s+v*c,w,d,h,0,yaw);
  k.finishBox(finish,0,.055,-1.57,8.9,.13,5.05,'#d3d7cd');
  k.finishBox(steel,0,2.75,-2.05,8.3,.17,3.29,'#b6c8bf');
  if(p4){
    const edge=interiorFinish(T,'soffitMetal');
    k.finishBox(steel,0,2.51,-.46,8.3,.25,.12,'#2468a1');
    k.finishBox(edge,0,2.69,-.407,8.3,.066,.028,'#d0dada');
    for(const x of [-2.61,2.61])k.finishBox(edge,x,2.406,-.40,2.95,.034,.021,'#f5f4e8');
    for(const y of [1.251,2.55])k.finishBox(edge,0,y,-3.247,7.82,.067,.085,'#acbcc2');
    for(const u of [-1.305,1.305]){
      k.box(u,1.90,-3.222,.103,1.25,.023,'#3c4b51');
      k.finishBox(edge,u,1.90,-3.205,.056,1.25,.014,'#b9c8cc');
    }
  }else k.box(0,2.51,-.46,8.3,.25,.12,'#36575e');
  k.box(0,2.35,-.374,2.11,.64,.093,'#284c59');
  k.face(0,2.35,-.325,2.02,.59,printBoard({tag:site.place,title:'旅客接驳点',sub:site.directions,color:'#36575e'}),0,true,416);
  for(const u of [-3.92,3.92]){
    k.finishBox(steel,u,1.31,-3.14,.15,2.63,.15,frame);
    k.finishBox(steel,u,1.31,-.92,.15,2.63,.15,frame);
    for(const v of [-3.14,-.92])solid(u,v,.12,.12,2.65);
  }
  k.finishBox(steel,0,1.022,-3.27,7.82,.44,.108,'#a6b3aa');
  const glazing=windowGlass(T,{value:0},0xaabfbd);
  for(const u of [-2.61,0,2.61]){
    k.plant(glazing,u,1.90,-3.258,2.56,1.29,1,'#ffffff');
    k.finishBox(steel,u-1.30,1.90,-3.27,.047,1.43,.078,'#778b84');
  }
  for(const u of [-2.12,1.98]){
    if(p4)p4Seat(k,T,u);else k.bench(u,-2.60,2.71);
    solid(u,-2.60,1.41,.34,1.06);
    k.plant(interiorContact(T),u,.126,-2.60,2.99,.92,1,'#ffffff',0,-Math.PI/2);
  }
  for(const u of [-3.17,3.17])k.planter(u,-3.93,1.37,.59,Math.round(x+u));
  k.box(-2.75,1.56,-.612,1.74,1.42,.075,'#40616a');
  if(p4)p4Waiting(k,solid);
  const guide=i=>printBoard({tag:'东侧 P4 · 游戏示意',title:'蓝区 6 号',
    sub:['先到棚下候车 · 互动查看接驳单','乘客已到 · 请沿箭头停稳接客','已接乘客 · 前往骆岗公园北门','到站送客 · 停稳后卸行李'][i],color:'#215c81'});
  const screen=k.face(-2.75,1.56,-.569,1.68,1.34,p4?guide(0):printBoard({tag:'上车前确认车牌',title:site.directions,
    sub:'靠近候车棚　互动查看接驳单',color:'#456974'}),0,true,288);
  solid(-2.75,-.61,.89,.09,2.28);
  k.finish();
  let waiting,shown=0;
  return (t,job)=>{
    if(p4){const next=p4Status(job);if(next!==shown){screen(guide(next));shown=next;}}
    waiting??=[-1,1].map((side,i)=>({
      passenger:actor(ctx,root,i+1),bag:model(ctx,root,'候车旅客的行李箱',k=>{
        const tint=i?'#977460':'#4e6374';
        rollingCase(p4?{...k,box:(...a)=>k.finishBox(steel,...a)}:k,tint);
        if(p4)for(const x of [-.036,.036])k.finishBox(steel,x,.325,.136,.017,.40,.011,'#9ca8ad');
      }),side
    }));
    for(const {passenger,bag,side} of waiting){
      const phase=(t+53+23*side)%53,walking=phase<4||phase>49;
      const extent=Math.max(0,Math.min(1,Math.max(4-phase,phase-49)/4));
      // Background travellers only: keep the cases off the P4 front posts.
      const reach=extent*(p4 ? .63 : 1);
      const u=side*(1.91+1.89*reach),v=-2.53+1.36*reach;
      if(walking)walk(passenger,t,u,.11,v,Math.atan2(-side*1.89,-1.36)+(phase>49?Math.PI:0),.61);
      else seatActor(passenger,t,u,v,0,.70-passenger.rig.thighL.position.y);
      bag.position.set(u+side*(p4 ? .62 : .52),p4 ? .120 : .111,v+(p4 ? .33 : .29));
      bag.rotation.y=walking?-side*Math.PI/2:.15*side;
    }
  };
}

export function regionalWaitingAreas(T,scene,ground,materials,register,seated){
  const root=new T.Group();root.name='跨区接送 · 候车点';scene.add(root);
  const points=[];
  for(const site of Object.values(regionalSites)){
    const [x,z]=site.curb,[px,pz]=site.person;
    const yaw=site.yaw,c=Math.cos(yaw),s=Math.sin(yaw);
    const group=new T.Group();group.name=site.name;root.add(group);
    const kit=landmarkKit(T,materials,group,ground,(...box)=>register(...box));
    const edge=[px-s*1.75,pz-c*1.75];
    if(!site.route){
      kit.cyl(edge[0],1.12,edge[1],.084,2.19,.084,'#74827b');
      kit.box(edge[0],1.93,edge[1],1.04,.69,.084,'#33636a',yaw);
      kit.face(edge[0]+s*.054,1.93,edge[1]+c*.054,.995,.65,
        printBoard({tag:'沿街短停',title:'接送点',sub:'靠边停车',color:'#335760',accent:'#e5ba72'}),yaw,true,256);
      kit.solid(edge[0],edge[1],.14,.14,2.23);
    }
    for(const side of [-1,1])for(let i=-2;i<=2;i++){
      kit.box(x+side*c*1.35+i*s*1.40,.196,z-side*s*1.35+i*c*1.40,.061,.018,.64,'#d8c172',yaw);
    }
    for(const side of [-1,1])kit.box(x+s*side*3.05,.198,z+c*side*3.05,2.70,.018,.057,'#d8c172',yaw);
    if(site.route){
      const arrow=(u,v,w,d,turn=0)=>kit.box(x+c*u+s*v,.206,z-s*u+c*v,w,.015,d,'#e8d9a3',yaw+turn);
      arrow(0,3.86,.078,1.12);
      for(const side of [-1,1])arrow(side*.19,4.25,.077,.52,-side*.78);
    }
    kit.finish();
    group.visible=false;
    points.push({group,x:px,z:pz,animate:site.route?canopy({T,materials,seated},group,site,ground,register):null});
  }
  return (x,z,overview,t,job)=>{
    for(const spot of points){
      spot.group.visible=!overview&&Math.hypot(x-spot.x,z-spot.z)<145;
      if(spot.group.visible)spot.animate?.(t,job);
    }
  };
}
