import {characterReach} from '../characters/characters.js';
import {actor,rollingCase,walk} from '../gameplay/daily-life.js';
import {interiorContact,interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {landmarkKit} from '../landmarks/landmark-kit.js';

const front=19.72,back=22.63,halfWidth=1.37,doorHalf=.88;
const levels=[-7,-13];
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{const f=clamp(t);return f*f*(3-2*f);};
const lerp=(a,b,t)=>a+(b-a)*t;

export function stationSlabAroundLift(box,left,right,y,height,width,color){
  for(const [a,b,z,depth] of [[left,front,0,width],[back,right,0,width],
    [front,back,(width/2+halfWidth)/2,width/2-halfWidth],
    [front,back,-(width/2+halfWidth)/2,width/2-halfWidth]]){
    box((a+b)/2,y,z,b-a,height,depth,color);
  }
}

function floorDisplay(label,next,moving,open){
  return (g,w,h)=>{
    g.fillStyle='#162828';g.fillRect(0,0,w,h);
    g.fillStyle=moving?'#f6c270':'#a9e3c0';
    g.font=`700 ${Math.round(h*.43)}px sans-serif`;g.textBaseline='middle';
    g.textAlign='left';g.fillText(label,w*.09,h*.41,w*.76);
    g.font=`600 ${Math.round(h*.19)}px sans-serif`;
    g.fillText(moving?(next===1?'▼ 下行':'▲ 上行'):open?'门已开启':'无障碍电梯',w*.10,h*.77,w*.80);
  };
}

function landingSign(g,w,h,label){
  g.fillStyle='#284446';g.fillRect(0,0,w,h);
  g.fillStyle='#e8d58a';g.fillRect(0,h*.92,w,h*.08);
  g.fillStyle='#f8f6e6';g.font=`700 ${Math.round(h*.36)}px sans-serif`;g.textBaseline='middle';
  g.fillText('无障碍电梯',w*.07,h*.33,w*.68);
  g.font=`500 ${Math.round(h*.20)}px sans-serif`;g.fillText(label,w*.07,h*.71,w*.70);
  const x=w*.86,y=h*.49;
  g.strokeStyle='#e8d58a';g.lineWidth=h*.053;g.lineCap='round';g.lineJoin='round';
  g.beginPath();g.arc(x-h*.05,y+h*.075,h*.186,-Math.PI*.41,Math.PI*1.25);g.stroke();
  g.beginPath();g.moveTo(x-h*.045,y-h*.172);g.lineTo(x-h*.027,y+h*.013);g.lineTo(x+h*.138,y+h*.013);
  g.lineTo(x+h*.215,y+h*.154);g.lineTo(x+h*.282,y+h*.154);g.stroke();
  g.fillStyle='#e8d58a';g.beginPath();g.arc(x-h*.047,y-h*.262,h*.059,0,2*Math.PI);g.fill();
}

export function stationLift(T,materials,parent,makePerson,chime){
  const root=new T.Group();root.name='无障碍电梯 · 站厅至站台';parent.add(root);
  const cabin=new T.Group();cabin.name='无障碍电梯 · 移动轿厢';root.add(cabin);
  const steel=interiorFinish(T,'steel'),powder=interiorFinish(T,'powderCoat');
  const tactile=interiorFinish(T,'tactile'),deck=interiorFinish(T,'rubberDeck'),shade=interiorContact(T),light=interiorLight(T);
  const buttonOn=new T.MeshBasicMaterial({color:0xf2d18b,toneMapped:false});
  const buttonOff=new T.MeshBasicMaterial({color:0x708b86,toneMapped:false});
  const doorsMaterial=interiorFinish(T,'steel',0xb6c8c5);
  const center=(front+back)/2,depth=back-front;
  const shaft=landmarkKit(T,materials,root,()=>0);
  const car=landmarkKit(T,materials,cabin,()=>0);
  const doorHeight=2.12;
  let floorLabels=['B1','B2'];
  const floorName=index=>floorLabels[index]+(index===0?' 站厅':' 站台');
  const drawLanding=(g,w,h)=>landingSign(g,w,h,floorName(0)+'  ·  '+floorName(1));
  const landingSigns=[];

  // The shaft fits the same opening through the platform ceiling and the concourse floor.
  for(const s of [-1,1])shaft.finishBox(powder,center,-8.60,s*(halfWidth-.057),depth,8.90,.113,'#879795');
  shaft.finishBox(powder,back-.056,-8.60,0,.112,8.90,2*halfWidth,'#859492');
  shaft.box(center,-4.14,0,depth,.16,halfWidth*2,'#52696a');

  car.finishBox(deck,center,-.049,0,depth-.16,.10,2.48,'#5b696a');
  car.box(center,2.29,0,depth-.16,.13,2.48,'#d3e0d9');
  car.finishBox(steel,back-.148,1.13,0,.10,2.27,2.48,'#bfcecb');
  for(const side of [-1,1]){
    car.finishBox(steel,center,1.13,side*1.205,depth-.16,2.27,.075,'#b9cbc8');
    car.box(center,2.206,side*.77,2.14,.035,.153,'#879e99');
    car.finishBox(light,center,2.180,side*.77,2.05,.012,.105,'#fff6dd');
    car.rod(front+.48,.90,side*1.141,back-.35,.90,side*1.141,.042,'#6d8585');
    car.box(center,.13,side*1.160,depth-.28,.177,.025,'#455e5d');
    car.box(center,1.137,side*1.164,.011,2.205,.009,'#879b98');
    for(const x of [front+.56,back-.44])car.box(x,.90,side*1.17,.066,.083,.078,'#47666a');
    car.finishBox(powder,front+.15,1.07,side*1.064,.10,doorHeight,.28,'#668383');
  }
  car.rod(back-.213,.90,-1.04,back-.213,.90,1.04,.040,'#688484');
  car.finishBox(powder,back-.201,1.28,.827,.018,.57,.26,'#32544e');
  function carButtons(g,w,h){
    g.fillStyle='#254543';g.fillRect(0,0,w,h);g.font=`700 ${h*.22}px sans-serif`;g.fillStyle='#eee4bd';
    g.fillText(floorLabels[0],w*.24,h*.35);g.fillText(floorLabels[1],w*.24,h*.71);
    g.fillStyle='#f9e2aa';g.fillRect(w*.10,h*.20,w*.08,h*.16);g.fillRect(w*.10,h*.58,w*.08,h*.16);
  }
  const cabinButtons=car.face(back-.214,1.28,.827,.215,.46,carButtons,-Math.PI/2,true,128);
  landingSigns.push(car.face(back-.213,1.48,-.27,1.12,.33,drawLanding,-Math.PI/2,true,512));
  car.finish();

  function leaves(group,y,x){
    return [-1,1].flatMap(side=>[0,1].map(index=>{
      const panel=new T.Mesh(materials.unit,doorsMaterial);panel.name='电梯 · 滑动门';
      const closed=doorHalf*(.25+.50*index);
      panel.position.set(x+index*.044,y+doorHeight/2,side*closed);panel.scale.set(.039,doorHeight,doorHalf*.5-.006);
      panel.receiveShadow=true;group.add(panel);return {panel,side,closed};
    }));
  }
  const carDoors=leaves(cabin,0,front+.107);
  const panels=levels.map((y,index)=>{
    const guideX=front-2.86,guideY=y+2.59;
    shaft.finishBox(powder,guideX,guideY,0,.121,.378,1.98,'#385c5d');
    landingSigns.push(shaft.face(guideX-.065,guideY,0,1.93,.335,drawLanding,-Math.PI/2,true,768));
    for(const z of [-.78,.78])shaft.box(guideX,y+2.93,z,.055,.36,.053,'#6e8584');
    for(const s of [-1,1]){
      shaft.finishBox(steel,front-.008,y+1.12,s*1.126,.21,2.25,.483,'#8ba19d');
      shaft.finishBox(powder,front-.120,y+1.09,s*.923,.037,2.18,.099,'#405c5a');
    }
    shaft.finishBox(powder,front-.115,y+2.22,0,.204,.23,2.78,'#41635f');
    // A flush threshold and a tactile strip mark the accessible route.
    shaft.finishBox(steel,front-.017,y+.016,0,.28,.032,1.84,'#b3c2be');
    for(const dx of [-.080,0,.080])shaft.box(front+dx,y+.036,0,.017,.006,1.83,'#5a706e');
    shaft.finishBox(tactile,front-.43,y+.012,0,.40,.023,1.77,'#d3ad60');
    shaft.finishBox(tactile,front-1.35,y+.012,0,1.44,.023,.247,'#cba85b');
    shaft.plant(shade,front-.205,y+.015,0,.38,2.61,1,'#ffffff',0,-Math.PI/2);
    landingSigns.push(shaft.face(front-.224,y+2.22,0,1.98,.221,drawLanding,-Math.PI/2,true,1152));
    shaft.finishBox(powder,front-.105,y+1.10,-1.165,.057,.44,.249,'#365a58');
    const lamp=new T.Mesh(materials.unit,buttonOff);lamp.name='电梯 · 呼梯灯';
    lamp.position.set(front-.141,y+1.105,-1.166);lamp.scale.set(.017,.072,.103);root.add(lamp);
    const display=shaft.face(front-.126,y+1.77,1.135,.398,.247,floorDisplay(floorName(index),index,false,false),-Math.PI/2,true,256);
    shaft.face(front-.142,y+.949,-1.166,.171,.093,(g,w,h)=>{
      g.fillStyle='#365a58';g.fillRect(0,0,w,h);g.fillStyle='#dfe8dc';g.font=`700 ${h*.59}px sans-serif`;
      g.textAlign='center';g.textBaseline='middle';g.fillText(index===0?'▼':'▲',w*.50,h*.52);
    },-Math.PI/2,true,128);
    return {doors:leaves(root,y,front),lamp,display};
  });
  shaft.finish();

  const guest=actor({seated:makePerson},root,2);
  guest.group.name='电梯 · 带行李乘客';
  const caseRoot=new T.Group(),caseKit=landmarkKit(T,materials,caseRoot,()=>0),holdCase=characterReach(T),handle=new T.Vector3();
  rollingCase(caseKit,'#566f83');caseKit.finish();root.add(caseRoot);caseRoot.name='乘客 · 拉杆箱';
  let from=0,to=0,phase='closed',clock=0,opened=0,y=levels[0],requested=null;
  let walkState='waiting',guestLevel=0,guestTime=0,nextGuest=18,displayKey='',playerInside=false;

  const landing=y0=>levels.findIndex(floor=>Math.abs(floor-y0)<.14);
  const inside=(x,z)=>x>front+.13&&x<back-.095&&Math.abs(z)<halfWidth-.082;
  const lobby=(x,z)=>x>=front-1.76&&x<=front+.13&&Math.abs(z)<1.49;
  function change(state){phase=state;clock=0;}
  function call(level){
    if(phase==='closing'&&level===from){to=from;change('opening');clock=opened*.64;return;}
    if(phase==='moving'||phase==='closing'){if(to!==level)requested=level;return;}
    if(level===from){if(phase==='closed')change('opening');return;}
    to=level;change(opened>0?'closing':'moving');
  }
  function poseDoors(doors,open){
    for(const {panel,side,closed} of doors)panel.position.z=side*lerp(closed,doorHalf*1.26,open);
  }
  function prompt(x,y0,z){
    if(inside(x,z)&&Math.abs(y-y0)<.16){
      return phase==='open'?(x>front+.39?`前往 ${floorName(1-from)} F`:'请进入轿厢'):
        phase==='opening'?'电梯开门中':phase==='closing'?'电梯关门中':'电梯运行中';
    }
    const level=landing(y0);
    if(level<0||!lobby(x,z))return '';
    return from===level&&phase==='open'?'进入轿厢':requested===level||to===level&&phase==='moving'?'等待电梯':'呼叫电梯 F';
  }
  function interact(x,y0,z){
    if(!prompt(x,y0,z))return false;
    if(inside(x,z)){
      if(phase==='open'&&x>front+.39)call(1-from);
    }else if(!(from===landing(y0)&&phase==='open'))call(landing(y0));
    return true;
  }

  function animateGuest(time,dt,x,y0,z){
    const close=Math.hypot(x-front,z)<10&&Math.abs(y-y0)<6.4;
    if(walkState==='waiting'&&time>=nextGuest&&close){
      guestLevel=Math.max(0,landing(y0));walkState='approach';guestTime=0;
    }
    const active=walkState!=='waiting';
    guest.group.visible=caseRoot.visible=active;
    if(!active)return;
    guestTime+=dt;
    const waitingX=front-1.32,seatX=front+1.37,lane=.55;
    let gx=waitingX,gy=levels[guestLevel],dir=Math.PI/2,pace=0;
    if(walkState==='approach'){
      gx=lerp(waitingX-1.90,waitingX,ease(guestTime/1.85));pace=.72;
      if(guestTime>=1.85){walkState='queue';guestTime=0;}
    }else if(walkState==='queue'){
      if(phase==='open'&&from===guestLevel){walkState='enter';guestTime=0;}
      else if(!playerInside&&(phase==='closed'||phase==='open'&&clock>2.5))call(guestLevel);
    }else if(walkState==='enter'){
      const f=ease(guestTime/2.06);gx=lerp(waitingX,seatX,f);gy=y;pace=.68;
      if(f===1){walkState='ride';guestTime=0;}
    }else if(walkState==='ride'){
      gx=seatX;gy=y;dir=-Math.PI/2;
      if(phase==='open'&&from!==guestLevel){walkState='leave';guestTime=0;guestLevel=from;}
      else if(guestTime>1.65&&phase==='open'&&!playerInside)call(1-guestLevel);
    }else{
      const f=ease(guestTime/2.25);gx=lerp(seatX,front-2.64,f);dir=-Math.PI/2;pace=.73;
      if(f===1){walkState='waiting';nextGuest=time+27;}
    }
    walk(guest,time,gx,gy,lane,dir,pace);
    const sign=dir>0?1:-1;
    caseRoot.position.set(gx-sign*.39,gy,lane-.37);caseRoot.rotation.y=dir;
    holdCase(guest.rig,sign>0?'R':'L',caseRoot.localToWorld(handle.set(0,.854,-.094)));
  }
  function tick(time,dt,enabled,x,y0,z){
    root.visible=enabled;
    if(!enabled)return y0;
    clock+=dt;
    playerInside=inside(x,z)&&Math.abs(y0-y)<.30;
    if(phase==='closed'&&requested!==null){const next=requested;requested=null;call(next);}
    if(phase==='opening'){
      opened=ease(clock/.64);
      if(clock>=.64)change('open');
    }else if(phase==='closing'){
      const doorway=Math.abs(x-front)<.37&&Math.abs(z)<doorHalf+.08&&Math.abs(y0-y)<.24;
      if(doorway||walkState==='enter'||walkState==='leave'){
        requested=to;to=from;change('opening');clock=opened*.64;
      }else{
        opened=1-ease(clock/.66);
        if(clock>=.66)change('moving');
      }
    }else if(phase==='moving'){
      y=lerp(levels[from],levels[to],ease(clock/3.65));
      if(clock>=3.65){
        from=to;change('opening');if(requested===from)requested=null;
        if(Math.abs(x-front)<6&&Math.abs(z)<4)chime();
      }
    }else if(phase==='open'&&clock>4.8&&!playerInside&&walkState!=='enter'&&walkState!=='ride'&&walkState!=='leave'){
      if(requested!==null&&requested!==from){const next=requested;requested=null;call(next);}
      else{requested=null;to=from;change('closing');}
    }
    if(phase==='moving'&&from===to)change('closed');
    cabin.position.y=y;
    poseDoors(carDoors,opened);
    for(const [index,panel] of panels.entries()){
      poseDoors(panel.doors,index===from&&phase!=='moving'?opened:0);
      panel.lamp.material=to===index&&phase!=='closed'||requested===index?buttonOn:buttonOff;
    }
    const stamp=`${from}/${to}/${phase}`;
    if(displayKey!==stamp){
      displayKey=stamp;
      const moving=phase==='moving';
      for(const panel of panels)panel.display(floorDisplay(floorName(moving?to:from),to,moving,phase==='open'));
    }
    animateGuest(time,dt,x,y0,z);
    return playerInside?y:y0;
  }
  return {root,tick,prompt,interact,aboard:(x,y0,z)=>inside(x,z)&&Math.abs(y0-y)<.24,
    setFloors(floors){
      if(floors[0]===floorLabels[0]&&floors[1]===floorLabels[1])return;
      floorLabels=floors;displayKey='';cabinButtons(carButtons);
      for(const repaint of landingSigns)repaint(drawLanding);
    },
    reset(){from=0;to=0;change('closed');opened=0;y=levels[0];requested=null;walkState='waiting';nextGuest=18;},
    // undefined falls through to the concourse or platform; null is a solid wall or a locked door.
    floorAt(x,z,oldX,oldZ,y0){
      const overlaps=x>front-.03&&x<back+.10&&Math.abs(z)<halfWidth+.11;
      const open=phase==='open'&&opened>.96&&Math.abs(y0-y)<.16;
      if(!overlaps)return inside(oldX,oldZ)&&!(open&&x<front&&Math.abs(z)<doorHalf-.09)?null:undefined;
      const aboard=inside(oldX,oldZ)&&Math.abs(y0-y)<.22;
      if(x>back-.23||Math.abs(z)>halfWidth-.19)return null;
      if(aboard&&x>front+.21)return y;
      return open&&Math.abs(z)<doorHalf-.09?y:null;
    },
  };
}
