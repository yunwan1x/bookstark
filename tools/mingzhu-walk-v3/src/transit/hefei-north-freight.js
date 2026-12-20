// One local freight demonstration, based on loading-yard photos, not a route or timetable.
import {landmarkKit} from '../landmarks/landmark-kit.js';
import {panel,pivot} from '../landmarks/hub-kit.js';

export const northRailKey='railHub8503068163';
export const northYardBounds=Object.freeze([-58.6,36.05,-34.3,70.15]);
const ox='#b8542d',sun='#d87c44',grey='#596268',yellow='#dfb555',rail='#7e7d74',ink='#373e42';
const floorColours=['#a29f94','#a8a597','#a5a195'];
const survey=[[-55.1,39.4],[-37.8,39.4]];
const span=9.8,beamZ=42.2,gantryLegs=[-57.14,-35.7],lift=4.16,lower=[.24,1.08];
const near=142,clamp=(x,a,b)=>Math.max(a,Math.min(b,x)),mix=(a,b,t)=>a+(b-a)*t;
const ease=(t,a,b)=>{const u=clamp((t-a)/(b-a),0,1);return u*u*(3-2*u);};

export const northWagonCargo=Object.freeze({
 1:Object.freeze([Object.freeze([-3.13,6.058,2.591,'#305f82']),Object.freeze([3.13,6.058,2.591,'#a04437'])]),
 2:Object.freeze([Object.freeze([0,12.192,2.591,'#397381'])])
});
function freightBox(k,x,y,z,length,high,tint){
 const w=2.438, edge='#b9b4a3',steel='#536167';
 k.box(x,y+high/2,z,w-.05,high-.095,length-.05,tint);
 for(const a of [-1,1]){
  const X=x+a*(w/2-.045),n=Math.round(length/.36);
  k.box(X,y+.078,z,.087,.118,length,tint);
  k.box(X,y+high-.079,z,.087,.115,length,tint);
  for(let i=1;i<n;i++)k.box(X+a*.04,y+high/2,z+length*(i/n-.5),.048,high-.27,.076,tint);
  for(const d of [-1,1]){
   k.box(X,y+high*.5,z+d*(length/2-.043),.105,high,.09,edge);
   k.box(x,y+.066,z+d*(length/2-.043),w,.132,.087,tint);
   k.box(x,y+high-.066,z+d*(length/2-.043),w,.132,.087,tint);
  }
  // Paired locking rods and pale identification bands. No copied carrier logo.
  k.box(x+a*.74,y+high*.5,z-length/2-.002,.056,high*.80,.079,steel);
  k.box(x+a*.74,y+high*.279,z-length/2-.045,.22,.043,.049,edge);
  k.box(x+a*w/2,y+high*.72,z+length*.285,.023,.19,Math.min(2.38,length*.30),edge);
 }
}
export function northFreightBody(k,index,L,z=-8){
 for(const [a,len,h,tint] of northWagonCargo[index]){
  freightBox(k,0,1.338,z+a,len,h,tint);
  // Low transverse socket supports and end wheels stay in the original frame.
  for(const end of [-1,1])k.box(0,1.305,z+a+end*(len/2-.12),2.61,.073,.225,'#687078');
 }
 for(const a of [-1,1]){
  k.box(a*1.54,1.064,z,.072,.116,L-.27,ink);
  k.box(a*1.59,1.055,z+1.43,.033,.104,1.59,'#c7c1ad');
  k.box(a*1.58,1.021,z-L*.375,.039,.137,.328,yellow);
 }
}

// Same single load moves back and forth in an isolated side yard. It never
// crosses the adjoining player route, track or contact wires.
export function northCraneCycle(time){
 const lap=Math.floor(time/44),t=time-lap*44,reverse=(lap%2+2)%2!==0,a=reverse?1:0,b=1-a;
 const liftOff=ease(t,2.5,11.8),across=ease(t,11.8,23.4),down=ease(t,23.4,34.7);
 return {u:mix(survey[a][0],survey[b][0],across),v:survey[a][1],
  height:mix(mix(lower[a],lift,liftOff),lower[b],down),
  phase:t<2.5?'扣锁核对':t<11.8?'垂直起升':t<23.4?'横移':t<34.7?'垂直落位':'静置核对'};
}
export function northYardBlocked(u,v,vehicle){
 const [x0,z0,x1,z1]=northYardBounds,m=vehicle?.98:.30;
 return u>x0-m&&u<x1+m&&v>z0-m&&v<z1+m;
}

function staticYard(T,materials,parent,y){
 const k=landmarkKit(T,materials,parent,()=>y),[minX,minV,maxX,maxV]=northYardBounds;
 for(let j=0;j<8;j++){
  const l=(maxV-minV)/8,v=minV+(j+.5)*l;
  k.box((minX+maxX)/2,-.268,v,maxX-minX,.531,l-.031,floorColours[j%3]);
 }
 for(const a of [-1,1]){
  const U=(a<0?minX:maxX)+.16*a*-1,l=maxV-minV;
  k.box(U,.80,(maxV+minV)/2,.084,.078,l,'#918249');
  k.box(U,1.34,(maxV+minV)/2,.096,.109,l,yellow);
  for(let n=1;n<13;n++)k.box(U,.702,minV+n*l/13,.125,1.38,.137,'#62615b');
  k.box(U,.030,(maxV+minV)/2,.137,.032,l,a<0?yellow:'#c4c2ad');
 }
 for(const v of [minV+.16,maxV-.16]){
  k.box((minX+maxX)/2,.80,v,maxX-minX-.32,.078,.091,'#918249');
  k.box((minX+maxX)/2,1.34,v,maxX-minX-.32,.109,.097,yellow);
  for(let n=1;n<9;n++)k.box(mix(minX,maxX,n/9),.702,v,.122,1.38,.128,'#62615b');
 }
 for(const u of gantryLegs){
  k.box(u,.067,48.3,.133,.118,33.47,rail);
  k.box(u,.583,beamZ,1.18,1.021,12.4,ox);
  for(const a of [-1,1]){
   const v=beamZ+a*3.35;
   k.box(u,.355,beamZ+a*4.99,1.34,.662,2.16,ink);
   k.box(u,4.88,v,.71,8.55,.82,ox,0,a*.17);
   k.box(u+(u< -45?1.29:-1.29),6.805,v,.275,4.43,.37,sun,0,0,u< -45?-.65:.65);
  }
  const s=u< -45?1:-1;
  for(let j=0;j<12;j++)k.box(u+s*.513,2.04+j*.616,beamZ-2.85,.68,.085,.27,'#586164');
  k.box(u+s*.859,5.16,beamZ-2.85,.087,6.7,.068,'#6b6a62');
  k.box(u,8.58,beamZ-4.17,1.63,.24,2.8,ox);
 }
 for(const a of [-1,1]){
  const v=beamZ+a*2.15;
  k.box(-46.42,span-.39,v,26.29,1.36,1.10,ox);
  k.box(-46.42,span+.445,v,26.35,.187,1.17,sun);
  k.box(-46.42,span+.820,v+a*.67,26.20,.068,.061,'#8d5746');
  for(let n=-7;n<=7;n++)k.box(-46.42+n*1.73,span+.64,v+a*.67,.06,.43,.061,'#8d5746');
 }
 k.box(-53.65,span+.62,beamZ,3.6,1.19,4.92,ox);
 k.box(-53.37,span+.48,beamZ-2.46,2.30,.66,.098,'#496575');
 // Existing exterior remains walkable: the sign and both transfer pads are
 // wholly behind the side-yard edge, not in the running or pedestrian lanes.
 k.face(-46.42,span-.385,beamZ-2.713,10.15,.90,panel('合肥北站 · 集装箱作业','铁路货运场景  /  游戏模拟','#773e2b'),Math.PI,true,448);
 const v1=survey[0][1];
 k.box(survey[0][0],lower[0]*.35,v1,3.45,lower[0]*.70,7.06,'#706d63');
 for(const x of [-1,1])k.box(survey[0][0]+x*1.30,.034,v1,.07,.027,7.62,yellow);
 // Existing generic row belongs to this station only. Keep distant small freight
 // stacks, and make clear which slot receives the moving 20-foot box.
 for(const [j,[u,v]] of [[-53.97,56.9],[-53.97,64.2],[-48.72,64.2],[-43.73,63.1]].entries()){
  for(let i=0;i<(j<2?2:1);i++)freightBox(k,u,.032+i*2.604,v,6.058,2.591,[['#4e6c79','#a16047'],['#5f7482','#767459'],['#a45848'],['#546b80']][j][i]);
 }
 // A parked short-container transport chassis, not a box truck under the hook.
 const u=survey[1][0],v=survey[1][1],r=.433;
 k.box(u,.967,v,2.48,.223,6.588,ink);
 k.box(u,.59,v+3.42,1.60,.27,3.7,rail);
 k.box(u,1.305,v+5.05,2.42,1.47,2.28,'#536c7c');
 k.box(u,2.114,v+5.22,2.39,.56,1.86,'#73858c');
 k.box(u,1.984,v+6.16,2.012,.634,.091,'#384e5b',0,-.09);
 k.box(u,.584,v+6.25,2.48,.16,.12,ink);
 for(const a of [-1,1]){
  for(const d of [-2.52,-1.64,3.51,5.70]){
   k.cyl(u+a*1.058,r,v+d,.866,.244,.866,ink,0,0,Math.PI/2);
   k.cyl(u+a*1.20,r,v+d,.422,.041,.422,'#9a9f9d',0,0,Math.PI/2);
  }
  k.box(u+a*.836,.817,v+6.333,.39,.14,.08,'#d6d7c3');
 }
 k.finish();
}

export function northLoadingYard(ctx,parent,s,ground){
 if(s.key!==northRailKey)return null;
 const {T,materials}=ctx,base=ground(s.x,s.z),[x0,z0,x1,z1]=northYardBounds;
 const heights=[];
 for(let i=0;i<=4;i++)for(let j=0;j<=8;j++)heights.push(ground(...s.at(mix(x0,x1,i/4),mix(z0,z1,j/8)))-base);
 const y=Math.max(...heights)+.037;
 if(!Number.isFinite(y)||y-Math.min(...heights)>.76)return null;
 const root=pivot(T,parent,'合肥北 · 集装箱场围栏（模拟）');root.visible=false;
 staticYard(T,materials,root,y);
 const carriage=pivot(T,root,'龙门吊 · 小车与四根吊索',0,y,0),a=landmarkKit(T,materials,carriage,()=>0);
 a.box(0,span+.271,beamZ,2.71,.63,5.76,ink);
 a.box(-.32,span+.821,beamZ+1.49,1.39,.84,1.31,sun);
 for(const u of [-.70,.70])for(const v of [-2.02,2.02])a.box(u,span-.51,survey[0][1]+v,.053,1.1,.057,ink);
 a.finish();
 const cable=carriage.children.find(o=>o.isInstancedMesh),start=cable.count-4,stamp=new T.Object3D();
 cable.instanceMatrix.setUsage(T.DynamicDrawUsage);cable.boundingSphere.radius+=span;
 const load=pivot(T,root,'龙门吊 · 20英尺箱与吊具'),k=landmarkKit(T,materials,load,()=>0);
 freightBox(k,0,0,0,6.058,2.591,'#315b76');
 k.box(0,2.67,0,2.54,.169,6.15,yellow);
 for(const u of [-.70,.70])for(const v of [-2.02,2.02])k.box(u,2.828,v,.198,.194,.194,ink);
 k.finish();
 let lastU=Infinity,lastY=Infinity;
 return {root,blocked:northYardBlocked,update(time,viewer){
  const dx=(viewer?.x??s.x)-s.x,dz=(viewer?.z??s.z)-s.z;
  root.visible=!viewer?.flight&&dx*dx+dz*dz<near*near;
  if(!root.visible)return;
  const q=northCraneCycle(time);
  if(q.u!==lastU){lastU=q.u;carriage.position.x=q.u;load.position.x=q.u;}
  if(q.height!==lastY){
   lastY=q.height;load.position.y=y+q.height;load.position.z=q.v;
   const bottom=q.height+2.89,top=span-.083,depth=top-bottom;
   for(const [i,u] of [-.70,.70].entries())for(const [j,v] of [-2.02,2.02].entries()){
    stamp.position.set(u,(top+bottom)/2,q.v+v);stamp.scale.set(.053,depth,.057);stamp.updateMatrix();
    cable.setMatrixAt(start+i*2+j,stamp.matrix);
   }
   cable.instanceMatrix.clearUpdateRanges();cable.instanceMatrix.addUpdateRange(start*16,64);cable.instanceMatrix.needsUpdate=true;
  }
  root.userData.loading={...q,stageY:y};
 }};
}
