import {impacts} from '../traffic/drive-impact.js';
import {approachSpeed} from '../traffic/traffic-flow.js';
import {loadPrints,markPaint,campaign,roadProfile,fitGear} from '../vehicles/fleet-art.js';
import { communitySites } from './community-sites.js';
import { advanceGait } from '../characters/characters.js';
import { streetMaterials, furnishStreet } from './community-street.js';
import { laneLoop, phases, advanceLane, advanceCrossing } from '../traffic/community-traffic.js';
import { groundShadow } from '../environment/atmosphere.js';
import {turnLamps} from '../vehicles/vehicle-markings.js';
import {indicator,routeTurn} from '../traffic/traffic-flow.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {carPlateMounts,finishVehicleMaterial,fitBody,releaseBody} from '../core/models.js';
import {chooseTree} from '../environment/trees.js';

const paint=['#b6bbb1','#545e6d','#925849','#728e84','#aea08b','#53718a','#d7d5c9'];
const destinations=['石门路小区','繁华世家','东海花园','翡翠花园','翠微南园','九溪江南','金星家园','中环·云邸'];

function position(s,side,along){
  return [s.x+s.cos*side+s.sin*along,s.z-s.sin*side+s.cos*along];
}
export function plateNumber(label,id,electric){
  let roll=2166136261;
  for(const letter of label+'/'+id)roll=Math.imul(roll^letter.charCodeAt(0),16777619);
  roll>>>=0;
  if(electric)return '皖A·'+(roll%2?'D':'F')+String(roll%100000).padStart(5,'0');
  const letters='ABCDEFGHJKLMNPQRSTUVWXYZ';
  return '皖A·'+letters[Math.floor(roll/10000)%letters.length]+String(roll%10000).padStart(4,'0');
}

export function carPool(T,scene,loadModel,glow,makePlate,label='小区车辆') {
  loadPrints(T);
  const slots=[],assigned=new Map(),plateGeometry=new T.PlaneGeometry(1,.14);
  let frame=0;
  function createSlot(){
    const root=new T.Group();root.name=label;root.rotation.order='YXZ';root.visible=false;
    const shade=groundShadow(T,glow,2.76,5.75,.57);
    root.add(shade);scene.add(root);
    const plateMat=cityFinish(new T.MeshStandardMaterial({roughness:.62,metalness:.10}),'sign');
    const plates=[0,Math.PI].map(yaw=>{
      const plate=new T.Mesh(plateGeometry,plateMat);
      plate.name=yaw?'后牌照':'前牌照';plate.rotation.y=yaw;root.add(plate);return plate;
    });
    const slot={root,shade,plates,plateMat,wheels:[],turn:turnLamps(T,root),variant:'',token:0,lastSeen:-2};
    slots.push(slot);
    return slot;
  }
  function slot(model,style){
    const {id=0,electric=false,plate}=style;
    let v=assigned.get(id);
    if(!v){
      // Keep last frame's slots reserved until vehicles have been collected in their new order.
      v=slots.find(s=>s.lastSeen<frame-1&&s.variant===model)
        ??slots.find(s=>s.lastSeen<frame-1)
        ??createSlot();
      assigned.delete(v.id);
      v.id=id;assigned.set(id,v);
    }
    if(v.labelId!==id||v.electric!==electric||v.explicitPlate!==plate){
      v.labelId=id;v.electric=electric;v.explicitPlate=plate;
      const labelText=plate??plateNumber(label,id,electric);
      if(v.root.userData.plateLabel!==labelText){
        v.plateMat.map?.dispose();
        v.plateMat.map=makePlate(T,labelText,electric?'#a9d49a':'#235795',electric?'#182d27':'#fffbea');
        v.plateMat.needsUpdate=true;
        for(const plate of v.plates)plate.scale.x=electric?.485:.445;
        v.root.userData.plateLabel=labelText;
        v.root.userData.campaign=campaign(labelText);
        v.root.userData.plateKey=undefined;
      }
    }
    const data=v.root.userData;
    const key=data.plateLabel+'/'+model+'/'+(style.service||'')+'/'+!!style.taxi+'/'+!!style.personal+'/'+(style.profile?.form??style.form??'')+'/'+!!style.customRoof;
    if(data.plateKey!==key){
      data.plateKey=key;data.profile=style.profile??roadProfile(data.plateLabel,model,style);
      data.wrapped=data.profile.wrapped;data.wrapName=data.profile.scheme;
      fitGear(T,v.root,data.profile,style.customRoof);
      if(v.bodyPaint&&v.loadedModel===model){
        markPaint(v.bodyPaint,data.plateLabel,model,data.profile);
        fitBody(T,v.body,data.profile,v.bodyPaint);
      }
    }
    if(v.variant!==model){
      v.variant=model;v.turn.set(model);const token=++v.token;
      v.ready=loadModel('car-'+model).then(asset=>{
        if(token!==v.token)return;
        if(v.body){releaseBody(v.body);v.root.remove(v.body)}
        for(const mat of v.owned??[])mat.dispose();
        v.owned=[];v.wheels=[];
        const owned=new Map(),body=asset.clone(true);
        v.loadedModel=model;
        body.traverse(mesh=>{
          if(mesh.name.endsWith('_spin'))v.wheels.push({
            spin:mesh,pivot:mesh.parent,front:mesh.name.startsWith('wheel_f'),
          });
          if(!mesh.isMesh)return;
          const name=mesh.material.name;
          mesh.castShadow=mesh.name==='body_shell'||name==='car_tire';
          mesh.receiveShadow=true;
          if(['car_paint','car_headlight','car_taillight'].includes(name)){
            const key=mesh.material.defines?.MZ_ROAD_DUST?'body_shell':name;
            if(!owned.has(key)){
              const material=mesh.material.clone();
              material.defines={...mesh.material.defines};
              owned.set(key,finishVehicleMaterial(material));
            }
            mesh.material=owned.get(key);
          }
        });
        v.body=body;v.root.add(body);v.owned=[...owned.values()];
        v.paint=owned.get('car_paint');v.tail=owned.get('car_taillight');v.head=owned.get('car_headlight');
        v.bodyPaint=owned.get('body_shell');
        if(v.bodyPaint){
          markPaint(v.bodyPaint,v.root.userData.plateLabel,model,v.root.userData.profile);
          fitBody(T,body,v.root.userData.profile,v.bodyPaint);
        }
        if(v.tail){v.tail.emissive.setHex(0xc12211);v.tail.color.setHex(0x9f201b);}
        const [frontY,frontZ,rearY,rearZ]=carPlateMounts[model];
        v.plates[0].position.set(0,frontY,frontZ);
        v.plates[1].position.set(0,rearY,rearZ);
        v.paint?.color.set(v.color);v.bodyPaint?.color.set(v.color);
      }).catch(console.warn);
    }
    return v;
  }
  return {begin(){frame++;},add(p,y,model,color,speed,night,brake,dt,blink=0,style={}){
    const v=slot(model,style),continues=v.lastSeen===frame-1;
    const turn=p.heading-v.root.rotation.y;
    const rate=continues?Math.atan2(Math.sin(turn),Math.cos(turn))/Math.max(.008,dt):0;
    const steer=Math.max(-.31,Math.min(.31,rate*.25));
    const lean=continues?Math.max(-.018,Math.min(.016,(v.speed-speed)/Math.max(.008,dt)*.0038)):0;
    const damp=1-Math.exp(-11*dt);
    v.lastSeen=frame;v.speed=speed;v.color=color;
    const stiffness=v.root.userData.profile.roll;
    v.root.rotation.z+=(Math.max(-.027,Math.min(.027,rate*speed*.0025))*stiffness-v.root.rotation.z)*damp;
    v.root.visible=v.loadedModel===model;
    v.root.position.set(p.x,y,p.z);v.root.rotation.y=p.heading;v.shade.position.y=.025;
    // Separate body pitch from road grade so a pooled shell leaving a ramp has no stale tilt.
    const bodyPitch=v.root.rotation.x+(v.roadPitch??0),roadPitch=v.roadPitch=p.pitch??0;
    v.root.rotation.x=bodyPitch+(lean*stiffness-bodyPitch)*damp-roadPitch;
    if(style.scale)v.root.scale.set(...style.scale);else v.root.scale.setScalar(1);
    v.paint?.color.set(color);v.bodyPaint?.color.set(color);
    if(v.tail)v.tail.emissiveIntensity=brake?4.1:night?1.6:.16;
    if(v.head)v.head.emissiveIntensity=night?2.9:.28;
    v.turn.show(blink);
    for(const {spin,pivot,front} of v.wheels){
      spin.rotation.x+=speed*dt/(pivot.position.y*v.root.scale.y);
      if(front)pivot.rotation.y+=(steer-pivot.rotation.y)*damp;
    }
    return v;
  },end(){for(const v of slots)if(v.lastSeen!==frame)v.root.visible=false;}};
}

export function createNeighborhoods({T,scene,ground,register,loadModel,makePerson,makePlate,glow,treeCover,touchesWalker,touchesCar,blockedByTraffic,roaming,roadHeight}){
  const materials=streetMaterials(T,glow),fleet=carPool(T,scene,loadModel,glow,makePlate);
  // One indoor scene is active at a time. Reuse its cars across building visits.
  const indoor=new T.Group();
  let garage,visit=0;
  materials.parkCars=(room,bays)=>{
    const current=++visit;
    room.add(indoor);
    garage??=carPool(T,indoor,loadModel,glow,makePlate,'地库停放车辆');
    garage.begin();
    for(const [id,p] of bays.entries()){
      const model=p.suv?'suv':'sedan',electric=!!p.electric;
      const style={id,electric,plate:plateNumber(p.site,id,electric),scale:[.94,1,.96]};
      const v=garage.add(p,p.y,model,p.color,0,false,false,0,0,style);
      // Indoor bays are placed once, without a per-frame traffic update.
      v.ready.then(()=>{if(current===visit)v.root.visible=v.loadedModel===model;});
    }
    garage.end();
  };
  materials.treeCover=treeCover;
  const pedestrians=[[],[],[],[]],used=[0,0,0,0],shownCars=[],crossings=[],spots={};
  const light=new T.PointLight(0xffcd94,0,12,2);scene.add(light);
  let weather='sunny';
  const sites=communitySites.map(([name,x,z,yaw,width,signal,route],index)=>{
    const s={name,x,z,yaw,width,signal,index,cos:Math.cos(yaw),sin:Math.sin(yaw),time:17+(index%3)*.7,
      movingStyle:{id:index*2,electric:index%5===2},parkedStyle:{id:index*2+1,electric:index%4===1},
      crossing:{inside:false,waiting:false,from:index%2?1:-1,x:0,lastRun:-1,progress:0}};
    s.world=(x,z)=>position(s,x,z);
    s.ground=(x,z)=>ground(...s.world(x,z));
    s.loop=laneLoop(s,route);
    if(s.loop){
      const distance=s.loop.total-13.5;
      s.car={distance,pose:s.loop.at(distance),speed:2.65,braking:false};
    }
    const edge=width/2,sz=index%2?5.45:6.25;
    s.treeBeds=[[-edge-3.42,-4.1,1.23,4.65],[edge+3.25,4.9,1.18,5.68]];
    for(const [i,[side,along]] of s.treeBeds.entries()){
      const [X,Z]=s.world(side,along),sample=((index*13+i*11+5)%23)/23;
      treeCover.add(X,ground(X,Z)+.323,Z,4.03+.78*sample,chooseTree('court',sample),index*73+i*219,.88,'pit');
    }
    function solid(x,z,hw,hl,h,level=0,bind){const p=s.world(x,z);register(p[0],p[1],hw,hl,h,level,yaw,bind);}
    solid(-edge-3.32,sz,.40,1.10,.98);solid(-edge-3.32,sz+1.76,.25,.25,.91);
    if(index%3!==1)solid(-edge-3.65,10.5,.44,1.15,.58);
    const [px,pz]=s.world(edge+1.30,-7.50);
    const model=index%2?'suv':'sedan';
    s.parked={x:px,z:pz,y:ground(px,pz)+.224,heading:yaw+Math.PI,halfWidth:1,halfLength:2.22,
      model,color:paint[(index*3+2)%paint.length],style:s.parkedStyle,taken:false};
    solid(edge+1.30,-7.50,1.0,2.36,1.48,0,enable=>{s.parked.enable=enable;});
    solid(-edge-3.75,-8.70,.94,.08,1.10,.74);
    solid(-edge-2.92,9,.085,.085,3.82);
    if(index%4===3){
      solid(-edge-3.28,sz-3.05,.49,.52,.82);
      for(const dir of [-1,1])solid(-edge-3.28,sz-3.05+dir*.88,.25,.25,.5);
    }else solid(edge+3.26,9.85,index%4===2?.73:.88,index%4===2?.67:1.20,1.04);
    for(const side of [-1,1])solid(side*(edge+.59),side*2.2,.076,.076,2.95);
    return s;
  });
  const order=name=>destinations.includes(name)?destinations.indexOf(name):destinations.length;
  for(const s of [...sites].sort((a,b)=>order(a.name)-order(b.name)||a.name.localeCompare(b.name,'zh-Hans-CN'))){
    const [x,z]=s.world(-s.width/2-1.62,-10.7);
    spots['community'+s.index]=[x,z,s.yaw+.32];
  }
  function actor(style){
    const pool=pedestrians[style],index=used[style]++;
    let a=pool[index];
    if(!a){
      const model=makePerson(style),shade=groundShadow(T,glow,.90,.68,.46);
      scene.add(model.group,shade);a={...model,shade,gait:{}};pool[index]=a;
      model.group.traverse(p=>{if(p.isMesh){p.castShadow=true;p.receiveShadow=true;}});
      const book=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:0x936753,roughness:.79}));
      const pages=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:0xe5dfca,roughness:.90}));
      book.scale.set(.25,.026,.18);pages.scale.set(.95,.7,.95);pages.position.y=.53;book.add(pages);
      book.visible=false;a.group.add(book);a.book=book;
    }
    return a;
  }
  function placeActor(s,side,along,yaw,walk,seated,role,time){
    let [x,z]=s.world(side,along);const a=actor((role+s.index)%4),y=ground(x,z)+.203;
    const q=!seated&&impacts.pedestrian('street:'+s.index+':'+role,x,y,z,s.yaw+yaw,a.group);
    if(q){x=q.x;z=q.z;}
    a.group.visible=a.shade.visible=true;a.group.position.set(x,y-(seated?.395:0),z);
    a.group.rotation.y=s.yaw+yaw;
    a.pose(advanceGait(a.gait,time,x,z,seated?0:walk));
    if(seated){
      for(const side of ['L','R']){
        a.rig['thigh'+side].rotation.x=-1.47;a.rig['shin'+side].rotation.x=1.45;
        a.rig['arm'+side].rotation.x=-.52;a.rig['forearm'+side].rotation.x=-1.01;
      }
      a.rig.head.rotation.x=.18+.038*Math.sin(time*.64);a.book.position.set(0,.92,.32);a.book.rotation.x=-.25;
      if(role>3)a.rig.armR.rotation.x-=.44*Math.max(0,Math.sin(time*1.4+role));
    }else if(!walk){a.rig.head.rotation.y=Math.sin(time*.93)*.32;}
    a.book.visible=seated&&role===2;a.shade.position.set(x,y+.020,z);
  }
  function visibleCar(site,x,z){
    return site.car&&Math.hypot(site.car.pose.x-x,site.car.pose.z-z)<78;
  }
  const crossingCars=[];
  return {sites,spots,materials,crossingCars,setWeather(key){weather=key;},
    obstructsVehicle(next,previous){
      return shownCars.some(car=>touchesCar(car,next,.04)&&(!previous||!touchesCar(car,previous,0)||
        Math.hypot(car.x-next.x,car.z-next.z)<Math.hypot(car.x-previous.x,car.z-previous.z)));
    },
    crossingLimit(p,wet){
      let limit=Infinity;
      for(const s of crossings){
        if(Math.abs(p.x-s.x)>46||Math.abs(p.z-s.z)>46)continue;
        const dot=Math.cos(p.heading-s.yaw);
        if(Math.abs(dot)<.77||Math.abs(p.y-s.ground(0,0))>1.5)continue;
        if(Math.abs((p.x-s.x)*s.cos-(p.z-s.z)*s.sin)>s.width*.5+.25)continue;
        if(!s.crossing.inside&&(s.signal?phases(s.time).vehicle==='green':!s.crossing.waiting))continue;
        const gap=-Math.sign(dot)*((p.x-s.x)*s.sin+(p.z-s.z)*s.cos)-2.99-(p.halfLength??2);
        if(gap>=-.08)limit=Math.min(limit,approachSpeed(gap-.61,0,3.5-.82*wet,.56+.28*wet));
      }
      return limit;
    },
    stopsTraffic(next,previous){
      if(shownCars.some(car=>touchesCar(car,next,.04)))return true;
      for(const s of crossings){
        if(Math.abs(next.x-s.x)>13||Math.abs(next.z-s.z)>13)continue;
        const heading=Math.cos(next.heading-s.yaw);
        if(Math.abs(heading)<.77 || Math.abs(next.y-s.ground(0,0))>1.5)continue;
        const u=(next.x-s.x)*s.cos-(next.z-s.z)*s.sin;
        if(Math.abs(u)>s.width*.5+.25)continue;
        const stop=s.crossing.inside||(s.signal?phases(s.time).vehicle!=='green':s.crossing.waiting);
        if(!stop)continue;
        const distance=p=>-Math.sign(heading)*((p.x-s.x)*s.sin+(p.z-s.z)*s.cos);
        const line=2.99+next.halfLength,d=distance(next);
        if(d<line&&d>-line&&(!previous||distance(previous)>=line-.02))return true;
      }
      return false;
    },
    blocks(x,z,height,heading,driving,radius,body){
      return shownCars.some(car=>driving?touchesCar(car,{x,z,y:height,heading,halfWidth:body?.halfWidth??1.02,halfLength:body?.halfLength??2.15},.04):
        touchesWalker(car,{x,z,y:height,radius},.04));
    },
    update(dt,x,z,playerY,heading,driving,overview,riding=false,body){
      impacts.reset('lane');
      crossingCars.length=0;
      used.fill(0);fleet.begin();shownCars.length=crossings.length=0;
      const night=['night','dusk','rain'].includes(weather);
      let lightDistance=32;light.intensity=0;
      const player={x,z,y:playerY,heading,halfWidth:body?.halfWidth??1.02,halfLength:body?.halfLength??2.15,radius:.46};
      for(const s of sites){
        const near=Math.hypot(x-s.x,z-s.z),vehicleNear=visibleCar(s,x,z);
        if(overview||near>108&&!vehicleNear){if(s.street)s.street.group.visible=false;continue;}
        if(near<104&&!s.street){s.street=furnishStreet(T,s,materials,loadModel);scene.add(s.street.group);}
        if(s.street)s.street.group.visible=near<104;
        const edge=s.width/2;s.time+=dt;
        if(near<104)crossings.push(s);
        // The crossing controller also holds residents on the curb if the player's car is stopped on the stripes.
        const cx=(x-s.x)*s.cos-(z-s.z)*s.sin,cz=(x-s.x)*s.sin+(z-s.z)*s.cos;
        let occupied=(driving&&Math.abs(cx)<edge+1.2&&Math.abs(cz)<4) ||
          (near<104&&blockedByTraffic({x:s.x,z:s.z,y:s.ground(0,0)+.15,heading:s.yaw,halfWidth:edge,halfLength:1.58}));
        if(s.car){
          const p=s.car.pose;
          occupied ||= Math.abs((p.x-s.x)*s.sin+(p.z-s.z)*s.cos)<4.20 && Math.hypot(p.x-s.x,p.z-s.z)<edge+5;
        }
        advanceCrossing(s,dt,occupied);
        if(s.car){
          const car=s.car;
          if(!car.route&&vehicleNear&&(!car.lastJoin||Math.hypot(car.pose.x-car.lastJoin.x,car.pose.z-car.lastJoin.z)>3)){
            car.route=roaming?.create(car.pose);
            if(car.route){car.distance=0;delete car.lastJoin;}
            else car.lastJoin=car.pose;
          }
          if(!vehicleNear&&car.route&&near>70){
            delete car.route;car.distance=s.loop.total-13.5;car.pose=s.loop.at(car.distance);car.speed=2.65;
          }
          advanceLane(s,dt,p=>{
            const c={...p,y:(roadHeight?.(p)??ground(p.x,p.z))+.14,halfWidth:.91,halfLength:2.20};
            return (!riding&&(driving?touchesCar(c,player,.28):touchesWalker(c,player,.26)))||blockedByTraffic(c,{...car.pose,y:roadHeight?.(car.pose)??c.y,halfLength:2.2,halfWidth:.91});
          });
          if(vehicleNear) {
            Object.assign(car.pose,{y:(roadHeight?.(car.pose)??ground(car.pose.x,car.pose.z))+.145,halfWidth:.92,halfLength:2.20,speed:car.speed});
            impacts.vehicle(s.car,'pose','lane');
          }
          const p=s.car.pose;
          if(visibleCar(s,x,z)){
            const y=(roadHeight?.(p)??ground(p.x,p.z))+.145;
            crossingCars.push(s);
            shownCars.push({...p,y,halfWidth:.92,halfLength:2.20});
            const heading=(car.route??s.loop).at(s.car.distance+Math.max(4,s.car.speed*1.4)).heading;
            const blink=indicator(s.car,s.time,routeTurn(p.heading,heading));
            car.colour=paint[s.index%paint.length];car.shell=fleet.add(p,y,s.index%3?'sedan':'suv',paint[s.index%paint.length],s.car.speed,night,s.car.braking,dt,blink,s.movingStyle).root;
          }
        }
        if(near>104||!s.street)continue;
        s.street.lights(phases(s.time),night);
        if(night&&near<lightDistance){
          const [lx,lz,ly]=s.street.lamp;light.position.set(lx,ly,lz);light.intensity=38;lightDistance=near;
        }
        if(near<79&&!s.parked.taken){
          const p=s.parked;
          fleet.add(p,p.y,p.model,p.color,0,false,false,dt,0,p.style);
        }
        if(near>45)continue;
        const p=s.crossing;
        const outing=(s.time+4)%40,strolling=!p.inside&&outing<23;
        const stroll=strolling?p.from*Math.min(outing,23-outing)*.64:0;
        const facing=strolling?(p.from*(outing<11.5?1:-1)>0?0:Math.PI):-p.from*Math.PI/2;
        placeActor(s,p.x,.28+stroll,facing,p.inside||strolling?1:0,false,1,s.time);
        placeActor(s,s.street.seatX+.065,s.street.seatZ,Math.PI/2,0,true,2,s.time);
        const u=(s.time*.96+s.index)%35,along=-9+Math.min(u,35-u);
        placeActor(s,-edge-1.56,along,u<17.5?0:Math.PI,1,false,3,s.time);
        const v=(s.time*.68+s.index*1.3)%25;
        placeActor(s,edge+2.46,-4+Math.min(v,25-v),v<12.5?0:Math.PI,1,false,0,s.time);
        if(s.index%4===3)for(const side of [-1,1])
          placeActor(s,s.street.seatX+.04,s.street.seatZ-3.05+side*.88,side<0?0:Math.PI,0,true,side<0?4:5,s.time);
      }
      for(let k=0;k<4;k++)for(let i=used[k];i<pedestrians[k].length;i++)pedestrians[k][i].group.visible=pedestrians[k][i].shade.visible=false;
      fleet.end();
    }
  };
}
