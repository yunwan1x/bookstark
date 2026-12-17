import {stationSecurity} from './station-security.js';
import {advanceGait,characterReach} from '../characters/characters.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {interiorContact,interiorFinish} from '../buildings/interior-finishes.js';

const floor=-7;
const clamp=(n)=>Math.max(0,Math.min(1,n));
const ramp=(a,b,t)=>{const f=clamp((t-a)/(b-a));return f*f*(3-2*f);};

export function stationHall(T,materials,parent,makePerson,beep,addBarrier){
  const root=new T.Group();root.name='B1 闸机与候车队列';parent.add(root);
  let floorLabel='B1';
  const floorSigns=[];
  const gateSign=label=>printBoard({tag:floorLabel+'  ·  站厅',title:label,sub:'进站先安检，再验票 · 游戏示意',color:'#365d59'});
  const k=landmarkKit(T,materials,root,()=>floor,addBarrier);
  const steel=interiorFinish(T,'steel'),shade=interiorContact(T);
  const wingSteel=interiorFinish(T,'steel',0x62928f);
  const screen=new T.MeshBasicMaterial({color:0x91e4ba,toneMapped:false});
  const accept=new T.MeshBasicMaterial({color:0x9fe4ac,toneMapped:false});
  const waiting=new T.MeshBasicMaterial({color:0xc28264,toneMapped:false});
  const pane=new T.BoxGeometry(.036,.57,.38);
  const reader=new T.BoxGeometry(.14,.015,.22);
  const hand=characterReach(T),target=new T.Vector3();
  const handset=new T.BoxGeometry(.068,.129,.015),phoneBody=new T.MeshStandardMaterial({color:0x374044,roughness:.52});
  const display=new T.PlaneGeometry(.063,.118);
  const canvas=document.createElement('canvas');canvas.width=32;canvas.height=60;
  const g=canvas.getContext('2d');g.fillStyle='#dbf0e8';g.fillRect(0,0,32,60);
  g.fillStyle='#447b63';g.fillRect(0,0,32,13);g.fillStyle='#324942';
  for(let y=0;y<10;y++)for(let x=0;x<10;x++)if((x*17+y*29+x*y*7)%11<5)g.fillRect(6+x*2,21+y*2,2,2);
  const phoneScreen=new T.MeshBasicMaterial({map:new T.CanvasTexture(canvas),toneMapped:false});

  function rider(style,label,bag){
    const actor=makePerson(style);
    actor.group.name=label;actor.group.visible=false;root.add(actor.group);
    if(bag){
      const shoulder=landmarkKit(T,materials,actor.rig.torso,()=>0);
      shoulder.ball(.005,.339,-.135,.34,.41,.21,'#4b5d61');
      shoulder.box(.004,.292,-.239,.264,.14,.032,'#5a6b69');
      for(const x of [-.113,.113])shoulder.box(x,.42,.108,.037,.217,.021,'#4c5b58');
      shoulder.finish();
    }
    const phone=new T.Mesh(handset,phoneBody),face=new T.Mesh(display,phoneScreen);
    face.position.z=.009;phone.add(face);
    phone.name='乘客乘车码';phone.position.set(.01,-.238,.028);phone.rotation.x=-.32;
    phone.visible=false;actor.rig.forearmR.add(phone);
    return {...actor,phone,gait:{}};
  }

  // Each bank leaves a wide concourse bypass and keeps the stair approaches clear.
  const lanes=[];
  for(const [bank,[x,z,sign]] of [[-9.85,1.82,1],[14.1,-1.88,-1]].entries()){
    for(const delta of [-1.30,0,1.30]){
      const Z=z+delta;
      k.finishBox(steel,x,.484,Z,1.57,.96,.31,'#9eaba7');
      k.plant(shade,x,.012,Z,1.84,.56,1,'#ffffff',0,-Math.PI/2);
      k.finishBox(steel,x,.978,Z,1.56,.049,.36,'#d1d5cc');
      k.box(x+sign*.36,.80,Z,1.03,.16,.319,'#536a66');
      k.box(x-sign*.751,.63,Z,.095,.27,.21,'#355d59');
      k.box(x-sign*.76,.642,Z,.103,.106,.102,'#8aceab');
      k.box(x,.119,Z,1.52,.18,.35,'#5c6d66');
      k.solid(x,Z,.77,.157,.99);
    }
    const label=bank?'东侧闸机':'西侧闸机';
    k.box(x,.98,z+sign*2.03,.14,1.96,.115,'#7a8a7e');
    const repaint=k.face(x-sign*.03,2.21,z+sign*2.03,1.62,.50,gateSign(label),-sign*Math.PI/2,true,256);
    floorSigns.push({label,repaint});
    for(const [i,offset] of [-.65,.65].entries()){
      const dir=i===bank?sign:-sign,Z=z+offset;
      const slots=[-1,1].map(side=>{
        const gate=new T.Mesh(pane,wingSteel);gate.name=label+' · 闸翼';gate.position.set(x,floor+.66,Z+side*.31);root.add(gate);
        return {gate,side};
      });
      const panel=new T.Mesh(reader,screen);panel.name=label+' · 读卡屏';
      panel.position.set(x-dir*.52,floor+1.015,Z-dir*.45);root.add(panel);
      const tip=new T.Mesh(reader,waiting);tip.scale.set(.68,.78,.66);tip.position.set(x-dir*.65,floor+1.019,Z-dir*.46);root.add(tip);
      for(let n=0;n<3;n++){
        const X=x-dir*(1.4+n*.94);
        k.box(X,.009,Z,.57,.015,.095,'#98af9c');
        k.box(X+dir*.17,.010,Z-.15,.081,.017,.37,'#98af9c',dir*.70);
      }
      k.box(x,.011,Z,1.61,.018,1.01,'#9aa89a');
      lanes.push({x,z:Z,dir,slots,tip,hold:0,open:0,last:-1,
        doing:rider((bank+i*3)%4,'站厅 · 刷码乘客',true),
        queued:rider((bank+i+2)%4,'站厅 · 排队乘客',i===0),offset:bank*6.14+i*3.72});
    }
    for(const delta of [-2.07,2.07]){
      const Z=z+delta;
      for(const dx of [-.72,1.37])k.cyl(x+dx, .53,Z,.054,1.04,.054,'#798e8a');
      k.rod(x-.72,.86,Z,x+1.37,.86,Z,.034,'#879c96');
      k.box(x+.30,.64,Z,2.05,.061,.06,'#91a39a');
    }
  }
  k.finish();
  // One reusable model in the reused scene. Only verified game layouts opt in.
  let securityEnabled=false;
  const security=stationSecurity(T,materials,root,(x,z,hw,hd,h)=>addBarrier(x,z,hw,hd,h,()=>securityEnabled));
  security.visible=false;

  function body(actor,t,x,z,heading,moving,scan,lane){
    actor.group.visible=true;actor.group.position.set(x,floor+.013,z);actor.group.rotation.y=heading;
    actor.pose(advanceGait(actor.gait,t,x,z,moving));
    actor.phone.visible=scan;
    if(scan){
      const scanX=lane.x-lane.dir*.54;
      target.set(scanX,floor+1.086,lane.z-lane.dir*.40);
      hand(actor.rig,'R',target);
      actor.rig.head.rotation.x=.24;
      actor.rig.head.rotation.y=.28;
    }
  }
  let previousTime=0;
  function update(time,x,y,z,visible){
    root.visible=visible&&Math.abs(y-floor)<2.8;
    if(!root.visible)return;
    if(time<previousTime)for(const lane of lanes){lane.last=-1;lane.hold=0;lane.open=0;}
    const dt=Math.max(0,Math.min(.12,time-previousTime));
    previousTime=time;
    const localTime=time%240;
    for(const lane of lanes){
      const {doing,queued,dir}=lane;
      const phase=(localTime+lane.offset)%15;
      const near=Math.abs(x-lane.x)<21&&Math.abs(z-lane.z)<6.4;
      const scanning=phase>=4.1&&phase<5.10;
      const paid=phase>=4.78&&phase<7.34;
      const approaching=Math.abs(y-floor)<.35&&Math.abs(x-lane.x)<1.27&&Math.abs(z-lane.z)<.42;
      if(approaching){
        if(time>lane.hold&&!paid)beep();
        lane.hold=time+.72;
      }
      const goal=Math.max(ramp(4.77,5.23,phase)*(1-ramp(7.14,7.68,phase)),time<lane.hold?1:0);
      lane.open+=(goal-lane.open)*(1-Math.exp(-dt*(goal>lane.open?17:10)));
      const open=lane.open;
      for(const {gate,side} of lane.slots){
        gate.position.z=lane.z+side*(.32+.21*open);
        gate.rotation.y=side*Math.PI/2*open;
        gate.scale.z=1-.52*open;
      }
      lane.tip.material=paid||time<lane.hold?accept:waiting;
      const current=Math.floor(time/240)*16+Math.floor((localTime+lane.offset)/15);
      if(paid&&near&&Math.hypot(x-lane.x,z-lane.z)<6&&lane.last!==current){
        beep();lane.last=current;
      }
      doing.group.visible=near&&phase<12.8;
      queued.group.visible=near&&phase>=1.1&&phase<14.6;
      if(doing.group.visible){
        const before=-4.95+4.06*ramp(0,4.08,phase);
        const after=-.89+5.09*ramp(5.06,9.87,phase);
        const move=phase<4.10||phase>=5.10&&phase<10.0||phase>=10.5;
        const exitTurn=ramp(8.4,9.5,phase),stepAway=ramp(9,12.6,phase);
        const X=lane.x+dir*(phase<4.1?before:after),Z=lane.z+stepAway*dir*2.15-dir*.065*(ramp(4.05,4.24,phase)-ramp(5.06,5.25,phase));
        const heading=dir*Math.PI/2*(1-exitTurn);
        body(doing,time,X,Z,heading,move?.79:0,scanning,lane);
      }
      if(queued.group.visible){
        const advance=ramp(6.25,8.82,phase);
        body(queued,time,lane.x-dir*(3.05-advance*1.68),lane.z+dir*.10,
          dir*Math.PI/2,advance>0&&advance<1?.65:0,false,lane);
      }
    }
  }
  return {update,setSecurity(enabled){securityEnabled=security.visible=!!enabled;},setFloor(next){
    if(floorLabel===next)return;
    floorLabel=next;root.name=next+' 闸机与候车队列';
    for(const {label,repaint} of floorSigns)repaint(gateSign(label));
  }};
}
