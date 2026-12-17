import {actor,cycleModel,day,location,model,seatActor,walk} from '../gameplay/daily-life.js';
import {waterState} from '../roads/road-water.js';
import {printBoard} from '../landmarks/landmark-kit.js';
const clip=x=>Math.min(1,Math.max(0,x));
export function southRain(ctx){
  const {root,floor,T}=ctx;
  const actorOnBike=actor(ctx,root,2),bike=model(ctx,root,'雨天避雨的外卖车',cycleModel);
  const water=new T.MeshBasicMaterial({color:0xadc9bf,transparent:true,opacity:.49,depthWrite:false});
  const glow=new T.MeshBasicMaterial({color:0xffdfa4,transparent:true,opacity:.25,depthWrite:false});
  const drops=Array.from({length:16},()=>{const p=new T.Mesh(ctx.materials.ball,water);root.add(p);return p;});
  const beams=[-1,1].map(()=>{const p=new T.Mesh(ctx.materials.ball,glow);root.add(p);return p;});
  model(ctx,root,'南门坡脚雨水箅',k=>{for(const x of [-8.55,7.72]){
    k.box(x,floor(x,8.4)+.113,8.4,.53,.033,1.12,'#424d49');
    for(let i=0;i<9;i++)k.box(x,floor(x,8.4)+.135,7.92+i*.12,.47,.022,.044,'#798079');}});
  return (time,rain,headlights)=>{
    bike.visible=actorOnBike.group.visible=rain;
    for(const p of drops)p.visible=waterState.open.value>.12;water.opacity=.47*waterState.open.value;
    if(rain){
      const t=time%35,v=t<7?1-t/7:t>27?(t-27)/8:0,x=-2.45-v*6,z=3.63+v*6;
      bike.position.set(x,floor(x,z)+.10,z);bike.rotation.y=t>27?-.78:2.37;
      const parked=v<.01;
      walk(actorOnBike,time,x+(parked?.52:0),floor(x,z)+(parked?.11:.84-actorOnBike.rig.thighL.position.y),z,parked?.36:bike.rotation.y,0);
      if(!parked){for(const side of ['L','R']){actorOnBike.rig['thigh'+side].rotation.x=-1.22;actorOnBike.rig['shin'+side].rotation.x=1.15;actorOnBike.rig['arm'+side].rotation.x=-.68;}actorOnBike.rig.forearmR.rotation.x=-.88;actorOnBike.rig.forearmL.rotation.x=-.88;}
    }
    if(waterState.open.value>.12){drops.forEach((p,i)=>{const f=(time*.19+i*.293)%1,x=(i%2?-8.55:7.72)+.075*Math.sin(i+f*5),z=-4.2+f*12.6;
        p.position.set(x,floor(x,z)+.119,z);p.scale.set(.027+f*.032,.009,.26+f*.58);});
    }
    beams.forEach((p,i)=>{p.visible=rain&&!!headlights;if(!p.visible)return;
      const {x,z,yaw}=headlights,dx=Math.sin(yaw)*3.9+Math.cos(yaw)*(i?-.76:.76),dz=Math.cos(yaw)*3.9-Math.sin(yaw)*(i?-.76:.76);
      p.position.set(x+dx,floor(x+dx,z+dz)+.125,z+dz);p.rotation.y=yaw;p.scale.set(.48,.014,4.72);});
  };
}
export function foldUmbrella(T,person,color){
  const g=new T.Group(),canopy=new T.Mesh(new T.CylinderGeometry(.035,.51,.225,8),new T.MeshStandardMaterial({color,roughness:.71}));
  const stick=new T.Mesh(new T.CylinderGeometry(.013,.013,.70,6),new T.MeshStandardMaterial({color:'#65716f'}));
  canopy.position.y=.35;stick.position.y=.02;g.name='行人雨伞';g.position.set(.24,1.48,.09);g.add(stick,canopy);person.group.add(g);
  return (rain,z)=>{g.visible=rain;if(!rain)return;const open=clip((Math.abs(z-.34)-.65)/1.4);
    canopy.scale.set(.17+.83*open,1.9-.9*open,.17+.83*open);g.rotation.z=(1-open)*.80;g.position.y=1.17+.35*open;};
}
export function balconyLaundry(ctx){
  const {root}=ctx;
  // South facade follows the surveyed footprint from (594.3,-50.9) to (634.9,-50.5).
  model(ctx,root,'南阳台晾衣杆',p=>{for(const [col,row] of [[1,2],[3,4],[4,1],[6,5],[2,7]]){
    const x=-12.48+col*.052,z=-3.1-col*5.5,y=row*3.12+1.74;
    p.rod(x,y,z-.86,x,y,z+.86,.036,'#939d96');
    for(let j=0;j<3;j++){const zz=z-.56+j*.50;p.rod(x,y-.05,zz,x,y-.19,zz-.17,.022,'#ab9b87');
      p.box(x,y-.43,zz,.055,.55,.38,['#b4ced4','#bfa393','#e6ddbf'][(j+col)%3]);}
  }});
}
export function pramPassenger(ctx,pram){
  const baby=actor(ctx,pram,0,false,'infant');
  baby.group.name='婴儿车里的乘客';
  return time=>{
    seatActor(baby,time,0,-.131,Math.PI,.570-baby.stride*.878);
    baby.rig.torso.rotation.x=-.20;
    baby.rig.head.rotation.x=.13+Math.sin(time*.67)*.034;
    baby.rig.armL.rotation.x=-.49;baby.rig.armR.rotation.x=-.38;
    baby.rig.forearmL.rotation.x=-.71;baby.rig.forearmR.rotation.x=-.78;
  };
}
export function stroller(ctx){
  const {root}=ctx,parent=actor(ctx,root,3);
  const pram=model(ctx,root,'童车',p=>{for(const x of [-.24,.24])for(const z of [-.29,.29])p.ball(x,.13,z,.10,.22,.22,'#424b4a');
    p.box(0,.45,0,.48,.24,.68,'#997b65');p.ball(0,.66,.18,.56,.47,.51,'#919f91');
    for(const x of [-.23,.23])p.rod(x,.26,.25,x,.98,-.42,.044,'#646e6a');p.rod(-.24,.98,-.42,.24,.98,-.42,.052,'#655e52');});
  const animateBaby=pramPassenger(ctx,pram);
  let progress=0,leaving=false;
  return {get inDoor(){return leaving&&progress<.40;},update(dt,cabHeight,opening){if(cabHeight<.03&&opening>.96)leaving=true;
    if(leaving)progress=Math.min(1,progress+dt/4);
    parent.group.visible=pram.visible=progress<1;
    if(!pram.visible)return;
    const x=.38+.99*clip((progress-.39)*2.6),z=-3.94+progress*6.4;
    walk(parent,day.time,x,leaving?0:cabHeight,z,0,leaving?.64:0);parent.rig.armL.rotation.x=-.75;parent.rig.armR.rotation.x=-.75;
    pram.position.set(x,leaving?0:cabHeight,z+.51);animateBaby(day.time);}};
}
export const matchFrame=()=>day.match?(day.time%88<29?'entry':day.time%88<60?'play':'exit'):'practice';
function fans(k,ctx){
  const {root,floor}=ctx;
  function kiosk(x,title,color){k.box(x,.57,-.74,1.9,1.1,.71,color);k.box(x,1.16,-.74,2.0,.09,.82,'#d3d0b5');
    for(const s of [-1,1])k.box(x+s*.90,1.72,-.98,.052,1.22,.051,'#5e6d68');
    k.face(x,2.05,-.95,1.85,.47,printBoard({tag:'奥体中心',title,sub:'观众服务',color}),0,false,256);}
  kiosk(-1.35,'观众验票','#455f75');kiosk(1.32,'饮水补给','#467967');
  for(let i=0;i<7;i++)k.cyl(.64+i*.18,1.33,-.69,.10,.27,.10,'#b5d4cd');
  for(let i=0;i<3;i++){k.cyl(-2.15,.48,.5+i*1.33,.088,.87,.088,'#737e79');if(i<2)k.rod(-2.15,.76,.50+i*1.33,-2.15,.76,1.83+i*1.33,.038,'#9e5f4a');}
  for(const [x,title] of [[-8,'公交候车'],[8,'共享单车']]){
    k.box(x,1.11,3,.065,2.20,.065,'#76857d');
    k.face(x,2.03,3.05,1.42,.46,printBoard({tag:'散场方向',title,sub:'场外接驳',color:'#375f5c'}),0,false,256);
    if(x>0)for(let i=0;i<3;i++){const bike=model(ctx,root,'散场共享车',p=>{for(const z of [-.52,.52])p.cyl(0,.32,z,.61,.075,.61,'#475654',Math.PI/2,Math.PI/2);
      p.rod(0,.32,-.52,0,.68,.24,.07,'#609ca4');p.rod(0,.68,.24,0,.32,.52,.06,'#609ca4');p.box(0,.72,-.18,.23,.07,.25,'#414847');});
      bike.position.set(7+i*.57,floor(7,3.85),3.85);}
  }
  const clerks=[actor(ctx,root,0),actor(ctx,root,3)];
  const crowd=Array.from({length:11},(_,i)=>actor(ctx,root,i%4));let lastCheer=-20;
  return {update(t,dt,near){const state=matchFrame(),ct=day.time%88;
    clerks.forEach((p,i)=>{p.group.visible=near<55&&(state!=='practice'||i===1);if(!p.group.visible)return;
      const x=i?1.33:-1.35;walk(p,t,x,floor(x,-1.34),-1.34,0);p.rig.armR.rotation.x=-.46;p.rig.forearmR.rotation.x=-.87+.29*Math.sin(t*1.9+i);});
    crowd.forEach((p,i)=>{p.group.visible=near<60&&(state!=='practice'||i<2);if(!p.group.visible)return;
      const side=i%2?1:-1;let x,z,yaw=0,speed=0;
      if(state==='entry'){const f=((ct+i*2.73)%29)/29;
        if(f<.62){x=-1.35;z=4.8-f*6.5;yaw=Math.PI;speed=.38;}
        else {const v=(f-.62)/.38;x=-1.35+v*2.65;z=.73+Math.sin(v*Math.PI)*.7;yaw=Math.PI/2;speed=.50;}}
      else if(state==='exit'){const v=clip((ct-60-i*.82)/10);x=side*(.5+v*(7+i%3*.44));z=-1.6+v*(4.9+i%3*.46);yaw=Math.atan2(side*7,4.9);speed=v>0&&v<1?.8:0;}
      else {x=side*(1+i*.31);z=.52+i%3*.83;yaw=i*.7;speed=.05;if(state==='play'&&i>2)p.group.visible=false;}
      walk(p,t+i,x,floor(x,z),z,yaw,speed);
      if(x>.90&&x<1.9&&z<1.2)p.rig.forearmR.rotation.x=-1.23;});
    if(state==='play'&&near<38&&t-lastCheer>13){ctx.audio?.cheer(.6);lastCheer=t;}
  }};
}
export const matchSite=location('dailyArena','奥体中心 · 观众集散广场',454.6,-1970,.06,fans,6.8);
