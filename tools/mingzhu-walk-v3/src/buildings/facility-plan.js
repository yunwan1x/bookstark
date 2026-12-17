import {city} from '../core/city-kit.js';
import {heldPlot} from '../world/district-mods.js';

// Campus membership is a spatial join against the source parcels, never a
// radius search. Wings share a finish and select a programme by rank/label.
const systems={
 hospital:[6,['社区门诊','综合门诊','医疗中心'],['门诊楼','住院楼','急诊楼','医技楼'],['#147972','#28698c','#257b87']],
 school:[3,['小学','中学','大学'],['教学楼','实验楼','图书馆','食堂','宿舍楼','体育馆'],['#256252','#345676','#984636']],
 mall:[1,['邻里中心','购物中心','大型商场'],['购物中心','生活馆','时尚馆'],['#925144','#774861','#35556b']],
 office:[2,['工作室','商务楼','办公中心'],['办公楼','研发楼','会议中心'],['#305066','#355c60','#544e6b']],
 industry:[4,['周转库','生产车间','物流基地'],['生产厂房','物流仓库','分拣中心','质检楼'],['#405674','#485a52','#7a4637']],
 hotel:[5,['快捷酒店','商务酒店','度假酒店'],['客房楼','会议楼','宴会厅'],['#784834','#514252','#38586a']]
};
const named=/幼儿园|小学|中学|中专|高中|初中|大学|学院/;
const upper=/大学|学院/;
function schoolType(lot,name,tier){
 const n=(lot?.name||name).replace(/.*附属/,'');
 if(/幼儿园/.test(n))return '幼儿园';
 if(/小学/.test(n))return '小学';
 if(/中学|中专|高中|初中/.test(n))return '中学';
 if(['college','university'].includes(lot?.tag)||upper.test(n))return '大学';
 return tier===0?'小学':'中学';
}
export function prepareFacilities(rows,lots=[]){
 const groups=new Map(),models=new Map(),bridgeDoors=new Map();
 for(const [id,type,name,tag,area,seeds] of lots){
  const lot={id,type,name,tag,area,count:seeds.length};
  seeds.forEach((seed,i)=>groups.set(seed,{lot,i}));
 }
 for(let n=0;n<rows.length;n++){
  const row=rows[n],[seed,x,z,,kind,levels,size,width,original,road,spec,,,area]=row;
  if(!area||!width||!kind||area<0||spec&&!systems[spec])continue;
  const radius=Math.max(2,width/2);
  const {lot,i=0}=groups.get(seed)??{};
  const type=spec??lot?.type??({2:'office',4:'industry',5:'hotel',6:'hospital'})[kind]??
   (kind===3&&seed<2**41&&(/实验楼|教学馆|实训|理化楼|科研楼/.test(original)||named.test(original))?'school':null);
  if(!type||heldPlot(x-radius,z-radius,x+radius,z+radius))continue;
  const [use,titles,wings,colors]=systems[type];
  const id=lot?.id??seed,count=lot?.count??1;
  const tier=lot?(count>=5||lot.area>=55000?2:count>=2||lot.area>=8500?1:0):
   (levels>=9||size===3&&levels>=5?2:size>=2||levels>=4?1:0);
  const scale=type==='school'?schoolType(lot,original,tier):titles[tier];
  const cycle=type==='school'&&scale!=='大学'?scale==='幼儿园'?['活动楼','食堂']:scale==='小学'?['教学楼','图书馆','食堂','体育馆']:wings.filter(w=>w!=='宿舍楼'):wings;
  let wing=cycle[i%cycle.length];
  if(type==='industry'&&!lot&&tier!==1)wing='物流仓库';
  if(type==='school'){
   if(/实验|科研|实训|理化/.test(original)&&!['幼儿园','小学'].includes(scale))wing='实验楼';
   else if(/图书|阅览/.test(original))wing='图书馆';
   else if(/教学楼|教学馆/.test(original)&&!/[0-9]$/.test(original))wing='教学楼';
   else if(/行政楼|办公楼/.test(original))wing='行政楼';
  }
  if(type==='hospital'&&/急救|急诊/.test(original))wing='急诊楼';
  const tone=city.pick(id,'campus stone',colors),trim=city.pick(id,'campus trim',['#c8ad79','#adb9bb','#d8c9af']);
  const model={type,tier,scale,wing,tone,trim,index:i,lot,seed,
   garage:levels>1&&tier>0&&['mall','hospital','hotel','office'].includes(type)};
  models.set(seed,model);
  if(lot&&type==='hospital'&&levels>1)bridgeDoors.set(seed,{x,z,model});
  // Promote a single public entrance per parcel to the venue directory.
  // Satellites stay directly reachable through the buildings tab.
  if(lot){
   const copy=rows[n]=row.slice();
   copy[4]=use;
   if(!spec&&(!i||type==='mall')&&['hospital','school','mall','hotel'].includes(type))copy[10]=type;
   const label=lot.name||road+' '+scale;
   const real=original&&!row[11]&&!/ (教学楼|办公楼|仓库|酒店|商店|社区医院|社区学校|购物中心|城市酒店) \d+$/.test(original);
   const number=count>1?(i+1)+'号':'';
   copy[8]=real?original:label+(count>1||!lot.name?' · '+number+wing:'');
   if(!real)copy[11]=1;
  }
 }
 // Reciprocal interior links only. Never place a street collider or a
 // speculative outdoor structure between footprints.
 for(const [,type,,,,seeds] of lots){
  if(type!=='hospital')continue;
  for(const seed of seeds){
   const a=bridgeDoors.get(seed);
   if(!a||a.model.bridge)continue;
   let other,range=91;
   for(const j of seeds){
    const b=bridgeDoors.get(j);
    if(!b||a===b||b.model.bridge)continue;
    const r=Math.hypot(a.x-b.x,a.z-b.z);
    if(r<9||r>=range||heldPlot(Math.min(a.x,b.x)-2,Math.min(a.z,b.z)-2,Math.max(a.x,b.x)+2,Math.max(a.z,b.z)+2))continue;
    other=b;range=r;
   }
   if(other)for(const [u,v] of [[a,other],[other,a]])
    u.model.bridge={seed:v.model.seed,label:(v.model.index+1)+'号'+v.model.wing,distance:range};
  }
 }
 return models;
}

// Floor labels, door names, geometry and activities all use these records.
// Each code names the rear pair of modules, the arrival side remains open.
const rooms={
 register:['挂号与分诊','ticket','clinic'], pharmacy:['门诊药房','dispense','clinic'],
 exam:['综合检查室','exam','consult'], emergency:['急诊观察室','ward','monitor'],
 ward:['住院病房','ward','ward'], theatre:['手术示教室','theatre','monitor'],
 nurse:['护士站','consult','dispense'], consult:['全科诊室','consult','exam'],
 school:['普通教室','class','class'], lab:['科学实验室','lab','studio'],
 reading:['图书阅览室','stacks','class'], art:['美术工坊','studio','artwall'],
 nursery:['绘本活动室','playmat','stacks'], canteen:['学生食堂','buffet','diningHall'],
 dorm:['学生宿舍','bunk','study'], gym:['运动教室','fitness','lockers'],
 desks:['开放办公区','office','office'], conference:['会议室','meeting','screen'],
 tea:['茶水间','pantry','diningHall'], print:['文印室','copier','office'],
 studio:['设计工作室','draft','studio'], entry:['访客中心','turnstile','screen'],
 stock:['仓储区','stock','stock'], picking:['分拣区','belt','stock'],
 assembly:['装配车间','assembly','belt'], dock:['装卸月台','dock','stock'],
 quality:['质量检测室','quality','copier'], twin:['双床房','bed','bed'],
 queen:['大床房','bed','study'], suite:['景观套房','bed','salon'],
 banquet:['宴会厅','roundTable','roundTable'], breakfast:['自助餐厅','buffet','diningHall'],
 business:['商务中心','meeting','copier']
};
const courses={
 outpatient:['门诊服务','register','pharmacy','consult','exam','emergency'],
 emergency:['急诊观察','emergency','nurse','exam','consult'], wards:['住院护理','ward','nurse','ward','ward'],
 diagnostic:['检查中心','exam','consult','exam','nurse'], surgery:['手术示教','theatre','emergency','exam','nurse'],
 play:['幼儿活动','nursery','art','canteen'], primary:['基础教学','school','reading','art','school'],
 teaching:['分科教学','school','lab','reading','art','school'], books:['图书阅览','reading','reading','school'],
 lab:['实验实训','lab','studio','lab','school'], dining:['校园餐饮','canteen','canteen','reading'],
 boarding:['学生宿舍','dorm','dorm','dorm','reading'], athletics:['体育活动','gym','gym','school'],
 visitors:['访客接待','entry','conference','tea','desks'], workplace:['协作办公','desks','tea','print','studio'],
 event:['会议洽谈','conference','business','tea','conference'], design:['研发设计','studio','desks','conference','print'],
 loading:['仓储物流','dock','picking','stock'], work:['生产装配','assembly','quality','picking'],
 sorting:['分拣周转','picking','stock','dock'], test:['质量检测','quality','assembly','stock'],
 guest:['客房','queen','twin','queen','twin'], deluxe:['景观客房','suite','queen','twin','suite'],
 diningHotel:['餐饮宴会','breakfast','banquet','conference'], banquet:['会议宴会','banquet','conference','business'],
 retail:['精品零售'],life:['运动生活'],family:['亲子文创'],food:['餐饮休闲'],cinema:['影音娱乐']
};
function floorCode(f,n,levels){
 const {type,tier,wing,scale}=f;
 switch(type){
  case 'hospital':
   if(wing==='住院楼')return 'wards';
   if(wing==='医技楼')return n===2?'surgery':'diagnostic';
   if(wing==='急诊楼'&&n===1)return 'emergency';
   if(n===1)return 'outpatient';
   if(n===2||tier===0)return 'diagnostic';
   return n===3&&tier===2?'surgery':'wards';
  case 'school':
   if(wing==='食堂')return 'dining';
   if(wing==='行政楼')return n===1?'visitors':'workplace';
   if(wing==='宿舍楼')return 'boarding';
   if(wing==='体育馆')return 'athletics';
   if(wing==='图书馆')return 'books';
   if(scale==='幼儿园')return 'play';
   if(wing==='实验楼')return 'lab';
   if(n===1&&f.lot?.count<3&&levels>1)return 'dining';
   if(scale==='小学')return 'primary';
   return n%3===2?'lab':'teaching';
  case 'office':return n===1?'visitors':n===levels||wing==='会议中心'?'event':n%3===0||wing==='研发楼'?'design':'workplace';
  case 'industry':return wing==='质检楼'?'test':wing==='分拣中心'?'sorting':wing==='生产厂房'&&n%2?'work':n===1?'loading':n%2?'sorting':'work';
  case 'hotel':return n===1?'guest':n===2?'diningHotel':n===3&&tier===2?'banquet':tier&&n>=levels-1?'deluxe':'guest';
  case 'mall':return n===1?'retail':n===levels?'food':n===levels-1&&n>3?'cinema':n===2?'life':'family';
 }
}
export function floorProgram(d,n){
 if(!d.facility)return;
 const id=floorCode(d.facility,n,d.levels);
 return {id,label:courses[id][0]};
}
export function facilitySuite(d,n,index,tenant){
 const f=d.facility;
 if(!f)return;
 const {id,label}=floorProgram(d,n);
 if(tenant){
  const type=id==='cinema'&&index===1?'auditorium':['food','tea','coffee','bakery'].includes(tenant.category)?'diningHall':
   tenant.category==='play'?'playmat':tenant.category==='fashion'||['bag','shirt','shoe'].includes(tenant.display)?'fashion':
   tenant.category==='tech'||['screen','camera','speaker'].includes(tenant.display)?'electronics':
   ['steam','cake','bowl','grill','dessert'].includes(tenant.display)?'diningHall':null;
  return {id,name:tenant.name,label,pair:['shop',type??'shop']};
 }
 const list=courses[id],slots=list.length-1;
 if(!slots)return;
 // Rotate the secondary rooms only, keeping the primary use and all slots.
 const slot=index===1||slots<2?1:2+(index-2+city.pick(d.seed+'/'+n,'rotate',[0,1,2]))%(slots-1);
 const key=list[slot],[name,left,right]=rooms[key];
 // Mirror service modules as a pair; their local anchors stay aligned to the corridor.
 const flip=left!==right&&city.pick(d.seed+'/'+n+'/'+index,'service-aisle',[0,1]);
 return {id:key,name,label,pair:flip?[right,left]:[left,right]};
}
