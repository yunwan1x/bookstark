import {precinct,heldPlot,streetStyles} from '../world/district-mods.js';
import {restaurantMenu} from '../commerce/food-menu.js';
import {streetTenant,plazaTenant} from '../commerce/tenants.js';
import {shopStatus} from '../commerce/shop-counter.js';
import {catalog,types} from './venue-data.js';
import {buildingCapacity} from '../buildings/building-plan.js';
import {metroNetwork,metroEntries,metroColors,metroPins,metroCoverage} from '../metro/drive-metro.js';
import {driveCanvas,iconFor,featured} from './drive-map-canvas.js';
const metres=d=>d>=1000?(d/1000).toFixed(2)+' 公里':Math.round(d)+' 米';
// Indoor shortcuts share the outside entrance for routing only. Teleportation
// and favorites must retain the original room or floor key.
const mallRooms=['mallInterior','mallBasement','mallSecond','mallThird','mallFourth','mallFifth','mallSixth','mallCinema','greenParty'];
const entrances=new Map([
 ...mallRooms.map(key=>[key,'mallGateOne']),
 ['greenHome','runyuanBlock3'],['airportHall','airportT2'],
 ['olympicHallInside','arenaHallDoor'],['mingzhuPrimaryHallPreview','mingzhuPrimaryEntry']
]);
// UI shortcuts to existing map points, not venue types or new entrances.
const outdoorCategory={id:'campus-outdoors',label:'校园与游园外景'};
const outdoorGroups=[
 ['安徽城市管理职业学院经开校区',['cuaJingkaiPlaza','cuaJingkaiEast','maoyiCourts']],
 ['肥西经开区中心学校本部',['feixiMainEntry','feixiMainYard'],'本部'],
 ['肥西经开区中心学校东校区',['feixiEastEntry','feixiEastCourts'],'东校区'],
 ['大学城体育中心',['universityEastAxis','universityCentreCourts']],
 ['安徽第二医学院芙蓉路校区',['furongMedicalCourts','oval-353374576']],
 ['文峰中心',['wenfengGarden']]
];
const outdoorCampus=new Map(outdoorGroups.flatMap(([,keys,campus])=>campus?keys.map(key=>[key,campus]):[]));
const venueSearch='搜场馆、用途、路名';
// Fact cards document the real place without implying that an in-game doorway is surveyed.
const mallReality={
 title:'正大广场 · 现实位置',
 fact:'合肥正大广场位于金寨路与芙蓉路交口。开业资料记载了玻璃栈道和屋顶摩天轮。',
 scope:'游戏里，金寨路一号门、芙蓉路二号门和三号门都通一楼。门位、商户和动线为模拟。',
 source:'正大集团 · 2019 年开业公告',
 url:'https://www.cpgroup.cn/cmscontent/%E9%90%A9%E6%B6%98%E3%81%87%E5%AF%AE%E2%82%AC%E6%B6%93%E6%AE%80%E9%8D%9A%E5%A0%A3%E5%81%89%E5%A7%9D%EF%BD%85%E3%81%87%E9%AA%9E%E5%9E%AE%E6%BA%80%E9%8D%97%E5%BA%A1%E5%83%B5%E7%BC%81%E8%8A%A5%E6%96%81-%E9%8F%84%E5%BA%A3%E5%BD%94%E9%AA%9E%E5%9E%AE%E6%BA%80%E9%8D%9F%E5%97%97%E6%B9%80%E5%A7%9D%E3%83%A5%E5%8F%86%E9%8F%83%E8%B7%BA%E7%9A%BB%E9%8F%82%E6%8B%8C%E7%B9%98%E9%97%83%EF%BF%BD-1034.html'
};
// The rooftop is a distinct elevated destination, not another ground entrance.
const mallFloorGuide={
 ...mallReality,
 scope:'游戏里，从一楼乘扶梯下 B1，或乘观光电梯上七楼，经影城到摩天轮露台。门位、商户和动线为模拟。'
};
const gymReality={
 title:'合肥体育中心 · 综合体育馆',
 fact:'合肥体育中心位于政务新区南部。综合体育馆设计规模约 8000 人，和主体育场、游泳跳水馆分属“一场两馆”。',
 scope:'游戏从连桥进馆。小地图上黄色条带是看台楼梯，西南侧可回连桥。门位、看台和篮球训练场为模拟，不代表现场开放情况。',
 source:'国家体育总局 · 合肥奥体中心',url:'https://www.sport.gov.cn/n14471/n14483/n14520/c685235/content.html'
};
const hfutReality={
 title:'合肥工业大学翡翠湖校区 · 现实位置',
 fact:'校区地址为翡翠路420号，西侧毗邻翡翠湖公园，周边有丹霞路、翡翠路和环湖路。',
 scope:'校门站位和可进入的室内是游戏示意，不代表现实开放。',
 source:'合肥工业大学 · 翡翠湖校区',
 url:'https://fchzhb.hfut.edu.cn/2204/'
};
const hfuuReality={
 title:'合肥大学南艳湖校区 · 现实位置',
 fact:'学校章程所载校址为锦绣大道99号；学校2026年招生章程另列158号。',
 scope:'同名地铁站的游戏出入口不是校门，校内通行以学校规定为准。',
 source:'合肥大学 · 2026年招生章程',
 url:'https://www.hfuu.edu.cn/zs/66/99/c12158a157337/page.htm'
};
const placeRealityCards = new Map([
 ['nanyanSpringField',{
  title:'南艳湖西岸 · 春日花田',
  fact:'2026年3月实景报道记录了阳光大草坪湖边约五亩油菜花。',
  scope:'游戏按已有岸线和园路做写实推演，边界并非实测，仅春季近景显示。',
  source:'合新闻 · 西岸油菜花',url:'https://k.sina.cn/article_1856446532_6ea7204402701ynay.html'
 }],
 ...[
  'mall','mallGateOne','mallFurong2','mallFurong3','mallWalk','mallFurongWalk','mallTreeWalk','mallAcrossJinzhai',
  'mallBuxian','mallHotel','mallHotelTower','mallHotelEscalator','mallEuroRoad','mallEuroFront','mallShopWalk','mallSouthShops',
  'mallCornerView','mallWheel','mallOfficeView','mediaMallScreen','dailyMall','courier-station-sports-park',
  'parkingMallB','taxiMall','dailyBus2','sharedCycles15'
 ].map(key=>[key,mallReality]),
 ...[...mallRooms,'mallTerrace'].map(key=>[key,mallFloorGuide]),
 ...['arenaHallDoor','olympicHallInside'].map(key=>[key,gymReality]),
 ...['feicuiLakeCampus','visit-campusLibrary','hfutStationA','hfutStationB','hfutStationC','hfutStationD'].map(key=>[key,hfutReality])
]);
export const placeReality = key => placeRealityCards.get(key)
 ?? (/^nanyanUniversity(?:[A-Z][0-9]?)?$/.test(key)?hfuuReality:undefined);
const compact=()=>matchMedia('(max-width:740px) and (orientation:portrait)').matches;
export function driveMap({simulation,nav,auto,places,city,routes,portals,buildings,shops,select,inside,prepare,go,transfer,ride}){
 const el=id=>document.getElementById('drive-'+id);
 const dialog=el('map'),query=el('search'),filter=el('filter'),list=el('list');
 const network=metroNetwork(routes,portals);
 const canvas=driveCanvas(el('canvas'),city,pick,network);
 let line='',category='';
 const venueBar=el('venues');
 const featuredVenues={
  metro:[],rail:['visit-southRailNorthDoor','visit-southRailSouthDoor','railWest','railHefei'],airport:['airportT2','visit-luogangTerminalDoor'],
  museum:['visit-cultureHistory','visit-cultureGeology','visit-huiyuanJadeMuseum','visit-hechaiAppliances','visit-oldTownSanguo'],
  art:['visit-hechaiArt','visit-zhonghuanArtArcade'],theatre:['visit-swanTheatre'],cinema:['mallCinema'],
  library:['visit-campusLibrary','visit-qingyuanWendiange','visit-nanyanLibrary','visit-publishingLibraryArcade'],
  aquarium:['visit-aquarium'],pool:['visit-poolSouthAccess','visit-nanyanPool'],stadium:['visit-stadiumGate','visit-stadiumGateNW','olympicHallInside'],
  market:['visit-lianhuaMarketCourt'],mall:['mallInterior','visit-mixcEastDoor'],school:['mingzhuPrimaryHallPreview'],
  hotel:['visit-mingzhuSwissFront','visit-manxinHotel','visit-fengdaPodium','visit-fillmoreDoor']
 };
 let special=[];
 function storeList(q){
  const out=buildings()?.stores(q,start)??[];
  const term=q.toLowerCase().trim(),distance=coords=>Math.hypot(coords[0]-start.x,coords[1]-start.z);
  for(const d of shops()??[]){
   const dishes=restaurantMenu(d.shop.themeId),retail=dishes?null:streetTenant(d.shop);
   const menu=dishes?.map(i=>i.name)??retail?.items.map(i=>i.name)??[];
   if(!(d.name+' '+d.subtitle+' '+menu.join(' ')).toLowerCase().includes(term))continue;
   out.push({key:'retail-'+d.key,text:d.name,name:d.name,coords:d.arrival,building:true,storeDoor:true,
    tenant:retail??{hours:d.shop.hours},distance:distance(d.arrival)});
  }
  for(const key of ['greenParty','mallBasement','mallCinema','visit-mixcEastDoor','visit-lianhuaMarketCourt']){
   const p=byKey.get(key);if(p&&p.text.toLowerCase().includes(term))out.push({...p,distance:distance(p.coords)});
  }
  for(const [level,key] of ['mallInterior','mallSecond','mallThird','mallFourth','mallFifth','mallSixth'].entries()){
   const p=byKey.get(key);if(!p)continue;
   for(const side of [-1,1]){
    const t=plazaTenant(level,side),text='正大广场 '+(level+1)+'F · '+t.name;
    if(!(text+t.items.map(i=>i.name).join(' ')).toLowerCase().includes(term))continue;
    out.push({...p,text,tenant:t,hint:(side===1?'东':'西')+'侧选购牌',distance:distance(p.coords)});
   }
  }
  return out.sort((a,b)=>a.distance-b.distance);
 }
 function venueList(q){
  const term=q.toLowerCase().replace(/\s/g,'');
  const out=[],distance=p=>Math.hypot(p.coords[0]-start.x,p.coords[1]-start.z);
  for(const p of [...special,...(buildings()?.venues??[])]){
   if(category&&category!==p.spec)continue;
   const t=types[p.spec];
   const wayfinding=p.key==='visit-stadiumGateNW'?(p.alias??''):'';
   if(term&&!(p.text+wayfinding+t.label+t.title+(p.road||'')+(p.facility?.lot?.name||'')+(p.facility?.scale||'')+(p.facility?.wing||'')).toLowerCase().replace(/\s/g,'').includes(term))continue;
   out.push({...p,distance:distance(p)});
  }
  return out.sort((a,b)=>a.distance-b.distance);
 }
 const outdoorDistance=p=>Math.hypot(p.coords[0]-start.x,p.coords[1]-start.z);
 function outdoorList(q){
  const normalize=s=>s.toLowerCase().replace(/[\s·]/g,'');
  const terms=q.split(/\s+/).map(normalize).filter(Boolean);
  return outdoorGroups.flatMap(([group,keys])=>keys.map(key=>byKey.get(key)).filter(p=>{
   if(!p)return false;
   const text=normalize(p.text+group);
   return terms.every(term=>text.includes(term));
  }).sort((a,b)=>outdoorDistance(a)-outdoorDistance(b)));
 }
 for(const t of [{id:'',label:'全部场馆'},outdoorCategory,...catalog]){
  const b=document.createElement('button');b.textContent=t.label;b.dataset.venue=t.id;
  b.onclick=()=>{
   category=t.id;nearby=null;query.value='';
   query.placeholder=category===outdoorCategory.id?'搜校园、游园或外景点':venueSearch;
   refresh();reset(false);browse(true);
  };
  venueBar.append(b);
 }
 const lineBar=el('lines');
 for(const id of ['',...network.lines.keys()]){
  const b=document.createElement('button');
  b.dataset.line=id;b.textContent=id?id+'号线':'全线';
  b.style.setProperty('--route',metroColors[id]??'#385f58');
  b.onclick=()=>{line=id;query.value='';showNetwork();};lineBar.append(b);
 }
 function showNetwork(){
  nearby=null;
  for(const b of lineBar.children)b.setAttribute('aria-pressed',String(line===b.dataset.line));
  refresh();reset(false);browse(false);query.blur();
 }
 function exitChoices(item){
  const exits=el('exits'),s=item.station;
  exits.hidden=!s;exits.replaceChildren();
  if(!s)return;
  for(const id of s.lines){
   const badge=document.createElement('span');
   badge.textContent=id+'号线';badge.style.background=metroColors[id];exits.append(badge);
  }
  for(const key of s.keys){
   const other=byKey.get(key);if(!other)continue;
   const b=document.createElement('button');
   b.textContent=other.label;b.dataset.exit=key;b.setAttribute('aria-pressed',String(key===item.key));
   b.onclick=()=>choose(other);exits.append(b);
  }
  const active=exits.querySelector('[aria-pressed=true]');
  if(active)requestAnimationFrame(()=>{
   if(active.isConnected&&active.offsetLeft+active.offsetWidth>exits.clientWidth)
    exits.scrollLeft=active.offsetLeft+active.offsetWidth-exits.clientWidth;
  });
 }
 const safety=new WeakMap();
 function allow(s){
  if(!safety.has(s)){
   const a=nav.nodes[s.a],b=nav.nodes[s.b],n=Math.ceil(s.len/8);
   let safe=true;
   for(let j=0;j<=n;j++)if(!inside(a.x+(b.x-a.x)*j/n,a.z+(b.z-a.z)*j/n)){safe=false;break;}
   safety.set(s,safe);
  }
  return safety.get(s);
 }
 let corridors;
 const canPark=(s,x,z)=>allow(s)&&inside(x,z)&&(!start.vehicle||s.width>=start.vehicle.width+.16&&s.clearance>=start.vehicle.height+.08);
 function roadItem(p,clicked=false){
  const sector=(p.x< -4003?'西':p.x>5997?'东':'')+(p.z< -8837?'北':p.z>1163?'南':'');
  return {key:'street-'+p.way+'-'+Math.round(p.x)+'-'+Math.round(p.z),kind:'street',roadPoint:p,offset:clicked?p.gap:0,
   text:p.name+' · '+(sector?sector+'片区':'中心城区')+'路边',coords:[p.x,p.z,p.heading,0],distance:Math.hypot(p.x-start.x,p.z-start.z)};
 }
 function roadSearch(q){
  if(!corridors){
   corridors=new Map();
   for(const s of nav.publicStreets()){
    if(!s.name||s.name==='支路'||s.way.startsWith('yard-')||s.way.startsWith('court-'))continue;
    if(!corridors.has(s.name))corridors.set(s.name,[]);
    corridors.get(s.name).push(s);
   }
  }
  const rows=[];
  for(const [name,segments] of corridors){
   if(!name.includes(q))continue;
   const p=nav.streetPoint(start.x,start.z,canPark,segments);
   if(p)rows.push(roadItem(p));
  }
  return rows.sort((a,b)=>Number(b.roadPoint.name===q)-Number(a.roadPoint.name===q)||a.distance-b.distance).slice(0,50);
 }
 let start,all,byKey,filtered=[],chosen,activeKey,mode,nearby,index,job,shown=0,cursor=0;
 const plans=new Map();
 const sizeObserver=new ResizeObserver(()=>{
  if(dialog.open&&dialog.classList.contains('browse'))browse(true);
 });
 sizeObserver.observe(dialog.querySelector('aside'));
 function* scan(){
  index=yield* nav.carIndex(start,allow);
  for(const [i,item] of all.entries()){
   if(i%12===0)yield;
   const p=auto.preview(start,item,'car',index);
   plans.set(item.key,p.error?p:{distance:p.distance,away:p.away});
  }
 }
 function browse(show){
  dialog.classList.toggle('browse',show);
  dialog.style.setProperty('--list-top',dialog.querySelector('aside').offsetHeight+dialog.querySelector('header').offsetHeight+'px');
  el('back').hidden=compact()?!show&&mode!=='metro':!nearby;
  el('back').textContent=show?'收起':'列表';
 }
 function rowInfo(p){
  if(p?.here)return '已在附近';
  if(p?.error)return '暂未连通车道';
  if(!p)return '正在计算车程…';
  return '自驾 '+metres(p.distance)+(p.away>5?'　余 '+metres(p.away):'　可到达');
 }
 function next(){
  list.querySelector('.drive-more')?.remove();
  for(const item of filtered.slice(shown,shown+24)){
   const b=document.createElement('button'),icon=document.createElement('i'),text=document.createElement('span');
   const [,color,path]=iconFor(item);
   icon.style.setProperty('--pin',color);
   icon.innerHTML='<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
   const name=document.createElement('b'),note=document.createElement('small');
   name.textContent=item.station&&mode==='metro'?item.station.title:item.text;
   if(item.station)for(const id of item.station.lines){
    const tag=document.createElement('span');tag.className='drive-line';tag.textContent=id+'号线';
    tag.style.background=metroColors[id];name.append(tag);
   }
   const cap=item.building&&!item.storeDoor&&buildingCapacity(item);
   note.textContent=cap?item.label+' · '+item.levels+'层 · '+cap.units+'单元 · '+cap.total+(item.kind?'间':'户')+' · '+metres(item.distance):(mode==='metro'?item.label+' · ':'')+(item.entrance?'至入口 · ':'')+rowInfo(plans.get(item.key));
   if(item.scenicView)note.textContent='游戏观景点 · 仅定位';
   if(item.roadPoint)note.textContent=(item.roadPoint.profile||'路边停车')+' · 直线 '+metres(item.distance);
   if(item.spec){
    const t=types[item.spec];
    note.textContent=t.label+' · '+(item.generated?'游戏设定':item.building?'组合内景':'专属入口')+' · '+metres(item.distance??Math.hypot(item.coords[0]-start.x,item.coords[1]-start.z));
    if(item.building)note.textContent+=' · '+t.verb;
   }
   if(category===outdoorCategory.id){
    const campus=outdoorCampus.get(item.key);
    note.textContent=(campus?campus+' · ':'')+'地图外景点 · 直线 '+metres(outdoorDistance(item));
   }
   if(item.tenant){
    const where=item.unitNumber?(item.spec?'商场':'沿街')+' · '+item.unitNumber+'室 · '+item.tenant.name:item.bay?item.label+' · '+item.tenant.label:item.hint??'沿街门店';
    const oneGate=item.key==='mallInterior'&&item.entrance?.key==='mallGateOne'&&
     (item.tenant.id==='zhengda/0/-1'||item.tenant.id==='zhengda/0/1');
    const distance=oneGate
     ?(start.mode==='preview'||start.mode==='home'?'地图定位：一号门':'距一号门直线 '+metres(item.distance))
     :metres(item.distance);
    note.textContent=distance+' · '+where+' · '+shopStatus(item.tenant).text;
   }
   b.dataset.key=item.key;b.dataset.shop=item.tenant?.id??'';b.setAttribute('aria-pressed',String(item.key===chosen?.key&&item.tenant?.id===chosen?.tenant?.id));
   text.append(name,note);b.append(icon,text);b.onclick=()=>choose(item);
   list.append(b);
  }
  shown+=24;
  if(shown<filtered.length){
   const more=document.createElement('button');more.className='drive-more';more.textContent='更多地点';more.onclick=next;list.append(more);
  }
 }
 function refresh(){
  const q=query.value.trim().replace(/([一二三四七])号线/g,(_,n)=>('12347'['一二三四七'.indexOf(n)])+'号线'),allReady=plans.size===all.length;
  const outdoor=category===outdoorCategory.id;
  let rows=nearby??(outdoor?outdoorList(q):mode==='shops'?storeList(q):mode==='venues'?venueList(q):mode==='blocks'?buildings()?.search(q,start)??[]:q?places.match(q).map(i=>byKey.get(i.key)).filter(Boolean):all);
  if(mode==='all'&&!nearby&&q&&filter.value==='all')rows=rows.concat(roadSearch(q));
  if(mode==='metro'&&!nearby&&q&&!q.includes('号线')){
   const term=q.replace(/地铁|\s/g,'');
   const exact=network.stations.get(term)??network.stations.get(term.replace(/站$/,''));
   if(exact)rows=exact.keys.map(key=>byKey.get(key)).filter(Boolean);
  }
  if(mode==='metro')rows=rows.filter(i=>i.station&&(!line||i.station.lines.includes(line)));
  if(mode==='saved')rows=rows.filter(i=>places.saved(i.key));
  if(allReady&&filter.value!=='all')rows=rows.filter(item=>{
   const p=plans.get(item.key);return (p?.here?'near':p?.error?'none':p?.away>30?'far':'near')===filter.value;
  });
  if(mode==='metro'&&!nearby){
   const stations=metroPins(rows,start);
   rows=line?network.lines.get(line).map(s=>stations.get(s)).filter(Boolean):[...stations.values()];
  }
  if(!nearby)canvas.pins(rows,mode==='metro',line);
  filter.classList.toggle('on',filter.value!=='all');
  el('count').textContent=nearby?'此处有 '+rows.length+' 个地点，选择具体入口':!rows.length?(mode==='saved'?'没有匹配的收藏地点':'没有匹配地点，请更换关键词或筛选条件'):
   (q||mode==='saved'||filter.value!=='all'?'找到 '+rows.length+' 个地点':'常用地点与街区')+(allReady?'  ·  '+rows.filter(i=>!plans.get(i.key)?.error).length+' 个可自驾至附近':'  ·  正在计算路线');
  if(mode==='metro'&&!nearby){
   const coverage=metroCoverage(network,line);
   el('count').textContent=rows.length?(line?line+'号线':'地铁')+' · 游戏地图 '+rows.length+' 站'+
    (coverage?' / 现实运营 '+coverage.operating+' 站':'')+'　点选车站可切换入口':'本线路没有匹配站点';
  }
  if(mode==='shops'&&!nearby)el('count').textContent=rows.length+' 处匹配 · 优先显示附近门店 · 可搜街区风格、店名或商品';
  if(mode==='blocks'&&!nearby)el('count').textContent=!buildings()?'正在加载楼宇…':rows.length?'按距离显示 '+rows.length+' 栋 · 可搜路名、楼名或用途':'没有匹配的楼宇';
  if(mode==='venues'&&!nearby){
   for(const b of venueBar.children)b.setAttribute('aria-pressed',String(category===b.dataset.venue));
   if(!outdoor)el('count').textContent=(category?types[category].label:'30 类场馆')+' · '+rows.length+' 个入口 · 按距离排序';
  }
  if(outdoor)el('count').textContent=nearby?'此处有 '+rows.length+' 处外景，选择地图点位':
   rows.length?rows.length+' 处游戏外景点 · 按地点分组':'没有匹配的外景点，请更换关键词';
  filtered=rows;shown=cursor=0;list.replaceChildren();next();list.scrollTop=0;
 }
 function star(){
  el('star').hidden=!!chosen.building||!!chosen.roadPoint;
  const saved=places.saved(chosen.key);
  el('star').setAttribute('aria-pressed',String(saved));el('star').textContent=saved?'★':'☆';
  el('star').setAttribute('aria-label',saved?'取消收藏':'收藏地点');
 }
 function choose(item,update=false){
  if(!item)return;
  chosen=item;activeKey=item.key;
  if(nearby){nearby=null;refresh();}
  if(!update){browse(false);query.blur();}
  for(const b of list.querySelectorAll('[data-key]'))b.setAttribute('aria-pressed',String(b.dataset.key===item.key&&b.dataset.shop===(item.tenant?.id??'')));
  // The city-wide availability filter uses the car index. Only a selected
  // trip needs to query the pedestrian or bicycle graph.
  const local=start.mode==='foot'||start.mode==='bike';
  const p=item.scenicView?auto.preview(start,item,start.mode):
   local?auto.preview(start,item.entrance??item,start.mode):index&&auto.preview(start,item,'car',index);
  el('choice').hidden=true;el('hint').hidden=true;
  el('destination').textContent=item.text;exitChoices(item);
  const about=el('reality'),fact=placeReality(item.key);
  about.hidden=!fact;
  if(!update)about.open=false;
  if(fact){
   about.setAttribute('aria-label',fact.title);
   el('reality-fact').textContent=fact.fact;
   el('reality-scope').textContent=fact.scope;
   const source=el('reality-source');
   source.textContent=fact.source;source.href=fact.url;
  }
  const stats=el('stats'),launch=el('start');
  const car=start.mode==='own'||start.mode==='car';
  const action={home:'出门步行',own:'上车并出发',car:'自动驾驶',bike:'自动骑行',foot:'自动步行',preview:'仅预览'}[start.mode];
  launch.textContent=action;launch.disabled=!!item.scenicView||start.mode==='preview'||!p||!!p.here||(car||local)&&!!p.error;
  el('guide').disabled=!!item.scenicView||start.mode==='preview';
  stats.textContent=item.scenicView?p.error+' · '+p.detail:!p?'正在规划路线…':p.error??'';
  if(p&&!p.error){
   const distance=document.createElement('b'),walk=document.createElement('em');
   distance.textContent=metres(p.distance);
   walk.textContent=p.away>5?(local?'距终点直线 ':'下车后直线 ')+metres(p.away):'可到目的地';
   stats.append(local?(start.mode==='bike'?'骑行 ':'步行 '):'自驾 ',distance,'　',walk);
   if(simulation&&car){
    const info=simulation.estimate([{x:start.x,z:start.z},...p.points]);
    stats.append(' · 约'+(info.seconds<60?info.seconds+'秒':Math.ceil(info.seconds/60)+'分钟')+(info.jam?' · 缓行 '+metres(info.jam):''));
   }
  }
  const extra=el('transfer'),taxi=el('taxi');
  taxi.hidden=!!item.scenicView||!(ride&&['own','foot'].includes(start.mode)&&!p?.here);
  taxi.onclick=taxi.hidden?null:()=>{dialog.close();ride(item);};
  extra.hidden=true;extra.onclick=null;
  if(item.roadPoint?.profile&&p&&!p.error){
   const street=document.createElement('span');street.className='drive-section';
   street.textContent=item.roadPoint.profile;stats.append(street);
  }
  if(!item.roadPoint&&(car||start.mode==='home')&&p&&!p.error){
   const target=transfer(item,start),stop=target?.options[0];
   const access=stop&&car?auto.preview(start,stop,'car',index):null;
   if(target&&!access?.error){
    extra.hidden=false;
    extra.textContent=(access?.distance?'自驾 '+metres(access.distance)+' · ':'')+target.label;
    extra.onclick=()=>{dialog.close();go(item,index,start.mode,target);};
   }
  }
  if(item.offset>5)stats.prepend('停车点距选点 '+metres(item.offset)+' · ');
  if(item.entrance)stats.prepend('至入口 · ');
  if(!item.scenicView&&!car&&start.mode!=='home'&&!p?.here)stats.append(start.mode==='preview'?' · 回到街道后可出发':' · 上车可自驾');
  if(item.tenant)stats.prepend((item.unitNumber?item.unitNumber+'室 · '+item.tenant.name:item.hint??'沿街门店')+' · '+shopStatus(item.tenant).text+'　');
  const [x,z]=item.coords;
  if(!item.spec&&!heldPlot(x,z)&&(!item.bay||item.tenant?.front!=null)){
   const d=streetStyles[item.districtId]??precinct(x,z),tag=document.createElement('span');
   tag.className='drive-section district-cue';
   tag.textContent='街区风格 · '+d.name+(compact()?'':'　'+d.cue);
   tag.style.setProperty('--district-accent',d.trim);
   stats.append(tag);
  }
  el('choice').hidden=false;star();canvas.select(item,p);
 }
 function reset(keep=true){
  chosen=null;el('choice').hidden=true;el('hint').hidden=false;el('hint').textContent=mode==='metro'?'地铁线路示意 · 点车站选进站口':'点地点或道路选目的地，空白处就近选路';
  canvas.select(null,null,keep);
 }
 function pick(rows,point){
  if(!rows.length&&point&&mode!=='metro'){
   if(!inside(point.x,point.z)){
    reset();el('hint').textContent='选点超出合肥地图范围，点击「全区」查看边界';return;
   }
   const p=nav.streetPoint(point.x,point.z,canPark);
   if(p){choose(roadItem(p,true));return;}
  }
  if(rows.length===1){choose(rows[0]);return;}
  reset();
  if(nearby){nearby=null;refresh();browse(false);}
  if(!rows.length){el('hint').textContent='附近没有标记，请点地名或放大地图';return;}
  nearby=rows;refresh();browse(true);
 }
 function tab(next){
  mode=next;line='';category='';venueBar.hidden=mode!=='venues';lineBar.hidden=mode!=='metro';el('metro-real').hidden=mode!=='metro';filter.hidden=mode==='metro'||mode==='blocks'||mode==='shops'||mode==='venues';
  query.placeholder=mode==='shops'?'搜店名、商品或路名':mode==='venues'?venueSearch:mode==='blocks'?'搜索路名、楼名或用途':'搜地点、路名或地铁站';
  if(filter.hidden)filter.value='all';
  for(const b of el('quick').querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 }
 function search(){nearby=null;refresh();reset(mode!=='metro');browse(true);}
 for(const b of el('quick').querySelectorAll('button'))b.onclick=()=>{
  const wasNetwork=mode==='metro'||mode==='blocks'||mode==='shops'||mode==='venues';tab(b.dataset.mode);
  if(mode==='metro'){query.value='';showNetwork();}
  else if(mode==='blocks'||mode==='shops'||mode==='venues'){venueBar.scrollTop=0;nearby=null;query.value='';refresh();reset(false);browse(true);}
  else if(wasNetwork){nearby=null;query.value='';refresh();reset(false);browse(mode==='saved');}
  else search();
 };
 query.onfocus=()=>browse(true);query.onclick=()=>browse(true);query.oninput=search;filter.onchange=search;
 el('back').onclick=()=>{
  if(!dialog.classList.contains('browse')){browse(true);return;}
  nearby=null;refresh();browse(false);query.blur();
 };
 el('star').onclick=()=>{select(chosen,'place-star');star();refresh();};
 el('clear').onclick=()=>{activeKey=null;reset(false);};
 el('go').onclick=()=>{dialog.close();select(chosen,'go');};
 el('guide').onclick=()=>{dialog.close();select(chosen.entrance??chosen,'place-guide');};
 el('start').onclick=()=>{dialog.close();go(chosen.entrance??chosen,index,start.mode);};
 el('close').onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>{if(dialog.open)return;cancelAnimationFrame(job);index=null;plans.clear();canvas.close();list.replaceChildren();});
 dialog.addEventListener('keydown',e=>{
  e.stopPropagation();
  if(e.isComposing||document.getElementById('metro-live-board').open)return;
  if(e.key==='Escape'&&dialog.classList.contains('browse')&&(compact()||nearby)){
   e.preventDefault();el('back').click();query.blur();return;
  }
  if(e.target!==query)return;
  if(e.key==='Enter'){e.preventDefault();choose(filtered[cursor]);}
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault();
   cursor=Math.max(0,Math.min(filtered.length-1,cursor+(e.key==='ArrowDown'?1:-1)));
   if(cursor>=shown)next();
   for(const [i,b] of [...list.querySelectorAll('[data-key]')].entries())b.setAttribute('aria-pressed',String(cursor===i));
   list.children[cursor]?.scrollIntoView({block:'nearest'});
  }
 });
 function show(q=''){
  if(dialog.open)return;
  cancelAnimationFrame(job);index=null;plans.clear();
  start=prepare();mode='all';nearby=null;tab(mode);filter.value='all';query.value=q;
  const rank=p=>{const i=featured.indexOf(p.key);return i<0?100+Math.hypot(p.coords[0]-start.x,p.coords[1]-start.z):i;};
  byKey=new Map(places.items().filter(p=>Number.isFinite(p.coords?.[0]+p.coords?.[1])).map(p=>[p.key,p]));
  for(const p of places.items()){
   const entrance=byKey.get(entrances.get(p.key));
   if(entrance&&!byKey.has(p.key))byKey.set(p.key,{...p,entrance,coords:entrance.coords});
  }
  metroEntries(network,byKey);
  special=[];
  for(const [spec,keys] of Object.entries(featuredVenues)){
   for(const key of keys){const p=byKey.get(key);if(p)special.push({...p,spec});}
  }
  for(const p of metroPins([...byKey.values()].filter(i=>i.station),start).values())special.push({...p,spec:'metro'});
  all=[...byKey.values()].sort((a,b)=>rank(a)-rank(b));
  const area=all.reduce((a,b)=>Math.hypot(a.coords[0]-start.x,a.coords[1]-start.z)<Math.hypot(b.coords[0]-start.x,b.coords[1]-start.z)?a:b);
  el('origin').textContent=(start.mode==='own'?'座驾在':'当前位置 · ')+area.text.split(' · ')[0]+'附近';
  dialog.showModal();canvas.show(start);reset(false);refresh();browse(!!q);
  const selected=!q&&(auto.destination?.roadPoint?auto.destination:all.find(i=>i.key===(auto.destination?.key??activeKey)));
  if(selected)choose(selected);
  else if(!compact()&&matchMedia('(pointer:fine)').matches)query.focus();
  const gen=scan();
  function run(){
   if(!dialog.open)return;
   const until=performance.now()+6;
   do{
    if(gen.next().done){
     refresh();if(chosen)choose(chosen,true);return;
    }
   }while(performance.now()<until);
   job=requestAnimationFrame(run);
  }
  job=requestAnimationFrame(run);
 }
 return {show,get open(){return dialog.open;}};
}
