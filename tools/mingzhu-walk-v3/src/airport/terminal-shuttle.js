// Local to the fictional T2. Never register these stops as public metro lines.
export const shuttleStops=Object.freeze(['折返月台','T2 B2'].map(name=>Object.freeze({name})));
// A fictional express tunnel, not a survey. Length from the straight chord
// between the game's T2 rail and Qinghai Rd transfer; running time compressed.
const travel=1044,run=36,period=run+9;
export function startShuttle(side){
 if(side!==0&&side!==1)throw new RangeError('shuttle endpoint');
 return {t:side*period,at:side,leg:-1,seat:false,lock:0,done:false};
}
export function shuttleView(s){
 const leg=Math.floor(s.t/period),station=leg%2,next=1-station,direction=next-station,t=s.t%period;
 const phase=t<1?'wait':t<2?'opening':t<8?'open':t<9?'closing':'moving';
 const moving=phase==='moving',open=phase==='open';
 const door=Math.max(0,Math.min(t-1,1,9-t)),progress=moving?(t-9)/run:0;
 const position=station+direction*progress*progress*(3-2*progress);
 const aboard=s.at===-1,free=!s.done&&!s.lock;
 return {phase,door,position,aboard,station,next,direction,moving,progress,arrived:open&&aboard&&leg>s.leg,
  board:free&&open&&s.at===station,alight:free&&open&&aboard&&!s.seat,exit:free&&!aboard};
}
// Numeric = active simulation dt (s). For actions, ready means a fresh press,
// within reach and with a validated destination, never an auto-trigger.
export function shuttleStep(s,op,ready=false){
 if(s.done)return s;
 if(typeof op==='number')return op>0&&op<=.25?{...s,t:s.t+op,lock:Math.max(0,s.lock-op)}:s;
 if(ready!==true||s.lock)return s;
 const v=shuttleView(s);
 if(op==='exit'&&v.exit)return {...s,done:true};
 if(op==='board'&&v.board)return {...s,at:-1,leg:Math.floor(s.t/period),lock:.35};
 if(op==='alight'&&v.alight)return {...s,at:v.station,lock:.35};
 if(v.aboard&&op===(s.seat?'stand':'sit'))return {...s,seat:!s.seat,lock:.35};
 return s;
}

// Two local stopping points on one continuous track. These are NOT subway station coordinates.
const pi=Math.PI,rail=21.82,base=-105,farZ=base-travel,far=[8,farZ-13,20,farZ+13];
const stopZ=side=>base-travel*(1-side);

// Independent road-facing kiosk south of the existing game portal. +s is
// south along the same sidewalk. Only this real metro portal may enter Line 1.
export function shuttleLanding([x,z,yaw]){
 const sn=Math.sin(yaw),cs=Math.cos(yaw),X=x+cs*22,Z=z-sn*22;
 const door={kind:'hubAir',key:'airportT2Shuttle',name:'游戏短驳 · 骆岗站外电梯',
  shuttle:true,x:X,z:Z,curb:0,exitYaw:yaw+pi};
 function near(x,z,y){
  const u=x-X,v=z-Z,d=u*sn+v*cs;
  return Math.abs(y)<.6&&d>.65&&d<2.66&&Math.abs(u*cs-v*sn)<1.47;
 }
 return {door,near,pose:[X,Z,yaw]};
}
const names=shuttleStops.map(s=>s.name);
export function createTerminalShuttle(fromStreet=false,leave){
 // First sight of either platform: inbound, 13 seconds to opening.
 let s={...startShuttle(fromStreet?0:1),t:period*(fromStreet?2:1)-11},model;
 const atLift=p=>leave&&s.at===0&&p.y===-13&&p.x>=8.72&&p.x<10.42&&Math.abs(p.z-farZ)<=1.24;
 const atGate=p=>p.y===-13&&p.x>=17.6&&p.x<=19.28&&Math.abs(p.z-stopZ(s.at))<=1.18;
 const openIn=()=>Math.ceil((s.at*period+2-s.t%(period*2)+period*2)%(period*2));
 const waitText=()=>shuttleView(s).phase==='open'&&shuttleView(s).station===s.at?'已开门':openIn()+' 秒后开门';
 function free(x,z){
  return x>=far[0]+.72&&x<=far[2]-.72&&z>=far[1]+.55&&z<=far[3]-.55?-13:null;
 }
 function hint(p){
  const q=shuttleView(s);
  if(q.aboard){
   if(s.seat)return '起身';
   if(q.alight)return '下车 · '+names[q.station];
   if(q.moving&&!s.lock)return '坐下';
   return '';
  }
  if(atLift(p))return '乘电梯 · 青海路地面，步行换乘 1 号线';
  if(atGate(p))return q.board?'上车 · '+names[q.next]:'候车 · '+waitText();
 }
 function use(w,toast){
  const p=w.p,q=shuttleView(s);
  if(s.done)return true;
  if(atLift(p)){
   if(q.exit){
    if(leave())s=shuttleStep(s,'exit',true);
    else toast('地面出口暂不可用','请稍后重试，或在本月台返回 T2');
   }
   return true;
  }
  if(!q.aboard&&!atGate(p))return s.at===0;
  if(s.lock)return true;
  if(!q.aboard&&!q.board){toast('短驳 · '+waitText(),'车门完全打开后按 F 上车');return true;}
  const op=q.aboard?(s.seat?'stand':q.alight?'alight':q.moving?'sit':null):'board';
  if(!op)return true;
  const after=shuttleStep(s,op,true);
  if(after===s)return true;
  s=after;
  const z=stopZ(q.position);
  if(op==='board'){
   w.place(rail,z,q.direction<0?pi-.19:.19,0,-13);
   toast('下一站  '+names[q.next],'游戏短驳 · 到站开门后按 F 下车');
  }else if(op==='alight'){
   w.place(18.9,z,-pi/2,0,-13);
   toast(names[q.station],q.station?'向前走到中间，再左转乘电梯':'前方电梯到青海路 · 站外步行换乘');
  }else if(op==='sit')w.place(rail+1.05,z-2.4,-pi/2,0,-13,true);
  else w.place(rail,z,-pi/2,0,-13);
  return true;
 }
 function update(w,keys,dt,toast,chime){
  const p=w.p,last=shuttleView(s);
  s=shuttleStep(s,dt);
  const q=shuttleView(s);
  if(q.aboard){
   p.z=stopZ(q.position)-(s.seat?2.4:0);
   p.yaw+=dt*1.75*(+(keys.has('KeyQ')||keys.has('ArrowLeft'))-+(keys.has('KeyE')||keys.has('ArrowRight')));
  }else w.step(keys,dt);
  if(q.phase==='open'&&last.phase!=='open'&&(q.aboard||s.at===q.station)){
   chime();
   if(q.aboard)toast('到达  '+names[q.station],s.seat?'按 F 起身，再按 F 下车':'车门已开 · 按 F 下车');
   else toast('短驳已到站','白色车门处按 F 上车 · 游戏专线 · 非地铁');
  }
  model?.(q);
 }
 function mode(){
  const q=shuttleView(s);
  if(!q.aboard)return names[s.at]+' · '+waitText();
  if(q.moving)return '短驳 → '+names[q.next]+' '+Math.floor(q.progress*100)+'%';
  return names[q.station]+' · '+({wait:'已停稳',opening:'开门中',open:'车门已开',closing:'关门中'})[q.phase];
 }
 function detail(){
  if(s.at===-1)return '游戏短驳 · '+mode();
  return s.at===0?'对面电梯到青海路 · 站外步行换乘':'中央电梯上 B1 · 金线处乘游戏短驳';
 }
 function drawMap(g,p,map){
  if(s.at===-1){
   const q=shuttleView(s);
   g.fillStyle='#123646';g.fillRect(0,0,196,196);
   g.fillStyle='#fff';g.font='bold 13px sans-serif';g.textAlign='center';
   g.fillText('游戏短驳 · 站外换乘',98,23);
   g.fillStyle='#73dfd4';g.fillRect(34,49,3,100);
   for(const i of [0,1]){
    g.fillStyle='#fff';g.fillText(names[i],108,54+100*i);g.fillRect(30,44+100*i,11,11);
   }
   g.fillStyle='#ffcb6d';g.beginPath();g.arc(35,49+100*q.position,8,0,2*pi);g.fill();
   g.fillText(q.moving?Math.floor(q.progress*100)+'%':'停靠',105,105);
   g.textAlign='left';return true;
  }
  if(!s.at){map(g,p,[[...far,'#356375','']],far,'折返月台 · 电梯至街面',[[19,farZ,'#ffd477'],[9,farZ,'#adf4ea']]);return true;}
  return false;
 }
 return {free,hint,use,update,mode,detail,drawMap,
  arrival:fromStreet?[11.5,farZ,pi/2,-13]:null,
  get remote(){return s.at===0;},get aboard(){return s.at===-1;},
  get status(){const q=shuttleView(s);return {...q,at:s.at,seat:s.seat,z:stopZ(q.position)};},
  draw(v,parent,kit){model=drawShuttle(v,parent,kit);model(shuttleView(s));}
 };
}


// Local metres within the B2 group. One moving carriage, two fixed sets of platform doors.
function drawShuttle(v,parent,{interiorFinish,interiorLight,panel}){
 const steel=interiorFinish(v.T,'steel'),lamp=interiorLight(v.T),tile=interiorFinish(v.T,'platformGranite');
 const teal='#087779',night='#173544',silver='#c6d9dc',white='#f4f3eb',lit='#fff5cf',gold='#ffbd49';
 const glass=v.material({color:'#acd2dc',transparent:true,opacity:.17,depthWrite:false,roughness:.22});
 function group(root,name,x,z){
  const g=new v.T.Group();g.position.set(x,0,z);g.name=name;root.add(g);return g;
 }
 const track=group(parent,'T2 · 地下短驳轨道',0,0),k=v.kit(track);
 const car=group(track,'T2 · 短驳车厢',rail,base),c=v.kit(car);
 const doors=[];
 function pair(root,x,z,station){
  for(const side of [-1,1]){
   const leaf=group(root,station<0?'滑动客门':'站台门',x,z),a=v.kit(leaf),body=station<0;
   a.finishBox(glass,0,1.57,0,.038,1.13,.96,'#9acdd0');
   a.box(0,.49,0,.09,.97,1.04,body?white:night);
   a.box(0,2.24,0,.09,.32,1.04,body?teal:night);
   for(const i of [-1,1])a.box(0,1.54,i*.49,.092,1.16,.058,body?white:silver);
   a.box(0,.91,0,.10,.085,1.04,body?teal:gold);
   doors.push({leaf,side,z,station});
  }
 }
 // Recess the platform gates into an opening; no travel through a solid wall.
 const centre=base-travel/2,len=travel+46;
 k.box(rail,-.54,centre,4,.26,len,night);
 k.box(rail,3.79,centre,4,.18,len,night);
 k.box(23.78,1.63,centre,.19,4.5,len,'#41505a');
 for(const z of [farZ-23,base+23])k.box(rail,1.63,z,4,4.5,.3,night);
 for(const [z,d] of [[farZ-15,16],[centre,travel-16],[base+15,16]])k.box(20.10,1.65,z,.16,4.45,d,'#425660');
 for(let z=farZ-19;z<base+21;z+=12){
  k.box(23.58,1.62,z,.12,4.2,.23,'#6c828a');
  k.finishBox(lamp,23.48,1.97,z,.084,.23,.83,lit);
 }
 for(const x of [rail-.65,rail+.65])k.finishBox(steel,x,-.34,centre,.14,.18,len,silver);
 const end=stopZ(0);
 k.finishBox(tile,14,-.11,end,12.1,.22,26.3,'#b7c4c7');
 k.box(14,4.62,end,12.2,.25,26.3,'#d1d8d9');
 k.finishBox(steel,8,2.28,end,.19,4.6,26,silver);
 for(const z of [end-13,end+13])k.finishBox(steel,14,2.28,z,12,4.6,.24,silver);
 for(const x of [10,14,18])k.finishBox(lamp,x,4.46,end,.55,.095,26,white);
 for(const side of [-1,1])k.box(20,2.28,end+side*10.5,.31,4.6,5,night);
 k.box(18.6,.011,end,.14,.018,25,gold);
 k.box(8.18,3.51,end,.14,1.32,6.85,teal);
 k.face(8.26,3.51,end,6.7,1.24,panel('↑  电梯至青海路','游戏折返月台 · 站外步行换乘 1 号线',teal),pi/2,true,448);
 k.box(8.17,1.4,end,.21,2.8,3.32,night);
 for(const side of [-1,1])k.finishBox(steel,8.31,1.33,end+side*.74,.06,2.66,1.44,silver);
 k.box(8.31,1.39,end+1.83,.14,.56,.24,night);
 k.finishBox(lamp,8.4,1.45,end+1.83,.05,.12,.14,gold);
 k.box(13.32,.016,end,9.8,.016,.10,gold);
 for(const i of [0,1]){
  const z=stopZ(i);
  pair(track,19.86,z,i);
  for(const side of [-1,1]){
   const u=z+side*4.52;
   k.box(19.86,.47,u,.11,.94,6.94,night);
   k.finishBox(glass,19.86,1.67,u,.075,1.54,6.94,'#b4d8dc');
   for(let j=0;j<5;j++)k.finishBox(steel,19.86,1.67,z+side*(1.05+j*1.73),.14,1.67,.09,silver);
   k.box(18,.018,z+side*1.22,3.35,.025,.13,gold);
  }
  k.box(19.91,2.63,z,.25,.54,16,teal);
  k.box(19.98,4.15,z,.27,2.56,16,night);
  k.face(19.79,3.37,z,5.8,1.01,panel('短驳 → '+names[1-i],'仅限游戏内 · 开门后按 F 乘车',teal),-pi/2,true,448);
 }
 c.finishBox(tile,0,-.076,0,2.96,.15,11.52,'#8fabae');
 c.box(0,2.77,0,3.04,.19,11.62,white);
 pair(car,-1.51,0,-1);
 const displays=[];
 for(const side of [-1,1]){
  const z=side*5.74;
  c.box(0,1.33,z,3,2.68,.11,white);
  c.box(0,.86,z+side*.072,3,.33,.05,teal);
  c.box(0,1.66,z+side*.076,2.72,1.14,.05,night);
  c.box(0,1.99,z-side*.072,2.57,.88,.08,night);
  displays.push(c.face(0,1.99,z-side*.125,2.47,.78,panel('骆岗短驳','游戏体验',night),side<0?0:pi,true,384));
  c.finishBox(lamp,.72*side,2.664,0,.23,.038,11.38,lit);
  c.finishBox(steel,.62*side,2.20,0,.036,.04,10.6,silver);
  for(const end of [-1,1]){
   c.finishBox(steel,side*1.15,.18,end*3.31,.29,.38,2.89,silver);
   c.finishBox(steel,side*.62,2.44,end*3.8,.04,.49,.04,silver);
   c.finishBox(steel,side*.68,1.1,end*1.49,.048,2.2,.048,silver);
   for(let i=0;i<4;i++){
    const u=end*(2.0+i*.86);
    c.box(.62*side,2.01,u,.034,.36,.041,night);
    c.box(.62*side,1.84,u,.17,.07,.082,gold);
    c.box(side*1.15,.45,u,.59,.15,.8,teal);
    c.box(side*1.405,.805,u,.105,.59,.8,'#348b94');
   }
  }
  c.box(side*1.48,2.55,0,.11,.31,11.5,teal);
  for(const [u,d] of side<0?[[-3.39,4.66],[3.39,4.66]]:[[0,11.5]]){
   c.box(side*1.48,.52,u,.11,1.04,d,white);
   c.box(side*1.48,2.25,u,.11,.32,d,white);
   c.finishBox(glass,side*1.48,1.57,u,.072,1.07,d,'#9fc7d0');
   c.box(side*1.55,.87,u,.045,.18,d,teal);
   for(const edge of [-1,0,1])c.box(side*1.48,1.56,u+edge*(d/2-.046),.12,1.17,.09,night);
  }
 }
 let prev='';
 return q=>{
  car.position.z=stopZ(q.position);
  for(const {leaf,z,side,station}of doors){
   const gap=station===-1||q.station===station?q.door:0;
   leaf.position.z=z+side*(.52+gap*1.07);
  }
  const title=q.moving?'下一站  '+names[q.next]:names[q.station];
  const sub=q.moving?'游戏短驳  ·  行驶中':q.phase==='open'?'车门已开   F 下车':'请候车门开闭';
  if(prev!==title+sub){
   for(const paint of displays)paint(panel(title,sub,night));
   prev=title+sub;
  }
 };
}

