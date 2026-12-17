import {walkRoute,followLeg} from '../../transit/trip-legs.js';
import {suiteInfo} from '../../buildings/building-plan.js';
import {buildingRoom} from '../../buildings/city-rooms.js';
import {partyHome} from '../green-party.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {balconyLaundry,stroller} from '../../world/neighborhood-scenes.js';
import {runyuanPorch} from './runyuan-porch.js';
import {buildHome,drawHomePlan,homeName,homeEntry} from './runyuan-home.js';
import {actor,seatActor,visitAt,walk as animateWalk} from '../../gameplay/daily-life.js';
import {interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';

// Use the same north-wall threshold as the steps, map and saved-home entry.
let streetX,streetZ;
const storey=3.12,liftZ=-2.24,stairFront=-2.22,stairRear=-6.40;
const wood='#927257',stone='#d1c8b6',iron='#505e59',brass='#ad9871';
const clamp=(v,l,r)=>Math.max(l,Math.min(r,v));
export const runyuanEntry={key:'runyuanBlock3',number:3,exitYaw:Math.PI,
 near(x,z){return z<=streetZ+.15&&z>=streetZ-3.25&&Math.abs(x-streetX)<1.35;}
};

export function runyuanEntries(blocks){
 const home=blocks.find(b=>b.number===3);
 [streetX,streetZ]=home.entrance;
 runyuanEntry.arrival=[streetX,streetZ-2.48,0];
 runyuanEntry.floors=home.floors;
 return blocks.map(({number,floors,entrance:[x,z,yaw]})=>{
  if(number===3)return {...runyuanEntry,floors};
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  return {key:'runyuanDoor'+number,number,floors,exitYaw:yaw,
   near(X,Z){
    const dx=X-x,dz=Z-z,front=dx*sin+dz*cos;
    return front>=.25&&front<=3.25&&Math.abs(dx*cos-dz*sin)<1.33;
   }};
 });
}

export function buildRunyuanCourt(T,scene,m,ground,register){
 const root=new T.Group();root.position.set(streetX,ground(streetX,streetZ),streetZ);root.rotation.y=Math.PI;scene.add(root);
 const base=root.position.y;
 const floor=(x,z)=>ground(streetX-x,streetZ-z)-base;
 const k=landmarkKit(T,m,root,floor,(x,z,w,d,h)=>register(streetX-x,streetZ-z,w,d,h,0));
 const b=k.box;
 runyuanPorch(k,{T,root,floor,materials:m},3);
 // Keep the pedestrian route clear through the centre of the garden.
 k.bench(-3.92,.64,2.03);k.planter(-5.54,.70,1.35,1.08,37);k.planter(4.32,.72,2.13,1.08,26);
 for(const x of [3.01,3.43])b(x,.76,.54,.046,1.53,.046,iron);
 b(3.22,1.55,.52,1.17,.85,.11,wood);
 k.face(3.22,1.55,.59,1.10,.79,printBoard({tag:'邻里园地',title:'四季花历',sub:'春樱 · 夏绣球 · 秋桂 · 冬梅',color:'#596a51'}));
 // The balcony remains on the south facade when the porch is moved.
 const balcony=new T.Group();
 balcony.position.set(streetX-634.9,0,streetZ+62.5);balcony.rotation.y=-Math.PI/2;root.add(balcony);
 balconyLaundry({T,root:balcony,materials:m});
 k.finish();return (x,z,overhead)=>{root.visible=!overhead&&Math.hypot(x-streetX,z-streetZ)<140;};
}

function floorPanel(g,w,h,n){
 g.fillStyle='#475c53';g.fillRect(0,0,w,h);g.fillStyle='#cfbf98';g.fillRect(w*.075,h*.12,w*.15,h*.022);
 g.font='600 '+Math.round(h*.45)+'px sans-serif';g.fillStyle='#f6ecd5';g.fillText(String(n).padStart(2,'0'),w*.07,h*.62);
 g.font=Math.round(h*.105)+'px sans-serif';g.fillText(n===1?'入 口 大 堂':'住 宅 门 厅',w*.08,h*.84);
}
function makePicker(floors,select,close){
 const panel=document.createElement('section');panel.id='runyuan-lift';panel.setAttribute('role','dialog');panel.setAttribute('aria-label','电梯选层');
 const head=document.createElement('header');head.textContent='选择楼层';const cancel=document.createElement('button');cancel.textContent='关闭';cancel.onclick=close;head.append(cancel);panel.append(head);
 const grid=document.createElement('div');panel.append(grid);
 for(let n=floors;n>=1;n--){const button=document.createElement('button');button.textContent=n+'F';button.dataset.floor=n;button.onclick=()=>select(n);grid.append(button);}
 for(const type of ['pointerdown','pointerup','touchstart','touchend'])panel.addEventListener(type,e=>e.stopPropagation());
 panel.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}e.stopPropagation();});
 panel.hidden=true;document.body.append(panel);return panel;
}

function entranceLife(ctx){
 const {T,materials,root,seated}=ctx;
 const courier=actor(ctx,root,0,false,'rider'),waiting=actor(ctx,root,1,false,'senior');
 courier.group.name='来门厅送件的骑手';waiting.group.name='长椅上等候的邻居';
 const pack=new T.Group(),pk=landmarkKit(T,materials,pack,()=>0);courier.group.add(pack);
 pack.position.set(0,.97*courier.stride,-.18);
 pk.box(0,.016,0,.40,.345,.257,'#d7a854');pk.box(0,.183,0,.417,.053,.273,'#ad803a');
 pk.face(0,.028,-.131,.30,.117,printBoard({tag:'楼栋送件',title:'配送',color:'#6f5132'}),Math.PI,false,128);pk.finish();
 const parcel=new T.Group(),k=landmarkKit(T,materials,parcel,()=>0);root.add(parcel);
 k.box(0,0,0,.31,.24,.29,'#b48b5b');k.box(0,.123,.01,.052,.007,.30,'#e4d5b1');k.finish();
 const path=[[0,.61,2.14],[3,.61,.54],[6,3.91,.54],[9,3.91,.54,Math.PI/2,'寄放'],[12,3.91,.54],
  [15,.66,.57],[18,.66,2.14],[26,.66,2.14]];
 return time=>{
  seatActor(waiting,time,2.79,1.82,Math.PI,.718-.878*waiting.stride);
  waiting.rig.head.rotation.y=.20+.20*Math.sin(time*.52);
  const t=time%26,p=visitAt(path,t);
  courier.group.visible=t<18;parcel.visible=t<24;
  if(t>=9){parcel.position.set(4.47,.90,.55);parcel.rotation.y=Math.PI/2;}
  if(t>=18)return;
  const x=p.x,z=p.z,a=p.yaw;animateWalk(courier,time,x,0,z,a,p.moving?1:0);
  courier.group.userData.activity=p.activity??(t<6?'进门':'离开');
  if(t<9){
   const reach=t<6?0:(t-6)*.067;
   parcel.position.set(x+Math.sin(a)*(.29+reach),.89-reach*.55,z+Math.cos(a)*(.29+reach));parcel.rotation.y=a;
   for(const side of ['L','R']){courier.rig['arm'+side].rotation.x=-.61-reach;courier.rig['forearm'+side].rotation.x=-.83;}
  }
 };
}

export function runyuanTower(T,m,chime,seated,entry=runyuanEntry,party,dispatch){
 let leisure,onSofa=false,neighbor=null;
 const number=entry.number,floors=entry.floors??12,hasHome=number===3;
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(67,1,.045,112);
 scene.background=new T.Color('#c7d6d6');
 const sky=new T.HemisphereLight(0xfff4e0,0x9b9c93,1.74),sun=new T.DirectionalLight(0xffebc9,1.65);
 sun.position.set(7,9,6);scene.add(sky,sun);
 const hall=new T.Group(),home=new T.Group(),groundCast=new T.Group();scene.add(hall,home);hall.add(groundCast);home.visible=false;
 const animate=entranceLife({T,materials:m,root:groundCast,seated});
 let apartment,time=0;
 const journey=stroller({T,materials:m,root:hall,seated});
 function display(n,arrow){return (g,w,h)=>{g.fillStyle='#243330';g.fillRect(0,0,w,h);g.fillStyle='#efb568';
   g.font='bold '+Math.round(h*.75)+'px monospace';g.textAlign='center';g.textBaseline='middle';g.fillText(arrow+' '+String(n).padStart(2,'0'),w/2,h*.52);};}
 const landings=new Map(),zero=()=>0;
 const granite=interiorFinish(T,'platformGranite'),porcelain=interiorFinish(T,'wallTile'),steel=interiorFinish(T,'steel');
 const upholstery=interiorFinish(T,'seatWeave'),lamp=interiorLight(T);
 const glass=new T.MeshStandardMaterial({color:'#b0ccca',transparent:true,opacity:.32,depthWrite:false,roughness:.24});
 const ceiling='#eee8da',marble='#c0bdb1',steps='#b6b8ad',warm='#fbefd0';
 const lifts=[{x:0,id:'A',y:storey},{x:2.97,id:'B',y:0}];
 function liftLeaves(parent,z){
  const leaves=[];for(const sign of [-1,1]){
   const group=new T.Group();parent.add(group);const k=landmarkKit(T,m,group,zero);
   k.finishBox(steel,0,1.12,0,.83,2.24,.069,'#a3aeaa');for(const u of [-.35,.35])k.box(u,1.12,.039,.012,2.17,.012,'#6a7c77');
   for(const y of [.35,.38,1.83])k.box(0,y,.04,.73,.008,.007,'#81908a');k.finish();group.position.z=z;leaves.push([group,sign]);}
  return leaves;
 }
 function makeLanding(n){
  const group=new T.Group();group.name=n+'F 门厅';group.position.y=(n-1)*storey;hall.add(group);
  const k=landmarkKit(T,m,group,zero),b=k.box;
  k.finishBox(granite,0,-.09,0,9.90,.18,4.56,marble);b(0,2.97,.0,9.90,.16,4.52,ceiling);
  for(const x of [-3.03,3.03])k.finishBox(porcelain,x,1.46,2.29,3.84,2.92,.10,stone);
  b(0,2.68,2.29,2.24,.47,.10,stone);
  for(const side of [-1,1]){
   k.finishBox(porcelain,side*4.96,1.46,0,.11,2.92,4.57,stone);
   b(side*4.87,.10,0,.092,.20,4.51,'#888e82');
  }
  function liftWall(a,X){k.finishBox(porcelain,(a+X)/2,1.47,-2.28,X-a,2.94,.14,stone);}
  let left=-2.15;
  const access=lifts.map(lift=>{
   const x=lift.x;liftWall(left,x-.84);left=x+.84;
   for(const dx of [-.89,.89])b(x+dx,1.16,liftZ,.14,2.32,.15,iron);
   b(x,2.31,liftZ,1.94,.13,.15,iron);k.finishBox(porcelain,x,2.64,-2.28,1.68,.62,.14,stone);
   const indicator=k.face(x,2.57,-2.194,.66,.24,display(levelFor(lift),lift.arrow),0,true,128);
   b(x+1.33,1.24,-2.18,.16,.38,.045,iron);
   for(const y of [1.16,1.30])k.cyl(x+1.33,y,-2.146,.061,.018,.061,warm,0,Math.PI/2);
   k.face(x-.91,2.57,-2.19,.24,.24,printBoard({tag:'客梯',title:lift.id,color:'#495b53'}),0,true,128);
   const leaves=liftLeaves(group,liftZ+.02);for(const [leaf] of leaves)leaf.position.x=x;
   return {indicator,leaves,key:''};
  });
  liftWall(left,4.95);
  k.face(-1.52,1.69,-2.18,.79,.83,(g,w,h)=>floorPanel(g,w,h,n),0,false,192);
  k.face(-3.51,2.64,-2.20,1.54,.31,printBoard({tag:n===1?'疏散楼梯':'楼层通道',title:'↖ 楼梯',color:'#45665a'}),0,true,256);
  // Both ends open onto homes. The east apartment in 3-201 keeps its custom model.
  const entryEast=hasHome&&n===2;b(4.87,1.11,.0,.10,2.22,1.32,wood);
  for(let j=0;j<9;j++)b(4.808,1.12,-.55+j*.134,.019,2.11,.017,'#735e4b');
  b(4.785,1.08,-.43,.06,.048,.19,brass);
  k.face(4.79,1.66,.0,.53,.33,printBoard({tag:number+' 栋 · '+n+'F',title:n+'01',sub:entryEast?'三室之家':'住宅',color:'#465b50'}),-Math.PI/2,false,192);
  b(-4.87,1.10,.56,.10,2.20,1.32,wood);b(-4.807,1.1,.99,.071,.064,.19,brass);
  k.face(-4.79,1.66,.56,.53,.33,printBoard({tag:number+' 栋 · '+n+'F',title:n+'02',sub:'住宅',color:'#465b50'}),Math.PI/2,false,192);
  if(n===1){
   k.finishBox(granite,0,-.025,3.17,2.31,.18,2.03,marble);
   for(const x of [-1.09,0,1.09])b(x,1.23,2.20,.049,2.45,.078,iron);
   b(0,.21,2.20,2.16,.38,.07,iron);b(0,2.43,2.20,2.16,.066,.075,iron);
   for(const x of [-.54,.54])k.finishBox(glass,x,1.38,2.20,1.02,2.0,.03,'#dce5df');
   for(const x of [-.11,.11])k.rod(x,.92,2.139,x,1.23,2.139,.045,brass);
   b(0,.02,1.69,2.10,.039,.52,'#5d6a64');
   k.bench(2.76,1.85,1.90,Math.PI);k.finishBox(upholstery,2.76,.657,1.85,1.73,.055,.43,'#7b8872');
   k.planter(-3.54,1.82,1.49,.66,number);k.planter(1.79,3.58,1.15,.69,number+47);
   k.finishBox(steel,4.57,.37,.92,.59,.72,1.64,'#adb6a7');b(4.48,.76,.92,.78,.08,1.69,wood);
   for(const z of [.30,.72,1.13,1.55])b(4.263,.46,z,.041,.10,.22,'#c3baa0');
   k.face(4.81,1.66,-1.42,1.36,.75,printBoard({tag:number+' 栋 · 门厅',title:'邻里公告',sub:'来件暂存　请保持通道畅通',color:'#4f6456'}),-Math.PI/2,false,256);
   k.face(1.46,1.66,-2.19,.68,.64,printBoard({tag:number+' 栋',title:'1F',sub:hasHome?'201 往二层':'住宅楼层',color:'#52675c'}),0,false,192);
  }else{
   b(0,.46,2.27,2.23,.92,.10,stone);
   k.finishBox(glass,0,1.60,2.20,2.23,1.36,.05,'#d3e1df');
   b(0,1.65,2.91,2.20,1.64,.05,'#becfd0');
   for(const x of [-1.08,0,1.08])b(x,1.60,2.15,.045,1.42,.08,iron);
  }
  if(entryEast){
   k.face(4.809,1.64,-1.50,1.34,.90,(g,w,h)=>{
    g.fillStyle='#e9dec8';g.fillRect(0,0,w,h);g.fillStyle='#465c4c';g.font='bold '+h*.14+'px sans-serif';g.fillText('201   三室之家',w*.06,h*.23);
    drawHomePlan(g,w*.055,h*.30,h*.057);
    g.font=h*.074+'px sans-serif';g.fillStyle='#475247';g.fillText('鞋柜旁 · 小卧室',w*.46,h*.48);g.fillText('餐厅 · 厨房 · 南阳台',w*.46,h*.65);g.fillText('尽头卫生间 · 左侧次卧',w*.46,h*.82);
   },-Math.PI/2,false,256);
  }
  for(const x of [-2.68,.04,2.74]){b(x,2.84,.18,1.25,.063,.24,iron);k.finishBox(lamp,x,2.80,.18,1.12,.019,.17,warm);}
  // Two opposed flights return to the same side of the building on each floor.
  if(n<floors){
   const half=storey/2,count=9,length=stairFront-stairRear;
   k.finishBox(granite,-3.55,half-.09,stairRear-.57,2.82,.18,1.20,steps);
   for(let i=0;i<count;i++)for(const side of [0,1]){
    const left=side===0,x=left?-4.21:-2.87;
    const z=left?stairFront-(i+.5)*length/count:stairRear+(i+.5)*length/count;
    const y=(side+(i+1)/count)*half;
    k.finishBox(granite,x,y-.12,z,1.33,.24,length/count+.007,steps);b(x,y+.003,z+(left?1:-1)*length/count*.42,1.31,.013,.039,'#d2c9af');
   }
   for(const [x,lo,hi] of [[-3.59,.90,half+.90],[-3.45,storey+.90,half+.90]]){
    k.rod(x,lo,stairFront,x,hi,stairRear,.052,wood);
    for(let i=0;i<=6;i++){const t=i/6,z=stairFront+(stairRear-stairFront)*t,y=lo+(hi-lo)*t;b(x,y-.45,z,.035,.90,.035,iron);}
   }
   const paneZ=stairRear-1.21;
   if(n===1)k.finishBox(granite,-3.55,-.09,-4.91,2.83,.18,5.43,marble);
   b(-3.54,.98,paneZ,2.88,1.96,.11,stone);b(-3.54,2.96,paneZ,2.88,.32,.11,stone);
   for(const x of [-4.70,-2.39])b(x,2.38,paneZ,.56,.85,.11,stone);
   k.finishBox(glass,-3.54,2.38,paneZ,1.77,.84,.04,'#a7bfbc');
   b(-3.54,2.38,paneZ-.22,1.95,.91,.062,'#b5c8c6');
   for(const x of [-4.41,-3.54,-2.67])b(x,2.38,paneZ+.065,.037,.846,.067,iron);
   b(-4.96,1.58,-4.93,.11,3.27,5.47,stone);b(-2.15,1.61,-4.93,.10,3.26,5.47,stone);
  }
  k.finish();return {group,access};
 }
 const levelFor=lift=>1+Math.round(lift.y/storey);
 for(const lift of lifts){
  const cab=new T.Group();cab.name=lift.id+' 梯 · 轿厢';cab.position.x=lift.x;hall.add(cab);
  const k=landmarkKit(T,m,cab,zero),b=k.box;
  k.finishBox(granite,0,-.06,-3.51,2.17,.12,2.66,'#716f67');b(0,2.53,-3.51,2.16,.12,2.66,ceiling);
  b(0,1.25,-4.83,2.18,2.50,.095,'#a2927b');for(const x of [-1.07,1.07])k.finishBox(steel,x,1.25,-3.54,.10,2.50,2.66,'#b9ad98');
  for(let i=0;i<14;i++)b(-.98+i*.15,1.10,-4.77,.032,2.17,.018,wood);
  for(const x of [-.80,.80])k.finishBox(lamp,x,2.45,-3.53,.09,.025,1.92,warm);
  b(.99,1.36,-3.76,.045,.78,.33,iron);for(let j=0;j<6;j++)b(.96,1.10+j*.086,-3.76,.02,.035,.077,brass);
  k.rod(-.91,.91,-4.65,.91,.91,-4.65,.051,brass);
  lift.display=k.face(.0,1.97,-4.774,.64,.19,display(levelFor(lift),''),0,true,128);
  k.finish();Object.assign(lift,{cab,leaves:liftLeaves(cab,liftZ-.08),destination:lift.y,phase:'closed',opening:0,arrow:'',key:''});
 }
 let x=0,z=1.05,y=0,yaw=Math.PI,pitch=.018,inside=false,screen=1,screenTarget=1,lamps=true;
 let aboard=null,focusLift=lifts[0];
 const leaveLabel='走出 '+number+' 栋';
 const level=()=>clamp(Math.round(y/storey)+1,1,floors);
 function closePicker(){picker.hidden=true;document.activeElement?.blur?.();}
 function select(n){
  if(picker.hidden||!aboard)return;
  closePicker();aboard.destination=(n-1)*storey;
  aboard.phase=Math.abs(aboard.destination-aboard.y)<.001?'opening':'closing';
 }
 const picker=makePicker(floors,select,closePicker);
 function moveLift(lift,dt,blocked){
  if(lift.phase==='closing'&&!blocked){lift.opening=Math.max(0,lift.opening-dt*1.45);if(!lift.opening)lift.phase='moving';}
  if(lift.phase==='moving'){
   const d=lift.destination-lift.y;lift.y+=Math.sign(d)*Math.min(Math.abs(d),dt*(1+Math.min(2.85,Math.abs(d)*1.1)));
   if(Math.abs(lift.y-lift.destination)<.001){lift.y=lift.destination;lift.phase='opening';if(lift===aboard||lift===focusLift)chime?.();}
  }else if(lift.phase==='opening'){
   lift.opening=Math.min(1,lift.opening+dt*1.45);if(lift.opening===1)lift.phase='open';
  }
  lift.arrow=lift.phase==='moving'?(lift.destination<lift.y?'↓':'↑'):'';
  const key=levelFor(lift)+lift.arrow;
  if(key!==lift.key){lift.display(display(levelFor(lift),lift.arrow));lift.key=key;}
  for(const [leaf,sign] of lift.leaves)leaf.position.x=sign*(.414+lift.opening*.87);
  lift.cab.position.y=lift.y;
 }
 function release(group){
  const owned=new Set();group.traverse(obj=>{
   obj.userData.releaseBones?.();
   if(obj.isInstancedMesh)obj.dispose();else if(obj.isMesh&&obj.geometry===m.panel&&obj.material?.map)owned.add(obj.material);
  });
  for(const mat of owned){mat.map.dispose();mat.dispose();}group.removeFromParent();
 }
 function ride(dt){
  for(const [i,lift] of lifts.entries())moveLift(lift,dt,i===0&&journey.inDoor);
  journey.update(dt,lifts[0].y,lifts[0].opening);
  if(aboard)y=aboard.y;
  const base=level(),betweenFloors=aboard?.phase==='moving';
  for(const [n,landing] of landings)if(Math.abs(n-base)>2){release(landing.group);landings.delete(n);}
  for(const landing of landings.values())landing.group.visible=false;
  if(!betweenFloors){
   for(let n=Math.max(1,base-1);n<=Math.min(floors,base+1);n++){
    if(!landings.has(n))landings.set(n,makeLanding(n));
    const {group,access}=landings.get(n);group.visible=true;
    for(const [i,{indicator,leaves,key}] of access.entries()){
     const lift=lifts[i],canOpen=Math.abs(lift.y-group.position.y)<.001;
     if(key!==lift.key){indicator(display(levelFor(lift),lift.arrow));access[i].key=lift.key;}
     for(const [leaf,sign] of leaves)leaf.position.x=lift.x+sign*(.414+(canOpen?lift.opening*.87:0));
    }
   }
  }
  groundCast.visible=!betweenFloors&&y<storey*.95;
  if(groundCast.visible){time+=dt;animate(time);}
 }
 const atCabin=(X,Z)=>Z<liftZ+.12?lifts.find(lift=>Math.abs(X-lift.x)<.83):null;
 const atCall=()=>z>liftZ&&Math.abs(y-(level()-1)*storey)<.05?
   lifts.find(lift=>near(lift.x,liftZ,1.54)):null;
 function floorAt(X,Z){
  const lift=atCabin(X,Z);
  if(lift){
   if(Z< -4.62||(lift.opening<.98&&lift!==aboard)||Math.abs(y-lift.y)>.22)return null;
   return lift.y;
  }
  if(aboard&&(aboard.phase!=='open'||aboard.opening<.98))return null;
  if(Z>=stairFront&&Z<=2.02&&X>=-4.74&&X<=4.72){
   if(level()===1&&((Z>1.37&&(Math.abs(X-2.76)<1.15||Math.abs(X+3.54)<.91))||(Z>.08&&Z<1.75&&X>4.10)))return null;
   const h=(level()-1)*storey;return Math.abs(h-y)<.23?h:null;
  }
  if(X< -4.73||X> -2.34||Z<stairRear-.98||Z>stairFront)return null;
  if(Z>stairRear+.04&&Z<stairFront-.06&&((X<-3.54)!==(x<-3.54)||Math.abs(X+3.54)<.095))return null;
  const t=clamp((stairFront-Z)/(stairFront-stairRear),0,1),offset=(X< -3.54?t:2-t)*storey*.5;
  const n=Math.round((y-offset)/storey);if(n<0||n>=floors-1)return null;
  const h=n*storey+offset;return Math.abs(h-y)<.25?h:null;
 }
 function walk(X,Z){
  if(inside){if(apartment.clear(X,Z)){x=X;z=Z;}return;}
  const h=floorAt(X,Z);if(h===null)return;x=X;z=Z;y=h;
  aboard=atCabin(x,z);if(aboard)focusLift=aboard;
 }
 function near(X,Z,d){return Math.hypot(x-X,z-Z)<d;}
 function action(){
  if(onSofa)return '电视遥控器';
  if(inside){if(homeName(x,z)==='玄关'&&near(homeEntry.x,homeEntry.z,.79))return '返回二楼门厅';if(apartment.nearScreen(x,z))return screenTarget?'关上次卧门':'拉开次卧门';
   const prompt=leisure?.action(x,z);if(prompt)return prompt;
   if(x<6.10&&near(6.01,6.18,1.04))return lamps?'切换傍晚灯光':'恢复白昼采光';return '';}
  if(aboard)return aboard.phase==='open'&&z<liftZ-.41?'电梯选层':'';
  const lift=atCall();if(lift)return lift.phase==='open'&&Math.abs(y-lift.y)<.01?'走进电梯':'呼叫电梯';
  if(Math.abs(y-(level()-1)*storey)<.06){
   if(near(4.81,0,1.17)&&(level()!==1||z>-.72))return '进入 '+(level()*100+1);
   if(near(-4.81,.56,1.17))return '进入 '+(level()*100+2);
  }
  if(level()===1){if(near(0,2.18,.94))return leaveLabel;if(near(4.81,-1.42,1.14))return '阅读邻里公告';}
  return '';
 }
 function sitForTV(on){
  if(onSofa===on)return;
  onSofa=on;
  x=on?3.28:4.12;z=8.12;yaw=Math.PI/2+.035;pitch=on?.012:-.18;
  leisure?.tv.seated(on);
 }
 function clearNeighbor(){neighbor?.dispose();neighbor=null;}
 function enter201(toast){
   clearNeighbor();
   if(!hasHome)return;
   apartment??=buildHome(T,m,home);
   if(party)leisure??=partyHome(T,m,home,party,dispatch,sitForTV);
   inside=true;home.visible=true;hall.visible=false;x=homeEntry.x+.51;z=homeEntry.z;y=0;yaw=Math.PI/2;pitch=-.065;
   toast?.('3 栋 201 · 家中','走近客厅的沙发摆玩具，平板可看动画，电视可看直播。');
 }
 function use(toast){
  if(neighbor){
   if(!neighbor.use(toast)){clearNeighbor();yaw=x>0?-Math.PI/2:Math.PI/2;pitch=-.04;chime?.();}
   return true;
  }
  const a=action();if(a===leaveLabel)return false;
  if(a==='呼叫电梯'){
   const lift=atCall();focusLift=lift;lift.destination=(level()-1)*storey;
   lift.phase=Math.abs(lift.destination-lift.y)<.005?'opening':'closing';if(lift.phase==='opening')chime?.();
  }
  if(a==='电梯选层'){
   picker.hidden=false;
   for(const b of picker.querySelectorAll('[data-floor]'))b.setAttribute('aria-current',String(Number(b.dataset.floor)===level()));
   const selection=picker.querySelector('[aria-current=true]');selection.focus({preventScroll:true});selection.scrollIntoView({block:'nearest'});
  }
  if(a==='阅读邻里公告')toast?.(number+' 栋 · 邻里公告','小件可暂放门厅置物架。电梯旁留出通行空间。');
  if(inside&&leisure?.use(a))return true;
  if(a==='进入 201'&&hasHome)enter201(toast);
  else if(a.startsWith('进入 ')){
   // Reserve the range above the street map's unsigned 32-bit building IDs.
   const tower={kind:0,seed:0x100000000+number,levels:floors,size:2,x:streetX,z:streetZ,
    name:'华地润园 '+number+' 栋',label:'住宅',accent:'#42635c'};
   const info=suiteInfo(tower,1,level(),x>0?1:2);
   neighbor=buildingRoom(T,m,tower,seated,dispatch,info);
   chime?.();toast(tower.name+' · '+info.number+' 室',info.name+' · 原门返回门厅');
  }
  if(a==='返回二楼门厅'){leisure?.stop();inside=false;home.visible=false;hall.visible=true;x=4.20;z=.0;y=storey;yaw=-Math.PI/2;pitch=0;}
  if(a==='拉开次卧门'||a==='关上次卧门'){
   if(screenTarget&&apartment.onScreenTrack(x,z))toast?.('次卧门','请让开门轨');
   else screenTarget=1-screenTarget;
  }
  if(a.includes('灯光')||a.includes('采光'))lamps=!lamps;
  return true;
 }
 // Route through the same apartment collision, hall, lift doors and cab as manual play.
 function leaveHome(){
  if(!inside||neighbor)return null;
  if(onSofa)sitForTV(false);
  const path=walkRoute(x,z,homeEntry.x+.51,homeEntry.z,apartment.clear,.18);
  if(!path)return null;
  const lift=lifts[0];let phase=0;
  return dt=>{
   function go(X,Z){
    const d=Math.hypot(x-X,z-Z),f=Math.min(1,dt*2.5/(d||1e-6));
    if(d>.04)yaw=Math.atan2(X-x,Z-z);
    walk(x+(X-x)*f,z+(Z-z)*f);return near(X,Z,.036);
   }
   if(phase===0){
    if(path.length){
     const [X,Z,a]=followLeg(path,x,z,dt*2.35);yaw=a;walk(X,Z);
    }
    if(!path.length&&action()==='返回二楼门厅'){use();phase++;}
    return '前往 201 室门口';
   }
   if(phase===1){
    if(go(0,-1.2)){if(action()==='呼叫电梯')use();phase++;}
    return '前往 A 梯';
   }
   if(phase===2){
    if(lift.phase==='open'&&Math.abs(lift.y-storey)<.01&&go(0,-3.3)){
     lift.destination=0;lift.phase='closing';phase++;
    }
    return '等候并进入电梯';
   }
   if(phase===3){
    if(lift.phase==='open'&&lift.y===0)phase++;
    return '乘电梯下一楼';
   }
   return go(0,1.68)?'outside':'走向北门';
  };
 }
 function frame(renderer,aspect,keys,dt,now,toast){
  if(neighbor)return neighbor.frame(renderer,aspect,keys,dt,now,toast);
  ride(dt);
  if(inside){leisure?.update(dt);if(!screenTarget&&screen>0&&apartment.onScreenTrack(x,z))screenTarget=1;
   screen+=Math.sign(screenTarget-screen)*Math.min(Math.abs(screenTarget-screen),dt*1.7);apartment.update(screen,lamps);}
  const evening=inside&&!lamps;sky.intensity=evening?.84:inside?2.18:1.74;sky.color.set(inside?'#f8fcff':'#fff4e0');sky.groundColor.set(inside?'#c7c9c2':'#9b9c93');
  sun.intensity=evening?.78:inside?1.33:1.65;sun.color.set(evening?'#ffb975':inside?'#fff5e3':'#ffebc9');
  scene.background.set(evening?'#bf9c87':'#c7d6d6');
  if(picker.hidden){
   yaw+=dt*1.85*(+(keys.has('KeyQ')||keys.has('ArrowLeft'))-+(keys.has('KeyE')||keys.has('ArrowRight')));
   const f=+(keys.has('KeyW')||keys.has('ArrowUp'))-+(keys.has('KeyS')||keys.has('ArrowDown')),s=+keys.has('KeyD')-+keys.has('KeyA');
   const stride=dt*(keys.has('ShiftLeft')?3.66:2.40)/Math.max(1,Math.hypot(f,s));
   if(f||s){if(onSofa)sitForTV(false);walk(x+(Math.sin(yaw)*f-Math.cos(yaw)*s)*stride,z);walk(x,z+(Math.cos(yaw)*f+Math.sin(yaw)*s)*stride);}
  }
  camera.userData.tightStride=inside&&!apartment.clear(x,z,.62);
  camera.userData.eyeHeight=onSofa?1.21:1.54;camera.userData.seated=onSofa;
  const eye=(inside?0:y)+camera.userData.eyeHeight;camera.position.set(x,eye,z);
  camera.lookAt(x+Math.sin(yaw)*9,eye+Math.tan(pitch)*9,z+Math.cos(yaw)*9);
  if(aspect!==camera.aspect){camera.aspect=aspect;camera.updateProjectionMatrix();}renderer.render(scene,camera);
 }
 function drawMap(g){
  if(neighbor)return neighbor.drawMap(g);
  g.fillStyle='#233b35';g.fillRect(0,0,196,196);const scale=inside?14:11,ox=inside?32:96,oz=inside?28:135;
  const rect=(a,b,c,d,color)=>{g.fillStyle=color;g.fillRect(ox+a*scale,oz+b*scale,(c-a)*scale,(d-b)*scale);};
  if(inside)drawHomePlan(g,ox,oz,scale);
  else{rect(-4.9,-2.2,4.9,2.2,'#beb7a4');rect(-4.9,-7.5,-2.2,-2.2,'#859888');for(const l of lifts)rect(l.x-1.06,-4.8,l.x+1.06,-2.2,'#d3b382');}
  g.save();g.translate(ox+x*scale,oz+z*scale);g.rotate(-yaw);g.fillStyle='#f9ce70';g.beginPath();g.moveTo(0,6);g.lineTo(-4,-4);g.lineTo(4,-4);g.closePath();g.fill();g.restore();
  g.fillStyle='#f2e8cf';g.font='bold 13px sans-serif';g.fillText(inside?'201  '+homeName(x,z):level()+'F   '+(aboard?aboard.id+' 梯':number+' 栋门厅'),12,18);
 }
 const visit={key:entry.key,exitYaw:entry.exitYaw,get name(){return inside?'201 · '+homeName(x,z):'华地润园 '+number+' 栋 · '+level()+'F';}};
 return {visit,frame,use,enter201,leaveHome,drawMap,get mode(){return neighbor?.mode;},get prompt(){return neighbor?neighbor.prompt:action();},get position(){return neighbor?.position??[x,z,yaw];},
  get location(){const lift=aboard??focusLift;
   return {number,floors,floor:inside?2:level(),elevation:y,cabFloor:levelFor(lift),inHome:inside,onSofa,aboard:Boolean(aboard),
    phase:lift.phase,opening:lift.opening,lift:lift.id,screen,lamps,area:inside?homeName(x,z):'门厅'};},
  scene,
  orbit(dx,dy,center){if(neighbor)return neighbor.orbit(dx,dy,center);if(picker.hidden){yaw-=dx*.005;pitch=center?0:clamp(pitch-dy*.003,-1.48353,1.48353);}},
  dispose(){clearNeighbor();leisure?.stop();picker.remove();release(scene);apartment?.dispose();glass.dispose();scene.clear();}
 };
}
