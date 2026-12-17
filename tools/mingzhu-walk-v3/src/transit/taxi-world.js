import {actor,model} from '../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {carPool} from '../world/neighborhoods.js';
import {taxiDistance} from './taxi-network.js';

const livery='#568678';
const offset=(p,x,y,z)=>{
  const c=Math.cos(p.heading),s=Math.sin(p.heading);
  return [p.x+x*c+z*s,p.y+y,p.z-x*s+z*c];
};
const panel=(title,sub,color='#30545a')=>printBoard({tag:'TAXI · 明珠街区',title,sub,color});
function makeRoof(ctx,root){
  return model(ctx,root,'出租车 · 顶灯',k=>{
    k.box(0,1.489,-.24,.73,.068,.312,'#5c6463');
    k.box(0,1.628,-.24,.64,.254,.252,'#deb46f');
    for(const [side,yaw] of [[1,0],[-1,Math.PI]]){
      k.face(0,1.632,-.24+side*.132,.565,.192,panel('出 租','含空车指示','#6c502e'),yaw,true,160);
    }
    k.box(0,1.747,-.24,.58,.028,.222,'#f0ca89');
  });
}

function makeCabin(ctx,root){
  const {T,materials}=ctx;
  const cabin=model(ctx,root,'出租车 · 后座视角',k=>{
    k.box(0,.48,-.15,1.80,.18,3.44,'#465056');
    k.box(0,1.09,.92,1.81,.24,.54,'#37444d');
    k.box(0,1.24,1.15,1.63,.076,.215,'#5f6b70');
    k.box(0,.62,1.56,1.80,.07,1.48,livery);
    k.box(0,1.665,-.041,1.74,.088,2.18,'#8b9086');
    k.box(0,.67,-1.05,1.72,.24,.66,'#48545a');
    k.box(0,.91,-1.52,1.69,.57,.18,'#444e54');
    for(const x of [-.43,.43]){
      k.box(x,.69,.02,.54,.215,.60,'#465358');
      k.box(x,.92,-.44,.53,.63,.179,'#4e5b62',0,.14);
      k.box(x,1.302,-.50,.304,.193,.164,'#536168');
      k.box(x,.81,-.545,.41,.104,.072,'#677278');
      k.box(x,1.117,.85,.156,.143,.12,'#54616a');
      k.rod(x,1.42,1.29,x*1.87,.96,1.47,.052,'#748283');
    }
    for(const x of [-.87,.87]){
      k.box(x,.843,-.06,.087,.64,2.69,'#4b575d');
      k.box(x,1.137,-.063,.107,.078,2.69,'#5f6c72');
      for(const z of [1.24,.02,-1.33])k.box(x,1.294,z,.105,.54,.094,'#667375');
      k.box(x,.979,-.73,.094,.067,.22,'#919b9b');
    }
    k.box(0,1.456,.88,.292,.108,.056,'#37464d');
    k.box(0,1.459,.844,.257,.076,.009,'#7a8f96');
    k.box(-.10,1.19,.619,.263,.125,.081,'#5e695f');
    k.face(-.10,1.192,.568,.249,.101,panel('计价','本地车费','#44564e'),Math.PI,true,128);
  });
  const wheel=new T.Mesh(new T.TorusGeometry(.148,.026,8,24),materials.shape);
  wheel.position.set(.41,1.136,.565);wheel.rotation.x=-.58;cabin.add(wheel);
  const driver=actor(ctx,cabin,2);driver.group.name='出租车司机';driver.group.scale.setScalar(.87);
  driver.group.position.set(.42,.765-driver.rig.thighL.position.y*.87,.096);
  return {cabin,driver,wheel};
}

function waitSigns(ctx,scene,ground,sites){
  const roots=sites.map(site=>{
    const {walk,yaw}=site,root=new ctx.T.Group();
    root.position.set(walk.x,ground(walk.x,walk.z),walk.z);
    root.rotation.y=yaw;root.name=site.name+' · 叫车点';
    scene.add(root);
    const k=landmarkKit(ctx.T,ctx.materials,root,()=>0),gold='#d5b774';
    k.cyl(-.48,1.17,-1.66,.085,2.34,.085,'#677b79');
    k.box(-.48,1.97,-1.66,1.12,.62,.095,'#3d5a5f');
    for(const side of [-1,1]){
      k.face(-.48,1.97,-1.66+side*.052,1.08,.58,panel('候车点','游戏内叫车'),side<0?Math.PI:0,true,256);
    }
    for(const kx of [-.63,.63])k.box(kx,.21,.06,.043,.017,1.85,gold);
    for(const kz of [-.85,.95])k.box(0,.21,kz,1.29,.016,.042,gold);
    k.finish();return {root,site};
  });
  return player=>{
    for(const {root,site} of roots)root.visible=!player.overview&&taxiDistance(player,site.walk)<110;
  };
}

export function taxiWorld(ctx,scene,ground,sites,glow,load,makePlate){
  const fleet=carPool(ctx.T,scene,load,glow,makePlate,'街区出租车');
  const signs=waitSigns(ctx,scene,ground,sites);
  let accessories,slot,inside=false;
  function show(ride,player,dt,night,backSeat){
    signs(player);fleet.begin();
    const pos=ride?.pose;
    if(pos&&player.street&&(ride.stage==='riding'||!player.overview&&taxiDistance(player,pos)<270)){
      const flash=ride.stage==='waiting'?(Math.floor(player.t*2.55)%2?2:0):ride.blink;
      slot=fleet.add(pos,pos.y+.091,'sedan',livery,ride.speed,night,ride.braking,dt,flash,{taxi:true,customRoof:true});
      if(!accessories)accessories={roof:makeRoof(ctx,slot.root),...makeCabin(ctx,slot.root)};
      const {cabin,roof,driver,wheel}=accessories;
      inside=backSeat&&(ride.stage==='riding'||player.hitchCab);
      cabin.visible=inside;roof.visible=!inside;
      if(inside)slot.turn.show(0);
      if(slot.body)slot.body.visible=!inside;
      for(const plate of slot.plates)plate.visible=!inside;
      if(inside){
        driver.pose({time:player.t,walk:0,stride:0});
        for(const side of ['L','R']){
          driver.rig['thigh'+side].rotation.x=-1.42;
          driver.rig['shin'+side].rotation.x=1.44;
          driver.rig['arm'+side].rotation.x=-1.01;
          driver.rig['forearm'+side].rotation.x=-.51;
        }
        wheel.rotation.z=Math.sin(pos.heading*2.23)*Math.min(1.2,pos.bend*.72);
      }
    }
    fleet.end();
  }
  function view(camera,ride,orbit,pitch,backSeat){
    const pose=ride.pose;
    if(backSeat){
      const [x,y,z]=offset(pose,-.09,1.427,-1.04);
      const a=pose.heading+Math.max(-2.356,Math.min(2.356,orbit));
      const tilt=Math.max(-1.12,Math.min(1.05,pitch));
      camera.position.set(x,y,z);
      camera.lookAt(x+Math.sin(a)*10,y+Math.tan(tilt)*10,z+Math.cos(a)*10);
    }else{
      const a=pose.heading+orbit,s=Math.sin(a),c=Math.cos(a),d=6.15;
      camera.position.set(pose.x-s*d,pose.y+2.79+Math.max(-.23,-pitch)*3.2,pose.z-c*d);
      camera.lookAt(pose.x+s*.65,pose.y+1.155,pose.z+c*.65);
    }
  }
  return {show,view};
}
