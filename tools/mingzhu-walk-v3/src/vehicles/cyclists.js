import {nearbyRides,fitRide,rideDemand,shopCounts} from './rider-districts.js';
import {rearBrakeLamp} from './vehicle-markings.js';
import {courierStreets} from '../gameplay/courier-streets.js';
import {dressCourier,courierShift} from '../gameplay/courier.js';
import {riderStreets} from './rider-routes.js';
import {seedOf} from '../core/city-simulation.js';
import {orderStops} from '../gameplay/order-stops.js';
import {cycleModel,cyclePaint,cycleStyles,parcelShift,rideProfile,cycleShift} from './shared-cycles.js';
import {groundShadow} from '../environment/atmosphere.js';
import {danxiaCycleLane} from '../landmarks/parks/feicui-streets.js';
import {characterReach} from '../characters/characters.js';

const tau=Math.PI*2,wrap=(v,n)=>(v%n+n)%n;
export function streetLap([x,z,yaw,half,radius],speed){
  const dx=Math.sin(yaw),dz=Math.cos(yaw),straight=half*2/speed,cornerSpeed=Math.min(speed,Math.sqrt(1.6*radius));
  const turn=Math.PI*radius/cornerSpeed,halfTime=straight+turn,period=halfTime*2;
  return {period,at(time){
    const t=wrap(time,period),sign=t>=halfTime?-1:1,phase=t%halfTime;
    let along,across,du,dv;
    if(phase<straight){along=sign*(-half+phase*speed);across=sign*radius;du=sign;dv=0;}
    else{
      const a=(phase-straight)*Math.PI/turn;
      along=sign*(half+radius*Math.sin(a));across=sign*radius*Math.cos(a);
      du=sign*Math.cos(a);dv=-sign*Math.sin(a);
    }
    return {x:x+dx*along-dz*across,z:z+dz*along+dx*across,
      heading:Math.atan2(dx*du-dz*dv,dz*du+dx*dv),speed:phase<straight?speed:cornerSpeed,curvature:phase<straight?0:1/radius};
  }};
}

export function cycleGrip(T){
  const reach=characterReach(T),target=new T.Vector3();
  return (rider,electric,spec)=>{
    for(const [suffix,side] of [['L',-1],['R',1]]){
      rider.group.parent.localToWorld(target.set(side*(spec?.grip??.214),spec?.barY??(electric?1.052:1.064),spec?.barZ??.327));
      reach(rider.rig,suffix,target);
    }
  };
}

export function poseCycleRider(model,angle,time,speed) {
  const {parts,rider,electric,hip,seatZ,grip}=model,rig=rider.rig;
  if(parts.crank)parts.crank.rotation.x=angle;
  rider.pose({time,walk:0,stride:0});rig.torso.rotation.x=model.spec?.lean??(electric?.38:.41);rig.head.rotation.x=-rig.torso.rotation.x+.012*Math.sin(time*1.1);
  rig.head.rotation.y=.07*Math.sin(time*.61);
  for(const [suffix,side] of [['L',-1],['R',1]]){
    const targetY=electric?.57:.418+side*.092*Math.cos(angle),targetZ=electric?.115:-.075+side*.092*Math.sin(angle);
    const dy=hip-targetY,dz=targetZ-seatZ;
    const thigh=rig['thigh'+suffix],shin=rig['shin'+suffix],foot=rig['foot'+suffix];
    const upper=-shin.position.y,lower=-foot.position.y,span=Math.min(upper+lower,Math.hypot(dy,dz));
    const knee=Math.acos(Math.max(-1,Math.min(1,(span*span-upper*upper-lower*lower)/(2*upper*lower))));
    const bend=Math.acos(Math.max(-1,Math.min(1,(span*span+upper*upper-lower*lower)/(2*span*upper))));
    thigh.rotation.x=Math.atan2(-dz,dy)-bend;shin.rotation.x=knee;foot.rotation.x=-thigh.rotation.x-knee;
    thigh.rotation.z=side*.089;
  }
  if(speed<.2){rig.thighL.rotation.x=-.18;rig.shinL.rotation.x=.26;rig.footL.rotation.x=-.08;rig.thighL.rotation.z=-.18;rig.torso.rotation.z=-.06;}
  else rig.torso.rotation.z=0;
  grip(rider,electric,model.spec);
}

const helmetsByEngine=new WeakMap();
export function cyclingHelmet(T,head,geometry,color,bicycle=false){
  if(!helmetsByEngine.has(T)){
    const shell=new T.LatheGeometry([[.001,0],[.152,0],[.158,.014],[.156,.059],
      [.14,.107],[.116,.14],[.081,.161],[.042,.174],[0,.178]].map(([x,y])=>new T.Vector2(x,y)),20);
    helmetsByEngine.set(T,{shell,trim:new T.MeshStandardMaterial({color:0x292f36,roughness:.74}),paints:new Map()});
  }
  const kit=helmetsByEngine.get(T);
  if(!kit.paints.has(color))kit.paints.set(color,new T.MeshStandardMaterial({color,roughness:.42,metalness:.11}));
  const shell=new T.Mesh(kit.shell,kit.paints.get(color));
  shell.scale.set(1,bicycle?.96:1.04,bicycle?1.23:1.14);
  shell.position.set(0,.094,-.038);shell.rotation.x=-.106;head.add(shell);
  const brim=new T.Mesh(geometry,kit.trim);
  brim.scale.set(.325,.036,bicycle?.402:.424);brim.rotation.x=-.106;
  brim.position.set(0,.096,bicycle?-.034:-.008);head.add(brim);
  if(bicycle)for(const k of [-1,1]){
    const vent=new T.Mesh(geometry,kit.trim);
    vent.scale.set(.033,.029,.135);vent.position.set(.057*k,.244,-.049);
    vent.rotation.z=k*-.37;head.add(vent);
  }
}

export function createCyclists({T,scene,traffic,neighborhoods,body,materials,glow,localStreets=[],
    layout,campus,paved=()=>true,shopCount=()=>0,cellAt=()=>undefined,shops=()=>[],fleetSeed=0,minute=()=>630,days=()=>0,zoneAt=()=> 'mixed',trackClear=()=>true}){
  // A draw slot owns a rider rig. Frame, wheel and crank geometries are
  // shared, so visiting more districts does not allocate a rig per paint.
  const streets=riderStreets.concat(localStreets),actors=[],pool=Array.from({length:29},()=>[]),templates=[],used=pool.map(()=>0),couriers=[],parcels=[];
  const grip=cycleGrip(T),paint=cyclePaint(T);
  const palette=['#ddb43f','#4e94ae','#45a799','#a2ae73','#c5983d','#4384a1'];
  const helmets=['#ede7d7','#465966','#c37b63','#789a9b','#463d43','#d1ab74','#91a67d','#c1c4c4','#e2a9a7','#355079','#933e32','#252e32'];
  const zone=(x,z)=>zoneAt(x,z)??'mixed';
  const key=id=>fleetSeed+'/rider/'+id;
  let shift=cycleShift(minute());
  function equip(row,profile){
    const {actor}=row;
    Object.assign(row,profile);actor.cycleType=row.type;actor.riderStyle=cycleStyles[row.style];
    const spec=actor.riderStyle;
    actor.size.halfLength=spec?.civil?Math.max(.87,spec.base+spec.radius):.91;
    actor.size.halfWidth=spec?.frame==='mtb'?.36:.33;
  }
  function resident(profile,sample,street,bounds){
    const actor=traffic.add({halfWidth:.33,halfLength:.91},sample);
    actor.extent=bounds;
    const row={actor,street};equip(row,profile);actors.push(row);return row;
  }
  for(const [index,route] of streets.entries()){
    for(let j=0;j<(route[3]>52?3:2);j++){
      const profile=rideProfile(key('street/'+index+'/'+j),zone(route[0],route[1]),shift);
      const lap=streetLap(route,profile.speed),offset=lap.period*((j*.37+index*.131+.19)%1);
      resident(profile,time=>lap.at(time+offset),index,[route[0],route[1],route[3]+route[4]+4]);
    }
  }
  const communities=new Map();
  for(const s of neighborhoods.sites){
    const profile=rideProfile(key('home/'+s.index),'home',shift,true),speed=Math.min(3.25,profile.speed*.72);
    // A survey may predate the paved road mesh. In that case keep
    // cyclists on the verified approach, without moving the site's roads.
    let circuit=!!s.loop;
    if(circuit)for(let d=0;d<s.loop.total;d+=1.5){
      const {x,z}=s.loop.at(d);
      if(!paved(x,z)){circuit=false;break;}
    }
    const path=circuit?null:streetLap([s.x,s.z,s.yaw,14,.99],speed);
    const sample=circuit?time=>({...s.loop.at(time*speed+s.loop.total*.44),speed})
      :time=>path.at(time+path.period*(s.index*.38197%1));
    const row=resident(profile,sample,-1-s.index,path?[s.x,s.z,18]:undefined);
    row.circuit=circuit;row.period=path?.period??s.loop.total/speed;
    communities.set(s.index,row);
  }

  // Each route keeps its delivery timetable. Only the current traveller
  // occupies a traffic slot. A resident never inherits a food stop or bag.
  const stops=new Map();
  for(const [,,,id] of orderStops)stops.set(id,(stops.get(id)??0)+1);
  function schedule(row){
    const {actor,service,duty,backup,ride}=row;
    const rate=shift==='lunch'||shift==='dinner'?23:shift==='night'?3:8;
    const delivery=row.pinned||((row.rank+shiftSlot[shift]+days()*23)%100)<rate;
    if(row.delivery===delivery)return;
    row.delivery=delivery;actor.sample=delivery?service:ride;
    equip(row,delivery?duty:backup);actor.passing=null;actor.rate=1;
  }
  const shiftSlot={night:0,morning:19,day:37,lunch:53,school:65,dinner:78,evening:91};
  function addCourier(index,route,period,sample,bounds,scope,pace){
    const type=4+index%2,service=courierShift(period,period*((index*.347+.18)%1),sample);
    const actor=traffic.add({halfWidth:.33,halfLength:.91},service);
    actor.extent=bounds;
    const id=key('service/'+route),center=bounds?zone(bounds[0],bounds[1]):'home';
    const backup=rideProfile(id,center,shift),offset=period*((index*.314+.37)%1);
    const speed=backup.speed*(bounds?1:.72);
    // Scale the clock and the speed consistently, including the two curves.
    const ratio=speed/pace;
    const ride=t=>{const p=sample(t*ratio+offset);return {...p,speed:p.speed*ratio};};
    const row={actor,street:route,scope,period,sample,service,ride,backup,
      rank:seedOf(id+'/order')%100,pinned:stops.get(route)===2||route===danxiaCycleLane.courier,
      duty:{type,style:cycleStyles.length+type-4,outfit:null}};
    schedule(row);couriers.push(row);actors.push(row);
  }
  for(const [i,street] of courierStreets.entries()){
    const route=i===danxiaCycleLane.courier?danxiaCycleLane.loop:street;
    const pace=3.45+i%4*.23,lap=streetLap(route,pace);
    addCourier(i,i,lap.period,lap.at,[route[0],route[1],route[3]+route[4]+4],'街道',pace);
    if(route[4]>=1.9&&route[3]>=21&&i%3===1){
      const path=streetLap(route,3.12+i%5*.19),style=11+(i*17%7)%3;
      const sample=parcelShift(path.period,path.period*((i*.376+.44)%1),path.at);
      const actor=traffic.add({halfWidth:.58,halfLength:1.32},sample);
      actor.extent=[route[0],route[1],route[3]+route[4]+5];actor.riderStyle=cycleStyles[style];
      const row={actor,type:6,street:i,style,period:path.period+20,sample};
      actors.push(row);parcels.push(row);
    }
  }
  for(const s of neighborhoods.sites){
    if(!s.loop)continue;
    const speed=2.72+(s.index%3)*.14,total=s.loop.total;
    if(communities.get(s.index).circuit){
      addCourier(s.index,-1-s.index,total/speed,t=>({...s.loop.at((t*speed+total*.24)%total),speed}),null,s.name,speed);
    }else{
      const path=streetLap([s.x,s.z,s.yaw,14,.99],speed);
      addCourier(s.index,-1-s.index,path.period,path.at,null,s.name,speed);
    }
  }

  const local=new Map(),pending=new Set(),checked=new Map();
  let revision=-1,lastX=Infinity,lastZ=Infinity,counts,queue=[],cursor=0;
  function retire(id,row,passenger){
    if(row.actor.position||row.actor===passenger)return;
    local.delete(id);actors.splice(actors.indexOf(row),1);
    traffic.actors.splice(traffic.actors.indexOf(row.actor),1);
  }
  function demand(lap,id){
    const [x,z,,half]=lap;
    return rideDemand(cellAt(x,z),counts(x,z)+shopCount(x,z),shift,seedOf(key(id+'/demand'))/4294967296,half);
  }
  // Retire only after the normal traffic manager has released the rider.
  // Never change an occupied bike, including while the shift changes.
  function stream(sections,x,z,passenger){
    const next=cycleShift(minute());
    if(next!==shift){
      shift=next;revision=-1;
      for(const row of couriers)if(!row.pinned)pending.add(row);
    }
    for(const row of pending){
      if(row.actor.position||row.actor===passenger)continue;
      schedule(row);pending.delete(row);
    }
    if(!sections?.ready)return;
    if(revision!==sections.revision||(x-lastX)**2+(z-lastZ)**2>=24*24){
      revision=sections.revision;lastX=x;lastZ=z;
      counts??=shopCounts(shops());
      for(const [id,row] of local){
        const [u,v,r]=row.actor.extent;
        if(Math.hypot(x-u,z-v)>=r+118||row.slot>=demand(row.lap,row.route))retire(id,row,passenger);
      }
      queue=nearbyRides(layout,campus,sections,x,z);cursor=0;
      const near=new Set(queue.map(v=>v.id));
      for(const id of checked.keys())if(!near.has(id))checked.delete(id);
    }
    // Collision probes can be costly at a station. Spread new work over
    // frames and reuse geometry for overlapping tiles and clock changes.
    let budget=4;
    while(cursor<queue.length&&local.size<24&&budget){
      const route=queue[cursor++],{id,kind}=route;
      if(!checked.has(id)){
        checked.set(id,fitRide(route,layout,trackClear));budget--;
      }
      const lap=checked.get(id);
      if(!lap)continue;
      const [u,v,,half,r]=lap,total=demand(lap,id);
      const identity=key('track/'+id),area=kind==='yard'?'home':zone(u,v);
      const pace=kind==='yard'?2.65:kind==='road'?3.35:r<.65?2.95:4.1;
      // Same clock, opposite phases: the extra commuter cannot overtake
      // the first one inside a turn, even when they mount different models.
      for(let slot=0;slot<total&&local.size<24;slot++){
        const name=id+'@'+slot;
        if(local.has(name))continue;
        const profile=rideProfile(identity+'/'+slot,area,shift,slot===0);
        const path=streetLap(lap,pace),offset=path.period*((seedOf(identity+'/phase')%1024)/1024+slot*.5);
        const row=resident(profile,t=>path.at(t+offset),name,[u,v,half+r+4]);
        row.actor.routeId='track-'+name;
        Object.assign(row,{kind,lap,slot,route:id});local.set(name,row);
      }
    }
  }
  function mount(model,{type,style}){
    if(model.style===style)return;
    const {root,parts,electric,brake}=model,spec=cycleStyles[style];
    model.style=style;model.spec=spec;
    templates[style]??=cycleModel(T,electric,spec?.paint??palette[type],false,true,spec);
    for(const [key,p] of Object.entries(templates[style])){
      let mesh=parts[key];
      if(!mesh){
        mesh=parts[key]=new T.Mesh(p.geometry,paint);mesh.castShadow=mesh.receiveShadow=true;root.add(mesh);
      }
      mesh.geometry=p.geometry;mesh.position.set(...p.center);
    }
    if(brake&&!spec?.trike)brake.position.set(0,spec?.civil?.691:.722,spec?.civil?-.768:-.724);
    root.name=spec?.title??(spec?.trike?spec.brand+' · 快递三轮':model.orderKit?'外卖配送骑手':electric?'共享电动车':'共享自行车');
  }
  function vehicle({type,style,outfit}){
    const root=new T.Group(),parts={},spec=cycleStyles[style],electric=type>=2;
    const rider=body(type<4?{rider:outfit}:type%4,false,'rider'),rig=rider.rig;
    const hip=electric?.94:1.00,seatZ=electric?-.235:-.19;
    rider.group.position.set(0,hip-rig.thighL.position.y,seatZ);root.add(rider.group);
    cyclingHelmet(T,rig.head,materials.ball,type===4?0xe7af33:type===5?0x488cb4:helmets[outfit]??0x859a9b,!electric);
    if(type<4&&outfit%3===1){
      const bag=new T.Mesh(materials.ball,new T.MeshStandardMaterial({color:outfit&1?'#614c42':'#39525f',roughness:.93}));
      bag.scale.set(.319,.374,.179);bag.position.set(0,.294,-.166);rig.torso.add(bag);
    }
    const shadow=groundShadow(T,glow,1.05,2.4,.61);shadow.position.y=.034;root.add(shadow);
    const orderKit=type===4||type===5?dressCourier(T,root,rig,materials,type):null;
    const model={root,rider,parts,electric,hip,seatZ,grip,orderKit,shadow};
    mount(model,{type,style});
    if(spec?.trike){
      // The rider's inverse kinematics and controls share the chassis origin.
      const chassis=new T.Group();
      for(const child of [...root.children]){
        chassis.add(child);
      }
      chassis.position.z=.35;root.add(chassis);
    }
    model.brake=electric?rearBrakeLamp(T,root,spec?.trike?{y:.53,z:-1.3,width:.32,height:.064}:{y:spec?.civil?.691:.722,z:spec?.civil?-.768:-.724,width:.117,height:.047}):null;
    scene.add(root);return model;
  }
  function pose(model,p,clock,time,dt){
    const {parts,rider,electric}=model,rig=rider.rig;
    const distance=(p.speed??0)*dt;
    model.root.visible=true;model.root.position.set(p.x,p.y+.025,p.z);
    // The accumulated distance also freezes the wheels and the cyclist's pedals while yielding.
    if(model.actor!==clock){
      model.actor=clock;model.brakeUntil=0;model.lastSpeed=p.speed;model.steer=0;model.bank=0;
    }
    if(model.brake){
      if(p.braking||(model.lastSpeed??0)-(p.speed??0)>Math.max(dt*.94,.035))model.brakeUntil=time+.44;
      model.lastSpeed=p.speed;model.brake.visible=time<model.brakeUntil;
    }
    // Wheel phase belongs to the traveller, even if another rider takes
    // the first render slot. Ease steering and lean into tight lane ends.
    const spec=model.spec,curve=spec?.civil?p.curvature||0:0,blend=1-Math.exp(-dt*8);
    model.steer+=(Math.min(.44,Math.atan(curve*2*(spec?.base??0)))-model.steer)*blend;
    model.bank+=(Math.min(.127,Math.atan(curve*p.speed*p.speed/9.81))-model.bank)*blend;
    model.root.rotation.set(0,p.heading,-model.bank,'YXZ');
    model.shadow.rotation.z=model.bank;
    clock.pedalPhase=((clock.pedalPhase??clock.clock)+distance*1.6)%tau;
    clock.wheelPhase=((clock.wheelPhase??0)+distance/(spec?.radius??(electric?.299:.354)))%tau;
    parts.front.rotation.set(clock.wheelPhase,model.steer,0,'YXZ');
    parts.rear.rotation.x=clock.wheelPhase;
    poseCycleRider(model,clock.pedalPhase,time,p.speed);
    if(model.orderKit){
      const parked=p.speed<.15&&(p.order==='核对取餐'||p.order==='确认送达');
      model.orderKit.phone.visible=parked;model.orderKit.parcel.visible=p.loaded;
      if(parked){rig.torso.rotation.x=.13;rig.armL.rotation.x=-.76;rig.forearmL.rotation.x=-1.28;rig.head.rotation.x=.21;
        rig.thighL.rotation.x=-.20;rig.shinL.rotation.x=.39;rig.footL.rotation.x=-.19;rig.thighL.rotation.z=-.16;}
    }
  }
  return {actors,streets,couriers,parcels,pool,communities,local,stream,
    pin(index){const row=couriers[index];row.pinned=true;if(!row.actor.position)schedule(row);},
    update(x,z,time,dt,overview){
    used.fill(0);
    if(!overview)for(const a of actors){
      const p=a.actor.position;
      if(!p||Math.hypot(p.x-x,p.z-z)>83)continue;
      const group=a.type<4?a.outfit+(a.type<2?0:12):a.type===6?26+a.style-11:24+a.type-4;
      const i=used[group]++,slots=pool[group];slots[i]??=vehicle(a);mount(slots[i],a);
      pose(slots[i],p,a.actor,time,dt);
    }
    for(let type=0;type<pool.length;type++)for(let i=used[type];i<pool[type].length;i++)pool[type][i].root.visible=false;
  }};
}
