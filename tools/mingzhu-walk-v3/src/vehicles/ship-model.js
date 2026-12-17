import {landmarkKit} from '../landmarks/landmark-kit.js';
import {container} from '../transit/rolling-stock.js';
import {boatProfile} from '../world/transport-profiles.js';
import {formedBody,profileAt} from './vehicle-shell.js';
import {pivot,hubFinish,cloud,steel,rubber} from '../landmarks/hub-kit.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {randomStream} from '../core/city-simulation.js';

const pi=Math.PI,orange='#e96735',iron='#334249',cream='#f3e7d4';
function shell(T,root,p,H){
 const {w,length:L,ink,sheer,kind}=p;
 const work=kind==='tug',cargo=kind==='barge'||kind==='bulk',canal=kind==='canal';
 const section=[[-.50,.74,.99],[-.46,.93,1],[-.35,.998,1],[-.23,1,1],[.245,1,1],
  [.35,.965,1],[.413,cargo?.867:.784,1+sheer*.46],[.469,work?.65:.385,1+sheer],[.5,work?.125:.016,1+sheer*1.61]];
 const radius=f=>profileAt(section,f)[0]*w*.5;
 const height=f=>profileAt(section,f)[1]*H;
 formedBody(T,root,'型线 · 舷墙 · 吃水线',patch=>{
  patch(1,56,(a,t)=>[(a*2-1)*radius(t-.5),height(t-.5),L*(t-.5)],canal?'#885e3b':cargo?'#737e74':'#beb9ae');
  for(const s of [-1,1]){
   function flank(bottom,top,c){
    patch(1,56,(a,t)=>{
     const f=t-.5,h=bottom+(top-bottom)*a;
     return [s*radius(f)*(1-.095*(1-h)**2),h*height(f),L*f-(1-h)*Math.max(0,f-.285)*L*.135];
    },c);
   }
   flank(-.58,.137,cargo?'#a34330':iron);
   flank(.137,.27,cargo?'#b54535':canal?'#d39f57':p.stripe);
   flank(.27,.867,ink);
   flank(.867,.956,work?rubber:cargo?'#eeeece':p.top);
   flank(.956,1,iron);
  }
  for(const f of [-.5,.5])patch(1,1,(a,t)=>[(a*2-1)*radius(f),height(f)*t,L*f-(1-t)*Math.max(0,f-.285)*L*.135],ink);
 });
 return {radius,height};
}
function fittings(k,p,H,edge){
 const {w,length:L,kind}=p,R=w*.45,work=kind==='tug',canal=kind==='canal';
 for(const a of [-1,1]){
  const post=f=>[a*edge.radius(f)*.934,edge.height(f),f*L];
  const n=Math.ceil(L/1.48);
  for(let j=0;j<=n;j++){
   const f=-.443+j*.924/n,[x,y,z]=post(f);
   k.cyl(x,y+.39,z,.041,.78,.041,steel);
   if(!j)continue;
   const [u,h,v]=post(f-.924/n);
   for(const b of [.4,.782])k.rod(x,y+b,z,u,h+b,v,b>.6?.057:.028,canal?'#883e2d':cloud);
  }
  for(const b of [-.41,.395]){
   const x=a*R*.651,z=b*L;
   k.box(x,H+.08,z,.326,.105,.534,iron);
   for(const j of [-.16,.16]){
    k.cyl(x,H+.23,z+j,.13,.254,.13,rubber);
    k.cyl(x,H+.35,z+j,.18,.036,.18,iron);
   }
  }
  if(work){
   for(let j=-4;j<=4;j++){
    const f=j*.093,x=a*edge.radius(f);
    k.cyl(x,H*.88,f*L,.983,.28,.983,rubber,pi/2,pi/2);
    k.cyl(x*1.066,H*.88,f*L,.452,.214,.452,iron,pi/2,pi/2);
   }
  }
  k.box(a*w*.71,.04,-L*.50,.24,.036,L*.33,'#bbded8',-a*.32);
 }
}
function wheelhouse(T,k,p,y,z,W,D){
 const {top,ink,bridge,radar}=p,glass=hubFinish(T,'window'),rake=bridge==='raked'?.168:.058;
 k.finishBox(interiorFinish(T,'rollingEnamel'),0,y+.535,z,W,1.07,D,top);
 k.box(0,y+.46,z,W+.03,.16,D+.05,ink);
 k.finishBox(glass,0,y+1.59,z,W-.032,1.09,D-.15,'#31566c');
 for(const a of [-1,1]){
  k.finishBox(glass,0,y+1.59,z+D*.5*a,W,1.09,.059,'#385266',0,a*rake);
  for(let j=-2;j<=2;j++)k.box(j*W*.247,y+1.59,z+(D*.5+.044)*a,.079,1.117,.073,top,0,rake*a);
  for(let j=-1;j<=1;j++)k.box(W*.5*a,y+1.567,z+D*.402*j,.116,1.1,.085,top);
  k.box(a*(W*.5+.103),y+2.246,z,.236,.149,.263,a>0?'#218f6f':'#db3337');
 }
 k.box(0,y+2.169,z,W+.48,.157,D+.46,top);
 k.cyl(0,y+3.21,z,.095,2.08,.095,iron);
 k.box(0,y+3.53,z,W*.551,.067,.074,steel);
 k.ball(0,y+4.239,z,.155,.176,.155,orange);
 if(radar){
  k.cyl(W*.31,y+2.526,z,.134,.614,.134,steel);
  k.box(W*.31,y+2.835,z,1.12,.19,.225,cloud);
 }
}
function freighter(T,k,p,y,rng){
 const fore=p.cab==='fore',bulk=p.kind==='bulk',sign=fore?1:-1,h=bulk?1.66:3.06,z=sign*16.92;
 k.finishBox(interiorFinish(T,'rollingEnamel'),0,y+h*.5,z,6.46,h,6.26,p.top);
 for(const a of [-1,1]){
  for(let j=-1;j<=1;j++)k.box(3.26*a,y+h*.69,z+j*1.45,.122,.626,.847,iron);
  k.cyl(2.68*a,y+h*.5+.75,z-1.96,.542,h+1.52,.542,iron);
  k.cyl(2.68*a,y+h+1.44,z-1.96,.568,.34,.568,orange);
 }
 k.box(0,y+h,z,7.78,.19,6.86,p.top);
 wheelhouse(T,k,p,y+h,z,6.46,4.25);
 if(!bulk){
  for(let j=0;j<5;j++)for(let i=-1;i<=1;i++){
   const n=1+Math.floor(rng()*p.stacks);
   for(let level=0;level<n;level++)container(k,Math.floor(rng()*92),2.53*i,y+level*2.56+.036,sign*(9.96-j*6.12));
  }
 }else for(let i=0;i<3;i++){
  const at=-8.32+10.06*i;
  for(const a of [-1,1]){
   k.box(3.38*a,y+.569,at,.18,1.142,9.89,p.ink);
   k.box(0,y+.569,at+4.86*a,6.83,1.14,.166,p.ink);
  }
  for(let j=-2;j<=2;j++)k.ball(0,y+.72,at+j*1.69,6.56,.94+rng()*.79,2.71,'#595857');
 }
}
function passengers(T,k,p,y){
 const {w,length:L,ink,top,kind,shade}=p,ferry=kind==='ferry',canal=kind==='canal',c=canal?'#7d3829':top;
 const W=w*.778,D=L*.61,z=-.063*L,window=hubFinish(T,'window');
 k.finishBox(interiorFinish(T,'rollingEnamel'),0,y+.45,z,W,.89,D,c);
 k.finishBox(window,0,y+1.414,z,W,1.145,D,'#284d63');
 k.box(0,y+.591,z,W+.052,.174,D+.035,canal?'#d2a061':ink);
 for(const a of [-1,1]){
  for(let j=0;j<9;j++)k.box(a*W*.5,y+1.44,z+(j-4)*D/8,.084,1.167,.094,c,0,0,a*.049);
  for(let j=-2;j<=2;j++)k.box(j*W*.227,y+1.43,z+a*D/2,.077,1.194,.122,c);
  for(let j=-1;j<=1;j++){
   k.cyl(a*(W/2+.053),y+.773,z+j*D*.34,.402,.094,.402,orange,pi/2,pi/2);
   k.cyl(a*(W/2+.103),y+.773,z+j*D*.34,.22,.101,.22,cream,pi/2,pi/2);
  }
 }
 k.box(0,y+2.053,z,W+.58,.194,D+.74,c);
 if(ferry){
  wheelhouse(T,k,p,y+2.15,2.572,W*.866,2.41);
  for(const a of [-1,1]){
   for(let j=0;j<6;j++){
    const Z=.53-j*1.38;
    k.cyl(a*W*.484,y+2.601,Z,.059,.945,.059,steel);
    k.box(a*W*.27,y+2.529,Z,1.365,.25,.616,ink);
    k.box(a*W*.27,y+2.855,Z-.32,1.365,.73,.155,ink,0,-.155);
   }
   k.box(a*W*.484,y+3.094,-2.937,.056,.06,6.99,steel);
   k.rod(a*1.65,y+2.112,-7.88,a*1.65,y+4.43,-2.149,.375,cloud);
   k.rod(a*1.65,y+4.43,-2.149,a*1.65,y+4.30,1.84,.235,cloud);
   if(shade)k.box(a*W*.46,y+3.172,1,.099,2.18,.153,steel);
  }
  if(shade)k.box(0,y+4.375,-1.443,W+.206,.13,5.94,top);
  for(let j=0;j<9;j++)k.box(0,y+.179+j*.225,-9.716+j*.301,1.733,.154,.335,steel);
  return [0,y+3.58,4.11];
 }
 if(canal){
  for(const a of [-1,1]){
   k.box(a*W*.352,y+2.35,z,W*.78,.132,D+.84,'#34454a',0,0,-a*.201);
   for(let j=-6;j<=6;j++)k.cyl(a*W*.512,y+2.199,z+j*.607,.112,.17,.112,cream);
   for(const t of [-1,1])k.rod(a*W*.526,y+2.22,z+t*D*.455,a*W*.69,y+2.55,z+t*D*.571,.124,'#644231');
  }
  k.box(0,y+2.569,z,.18,.188,D+1.377,iron);
 }else{
  k.rod(-.98,y+2.124,-.988,0,y+2.956,-1.58,.113,cloud);
  k.rod(.98,y+2.124,-.988,0,y+2.956,-1.58,.113,cloud);
  k.box(0,y+2.972,-1.58,1.564,.142,.231,cream);
 }
 for(const a of [-1,1])k.box(a*.72,y+.335,L*.302,.88,.517,.52,c);
 return [0,y+1.61,L*.291];
}
export function vessel(ctx,parent,kind,id){
 const {T,materials}=ctx,p=boatProfile(kind,id),root=pivot(T,parent,p.name+' · '+p.letter);
 const k=landmarkKit(T,materials,root,()=>0),H=p.w*.173,edge=shell(T,root,p,H);
 root.userData.variant=p.name;root.userData.length=p.length;fittings(k,p,H,edge);
 if(kind==='barge'||kind==='bulk')freighter(T,k,p,H,randomStream('manifest/'+id));
 else if(kind==='tug'){
  wheelhouse(T,k,p,H,1.25,3.15,3.42);
  for(const a of [-1,1]){
   k.cyl(a*1.31,H+1.87,-1.17,.518,3.74,.518,iron);k.cyl(a*1.31,H+3.5,-1.17,.53,.35,.53,orange);
   k.cyl(a*1.313,H+.736,-3.426,.65,1.33,.65,p.stripe);
  }
  k.cyl(0,H+.646,-3.41,1.36,1.79,1.36,iron,pi/2,pi/2);
 }else root.userData.eye=passengers(T,k,p,H);
 k.finish();return root;
}
