import {cycleModel,cyclePaint} from './shared-cycles.js';
import {cycleGrip,cyclingHelmet,poseCycleRider} from './cyclists.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {groundShadow} from '../environment/atmosphere.js';
import {courierBox,dressCourier} from '../gameplay/courier.js';

// Signed metres per second. Brake to a full stop before changing direction.
export function cycleSpeed(speed,axis,brake,electric,sprint,dt){
  const stopping=brake||axis*speed<0;
  const cruise=axis<0?(electric?1.6:1.3):electric?6.9:sprint?7.2:5.55;
  const target=stopping?0:axis*cruise;
  const rate=stopping?8.8:axis<0?3.4:axis>0?(electric?2.35:1.7):speed<0?4:.89;
  const next=target+(speed-target)*Math.exp(-rate*dt);
  return target===0&&Math.abs(next)<.055?0:next;
}

export function playerBike({T, scene, ground, body, materials, glow, docks, street, toast}) {
  const root=new T.Group();
  const grip=cycleGrip(T);
  root.name='街区共享单车与配送电动车';scene.add(root);
  const paint=cyclePaint(T);
  function vehicle(electric,colour,courier=false,style){
    const parts={},template=cycleModel(T,electric,colour,false,true,style);
    const bike=new T.Group();root.add(bike);bike.rotation.order='YXZ';bike.visible=false;
    bike.name=courier?'玩家的配送电动车':electric?'玩家的共享电动车':'玩家的共享单车';
    for(const [key,part] of Object.entries(template)){
      const mesh=new T.Mesh(part.geometry,paint);
      mesh.position.set(...part.center);mesh.rotation.order='YXZ';
      mesh.castShadow=mesh.receiveShadow=true;
      parts[key]=mesh;bike.add(mesh);
    }
    // Keep pedals, grips and rider in the same local frame on the junior bike.
    bike.scale.setScalar(.76);
    const rider=body(electric?0:1,false,'player'),hip=electric?.918:.979,seatZ=electric?-.196:-.156;
    rider.group.position.set(0,hip-rider.rig.thighL.position.y,seatZ);bike.add(rider.group);
    const helmet=new T.Group();
    helmet.scale.set(1.29,1.34,1.17);rider.rig.head.add(helmet);
    cyclingHelmet(T,helmet,materials.ball,electric?0xe7af33:0x859a9b,!electric);
    const outfit=courier?dressCourier(T,bike,rider.rig,materials,4):null;
    if(outfit)outfit.parcel.visible=false;
    const shadow=groundShadow(T,glow,1.07,2.02,.47);
    shadow.position.y=.009;bike.add(shadow);
    return {bike,template,parts,rider,electric,hip,seatZ,grip};
  }
  const shared=vehicle(false,'#dbab3c'),delivery=vehicle(true,'#dba438',true);
  const streetModels=new Map(),streetParked=new Map();
  const stands=landmarkKit(T,materials,root,ground);
  const spareGeometries=['#79a89f','#929c62'].map(color=>cycleModel(T,false,color,true));
  let mounted=null,phase=0,roll=0;
  const name=record=>record.dock?.courier?'配送电动车':record.model?.electric||record.source?.electric?'共享电动车':'共享单车';
  function rentalModel(model,courier=false){
    const rental=new T.Group();rental.scale.copy(model.bike.scale);
    const rentalShadow=groundShadow(T,glow,.91,2.03,.40);rentalShadow.position.y=.011;rental.add(rentalShadow);
    rental.userData.shadow=rentalShadow;
    for(const {geometry,center} of Object.values(model.template)){
      const mesh=new T.Mesh(geometry,paint);mesh.position.set(...center);mesh.castShadow=mesh.receiveShadow=true;rental.add(mesh);
    }
    if(courier)courierBox(T,rental,materials);
    const stand=landmarkKit(T,materials,rental,()=>0);
    stand.rod(.13,.33,-.25,.27,.018,-.36,.024,'#394344');
    stand.box(.27,.012,-.36,.052,.017,.063,'#394344');stand.finish();
    rental.visible=false;
    root.add(rental);return rental;
  }
  const records=docks.map((dock,i)=>{
    const {x,z,yaw}=dock,dx=Math.cos(yaw),dz=-Math.sin(yaw);
    const signX=x-2.58*dx,signZ=z-2.58*dz,model=dock.courier?delivery:shared;
    stands.box(signX,1.07,signZ,.085,2.14,.084,'#627368');
    stands.face(signX,1.79,signZ,.98,1.02,printBoard({
      tag:dock.courier?'街坊外卖':dock.label??'沿湖慢骑',title:dock.courier?'配送电动车':'共享单车',
      sub:'借车 · 骑行 · 归还',color:'#355749',accent:'#dbb95f',
    }),yaw,true,384);
    stands.box(x,.053,z,4.22,.036,1.66,'#bbb8a0',yaw);
    const group=new T.Group();group.name=dock.name;root.add(group);
    for(let k=0;k<(dock.courier?0:2);k++){
      const X=x+(k-1.48)*dx,Z=z+(k-1.48)*dz;
      const spare=new T.Mesh(spareGeometries[Number(k!==i%2)],paint);
      spare.position.set(X,ground(X,Z)+.015,Z);
      spare.rotation.y=yaw;group.add(spare);
    }
    const rental=rentalModel(model,dock.courier);
    return {dock,group,rental,model,parking:[x+.92*dx,z+.92*dz,yaw,0],away:false};
  });
  stands.finish();

  const near=(px,pz,x,z,max)=>Math.hypot(x-px,z-pz)<max;
  function parked(x,z,level,collect){
    const source=street(x,z,level,collect && (bike=>collect({
      source:bike,parking:[bike.x,bike.z,bike.heading,bike.level],
    })));
    let found=source?{source,parking:[source.x,source.z,source.heading,source.level]}:null;
    let best=found?Math.hypot(x-source.x,z-source.z):2.25;
    const consider=record=>{
      const [X,Z,,y]=record.parking,d=Math.hypot(x-X,z-Z);
      if(Math.abs(level-y)<.68&&d<2.25)collect?.(record);
      if(Math.abs(level-y)<.68&&d<best){found=record;best=d;}
    };
    records.forEach(consider);streetParked.forEach(consider);
    return found;
  }
  const docked=(x,z)=>mounted?.source?mounted.source.returnSlot(x,z):
    records.find(r=>r.model===mounted?.model&&near(x,z,r.dock.x,r.dock.z,4.4));
  function reset(position,slot) {
    if(!mounted)return;
    if(mounted.source){
      if(position){
        mounted.parking=position;mounted.away=true;
        mounted.rental??=rentalModel(mounted.model);
        streetParked.set(mounted.source,mounted);
      }else{
        if(slot)mounted.source.returnAt(slot);
        else mounted.source.setAway(false);
        streetParked.delete(mounted.source);
        if(mounted.rental){
          const {shadow}=mounted.rental.userData;
          shadow.geometry.dispose();shadow.material.dispose();
          mounted.rental.removeFromParent();
          mounted.rental.traverse(mesh=>{if(mesh.isInstancedMesh)mesh.dispose();});
        }
      }
    }else if(mounted.rental)mounted.rental.visible=true;
    mounted.model.bike.visible=false;
    mounted=null;roll=0;
  }
  return {
    get riding(){return mounted!==null;},
    get electric(){return mounted?.model.electric===true;},
    get courier(){return Boolean(mounted?.dock?.courier);},
    nearby:parked,atDock:docked,
    prompt(x,z,speed,level=0,record=mounted?null:parked(x,z,level)){
      if(mounted) return Math.abs(speed)>1.2?'先刹车再下车':docked(x,z)?'归还'+name(mounted):'停车下车';
      return record?(record.away?'继续骑':'骑')+name(record):'';
    },
    use(x,z,heading,level,speed,canDismount,arrive,selected) {
      if(!mounted){
        mounted=selected??parked(x,z,level);
        if(!mounted)return false;
        if(mounted.source){
          const {source}=mounted;
          if(!streetModels.has(source.type))streetModels.set(source.type,vehicle(source.electric,source.color,false,source.style));
          mounted.model=streetModels.get(source.type);
          source.setAway(true);streetParked.delete(source);
        }
        if(mounted.rental)mounted.rental.visible=false;
        arrive(...mounted.parking);
        const controls=matchMedia('(pointer: coarse)').matches?'上推前进，下拉减速并倒车，点刹车停下':'W 前进，按住 S 减速并倒车，A / D 转向，空格刹车';
        toast(name(mounted)+' · '+controls);
        return true;
      }
      if(Math.abs(speed)>1.2){toast('减速后再下车');return true;}
      const cs=Math.cos(heading),sn=Math.sin(heading);
      const position=[[.94,0],[-.94,0],[0,1.38],[0,-1.38]].map(([side,ahead])=>[x+cs*side+sn*ahead,z-sn*side+cs*ahead])
        .find(([X,Z])=>canDismount(X,Z));
      if(!position){toast('两侧空间不足，请移到开阔处');return true;}
      const dock=docked(x,z);
      let parking;
      if(mounted.source){
        toast(dock?'已归还'+name(mounted):name(mounted)+'已停好');
        if(!dock)parking=[x,z,heading,level];
      }else if(dock){
        mounted.away=false;
        const d=mounted.dock;
        mounted.parking=[d.x+.92*Math.cos(d.yaw),d.z-.92*Math.sin(d.yaw),d.yaw,0];
        toast('已归还'+name(mounted));
      }else{
        mounted.away=true;mounted.parking=[x,z,heading,level];
        toast(name(mounted)+'已停好，靠近后可以继续骑行');
      }
      reset(parking,dock);arrive(...position,heading,level);
      return true;
    },
    reset,
    update(x,z,y,heading,speed,steer,dt,time,hidden,overview,look=0,pitch=0){
      root.visible=overview||Boolean(mounted)||records.some(({dock,parking})=>
        near(x,z,dock.x,dock.z,165)||near(x,z,parking[0],parking[1],165));
      if(!root.visible){
        for(const {parking} of streetParked.values()){
          if(near(x,z,parking[0],parking[1],165)){root.visible=true;break;}
        }
      }
      if(!root.visible)return;
      function showParked(record){
        const {dock,group,rental,parking}=record;
        if(group)group.visible=!overview&&near(x,z,dock.x,dock.z,165);
        rental.visible=!overview&&record!==mounted&&near(x,z,parking[0],parking[1],165);
        if(rental.visible){
          rental.position.set(parking[0],ground(parking[0],parking[1])+parking[3]+.022,parking[1]);
          rental.rotation.set(0,parking[2],-.11,'YXZ');
        }
      }
      records.forEach(showParked);streetParked.forEach(showParked);
      if(!mounted)return;
      const {bike,parts,rider,electric}=mounted.model;
      bike.visible=!hidden||pitch<-.22;
      const distance=speed*dt/bike.scale.y,dx=Math.sin(heading)*.51,dz=Math.cos(heading)*.51;
      phase=(phase+distance*2)%(Math.PI*2);
      roll+=(steer*speed*.027-roll)*(1-Math.exp(-9*dt));
      const slope=Math.atan2(ground(x-dx,z-dz)-ground(x+dx,z+dz),1.02);
      bike.position.set(x,y+.025,z);
      bike.rotation.set(slope,heading,roll,'YXZ');
      parts.rear.rotation.x=(parts.rear.rotation.x+distance/(electric?.299:.354))%(Math.PI*2);
      parts.front.rotation.x=parts.rear.rotation.x;
      parts.front.rotation.y=steer*.33;
      rider.group.visible=!hidden;
      poseCycleRider(mounted.model,phase,time,speed);
      rider.rig.head.rotation.y+=Math.max(-1.04,Math.min(1.04,look))*Math.min(1,(Math.PI-Math.abs(look))/.8);
      rider.rig.head.rotation.x-=Math.max(-.56,Math.min(.66,pitch*.7));
    },
  };
}
