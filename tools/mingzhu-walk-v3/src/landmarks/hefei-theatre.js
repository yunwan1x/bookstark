import {actor,walk} from '../gameplay/daily-life.js';
import {printBoard} from './landmark-kit.js';
import {between,clamp01,inRect,timberFloor,venueMap,venueScene,venueWalker} from './venues/venue-walk.js';
import {theatreMusic,venuePrograms} from '../audio/venue-cues.js';
import {theatreFoyer} from './venues/theatre-foyer.js';

const foyer=[-11,-47,11,43],upper=4.6;
const sections=[
  {id:'opera',name:'歌剧厅',centre:0,half:14.4,rear:16,front:-22,rows:22,first:-11.35,gap:1.10,rise:.135,height:12.8,upper:true,wood:'#936047',chair:'#a13935',trim:'#c78953'},
  {id:'concert',name:'音乐厅',centre:-30.5,half:13.15,rear:14.3,front:-19,rows:19,first:-9.85,gap:1.13,rise:.133,height:11.6,upper:true,wood:'#b08451',chair:'#aa8c6c',trim:'#d5a35d'},
  {id:'blackbox',name:'多功能厅',centre:27,half:11.25,rear:12,front:-15.5,rows:14,first:-6.9,gap:1.12,rise:.125,height:8.5,upper:false,wood:'#414448',chair:'#536266',trim:'#8a9c9a'},
];
const stair=[6.45,11.9,9.55,29.2],exit={x:0,z:41.6},desk={x:-3.9,z:32.1};
const stairHeight=z=>clamp01((stair[3]-z)/(stair[3]-stair[1]))*upper;
const aisle=u=>Math.min(Math.abs(u),Math.abs(Math.abs(u)-6.05));
const wave=(h,u)=>-((u/h.half)**2)*(h.id==='blackbox'?.32:1.70);
const rowZ=(h,row,u)=>h.first+row*h.gap+wave(h,u);
const shelf=(h,row)=>Math.min(.0,(row-h.rows+1)*h.rise);
const stageFloor=h=>shelf(h,0)+.87;
const toWorld=(h,u,z)=>[h.x+z,h.centre-u];
const toLocal=(h,x,z)=>[h.centre-z,x-h.x];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);

function curvedRibbon(v,group,a,b,width,material,samples=28){
  const xyz=[],ix=[];
  for(let i=0;i<=samples;i++){
    const x=(i/samples-.5)*width;
    xyz.push(...a(x,i/samples),...b(x,i/samples));
    if(i>0){const j=i*2;ix.push(j-2,j,j+1,j-2,j+1,j-1);}
  }
  return v.mesh(group,v.geometry(xyz,ix),material);
}

function decorateFoyer(v,halls,makePerson){
  const group=new v.T.Group();group.name='大剧院 · 湖畔前厅';v.root.add(group);
  const k=v.kit(group),white='#dddcd1',oak='#a27a51',ink='#53616a',metal='#878e89';
  timberFloor(v,group,0,-2,21.95,90,.006,['#a3a299','#adaaa1','#a19e96','#969892','#b7b4aa'],true);
  for(const x of [-8.9,8.9])k.box(x,.011,-2,.105,.014,88,'#d8c7a7');
  for(let z=-43;z<42;z+=5.4)k.box(0,.014,z,19.9,.013,.033,'#766c63');
  k.box(11.05,4.7,-2,.25,9.4,90,white);k.box(0,4.8,-47,22,9.6,.26,white);
  for(const z of [-43,-34,-25,-16,-7,2,11,20,29,38]){
    for(const x of [-9.75,10.26])k.cyl(x,4.64,z,.34,9.18,.34,metal);
    k.box(10.86,1.94,z,.043,2.92,4.05,z%2?'#9aa9a5':'#afbbad');
    for(let i=0;i<7;i++)k.box(10.81,2.05,z-1.86+i*.62,.10,3.36,.075,'#bfc5b5');
  }
  for(const side of [-1,1]){
    k.box(side*6.52,3.19,43,9.2,6.42,.21,'#8ca8ac');
    for(let n=0;n<7;n++)k.box(side*(2.04+n*1.44),3.24,42.88,.069,6.43,.132,ink);
  }
  k.box(0,4.58,43,4.1,3.85,.204,white);k.box(0,3.24,42.92,4.16,.12,.28,ink);
  v.board(k,0,3.57,42.58,2.75,.51,'出口 · 湖畔广场','返回天鹅湖北岸','EXIT','#335e51',Math.PI);
  v.board(k,0,3.57,-46.74,5.1,.95,'合肥大剧院','入场 / 节目单 / 楼座','合肥 · 天鹅湖','#5b4b40');
  // Only the public door openings break the corridor wall. The upper doors lead to the balconies.
  let end=-47;
  for(const h of [...halls].sort((a,b)=>a.centre-b.centre)){
    const lo=h.centre-2.15,hi=h.centre+2.15;
    k.box(-11,4.90,(end+lo)/2,.23,9.81,lo-end,white);end=hi;
    k.box(-11,3.85,h.centre,.21,1.58,4.31,white);
    k.box(-11,h.upper?8.57:7.22,h.centre,.23,h.upper?2.46:5.28,4.31,white);
    for(const y of h.upper?[0,upper]:[0]){
      for(const side of [-1,1])k.box(-10.81,y+1.57,h.centre+side*2.10,.24,3.14,.15,ink);
      k.box(-10.8,y+3.16,h.centre,.38,.17,4.40,oak);
      v.board(k,-10.58,y+3.48,h.centre,3.62,.55,h.name,y?'二层楼座':'池座入口',h.upper?'观演导向':'小剧场','#604b49',Math.PI/2);
    }
  }
  k.box(-11,4.9,(43+end)/2,.23,9.80,43-end,white);
  const downlights=v.material({color:0xffe7bd,toneMapped:false},true);
  const ceiling=[0xdad8ca,0xe2dfd3,0xe5e2d6].map(color=>v.material({color,roughness:.76,side:v.T.DoubleSide}));
  for(let j=-3;j<=3;j++){
    const x=j*3.1,material=ceiling[(j+3)%3];
    curvedRibbon(v,group,(z)=>[x-1.49+Math.sin(z*.09)*.28,9.68+.34*Math.cos(z*.08+j*.43),z-2],
      (z)=>[x+1.49+Math.sin(z*.09)*.28,9.78+.39*Math.cos(z*.08+j*.43),z-2],90,material,48);
    curvedRibbon(v,group,(z)=>[x+1.42+Math.sin(z*.09)*.28,9.73+.39*Math.cos(z*.08+j*.43),z-2],
      (z)=>[x+1.48+Math.sin(z*.09)*.28,9.73+.39*Math.cos(z*.08+j*.43),z-2],89,downlights,48);
  }
  for(const side of [-1,1]){
    const cx=side*8.41;k.box(cx,upper-.145,-16.6,5.22,.29,56.9,'#9e9790');
    k.box(side*5.80,upper+.055,-16.6,.069,.092,56.9,'#697779');
    k.box(side*5.80,upper+1.055,-16.6,.062,.056,56.9,metal);
    const glass=v.mesh(group,v.materials.unit,v.material({color:0x97b5b7,transparent:true,opacity:.20,depthWrite:false}));
    glass.position.set(side*5.80,upper+.54,-16.6);glass.scale.set(.031,.94,56.75);
    for(let z=-44.8;z<11.2;z+=2.16)k.box(side*5.80,upper+.49,z,.044,1.01,.047,metal);
  }
  k.box(0,upper-.14,13.10,12.1,.29,3.3,'#b1a79b');
  for(const z of [11.55,14.66]){
    k.box(0,upper+.98,z,12.04,.069,.060,metal);
    for(let i=-5;i<=5;i++)k.box(i*1.03,upper+.48,z,.040,.98,.046,metal);
    const pane=v.mesh(group,v.materials.unit,v.material({color:0x9cb5b4,transparent:true,opacity:.19,depthWrite:false}));
    pane.position.set(0,upper+.49,z);pane.scale.set(12.01,.91,.036);
  }
  const n=29,step=(stair[3]-stair[1])/n;
  for(let j=0;j<n;j++){
    const h=upper*(j+1)/n,z=stair[3]-(j+.50)*step;
    k.box(8,h/2,z,3.09,h,step+.01,'#9c917f');
    k.box(8,h+.021,z+step*.43,3.06,.037,.038,'#dccbb1');
  }
  for(const x of [6.40,9.65]){
    k.rod(x,.93,29.25,x,upper+1.0,11.88,.055,metal);
    for(let z=12.0;z<=29.2;z+=1.27)k.cyl(x,stairHeight(z)+.46,z,.048,.94,.048,metal);
  }
  const ledger=printBoard({tag:'节目单 · 体验演出',title:'湖畔三场',sub:'北侧音乐厅　中央歌剧厅　南侧多功能厅',color:'#594743'});
  k.box(-4.2,.57,29.8,4.85,1.14,1.34,oak);k.box(-4.2,1.16,29.8,4.97,.12,1.46,'#d2c2a7');
  k.box(-4.2,1.43,29.77,3.8,.42,.12,ink);k.face(-4.2,1.43,29.839,3.68,.37,ledger,0,true,512);
  k.box(-2.58,1.37,29.80,.54,.37,.14,'#4b5352');k.box(-5.90,1.24,30.07,.58,.06,.34,'#e3d8be');
  v.board(k,-5,3.08,30.4,3.72,.62,'售票与节目单','领票后去任一厅的座席','剧院服务','#594743');
  for(const z of [-33,-22,0,27]){
    k.bench(5.25,z,2.38);k.planter(4.40,z-1.22,.69,.77,z+60);
  }
  for(const [i,h] of halls.entries()){
    const x=10.72,z=h.centre+4.5,title=venuePrograms[h.id].title;
    k.box(x,2.18,z,.12,2.8,1.72,'#66564b');
    v.board(k,x-.08,2.18,z,1.60,2.66,title,h.name,'今场演出',i===1?'#355051':'#693e3c',-Math.PI/2);
  }
  const clerk=actor({seated:makePerson},group,0);clerk.group.name='剧院票务员';
  walk(clerk,0,-3.8,.02,28.53,0,0);
  return group;
}

function auditorium(v,h,audio){
  const g=new v.T.Group();g.name=h.name;g.position.set(h.x,0,h.centre);g.rotation.y=Math.PI/2;v.root.add(g);
  const k=v.kit(g),W=h.half,R=h.rear,F=h.front,Z=(R+F)/2,D=R-F,stage=stageFloor(h);
  const cloth=v.material({color:h.id==='opera'?0x782e2a:0x3c3630,roughness:.82,side:v.T.DoubleSide});
  const fascia=v.material({color:h.wood,roughness:.54,side:v.T.DoubleSide});
  const dark='#332b2c',wood=v.material({color:h.wood,roughness:.63,side:v.T.DoubleSide});
  k.box(0,shelf(h,0)-.265,Z,2*W,.51,D,h.wood);
  k.box(0,h.height*.49,F,2*W,h.height+3.1,.26,h.wood);
  k.box(0,h.height+.10,Z,2*W,.35,D+1,dark);
  for(const side of [-1,1]){
    k.box(side*W,h.height*.47,Z,.24,h.height+3.6,D,h.wood);
    for(let z=F+.9;z<R-.28;z+=h.id==='concert'?.235:.91){
      const offset=Math.sin(z*.51)*.114;
      k.box(side*(W-.14),h.height*.40,z,.12+offset+.12,h.height+2.38,h.id==='concert'?.118:.43,z%2?h.wood:h.trim);
    }
    k.box(side*(2.25+(W-2.25)/2),h.height/2+.8,R,W-2.25,h.height+2.6,.21,h.wood);
  }
  k.box(0,3.79,R,4.42,1.28,.22,h.wood);
  if(h.upper)k.box(0,8.77,R,4.42,2.79,.22,h.wood);
  else k.box(0,6.85,R,4.42,5.3,.22,h.wood);
  v.board(k,0,2.75,R-.19,3.51,.55,'返回前厅','出口方向','EXIT','#325252',Math.PI);
  if(h.upper)v.board(k,0,upper+2.62,R-.19,3.51,.53,'楼座出口','返回二层前厅','EXIT','#325252',Math.PI);

  const stepMat=h.id==='opera'?v.material({color:'#815238',roughness:.69,side:v.T.DoubleSide}):wood;
  for(let r=0;r<h.rows;r++){
    const height=shelf(h,r),next=rowZ.bind(null,h,r);
    curvedRibbon(v,g,u=>[u,height,next(u)-h.gap*.50],u=>[u,height,next(u)+h.gap*.50],2*W-.44,stepMat,25);
    if(r)curvedRibbon(v,g,u=>[u,height,next(u)-h.gap*.50],u=>[u,height-h.rise,next(u)-h.gap*.50],2*W-.45,wood,25);
    for(const u of [-8.0,0,8.0])if(Math.abs(u)<W-1.1){
      const z=next(u)-h.gap*.50;
      k.box(u,height+.014,z,.62,.025,.033,'#ceb17d');
    }
  }
  curvedRibbon(v,g,u=>[u,0,rowZ(h,h.rows-1,u)+h.gap*.5],
    u=>[u,0,R-3.45],2*W-.48,stepMat,25);
  k.box(0,-.117,R-1.73,2*W-.49,.235,3.53,h.wood);
  k.box(0,stage-.30,F+6.27,2*W-3.30,.59,12.8,'#896444');
  timberFloor(v,g,0,F+6.1,2*W-3.25,12.8,stage+.001,['#b38a61','#af855d','#bc9367','#a17c54']);
  for(const side of [-1,1])for(let i=0;i<4;i++)k.box(side*(W-2.0),stage-.125-(3-i)*.16,F+12.6+(3-i)*.42,1.06,.30,.45,'#9d7b55');
  k.box(0,stage+.27,F+12.6,W*1.45,.43,.063,'#3b3031');
  const stageFront=F+12.4;
  const seats=[];
  function seat(u,z,y,row,balcony=false){
    const angle=Math.atan2(-u,(F+9)-z),backX=u-Math.sin(angle)*.26,backZ=z-Math.cos(angle)*.26;
    const muted=row%5===0&&h.id==='opera'?'#922e2e':h.chair;
    k.box(u,y+.45,z,.50,.145,.50,muted,angle);
    k.box(backX,y+.74,backZ,.515,.52,.125,muted,angle,.082);
    k.box(backX,y+.30,backZ,.374,.37,.084,'#403632',angle);
    for(const sign of [-1,1]){
      const x=u+Math.cos(angle)*sign*.276,s=z-Math.sin(angle)*sign*.276;
      k.box(x,y+.34,s,.049,.60,.43,'#57453e',angle);k.box(x,y+.64,s,.087,.060,.47,h.trim,angle);
    }
    const nearAisle=aisle(u)<1.56||Math.abs(u)>W-1.44;
    seats.push({u,z,y,row,balcony,nearAisle,angle});
  }
  for(let r=0;r<h.rows;r++){
    if(r===Math.floor(h.rows*.59))continue;
    const limit=Math.floor((W-.94)/.74);
    for(let i=-limit;i<=limit;i++){
      const u=i*.74;if(aisle(u)<(i===0?1.03:.88))continue;
      seat(u,rowZ(h,r,u),shelf(h,r),r);
    }
  }
  if(h.upper){
    const front=u=>(h.id==='opera'?6.45:5.42)-(u/W)**2*3.18;
    curvedRibbon(v,g,u=>[u,upper,front(u)],u=>[u,upper,R-.02],2*W-.54,wood,35);
    curvedRibbon(v,g,u=>[u,upper-.77,front(u)],u=>[u,upper+.055,front(u)],2*W-.50,fascia,35);
    curvedRibbon(v,g,u=>[u,upper+.88,front(u)+.075],u=>[u,upper+.99,front(u)+.075],2*W-.55,fascia,36);
    for(const [r,z] of [9.05,10.22,11.39].entries()){
      if(z>R-1.0)continue;
      for(let u=-W+.78;u<W-.69;u+=.74)if(aisle(u)>.86)seat(u,z,upper,r,true);
    }
    if(h.id==='opera'){
      const next=u=>10.0-(u/W)**2*3.36;
      curvedRibbon(v,g,u=>[u,8.20,next(u)],u=>[u,8.20,R],2*W-.65,wood,35);
      curvedRibbon(v,g,u=>[u,7.56,next(u)],u=>[u,8.36,next(u)],2*W-.65,fascia,35);
      for(let u=-W+.9;u<W-.75;u+=.78)if(aisle(u)>.9)k.box(u,8.74,11.4,.53,.64,.50,'#842d2a');
    }
    h.balconyFront=front;
  }
  if(h.id==='concert'){
    for(const side of [-1,1])for(let i=0;i<18;i++)k.box(side*(W-.56),2.1,F+5+i*.71,.66,.61,.51,'#b29876');
    const z=F+2.02;
    k.box(0,stage+3.31,z,9.55,6.62,1.53,'#704b33');
    for(let p=-21;p<=21;p++){
      const x=p*.209,height=3.1+2.95*Math.pow(1-Math.abs(p)/23,.24)+(p%4)*.17;
      const pipe=v.material({color:p%4===0?'#a5a5a3':'#bbb6a8',roughness:.28,metalness:.71});
      const m=v.mesh(g,v.materials.round,pipe);m.scale.set(.17,height,.17);m.position.set(x,stage+.39+height/2,z+.83);
      k.box(x,stage+.88,z+.923,.081,.114,.012,'#514843');
    }
    k.box(0,stage+.49,F+7.0,1.35,.75,.50,'#906743');k.box(0,stage+.88,F+6.93,1.24,.07,.44,'#ede0c0');
    for(let i=-8;i<=8;i++)k.box(i*.066,stage+.918,F+6.95,.022,.023,.16,'#494140');
    k.bench(0,F+7.52,1.26);v.board(k,0,stage+7.23,F+3.13,3.85,.53,'管风琴','音乐厅 · 木饰面与折面天花','乐器参观','#634e3b');
  }else{
    for(const side of [-1,1]){
      k.box(side*(W-1.18),stage+4.72,stageFront+.23,1.97,9.45,1.03,h.wood);
      k.box(side*(W-2.37),stage+4.50,stageFront-.3,.26,9.0,.18,h.trim);
    }
    k.box(0,stage+9.58,stageFront+.25,W*1.77,.86,1.04,h.wood);
  }
  const curtains=[];
  const fabricW=W-.94;for(const side of [-1,1]){
    const positions=[],ix=[],w=fabricW/2,high=h.id==='blackbox'?5.25:8.59;
    for(let i=0;i<=32;i++){
      const x=(i/32-.5)*w*2,z=.17*Math.sin(i*1.46)+.04*Math.sin(i*.42);
      positions.push(x,0,z,x,high,z*.79);if(i>0){const j=i*2;ix.push(j-2,j,j+1,j-2,j+1,j-1);}
    }
    const panel=v.mesh(g,v.geometry(positions,ix),cloth);panel.position.set(side*w,stage,stageFront-.2);curtains.push(panel);
  }
  const set=new v.T.Group();set.name=h.id==='concert'?'管风琴演出':'湖畔舞台布景';g.add(set);
  const art=v.kit(set);
  const lit=v.material({color:0xffdf9b,toneMapped:false},true);
  for(let j=0;j<6;j++){
    const z=F+4.7+j*.75,angle=Math.sin(j*.6)*.20,x=(j-2.5)*1.69;
    if(h.id!=='concert'){
      art.box(x,stage+1.70+(j%3)*.21,z,2.48,3.43+(j%3)*.42,.054,['#325d64','#467d7b','#45667e'][j%3],angle,0,Math.sin(j)*.27);
      art.rod(x-.35,stage,z+.17,x+.38,stage+2.94,z+.17,.046,'#98b09a');
    }
  }
  if(h.id!=='concert'){
    const orb=v.mesh(set,v.materials.ball,lit,'灯光圆月');orb.position.set(2.62,stage+4.94,F+6.4);orb.scale.set(2.20,2.20,.14);
    for(let i=-5;i<=5;i++)art.box(i*.89,stage+.033,F+9.35,.085,.045,1.45,'#d7be8a',.20*i);
  }
  for(let j=0;j<5;j++){
    const z=F+9.22+j*3.65,width=2*W-.35,top=h.height-.31;
    const panel=h.id==='opera'?cloth:fascia;
    curvedRibbon(v,g,u=>[u,top-.65*Math.cos(u/W*Math.PI/2),z-.93],
      u=>[u,top-.62*Math.cos(u/W*Math.PI/2),z+1.36],width,panel,24);
    for(let i=-4;i<=4;i++){
      const x=i*W/5.2;const lamp=v.mesh(g,v.materials.ball,lit);lamp.position.set(x,top-.72*Math.cos(x/W*Math.PI/2),z+.75);lamp.scale.set(.116,.063,.115);
    }
  }
  const frontLight=new v.T.PointLight(h.id==='concert'?0xffdfab:0xffbb91,0,22,2);
  frontLight.position.set(0,stage+6.11,F+9.42);g.add(frontLight);
  const rim=new v.T.PointLight(h.id==='concert'?0xffc696:0x75cbd8,0,19,2);
  rim.position.set(-4.89,stage+3.80,F+5.50);g.add(rim);
  for(let i=-4;i<=4;i++){
    k.box(i*2.0,stage+8.77,stageFront-2.2,.25,.27,.40,'#384043');
    k.rod(i*2.0,stage+9.55,stageFront-2.2,i*2.0,stage+8.77,stageFront-2.2,.047,'#55504a');
  }
  const hall=h;
  Object.assign(hall,{group:g,seats,curtains,set,frontLight,rim,showStart:null,stage,occupied:[],
    program:venuePrograms[h.id],play:theatreMusic(audio,venuePrograms[h.id]),cueState:''});
  return hall;
}

function hallFloor(h,u,z,y){
  if(Math.abs(u)>h.half-.36||!between(z,h.front+.28,h.rear+.13))return null;
  if(y>2.0){
    if(!h.upper||z<h.balconyFront(u)+.31)return null;
    return h.seats.some(s=>s.balcony&&Math.abs(s.u-u)<.34&&Math.abs(s.z-z)<.33)?null:upper;
  }
  if(z<h.front+12.85)return z>h.front+11.9?stageFloor(h)-.42:null;
  if(z>h.rear-3.50)return 0;
  const row=Math.max(0,Math.min(h.rows-1,Math.floor((z-h.first-wave(h,u))/h.gap+.50)));
  const chair=h.seats.some(s=>!s.balcony&&s.row===row&&Math.abs(s.u-u)<.35&&Math.abs(s.z-z)<.36);
  return chair?null:shelf(h,row);
}

export function hefeiTheatre(T,materials,entry,makePerson,audio){
  const v=venueScene(T,materials,entry,'#4e4038');
  const halls=sections.map(spec=>auditorium(v,{...spec,x:-11-spec.rear},audio));
  const lounge=theatreFoyer(v,decorateFoyer(v,halls,makePerson),makePerson);
  const portal=(h,z)=>Math.abs(h.centre-z)<1.92;
  const foyerBlocks=[[-6.73,29.01,-1.54,30.60],...[-33,-22,0,27].flatMap(z=>[[4.01,z-1.54,4.86,z-.80],[3.95,z-.40,6.58,z+.47]])];
  const upperPath=(x,z)=>((x<=-5.96||x>=5.96)&&between(z,-45,11.78))||between(z,11.76,14.27);
  const finder=(x,z)=>halls.find(h=>z>=h.centre-h.half+.35&&z<=h.centre+h.half-.35&&x>=h.x+h.front+.24);
  function support(x,z,y){
    if(between(x,-11.43,-10.66)){
      const h=halls.find(h=>portal(h,z));
      return h&&(y<=2||h.upper)?(y>2?upper:0):null;
    }
    if(x>=-10.66){
      if(!inRect(x,z,foyer,.29))return null;
      if(inRect(x,z,stair,.045))return stairHeight(z);
      if(y>2.0)return upperPath(x,z)?upper:null;
      return lounge.blocked(x,z)||foyerBlocks.some(r=>inRect(x,z,r,-.23))?null:0;
    }
    const h=finder(x,z);if(!h)return null;
    if(x>=-11.29&&(!portal(h,z)||y>2.0&&!h.upper))return null;
    const [u,v]=toLocal(h,x,z);return hallFloor(h,u,v,y);
  }
  const walker=venueWalker(v,[0,40.6,Math.PI,.0,.098],support),p=walker.p;
  const cast=[actor({seated:makePerson},v.root,0),actor({seated:makePerson},v.root,2)];
  const crowd=Array.from({length:14},(_,i)=>actor({seated:makePerson},v.root,(1+i)%4));
  for(const [i,person] of crowd.entries())person.group.name='剧院观众 '+(i+1);
  const byDoor=h=>p.x>-14&&p.x<-7&&Math.abs(p.z-h.centre)<3.7;
  const timeFor=(h,time)=>h.showStart===null?-1:Math.max(0,time-h.showStart);
  const phase=(h,age)=>age<0?'idle':age<7?'seating':age<7+h.program.duration?'show':age<12.1+h.program.duration?'bow':age<21+h.program.duration?'exit':'idle';
  let clock=0,ticket=false,seated=null,seatDeparture,area=null,previousArea=null;
  function audience(h,age,state,t){
    const time=age<0?0:age;
    const leaving=state==='exit';
    for(const [i,person] of crowd.entries()){
      const seat=h.occupied[i],delay=i*.20,begin=time-delay;
      const elapsed=leaving?time-h.program.duration-12.1-delay:begin;
      person.group.visible=!!seat&&state!=='idle'&&(state!=='seating'||begin>0)&&(!leaving||elapsed<6.1);
      if(!person.group.visible)continue;
      const side=Math.sign(seat.u),atDoor=(i%3-1)*.40;
      const lane=Math.abs(seat.u)<2.6?0:Math.abs(seat.u)>9.6?side*(h.half-.80):side*6.05;
      const f=state==='seating'?clamp01(begin/4.25):leaving?1-clamp01(elapsed/6.1):1;
      const fromDoor=clamp01(f/.26),downAisle=clamp01((f-.26)/.58),toSeat=clamp01((f-.84)/.16);
      const u=atDoor+(lane-atDoor)*fromDoor+(seat.u-lane)*toSeat;
      const landing=h.rear-1.85,z=landing+(seat.z-landing)*downAisle+(1-fromDoor)*1.65;
      const [x,Z]=toWorld(h,u,z);
      const height=downAisle===1?seat.y:hallFloor(h,lane,z,0)??seat.y*downAisle;
      const sitting=f>=1,yaw=sitting?seat.angle+Math.PI/2:
        (f<.26?Math.atan2(-1.65,atDoor-lane):f<.84?-Math.PI/2:seat.u<lane?0:Math.PI)+(leaving?Math.PI:0);
      walk(person,t+i*.09,x,height-(sitting?.38:0),Z,yaw,sitting?0:.61);
      if(sitting)for(const l of ['L','R']){person.rig['thigh'+l].rotation.x=-1.37;person.rig['shin'+l].rotation.x=1.4;}
    }
  }
  function stage(h,age,state,t){
    const playing=state==='show',bows=state==='bow',f=playing?clamp01((age-7)*.67):bows?1:state==='exit'?clamp01(1-(age-h.program.duration-12.1)*.69):0;
    for(const [i,leaf] of h.curtains.entries()){
      const side=i?1:-1,count=h.half-.94;
      leaf.visible=h.id!=='concert';
      leaf.position.x=side*count*.5*(1+f*.89);leaf.scale.x=1-f*.88;
    }
    h.frontLight.intensity=18+f*(h.id==='concert'?86:127);
    h.rim.intensity=8+f*(53+23*Math.sin(t*.43));
    h.set.rotation.y=h.id==='blackbox'?f*.009*Math.sin(age*.21):0;
    for(const [i,person] of cast.entries()){
      person.group.visible=(playing||bows)&&(i===0||h.id!=='concert');
      if(!person.group.visible)continue;
      const u=h.id==='concert'?0:(i?1:-1)*(1.42+Math.sin(age*.90+i)*1.24);
      const Z=h.id==='concert'?h.front+7.51:h.front+9.96+.54*Math.sin(age*.49+i*2.9),[x,z]=toWorld(h,u,Z);
      walk(person,t,x,h.stage-(h.id==='concert'?.41:0),z,bows?Math.PI/2:h.id==='concert'?-Math.PI/2:Math.PI/2,.38*(playing&&h.id!=='concert'));
      const rig=person.rig;rig.armL.rotation.x=-.74+.28*Math.sin(age*2.82+i);rig.armR.rotation.x=-.72+.26*Math.sin(age*3.16+i*3);
      if(h.id==='concert')for(const side of ['L','R']){rig['thigh'+side].rotation.x=-1.45;rig['shin'+side].rotation.x=1.40;}
      if(bows)person.group.rotation.z=.11*Math.sin((age-7-h.program.duration)*1.4);
      else person.group.rotation.z=0;
    }
    if(state!==h.cueState){
      if(state==='bow')audio.venueEvent?.('applause');
      if(state==='show')audio.venueEvent?.('call');
      if(state==='seating')h.play(-1,0);
      h.cueState=state;
    }
    if(playing)h.play(age-7,.71);
  }
  function frame(renderer,aspect,keys,dt,time){
    clock=time;walker.step(keys,dt);area=p.x< -11?finder(p.x,p.z):null;
    const nearby=area??halls.find(byDoor);
    for(const h of halls)h.group.visible=h===nearby;
    const age=area?timeFor(area,time):-1,state=area?phase(area,age):'idle',dark=state==='show'||state==='bow';
    audio.venueLevel?.(area?1:.13);
    v.sky.intensity=area?(dark?.73:1.51):1.84;v.key.intensity=area?(dark?.38:1.18):1.36;
    v.sky.color.set(area?'#ffd7ad':'#fff1da');
    lounge.update(p,time,!area);
    if(nearby)stage(nearby,timeFor(nearby,time),nearby===area?state:'idle',time);
    else for(const a of cast)a.group.visible=false;
    if(area)audience(area,age,state,time);
    else for(const a of crowd)a.group.visible=false;
    if(previousArea&&area!==previousArea)previousArea.cueState='';previousArea=area;
    walker.look(renderer,aspect,dt);
  }
  function nextSeat(){
    if(!area)return null;
    const [u,z]=toLocal(area,p.x,p.z),upperTier=p.y>2;
    const used=phase(area,timeFor(area,clock))==='idle'?[]:area.occupied;
    return area.seats.filter(s=>s.nearAisle&&s.balcony===upperTier&&!used.includes(s)&&Math.abs(s.y-p.y)<.34&&Math.hypot(s.u-u,s.z-z)<1.44)
      .sort((a,b)=>Math.hypot(a.u-u,a.z-z)-Math.hypot(b.u-u,b.z-z))[0];
  }
  function action(){
    if(seated)return '起身离席';
    if(p.y<.25&&distance(p,exit)<2.15)return '走出大剧院';
    if(p.y<.25&&distance(p,desk)<2.55)return ticket?'查看三个厅的节目':'领取观演票';
    const fixture=p.y<.25&&lounge.fixture(p.x,p.z);
    if(!area&&fixture)return fixture.prompt;
    const s=nextSeat();if(s)return '就座观演 · '+(s.balcony?'楼座':'池座')+String(s.row+1)+' 排';
    return '';
  }
  function use(toast){
    const next=action();
    if(next==='走出大剧院')return false;
    if(seated){walker.place(...seatDeparture);seated=null;return true;}
    if(next.includes('节目')||next==='领取观演票'){
      ticket=true;audio.venueEvent?.('ticket');toast('观演票 · 湖畔三场','中央歌剧厅、北侧音乐厅、南侧多功能厅均可入场。沿过道靠近座位按 F 就座。');return true;
    }
    const fixture=!area&&p.y<.25&&lounge.fixture(p.x,p.z);
    if(fixture){
      if(fixture===lounge.chair){
        seatDeparture=[...fixture.stand,p.yaw,p.pitch,p.y];seated=fixture;
        walker.place(fixture.x,fixture.z,fixture.yaw,.045,0,true);
      }
      toast(fixture.title,fixture.detail);return true;
    }
    const seat=nextSeat();
    if(seat){
      const h=area;seatDeparture=[p.x,p.z,p.yaw,p.pitch,p.y];seated=seat;
      const [x,z]=toWorld(h,seat.u,seat.z),[tx,tz]=toWorld(h,0,h.front+8.0);
      walker.place(x,z,Math.atan2(tx-x,tz-z),.09,seat.y,true);
      if(phase(h,timeFor(h,clock))==='idle'){
        h.showStart=clock;h.cueState='';h.play(-1,0);
        const available=h.seats.filter(s=>s!==seat&&!s.balcony&&s.nearAisle&&s.row>1&&s.row<h.rows-2);
        h.occupied=Array.from({length:crowd.length},(_,i)=>available[Math.floor((i+.5)*available.length/crowd.length)]);
      }
      toast(h.program.title,h.name+'　·　'+(seat.balcony?'楼座':'池座')+(seat.row+1)+' 排。请等观众就座，按 F 可随时起身。');
    }
    return true;
  }
  v.finish();
  const zones=[[-11,-47,11,43,'#807367','前厅'],...halls.map(h=>[h.x+h.front,h.centre-h.half,-11,h.centre+h.half,h.wood,h.name])];
  return {visit:entry,frame,use,orbit:walker.orbit,dispose(){audio.venueLevel?.(0);v.dispose();},
    get position(){return walker.position;},get mode(){return area?area.name+(p.y>2?' · 楼座':' · 池座'):'合肥大剧院 · '+(p.y>2?'二层走廊':'湖畔前厅');},get prompt(){return action();},
    get detail(){
      if(!area)return p.y>2?'沿连廊前往歌剧厅或音乐厅的楼座':'售票处领取节目单。中央是歌剧厅，北侧是音乐厅，南侧是多功能厅。';
      return ({seating:'观众正在入场',show:'演出进行中',bow:'演员谢幕',exit:'观众正在散场',idle:'沿过道找到座位后按 F 观演'})[phase(area,timeFor(area,clock))];
    },
    drawMap(g){venueMap(g,p,zones,[-53,-47,11,43],p.y>2?'合肥大剧院 · 2F':'合肥大剧院 · 1F',
      [[0,42,'#50ad8e'],[-4,32,'#f1c183'],[8,19,'#adbcdb'],[7,37,'#b58c68'],[-8,19,'#bd8176']]);},
    get layout(){return {halls,desk,exit,stair,upper,lounge};},get status(){return {ticket,seated:!!seated,resting:seated===lounge.chair,area:area?.id,phase:area?phase(area,timeFor(area,clock)):'lobby',elevation:p.y};},
    positionAt:walker.place,support,
  };
}
