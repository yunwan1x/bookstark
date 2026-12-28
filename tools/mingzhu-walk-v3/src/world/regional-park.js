import {landmarkKit,pathLamp} from '../landmarks/landmark-kit.js';
import {ringMesh} from '../landmarks/swan/swan-lake.js';
import {ringMesh as courtyardRingMesh} from '../landmarks/swan/swan-lake.js';
import {openWater} from '../environment/water-surface.js';
import {atmosphere} from '../environment/atmosphere.js';
import {groundFinish} from '../rendering/ground-finishes.js';
import {roll,heldPlot,precinct} from './district-mods.js';
import {chooseTree} from '../environment/trees.js';
import {randomStream} from '../core/city-simulation.js';
import {actor,walk} from '../gameplay/daily-life.js';
import {hubFinish,pivot,panel,linePose,hubVehicle,cloud,steel,charcoal,ocean} from '../landmarks/hub-kit.js';
import {rideWindow} from '../transit/ride-window.js';
const pi=Math.PI,tau=pi*2,red='#c74a41',gold='#efb943',wood='#8a5b3e';
const colors=[red,gold,'#298e97','#925294',ocean,'#d17345'];
const themes={city:['城市花园','#2c7256'],kids:['儿童乐园','#a25730'],wood:['林荫步道','#2c5746'],garden:['花境游园','#894f6c'],wetland:['亲水栈道','#27787c'],theme:['主题乐园','#963546']};
function motor(duration,move,name,exit){
 let active=false;
 return {tick(t){if(!active)move((t%duration)/duration);},trip(){
  active=true;return {name,exit,at(t){const q=Math.min(1,t/duration);return {...move(q),complete:q>=1};},end(){active=false;}};
 }};
}
function wheel(ctx,parent,X,Z,R,at,rimTint=cloud){
 const {T,materials}=ctx,y=R+5.2;
 const base=pivot(T,parent,'摩天轮',X,0,Z),fixed=landmarkKit(T,materials,base,()=>0);
 for(const a of [-1,1])for(const b of [-1,1]){
  fixed.rod(a*R*.51,.19,b*5,0,y,b*2.56,1.27,cloud);
  fixed.box(a*R*.51,.6,b*5,3.2,1.14,3.46,steel);
 }
 fixed.cyl(0,y,0,4.32,6.41,4.32,red,0,pi/2);fixed.finish();
 const rim=pivot(T,base,'轮辋',0,y),k=landmarkKit(T,materials,rim,()=>0),pods=[];
 const N=20;
 for(let i=0;i<N;i++){
  const u=tau*i/N,v=tau*(i+1)/N,x=R*Math.sin(u),h=-R*Math.cos(u);
  for(const side of [-1,1]){
   k.rod(x,h,side,Math.sin(v)*R,-Math.cos(v)*R,side,.39,rimTint);
   k.rod(0,0,-side,x,h,side,.158,steel);
  }
  k.rod(x,h,-1.51,x,h,1.51,.28,red);
  const pod=pivot(T,rim,'吊舱',x,h),b=landmarkKit(T,materials,pod,()=>0);
  b.box(0,-2.26,0,2.97,.82,2.51,colors[i%6]);
  b.finishBox(hubFinish(T,'glass'),0,-1.38,0,2.91,1.13,2.39,cloud);
  b.box(0,-.73,0,3.18,.2,2.64,cloud);
  for(const s of [-1,1])b.rod(0,.12,s,-.72,-.91,s,.108,steel);
  b.finish();pods.push(pod);
 }
 k.finish();
 return motor(58,f=>{
  rim.rotation.z=tau*f;for(const p of pods)p.rotation.z=-tau*f;
  return {...at(X+R*Math.sin(tau*f),y-R*Math.cos(tau*f)-1.29,Z-1.39),yaw:pi};
 },'摩天轮 · 鸟瞰园区','下摩天轮');
}
function merry(ctx,parent,X,Z,R,at,capture){
 const {T,materials}=ctx,g=pivot(T,parent,'旋转木马',X,0,Z),k=landmarkKit(T,materials,g,()=>0);
 k.cyl(0,.34,0,R*2,.62,R*2,wood);k.cyl(0,3.06,0,R*.38,5.38,R*.38,red);
 k.cyl(0,5.27,0,2.12*R,.58,2.12*R,gold);
 for(let i=0;i<28;i++){
  const a=tau*i/28;
  k.rod(0,8,0,Math.sin(a)*R,5.41,Math.cos(a)*R,.38,i%2?red:cloud);
  k.ball(Math.sin(a)*R,5.1,Math.cos(a)*R,.33,.36,.33,'#ffebb0');
 }
 const horses=[];
 for(let i=0;i<12;i++){
  const a=tau*i/12,x=Math.sin(a)*.74*R,z=Math.cos(a)*.74*R;
  k.cyl(x,2.86,z,.069,4.83,.069,gold);
  const h=pivot(T,g,'木马',x,1.41,z,a+pi/2);horses.push(h);
  const b=landmarkKit(T,materials,h,()=>0),paint=colors[i%6];
  b.ball(0,0,0,.74,.73,1.78,cloud);b.box(0,.185,0,.78,.39,.74,paint);
  b.rod(0,.16,.45,0,.9,.81,.41,cloud);b.ball(0,.94,.91,.43,.48,.77,cloud);
  for(const j of [-1,1]){b.ball(.18*j,1,.98,.093,.093,.093,charcoal);
   for(const a of [-1,1])b.rod(j*.21,-.19,a*.47,j*.24,-.71,a*.72,.14,steel);}
  b.finish();
 }
 k.finish();
 capture(g);
 return motor(16,f=>{
  g.rotation.y=tau*f;horses.forEach((h,i)=>h.position.y=1.82+.32*Math.sin(6*pi*f+i));
  return {...at(X+Math.sin(tau*f)*R*.74,horses[0].position.y+1.3,Z+Math.cos(tau*f)*R*.74),yaw:tau*f+pi/2};
 },'旋转木马','离开木马');
}
// Decorative upper crown over the existing gold disc. Opposite independent
// vertices retain normal directions for the stock front-side and shadow passes.
function carouselCrown(ctx,root,R){
 const {T,materials}=ctx,step=tau/28;
 // The packaged renderer supplies the original triangulator; portable Three
 // also exposes its genuine ShapeUtils/Earcut interface for simple rings.
 let triangulation=T;
 if(typeof T.triangulate!=='function'){
  if(typeof T.ShapeUtils?.triangulateShape!=='function')throw new TypeError('Carousel crown triangulation unavailable');
  triangulation={BufferGeometry:T.BufferGeometry,Float32BufferAttribute:T.Float32BufferAttribute,triangulate(flat,holes){
   if(holes.length)throw new TypeError('Carousel crown expects a simple ring');
   const points=Array.from({length:flat.length/2},(_,i)=>new T.Vector2(flat[2*i],flat[2*i+1]));
   return T.ShapeUtils.triangulateShape(points,[]).flat();
  }};
 }
 const facet=ringMesh(triangulation,[[0,0],[0,1],[Math.sin(step),Math.cos(step)],[0,0]],[],(x,z)=>x===0&&z===0?1:0);
 const positions=Array.from(facet.attributes.position.array);
 facet.setAttribute('position',new T.Float32BufferAttribute([...positions,...positions],3));
 facet.setIndex([1,2,0,4,3,5]);
 facet.computeVertexNormals();
 const k=landmarkKit(T,materials,root,()=>0);
 for(let i=0;i<28;i++)k.part(facet,materials.shape,0,5.41,0,R,2.59,R,i%2?red:cloud,i*step);
 k.finish();
 return facet;
}
function coaster(ctx,parent,r,at){
 const {T,materials}=ctx,k=landmarkKit(T,materials,parent,()=>0),list=[];
 // Sample by horizontal distance, integrate energy on the drop and cap
 // the station approach. Each bogie follows its own section of curve.
 for(let i=0;i<180;i++){
  const a=i*tau/180,h=3.12+r*(.205*Math.sin(a*.5)**4+.098*Math.sin(a)**4);
  list.push([r*.55*Math.sin(a),r*(.441-.178*Math.cos(a)),h]);
 }
 const path=linePose(list,true),stamps=[0];
 for(let j=0;j<180;j++){
  const [x,z,h]=list[j],[X,Z,H]=list[(j+1)%180],l=Math.hypot(x-X,z-Z),a=Math.atan2(X-x,Z-z);
  const v=j<76?5.9:Math.min(23,Math.sqrt(5.9**2+19.62*Math.max(0,3.12+r*.205-h)),5.9+(180-j)*.65);
  stamps.push(stamps[j]+l/v);
  k.rod(x,h,z,X,H,Z,.5,red);
  for(const b of [-.59,.59])k.rod(x+b*Math.cos(a),h+.26,z-b*Math.sin(a),X+b*Math.cos(a),H+.26,Z-b*Math.sin(a),.16,gold);
  if(j%2===0)k.box(x,h+.18,z,1.67,.13,.31,steel,a);
  if(j%5===0)for(const b of [-1,1])k.rod(x+b*3*Math.cos(a),0,z-b*3*Math.sin(a),x,h,z,.37,ocean);
 }
 k.finish();
 const cars=[];
 for(let j=0;j<5;j++){
  const g=pivot(T,parent,'过山车 · '+(j+1)+' 号车'),b=landmarkKit(T,materials,g,()=>0);
  b.box(0,.68,0,1.79,.58,2.2,gold);b.box(0,1.01,1,1.77,.41,.25,red);
  for(const a of [-1,1]){b.box(a*.46,1.35,-.6,.79,1.24,.29,charcoal);b.box(a*.46,1.42,.24,.64,.086,.1,steel);}
  b.finish();cars.push(g);
 }
 return motor(stamps.at(-1),f=>{
  const t=stamps.at(-1)*f,j=Math.min(179,stamps.findIndex(u=>u>=t)-1);
  const n=j<0?0:j+(t-stamps[j])/(stamps[j+1]-stamps[j]);
  let d=0;for(let i=0;i<n;i++)d+=Math.hypot(list[i][0]-list[(i+1)%180][0],list[i][1]-list[(i+1)%180][1])*Math.min(1,n-i);
  let head;
  cars.forEach((g,i)=>{
   const a=path.at(d-i*2.39),turn=path.at(d-i*2.39+3).heading-a.heading;
   const bank=Math.max(-.37,Math.min(.37,Math.sin(turn)*.83));
   g.position.set(a.x,a.y,a.z);g.rotation.set(a.pitch,a.heading,bank,'YXZ');
   if(!i)head={...at(a.x,a.y+2.16,a.z),yaw:a.heading,pitch:-a.pitch,roll:bank};
  });
  return head;
 },'过山车 · 前排','返回站台');
}
export function gardenMix(s){
 const {x,z,r,kind}=s;
 if(kind==='theme'||r<12||heldPlot(x-r,z-r,x+r,z+r))return;
 const district=precinct(x,z),id=s.key??(x+'/'+z);
 const set=kind==='wetland'?['岸边观鸟','芦苇花境']:kind==='kids'?['彩虹攀爬','沙坑乐园']:
  kind==='wood'?['林间读书','树下棋桌']:kind==='garden'?['花架长廊','芦苇花境']:['花架长廊','树下棋桌','林间读书','健身角'];
 const local=kind==='wetland'?'风帆凉亭':kind==='kids'?'林间吊椅':district.garden;
 const accent=roll(id,'theme',5)<(kind==='kids'||kind==='wetland'?1:3);
 return {name:accent?local:set[roll(id,'leisure',set.length)],tone:district.ink,ground:district.stone,
  edging:roll(id,'edge',3),flower:['#ecc050','#e793af','#bdacd9','#ec8751'][roll(id,'petals',4)]};
}
// Parks use a flat lawn over the terrain. Fit one rigid pad to the higher
// surface at the actual picnic spot, leaving the paths and tram at park level.
export function gardenPad(s,ground){
 const h=Math.min(1,s.r/27),x=-.31*s.r,z=.31*s.r,base=ground(s.x,s.z);
 let rise=0,low=Infinity;
 for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
  const delta=ground(s.x+x+i*2.08*h,s.z+z+j*1.42*h)-base;
  rise=Math.max(rise,delta);low=Math.min(low,delta);
 }
 return {x,z,h,rise,depth:rise+.129-Math.max(0,low)};
}
// Reuse the established outdoor bookcase stock. The low reading profile has
// one shelf and seven full-height books, within the original pergola pad.
function outdoorBookcase(k,{x,z,h},mix,low=false){
 const timber='#986844';
 const block=(u,y,v,w,H,d,c,role,slot)=>{
  let X=u*h,Z=v*h,W=w*h,D=d*h;
  if(low){
   X*=.413;W*=.413;Z=(Z+.46*h)*(.24/.94)+1.18*h;D*=.24/.94;
   if(role==='back'||role==='side'){const bottom=.079,under=.65-.173/2;y=(under+bottom)/2;H=under-bottom;}
   if(role==='shelf')y=.20;
   if(role==='book'){X=slot*.1565*h;W*=13/7;y=.2365+H/2;}
   if(role==='top')y=.65;
  }
  k.box(x+X,y,z+Z,W,H,D,c);
 };
 block(0,1.114,-.72,2.917,1.976,.12,mix.tone,'back');
 for(const a of [-1,1])block(a*1.43,1.093,-.551,.115,1.987,.492,timber,'side');
 for(let i=0;i<(low?1:4);i++){
  block(0,.415+i*.422,-.507,2.855,.073,.457,timber,'shelf');
  const span=low?3:6;
  for(let j=-span;j<=span;j++){
   const H=.194+.056*((j+7+i)%3);
   block(j*.204,.458+H/2+i*.422,-.476,.176,H,.227,colors[(j+6+3*i)%6],'book',j);
  }
 }
 block(0,2.117,-.46,3.39,.173,.94,mix.tone,'top');
}
function leisureKit(k,{x,z,h,depth},mix){
 k.box(x,.079-depth*.5,z,4.16*h,depth,2.84*h,mix.ground);
 const block=(u,y,v,w,H,d,c)=>k.box(x+u*h,y,z+v*h,w*h,H,d*h,c);
 const pole=(u,v,H)=>k.cyl(x+u*h,H*.5+.08,z+v*h,.104,H,.104,mix.tone);
 const timber='#986844';
 const beam=(a,b,c,d,e,f,w,col)=>k.rod(x+a*h,b,z+c*h,x+d*h,e,z+f*h,w*h,col);
 switch(mix.name){
  case '月洞花墙':{
   for(const a of [-1,1]){
    block(a*1.344,1.048,0,.83,1.91,.18,'#ebdfc7');
    for(const y of [1.986,2.106])block(a*1.34,y,0,.976,.136,.349,mix.tone);
    for(let j=-1;j<=1;j++){
     block(a*1.343+j*.19,1.193,.104,.069,.602,.057,timber);
     block(a*1.343,1.193+j*.19,.138,.543,.061,.059,timber);
    }
    k.leaves(x+1.38*a*h,.42,z+.354*h,.913*h,.75,.343);
   }
   for(let j=0;j<24;j++){
    const u=j*tau/24,v=(j+1)*tau/24;
    beam(Math.cos(u),1.166+Math.sin(u),0,Math.cos(v),1.166+Math.sin(v),0,.177,mix.tone);
   }
   break;
  }
  case '镜面水院':case '星图广场':{
   const water=mix.name==='镜面水院';
   k.cyl(x,.203,z,2.68*h,.193,2.68*h,mix.ground);
   k.cyl(x,.311,z,2.49*h,.037,2.49*h,water?'#6e9fa6':mix.tone);
   for(let j=0;j<9;j++){
    const a=tau*j/9,b=tau*(j+1)/9,Y=n=>water?.705+.312*Math.cos(3*n):1.211+.647*Math.sin(2*n);
    const pt=t=>[.82*Math.sin(t),Y(t),.82*Math.cos(t)];
    beam(.82*Math.sin(a),.323,.82*Math.cos(a),...pt(a),water?.053:.032,water?'#bee1e8':steel);
    if(!water)beam(...pt(a),...pt(b),.041,gold);
    k.ball(x+.82*h*Math.sin(a),Y(a),z+.82*h*Math.cos(a),.141,.153,.141,water?'#deeff3':j%3?gold:cloud);
   }
   k.ball(x,1.31,z,.81*h,.81*h,.81*h,water?mix.tone:gold);
   pole(0,0,1.21);break;
  }
  case '露天书架':
   outdoorBookcase(k,{x,z,h},mix);
   k.bench(x,z+.732*h,2.23*h,pi,.09);break;
  case '音乐花台':
   block(0,.218,0,3.421,.236,1.941,timber);
   for(let i=-5;i<=5;i++){
    const H=1.19+.847*Math.cos(i*.324);
    block(i*.293,.346+H/2,-.929,.222,H,.106,colors[(i+5)%6]);
    block(i*.293,.395+H,-.929,.247,.055,.139,mix.ground);
   }
   for(const a of [-1,1]){
    block(a*1.29,.637,.413,.489,.631,.39,charcoal);
    k.ball(x+a*1.29*h,.637,z+.607*h,.26,.265,.053,steel);
   }
   pole(.082,0,1.451);beam(.082,1.516,0,-.246,1.42,.062,.094,steel);break;
  case '风帆凉亭':case '纸翼廊架':case '林间吊椅':{
   const swing=mix.name==='林间吊椅',wing=mix.name==='纸翼廊架';
   for(const a of [-1,1])for(const b of [-1,1]){
    const u=a*1.45,w=b*.923;
    pole(u,w,wing?2.807:2.463);
    if(!swing)beam(u,wing?2.79:2.469,w,0,wing?2.212:2.91,0,.082,mix.tone);
   }
   for(let j=-5;j<=5;j++){
    const Y=(wing?2.17:swing?2.55:2.918)+(wing?.14:swing?0:-.097)*Math.abs(j);
    block(.318*j,Y,0,swing?.207:.333,.166,2.243,swing?timber:j%2?mix.ground:cloud);
   }
   for(const a of [-1,1]){
    block(0,2.472,a*.92,3.338,.12,.106,mix.tone);
    if(swing)for(const b of [-1,1])beam(1.016*a,2.426,.88*b,1.016*a,.659,.26*b,.046,steel);
   }
   if(swing){
    block(0,.631,0,2.32,.131,.662,timber);
    for(let j=0;j<3;j++)block(0,.772+.178*j,-.261,2.283,.147,.097,mix.tone);
   }else k.bench(x,z,2.19*h,0,.088);
   break;
  }
  case '竹篱菜圃':case '铁轨花境':{
   const rail=mix.name==='铁轨花境';
   for(let j=-5;j<=5;j++){
    if(rail)block(j*.319,.224,0,.179,.132,2.171,timber);
    else block(j*.319,.522,-.951,.083,.867,.099,timber);
    for(const side of [-1,1]){
     k.leaves(x+j*.315*h,.491,z+side*.367*h,.509*h,.602,.148*j);
     k.ball(x+j*.315*h,.661+.097*Math.cos(j),z+side*.412*h,.188,.147,.185,rail?mix.flower:j%2?red:gold);
    }
   }
   for(const a of [-1,1]){
    block(0,.351,a*.696,3.467,.136,.108,rail?steel:timber);
    if(!rail)block(0,.659+a*.223,-.93,3.64,.093,.087,timber);
   }
   break;
  }
  case '岸边观鸟':
   block(0,.164,0,3.6,.151,2.5,timber);
   for(let j=-2;j<=2;j++){pole(j*.81,.93,1.15);block(j*.81,1.31,.93,.82,.12,.17,mix.tone);}
   pole(.22,0,1.29);block(.22,1.49,0,.34,.23,.62,charcoal);break;
  case '彩虹攀爬':case '沙坑乐园':
   block(0,.15,0,3.35,.112,2.58,'#e9bd76');
   if(mix.name==='彩虹攀爬'){
    for(const a of [-1,1])pole(a*1.063,.23,1.71);
    for(let j=0;j<5;j++)block(0,.38+j*.32,.23,2.19,.083,.078,colors[j]);
   }else for(let j=0;j<4;j++)k.cyl(x+h*(j*.51-.813),.35,z,.374,.36,.374,colors[j]);
   break;
  case '林间读书':case '花架长廊':
   for(const a of [-1,1])for(const b of [-1,1])pole(a*1.46,b*.831,2.47);
   for(let j=-4;j<=4;j++)block(j*.438,2.583,0,.22,.158,2.36,timber);
   for(const side of [-1,1]){
    block(0,2.484,side*.84,3.79,.157,.156,mix.tone);
    if(mix.name==='林间读书')k.bench(x,z+side*.71*h,1.92*h,side>0?pi:0,.14);
    else for(let j=-2;j<=2;j++)k.leaves(x+.704*h*j,2.686,z+side*.85*h,.874*h,.44,j*.29);
   }
   break;
  case '树下棋桌':
   pole(0,0,.70);block(0,.83,0,1.211,.114,1.211,'#cbac77');
   for(let j=-3;j<=3;j++){
    block(j*.16,.891,0,.016,.013,1.13,timber);block(0,.891,j*.16,1.13,.013,.016,timber);
    k.cyl(x+j*.16*h,.919,z+Math.sin(2*j)*.33*h,.092,.047,.093,j%2?charcoal:'#f9f5df');
   }
   for(const side of [-1,1])k.cyl(x+side*1.23*h,.378,z,.52*h,.479,.52*h,mix.ground);
   break;
  case '健身角':
   for(let i=-1;i<=1;i++)pole(1.46*i,0,i===1?1.57:2.24);
   block(-.73,2.257,0,1.49,.083,.086,gold);block(.73,1.601,0,1.49,.083,.086,gold);break;
  default:
   for(let i=-3;i<=3;i++){
    block(.43*i,.30,.18*Math.sin(i),.456,.443,1.547,mix.ground);
    k.leaves(x+.43*h*i,.816,z+.25*Math.sin(i),.642,.80,.33*i);
    k.ball(x+.43*h*i,1.12,z+.25*Math.sin(i),.293,.152,.209,mix.flower);
   }
 }
}
// The north spoke starts at the park centre and ends on the existing outer
// loop. Its flat surface is also the source of a small, off-centre animal walk.
export function parkNorthWalk(r){
 const large=r>26,loopWidth=large?4.85:Math.min(2.44,r*.22);
 return {end:-r*.81,loopWidth,width:loopWidth*.83,centreHeight:.142,top:.142+.066/2};
}
// Replace only the anonymous mirror-courtyard disc's original top. Keep its
// indexed stock sides and base, and let the existing water system paint the
// same closed rim in the original world position (with no mirror pass).
function finishMirrorCourtyard(ctx,base,pad){
 const {T,materials:m}=ctx;
 const batches=base.children.filter(o=>o.isInstancedMesh&&o.geometry===m.round&&o.material===m.shape);
 if(batches.length!==1)return;
 const round=batches[0],matrices=round.instanceMatrix,colors=round.instanceColor,stock=m.round;
 const count=round.count,capacity=matrices.count,a=matrices.array,c=colors?.array;
 if(!round.boundingSphere||round.boundingBox!==null||!round.castShadow||!round.receiveShadow||!round.frustumCulled||
   !Number.isInteger(count)||count<1||count>capacity||matrices.itemSize!==16||colors?.itemSize!==3||
   matrices.version!==0||colors?.version!==0||!(a instanceof Float32Array)||!(c instanceof Float32Array)||
   a.length!==capacity*16||c.length!==capacity*3)return;
 const f=Math.fround,d=f(2.49*pad.h),expected=[d,0,0,0,0,f(.037),0,0,0,0,d,0,f(pad.x),f(pad.rise+.311),f(pad.z),1];
 const blue=new T.Color('#6e9fa6').toArray().map(f);
 let row=-1;
 for(let i=0;i<count;i++)if(expected.every((v,j)=>Object.is(v,a[i*16+j]))&&blue.every((v,j)=>Object.is(v,c[i*3+j]))){
  if(row!==-1)return;
  row=i;
 }
 if(row===-1)return;
 const p=stock.attributes.position,n=stock.attributes.normal,index=stock.index?.array,groups=stock.groups;
 if(p?.count!==76||n?.count!==76||!(index instanceof Uint16Array)||index.length!==144||
   groups.length!==3||![[0,72,0],[72,36,1],[108,36,2]].every(([start,count,materialIndex],i)=>
    groups[i].start===start&&groups[i].count===count&&groups[i].materialIndex===materialIndex))return;
 // Follow the actual cap triangles' ordered rim, not a new ideal circle.
 const rim=[];let previous;
 for(let i=72;i<108;i+=3){
  const corners=Array.from(index.subarray(i,i+3));
  if(corners.some(j=>j>=p.count||p.getY(j)!==.5||n.getY(j)!==1))return;
  const edge=corners.filter(j=>p.getX(j)!==0||p.getZ(j)!==0);
  if(edge.length!==2||rim.length&&edge[0]!==previous||
    edge.some(j=>Math.abs(Math.hypot(p.getX(j),p.getZ(j))-.5)>1e-6))return;
  rim.push(edge[0]);previous=edge[1];
 }
 if(new Set(rim).size!==12||Math.hypot(p.getX(rim[0])-p.getX(previous),p.getZ(rim[0])-p.getZ(previous))>1e-6)return;
 let triangulation=T;
 if(typeof T.triangulate!=='function'){
  if(typeof T.ShapeUtils?.triangulateShape!=='function')return;
  triangulation={BufferGeometry:T.BufferGeometry,Float32BufferAttribute:T.Float32BufferAttribute,triangulate(flat,holes){
   if(holes.length)throw new TypeError('Mirror courtyard expects a simple ring');
   const points=Array.from({length:flat.length/2},(_,i)=>new T.Vector2(flat[2*i],flat[2*i+1]));
   return T.ShapeUtils.triangulateShape(points,[]).flat();
  }};
 }
 const matrix=new T.Matrix4().fromArray(a,row*16);
 const vertices=rim.map(i=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(matrix));
 const level=f(vertices[0].y),localRing=vertices.map(v=>[f(v.x),f(v.z)]);
 if(vertices.some(v=>f(v.y)!==level))return;
 localRing.push(localRing[0]);
 base.updateWorldMatrix(true,false);
 const worldRing=localRing.map(([x,z])=>{const q=new T.Vector3(x,level,z).applyMatrix4(base.matrixWorld);return [q.x,q.z];});
 const shellGeometry=stock.clone();
 shellGeometry.setIndex([...index.subarray(0,72),...index.subarray(108)]);
 shellGeometry.clearGroups();shellGeometry.addGroup(0,72,0);shellGeometry.addGroup(72,36,2);
 const shell=new T.InstancedMesh(shellGeometry,m.shape,1);
 shell.name='镜面水院 · 原侧底';
 shell.setMatrixAt(0,matrix);shell.setColorAt(0,new T.Color().fromArray(c,row*3));
 shell.castShadow=round.castShadow;shell.receiveShadow=round.receiveShadow;shell.frustumCulled=round.frustumCulled;
 shell.computeBoundingSphere();
 const animate=openWater(T,base,{outer:worldRing},(_T,_outline,_holes,height)=>courtyardRingMesh(triangulation,localRing,[],height),
  {level,name:'镜面水院 · 水面',palette:'park'});
 const surface=animate.surfaces[0];
 surface.water.userData.surveyOwned=true; // Original regional release owns just this water geometry/material.
 base.add(shell);
 // Preserve all other active instances, the allocated capacity and the old
 // conservative sphere, including the untouched tail from the turf split.
 a.copyWithin(row*16,(row+1)*16,count*16);c.copyWithin(row*3,(row+1)*3,count*3);round.count--;
 return {update(t){animate(t,ctx.dark?.value??0,atmosphere.wet.value);},
  dispose(){surface.uniforms.shoreField.value.dispose();shellGeometry.dispose();}};
}

// The lawn is the first original round-stock instance. Move only that row into
// the existing ground-finish system after the old kit has finished, before its
// first upload. Keep the old buffer capacity and conservative culling sphere.
const parkTurfMaterials=new WeakMap();
function finishParkTurf(T,m,base,r){
 const batches=base.children.filter(o=>o.isInstancedMesh&&o.geometry===m.round&&o.material===m.shape);
 if(batches.length!==1)return;
 const round=batches[0],matrices=round.instanceMatrix,colors=round.instanceColor;
 if(!round.boundingSphere||round.boundingBox!==null||!round.castShadow||!round.receiveShadow||!round.frustumCulled||
   !colors||round.count<1||matrices.version!==0||colors.version!==0||
   !(matrices.array instanceof Float32Array)||!(colors.array instanceof Float32Array)||
   matrices.array.length!==round.count*16||colors.array.length!==round.count*3)return;
 const a=matrices.array,c=colors.array,d=Math.fround(2*r),h=Math.fround(.41),y=Math.fround(-.16);
 const expected=[d,0,0,0,0,h,0,0,0,0,d,0,0,y,0,1];
 const green=new T.Color('#799659').toArray().map(Math.fround);
 if(!expected.every((v,i)=>Object.is(v,a[i]))||!green.every((v,i)=>Object.is(v,c[i])))return;
 let material=parkTurfMaterials.get(m.shape);
 if(!material){material=groundFinish(m.shape.clone(),'turf');parkTurfMaterials.set(m.shape,material);}
 const lawn=new T.InstancedMesh(m.round,material,1);
 lawn.setMatrixAt(0,new T.Matrix4().fromArray(a,0));
 lawn.setColorAt(0,new T.Color().fromArray(c,0));
 lawn.castShadow=round.castShadow;lawn.receiveShadow=round.receiveShadow;lawn.frustumCulled=round.frustumCulled;
 lawn.computeBoundingSphere();
 a.copyWithin(0,16);c.copyWithin(0,3);round.count--;
 base.add(lawn);
}
// Keep the original decorative lamp parts and stock shape. Only their lens
// rows move to a weather-driven emissive copy of that material, not a light.
const parkLampMaterials=new WeakMap();
function finishParkLampLenses(ctx,base,parts){
 const {T,materials:m,dark}=ctx;
 if(parts?.length!==13||!dark||typeof dark!=='object'||!Number.isFinite(dark.value)||
   !m.shape.isMeshStandardMaterial||m.shape.emissiveMap||![m.shape.emissive.r,m.shape.emissive.g,m.shape.emissive.b].every(v=>v===0))return;
 const batches=base.children.filter(o=>o.isInstancedMesh&&o.geometry===m.unit&&o.material===m.shape);
 if(batches.length!==1)return;
 const stock=batches[0],matrices=stock.instanceMatrix,colors=stock.instanceColor;
 const count=stock.count,capacity=matrices.count,a=matrices.array,c=colors?.array;
 if(!stock.boundingSphere||stock.boundingBox!==null||!stock.castShadow||!stock.receiveShadow||!stock.frustumCulled||
   count!==capacity||count<=13||matrices.itemSize!==16||colors?.itemSize!==3||colors.count!==capacity||
   matrices.version!==0||colors.version!==0||!(a instanceof Float32Array)||!(c instanceof Float32Array)||
   a.length!==capacity*16||c.length!==capacity*3)return;
 const f=Math.fround,paint=new T.Color('#ffe5ad').toArray().map(f),rows=[];
 for(const part of parts){
  const [x,y,z,w,h,d,color]=part;
  if(part.length!==7||color!=='#ffe5ad'||w!==.49||h!==.54||d!==.45||
     (y!==3.6&&y!==4.65)||![x,y,z].every(Number.isFinite))return;
  const expected=[f(w),0,0,0,0,f(h),0,0,0,0,f(d),0,f(x),f(y),f(z),1];
  let found=-1;
  for(let i=0;i<count;i++)if(expected.every((v,j)=>Object.is(v,a[i*16+j]))&&paint.every((v,j)=>Object.is(v,c[i*3+j]))){
   if(found!==-1)return;
   found=i;
  }
  if(found<0||rows.length&&found<=rows[rows.length-1])return;
  rows.push(found);
 }
 // Allocate the new batch first. The original capacity, tail and conservative
 // sphere remain intact; only the surviving active prefix is compacted.
 let pool=parkLampMaterials.get(m.shape),entry=pool?.get(dark);
 if(!entry){
  const material=m.shape.clone();
  material.emissive.set('#ffe5ad');
  entry={material,refs:0};
 }
 const lens=new T.InstancedMesh(m.unit,entry.material,13);
 lens.name='园灯 · 原灯罩';
 const matrix=new T.Matrix4(),color=new T.Color();
 rows.forEach((row,i)=>{
  lens.setMatrixAt(i,matrix.fromArray(a,row*16));
  lens.setColorAt(i,color.fromArray(c,row*3));
 });
 lens.castShadow=stock.castShadow;lens.receiveShadow=stock.receiveShadow;
 lens.frustumCulled=stock.frustumCulled;lens.renderOrder=stock.renderOrder;
 lens.layers.mask=stock.layers.mask;lens.visible=stock.visible;lens.computeBoundingSphere();
 if(!pool){pool=new WeakMap();parkLampMaterials.set(m.shape,pool);}
 pool.set(dark,entry);entry.refs++;
 const update=()=>{
  const intensity=Number.isFinite(dark.value)?.84*Math.max(0,Math.min(1,dark.value)):0;
  if(entry.material.emissiveIntensity!==intensity)entry.material.emissiveIntensity=intensity;
 };
 update();
 base.add(lens);
 const selected=new Set(rows);let write=0;
 for(let read=0;read<count;read++)if(!selected.has(read)){
  if(write!==read){a.copyWithin(write*16,read*16,(read+1)*16);c.copyWithin(write*3,read*3,(read+1)*3);}
  write++;
 }
 stock.count=write;
 let released=false;
 return {update,dispose(){
  if(released)return;
  released=true;
  if(--entry.refs===0){pool.delete(dark);entry.material.dispose();}
 }};
}

function garden(ctx,parent,s,ground){
 const {T,materials}=ctx,{x,z,r,kind}=s,theme=kind==='theme',large=r>26,y=ground(x,z);
 let elevation=0,carouselRotor,carouselGeometry;
 let mirrorPad,mirrorCourtyard,readingPad;
 let parkLampLenses;
 const lensParts=large&&!s.door&&(kind==='city'||kind==='garden')&&ctx.dark&&Number.isFinite(ctx.dark.value)?[]:null;
 const base=pivot(T,parent,s.name,x,y,z),k=landmarkKit(T,materials,base,()=>elevation);
 const rng=randomStream(s.key),[label,tint]=themes[kind],motors={},actors=[];
 const at=(u,h,v)=>({x:x+u,z:z+v,y:y+h});
 const mix=gardenMix(s);
 const north=parkNorthWalk(r),radius=-north.end,original=kind==='wetland'?wood:rng()<.4?'#cdb598':'#c3bfae';
 const paving=mix&&kind!=='wetland'&&(mix.edging===1||(mix.edging===2&&(kind==='city'||kind==='garden')))?mix.ground:original;
 const petals=2+Math.floor(rng()*4),wave=theme?0:.055+rng()*.079;
 const route=linePose(Array.from({length:52},(_,j)=>{
  const a=j*tau/52,rad=radius*(1-wave*(1-Math.cos(petals*a)));return [rad*Math.sin(a),-rad*Math.cos(a)];
 }),true);
 const mark=(x,z,X,Z,w,c,h=.108)=>k.box((x+X)/2,h,(z+Z)/2,w,.066,Math.hypot(X-x,Z-z)+.12,c,Math.atan2(X-x,Z-z));
 const w=north.loopWidth;
 k.cyl(0,-.16,0,2*r,.41,2*r,kind==='wetland'?'#75875c':'#799659');
 for(let i=0;i<52;i++){
  const [u,v]=route.point(route.length*i/52),[U,V]=route.point(route.length*(i+1)/52);
  mark(u,v,U,V,w,paving);
  if(mix?.edging===2)mark(u*.89,v*.89,U*.89,V*.89,.18,mix.tone,.149);
  if(i%13===0)mark(0,0,u,v,north.width,paving,north.centreHeight);
  if(large&&i%4===2){
   const oldBox=k.box;let firstLens=true;
   if(lensParts)k.box=(...args)=>{oldBox(...args);if(firstLens){lensParts.push(args);firstLens=false;}};
   try{
   pathLamp(k,u*1.09,v*1.09,s.id%2?'regionalHigh':'regionalLow',tint);
   }finally{if(lensParts)k.box=oldBox;}
   const b=route.at(route.length*i/52).heading;
   k.bench(u-3.18*Math.cos(b),v+3.18*Math.sin(b),2.28,b-pi/2,.16);
  }
 }
 if(mix){
  const pad=gardenPad(s,ground);
  if(mix.name==='镜面水院'&&!s.door&&(kind==='city'||kind==='garden'))mirrorPad=pad;
  if(large&&!s.door&&kind==='city'&&mix.name==='林间读书')readingPad=pad;
  elevation=pad.rise;
  leisureKit(k,pad,mix);
  elevation=0;
 }
 if(s.door){
  if(!large)k.bench(-1.85,-radius+1.06,2.43,0,.12);
  for(const side of [-1,1])k.cyl(side*2.75,1.76,-radius+3.61,.19,3.61,.19,tint);
  k.face(0,3.24,-radius+3.52,5.87,1.11,panel(s.name,(large?'环园观光车   ·   ':'')+(mix?.name??label),tint),pi,true,384);
 }
 if(large){
  const tram=hubVehicle(ctx,base,'tram',s.id);
  motors.tram=motor(route.length/4.36,f=>{
   const a=route.at(route.length*f);
   tram.position.set(a.x,.168,a.z);tram.rotation.y=a.heading;
   return {...at(a.x,2.05,a.z),yaw:a.heading,eye:[0,0,1.97]};
  },s.name+' · 观光车','返回乘车点');
 }
 if(theme){
  motors.wheel=wheel(ctx,base,-.386*r,-.132*r,.224*r,at,s.key==='sunacLand'?gold:cloud);
  motors.carousel=merry(ctx,base,.39*r,-.124*r,9.12,at,g=>{carouselRotor=g});
  motors.coaster=coaster(ctx,base,r,at);
  for(const [id,title,u,v]of s.entries){
   mark(0,0,u,v,3.17,paving,.174);
   k.face(u,2.86,v+2.45,6.52,1.21,panel(title,'乘坐入口    ENTRANCE',id==='wheel'?red:ocean),pi,true,384);
   for(const a of [-1,1])k.box(u+a*2.91,1.25,v+2.47,.16,2.5,.17,steel);
   k.box(u,.26,v+3.52,9,.25,2.61,'#b1986f');
  }
 }else if(kind==='kids'&&r>11){
  k.box(-3,1.34,0,2.52,2.67,2.13,red);k.box(-.49,1.45,0,5.62,.16,1.15,gold,0,0,-.52);
  k.box(-3,3.67,0,2.75,.47,2.54,ocean);
  for(let i=-1;i<=1;i+=2){k.box(3+i*1.8,1.76,3,.13,3.52,.13,ocean);k.rod(3+i*.64,.9,3,3+i*.64,3.52,3,.052,charcoal);}
  k.box(3,3.52,3,3.73,.19,.21,red);k.box(3,.89,3,1.43,.18,.57,gold);
 }else if(large&&kind!=='garden'){
  const u=r*.31,t=kind==='wetland'?wood:tint;
  k.cyl(u,.24,0,9,.26,9,wood);
  for(let i=0;i<6;i++){
   const a=i*pi/3,px=u+3.56*Math.cos(a),pz=3.56*Math.sin(a);
   k.cyl(px,2.15,pz,.29,4.14,.29,wood);k.rod(px,4,pz,u,5.48,0,.29,t);
  }
  for(let i=0;i<6;i++)k.cyl(u,4.1+i*.24,0,10-1.4*i,.27,10-1.4*i,t);
  k.bench(u,0,2,pi/2,.46);
 }
 for(let j=0;j<(large?7:2);j++){
  const a=(j+.45)*tau/7,u=.59*r*Math.cos(a),v=.59*r*Math.sin(a);
  if(theme||Math.min(Math.abs(u),Math.abs(v))<w*.67)continue;
  if(large&&mix&&!s.door&&(kind==='city'||kind==='garden'))k.planter(u,v,Math.min(3.6,r*.19),1.13,s.id+j,mix);
  else k.planter(u,v,Math.min(3.6,r*.19),1.13,s.id+j);
  for(let i=0;i<15;i++)k.leaves(u+rng()*2-1,.81,v+rng()-.5,.61,.59,rng()*pi);
 }
 if(mix&&(kind==='city'||kind==='garden')){
  // Thin regional stone inlay inside the existing four-spoke pavement.
  const d=north.width*.92;
  k.cyl(0,.1755,0,d,.005,d,mix.tone);
  k.cyl(0,.1785,0,d*.78,.005,d*.78,mix.ground);
 }
 // Append only after the original park stock, so the established row order survives.
 if(readingPad){elevation=readingPad.rise;outdoorBookcase(k,readingPad,mix,true);elevation=0;}
 k.finish();
 if(mix&&(kind==='city'||kind==='garden'))finishParkTurf(T,materials,base,r);
 if(mirrorPad)mirrorCourtyard=finishMirrorCourtyard(ctx,base,mirrorPad);
 if(carouselRotor)carouselGeometry=carouselCrown(ctx,carouselRotor,9.12);
 if(lensParts)parkLampLenses=finishParkLampLenses(ctx,base,lensParts);
 return {route,motors,trip(id){const ride=motors[id];return ride?ride.trip():{name:s.name,exit:'起身',at:()=>({...at(-1.85,1.41,-radius+1.06),yaw:0})};},
  update(t,p){
   for(const m of Object.values(motors))m.tick(t);
   const close=large&&!p.flight&&Math.hypot(p.x-x,p.z-z)<r+58;
   if(close)for(let i=0;i<(theme?20:6);i++){
    const a=actors[i]??=actor(ctx,base,i%5);
    const q=route.at((i+.17)*route.length/(theme?20:6)+t*(i%2?1.2:-1.1)),side=i%2?-1.8:1.8;
    a.group.visible=true;walk(a,t,q.x+Math.cos(q.heading)*side,.156,q.z-Math.sin(q.heading)*side,q.heading+(i%2?0:pi),.98);
   }else for(const a of actors)a.group.visible=false;
   mirrorCourtyard?.update(t);
   parkLampLenses?.update();
  },dispose(){for(const a of actors)a.group.userData.releaseBones?.();carouselGeometry?.dispose();carouselGeometry=undefined;mirrorCourtyard?.dispose();mirrorCourtyard=undefined;parkLampLenses?.dispose();parkLampLenses=undefined;}};
}
export function parkSites(ctx,rows,ground){
 return rows.map(p=>{
  const [x,z]=p.center,theme=p.kind==='theme',r=p.r,rng=randomStream(p.key);
  const habitat=p.kind==='wetland'?'shore':p.kind==='garden'?'garden':'park';
  const tree=(u,v)=>{
   if(ctx.materials.treeCover.nearPlant(u,v,3.1))return;
   const height=4.12+rng()*6.86,kind=chooseTree(habitat,rng()),seed=rng()*617;
   // This sampled point is inside Mingzhu's upper fountain bowl. Keep its
   // three draws above so later species, heights and perimeter positions stay stable.
   if(p.id===846493528&&u===46.3&&v===68.6)return;
   ctx.materials.treeCover.add(u,ground(u,v)+.09,v,height,kind,seed);
  };
  for(const pt of p.trees)tree(...pt);
  for(let j=0;j<Math.floor(r*.57);j++){
   const u=tau*j/Math.floor(r*.57),rad=r*(.91+rng()*.045);if(r>24)tree(x+Math.sin(u)*rad,z+Math.cos(u)*rad);
  }
  const name=p.name||themes[p.kind][0];
  const door=p.name&&r>11?[x,z-r*.81-(r>26?3.29:0),0]:null;
  const entries=theme?[['wheel','摩天轮',-r*.386,-r*.132-9],['carousel','旋转木马',r*.39,-r*.124-14],['coaster','过山车',0,r*.263-6]]:[];
  return {...p,x,z,name,door,radius:3.44,entries,group:'park',range:r+7,airRange:theme?3600:r>36?1620:340,streetRange:theme?1440:r>32?485:185,
   title:name+(theme||r>26?' · 环园观光车':' · 休息区'),build:garden,enter:rideWindow};
 });
}
