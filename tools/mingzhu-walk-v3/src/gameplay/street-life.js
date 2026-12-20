import {climate,roll} from '../world/district-mods.js';
import {impacts} from '../traffic/drive-impact.js';
import {walk as movePerson} from './daily-life.js';
import {familyPaths,coreSidewalkPetRuns} from './street-families.js';
import {cityAnimalHabitat,regionalAnimalWater} from '../environment/city-sidewalk-animals.js';
import {streetAnimal} from '../environment/street-animals.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {groundShadow} from '../environment/atmosphere.js';

export const lifeNames=['牵狗散步','亲子玩球','街角的猫','买菜归来'];
const speeds=[.87,.64,.53,.80];
export function familyAt(p,time){
 const speed=speeds[p.kind]*(p.cadence??1);
 const walk=2*p.half/speed,pause=(p.kind===2?5.3:2.7)+(p.rest??0),leg=walk+pause;
 const phase=(time+p.offset)%(2*leg),send=phase<leg,local=phase%leg,sign=send?1:-1;
 const moving=local<walk,t=moving?0:Math.min(1,(local-walk)/pause),turn=t*t*(3-2*t);
 return {along:sign*(-p.half+Math.min(walk,local)*speed),yaw:p.yaw+(send?0:Math.PI)+turn*Math.PI,moving,sign};
}
export function streetLife(T,scene,m,ground,person,glow){
 const paths=familyPaths.map(([x,z,yaw,half,kind,home],id)=>({x,z,yaw,half,kind,home,id,sin:Math.sin(yaw),cos:Math.cos(yaw),offset:(id*29.17)%71}));
 const cells=new Map(),slots=new Map(),pool=[[],[],[],[]],shaders=new Map(),up=new T.Vector3(0,1,0);
 for(const p of paths){
  p.cadence=.84+.023*roll(p.id,'stroll',14);
  p.rest=.37*roll(p.id,'pause',10);p.style=roll(p.id,'family',6);
  const k=Math.floor(p.x/96)+','+Math.floor(p.z/96);if(!cells.has(k))cells.set(k,[]);cells.get(k).push(p);}
 function nearby(x,z){const result=[],i=Math.floor(x/96),j=Math.floor(z/96);
  for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const p of cells.get(a+','+b)??[]){
   if((p.x-x)**2+(p.z-z)**2<79**2)result.push(p);
  }return result.sort((a,b)=>(a.x-x)**2+(a.z-z)**2-(b.x-x)**2-(b.z-z)**2);
 }
 function material(col){if(!shaders.has(col))shaders.set(col,new T.MeshStandardMaterial({color:col,roughness:.77}));return shaders.get(col);}
 function make(kind,variant){
  const root=new T.Group();root.name=lifeNames[kind];scene.add(root);
  const state={root,variant,kind,hand:new T.Vector3(),collar:new T.Vector3(),delta:new T.Vector3(),normal:new T.Vector3()};
  function addResident(style,child=false,role){const v=person(style,child,role);root.add(v.group);return v;}
  if(kind!==2)state.adult=addResident({staff:roll(kind+'/'+variant,'adult',8192)},false,'adult');
  if(kind===0||kind===2){
   state.pet=streetAnimal(T,m,kind===0?'dog':'cat',variant%3);root.add(state.pet.root);
   if(kind===0){state.leash=new T.Mesh(m.round,material('#755b46'));root.add(state.leash);}
  }else if(kind===1){
   const toddler=variant%3===1;
   const child=addResident((variant+1)%2,!toddler,toddler?'toddler':undefined);
   child.group.name=toddler?'跟着家长的幼儿':'背书包的小孩';state.child=child;
   if(!toddler){
    child.group.scale.set(.665,.677,.665);
    const bag=landmarkKit(T,m,child.rig.torso,()=>0);bag.ball(0,.33,-.163,.28,.33,.16,'#798fa0');
    bag.box(0,.268,-.244,.195,.10,.034,'#b4c8bd');for(const x of [-.091,.091])bag.box(x,.41,.125,.031,.21,.020,'#879baa');bag.finish();
   }
   state.ball=new T.Group();root.add(state.ball);const kit=landmarkKit(T,m,state.ball,()=>0);
   kit.ball(0,0,0,.208,.208,.208,'#da925e');kit.ball(0,0,0,.211,.036,.211,'#dfc78b');kit.ball(0,0,0,.04,.211,.211,'#7b9296');kit.finish();
  }else{
   state.trolley=new T.Group();root.add(state.trolley);const k=landmarkKit(T,m,state.trolley,()=>0);
   k.box(0,.36,0,.34,.47,.30,['#7c9183','#9d6854','#597394','#cf924a'][variant%4],0,-.12);k.box(0,.53,.018,.365,.051,.32,'#576d65');
   for(const x of [-.14,.14]){k.rod(x,.15,-.11,x,.90,.11,.023,'#8d9995');k.cyl(x*1.34,.115,-.06,.203,.041,.203,'#394248',Math.PI/2,Math.PI/2);}
   k.rod(-.15,.90,.11,.15,.90,.11,.041,'#665b50');
   for(const [x,z,c] of [[-.07,.017,'#71916a'],[0,-.06,'#899e60'],[.08,.06,'#b29659']])k.ball(x,.602,z,.098,.27,.12,c,0,.19);
   k.finish();
  }
  state.shadow=groundShadow(T,glow,kind===2?.54:.83,kind===2?.85:.76,.38);root.add(state.shadow);
  if(kind!==2){state.secondShadow=groundShadow(T,glow,kind===0?.62:.66,kind===0?1.0:.71,.34);root.add(state.secondShadow);}
  return state;
 }
 function animate(p,v,time,dt,viewer){
  const seed=p.seed??p.id;
  const current=familyAt(p,v.clock),nearX=p.x+p.sin*current.along,nearZ=p.z+p.cos*current.along;
  const yieldToPlayer=Math.abs(viewer.y-ground(nearX,nearZ))<2.4&&Math.hypot(viewer.x-nearX,viewer.z-nearZ)<(viewer.drive?3.45:1.02);
  if(!yieldToPlayer)v.clock+=dt;
  const f=familyAt(p,v.clock),walk=!yieldToPlayer&&f.moving,along=f.along;
  const q=impacts.pedestrian(p,nearX,ground(nearX,nearZ),nearZ,f.yaw,v.adult?.group);
  if(q)p={...p,x:p.x+q.x-nearX,z:p.z+q.z-nearZ};
  function place(node,side,step,heading=f.yaw,y=0){
   const x=p.x+p.cos*side+p.sin*(along+step),z=p.z-p.sin*side+p.cos*(along+step);
   node.position.set(x,(p.deck??(ground(x,z)+(p.source==='curb'?.129:.079)))+y,z);node.rotation.y=heading;
  }

  if(v.adult){
   const a=v.adult;place(a.group,p.kind===3?-.16:-.43,0);
   const {x,y,z}=a.group.position;movePerson(a,time,x,y,z,f.yaw,walk?.66:0);
   if(!walk){
    a.rig.head.rotation.y+=.29*Math.sin(.94*time+seed);
    if(p.kind!==3)a.rig.head.rotation.x+=.148;
   }
   if(p.kind===0){a.rig.armR.rotation.x=-.26;a.rig.forearmR.rotation.x=-.55;}
  }
  if(v.pet){
   const pet=v.pet,lead=walk?.27*f.sign:0;place(pet.root,p.kind===0?.49+.12*Math.sin(v.clock*1.5):.13*Math.sin(v.clock),lead);
   pet.animate(time,walk,seed);
   if(v.leash){
    v.hand.fromArray(v.adult.rig.palms[1]);v.adult.rig.forearmR.localToWorld(v.hand);
    v.collar.set(0,-.062,.011);pet.head.localToWorld(v.collar);
    v.delta.subVectors(v.hand,v.collar);const length=v.delta.length();
    v.leash.position.copy(v.collar).addScaledVector(v.delta,.5);v.leash.quaternion.setFromUnitVectors(up,v.delta.normalize());v.leash.scale.set(.016,length,.016);
   }
  }else if(v.child){
   const c=v.child,bounce=Math.abs(Math.sin(v.clock*3.05));place(c.group,.46,.15*f.sign);
   const {x,y,z}=c.group.position;movePerson(c,time,x,y,z,f.yaw,walk?.82:0);c.rig.armR.rotation.x=-.69-.28*bounce;c.rig.forearmR.rotation.x=-.53+.20*bounce;
   place(v.ball,.84,.29*f.sign,f.yaw,.104+.53*bounce);v.ball.rotation.z=v.clock*1.38;
   v.adult.rig.head.rotation.y=.27*f.sign;
  }else{place(v.trolley,.31,-.32*f.sign);v.adult.rig.armR.rotation.x=.16;v.adult.rig.forearmR.rotation.x=-.35;}
  function contact(shadow,target){
   const {x,z}=target.position;
   if(p.deck!==undefined)v.normal.set(0,1,0);
   else v.normal.set((ground(x-.20,z)-ground(x+.20,z))/.40,1,(ground(x,z-.20)-ground(x,z+.20))/.40).normalize();
   shadow.position.set(x,(p.deck??(ground(x,z)+(p.source==='curb'?.129:.079)))+.017,z);shadow.quaternion.setFromUnitVectors(up,v.normal);shadow.rotateY(f.yaw);
  }
  contact(v.shadow,v.adult?.group??v.pet.root);
  if(v.secondShadow)contact(v.secondShadow,v.pet?.root??v.child?.group??v.trolley);
 }
 let chosen=[],lastX=Infinity,lastZ=Infinity,wasMap,lastShift,lastMode,city,birds,cityRows={pets:[],bird:null},
     sampleTime=-Infinity,sampleX=Infinity,sampleZ=Infinity,sampleFlags,lastSelected='';
 function startCityAnimals(ctx){
  if(city)return city;
  const start=paths.length-coreSidewalkPetRuns.length;
  city=cityAnimalHabitat(ctx,ground,paths.map((p,i)=>({x:p.x,z:p.z,half:p.half,core:i>=start})));
  birds=ctx.pigeonFactory({T,root:scene,materials:m,ground});return city;
 }
 function onStreet(p,shift){
  if(shift===3)return p.kind===2||p.kind===0&&p.id%4===0;
  if(shift===1&&p.kind===1&&climate.day%7<5)return p.id%3===0;
  return true;
 }
 function update(x,z,height,drive,map,time,dt,smooth,view={}){
  const hour=climate.minute/60,shift=hour<6||hour>=21?3:hour<9?0:hour<16?1:2;
  const outside=!map&&view.street!==false,day=hour>=6&&hour<20&&view.weather!=='night';
  const flags=(outside?2:0)+(day?1:0);let changed=false;
  if(city&&(flags!==sampleFlags||time-sampleTime>.55||(x-sampleX)**2+(z-sampleZ)**2>13**2)){
   cityRows=city.update(x,z,outside,day);sampleTime=time;sampleX=x;sampleZ=z;sampleFlags=flags;
   const ids=cityRows.pets.map(p=>p.id).join('|');changed=ids!==lastSelected;lastSelected=ids;
  }
  if(birds)birds.update(outside&&day?cityRows.bird:null,time,dt,view.weather,x,z);
  if(changed||wasMap!==map||lastMode!==smooth||lastShift!==shift||(x-lastX)**2+(z-lastZ)**2>10){
   lastShift=shift;
   lastX=x;lastZ=z;wasMap=map;lastMode=smooth;
   // The original families retain priority. New animals use spare slots
   // instead of raising the existing 7/10 animated family rig budget.
   chosen=map?[]:nearby(x,z).filter(p=>onStreet(p,shift)).concat(cityRows.pets).slice(0,smooth?7:10);
   if(city)city.stats.visiblePets=chosen.reduce((n,p)=>n+(p.city?1:0),0);
   const wanted=new Set(chosen.map(p=>p.id));
   for(const [id,v] of slots)if(!wanted.has(id)){slots.delete(id);v.root.visible=false;pool[v.kind].push(v);}
   for(const p of chosen)if(!slots.has(p.id)){
    const bin=pool[p.kind],idx=bin.findIndex(v=>v.variant===p.style);
    let v=idx>=0?bin.splice(idx,1)[0]:make(p.kind,p.style);
    v.root.visible=true;v.clock=time;slots.set(p.id,v);
   }
  }
  for(const p of chosen)animate(p,slots.get(p.id),time,dt,{x,z,y:height,drive});
 }
 return {paths,slots,update,startCityAnimals,makeRegionalWater:regionalAnimalWater,get cityAnimals(){return city?.stats;}};
}
