import {landmarkKit,printMarquee} from '../landmark-kit.js';
import {laneLoop} from '../swan/swan-mobility.js';
import {botanicBounds} from './botanic-terrain.js';
import {poolTransferYaw} from './pool-transit.js';

const rows=[
  ['west','蜀山西',['D','C','A'],'长江西路、蜀峰路'],
  ['dashu','大蜀山',['A1','C','B','A2'],'大蜀山北麓、半边街'],
  ['tianzhu','天柱路',['B','C','A','D'],'天柱路、长江西路辅路'],
  ['science','科学大道',['A','B','C'],'科学大道、社岗路与植物园'],
  ['shilimiao','十里庙',['B','C','D'],'蜀鑫路、长江西路'],
];
const entryKey=(id,i)=>'botMetro-'+id+'-'+i;
const angle=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
export const botanicMetroStops=rows.map(([id,name,labels,destination])=>({
  name,surface:entryKey(id,0),keys:labels.map((_,i)=>entryKey(id,i)),
  exits:labels.map((label,i)=>({key:entryKey(id,i),label,destination,
    detail:id==='science'&&label==='C'?'出 C 口换乘 2002 路，前往金色池塘和植物园南门。':
      id==='science'?'前往植物园可从 C 口换乘 2002 路。':
      id==='dashu'?(label==='C'?'沿地面游园导向步行到半边街和森林公园北麓。':'游览半边街与北麓可从 C 口出站。'):
      '出站后沿长江西路辅路步行。'})),
}));

function daputou(ctx,scene,ground,ring,solid){
  const {T,materials}=ctx,root=new T.Group();
  root.name='大铺头菜市场 · 遮雨棚与摊位';root.userData.botanicVisibility=true;scene.add(root);
  const k=landmarkKit(T,materials,root,ground,solid);
  const [a,b]=ring,yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
  const c=Math.cos(yaw),s=Math.sin(yaw),edge=ring.slice(0,-1);
  const x=edge.reduce((sum,p)=>sum+p[0],0)/edge.length,z=edge.reduce((sum,p)=>sum+p[1],0)/edge.length;
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const piece=(u,y,v,...args)=>{const [X,Z]=at(u,v);k.box(X,y,Z,...args,yaw);};
  piece(0,.075,-4,44,.21,26,'#a4a396');
  piece(0,4.25,-6.2,45,.26,14,'#677a7e');
  piece(0,4.54,2.06,45,.21,3.1,'#758a88');
  for(let i=-10;i<=10;i++)piece(i*2.07,4.43,-6.7,.057,.065,13.1,'#8ba09b');
  piece(0,3.81,3.68,44.3,.57,.36,'#697372');
  piece(0,3.88,3.91,15.80,.75,.28,'#28473e');
  const [px,pz]=at(0,4.065);
  k.face(px,3.88,pz,14.9,.72,printMarquee({tag:'蜀山街坊',title:'大铺头菜市场',
    sub:'时蔬  ·  早点  ·  鲜花',color:'#345850'},14.9/.72),yaw,false,1024);
  for(const u of [-20.8,-10.4,0,10.4,20.8]){
    piece(u,2.18,-12.1,.29,4.18,.34,'#697671');
    piece(u,2.18,3.46,.29,4.18,.33,'#697671');
    const [X,Z]=at(u,3.46);solid(X,Z,.18,.18,4.14,0,yaw);
  }
  for(let i=0;i<13;i++){
    const u=(i-6)*3.05;
    piece(u,.43,-10.5,1.98,.65,1.44,'#8c917f');
    for(let j=0;j<4;j++)piece(u+.19-j*.32,.86,-10.5,.29,.18,.57,
      ['#9b7952','#668054','#aa7956','#819479'][j]);
  }
  k.bench(...at(-17.5,7.2),2.45,yaw+Math.PI);
  k.planter(...at(19.1,6.86),1.84,.91,818);
  k.finish();
  const stalls=[[-13.4,6.4,0],[-7,6.5,1],[1.9,6.5,2],[8.5,6.6,5],[14.0,6.45,4]]
    .map(([u,v,kind])=>[...at(u,v),yaw,kind]);
  return {root,x,z,stalls,pose:[...at(0,12.4),yaw+Math.PI]};
}

export function botanicTransit(ctx,scene,map,ground,solid,ramp){
  const views={},lights=[];
  const market=daputou(ctx,scene,ground,map.market,solid);
  views.westDaputou={label:'大铺头菜市场 · 摊位街',pose:market.pose};
  const [from,to]=ramp;
  views.westViaductRamp={label:'长江西路高架 · 东向上匝道',pose:[...from,angle(...from,...to)]};
  for(const [id,name,labels] of rows){
    const [[centreX,centreZ],entries]=map.stations[id];
    for(const [i,[x,z]] of entries.entries()){
      const transfer=id==='science'&&labels[i]==='C';
      const yaw=transfer?poolTransferYaw:angle(centreX,centreZ,x,z),s=Math.sin(yaw),c=Math.cos(yaw);
      const world=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
      const [px,pz]=world(0,5.0),key=entryKey(id,i);
      views[key]={label:name+'站 · '+labels[i]+'口',pose:[px,pz,yaw+Math.PI]};
      if(i===0)lights.push({x:x+s*2.52,z:z+c*2.52,y:ground(x,z)+3.04,kind:'path'});
    }
  }
  return {views,stalls:market.stalls,lightSites:lights,update(x,z,t,overview){
    market.root.visible=overview||Math.hypot(x-market.x,z-market.z)<600;
  }};
}

const flows=[
  ['长江西路高架 · 西段',[[-3730,-8145,'192093908'],[-1980,-8474,'536212397']],117,12.3],
  ['长江西路 · 地面辅路',[[-4015,-8082,'291545322'],[-2920,-8310,'512320917']],102,8.8],
  ['社岗路 · 植物园片区',[[-1832,-8946,'804833157'],[-1746,-9781,'804833157']],120,7.1],
];
export function botanicTraffic(nav,details,bridges){
  return flows.flatMap(([name,coords,spacing,pace])=>{
    const anchors=coords.map(([x,z,way])=>({x,z,way}));
    const course=laneLoop(nav,anchors,details,false,bridges);
    return course&&course.total>280&&course.points.every(p=>botanicBounds(p.x,p.z,-155))
      ?[{name,course,spacing,pace}]:[];
  });
}
