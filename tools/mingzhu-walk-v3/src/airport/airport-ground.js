import {actor,walk} from '../gameplay/daily-life.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';
import {landmarkKit,printBoard} from '../landmarks/landmark-kit.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {suitcase} from './airport-boarding.js';

const PI=Math.PI,limestone='#dddcd0',chassis='#435158',wheel='#303539',trim='#a8b7b8',ochre='#c99a4c';

function tires(k,axles,half,r){
  for(const axle of axles)for(const dir of [-1,1]){
    k.cyl(dir*half,r,axle,r*2,.168,r*2,wheel,0,0,PI/2);
    k.cyl(dir*(half+.092),r,axle,r*1.04,.022,r*1.04,'#89969a',0,0,PI/2);
  }
}

function tugBody(T,materials,group){
  const k=landmarkKit(T,materials,group,()=>0),paint=cityFinish(materials.shape.clone(),'paint');
  const glass=new T.MeshStandardMaterial({color:0x4e737c,roughness:.20,metalness:.39,transparent:true,opacity:.64,depthWrite:false});
  tires(k,[-.86,.87],.70,.269);
  k.box(0,.47,0,1.46,.29,2.69,chassis);
  k.finishBox(paint,0,.79,.60,1.47,.39,1.67,limestone);
  k.finishBox(paint,0,1.54,-.46,1.48,.11,1.28,limestone);
  for(const x of [-.675,.675]){
    for(const z of [-1.03,.12])k.box(x,1.15,z,.076,.77,.083,limestone);
    k.finishBox(glass,x,1.197,-.46,.025,.63,1.12,'#d5dfdc');
    k.box(x,1.126,.36,.12,.245,.096,chassis);
  }
  k.finishBox(glass,0,1.17,.104,1.30,.68,.039,'#d5dfdc');
  k.box(0,.952,-.57,.52,.30,.39,'#465455');
  k.box(0,.63,1.428,1.43,.07,.16,ochre);
  for(const x of [-.515,.515]){
    k.box(x,.77,1.451,.223,.126,.042,'#e8e3c7');
    k.box(x,.62,-1.385,.152,.076,.047,'#985b53');
  }
  k.box(0,.44,-1.455,.52,.103,.33,chassis);
  k.finish();
  const lamp=new T.Mesh(materials.round,new T.MeshBasicMaterial({color:0xffbc4f}));
  lamp.name='地勤牵引车 · 琥珀警示灯';lamp.position.set(.49,1.66,-.36);lamp.scale.set(.147,.149,.147);group.add(lamp);
  return lamp;
}

export function bagCart(T,materials,group,canopy){
  const k=landmarkKit(T,materials,group,()=>0);
  tires(k,[-.63,.65],.67,.192);
  k.box(0,.40,0,1.40,.16,1.94,chassis);
  k.box(0,.49,0,1.47,.048,1.97,trim);
  for(const dir of [-1,1]){
    for(const end of [-.94,.94])k.box(dir*.699,.84,end,.046,.75,.054,trim);
    for(const y of [.635,.944])k.box(dir*.704,y,0,.068,.048,1.94,trim);
    k.box(0,.59,dir*.96,1.44,.094,.048,ochre);
  }
  k.rod(-.25,.41,.92,0,.37,1.53,.057,trim);k.rod(.25,.41,.92,0,.37,1.53,.057,trim);
  if(canopy)k.box(0,1.22,0,1.52,.10,2.14,'#718e93');
  for(const [i,[x,z]] of [[-.32,-.54],[.13,-.61],[.39,.17],[-.36,.46],[.23,.63]].entries()){
    suitcase(k,x,.51,z,['#8a685d','#5c777f','#688381','#594c4c','#72766b'][i]);
  }
  k.finish();
}

function loader(T,materials,k,root){
  const x=6.48,z=-9.08;
  k.box(x,.445,z,4.00,.41,1.11,chassis);
  k.box(x+.57,.68,z+.023,2.74,.20,1.28,limestone);
  for(const X of [x-1.48,x+1.34])for(const Z of [z-.56,z+.56]){
    k.cyl(X,.228,Z,.456,.195,.456,wheel,0,PI/2);
    k.cyl(X,.228,Z+Math.sign(Z-z)*.101,.226,.019,.226,trim,0,PI/2);
  }
  const near=9.95,far=1.68,liftHeight=u=>.96+(near-u)*.257;
  for(let u=far+.10;u<near;u+=.224){
    k.box(u,liftHeight(u),z,.229,.07,.76,Math.round(u/.224)%2?'#50595c':'#626e6d',0,0,-.252);
  }
  for(const Z of [z-.426,z+.426])k.rod(near,liftHeight(near)+.073,Z,far,liftHeight(far)+.073,Z,.082,trim);
  for(const shift of [-.32,.32]){
    k.rod(x-1.10,.61,z+shift,x+1.27,liftHeight(x+1.27)-.13,z+shift,.058,trim);
    k.rod(x+1.02,.62,z+shift,x-1.31,liftHeight(x-1.31)-.15,z+shift,.063,trim);
  }
  const hatchX=y=>2.004*Math.sqrt(1-((y-4.22)/1.985)**2);
  for(let i=0;i<7;i++){
    const y=3.19+i*.131;
    k.box(hatchX(y),y,z,.060,.141,1.51,i%3===0?'#3f4a4e':'#344248',0,0,-.45);
  }
  for(const y of [3.113,4.112])k.box(hatchX(y)+.02,y,z,.077,.057,1.59,trim);
  for(const side of [-1,1])k.rod(hatchX(3.13)+.032,3.13,z+side*.786,hatchX(4.12)+.033,4.12,z+side*.786,.061,trim);
  k.box(2.30,4.40,z,.92,.073,1.58,limestone,0,0,.61);
  for(const side of [-1,1])k.rod(2.10,4.10,z+side*.69,2.65,4.595,z+side*.69,.036,trim);
  const carry=new T.Group();carry.name='装卸车 · 输送中的行李';root.add(carry);
  const bag=landmarkKit(T,materials,carry,()=>0);suitcase(bag,0,0,0,'#758991');bag.finish();
  return time=>{
    const u=far+(near-far)*((time*.145)%1);
    carry.visible=u>far+.18&&u<near-.12;
    carry.position.set(u,liftHeight(u)+.046,z);carry.rotation.set(0,PI/2, -.134);
  };
}

export function airportGroundService(ctx,parent,ground,plane,index,solid){
  const {T,materials}=ctx,{x,z,yaw,airline}=plane,c=Math.cos(yaw),s=Math.sin(yaw);
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const base=ground(x,z)+.165,height=(u,v)=>ground(...at(u,v))+.165-base;
  const root=new T.Group();root.name='停机坪地勤 · '+airline.gate;root.position.set(x,base,z);root.rotation.y=yaw;parent.add(root);
  const k=landmarkKit(T,materials,root,height),paint=cityFinish(materials.shape.clone(),'roadPaint');
  for(const side of [-1,1])for(let v=-16;v<13;v+=2.52)k.finishBox(paint,17.48+side*2.63,.013,v,.103,.021,1.65,'#e3e0c6');
  for(const side of [-1,1]){
    k.box(side*3.628,.066,-3.39,.395,.106,.226,ochre,0,-.255);
    k.box(side*3.628,.066,-2.22,.395,.106,.226,ochre,0,.255);
  }
  for(const u of [4.9,8.2,11.2]){
    k.cyl(u,.052,-12.34,.34,.090,.34,chassis);
    k.cyl(u,.251,-12.34,.154,.39,.157,'#bb7850');
    k.cyl(u,.298,-12.34,.178,.069,.179,limestone);
  }
  k.finishBox(paint,3.88,.415,10.4,1.04,.62,1.38,'#7a98a0');
  k.box(3.88,.135,10.4,1.16,.15,1.55,chassis);
  k.box(3.89,.79,10.39,.98,.090,1.29,trim);
  k.box(3.88,.48,11.119,.78,.292,.041,'#4a5c60');
  for(let i=-3;i<=3;i++)k.box(3.88+i*.096,.493,11.146,.023,.207,.029,trim);
  k.rod(3.37,.25,10.32,2.89,.045,10.73,.045,chassis);
  k.rod(2.89,.046,10.73,1.66,.05,10.75,.045,chassis);
  k.rod(1.66,.05,10.75,1.52,.71,11.01,.044,chassis);
  solid(...at(3.88,10.4),.55,.73,.78,0,yaw);
  const advanceLoad=loader(T,materials,k,root);
  solid(...at(6.10,-9.08),2.18,.67,1.85,0,yaw);
  const sign=[12.77,10.9],panel='#485e64';
  k.box(sign[0],1.03,sign[1],1.18,.78,.08,panel);
  k.face(sign[0],1.035,sign[1]+.047,1.13,.73,printBoard({tag:airline.gate+' · 停机坪展示',title:'行李装卸',sub:'地服车辆 · 牵引与运送',color:panel}),0,true,288);
  for(const u of [12.35,13.19])k.cyl(u,.41,sign[1],.063,.84,.063,trim);
  k.finish();

  const route=pathLine([[20.65,12.15],[17.04,11.34],[15.52,6.91],[14.07,-5.52],[12.34,-9.25],[9.95,-9.32],
    [11.97,-13.15],[17.88,-15.47],[20.65,-12.25],[20.65,12.15]]);
  const stop=route.locate(9.95,-9.32,.39),speed=2.15,wait=6.8,pauseAt=stop/speed,cycle=route.length/speed+wait;
  const tug=new T.Group();tug.name=airline.gate+' · 地勤牵引车';root.add(tug);
  const lamp=tugBody(T,materials,tug);
  const carts=[0,1].map(i=>{const cart=new T.Group();cart.name=airline.gate+' · 行李拖斗';root.add(cart);bagCart(T,materials,cart,!i);return cart;});
  const workers=[actor(ctx,root,2,false,'staff'),actor(ctx,root,1,false,'staff')];
  for(const w of workers)w.group.name='停机坪 · 地勤人员';
  const pose=(vehicle,d)=>{
    const [u,v,heading]=route.at((d+route.length)%route.length);
    vehicle.position.set(u,height(u,v),v);vehicle.rotation.y=heading;
  };
  return (player,time)=>{
    const d=Math.hypot(player.x-x,player.z-z);
    root.visible=!player.overview&&d<167;
    if(!root.visible)return;
    const t=Math.max(0,time+index*10.3),phase=t%cycle;
    const distance=Math.min(phase,pauseAt)*speed+Math.max(0,phase-pauseAt-wait)*speed;
    pose(tug,distance);for(const [j,cart] of carts.entries())pose(cart,distance-3.08-j*2.42);
    lamp.visible=t%1.12<.56;
    advanceLoad(t);
    const f=(1-Math.cos(t*.263))*.5,wy=3.79+f*5.43,wz=-10.67;
    walk(workers[0],t,wy,height(wy,wz),wz,Math.sin(t*.263)>0?PI/2:-PI/2,.57);
    walk(workers[1],t,11.24,height(11.24,-7.29),-7.29,-PI*.53,0);
  };
}
