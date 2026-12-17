// Distances and pauses are in metres and seconds in the south gate's local frame.
import {foldUmbrella} from '../world/neighborhood-scenes.js';
export function gateResidents({T,root,materials,seated,floor}) {
  function route(points) {
    let total=0;
    const segments=points.map(([x,z,pause],i)=>{
      const [nx,nz]=points[(i+1)%points.length],heading=Math.atan2(nx-x,nz-z);
      const duration=Math.hypot(nx-x,nz-z)/1.13;
      const leg={x,z,nx,nz,pause,duration,heading,start:total};total+=duration+pause;return leg;
    });
    return time=>{
      const t=(time%total+total)%total;
      const leg=segments.findLast(leg=>leg.start<=t),move=Math.max(0,t-leg.start-leg.pause),f=move/leg.duration;
      return {x:leg.x+(leg.nx-leg.x)*f,z:leg.z+(leg.nz-leg.z)*f,heading:leg.heading,walk:move>0,
        atLocker:leg.z===-5.70&&!move};
    };
  }
  const actors=[[-7.04,1],[-5.45,3]].map(([lane,style],i)=>{
    const at=route([[lane,5.25,1.6],[lane,2.32,.55],[lane,-2.45,0],[lane-2,-4.22,0],
      [-13.95-i*.66,-5.70,3.25],[lane-.05,-3.1,0],[lane,2.55,0],[lane+(i?1.3:-1.5),5.55,.7]]);
    const person=seated(style);person.group.name=i?'提袋回家的住户':'南门取件居民';root.add(person.group);
    const mat=new T.MeshStandardMaterial({color:i?0x987e68:0xbf9461,roughness:.84});
    const item=new T.Mesh(materials.unit,mat);item.scale.set(i?.22:.34,i?.27:.20,i?.10:.25);
    item.position.set(.18,.95,.22);person.group.add(item);
    const umbrella=foldUmbrella(T,person,i?'#9b766a':'#577989');
    let time=i?14.1:1.2,carry=Boolean(i),lastLocker=false;
    return {get position(){return at(time);},update(dt,now,near,px,pz,leaves,rain){
      person.group.visible=near<55;if(!person.group.visible)return;
      const pos=at(time),next=at(time+dt),door=leaves[i];
      const crossing=Math.abs(next.z-door.z)<.67&&door.open<.86;
      const close=Math.hypot(next.x-px,next.z-pz)<.60;
      const moving=!crossing&&!close;
      if(moving)time+=dt;
      const p=at(time);umbrella(rain,p.z);if(!i&&lastLocker&&!p.atLocker)carry=true;
      if(!i&&p.z>4.7&&!p.walk)carry=false;
      lastLocker=p.atLocker;item.visible=carry;
      person.group.position.set(p.x,floor(p.x,p.z)+.14,p.z);
      person.group.rotation.y=p.atLocker?Math.PI-.10:p.heading;
      person.pose({time:now,walk:moving&&p.walk?.78:0,stride:time*.94%1});
      if(carry){person.rig.armR.rotation.x=-.43;person.rig.forearmR.rotation.x=-1.05;
        if(!i){person.rig.armL.rotation.x=-.53;person.rig.forearmL.rotation.x=-.89;item.position.set(0,.98,.26);}}
      if(p.atLocker){person.rig.armR.rotation.x=-1.14;person.rig.forearmR.rotation.x=-.36;}
    }};
  });
  return actors;
}
