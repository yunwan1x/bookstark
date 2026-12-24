import {hubFinish,cloud,steel,panel} from '../landmarks/hub-kit.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {formedBody} from '../vehicles/vehicle-shell.js';

const pi=Math.PI,porcelain='#f0f1ee',cool='#bfccd4',ink='#314555',light='#fffbef';
// Twin waves enclose a chain of pointed diamond skylights. Both sides of
// the curtain wall and the interior soffit use the same crossing rhythm.
function waves(k,y,x0,x1,z,width,modules,depth,frame,lit){
 const steps=modules*12,span=x1-x0;
 const node=(i,b,a)=>[x0+span*i/steps,y-depth*(1-Math.cos(i*pi/6)**2),
   z+width*(b+a*.5*Math.sin(i*pi/12))];
 for(let b=-1;b<=1;b++)for(const a of [-1,1])for(let i=0;i<steps;i++){
  const p=node(i,b,a),q=node(i+1,b,a);
  k.rod(...p,...q,frame,porcelain);
  if(lit&&i%3===1)k.finishBox(lit,p[0],p[1]-frame*.523,p[2],.118,.046,.118,light);
 }
}
function roofName(root,k,text,x,y,z,angle,w,h){
 k.face(x,y,z,w,h,(g,W,H)=>{
  g.font='900 '+Math.floor(H*.836)+'px "Noto Sans CJK SC",sans-serif';
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#6f2e2a';g.fillText(text,W*.5,H*.569,W*.97);
  g.fillStyle='#da302a';g.fillText(text,W*.5,H*.528,W*.97);
 },angle,true,900);
 root.children.at(-1).material.alphaTest=.36;
}
export function westShell(T,root,k,x,z,w,d,h,edge){
 const span=w/2+11,bay=d/2+6.2,lightwell=17.46;
 const skin=hubFinish(T,'alloy'),glazing=hubFinish(T,'glass');
 const height=(u,v)=>h+2.12+5.6*Math.max(0,Math.min(1,(bay-Math.abs(v))/42,(span-Math.abs(u))/54));
 formedBody(T,root,'合肥西站 · 折板银檐',patch=>{
  for(const a of [-1,1]){
   patch(46,14,(s,t)=>{
    const u=(s*2-1)*span,v=a*t*bay;
    return [x+u,height(u,v),z+v];
   },'#bacad4');
   patch(46,1,(s,t)=>[x+(2*s-1)*span,h-.5+t*2.62,z+a*bay],cool);
   patch(1,18,(s,t)=>[x+a*span,h-.5+s*2.62,z+bay*(2*t-1)],cool);
  }
 });
 // Folded metal seams on either side of the glazed spine.
 for(let i=-29;i<=29;i++)for(const a of [-1,1]){
  const u=i*span/30;
  for(let j=0;j<4;j++){
   const v=lightwell+2.46+j*(bay-lightwell-2.46)/4,b=v+(bay-lightwell-2.46)/4;
   k.rod(x+u,height(u,v)+.18,z+a*v,x+u,height(u,b)+.18,z+a*b,.252,porcelain);
  }
 }
 const top=h+7.96;
 k.finishBox(glazing,x,top,z,w-91,.37,lightwell*2,'#b0cfe0');
 for(let i=-3;i<=3;i++)k.box(x,top+.26,z+i*lightwell/3,w-91,.19,.225,steel);
 waves(k,top+.514,x-w*.382,x+w*.382,z,lightwell*.655,7,0,.417);
 for(const a of [-1,1]){
  const front=x+a*w/2;
  k.finishBox(skin,x+a*(span-4.3),h-.55,z,9.42,.61,bay*2,cloud);
  for(let i=-11;i<=11;i++){
   const v=i*d/22;
   k.box(front+a*.489,h*.587,z+v,.181,h*.79,.19,cool);
   for(let band=0;band<3;band++){
    const y=h*.5+band*2.67+3.18*Math.cos(v*pi/d*2+band*.426);
    const Y=h*.5+band*2.67+3.18*Math.cos((v+d/22)*pi/d*2+band*.426);
    if(i<11){
     k.rod(front+a*1.1,y,z+v,front+a*1.1,Y,z+v+d/22,.292+band*.079,porcelain);
     // Only the east elevation. Trace the existing three ribs; +X is out.
     if(a>0)k.plant(edge,front+1.37,(y+Y)/2,z+v+d/44,Math.hypot(Y-y,d/22)+.03,
      .25,1,'#ffce8c',pi/2,0,Math.atan2(y-Y,d/22));
    }
   }
  }
  if(a>0){
   k.plant(edge,front+11.48,h-.68,z,d+11,.18,1,'#ffe2ad',pi/2);
   for(const side of [-1,1])k.plant(edge,front+8.84,9.83,z+side*(d/4+11),d/2-22,.167,1,'#ffdfa5',pi/2);
  }
  k.box(front+a*5.5,h-.75,z,11.86,.42,d+11,'#647986');
  k.box(front+a*4.18,9.68,z,9.19,1.07,d+7.43,cloud);
  k.box(front+a*5.84,8.72,z,5.46,.66,d+6.21,cool);
  k.box(front+a*10.25,h+2.21,z,.8,.45,64,cool);
  roofName(root,k,'合 肥 西 站',front+a*10.88,h+6.424,z,a*pi/2,50,8.22);
  for(let i=-6;i<=6;i++)k.box(front+a*10.34,h+4.2,z+i*3.38,.305,3.92,.176,ink);
 }
}
function blossom(v,k,x,y,z,h){
 // A continuous fluted trumpet with the dark teardrop recesses of the west hall.
 const pos=[],indices=[],segments=64,n=18,pi2=pi*2;
 for(let j=0;j<=n;j++){
  const t=j/n,r=.588+.233*t+2.64*t**4.6,level=y+h*(.55+.45*t);
  for(let i=0;i<segments;i++){
   const angle=pi2*i/segments,span=r*(1+Math.cos(8*angle)*t*t*.061);
   pos.push(x+Math.cos(angle)*span,level,z+Math.sin(angle)*span);
   const a=j*segments+i,b=j*segments+(i+1)%segments;
   if(j)indices.push(a-segments,a,b,b,b-segments,a-segments);
  }
 }
 const mat=v.material({color:0xf9f9f3,side:v.T.DoubleSide,roughness:.39,emissive:0x242321});
 v.mesh(v.root,v.geometry(pos,indices),mat,'石榴花 · 柱帽');
 k.cyl(x,y+h*.276,z,1.179,h*.553,1.179,cloud);
 for(let i=0;i<8;i++){
  const a=(i+.5)*pi/4;
  const at=t=>{
   const r=(.588+.233*t+2.64*t**4.6)*(1-.061*t*t)+.013;
   return [x+Math.cos(a)*r,y+h*(.55+.45*t),z+Math.sin(a)*r];
  };
  for(let j=0;j<4;j++)k.rod(...at(.794+j*.051),...at(.845+j*.051),.041+.047*j,'#7d8a91');
 }
 k.cyl(x,y+.162,z,1.26,.325,1.26,'#82939a');
}
export function westHall(v,h,y,w,d,rise){
 const {T}=v,{k}=h,lightMat=interiorLight(T),metal=interiorFinish(T,'canopyMetal');
 const top=y+rise;
 k.finishBox(metal,0,top+.85,0,w,.63,d,cloud);
 // Skylight panels with a blue shadow line behind the white petal ribs.
 k.box(0,top+.19,0,w,.26,d*.397,'#839fae');
 for(let j=-5;j<=5;j++){
  k.finishBox(lightMat,j*w/11,top-.04,0,w/11-.16,.106,d*.361,'#dcedef');
  k.box(j*w/11,top-.107,0,.097,.118,d*.392,cool);
 }
 waves(k,top-.34,-w/2,w/2,0,d*.126,11,.566,.363,lightMat);
 for(const a of [-1,1]){
  for(let i=0;i<26;i++){
   const z=8.475+i*.535;
   k.box(0,top-.547-.64*Math.cos(i*pi/25),a*z,w,.453,.467,porcelain);
   if(i%9===1)for(let j=-25;j<=25;j++)k.finishBox(lightMat,j*2.93,top-1.438,a*z,.18,.16,.173,light);
  }
  for(const x of [-13.62,13.62]){
   blossom(v,k,x,y,a*12.47,rise-1.02);h.block(x,a*12.47,1.24,1.24);
  }
  for(const x of [-56.5,-32.7,32.7,56.5]){
   k.cyl(x,y+rise*.46,a*12.47,.97,rise*.92,1.073,cloud);
   h.block(x,a*12.47,1.16,1.16);
  }
  k.box(0,y+.015,a*8.109,w,.021,.082,'#81929c');
  for(const u of [4.8,5.138])k.box(a*u,y+.019,0,.08,.024,d,ink);
  k.box(0,y+rise*.62,a*(d*.5-.315),w,1.267,.13,'#667e8a');
  for(let j=-6;j<=6;j++)k.box(j*11.644,y+rise*.62,a*(d*.5-.424),11.57,.58,.156,'#137ac5');
 }
 for(let i=-1;i<=1;i++)for(const side of [-1,1]){
  const x=side*(44+i*10.86);
  h.board(x,-1.72,(side>0?'东':'西')+(i+2)+'    候车区','WAITING AREA',pi,7.98,'#225492');
  for(const dir of [-1,1])for(let j=0;j<3;j++)h.bench(x,dir*(5.46+j*2.63),dir<0?0:pi,'#708591');
 }
}
export function southShell(T,k,d){
 const metal=interiorFinish(T,'canopyMetal'),glass=hubFinish(T,'glass');
 // The central roof ends on the two surveyed facades. Keep the stepped side wings.
 k.finishBox(glass,0,31.55,d/2,27.5,.276,d-16,'#a5b9c9');
 for(let j=-3;j<=3;j++)k.box(j*4.5,31.74,d/2,.246,.31,d-15,steel);
 for(let i=0;i<36;i++)k.box(0,31.87,8+i*(d-16)/35,28.2,.25,.22,cool);
 for(const a of [-1,1]){
  k.finishBox(metal,57.65*a,31.042,d/2,88,.61,d-1,'#bccace',0,0,-a*.011);
  for(let j=0;j<25;j++)k.box(a*(15+j*3.572),31.76-.036*j,d/2,.121,.216,d-1,cloud);
  for(const v of [0,d]){
   const s=v?1:-1;
   k.box(a*57,30,v+s*3.89,111,1.046,6.91,'#afbfc2',0,0,a*.018);
   for(let i=0;i<4;i++)k.box(a*56,27.026+.42*i,v+s*(3.11+i*.58),110,.324,.676,'#cdd5d4');
   k.box(a*27,17.42,v+s*.708,1.963,17.029,1.264,cloud);
   for(let i=0;i<7;i++)k.box(a*(40.37+i*9.31),17.253,v+s*1.21,1.02,16.992,2.66,porcelain);
  }
 }
}
export function southHall(T,k,y){
 const lamp=interiorLight(T),alloy=interiorFinish(T,'canopyMetal');
 for(let i=-5;i<=6;i++){
  const z=i*6+2.94;
  if(z>39)continue;
  for(const a of [-1,1]){
   for(let j=0;j<3;j++)k.finishBox(lamp,a*(1.11+2.166*j),12.28,z,2.063,.098,5.46,'#dbebf0');
   for(const x of [8.87,13.28,18.74,24.18,28.32])k.finishBox(alloy,a*x,12.25,z,1.14,.481,5.64,cloud);
   for(const x of [7,18])k.box(a*x,11.796,z,.81,1.041,6,porcelain);
   if(i%2===0)k.box(a*13.1,11.66,z,5.6,.18,.54,cool);
  }
 }
 for(const a of [-1,1]){
  for(const x of [7,18])for(const z of [-27,-8,6.5,28.7]){
   for(let j=0;j<5;j++)k.box(a*x,11.177+.158*j,z,.982+j*.39,.222,.99+j*.39,cloud);
   const u=a*x;
   k.box(u,9.146,z,1.143,1.933,1.113,ink);
   for(const b of [-1,1])k.staticTransitPanel(u,9.146,z+b*.576,1.066,1.621,{title:x===7?'A':'B',sub:'候车区',bg:'#1c313c',accent:'#eac14a'},b<0?pi:0,true,128);
  }
  k.box(4.51*a,y+.003,-12.945,.139,.014,43.74,ink);
  k.box(4.78*a,y+.005,-12.945,.061,.018,43.74,'#cdb783');
  for(let j=0;j<12;j++)k.box(4.648*a,y+.004,-32.263+j*3.54,.111,.012,1.684,'#b9bcc3');
 }
}

// Public forecourt on the surveyed entrance side. Keep the path between the two beds clear.
export function westPlaza(T,k,x,z){
 const floor=interiorFinish(T,'outdoorPavers'),glass=hubFinish(T,'glass'),metal=interiorFinish(T,'steel');
 // Shared station geometry, two local batches. Neither the shared fixture
 // nor another station's material changes with this forecourt's clock.
 const edge=interiorLight(T).clone(),paving=edge.clone();
 edge.name='西站 · 东檐金线';paving.name='西站 · 铺地呼吸灯';
 k.finishBox(floor,x+43,.021,z,66,.137,155,'#c6c5bd');
 // Continue the existing tiled walk to the zebra. This is the game's
 // forecourt layout, not a surveyed path from the underground station.
 k.finishBox(floor,x+50.6,.055,z,50.7,.136,9.6,'#d3d4cf');
 for(const side of [-1,1]){
  const Z=z+side*5.73;
  k.finishBox(floor,x+50.6,.054,Z,50.7,.13,.79,'#828d90');
  k.finishBox(floor,x+50.6,.053,z+side*4.96,50.7,.13,.176,'#616d72');
  // Recess the same twelve luminous strips per side into a steel bezel.
  // Rail, bezel and lens reuse batches already present at this station.
  for(let i=0;i<12;i++){
   const X=x+29.45+i*3.72;
   k.finishBox(metal,X,.108,Z,1.53,.039,.312,'#c2c9c8');
   k.box(X,.119,Z,1.418,.031,.218,'#334047');
   k.plant(paving,X,.142,Z,1.34,.156,1,'#fff1c9',0,-pi/2);
  }
 }
 k.box(x+19.3,.156,z,11.62,.074,155,'#505b64');
 // The lane divider should not run through the pedestrian stripes.
 for(let i=-11;i<=11;i++)if(Math.abs(i)>1)k.box(x+19.3,.212,z+i*6.9,.144,.023,3.126,cloud);
 for(let i=-6;i<=6;i++)k.box(x+19.3,.235,z+i*.991,11.28,.023,.484,cloud);
 for(const s of [-1,1]){
  const v=z+s*40.8;
  k.finishBox(floor,x+41.6,.352,v,20.4,.54,49.22,'#abb5b3');
  k.box(x+41.6,.629,v,19.86,.089,48.43,'#598658');
  // Soft landscape posts face the pedestrian apron. Keep their entire
  // footprint inside the existing planting beds; no new light sources.
  for(const j of [-1,1]){
   const X=x+41.6+j*4.5,Z=v-s*23.17;
   k.finishBox(metal,X,.738,Z,.36,.154,.36,'#646e74');
   k.finishBox(metal,X,1.378,Z,.218,1.16,.24,'#526470');
   k.finishBox(metal,X,1.977,Z,.248,.056,.27,'#a3afb5');
   k.plant(edge,X,1.402,Z-s*.126,.109,.842,1,'#ffe1b7',s>0?pi:0);
  }
  for(let i=-3;i<=3;i++)for(const a of [-1,1]){
   const X=x+41.6+a*(5.26+1.53*Math.cos(i)),Z=v+i*6.9;
   k.cyl(X,2.1,Z,.171,3.02,.171,'#635142');
   for(let j=-1;j<=1;j++)k.leaves(X+j*.363,3.86,Z+j*.497,3.74,4.38,j*.519);
   k.bench(x+41.6+a*11.14,Z,2.35,a*pi*.5,.114);
  }
  for(let i=0;i<6;i++){
   const X=x+29,Z=z+s*(12+i*11.66);
   k.cyl(X,3.77,Z,.124,7.42,.124,ink);
   k.rod(X,7.32,Z,X+1.447,7.79,Z,.114,ink);k.box(X+1.45,7.78,Z,.891,.137,.306,light);
  }
  k.finishBox(glass,x+61,2.79,v,6.21,5.08,20,steel);
  k.finishBox(metal,x+61,5.419,v,7.41,.326,21.32,cloud);
  for(let j=-4;j<=4;j++)k.box(x+57.78,2.67,v+j*2.46,.151,5.16,.148,cloud);
  k.face(x+57.54,4.45,v,8.8,1.44,panel('合肥西站 · 东广场','EAST PLAZA','#344e69'),-pi/2,true,640);
 }
 return {edge,update(time,dark){
  edge.color.setScalar(.38+dark*1.26);
  paving.color.setScalar(.31+dark*(.84+.38*Math.sin(time*1.05)));
 },dispose(){edge.dispose();paving.dispose();}};
}
