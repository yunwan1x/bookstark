import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {mealBag} from './courier.js';

export const courierSites={
  oufengTake:{name:'欧风街街坊食档',person:[148.9,-47.6],yaw:.38,worker:'食档小周',
    dock:[155.2,-44.5,1.16]},
  mingzhuDrop:{name:'明珠广场站 D1 口',person:[306,251],worker:'站口值班员'},
  runyuanDrop:{name:'华地润园南岗',person:[612,-31],worker:'南岗许师傅'},
  mallTake:{name:'正大广场早点档',person:[102.6,-345.7],yaw:.67,worker:'早点档刘姐',
    dock:[109.2,-345.4,1.43]},
  arenaDrop:{name:'奥体中心东集散区',person:[443,-1969],worker:'集散区场务'},
  museumDrop:{name:'安徽文化博物园西侧服务点',person:[-754.2,-2639.3],worker:'文博园志愿者'},
  feicuiTake:{name:'翡翠公园站轻食窗',person:[-2904.6,-388.1],yaw:.05,worker:'轻食窗小余',
    dock:[-2911.3,-388.7,-1.04]},
  hfutDrop:{name:'合工大西门',person:[-2864.8,1045.5],worker:'球场领队'},
  qingyuanDrop:{name:'安大磬苑南门',person:[-3353.6,2173.2],worker:'返校同学'},
  nanyanTake:{name:'李宁体育园简餐取餐点',person:[3181.3,2650.8],yaw:-.74,worker:'体育园简餐员',
    dock:[3174.7,2654.4,-.61]},
  greenwayDrop:{name:'南艳湖西岸绿道',person:[2714.8,1899.0],worker:'绿道巡护员'},
  readingDrop:{name:'南艳湖悦书房入口',person:[3381.9,1317.6],worker:'悦书房管理员'},
};
const orders=[
  ['old-town','欧风街早餐双送','oufengTake',6,[
    {to:'mingzhuDrop',meal:'小笼包与豆浆',pay:29,tip:6}, {to:'runyuanDrop',meal:'蒸饺与米粥',pay:24,tip:5},
  ]],
  ['sports-park','奥体与文博午餐','mallTake',13,[
    {to:'arenaDrop',meal:'卤肉饭',pay:46,tip:10}, {to:'museumDrop',meal:'鸡丝凉面与茶饮',pay:38,tip:8},
  ]],
  ['campus','翡翠公园校园午餐','feicuiTake',15,[
    {to:'hfutDrop',meal:'鸡排三明治',pay:39,tip:8}, {to:'qingyuanDrop',meal:'便当与柠檬茶',pay:42,tip:9},
  ]],
  ['nanyan','南艳湖绿道简餐','nanyanTake',13,[
    {to:'greenwayDrop',meal:'鸡肉卷',pay:34,tip:7}, {to:'readingDrop',meal:'咖啡与面包',pay:38,tip:8},
  ]],
];
export const courierShifts=orders.map(([key,name,from,minutes,drops],index)=>({
  key,name,from,minutes,drops,index,type:'courier',
  pay:drops.reduce((sum,drop)=>sum+drop.pay,0),
  bonus:drops.reduce((sum,drop)=>sum+drop.tip,0),
}));
const shiftsByKey=new Map(courierShifts.map(shift=>[shift.key,shift]));
export const courierShift=key=>shiftsByKey.get(key);
export const courierDocks=Object.entries(courierSites).filter(([,site])=>site.dock).map(([id,site])=>{
  const [x,z,yaw]=site.dock;
  return {key:'courier-bike-'+id,x,z,yaw,name:site.name+' · 配送电动车',courier:true};
});
export function courierStationModels(T,scene,ground,materials,solid){
  const stations=courierShifts.map(shift=>{
    const site=courierSites[shift.from],yaw=site.yaw,[x,z]=site.person;
    const sn=Math.sin(yaw),cs=Math.cos(yaw),px=x-sn*1.52,pz=z-cs*1.52;
    const group=new T.Group();
    group.name=site.name;group.position.set(px,ground(px,pz),pz);group.rotation.y=yaw;scene.add(group);
    const k=landmarkKit(T,materials,group,()=>0);
    if(shift.index>0){
      const canopy=['#8d604b','#567766','#4c6c7d'][shift.index-1];
      k.box(0,.032,-.21,2.16,.064,2.36,'#a29e90');
      for(const u of [-.76,.76]){
        k.box(u,1.19,-.39,.064,2.32,.064,'#4b5a58');
        k.rod(u,2.09,-.39,u,2.28,.47,.035,'#4b5a58');
      }
      k.box(0,2.33,-.16,2.04,.095,1.33,canopy,0,.068);
      k.box(0,2.29,.499,2.06,.15,.039,canopy);
      k.box(0,2.23,.522,2.06,.022,.016,'#dfd6b8');
    }
    for(const u of [-.68,.68])for(const v of [-.29,.29])k.box(u,.51,v,.065,1.02,.065,'#526660');
    k.box(0,.19,0,1.52,.07,.72,'#9b9c8a');
    k.box(0,1.02,0,1.60,.085,.80,'#a4a89e');
    k.box(0,.69,.38,1.48,.56,.079,'#467064');
    k.face(0,.69,.426,1.40,.48,printBoard({tag:site.name,title:'骑手取餐',sub:'核对订单尾号',color:'#3f6258'}),0,false,384);
    k.box(.52,1.112,.13,.26,.093,.27,'#546263',0,.08);
    k.face(.52,1.163,.13,.211,.19,printBoard({tag:'取餐',title:'小票',color:'#426860'}),0,true,128);
    k.box(-.58,1.08,-.16,.27,.047,.31,'#959f91');
    for(const x of [-.39,-.01]){const bag=mealBag(T,materials);bag.position.set(x,1.07,-.075);group.add(bag);}
    k.finish();
    solid(px,pz,.81,.43,1.09,0,yaw);
    return {x,z,group};
  });
  return (x,z,overview)=>{
    for(const s of stations)s.group.visible=!overview&&Math.hypot(x-s.x,z-s.z)<140;
  };
}
