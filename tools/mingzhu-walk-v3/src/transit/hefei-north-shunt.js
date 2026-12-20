// A single extra shunting consist on a verified, unused window of one mapped
// Hefei North siding. This is a game service; no dispatch or real departure times.
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {linePose,pivot} from '../landmarks/hub-kit.js';
import {northRailKey,northFreightBody} from './hefei-north-freight.js';

export const northShuntWay='666209528';
export const northShuntWindow=Object.freeze([1581,1788]);
const offsets=[0,17.70,35.40],half=8.85,centres=[1630,1778],radius=.411;
const axle=[-6.06,-4.44,4.44,6.06],gauge=.72,period=72,range=238;
const iron='#3a4144',chrome='#899395',red='#a7443d',orange='#d5a342',glass='#405762';
const ease=t=>t*t*(3-2*t);
export function northDeparture(time){
 const t=(time%period+period)%period,forward=t<36;
 const local=forward?t:t-36,phase=local<4?'停稳':local<33?'调车运行':'端部停车';
 const f=ease(Math.max(0,Math.min(1,(local-4)/29)));
 return {distance:centres[0]+(centres[1]-centres[0])*(forward?f:1-f),direction:forward?1:-1,phase};
}
export function northShuntPlan(site,rail,ground){
 if(site?.key!==northRailKey)return null;
 const way=rail?.find(([id])=>String(id)===northShuntWay);
 if(!way||way[2]!==0||way[3].length!==31)return null;
 const shape=linePose(way[3].map(([x,z,y=0])=>[x,z,ground(x,z)+y]));
 const from=shape.point(northShuntWindow[0]),to=shape.point(northShuntWindow[1]);
 // If the survey ever changes, do not assume the measured envelope covers it.
 if(Math.abs(shape.length-1991.409632)>.20||
    Math.hypot(from[0]-6135.32,from[1]+15452.12)>1.2||
    Math.hypot(to[0]-6113.93,to[1]+15247.16)>1.7)return null;
 const tyre=(d,side=0)=>{
  const p=shape.at(d,1);
  return {...p,x:p.x+Math.cos(p.heading)*side*gauge,z:p.z-Math.sin(p.heading)*side*gauge,
   y:p.y+.115+.095/Math.cos(p.pitch)};
 };
 function carriage(d){
  const a=tyre(d-5.25),b=tyre(d+5.25),dx=b.x-a.x,dz=b.z-a.z;
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,z:(a.z+b.z)/2,
   heading:Math.atan2(dx,dz),pitch:-Math.atan2(b.y-a.y,Math.hypot(dx,dz))};
 }
 const activeBounds=[centres[0]-offsets.at(-1)-half,centres[1]+half];
 if(activeBounds[0]<northShuntWindow[0]||activeBounds[1]>northShuntWindow[1])return null;
 return {shape,tyre,carriage,offsets,half,axle,activeBounds,
  state(time){const q=northDeparture(time);return {...q,cars:offsets.map(o=>carriage(q.distance-o))};}};
}

function chassis(k,engine){
 const L=16.2,w=engine?2.94:2.91;
 k.box(0,.879,0,w,.371,L,iron);
 k.box(0,1.16,0,w+.17,.257,L-.26,chrome);
 for(const a of [-1,1]){
  k.box(0,.78,a*5.25,2.45,.48,3.14,iron);
  k.box(0,.88,a*(L/2+.322),.513,.29,.815,iron);
  for(const u of [-1,1])k.box(u*1.36,1.046,a*(L/2-.085),.065,.30,.14,chrome);
 }
}
function diesel(k){
 chassis(k,true);
 k.box(0,2.037,-1.80,2.18,1.65,10.87,orange);
 k.box(0,2.619,3.80,2.98,2.28,3.84,red);
 k.box(0,2.064,6.56,2.24,1.63,2.66,orange);
 k.box(0,3.822,3.80,3.07,.208,4.07,iron);
 k.box(0,2.975,-1.80,2.22,.179,10.87,iron);
 k.box(0,2.969,6.56,2.21,.170,2.62,red);
 for(const a of [-1,1]){
  k.box(a*1.526,1.245,-.75,.065,.132,14.08,red);
  k.box(a*1.499,3.077,3.82,.051,.85,2.48,glass);
  k.box(a*.703,3.104,5.732,1.252,.798,.058,glass);
  k.box(a*.703,3.104,1.862,1.252,.798,.058,glass);
  k.box(a*1.094,2.128,-1.20,.056,.458,4.34,'#7c583e');
  for(let i=0;i<11;i++)k.box(a*1.128,2.128,-3.08+i*.365,.062,.448,.071,iron);
  k.box(a*.778,2.71,7.882,.318,.245,.108,'#e9deae');
  k.box(a*.785,1.715,-7.238,.363,.217,.096,'#b1453d');
  for(const e of [-1,1]){
   for(let j=0;j<3;j++)k.box(a*1.33,.51+j*.142,e*7.51,.288,.059,.72,chrome);
   for(let j=0;j<3;j++)k.box(a*1.38,1.71,e*(6.33+j*.65),.071,.93,.061,iron);
   k.box(a*1.38,2.14,e*7.02,.070,.091,1.541,iron);
   for(let j=0;j<4;j++)k.box(a*(.29+j*.209),.916,e*8.15,.106,.41,.119,j%2?inkOrange:inkRed,0,0,-.48);
  }
 }
 k.box(0,3.15,-2.97,.69,.36,.63,iron);
}
const inkOrange='#d4ab53',inkRed='#403e3c';

export function northShuntTrain(ctx,parent,site){
 const plan=site.northShunt;if(!plan)return null;
 const {T,materials}=ctx,root=pivot(T,parent,'合肥北 · 独立货场调车（游戏模拟）',site.x,0,site.z);
 root.visible=false;
 const cars=['调车机车','双20英尺平车','40英尺平车'].map((name,i)=>{
  const shell=pivot(T,root,name),k=landmarkKit(T,materials,shell,()=>0);
  if(i===0)diesel(k);else{chassis(k,false);northFreightBody(k,i,16.2,0);}
  k.finish();return shell;
 });
 const wheels=new T.InstancedMesh(materials.round,materials.shape,cars.length*16);
 wheels.name='合肥北调车 · 联合轮组';wheels.instanceMatrix.setUsage(T.DynamicDrawUsage);
 wheels.castShadow=true;wheels.receiveShadow=true;root.add(wheels);
 const stamp=new T.Object3D(),c=new T.Color();
 for(let i=0;i<wheels.count;i++)wheels.setColorAt(i,c.set(i%2?chrome:iron));
 let last=Infinity;
 function update(t,viewer){
  const x=(viewer?.x??site.x)-site.x,z=(viewer?.z??site.z)-site.z;
  root.visible=!viewer?.flight&&x*x+z*z<range*range;
  if(!root.visible)return;
  const q=northDeparture(t);
  root.userData.running={...q,way:northShuntWay};
  if(last===q.distance)return;
  last=q.distance;
  for(const [i,o] of cars.entries()){
   const d=q.distance-offsets[i],p=plan.carriage(d);
   o.position.set(p.x-site.x,p.y,p.z-site.z);o.rotation.set(p.pitch,p.heading,0,'YXZ');
   for(const [j,z] of axle.entries())for(const [a,s] of [-1,1].entries()){
    const at=plan.tyre(d+z,s),dx=Math.cos(at.heading)*s,dz=-Math.sin(at.heading)*s;
    stamp.rotation.set(at.pitch,at.heading,Math.PI/2,'YXZ');
    stamp.position.set(at.x-site.x,at.y+radius,at.z-site.z);
    stamp.scale.set(radius*2,.256,radius*2);stamp.updateMatrix();
    const n=i*16+j*4+a*2;wheels.setMatrixAt(n,stamp.matrix);
    stamp.position.x+=dx*.137;stamp.position.z+=dz*.137;stamp.scale.set(.385,.042,.385);
    stamp.updateMatrix();wheels.setMatrixAt(n+1,stamp.matrix);
   }
  }
  wheels.instanceMatrix.needsUpdate=true;
  // Dynamic wheel geometry is always bounded by three car lengths, not a city-wide actor.
  const p=plan.carriage(q.distance-offsets[1]);
  (wheels.boundingSphere??=new T.Sphere()).center.set(p.x-site.x,p.y+1,p.z-site.z);
  wheels.boundingSphere.radius=28;
 }
 return {root,plan,update};
}
