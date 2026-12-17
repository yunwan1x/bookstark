import {actor,visitAt,walk} from '../../gameplay/daily-life.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {landmarkKit,printMarquee} from '../landmark-kit.js';
import {tactileStrip} from '../../transit/transit-frontage.js';

const PI=Math.PI;
const clamp=x=>Math.min(1,Math.max(0,x));

export function zooEntry(ctx,parent,area,ground,solid,audio,label){
  const {T,materials}=ctx,root=new T.Group(),yaw=area.yaw;
  root.name=label+' · 检票与入园';parent.add(root);
  const k=landmarkKit(T,materials,root,ground,solid);
  const box=(u,y,v,w,h,d,color,finish)=>{
    const [x,z]=area.at(u,v);
    if(finish)k.finishBox(finish,x,y,z,w,h,d,color,yaw);
    else k.box(x,y,z,w,h,d,color,yaw);
  };
  const board=(u,y,v,w,h,title,sub)=>{
    k.face(...position(u,y,v),w,h,printMarquee({tag:label,title,sub,color:'#37564c'},w/h),yaw+PI,false,512);
  };
  function position(u,y,v){const [x,z]=area.at(u,v);return [x,y,z];}
  const steel=interiorFinish(T,'steel'),concrete=interiorFinish(T,'concrete');
  const pane=new T.MeshPhysicalMaterial({color:'#93abab',transparent:true,opacity:.42,roughness:.22,depthWrite:false});
  const indicator=new T.BoxGeometry(.087,.028,.077);
  const standby=new T.MeshBasicMaterial({color:'#b99152'}),ready=new T.MeshBasicMaterial({color:'#75e4a1',toneMapped:false});
  const [cx,cz]=area.at(0,4.35),eaves=ground(cx,cz)+3.32;
  box(0,3.43,4.35,8.14,.19,3.17,'#556860',steel);
  box(0,3.13,2.83,8.04,.32,.14,'#5b6860');
  board(0,3.135,2.752,4.72,.275,'检票入园','团队与婴儿车走中间通道');
  for(const u of [-3.79,3.79])for(const v of [3.07,5.60]){
    const [x,z]=area.at(u,v),h=eaves-ground(x,z);
    box(u,h*.50,v,.15,h,.157,'#82918c',steel);
    box(u,.096,v,.34,.19,.35,'#969488',concrete);
    solid(x,z,.10,.10,h,0,yaw);
  }
  for(const u of [-2.35,0,2.35])box(u,3.24,4.41,1.32,.046,.113,'#ede4ca');
  tactileStrip(k,[area.at(.35,-2.47),area.at(.35,2.06)],.101,false);

  const lanes=[];
  for(const side of [-1,1]){
    const u=side*2.58,v=4.14,reader=u-.62;
    for(const wall of [u-.79,u+.78]){
      for(const run of [-1.88,-.18,1.51]){
        box(wall,.51,run,.072,1.02,.075,'#7e8d88',steel);
        const [x,z]=area.at(wall,run);
        solid(x,z,.045,.045,1.02,0,yaw);
      }
      const [x,z]=area.at(wall,-1.88),[X,Z]=area.at(wall,1.55);
      k.rod(x,1.02,z,X,1.02,Z,.045,'#8f9c97');
      const [mx,mz]=area.at(wall,-.165);
      solid(mx,mz,.038,1.72,1.02,0,yaw);
    }
    box(reader,.56,v,.31,1.02,.71,'#94a29f',steel);
    box(reader,.107,v,.41,.16,.78,'#7c8784',concrete);
    box(reader,1.09,v-.20,.27,.093,.29,'#303e42');
    box(reader,1.144,v-.215,.167,.013,.151,'#729286');
    box(u+.62,.46,v,.18,.85,.25,'#929e98',steel);
    board(reader,.72,v-.359,.281,.26,'扫码','');
    for(const n of [-1,1]){
      const [x,z]=area.at(u+n*.62,v);
      solid(x,z,n===-1?.16:.09,n===-1?.36:.125,1.16,0,yaw);
    }
    const gate=new T.Group(),[x,z]=area.at(u-.46,v),level=ground(x,z);
    gate.position.set(x,level+.71,z);gate.rotation.y=yaw;root.add(gate);
    const glass=new T.Mesh(materials.unit,pane);
    glass.position.set(.47,0,0);glass.scale.set(.94,.49,.038);gate.add(glass);
    const light=new T.Mesh(indicator,standby),[X,Z]=area.at(reader,4.22);
    light.position.set(X,ground(X,Z)+1.11,Z);light.rotation.y=yaw;root.add(light);
    const cycle=49,offset=side===-1?18:9;
    const stops=[
      [0,...area.at(u+.16,-11.8)],[6,...area.at(u,-6.5)],[10,...area.at(u,-3.28),yaw,'排队'],
      [14,...area.at(u,-3.28)],[20,...area.at(u,2.68),yaw,'扫码'],
      [23,...area.at(u,2.68)],[29,...area.at(u,7.59)],[37,...area.at(u*.47,15.5)],
      [43,...area.at(u*.40,23.5),yaw],[cycle,...area.at(u*.40,23.5)],
    ];
    const people=[actor(ctx,root,side===1?1:0),actor(ctx,root,side===1?2:3)];
    for(const [i,person] of people.entries())person.group.name=label+' · 入园游客 '+(side===1?i+3:i+1);
    const child=actor(ctx,root,side===1?3:1,true);child.group.name=label+' · 随家长入园';
    child.group.scale.setScalar(side===1?.73:.68);
    lanes.push({u,v,gate,light,people,child,stops,cycle,offset,open:0,sounded:false});
  }
  const out=actor(ctx,root,3);
  out.group.name=label+' · 离园游客';
  const leave=[
    [0,...area.at(-3.14,14.3)],[4,...area.at(-4.20,9.1)],[16,...area.at(-4.20,-4.25)],[22,...area.at(-4.27,-9.22)],
    [28,...area.at(-4.50,-14.22)],[40,...area.at(-4.50,-14.22)],
  ];
  k.finish();
  const lights=[{x:cx,y:eaves-.04,z:cz,kind:'path'}];
  return {root,lights,update(p,t){
    const distance=Math.hypot(p.x-cx,p.z-cz);
    const near=!p.overview&&distance<105;
    const [pu,pv]=area.offsets(p.x,p.z);
    for(const lane of lanes){
      const {u,v,gate,light,people,child,stops,cycle,offset}=lane;
      let clear=false;
      for(const [i,person] of people.entries()){
        const phase=(t+offset+i*18)%cycle,pose=visitAt(stops,phase);
        person.group.visible=near&&phase<41.8;
        if(person.group.visible){
          walk(person,t,pose.x,ground(pose.x,pose.z)+.090,pose.z,pose.yaw,pose.moving?.68:0);
          person.group.userData.activity=pose.activity??(phase>24?'入园':'进场');
          if(pose.activity==='扫码'){
            person.rig.armR.rotation.x=-.67;person.rig.forearmR.rotation.x=-.74;
            person.rig.head.rotation.x=.21;
          }
          clear||=phase>22.5&&phase<26.9;
        }
        if(i===0){
          child.group.visible=person.group.visible&&phase>1.3&&phase<40;
          if(child.group.visible){
            const {x,z,yaw,moving}=visitAt(stops,phase-.83),X=x+Math.cos(yaw)*.27,Z=z-Math.sin(yaw)*.27;
            walk(child,t,X,ground(X,Z)+.084,Z,yaw,moving?.73:0);
          }
        }
      }
      const player=near&&p.outside&&!p.driving&&!p.cycling&&Math.abs(pu-u)<.78&&Math.abs(pv-v)<1.35;
      const opening=near&&(clear||player),dt=Math.min(.12,Math.max(0,t-(lane.last??t)));lane.last=t;
      lane.open+=((opening?1:0)-lane.open)*clamp(dt*9);
      gate.rotation.y=yaw+lane.open*1.48;
      light.material=opening?ready:standby;
      if(opening&&!lane.sounded&&distance<8.5)audio().playGateScan();
      lane.sounded=opening;
    }
    const s=(t+12)%40,pose=visitAt(leave,s);
    out.group.visible=near&&s<27.5;
    if(out.group.visible)walk(out,t,pose.x,ground(pose.x,pose.z)+.087,pose.z,pose.yaw,pose.moving?.74:0);
    root.userData.open=lanes.map(l=>l.open);
  }};
}
