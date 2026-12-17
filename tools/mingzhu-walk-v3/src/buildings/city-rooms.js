import {interiorFinish,interiorContact} from './interior-finishes.js';
import {roomGallery} from '../landmarks/venues/museum-art.js';
import {roomSurfaces} from './room-surfaces.js';
import {roomClear} from "../roads/road-clearance.js";
import {shopStatus,counter} from '../commerce/shop-counter.js';
import {city} from '../core/city-kit.js';
import {venueScene,venueWalker,venueMap} from '../landmarks/venues/venue-walk.js';
import {householdAt} from '../world/district-mods.js';
import {actor,walk,day,seatActor} from '../gameplay/daily-life.js';
import {surface,prop} from '../world/city-props.js';
import {annexName,facilityAnnex,floorTraffic,skyBridge} from './facility-annex.js';
import {corridorPlan,suiteInfo,suitePlan,floorProgram} from './building-plan.js';
import {furnishSuite} from './room-furniture.js';

const pi=Math.PI;
const roles=['楼管','店长','前台','值班老师','库管员','酒店前台','导诊员'];
// A standalone room can also be attached to an existing, handcrafted landing.
export function buildingRoom(T,m,entry,makePerson,dispatch,standalone=null,returnLabel='返回街道',initialFloor=1){
 const visit={},annex=annexName(entry.facility);
 if(entry.bay)standalone={...suiteInfo(entry,1,1,1),name:entry.tenant.name,tenant:entry.tenant,
   address:entry.hint,color:entry.tenant.tone};
 const {kind,seed,levels,accent,facility}=entry,hotel=kind===5;
 let v,walker,standing,screenAspect,actions,people,clock=0,job=0,dialog,landing,suite,plan,zones,title;
 let outlook=[],stage=-1,hands=[],gallery;
 function roomLight(){
  stage=day.stage;
  v.sky.color.setHex([0xfff6e9,0xf1f8ff,0xfff0de,0xfff3df][stage]);
  v.sky.groundColor.setHex(0xb5a89a);
  v.sky.intensity=[1.94,2.09,2.02,2.15][stage];
  v.key.color.setHex([0xffe7c5,0xfff8ed,0xffdab1,0xffe6c3][stage]);
  v.key.intensity=[1.26,1.42,1.13,.89][stage];
  if(suite?.decor&&stage===3){
   v.sky.intensity=1.58;v.sky.groundColor.setHex(0x99795e);
   v.key.color.setHex(0xffdaa4);
  }
  for(const paint of outlook)paint();
 }
 const staying=()=>dispatch.state.cityLife.hotel===seed&&dispatch.state.cityLife.until>Date.now();
 function dispose(){gallery?.dispose();gallery=null;hands=[];outlook=[];stage=-1;dialog?.remove();dialog=null;v?.dispose();v=null;}
 function build(floor,unit,inside=null,from='street'){
  dispose();actions=[];people=[];job=0;suite=inside;
  const extra=floor<=0,program=extra?null:floorProgram(entry,floor);
  landing=corridorPlan(entry,unit,extra?1:floor);
  plan=suite?suitePlan(entry,suite):landing;
  const {W,D}=plan;
  const prefix=unit+'单元 · '+floor+'F';
  title=suite?suite.address+' · '+suite.name:prefix+(floor===1?' 门厅':' 走廊')+(program?' · '+program.label:'');
  v=venueScene(T,m,entry,0xcad9df);
  const k=v.kit(),solid=[],{box}=k;
  const spot=(x,z,text,run,r=1.52)=>actions.push({x,z,text,run,r});
  const block=(x,z,w,d)=>solid.push([x,z,w/2,d/2]);
  const person=(x,z,id,role,activity)=>{
   const npc=actor({seated:makePerson},v.root,{staff:id},false,role);
   const angle=Math.atan2(-x,1);
   walk(npc,0,x,0,z,angle);people.push({npc,x,z,angle,activity});if(!activity?.seated)block(x,z,.32,.32);
  };
  const motion=fn=>hands.push(fn);
  const ctx={entry,makePerson,v,k,block,spot,motion};
  function ready(start,W,D){
   v.finish();
   const space=(x,z,r)=>Math.abs(x)<W-.09-r&&Math.abs(z)<D-.09-r&&roomClear(solid,x,z,r);
   v.camera.userData.legroom=(x,z)=>space(x,z,.62);
   walker=venueWalker(v,[...start,0,-.058],(x,z)=>space(x,z,.30)?0:null);
  }
  if(extra){
   title=floor<0?'2F 连廊 · '+facility.bridge.label:annex;
   plan=floor<0?skyBridge(ctx,()=>build(2,unit,null,'lift')):facilityAnnex(ctx,annex,()=>build(1,unit,null,'lift'));
   zones=plan.zones;ready([plan.startX??0,plan.D-1.78,pi],plan.W,plan.D);return;
  }
  const finish=suite??city.room(entry,'hall/'+unit);
  const {wood,trim,tile}=finish,tone=suite?.color??accent;
  const decor=suite?.decor,estate=entry.estate;
  const floorMat=decor?.floorMat??(suite&&(!kind||hotel)?'wood_floor_deck':kind===4?'concrete_wall_004':hotel?'marble_01':tile);
  if(decor||estate||facility)roomLight();
  const finishSet=decor?roomSurfaces(v,k,plan,suite,stage):null;
  if(finishSet)outlook.push(()=>finishSet.daylight(stage));
  const wall=finishSet?.wall??box,oak=finishSet?.timber??box;
  k.finishBox(finishSet?.floor??surface(T,floorMat,5),
   0,-.11,0,W*2,.22,D*2,decor?.floorTone??'#ffffff');
  box(0,3.25,0,W*2,.16,D*2,'#f0eee6');
  const light=v.material({color:0xfff4d8},true);
  const lamp=(x,z,w)=>{box(x,3.125,z,w+.08,.076,.44,'#b7b6ae');k.finishBox(light,x,3.079,z,w,.027,.38,'#fff7e9');};
  for(const s of [-1,1]){
   wall(0,1.59,D*s,W*2,3.18,.14,decor?.wall??'#f3ede3');
   wall(W*s,1.59,0,.14,3.18,D*2,trim);
   oak((W-.09)*s,.084,0,.066,.168,D*2,wood);
   if(decor){
    box((W-.094)*s,.176,0,.061,.014,D*2,decor.trim);
    box((W-.105)*s,3.06,0,.092,.15,D*2,decor.wall);
    box((W-.154)*s,3.01,0,.016,.024,D*2,'#bcae97');
   }
  }
  // Place wall-mounted details in the local right/up/front axes of a door.
  function door(x,z,yaw,label,sub,style){
   const u=Math.cos(yaw),w=Math.sin(yaw),lift=style==='lift',flat=style==='flat';
   const piece=(a,y,b,...dims)=>box(x+a*u+b*w,y,z-a*w+b*u,...dims,yaw);
   const span=flat?1.31:2.02;
   piece(0,1.18,0,span,2.36,.13,'#383e40');
   if(flat){
    piece(0,1.14,.069,1.16,2.26,.04,wood);
    for(const h of [.63,1.61])piece(0,h,.092,.93,.85,.018,'#815b41');
    piece(.403,1.045,.14,.066,.32,.081,'#bf9d6e');
    piece(.32,1.055,.19,.22,.043,.047,'#ead2a2');
    piece(-.83,1.32,.016,.14,.24,.08,'#424d52');
    piece(-.83,1.34,.066,.064,.052,.024,'#f3c868');
   }else{
    for(const sign of [-1,1]){
     piece(.46*sign,1.12,.08,.9,2.22,.055,lift?'#aab5b6':wood);
     piece(.11*sign,1.16,.13,.045,.43,.06,'#e3cc9b');
    }
    if(lift)piece(1.22,1.22,0,.19,.35,.08,'#435355');
   }
   const front=flat?.112:.096;
   v.board(k,x+w*front,flat?1.72:2.73,z+u*front,flat?.93:2.27,flat?.43:.64,label,sub,prefix,tone,yaw);
  }
  let start;
  if(!suite){
   const {doors,units}=landing;
   zones=[[-W,-D,W,D,'#576d70','']];
   if(facility){
    floorTraffic(ctx,landing,floor);
    for(const side of [-1,1]){
     box(side*1.54,.008,0,.33,.012,D*2-.31,accent);
     box(side*1.54,3.064,0,.36,.072,D*2-.18,facility.trim);
     if(kind===6)box(side*1.54,.022,.15,.057,.018,1.51,'#f5ffde');
    }
    v.board(k,1.93,1.87,-D+.142,1.86,.68,program.label,facility.wing,floor+' F',accent);
    const bridge=floor===2&&facility.bridge;
    if(annex||bridge){
     const dest=bridge?'连廊去 '+bridge.label:annex;
     v.board(k,-1.99,1.87,-D+.142,1.78,.68,dest,'靠近互动',facility.scale,accent);
     spot(-1.93,-D+.82,'前往'+dest,()=>build(bridge?-1:0,unit),1.29);
     zones.push([-W,-D,-1.5,-D+1.43,accent,'配套']);
    }
   }
   if(estate){
    for(const sign of [-1,1]){
     box(sign*(W-.104),.84,0,.068,.075,D*2-.15,estate.metal);
     box(sign*(W-.105),2.85,0,.067,.18,D*2-.15,estate.stone);
     box(sign*(W-.105),2.72,0,.067,.032,D*2-.15,estate.accent);
    }
    if(floor===1&&kind===0)for(let i=0;i<3;i++)for(let j=0;j<4;j++){
     const x=1.42+i*.409,y=.75+.28*j;
     box(x,y,D-.173,.391,.264,.157,estate.metal);
     box(x,y+.03,D-.259,.243,.027,.022,estate.stone);
     box(x-.11,y-.06,D-.259,.044,.042,.019,'#caa768');
    }
   }
   const fromDoor=typeof from==='object'?from:null;
   start=fromDoor?[fromDoor.side*(W-1.31),fromDoor.z,-fromDoor.side*pi/2]:from==='lift'?[0,-D+1.54,0]:
    from==='unit'?[-W+1.39,D-1.46,pi/2]:[0,D-1.58,pi];
   for(let z=-D+1.28;z<D;z+=2.61)lamp(0,z,1.37);
   for(const sign of [-1,1]){
    box(sign*1.16,.012,0,.045,.018,D*2-.32,tone);
    box(sign*(W-.08),.82,0,.027,.044,2*D-.15,wood);
   }
   if(levels>1){
    door(0,-D+.16,0,'乘电梯',program?.label??entry.name,'lift');
    k.finishBox(light,1.22,1.23,-D+.22,.1,.09,.04,'#d7ffce');
    spot(0,-D+.8,'乘电梯',selectFloor,1.76);
    zones.push([-1.4,-D,1.4,-D+1.45,'#31535d','电梯']);
   }else v.board(k,0,1.59,-D+.096,2.42,.95,entry.name,prefix,'楼层导览',tone);
   if(floor===1){
    door(0,D-.16,pi,returnLabel,entry.name);
    spot(0,D-.64,returnLabel,null,1.49);
    zones.push([-1.23,D-1.2,1.23,D,'#45685d','出口']);
   }else v.board(k,0,1.68,D-.093,2.5,1.03,prefix,entry.name,'楼层导览',tone,pi);
   for(const d of doors){
    door(d.x,d.z,-d.side*pi/2,d.tenant?d.name:d.number+' 室',d.tenant?d.number+' · '+shopStatus(d.tenant).text:d.name,'flat');
    const action=toast=>{
     if(hotel&&!staying()){toast('请先办理入住','一楼前台 · ¥68 / 天');return;}
     if(d.tenant&&!shopStatus(d.tenant).open){toast(d.name,shopStatus(d.tenant).text);return;}
     build(floor,unit,d);
     toast(d.address,d.name+' · 原门可返回走廊');
    };
    spot(d.x-d.side*.54,d.z,'进入 '+d.number+' 室 · '+d.name,action,1.37);
    zones.push([d.side<0?-W:1.02,d.z-1.24,d.side<0?-1.02:W,d.z+1.24,tone,String(d.number)]);
   }
   if(units>1){
    const next=unit===1?2:1;
    door(-W+.16,D-1.53,pi/2,'通往 '+next+' 单元',floor+'F 同层连廊');
    spot(-W+.65,D-1.53,'前往 '+next+' 单元',toast=>{
     build(floor,next,null,'unit');toast('已到 '+next+' 单元',floor+'F · 同层连廊');
    },1.33);
    zones.push([-W,D-2.27,-1.38,D-.71,'#405552',next+'单元']);
   }else{
    prop(k,'planter_box_01',-W+.5,0,D-1.53,.66,.53,1.08);
    k.leaves(-W+.5,1.0,D-1.53,.94,1.19,.38);block(-W+.5,D-1.53,.66,1.08);
   }
   if(floor===1){
    const x=W-1.15,z=D-1.48;
    box(x,.49,z,.66,.98,1.89,wood);box(x,1.02,z,.75,.095,1.97,'#e4ddcc');
    box(x-.34,.56,z,.036,.69,1.74,tone);block(x,z,.75,1.97);
    box(x,1.29,z+.35,.074,.4,.63,'#2e4146');
    person(W-.51,z,finish.staff,'staff');
    v.board(k,W-.095,1.96,z,1.8,.78,hotel?'办理入住':roles[kind],entry.name,prefix,tone,-pi/2);
    spot(x-.59,z,hotel?(staying()?'查看入住信息':'办理入住 · ¥68 / 天'):'咨询'+roles[kind],toast=>{
     if(hotel&&!staying()){
      if(!dispatch.building({service:'hotel',seed})){toast('未能办理入住','请检查余额与存档。');return;}
      build(1,unit,null,'desk');
      walker.place(x-.84,z,pi/2);toast('已入住 · 有效期 24 小时','靠近客房门即可进入');return;
     }
     if(entry.commercial){toast('本层商铺',doors.map(d=>d.number+' '+d.name).join(' · '));return;}
     if(facility&&!hotel){toast(facility.wing+' · '+program.label,doors.map(d=>d.number+' '+d.name).join(' · '));return;}
     toast(entry.name,hotel?'已入住 · 可进入客房':units+' 个单元 · 每单元每层 '+doors.length+' 间 · 靠近门牌进入');
    },1.08);
   }
  }else{
   start=[0,D-1.37,pi];zones=[];
   const back=entry.bay?returnLabel:standalone?'返回门厅':'返回走廊';
   door(0,D-.17,pi,back,suite.address);
   spot(0,D-.65,back,standalone?null:()=>build(floor,unit,null,suite),1.49);
   for(const [x,z,w,d] of plan.walls){
    wall(x,1.59,z,w,3.18,d,decor?.wall??'#ede7dd');block(x,z,w,d);
    if(decor)box(x,3.033,z,w+.055,.11,d+.055,trim);
    oak(x,.076,z,w+.02,.15,d+.02,wood);
   }
   for(const {x,z,side,name} of plan.gaps){
    for(const sign of [-1,1])box(x,1.15,z+sign*.65,.16,2.30,.051,wood);
    box(x,2.73,z,.13,.88,1.33,trim);box(x,2.31,z,.18,.095,1.36,wood);
    v.board(k,x-side*.079,2.58,z,.79,.35,name,suite.number+' 室','室内',tone,-side*pi/2);
   }
   for(let z=-D+1.5;z<D;z+=3.1)lamp(0,z,.58);
   box(0,.018,D-1.05,1.44,.026,.77,tone);
   for(const a of plan.zones){
    zones.push([a.x-a.width/2,a.z-a.depth/2,a.x+a.width/2,a.z+a.depth/2,a.side<0?tone:'#61757c',a.name]);
    if(decor&&['bath','kitchen','utility','foyer','balcony'].includes(a.type)){
     const material=interiorFinish(T,a.type==='bath'?'terrazzo':'porcelain');
     k.finishBox(material,a.x,.006,a.z,a.width-.1,.009,a.depth-.1,'#ffffff');
    }
    if(decor&&['lounge','bed','study','kids'].includes(a.type)){
     const cx=a.x,cz=a.z;
     box(cx,3.134,cz,a.width-.41,.063,a.depth-.38,trim);
     for(const sign of [-1,1]){
      k.finishBox(light,cx+sign*(a.width*.5-.23),3.083,cz,.047,.026,a.depth-.61,'#f8e8c8');
     }
    }
    lamp(a.x,a.z,a.type==='bath'?.81:1.48);
   }
   for(const side of [-1,1]){
    const x=side*(W+(plan.aisle??.92))/2;
    box(x,1.87,-D+.09,2.66,1.97,.09,'#33444b');
    const skyView=(g,w,h)=>{
     const sky=g.createLinearGradient(0,0,0,h);
     const night=decor&&day.stage===3,dusk=decor&&day.stage===2;
     sky.addColorStop(0,night?'#132738':dusk?'#828eaa':'#81b0ce');sky.addColorStop(.86,night?'#536581':dusk?'#f6c09a':'#f4ebd7');
     g.fillStyle=sky;g.fillRect(0,0,w,h);
     for(let j=0;j<15;j++){
      const y=h*(.16+Math.abs(Math.sin(j*34+seed+side*2))*.57+Math.min(.54,floor*.015));
      g.fillStyle=night?'#273747':['#95aab3','#aab5b3','#bdc2bb'][j%3];g.fillRect(j*26,y,38,h);
      g.fillStyle=night?(j%4?'#576982':'#e3c78c'):'#77929c';for(let t=y+6;t<h;t+=11)for(let u=0;u<3;u++)g.fillRect(j*26+3+u*8,t,5,6);
     }
     if(decor&&floor<6){
      const leaf=night?['#152526','#263c3c']:dusk?['#687348','#8c8750']:['#538067','#859e66'];
      for(let b=0;b<4;b++){
       const ax=(b*131+seed%101)%w,az=h*(.62+floor*.081+.057*b);
       g.fillStyle=night?'#132025':'#645c4a';g.fillRect(ax,az,7,h);
       for(let j=0;j<12;j++){
        g.fillStyle=leaf[j%2];g.beginPath();
        g.arc(ax+42*Math.cos(j*2+side),az+29*Math.sin(j*5+b*7),27+j%7,0,2*pi);g.fill();
       }
      }
     }
    };
    const redraw=k.face(x,1.87,-D+.143,2.52,1.84,skyView,0,true,384);
    if(decor)outlook.push(()=>redraw(skyView));
    for(const part of [-1,1]){
     box(x+part*.46,1.87,-D+.159,.046,1.89,.05,'#405052');
     if(decor){
      // Overlapping folds, a hem and a narrow track catch light at different angles.
      const shade=finishSet.fabric;
      for(let i=0;i<7;i++){
       const u=x+part*(1.13+i*.088);
       shade(u,1.57,-D+.215+i%2*.038,.126,2.77,.062,i%3?decor.cloth:decor.trim,part*(i%2?.49:-.45));
      }
      oak(x+part*1.46,3.006,-D+.22,.81,.074,.242,wood);
     }else for(let i=0;i<4;i++)box(x+part*(1.29+i*.094),1.81,-D+.22+i%2*.054,.113,2.46,.091,i%2?tone:trim);
    }
   }
   const shadow=(x,z,w,d,y=.018)=>k.finishBox(interiorContact(T),x,y,z,w,.002,d,'#ffffff');
   const grounded=(x,z,w,d)=>{
    block(x,z,w,d);
    if(!facility||kind===5)shadow(x,z,w+.48,d+.46,.017);
   };
   const furniture=decor?{...k,box:(x,y,z,w,h,d,c,...rot)=>{
    if(c===wood)return oak(x,y,z,w,h,d,c,...rot);
    box(x,y,z,w,h,d,c,...rot);
   }}:k;
   if(decor?.backdrop)gallery=roomGallery(suite.id);
   furnishSuite({v,k:furniture,entry,gallery,block:decor?grounded:block,spot,person,dispatch,visit,motion,finishSet,
    wallClock:(x,y,z,s,color)=>{
     const paint=v.material({color});
     for(const [length,period,w] of [[.186,720,.029],[.257,60,.017]]){
      const hand=v.mesh(v.root,v.materials.unit,paint,'挂钟指针');
      hand.scale.set(.016,length,w);
      hands.push(()=>{
       const a=day.minute*2*pi/period;
       hand.rotation.x=a*s;
       hand.position.set(x,y+Math.cos(a)*length/2,z+s*Math.sin(a)*length/2);
      });
      hands.at(-1)();
     }
    },
    fabric:finishSet?.fabric,shadow,
    checkout:t=>{dialog=counter(t,dispatch);},sit:(x,z,yaw,screen)=>{
    const p=walker.p;
    standing=[p.x,p.z,p.yaw,p.pitch,p.y];
    walker.place(x,z,yaw,-.07,0,true);
    if(screen){
     // Face the screen from the seated eye. The lower edge is closer
     // after pitching up, so allow for it when fitting portrait views.
     const dist=z-screen.z,dy=screen.y-walker.eye;
     const pitch=Math.atan2(dy,dist);
     p.pitch=pitch;
     const near=Math.hypot(dy,dist)-.5*screen.height*Math.sin(pitch);
     screenAspect=screen.width*.555/(near*Math.tan(v.camera.fov*pi/360));
    }
   },startJob:toast=>{
    if(Date.now()-dispatch.state.cityLife.shift<60000){toast('这一批已经完成','一分钟后可以再来。');return;}
    job=5;toast('开始整理','留在工位 5 秒，离开会取消。');
   }},plan,suite);
  }
  ready(start,W,D);
 }
 function selectFloor(toast){
  if(dialog?.open)return;
  if(document.pointerLockElement)document.exitPointerLock();
  const panel=dialog=document.createElement('dialog');panel.className='city-lift';
  const header=document.createElement('header'),heading=document.createElement('h2');
  heading.textContent=entry.name;panel.setAttribute('aria-label','电梯选层');header.append(heading);
  const sub=document.createElement('small');sub.textContent=title+' · 选择楼层';
  function button(parent,text,fn){
   const b=document.createElement('button');b.type='button';b.textContent=text;b.onclick=fn;parent.append(b);return b;
  }
  button(header,'取消',()=>panel.close());panel.append(header,sub);
  const list=document.createElement('div');list.className='city-floors';panel.append(list);
  if(facility){
   list.classList.add('facility-floors');
   const group=facility.lot;
   sub.textContent=facility.scale+' · '+facility.wing+'  /  '+landing.floor+'F'+(group?.count>1?'  ·  院内共 '+group.count+' 栋，地图可搜楼名':'');
   if(annex){
    const b=button(list,annex,()=>{panel.close();build(0,landing.unit);toast(annex,'原入口返回门厅');});
    b.className='facility-annex';b.dataset.annex=facility.type;
   }
  }
  for(let i=1;i<=levels;i++){
   const b=button(list,i===1?'1F 出口':i+'F',()=>{
    panel.close();
    if(hotel&&i>1&&!staying()){toast('请先在一楼前台办理入住','¥68 / 天');return;}
    build(i,landing.unit,null,'lift');toast('已到 '+i+' 楼',landing.unit+' 单元 · 靠近房门进入');
   });
   if(facility){
    const label=document.createElement('span');label.textContent=floorProgram(entry,i).label;
    if(i===2&&facility.bridge)label.textContent='连廊 · '+label.textContent;
    b.append(label);
   }
   b.dataset.floor=i;b.disabled=i===landing.floor;
  }
  panel.onkeydown=e=>e.stopPropagation();panel.onclose=()=>panel.remove();
  document.body.append(panel);panel.showModal();
  list.querySelector(':disabled').scrollIntoView({block:'nearest'});
 }
 function near(){
  const p=walker.p;let best,dist=Infinity;
  for(const a of actions){
   const d=Math.hypot(a.x-p.x,a.z-p.z);
   if(d>=a.r||d>=dist)continue;
   // Do not offer a seat or a job through the wall of the next room.
   if(plan.walls?.some(([x,z,w,h])=>{
    if(w>h){
     if((p.z-z)*(a.z-z)>=0)return false;
     return Math.abs(p.x+(a.x-p.x)*(z-p.z)/(a.z-p.z)-x)<w/2;
    }
    if((p.x-x)*(a.x-x)>=0)return false;
    return Math.abs(p.z+(a.z-p.z)*(x-p.x)/(a.x-p.x)-z)<h/2;
   }))continue;
   best=a;dist=d;
  }
  return best;
 }
 build(standalone?.floor??initialFloor,standalone?.unit??1,standalone,initialFloor>1?'lift':'street');
 return {visit:entry,get mode(){if(entry.bay)return entry.name;return suite?.tenant&&entry.name.startsWith(suite.name+' · ')?suite.address+' · '+entry.name:title+' · '+entry.name;},
  get position(){return walker.position;},orbit(...args){walker.orbit(...args);},
  get prompt(){return walker.p.seated?'起身':job?'取消整理 · '+Math.ceil(job)+' 秒':near()?.text;},
  use(toast){
   if(dialog?.open)return true;
   if(walker.p.seated){walker.place(...standing);standing=null;screenAspect=null;return true;}
   if(job){job=0;return true;}
   const a=near();
   if(!a){
    toast(title,suite?'从进门处返回。':'靠近门牌进入，沿走廊前往电梯或一楼出口。');return true;
   }
   if(!a.run)return false;
   a.run(toast);return true;
  },
  frame(renderer,aspect,keys,dt,time,toast){
   if(dialog?.open){keys.clear();return;}
   if(stage>=0&&stage!==day.stage)roomLight();
   for(const update of hands)update(clock);
   walker.step(keys,dt);clock+=dt;
   for(const {npc,x,z,angle,activity} of people){
    if(activity?.seated){
     npc.group.visible=householdAt(activity.family,day.minute,day.days).guest;
     if(npc.group.visible){
      seatActor(npc,clock,x,z,activity.yaw);
      npc.rig.head.rotation.x+=.16;
      npc.rig.forearmL.rotation.x=-1.04+.18*Math.sin(clock*2.4);
     }
     continue;
    }
    const p=walker.p,yaw=Math.hypot(p.x-x,p.z-z)<2.3?Math.atan2(p.x-x,p.z-z):angle;
    walk(npc,clock,x,0,z,yaw+.041*Math.sin(clock),0);
    if(activity?.family){
     const active=(activity.family.hobby+day.stage)%3;
     npc.rig.head.rotation.x+=active===1?.24:.04;
     npc.rig.forearmR.rotation.x=active===2?-.26:-.89+.23*Math.sin(clock*(active+1));
    }
   }
   if(job){
    if(!near()?.text.startsWith('整理')){job=0;toast('已离开工位');}
    else if((job-=dt)<=0){job=0;toast(dispatch.building({service:'shift'})?'整理完成 · 收入 ¥30':'未能结算');}
   }
   const zoom=screenAspect?Math.min(1,aspect/screenAspect):1;
   if(v.camera.zoom!==zoom){v.camera.zoom=zoom;v.camera.updateProjectionMatrix();}
   walker.look(renderer,aspect,dt);
   gallery?.show();
  },
  drawMap(g){
   const {W,D}=plan;
   if(suite||plan.zones===zones){
    venueMap(g,walker.p,zones,[-W,-D,W,D],title,actions.map(a=>[a.x,a.z,'#f8ddb3']));
   }else{
    // Widen the schematic hall so door numbers stay legible on long floors.
    const scale=D/W;
    venueMap(g,{...walker.p,x:walker.p.x*scale},zones.map(([x,z,X,Z,...label])=>[x*scale,z,X*scale,Z,...label]),[-D,-D,D,D],title);
   }
  },
  dispose
 };
}
