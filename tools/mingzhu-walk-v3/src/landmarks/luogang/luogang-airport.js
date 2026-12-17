import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from '../parks/feicui-lake.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {ringMesh} from '../swan/swan-lake.js';
import {airliner,airlines} from '../../airport/airport-aircraft.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {airportGroundService} from '../../airport/airport-ground.js';

const PI=Math.PI;
const airportStreet='873176114'; // 庐州大道 next to the west side of the park.
const airportTrail='1211933159';
const roadExit=7.7;
const mix=(a,b,t)=>a+(b-a)*t;
const range=(x,z,X,Z)=>Math.hypot(x-X,z-Z);

export function airportAccess(features,map) {
  const street=features.find(row=>row[0]==='road'&&row[1]===airportStreet);
  const park=map.trails[airportTrail]?.[2].at(-1);
  if(!street||!park)return null;
  let position=null,gap=Infinity;
  const points=street[5];
  for(let i=1;i<points.length;i++){
    const [ax,az]=points[i-1],[bx,bz]=points[i],dx=bx-ax,dz=bz-az;
    const t=Math.max(0,Math.min(1,((park[0]-ax)*dx+(park[1]-az)*dz)/(dx*dx+dz*dz||1)));
    const point=[ax+t*dx,az+t*dz],distance=range(...point,...park);
    if(distance>=gap)continue;
    gap=distance;position={road:point,park,index:i,way:street[1]};
  }
  if(gap>60)return null;
  position.verge=position.road.map((v,i)=>mix(v,park[i],roadExit/gap));
  return position;
}

const grain=n=>{const f=Math.sin(n*17.71+.876)*43758.5453;return f-Math.floor(f);};

function concrete(T,color,repeats=1) {
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=128;
  const g=canvas.getContext('2d'),pixels=g.createImageData(128,128);
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    const i=y*128+x,shade=153+27*grain(i)+5*Math.sin(x*.109+y*.21)+6*Math.cos(x*.056-y*.088);
    const joint=y<2||x<2?-25:0;
    pixels.data.set([shade+joint+2,shade+joint+1,shade+joint-2,255],i*4);
  }
  g.putImageData(pixels,0,0);
  g.lineWidth=.66;
  for(let i=0;i<29;i++){
    g.strokeStyle=i%2?'#5b57502b':'#ada48b35';
    g.beginPath();const x=grain(i+131)*127,y=grain(i+459)*127;
    g.moveTo(x,y);g.lineTo(x+2+grain(i+629)*17,y-2+grain(i+13)*5);g.stroke();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;
  texture.repeat.set(repeats,1);
  return cityFinish(new T.MeshStandardMaterial({map:texture,color,side:T.DoubleSide,roughness:.94}),'concrete');
}

const endpoints=[[0,'14'],[1,'32']];

function numberDecal(T,root,ground,x,z,yaw,text) {
  const canvas=document.createElement('canvas');
  canvas.width=192;canvas.height=128;
  const g=canvas.getContext('2d');
  g.fillStyle='#e7e3d0';g.textAlign='center';g.textBaseline='middle';g.font='900 116px monospace';
  g.fillText(text,96,66);
  for(let i=0;i<175;i++)g.clearRect(192*grain(i+11),128*grain(i+245),1+grain(i+217)*2.4,1.2);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  const geo=new T.PlaneGeometry(14,13,7,7).rotateX(-PI/2).rotateY(yaw+PI),position=geo.attributes.position;
  for(let j=0;j<position.count;j++){
    const X=x+position.getX(j),Z=z+position.getZ(j);
    position.setXYZ(j,X,ground(X,Z)+.128,Z);
  }
  geo.computeVertexNormals();
  const mark=new T.Mesh(geo,new T.MeshStandardMaterial({map,alphaTest:.38,roughness:.96,polygonOffset:true,polygonOffsetFactor:-2}));
  mark.name='旧跑道编号 '+text;mark.receiveShadow=true;root.add(mark);
}

import {runwayHalfWidth} from '../../airport/airport-flight.js';
export function airportRunway(ctx,root,ground,axis) {
  const {T,materials}=ctx,marks=new T.Group();marks.name='骆岗机场 · 14/32 主跑道';root.add(marks);
  pathStrip(T,marks,'机场混凝土跑道',axis,runwayHalfWidth,(x,z)=>ground(x,z)+.088,concrete(T,0x979b96,4));
  const k=landmarkKit(T,materials,marks,ground),paint='#d1cfc0';
  const at=(d,u)=>{
    const [x,z,yaw]=axis.at(d);
    return [x+Math.cos(yaw)*u,z-Math.sin(yaw)*u,yaw];
  };
  for(let d=131;d<axis.length-121;d+=83){
    const [x,z,yaw]=at(d,0);
    k.box(x,.116,z,.45,.012,29.5,paint,yaw);
    for(const side of [-1,1]){
      const [X,Z]=at(d,(runwayHalfWidth-1.2)*side);
      k.box(X,.116,Z,.18,.012,78.2,'#b6b5a9',yaw);
    }
  }
  for(let d=12;d<axis.length;d+=24)for(const side of [-1,1]){
    const [x,z,a]=at(d,(runwayHalfWidth+.72)*side);
    k.box(x,.215,z,.42,.18,.59,d<264||d>axis.length-264?'#ffd769':'#fffdea',a);
  }
  const views={};
  for(const [end,label] of endpoints){
    const fromStart=metres=>end?axis.length-metres:metres;
    const [x,z,heading]=at(fromStart(47),0),yaw=heading+end*PI;
    numberDecal(T,marks,ground,x,z,yaw,label);
    for(const side of [-1,1])for(let i=0;i<7;i++){
      const [X,Z]=at(fromStart(19),side*(2.2+i*3.55));
      k.box(X,.119,Z,1.56,.014,21.6,'#d5d1c1',yaw);
    }
    for(const side of [-1,1]){
      const [X,Z]=at(fromStart(102),side*10.4);
      k.box(X,.118,Z,2.81,.015,22.3,'#d0cfbd',yaw);
    }
    const [X,Z]=at(fromStart(7),5.7);
    views['luogangRunway'+label]={label:'骆岗机场 · '+label+' 号主跑道',pose:[X,Z,yaw]};
  }
  k.finish();return views;
}

export function airportEntrance(ctx,scene,ground,map,access,solid) {
  const {T,materials}=ctx,root=new T.Group();
  root.name='骆岗公园 · 庐州大道入园';scene.add(root);
  const [x,z]=map.airportGate,k=landmarkKit(T,materials,root,ground);
  const mat=concrete(T,0xc2bba8);
  const plaza=pathLine([[x-16,z],[x,z],[x+27,z],[x+52,z-.2]]);
  pathStrip(T,root,'27 号门 · 入园步道',plaza,3.05,(X,Z)=>ground(X,Z)+.103,mat);
  if(access){
    const ramp=pathLine([access.park,access.verge]);
    pathStrip(T,root,'庐州大道 · 园路骑行接入口',ramp,1.85,(X,Z)=>ground(X,Z)+.111,mat);
    const [X,Z]=access.verge;
    k.box(X-5.3,1.48,Z+3.2,.12,2.30,1.70,'#556c64');
    k.face(X-5.22,1.69,Z+3.2,1.55,1.35,printBoard({
      tag:'庐州大道 · 慢行入口',title:'原骆岗机场',sub:'沿园路前往旧航站楼',color:'#415d53',
    }),PI/2,true,384);
  }
  const lightSites=[];
  for(const side of [-1,1]){
    const Z=z+side*3.27;
    k.box(x,1.88,Z,.82,3.76,.68,'#b6b0a0');
    k.box(x,.23,Z,1.09,.46,.88,'#8e9185');
    k.box(x,3.82,Z,.96,.137,.78,'#3e5551');
    k.cyl(x+8.8,1.94,Z+side*.49,.093,3.87,.093,'#556962');
    const LX=x+8.8,LZ=Z+side*.49;
    k.box(LX,3.86,LZ,.46,.11,.27,'#667975');
    k.box(LX,3.81,LZ,.39,.022,.21,'#e9dcb6');
    lightSites.push({x:LX,z:LZ,y:ground(LX,LZ)+3.81,kind:'path'});
    solid(x,Z,.42,.37,3.76);
    for(let i=1;i<=4;i++){
      const X=x-1.7*i,sz=Z-.34*side;
      k.cyl(X,.48,sz,.102,.91,.10,'#67746e');
      if(i>1)k.rod(X+1.7,.72,sz,X,.72,sz,.068,'#7c8880');
    }
  }
  k.box(x,3.75,z,.32,.68,6.94,'#485f59');
  k.face(x+.167,3.75,z,6.68,.65,(g,w,h)=>{
    g.fillStyle='#435f57';g.fillRect(0,0,w,h);g.fillStyle='#eee7d8';
    g.font='bold '+Math.round(h*.55)+'px sans-serif';g.textAlign='center';g.textBaseline='middle';
    g.fillText('骆岗公园　27 号门',w*.5,h*.52,w*.9);
  },PI/2,true,448);
  const paths=Object.values(map.trails).map(([,type,points])=>type==='steps'?null:pathLine(points)).filter(Boolean);
  for(const [i,offset] of [10,21,36,55,79].entries()){
    const X=x-offset,Z=z+11+.1*offset;
    if(paths.some(path=>path.locate(X,Z,3.8)!==null))continue;
    k.tree(X,Z,6.3+grain(i+12)*3.7,['camphor','goldenrain','plane','magnolia','ginkgo'][i],i);
    solid(X,Z,.22,.23,2.3);
    for(let j=0;j<4;j++)k.leaves(X+Math.cos(j*1.77)*.69,.08,Z+Math.sin(j*1.77)*.82,.54,.32,j*.77);
  }
  k.bench(x-9,z+6.4,2.57,PI/2);
  solid(x-9,z+6.4,1.30,.30,1.08,0,PI/2);
  const serviceX=x+6.45,serviceZ=z+6.34;
  k.box(serviceX,1.40,serviceZ,3.62,2.79,3.30,'#d2c8af');
  k.box(serviceX,2.81,serviceZ,4.05,.25,3.69,'#52635a');
  k.box(serviceX,1.70,serviceZ-1.67,2.40,.94,.038,'#5e7a81');
  k.box(serviceX,.94,serviceZ-1.73,2.60,.081,.36,'#a59f8d');
  k.face(serviceX,2.49,serviceZ-1.672,2.30,.41,printBoard({tag:'入园服务',title:'园区咨询',color:'#42635d'}),PI,true,256);
  solid(serviceX,serviceZ,1.82,1.65,2.8);
  k.finish();
  const views={
    luogangAirport:{label:'骆岗机场旧址 · 庐州大道入园',pose:[x+43,z-1.06,-PI/2]},
    luogangAirportGate:{label:'骆岗公园 · 27 号门',pose:[x+14.2,z,-PI/2]},
  };
  const docks=access?[{key:'luogangAirportCycle',name:'庐州大道侧 · 骆岗机场骑行入口',x:access.verge[0]-7.4,z:access.verge[1]-2.86,yaw:-PI/2}]:[];
  return {views,docks,lightSites,update(p){root.visible=!p.overview&&range(p.x,p.z,x,z)<640;}};
}

export const parkedAircraft=[
  {airline:airlines[0],x:7545.45,z:-31.3,yaw:PI+.087},
  {airline:airlines[1],x:7591.4,z:-35.2,yaw:PI+.087},
  {airline:airlines[2],x:7680.65,z:-35.6,yaw:PI+.087},
];

export function airportApron(ctx,scene,ground,solid) {
  const {T,materials}=ctx,root=new T.Group();root.name='骆岗机场 · 停机坪航空陈列';scene.add(root);
  const views={};
  const apron=pathLine([[7521.6,-28],[7707.5,-44.3]]);
  pathStrip(T,root,'停机坪 · 保留水泥机位',apron,28.9,(x,z)=>ground(x,z)+.136,concrete(T,0xc8c5b7,4));
  const stands=[];
  for(const [i,plane] of parkedAircraft.entries()){
    const {x,z,yaw,airline}=plane,cs=Math.cos(yaw),sn=Math.sin(yaw);
    const at=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
    const stand=new T.Group();stand.name='停机坪 · '+airline.name;root.add(stand);
    const jet=new T.Group();jet.name='停机坪 · 民航客机展示模型';
    jet.position.set(x,ground(x,z)+.162,z);jet.rotation.y=yaw;stand.add(jet);
    airliner(T,materials,jet,airline);
    const kit=landmarkKit(T,materials,stand,ground);
    const painted=(u,v,w,d,color)=>{
      const [X,Z]=at(u,v);kit.box(X,.183,Z,w,.014,d,color,yaw);
    };
    painted(0,-1.5,.19,40.0,'#bc9a58');
    painted(0,14.6,7.2,.143,'#bd9d58');
    for(const side of [-1,1]){
      painted(side*21,0,.129,40,'#b77762');
      for(let j=0;j<5;j++){
        const [X,Z]=at(side*15.4,-15.3+j*4.9),color='#c88e52';
        kit.cyl(X,.12,Z,.25,.11,.25,'#615b54');
        kit.cyl(X,.205,Z,.105,.47,.24,color);
        kit.cyl(X,.29,Z,.135,.074,.17,'#e0d5ac');
      }
      solid(...at(side*3.63,-2.79),.46,.75,1.60,0,yaw);
      solid(...at(side*5.64,2.33),1.04,2.12,2.44,0,yaw);
    }
    solid(...at(0,13.42),.42,.55,1.45,0,yaw);
    const [A,B]=at(-2.3,13.1),length=14.2+1.8*i;
    const portalYaw=yaw-.64,dx=Math.sin(portalYaw),dz=Math.cos(portalYaw);
    const bridge=(d)=>[A+dx*d,B+dz*d];
    const cy=ground(A,B)+3.41;
    function panel(u,d,y,w,h,l,color){
      const [X,Z]=bridge(d);kit.box(X+u*Math.cos(portalYaw),cy-ground(X,Z)+y,Z-u*Math.sin(portalYaw),w,h,l,color,portalYaw);
    }
    panel(0,length/2,-.11,2.41,.28,length,'#717f82');
    panel(0,length/2,2.26,2.82,.23,length+.25,'#a8b1ac');
    for(const u of [-1.14,1.14]){
      panel(u,length/2,.36,.095,.76,length,'#aeb5af');
      for(let d=.72;d<length-.15;d+=1.34){
        panel(u,d,1.46,.090,1.51,1.19,d%3<1?'#7e9da4':'#729198');
        panel(u,d+.622,1.39,.158,1.73,.085,'#c0c5bc');
      }
    }
    for(let d=.15;d<1.69;d+=.17){
      panel(-1.08,d,1.03,.089,2.11,.11,'#525a5f');
      panel(1.08,d,1.03,.089,2.11,.11,'#525a5f');
    }
    const [supportX,supportZ]=bridge(length*.55);
    kit.cyl(supportX,1.90,supportZ,.386,3.18,.43,'#717f81');
    kit.box(supportX,.45,supportZ,1.74,.32,1.35,'#778486',portalYaw);
    solid(supportX,supportZ,.56,.62,3.27,0,portalYaw);
    const [tipX,tipZ]=bridge(length-.8);
    kit.cyl(tipX,1.45,tipZ,.49,2.94,.47,'#8b9994');
    solid(tipX,tipZ,.26,.28,3.14);
    const [panelX,panelZ]=at(-18.6,15.3);
    const boardYaw=yaw+PI/2,bs=Math.sin(boardYaw),bc=Math.cos(boardYaw);
    kit.box(panelX,1.03,panelZ,1.83,2.06,.13,'#526569',boardYaw);
    kit.face(panelX+bs*.073,1.38,panelZ+bc*.073,1.69,1.23,(g,w,h)=>{
      g.fillStyle='#41565c';g.fillRect(0,0,w,h);
      g.fillStyle='#ebebe1';g.font='bold '+Math.round(h*.17)+'px sans-serif';g.fillText(airline.gate,18,h*.25);
      g.font='bold '+Math.round(h*.135)+'px sans-serif';g.fillText(airline.name,18,h*.55,w-36);
      g.font=Math.round(h*.088)+'px sans-serif';g.fillText('航空展机  ·  A320',18,h*.76);
    },boardYaw,true,320);
    solid(panelX,panelZ,.92,.08,2.06,0,boardYaw);
    kit.finish();
    const [px,pz]=at(29.0,19.6);
    views['luogangApron'+airline.code]={label:'骆岗机场 · '+airline.short+'停机坪',pose:[px,pz,Math.atan2(x-px,z-pz)]};
    const service=airportGroundService(ctx,stand,ground,plane,i,solid);
    stands.push({x,z,stand,service});
  }
  return {views,update(p,time){
    root.visible=range(p.x,p.z,7611,-35)<(p.overview?2400:770);
    if(root.visible)for(const {x,z,stand,service} of stands){
      stand.visible=range(p.x,p.z,x,z)<(p.overview?1850:730);
      if(stand.visible)service(p,time);
    }
  }};
}

export function airportHangar(ctx,scene,ground,ring,solid) {
  const {T,materials}=ctx,[a,b,,,d,e]=ring;
  const w=range(...a,...e),depth=range(...a,...b),hw=w/2,hd=depth/2;
  const x=(a[0]+d[0])*.5,z=(a[1]+d[1])*.5,yaw=Math.atan2(b[0]-a[0],b[1]-a[1]),s=Math.sin(yaw),c=Math.cos(yaw);
  const groundY=ground(x,z),root=new T.Group();root.name='大机库演艺中心';scene.add(root);
  const local=new T.Group();local.position.set(x,groundY,z);local.rotation.y=yaw;root.add(local);
  const world=(u,v)=>[x+c*u+s*v,z-s*u+c*v],front=hd-.24;
  const base=landmarkKit(T,materials,local,()=>0),walls='#b6b2a7',steel='#505c60',panel='#7b8383';
  const floorGeometry=ringMesh(T,ring,[],(X,Z)=>ground(X,Z)+.072);
  floorGeometry.setAttribute('uv',new T.Float32BufferAttribute(ring.slice(0,-1).flatMap(([X,Z])=>[(X-x)/4,(Z-z)/4]),2));
  const floor=new T.Mesh(floorGeometry,concrete(T,0xb2b2aa));floor.receiveShadow=true;root.add(floor);
  const paving=pathLine([world(0,front-2),world(0,front+25)]);
  pathStrip(T,root,'大机库 · 入口广场',paving,12.3,(X,Z)=>ground(X,Z)+.095,concrete(T,0xc8c8bd,2));
  function block(u,v,width,length,height,tint) {
    base.box(u,height/2,v,width,height,length,tint);
    solid(...world(u,v),width/2,length/2,height,0,yaw);
  }
  block(0,-hd+.25,w,.53,18.4,walls);
  for(const side of [-1,1]){
    block(side*(hw-.3),0,.59,depth,18.4,walls);
    block(side*(hw+4.5)/2,front,hw-4.5,.54,18.3,panel);
    base.box(side*(hw-3.0),6.20,front+.12,6.0,12.4,1.2,'#aaa89d');
    for(let i=0;i<6;i++){
      const offset=side*(5.45+3.33*i);
      base.box(offset,6.80,front+.33,.94,12.2,.16,'#41535e');
      for(let j=0;j<13;j++)base.box(offset,.95+j*.97,front+.43,.95,.069,.063,'#8b9290');
      base.box(offset-.80,7.02,front+.40,.13,12.45,.13,'#acada4');
    }
    base.box(side*(hw-.32),9.46,-.04,.66,19.3,depth-.2,'#8b928e');
    for(const v of [-21,-14,-7,0,7,14,21]){
      base.box(side*(hw-1.13),8.89,v,.59,17.8,.66,steel);
      base.rod(side*(hw-1.13),16.75,v,0,20.12,v,.25,steel);
      base.rod(side*(hw-1.12),15.98,v,0,15.98,v,.16,steel);
      for(let j=1;j<=4;j++){
        const u=side*j*(hw-1.12)/4,prev=u-side*(hw-1.12)/4;
        base.rod(prev,20.12-(Math.abs(prev)/(hw-1.12))*3.37,v,u,15.98,v,.11,'#687378');
      }
    }
  }
  const roofMaterial=new T.MeshStandardMaterial({color:0x727b7c,roughness:.86,side:T.DoubleSide});
  function surface(coords,material){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(coords.flat(),3));
    geo.setIndex(coords.length===4?[0,1,2,0,2,3]:[0,1,2]);geo.computeVertexNormals();
    const mesh=new T.Mesh(geo,material);mesh.castShadow=true;mesh.receiveShadow=true;local.add(mesh);
  }
  for(const side of [-1,1]){
    const r=side*hw;
    surface([[0,21.70,-hd],[r,18.34,-hd],[r,18.34,hd],[0,21.70,hd]],roofMaterial);
    for(let i=2;i<hw;i+=2.2){
      const u=side*i,h=21.73-3.36*i/hw;
      base.box(u,h,0,.065,.04,depth-.16,'#879190');
    }
  }
  const gableMat=new T.MeshStandardMaterial({color:0xa3a19a,roughness:.93,side:T.DoubleSide});
  for(const v of [-hd,hd])surface([[-hw,18.28,v],[0,21.69,v],[hw,18.28,v]],gableMat);
  base.box(0,15.76,front+.35,w-.63,.19,.43,'#717775');
  base.box(0,16.41,front+.39,25.5,2.12,.22,'#4a5657');
  base.face(0,16.43,front+.512,25.3,1.95,printBoard({
    tag:'原骆岗机场机库',title:'大机库演艺中心',color:'#435456',
  }),0,true,640);
  for(const u of [-4.35,4.35])base.box(u,4.51,front+.16,.37,8.97,.27,'#6b716e');
  for(const v of [front-.13,front+.39,front+.96])base.box(0,.109,v,w-.83,.020,.058,'#636766');
  base.face(-6.33,2.17,front+.60,2.30,.96,printBoard({tag:'展陈入口',title:'开放参观',sub:'沿中间通道进入',color:'#4b615f'}),0,true,384);
  base.face(0,3.21,front-.44,7.52,.66,printBoard({tag:'骆岗公园',title:'出口 · 航空旧址参观线',color:'#45615a'}),PI,true,384);
  for(const u of [-14,14]){
    base.bench(u,front+8.4,3.08);
    base.planter(u,front+10.3,3.5,1.1,Math.round(u));
  }

  block(0,-hd+7.9,29,8.5,.49,'#504c49');
  base.box(0,4.65,-hd+4.30,28.6,8.22,.24,'#39464b');
  for(const side of [-1,1]){
    base.box(side*17,5.94,-hd+3.55,3.05,11.66,.44,'#616e73');
    base.box(side*17,8.9,-hd+3.23,1.01,5.35,.21,'#51606a');
    for(let i=0;i<9;i++)base.box(side*17,6.66+i*.55,-hd+3.095,1.03,.066,.07,'#7b8990');
    base.box(side*3.03,.105,4.84,.085,.019,18.45,'#bdb398');
  }
  for(let u=-12;u<=12;u+=4){
    base.box(u,14.78,-hd+7.05,.57,.26,.78,'#526169');
    base.box(u,14.65,-hd+7.11,.34,.035,.62,'#d9d4bb');
  }
  base.face(0,5.57,-hd+4.45,20.2,6.13,printBoard({
    tag:'骆岗机场旧址 · 场馆展陈',title:'从机库到演艺厅',sub:'原有大跨度厂房 · 保留梁架与门轨',color:'#35434b',
  }),0,true,640);
  for(const side of [-1,1]){
    block(side*19.1,2.6,5.6,1.2,.79,'#aca48e');
    base.face(side*19.1,1.56,3.29,5.1,1.26,printBoard({
      tag:'机场记忆',title:side<0?'14 / 32 跑道':'停机坪与航站楼',sub:side<0?'旧机场标线':'从空港到城市公园',color:'#505c59',
    }),0,false,512);
    for(let j=0;j<5;j++)for(let i=0;i<7;i++){
      const u=side*(3.4+i*.68),v=j*1.13-5.4;
      base.box(u,.38,v,.51,.74,.47,'#616760');
      base.box(u,.51,v+.192,.48,.081,.39,'#497175');
      base.box(u,.78,v+.32,.47,.47,.12,'#586463');
    }
    solid(...world(side*5.42,-2.82),2.43,2.97,1.02,0,yaw);
  }
  base.finish();

  const lights=[];
  for(const [u,v] of [[-10,-13],[10,-13],[0,1],[-10,17],[10,17]]){
    const lamp=new T.PointLight(0xffead6,64,32,1.6);
    lamp.position.set(u,13.25,v);local.add(lamp);lights.push(lamp);
  }
  const walkways=[
    pathLine([[0,front+22],[-.7,front-4],[-.8,1],[-15.8,1],[-16.01,-5.3]]),
    pathLine([[6.6,front+19],[.85,front+7],[.85,4.2],[15.9,4.2],[17.3,-4.2]]),
  ];
  const people=Array.from({length:8},(_,i)=>({person:actor(ctx,local,i%4),lane:walkways[i%2],pace:.97+.22*grain(i+38),offset:i*11.6}));
  const door=world(0,front),visitor=world(-1.3,front+14.1),inside=world(0,3.2);
  const view={label:'骆岗机场 · 大机库演艺中心',pose:[...visitor,yaw+PI]};
  return {view,door,inside,footprint:ring,update(p,t,dark){
    const distance=range(p.x,p.z,x,z);
    root.visible=distance<(p.overview?2100:640);
    lights.forEach(l=>{l.visible=!p.overview&&distance<110;l.intensity=65+dark*54;});
    for(const {person,lane,pace,offset} of people){
      person.group.visible=!p.overview&&distance<144;
      if(!person.group.visible)continue;
      const cycle=(t*pace+offset)%(lane.length*2),reverse=cycle>lane.length;
      const [u,v,a]=lane.at(reverse?lane.length*2-cycle:cycle);
      walk(person,t,u,ground(...world(u,v))-groundY+.10,v,a+(reverse?PI:0),.84);
    }
  }};
}
