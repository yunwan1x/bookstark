import {insideRing as insideZhengdaPaving} from '../landmarks/parks/qingyuan-terrain.js';
import {alignFanhua} from '../roads/street-navigation.js';
import {parkNorthWalk} from '../world/regional-park.js';
let __mzDistrict,__mzBus,__mzJourney,__mzSwanStreets,__mzTraffic,__mzShelter,__mzRoofSound='',__mzBusLook=0;
let __mzTaxi,__mzTaxiMap,__mzTaxiLook=0,__mzRoadside;
let __mzBusDriver,__mzBusHull,__mzRadio;
function __mzBusBody(x,z,level,heading){
  const {halfWidth,halfLength}=__mzBus.lines[0].bus;
  return {x,z,y:K(x,z)+level,heading,halfWidth,halfLength};
}
function __mzBusClear(p,level,previous){
  if(!cityBounds(p.x,p.z,p.halfLength)||__mzGardens?.blocks(p,level,previous,true))return false;
  if(__mzTraffic.obstructsVehicle(p,previous)||__mzTaxiBlocksVehicle(p,previous)||
    __mzRoadsideBlocksVehicle(p,previous)||__mzBus.lines.slice(1).some(other=>__mzVehicleHits(other.bus,p,previous))||
    z9.blocksVehicle(p,previous)||__mzNeighborhoods.obstructsVehicle(p,previous)||__mzParkedCarBlocks(p,previous,true))return false;
  const parked={x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,...Cy};
  if(__mzVehicleHits(parked,p,previous))return false;
  __mzBusHull??={halfWidth:p.halfWidth,halfLength:p.halfLength,height:3.12};
  if(__mzBodyHit(p.x,p.z,level,p.heading,__mzBusHull,previous))return false;
  const c=Math.cos(p.heading),s=Math.sin(p.heading);
  // Check the full bus once. Point samples supplement it only for sites
  // with their own entrance logic, without padding the ends a second time.
  for(const distance of [-p.halfLength+.48,0,p.halfLength-.48]){
    const x=p.x+s*distance,z=p.z+c*distance;
    if(cse(x,z)||Math.abs(level)<.66&&ec(x,z)||__mzSiteBlocked(x,z,level,true,distance===0?__mzBusHull:null,p.heading,previous)||
      distance===0&&__mzGateBlocks(x,z,true,p.heading,__mzBusHull)||__mzLandmarks.blocks(x,z,p.heading,true))return false;
  }
  return true;
}
function __mzMoveBus(x,z,heading,previous){
  const level=Il(x,z,a9);
  if(!Number.isFinite(level)||Math.abs(level-a9)>=.56)return null;
  return __mzBusClear(__mzBusBody(x,z,level,heading),level,previous)?level:null;
}
function __mzEnterBusDriver(bus){
  o9=bus.x;s9=bus.z;a9=bus.y-K(bus.x,bus.z);u9=0;d9=true;
  V9=new H9.Ball(1.18);m9.clear();__mzSteer=0;__mzDragTimer=0;
  __mzFirstPerson=true;__mzResetView(bus.heading,-.152);__mzSyncCamBtn();D9(true);
}
function __mzLeaveBusDriver(x,z,yaw){
  d9=false;V9=new H9.Ball(.42);__mzSteer=0;
  __mzFirstPerson=false;__mzBusExit(x,z,yaw);__mzSyncCamBtn();
}
function __mzBusExit(x,z,yaw){
  o9=x;s9=z;a9=0;c9=yaw;u9=0;m9.clear();__mzResetView(yaw,0);D9(false);N9.disabled=false;
}
function __mzBusAutoExit(x,z,yaw){
  __mzBusExit(x,z,yaw);__mzAudio.playDoorChime();
}
function __mzBusUse(){
  if(d9||f9||C9||_9?.active||v9?.active||E9?.active||(!__mzBus.aboard&&Math.abs(a9)>.7))return false;
  const was=__mzBus.aboard,used=__mzBus.use(o9,s9,vxt/1000,__mzGame.showToast,__mzBusExit);
  if(was!==__mzBus.aboard)__mzAudio.playDoorChime();
  if(!was&&__mzBus.aboard){__mzAudio.speak('bus',{priority:3});__mzBusFirst=true;__mzBusLook=__mzWalkYaw;u9=0;m9.clear();D9(true);N9.disabled=true;}
  return used;
}
function __mzTaxiPlayer(){
  const p=__mzDispatchPlayer();
  return {...p,hitchCab:__mzHitch?.model==='taxi',street:!__mzGarageActive&&!C9&&!_9?.active&&!v9?.active&&!E9?.active};
}
function __mzTaxiBlocksVehicle(next,old){
  const taxi=__mzTaxi?.body;
  return Boolean(taxi&&Dy(taxi,next,.06)&&(!old||!Dy(taxi,old,0)||taxiDistance(taxi,next)<taxiDistance(taxi,old)));
}
function __mzBusBlocksPlayer(x,z,y,h,prev){
  if(!__mzBus||__mzBus.aboard)return false;
  if(!d9&&!__mzBike?.riding)return __mzBus.blocks(x,z,walkingBody.walkRadius,y);
  const next={x,z,y,heading:h,...__mzPlayerBody()};
  return __mzBus.lines.some(line=>__mzVehicleHits(line.bus,next,prev));
}
function __mzTaxiBlocksPlayer(x,z,y,heading,driving){
  if(__mzTaxi?.aboard)return false;
  const p={x,z,y,heading,radius:V9.radius,...Cy};
  return driving?__mzTaxiBlocksVehicle(p,{...p,x:o9,z:s9}):Boolean(__mzTaxi?.body&&Oy(__mzTaxi.body,p,.04));
}
function __mzVehicleHits(other,next,old){
  if(other.trailer&&__mzVehicleHits(other.trailer,next,old))return true;
  return __mzBodyHits(other,next,.08)&&(!old||!__mzBodyHits(other,old,0)||taxiDistance(other,next)<taxiDistance(other,old));
}
function __mzRoadsideBlocksVehicle(next,old){
  return __mzRoadside?.bodies.some(body=>__mzVehicleHits(body,next,old));
}
function __mzRoadsideBlocksPlayer(x,z,y,heading,driving){
  const p={x,z,y,heading,radius:V9.radius,...Cy};
  if(driving)return __mzRoadsideBlocksVehicle(p,{...p,x:o9,z:s9});
  const current={...p,x:o9,z:s9};
  return __mzRoadside?.bodies.some(body=>Oy(body,p,.04)&&(!Oy(body,current,0)||taxiDistance(body,p)<taxiDistance(body,current)));
}
function __mzIncomingCarBlocked(next,old,p){
  if(__mzTraffic.obstructsVehicle(next,old)||__mzParkedCarBlocks(next,old,true)||
    __mzBus.lines.some(line=>__mzVehicleHits(line.bus,next,old)))return true;
  const car={x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,...Cy};
  if(__mzVehicleHits(car,next,old)||z9.wasNear.some(actor=>actor.position&&__mzVehicleHits(actor.position,next,old)))return true;
  const walker={...p,y:K(p.x,p.z)+p.level,radius:.41};
  return p.outside&&!p.driving&&Oy(next,walker,.065)&&(!old||!Oy(old,walker,0)||taxiDistance(next,walker)<taxiDistance(old,walker));
}
function __mzPrepareTaxi(){
  const {roadDetails,bridges,height,signal}=__mzTaxiMap;
  const clear=(x,z)=>cityBounds(x,z,.55)&&__mzDoorClear(x,z,0)&&!__mzAtlas.waterAt(x,z);
  const curb=(x,z)=>clear(x,z)&&!__mzGardenHit(x,z,0,0,null)&&!__mzGardens?.plan.reserved(x,z);
  const network=taxiNetwork(__mzNavigation,roadDetails,bridges,Sl,cityBounds,clear,curb);
  const world=taxiWorld({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},U,K,
    network.sites,__mzGlow,__mzLoadAsset,makePlateTexture);
  for(const site of network.sites)e9[site.key]=[site.walk.x,site.walk.z,site.yaw+Math.PI*.5];
  __mzTaxi=cityTaxi({network,world,roaming:__mzRoaming,player:__mzTaxiPlayer,height,signal,clear,
    onPavement:q=>!__mzGardens.blocks(q,0,null)&&!__mzDetails.blocks(q,0,null)&&clear(q.x,q.z),
    walkTo:item=>__mzStartAuto(item),account:()=>__mzDispatch.state,charge:__mzDispatch.payTaxi,toast:__mzGame.showToast,audio:__mzAudio,
    canStop:p=>Math.abs(p.y-K(p.x,p.z))<.55&&cityBounds(p.x,p.z,6)&&
      !__mzRoadSigns.junctions.sites.some(s=>s.arms.some(a=>taxiDistance(a,p)<15)),
    blocked:(next,old,p)=>__mzRoadsideBlocksVehicle(next,old)||__mzIncomingCarBlocked(next,old,p),
    navigate(site){__mzDispatch.navigate({key:site.key,text:site.name+' · 候车点',coords:[site.walk.x,site.walk.z]});},
    onOpen(){__mzDispatch.close();__mzCloseDock('menu');__mzCloseDock('map');m9.clear();},
    onBoard(){
      o9=__mzTaxi.body.x;s9=__mzTaxi.body.z;u9=0;m9.clear();
      __mzResetView(__mzTaxi.body.heading,.01);__mzTaxiLook=__mzWalkYaw;
      D9(true);N9.disabled=true;H('arrival-hint').hidden=true;__mzSyncCamBtn();
    },
    onDrop(x,z,yaw,site){
      __mzBusExit(x,z,yaw);__mzSyncCamBtn();
      if(site){w9=site;H('place').value=site;}
    },
  });
  return network.sites;
}
function __mzPrepareRoadside(){
  const {roadDetails,signal}=__mzTaxiMap;
  const walkable=(x,z)=>cityBounds(x,z,.55)&&!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0)&&
    !__mzGateBlocks(x,z,false)&&!__mzLandmarks.blocks(x,z,0,false);
  const sites=fitRoadside(__mzNavigation,roadDetails,Sl,walkable,K);
  __mzRoadside=cityRoadside({ctx:{T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},
    scene:U,ground:K,sites,load:__mzLoadAsset,glow:__mzGlow,makePlate:makePlateTexture,rig:()=>P9.userData.mzRig,
    account:()=>__mzDispatch.state,award:__mzDispatch.finishRoadside,collides:__mzVehicleHits,signal,
    blocked:(next,old,p)=>__mzTaxiBlocksVehicle(next,old)||__mzIncomingCarBlocked(next,old,p),toast:__mzGame.showToast,audio:__mzAudio});
  return sites;
}
function __mzArriveRoadside(key){
  const site=__mzRoadside.sites.find(s=>'roadside-'+s.id===key);
  if(!site)return;
  const p=site.playerBay;F9.position.set(p.x,p.y+.10,p.z);F9.rotation.y=site.heading;
}
let __mzMinuteLabel=-1;
function __mzClockTick(t){
  waterState.update(t,__mzGame.weather==='rain');
  const old=day.stage;day.tick(t);
  __mzCity?.advance(day,__mzGame.weather==='rain',railShift(t+10).door>.1,t);
  if(old!==day.stage&&__mzGame.weather!=='rain')__mzGame.setDaySky(day.sky);
  if(Math.floor(day.minute)!==__mzMinuteLabel)__mzClockLabels();
}
function __mzClockLabels(){
  __mzMinuteLabel=Math.floor(day.minute);
  const clock=clockText(day.minute)+' · '+stages[day.stage];
  H('districtTime').textContent=clock;
  H('districtTime').setAttribute('aria-label','游戏时间 '+clock+'，切换时段');
  H('districtSeason').textContent=__mzClimate.look.name+'季 · '+(__mzClimate.override<0?'自动':'固定');
  H('districtSeason').setAttribute('aria-label',H('districtSeason').textContent+'，切换季节');
  H('arenaDay').textContent='奥体 · '+(day.match?'比赛日':'平日');
}
let __mzRetail, __mzMedia;
const __mzMediaViews={};
let __mzCampusRoads,__mzBuildings,__mzStreetLife, __mzTown, __mzCivic, __mzLandmarks, __mzRoadSigns, __mzMarkets, __mzDoors, __mzGuests, __mzStreetLighting, __mzLakeReflections;
let __mzRunyuanCourt,__mzRunyuanEntries,__mzSwan,__mzCulture,__mzFeicui,__mzBike,__mzQingyuan,__mzNanyan,__mzLuogang,__mzSouth,__mzLeijie,__mzDashu,__mzBotanic,__mzBotanicSurvey,__mzBotanicTransit;
let __mzRegionalWaiting,__mzPool,__mzZoo,__mzOldTown,__mzOldMetro,__mzSamsNorth;
let __mzLotusLanding,__mzElevated,__mzExistingToll,__mzSections,__mzGardens,__mzStreetGrid,__mzWalkLayout,__mzWalkLinks,__mzAquatics;
let __mzStadium,__mzStadiumApproach;
let __mzHechai;
let __mzFill,__mzRegional;
function __mzSiteBlocked(x,z,level,driving=false,body,heading,prev){
  if(level<-.65&&__mzFill?.transit?.deckLevel(x,z,level,.65)<0)return false;
  const vehicle=driving||(!body?.walkRadius&&__mzBike?.riding);
  if(__mzElevated?.blocked(x,z,level,vehicle))return true;
  if(body!==null&&__mzFill?.blocked(x,z,level,vehicle,body,heading,prev))return true;
  return Math.abs(level)<.63&&__mzRegional?.blocked(x,z,vehicle)||__mzSwan?.blocked(x,z,level,vehicle)||__mzCulture?.blocked(x,z,level,driving)||
    __mzFeicui?.blocked(x,z,level,vehicle)||__mzQingyuan?.blocked(x,z,vehicle)||__mzNanyan?.blocked(x,z,level,driving)||__mzLuogang?.blocked(x,z,vehicle)||__mzSouth?.blocked(x,z,level)||__mzDashu?.blocked(x,z,level,vehicle)||__mzBotanic?.blocked(x,z,level,vehicle)||__mzZoo?.blocked(x,z,level,vehicle)||__mzOldTown?.blocked(x,z,level,vehicle)||__mzAquatics?.blocked(x,z,level)||__mzHechai?.blocked(x,z,level);
}
function __mzCampusPlayer(){
  return {x:o9,z:s9,driving:d9,cycling:__mzBike?.riding,overview:f9,
    outside:!(C9||E9?.active||v9?.active||_9?.active||__mzBus?.aboard||__mzTaxi?.aboard||__mzHitch||__mzGarageActive||__mzBench)};
}
function __mzBotanicPlayer(){
  const front=_7.getWorldDirection(__mzLookDir);
  return {...__mzCampusPlayer(),cameraYaw:Math.atan2(front.x,front.z)};
}
function __mzPenaltyPlayer(){
  const player=__mzCampusPlayer();
  return {...player,outside:player.outside&&!__mzGame?.photoMode,t:vxt/1000,cameraYaw:__mzCamYaw,pitch:__mzCamPitch};
}
function __mzDoorClear(x,z,level){
  return !__mzSiteBlocked(x,z,level,false,walkingBody,0)&&Math.abs(Il(x,z,level)-level)<.58&&
    !__mzBodyHit(x,z,level,0,walkingBody);
}
// A virtual threshold on existing paving, not an opening in the real-site
// shell or a place-finder destination. Keep it out of all street/road indexes.
const __mzTimesSample=Object.freeze({
  x:477.18,z:211.2,level:0,angle:Math.atan2(20.68,-9.8),key:'visit-timesStreetSample',
  kind:'timesStreetSample',name:'时代天街·模拟入口',simulated:true
});
let __mzTimesSampleMark, __mzTimesSampleSiteClear;
function __mzTimesSampleClear(){
  if(__mzTimesSampleSiteClear!==undefined)return __mzTimesSampleSiteClear;
  const {x,z}=__mzTimesSample;
  return __mzTimesSampleSiteClear=[[0,0],[1.5,0],[-1.5,0],[0,1.5],[0,-1.5]].every(([dx,dz])=>
    __mzDoorClear(x+dx,z+dz,0));
}
// The authored apron is open from this threshold to the perimeter for at
// least 4.30 m. Keep a second virtual egress inside that same apron; never
// relocate traffic or look into the lane to make an exit work.
function __mzTimesSampleLeave(entry,x,z,level,nearby){
  if(o9!==x||s9!==z||a9!==level)return 'blocked';
  // update(hidden) empties visible even though active poses have not moved.
  // Check actual collision shapes, including orientation/height and trailers.
  const traffic=(__mzTraffic?.cars??[]).filter(car=>car.active&&!car.taken&&car.pose);
  const clear=(X,Z)=>__mzLandingClear(X,Z)&&!traffic.some(({pose})=>
    Oy(pose,{x:X,z:Z,y:K(X,Z)+level,radius:walkingBody.walkRadius},.10));
  if(clear(x,z))return 'exact';
  const gate=__mzTimesSample;
  for(const r of [.72,1.08,1.48,1.86,2.28])for(const side of [-1,1])for(const fan of [.74,1.24,1.64,2.10]){
    const a=entry.exitYaw+side*fan, X=x+r*Math.sin(a),Z=z+r*Math.cos(a);
    // Egress to the same approach side. The full walk-away foot channel,
    // not a ray from inside the blocking bumper, must also be safe.
    if((gate.x-X)*Math.sin(gate.angle)+(gate.z-Z)*Math.cos(gate.angle)<.22)continue;
    const yaw=Math.atan2(X-gate.x,Z-gate.z),dx=Math.sin(yaw),dz=Math.cos(yaw);
    if(![-.18,0,.12,.24,.36,.48].every(d=>{
      const u=X+d*dx,v=Z+d*dz;
      return (u-gate.x)**2+(v-gate.z)**2<=3.35**2&&
        Math.abs(Il(u,v,level)-level)<.18&&clear(u,v);
    }))continue;
    if(!nearby)return 'offer';
    o9=X;s9=Z;entry.exitYaw=yaw;
    qbt(true);H('status').textContent='已从入口旁返回';
    return 'nearby';
  }
  return 'blocked';
}
function __mzTimesSampleTarget(){
  const door=__mzTimesSample,dx=door.x-o9,dz=door.z-s9,range2=dx*dx+dz*dz;
  if(range2<.24*.24||range2>1.42*1.42||
    dx*Math.sin(door.angle)+dz*Math.cos(door.angle)<Math.sqrt(range2)*.45||
    dx*Math.sin(__mzCamYaw)+dz*Math.cos(__mzCamYaw)<Math.sqrt(range2)*.57||
    !__mzAccessOnFoot()||Math.abs(a9)>.21||__mzGame.photoMode||!__mzTimesSampleClear()||
    !__mzLandingClear(o9,s9))return null;
  const returnX=o9,returnZ=s9,returnLevel=a9;
  const entry={...door,exitYaw:Math.atan2(-dx,-dz)};
  entry.tryExit=nearby=>__mzTimesSampleLeave(entry,returnX,returnZ,returnLevel,nearby);
  return {ready:true,prompt:'进入'+door.name,door:entry};
}
function __mzTimesSampleUpdate(){
  const {x,z,angle}=__mzTimesSample;
  const shown=!f9&&Math.abs(a9)<.70&&(x-o9)**2+(z-s9)**2<19**2;
  if(!__mzTimesSampleMark&&shown&&__mzTimesSampleClear()){
    const T=__mzTHREE,canvas=document.createElement('canvas');canvas.width=512;canvas.height=256;
    const g=canvas.getContext('2d');
    g.fillStyle='#324943';g.fillRect(0,0,512,256);
    g.strokeStyle='#c7ad77';g.lineWidth=4;g.strokeRect(10,10,492,236);
    g.textAlign='center';g.fillStyle='#fff5de';g.font='700 49px sans-serif';
    g.fillText('时代天街·模拟入口',256,113,465);
    g.font='600 27px sans-serif';g.fillText('游戏模拟 · 不对应现实门位',256,178,451);
    const tex=new T.CanvasTexture(canvas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
    const m=new T.MeshBasicMaterial({map:tex,toneMapped:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    const mesh=new T.Mesh(__mzNeighborhoods.materials.panel,m);
    mesh.name='时代天街 · 游戏模拟地贴';
    // The authored paving top is absolute .174 here, not the walk level.
    mesh.position.set(x,.179,z);mesh.rotation.set(-Math.PI/2,0,Math.PI+angle,'XYZ');mesh.scale.set(1.94,.97,1);
    U.add(mesh);__mzTimesSampleMark=mesh;
  }
  if(__mzTimesSampleMark)__mzTimesSampleMark.visible=shown;
}
function __mzDoorAction(door){
    const phase=door.shop?servicePhase(door.shop.hours,day.minute):shift.always;
    const open=trading(phase);
    const lifting=open&&door.shop&&door.shop.service===phase&&vxt/1000-door.shop.lastSample<.3&&door.shop.shutter>.16;
    const ready=open&&!lifting;
    const label=door.name+(door.kind==='okk'?' · 改造方案':door.simulated?' · 模拟展厅':'');
    return {door,ready,phase,prompt:ready?'进入'+label:label+' · '+(lifting?'开门中':signage[phase])};
  }
function __mzStreetTarget(collect){
  const site=Math.abs(a9)<.65&&__mzRegional?.door(o9,s9);
  if(site)return __mzDoorAction(site);
  const t2=__mzLuogang?.airfield.door(o9,s9,a9);
  if(t2)return __mzDoorAction(t2);
  const kiosk=__mzLuogang?.stationLift;
  if(kiosk?.near(o9,s9,a9)&&__mzAccessOnFoot())return __mzDoorAction(kiosk.door);
  if(__mzAtTerminal())return __mzDoorAction(__mzTerminalDoor);
  const residence=Math.abs(a9)<.70&&__mzRunyuanEntries?.find(entry=>entry.near(o9,s9));
  if(residence)return {residence,prompt:'进入华地润园 '+residence.number+' 栋'};
  const roadside=__mzRoadside?.prompt(__mzDispatchPlayer());
  if(roadside)return {roadside:true,prompt:roadside};
  const transfer=Math.abs(a9)<.60&&!__mzBike.riding&&transferAt(o9,s9);
  if(transfer)return {transfer,prompt:'查看旅客接驳单'};
  const door=__mzDoors?.local(o9,s9,a9,collect);
  if(door)return __mzDoorAction(door);
  const stall=Math.abs(a9)<.60&&__mzMarkets.closest(o9,s9);
  if(stall)return {stall,prompt:__mzMarkets.prompt(stall,vxt/1000)};
  const civic=Math.abs(a9)<.60&&__mzCivic.closest(o9,s9);
  if(civic)return {civic,prompt:__mzCivic.actions[civic.key]};
  const zoo=Math.abs(a9)<.60&&__mzZoo.prompt(__mzPenaltyPlayer());
  if(zoo)return {zoo,prompt:zoo.text};
  const plant=__mzBotanic?.prompt(__mzBotanicPlayer());
  if(plant)return {plant,prompt:plant.text};
  const reading=Math.abs(a9)<.60&&(__mzDashu.read(o9,s9)??__mzLeijie.read(o9,s9)??__mzNanyan.read(o9,s9));
  if(reading)return {reading,prompt:reading.hike?__mzDashu.hikePrompt:'查看'+reading.title+'铭牌'};
  const bench=Math.abs(a9)<.60&&(__mzSamsNorth.rest(o9,s9)??__mzFeicui.rest(o9,s9)??__mzCulture.rest(o9,s9)??__mzSwan.rest(o9,s9)??__mzSwanStreets.rest(o9,s9)??__mzNanyan.rest(o9,s9)??__mzLuogang.rest(o9,s9)??__mzSouth.rest(o9,s9)??__mzLeijie.rest(o9,s9)??__mzDashu.rest(o9,s9)??__mzBotanic.rest(o9,s9)??__mzPool.rest(o9,s9)??__mzZoo.rest(o9,s9)??__mzOldTown.rest(o9,s9)??__mzWalkLinks?.rest(o9,s9));
  if(bench)return {bench,prompt:'坐在街边长椅上'};
  const detail=Math.abs(a9)<.6&&__mzDetails?.closest(o9,s9);
  if(detail?.amenity){
   const p=detail.amenity;
   return {...detail,prompt:p.program?.title?'参加 · '+p.program.title:({board:'查看社区公告',charge:'查看充电信息',water:'喝水休息'})[p.kind]};
  }
  if(detail)return {...detail,prompt:detail.stall?__mzMarkets.prompt(detail.stall,vxt/1000):'坐在街边长椅上'};
  const marker=Math.abs(a9)<.6&&__mzTown.nearest(o9,s9);
  if(marker)return {marker,prompt:marker.kind==='order'?'查看餐架':'阅读地标铭牌'};
  const campusBench=Math.abs(a9)<.60&&__mzQingyuan?.rest?.(o9,s9);
  return campusBench&&__mzAccessOnFoot()?{bench:campusBench,prompt:'坐在鹅池边长椅上'}:null;
}
const __mzMealWallet={
  get cash(){return __mzDispatch.state.cash;},
  order:key=>__mzDispatch.mealAt(key),
  chime:()=>__mzAudio.playGateScan(),
  change:(kind,input)=>__mzDispatch.meal(kind,input),
  pack:kind=>__mzMarkets.pack(kind==='drink'||kind==='coffee'?'#557569':'#ab6849',P9.userData.mzRig,vxt/1000),
};
function __mzShopWindow(shop){
  const picture=new __mzTHREE.RenderTarget(576,360);
  const camera=new Za(74,picture.width/picture.height,.10,_7.far);
  const x=shop.x+shop.sin*.26,y=shop.floor+1.60,z=shop.z+shop.cos*.26;
  camera.position.set(x,y,z);camera.lookAt(x+shop.sin,y,z+shop.cos);
  const previous=v7.getRenderTarget(),shadows=v7.shadowMap.autoUpdate;
  const player=P9.visible,contact=__mzShadow.visible;
  v7.shadowMap.autoUpdate=false;P9.visible=__mzShadow.visible=false;
  try{v7.setRenderTarget(picture);v7.render(U,camera);}
  finally{
    v7.setRenderTarget(previous);v7.shadowMap.autoUpdate=shadows;
    P9.visible=player;__mzShadow.visible=contact;
  }
  return {picture,fov:camera.fov};
}
function __mzDrawStadium(renderer,camera){
  const pedestrian=P9.visible,contact=__mzShadow.visible,sky=w7.position.clone(),shadows=renderer.shadowMap.autoUpdate;
  if(camera.far!==_7.far){camera.far=_7.far;camera.updateProjectionMatrix();}
  P9.visible=__mzShadow.visible=false;w7.position.copy(camera.position);renderer.shadowMap.autoUpdate=false;
  try{renderer.render(U,camera);}
  finally{renderer.shadowMap.autoUpdate=shadows;w7.position.copy(sky);P9.visible=pedestrian;__mzShadow.visible=contact;}
}
function __mzUseStreet(target=__mzStreetTarget()){
  if(!target)return false;
  if(target.roadside)return __mzRoadside.use(__mzDispatchPlayer());
  if(target.transfer){__mzDispatch.openRegional(target.transfer.route);return true;}
  if(target.zoo)return __mzZoo.use(target.zoo);
  if(target.plant)return __mzBotanic.use(__mzBotanicPlayer(),()=>__mzJournal.requestPhoto());
  if(target.marker){__mzTown.use(target.marker,(a,b)=>__mzGame.showToast(a,b));return true;}
  if(target.reading){
    if(target.reading.hike){
      const shown=H('indoor-prompt');
      // A second input before the HUD redraw still belongs to the old label.
      if(!shown.hidden&&shown.textContent===target.prompt+' F')__mzDashu.useHike(vxt/1000);
    }else __mzGame.showToast(target.reading.title,target.reading.sub);
    return true;
  }
  if(target.civic)return __mzCivic.interact(target.civic,vxt/1000,(title,line)=>__mzGame.showToast(title,line));
  if(target.amenity){
    const p=target.amenity,zone=__mzQuarter(p.x,p.z,p.zone);
    if(p.kind==='board'){
     const event=__mzDetails.nearby(p.x,p.z);
     __mzGame.showToast(__mzPrecinct(p.x,p.z).name+' · '+zone.label,event?event.title+' · '+event.direction+' '+event.distance+' 米':zone.early+' / '+zone.late+' · 按日轮换');
    }else if(p.kind==='charge')__mzGame.showToast('便民充电点','模拟展示 · '+(p.seed%2?'快充':'慢充')+' · 全天开放');
    else if(p.kind==='water')__mzGame.showToast('补充水分','在饮水点休息了一会儿');
    else{
     const e=p.program;
     const {repeat,count}=__mzDetails.badges(p);
     if(!repeat)__mzAudio.streetEvent('shop',.62,0);
     __mzGame.showToast(e.title+' · 今日 '+count+' 枚街区印章',repeat?'今天已打卡这项活动':'已收集活动印章 · 换个街区或时段再逛逛');
    }
    return true;
  }
  if(target.stall){
    __mzMarkets.use(target.stall,vxt/1000,__mzDispatch.state.cash,__mzDispatch.buyMarket,__mzGame.showToast,P9.userData.mzRig);
    return true;
  }
  if(target.bench){const {x,z,yaw,stand}=target.bench;__mzSit(x,z,yaw,stand);return true;}
  if(target.door&&!target.ready){
    __mzGame.showToast(target.prompt,'游戏营业时间 '+hoursText((target.door.tenant??target.door.shop).hours));
    return true;
  }
  if(target.door&&!H('arrival-hint').hidden)__mzHideArrivalHint();
  const materials=__mzNeighborhoods.materials;
  if(target.door?.facility?.bridge){
    const link=target.door.facility.bridge;
    target.door.crossBridge=()=>{
      const door=__mzBuildings.wing(link.seed);
      if(!door||door.facility.bridge.seed!==target.door.seed)return;
      qbt();__mzBusExit(...door.coords);
      __mzUseStreet({door,ready:true,fromBridge:true});
      __mzGame.showToast('到达 '+link.label,'2F · 乘电梯到一楼可离开');
    };
  }
  if(target.fromBridge)S9=buildingRoom(__mzTHREE,materials,target.door,__mzPerson,__mzDispatch,null,'返回街道',2);
  else if(target.door?.spec)S9=specialVenue(__mzTHREE,materials,target.door,__mzPerson,__mzDispatch,__mzAudio,key=>{
    const coords=e9[key];
    if(!coords)return false;
    qbt();__mzBusExit(...coords);a9=coords[3]??0;
    w9=key;H('place').value=key;__mzPlaces.visited(key);
    return true;
  });
  else if(target.door?.building)S9=buildingRoom(__mzTHREE,materials,target.door,__mzPerson,__mzDispatch);
  else if(target.residence)S9=runyuanTower(__mzTHREE,materials,()=>__mzAudio.playDoorChime(),__mzPerson,target.residence,__mzParty,__mzDispatch);
  else if(target.door.kind==='timesStreetSample')S9=visitRoom(__mzTHREE,materials,target.door);
  else if(target.door.kind==='hechai')S9=hechaiExhibition(__mzTHREE,materials,target.door,__mzPerson,__mzAudio);
  else if(target.door.kind==='reading')S9=readingRoom(__mzTHREE,materials,target.door,__mzPerson,__mzAudio);
  else if(target.door.kind==='oldTownVisit')S9=oldTownVenue(__mzTHREE,materials,target.door,__mzPerson,__mzAudio);
  else if(target.door.kind==='stadium')S9=stadiumRoom({T:__mzTHREE,materials,seated:__mzPerson},U,K,target.door,__mzDrawStadium,__mzStadium);
  else if(target.door.kind==='study')S9=runyuanStudy(__mzTHREE,materials,target.door,__mzPerson,()=>__mzAudio.playGateScan());
  else if(target.door.kind==='aquarium')S9=aquariumRoom(__mzTHREE,materials,target.door,__mzPerson);
  else if(target.door.kind==='pool')S9=aquaticsRoom(__mzTHREE,materials,target.door,__mzPerson);
  else if(target.door.key==='visit-swanTheatre')S9=hefeiTheatre(__mzTHREE,materials,target.door,__mzPerson,__mzAudio);
  else if(target.door.key==='visit-swanTV')S9=broadcastCentre(__mzTHREE,materials,target.door,__mzPerson,__mzAudio);
  else if(target.door.kind==='regional')S9=__mzRegional.enter(target.door,__mzAudio,__mzRailWindow);
  else if(target.door.kind==='hubAir')S9=terminalTwo(__mzTHREE,materials,target.door,__mzPerson,__mzAudio,{...__mzLuogang.map,city:__mzFlyover,stationLift:__mzLuogang.stationLift.door},door=>{
    if(door.shuttle&&(!__mzDoorClear(door.x,door.z,0)||!e9[door.key]))return false;
    // Return to the curb the passenger actually selected, not their original entrance.
    qbt();__mzBusExit(door.x,door.z,door.exitYaw);a9=door.curb;
    w9=door.key;H('place').value=w9;H('status').textContent='已到达 '+door.name;
    if(door.shuttle)__mzGame.showToast('青海路 · 游戏短驳站外','前方人行道左转，往北约 22 米，左侧为骆岗站示意入口。');
    return true;
  });
  else if(target.door.key==='visit-luogangTerminalDoor')S9=luogangTerminal(__mzTHREE,materials,target.door,__mzPerson,__mzAudio,{...__mzLuogang.map,city:__mzFlyover},__mzMealWallet);
  else if(target.door.kind==='rail')S9=southConcourse(__mzTHREE,materials,target.door,__mzPerson,__mzAudio,
    ()=>clockText(day.minute),__mzEnterSouthMetro,__mzLeaveSouthTransfer,__mzRailWindow());
  else if(target.door.key==='visit-cultureHistory'||target.door.key==='visit-cultureGeology')
    S9=museumRoom(__mzTHREE,materials,target.door,__mzPerson,__mzAudio,__mzJournal);
  else{
    __mzGuests??=[0,2,3].map(i=>__mzPerson(i));
    const shop=target.door.shop;
    S9=visitRoom(__mzTHREE,materials,target.door,__mzGuests,__mzMedia,{
      dispatch:__mzDispatch,wallet:__mzMealWallet,serving:()=>!shop||trading(servicePhase(shop.hours,day.minute)),
    },shop&&!shop.legacy?__mzShopWindow(shop):null);
  }
  if(target.door?.shop||target.door?.tenant)__mzAudio.speak('shop',{priority:3});
  C9=true;u9=0;m9.clear();D9(true);N9.disabled=true;k9.canvas.classList.remove('estate-map');
  H('tourStatus').textContent='';H('status').textContent='沿通道自由参观，回到出口按 F 返回街道。';return true;
}
function __mzEnterSouthMetro(line,fromRail){
  // E9.enter expects the index in the active route, including added stops.
  if(line==='1'||line==='4')line=Number(line);
  const key='southRailMetro',stops=[1,4].includes(line)?Pge[line]?.stops:null;
  const index=Array.isArray(stops)?stops.findIndex(stop=>stop?.surface===key&&stop.name==='合肥南站'):-1;
  if(index<0||!Array.isArray(e9[key])||![0,1,2].every(i=>Number.isFinite(e9[key][i]))){
    __mzGame.showToast('合肥南站 · 暂无法换乘','请留在到达厅，选择其他出口。');return;
  }
  qbt();__mzBusExit(...e9[key]);w9=key;H('place').value=key;
  E9??=Uge();E9.enter(index,key,line);D9(true);N9.disabled=true;m9.clear();
  __mzGame.showToast('合肥南站 · 地铁 '+line+' 号线',fromRail?'国铁到达 · 走安检互信通道换乘。沿站厅导向下楼候车。':'向站厅中部下楼，到站台候车。');
}
function __mzLeaveSouthTransfer(key,title){
  qbt();__mzBusExit(...e9[key]);w9=key;H('place').value=key;
  __mzAudio.playDoorChime();__mzGame.showToast('合肥南站 · '+title);
}
function __mzRailWindow(track=__mzSouth.track){
  const outside=new Za(62,1,_7.near,_7.far),frame=new yn();
  let lastX=Infinity,lastZ=Infinity,lastUpdate=-10;
  return {label:track.label,origin:track.origin,platform:track.platform,phase:track.phase,limit:track.limit,pose:track.at,
    controlsAllowed:__mzSouthCabInputAllowed,
    render(renderer,local,run,t,outerDoor,alignedRoomPose,trimOutside){
      const pose=alignedRoomPose??track.at(run);
      frame.position.set(pose.x,pose.y+(track.eyeFloor??coachFloor),pose.z);frame.rotation.y=pose.yaw;
      outside.position.copy(local.position).applyQuaternion(frame.quaternion).add(frame.position);
      outside.quaternion.copy(frame.quaternion).multiply(local.quaternion);
      if(outside.aspect!==local.aspect||outside.fov!==local.fov){
        outside.aspect=local.aspect;outside.fov=local.fov;outside.updateProjectionMatrix();
      }
      const {x,y,z}=outside.position;
      if((x-lastX)**2+(z-lastZ)**2>34**2){
        __mzCullWorld(x,z,false);lastX=x;lastZ=z;
      }
      if(t-lastUpdate>.18){
        const observer={x,y,z,overview:false};
        __mzCover.update(x,z,0,x7);
        __mzTrees().update(x,z,false,x7,false);
        __mzSouth.update(observer,t,false);
        __mzFill.transit.update(x,z,0,t,false);
        __mzFill.stream?.update(x,z);
        __mzRegional.update(x,z,t);
        __mzTrackSun(t*1000,2,x,z,y-K(x,z),false);
        lastUpdate=t;
      }
      w7.position.copy(outside.position);
      if(outerDoor==null||!track.showRide){
        if(trimOutside&&track===__mzSouth.track&&alignedRoomPose&&run===0)
          return trimOutside(renderer,local,U,outside,()=>renderer.render(U,outside),gbt.preparedTexture(renderer,U));
        return renderer.render(U,outside);
      }
      const model=track.showRide(run,outerDoor);
      try{renderer.render(U,outside);}finally{model.visible=false;}
    },
    reset(){K9=Infinity;lastX=lastZ=Infinity;},
  };
}
let __mzPlayerFan;
let __mzCycles;
let __mzCyclists;
let __mzNeighborhoods, __mzTreeCover;
function __mzTrees(){
  return __mzTreeCover??=createTreeCover(__mzTHREE,U,K,__mzU,(__mzGlow??=contactTexture(__mzTHREE)),{reuseImmutableLodBacking:true});
}

const __mzSunOffset=new N(-62,122,84);
const __mzSunStyles={sunny:[-62,84,.86],dawn:[123,53,.81],dusk:[-123,38,.87],
  rain:[-46,83,.29],night:[-35,-92,.17]};
let __mzSunShade=.86;
const __mzSunAxis=new N(),__mzSunAcross=new N(),__mzSunUp=new N(),__mzSunCenter=new N();
function __mzTrackSun(time,moving,viewX=o9,viewZ=s9,viewLevel=a9,overview=f9){
  y7.shadow.intensity=overview?0:__mzSunShade;
  if(overview)return;
  // The shadow camera follows the local street or bridge deck in stable steps.
  const x=Math.round(viewX/44)*44,z=Math.round(viewZ/44)*44;
  const y=Math.round((K(x,z)+Math.max(0,viewLevel))/6)*6;
  const target=y7.target.position;
  const camera=y7.shadow.camera,extent=__mzLowDetail()?57:78;
  const resized=camera.right!==extent;
  if(resized){
    camera.left=camera.bottom=-extent;camera.right=camera.top=extent;camera.updateProjectionMatrix();
  }
  // Keep static edges on the same shadow texels when the camera recenters.
  __mzSunAxis.copy(__mzSunOffset).normalize();
  __mzSunAcross.set(__mzSunAxis.z,0,-__mzSunAxis.x).normalize();
  __mzSunUp.crossVectors(__mzSunAxis,__mzSunAcross);
  __mzSunCenter.set(x,y,z);
  const pitch=extent*2/y7.shadow.mapSize.x;
  const u=__mzSunCenter.dot(__mzSunAcross),v=__mzSunCenter.dot(__mzSunUp);
  __mzSunCenter.addScaledVector(__mzSunAcross,Math.round(u/pitch)*pitch-u)
    .addScaledVector(__mzSunUp,Math.round(v/pitch)*pitch-v);
  const moved=!target.equals(__mzSunCenter);
  const walked=(viewX-__mzLastShadowX)**2+(viewZ-__mzLastShadowZ)**2>9;
  if(!resized&&!moved&&!(time-yxt>(extent<78?2500:x7?1650:760)&&(walked||moving>.2)))return;
  if(moved){target.copy(__mzSunCenter);y7.position.copy(target).add(__mzSunOffset);}
  v7.shadowMap.needsUpdate=true;
  yxt=time;__mzLastShadowX=viewX;__mzLastShadowZ=viewZ;
}
let __mzJournal;
let __mzTouch;
let __mzWetTarget = 0;
let __mzModelLoader;
let __mzGlow;
let __mzShadow;
let __mzCarShadow;
let __mzAmbientSite;
let __mzAtlas, __mzShore, __mzFurniture, __mzSchoolRoom, __mzOlympicRoom;
function __mzOpenArena(){
  S9=__mzOlympicRoom??=olympicHall(__mzTHREE,__mzNeighborhoods.materials,__mzPerson,__mzAudio,__mzMedia);
  S9.reset();C9=true;u9=0;m9.clear();D9(true);N9.disabled=true;
  k9.canvas.classList.remove('estate-map');H('tourStatus').textContent='';
  H('status').textContent='走进球场，瞄准篮圈按 F 投篮。场边可返回连桥。';
}

// Some overlooks are beside an excavated road. Keep arrivals and their first step on the same deck.
function __mzResolveArrivals(){
  for(const [key,point] of Object.entries(e9)){
    const [x,z,yaw,level=0]=point;
    if(Number.isFinite(Il(x,z,level))&&(!/^(botMetro-|pool|zoo|oldTown|oldMetro-)/.test(key)||__mzDoorClear(x,z,level)))continue;
    const clear=(px,pz)=>__mzDoorClear(px,pz,level);
    search:for(let radius=.75;radius<=36;radius+=.75){
      for(let i=0;i<24;i++){
        const a=yaw+Math.PI+i*Math.PI/12,px=x+Math.sin(a)*radius,pz=z+Math.cos(a)*radius;
        if(clear(px,pz)&&clear(px+Math.sin(yaw)*.85,pz+Math.cos(yaw)*.85)){
          e9[key]=[px,pz,...point.slice(2)];break search;
        }
      }
    }
  }
}

function __mzLoadAsset(name) {
  __mzModelLoader ??= createModelLoader(fvt);
  return __mzModelLoader(name);
}

const __mzTHREE = {
  triangulate:(flat,holes=[])=>Nte.triangulate(flat,holes,2),Scene: Dn, PerspectiveCamera: Za, HemisphereLight: Wa, DirectionalLight: eo,
  Fog: xee, Group: yn, Mesh: I, BoxGeometry: xi, CylinderGeometry: Ci, SphereGeometry: _a,
  PlaneGeometry: ma, TorusGeometry: va, LatheGeometry: pa, TubeGeometry: ya, CatmullRomCurve3: Pi,
  MeshStandardMaterial: L, MeshPhysicalMaterial: Ea,
  MeshBasicMaterial: Dr, MeshDepthMaterial: Vte, InstancedMesh: ri, CanvasTexture: yi, Color: P, Vector2: M, Vector3: N,
  Object3D: vn, SRGBColorSpace: Ke, DoubleSide: 2, AdditiveBlending: 2, ShaderMaterial: Ta,
  LinearFilter: 1006, RepeatWrapping: 1000, Matrix4: _7.matrixWorld.constructor,
  MirroredRepeatWrapping: 1002, NoColorSpace: '',
  BufferGeometry: _r, Float32BufferAttribute: F, InstancedBufferAttribute: Zr, Box3: Vn, Sphere: ur, PointLight: Qa, RenderTarget: Qt, DepthTexture: bi,
  LineBasicMaterial: si, LineSegments: hi, DynamicDrawUsage: 35048,
  InstancedBufferGeometry: class extends _r { isInstancedBufferGeometry = true; instanceCount = 0; },
};
// Only this stable, internal renderer opts into early Float32 instance staging.
// Other Three namespaces keep the ordinary Matrix4 path.
Object.defineProperty(__mzTHREE,Symbol.for('mz.landmark.matrix-staging'),{value:Object.freeze({
  owner:__mzTHREE,mesh:ri,copy:ri.prototype.setMatrixAt,matrix:__mzTHREE.Matrix4,color:P
})});
loadCitySurfaces(__mzTHREE);

function __mzSetOutfit(index) {
  __mzViewOutfit=index%4;
  const next = ip(index % 4,false,'player');
  next.position.copy(P9.position);
  next.rotation.copy(P9.rotation);
  next.visible = P9.visible;
  next.userData.mzMotion=P9.userData.mzMotion;
  U.remove(P9);P9.userData.releaseBones();
  U.add(next);
  P9 = next;
}

// 尚泽时代广场 / 石门路: adapt the public-facing canopy detail to the
// existing SE podium, not a surveyed doorway or a current tenant. Reuse
// the original box batch, flat facade datum and full two-metre envelope.
function __mzShangzePorch(box,ground,datum,from,to) {
  const dx=to[0]-from[0], dz=to[1]-from[1], span=Math.hypot(dx,dz);
  const yaw=-Math.atan2(dz,dx), pitch=Math.atan2(.81,1.51);
  function add(u,v,y,w,h,d,color,tilt=0){
    const x=from[0]+(dx*u-dz*v)/span, z=from[1]+(dz*u+dx*v)/span;
    box(x,datum+y-ground(x,z),z,w,h,d,color,yaw,undefined,tilt);
  }
  const mid=.54*span,width=.44*span,step=(width-.08)/12;
  const dark=0x39464b,edge=0x748080,stone=0xd0ccc2;
  // Opaque, colour-varied glass proxies; no transparent sorting or texture.
  for(let i=0;i<12;i++){
    const u=mid+(i-5.5)*step;
    add(u,1.08,4.55,step-.073,.044,1.66,i%3===0?0x8da9ac:0xa1babc);
    add(u,.235,5.15,step-.075,1.06,.057,i%4===2?0x8ca3ae:0x849da7);
  }
  for(let i=0;i<=12;i++){
    const u=mid+(i-6)*step;
    add(u,1.08,4.53,.08,.144,1.74,dark);
    add(u,.293,5.15,.068,1.14,.052,dark);
    if(i%2){
      add(u,.316,5.41,.134,.144,.08,edge);
      add(u,1.095,5.015,.04,.04,Math.hypot(.81,1.51),dark,pitch);
    }
  }
  for(const side of [-1,1])add(mid+side*(width/2-.12),.36,5.19,.24,1.12,.083,stone);
  add(mid,.30,4.54,width,.17,.14,dark);
  add(mid,1.933,4.55,width,.19,.10,edge);
  add(mid,1.99,4.50,width,.026,.02,dark);
  // Three fixed bays beneath the canopy. Side strips and stone joints are
  // illustrative, not a surveyed doorway or additional access.
  const bay=span/Math.round(span/4.9),pane=(bay-.38)/4;
  const panes=[];
  for(let i=3;i<6;i++){
    const u=(i+.5)*bay;
    for(let j=0;j<4;j++){
      const x=u+(j-1.5)*pane,shade=(i+j*2)%3;
      add(x,.20,1.4,pane-.018,1.7,.04,[0x415b61,0x344c54,0x3c555b][shade]);
      add(x,.20,3.3,pane-.018,2.1,.04,[0x65828a,0x57747c,0x607d84][shade]);
      panes.push([x,1.4,pane-.018,1.7],[x,3.3,pane-.018,2.1]);
      if(i!==4)add(x,.236,1.41,pane-.09,.18,.016,0x92a8aa);
    }
    for(let j=-2;j<=2;j++)add(u+j*pane,.234,2.46,.084,3.8,.066,0x27373d);
    for(const y of [.55,2.25,4.35])add(u,.25,y,pane*4+.084,.112,.056,dark);
  }
  for(const side of [-1,1])for(let i=0;i<4;i++)
    add((4.5+side*1.5)*bay+side*.21,.19,.99+i*.97,.124,.944,.144,i%2?stone:0xc6c3bb);
  // A near-only skin for the existing solid panes. Keep the original
  // instance batch at distance, the frosted strips and all collision.
  if(__mzShangzePorch.skin?.parent!==U){
    const mid=4.5*bay,glazing=__mzGlazing(__mzTHREE,panes,mid,3*bay);
    glazing.position.set(from[0]+dx*mid/span,datum,from[1]+dz*mid/span);
    glazing.rotation.y=yaw;
    glazing.name='尚泽时代广场 · 石门路前场窗景';
    U.add(glazing);
    W.set(glazing,[glazing.position.x,glazing.position.z,50]);
    __mzShangzePorch.skin=glazing;
  }
}

// Baked suggestion of the facing street, not a live reflection or an interior.
function __mzGlazing(T,panes,mid,width){
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=128;
  const g=canvas.getContext('2d');
  let seed=763;
  const rand=()=>((seed=seed*16807%2147483647)/2147483647);
  const fill=(color,x,y,w,h)=>{g.fillStyle=color;g.fillRect(x,y,w,h)};
  const sky=g.createLinearGradient(0,0,0,128);
  for(const [p,c] of [[0,'#334955'],[.14,'#6b919f'],[.57,'#b6ced0'],[.71,'#779198'],[.76,'#47717c'],[1,'#1c333a']])sky.addColorStop(p,c);
  fill(sky,0,0,512,128);
  for(let x=-4;x<512;){
    const y=13+rand()*52,w=19+rand()*37;
    fill('#26475399',x,y,w,91-y);
    fill('#203c4c77',x,y,w*.22,91-y);
    for(let j=y+2;j<87;j+=5){
      fill('#c6d7d233',x,j,w,1);
      for(let i=x+w*.25;i<x+w-2;i+=5)
        fill(rand()<.73?'#183d4c55':'#a4bdc033',i,j+1,3,2);
    }
    x+=w+2+rand()*13;
  }
  for(let i=0;i<23;i++){
    const x=rand()*512,y=63+rand()*17;
    fill('#20363588',x,y,1.7,92-y);
    for(let j=0;j<95;j++){
      g.fillStyle=j%3?'#1a373a9e':'#4b645c77';
      g.beginPath();
      const a=rand()*Math.PI*2,r=rand()*13;
      g.arc(x+Math.sin(a)*r,y+Math.cos(a)*r,.6+rand()*3.6,0,Math.PI*2);g.fill();
    }
  }
  for(let i=0;i<90;i++)fill(i%2?'#1c353c48':'#c6ba9355',rand()*512-24,91+rand()*33,rand()*80,.7);
  g.filter='blur(1.2px)';g.globalAlpha=.74;g.drawImage(canvas,0,0);
  g.filter='none';g.globalAlpha=1;
  const sheen=g.createLinearGradient(0,0,3,112);
  for(const [p,c] of [[0,'#eaf6f900'],[.3,'#dff1fa23'],[.7,'#d3e8ef00'],[1,'#152e382e']])sheen.addColorStop(p,c);
  fill(sheen,0,0,512,128);
  // Recessed ceiling lines and slight variation at the insulated glass edges.
  for(const [x,y] of [[26,21],[181,26],[219,21],[337,24],[399,29]]){
    fill('#fff2cc2b',x-3,y-2,44,5);
    fill('#fff0cd99',x,y,38,1.4);
  }
  const pos=[],uv=[],idx=[];
  for(const [x,y,w,h] of panes){
    const u=(x-mid)/width+.5, n=pos.length/3;
    const left=512*(u-w/width/2),sx=w/width*512;
    if(y<2){
      fill('rgba(19,40,47,'+(.04+rand()*.17)+')',left,0,sx,128);
      fill('#1d363da8',left,0,3,128);
      fill('#d3e8e39c',left+sx-2.2,0,1.3,128);
    }
    for(const [a,b] of [[-1,-1],[1,-1],[-1,1],[1,1]]){
      // 4 mm in front of the pane, 4 mm behind the frost backing.
      pos.push(x-mid+a*w/2,y+b*h/2,.224);
      uv.push(u+a*w/width/2,(y+b*h/2-.55)/3.8);
    }
    idx.push(n,n+1,n+2,n+2,n+1,n+3);
  }
  const map=new T.CanvasTexture(canvas),geo=new T.BufferGeometry();
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=2;
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(idx);geo.computeVertexNormals();
  return new T.Mesh(geo,new T.MeshStandardMaterial({map,roughness:.57,metalness:.04}));
}

function __mzPrepareRetail() {
  __mzGlow ??= contactTexture(__mzTHREE);
  __mzMedia=cityMedia(__mzTHREE,U,K);
  __mzRetail = createRetail({media:__mzMedia,
    THREE: __mzTHREE, scene: U, ground: K, camera: _7,
    makePerson: __mzPerson, glowTexture: __mzGlow,
  });
}

function __mzPerson(style,child=false,role){
  return Vle(style,child,role);
}

let __mzDetails,__mzCity,__mzCover,__mzFlyover,__mzRoaming,__mzNavigation,__mzBikeNavigation,__mzDispatch,__mzCourierStations,__mzJobAction='';
function __mzDispatchPlayer(){
  const outside=!__mzGarageActive&&!C9&&!_9?.active&&!v9?.active&&!E9?.active&&!__mzBus?.aboard&&!__mzTaxi?.aboard&&!__mzHitch&&!__mzBench&&!__mzBusDriver?.active;
  const forward=_7.getWorldDirection(__mzLookDir);
  return {x:o9,z:s9,t:vxt/1000,level:a9,bodyYaw:c9,cameraYaw:Math.atan2(forward.x,forward.z),pitch:Math.asin(It.clamp(forward.y,-1,1)),
    vehicle:__mzDimensions(),outside,driving:d9,cycling:__mzBike.riding,overview:f9,speed:u9,preset:__mzGame.preset.id,photo:__mzGame.photoMode};
}
const __mzLookDir=new N();
async function __mzPrepareDistrict(features,ecology,runyuanBlocks,roadDetails,swanMap,cultureMap,feicuiMap,qingyuanMap,nanyanMap,luogangMap,southMap,leijieMap,dashuMap,botanicMap,oldMap,buildingLevels,footprints) {
  // Match route planning to the already constructed B2 roadway, not the
  // generic surface profiles. Retain the original OSM map as evidence.
  alignFanhua(roadDetails,S4);
  const sharedRoadDecks=new Set(features.filter(([kind,id,_name,type,level,points])=>
    kind==='road'&&level===1&&!type.startsWith('trunk')&&!type.startsWith('motorway')&&
    points.some(([x,z])=>x>4410||dashuBounds(x,z))&&roadDetails[id]?.bridge==='yes').map(row=>row[1]));
  for(const id of botanicMap.bridges)sharedRoadDecks.add(id);
  for(const id of oldMap.bridgeIds)sharedRoadDecks.add(id);
  // The two one-way decks on Feicui Road connect the west shore to its approaches.
  for(const id of ['290510412','303060429'])if(roadDetails[id]?.bridge==='yes')sharedRoadDecks.add(id);
  const outer=__mzFill.outer;
  if(outer)__mzFill.addOuter(anhuiFameMuseum.ring,anhuiFameMuseum.wallTop);
  const suburbs=outer&&outerCity(__mzTHREE,U,K,__mzFill);
  let routed=joinStreets(features,__mzFill.joins);
  try{
    __mzCampusRoads=await campusNetwork(__mzTHREE,U,K,__mzTrees(),routed,roadDetails);
    routed=__mzCampusRoads.road;
  }catch(error){console.warn('院内道路未载入',error);}
  if(outer){
    features=features.concat(outer.roads);
    Object.assign(roadDetails,outer.tags);
    routed=joinStreets(routed.concat(outer.roads),outer.joins);
    __mzFill.stream=await suburbs;
  }
  Object.assign(roadDetails,__mzFill.transport.access);
  for(const [key,name,kind,,,points] of __mzFill.transport.decks){
    if(!__mzFill.transport.access[key])continue;
    sharedRoadDecks.add(key);
    routed.push(['road',key,name,kind,1,points]);
  }
  const footEdges=roadLayout(features,roadDetails,Sl);
  __mzStreetGrid=footEdges;
  // Use the asphalt strip drawn by runyuanServiceLane as a surface only.
  // It is already modelled, so do not append it to the road mesh or graph.
  const yards=[...(__mzCampusRoads?.pavedStreets??[]),['road','runyuan-service','华地润园南侧院路','service',0,runyuanServicePath]];
  const roadSpace=laneReservations();
  for(const row of yards)roadSpace.path(row[5],2.3);
  __mzTrees().reserveRoads(roadSpace,footEdges);
  let walking;
  __mzFootNetwork=()=>walking??=streetNavigation(routed,roadDetails,sharedRoadDecks,'foot');
  const detached=new Set(outer?[]:__mzFill.detached);
  __mzNavigation=streetNavigation(routed.filter(r=>!detached.has(r[1])),roadDetails,sharedRoadDecks);
  __mzCity=citySimulation(__mzFill.districts,__mzNavigation,roadDetails,s=>Sl(s.type,roadDetails[s.way]??{}),K);
  __mzCity.advance(day,false,false);
  const trafficNetwork={simulation:__mzCity,width:s=>Sl(s.type,roadDetails[s.way]??{}),
    distribute:(point,seed)=>__mzElevated?.distribute(point,seed),
    inside:(x,z)=>cityBounds(x,z,1),bridges:sharedRoadDecks};
  __mzRoaming=roamingTraffic(__mzNavigation,{...trafficNetwork,random:randomStream('hefei/traffic')});
  // Keep this new simulation on visible ground roads. The mall apron overlaps
  // a former motor access; B2 and viaducts have different height ownership.
  const commuterRoaming=roamingTraffic(__mzNavigation,{...trafficNetwork,random:randomStream('jingkai/commuters'),
    allowRoad:s=>!sharedRoadDecks.has(s.way)&&!roadDetails[s.way]?.tunnel&&!roadDetails[s.way]?.bridge&&
      !__mzNavigation.nodes[s.a].elevation&&!__mzNavigation.nodes[s.b].elevation&&s.way!=='325126419'&&
      !/^(?:pedestrian|footway|steps|cycleway|track|path)$/.test(s.type)});
  const airportLink=airportAccess(features,luogangMap);
  let bikeNetwork;
  __mzBikeNavigation=()=>bikeNetwork??=bicycleNavigation(routed,roadDetails,nanyanMap,luogangMap,sharedRoadDecks,airportLink);
  const mapped=new Set(features.map(f=>String(f[1])));
  const zones=features.concat(ecology.filter(([id])=>!mapped.has(id.replace(/^w/,''))).map(([id,kind,ring])=>[kind==='water'?'water':'park',id,'',kind,0,ring]));
  zones.push(['park','culture-park','安徽文化博物园','park',0,cultureMap.ring]);
  for(const ring of qingyuanMap.boundary)zones.push(['land','qingyuan-campus','安徽大学磬苑校区','university',0,ring]);
  zones.push(['park','nanyan-park','南艳湖公园','park',0,nanyanMap.boundary]);
  for(const ring of luogangMap.park)zones.push(['park','luogang-park','骆岗公园','park',0,ring]);
  zones.push(['building','luogang-hangar','大机库演艺中心','theatre',21,luogangMap.hangar]);
  zones.push(['building','south-rail','合肥南站','train_station',31,southMap.station]);
  for(const [side,ring] of Object.entries(southMap.squares))
    zones.push(['land','south-'+side,'合肥南站'+(side==='north'?'北广场':'南广场'),'railway',0,ring]);
  zones.push(['park','leijie-park','罍街公园','park',0,leijieMap.park]);
  for(const [side,ring] of Object.entries(leijieMap.districts))
    zones.push(['land','leijie-'+side,'罍街','retail',0,ring]);
  zones.push(['park','dashu-forest','大蜀山国家森林公园','forest',0,dashuMap.forest]);
  zones.push(['park','dashu-shufeng','蜀峰湾公园','park',0,dashuMap.eastPark]);
  zones.push(['park','dashu-zoo','合肥野生动物园','park',0,dashuMap.zoo.ring]);
  zones.push(['land','dashu-banbian','半边街','retail',0,dashuMap.northStreet]);
  zones.push(['park','hefei-botanic','合肥植物园','park',0,botanicMap.garden]);
  zones.push(['park','xiaoyaojin','逍遥津公园','park',0,oldMap.park],['park','baogong','包公园','park',0,oldMap.bao]);
  zones.push(
    ['water','swan-lake','天鹅湖','lake',0,swanMap.outer],
    ['water','swan-theatre-pond','合肥大剧院景观水池','pond',0,swanMap.theatrePond],
    ['water','dongpu-reservoir','董铺水库','reservoir',0,botanicMap.reservoir],
    ['water','feicui-lake','翡翠湖','lake',0,feicuiMap.outer],
    ['water','nanyan-lake','南艳湖','lake',0,nanyanMap.outer],
    ...Object.entries(luogangMap.water).map(([name,ring])=>['water','luogang-'+name,name,'pond',0,ring]),
    ...southMap.ponds.map((ring,i)=>['water','wanghu-'+i,'望湖公园','pond',0,ring]),
    ...Object.entries(dashuMap.ponds).map(([id,[,ring]])=>['water',id,'大蜀山山麓','pond',0,ring]),
    ...Object.entries(botanicMap.ponds).map(([id,[,ring]])=>['water',id,'合肥植物园','pond',0,ring]),
  );
  for(const ring of __mzFill.water)zones.push(['water','','','pond',0,ring]);
  __mzCover=landCover(__mzTHREE,U,K,__mzTrees(),__mzFill.regional.clearCover);
  __mzFlyover={cover:__mzCover,outerHouses:__mzFill.stream?.houses,outerSupplemental:__mzFill.stream?.supplemental,outerWater:__mzFill.regional.water,zones:zones.concat(__mzCampusRoads?.pavedStreets??[]),ground:K,get transit(){return __mzFill.transit;},transport:__mzFill.transport,width:row=>Sl(row[3],roadDetails[row[1]]??{}),
    streets:()=>({world:U,details:W,batches:ybt,solids:Z,heights:J7,extra:__mzFill.houses,
      pending:__mzSurvey.pendingFaces(),trees:__mzTrees()}),
  };
  // These packed survey outlines are fixed for the lifetime of this world.
  __mzAtlas=areaAtlas(zones,true);
  __mzShore=shoreline(__mzTHREE,U,zones,K,(x,z)=>cityBounds(x,z,-145),{reuseRetainedRushMatrices:true});
  __mzDistrict = createDistrict({
    THREE: __mzTHREE, scene: U, places: e9, ground: K, loadModel: __mzLoadAsset,
    makeWalker: index => ip(index),
    registerBox: (...box) => G.push(box), glowTexture: __mzGlow, treeCover: __mzTrees(),
  });
  __mzNeighborhoods = createNeighborhoods({T:__mzTHREE,scene:U,ground:K,
    register:(...box)=>G.push(box),loadModel:__mzLoadAsset,makePerson:style=>Vle(style),makePlate:makePlateTexture,glow:__mzGlow,
    treeCover:__mzTrees(),
    touchesWalker:Oy,touchesCar:Dy,roaming:__mzRoaming,roadHeight:p=>__mzTaxiMap.height(p.x,p.z,p.bridge),
    blockedByTraffic:(car,prev)=>z9.blocksVehicle(car,prev)||__mzTraffic?.obstructsVehicle(car,prev)||
      __mzTaxiMap?.signal(vxt/1000,car,prev)||__mzParkedCarBlocks(car,prev,true)||__mzBus?.blocks(car.x,car.z,.9)});
  if(__mzEmergencyTower){
    const facade=buildEmergencyTowerFacade(__mzTHREE,__mzNeighborhoods.materials,K,__mzEmergencyTower);
    U.add(facade);W.set(facade,[...__mzEmergencyTower.anchor,__mzEmergencyTower.range]);
  }
  const aroundLake=features.filter(f=>f[5].some(([x,z])=>x>-1870&&x<1455&&z< -2590&&z> -4740));
  const lakeRoads=aroundLake.filter(f=>f[0]==='road');
  const shoreParks=features.filter(f=>f[0]==='land'&&['grass','forest','recreation_ground'].includes(f[3])&&f[5].some(([,z])=>z< -3240)).map(f=>f[5]);
  const ctx={T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson};
  __mzFill.transit=installTransit({...ctx,changanjiStreetView:camera=>camera===_7&&
    __mzGame?.photoMode===false&&__mzJournal?.capturePending===false},U,__mzFill.transport,K,(x,z)=>{
    const [axis]=__mzNavigation.nearby({x,z},s=>!String(s.way).startsWith('deck-'),null,1);
    return !axis||axis.gap>1.32+Sl(axis.s.type,roadDetails[axis.s.way]??{})/2;
  },__mzFill.regional);
  __mzRegional=regionalSystem({...ctx,dark:__mzU.dark},U,K,__mzFill.regional,__mzFill.transport,(x,z,r)=>cityBounds(x,z,r,true));
  __mzFlyover.regional=__mzRegional;
  for(const [key,spot] of Object.entries(__mzRegional.views))e9[key]=spot.pose;
  __mzElevated=elevatedSigns(ctx,U,K,__mzNavigation,features,roadDetails,__mzFill.transport,
    __mzFill.guidance,Sl,__mzExistingToll,(x,z)=>__mzAtlas.waterAt(x,z)||__mzFill.blocked(x,z,0,true),S4);
  Object.assign(__mzFill.transit.stats,__mzElevated.stats);
  await nextWorldTask();
  __mzLoadPct(71,'正在布置湖畔与校园…');
  __mzSamsNorth=samsNorthPlaza(ctx,U,K,(...box)=>G.push(box));
  e9.samsNorthPlaza=__mzSamsNorth.pose;
  const plan=swanMobility(lakeRoads,roadDetails,swanMap.street);
  __mzSwan=swanLake(ctx,U,{...swanMap,features:lakeRoads,shoreParks},K,
    {mapFill:R,solid:(...box)=>G.push(box),serviceStops:new Set(plan.bus?.stops.map(s=>s.id)),roadDetails,mediaArt:__mzMedia?.art,
      bridgeSpans(row){
        if(roadDetails[row[1]]?.bridge!=='yes')return null;
        // Ml/Ol are the same deck vertices and widths used by the existing
        // rendered slab, railings and Pl collision height. No replacement span.
        const deck=Ml(row[5]);
        return deck?.slice(1).map((b,i)=>({a:deck[i],b,width:Ol(deck,i+1).width}));
      },
    });
  __mzSwanStreets=swanStreets(ctx,U,aroundLake,roadDetails,swanMap.street,K,__mzSwan,(...box)=>G.push(box));
  Object.assign(__mzSwan.poses,__mzSwanStreets.spots);
  for(const [key,spot] of Object.entries(__mzSwan.poses))e9[key]=spot.pose;
  __mzCulture=culturePark(ctx,U,cultureMap,K,(...box)=>G.push(box),(polygon,height)=>Fl(polygon,height,Y),R);
  for(const [key,spot] of Object.entries(__mzCulture.views))e9[key]=spot.pose;
  __mzFeicui=feicuiLake(ctx,U,feicuiMap,K,{mapFill:R,solid:(...box)=>G.push(box)});
  for(const [key,spot] of Object.entries(__mzFeicui.views))e9[key]=spot.pose;
  __mzQingyuan=qingyuanCampus(ctx,U,qingyuanMap,K,{mapFill:R,solid:(...box)=>G.push(box),
    toast:(...copy)=>__mzGame.showToast(...copy),audio:__mzAudio,wendiangeWest:__mzFill.wendiangeWest});
  for(const [key,spot] of Object.entries(__mzQingyuan.views))e9[key]=spot.pose;
  __mzNanyan=nanyanLake(ctx,U,nanyanMap,K,{mapFill:R,solid:(...box)=>G.push(box),
    toast:(...copy)=>__mzGame.showToast(...copy),audio:__mzAudio,
    parkRoad:features.find(row=>row[1]==='nanyan-road-1305650558-0')[5],
    aimView(x,z,yaw){o9=x;s9=z;u9=a9=0;Q=-.064;H('game-toast').hidden=true;m9.clear();__mzResetView(yaw,Q);}});
  for(const [key,spot] of Object.entries(__mzNanyan.views))e9[key]=spot.pose;
  for(const [key,,,pose] of metroInfillSurface())e9[key]=pose.slice();
  const gatewayRoads=new Set(['luogang-road-1256891254-0','89905563','1256891255']);
  __mzLuogang=luogangPark(ctx,U,luogangMap,K,{mapFill:R,solid:(...box)=>G.push(box),toast:(...args)=>__mzGame.showToast(...args),
    approachRoads:features.filter(row=>row[0]==='road'&&gatewayRoads.has(row[1])),roadDetails,airportLink,metro:e9.luogangMetro});
  __mzFlyover.airfield=__mzLuogang.airfield;
  const {luogangGate,southP4}=regionalSites;
  __mzLuogang.views[luogangGate.pin]={label:luogangGate.name,pose:transferPose(luogangGate)};
  for(const [key,spot] of Object.entries(__mzLuogang.views))e9[key]=spot.pose;
  __mzSouth=hefeiSouth(ctx,U,southMap,K,{mapFill:R,solid:(...box)=>G.push(box),parkedPassengers:__mzParkedPassengerFleet});
  __mzSouth.views[southP4.pin]={label:southP4.name,pose:transferPose(southP4)};
  for(const [key,spot] of Object.entries(__mzSouth.views))e9[key]=spot.pose;
  Object.assign(e9,__mzSouth.entrances);
  __mzLeijie=leijie(ctx,U,leijieMap,K,{mapFill:R,solid:(...box)=>G.push(box)});
  for(const [key,spot] of Object.entries(__mzLeijie.views))e9[key]=spot.pose;
  await nextWorldTask();
  __mzLoadPct(74,'正在布置山林与老城…');
  const dashuMetro=botanicMap.stations.dashu[1].find(([, ,label])=>label==='C');
  __mzDashu=dashuPark(ctx,U,dashuMap,K,{mapFill:R,solid:(...box)=>G.push(box),toast:(...args)=>__mzGame.showToast(...args),
    features,metro:dashuMetro});
  for(const [key,spot] of Object.entries(__mzDashu.views))e9[key]=spot.pose;
  __mzZoo=wildlifePark(ctx,U,dashuMap.zoo,K,{mapFill:R,solid:(...box)=>G.push(box),dispatch:()=>__mzDispatch,
    toast:(...args)=>__mzGame.showToast(...args),audio:()=>__mzAudio,
    load:__mzLoadAsset,glow:__mzGlow,makePlate:makePlateTexture,
    ringRoad:features.find(row=>row[0]==='road'&&row[1]==='195687409')?.[5]??[]});
  for(const [key,spot] of Object.entries(__mzZoo.views))e9[key]=spot.pose;
  __mzBotanic=botanicGarden(ctx,U,botanicMap,K,{mapFill:R,solid:(...box)=>G.push(box),
    toast:(...args)=>__mzGame.showToast(...args),audio:()=>__mzAudio,survey:__mzBotanicSurvey});
  const ramp=features.find(f=>f[0]==='road'&&f[1]==='333851720')[5];
  __mzBotanicTransit=botanicTransit(ctx,U,botanicMap,K,(...box)=>G.push(box),ramp);
  for(const [key,view] of Object.entries({...__mzBotanic.views,...__mzBotanicTransit.views}))e9[key]=view.pose;
  const shuttle=poolTransit(features,roadDetails);
  __mzPool=poolStreets(ctx,U,features.filter(f=>f[5].some(([x,z])=>x>-3050&&x< -1050&&z<-8100&&z>-10530)),
    roadDetails,Sl,K,botanicMap,(...box)=>G.push(box),shuttle);
  for(const [key,view] of Object.entries(__mzPool.views))e9[key]=view.pose;
  __mzOldTown=oldTown(ctx,U,oldMap,K,{mapFill:R,solid:(...box)=>G.push(box),
    streetEdge:features.filter(([kind,id,name])=>kind==='road'&&['环城东路','寿春路','长江东路'].includes(name))});
  __mzOldMetro=oldTownMetro(oldMap,K);
  for(const [key,view] of Object.entries({...__mzOldTown.views,...__mzOldMetro.views}))e9[key]=view.pose;
  await nextWorldTask();
  __mzLoadPct(77,'正在连接车站与街道…');
  const paths=[
    ...__mzFeicui.lightPaths,
    ...__mzQingyuan.lightPaths,
    ...__mzLeijie.lightPaths,
    ...Object.values(luogangMap.trails).filter(([width,type])=>width>=3.8&&type!=='path')
      .map(([width,,points])=>[points,width,38]),
  ];
  __mzMarkets=streetMarket(__mzTHREE,U,K,__mzNeighborhoods.materials,(...box)=>G.push(box),__mzPerson,()=>day.minute,
    leijieStalls.concat(__mzBotanicTransit.stalls,__mzOldTown.stalls));
  const yardLights=(__mzCampusRoads?.pavedStreets??[]).filter(r=>r[2]!=='华地润园内部路');
  __mzStreetLighting=streetLighting(__mzTHREE,U,features.concat(yardLights),roadDetails,Sl,K,cc,__mzAtlas.waterAt,__mzGlow,
    [__mzSwan,__mzSwanStreets,__mzCulture,__mzFeicui,__mzQingyuan,__mzNanyan,__mzLuogang,__mzSouth,__mzLeijie,__mzDashu,__mzZoo,__mzBotanic,__mzBotanicTransit,__mzPool,__mzOldTown,__mzOldMetro,__mzMarkets,__mzSamsNorth].flatMap(area=>area.lightSites),paths,{blocked:(x,z)=>__mzFill.blocked(x,z,0,false),
      yardClear:(x,z)=>!__mzCity.protectedAt(x,z)&&!__mzTrees().nearPlant(x,z,.84)});
  await nextWorldTask();
  __mzLakeReflections=lakeReflections(__mzTHREE,w7,[__mzSwan,__mzFeicui,__mzNanyan,__mzLuogang,__mzBotanic].map(area=>area.reflections),
    features,buildingLevels,K,__mzStreetLighting.sites,__mzTrees());
  e9.luogangTerminalDoor=__mzLuogang.entrance;
  __mzCourierStations=courierStationModels(__mzTHREE,U,K,ctx.materials,(...box)=>G.push(box));
  for(const shift of courierShifts){
    const {person:[x,z],yaw}=courierSites[shift.from];
    e9['courier-station-'+shift.key]=[x+.51*Math.sin(yaw),z+.51*Math.cos(yaw),yaw+Math.PI];
  }
  __mzBike=playerBike({T:__mzTHREE,scene:U,ground:K,body:__mzPerson,materials:ctx.materials,
    street:(...args)=>__mzCycles?.closest(...args),
    glow:__mzGlow,docks:__mzFeicui.docks.concat(__mzQingyuan.docks,__mzNanyan.docks,__mzLuogang.docks,__mzSouth.docks,__mzLeijie.docks,__mzPool.docks,courierDocks),toast:text=>__mzGame.showToast(text)});
  __mzLandmarks=createLandmarks({runyuanBlocks,
    estatePaths:routed.filter(r=>r[2]==='华地润园内部路'||String(r[1]).startsWith('huadi-')&&r[3]==='service').map(r=>r[5]),
    T:__mzTHREE,scene:U,ground:K,materials:__mzNeighborhoods.materials,
    register:(...box)=>G.push(box),load:__mzLoadAsset,makePlate:makePlateTexture,seated:__mzPerson,
    sit:__mzSit,enterArena:__mzOpenArena,media:__mzMedia,audio:__mzAudio,
    headlights(){
      let car=F9;
      if(!d9||Math.hypot(F9.position.x-629.4,F9.position.z+35)>24){
        const traffic=dxt.find(({actor})=>{const p=actor.position;return p&&Math.hypot(p.x-629.4,p.z+35)<23;});
        car=traffic?.vehicle;
      }
      return car&&{x:car.position.x,z:car.position.z,yaw:car.rotation.y};
    },
    coachPlayer(gesture,geometry,material,time){
      const rig=P9.userData.mzRig;if(!rig)return;gesture(rig);
      if(!__mzPlayerFan){__mzPlayerFan=new I(geometry,material);__mzPlayerFan.name='玩家手中的折扇';__mzPlayerFan.position.y=-.24;}
      if(__mzPlayerFan.parent!==rig.forearmR)rig.forearmR.add(__mzPlayerFan);
      __mzPlayerFan.visible=true;__mzPlayerFan.scale.x=.70+.30*Math.cos((time-.22)*1.12);
    }});
  __mzStadium=stadiumGround(ctx,U,K);
  registerRotundaSteps((polygon,height)=>Fl(polygon,height,Y));
  registerPorchSteps(runyuanBlocks,(polygon,height)=>Fl(polygon,height,Y));
  __mzRunyuanEntries=runyuanEntries(runyuanBlocks);
  __mzRunyuanCourt=buildRunyuanCourt(__mzTHREE,U,__mzNeighborhoods.materials,K,(...box)=>G.push(box));
  e9[runyuanEntry.key]=runyuanEntry.arrival;
  __mzCivic=createCivicLife(__mzTHREE,U,K,(...box)=>G.push(box),__mzPerson);
  __mzRegionalWaiting=regionalWaitingAreas(__mzTHREE,U,K,__mzNeighborhoods.materials,(...box)=>G.push(box),__mzPerson);
  __mzTerrain=driveTerrain(footEdges,{surface:(x,z)=>__mzSections?.surface(x,z)},features,yards,__mzCover);
  __mzWalkLayout={features,roadDetails,footEdges};
  __mzRoadSigns=installRoadSigns(__mzTHREE,U,K,__mzNeighborhoods.materials,(...box)=>G.push(box),
    feicuiJunctions.concat(swanMap.street.junctions,nanyanJunctions,southJunctions,leijieJunctions,dashuMap.junctions,botanicMap.junctions,botanicMap.pool.signals,oldMap.junctions,[stadiumJunction],__mzFill.districts?.signals??[],outer?.signals??[]),
    footEdges.roadway,__mzFill.signs.concat(outer?.signs??[]),{
      fixtures:fx,fixed:{lotusMetroSignals:ry,jinzhaiFurongSignals:_y},
      traffic:()=>[...z9.wasNear.map(c=>c.position),...(__mzTraffic?.visible??[]).map(c=>c.pose),
        ...(__mzBus?.lines??[]).map(line=>line.bus),__mzTaxi?.body],
      neighborhood:__mzNeighborhoods,controls:__mzFill.controls,shopWall:__mzFill.shopWall,lighting:__mzStreetLighting,nav:__mzNavigation,simulation:__mzCity,minute:()=>day.minute,
      blocked:(x,z)=>__mzAtlas.waterAt(x,z)||__mzFill.blocked(x,z,0,false)});
  const junctions=__mzRoadSigns.junctions;
  for(const lamp of __mzStreetLighting.sites){
    if(!lamp.combined&&lamp.form&&lamp.base&&__mzRoadSigns.obscures(lamp.base.x,lamp.base.z,.48))lamp.obscuresSign=true;
  }
  const signal=(t,next,prev)=>junctions.stopsTraffic(t,next,prev)||junctions.yields(t,next,prev);
  signal.speedLimit=(t,p,wet)=>Math.min(junctions.speedLimit(t,p,wet),__mzElevated.pace(p.x,p.z,p.y));
  signal.wet=()=>atmosphere.wet.value;
  signal.demand=__mzCity.demand;
  const withSignals=check=>Object.assign(check,{speedLimit:signal.speedLimit,wet:signal.wet,demand:signal.demand});
  const lakeSignal=withSignals((t,next,prev)=>signal(t,next,prev)||__mzSwanStreets.yielding(t,next,prev)||__mzNanyan.yielding(t,next,prev));
  const roadHeight=(x,z,bridge)=>K(x,z)+(__mzElevated.level(x,z,bridge?5:0,7)??(bridge?(__mzFill.transit.deckLevel(x,z,8,24)??__mzFeicui.deckLevel(x,z,0,28)??(Il(x,z,botanicBounds(x,z)?8.5:5,botanicBounds(x,z)?9:6)||0)):0));
  __mzTaxiMap={roadDetails,bridges:sharedRoadDecks,height:roadHeight,signal:lakeSignal};
  __mzTraffic=swanTraffic(ctx,U,plan.routes.concat(feicuiTraffic(features,roadDetails),nanyanTraffic(features,roadDetails),
    southTraffic(__mzNavigation,roadDetails,sharedRoadDecks),leijieTraffic(__mzNavigation,roadDetails,sharedRoadDecks),
    dashuTraffic(__mzNavigation,roadDetails,sharedRoadDecks),
    botanicTraffic(__mzNavigation,roadDetails,sharedRoadDecks),oldTownTraffic(__mzNavigation,roadDetails,sharedRoadDecks),
    infillFleet(__mzFill.routes,__mzNavigation,roadDetails,sharedRoadDecks)),roadHeight,lakeSignal,
    {simulation:__mzCity,roaming:__mzRoaming,commuterRoaming,commuterMap:{nav:__mzNavigation,tags:roadDetails,bridges:sharedRoadDecks,ground:K,elevated:__mzElevated.fleet,
        raisedLimit:p=>__mzElevated.pace(p.x,p.z,p.y),
        raisedBlocked:(p,previous)=>__mzElevated.blocked(p.x,p.z,p.y-K(p.x,p.z),true)||__mzRoadsideBlocksVehicle(p,previous),
        makeGroundRoaming:allowRoad=>roamingTraffic(__mzNavigation,{...trafficNetwork,distribute:undefined,allowRoad,minWidth:3.2,random:randomStream('hefei/ground-commuters')})},
      validLane:p=>cityBounds(p.x,p.z,2)&&!crossingEnvelope(oufengD1Zebra,p)&&
        !__mzGardens?.blocks(p,0,null)&&!__mzDetails?.blocks(p,0,null)&&!__mzAtlas.waterAt(p.x,p.z),
      load:__mzLoadAsset,glow:__mzGlow,makePlate:makePlateTexture,touchesCar:Dy,touchesWalker:Oy});
  const busSignal=withSignals((t,next,last)=>signal(t,next,last)||__mzRoadsideBlocksVehicle(next,last));
  const blocksBus=(next,last)=>__mzTraffic.obstructsVehicle(next,last)||__mzTaxiBlocksVehicle(next,last)||
    z9.wasNear.some(actor=>actor.position&&__mzVehicleHits(actor.position,next,last))||
    (__mzBus?.lines??[]).some(line=>line.bus!==last&&__mzVehicleHits(line.bus,next,last));
  const busStops=(x,z,hw,hd,h,yaw)=>G.push([x,z,hw,hd,h,0,yaw]);
  const buses=[];
  const addBus=(service,controller=busSignal)=>buses.push(communityBus(ctx,U,K,controller,
    service?{...service,solid:busStops}:undefined,blocksBus));
  addBus();
  if(plan.bus)addBus({...plan.bus,height:roadHeight,passTime:__mzTraffic.passTime},
    withSignals((t,next,last)=>busSignal(t,next,last)||__mzSwanStreets.yielding(t,next,last)));
  const campusBus=qingyuanTransit(features,roadDetails);
  if(campusBus)addBus(campusBus);
  const parkBus=luogangTransit(luogangMap);
  if(parkBus)addBus(parkBus);
  if(shuttle)addBus({...shuttle,passTime:__mzTraffic.passTime});
  const mountainBus=dashuShuttle(features,roadDetails,sharedRoadDecks);
  if(mountainBus)addBus({...mountainBus,height:roadHeight,passTime:__mzTraffic.passTime});
  __mzBus=busNetwork(buses);
  __mzInitBlocks();
  __mzShelter=streetShelter(__mzTHREE,U,__mzNeighborhoods.materials,K,__mzAudio);
  for(const s of __mzBus.tour)e9[s.key]=s.spawn;
  __mzFurniture=streetEquipment(__mzTHREE,U,K,(...box)=>G.push(box),__mzAtlas,__mzMedia,__mzPerson,
    (x,z)=>cityBounds(x,z,.6)&&footEdges.free(x,z,.30)&&!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0));
  __mzCyclists=createCyclists({T:__mzTHREE,scene:U,traffic:z9,neighborhoods:__mzNeighborhoods,body:__mzPerson,
    materials:__mzNeighborhoods.materials,glow:__mzGlow,localStreets:feicuiCycleStreets(features),
    fleetSeed,minute:()=>day.minute,days:()=>day.days,zoneAt:(x,z)=>__mzCity?.at(x,z)?.zone,
    paved:(x,z)=>{const s=__mzTerrain(x,z);return s===surfaces.road||s===surfaces.yard;},
    shopCount:(x,z)=>__mzBuildings?.shopCount(x,z)??0,
    layout:footEdges,campus:__mzCampusRoads,cellAt:(x,z)=>__mzCity.at(x,z),shops:()=>__mzDoors.shops,
    trackClear:(x,z,heading,kind,turn)=>{
      const bike={x,z,heading,...cycleBody};
      // Allow for the swept corner between two turn samples.
      if(turn){bike.halfWidth+=.045;bike.halfLength+=.045;}
      if(__mzCity.protectedAt(x,z)||__mzAtlas.waterAt(x,z))return false;
      if(kind==='cycle'?__mzSections.surface(x,z)!=='cycle':__mzTerrain(x,z)!==surfaces[kind])return false;
      return __mzDoorClear(x,z,0)&&!__mzGardens.blocks(bike,0)&&
        !__mzDetails?.blocks(bike,0)&&!__mzRoadSigns.obscures(x,z,.55);
    }});
  __mzStreetLife=streetLife(__mzTHREE,U,__mzNeighborhoods.materials,K,__mzPerson,__mzGlow);
  // Cyclists use the same traffic manager as cars, but their render slots
  // are pooled. Identify the moving actor, never the temporary mesh.
  __mzCyclists.actors.forEach(({actor,type},i)=>{
    actor.cycleType=type;actor.routeId='rider-'+i;
  });
  __mzTown=districtMarkers(__mzTHREE,U,__mzNeighborhoods.materials,K,(...box)=>G.push(box),__mzStreetLife,__mzCyclists,__mzPerson);
  __mzCycles=createSharedCycles({T:__mzTHREE,scene:U,ground:K,fleetSeed,zoneAt:(x,z)=>__mzCity.at(x,z)?.zone,register:(...box)=>G.push(box),materials:__mzNeighborhoods.materials});
  // Use different named through roads for the initial semis. The legacy
  // freight pool also contains short feeders and a primary_link slip road.
  const trunks=new Map(),launched=new Set(),rigs=new Map();
  for(const [type,id,name,level] of features)
    if(type==='road'&&name&&(level==='primary'||level==='trunk')&&mtt.includes(id))trunks.set(id,name);
  const longForms=Object.keys(trailerTypes),rigidCount=fleetForms.truck.length-longForms.length;
  for(const {vehicle,lane} of cxt){
    const road=trunks.get(mtt[lane]);
    if(vehicle.userData.trafficBody!=='truck'||!road||launched.has(road))continue;
    rigs.set(vehicle,{road,form:longForms[rigs.size]});
    launched.add(road);
    if(rigs.size===longForms.length)break;
  }
  const fleetSequence={bus:0,truck:0};
  dxt.forEach(({actor,vehicle},index)=>{
    actor.streetVehicle=vehicle;actor.routeId=index;
    if(vehicle.userData.trafficBody==='bus'&&!vehicle.userData.openDoors)
      vehicle.userData.openDoors=Ig(vehicle,'','合肥公交');
    const {trafficBody:kind,plateLabel,trafficLook}=vehicle.userData;
    const rig=rigs.get(vehicle);
    if(rig)actor.originRoad=rig.road;
    const fleetNumber=rig?0:kind==='truck'?fleetSequence.truck++%rigidCount:kind==='bus'?fleetSequence.bus++:undefined;
    const profile=roadProfile(plateLabel??index,kind,{...trafficLook,fleetNumber,form:rig?.form});
    reserveCampaign(profile);
    if(fleetNumber!==undefined)fitCommercial(__mzTHREE,vehicle,profile);
    fleetPrint(__mzTHREE,vehicle,kind,profile.plate,{profile});
    actor.profile=vehicle.userData.profile;
    if(vehicle.userData.trafficLook)vehicle.userData.trafficLook.profile=actor.profile;
  });
  for(const site of [...__mzLandmarks.sites,...__mzCycles.hubs])e9[site.key]=site.spawn;
  Object.assign(e9,__mzNeighborhoods.spots);
}

function __mzCloseDock(id) {
  H(id + '-dock').classList.remove('open');
  H(id + '-toggle').setAttribute('aria-expanded', 'false');
}

function __mzArriveMotorPool(key){
  const station=facilities.find(s=>'motorPool-'+s.id===key);
  if(!station)return;
  const {x,z,yaw}=station,cs=Math.cos(yaw),sn=Math.sin(yaw);
  w9=key;H('place').value=key;f9=false;g9=true;a9=u9=0;
  F9.position.set(x,K(x,z)+.1,z);F9.rotation.set(0,yaw,0);
  o9=x;s9=z;let heading=yaw;
  if(!d9){
    for(const side of [-1.86,1.86,-2.25,2.25]){
      const px=x+cs*side,pz=z-sn*side;
      if(__mzDoorClear(px,pz,0)){o9=px;s9=pz;break;}
    }
    heading=Math.atan2(x-o9,z-s9);
  }
  V9=new H9.Ball(d9?1.15:.42);Q=-.015;__mzResetView(heading,Q);
}
let __mzNextStreetVoice=0,__mzNextCheck=0,__mzLastSpeaker;
function __mzInitVoices(){
  const toggle=H('voiceBtn');
  function label(){
    toggle.textContent=__mzAudio.voices?'语音 · 开':'语音 · 关';
    toggle.setAttribute('aria-pressed',String(__mzAudio.voices));
  }
  label();toggle.onclick=()=>{__mzAudio.setVoices(!__mzAudio.voices);label();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)__mzAudio.quiet();});
}
function __mzStreetVoices(now,viewer,yaw){
  if(now<__mzNextCheck||!__mzAudio.audible||f9||__mzGame.photoMode)return;
  __mzNextCheck=now+300;
  if(document.hidden||H('menu-dock').classList.contains('open')||document.querySelector('dialog[open]'))return;
  const riding=__mzBike.riding,passenger=__mzBus.aboard||__mzTaxi.aboard||!!__mzHitch;
  const track=e9.mingzhuPrimaryTrackCorner;
  const atSchool=track&&Math.hypot(viewer.x-track[0],viewer.z-track[1])<130;
  const scene=passenger?'passenger':atSchool?'school':riding?'bike':d9?'car':__mzBench?'bench':'street';
  if(__mzAudio.thought(now,scene)||passenger)return;
  if(!impacts.listenerNeighbor)__mzLastSpeaker=null;
  if(now<__mzNextStreetVoice)return;
  function nearby(id,p){
    const dx=p.x-viewer.x,dz=p.z-viewer.z,r=Math.hypot(dx,dz);
    const pan=(dx*Math.cos(yaw)-dz*Math.sin(yaw))/Math.max(1,r);
    if(__mzAudio.speak(id,{gain:(1-r*.11)*(d9?.68:1),pan}))__mzNextStreetVoice=now+24000;
  }
  for(const row of __mzCyclists.couriers){
    const p=row.actor.position;
    if(!row.delivery||!p||p.speed<1||Math.abs(p.y-viewer.y)>2)continue;
    const dx=viewer.x-p.x,dz=viewer.z-p.z;
    if(dx*dx+dz*dz<25&&dx*Math.sin(p.heading)+dz*Math.cos(p.heading)>1){
      nearby('courier',p);return;
    }
  }
  const person=impacts.listenerNeighbor;
  if(!person||person.key===__mzLastSpeaker)return;
  const {p,female}=person;
  if(d9||riding){
    if(Math.abs(u9)>2)nearby(riding?'slow':female?'car':'look',p);
  }else nearby(female?'walk':'reply',p);
  if(__mzNextStreetVoice>now)__mzLastSpeaker=person.key;
}

function __mzInitV3() {
  __mzInitVoices();
  __mzShadow = groundShadow(__mzTHREE, __mzGlow, 1.46, 1.22, .62);
  __mzCarShadow = groundShadow(__mzTHREE, __mzGlow, 3.62, 6.65, .74);
  U.add(__mzShadow, __mzCarShadow);
  const vehicle = createVehicleDetails(__mzTHREE,F9,__mzLoadAsset,makePlateTexture,body=>{
    Cy.halfWidth=body.halfWidth;Cy.halfLength=body.halfLength;
  });
  __mzGame = __mzCreateGameplay({
    THREE: __mzTHREE, scene: U, getGroundY: K, places: e9, audio: __mzAudio, vehicle,
    missionRandom: __mzDomainRandom('delivery'),
    callbacks: { onOutfitChange: __mzSetOutfit },
    onWeatherChange(key, cfg) {
      const stage=['dawn','sunny','dusk','night'].indexOf(key);
      if(stage>=0&&stage!==day.stage){day.select(stage);if(H('districtTime'))__mzClockLabels();}
      p9 = cfg.nightFlag;
      hct(p9); r9(p9); T7(p9); U7(p9); zbt(p9); n9(p9);
      const sky = w7.material.uniforms;
      sky.dusk.value = cfg.duskVal;
      sky.nightSky.value = key === 'night' ? 1 : 0;
      sky.rainSky.value = key === 'rain' ? 1 : 0;
      y7.color.setHex(cfg.sunColor);
      const [sunX,sunZ,shade]=__mzSunStyles[key]??__mzSunStyles.sunny;
      __mzSunShade=shade;
      __mzSunOffset.set(sunX,cfg.sunY,sunZ).toArray(atmosphere.sun.value);
      y7.position.copy(y7.target.position).add(__mzSunOffset);
      y7.intensity = cfg.sunInt;
      sky.sunDirection.value.copy(__mzSunOffset).normalize();
      b7.color.setHex(cfg.hemiSky);
      b7.groundColor.setHex(cfg.hemiGround);
      b7.intensity = cfg.hemiInt;
      v7.toneMappingExposure = cfg.exposure;
      __mzU.wind.value = atmosphere.gust.value = cfg.wind;
      __mzU.dark.value = key === 'night' ? 1 : key === 'rain' ? .69 : key === 'dusk' ? .50 : 0;
      atmosphere.day.value=key==='night'?0:key==='rain'?.47:key==='sunny'?1:.62;
      __mzWetTarget = Number(cfg.rain);
      document.body.dataset.weather = key;
      gbt(key);
      __mzDistrict.setWeather(key);
      __mzNeighborhoods.setWeather(key);
      __mzRetail.setWeather(key);__mzMedia.setWeather(key);__mzRoadSigns.setNight(__mzU.dark.value);
      __mzSyncFog();
      v7.shadowMap.needsUpdate = true;
    },
  });
  __mzJournal = createJournal({
    THREE: __mzTHREE, scene: U, places: e9, ground: K, sites: __mzDistrict.sites, audio: __mzAudio,
    toast: __mzGame.showToast, glowTexture: __mzGlow,
    onCapture(){__mzBotanic.photograph(__mzBotanicPlayer());__mzDispatch?.photographed();},
    onSeasonRoute({season,stage}){
      __mzClimate.override=season;
      day.select(stage);
      if(__mzGame.weather!=='rain')__mzGame.setDaySky(day.sky);
      __mzClockLabels();
    },
    onOpen() { __mzDispatch?.close();__mzCloseDock('menu'); __mzCloseDock('map'); m9.clear(); },
  });
  __mzDispatch=cityDispatch({autoTo:__mzStartAuto,footNav:__mzFootNetwork,ctx:{T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},scene:U,car:F9,ground:K,glow:__mzGlow,
    nav:__mzNavigation,bikeNav:__mzBikeNavigation,playerRig:()=>P9.userData.mzRig,
    player:__mzDispatchPlayer,roadside:p=>__mzRoadside?.guide(p),busWork:()=>__mzBusDriver,toast:__mzGame.showToast,audio:__mzAudio,
    openCamera:()=>__mzGame.togglePhotoMode(true),onOpen(){__mzCloseDock('menu');__mzCloseDock('map');__mzJourney?.close();__mzJournal.setOpen(false);m9.clear();}});
  __mzBusDriver=busDriver({ctx:{T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},scene:U,ground:K,line:__mzBus.lines[0],
    clear:p=>__mzBusClear(p,0,null),enter:__mzEnterBusDriver,leave:__mzLeaveBusDriver,
    go(key){if(__mzTaxi?.aboard)return false;H('place').value=key;O9('bus-report');return true;},
    paid:__mzDispatch.finishBusRun,toast:__mzGame.showToast,chime:()=>__mzAudio.playDoorChime()});
  H('districtTime').onclick=()=>{day.select((day.stage+1)%4);if(__mzGame.weather!=='rain')__mzGame.setDaySky(day.sky);__mzClockLabels();};
  H('districtSeason').onclick=()=>{
    __mzClimate.override=__mzClimate.override===3?-1:__mzClimate.override+1;
    __mzClockLabels();
    __mzGame.showToast(__mzClimate.look.name+'季',__mzClimate.override<0?'自动换季 · 每七个游戏日更换':'已固定季节 · 再按可切换');
  };
  H('districtStyle').onclick=()=>{
    const d=__mzPrecinct(o9,s9);
    __mzGame.showToast('街区风格 · '+d.name,d.cue+' · 地图商铺可搜风格名');
  };
  H('districtLife').onclick=()=>{
    const q=__mzQuarter(o9,s9,__mzCity?.at(o9,s9)?.zone);
    const local=__mzOccasion(o9,s9,q.key,day.days,day.minute,__mzGame.weather==='rain');
    const event=__mzDetails?.nearby(o9,s9);
    __mzGame.showToast(__mzPrecinct(o9,s9).name+' · 今日 '+(__mzDetails?.badges().count??0)+' 枚街区印章',event?
     event.title+' · '+event.distance+' 米 · '+event.direction:local.title||'活动时段 07:00–14:00 / 16:00–21:00');
  };
  H('arenaDay').onclick=()=>{day.matchOverride=!day.match;__mzClockLabels();};
  __mzClockLabels();
  H('indoor-prompt').onclick = gxt;
  H('hail').onclick=__mzToggleHail;
  H('nearby-prompt').onclick = __mzCycleStreetChoice;
  __mzRadio=carRadio(()=>m9.clear());
  __mzTouch = setupTouch({ keys: m9, onRide: gxt, onView: __mzToggleCam, audio: __mzAudio });
  __mzSetupSouthCab();
  __mzJourney=busJourney(__mzBus,()=>E9?.trip,__mzGame.showToast,()=>{
    __mzCloseDock('menu');__mzCloseDock('map');__mzJournal.setOpen(false);m9.clear();
  });
  H('missionBtn').onclick = () => __mzGame.toggleMission(o9, s9);
  H('photo-exit').onclick = () => {
    __mzJournal.setOpen(false);
    __mzGame.togglePhotoMode(false);
  };
  for (const id of ['menu-toggle','map-toggle','travel-stop','touch-glance','guide-open']) {
    const trigger = H(id);
    // Mobile browsers can suppress the next synthetic click after a drag.
    // Complete an actual tap here, keeping native mouse and keyboard clicks.
    let tap=null;
    trigger.addEventListener('touchstart',e=>{tap=e.targetTouches.length===1?e.targetTouches[0]:null;},{passive:true});
    trigger.addEventListener('touchcancel',()=>{tap=null;});
    trigger.addEventListener('touchend',e=>{
      const start=tap;tap=null;
      const end=e.changedTouches[0];
      if(!start||!end||start.identifier!==end.identifier||!e.cancelable)return;
      e.preventDefault();
      if(Math.hypot(start.clientX-end.clientX,start.clientY-end.clientY)<12)trigger.click();
    },{passive:false});
  }
  for (const id of ['menu', 'map']) {
    const dock = H(id + '-dock');
    const trigger = H(id + '-toggle');
    trigger.onclick = () => {
      const open = dock.classList.toggle('open');
      trigger.setAttribute('aria-expanded', String(open));
      if (open) {
        m9.clear();
        H('stroll-quick').hidden=true;
        if(id==='menu')H('menu-panel').scrollTop=0;
        else G9=-Infinity;
        __mzCloseDock(id === 'menu' ? 'map' : 'menu');
        __mzJournal.setOpen(false);
        __mzJourney.close();
      }
    };
  }
  const go = H('go').onclick;
  H('go').onclick = () => { go(); __mzCloseDock('menu'); };
  const place = H('place');
  const selectedPlace = place.value;
  const byKey = new Map([...place.options].map(option => [option.value, option]));
  const shopPlaces = document.createElement('optgroup');
  shopPlaces.label = '沿街店铺';
  for (const key of ['mallShopWalk', 'mallSouthShops', 'oufengShopWalk', 'huadiLotusShops',
    'huadiFozhangShops', 'shijiaWestShops', 'huilinCommercial', 'lianhuaMarketFrontage']) {
    if (byKey.has(key)) shopPlaces.append(byKey.get(key));
  }
  shopPlaces.append(new Option(__mzSamsNorth.label,'samsNorthPlaza'));
  const gardens = document.createElement('optgroup');
  gardens.label = '小区生活';
  for(const key of Object.keys(__mzNeighborhoods.spots)){
    const s=__mzNeighborhoods.sites[Number(key.slice(9))];
    gardens.append(new Option(s.name+(s.signal?' · 信号过街':' · 邻里花园'),key));
  }
  const landmarks=document.createElement('optgroup');landmarks.label='街区细节漫步';
  const swanPlaces=document.createElement('optgroup');swanPlaces.label='天鹅湖与政务区';
  for(const [key,spot] of Object.entries(__mzSwan.poses))swanPlaces.append(new Option(spot.label,key));
  const culturePlaces=document.createElement('optgroup');culturePlaces.label='安徽文化博物园';
  for(const [key,spot] of Object.entries(__mzCulture.views))culturePlaces.append(new Option(spot.label,key));
  const hechaiPlaces=document.createElement('optgroup');hechaiPlaces.label='合柴1972文创园';
  for(const key of ['hechaiNorthPortal','hechaiRound','hechaiChimney','hechaiStarLawn','hechaiEastwalk','hechaiEastwalkDeck','hechaiNeighborCourt']){
    const option=[...place.options].find(o=>o.value===key);if(option)hechaiPlaces.append(option);
  }
  const feicuiPlaces=document.createElement('optgroup');feicuiPlaces.label='翡翠湖与环翠路';
  for(const [key,spot] of Object.entries(__mzFeicui.views))feicuiPlaces.append(new Option(spot.label,key));
  const qingyuanPlaces=document.createElement('optgroup');qingyuanPlaces.label='安徽大学磬苑校区';
  for(const [key,spot] of Object.entries(__mzQingyuan.views))qingyuanPlaces.append(new Option(spot.label,key));
  const nanyanPlaces=document.createElement('optgroup');nanyanPlaces.label='南艳湖与李宁体育园';
  for(const [key,spot] of Object.entries(__mzNanyan.views))nanyanPlaces.append(new Option(spot.label,key));
  const binhuPlaces=document.createElement('optgroup');binhuPlaces.label='滨湖新区 · 地铁 7 号线';
  for(const [key,name] of metroInfillSurface())binhuPlaces.append(new Option(name+'站（非真实口号） · 游戏示意入口',key));
  const luogangPlaces=document.createElement('optgroup');luogangPlaces.label='骆岗公园与原机场';
  for(const [key,spot] of Object.entries(__mzLuogang.views))luogangPlaces.append(new Option(spot.label,key));
  const regionalPlaces=[];
  for(const [id,name] of [['rail','高铁、普铁与货场'],['port','港口、码头与水上交通'],['park','公园、乐园与湖岛']]){
    const row=document.createElement('optgroup');row.label=name;
    for(const [key,spot] of Object.entries(__mzRegional.views))if(id===spot.group)row.append(new Option(spot.label,key));
    if(row.children.length)regionalPlaces.push(row);
  }
  const southPlaces=document.createElement('optgroup');southPlaces.label='合肥南站与望湖片区';
  for(const [key,spot] of Object.entries(__mzSouth.views))southPlaces.append(new Option(spot.label,key));
  const leijiePlaces=document.createElement('optgroup');leijiePlaces.label='罍街夜市与绿廊';
  for(const [key,spot] of Object.entries(__mzLeijie.views))leijiePlaces.append(new Option(spot.label,key));
  const dashuPlaces=document.createElement('optgroup');dashuPlaces.label='大蜀山国家森林公园';
  for(const [key,spot] of Object.entries(__mzDashu.views))dashuPlaces.append(new Option(spot.label,key));
  const zooPlaces=document.createElement('optgroup');zooPlaces.label='合肥野生动物园';
  for(const [key,spot] of Object.entries(__mzZoo.views))zooPlaces.append(new Option(spot.label,key));
  const botanicPlaces=document.createElement('optgroup');botanicPlaces.label='合肥植物园与董铺水库';
  for(const [key,spot] of Object.entries(__mzBotanic.views))botanicPlaces.append(new Option(spot.label,key));
  const poolPlaces=document.createElement('optgroup');poolPlaces.label='金色池塘与 2002 路';
  for(const [key,spot] of Object.entries(__mzPool.views))poolPlaces.append(new Option(spot.label,key));
  const oldPlaces=document.createElement('optgroup');oldPlaces.label='淮河路步行街与逍遥津';
  for(const [key,spot] of Object.entries(__mzOldTown.views))oldPlaces.append(new Option(spot.label,key));
  const oldMetro=document.createElement('optgroup');oldMetro.label='合肥南站至大东门 · 地铁 1 号线';
  for(const [key,spot] of Object.entries(__mzOldMetro.views))oldMetro.append(new Option(spot.label,key));
  const westMetroPlaces=document.createElement('optgroup');westMetroPlaces.label='长江西路 · 地铁 2 号线';
  for(const [key,spot] of Object.entries(__mzBotanicTransit.views))westMetroPlaces.append(new Option(spot.label,key));
  const taxiPlaces=document.createElement('optgroup');taxiPlaces.label='出租车候车点';
  for(const site of __mzPrepareTaxi())taxiPlaces.append(new Option(site.name,site.key));
  const roadsidePlaces=document.createElement('optgroup');roadsidePlaces.label='街头救援';
  for(const site of __mzPrepareRoadside()){
    const key='roadside-'+site.id,{arrival,owner}=site;
    e9[key]=[arrival.x,arrival.z,Math.atan2(owner.x-arrival.x,owner.z-arrival.z)];
    roadsidePlaces.append(new Option(site.name,key));
  }
  const courierPlaces=document.createElement('optgroup');courierPlaces.label='骑手配送';
  for(const shift of courierShifts) courierPlaces.append(new Option(courierSites[shift.from].name+' · 取餐点','courier-station-'+shift.key));
  const residential=document.createElement('optgroup');residential.label='华地润园 · 楼栋与中庭';
  for(const s of __mzLandmarks.sites){
    const option=new Option(s.name,s.key);
    if(s.key==='arenaHallDoor')option.dataset.alias='奥体中心体育馆 奥体中心综合体育馆 奥体综合体育馆';
    (s.key.startsWith('runyuan')?residential:landmarks).append(option);
    if(s.key==='runyuanDoor2')residential.append(new Option('华地润园 · 3 栋北门（201 室）',runyuanEntry.key));
  }
  for(const s of __mzGaragePortals)landmarks.append(new Option(s.name+" · 地下车库取票口",s.key));
  for(const s of __mzBus.tour){
    const group=s.key.startsWith('swanBus')?swanPlaces:s.key.startsWith('qingyuanBus')?qingyuanPlaces:
      s.key.startsWith('luogangBus')?luogangPlaces:s.key.startsWith('poolBus')?poolPlaces:
      s.key.startsWith('dashuBus')?dashuPlaces:landmarks;
    group.append(new Option(s.name,s.key));
  }
  const racing=document.createElement('optgroup');racing.label='道路计时赛';
  for(const course of __mzDispatch.raceListings()){
    e9[course.key]=[course.start.x,course.start.z,course.start.yaw];
    racing.append(new Option(course.name+' · '+course.start.name,course.key));
  }
  const cycles=document.createElement('optgroup');cycles.label='共享单车与电瓶车';
  for(const hub of __mzCycles.hubs)cycles.append(new Option(hub.name+' · 停车区',hub.key));
  place.options[0].after(residential,landmarks,cycles,gardens,shopPlaces);
  const gymHall=new Option('合肥体育中心综合体育馆 · 篮球训练场','olympicHallInside');
  gymHall.dataset.alias='奥体中心体育馆 奥体中心综合体育馆 奥体综合体育馆';landmarks.append(gymHall);
  const screens=document.createElement('optgroup');screens.label='街头广告';
  const walkBall=new H9.Ball(.45);
  function walkable(x,z){return Math.abs(Il(x,z,0))<.45&&!B9.intersectionWithShape({x,y:1,z},{x:0,y:0,z:0,w:1},walkBall);}
  const targets=[['mediaMallScreen','正大广场 · 商业广告屏','商业电子屏','mallShopWalk'],['mediaStreetBox','街头广告 · 双面灯箱','双面灯箱','oufengShopWalk'],['mediaPosterColumn','街头广告 · 三面海报柱','海报柱','metro']];
  for(const [key,label,form,near] of targets){
    const [px,pz]=e9[near];
    const matches=__mzMedia.sites.filter(p=>p.form===form).sort((a,b)=>Math.hypot(a.x-px,a.z-pz)-Math.hypot(b.x-px,b.z-pz));
    for(const p of matches){
      const viewYaw=p.yaw+(form==='海报柱'?.95:0),dist=form==='商业电子屏'?12.8:4.7;
      const dx=Math.sin(viewYaw),dz=Math.cos(viewYaw),x=p.x+dist*dx,z=p.z+dist*dz;
      if(!walkable(x,z)||!walkable(x-dx*.7,z-dz*.7)||!walkable(x-dx*dist*.42,z-dz*dist*.42))continue;
      e9[key]=[x,z,viewYaw+Math.PI];__mzMediaViews[key]={p,pitch:Math.atan2(p.y-K(x,z)-1.48,dist)};
      screens.append(new Option(label,key));break;
    }
  }
  e9.stadiumGateNW=[-19.6,-2017.0,.26];
  Object.assign(e9,hechaiEntries);
  __mzDoors=venueDoors(__mzTHREE,U,{...e9,...__mzOldTown.entryPlaces},__mzRetail.shops,K,__mzNeighborhoods.materials,__mzDoorClear,
    (x,z,level)=>__mzDoorClear(x,z,level)&&__mzFurniture.sites.every(p=>Math.hypot(x-p[0],z-p[1])>3.13));
  __mzAquatics=aquaticsApproach({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},U,K,__mzDoors,__mzDoorClear);
  __mzStadiumApproach=stadiumApproach({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},U,K,__mzDoors,e9,__mzWalkLayout,__mzRoadSigns,__mzDoorClear);
  for(const {key,title} of __mzStadiumApproach.markers)if(key)swanPlaces.append(new Option(title+' · 奥体步行路线',key));
  __mzHechai=hechaiWalk({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},U,K,__mzDoors,e9,ZZe,__mzDoorClear);
  for(const {key,title} of __mzHechai.anchors)hechaiPlaces.append(new Option(title,key));
  const venuesGroup=document.createElement('optgroup');venuesGroup.label='可进入的场馆和店铺';
  for(const entry of [...__mzDoors.gates,...__mzDoors.examples]){
    const key=entry.shop?'visit-'+entry.key:entry.key;
    e9[key]=__mzDoors.destinations.get(key);
    const group=key==='visit-runyuanStudy'?residential:key.startsWith('visit-qingyuan')?qingyuanPlaces:key.startsWith('visit-culture')?culturePlaces:key.startsWith('visit-hechai')?hechaiPlaces:key.startsWith('visit-nanyan')?nanyanPlaces:key.startsWith('visit-luogang')?luogangPlaces:key.startsWith('visit-south')?southPlaces:key.startsWith('visit-oldTown')?oldPlaces:venuesGroup;
    const option=new Option(entry.name+(entry.kind==='okk'?' · 改造方案入口':entry.simulated?' · 游戏展厅入口':' · 步行入口'),key);
    if(key==='visit-luogangTerminalDoor')option.dataset.alias='骆岗机场候机大厅 合肥城市建设馆 航空科普馆';
    if(key==='visit-stadiumGateNW')option.dataset.alias='西北检票口';
    group.append(option);
  }
  const oldShops=__mzDoors.shops.filter(p=>p.x>5850&&p.x<6700&&p.z< -9447&&p.z> -9690);
  for(const s of oldShops.filter((s,i)=>i%6===0).slice(0,6)){
    const key='visit-'+s.key;e9[key]=s.arrival;oldPlaces.append(new Option(s.name+' · 沿街门店',key));
  }
  const districtShowcases=new Set();
  for(const entry of __mzDoors.shops){
    const {district,themeId}=entry.shop;
    const group=district==='leijie'?leijiePlaces:district==='huaihe'?oldPlaces:null;
    const key='visit-'+entry.key,signature=district+'-'+themeId;
    if(!group||e9[key]||districtShowcases.has(signature)||
      __mzFurniture.sites.some(p=>Math.hypot(p[0]-entry.arrival[0],p[1]-entry.arrival[1])<=3.13))continue;
    districtShowcases.add(signature);
    e9[key]=entry.arrival;group.append(new Option(entry.name+' · 沿街门店',key));
  }
  const stallsGroup=document.createElement('optgroup');stallsGroup.label='街头摊贩';
  for(const {site:r,key,name} of __mzMarkets.views){
    for(const side of [-.86,.86,0]){const dist=2.04,x=r.x+Math.sin(r.yaw)*dist+Math.cos(r.yaw)*side,z=r.z+Math.cos(r.yaw)*dist-Math.sin(r.yaw)*side;
      if(!__mzDoorClear(x,z,0)||__mzFurniture.sites.some(p=>Math.hypot(x-p[0],z-p[1])<3.04))continue;e9[key]=[x,z,Math.atan2(r.x-x,r.z-z)];stallsGroup.append(new Option(name+' · 街头摊位',key));break;}
  }
  const signsGroup=document.createElement('optgroup');signsGroup.label='街道路牌';
  for(const kind of [0,1,2,3,4,5,6,7]){
    const sites=__mzRoadSigns.sites.filter(s=>s[3]===kind).sort((a,b)=>Math.hypot(a[0],a[1])-Math.hypot(b[0],b[1]));
    for(const [px,pz,yaw] of sites){const dist=5.3,x=px+Math.sin(yaw)*dist,z=pz+Math.cos(yaw)*dist;
      if(!__mzDoorClear(x,z,0)||__mzFurniture.sites.some(p=>Math.hypot(x-p[0],z-p[1])<=3.1))continue;
      const key='roadSignSpot'+kind;e9[key]=[x,z,yaw+Math.PI];signsGroup.append(new Option('街道路牌 · '+__mzRoadSigns.labels[kind],key));break;}
  }
  for(const tour of __mzRoadSigns.tours){
    for(const a of tour.arms){
      const [x,z]=a.at(a.reach+1.25,17),[targetX,targetZ]=a.at(0,-5.5);
      if(!__mzDoorClear(x,z,0)||__mzFurniture.sites.some(p=>Math.hypot(p[0]-x,p[1]-z)<2))continue;
      e9[tour.key]=[x,z,Math.atan2(targetX-x,targetZ-z)];
      signsGroup.append(new Option('信号路口 · '+tour.name,tour.key));break;
    }
  }
  const civicGroup=document.createElement('optgroup');civicGroup.label='城市生活';
  const clearCivic=(x,z)=>__mzDoorClear(x,z,0)&&!__mzDoors.local(x,z,0)&&
    __mzFurniture.sites.every(p=>Math.hypot(p[0]-x,p[1]-z)>3.13)&&__mzMarkets.rows.every(p=>Math.hypot(p.x-x,p.z-z)>3.14);
  for(const [key,{p,arrival}] of __mzCivic.destinations(clearCivic)){
    e9[key]=arrival;civicGroup.append(new Option(p.spec[1],key));
  }
  const townGroup=document.createElement('optgroup');townGroup.label='街区地标';
  const lifeGroup=document.createElement('optgroup');lifeGroup.label='骑手与街坊';
  for(const [key,view] of __mzTown.destinations((x,z)=>clearCivic(x,z)&&!__mzCivic.closest(x,z),(x,z)=>__mzDoorClear(x,z,0))){
    e9[key]=view.arrival;(view.group==='mark'?townGroup:lifeGroup).append(new Option(view.label,key));
  }
  const {features,roadDetails,footEdges}=__mzWalkLayout;
  function registerFixture(x,z,w,d,h,level=0,yaw=0){
    const shape=H9.ColliderDesc.cuboid(w,h*.5,d).setTranslation(x,level+h*.5,z);
    if(yaw)shape.setRotation({x:0,y:Math.sin(yaw*.5),z:0,w:Math.cos(yaw*.5)});
    const radius=Math.hypot(w,d);
    B9.createCollider(shape,[x-radius,level,z-radius,x+radius,level+h,z+radius]);
  }
  const arrivals=[...Object.values(e9),...__mzDoors.shops.map(door=>door.arrival)].filter(p=>!p[3]||Math.abs(p[3])<.65);
  // Target the rendered pedestrian band instead of crossing the cycle
  // track to a generic kerb anchor. Only the walkway planner sees these
  // short guides; they do not modify the road graph or add real exits.
  const footSites=[],binhuGuides=[];
  for(const [key,name,street] of metroInfillSurface()){
    const pose=e9[key],[x,z,yaw]=pose,s=Math.sin(yaw),c=Math.cos(yaw);
    const strip=[-5,5].map(t=>[x-7.01*s+t*c,z-7.01*c-t*s]);
    binhuGuides.push(['road',key+'-guide',street+'人行道','footway',0,strip]);
    footSites.push({key,kind:'transit',name:name+'站（示意）',pose,metro:true,priority:true});
  }
  __mzWalkLinks=pedestrianLinks({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson,
    streetActor:(seed,localPose)=>ip({staff:seed,streetSlot:true,localPose},false,'adult'),
    schoolActor:({design,age},localPose)=>ip({catalogue:design,age,localPose},false,'campusWalker'),camera:_7},
    U,features.concat(binhuGuides),roadDetails,footEdges,footSites.concat(pedestrianLinkSites(e9,__mzDoors,__mzBus.tour)),{
      ground:K,
      huaiheWalk:__mzOldTown.publicWalk,
      open:(x,z)=>cityBounds(x,z,.48)&&footEdges.free(x,z,.12)&&!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0),
      fixtureClear(x,z,radius){
        if(__mzNavigation.nearby({x,z},s=>String(s.way).startsWith('yard-'),null,1)[0]?.gap<radius+2.7)return false;
        if(arrivals.some(([X,Z])=>(x-X)**2+(z-Z)**2<(radius+.62)**2))return false;
        return __mzStreetLife.paths.every(p=>{
          const dx=x-p.x,dz=z-p.z,clearance=radius+1.02;
          if(Math.abs(dx)>p.half+clearance||Math.abs(dz)>p.half+clearance)return true;
          const step=dx*p.sin+dz*p.cos,closest=Math.max(-p.half,Math.min(p.half,step));
          return (dx-p.sin*closest)**2+(dz-p.cos*closest)**2>=clearance**2;
        });
      },
      solid:registerFixture,
    });
  const driveways=laneReservations();
  __mzCampusRoads?.reserve(driveways);
  __mzReserveCycleBays(driveways);
  const sceneryLanes=__mzReserveLanes();
  __mzGardens=roadGardens(__mzTHREE,U,footEdges,features,arrivals.concat(__mzBus.tour.map(stop=>stop.spawn)),__mzAtlas.waterAt,K,__mzTrees(),__mzU.dark,sceneryLanes,__mzRoadSigns.obscures,[__mzOldTown.parkWalk]);
  __mzSections=streetSections(__mzTHREE,U,K,footEdges,__mzGardens.plan,(x,z)=>__mzAtlas.waterAt(x,z)||__mzFill.blocked(x,z,0,false),__mzTrees(),driveways,__mzCycles.sites,__mzFill.districts.walks.concat(__mzFill.outer?.walks??[]),
    (x,z)=>__mzDoorClear(x,z,0)&&!__mzGardens.blocks({x,z,heading:0,...walkingBody},0));
  __mzDetails=streetDetails({T:__mzTHREE,world:U,materials:__mzNeighborhoods.materials,ground:K,
    person:__mzPerson,city:__mzCity,layout:footEdges,plan:__mzGardens.plan,trees:__mzTrees(),
    clear:(x,z)=>cityBounds(x,z,1)&&__mzDoorClear(x,z,0),water:__mzAtlas.waterAt,obscures:__mzRoadSigns.obscures,
    streetscape:new URLSearchParams(location.search).get('streetscape')==='sample'?'sample':'all'});
  // The lake was planned before Rapier existed. Resolve the two optional
  // signs against the live scene and register their legs in the live world.
  __mzSwan.installShelterSigns(registerFixture,(x,z)=>footEdges.free(x,z,.38)&&__mzDoorClear(x,z,0));
  // These are passive, ground-level menu arrivals on the existing street.
  // Add them after reserving furniture and paving so they don't cut holes.
  for(const [key,{label,pose}] of Object.entries(__mzOldTown.publicWalk.entries((x,z)=>
    footEdges.free(x,z,.12)&&!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0)))){
    e9[key]=pose;
    oldPlaces.insertBefore(new Option(label,key),oldPlaces.querySelector('[value=oldTownStreet]'));
  }
  __mzNavigation.setTraffic(__mzCity);
  const flightPlan=__mzLuogang.airfield.plan;
  function airportLoad(t){
    let demand=.19;
    for(const slot of flightPlan.movements){
      const state=flightPlan.state(slot,t);
      if(state.stage==='下客')return .71;
      if(state.boarding)demand=.42;
    }
    return demand;
  }
  for(const [kind,id,radius] of [['rail','southNorthSquare',730],['airport','luogangTerminalDoor',685],['stadium','arenaHallDoor',830]]){
    const pos=e9[id];if(pos)__mzCity.addHub(kind,pos[0],pos[1],radius,kind==='airport'?airportLoad:null);
  }
  for(const site of __mzRegional.sites){
    if(!site.door)continue;
    const [x,z]=site.door;
    if(site.group==='rail'){
      if(site.kind==='freight')__mzCity.addHub('freight',x,z,445);
      else __mzCity.addHub('rail',x,z,site.major?660:371,t=>site.track.shift(t).door>.1?(site.major?.66:.37):.12);
    }else if(site.group==='port')__mzCity.addHub(site.ship?'freight':'dock',x,z,site.ship?570:265);
  }
  __mzWalkLayout=null;
  const approachGroup=document.createElement('optgroup');approachGroup.label='步行连接';
  __mzLotusLanding=lotusLanding(__mzTHREE,__mzNeighborhoods.materials,U,K,__mzRoadSigns.junctions.sites,
    (x,z)=>footEdges.free(x,z,.18)&&cityBounds(x,z,1)&&__mzDoorClear(x,z,0)&&!__mzAtlas.waterAt(x,z),nhe);
  if(__mzLotusLanding){
    e9.lotusWalkCrossing=__mzLotusLanding.spawn;
    approachGroup.append(new Option('繁华大道 × 莲花路 · 游戏过街等候区','lotusWalkCrossing'));
  }
  // Use the two tactile approaches already surveyed in the game's west
  // crossing geometry. Expose the connection only if the ground-level strip
  // is clear. This is an in-game guide, not a new crossing or mall entrance.
  const [crossX,crossZ]=r0(-202.62,10.2),[mallX,mallZ]=r0(-203.32,-12.5);
  const crossLength=Math.hypot(mallX-crossX,mallZ-crossZ);
  const crossDx=(mallX-crossX)/crossLength,crossDz=(mallZ-crossZ)/crossLength;
  const crossSamples=Math.ceil(crossLength/.5);
  if(Array.from({length:crossSamples+1},(_,i)=>i/crossSamples).every(t=>[-.45,0,.45].every(side=>{
    const x=crossX+(mallX-crossX)*t+crossDz*side,z=crossZ+(mallZ-crossZ)*t-crossDx*side;
    return __mzDoorClear(x,z,0)&&!__mzAtlas.waterAt(x,z);
  }))){
    e9.oufengMallFront=[mallX,mallZ,Math.atan2(crossDx,crossDz)];
    approachGroup.append(new Option('欧风北街 · 正大广场南侧前坪（游戏步行线）','oufengMallFront'));
    // The existing stone apron covers the end of an older motor link in this
    // area. Keep that brief shared approach explicit; the long leg stays off
    // the motor network. Reuse the original door trigger, not a new doorway.
    const gate=Hbt.find(door=>door.number===1);
    if(gate){
      const turn=r0(-197,-24.2),door=gate.at(5.4);
      const from=[mallX,mallZ];
      const usable=(start,end,shared=false)=>{
        const [dx,dz]=[end[0]-start[0],end[1]-start[1]],count=Math.ceil(Math.hypot(dx,dz)/.45);
        for(let i=0;i<=count;i++){
          const x=start[0]+dx*i/count,z=start[1]+dz*i/count;
          if(!__mzDoorClear(x,z,0)||__mzAtlas.waterAt(x,z)||shared&&!insideZhengdaPaving(rrt[0],x,z))return false;
          if(footEdges.around(x,z).some(segment=>segment.road&&(!shared||segment.road.id!=='325126419')&&
            footEdges.distance(segment,x,z)<segment.road.width/2))return false;
        }
        return true;
      };
      if(usable(from,turn,true)&&usable(turn,door)){
        e9.zhengdaSouthPaving=[...turn,Math.atan2(door[0]-turn[0],door[1]-turn[1])];
        e9.zhengdaGateOneApron=[...door,gate.yaw+Math.PI];
      }
    }
  }
  const regionalWaterAt=__mzStreetLife.makeRegionalWater(__mzFill.regional.water);
  const walkSurface=(x,z)=>__mzTerrain(x,z)===surfaces.walk,zoneAt=(x,z)=>__mzCity.at(x,z)?.zone;
  // Two game-only pedestrian bands on the existing CUA Jingkai stone court.
  // Keep the planted infields and all arrivals clear; no map/road/animal entry.
  const campusArrivals=arrivals.filter(([x,z])=>(x>609&&x<740&&z>1975&&z<2098)||
    (x>-2290&&x<-2220&&z>1385&&z<1440));
  const campusPaving={ring:yst,excluded:[bst,u4],name:'安城院经开校区',source:'plaza',verifiedPaving:true,campus:true};
  const [cuaX,cuaZ]=Cst;
  const gardenArrivals=arrivals.filter(([x,z])=>x>-2835&&x<-2763&&z>150&&z<181);
  const gardenPaving={ring:h6e,excluded:vQ,lift:.091+.013,
    name:'翡翠公园 · 湖东接岸园路',source:'plaza',verifiedPaving:true,campus:true};
  const schoolArrivals=arrivals.filter(([x,z])=>x>-1480&&x<-1425&&z>1270&&z<1325);
  const schoolPaving={ring:fut[1],excluded:hut,lift:.077+.013,
    name:'肥西经开区中心学校本部 · 楼间广场',source:'plaza',verifiedPaving:true,campus:true};
  const greenwayArrivals=arrivals.filter(([x,z])=>x>91&&x<115&&z>-2261&&z<-2228);
  const publishingArrivals=arrivals.filter(([x,z])=>x>1440&&x<1483&&z>208&&z<227);
  const publishingPaving={ring:f3,excluded:p3,lift:.151+.013,
    name:'新闻出版学院图书馆 · 南拱廊',source:'plaza',verifiedPaving:true,campus:true};
  const yinhe=__mzRegional.sites.find(s=>s.key==='parkHub378664332'&&s.r===15.8&&s.door);
  let yinheVisits;
  if(yinhe){
    // One visitor on the original south wooden spoke. Leave the other spokes,
    // the north entrance / seat and the planting at the far end alone.
    const {x,z,door}=yinhe,{width,top}=parkNorthWalk(yinhe.r),h=width*.5;
    const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
    const paving={name:yinhe.name,source:'park',verifiedPaving:true,campus:true,excluded:[],
      members:1,floorY:K(x,z)+top+.013};
    yinheVisits={bounds:[x,z,x,z+7.72],enter:20,exit:27,perBand:1,nightCap:1,
      level:()=>!!yinhe.node?.visible&&Math.abs(a9)<.66&&!__mzHitch&&!__mzTaxi?.aboard&&!__mzBus?.aboard,
      clear:(a,b)=>(a-door[0])**2+(b-door[1])**2>=4.1**2&&!__mzBodyHit(a,b,0,0,walkingBody),
      bands:[
        {...paving,id:'yinhe-south-spoke',a:[x,z+.72],b:[x,z+7.72],ring:rect(x-h,z,x+h,z+8.1),staff:[5],firstPose:31800},
      ],
    };
  }
  __mzWalkLinks.startFootfall(e9,{sections:__mzSections,zoneAt,walkSurface,waterAt:regionalWaterAt,minute:()=>day.minute,
    yinhe:yinheVisits,
    pavedSites:__mzSouth.pavedSites,
    clearStreet:(x,z)=>!sceneryLanes.occupied(x,z,1,0,.5,.5),
    campusClear:(x,z)=>campusArrivals.every(([X,Z])=>(x-X)**2+(z-Z)**2>=3.2**2),
    // An independent local quota on the original garden paving. Neither the
    // ordinary footfall shortlist nor the shared wildlife/path index grows.
    garden:{
      bounds:[-2817,162,-2778,165.5],enter:24,exit:32,perBand:3,
      level:()=>Math.abs(a9)<.66&&!__mzHitch&&!__mzTaxi?.aboard&&!__mzBus?.aboard,
      clear:(x,z)=>gardenArrivals.every(([X,Z])=>(x-X)**2+(z-Z)**2>=3.2**2),
      bands:[
        {...gardenPaving,id:'feicui-pier-west',a:[-2817,165.5],b:[-2795,165.5],staff:[3,6,8],firstPose:31000},
        {...gardenPaving,id:'feicui-pier-east',a:[-2791,162],b:[-2778,162],staff:[10,15,12],firstPose:31003},
      ],
    },
    // Two existing stone bands at the main school (not the east campus).
    // The four profiles are anonymous catalogue models, not real students.
    school:{
      bounds:[-1469.09,1286.80,-1436.44,1307.16],enter:24,exit:32,perBand:2,
      level:()=>Math.abs(a9)<.66&&!__mzHitch&&!__mzTaxi?.aboard&&!__mzBus?.aboard,
      clear:(x,z)=>schoolArrivals.every(([X,Z])=>(x-X)**2+(z-Z)**2>=3.2**2)&&
        !__mzBodyHit(x,z,0,0,walkingBody),
      bands:[
        {...schoolPaving,id:'feixi-main-yard-near',a:[-1469.09,1286.80],b:[-1451.13,1288.07],firstPose:31200,
          profiles:[{design:6,age:'child'},{design:7,age:'child'}]},
        {...schoolPaving,id:'feixi-main-yard-far',a:[-1448.41,1306.31],b:[-1436.44,1307.16],firstPose:31203,
          profiles:[{design:14,age:'teen'},{design:25,age:'adult'}]},
      ],
    },
    // The original east garden path, not the park's road-side entrance.
    // Local walkers use the shared resident models and never borrow old seats.
    greenway:{
      bounds:[101.35,-2249.76,102.53,-2237.82],enter:24,exit:32,perBand:3,
      level:()=>Math.abs(a9)<.66&&!__mzHitch&&!__mzTaxi?.aboard&&!__mzBus?.aboard,
      clear:(x,z)=>greenwayArrivals.every(([X,Z])=>(x-X)**2+(z-Z)**2>=3.2**2)&&
        !__mzBodyHit(x,z,0,0,walkingBody),
      bands:[{id:'greenway-east-walk',source:'plaza',verifiedPaving:true,campus:true,
        name:'绿轴公园 · 南广场东侧园路',ring:C1e,excluded:[w1e],lift:.115+.013,
        a:[102.53,-2237.82],b:[101.35,-2249.76],staff:[11,14,4],firstPose:31400}],
    },
    // The southern arcade's two existing pavement bands keep the west
    // library door and the return walk clear. These are fictional adults.
    publishing:{
      bounds:[1462,216.4,1476.9,219.2],enter:24,exit:32,perBand:2,nightCap:1,
      level:()=>Math.abs(a9)<.66&&!__mzHitch&&!__mzTaxi?.aboard&&!__mzBus?.aboard,
      clear:(x,z)=>publishingArrivals.every(([X,Z])=>(x-X)**2+(z-Z)**2>=3.2**2)&&
        !__mzBodyHit(x,z,0,0,walkingBody),
      bands:[
        {...publishingPaving,id:'publishing-arcade-north',a:[1462,216.4],b:[1476.9,216.4],staff:[8,17],firstPose:31600},
        {...publishingPaving,id:'publishing-arcade-south',a:[1462,219.2],b:[1476.9,219.2],staff:[14,13],firstPose:31603},
      ],
    },
    // Only the ordinary ground-level walker on the original south forecourt.
    campusPriorityAt:(x,z)=>(x-cuaX)**2+(z-cuaZ)**2<=25**2&&__mzAccessOnFoot()&&!
      __mzGame?.photoMode&&Y(yst,x,z)&&!Y(bst,x,z)&&!Y(u4,x,z),
    campusBeats:[
      {...campusPaving,id:'cua-jingkai-south',slot:7,priority:true,a:[633.5,2050.9],b:[670.7,2050.9]},
      {...campusPaving,id:'cua-jingkai-arc',slot:13,a:[666.9,2001.4],b:[719,2001.4]},
      // Only the original west-shore paving, not the radial approach seam.
      // These idle slots are separate from both existing CUA bands; no lending.
      {id:'hfut-liren-west-shore',slot:3,a:[-2236,1410],b:[-2239.4,1420.46],lift:.087+.013,
        ring:R8e,excluded:[],name:'翡翠湖 · 励人湖西岸',source:'plaza',verifiedPaving:true,campus:true}
    ]});
  __mzStreetLife.startCityAnimals({features,roadDetails,sections:__mzSections,links:__mzWalkLinks.links,index:__mzWalkLinks.footfall.walkIndex,
    places:e9,parks:__mzRegional.sites,pigeonFactory:__mzLandmarks.createCityPigeons,regionalWaterAt,walkSurface,zone:zoneAt,open:(x,z)=>cityBounds(x,z,.55)&&footEdges.free(x,z,.35)&&!sceneryLanes.occupied(x,z,1,0,.42,.42)&&!__mzAtlas.waterAt(x,z)&&__mzDoorClear(x,z,0)});
  for(const link of __mzWalkLinks.links.filter(link=>link.priority)){
    const key='walk-link-'+link.key,[x,z,yaw]=link.path.at(link.path.length-.19);
    e9[key]=[x,z,yaw+Math.PI];approachGroup.append(new Option(link.name+' · 步行连接',key));
  }
  place.options[0].after(lifeGroup,townGroup,civicGroup,venuesGroup,stallsGroup,signsGroup,screens,approachGroup);
  const motorGroup=document.createElement('optgroup');motorGroup.label='驻车与养护';
  for(const site of facilities){
    const key='motorPool-'+site.id;e9[key]=[site.x,site.z,site.yaw];
    motorGroup.append(new Option(site.name,key));
  }
  for(const [i,site] of __mzDetails.plan.forecourts.entries()){
    const key='hefei-forecourt-'+i,u=6.65,v=9.5,cs=Math.cos(site.yaw),sn=Math.sin(site.yaw);
    e9[key]=[site.x+cs*u+sn*v,site.z-sn*u+cs*v,site.yaw+Math.PI+Math.atan2(u,v)];
    motorGroup.append(new Option((i===0?'明珠片区':site.street||'第 '+(i+1)+' 处')+' · 路边服务站（游戏点位）',key));
  }
  const streets=document.createElement('optgroup');streets.label='合肥街巷';
  __mzFill.sites.forEach(([x,z,yaw,name],i)=>{
    const key='infillStreet'+i;
    e9[key]=[x,z,yaw];streets.append(new Option(name+' · 街边',key));
  });
  // A verified walking viewpoint, not a station entrance, drop-off or curb cut.
  // It enters the location picker only after the street and doorway plans are sealed.
  const northYardSite=__mzRegional.sites.find(s=>s.northShunt);
  if(northYardSite){
    const [x,z]=northYardSite.at(-64,31.5),yaw=Math.atan2(-Math.cos(northYardSite.yaw),Math.sin(northYardSite.yaw));
    if(__mzDoorClear(x,z,0)){
      e9.northFreightView=[x,z,yaw];
      regionalPlaces[0].append(new Option('合肥北站 · 公共侧看货场调车（游戏模拟）','northFreightView'));
    }
  }
  place.append(streets,feicuiPlaces,qingyuanPlaces,swanPlaces,culturePlaces,hechaiPlaces,nanyanPlaces,binhuPlaces,luogangPlaces,southPlaces,...regionalPlaces,leijiePlaces,oldPlaces,oldMetro,dashuPlaces,zooPlaces,botanicPlaces,poolPlaces,westMetroPlaces,taxiPlaces,roadsidePlaces,courierPlaces,racing,motorGroup);place.value=selectedPlace;
  if(__mzDispatch.state.parked){d9=false;__mzArriveMotorPool('motorPool-home');}
  const fun=document.createElement('optgroup');fun.label='玩具与小家';
  fun.append(new Option('正大广场 1F · 绿光派对玩具店','greenParty'),new Option('华地润园 · 3 栋 201 家中','greenHome'));
  place.append(fun);
  __mzParty=partyMenu({dispatch:__mzDispatch,
    prepare(){__mzCloseDock('menu');__mzCloseDock('map');__mzStopAuto();m9.clear();},
    travel(key){place.value=key;H('go').click();},
  });
  H('toy-bag').onclick=()=>__mzParty.open('bag');
  __mzInitAccess(place);
  __mzStations=stationSystem(__mzTHREE,U,__mzNeighborhoods.materials,K,Pge,__mzPortals,place,__mzCycles,__mzBus.tour,
    (x,z,w,d,h,yaw)=>{
      const shape=H9.ColliderDesc.cuboid(w,h*.5,d).setTranslation(x,h*.5,z);
      shape.setRotation({x:0,y:Math.sin(yaw*.5),z:0,w:Math.cos(yaw*.5)});
      const r=Math.hypot(w,d);
      B9.createCollider(shape,[x-r,0,z-r,x+r,h,z+r]);
    });
  __mzStations.controls=metroControls(__mzStations,()=>E9?.station,(key,lift)=>E9.chooseExit(key,lift),()=>{
    m9.clear();E9?.syncTransferSign();
  });
  __mzStations.passengers=metroFrontage({T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson},U,K,__mzStations.byKey.values());
  const linked=new Set();
  for(const portal of __mzPortals){
    if(linked.has(portal.name))continue;
    linked.add(portal.name);
    __mzCity.addHub('metro',portal.x,portal.z,247);
  }
  cityBuildings(__mzTHREE,__mzNeighborhoods.materials,U,K,__mzFill.districts.palette,__mzFill.districts.arcades,__mzFill.stream?.doors,__mzFill.districts.facilities).then(b=>__mzBuildings=b).catch(e=>console.warn('楼宇数据未载入',e));
  // Independent viewpoints on mapped shore paths, not connections to the
  // hall or gym. Register only after the existing road and crowd indexes.
  const shoreViews=[
    ['hfutHubingPond','斛兵塘 · 岸边步道（游戏模拟）',6668.38,-6897.33,6674,-6871],
    ['ustcYexiLake','也西湖 · 南岸步道（游戏模拟）',2632.6,-6704.6,2634,-6730],
    ['ustcYanjingLakeNorthwest','中科大东区 · 眼镜湖西北岸（仅观景定位）',3961.60550046,-6807.86477456,3972,-6800],
  ];
  for(const [key,label,x,z,lookX,lookZ] of shoreViews){
    if(!walkSurface(x,z)||regionalWaterAt(x,z)||!__mzDoorClear(x,z,0))continue;
    e9[key]=[x,z,Math.atan2(lookX-x,lookZ-z)];
    const option=new Option(label,key);
    option.dataset.scenicView='1';place.append(option);
  }
  __mzAtlas.index(place,e9);
  new MutationObserver(()=>__mzAtlas.index(place,e9)).observe(place,{childList:true,subtree:true});
  __mzSetupAuto();
  __mzPlaces=placeFinder(place,__mzAtlas,H('go'),item=>{__mzCloseDock('menu');__mzStopAuto();__mzDispatch.navigate(item);},__mzStartAuto);
  __mzInitStroll();
  __mzParking=parkingOptions(__mzFill.districts.bays.concat(__mzFill.outer?.bays??[]),__mzGaragePortals,__mzNavigation,b=>{
    if(!__mzDoorClear(b.x,b.z,0)||__mzAtlas.waterAt(b.x,b.z))return false;
    const body={x:b.x,z:b.z,heading:b.yaw,y:K(b.x,b.z),...Cy};
    if(__mzGardenHit(b.x,b.z,b.yaw,0,null))return false;
    return ![...__mzTraffic.visible.map(car=>car.pose),...z9.wasNear.map(a=>a.position),
      ...Array.from(__mzParkedStreetCars.values(),c=>c.pose),__mzTaxi.body].some(p=>p&&Dy(p,body,.18));
  });
  __mzDriveMap=driveMap({
    transfer:__mzTripChoice,ride:item=>__mzTaxi.toPlace(item),
    simulation:__mzCity,nav:__mzNavigation,auto:__mzAuto,places:__mzPlaces,city:__mzFlyover,routes:Pge,portals:__mzPortals,
    buildings:()=>__mzBuildings,shops:()=>__mzDoors.shops,
    select(item,action){
      if(item.building||item.roadPoint){
        if(action==='place-guide'){__mzStopAuto();__mzDispatch.navigate(item);return;}
        const prev=place.querySelector('option[data-block]');
        if(prev){delete e9[prev.value];prev.remove();}
        e9[item.key]=item.coords;
        const option=new Option(item.text,item.key);option.dataset.block='1';place.add(option);
      }
      place.value=item.key;place.dispatchEvent(new Event('change'));
      if(item.station&&action==='place-guide'){
        __mzStopAuto();__mzDispatch.navigate({...item,text:item.text+' · '+item.station.description});return;
      }
      H(action).click();
    },
    inside:(x,z)=>__mzStreetBounds(x,z,1.15),
    prepare(){
      __mzCloseDock('menu');__mzCloseDock('map');__mzJournal.setOpen(false);__mzJourney.close();m9.clear();
      if(document.pointerLockElement)document.exitPointerLock();
      const p=__mzDispatchPlayer();
      const available=p.outside&&!p.overview&&!p.photo&&!__mzLandmarks.inside&&!__mzDispatch.active&&
        !['countdown','running'].includes(__mzDispatch.raceSnapshot().phase);
      const own=available&&__mzDriveMode()==='foot'&&__mzStreetChoices().some(c=>c.own);
      const point=own?F9.position:p;
      return {x:point.x,z:point.z,level:own?0:p.level,outside:p.outside,vehicle:__mzDimensions(),mode:C9&&S9?.location?.inHome?'home':!available?'preview':own?'own':__mzDriveMode()};
    },
    go(item,index,mode,transfer){
      if(mode==='home'){
        __mzStopAuto();const step=S9?.leaveHome();
        if(!step){__mzGame.showToast('暂时走不到门口，请先移到玄关');return;}
        __mzLeg={item,stage:'home',step,transfer};m9.clear();return;
      }
      if(mode==='own'){
        __mzShownAction='own';gxt();__mzShownAction=null;
        if(!d9){__mzGame.showToast('请先走到自用座驾旁上车');return;}
      }
      if(transfer){
        __mzStopAuto();__mzDispatch.clearPlace();
        __mzLeg={item,stage:'approach',transfer};m9.clear();document.activeElement?.blur();return;
      }
      if(!item.building&&!item.roadPoint){place.value=item.key;place.dispatchEvent(new Event('change'));}
      __mzStartAuto(item,d9?index:null);
    }
  });
  H('drive-open').onclick=()=>__mzDriveMap.show();
  H('drive-menu').onclick=()=>__mzDriveMap.show(H('place-search').value);
  document.querySelectorAll('.dock button').forEach(button => {
    button.addEventListener('click', () => button.blur());
  });
  try {
    if (!localStorage.getItem('mingzhu.v3.controls')) {
      H('arrival-hint').hidden = false;
      setTimeout(__mzHideArrivalHint, 12000);
    }
  } catch {}
}

function __mzHideArrivalHint() {
  H('arrival-hint').hidden = true;
  try { localStorage.setItem('mingzhu.v3.controls', '1'); } catch {}
}

function __mzBikeUse(selected){
  if(d9||f9||C9||E9?.active||_9?.active||v9?.active||__mzGarageActive||__mzBus.aboard||__mzBench)return false;
  if(!__mzBike.riding&&!selected)return false;
  return __mzBike.use(o9,s9,c9,a9,u9,
    __mzLandingClear,
    (x,z,yaw,level)=>{
      o9=x;s9=z;c9=yaw;a9=level;u9=0;
      __mzSteer=0;l9=0;
      m9.clear();__mzResetView(yaw,.02);
    },selected);
}

let __mzStreetCar,__mzPersonalCar;
const __mzParkedStreetCars=new Map();
function __mzFindStreetCar(preferPersonal=true,collect){
  if(!h9||d9||f9||C9||E9?.active||_9?.active||v9?.active||__mzGarageActive||
     __mzBench||__mzBus.aboard||__mzTaxi.aboard||__mzBike.riding)return null;
  const y=K(o9,s9)+a9;
  let best=preferPersonal&&Math.abs(y-F9.position.y)<.84?Math.min(3.55,Math.hypot(o9-F9.position.x,s9-F9.position.z)):3.55;
  let choice=null;
  function offer(key,pose,style,detach){
    const distance=Math.hypot(o9-pose.x,s9-pose.z);
    if(distance>=3.55||Math.abs(y-pose.y)>.88||(pose.speed??0)>.58)return;
    const car={key,pose,style,detach,distance};
    collect?.(car);
    if(distance<best){best=distance;choice=car;}
  }
  for(const car of __mzParkedStreetCars.values())offer(car.key,car.pose,car.style);
  for(const {index,parked:p} of __mzNeighborhoods.sites){
    if(p.taken||Math.abs(p.x-o9)>3.55||Math.abs(p.z-s9)>3.55)continue;
    const key='neighborhood-'+index;
    offer(key,p,{...p.style,model:p.model,color:p.color,
      plate:plateNumber('小区车辆',p.style.id,p.style.electric)},()=>{
      p.taken=true;p.enable?.(false);
    });
  }
  for(const actor of z9.wasNear){
    const vehicle=actor.streetVehicle,style=vehicle?.userData.trafficLook,pose=actor.position;
    if(!style||!pose||actor.taken||Math.abs(pose.x-o9)>3.55||Math.abs(pose.z-s9)>3.55)continue;
    offer('main-'+style.id,pose,style,()=>{
      actor.taken=true;actor.position=undefined;vehicle.visible=false;vehicle.userData.nearReplacement=false;
    });
  }
  for(const car of __mzTraffic.visible){
    if(car.truck||car.taken||Math.abs(car.pose.x-o9)>3.55||Math.abs(car.pose.z-s9)>3.55)continue;
    const model=car.suv?'suv':'sedan';
    offer('region-'+car.index,car.pose,{...car.style,model,color:car.colour},()=>{car.taken=true;});
  }
  return choice;
}
function __mzSelectStreetCar(car){
  const level=Il(car.pose.x,car.pose.z,a9);
  if(!Number.isFinite(level)||Math.abs(level-a9)>.65)return false;
  const {id,color,plate,plateBg,scale}=__mzGame.preset;
  __mzPersonalCar={
    position:F9.position.clone(),rotation:F9.rotation.clone(),size:{...Cy},
    pose:{x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,speed:0,...Cy},
    style:{id:'street-personal',model:id,color,plate,scale,personal:true,profile:F9.userData.profile,electric:plateBg==='#1c8a52'},
  };
  car.detach?.();__mzParkedStreetCars.delete(car.key);
  __mzStreetCar={key:car.key,style:{...car.style,id:car.key}};
  Cy.halfWidth=car.pose.halfWidth??1.01;Cy.halfLength=car.pose.halfLength??2.18;
  __mzGame.selectStreetCar(__mzStreetCar.style);
  const {x,z,heading}=car.pose;a9=level;
  F9.position.set(x,K(x,z)+level+.1,z);F9.rotation.set(0,heading,0);
  return true;
}
function __mzParkStreetCar(){
  if(!__mzStreetCar)return;
  const car=__mzStreetCar,personal=__mzPersonalCar;
  car.pose={x:o9,y:K(o9,s9)+a9+.10,z:s9,heading:c9,speed:0,...Cy};
  __mzParkedStreetCars.set(car.key,car);
  __mzStreetCar=__mzPersonalCar=null;
  Object.assign(Cy,personal.size);
  __mzGame.selectStreetCar(null);
  F9.position.copy(personal.position);F9.rotation.copy(personal.rotation);
  d9=false;V9=new H9.Ball(.42);
}
function __mzParkedCarBlocks(next,previous,driving){
  if(!driving&&!d9&&__mzNearParked(next.x,next.z,next.y,next.heading,next.walkRadius?walkingBody:__mzPlayerBody(),previous))return true;
  if(!__mzPersonalCar&&!__mzParkedStreetCars.size)return false;
  const hit=car=>driving?__mzVehicleHits(car.pose,next,previous):Oy(car.pose,next,.04);
  if(__mzPersonalCar&&hit(__mzPersonalCar))return true;
  for(const car of __mzParkedStreetCars.values())if(hit(car))return true;
  return false;
}

let __mzChosenAction=null, __mzShownAction=null;
const __mzActionPoint=new N();
function __mzStreetChoices(){
  if(!h9||d9||f9||C9||E9?.active||v9?.active||_9?.active||__mzGarageActive||
    __mzHitch||__mzTaxi.aboard||__mzBus.aboard||__mzBike.riding||__mzBench||__mzLandmarks.prompt||Ubt()||Wbt()||Jbt()||Xbt())return [];
  const doors=[],street=__mzStreetTarget(door=>doors.push(door)),choices=[];
  function offer(key,prompt,x,z,y,value){
    const dx=x-o9,dz=z-s9,distance=Math.hypot(dx,dz);
    // Face the intended object when two targets are within a step of each other.
    const facing=(dx*Math.sin(__mzCamYaw)+dz*Math.cos(__mzCamYaw))/(distance||1);
    choices.push({key,prompt,x,z,y,distance,score:distance-.82*facing,...value});
  }
  function addStreet(target){
    const point=target.door??target.stall??target.bench??target.civic??target.marker??target.reading;
    const x=point?.x??o9,z=point?.z??s9;
    const id=point?.key??(point?x+','+z:target.prompt);
    offer('street-'+id,target.prompt,x,z,point?K(x,z)+a9+1.95:null,{street:target});
  }
  if(doors.length)doors.forEach(door=>addStreet(__mzDoorAction(door)));
  else if(street)addStreet(street);
  if(__mzBuildings&&Math.abs(a9)<.68)for(const door of __mzBuildings.nearby(o9,s9)){
    const ready=!door.bay||trading(servicePhase(door.tenant.hours,day.minute));
    addStreet({door,ready,prompt:(ready?'进入':'休息中 · ')+(door.bay?door.tenant.name:door.name)});
  }
  __mzBike.nearby(o9,s9,a9,bike=>{
    const [x,z,,level]=bike.parking;
    offer('cycle-'+(bike.source?.key??x+','+z),__mzBike.prompt(o9,s9,u9,a9,bike),x,z,K(x,z)+level+1.21,{bike});
  });
  __mzFindStreetCar(false,car=>{
    offer(car.key,'驾驶这辆'+(car.style.model==='suv'?' SUV':'车'),car.pose.x,car.pose.z,car.pose.y+1.68,{car});
  });
  const own=F9.position;
  if(Math.abs(own.y-K(o9,s9)-a9)<.84&&Math.hypot(own.x-o9,own.z-s9)<5)
    offer('own','驾驶自用座驾',own.x,own.z,own.y+1.66,{own:true});
  if(__mzMayHail())for(const car of __mzRideOptions(5.6)){
    offer('ride-'+car.key,'搭乘'+car.name,car.p.x,car.p.z,car.p.y+1.8,{hitch:car});
    choices.at(-1).score+=4;
  }
  // A read-only neighborhood guide does not compete with any existing street action.
  if(!choices.length){
    const hint=__mzTown.walkGuide(o9,s9,__mzSections);
    if(hint&&__mzAccessOnFoot())offer('street-'+hint.key,hint.prompt,o9,s9,null,{street:{marker:hint}});
  }
  // Fall back only when no original action, including the old guide, applies.
  if(!choices.length){
    const sample=__mzTimesSampleTarget();
    if(sample&&__mzTaxi?.prompt(__mzTaxiPlayer())!=='叫车')addStreet(sample);
  }
  // This forecourt introduction never replaces an existing street action.
  if(!choices.length&&__mzAccessOnFoot()){
    const hint=__mzTown.memorialGuide(o9,s9,a9,__mzCamYaw);
    if(hint&&__mzTaxi?.prompt(__mzTaxiPlayer())!=='叫车')offer('street-'+hint.key,hint.prompt,o9,s9,null,{street:{marker:hint}});
  }
  return choices.sort((a,b)=>a.score-b.score);
}
function __mzGetStreetChoice(choices){
  const explicit=choices.find(choice=>choice.key===__mzChosenAction);
  if(explicit)return explicit;
  const previous=choices.find(choice=>choice.key===__mzShownAction);
  return previous&&previous.score<choices[0].score+.14?previous:choices[0];
}
function __mzCycleStreetChoice(){
  if(H('nearby-prompt').hidden)return false;
  const choices=__mzStreetChoices();
  if(choices.length<2)return false;
  const i=choices.indexOf(__mzGetStreetChoice(choices));
  const choice=choices[(i+1)%choices.length];
  __mzChosenAction=choice.key;
  __mzDrawStreetChoice(choices,choice);
  __mzShowAction(choice.prompt);
  return true;
}
function __mzShowAction(actionPrompt){
  const button=H('indoor-prompt');
  button.hidden=!actionPrompt;
  const label=actionPrompt?actionPrompt+' F':'上车 / 下车 F';
  if(actionPrompt&&button.textContent!==label)button.textContent=label;
  if(H('ride').textContent!==label)H('ride').textContent=label;
  __mzTouch(d9,false,actionPrompt,__mzBike.riding);
}
function __mzDrawStreetChoice(choices,choice){
  __mzShownAction=choice?.key??null;
  const next=H('nearby-prompt'),marker=H('street-target');
  next.hidden=!choice||choices.length<2;
  if(!choice||!choices.some(item=>item.key===__mzChosenAction))__mzChosenAction=null;
  if(!next.hidden){
    const text=(matchMedia('(pointer: coarse)').matches?'换目标 ':'Tab 换目标 ')+(choices.indexOf(choice)+1)+'/'+choices.length;
    if(next.textContent!==text)next.textContent=text;
  }
  if(!choice||choice.distance<.53||!Number.isFinite(choice.y)) {marker.hidden=true;return;}
  _7.updateMatrixWorld();
  __mzActionPoint.set(choice.x,choice.y,choice.z).project(_7);
  const {x,y,z}=__mzActionPoint;
  marker.hidden=Math.abs(x)>.94||Math.abs(y)>.88||z<0||z>1;
  if(!marker.hidden)marker.style.transform='translate('+Math.round((x+1)*innerWidth*.5)+'px,'+Math.round((1-y)*innerHeight*.5)+'px)';
}

let __mzDriveMap,__mzPlaces,__mzSavedStroll,__mzSafeStroll,__mzStartStroll,__mzNextCheckpoint=0;
const __mzStrollKey='mingzhu.v3.last-walk';
function __mzSafeStreetPose(pose){
  if(!Array.isArray(pose)||pose.length!==4||!pose.every(Number.isFinite))return false;
  const [x,z,,level]=pose;
  if(Math.abs(level)>200||Math.abs(x)>50000||Math.abs(z)>50000)return false;
  return __mzStreetBounds(x,z,.64)&&(level>.68||!__mzAtlas.waterAt(x,z))&&__mzDoorClear(x,z,level);
}
function __mzInitStroll(){
  try{__mzSavedStroll=JSON.parse(localStorage.getItem(__mzStrollKey));}catch{}
  if(!__mzSafeStreetPose(__mzSavedStroll?.pose)||!__mzAtlas.all.has(__mzSavedStroll.key)&&!/^(block-\d+|street-[\w-]+-[-\d]+-[-\d]+)$/.test(__mzSavedStroll.key))__mzSavedStroll=null;
  __mzStartStroll={x:o9,z:s9,key:w9};
  const resume=H('stroll-resume'),quick=H('stroll-quick');
  resume.hidden=!__mzSavedStroll;
  if(__mzSavedStroll){
    const [x,z,,level]=__mzSavedStroll.pose;
    const label=__mzAtlas.at(x,z,level).name;
    resume.textContent=label?'继续 · '+label:'继续上次位置';
  }
  quick.textContent=resume.textContent;
  quick.hidden=resume.hidden;
  quick.onclick=resume.onclick=()=>{if(__mzRestoreStroll(__mzSavedStroll,true))quick.hidden=resume.hidden=true;};
  H('place-search').addEventListener('focus',()=>m9.clear());
  const flush=()=>{if(h9)__mzRememberStroll(Infinity);};
  addEventListener('pagehide',flush);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();});
  H('stroll-recover').onclick=()=>__mzRestoreStroll(__mzSafeStroll,false);
  H('map-access-filter').onchange=()=>{
    if(H('map-access-filter').value&&!M9&&!N9.disabled)N9.click();
    G9=-Infinity;
  };
}
function __mzRememberStroll(time){
  const flush=time===Infinity;
  if(!flush&&time<__mzNextCheckpoint)return;
  __mzNextCheckpoint=flush?0:time+2;
  if(__mzBusDriver.active||__mzBike.riding)return;
  if(f9||Y9>=0||__mzLandmarks.inside||__mzGame.photoMode||!__mzCampusPlayer().outside||Math.abs(u9)>1.1&&d9)return;
  if(!__mzSafeStroll&&w9===__mzStartStroll.key&&Math.hypot(o9-__mzStartStroll.x,s9-__mzStartStroll.z)<.65)return;
  H('stroll-quick').hidden=true;
  const pose=d9?[o9+Math.cos(c9)*1.91,s9-Math.sin(c9)*1.91,c9,a9]:[o9,s9,__mzWalkYaw,a9];
  if(!__mzSafeStreetPose(pose))return;
  if(!flush&&__mzSafeStroll&&w9===__mzSafeStroll.key&&Math.hypot(pose[0]-__mzSafeStroll.pose[0],pose[1]-__mzSafeStroll.pose[1])<2.35)return;
  const own=__mzPersonalCar?.position??F9.position;
  const car=[own.x,own.z,(__mzPersonalCar?.rotation??F9.rotation).y,own.y-K(own.x,own.z)-.1];
  __mzSafeStroll={key:w9,pose,car:__mzDispatch.state.parked?null:car,first:__mzStreetFirst(),pitch:Q,
    lights:__mzRoadSigns?.junctions.checkpoint(o9,s9)};
  try{localStorage.setItem(__mzStrollKey,JSON.stringify(__mzSafeStroll));}catch{}
}
function __mzRestoreStroll(saved,restoring){
  if(!h9||__mzTaxi.aboard||__mzBusDriver.active){__mzGame.showToast('结束当前乘车或班次后再返回');return false;}
  const valid=__mzSafeStreetPose(saved?.pose);
  const place=H('place'),key=valid?saved.key:w9;
  place.value=__mzAtlas.all.has(key)&&Array.isArray(e9[key])?key:'mall';
  if(place.value.startsWith('visit-')&&!valid)place.value='mall';
  O9('resume-walk');
  if(valid){
    [o9,s9,c9,a9]=saved.pose;
    d9=f9=false;u9=0;V9=new H9.Ball(.42);
    g9=false;__mzFirstPerson=__mzFootChoice=saved.first===true;
    if(__mzSafeStreetPose(saved.car)&&!__mzDispatch.state.parked){
      const [x,z,yaw,level]=saved.car;
      F9.position.set(x,K(x,z)+level+.1,z);F9.rotation.set(0,yaw,0);
    }
    __mzSurvey.arrive(o9,s9);__mzFill.stream?.update(o9,s9);
    if(restoring)__mzRoadSigns?.junctions.resume(o9,s9,saved.lights);
    Q=Number.isFinite(saved.pitch)?It.clamp(saved.pitch,-1.48353,1.48353):-.023;
    __mzResetView(c9,Q);__mzSyncCamBtn();__mzSyncFog();
    K9=Infinity;G9=-Infinity;v7.shadowMap.needsUpdate=true;
  }
  __mzNextCheckpoint=0;
  m9.clear();__mzCloseDock('menu');
  __mzGame.showToast(restoring&&valid?'已回到上次停留地点':'已返回可通行位置');
  return true;
}
function __mzDrawMapAccess(nearby){
  if(!H('map-dock').classList.contains('open'))return;
  const filter=H('map-access-filter').value;
  const scale=nearby?cityMapScale*ext.width/196:cityMapScale;
  const cx=nearby?o9:cityMapCentreX,cz=nearby?s9:cityMapCentreZ;
  __mzAuto?.draw(k9,{x:o9,z:s9},cx,cz,scale);
  if(!filter)return;
  function pin(x,z,color){
    const px=98+(x-cx)*scale,pz=98+(z-cz)*scale;
    if(px<6||px>190||pz<16||pz>186)return;
    k9.beginPath();k9.arc(px,pz,2.7,0,Math.PI*2);
    k9.fillStyle=color;k9.fill();k9.strokeStyle='#223035';k9.lineWidth=.8;k9.stroke();
  }
  if(filter==='cycles')for(const site of __mzCycles.sites)pin(site.x,site.z,'#86e8ce');
  if(filter==='entrances')for(const gate of __mzDoors.gates)pin(gate.x,gate.z,'#f4e3a0');
  if(filter==='car'){
    const own=__mzPersonalCar?.position??F9.position;
    pin(own.x,own.z,'#a7c1fc');
  }
}

let __mzMallEscalatorNote,__mzMallCompass=false;
function __mzMallWayfinding(label) {
  if(label){
    __mzGame.updateCompass(undefined,label);
    __mzMallCompass=true;
  }else if(__mzMallCompass){
    __mzGame.updateCompass(__mzCamYaw);
    __mzMallCompass=false;
  }
}
function __mzShowMallEscalatorHint(hud) {
  if(!hud){
    if(__mzMallEscalatorNote&&!__mzMallEscalatorNote.hidden)__mzMallEscalatorNote.hidden=true;
    return;
  }
  if(!__mzMallEscalatorNote){
    const node=document.createElement('span');
    node.id='mall-escalator-hint';
    node.hidden=true;
    node.style.cssText='max-width:min(88vw,27rem);white-space:normal;text-align:center;overflow-wrap:anywhere';
    H('indoor-prompt').before(node);
    __mzMallEscalatorNote=node;
  }
  if(__mzMallEscalatorNote.textContent!==hud.hint)__mzMallEscalatorNote.textContent=hud.hint;
  if(__mzMallEscalatorNote.hidden)__mzMallEscalatorNote.hidden=false;
}
// The cab has its own momentary controls. It never converts walking or
// synthesized/repeated keys into traction, including a held W on entering.
let __mzSyncSouthCab=()=>{};
function __mzSouthCabInputAllowed(){
  return !document.hidden&&document.hasFocus()&&!__mzGame.photoMode&&!__mzJournal?.active&&
    !__mzDispatch?.active&&!__mzTaxi?.active&&!document.querySelector('dialog[open]')&&
    !document.activeElement?.closest('input,textarea,select,[contenteditable=true]')&&
    !H('menu-dock').classList.contains('open')&&!H('map-dock').classList.contains('open');
}
function __mzSetupSouthCab(){
  const panel=H('south-cab'),metrics=H('south-cab-metrics'),brief=H('south-cab-brief');
  const door=H('south-cab-doors'),back=H('south-cab-auto'),stand=H('south-cab-stand');
  const held=new Map(),active=()=>C9?S9?.southCab:null;
  function interrupt(){
    const controls=active();controls?.interrupt();
    for(const button of held.values())button.classList.remove('held');
    held.clear();
  }
  for(const button of panel.querySelectorAll('[data-south-drive]')){
    button.addEventListener('pointerdown',event=>{
      const controls=active();
      if(event.button!==0||!controls||!__mzSouthCabInputAllowed()||held.has(event.pointerId))return;
      event.preventDefault();
      if([...held.values()].includes(button))return;
      try{button.setPointerCapture(event.pointerId);}catch{return;}
      held.set(event.pointerId,button);button.classList.add('held');
      controls.input('pointer:'+event.pointerId,button.dataset.southDrive);
    });
    for(const type of ['pointerup','pointercancel','lostpointercapture']){
      button.addEventListener(type,event=>{
        if(held.get(event.pointerId)!==button)return;
        if(type!=='pointerup'){interrupt();return;}
        held.delete(event.pointerId);button.classList.remove('held');
        active()?.input('pointer:'+event.pointerId);
      });
    }
  }
  window.addEventListener('keydown',event=>{
    const controls=active();
    if(!controls||event.ctrlKey||event.metaKey||event.altKey||event.isComposing||!__mzSouthCabInputAllowed())return;
    const code=event.code,button=event.target.closest?.('[data-south-drive]');
    const kind=/^(KeyW|ArrowUp)$/.test(code)?'power':(code==='Space'||code==='Enter')&&button?button.dataset.southDrive:
      /^(KeyS|ArrowDown)$/.test(code)||code==='Space'&&event.target.tagName!=='BUTTON'?'brake':'';
    if(!kind)return;
    event.preventDefault();event.stopImmediatePropagation();
    if(!event.repeat)controls.input('key:'+code,kind);
  },true);
  window.addEventListener('keyup',e=>active()?.input('key:'+e.code),true);
  window.addEventListener('blur',interrupt);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();});
  document.addEventListener('focusin',()=>{if(active()&&!__mzSouthCabInputAllowed())interrupt();});
  door.onclick=()=>{if(__mzSouthCabInputAllowed())active()?.stationDoor();};
  back.onclick=()=>{
    if(!__mzSouthCabInputAllowed()||!active()?.handover())return;
    interrupt();m9.clear();__mzSyncSouthCab();__mzGame.showToast('已交还自动','车仍停在原处，按原线路继续。');
  };
  stand.onclick=()=>{if(__mzSouthCabInputAllowed())gxt();};
  function paint(node,text){if(node.textContent!==text)node.textContent=text;}
  __mzSyncSouthCab=()=>{
    const state=active();
    if(!state||!__mzSouthCabInputAllowed()){
      if(!panel.hidden){interrupt();panel.hidden=true;}
      return;
    }
    panel.hidden=false;
    paint(metrics,state.speed+' km/h · 距 '+state.ending+' '+state.remaining+' m');
    paint(brief,state.phase);
    paint(door,state.door===1?'关闭站台门':'开启站台门');
    door.disabled=!state.canDoor;back.disabled=stand.disabled=!state.canGiveBack;
  };
}
function __mzTouchAndJournalInside(time,escalatorHud,mallAction,mallExitDoor,mallLiftFloor) {
  __mzSyncSouthCab();
  H("t2-flights").hidden=!S9?.terminal;
  H('air-links').hidden=!(C9&&S9?.quick&&!S9.flying&&!S9.shopping);
  H('hail').hidden=H('nearby-prompt').hidden=H('street-target').hidden=true;
  __mzShownAction=__mzChosenAction=null;
  const text = mallAction??H('ride').textContent;
  const hasAction=(v9?.active&&/^选购 · .+ F$/.test(text))||(E9?.active||_9?.active)&&text.endsWith(' F') || /^(乘客梯返回|换乘 )/.test(text) ||
    ['逛绿光派对 F','咨询服务台 F','查询线路 F','查询出口 F','投篮 F','返回连桥 F'].includes(text);
  const exitPrompt=mallExitDoor?'从'+['一','二','三'][mallExitDoor-1]+'号门回街面 F':'';
  const liftPrompt=mallLiftFloor===6?'观光电梯 · 去七楼 F':mallLiftFloor===0?'观光电梯 · 回一层 F':'';
  const action=exitPrompt||liftPrompt||(escalatorHud?(escalatorHud.shortcut?escalatorHud.shortcut+'（F）':''):
    C9&&S9?.visit ? (S9.prompt?text:'') : hasAction ? text : '');
  const prompt = H('indoor-prompt');
  prompt.hidden = !action||action==='电视遥控器 F';
  if (action && prompt.textContent !== action) prompt.textContent = action;
  __mzShowMallEscalatorHint(escalatorHud);
  __mzTouch?.(false, true, escalatorHud?escalatorHud.shortcut:action.replace(' F', ''));
  __mzJournal?.update({ time, x: o9, z: s9, camYaw: __mzCamYaw, inside: true });
  H('speed-hud').hidden = true;
}

let __mzFameMuseum;
function __mzCullFameMuseum(viewX,viewZ,range){
  if(__mzFameMuseum||!__mzFill?.outer||!__mzNeighborhoods)return;
  const {east:[x,z],range:local}=anhuiFameMuseum,reach=Math.min(range,local);
  if((viewX-x)**2+(viewZ-z)**2>=reach*reach)return;
  __mzFameMuseum=buildAnhuiFameMuseum(__mzTHREE,__mzNeighborhoods.materials,K,(root,x,y,z,w,h)=>{
    const title=W7('安　徽　名　人　馆',x,y,z,w,h,0,null,'#282c2c','bold 78px "Noto Sans CJK SC", sans-serif',root);
    title.name='安徽名人馆 · 五字馆名';
  });
  U.add(__mzFameMuseum);W.set(__mzFameMuseum,[x,z,local]);
}

// Keep the original low-detail car under the world's distance culler.
// Only hide that child when a matching full model has finished loading.
const __mzParkingBays=[];
function __mzRegisterParking(proxy){
  const {x,y,z}=proxy.position,heading=proxy.rotation.y;
  const group=new __mzTHREE.Group();
  group.name=proxy.name||'路边停车位';
  group.add(proxy);U.add(group);W.set(group,[x,z]);
  const {trafficLook,trafficBody,plateLabel,paintCode:color}=proxy.userData;
  const compact=trafficBody==='hatch';
  const style={...trafficLook,id:'bay-'+__mzParkingBays.length,plate:plateLabel,color,
    model:trafficLook?.model??(compact?'sedan':'suv'),
    scale:trafficLook?.scale??(compact?[.84,1.02,.78]:[.95,1,1.01]),
    electric:trafficLook?.electric??compact};
  __mzParkingBays.push({proxy,pose:{x,y,z,heading},style});
}
const __mzWanzhiParkingBays=[];
let __mzWanzhiParkingCenter,__mzWanzhiParking;
function __mzParkedPassengerFleet(bays,{center,name,castShadow}){
  return createStaticPassengerFleet({T:__mzTHREE,bays,center,
    finishMaterial:finishVehicleMaterial,wheels:Vd.wheelShapes,wheelMaterial:Ud,
    contactGeometry:Wd,contactMaterial:qd,name,castShadow});
}
function __mzCullWanzhiParking(viewX,viewZ,range){
  if(__mzWanzhiParking||!__mzWanzhiParkingBays.length)return;
  const center=__mzWanzhiParkingCenter??=staticPassengerCenter(__mzWanzhiParkingBays),[x,z]=center;
  if((viewX-x)**2+(viewZ-z)**2>=range*range)return;
  __mzWanzhiParking=__mzParkedPassengerFleet(__mzWanzhiParkingBays,{center,
    name:'皖智芙蓉 · 停放车辆',castShadow:Math.hypot(x-S7,z-C7)<530});
  U.add(__mzWanzhiParking);W.set(__mzWanzhiParking,center);
}
let __mzNearFleet;
const __mzCloseCars=[];
function __mzDrawNearbyCars(dt,time,night){
  __mzNearFleet??=carPool(__mzTHREE,U,__mzLoadAsset,__mzGlow,makePlateTexture,'主城区 · 近景车辆');
  __mzNearFleet.begin();__mzCloseCars.length=0;
  const y=K(o9,s9)+a9,range=x7?35:48;
  for(const {vehicle,actor} of dxt){
    const previous=vehicle.userData.nearReplacement;
    vehicle.userData.nearReplacement=false;actor.shell=vehicle;
    const p=actor.position,style=vehicle.userData.trafficLook;
    if(f9||!vehicle.visible||!p||!style||Math.abs(p.y-y)>3.2)continue;
    const distance=(p.x-o9)**2+(p.z-s9)**2;
    if(distance<(range+(previous?7:0))**2)__mzCloseCars.push({vehicle,actor,style,score:distance-(previous?110:0)});
  }
  __mzCloseCars.sort((a,b)=>a.score-b.score);
  for(const {vehicle,actor,style} of __mzCloseCars.slice(0,x7?5:8)){
    const p=actor.position;
    const turn=routeTurn(p.heading,actor.sample(actor.clock+1.28).heading);
    const blink=indicator(actor,time,turn);
    const v=__mzNearFleet.add(p,p.y,style.model,style.color,p.speed,night,p.braking??p.speed<.13,dt,blink,style);
    if(v.root.visible){
      vehicle.userData.nearReplacement=true;actor.shell=v.root;
      vehicle.visible=false;
    }
  }
  function showParked({pose,style}){
    if(!f9&&(pose.x-o9)**2+(pose.z-s9)**2<(x7?60:91)**2)
      __mzNearFleet.add(pose,pose.y,style.model,style.color,0,false,false,dt,0,style);
  }
  for(const {proxy,pose,style} of __mzParkingBays){
    const reach=range+(proxy.visible?0:8);
    const near=!f9&&(pose.x-o9)**2+(pose.z-s9)**2<reach**2;
    proxy.visible=!near||!__mzNearFleet.add(pose,pose.y,style.model,style.color,0,false,false,dt,0,style).root.visible;
  }
  if(__mzPersonalCar)showParked(__mzPersonalCar);
  __mzParkedStreetCars.forEach(showParked);
  __mzNearFleet.end();
}

let __mzPhotoRender=false,__mzCabinOn=false,__mzCabin;
let __mzActualSpeed=0;
let __mzTerrain;
const __mzChassis=chassis();
function __mzGroundUnderCar(x,z,heading,level){
  if(__mzGardens?.planted({x,z,heading,...Cy},level))return surfaces.verge;
  return __mzTerrain?.(x,z,level)??surfaces.road;
}
// The physics world stores elevations relative to local ground. Sample the
// upright volume at the same road level used for the movement step.
const __mzBodies=new WeakMap();
const __mzStride={walkRadius:.66,halfWidth:.66,halfLength:.66};
function __mzPlayerBody(){
  return d9?F9.userData.collisionBody??defaultCarBody:__mzBike?.riding?cycleBody:walkingBody;
}
function __mzBodyHit(x,z,level,h,body,prev){
  let test=__mzBodies.get(body);
  if(!test){
    const bottom=.14,top=body.height??2.01,half=(top-bottom)/2;
    const shape=body.walkRadius?new H9.Capsule(Math.max(.01,half-body.walkRadius),body.walkRadius):
      new H9.Cuboid(body.halfWidth,half,body.halfLength);
    test={shape,offset:(top+bottom)/2};__mzBodies.set(body,test);
  }
  const yaw=a=>body.walkRadius?__mzUpright:{x:0,y:Math.sin(a/2),z:0,w:Math.cos(a/2)};
  const previous=prev&&{pos:{x:prev.x,y:prev.y-K(prev.x,prev.z)+test.offset,z:prev.z},rotation:yaw(prev.heading)};
  return !!B9.intersectionWithShape({x,y:level+test.offset,z},yaw(h),test.shape,previous);
}
function __mzNearParked(x,z,y,heading,body,prev){
  if(!F9.visible||Math.abs(F9.position.y-y)>1.55)return false;
  const parked=F9.userData.collisionBody??defaultCarBody;
  const angle=F9.rotation.y,s=Math.sin(angle),c=Math.cos(angle);
  function depth(px,pz,h){
    const dx=px-F9.position.x,dz=pz-F9.position.z;
    const p=footprint(dx*c-dz*s,dx*s+dz*c,h-angle,body);
    return boxDepth(p,0,0,parked.halfWidth,parked.halfLength);
  }
  const d=depth(x,z,heading);
  return d>0&&(!prev||d>=depth(prev.x,prev.z,prev.heading)-1e-6);
}
function __mzTightStride(x,z,h){
  const body=__mzStride,y=K(x,z)+a9;
  return __mzFill?.blocked(x,z,a9,false,body,h)||
    __mzNearParked(x,z,y,h,body)||__mzBodyHit(x,z,a9,h,body);
}
function __mzLandingClear(x,z){
  if(!__mzStreetBounds(x,z,.42)||!__mzDoorClear(x,z,a9)||
     __mzLandmarks?.blocks(x,z,c9,false)||__mzGateBlocks(x,z,false))return false;
  const p={x,z,y:K(x,z)+a9,heading:c9,radius:.42,...walkingBody};
  return !(z9.blocksWalker(p)||__mzTraffic?.blocks(x,z,p.y,c9,false,.42,null)||
    __mzNeighborhoods?.blocks(x,z,p.y,c9,false,.42)||__mzBus?.blocks(x,z,.42,p.y)||
    __mzParkedCarBlocks(p,null,false)||__mzRoadside?.bodies.some(b=>Oy(b,p,.04))||
    __mzTaxi?.body&&Oy(__mzTaxi.body,p,.04));
}
function __mzExitCarPoint(){
  const body=__mzPlayerBody(),s=Math.sin(c9),c=Math.cos(c9);
  const side=Math.max(1.9,body.halfWidth+.53);
  for(const along of [0,-.6,.6])for(const sign of [-1,1]){
    const x=o9+sign*c*side+s*along,z=s9-sign*s*side+c*along;
    if(!__mzLandingClear(x,z))continue;
    // The step from the door to the landing must not cross a thin wall.
    const mid=(side+body.halfWidth)*.5;
    if(__mzDoorClear(o9+sign*c*mid+s*along,s9-sign*s*mid+c*along,a9))return [x,z];
  }
}
const __mzFootprint=walkingBody;
function __mzFootPace(x,z){
  return __mzGardens?.planted({x,z,heading:0,...__mzFootprint},a9)?.68:1;
}
let __mzCycleProbe;
function __mzPassingSpace(p){
  const {x,z,heading}=p,level=p.y-K(x,z)-.095;
  if(Math.abs(level)>.65||!__mzTerrain||__mzTerrain(x,z,level).cost>10||__mzAtlas.waterAt(x,z))return false;
  if(__mzGardens?.blocks(p,level)||__mzDetails?.blocks(p,level)||__mzSiteBlocked(x,z,level,false)||
    __mzLandmarks.blocks(x,z,heading,false)||__mzGateBlocks(x,z,false))return false;
  if(impacts.walkers.some(({p:q})=>Oy(p,q,.1)))return false;
  __mzCycleProbe??=new H9.Ball(.48);
  return !B9.intersectionWithShape({x,y:level+1,z},{x:0,y:0,z:0,w:1},__mzCycleProbe);
}
function __mzOffRoadSolid(x,z,heading,level){
  if(!__mzTerrain||Math.abs(level)>.65||__mzTerrain(x,z,level).cost<=2)return false;
  return __mzAtlas.waterAt(x,z);
}
// At 200 km/h a 50 ms frame spans 2.78 m. Test the intervening positions as
// well, so narrow objects cannot be skipped on a low frame rate device.
// Test only the actual intended motion. Route probes, camera checks and the
// two slide alternatives must never generate impacts.
function __mzContactStep(x,z,heading,prev,blocked){
  const p={x,z,heading,y:K(x,z)+a9,...Cy,mass:F9.userData.profile?.mass};
  const touch=(actor,b,type)=>{
    if(!b||actor.taken||Math.abs(b.x-x)>(b.trailer?20:11)||Math.abs(b.z-z)>(b.trailer?20:11)||Math.abs(b.y-p.y)>1.7)return;
    if(__mzVehicleHits(b,p,prev))impacts.hit(actor,b,type,p,u9);
  };
  if(blocked){
    for(const actor of z9.wasNear)touch(actor,actor.position,__mzRideModel(actor));
    for(const car of __mzTraffic.visible)touch(car,car.pose,car.model);
    for(const {car} of __mzNeighborhoods.crossingCars){
      const b=car.pose;
      touch(car,{...b,y:car.shell.position.y,halfLength:2.2,halfWidth:.92},'sedan');
    }
  }else{
    for(const {key,p:b} of impacts.walkers){
      if(Oy(p,b,.04)&&taxiDistance(p,b)<taxiDistance(prev,b)&&impacts.hit(key,b,'person',p,u9)){
        impacts.feedback(Math.abs(u9)*.72,__mzAudio);u9*=.68;
      }
    }
  }
}
function __mzShiftValid(q,base,key){
  const overlaps=p=>p&&p!==base&&(q.radius?Oy(p,q,.12):Dy(p,q,.12));
  if(z9.wasNear.some(a=>a!==key&&overlaps(a.position))||
    __mzTraffic.visible.some(a=>a!==key&&overlaps(a.pose))||
    __mzNeighborhoods.crossingCars.some(s=>s.car!==key&&overlaps(s.car.pose))||
    __mzBus.lines.some(line=>overlaps(line.bus))||overlaps(__mzTaxi.body)||
    __mzRoadside.bodies.some(overlaps)||__mzParkedCarBlocks(q,base,!q.radius))return false;
  const level=(base.y??K(base.x,base.z))-K(base.x,base.z);
  if(Math.abs(level)<.7&&__mzAtlas.waterAt(q.x,q.z)&&!__mzNavigation.onRoad(q.x,q.z,2))return false;
  const body=q.radius?walkingBody:{halfWidth:q.halfWidth??1,halfLength:q.halfLength??2.2,height:1.8};
  return !__mzSiteBlocked(q.x,q.z,level,!q.radius,body,q.heading??0,base)&&!__mzLandmarks.blocks(q.x,q.z,q.heading,!q.radius)&&
    !__mzGardens?.blocks({...q,halfWidth:q.halfWidth??.32,halfLength:q.halfLength??.32},level,base)&&
    !__mzBodyHit(q.x,q.z,level,q.heading??0,body,base);
}
function __mzCheckDriveStep(x,z,heading,prev,contact=false){
  const throughBeds=!__mzBusDriver.active&&__mzDriveMode()!=='bike'&&(!__mzAuto?.active||__mzAuto.crossingBeds);
  // A pedestrian can enter the chosen path between two planning ticks.
  if(d9&&__mzAuto?.active&&__mzWalkerInPath(x,z,heading,prev))return null;
  const body=__mzBusDriver.active?prev:__mzPlayerBody();
  const dx=x-o9,dz=z-s9,start=prev.heading,turn=__mzWrap(heading-start);
  const steps=motionSteps(Math.hypot(dx,dz),turn,body);
  for(let i=1;i<steps;i++){
    const X=o9+dx*i/steps,Z=s9+dz*i/steps,h=start+turn*i/steps;
    const level=__mzCanMove(X,Z,h,prev,throughBeds);
    if(contact)__mzContactStep(X,Z,h,prev,level===null);
    if(level===null)return null;
    prev={x:X,z:Z,y:K(X,Z)+level,heading:h,halfLength:body.halfLength,halfWidth:body.halfWidth};
  }
  const end=__mzCanMove(x,z,heading,prev,throughBeds);
  if(contact)__mzContactStep(x,z,heading,prev,end===null);
  return end;
}
function __mzDrivingCar(){
  return __mzGarageActive?__mzGarage.pose().driving:d9&&!__mzBusDriver?.active;
}
function __mzRenderCabin(garage,dt,braking){
  __mzCabin??=driverCabin(__mzTHREE);
  const factor=cityMapScale*ext.width/196;
  const minute=Math.floor(day.minute);
  const clock=[Math.floor(minute/60)%24,minute%60].map(n=>String(n).padStart(2,'0')).join(':');
  const s=garage??{heading:c9,speed:__mzActualSpeed,look:__mzWrap(__mzCamYaw-c9),pitch:__mzCamPitch,steer:__mzSteer};
  __mzCabin.draw(v7,_7.aspect,{time:vxt/1000,garage:!!garage,look:It.clamp(s.look,__mzHitch?-2.356:-1.92,__mzHitch?2.356:1.92),
    pitch:It.clamp(s.pitch-.015,-1.14,1.05),steer:__mzHitch?.steer??s.steer,speed:__mzHitch?.speed??s.speed,passenger:!!__mzHitch,braking:__mzHitch?.braking??braking,
    vehicle:F9,world:garage?__mzGarage.scene:U,low:renderScale.constrained||__mzEconomy,wet:atmosphere.wet.value,
    high:!!__mzRadio?.high,lamps:!!garage||__mzGame.weatherCfg.lamps,auto:!!__mzAuto?.active,sport:!__mzHitch&&(m9.has('ShiftLeft')||m9.has('ShiftRight')),
    road:__mzHitch?.road,paint:__mzHitch?.actor?.streetVehicle?.userData.paintCode??__mzHitch?.actor?.colour,
    profile:__mzHitch?__mzHitch.actor?.profile:F9.userData.profile,
    id:__mzHitch?.model??__mzGame.preset.id,yaw:s.heading,clock,radio:__mzRadio?.tuned,
    route:garage||__mzHitch?null:__mzAuto?.course??__mzDispatch?.course,
    map:{image:ext,factor,px:o9,pz:s9,x:ext.width*.5+(o9-cityMapCentreX)*factor,z:ext.height*.5+(s9-cityMapCentreZ)*factor}});
}
let __mzStreetPass;
function __mzRenderStreet(dt,braking){
  const fullResolution=__mzGame.photoMode||__mzJournal.capturePending;
  if(fullResolution!==__mzPhotoRender){K9=Infinity;__mzPhotoRender=fullResolution;$9();}
  H('speed-hud').classList.toggle('windshield',!f9&&__mzCabinOn&&__mzDrivingCar()&&!__mzHitch);
  const {x,y,z}=F9.position;
  const player=d9&&!__mzBusDriver.active&&(__mzGame.weatherCfg.lamps||__mzRadio?.high)?{
    x,y,z,heading:F9.rotation.y,halfLength:Math.abs(__mzGame.preset.plateMount[1]*F9.scale.z),
    braking,player:true,high:!!__mzRadio?.high,grade:-Math.sin(F9.rotation.x),
  }:null;
  updateStreetMap(__mzTHREE,o9,s9,K(o9,s9),f9,__mzStreetGrid,__mzFill,__mzTrees(),
    __mzSunOffset,__mzSunShade,!v7.shadowMap.enabled);
  const lights=__mzStreetLighting.update(dt,_7,o9,K(o9,s9)+a9,s9,__mzU.dark.value,atmosphere.wet.value,
    f9,x7,player,dxt,__mzTraffic.visible,__mzBus.lines);
  __mzLakeReflections.update(v7,_7,atmosphere.time.value,__mzU.dark.value,atmosphere.wet.value,f9,x7,__mzLowDetail(),__mzViewResetRevision);
  if(x7||f9||fullResolution||__mzHitch||(__mzCabinOn&&__mzDrivingCar()))__mzStreetPass?.release();
  if(!f9&&__mzHitch&&__mzFirstPerson&&!__mzHitch.line&&__mzHitch.model!=='taxi'&&!__mzHitch.openSeat){
    // Hide only this frame's occupied mesh, keeping nearby cars and foliage.
    const {actor,bus}=__mzHitch,shell=actor.shell,shown=shell?.visible;
    if(shell)shell.visible=false;
    if(bus)__mzStreetBus.root.visible=true;
    try{__mzStreetLighting.render(v7,_7,lights);}
    finally{if(shell)shell.visible=shown;if(bus)__mzStreetBus.root.visible=false;}
    if(!bus)__mzRenderCabin(null,dt,false);
  }else if(!f9&&__mzCabinOn&&__mzDrivingCar()){
    // The physical speedometer is occluded by the spoke during steering.
    // Keep a native-size readout for narrow screens and active guidance.
    H('speed-hud').hidden=fullResolution||(_7.aspect>=1.15&&Math.abs(__mzSteer)<.25
      &&!__mzAuto?.active&&!__mzDispatch?.course);
    const visible=F9.visible;
    try{F9.visible=false;__mzStreetLighting.render(v7,_7,lights);}
    finally{F9.visible=visible;}
    __mzRenderCabin(null,dt,braking);
  }else{
    const draw=()=>__mzStreetLighting.render(v7,_7,lights);
    if(!x7&&!f9&&!fullResolution&&!__mzHitch){
      const pass=__mzStreetPass??=streetPass(__mzTHREE,v7);
      pass.draw(_7,draw,vxt,Math.abs(u9)>.025||m9.size>0);
    }else draw();
  }
}

function __mzUpdateOutside(dt, time, height, closeView, action) {
  if(d9&&!H('arrival-hint').hidden)__mzHideArrivalHint();
  __mzRenderLiftFace();
  __mzRememberStroll(time);
  if(__mzBus.aboard)__mzBus.movePassenger(m9,__mzWalkYaw-__mzBusLook,dt);
  __mzJourney.update();
  __mzRegionalWaiting(o9,s9,f9,time,__mzDispatch?.state.job);
  __mzCourierStations(o9,s9,f9);
  const westVisibility=It.smoothstep(-o9,2630,2990)*It.smoothstep(s9,355,770);
  const lakeVisibility=Math.round(Math.max(It.smoothstep(-s9,2750,3350),westVisibility*.83)*12)/12;
  const mountainVisibility=dashuBounds(o9,s9)?Math.round(It.smoothstep(height,130,222)*10)/10:0;
  if(lakeVisibility!==__mzLakeVisibility||mountainVisibility!==__mzMountainVisibility){
    __mzLakeVisibility=lakeVisibility;__mzMountainVisibility=mountainVisibility;__mzSyncFog();
  }
  atmosphere.time.value=time;
  // 22:30 to 06:00. The late shift winds down over several in-game hours.
  atmosphere.late.value=day.stage===3?It.smoothstep(day.within,8,103):0;
  atmosphere.wet.value=It.damp(atmosphere.wet.value,__mzWetTarget,__mzWetTarget?4.8:2.2,dt);
  const wet=atmosphere.wet.value;
  __mzCity.observe(()=>[...z9.wasNear.map(c=>c.position),...__mzTraffic.visible.map(c=>c.pose),
    ...__mzBus.lines.map(line=>line.bus),__mzTaxi.body]);
  __mzRegional.update(o9,s9,vxt/1000);
  __mzFill.transit.update(o9,s9,a9,vxt/1000,false);
  __mzFill.stream?.update(o9,s9);
  __mzElevated.update(o9,s9,__mzU.dark.value,wet);
  __mzCover.update(o9,s9,f9?150:0,x7);
  __mzGardens.update(o9,s9,f9,x7);
  __mzSections.update(o9,s9,f9);
  if(!f9)__mzCyclists.stream(__mzSections,o9,s9,__mzHitch?.actor);
  __mzDetails?.update(o9,s9,time,__mzU.dark.value,f9,x7||renderScale.constrained);
  __mzCampusRoads?.update(o9,s9,f9);
  if(__mzTrees().update(o9,s9,f9,x7,dashuBounds(o9,s9)))v7.shadowMap.needsUpdate=true;
  __mzSwan.update(o9,s9,time,__mzU.dark.value,wet,f9);
  __mzStations.passengers({x:o9,z:s9,overview:f9},time);
  __mzSamsNorth.update(o9,s9,time,f9,__mzU.dark.value);
  __mzCulture.update(o9,s9,time,__mzU.dark.value,f9);
  __mzFeicui.update(o9,s9,time,__mzU.dark.value,wet,f9);
  __mzQingyuan.update(__mzCampusPlayer(),time,dt,__mzU.dark.value);
  const penalty=__mzPenaltyPlayer();
  __mzAquatics?.update(penalty,time);
  __mzNanyan.update(penalty,time,__mzU.dark.value,wet);
  __mzLuogang.update(penalty,time,__mzU.dark.value,wet,P9.userData.mzRig);
  __mzSouth.update(penalty,time);
  __mzLeijie.update(penalty,time,__mzU.dark.value);
  __mzDashu.update(penalty,time,__mzU.dark.value,wet,x7);
  __mzZoo.update(penalty,time,__mzU.dark.value,wet,x7);
  __mzBotanic.update(penalty,time,__mzU.dark.value,wet,x7);
  __mzBotanicTransit.update(o9,s9,time,f9,x7);
  __mzPool.update(o9,s9,time,f9,x7,day.minute);
  __mzOldTown.update(penalty,time,__mzU.dark.value,wet,day.minute,x7);
  __mzBike.update(o9,s9,height,c9,u9,__mzSteer,dt,time,closeView,f9,__mzWrap(__mzCamYaw-c9),__mzCamPitch);
  __mzSwanStreets.update(o9,s9,time,__mzU.dark.value,f9,x7);
  __mzLotusLanding?.update(o9,s9,f9);
  __mzCross(o9,s9,time,f9,{rain:__mzGame.weather==='rain',smooth:x7,y:height,yaw:__mzCamYaw,
    listen:!d9&&!__mzBike.riding&&!__mzBus.aboard&&!__mzTaxi.aboard});
  __mzRoadWater(o9,s9,height,__mzCamYaw,time,__mzTraffic.samples.length?dxt.concat(__mzTraffic.samples):dxt,__mzBus.bus,d9&&!__mzBusDriver.active?{x:o9,z:s9,y:height,speed:Math.abs(u9),heading:c9}:null,f9);
  __mzRunyuanCourt(o9,s9,f9);__mzShore(o9,s9,f9,x7,time,day.stage);__mzDoors.update(o9,s9,f9);__mzTimesSampleUpdate();__mzBuildings?.update(o9,s9,f9||a9>50);__mzFill.updateParking(o9,s9,f9||a9>50);__mzRoadSigns.update(o9,s9,f9,time);
  __mzStadium.update(o9,s9,f9);__mzStadiumApproach.update(o9,s9,f9,time);
  __mzHechai.update({x:o9,z:s9,overview:f9},time);
  __mzMarkets.update(o9,s9,f9,time,dt,__mzU.dark.value);
  __mzWalkLinks?.update(o9,s9,time,f9,{smooth:x7,street:!C9&&!_9?.active&&!v9?.active&&!E9?.active&&!__mzGarageActive&&Math.abs(a9)<1.3});
  __mzMarkets.carry(P9.userData.mzRig,time,!d9&&!f9&&!__mzBike.riding&&!__mzBus.aboard);
  __mzTown.update(o9,s9,f9,time);__mzStreetLife.update(o9,s9,height,d9,f9,time,dt,x7,
    {street:!C9&&!_9?.active&&!v9?.active&&!E9?.active&&!__mzGarageActive&&Math.abs(a9)<1.3,weather:__mzGame.weather});
  __mzCivic.update(o9,s9,f9,x7,time);
  __mzFurniture.update(o9,s9,f9,x7,time);__mzMedia.update(o9,s9,f9,x7);
  __mzCycles.update(o9,s9,f9,day.minute);
  __mzCyclists.update(o9,s9,time,dt,f9);
  if(__mzPlayerFan)__mzPlayerFan.visible=false;
  __mzLandmarks.update(o9,s9,time,dt,d9,f9,__mzGame.weather,a9);
  __mzDistrict.update({ x: o9, z: s9, time, camera: _7, overview: f9, smooth: x7 });
  __mzRetail.update(o9,s9,time,dt,f9,x7,day.minute);
  __mzNeighborhoods.update(dt,o9,s9,height,c9,d9,f9,!!__mzHitch,__mzBusDriver.active?__mzBus.lines[0].bus:Cy);
  if(__mzHitch?.key.startsWith('lane-'))__mzFollowNPC();
  __mzShadow.visible = !d9 && !__mzBike.riding && !f9 && (!closeView || __mzFirstPerson);
  __mzShadow.position.set(o9, height + .145, s9);
  __mzShadow.rotation.y = c9;
  __mzCarShadow.visible = !f9 && F9.position.distanceToSquared(_7.position) < 115 * 115;
  __mzCarShadow.position.copy(F9.position);
  __mzCarShadow.position.y += .062;
  __mzCarShadow.rotation.copy(F9.rotation);
  __mzCarShadow.scale.set(Cy.halfWidth/1.14,1,Cy.halfLength/2.34);
  const portal=__mzPortal();
  if(!__mzIndicator){
    __mzIndicator=new yn();const mat=new Dr({color:0xffa920,toneMapped:false});
    for(const z of [-1.93,2.01]){const bulb=new I(__mzNeighborhoods.materials.ball,mat);bulb.position.set(-.83,.65,z);bulb.scale.set(.16,.09,.08);__mzIndicator.add(bulb);}F9.add(__mzIndicator);
  }
  __mzIndicator.visible=!!portal&&Math.floor(time*2.5)%2===0;
  for(const entry of __mzGaragePortals){entry.group.visible=!f9&&Math.hypot(entry.x-o9,entry.z-s9)<175;entry.arm.rotation.z=0;}
  const cycleAction=__mzBike.riding&&__mzBike.prompt(o9,s9,u9,a9);
  const football=__mzNanyan.football;
  const foodPrompt=__mzDispatch.state.job?.mode==='courier'&&__mzJobAction;
  const taxiPrompt=__mzTaxi.prompt(__mzTaxiPlayer());
  const prompt=__mzBusDriver.prompt(__mzDispatchPlayer())||(taxiPrompt!=='叫车'&&taxiPrompt)||football.prompt(penalty)||football.nearby(penalty)||__mzLuogang.kite.prompt(penalty)||foodPrompt||cycleAction||__mzQingyuan.race.prompt(__mzCampusPlayer())||(__mzBus.aboard&&__mzBus.prompt(o9,s9))||__mzJobAction||
    (__mzBench?"起身":portal?"打灯取票入库":"")||(!d9&&!f9&&Math.abs(a9)<.7&&__mzBus.prompt(o9,s9))||__mzLandmarks.prompt;
  const choices=prompt||action?[]:__mzStreetChoices(),choice=__mzGetStreetChoice(choices);
  __mzDrawStreetChoice(choices,choice);
  const actionPrompt=prompt||action||choice?.prompt||(__mzStreetCar?(Math.abs(u9)>1.3?'先刹车再下车':'停车下车'):taxiPrompt);
  H('air-links').hidden=true;
  __mzSyncSouthCab();
  __mzHailButton();
  const entry=__mzMetroDoor();
  __mzShowAction(__mzHitch?'下车':entry?(entry.viaLift?'直梯进站 · ':'扶梯进站 · ')+entry.name:__mzAccessOnFoot()&&__mzAtTerminal()?'进入'+__mzTerminalDoor.name:actionPrompt);
  if(__mzHitch){P9.visible=false;__mzShadow.visible=false;}
  H('touch-controls').toggleAttribute('data-taxi-passenger',__mzTaxi.aboard||!!__mzHitch);
  if (!__mzAmbientSite || time >= __mzAmbientSite.at || __mzAmbientSite.key !== w9) {
    const local=__mzAtlas.at(o9,s9,a9);
    const zone=__mzQuarter(o9,s9,__mzCity?.at(o9,s9)?.zone).key;
    const sound=__mzStreetRegion(local.kind,zone,Math.abs(a9)<1&&__mzDetails?.nearby(o9,s9));
    __mzAmbientSite={at:time+.4,key:w9,sound,name:local.name};
  }
  __mzRoofSound=__mzShelter(o9,s9,height,time,__mzGame.weather==='rain',d9,dxt);
  if(__mzBus.aboard){
    P9.visible=false;__mzShadow.visible=false;
    if(__mzBusFirst)__mzBus.view(_7,__mzWalkYaw-__mzBusLook,__mzCamPitch);
  }
  if(__mzTaxi.aboard){
    P9.visible=false;__mzShadow.visible=false;
    if(__mzFirstPerson&&!f9)__mzTaxi.view(_7,__mzWrap(__mzWalkYaw-__mzTaxiLook),__mzCamPitch,true);
  }
  if(__mzBench&&!__mzBenchFirst){
    P9.position.y=K(o9,s9)+.488-P9.userData.mzRig.thighL.position.y*P9.scale.y;
    const rig=P9.userData.mzRig;
    if(rig)for(const side of ['L','R']){
      rig['thigh'+side].rotation.x=-1.54;rig['shin'+side].rotation.x=1.54;
    }
  }else if(__mzBench){P9.visible=false;__mzShadow.visible=false;const y=K(o9,s9)+1.03;_7.position.set(o9,y,s9);_7.lookAt(o9+8*Math.sin(__mzWalkYaw),y+8*Math.tan(Q),s9+8*Math.cos(__mzWalkYaw));}
  __mzJournal.update({
    x: o9, z: s9, elevation: a9, camYaw: __mzCamYaw, time, weather: __mzGame.weather,
    driving: d9||__mzBike.riding, ridingTransit:!!(__mzBus?.aboard||__mzTaxi?.aboard||__mzHitch),
    overview: f9, inside: false, location: __mzAmbientSite.name,
  });
}

let __mzGaragePortals=[],__mzGarage,__mzGarageSite,__mzGarageActive=false,__mzGarageRooms=new Map();
let __mzCross,__mzRoadWater,__mzBench=null,__mzIndicator;
function __mzInitBlocks(){
  const ctx={T:__mzTHREE,materials:__mzNeighborhoods.materials,seated:__mzPerson};
  __mzGaragePortals=approaches(ctx,U,K);
  for(const portal of __mzGaragePortals)e9[portal.key]=portal.spawn;
  __mzCross=crossingViews(ctx,U,K,__mzRoadSigns.junctions.sites,{
    clear:(x,z)=>__mzDoorClear(x,z,0)&&!__mzAtlas.waterAt(x,z),glow:__mzGlow,
    cue:(gain,pan)=>__mzAudio.streetEvent('crossing',gain,pan),
  });
  let soundProbe;const rotation={x:0,y:0,z:0,w:1};
  __mzRoadWater=roadWeather(ctx,U,K,__mzAudio,(x,y,z,X,Y,Z)=>{
    const dx=X-x,dy=Y-y,dz=Z-z,len=Math.hypot(dx,dy,dz);
    soundProbe??=new H9.Ball(.17);
    for(let d=.85;d<len-.7;d+=1.45){const f=d/len,X=x+dx*f,Z=z+dz*f;
      if(B9.intersectionWithShape({x:X,y:y+dy*f-K(X,Z),z:Z},rotation,soundProbe))return true;}
    return false;
  });
}
function __mzSit(x,z,yaw,stand){__mzBenchFirst=true;__mzBench=[x,z,stand];o9=x;s9=z;u9=0;m9.clear();__mzResetView(yaw,-.08);}
function __mzPortal(){
 if(!d9||__mzBusDriver?.active||f9||C9||Math.abs(a9)>.65||Math.abs(u9)>1.6)return null;
 return __mzGaragePortals.find(p=>{const [x,z]=p.local(o9,s9);return Math.abs(x)<2.65&&z>=-11&&z<2&&Math.cos(c9-p.yaw)>.2;});
}
function __mzGateBlocks(x,z,car,heading=0,body=car?defaultCarBody:walkingBody){
 return __mzGaragePortals.some(p=>{if(Math.abs(x-p.x)>8||Math.abs(z-p.z)>8)return false;
   const [lx,lz]=p.local(x,z),q=footprint(lx,lz,heading-p.yaw,body);
   return boxDepth(q,-.26,.06,2.4,.07)>0||boxDepth(q,-2.70,-1.48,.17,.18)>0||
     boxDepth(q,-3.05,1.6,.13,1.725)>0||boxDepth(q,3.05,1.6,.13,1.725)>0;});
}
function __mzGarageReset(){
 __mzBench=null;
 if(!__mzGarageSite)return;
 U.add(F9);const [x,z,yaw]=__mzGarageSite.spawn;F9.position.set(x,K(x,z)+.1,z);F9.rotation.set(0,yaw,0);F9.visible=true;
 __mzGarageActive=false;__mzGarage=null;__mzGarageSite=null;D9(false);N9.disabled=false;
}
function __mzReturnLift(){
 if(v9?.active)v9.leave();if(_9?.active)_9.leave();y9.hidden=true;
 __mzGarageActive=true;__mzGarage.returnLift();m9.clear();__mzAudio.playDoorChime();
}
function __mzGarageUse(){
 if(__mzBench){
  if(__mzBench[2]){[o9,s9]=__mzBench[2];a9=0;}
  __mzBench=null;u9=0;m9.clear();return true;
 }
 if(__mzGarageActive){
   const result=__mzGarage.use();m9.clear();
   if(result==='street'){
     const [x,z,yaw]=__mzGarageSite.spawn;__mzGarageReset();__mzBusExit(x,z,yaw+Math.PI);d9=true;V9=new H9.Ball(1.15);
     F9.position.set(x,K(x,z)+.1,z);F9.rotation.set(0,c9,0);H('status').textContent='已驶出地库';
   }else if(result==='store'){
     __mzGarageActive=false;d9=false;
     if(__mzGarageSite.key==='parkingMallB'){b9(0);v9.arriveParking();}else{Ybt();_9.arriveParking();}
     __mzAudio.playDoorChime();__mzGame.showToast('到达卖场一层','停车凭条　'+__mzGarage.pose().ticket.id);
   }else if(result==='park')__mzGame.showToast('已停车　'+__mzGarage.pose().ticket.id,'步行前往本层客梯，返回时凭车位号找车。');
   return true;
 }
 if(__mzGarageSite&&(v9?.active&&v9.garageLift||_9?.active&&_9.garageLift)){__mzReturnLift();return true;}
 const site=__mzPortal();if(!site)return false;
 __mzGarageSite=site;__mzGarage=__mzGarageRooms.get(site.key);
 if(!__mzGarage){__mzGarage=garageRoom(__mzTHREE,__mzNeighborhoods.materials,site,F9);__mzGarageRooms.set(site.key,__mzGarage);}
 __mzGarage.start();site.arm.rotation.z=1.43;__mzGarageActive=true;u9=0;m9.clear();D9(true);N9.disabled=true;
 __mzGame.showToast(site.name+' · 已取票','沿坡道下行，绿灯车位内停稳后按 F。');return true;
}
function __mzGarageFrame(t,n){
 const step=__mzGarage.move(m9,t);
 if(__mzLeg?.stage==='garage'){
  if(step==='park')__mzLegLabel('已停入 '+__mzGarage.pose().ticket.id+' · 步行至客梯');
  if(step==='blocked')__mzStopAuto('车库通道受阻，已交还控制');
  if(step==='lift'){
   const leg=__mzLeg;
   __mzGarageUse();
   if(leg.item.key==='greenParty'&&v9?.active){
    const walk=v9.walkToShop();
    if(walk){leg.stage='shop';leg.step=walk;__mzLeg=leg;__mzLegLabel('一楼 · 步行至绿光派对');return;}
   }
   __mzStopAuto();return;
  }
 }
 const p=__mzGarage.pose(),a=__mzGarage.action();
 H('mode').textContent=__mzGarageSite.name+' · 地下停车场';
 H('status').textContent=p.ticket?'停车凭条　'+p.ticket.id+'　｜　客梯位于每层深处左侧':'B1 青绿区　／　B2 靛蓝区　｜　靠右下行';
 H('ride').textContent=a?a+' F':p.driving?'车库慢行':'步行找车';const btn=H('indoor-prompt');btn.hidden=!a;btn.textContent=a+' F';
 __mzTouch(p.driving,true,a);H('speed-hud').hidden=true;
 __mzAudio.update({dt:t,time:n,driving:p.driving,speed:p.speed,paused:true,room:'indoor'});
 if(n*1000-G9>=100){G9=n*1000;__mzGarage.drawMap(k9.canvas);}
 __mzGarage.render(v7,_7.aspect,__mzCabinOn,__mzLook.zoom);
 if(p.driving&&__mzCabinOn)__mzRenderCabin(p,t,m9.has('Space'));
}

let __mzAuto,__mzFootNetwork,__mzParty;
let __mzParking,__mzLeg;
function __mzTripChoice(item,start){
 const options=__mzParking.options(item),first=options[0],garage=first?.garage;
 const own=start.mode==='home';
 if(own&&(!F9.visible||__mzStreetCar||__mzGarageSite))return;
 const toCar=Math.ceil(Math.hypot(o9-F9.position.x,s9-F9.position.z));
 const label=garage?garage.name+'地库 · 泊车乘梯':
  first?'停入'+first.text+' · 步行约 '+Math.ceil(first.bay.d)+' 米':'驾车到附近 · 下车后自动步行';
 return {options,label:(own?'下楼取车 '+toCar+' 米 · ':'')+label+'　›'};
}
function __mzLegLabel(text){
 H('travel-hud').hidden=false;H('travel-place').textContent=__mzLeg.item.text;
 H('travel-progress').textContent=text;
}
function __mzLegFrame(dt){
 const leg=__mzLeg;
 if(!leg)return;
 if(__mzAuto.active){
  if(leg.stage!=='approach'||!leg.stop?.garage||__mzPortal()!==leg.stop.garage)return;
  __mzAuto.stop();leg.stage='entered';
 }
 if(m9.forward||m9.left||m9.has('Space')||document.querySelector('dialog[open]')){
  __mzStopAuto('已接管行程');return;
 }
 function begin(p,mode){
  if(__mzAuto.start(__mzDispatchPlayer(),{...p,task:true,leg:true},mode))return true;
  __mzStopAuto();return false;
 }
 function approach(){
  const stop=leg.transfer.options.find(s=>!s.bay||__mzParking.free(s.bay));
  leg.stop=stop;leg.stage='approach';
  if(stop?.garage&&__mzPortal()===stop.garage){leg.stage='entered';return;}
  const dest=stop??leg.item.entrance??leg.item;
  if(Math.hypot(o9-dest.coords[0],s9-dest.coords[1])<1.5){leg.stage='entered';return;}
  begin(dest,'car');
 }
 function walk(){
  const dest=leg.item.entrance??leg.item;__mzLeg=null;H('travel-hud').hidden=true;
  if(Math.hypot(o9-dest.coords[0],s9-dest.coords[1])<1.5){__mzGame.showToast('已到达',leg.item.text);return;}
  __mzAuto.start(__mzDispatchPlayer(),dest,'foot');
 }
 if(leg.stage==='home'){
  if(!C9){__mzStopAuto();return;}
  const text=leg.step(dt);
  if(text!=='outside'){__mzLegLabel(text);return;}
  qbt(true);
  if(!leg.transfer){walk();return;}
  leg.stage='car';
  const {x,z}=F9.position,yaw=F9.rotation.y;
  if(Math.hypot(o9-x,s9-z)<3.4)return;
  const doors=[-2,2].map(side=>({x:x+Math.cos(yaw)*side,z:z-Math.sin(yaw)*side}))
   .filter(q=>__mzDoorClear(q.x,q.z,0)&&!__mzGardenHit(q.x,q.z,yaw,0,null))
   .sort((a,b)=>Math.hypot(o9-a.x,s9-a.z)-Math.hypot(o9-b.x,s9-b.z));
  if(!doors.length){__mzStopAuto('座驾旁没有可用的步行落点');return;}
  begin({text:'步行到自用座驾',coords:[doors[0].x,doors[0].z],doors},'foot');return;
 }
 if(leg.stage==='car'){
  __mzLeg=null;__mzShownAction='own';gxt();__mzShownAction=null;
  if(!d9){H('travel-hud').hidden=true;__mzGame.showToast('未能上车，请走到座驾旁');return;}
  __mzLeg=leg;approach();return;
 }
 if(leg.stage==='approach'){approach();return;}
 if(leg.stage==='entered'){
  u9=0;
  if(leg.stop?.garage){
   const portal=leg.stop.garage;
   if(!__mzPortal()){
    const turn=__mzWrap(portal.yaw-c9);
    if(Math.abs(turn)>.08){
     const yaw=c9+It.clamp(turn,-dt*1.6,dt*1.6);
     if(__mzCanMove(o9,s9,yaw,{x:o9,z:s9,y:K(o9,s9)+a9,heading:c9,...Cy})!==null){c9=yaw;return;}
    }
   }
   if(__mzPortal()!==portal){
    // A passing vehicle can occupy the swept corner just as we turn into
    // the gate. Keep the trip, then approach from a second checked point.
    leg.delay=(leg.delay??0)+dt;
    __mzLegLabel('等待入口畅通 · 调整进库方向');
    if(leg.delay<1.4)return;
    leg.delay=0;
    const [,depth]=portal.local(o9,s9),coords=portal.at(0,depth< -6?-4.1:-8.8);
    leg.stage='approach';
    begin({...leg.stop,coords},'car');return;
   }
   if(__mzGarageUse()&&__mzGarage?.autoPark()){
    leg.stage='garage';__mzLegLabel('驶入车库 · 自动寻找车位');return;
   }
   __mzStopAuto('没有可以自动停入的车位');return;
  }
  __mzLeg=null;gxt();
  if(d9){H('travel-hud').hidden=true;__mzGame.showToast('车旁没有安全下车的位置');return;}
  walk();return;
 }
 if(leg.stage==='shop'){
  if(!v9?.active){__mzStopAuto();return;}
  if(leg.step(dt))__mzStopAuto('已到达绿光派对');
 }
}

function __mzDimensions(){return {width:2*(Cy?.halfWidth??1),height:F9?.userData.collisionBody?.height??defaultCarBody.height};}
function __mzWalkerInPath(x,z,heading,prev){
  return impacts.walkers.some(({p})=>Oy({x,z,y:K(x,z)+a9,heading,...Cy},p,.12)&&taxiDistance({x,z},p)<taxiDistance(prev,p));
}
function __mzDriveMode(){return d9?'car':__mzBike.riding?'bike':'foot';}
function __mzStopAuto(message){
  if(__mzLeg){
    __mzLeg=null;H('travel-hud').hidden=true;
    if(__mzGarageActive)__mzGarage.cancel();
    if(!__mzAuto?.active&&message)__mzGame.showToast(message);
  }
  if(!__mzAuto?.active)return;
  __mzAuto.stop(message);u9=__mzSteer=0;
}
function __mzSetupAuto(){
  const hud=H('travel-hud'),status=H('travel-progress');
  const stop=()=>__mzStopAuto('已停止自动前往');
  H('travel-stop').onclick=stop;
  H('touch-pace').addEventListener('pointerdown',()=>{if(d9||__mzBike.riding)stop();});
  H('touch-stick').addEventListener('pointermove',()=>{if(m9.left||m9.forward)stop();});
  window.addEventListener('blur',()=>__mzStopAuto());
  document.addEventListener('visibilitychange',()=>{if(document.hidden)__mzStopAuto();});
  window.addEventListener('keydown',event=>{
    if(!(__mzAuto.active||__mzLeg)||event.target instanceof HTMLInputElement||H('view-guide').open)return;
    if(['KeyW','KeyA','KeyS','KeyD','ArrowLeft','ArrowUp','ArrowDown','ArrowRight','Space','KeyF','Escape'].includes(event.code))stop();
  },true);
  __mzAuto=autoTravel({
    entrances:item=>(item.station?.keys??[]).map(key=>__mzAtlas.all.get(key)),
    simulation:__mzCity,carLanes:path=>__mzElevated.route(driveLanePath(path)),
    dropoff:seed=>__mzCampusRoads?.dropoffs.get(seed),
    speedLimit:(p,exitAt)=>Math.min(__mzElevated.pace(p.x,p.z,K(p.x,p.z)+p.level),__mzRoadSigns.junctions.speedLimit(p.t,{
      x:p.x,z:p.z,y:K(p.x,p.z)+p.level,heading:p.bodyYaw,exitAt,cycling:p.cycling,halfLength:p.cycling?.84:Cy.halfLength,
    },atmosphere.wet.value)),
    network:mode=>mode==='foot'?__mzFootNetwork():mode==='car'?__mzNavigation:__mzBikeNavigation(),
    placeWalk:(p,item,clear)=>__mzBotanic?.walkingRoute(p,item,clear),
    footPace:__mzFootPace,
    // A parked bike may have room to roll, but no room to pivot between
    // its neighbours. Insert one checked motion in the existing route.
    cycleExit(p,goal,clear){
      if(!__mzBike.atDock(p.x,p.z)||Math.abs(p.speed)>.3)return;
      const h=p.bodyYaw,s=Math.sin(h),c=Math.cos(h);
      const turnOK=q=>{
        const turn=__mzWrap(Math.atan2(goal.x-q.x,goal.z-q.z)-h);
        const steps=Math.ceil(Math.abs(turn)/.14);
        const prev={x:q.x,z:q.z,y:K(q.x,q.z)+p.level,heading:h,...cycleBody};
        for(let i=1;i<=steps;i++){
          if(__mzCanMove(q.x,q.z,h+turn*i/steps,prev)===null)return false;
        }
        return true;
      };
      if(turnOK(p))return;
      const preferred=(goal.x-p.x)*s+(goal.z-p.z)*c>=0?1:-1;
      for(const dir of [preferred,-preferred]){
        let prev=p;
        for(let i=1;i<=15;i++){
          const q={x:p.x+dir*s*i*.2,z:p.z+dir*c*i*.2,heading:h,dir,motion:true,local:true,dock:true};
          if(!clear(prev,q))break;
          if(i>=6&&turnOK(q)&&clear(q,goal,.55))return q;
          prev=q;
        }
      }
    },
    footSurface(a,b){
      const dx=b.x-a.x,dz=b.z-a.z,h=Math.atan2(dx,dz);
      const steps=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.375));
      for(let i=1;i<=steps;i++){
        const x=a.x+i*dx/steps,z=a.z+i*dz/steps;
        if(__mzBodyHit(x,z,a9,h,walkingBody)||
           __mzSiteBlocked(x,z,a9,false,walkingBody,h))return false;
        if(F9.visible&&Oy({x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,...Cy},
          {x,z,y:K(x,z)+a9,radius:V9.radius},.02))return false;
      }
      return true;
    },
    surface:(x,z,h)=>__mzGroundUnderCar(x,z,h,a9),
    clear(a,b,limit=Infinity,throughBeds=false){
      const distance=Math.hypot(b.x-a.x,b.z-a.z);
      if(distance<.01)return true;
      const h=b.motion?b.heading:Math.atan2(b.x-a.x,b.z-a.z),length=Math.min(limit,distance);
      // Search, smoothing and the short braking probe must sample exactly
      // the same prefix. A slightly longer edge used to skip a corner that
      // the 2.5 m probe then rediscovered on every frame.
      const stride=d9&&!b.motion?.5:.15625;
      const steps=Math.ceil(length/stride);
      let prev={x:a.x,z:a.z,y:K(a.x,a.z)+a9,heading:a.heading??a.bodyYaw??h,...Cy};
      for(let i=1;i<=steps;i++){
        const f=Math.min(length,i*stride)/distance,x=a.x+(b.x-a.x)*f,z=a.z+(b.z-a.z)*f;
        if(!d9&&F9.visible&&Oy({x:F9.position.x,y:F9.position.y,z:F9.position.z,heading:F9.rotation.y,...Cy},
          {x,z,y:K(x,z)+a9,radius:V9.radius},.02))return false;
        if(d9&&__mzWalkerInPath(x,z,h,prev))return false;
        const level=__mzCanMove(x,z,h,prev,throughBeds);
        if(level===null||Math.abs(level)<.2&&__mzAtlas.waterAt(x,z)&&!__mzNavigation.onRoad(x,z,3))return false;
        prev={x,z,y:K(x,z)+level,heading:h,...Cy};
      }
      return true;
    },
    hud(label,name,metres){
      hud.hidden=!label;
      if(!label)return;
      if(H('travel-place').textContent!==name)H('travel-place').textContent=name;
      const line=label+' · '+(metres>999?(metres/1000).toFixed(1)+' 公里':metres+' 米');
      if(status.textContent!==line)status.textContent=line;
    },
    notify:(title,msg)=>__mzGame.showToast(title,msg),
    arrive(item,gap,mode){
      if(item.leg&&__mzLeg){
        if(__mzLeg.stage==='approach')__mzLeg.stage='entered';
        __mzLegLabel('已到达 · 正在换乘');return;
      }
      if(gap<=5){if(!item.task){w9=item.key;__mzPlaces.visited(w9);}__mzGame.showToast('已到达',item.text);}
      else __mzGame.showToast('已在附近停下','距'+item.text+'还有 '+gap+' 米，建议下车步行');
    },
  });
}
function __mzStartAuto(item,index){
  __mzCloseDock('menu');document.activeElement?.blur();
  const p=__mzDispatchPlayer();
  if(!p.outside||p.photo||p.overview||__mzLandmarks.inside||__mzDispatch.active||
    ['countdown','running'].includes(__mzDispatch.raceSnapshot().phase)){
    __mzGame.showToast('请先回到街道，结束当前活动');return;
  }
  if(Y9>=0)H('tour').click();
  __mzStopAuto();
  if(__mzAuto.start(p,item,__mzDriveMode(),index)){
    if(!item.task)__mzDispatch.clearPlace();m9.clear();H('stroll-quick').hidden=true;
    __mzGame.showToast('已开启自动前往','手动控制或点「停止」即可接管');
  }
}
function __mzAutoFrame(player,dt){
  if(!__mzAuto?.active)return;
  if(!player.outside||player.photo||player.overview||__mzDriveMode()!==__mzAuto.mode||
    __mzLandmarks.inside||m9.forward||m9.left||m9.has('Space')||m9.has('KeyW')||m9.has('KeyA')||m9.has('KeyS')||m9.has('KeyD')||
    H('menu-dock').classList.contains('open')||document.querySelector('dialog[open]')){
    __mzStopAuto('已退出自动前往');return;
  }
  const move=__mzAuto.tick({...player,electric:__mzBike.electric},dt);
  if(!move)u9=__mzSteer=0;
  return move;
}

// Allow mapped road surfaces to continue a short way through overlapping
// survey margins. Retain the outer guard, water, decks and object collisions.
function __mzStreetBounds(x,z,radius){
  if(__mzFill?.outer)return cityBounds(x,z,radius);
  if(cityBounds(x,z,radius)||__mzRegional?.inside(x,z,radius))return true;
  return cityBounds(x,z,-60)&&__mzNavigation.onRoad(x,z,5.4-radius)&&!__mzAtlas.waterAt(x,z);
}

let __mzBlockedSince=0,__mzNextHint=0;
function __mzGardenHit(x,z,heading,level,prev,throughBeds=false){
  const dims=__mzPlayerBody();
  return __mzGardens?.blocks({x,z,heading,...dims},level,prev,throughBeds)||__mzDetails?.blocks({x,z,heading,...dims},level,prev);
}
function __mzReserveCycleBays(lanes){
  for(const site of __mzCycles.sites){
    const end=site.span/2;
    lanes.line(...site.world(-end,0),...site.world(end,0),1.12);
  }
}
function __mzReserveLanes(){
  const lanes=laneReservations();
  __mzCampusRoads?.reserve(lanes);
  reserveCrossings(__mzRoadSigns.junctions.sites,lanes);
  __mzReserveCycleBays(lanes);
  const band=(x,z,yaw,half,width)=>{
    const dx=Math.sin(yaw)*half,dz=Math.cos(yaw)*half;
    lanes.line(x-dx,z-dz,x+dx,z+dz,width);
  };
  for(const p of __mzStreetLife.paths)band(p.x,p.z,p.yaw,p.half,1.17);
  for(const {path} of __mzSwanStreets.runs)lanes.path(path,.61);
  for(const {row:[x,z,yaw,w]} of __mzSwanStreets.xwalks)band(x,z,yaw+Math.PI/2,w/2+1.35,1.32);
  for(const path of [ahe,ly,...toe])lanes.path(path,1.65);
  for(const off of [66.8,67.95])lanes.path([uy(off,-30.3),uy(off,11.6)],.88);
  for(const link of __mzWalkLinks.links){
    lanes.path(link.points,link.half+.18);
    if(link.landing)lanes.path(link.landing.breaks.map(t=>link.landing.at(t)),.95);
  }
  for(const track of [...__mzNanyan.access.paths,...__mzNanyan.access.cross])
    lanes.path(track.breaks.map(t=>track.at(t)),1.76);
  for(const [x,z,yaw,half,r] of __mzCyclists.streets)band(x,z,yaw,half,r+.6);
  for(const c of __mzCyclists.couriers)if(c.street>=0)
    lanes.course({total:c.period*4.5,at:d=>c.sample(d/4.5)},.66);
  for(const site of __mzNeighborhoods.sites)lanes.course(site.loop,1.4);
  for(const track of new Set(__mzTraffic.cars.map(car=>car.course)))lanes.course(track,1.38);
  for(const line of __mzBus.lines)lanes.course(line.course,1.79);
  for(const track of Q7.concat(Nbt))lanes.path(track.points.map(p=>[p.x,p.y]),1.65);
  for(const offset of [4.05,-13.25])lanes.path([uy(-93,offset),uy(119,offset)],1.45);
  return lanes;
}
function __mzBlockedHint(x,z,h,attempt,time){
  if(!d9||!attempt||__mzAuto?.active||__mzBusDriver.active){__mzBlockedSince=0;return;}
  if(!__mzBlockedSince)__mzBlockedSince=time;
  if(time-__mzBlockedSince<.48||time<__mzNextHint)return;
  const level=Il(x,z,a9);
  let message='前方有车辆或行人，请稍候或绕行';
  if(!__mzStreetBounds(x,z,V9.radius))message='已到街区边界，请转向返回';
  else if(!Number.isFinite(level)||Math.abs(level-a9)>=.66)message='前方路面有高差，请从坡道通行';
  else if(__mzOffRoadSolid(x,z,h,level))message='前方是水域，请从桥面通行';
  else if(__mzGateBlocks(x,z,true,h,__mzPlayerBody()))message='车库入口，请在闸机前停车互动';
  else if(__mzSiteBlocked(x,z,level,true,__mzPlayerBody(),h)||cse(x,z)||Math.abs(level)<.66&&ec(x,z)||__mzLandmarks?.blocks(x,z,h,true))
    message=__mzAtlas.waterAt(x,z)?'前方是水域，请从桥面通行':'前方不允许车辆进入，可下车步行';
  else if(__mzBodyHit(x,z,level,h,__mzPlayerBody()))message='车身碰到障碍物，请倒车调整方向';
  __mzGame.showToast(message);__mzNextHint=time+5;
}

// A passenger follows the original route actor. Never detach the car or take
// ownership of the pool mesh, which may represent another vehicle next frame.
let __mzHitch=null,__mzHailing=false;
function __mzMayHail(){
  return h9&&!d9&&!f9&&!__mzHitch&&!__mzBike.riding&&__mzCampusPlayer().outside&&
    !__mzGame.photoMode&&!__mzLandmarks.inside&&!__mzAuto?.active&&Y9<0;
}
const __mzRideNames={bike:'自行车',scooter:'电动车',suv:'SUV',hatch:'两厢车',truck:'厢式货车',bus:'公交车',sedan:'轿车',taxi:'出租车'};
function __mzRideModel(actor){
  if(actor.riderStyle?.trike)return null;
  if(actor.cycleType!=null)return actor.cycleType<2?'bike':'scooter';
  const data=actor.streetVehicle?.userData;
  return data?.trafficLook?.model??data?.trafficBody;
}
function __mzRideOptions(range){
  const list=[],height=K(o9,s9)+a9;
  function offer(key,name,read,bus=false,actor,model="sedan",line){
    const p=read();
    if(!p||Math.abs(p.x-o9)>range||Math.abs(p.z-s9)>range||Math.abs(p.y-height)>1.1)return;
    const distance=Math.hypot(p.x-o9,p.z-s9);
    if(distance>range)return;
    // A street on the other side of a building is not a pickup point.
    for(let step=1;step<distance-1;step++){
      const x=o9+(p.x-o9)*step/distance,z=s9+(p.z-s9)*step/distance;
      if(!__mzDoorClear(x,z,a9)||a9<.68&&__mzAtlas.waterAt(x,z))return;
    }
    list.push({key,name,read,bus,p,distance,actor,model,line,openSeat:model==='bike'||model==='scooter'});
  }
  for(const actor of z9.wasNear){
    const p=actor.position;
    if(!p||actor.taken||Math.abs(p.x-o9)>range||Math.abs(p.z-s9)>range)continue;
    const model=__mzRideModel(actor);
    if(!model)continue;
    const name=actor.cycleType>=4?'配送电动车':actor.riderStyle?.title??actor.profile?.title??__mzRideNames[model]??'轿车';
    offer('main-'+actor.routeId,name,()=>!actor.taken&&actor.position,model==='bus',actor,model);
  }
  for(const car of __mzTraffic.visible){
    if(Math.abs(car.pose.x-o9)>range||Math.abs(car.pose.z-s9)>range)continue;
    offer('region-'+car.index,car.model==='taxi'?'出租车':car.profile?.title||car.profile?.service||__mzRideNames[car.model],()=>car.active&&!car.taken&&car.pose,false,car,car.model);
  }
  for(const site of __mzNeighborhoods.crossingCars){
    const actor=site.car;
    offer('lane-'+site.index,site.index%3?'轿车':'SUV',()=>actor===site.car&&{...actor.pose,
      y:__mzTaxiMap.height(actor.pose.x,actor.pose.z,actor.pose.bridge)+.145,speed:actor.speed},false,actor,site.index%3?"sedan":"suv");
  }
  __mzBus.lines.forEach((line,i)=>offer('bus-'+i,'公交车',()=>!line.manual&&line.bus,true,null,"bus",line));
  const trip=__mzTaxi.trip;
  if(trip&&trip.stage==='leaving')offer('cab','出租车',()=>__mzTaxi.trip===trip&&trip.pose,false,trip,'taxi');
  return list.sort((a,b)=>a.distance-b.distance);
}
function __mzToggleHail(){
  if(!__mzMayHail())return;
  __mzHailing=!__mzHailing;
  if(__mzHailing){
    const car=__mzRideOptions(7)[0];
    if(car)return __mzBoardNPC(car);
    __mzGame.showToast('正在拦车','靠近路边，有车经过时自动搭乘');
  }
  __mzHailButton();
}
function __mzHailButton(){
  const button=H('hail'),available=__mzMayHail();
  if(!available)__mzHailing=false;
  button.hidden=!available||!__mzHailing&&(__mzAtTerminal()||!!__mzMetroDoor());
  const label=(__mzHailing?'取消拦车':'拦车')+(matchMedia('(pointer: coarse)').matches?'':' G');
  if(button.textContent!==label)button.textContent=label;
}
function __mzBoardNPC(car){
  if(!__mzMayHail()||!car.read())return;
  __mzHitch={...car,last:[o9,s9,c9,a9],first:__mzFirstPerson,walk:g9,speed:0,nextCheck:0};
  __mzHailing=false;__mzFirstPerson=true;g9=false;car.line?.cabin.reset(true);__mzHideArrivalHint();
  Q=car.openSeat?-.145:car.bus?-.04:-.08;__mzResetView(car.p.heading,Q);m9.clear();u9=0;D9(true);
  __mzFollowNPC();__mzSyncCamBtn();__mzAudio.playDoorChime();
  __mzGame.showToast('已搭乘'+car.name,car.openSeat?'后座视角 · 拖动环视，随时下车':'跟随司机行驶 · 随时下车');
}
function __mzDropPoint(){
  const sideX=Math.cos(c9),sideZ=-Math.sin(c9);
  const edge=__mzNavigation.nearby({x:o9,z:s9})[0];
  const curb=edge&&edge.gap<14?Sl(edge.s.type,__mzTaxiMap.roadDetails[edge.s.way]??{})*.5+1.12:5;
  const center=edge?(edge.point.x-o9)*sideX+(edge.point.z-s9)*sideZ:0;
  const sides=[center-curb,center+curb].filter(d=>Math.abs(d)>=2.45&&Math.abs(d)<=10.5).sort((a,b)=>Math.abs(a)-Math.abs(b));
  for(const side of [...sides,-5.2,5.2,-3.6,3.6,-2.5,2.5,-7,7,-9,9])for(const along of [0,-1.8,1.8]){
    const x=o9+sideX*side-sideZ*along,z=s9+sideZ*side+sideX*along;
    const level=__mzCanMove(x,z,c9,null);
    if(level==null||!__mzSafeStreetPose([x,z,c9,level]))continue;
    if(Math.hypot(x-F9.position.x,z-F9.position.z)<2.8)continue;
    let open=true;
    for(let d=1;d<Math.abs(side);d++){
      const f=d/Math.abs(side);
      if(!__mzDoorClear(o9+(x-o9)*f,s9+(z-s9)*f,a9)){open=false;break;}
    }
    if(!open)continue;
    return [x,z,c9,level];
  }
}
function __mzExitNPC(terminal=false){
  const trip=__mzHitch;
  if(!trip)return;
  const [x,z,yaw,level]=__mzDropPoint()??trip.last;
  __mzHitch=null;__mzFirstPerson=trip.first;g9=trip.walk;
  __mzBusExit(x,z,yaw);a9=level;__mzSyncCamBtn();__mzAudio.playDoorChime();
  __mzGame.showToast(terminal?'车辆已到终点，已下车':'已下车','继续步行或搭乘下一辆车');
}
function __mzFollowNPC(){
  if(__mzHailing&&__mzMayHail()&&!document.querySelector('dialog[open],.dock.open')&&!__mzJournal.active){
    const car=__mzRideOptions(7)[0];
    if(car)return __mzBoardNPC(car);
  }
  const trip=__mzHitch;
  if(!trip)return;
  const p=trip.read();
  if(!p||![p.x,p.z,p.y,p.heading].every(Number.isFinite)||Math.hypot(p.x-o9,p.z-s9)>18)return __mzExitNPC(true);
  const turn=__mzWrap(p.heading-c9);
  trip.steer=It.damp(trip.steer??0,It.clamp(turn*12,-.8,.8),7,Math.min(.1,(vxt-(trip.time??vxt))*.001));
  trip.time=vxt;trip.braking=p.braking??trip.actor?.braking??false;
  trip.road=p.name;
  __mzWalkYaw=__mzWrap(__mzWalkYaw+turn);
  o9=p.x;s9=p.z;c9=p.heading;u9=0;trip.speed=p.speed??0;
  const level=p.y-K(o9,s9),floor=Il(o9,s9,level);
  a9=Number.isFinite(floor)&&Math.abs(floor-level)<.6?floor:level;
  if(vxt>trip.nextCheck){trip.last=__mzDropPoint()??trip.last;trip.nextCheck=vxt+500;}
}
let __mzStreetBus;
function __mzPassengerCamera(height){
  const {bus,line,model,openSeat,actor,speed}=__mzHitch;
  if(openSeat){
    // Look past the rider's shoulder without hiding their animated bike.
    const bicycle=model==='bike',courier=actor.cycleType>=4;
    const portrait=_7.aspect<.83;
    const side=(bicycle?.244:.29)*(portrait?.76:1);
    const back=(courier?1.05:bicycle?.847:.77)+(portrait?.12:0);
    const yaw=__mzCamYaw,pitch=__mzCamPitch;
    const x=o9-back*Math.sin(c9)-side*Math.cos(c9),z=s9-back*Math.cos(c9)+side*Math.sin(c9);
    const sway=bicycle?.012*Math.sin(vxt*.009)*Math.min(1,speed*.3):0;
    const y=(actor.position?.y??height)+(bicycle?1.776:courier?1.852:1.676)+sway;
    _7.position.set(x,y,z);_7.lookAt(x+Math.sin(yaw)*12,y+Math.tan(pitch)*12,z+Math.cos(yaw)*12);
    return;
  }
  if(line)return line.view(_7,__mzWrap(__mzCamYaw-c9),__mzCamPitch);
  const yaw=bus?__mzCamYaw:c9+It.clamp(__mzWrap(__mzCamYaw-c9),-2.356,2.356);
  const pitch=bus?__mzCamPitch:It.clamp(__mzCamPitch,-1.12,1.05);
  if(model==='taxi')return __mzTaxi.view(_7,yaw-c9,pitch,true);
  if(bus){
    if(!__mzStreetBus){
      const root=new __mzTHREE.Group();U.add(root);root.visible=false;
      const cabin=busCabin(__mzTHREE,__mzNeighborhoods.materials,root,__mzPerson,'城市公交',1);
      cabin.reset(true);__mzStreetBus={root,cabin};
    }
    const {root,cabin}=__mzStreetBus;
    root.position.set(o9,height+.09,s9);root.rotation.y=c9;
    root.visible=true;cabin.update(vxt/1000,[{name:__mzHitch.road||'繁华大道'}],-1,0);root.visible=false;
    return cabin.view(_7,yaw-c9,pitch,{x:o9,y:height,z:s9,heading:c9});
  }
  if(actor?.profile?.trailer){
    const x=o9+1.98*Math.sin(c9)-.58*Math.cos(c9),z=s9+1.98*Math.cos(c9)+.58*Math.sin(c9),y=height+2.60;
    _7.position.set(x,y,z);_7.lookAt(x+Math.sin(yaw)*16,y+Math.tan(pitch)*16-.32,z+Math.cos(yaw)*16);return;
  }
  const side=({truck:.592,suv:.416,hatch:.31})[model]??.36;
  const x=o9-side*Math.cos(c9),y=height+({truck:2.143,suv:1.54,hatch:1.19}[model]??1.29),z=s9+side*Math.sin(c9);
  _7.position.set(x,y,z);_7.lookAt(x+Math.sin(yaw)*16,y+Math.tan(pitch)*16-.32,z+Math.cos(yaw)*16);
}

// The old timetable supplies spawn positions outside the simulation radius.
// Inside it, route every ordinary vehicle before pickup. Keep the same actor,
// clock and collision controller when boarding, changing views and getting out.
function __mzRouteTraffic(){
  for(const actor of z9.wasNear){
    const p=actor.position;
    if(!p||actor.cycleType!=null||actor.taken||actor.roam||R9.includes(actor.streetVehicle))continue;
    if(actor.lastJoin&&Math.hypot(p.x-actor.lastJoin.x,p.z-actor.lastJoin.z)<4)continue;
    const longRig=actor.profile?.trailer;
    const route=__mzRoaming.create(p,!!longRig||__mzRideModel(actor)==='bus',longRig?{trailer:longRig,goal:'industry'}:undefined);
    if(!route){actor.lastJoin=p;continue;}
    delete actor.lastJoin;
    const start=actor.clock,speed=It.clamp(p.speed||7.5,5.8,11.5);
    actor.baseSample=actor.sample;actor.roam=route;
    actor.sample=time=>({...route.at((time-start)*speed),speed});
  }
}

// Use each exit's own surface approach. Transfers share a door, not a second
// invisible trigger. The station hall retains its normal transfer controls.
const __mzPortals=[];
let __mzTerminalDoor,__mzLiftRide;
function __mzInitAccess(select){
  __mzInstallView();
  __mzTerminalDoor=__mzDoors.gates.find(e=>e.key==='visit-luogangTerminalDoor');
  if(__mzTerminalDoor){
    const hall=new Option('骆岗机场 · T2 候机大厅 · 乘机与驾驶飞机','airportHall');
    const outside=select.querySelector('option[value="luogangTerminal"]');
    outside.before(hall);
  }
  for(const button of H('air-links').children){
    button.onclick=()=>{button.blur();__mzAirportQuick(button.dataset.air);};
  }
  const roofs=new Map();
  for(const [prefix,list] of [['tiandu',LZ],['huiyuan',BZ],['nanyanNorth',HZ],['school168',qZ],
      ['universityNorth',YZ],['hfut',o$],['hospital',[...h$,g$]],['museum',e1],['feicuiPark',t1]]){
    for(const item of list)roofs.set(prefix+'Station'+(item.letter??item.key),item.point);
  }
  for(const item of NZ)roofs.set(item.key,item.center);
  for(const [key,x,z] of [['metro',324.24,244.92],['metroA',459.48,246],['metroB',459,299.88],['metroC',314.76,299.64]])roofs.set(key,[x,z]);
  const stationLines=new Map();
  for(const [id,route] of Object.entries(Pge))for(const stop of route.stops){
    const list=stationLines.get(stop.name)??[];list.push(metroLineTitle(id));stationLines.set(stop.name,list);
  }
  const seen=new Set();
  for(const line of metroPortalOrder(Pge))for(const [index,stop] of Pge[line].stops.entries()){
    for(const key of new Set([stop.surface,...stop.keys,...(stop.exits??[]).map(e=>e.key)])){
      if(seen.has(key)||!e9[key]||key==='metroD1')continue;
      seen.add(key);
      const [x,z,yaw]=e9[key];
      const anchor=roofs.get(key),span=anchor?Math.hypot(anchor[0]-x,anchor[1]-z):0;
      const sin=Math.sin(yaw),cos=Math.cos(yaw);
      let depth=span?Math.max(1.5,span-6.8):key.startsWith('oldMetro-')||key.startsWith('botMetro-')?2.45:1.65;
      for(let d=.4;d<=depth+1;d+=.25){
        if(!__mzDoorClear(x+d*sin,z+d*cos,0)){depth=Math.max(.3,d-.75);break;}
      }
      __mzPortals.push({line,index,key,name:stop.name,x,z,yaw,sin,cos,depth,span});
      const option=select.querySelector('option[value="'+key+'"]');
      if(option)option.dataset.alias='地铁 地铁站 地铁口 扶梯 进站电梯 '+stationLines.get(stop.name).join(' ')+' '+stop.name+(stop.name.endsWith('站')?'':'站');
    }
  }
}
function __mzAccessOnFoot(){
  return h9&&!d9&&!f9&&!C9&&!v9?.active&&!E9?.active&&!_9?.active&&!__mzGarageActive&&Y9<0&&
    !__mzBench&&!__mzHitch&&!__mzBike?.riding&&!__mzTaxi?.aboard&&!__mzBus?.aboard&&Math.abs(a9)<.66;
}
function __mzMetroDoor(){
  if(!__mzAccessOnFoot())return;
  let best,score=Infinity;
  for(const door of __mzPortals){
    const dx=o9-door.x,dz=s9-door.z;
    if(Math.abs(dx)>Math.max(door.depth,door.span)+13||Math.abs(dz)>Math.max(door.depth,door.span)+13)continue;
    const along=dx*door.sin+dz*door.cos,side=dx*door.cos-dz*door.sin;
    const dist=Math.hypot(side,along-It.clamp(along,0,door.depth+1.45));
    if(dist<score&&dist<3.18&&along<door.depth+.98&&Math.abs(side)<(__mzStations.byKey.get(door.key).access.width/2-.08)){score=dist;
      const p=__mzStations.byKey.get(door.key);
      best=p.access.lift&&side<-.8?{...p,viaLift:true}:p;
    }
  }
  return best;
}
function __mzEnterMetro(entry){
  __mzHailing=false;__mzHideArrivalHint();u9=0;
  E9??=Uge();E9.enter(entry.index,entry.key,entry.line);E9.fromLift(!!entry.viaLift);
  D9(true);N9.disabled=true;k9.canvas.classList.remove('estate-map');
  __mzRunLift(entry,false);
}
function __mzLeaveMetro(key){
  const entry=__mzStations.byKey.get(key==='metroD1'?'metro':key);
  if(!entry)return;
  const lift=entry.access.lift&&E9.station.viaLift;
  H('place').value=entry.key;O9('rail-exit');
  __mzRunLift(lift?{...entry,viaLift:true}:entry,true);
}
function __mzRunLift(entry,up){
  m9.clear();__mzAudio.playDoorChime();
  const label=metroLevels(Pge[entry.line].stops[entry.index],entry.line)[0];
  const panel=H('entry-lift');
  panel.querySelector('strong').textContent=entry.name+'  ·  '+metroLineTitle(entry.line);
  panel.querySelector('small').textContent=up?'↑  返回地面':'↓  前往 '+label+' 站厅';
  panel.querySelector('b').textContent=up?label:'1F';
  const passage=entry.viaLift?null:metroPassage(__mzTHREE,__mzNeighborhoods.materials,entry,up,
    __mzStations.travellers??=[__mzPerson(1),__mzPerson(3)]);
  panel.hidden=!!passage;panel.style.setProperty('--opening','0%');
  __mzLiftRide={entry,up,label,start:vxt,passage};
  H('air-links').hidden=H('hail').hidden=H('nearby-prompt').hidden=H('street-target').hidden=true;
  __mzShowAction(passage?'跳过进出站':'跳过乘梯');
}
function __mzStopLift(){
  if(__mzLiftRide?.up){
    const entry=__mzLiftRide.entry;
    c9=__mzWrap(entry.yaw+Math.PI);__mzResetView(c9,0);
  }
  __mzLiftRide?.passage?.dispose();__mzLiftRide=null;H('entry-lift').hidden=true;
}
function __mzFinishLift(){
  const ride=__mzLiftRide,status=H('status');
  __mzStopLift();
  // Only retire the finished exit passage's own map text. A cleanup,
  // an inbound/active station or a later system message does not own it.
  if(ride?.up&&!E9?.active&&typeof ride.mapStatus==='string'&&status.textContent===ride.mapStatus){
    status.textContent='回到街面 · 可步行探索';
  }
}
function __mzLiftFrame(now,t){
  const {entry,up,label,start,passage}=__mzLiftRide;
  if(passage){
    const pace=m9.has('KeyW')?2.35:m9.has('KeyS')?0:1;
    const view=passage.frame(v7,_7.aspect,t,pace);
    H('mode').textContent=entry.name+' · '+(view.slope?(up?'上行扶梯':'下行扶梯'):'出入口通道');
    __mzLiftRide.mapStatus=H('status').textContent=(up?'去 '+entry.label+' 出口':'前往 '+label+' 站厅')+' · '+view.remaining+' m'+(pace===0?' · 已暂停':'');
    if(!view.done)return true;
    __mzFinishLift();__mzAudio.playDoorChime();return false;
  }
  const dt=(now-start)/1000,panel=H('entry-lift');
  H('mode').textContent=entry.name+' · 进出站电梯';
  if(dt>1.18&&!__mzLiftRide.arrival){
    panel.querySelector('b').textContent=up?'1F':label;
    __mzLiftRide.arrival=true;__mzAudio.playDoorChime();
  }
  const open=It.smoothstep(dt,1.49,2.24);
  panel.style.setProperty('--opening',open*101+'%');
  if(open>=1){__mzStopLift();return false;}
  return true;
}
let __mzStations;
function __mzRenderLiftFace(){
  __mzStations?.update(o9,s9,f9);
}
function __mzAtTerminal(){
  if(!__mzTerminalDoor||Math.abs(a9)>.6)return false;
  const dx=o9-7617.4,dz=s9+33,c=Math.cos(.087),s=Math.sin(.087);
  const z=dx*s+dz*c,x=dx*c-dz*s;
  return z<=-8.2&&z>=-28.2&&Math.abs(x)<(z<-18?15.4:8.4);
}
function __mzOpenTerminal(){
  __mzHailing=false;__mzHideArrivalHint();
  __mzUseStreet(__mzDoorAction(__mzTerminalDoor));
}
function __mzAirportQuick(where){
  if(!C9||!S9?.quick||S9.flying||S9.shopping)return;
  m9.clear();S9.quick(where,__mzGame.showToast);
}
function __mzWalkIn(x,z){
  if(!__mzAccessOnFoot())return;
  const entry=__mzMetroDoor(),dx=o9-x,dz=s9-z;
  if(entry){
    const along=(o9-entry.x)*entry.sin+(s9-entry.z)*entry.cos;
    const side=(o9-entry.x)*entry.cos-(s9-entry.z)*entry.sin;
    const step=dx*entry.sin+dz*entry.cos;
    if(Math.abs(side)<entry.access.width/2-.2&&along>=entry.depth&&along-step<entry.depth){
      __mzEnterMetro(entry);return true;
    }
  }
  const field=__mzLuogang.airfield,gate=field.door(o9,s9,a9);
  if(gate){
    const u=field.plan.axis.locate(o9,s9)[1];
    if(u>field.threshold&&field.plan.axis.locate(x,z)[1]<=field.threshold){
      __mzUseStreet(__mzDoorAction(gate));return true;
    }
  }
  if(__mzAtTerminal()){
    const c=Math.cos(.087),s=Math.sin(.087),front=(o9-7617.4)*s+(s9+33)*c;
    if(front< -22.0&&front-dx*s-dz*c>=-22.0&&Math.abs((o9-7617.4)*c-(s9+33)*s)<6.64){
      __mzOpenTerminal();return true;
    }
  }
}
