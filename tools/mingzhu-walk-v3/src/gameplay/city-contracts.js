import {toyTransaction,restoreToys} from './toy-catalog.js';
import {regionalFare,regionalSites} from '../transit/regional-fares.js';
import {courierShift} from './courier-shifts.js';
import {foodTransaction,restoreFood} from '../commerce/food-orders.js';
import {goods,basket} from '../commerce/tenants.js';
import {streetGoods} from '../commerce/city-commerce.js';
import {taxiFare} from '../transit/taxi-network.js';
import {roadsideSite,roadsideSites,roadsideCooldown} from '../roads/roadside-sites.js';
import {wildlifeBit,wildlifeFull,wildlifeReward} from '../landmarks/parks/zoo-observations.js';
import {busShifts,smoothRunBonus} from '../transit/bus-driver.js';

export const bill=wear=>wear?Math.max(8,Math.ceil(wear*.75)):0;
export const stops={
  metro:{name:'明珠广场站',curb:[306,256],person:[306,251],who:'场务阿岚'},
  home:{name:'华地润园南门',curb:[612,-26],person:[612,-31],who:'场务阿岚'},
  mall:{name:'正大广场北广场',curb:[186,-394],person:[184,-384],who:'器材员老许'},
  arena:{name:'奥体东侧集散区',curb:[440,-1960],person:[443,-1969],who:'音响师周工'},
  market:{name:'山姆南广场',curb:[1202,263],person:[1202,257],who:'采购员小杨'},
  street:{name:'欧风街街口',curb:[157,-40],person:[159,-47],who:'剪辑师小林'},
  lake:{name:'奥体人工湖东岸',curb:[730,-1944],person:[705,-1962],look:[689,-1970],who:'场务阿岚'},
  ...regionalSites,
};
export const chapters=[
  {name:'末班车之后',type:'ride',from:'metro',to:'home',pay:68,client:'场务阿岚',text:'我带着明天的场务表刚出地铁。来繁华大道这边接我，送我到润园南门。'},
  {name:'开场前的声道',type:'cargo',from:'mall',to:'arena',pay:126,client:'音响师周工',text:'球馆试音缺了监听设备。去正大找老许领箱，装进后备厢，再亲手交给东侧集散区的周工。'},
  {name:'留给合肥的片尾',type:'photo',from:'lake',to:'street',pay:96,client:'剪辑师小林',text:'片尾还差一个空镜。在奥体人工湖东岸朝湖心拍一张，把拍到的画面带回欧风街。'},
];
const fares=[['home','market','冯师傅'],['mall','metro','叶老师'],['arena','street','球迷小何'],['market','home','采购员小杨'],['street','arena','志愿者阿棠'],['metro','mall','花店老板'],['home','arena','场务阿岚'],['market','street','梁女士']];
export function booking(index,equipped){
  const [from,to,client]=fares[index%fares.length],a=stops[from].curb,b=stops[to].curb;
  return {name:(equipped?'预约专车':'街区接送')+' · '+client,type:'ride',from,to,client,pay:Math.round(22+Math.hypot(b[0]-a[0],b[1]-a[1])*.042)+(equipped?18:0),text:'到'+stops[from].name+'接我，目的地是'+stops[to].name+'。'};
}
export const stages={ride:['pickup','dropoff'],cargo:['collect','load','unload','hand'],photo:['shoot','submit']};
export const storageKey='mingzhu.career.1';
const clock=value=>Number.isSafeInteger(value)&&value>0&&value<9e14?value:0;
export function readCareer(raw){
  let x;try{x=JSON.parse(raw);}catch{}
  const count=(v,max=1e9)=>Number.isSafeInteger(v)&&v>=0?Math.min(max,v):0;
  const story=count(x?.story,chapters.length),rides=count(x?.rides),owned=x?.owned===true;
  const zooPass=x?.zooPass===true,zooMarks=zooPass?count(x?.zooMarks,wildlifeFull):0;
  const roadsideTimes={};
  for(const {id} of roadsideSites){const last=clock(x?.roadsideTimes?.[id]);if(last)roadsideTimes[id]=last;}
  const value={wear:count(x?.wear,100),parked:x?.parked===true,story,rides,regionalRides:count(x?.regionalRides),courierOrders:count(x?.courierOrders),
    marketStamps:count(x?.marketStamps,(1<<streetGoods.length)-1),taxiRides:count(x?.taxiRides),busRuns:count(x?.busRuns),
    roadsideAssists:count(x?.roadsideAssists),roadsideTimes,zooPass,zooMarks,zooAward:zooMarks===wildlifeFull&&x?.zooAward===true,
    cityLife:{bag:basket(x?.cityLife?.bag),savings:count(x?.cityLife?.savings),card:x?.cityLife?.card===true,letters:count(x?.cityLife?.letters),goods:count(x?.cityLife?.goods,7),hotel:count(x?.cityLife?.hotel,4294967295),until:clock(x?.cityLife?.until),shift:clock(x?.cityLife?.shift)},
    toys:restoreToys(x?.toys),cash:raw==null?1000:count(x?.cash),owned,equipped:owned&&x?.equipped===true,job:null,...restoreFood(x)};
  if(x?.job){const j=x.job,storyJob=j.mode==='story'&&j.index===story&&story<chapters.length;
    if(storyJob||j.mode==='fare'&&j.index===rides){
      const premium=j.premium===true&&owned,def=storyJob?chapters[story]:booking(rides,premium);
      if(stages[def.type].includes(j.step))value.job={mode:j.mode,index:j.index,step:j.step,premium};}
    else if(j.mode==='regional'){
      const premium=j.premium===true&&owned,def=regionalFare(j.route,premium);
      if(def&&stages.ride.includes(j.step))value.job={
        mode:'regional',route:def.key,index:def.index,step:j.step,premium,damage:j.step==='dropoff'?count(j.damage,100):0
      };
    }else if(j.mode==='courier'){
      const shift=courierShift(j.route),due=clock(j.due);
      if(shift&&['meal-pickup','meal-dropoff'].includes(j.step))value.job={
        mode:'courier',route:shift.key,index:shift.index,step:due?j.step:'meal-pickup',
        delivered:count(j.delivered,shift.drops.length-1),due,
      };
    }}
  return value;
}
export const contractFor=job=>job.mode==='story'?chapters[job.index]:
  job.mode==='regional'?regionalFare(job.route,job.premium):
    job.mode==='courier'?courierShift(job.route):booking(job.index,job.premium);
export function mealPayment(job,now){
  const next=courierShift(job.route).drops[job.delivered];
  return {pay:next.pay,bonus:job.due&&clock(now)&&now<=job.due?next.tip:0};
}
export function rideBonus(def,job){
  if(job?.mode!=='regional'||job.damage>7)return 0;
  return job.damage?Math.floor(def.bonus*.50):def.bonus;
}
export function transact(state,action){
  const s={...state},job=s.job;
  if(action?.kind==='building'){
    const life=s.cityLife={...s.cityLife},now=Date.now();
    if(action.service==='purchase'){
      const product=goods.get(action.item);
      if(!product||s.cash<product.price)return null;
      const current=life.bag?.[product.id]??0;
      if(current>=99)return null;
      life.bag={...life.bag,[product.id]:current+1};s.cash-=product.price;
    }else if(action.service==='venue'){
      const price={film:12,show:18,carousel:8,rhythm:2,fish:10,swim:6,coach:6,bus:2,juice:5,fruit:3,mail:2}[action.item];
      if(!Number.isFinite(price)||s.cash<price)return null;
      s.cash-=price;
      if(action.item==='mail')life.letters++;
    }else if(action.service==='save'||action.service==='withdraw'){
      const n=action.service==='save'?50:-50;
      if(s.cash<n||life.savings< -n)return null;
      life.savings+=n;s.cash-=n;
    }else if(action.service==='card'){
      if(life.card)return null;
      life.card=true;
    }else if(action.service==='shift'){
      if(now-life.shift<60000)return null;
      life.shift=now;s.cash+=30;
    }else if(action.service==='hotel'){
      if(!Number.isInteger(action.seed)||action.seed<1||action.seed>4294967295||s.cash<68||life.hotel===action.seed&&now<life.until)return null;
      life.hotel=action.seed;life.until=now+86400000;s.cash-=68;
    }else if(action.service==='buy'&&[0,1,2].includes(action.item)){
      const price=[8,14,22][action.item],flag=1<<action.item;
      if(s.cash<price||(life.goods&flag))return null;
      life.goods|=flag;s.cash-=price;
    }else return null;
    return s;
  }
  if(typeof action==='number'){
    const regional=job?.mode==='regional'&&job.step==='dropoff';
    if(!Number.isFinite(action)||action<=0||s.wear===100&&!regional)return null;
    const damage=Math.round(action);
    s.wear=Math.min(100,s.wear+damage);
    if(regional)s.job={...job,damage:Math.min(100,job.damage+damage)};
    return s;
  }
  if(action==='park'){s.parked=true;return s;}
  if(action==='repair'){const price=bill(s.wear);if(!price||s.cash<price)return null;s.cash-=price;s.wear=0;return s;}
  if(action==='equip'){if(!s.owned){if(s.cash<120)return null;s.cash-=120;s.owned=true;}s.equipped=!s.equipped;return s;}
  if(action==='cancel'){if(!job)return null;s.job=null;return s;}
  if(action?.kind==='taxi-ride'){
    if(!Number.isFinite(action.metres)||action.metres<8||action.metres>60000)return null;
    const price=s.taxiRides?taxiFare(action.metres):0;
    if(s.cash<price||action.price!==price)return null;
    s.cash-=price;s.taxiRides=(s.taxiRides??0)+1;
    return s;
  }
  if(action?.kind==='bus-run'){
    const shift=busShifts.find(row=>row.key===action.shift);
    if(!shift)return null;
    s.cash+=shift.pay+(action.smooth===true?smoothRunBonus:0);
    s.busRuns=(s.busRuns??0)+1;
    return s;
  }
  if(['food-pay','food-collect','food-eat'].includes(action?.kind))return foodTransaction(state,action);
  if(action?.kind?.startsWith('toy-'))return toyTransaction(s,action);
  if(action?.kind==='market-buy'){
    if(!Number.isInteger(action.product))return null;
    const item=streetGoods[action.product];
    if(!item||s.cash<item.price)return null;
    s.cash-=item.price;s.marketStamps|=1<<action.product;
    return s;
  }
  if(action?.kind==='zoo-start'){
    if(s.zooPass)return null;
    s.zooPass=true;s.zooMarks=0;return s;
  }
  if(action?.kind==='zoo-observe'){
    const bit=wildlifeBit(action.species);
    if(!s.zooPass||!bit||(s.zooMarks&bit))return null;
    s.zooMarks|=bit;return s;
  }
  if(action?.kind==='zoo-submit'){
    if(!s.zooPass||s.zooAward||s.zooMarks!==wildlifeFull)return null;
    s.zooAward=true;s.cash+=wildlifeReward;return s;
  }
  if(action?.kind==='roadside-clear'){
    const site=roadsideSite(action.site),when=clock(action.at);
    if(!site||!when||when-(s.roadsideTimes?.[site.id]??0)<roadsideCooldown)return null;
    s.roadsideTimes={...s.roadsideTimes,[site.id]:when};
    s.roadsideAssists=(s.roadsideAssists??0)+1;
    s.cash+=site.pay;
    return s;
  }
  if(action==='regional-travel'){
    if(job?.mode!=='regional'||job.step!=='dropoff')return null;
    s.job={...job,step:'pickup',damage:0};return s;
  }
  if(action==='courier-travel'){
    if(job?.mode!=='courier'||job.step!=='meal-dropoff')return null;
    s.job={...job,step:'meal-pickup'};return s;
  }
  if(action?.kind==='courier'){
    const shift=courierShift(action.route);
    if(job||!shift)return null;
    s.job={mode:'courier',route:shift.key,index:shift.index,step:'meal-pickup',delivered:0,due:0};
    return s;
  }
  if(action?.kind==='meal-pickup'||action?.kind==='meal-dropoff'){
    if(job?.mode!=='courier'||job.step!==action.kind||!clock(action.now))return null;
    const shift=courierShift(job.route);
    if(action.kind==='meal-pickup'){
      const due=job.due||action.now+shift.minutes*60_000;
      s.job={...job,step:'meal-dropoff',due};return s;
    }
    const {pay,bonus}=mealPayment(job,action.now);
    s.cash+=pay+bonus;s.courierOrders++;
    const delivered=job.delivered+1;
    s.job=delivered===shift.drops.length?null:{...job,delivered};return s;
  }
  if(action?.kind==='regional'){
    const def=regionalFare(action.route,s.equipped);
    if(job||!def)return null;
    s.job={mode:'regional',route:def.key,index:def.index,step:'pickup',premium:s.equipped,damage:0};
    return s;
  }
  if(action==='story'||action==='fare'){
    if(job||action==='story'&&s.story>=chapters.length)return null;
    const index=action==='story'?s.story:s.rides,premium=action==='fare'&&s.equipped;
    const def=action==='story'?chapters[index]:booking(index,premium);
    s.job={mode:action,index,step:stages[def.type][0],premium};return s;
  }
  if(!job||action!==job.step)return null;
  const def=contractFor(job),steps=stages[def.type];
  if(!steps)return null;
  const next=steps[steps.indexOf(job.step)+1];
  if(next)s.job={...job,step:next};else{
    s.cash+=def.pay+rideBonus(def,job);
    if(job.mode==='story')s.story++;
    else if(job.mode==='regional')s.regionalRides++;
    else s.rides++;
    s.job=null;
  }
  return s;
}
