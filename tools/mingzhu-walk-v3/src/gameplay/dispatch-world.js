import {actor,model,rollingCase,walk} from './daily-life.js';
import {printBoard} from '../landmarks/landmark-kit.js';
import {mealBag} from './courier.js';

const fraction=v=>Math.max(0,Math.min(1,v));
const blend=(a,b,f)=>a+(b-a)*f;
const direction=(a,b)=>Math.atan2(b.x-a.x,b.z-a.z);

export function dispatchWorld(ctx,scene,car,ground,glow,playerRig){
  const {T}=ctx,base=new T.Group();base.visible=false;scene.add(base);
  const actors=new Map();
  let current=null,travelCase;
  const offered=mealBag(T,ctx.materials),carried=mealBag(T,ctx.materials);
  offered.name='交接中的餐袋';carried.name='玩家携带的餐袋';
  function attach(bag,hand){
    if(!hand){bag.visible=false;return;}
    if(bag.parent!==hand)hand.add(bag);
    bag.position.set(.013,-.47,.054);bag.rotation.set(-.10,.13,.14);bag.visible=true;
  }
  const caseMesh=model(ctx,base,'场务监听箱',k=>{
    k.box(0,.21,0,.56,.40,.31,'#49545a');
    for(const x of [-.25,.25]){k.box(x,.21,0,.046,.42,.325,'#a9aaa0');k.box(x,.21,.168,.061,.11,.027,'#a3a69d');}
    k.rod(-.085,.41,0,-.07,.48,0,.025,'#4c4943');k.rod(-.07,.48,0,.07,.48,0,.026,'#3e4546');k.rod(.07,.48,0,.085,.41,0,.025,'#4c4943');
    k.face(0,.23,.159,.32,.15,printBoard({tag:'现场制作',title:'音响组',color:'#9c6a46'}),0,false,128);
  });
  const roof=model(ctx,car,'出租车双面顶灯',k=>{
    k.box(0,.014,0,.74,.06,.31,'#343e40');k.box(0,.149,0,.62,.23,.23,'#e8c078');
    for(const side of [-1,1])k.face(0,.15,side*.121,.55,.16,printBoard({title:'出 租',tag:'TAXI',color:'#6e542d'}),side===1?0:Math.PI,true,128);
  });roof.visible=false;
  const halo=new T.Mesh(new T.PlaneGeometry(3.4,3.4).rotateX(-Math.PI/2),new T.MeshBasicMaterial({map:glow,color:0xe9bd63,transparent:true,opacity:.65,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2}));base.add(halo);
  const toCar=(x,z)=>{const a=car.rotation.y;return {x:car.position.x+x*Math.cos(a)+z*Math.sin(a),z:car.position.z-x*Math.sin(a)+z*Math.cos(a)};};
  function person(style){
    if(!actors.has(style)){const a=actor(ctx,base,style);actors.set(style,a);}
    const chosen=actors.get(style);
    if(current!==chosen&&current)current.group.visible=false;current=chosen;current.group.visible=true;return current;
  }
  function reset(){base.visible=false;caseMesh.visible=false;halo.visible=false;offered.visible=carried.visible=false;
    if(travelCase)travelCase.visible=false;
    for(const p of actors.values()){base.add(p.group);p.group.visible=false;}}
  function caseAt(x,y,z,yaw,pitch=0){
    travelCase??=model(ctx,base,'接驳旅客 · 拉杆箱',k=>rollingCase(k,'#776969'));
    travelCase.position.set(x,y,z);
    travelCase.rotation.set(pitch,yaw,0,'YXZ');
    travelCase.visible=true;
  }
  function caseBehind(p,t,x,z,yaw,pace){
    const s=Math.sin(yaw),c=Math.cos(yaw),bx=x+.39*c-.43*s,bz=z-.39*s-.43*c;
    p.rig.armR.rotation.x=.37;
    p.rig.forearmR.rotation.x=-.43;
    caseAt(bx,ground(bx,bz)+.09+.021*Math.sin(t*9)*pace,bz,yaw,pace*.22);
  }
  function walkingWithCase(p,t,from,to,ratio,withCase){
    const f=fraction(ratio),x=blend(from.x,to.x,f),z=blend(from.z,to.z,f),yaw=direction(from,to);
    walk(p,t,x,ground(x,z)+.10,z,yaw,.72);
    if(withCase)caseBehind(p,t,x,z,yaw,.72);
  }
  function liftCase(p,t,rear,boot,f,loading){
    const face=direction(rear,boot),s=Math.sin(face),c=Math.cos(face);
    const floor=ground(rear.x,rear.z)+.10;
    walk(p,t,rear.x,floor,rear.z,face,0);
    const reach=Math.sin(f*Math.PI);
    p.rig.torso.rotation.x=.24*reach;
    p.rig.armR.rotation.x=-.19-.96*reach;
    p.rig.forearmR.rotation.x=-.22-.91*reach;
    const u=loading?f:1-f;
    caseAt(blend(rear.x+.27*c,boot.x,u),blend(floor,car.position.y+.39,u)+reach*.40,
      blend(rear.z-.27*s,boot.z,u),face,-.12-u*.70);
  }
  function luggageHandoff(p,t,site,transfer){
    base.add(p.group);
    const {side,walking,step}=transfer,q=Math.max(0,t-transfer.time);
    const waiting={x:site.person[0],z:site.person[1]},rear=toCar(side*1.48,-2.72);
    const boot=toCar(side*.22,-1.98),door=toCar(side*1.35,-.69);
    const lifting=1.42;
    if(step==='pickup'){
      if(q<walking)walkingWithCase(p,t,waiting,rear,q/walking,true);
      else if(q<walking+lifting)liftCase(p,t,rear,boot,(q-walking)/lifting,true);
      else walkingWithCase(p,t,rear,door,(q-walking-lifting)/1.78,false);
    }else if(q<1.78){
      walkingWithCase(p,t,door,rear,q/1.78,false);
    }else if(q<3.2){
      liftCase(p,t,rear,boot,(q-1.78)/lifting,false);
    }else walkingWithCase(p,t,rear,waiting,(q-3.2)/walking,true);
  }
  function update({job,target,site,definition,player,t,boarding,handling,departure,equipped}){
    roof.visible=equipped;roof.position.y=player.preset==='suv'?1.725:player.preset==='sport'?1.265:1.445;
    if(!job&&!departure){if(base.visible||current?.group.parent===car)reset();return;}
    base.visible=true;const step=job?.step,visible=!!target&&player.outside;
    halo.visible=visible&&Math.hypot(target.x-player.x,target.z-player.z)<180;
    if(halo.visible){halo.position.set(target.x,ground(target.x,target.z)+.18,target.z);halo.scale.setScalar((player.driving?1.65:.89)+.044*Math.sin(t*2.2));}
    caseMesh.visible=offered.visible=false;
    if(travelCase)travelCase.visible=false;
    attach(carried,job?.mode==='courier'&&step==='meal-dropoff'&&player.outside&&!player.driving&&!player.cycling?playerRig()?.forearmL:null);
    if(departure){const p=person(departure.style);base.add(p.group);
      const f=Math.min(1,(t-departure.time)/3),x=departure.from.x+(departure.to.x-departure.from.x)*f,z=departure.from.z+(departure.to.z-departure.from.z)*f;
      walk(p,t,x,ground(x,z)+.11,z,departure.yaw,.75);
      if(departure.meal)attach(offered,p.rig.forearmL);
      if(departure.luggage)caseBehind(p,t,x,z,departure.yaw,.75);
      return;
    }
    if(job.mode==='courier'){
      const p=person((definition.index+job.delivered+1)%4),pickup=step==='meal-pickup';
      base.add(p.group);p.group.name=site.worker;
      const x=site.person[0]-(pickup?Math.sin(site.yaw)*2.21:0),z=site.person[1]-(pickup?Math.cos(site.yaw)*2.21:0);
      const dist=Math.hypot(x-player.x,z-player.z);
      p.group.visible=player.outside&&dist<82;
      if(p.group.visible){
        const yaw=Math.atan2(player.x-x,player.z-z);
        walk(p,t,x,ground(x,z)+.08,z,yaw,0);
        if(handling){
          const progress=Math.max(0,Math.min(1,(t-handling.time)/1.05));
          p.rig.armL.rotation.x=-.6-1.06*Math.sin(progress*Math.PI*.83);
          p.rig.forearmL.rotation.x=-.72;
          if(pickup)attach(offered,p.rig.forearmL);
        }else if(dist<6.6){p.rig.armR.rotation.x=-.92;p.rig.forearmR.rotation.x=-.74;}
      }
      return;
    }
    const style=definition.type==='cargo'?(step==='hand'||step==='unload'?1:0):definition.type==='photo'?2:job.index%4;
    const p=person(style);
    if(boarding?.luggage){
      p.group.name=definition.client;
      luggageHandoff(p,t,site,boarding);
      return;
    }
    if(step==='dropoff'){
      p.group.name=definition.client;
      car.add(p.group);p.group.position.set(-.40,.90-p.rig.thighL.position.y,-.61);
      p.group.rotation.y=0;p.pose({time:t,walk:0,stride:0});
      for(const side of ['L','R']){p.rig['thigh'+side].rotation.x=-1.45;p.rig['shin'+side].rotation.x=1.48;p.rig['forearm'+side].rotation.x=-.56;}
    }else{
      base.add(p.group);const at=site.person;let x=at[0],z=at[1],yaw=Math.atan2(player.x-x,player.z-z);
      if(boarding){const door=toCar(-1.14,-.58),f=Math.min(1,(t-boarding.time)/boarding.duration);
        x+=(door.x-x)*f;z+=(door.z-z)*f;yaw=Math.atan2(door.x-at[0],door.z-at[1]);}
      p.group.visible=player.outside&&step!=='shoot'&&Math.hypot(x-player.x,z-player.z)<105;
      if(p.group.visible){walk(p,t,x,ground(x,z)+.10,z,yaw,boarding?.78:0);
        if(definition.luggage&&step==='pickup')caseBehind(p,t,x,z,yaw,0);
        if(!boarding&&step==='pickup'&&Math.hypot(x-player.x,z-player.z)<27){p.rig.armR.rotation.x=-2.22;p.rig.forearmR.rotation.z=.27*Math.sin(t*3);}}
    }
    if(definition.type==='cargo'&&player.outside){
      const carrying=step==='load'||step==='hand';
      let x,z,y,yaw;if(carrying&&!player.driving){yaw=player.bodyYaw;x=player.x-.35*Math.cos(yaw);z=player.z+.35*Math.sin(yaw);y=ground(x,z)+.34;}
      else if(step==='collect'){x=site.person[0]+.53;z=site.person[1];y=ground(x,z)+.1;yaw=.24;}
      else{const b=toCar(-.16,-1.5);x=b.x;z=b.z;y=car.position.y+.56;yaw=car.rotation.y;}
      caseMesh.visible=Math.hypot(player.x-x,player.z-z)<100;caseMesh.position.set(x,y,z);caseMesh.rotation.y=yaw;
    }
  }
  return {update,reset,toCar};
}
