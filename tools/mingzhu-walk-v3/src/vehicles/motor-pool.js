import {model,actor,walk} from '../gameplay/daily-life.js';
import {printBoard} from '../landmarks/landmark-kit.js';

export const facilities=[
  {id:'home',name:'润园东院驻车位',x:774.7,z:-247.1,yaw:-.33},
  {id:'east',name:'繁华大道养护站',x:1206,z:248,yaw:0},
  {id:'sport',name:'奥体停车区快修站',x:431,z:-1932,yaw:.12},
];
export function insideBay(p,s){const dx=p.x-s.x,dz=p.z-s.z,c=Math.cos(s.yaw),n=Math.sin(s.yaw);
  return Math.abs(dx*c-dz*n)<2.0&&Math.abs(dx*n+dz*c)<3.2;}
export function motorPool(ctx,scene,ground){
  const rows=facilities.map(s=>{
    const root=model(ctx,scene,s.name,k=>{
      const color=s.id==='home'?'#d6c89d':'#d8b15f';
      for(const x of [-1.94,1.94])k.box(x,.12,0,.09,.02,6.5,color);
      k.box(0,.12,3.22,3.9,.02,.09,color);
      k.box(-2.25,1.12,2.87,.085,2.20,.086,'#596761');
      k.face(-2.25,2.01,2.90,1.58,.66,printBoard({title:s.id==='home'?'驻车存档':'车辆养护',tag:s.name,sub:s.id==='home'?'停稳后按 F 记录车位':'停车检修　按车况计费',color:s.id==='home'?'#526c62':'#716042'}),Math.PI,true,256);
      if(s.id==='home'){k.box(0,.2,2.65,1.12,.18,.25,'#6e746a');return;}
      k.box(3.1,.68,1.72,.87,1.02,.49,'#975e46');
      for(let i=0;i<4;i++){k.box(3.1,.37+i*.21,1.46,.77,.17,.035,'#a36e51');k.box(3.1,.41+i*.21,1.438,.58,.026,.022,'#c7c1a8');}
      for(const x of [2.78,3.42])for(const z of [1.55,1.88])k.ball(x,.14,z,.13,.17,.13,'#444d4a');
      k.box(2.65,.24,-1.56,.49,.22,.96,'#bc9b56');k.rod(2.65,.28,-1.9,2.65,.94,-2.29,.055,'#606b68');
      for(const x of [-1.94,1.94])for(let i=-2;i<=2;i++)k.box(x,.14,i,.34,.028,.16,'#6f6d52',.50);
    });
    root.position.set(s.x,ground(s.x,s.z),s.z);root.rotation.y=s.yaw;root.visible=false;
    const worker=s.id==='home'?null:actor(ctx,root,1);
    return {s,root,worker};
  });
  return (p,repair)=>{for(const {s,root,worker} of rows){
    root.visible=p.outside&&!p.overview&&Math.hypot(s.x-p.x,s.z-p.z)<95;if(!worker||!root.visible)continue;
    const age=repair?.id===s.id?Math.min(1,(p.t-repair.at)*1.6):0;
    const x=2.47-age*1.26,z=1.24-age*.63;walk(worker,p.t,x,.12-age*.29,z,-Math.PI/2,age>0&&age<1?.65:0);
    if(age>.9){worker.rig.torso.rotation.x=.54;worker.rig.thighL.rotation.x=-.59;worker.rig.shinL.rotation.x=.88;
      worker.rig.armL.rotation.x=-.83;worker.rig.armR.rotation.x=-.71+.24*Math.sin(p.t*6);worker.rig.forearmR.rotation.x=-1.12;}
  }};
}
