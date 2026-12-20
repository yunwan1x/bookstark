import {cityGroundFeed,localGroundBudget} from '../../traffic/city-ground-fleet.js';
import {jingkaiFeed,corridorRange,corridorBudget,distantCommuters} from '../../traffic/jingkai-fleet.js';
import {commercialVehicle,fitCommercial} from '../../commerce/commercial.js';
import {fleetPrint,roadProfile,dutyFor,districtRole,reserveCampaign} from '../../vehicles/fleet-art.js';
import {city} from '../../core/city-kit.js';
import {zoneAt,districtMods} from '../../world/district-mods.js';
import {impacts} from '../../traffic/drive-impact.js';
import {carPool,plateNumber} from '../../world/neighborhoods.js';
import {lod} from '../../core/city-simulation.js';
import {easeSpeed,followSpeed,indicator,routeTurn} from '../../traffic/traffic-flow.js';

const colours=['#c9cbc9','#394956','#7f8586','#e6e1d4','#754b45','#294c66','#687e76','#332f31'];
const size=23;
const cell=(x,z)=>`${x},${z}`;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

const trafficLoad=minute=>minute<360||minute>=1350?.48:minute<450?.73:1;

export function swanTraffic(ctx,scene,routes,height,signal,{simulation,validLane=()=>true,roaming,commuterRoaming,commuterMap,load,glow,makePlate,touchesCar,touchesWalker}){
  const {T}=ctx;
  const fleets=[carPool(T,scene,load,glow,makePlate,'政务区 · 轿车'),carPool(T,scene,load,glow,makePlate,'政务区 · SUV')];
  // Reuse a small pool per livery. An actor keeps its colour and campaign
  // even when another vehicle gets closer to the viewer.
  const paint=[0x446d79,0xcc6737,0xbabeb8,0x38735c];
  const vans=paint.map(()=>[]);
  // A delivery slot may be reused by any plate. Keep its mesh and shader,
  // switch only the per-vehicle artwork and licence number.
  const plateGeometry=new T.PlaneGeometry(.445,.145);
  function assign(car,zone,minute){
    const style=car.style,duty=dutyFor(zone,car.role,car.index,minute);
    style.plate=plateNumber(car.truck?'物流配送':car.suv?'政务区 · SUV':'政务区 · 轿车',style.id,style.electric);
    style.service=duty.service;style.form=duty.form;
    car.profile=style.profile=roadProfile(style.plate,car.model,style);
    if(!car.ambient)reserveCampaign(car.profile);
    car.duty=duty;
    car.cruise*=.94+.03*car.profile.temper;
  }
  function freight(car,dt){
    const code=car.index%paint.length,slots=vans[code];
    let body=slots.find(v=>!v.visible&&v.userData.plateLabel===car.style.plate)??slots.find(v=>!v.visible);
    if(!body){
      body=commercialVehicle(T,'truck',paint[code]);
      const material=new T.MeshStandardMaterial({roughness:.61});
      for(const side of [-1,1]){
        const panel=new T.Mesh(plateGeometry,material);panel.name='物流车牌';
        panel.position.set(0,side===1?.78:.65,side===1?3.267:-3.32);
        panel.rotation.y=side===1?0:Math.PI;body.add(panel);
      }
      slots.push(body);scene.add(body);
    }
    if(body.userData.plateLabel!==car.style.plate){
      const id=body.userData.plateLabel=car.style.plate;
      fitCommercial(T,body,car.profile);
      fleetPrint(T,body,'truck',id,car.style);
      const material=body.getObjectByName('物流车牌').material;
      material.map?.dispose();material.map=makePlate(T,id,'#f6c44a','#182d27');
      material.needsUpdate=true;
    }
    const p=car.pose;
    body.position.set(p.x,p.y+.093,p.z);body.rotation.y=p.heading;
    body.userData.roll(car.speed*dt);body.visible=true;
    return body;
  }
  const cars=routes.flatMap(({name,course,spacing,pace},sector)=>{
    const count=Math.min(27,Math.max(6,Math.round(course.total/(spacing??(sector===0?80:111)))));
    return Array.from({length:count},(_,i)=>{
      const index=sector*29+i,progress=course.total/count*(i+.21+.17*Math.sin(index*8.34));
      const origin=course.at(progress),zone=zoneAt(origin.x,origin.z);
      const role=zone&&districtRole(zone,city.pick(name+'/'+index,'traffic',districtMods(zone).traffic),index,630);
      const truck=role==='utility',suv=zone?role==='suv':index%6===3;
      const model=truck?'truck':suv?'suv':role==='taxi'?'taxi':'sedan';
      const car={course,name,role,model,truck,progress,speed:9.5,index,suv,colour:role==='utility'?'#d8dbd8':role==='taxi'?'#56a6a0':colours[(i+sector*3)%colours.length],cruise:truck?8+index%4*.44:(pace??9.1)+index%9*.53,
        style:{id:index,taxi:role==='taxi',electric:zone?role==='electric':index%4===1}};
      assign(car,zone,630);
      car.zone=zone;
      car.shiftRank=(.13+i*.618034+sector*.211)%1;
      car.pose=location(car,progress,car.speed);return car;
    });
  });
  const fixed=cars.length,levels=[0,0,0,0];
  const pilot=commuterMap&&jingkaiFeed(commuterMap.nav,commuterMap.tags);
  const cityGround=commuterMap&&cityGroundFeed(commuterMap.nav,commuterMap.tags,commuterMap.bridges);
  const groundRoutes=cityGround&&commuterMap.makeGroundRoaming(cityGround.allows),decks=commuterMap?.elevated;
  // Emissive city traffic and full interactive shells use the same actor IDs and physical poses.
  const onRaisedDeck=p=>(p.deckHeight??0)>2;
  // Grade-separated roads do not obey traffic lamps below them. Toll islands and
  // plaza approach limits belong to their own measured level and still apply.
  const speedLimit=(t,p,wet)=>onRaisedDeck(p)?commuterMap.raisedLimit?.(p)??Infinity:signal.speedLimit?.(t,p,wet)??Infinity;
  const stopped=(t,p,old)=>onRaisedDeck(p)?commuterMap.raisedBlocked?.(p,old):signal(t,p,old);
  const groundY=p=>commuterMap?.ground?.(p.x,p.z)??height(p.x,p.z,false);
  const sameLayer=(a,b)=>Math.abs((a.y??groundY(a))-(b.y??groundY(b)))<1.85;
  let lastPopulate=-Infinity,lastView,lastDemandView,lastMinuteBand,far,activeBudget=0,deckBudget=0;
  const stats=()=>({budget:activeBudget,deckBudget,groundCache:cityGround?.cachedTiles??0,elevatedWays:decks?.ways??0,elevatedSlots:decks?.slots??0});
  function populate(player,obstacles,time,smooth,minute){
    if(!simulation||time>=lastPopulate&&time-lastPopulate<1.2)return;
    lastPopulate=time;
    for(let i=cars.length-1;i>=fixed;i--){
      const car=cars[i];
      if(car.taken||distance(car.pose,player)>320)cars.splice(i,1);
    }
    // Start nearby on the first view / a true scene jump. Replenish only from
    // beyond our draw radius; never materialise a queue immediately in view.
    let pilots=0;
    for(let i=fixed;i<cars.length;i++)if(cars[i].pilot)pilots++;
    const initial=!lastView||distance(lastView,player)>320;
    lastView={x:player.x,z:player.z};
    const minuteBand=+(minute<360||minute>=1350)+2*Number(smooth);
    if(pilot&&(!lastDemandView||pilots<activeBudget||initial||distance(lastDemandView,player)>=24||
        Math.abs((lastDemandView.y??0)-(player.y??0))>2||lastMinuteBand!==minuteBand)){
      lastDemandView={x:player.x,y:player.y,z:player.z};lastMinuteBand=minuteBand;
      const inPilot=corridorRange(player.x,player.z,60);
      const deckNear=decks?.nearby(player,150)??false;
      const deckSources=deckNear?decks.sources(player,initial):[];
      const up=(player.y??groundY(player))-groundY(player)>2;
      // Query the finite ground working set only as often as the 1.2-s population tick.
      const ground=inPilot?null:cityGround.select(player,initial);
      const budget=activeBudget=inPilot?corridorBudget(smooth,minute):Math.max(localGroundBudget(ground.rank,smooth,minute),
        deckNear?corridorBudget(smooth,minute):0);
      const quota=deckBudget=deckNear?Math.ceil(budget*(up?.72:.43)):0;
      let upper=0,lower=0;
      for(let i=fixed;i<cars.length;i++)if(cars[i].pilot){if(cars[i].pose.deckY!=null)upper++;else lower++;}
      // As a different layer comes within range, recycle surplus vacancies only beyond the visible radius.
      // Without this a full ground pool could perpetually starve the bridge over the very same street.
      if(quota&&upper<quota&&pilots>=budget){
        for(let i=cars.length-1;i>=fixed&&pilots>=budget&&lower>budget-quota;i--){
          const c=cars[i];if(!c.pilot||c.pose.deckY!=null||distance(c.pose,player)<=168)continue;
          cars.splice(i,1);pilots--;lower--;
        }
      }
      function admit(source){
        const level={...source,y:source.elevated?source.deckY:groundY(source)};
        if(!source.elevated&&!validLane({...level,halfLength:2.35,halfWidth:1})||
          cars.some(c=>c.index===source.id||(!c.taken&&c.active!==false&&sameLayer(c.pose,level)&&distance(c.pose,source)<(c.truck?12:9)))||
          obstacles.some(p=>sameLayer(p,level)&&distance(p,source)<12))return false;
        const index=source.id,suv=index%4===1,role=index%9===0?'taxi':suv?'suv':'electric';
        const duty=dutyFor(source.zone,role,index,minute),course=source.elevated?
          decks.create(source,seed=>groundRoutes.create(seed,false,duty)):
          (source.citywide?groundRoutes:commuterRoaming).create(source,false,duty);
        if(!course)return false;
        const cruise=(source.elevated?source.main?14.2:9:source.main?8.2:5.6)+(index%6)*.43;
        const car={pilot:true,citywide:!!(source.citywide||source.elevated),elevatedSeed:!!source.elevated,ambient:true,course,
          name:source.name+(source.elevated?' · 高架车流':' · 通勤车流'),role,index,progress:0,speed:cruise,cruise,suv,
          active:true,model:suv?'suv':role==='taxi'?'taxi':'sedan',colour:colours[index%colours.length],
          style:{id:index,taxi:role==='taxi',electric:role==='electric'}};
        assign(car,source.zone,minute);car.pose=location(car,0,cruise);
        car.speed=car.pose.speed=Math.max(0,Math.min(cruise,speedLimit(time,car.pose,0)));
        cars.push(car);pilots++;return true;
      }
      if(upper<quota)for(const source of deckSources){
        if(upper>=quota||pilots>=budget)break;
        if(admit(source))upper++;
      }
      if(pilots<budget)for(const source of inPilot?pilot.sources(player,initial):ground.sources){
        if(pilots>=budget)break;
        if(admit(source))lower++;
      }
    }
    const cap=smooth?6:11;
    let count=cars.filter(c=>!c.pilot&&c.active&&!c.taken&&distance(c.pose,player)<215).length;
    // Existing street and transit fleets also count toward the visible budget.
    count+=obstacles.filter(p=>distance(p,player)<190).length;
    if(count>=cap)return;
    for(const source of simulation.sources(player.x,player.z)){
      if(count>=cap||cars.length-pilots>=fixed+cap)break;
      if(cars.some(c=>c.index===source.id||distance(c.pose,source)<16)||obstacles.some(p=>distance(p,source)<15))continue;
      if(!validLane({...source,halfLength:3.3,halfWidth:1.1}))continue;
      const index=source.id,role=districtRole(source.zone,city.pick(index,'traffic',districtMods(source.zone).traffic),index,minute);
      const course=roaming.create(source,false,dutyFor(source.zone,role,index,minute));
      if(!course)continue;
      const truck=role==='utility',suv=role==='suv',cruise=7+(index%7)*.58;
      const car={ambient:true,course,name:'街区出行',role,index,progress:0,speed:cruise,cruise,truck,suv,
        active:true,model:truck?'truck':suv?'suv':role==='taxi'?'taxi':'sedan',colour:colours[index%colours.length],
        style:{id:index,taxi:role==='taxi',electric:role==='electric'}};
      assign(car,source.zone,minute);
      car.pose=location(car,0,cruise);cars.push(car);count++;
    }
  }
  const bins=new Map(),otherBins=new Map(),visible=[],samples=[];
  function location(car,progress,speed){
    const p=car.course.at(progress);
    p.y=p.deckY??(car.citywide?groundY(p):height(p.x,p.z,p.bridge));p.speed=speed;p.halfLength=car.truck?3.3:car.suv?2.24:2.18;p.halfWidth=car.truck?1.1:car.suv?1.02:.94;
    return p;
  }
  function put(grid,p,value){
    const k=cell(Math.floor(p.x/size),Math.floor(p.z/size));
    if(!grid.has(k))grid.set(k,[]);
    grid.get(k).push(value);
  }
  function index(){
    bins.clear();
    for(const car of cars)if(car.active&&!car.taken&&car.tier<2)put(bins,car.pose,car);
  }
  function nearby(x,z,search=1,grid=bins){
    const a=Math.floor(x/size),b=Math.floor(z/size),found=[];
    for(let i=a-search;i<=a+search;i++)for(let j=b-search;j<=b+search;j++){
      const list=grid.get(cell(i,j));if(list)found.push(...list);
    }
    return found;
  }

  function update(dt,time,player,bus,hidden,night,smooth,minute=630,streetVehicles=[],wet=0){
    visible.length=0;samples.length=0;
    for(const f of fleets)f.begin();
    for(const slots of vans)for(const body of slots)body.visible=false;
    levels.fill(0);far?.begin();
    if(hidden){
      bins.clear();levels[3]=cars.length;far?.end();
      for(const f of fleets)f.end();
      return;
    }
    populate(player,streetVehicles,time,smooth,minute);
    otherBins.clear();
    for(const body of streetVehicles)put(otherBins,body,body);
    if(bus&&!streetVehicles.includes(bus))put(otherBins,bus,bus);
    if(player.driving)put(otherBins,player,{halfLength:2.20,halfWidth:1.01,...player});
    const demand=trafficLoad(minute);
    for(const car of cars){
      // Keep visible traffic present while car density changes with the time of day.
      const gap=distance(car.pose,player);
      car.tier=lod(gap);levels[car.tier]++;
      if(car.tier===3)continue;
      if(!car.ambient&&(car.active===undefined||gap>231&&(!bus||distance(car.pose,bus)>86)))
        car.active=car.shiftRank<Math.min(1,demand*(.65+.45*(simulation?.demand(car.pose.x,car.pose.z)??1)));
    }
    index();

    for(const car of cars){
      if(car.taken)continue;
      const old=car.pose,gap=distance(old,player);
      // Authored traffic seeds provide a steady supply at the district boundary.
      // Once visible, a car is free to leave the district on its own route.
      if(car.home&&gap>310){
        car.course=car.home.course;car.progress=car.home.progress;
        car.pose=location(car,car.progress,car.speed);delete car.home;
        continue;
      }
      // Outside 2 km no individual stepping. Defer the elapsed distance on
      // the authored circuit until the next observation. Stagger coarse ticks.
      if(car.tier===3){car.asleep??=time-dt;continue;}
      if(car.asleep!=null){
        car.progress=(car.progress+car.cruise*Math.max(0,time-car.asleep))%car.course.total;
        car.pose=location(car,car.progress,car.cruise);delete car.asleep;continue;
      }
      if(car.tier===2){
        car.progress=(car.progress+car.cruise*dt)%car.course.total;
        if(time>=(car.refresh??0)){car.refresh=time+.65+car.index%7*.08;car.pose=location(car,car.progress,car.cruise);}
        continue;
      }
      if(!car.ambient&&!car.home&&gap<228&&car.active&&(!car.lastJoin||distance(car.lastJoin,old)>4)){
        car.duty=dutyFor(car.zone,car.role,car.index,minute);
        const route=roaming?.create(old,false,car.duty);
        if(route){
          car.home={course:car.course,progress:car.progress};car.course=route;car.progress=0;
          delete car.lastJoin;
        }else car.lastJoin=old;
      }

      const external=gap<215?nearby(old.x,old.z,3,otherBins):[];
      const observe=car.active&&(car.pilot&&gap<235||gap<100||gap<170&&external.some(p=>distance(old,p)<63));
      if(observe){
        const ahead=location(car,car.progress+Math.max(6,car.speed*1.36),car.speed);
        old.exitAt=distance=>car.course.preview?car.course.preview(car.progress+distance):car.course.at(car.progress+distance);
        const obstacles=nearby(old.x,old.z,3).filter(c=>c!==car).map(c=>c.pose).concat(external);
        let target=ahead.turn>.54?Math.min(car.cruise,6.3-wet*.64):car.cruise*(1-wet*.105);
        target=Math.min(target,old.limit??Infinity,car.cruise/(1+.22*Math.max(0,(simulation?.demand(old.x,old.z)??1)-.8)),speedLimit(time,old,wet));
        const pace=target;
        for(const other of obstacles)target=Math.min(target,followSpeed(old,other,wet));
        const probe=location(car,car.progress+Math.max(.85,car.speed*.31),car.speed);
        if(stopped(time,probe,old))target=0;
        if(car.course.pass&&car.speed>3.5&&target>0&&target<pace-.5&&time>(car.checkLane??0)){
          car.checkLane=time+.73;
          car.course.pass(car.progress,old,obstacles,validLane);
        }
        const previous=car.speed;
        car.speed=easeSpeed(previous,target,dt,(2.06+.17*car.profile.temper)*car.profile.torque,3.85*car.profile.regen);
        const next=location(car,car.progress+car.speed*dt,car.speed);
        const hits=obstacles.some(obstacle=>touchesCar(obstacle,next,.06)&&
          (!touchesCar(obstacle,old,0)||distance(obstacle,next)<distance(obstacle,old)));
        const wouldHitWalker=!player.driving&&!player.aboardTaxi&&touchesWalker(next,player,.23);
        if(stopped(time,next,old)||hits||wouldHitWalker)car.speed=0;
        else{car.progress=(car.progress+car.speed*dt)%car.course.total;car.pose=next;}
        car.pose.speed=car.speed;
        car.braking=previous-car.speed>dt*.88||car.speed<1&&target<.9;
        car.blink=indicator(car,time,car.course.changing?.(car.progress)||routeTurn(old.heading,ahead.heading));
      }else{
        car.speed=easeSpeed(car.speed,car.cruise,dt,2.26*car.profile.torque,3.85*car.profile.regen);
        car.progress=(car.progress+car.speed*dt)%car.course.total;
        car.pose=location(car,car.progress,car.speed);car.braking=false;car.blink=0;
      }
      if(car.active&&!hidden&&gap<(car.pilot?162:smooth?139:188))visible.push(car);
    }
    index();
    visible.sort((a,b)=>distance(a.pose,player)-distance(b.pose,player));
    // Keep the original interactive fleet budget. A separate bounded batch
    // takes the supplemental distant cars; the same simulation feeds both.
    let ordinary=0,close=0;
    for(let i=0;i<visible.length;){
      const car=visible[i];
      if(!car.pilot&&++ordinary>(smooth?12:19)){visible.splice(i,1);continue;}
      if(car.pilot){
        const dist=distance(car.pose,player);
        const near=dist<14||dist<(car.fullShell?64:53)&&close<(smooth?4:6);
        car.fullShell=near;
        if(near)close++;
      }
      i++;
    }
    for(const car of visible){
      impacts.vehicle(car,'pose');
      if(car.pilot&&!car.fullShell){
        far??=distantCommuters(T,scene);far.add(car,night);car.shell=null;samples.push({actor:{position:car.pose}});continue;
      }
      const p=car.pose;car.shell=car.truck?freight(car,dt):fleets[+car.suv].add(p,p.y+.093,car.suv?'suv':'sedan',car.colour,car.speed,night,car.braking,dt,car.blink,car.style).root;
      if(car.pilot&&!car.shell.visible){far??=distantCommuters(T,scene);far.add(car,night);}
      samples.push({actor:{position:p}});
    }
    for(const f of fleets)f.end();far?.end();
  }
  return {get cityDemand(){return stats();},get commuterProxies(){return far?.count??0;},update,samples,cars,visible,levels,
    blocks(x,z,y,heading,driving,radius,previous,body){

      const point={x,z,y,heading,radius,halfWidth:body?.halfWidth??1.01,halfLength:body?.halfLength??2.20};
      return visible.some(c=>!c.taken&&(driving?touchesCar(c.pose,point,.035)&&
        (!previous||!touchesCar(c.pose,previous,.035)||distance(c.pose,point)<distance(c.pose,previous)):
        touchesWalker(c.pose,point,.045)));
    },
    obstructsVehicle(next,old){
      return nearby(next.x,next.z).some(c=>touchesCar(c.pose,next,.12)&&
        (!old||!touchesCar(c.pose,old,0)||distance(c.pose,next)<distance(c.pose,old)));
    },
    passTime(seconds,bus){
      for(const car of cars){
        if(car.taken)continue;
        let d=car.progress+car.cruise*seconds,p=location(car,d,car.cruise);
        for(let i=0;i<14&&touchesCar(bus,p,.58);i++){d-=1.35;p=location(car,d,0);}
        car.progress=car.home||!Number.isFinite(car.course.total)?Math.max(0,d):((d%car.course.total)+car.course.total)%car.course.total;car.pose=p;car.speed=p.speed;
      }
      index();
    },
  };
}
