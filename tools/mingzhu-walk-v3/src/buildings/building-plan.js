import {shopUnit} from '../commerce/tenants.js';
import {facilitySuite} from './facility-plan.js';
export {prepareFacilities,floorProgram} from './facility-plan.js';
import {homePlan,roomStyle} from './home-kit.js';
import {city} from '../core/city-kit.js';

// Addresses stay independent of street names, search order and the number of
// buildings already visited. No per-room records in the map or saved game.
export function buildingCapacity({kind,size,levels}){
 const units=kind===0&&size===3?2:1;
 const perFloor=[size===3?2:size+2,2+size,2+size,2+size,1+Math.min(2,size),4+size*2,2+size][kind];
 return {units,perFloor,total:units*perFloor*levels};
}
const types=[
 ['一室一厅','两室一厅','三室一厅'],
 ['生活超市','书报商店','礼品小铺','社区便利店'],
 ['设计工作室','财务室','项目办公室','编辑室'],
 ['自习教室','阅读室','美术教室','研讨室'],
 ['拣货区','备货库','周转库'],
 ['大床房','双床房','商务客房'],
 ['全科诊室','健康咨询室','内科诊室','复诊室']
];
const colors=['#47746c','#865741','#455f78','#82663f','#695478','#516e88'];
export function suiteInfo(entry,unit,floor,index){
 const {seed,kind,size}=entry;
 const number=floor*100+index,local=unit+'/'+number,id=seed+'/'+local;
 const finish=city.room(entry,local);
 const variant=kind===0?((seed+floor+index+unit)%Math.min(3,size+2)):(index-1+(floor+seed)%types[kind].length)%types[kind].length;
 const tenant=shopUnit(entry,floor,index),style=roomStyle(entry,unit,floor,index);
 const program=facilitySuite(entry,floor,index,tenant);
 const {decor,plan,extra}=style??{};
 const hotel=program?.id;
 const bed=hotel==='twin'?1:hotel==='queen'||hotel==='suite'?0:variant;
 return {id,number,unit,floor,index,variant:bed,tenant,program,decor,plan,extra,name:program?.name??tenant?.name??plan?.name??types[kind][variant],
  address:unit+'单元 '+number+'室',mirror:style?.mirror??(finish.staff&8?-1:1),
  color:tenant?.tone??entry.facility?.tone??decor?.color??city.pick(id,'paint-interior',colors),...finish,
  wood:decor?.wood??finish.wood,trim:decor?.trim??finish.trim};
}
export function corridorPlan(entry,unit,floor){
 const {units,perFloor}=buildingCapacity(entry),rows=Math.ceil(perFloor/2);
 const W=3.2,D=3.15+rows*1.58,doors=[];
 for(let j=0;j<perFloor;j++){
  const side=j%2?1:-1;
  doors.push({...suiteInfo(entry,unit,floor,j+1),side,x:side*(W-.13),z:(rows-1-2*Math.floor(j/2))*1.58});
 }
 return {W,D,doors,unit,floor,units};
}

// All plans share the central clear aisle. Partitions are split around real
// openings. The same regions drive furniture placement and the minimap.
export function suitePlan(entry,info){
 if(info.plan)return homePlan(info.plan,info.mirror);
 const {kind,size}=entry,{variant,mirror}=info,home=kind===0,hotel=kind===5&&(!info.program||['twin','queen','suite'].includes(info.program.id));
 const W=info.program?.id==='suite'?5.32:home?4.85+size*.25:hotel?4.35:5+size*.4;
 const D=home?(variant===2?7.2:5.65):hotel?4.8:5.7+size*.32;
 const zones=[],walls=[],gaps=[];
 function zone(type,name,side,lo,hi,closed=true){
  side*=mirror;
  const x=side*(W+.92)/2,z=(lo+hi)/2,width=W-.92,depth=hi-lo;
  zones.push({type,name,side,x,z,width,depth});
  if(hi<D&&!info.tenant)walls.push([x,hi,width,.12]);
  if(!closed)return;
  const edge=side*.92;
  for(const sign of [-1,1])walls.push([edge,z+sign*(depth/4+.33),.12,depth/2-.66]);
  gaps.push({x:edge,z,side,name});
 }
 if(home){
  zone('bed','主卧',-1,-D,-1.05);
  zone('bath','卫生间',-1,-1.05,1.88);
  zone('kitchen','厨房',-1,1.88,D,false);
  if(variant===2){
   zone('bed','次卧',1,-D,-3.65);
   zone('bed','小卧室',1,-3.65,.1);
  }else zone(variant?'bed':'study',variant?'次卧':'书房',1,-D,-.65);
  zone('lounge','客厅',1,variant===2?.1:-.65,D,false);
 }else if(hotel){
  zone('bath','卫浴',-1,1.1,D);
  zone('bed','睡眠区',-1,-D,1.1,false);
  zone(info.program?.id==='suite'?'salon':variant===1?'bed':'study',info.program?.id==='suite'?'景观茶座':variant===1?'睡眠区':'写字台',1,-D,.3,false);
  zone('lounge','会客区',1,.3,D,false);
 }else{
  zone('lounge','休息区',-1,0,D,false);
  zone('reception','接待区',1,0,D,false);
  for(const side of [-1,1]){
   const type=['','shop','office','class','stock','','clinic'][kind];
   if(info.program){
    const target=info.program.pair[side>0?1:0];
    const label=target==='shop'?'商品陈列':target==='auditorium'?'放映区':info.name;
    zone(target,label,side,-D,0,!info.tenant&&['consult','ward','theatre','exam','meeting','studio','bunk','lab','quality'].includes(target));
    continue;
   }
   if(info.decor&&side>0&&info.extra%3&&[2,3,6].includes(kind)){
    const [use,label]=kind===2?['meeting','会议室']:kind===3?['studio','美术工坊']:['exam','检查室'];
    zone(use,label,side,-D,0,true);continue;
   }
   zone(type,side<0?info.name:['','陈列区','工位','学习区','货架','','候诊区'][kind],side,-D,0,!info.tenant&&side<0&&variant%2===0);
  }
 }
 return {W,D,zones,walls,gaps};
}
