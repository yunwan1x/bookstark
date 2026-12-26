import {bill,stops,chapters,booking,contractFor,rideBonus,mealPayment,storageKey,readCareer,transact} from './city-contracts.js';
import {dishFor} from '../commerce/food-menu.js';
import {foodOrder,foodNumber} from '../commerce/food-orders.js';
import {regionalFare,regionalFares} from '../transit/regional-fares.js';
import {courierShift,courierShifts,courierSites} from './courier-shifts.js';
import {directions} from '../roads/street-navigation.js';
import {facilities,insideBay,motorPool} from '../vehicles/motor-pool.js';
import {dispatchWorld} from './dispatch-world.js';
import {createCityRace,raceTime} from './city-race.js';
import {hoursText,shopCount,streetGoods} from '../commerce/city-commerce.js';
import {busShifts,smoothRunBonus} from '../transit/bus-driver.js';

const labels={pickup:'靠边接客',dropoff:'停车送客',collect:'领取监听箱',load:'把设备装入后备厢',unload:'从后备厢取出设备',hand:'交付监听箱',shoot:'拍摄湖心',submit:'交付片尾照片',
  'meal-pickup':'核对尾号并取餐','meal-dropoff':'交付餐袋'};
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const point=([x,z])=>({x,z});
const money=n=>'¥'+n;
const metres=d=>d>=1000?(d/1000).toFixed(1)+' 公里':Math.round(d)+' 米';
const formatStage=(s)=>s.story===chapters.length?'全三章已完成':'第 '+(s.story+1)+' 章';
const el=id=>document.getElementById(id);
function parkedInBay(p,site){
  const [x,z]=site.curb,dx=p.x-x,dz=p.z-z,s=Math.sin(site.yaw),c=Math.cos(site.yaw);
  return Math.abs(dx*c-dz*s)<1.18&&Math.abs(dx*s+dz*c)<3.08
    &&Math.cos(p.bodyYaw-site.yaw)>.91&&Math.abs(p.level)<.7&&Math.abs(p.speed)<.50;
}

export function cityDispatch({ctx,scene,car,ground,glow,nav,bikeNav,playerRig,player,roadside,busWork,toast,audio,openCamera,onOpen,autoTo,footNav}){
  const workshop=motorPool(ctx,scene,ground),world=dispatchWorld(ctx,scene,car,ground,glow,playerRig);
  const race=createCityRace({ctx,scene,ground,nav,toast,audio});
  const phone=el('dispatch-phone'),hud=el('dispatch-hud'),map=el('dispatch-map'),coursePicker=el('dispatch-race-course');
  const regionalPicker=el('dispatch-regional-route'),courierPicker=el('dispatch-courier-route');
  const busPicker=el('dispatch-bus-route');
  for(const shift of busShifts)busPicker.add(new Option(shift.name,shift.key));
  for(const course of race.listings())coursePicker.add(new Option(course.name,course.key));
  for(const fare of regionalFares)regionalPicker.add(new Option(fare.name,fare.key));
  for(const shift of courierShifts)courierPicker.add(new Option(shift.name,shift.key));
  const receipts=streetGoods.map(product=>{
    const item=document.createElement('li'),title=document.createElement('span'),time=document.createElement('small');
    time.textContent=money(product.price)+' · '+hoursText(product.hours);item.append(title,time);
    el('dispatch-receipt-items').append(item);
    return {item,title,product};
  });
  let raw;try{raw=localStorage.getItem(storageKey);}catch{}
  let state=readCareer(raw),boarding=null,handling=null,departure=null,path=null,pathFrom=null,pathTo=null,pathMode='foot';
  let detour=null,repair=null,serviced=null,lastImpact=-10;
  let lastPaint=-10,updateDue=true,lastHud='',previousFocus,lastRace='';
  const def=()=>state.job&&contractFor(state.job);
  function commit(action){
    const next=transact(state,action);if(!next)return false;
    try{const previous=localStorage.getItem(storageKey);
      if(previous!==raw&&previous!==null){raw=previous;state=readCareer(raw);refresh();return false;}
      const serialized=JSON.stringify(next);localStorage.setItem(storageKey,serialized);raw=serialized;
    }catch{if(action?.kind==='building'||action?.kind?.startsWith('toy-')||action?.kind==='food-pay')return false;}state=next;refresh();return true;
  }
  function refresh(){repair=null;boarding=null;handling=null;departure=null;pathFrom=null;world.reset();updateDue=true;renderPhone();}
  window.addEventListener('storage',e=>{if(e.key===storageKey||e.key===null){raw=e.newValue;state=readCareer(raw);refresh();}});
  function where(p){
    const j=state.job,d=def();if(!j)return null;
    if(j.mode==='courier'){
      const site=courierSites[j.step==='meal-pickup'?d.from:d.drops[j.delivered].to];
      return {site,target:point(site.person)};
    }
    const origin=['pickup','collect','load','shoot'].includes(j.step),site=stops[origin?d.from:d.to];
    let target=point(['pickup','dropoff'].includes(j.step)?site.curb:site.person);
    if(j.step==='load')target=world.toCar(0,-2.2);
    if(j.step==='unload')target=p.driving||dist({x:car.position.x,z:car.position.z},point(site.curb))>12?point(site.curb):world.toCar(0,-2.2);
    return {site,target};
  }
  function action(p){
    if(!p.outside||p.overview||!state.job||departure)return '';
    const {target,site}=where(p),s=state.job.step,d=def(),distance=dist(p,target);
    if(state.job.mode==='courier')return !p.driving&&!p.cycling&&Math.abs(p.speed)<1.05&&distance<2.95?labels[s]:'';
    if(s==='pickup'||s==='dropoff'){
      if(!p.driving||Math.abs(p.speed)>=.9||distance>=(d.luggage?11:6.1))return '';
      if(d.luggage)return parkedInBay(p,site)?s==='pickup'?'停车接客与行李':'停车下客并卸行李':'按车位箭头靠边停稳';
      return labels[s];
    }
    if(p.driving||s==='unload'&&dist({x:car.position.x,z:car.position.z},point(site.curb))>12)return '';
    return distance<(s==='shoot'?8:s==='load'||s==='unload'?2.6:3.15)?labels[s]:'';
  }
  function note(s){const d=def();if(!d)return '';
    if(s==='meal-pickup')return '步行到取餐架 · 可借旁边的配送电动车';
    if(s==='meal-dropoff'){
      const drop=d.drops[state.job.delivered];
      return '下车交给'+courierSites[drop.to].worker+' · '+drop.meal;
    }
    if(d.luggage&&s==='pickup')return '沿箭头停进上客位 · 等乘客放好行李';
    if(s==='dropoff'&&state.job.mode==='regional')return (d.luggage?'停车卸行李':'停稳送客')+' · 平稳奖励 '+money(rideBonus(d,state.job));
    return {pickup:'驾驶座驾，在乘客身边停稳',dropoff:'把乘客送到路边停靠点',collect:'下车，步行与器材员交接',load:'提着监听箱走到自己车后的箱盖处',
      unload:'在奥体停靠点停车，下车走到车尾',hand:'提着监听箱走到音响师身边',shoot:'到东岸步行拍摄，镜头朝向湖心',submit:'步行将成片交给剪辑师'}[s];}
  function advance(step){
    const d=def(),bonus=rideBonus(d,state.job);if(!commit(step))return false;
    if(state.job){audio.playDoorChime();toast(d.client+' · '+labels[step]+'完成',note(state.job.step));}
    else{audio.playMissionComplete();toast('委托完成　+'+money(d.pay+bonus),
      d.name+(bonus?'　·　平稳奖励 '+money(bonus):'')+'　·　余额 '+money(state.cash));}
    return true;
  }
  function finishMeal(action,p){
    const job=state.job,d=def(),now=Date.now();
    if(action.step==='meal-pickup'){
      if(commit({kind:action.step,now})){
        audio.playDoorChime();
        const remaining=d.drops.length-state.job.delivered;
        toast('取餐完成 · '+remaining+' 袋',note('meal-dropoff'));
      }
      return;
    }
    const drop=d.drops[job.delivered],site=courierSites[drop.to],from=point(site.person);
    const {pay,bonus}=mealPayment(job,now);
    const angle=Math.atan2(p.x-from.x,p.z-from.z)+Math.PI*.55;
    const to={x:from.x+Math.sin(angle)*2.6,z:from.z+Math.cos(angle)*2.6};
    if(!commit({kind:action.step,now}))return;
    departure={from,to,style:(job.index+job.delivered+1)%4,time:p.t,yaw:angle,meal:true};
    audio.playMissionComplete();
    toast('已送达　+'+money(pay+bonus),(bonus?'准时奖励 '+money(bonus)+'　·　':'')+(state.job?'下一站 '+courierSites[d.drops[state.job.delivered].to].name:'两单已送完'));
  }
  function use(){
    const p=player();if(boarding||handling)return true;
    const bay=facility(p);if(bay&&(!action(p)||detour?.id===bay.id))return service(p,bay);
    if(race.use(p,!state.job)){detour=null;pathFrom=null;updateDue=true;return true;}
    if(!action(p))return false;
    const s=state.job.step,w=where(p);
    if(state.job.mode==='courier'){
      handling={step:s,time:p.t,where:{x:p.x,z:p.z}};
      return true;
    }
    if(def().luggage&&(s==='pickup'||s==='dropoff')){
      const {site}=w;
      if(!parkedInBay(p,site)){
        toast('请靠边停稳','车头沿标线方向，停在候车棚旁的上客位。');return true;
      }
      const [x,z]=site.person,local=(x-p.x)*Math.cos(p.bodyYaw)-(z-p.z)*Math.sin(p.bodyYaw);
      const side=Math.sign(local)||-1,rear=world.toCar(side*1.48,-2.72);
      const walking=Math.max(.85,dist(rear,point(site.person))/1.67);
      boarding={step:s,time:p.t,duration:walking+3.2,walking,side,where:{x:p.x,z:p.z},luggage:true};
      toast(def().client,s==='pickup'?'我先把箱子放好，再上车。':'我下车取箱子，请稍等。');return true;
    }
    if(s==='pickup'){
      const door=world.toCar(-1.14,-.58);boarding={time:p.t,duration:Math.max(1.2,dist(door,point(w.site.person))/2.8),where:{x:p.x,z:p.z}};
      toast(def().client,'车到了，我过来了。');return true;
    }
    if(s==='dropoff'){
      const from=world.toCar(-1.14,-.58),to=point(w.site.person),style=state.job.index%4;
      if(advance(s))departure={from,to,style,time:p.t,yaw:Math.atan2(to.x-from.x,to.z-from.z)};
    }else if(s==='shoot'){openCamera();el('photo-ready').textContent='对准湖心 · 按拍摄或 Enter';}
    else advance(s);
    return true;
  }
  function photographed(){
    if(state.job?.step!=='shoot')return;const p=player(),s=stops.lake,look=point(s.look),angle=Math.atan2(look.x-p.x,look.z-p.z);
    if(!p.outside||p.driving||dist(p,point(s.person))>=8||Math.cos(angle-p.cameraYaw)<.80||Math.abs(p.pitch)>.48){
      el('photo-ready').textContent='照片已存 · 委托需要在东岸平视湖心';return;}
    advance('shoot');el('photo-ready').textContent='片尾照片已收好 · 返回欧风街交片';
  }
  function renderCard(id,title,sub,button,go,disabled=false){
    const root=el(id);root.querySelector('strong').textContent=title;root.querySelector('p').textContent=sub;
    const a=root.querySelector('button');a.textContent=button;a.onclick=go;a.disabled=disabled;
  }
  function accept(mode){
    if(!commit(mode))return;
    close();audio.playMissionStart();
    const contract=def();
    if(contract.type==='courier')toast(contract.name,'到'+courierSites[contract.from].name+'取餐');
    else toast(contract.client,contract.text);
  }
  function renderRegional(){
    const fare=regionalFare(regionalPicker.value,state.equipped);
    if(!fare)return;
    const path=stops[fare.from].name+' → '+stops[fare.to].name;
    renderCard('dispatch-regional',fare.client,path+'。'+(fare.luggage?'靠站装卸行李。':'')+'平稳送达可多得 '+money(fare.bonus)+'。',
      '接单　'+money(fare.pay),()=>accept({kind:'regional',route:fare.key}));
  }
  function renderCourier(){
    const shift=courierShift(courierPicker.value);
    if(!shift)return;
    const path=[shift.from,...shift.drops.map(drop=>drop.to)].map(id=>courierSites[id].name).join(' → ');
    renderCard('dispatch-courier',shift.name,path+'。两单分开结算，'+shift.minutes+' 分钟内送达有准时奖。',
      '接两单　'+money(shift.pay)+' 起',()=>accept({kind:'courier',route:shift.key}));
  }
  function setDetour(site){
    const phase=race.snapshot().phase;
    if(phase==='countdown'||phase==='running'){toast('计时赛进行中','可在城市委托中退出赛事。');return;}
    detour=detour?.id===site.id?null:site;pathFrom=null;updateDue=true;close();
    if(detour)toast(site.name,site.place?'已在地图标出目的地，随时可以结束导航。':site.id==='home'?'将车停进画线车位，按 F 存档。':'开入黄色工位，停车后按 F 检修。');
  }
  function facility(p){return p.driving&&p.outside&&!p.overview&&Math.abs(p.speed)<.85?facilities.find(s=>s!==serviced&&insideBay(p,s)):null;}
  function facilityPrompt(p){
    const s=facility(p);if(!s)return '';
    if(s.id==='home')return '记录驻车位置';
    if(repair)return '正在检修 · '+Math.max(1,Math.ceil(3.2-(p.t-repair.at)))+' 秒';
    return state.wear?'检修车辆　'+money(bill(state.wear)):'查看车况';
  }
  function service(p,s){
    if(s.id==='home'){
      if(!state.parked&&!commit('park'))return true;serviced=s;toast('驻车位置已保存','下次进入从润园东院车位继续，城市委托也会保留。');detour=null;
    }else if(!state.wear){serviced=s;toast('车况良好',s.name);detour=null;}
    else if(!repair){
      const cost=bill(state.wear);if(state.cash<cost)toast('余额不足','本次检修 '+money(cost)+'，可先完成城市委托。');
      else{repair={id:s.id,at:p.t};toast('开始检修','请保持停车，约 3 秒完工。');}
    }
    pathFrom=null;return true;
  }
  function impact(loss,t){
    if(loss<2.9||t-lastImpact<1.8)return;lastImpact=t;
    const prev=state.wear;if(commit(Math.max(3,Math.round(loss*1.3)))&&(prev===0||Math.floor(prev/25)!==Math.floor(state.wear/25)))toast('车辆受损','车况 '+(100-state.wear)+'%　·　城市委托内可导航到养护站');
  }
  function renderRace(){
    const trial=race.snapshot(),courses=race.listings();
    const racing=race.active,course=courses.find(item=>item.key===coursePicker.value);
    el('dispatch-race-current').hidden=!racing;
    el('dispatch-race').hidden=!course;
    if(racing){
      renderCard('dispatch-race-current',trial.name,
        trial.phase==='enroute'?trial.target+' · 停稳按互动键':trial.phase==='countdown'?'保持停车，倒数结束后出发。':
          '下一站 '+trial.target+' · '+(trial.index+1)+'/'+trial.total,
        '退出计时赛',()=>{race.cancel();detour=null;refresh();});
    }
    if(!course)return;
    const record=course.best?'个人最好 '+raceTime(course.best)+' · '+course.grade+' 级':'暂无完赛纪录';
    const recent=trial.result?.key===course.key?' · 本次 '+raceTime(trial.result.seconds):'';
    renderCard('dispatch-race',(course.length/1000).toFixed(1)+' 公里 · '+course.checkpoints+' 道计时门',
      record+recent,'导航到起跑线',()=>{
        if(state.job||!race.accept(course.key))return;
        detour=null;close();pathFrom=null;updateDue=true;renderPhone();
      },!!state.job||racing);
  }
  coursePicker.onchange=renderRace;
  regionalPicker.onchange=renderRegional;
  courierPicker.onchange=renderCourier;
  function renderBus(){
    const shift=busShifts.find(row=>row.key===busPicker.value)??busShifts[0],active=busWork?.()?.active;
    busPicker.disabled=Boolean(active);
    renderCard('dispatch-bus',active?'社区接驳 · 班次进行中':shift.name,
      active?'完成停靠后在终点交班。':(shift.to-shift.from+1)+' 站 · 工资 '+money(shift.pay)+' · 平稳驾驶奖 '+money(smoothRunBonus),
      active?'返回驾驶':'前往始发站',()=>{
        if(active){close();return;}
        const duty=busWork?.();if(!duty)return;
        close();duty.assign(shift.key);
      });
  }
  busPicker.onchange=renderBus;
  function renderMealReceipts(){
    const section=el('dispatch-meal-receipts');
    section.hidden=!state.foodOrders.length&&!state.foodReceipts.length;
    const rows=[...state.foodOrders.map(order=>[order,order.served?'已取餐':'待取餐']),
      ...state.foodReceipts.map(order=>[order,order.mode==='dine'?'堂食':'已打包'])];
    el('dispatch-meal-records').replaceChildren(...rows.map(([order,flag])=>{
      const row=document.createElement('li'),heading=document.createElement('strong'),detail=document.createElement('small');
      const dish=dishFor(order.menu,order.sku);
      heading.textContent=order.name+' · '+dish.name;
      detail.textContent='编号 '+foodNumber(order.id)+' · '+money(dish.price)+' · '+flag;
      row.append(heading,detail);return row;
    }));
  }
  const tabs=phone.querySelectorAll('nav button');
  function showTab(id){
    for(const tab of tabs){
      const name=tab.getAttribute('aria-controls');
      el(name).hidden=name!==id;
      tab.setAttribute('aria-pressed',String(name===id));
    }
    phone.scrollTop=0;
  }
  for(const tab of tabs)tab.onclick=()=>showTab(tab.getAttribute('aria-controls'));
  el('task-empty').querySelector('button').onclick=()=>showTab('task-list');
  el('task-busy').onclick=()=>showTab('task-now');
  function renderPhone(){
    renderMealReceipts();
    el('dispatch-money').textContent=money(state.cash);
    el('dispatch-count').textContent='故事 '+state.story+'/3　接送 '+(state.rides+state.regionalRides)+' 单　配送 '+state.courierOrders+' 单'+
      (state.roadsideAssists?'　救援 '+state.roadsideAssists+' 次':'')+(state.busRuns?'　公交 '+state.busRuns+' 班':'');
    el('dispatch-receipts').textContent='街市小票 '+shopCount(state.marketStamps)+'/'+streetGoods.length;
    for(const [i,{item,title,product}] of receipts.entries()){
      const bought=Boolean(state.marketStamps&(1<<i));
      item.dataset.bought=bought?'yes':'no';
      title.textContent=(bought?'已购 · ':'')+product.name;
    }
    const j=state.job,d=def(),story=chapters[state.story],fare=booking(state.rides,state.equipped),racing=race.active;
    const busy=!!j||racing||!!busWork?.()?.active;
    el('task-busy').hidden=!busy;
    el('dispatch-orders').hidden=busy;el('dispatch-current').hidden=!j||racing;
    if(j)renderCard('dispatch-current',d.name+'　'+money(d.pay),j.mode==='courier'?
      '已送 '+j.delivered+'/'+d.drops.length+'　·　'+note(j.step):d.client+'　'+note(j.step),
      '取消本单',()=>{if(commit('cancel'))toast('已取消本单','可随时在手机上重新接单。');});
    if(story)renderCard('dispatch-story',formatStage(state)+' · '+story.name,story.text,'接下故事　'+money(story.pay),()=>accept('story'));
    else renderCard('dispatch-story','片尾已交付','三章街区故事已完成。','已完成',null,true);
    renderCard('dispatch-fare',fare.name,stops[fare.from].name+' → '+stops[fare.to].name,'接单　'+money(fare.pay),()=>accept('fare'));
    renderRegional();
    renderCourier();
    renderBus();
    renderRace();
    renderCard('dispatch-kit','出租车顶灯',state.owned?'装上顶灯后，新接的预约单加收 ¥18。':'永久改装 ¥120，启用后可接预约专车单。',state.owned?(state.equipped?'卸下顶灯':'装上顶灯'):(state.cash<120?'还差 '+money(120-state.cash):'购入并安装'),()=>{if(commit('equip'))audio.playDoorChime();},!state.owned&&state.cash<120);
    el('dispatch-condition').textContent='车况 '+(100-state.wear)+'%'+(state.wear?'　·　检修 '+money(bill(state.wear)):'');
    const current=player(),nearest=facilities.slice(1).sort((a,b)=>dist(a,current)-dist(b,current))[0];
    const workshopDetour=detour&&!detour.place&&detour.id!=='home';
    const timed=race.snapshot().phase==='countdown'||race.snapshot().phase==='running';
    const serviceButton=el('dispatch-service'),homeButton=el('dispatch-home');
    serviceButton.textContent=workshopDetour?'取消养护导航':'导航去养护站';
    serviceButton.onclick=()=>setDetour(workshopDetour?detour:nearest);
    homeButton.textContent=detour?.id==='home'?'取消车位导航':state.parked?'导航回存档车位':'导航去存档车位';
    homeButton.onclick=()=>setDetour(facilities[0]);
    serviceButton.disabled=homeButton.disabled=timed;
    el('dispatch-end-route').hidden=!detour?.place;el('dispatch-map-wrap').hidden=!j&&!detour&&!racing;el('dispatch-btn').setAttribute('aria-expanded',String(phone.open));
  }
  function close(){if(phone.open)phone.close();}
  function open(){if(phone.open){close();return;}previousFocus=document.activeElement;onOpen();phone.showModal();pathFrom=null;renderPhone();updateDue=true;paint(player());
    showTab(el('task-empty').hidden?'task-now':'task-list');el('dispatch-close').focus({preventScroll:true});}
  phone.addEventListener('close',()=>{el('dispatch-btn').setAttribute('aria-expanded','false');if(previousFocus?.offsetParent)previousFocus.focus({preventScroll:true});});
  el('dispatch-end-route').onclick=()=>{if(detour)setDetour(detour);};
  el('dispatch-btn').onclick=open;el('dispatch-close').onclick=close;hud.onclick=open;
  function drawMap(p,w){
    const g=map.getContext('2d'),W=map.width,H=map.height,route=path??[p,w.target];
    const xs=route.map(q=>q.x),zs=route.map(q=>q.z),left=Math.min(...xs),right=Math.max(...xs),top=Math.min(...zs),bottom=Math.max(...zs);
    const scale=Math.min((W-36)/Math.max(90,right-left),(H-30)/Math.max(70,bottom-top));
    const cx=(left+right)/2,cz=(top+bottom)/2,X=x=>(x-cx)*scale+W/2,Y=z=>(z-cz)*scale+H/2;
    g.fillStyle='#203432';g.fillRect(0,0,W,H);g.strokeStyle='#445650';g.lineWidth=1;g.beginPath();
    const network=pathMode==='bike'?bikeNav():pathMode==='foot'?footNav():nav;
    for(const s of network.segments){const a=network.nodes[s.a],b=network.nodes[s.b],ax=X(a.x),ay=Y(a.z),bx=X(b.x),by=Y(b.z);
      if(Math.max(ax,bx)<0||Math.min(ax,bx)>W||Math.max(ay,by)<0||Math.min(ay,by)>H)continue;g.moveTo(ax,ay);g.lineTo(bx,by);}g.stroke();
    g.beginPath();g.strokeStyle=pathMode==='bike'?'#9bddc1':'#edbd6c';g.lineJoin='round';g.lineWidth=3;g.setLineDash(path?[]:[4,4]);
    route.forEach((v,i)=>{if(i)g.lineTo(X(v.x),Y(v.z));else g.moveTo(X(v.x),Y(v.z));});g.stroke();g.setLineDash([]);
    for(const [v,c] of [[w.target,'#eebe69'],[p,'#c8f4dc']]){g.fillStyle=c;g.beginPath();g.arc(X(v.x),Y(v.z),4.2,0,Math.PI*2);g.fill();}
  }
  let course;
  function paint(p){
    course=null;
    const trial=race.snapshot();
    let w=where(p);
    if(detour)w={site:detour,target:detour};
    else if(trial.targetPoint)w={site:trial.targetPoint,target:trial.targetPoint,race:trial};
    const incident=roadside?.(p);
    if(incident&&(!w||!incident.passive&&!w.race))w={target:incident.target,incident};
    hud.hidden=!w||!p.outside||p.overview||p.photo;
    if(phone.open){
      const bus=!!busWork?.()?.active;
      el('task-bus').hidden=!bus;
      el('task-empty').hidden=!!w||!!state.job||race.active||bus;
      el('dispatch-map-wrap').hidden=!w;
      tabs[1].classList.toggle('has-task',el('task-empty').hidden);
    }
    if(!w)return;
    const drive=!w.incident&&p.driving&&(!!detour||!!w.race||state.job?.step!=='load');
    const mode=drive?'car':!w.incident&&(p.cycling||state.job?.mode==='courier')?'bike':'foot';
    const routeChanged=!pathFrom||dist(p,pathFrom)>12||dist(w.target,pathTo)>3||mode!==pathMode;
    if(routeChanged){
      pathFrom={x:p.x,z:p.z};pathTo=w.target;pathMode=mode;
      path=mode==='car'?(w.race?race.route(p,w.target):nav.route(p,w.target)):mode==='bike'?bikeNav().route(p,w.target):phone.open?footNav().route(p,w.target):null;
    }
    const points=path?.length>1?[p,...path.slice(1)]:[p,w.target],guide=directions(points);
    const turn=guide.turn&&guide.until<105?Math.round(guide.until)+' 米后'+guide.turn:'';
    const near=dist(p,w.target)<12;
    let title,text;
    if(w.race){
      title=trial.name+' · '+(trial.phase==='countdown'?'起跑倒数':trial.target);
      if(trial.phase==='countdown')text=trial.countdown+' 秒 · 保持停车';
      else if(trial.phase==='enroute')text=near?(p.driving?'停稳后按互动键':'驾车到起跑线'):(turn||metres(guide.length));
      else text=(trial.index+1)+'/'+trial.total+' · '+raceTime(trial.elapsed)+' · '+(near?'沿车道穿过门架':turn||metres(guide.length));
    }else if(w.incident){
      title=w.incident.title;
      text=(near?'':metres(dist(p,w.target))+' · ')+w.incident.detail;
    }else if(detour){
      title=detour.name;
      if(near)text=detour.place?'目的地就在附近':detour.id==='home'?'停进画线车位后按 F 存档':'停进养护工位后按 F 检修';
    }else{
      const step=state.job.step;
      title=(step==='load'?'自己的座驾':w.site.name)+' · '+labels[step];
      if(near)text=note(step);
      if(state.job.mode==='courier'&&state.job.due){
        const seconds=Math.max(0,Math.ceil((state.job.due-Date.now())/1000));
        const time=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')+' 内准时':'按基础运费结算';
        text=(text??metres(guide.length)+' · '+(turn||'沿骑行路线'))+' · '+time;
      }
    }
    text??=metres(guide.length)+' · '+(path?(turn||points[1].name||'沿路线行驶'):mode==='foot'?'步行':'靠近目的地');
    if(drive&&path?.length>1)course={points:path,at:1,title:turn||title};
    const line=title+'|'+text;
    if(line!==lastHud){el('dispatch-hud-title').textContent=title;el('dispatch-hud-next').textContent=text;lastHud=line;}
    const angle=Math.atan2(guide.look.x-p.x,guide.look.z-p.z);el('dispatch-arrow').style.transform='rotate('+((p.cameraYaw-angle)*180/Math.PI)+'deg)';
    if(phone.open){
      el('dispatch-map-title').textContent=title;
      el('task-hint').textContent=text;
      const go=el('task-auto');
      go.hidden=!p.outside||!!w.incident||!!busWork?.()?.active||['countdown','running'].includes(trial.phase)||dist(p,w.target)<2;
      go.onclick=()=>{close();autoTo({task:true,text:title,coords:[w.target.x,w.target.z]});};
      drawMap(p,w);
    }
  }
  function tick(p){
    if(serviced&&(!p.driving||!insideBay(p,serviced)))serviced=null;
    if(detour?.place&&p.outside&&!p.overview&&dist(p,detour)<(p.driving?9:4)){toast('已到达',detour.name);detour=null;pathFrom=null;updateDue=true;renderPhone();}
    workshop(p,repair);
    if(repair){if(facility(p)?.id!==repair.id){repair=null;toast('检修已中断','车辆驶离工位，未扣费。');}
      else if(p.t-repair.at>=3.2){const price=bill(state.wear),repairId=repair.id;if(commit('repair')){serviced=facilities.find(s=>s.id===repairId);detour=null;toast('修理完工','车况 100%　·　已付 '+money(price));}}}
    if(boarding){
      if(!p.outside||!p.driving||dist(boarding.where,p)>.9||Math.abs(p.speed)>1.0||
        boarding.luggage&&!parkedInBay(p,where(p).site)){
        if(boarding.luggage)toast('行李交接中断','回到车位停稳后可继续。');
        boarding=null;
      }else if(p.t-boarding.time>=boarding.duration){
        const step=boarding.step??'pickup';
        if(step==='dropoff'){
          const site=where(p).site,from=point(site.person),style=state.job.index%4,yaw=site.yaw;
          const to={x:from.x+Math.sin(yaw)*3.55,z:from.z+Math.cos(yaw)*3.55};
          if(advance(step))departure={from,to,style,time:p.t,yaw,luggage:true};
        }else advance(step);
      }
    }
    if(handling){
      if(state.job?.step!==handling.step||!action(p)||dist(handling.where,p)>.77)handling=null;
      else if(p.t-handling.time>=1.05){const transfer=handling;handling=null;finishMeal(transfer,p);}
    }
    if(departure&&p.t-departure.time>3)departure=null;
    race.tick(p);
    const trial=race.snapshot(),raceStep=trial.phase+trial.index;
    if(lastRace!==raceStep){lastRace=raceStep;pathFrom=null;updateDue=true;if(phone.open)renderPhone();}
    const w=where(p);world.update({job:state.job,definition:def(),target:w?.target,site:w?.site,player:p,t:p.t,boarding,handling,departure,equipped:state.equipped});
    if(updateDue||p.t-lastPaint>.22||p.t<lastPaint){paint(p);lastPaint=p.t;updateDue=false;}
    if(boarding)return boarding.luggage?(boarding.step==='pickup'?'乘客正在装行李并上车':'乘客正在下车取行李'):'等待乘客上车';
    if(handling)return '正在核对小票';
    const jobPrompt=action(p),station=facility(p);
    if(jobPrompt&&detour?.id!==station?.id)return jobPrompt;
    return facilityPrompt(p)||race.prompt(p,!state.job)||jobPrompt;
  }
  renderPhone();
  return {tick,use,impact,photographed,open,close,
    openRegional(route){
      regionalPicker.value=route;
      if(!phone.open)open();
      else renderRegional();
      const card=el('dispatch-regional');
      if(!state.job&&!race.active)card.scrollIntoView({block:'nearest'});
    },
    wildlife(action,species){return commit({kind:'zoo-'+action,species});},
    payTaxi(metres,price){return commit({kind:'taxi-ride',metres,price});},
    finishRoadside(site,at){return commit({kind:'roadside-clear',site,at});},
    finishBusRun(shift,smooth){return commit({kind:'bus-run',shift,smooth});},
    mealAt(key){return foodOrder(state,key);},
    meal(kind,detail){
      if(!commit({...detail,kind:'food-'+kind}))return false;
      audio.playDoorChime();return true;
    },
    changeToy(action){return commit(action);},
    building(action){return commit({...action,kind:'building'});},
    buyMarket(product){
      if(!commit({kind:'market-buy',product}))return null;
      audio.playDoorChime();
      return {cash:state.cash,count:shopCount(state.marketStamps)};
    },
    useCourier(){return state.job?.mode==='courier'&&use();},
    clearPlace(){if(detour){detour=null;pathFrom=null;updateDue=true;}},
    navigate(item){const service=facilities.find(s=>'motorPool-'+s.id===item.key);
    setDetour(service??{id:'place-'+item.key,place:true,name:item.text,x:item.coords[0],z:item.coords[1]});},
    cancelRaceForTravel(){race.clearTimedRun('地点传送结束本次计时。');},
    restartDeliveryForTravel(keepMeals=false){
      if(state.job?.mode==='regional'&&state.job.step==='dropoff'&&commit('regional-travel')){
        toast('接送已回到上车点','这单仍在列表中，返回原处重新接上乘客。');
      }
      if(!keepMeals&&state.job?.mode==='courier'&&state.job.step==='meal-dropoff'&&commit('courier-travel')){
        toast('剩余餐袋退回取餐点','已送达的订单照常结算，到原取餐点继续这一班。');
      }
    },
    raceSnapshot:race.snapshot,raceListings:race.listings,
    get course(){return course;},get performance(){return 1-state.wear*.0035;},get active(){return phone.open;},get state(){return state;}};
}
