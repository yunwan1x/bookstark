// One game exhibit at the mapped Paihe freight site, not a railway load plan.
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {panel,pivot,paiheFrame,paiheRailKey} from '../landmarks/hub-kit.js';
import {distantCommuters} from '../traffic/jingkai-fleet.js';

// Keep the existing consist's floor and pitch. These are game metres, not SQ6 dimensions.
export const paiheCarrier=Object.freeze({...paiheFrame,width:3.16,lower:1.34,upper:3.20,eave:4.94,roof:5.15,clearWidth:2.78,slots:2});
const PI=Math.PI, oxide='#783541',darkOxide='#57292e',trim='#e3d1a2',yellow='#dbad3c',steel='#535b60',black='#313b41';
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x)), mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t), fraction=(t,a,b)=>clamp((t-a)/(b-a),0,1);
const ease=(t,a,b)=>smooth(fraction(t,a,b));
// Short starting/stopping pulses, then a steady climb (no point speed spike).
function cruise(t){
 const q=.12;
 if(t<=q)return t*t/(2*q*(1-q));
 if(t>=1-q){const c=1-t;return 1-c*c/(2*q*(1-q));}
 return (t-q/2)/(1-q);
}
const tyreBase=1.31;

// A shortened, enclosed, double-deck car with a folded roof and louvred steel ribs.
// Reuse the wagon's one box batch (including either end door) and wheel batch.
export function paiheCarrierBody(T,k,car,materials,movingGate){
 const {length:L,zero:z,width:w,lower,upper,eave,roof,clearWidth}=paiheCarrier;
 const h=w/2,end=L/2,doorHalf=clearWidth/2,doorHeight=eave-lower-.035,endZ=z-end+.038;
 const doorMid=lower+doorHeight/2+.02;
 const box=(x,y,d,...p)=>k.box(x,y,z+d,...p);
 box(0,lower-.038,0,w,.076,L,steel);
 box(0,upper-.052,0,w-.17,.104,L,steel);
 // Folded top closed over the full wagon. The side roof chamfers are distinct
 // from the horizontal rolled ribs of the sheet steel.
 box(0,roof-.032,0,2.36,.087,L,darkOxide);
 for(const s of [-1,1]){
  box(s*1.34,eave+.092,0,.43,.079,L,darkOxide,0,0,-s*.46);
  box(s*(h-.071),(eave+lower)/2,0,.142,eave-lower,L,oxide);
  for(let r=0;r<15;r++){
   const y=lower+.21+r*.223;
   box(s*(h+.002),y,0,.044,.068,L-.24,r%4===0?darkOxide:'#8d454d');
  }
  box(s*(h+.005),upper-.065,0,.051,.106,L-.12,darkOxide);
  for(const d of [-1,1]){
   box(s*(h-.087),(eave+lower)/2,d*(end-.074),.164,eave-lower,.148,trim);
   box(s*(h+.014),2.26,d*(end-1.18),.047,.375,.108,steel);
  }
  // A pale painted placard, not a copied railway serial or real operator mark.
  box(s*(h+.03),3.82,3.14,.014,.23,2.56,'#cabaab');
 }
 box(0,eave+.067,-end+.054,w-.20,.164,.11,darkOxide);
 box(0,eave+.067,end-.054,w-.20,.164,.11,darkOxide);
 box(0,doorMid,end-.051,w-.20,doorHeight,.101,oxide);
 box(0,2.24,end+.006,.062,1.72,.04,trim);
 box(0,lower+.012,-end+.06,w-.12,.024,.17,trim);
 // Doors and stops are the last two cube transforms in the wagon body batch.
 // Their matrices can be changed without new per-car draws or a second closed panel.
 const leafWidth=doorHalf-.012,leafDepth=.109;
 for(const s of [-1,1])k.box(s*(doorHalf-leafWidth/2),doorMid,endZ,leafWidth,doorHeight,leafDepth,trim);
 if(!movingGate)return null;
 return ()=>{
  const body=car.children.find(o=>o.isInstancedMesh&&o.geometry===materials.unit&&o.material===materials.shape);
  const first=body.count-2,stamp=new T.Object3D();
  let previous=0;
  body.instanceMatrix.setUsage(T.DynamicDrawUsage);
  body.boundingSphere.radius+=doorHalf+.18;
  return value=>{
   const f=clamp(value,0,1);if(Math.abs(f-previous)<.0005)return;
   previous=f;
   for(const [i,s] of [-1,1].entries()){
    const a=-s*PI/2*f,c=Math.cos(a),b=Math.sin(a),arm=-s*leafWidth/2;
    stamp.position.set(s*doorHalf+arm*c,doorMid,endZ-arm*b);
    stamp.rotation.y=a;stamp.scale.set(leafWidth,doorHeight,leafDepth);stamp.updateMatrix();
    body.setMatrixAt(first+i,stamp.matrix);
   }
   body.instanceMatrix.clearUpdateRanges();
   body.instanceMatrix.addUpdateRange(first*16,32);
   body.instanceMatrix.needsUpdate=true;
  };
 };
}

const parkColours=['#e5e7e3','#aebbc1','#577c88','#e1dfd7'],carPaint='#f3f5f1';
const rampRun=18.7,curveRadius=6.25,firstU=-9.85;
const FenceU=-14.4,railEdge=1.57,workBack=-21,workFrontPad=1.4,detailRange=126;
const flatAngle=a=>Math.atan2(Math.sin(a),Math.cos(a));
export function paiheLoadingPlan(s,ground){
 if(s.key!==paiheRailKey)return null;
 const {x,z,yaw,track}=s,b=Math.sin(yaw),c=Math.cos(yaw);
 const toWorld=(u,v)=>[x+c*u+b*v,z-b*u+c*v];
 const floor=(u,v)=>ground(...toWorld(u,v));
 const originY=ground(x,z);
 const {length,zero,upper,lower,spacing,count}=paiheCarrier;
 const end=zero-length/2;
 const anchorD=track.start-(count-1)*spacing,tailDistance=anchorD+end;
 if(!Number.isFinite(tailDistance)||tailDistance<rampRun+1.5||!track.path.carAt)return null;
 const anchor=track.path.carAt(anchorD);
 const sn=Math.sin(anchor.pitch),cs=Math.cos(anchor.pitch),alongDeck=end*cs+upper*sn;
 const sx=anchor.x+Math.sin(anchor.heading)*alongDeck,sz=anchor.z+Math.cos(anchor.heading)*alongDeck;
 const along=(sx-x)*b+(sz-z)*c,across=(sx-x)*c-(sz-z)*b;
 // Do not place a loading bridge on another, curved or steep berth if the survey changes.
 if(Math.abs(across)>.09||Math.abs(flatAngle(anchor.heading-yaw))>.02||Math.abs(anchor.pitch)>.025)return null;
 const nose=along,foot=nose-rampRun,toe=foot-7.25,curveZ=toe-1.45,curveStart=curveZ-curveRadius;
 const tip=anchor.y-end*sn+upper*cs;
 const lowerAt=v=>anchor.y+lower/cs-Math.tan(anchor.pitch)*(v-anchorD);
 // The low wedge starts on the terminal apron, not on the rails. Size it
 // against the same actual railheads the train uses, so no rail pokes through
 // the steel deck even at its first crossing.
 const toeY=floor(0,toe)+.126,head=track.path.railheadAt;
 let base=Math.max(floor(0,foot)+.126,head(foot)+.115);
 for(let v=0;v<foot;v+=.20){
  const f=(v-toe)/(foot-toe);base=Math.max(base,toeY+(head(v)+.065-toeY)/f);
 }
 const rise=tip-base;if(rise<1.5||rise>3.74)return null;
 // Short parabolic easements prevent a bump at either end of the loading deck.
 const easement=1.25,grade=rise/(rampRun-easement);
 const up=d=>{
  if(d<=0)return 0;if(d>=rampRun)return rise;
  if(d<easement)return grade*d*d/(2*easement);
  const red=rampRun-d;
  return red<easement?rise-grade*red*red/(2*easement):grade*(d-easement/2);
 };
 const rampHeight=v=>v>nose?tip-Math.tan(anchor.pitch)*(v-nose):v<foot?mix(toeY,base,fraction(v,toe,foot)):base+up(v-foot);
 const staged=[[-12.0,-17.5],[-8.4,-17.5],[-4.8,-17.5]];
 const initialLeg=-curveRadius-firstU,turn=curveRadius*PI/2;
 const stop=nose+4.52,total=initialLeg+turn+stop-curveZ;
 const route=d=>{
  if(d<initialLeg)return [firstU+d,curveStart,PI/2];
  if(d<initialLeg+turn){
   const a=(d-initialLeg)/curveRadius;
   return [curveRadius*(Math.sin(a)-1),curveZ-curveRadius*Math.cos(a),PI/2-a];
  }
  return [0,curveZ+d-initialLeg-turn,0];
 };
 const roadHeight=(u,v)=>{
  const y=floor(u,v)+.126;
  if(v<toe-2)return y;
  if(v<toe)return mix(y,toeY,ease(v,toe-2,toe));
  return rampHeight(v);
 };
 function stagedAt(){
  return staged.map(([u,v],i)=>({u,v,y:floor(u,v)+.126,yaw:0,pitch:0,paint:parkColours[i]}));
 }
 function state(q,loading=true){
  const t=q.t,stationary=loading&&q.visible&&Math.abs(q.offset)<.01;
  const gate=stationary?ease(t,25.5,27.4)*(1-ease(t,47.65,49.7)):0;
  // Roll across only behind the reach of either swinging leaf. A separate
  // longitudinal motion then docks the yellow tracks; reverse before closing.
  const moved=stationary?ease(t,25.8,27.35)*(1-ease(t,46.21,47.51)):0;
  const bridge=stationary?ease(t,27.45,28.55)*(1-ease(t,44.7,46.16)):0;
  const fractionOfDrive=fraction(t,28.85,44.25),d=stationary?total*cruise(fractionOfDrive):0;
  const [u,v,psi]=route(d),front=route(d+tyreBase),rear=route(d-tyreBase);
  const A=roadHeight(front[0],front[1]),B=roadHeight(rear[0],rear[1]);
  const lead=t<23||stationary&&t<49.7;
  return {gate,moved,bridge,lead,stopped:stationary,phase:!stationary?'待列车停稳':gate<.99?'端门与坡架':t<28.85?'装车准备':t<44.25?'上层装车':'装车完毕',
   car:{u,v,y:(A+B)/2,yaw:psi,pitch:Math.atan2(A-B,tyreBase*2),paint:carPaint},lower:stationary&&t<49.7};
 }
 return {toWorld,floor,originY,nose,foot,toe,curveStart,curveZ,rampHeight,grade,base,tip,state,stagedAt,tailDistance,lowerAt,parkingPitch:-anchor.pitch,
  clearZone:[FenceU,workBack,railEdge,nose+workFrontPad],
  blocked(u,v,vehicle){
   const m=vehicle?.92:.32;
   return u>FenceU-m&&u<railEdge+m&&v>workBack-m&&v<nose+workFrontPad+m;
  }};
}

function rampModel(T,materials,root,p){
 const g=pivot(T,root,'黄色移动装车坡架'),k=landmarkKit(T,materials,g,()=>0);
 const steps=[p.toe,...Array.from({length:21},(_,j)=>mix(p.foot,p.nose,j/20))];
 for(let i=1;i<steps.length;i++){
  const a=steps[i-1],b=steps[i],step=b-a,y=(p.rampHeight(a)+p.rampHeight(b))/2-p.originY,d=(a+b)/2;
  const pitch=-Math.atan2(p.rampHeight(b)-p.rampHeight(a),step);
  const len=step/Math.cos(pitch)+.008;
  for(const s of [-1,1]){
   const deck=i===1?.055:.106;
   k.box(s*.716,y-deck/2,d,.91,deck,len,steel,0,pitch);
   k.box(s*1.25,y-.065,d,.091,.119,len,yellow,0,pitch);
   k.box(s*.728,y+.008,d,.88,.022,.045,'#8e9a9f',0,pitch);
  }
 }
 for(let j=1;j<=5;j++){
  const d=mix(p.foot,p.nose,j/6),y=p.rampHeight(d)-p.originY;
  k.box(0,y-.163,d,2.58,.095,.124,yellow);
  for(const s of [-1,1])k.box(s*1.114,y*.5,d,.082,Math.max(.04,y-.23),.119,yellow);
 }
 k.finish();return g;
}
export function paiheLoadingYard(ctx,parent,site,ground){
 const p=paiheLoadingPlan(site,ground);if(!p)return null;
 const {T,materials}=ctx;
 const root=pivot(T,parent,'派河港 · 汽车装车示意'),k=landmarkKit(T,materials,root,(u,v)=>p.floor(u,v)-p.originY);
 root.visible=false;
 // Only the small fenced operation apron changes. The public door and nearby rail platform are unchanged.
 const u0=-13.75,u1=-1.92,v0=-20.4,v1=p.nose+1.05,d=(v1-v0)/12;
 for(let j=0;j<12;j++){
  const v=v0+(j+.5)*d;
  k.box((u0+u1)/2,.058,v,u1-u0,.133,d+.008,j%3?'#999c93':'#969992');
  k.box(u0+.15,.13,v,.11,.015,d-.015,yellow);
  k.box(u1-.24,.13,v,.086,.015,d-.015,j%2?yellow:'#383f43');
 }
 for(const [u,v] of p.stagedAt().map(q=>[q.u,q.v])){
  for(const w of [-1,1])k.box(u+w*1.31,.14,v,.07,.022,4.63,'#e7e3cd');
  k.box(u,.14,v-2.34,2.69,.022,.076,'#e7e3cd');
 }
 for(let v=workBack+.7;v<v1;v+=2.2){
  k.box(FenceU,1.48,v,.089,.17,2.13,yellow);
  k.box(FenceU,.72,v,.097,.117,2.13,steel);
  k.box(FenceU,.82,v-.83,.115,1.64,.115,steel);
 }
 const signV=15.7;
 k.box(FenceU,.93,signV,.095,1.86,1.1,black);
 k.face(FenceU-.061,1.49,signV,3.63,.67,panel('汽车装车区  ·  禁入','ROLL-ON  /  游戏模拟','#675329'),-PI/2,true,320);
 k.finish();
 const ramp=rampModel(T,materials,root,p),cars=distantCommuters(T,root,6);
 const parked=p.stagedAt(),lowerV=p.nose+2.60;
 const lower=p.lowerAt(lowerV);
 let epoch='',last=-1,gate=0;
 const pose={x:0,y:0,z:0,heading:0,pitch:0},wrapper={pose,colour:'',suv:false,braking:false};
 function put(q){
  pose.x=q.u;pose.y=q.y-p.originY-.092;pose.z=q.v;pose.heading=q.yaw;pose.pitch=q.pitch;wrapper.colour=q.paint;
  cars.add(wrapper,false);
 }
 function update(q,view,arrived){
  const dx=(view?.x??site.x)-site.x,dz=(view?.z??site.z)-site.z;
  const near=!view?.flight&&dx*dx+dz*dz<detailRange*detailRange;
  root.visible=near;if(!near){last=-1;gate=0;return gate;}
  const state=p.state(q,arrived),key=state.stopped?'stop':'rest';
  if(epoch===key&&last===q.t)return gate;
  gate=state.gate;epoch=key;last=q.t;
  ramp.visible=true;
  ramp.position.x=-4.2*(1-state.moved);
  ramp.position.z=-1.67*(1-state.bridge);
  cars.begin();
  for(const q of parked)put(q);
  if(state.lead)put(state.car);
  if(state.lower)put({u:0,v:lowerV,y:lower,yaw:0,pitch:p.parkingPitch,paint:'#d8ddd8'});
  cars.end();
  // QA reads the displayed state, not a duplicate scheduler.
  root.userData.loading={phase:state.phase,gate:state.gate,lateral:state.moved,bridge:state.bridge,
   car:state.lead?state.car:null,lower:state.lower};
  return gate;
 }
 function dispose(){
  // The shared commuter pool owns its small pair of geometries/materials.
  const fleet=root.children.find(n=>n.name==='街区 · 远处车流');
  for(const mesh of fleet?.children??[]){mesh.geometry.dispose();mesh.material.dispose();}
 }
 return {root,update,blocked:p.blocked,dispose};
}
