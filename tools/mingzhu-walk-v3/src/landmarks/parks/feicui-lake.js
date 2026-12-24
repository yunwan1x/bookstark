import {chooseTree} from '../../environment/trees.js';
import {openWater} from '../../environment/water-surface.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard,pathLamp,pathLampSite} from '../landmark-kit.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {feicuiWaterLevel as waterY,feicuiShoreDistance,smoothFeicui} from './feicui-terrain.js';
import {danxiaCycleLane} from './feicui-streets.js';

const clamp=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,t)=>a+(b-a)*t;
const angle=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
const random=n=>{const f=Math.sin(n*73.816)*43758.5453;return f-Math.floor(f);};
const eastBank=[[-3032,811],[-3036,875],[-3055,925],[-3053,974],[-3061,1009],[-3072,1032],
  [-3077,1071],[-3045,1086],[-3001,1096],[-2978,1114],[-2976,1168],[-3003,1179]];
const westBank=[[-3371,1348],[-3380,1370],[-3410,1403],[-3454,1422],[-3487,1442],[-3483,1460],[-3484,1485],[-3463,1534]];
const southBank=[[-3264,1856],[-3247,1887],[-3220,1906],[-3178,1920],[-3128,1911],[-3085,1899]];
const northLink=[[-2782,310],[-2747,338],[-2734,377],[-2764,418],[-2782,445]];

function line(points) {
  let length=0;
  const legs=points.slice(1).map(([x2,z2],i)=>{
    const [x,z]=points[i],dx=x2-x,dz=z2-z,len=Math.hypot(dx,dz),start=length;
    length+=len;
    return {x,z,dx,dz,len,start};
  }).filter(leg=>leg.len>.01);
  function at(run) {
    const leg=legs.find(leg=>run<=leg.start+leg.len)??legs.at(-1);
    const f=clamp((run-leg.start)/leg.len);
    return [leg.x+leg.dx*f,leg.z+leg.dz*f,Math.atan2(leg.dx,leg.dz)];
  }
  function locate(x,z,limit) {
    let best=null,squared=limit*limit;
    for (const leg of legs) {
      const f=clamp(((x-leg.x)*leg.dx+(z-leg.z)*leg.dz)/(leg.len*leg.len));
      const offset=(x-leg.x-f*leg.dx)**2+(z-leg.z-f*leg.dz)**2;
      if(offset<squared){squared=offset;best=leg.start+f*leg.len;}
    }
    return best;
  }
  return {length,at,locate,breaks:legs.map(leg=>leg.start).concat(length)};
}

function strip(T,root,name,path,half,height,material,[start,end]=[0,path.length]) {
  const stripeSamples=Array.from({length:Math.ceil(end/2.4)-Math.ceil(start/2.4)},(_,i)=>(Math.ceil(start/2.4)+i)*2.4);
  const sections=[...new Set([start,end,...path.breaks.filter(s=>s>start&&s<end),...stripeSamples])].sort((a,b)=>a-b);
  const vertices=[],uv=[],indices=[];
  for (const [i,s] of sections.entries()) {
    const [x,z]=path.at(s),[px,pz]=path.at(Math.max(0,s-.2)),[nx,nz]=path.at(Math.min(path.length,s+.2));
    const yaw=angle(px,pz,nx,nz),dx=Math.cos(yaw)*half,dz=-Math.sin(yaw)*half;
    for (const side of [-1,1]) {
      const X=x+side*dx,Z=z+side*dz;
      vertices.push(X,height(X,Z,s),Z);uv.push(side,s/2.9);
    }
    if(i){const a=2*i;indices.push(a-2,a,a-1,a,a+1,a-1);}
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();
  const mesh=new T.Mesh(geometry,material);
  mesh.name=name;mesh.receiveShadow=true;root.add(mesh);
}

// Deck elevations are in world metres. Water depth under them does not affect the player's height.
function bridge(T,scene,points,ground,kit,material,road=false,options={}) {
  const extrapolate=(a,b)=>{
    const d=Math.hypot(a[0]-b[0],a[1]-b[1]),lead=options.lead??(road?14:3);
    return [a[0]+(a[0]-b[0])*lead/d,a[1]+(a[1]-b[1])*lead/d];
  };
  const a=extrapolate(points[0],points[1]),b=extrapolate(points.at(-1),points.at(-2));
  const path=line([a,...points,b]),half=options.half??(road?5.15:1.75),entry=options.ramp??(road?21:14);
  const start=ground(...a),end=ground(...b),central=Math.max((options.level??waterY)+1.42,Math.min(start,end)+.67);
  const height=s=>mix(mix(start,central,smoothFeicui(0,entry,s)),end,smoothFeicui(path.length-entry,path.length,s));
  strip(T,scene,options.name??(road?'环翠路 · 北汊公路桥':'翡翠湖 · 跨水步行桥'),path,half,(_x,_z,s)=>height(s)+.044,material);
  if(road) {
    const mark=new T.MeshStandardMaterial({color:0xd9c389,roughness:.89,side:T.DoubleSide});
    strip(T,scene,'环翠路 · 桥面中心线',path,.064,(_x,_z,s)=>height(s)+.054,mark);
  }
  for (const side of [-1,1]) {
    const at=s=>{
      const [x,z,yaw]=path.at(s);
      return [x+Math.cos(yaw)*(half-.14)*side,z-Math.sin(yaw)*(half-.14)*side];
    };
    for(let s=2;s<path.length-2;s+=2.6) {
      const t=Math.min(s+2.6,path.length-2),[x,z]=at(s),[X,Z]=at(t);
      const y=height(s),Y=height(t),rail=options.railColor??(road?'#a0a5a0':'#486156');
      kit.rod(x,y+.97,z,X,Y+.97,Z,.07,rail);
      kit.rod(x,y+.2,z,X,Y+.2,Z,road?.20:.063,rail);
      kit.box(x,y+.52,z,.096,1.04,.095,rail);
    }
  }
  for(let s=15;s<path.length-10;s+=road?19:12) {
    const [x,z,yaw]=path.at(s);
    const y=height(s),floor=ground(x,z),h=Math.max(.25,y-floor);
    kit.cyl(x,floor+h*.49,z,road?1.15:.42,h,road?.92:.44,'#8b8e7c',yaw);
    kit.box(x,y-.28,z,half*1.94,.37,road?.65:.37,'#8e8f80',yaw);
  }
  return {path,half,height,road};
}

export {line as pathLine,strip as pathStrip,bridge as walkingBridge};

function shorePlants(kit,data,trees) {
  for(const [index,ring] of [data.outer,...data.islands].entries()) {
    const path=line(ring),spacing=index?4.7:12.5;
    for(let s=3;s<path.length;s+=spacing) {
      const n=s+index*333,[x,z,yaw]=path.at(s);
      if(Math.hypot(x+3015,z-1177)<18||Math.hypot(x+3370,z-1347)<17||
        Math.hypot(x+3209,z-1233)<14||Math.hypot(x+3288,z-1319)<13||
        Math.hypot(x+2930,z-398)<35)continue;
      const side=feicuiShoreDistance(x+Math.cos(yaw)*2,z-Math.sin(yaw)*2)>0?1:-1;
      const dx=Math.cos(yaw)*side,dz=-Math.sin(yaw)*side;
      for(let i=0;i<3;i++) {
        const h=.37+random(n+i+1)*.81,d=.3+random(n+i+2)*1.6;
        kit.leaves(x+dx*d+i*.83,h*.48,z+dz*d,h*.95,h,random(n+i)*Math.PI);
      }
      if(random(n)>.71)continue;
      const d=7+random(n+12)*8,X=x+dx*d,Z=z+dz*d;
      if(Math.hypot(X+3071,Z-1036)<21||Math.hypot(X+3247,Z-1270)<12||
        feicuiShoreDistance(X,Z)<3)continue;
      const tall=5.3+random(n+7)*6.2;
      trees.push({x:X,z:Z,h:tall});
      kit.tree(X,Z,tall,chooseTree(index?'park':'shore',random(n+19)),n);
    }
  }
}

function boards(kit,x,z,yaw,title,sub,tag='翡翠湖 · 环翠步道') {
  const front=.135,dx=Math.cos(yaw),dz=-Math.sin(yaw);
  kit.box(x,1.64,z,3.08,1.30,.13,'#31554a',yaw);
  for(const d of [-1.36,1.36])kit.box(x+dx*d,.91,z+dz*d,.105,1.82,.11,'#52635a',yaw);
  kit.face(x+Math.sin(yaw)*front,1.64,z+Math.cos(yaw)*front,3,1.26,printBoard({tag,title,sub}),yaw,false,512);
}

function danxiaWayside({T,materials},parent,ground,solid){
  const [x,z,yaw,half,radius]=danxiaCycleLane.loop,s=Math.sin(yaw),c=Math.cos(yaw);
  const at=(v,u)=>[x+s*v+c*u,z+c*v-s*u];
  const group=new T.Group();group.name='丹霞西路 · 骑行与步行';parent.add(group);
  const kit=landmarkKit(T,materials,group,ground,solid);
  const finish=(name,color)=>cityFinish(new T.MeshStandardMaterial({color,roughness:.93,side:T.DoubleSide}),name);
  const road=finish('asphalt','#4e6861'),pavers=finish('pavers','#a29c8b');
  const paint=finish('roadPaint','#cdcfba');
  const limit=half+radius+.6,track=line([at(-limit,0),at(limit,0)]);
  strip(T,group,'丹霞西路 · 双向骑行铺装',track,2.53,(X,Z)=>ground(X,Z)+.086,road);
  const route=[at(-16.5,-4.10),at(17.7,-4.10),at(20.95,-2.90),at(21.42,4.63),at(23.25,4.63)];
  strip(T,group,'丹霞西路 · 人行歇脚道',line(route),.93,(X,Z)=>ground(X,Z)+.096,pavers);
  const benchBay=line([at(-5.40,-5.05),at(.1,-5.05)]);
  strip(T,group,'丹霞西路 · 长椅平台',benchBay,.64,(X,Z)=>ground(X,Z)+.090,pavers);
  for(const u of [-2.43,2.43]){
    strip(T,group,'丹霞西路 · 骑行边线',line([at(-limit,u),at(limit,u)]),.045,(X,Z)=>ground(X,Z)+.096,paint);
  }
  for(let v=-half+1.5;v<half;v+=3.10){
    const [X,Z]=at(v,0);
    kit.box(X,.096,Z,.088,.014,1.14,'#d5cb9a',yaw);
  }
  for(const dir of [-1,1])for(const v of [-8.6,0,8.6]){
    const place=(along,across,w,d,a)=>{
      const [X,Z]=at(v+dir*along,dir*(across-1.25));
      kit.box(X,.096,Z,w,.014,d,'#ded8bc',yaw+(dir<0?Math.PI:0)+a);
    };
    place(0,0,.082,.82,0);
    for(const side of [-1,1])place(.37,side*.13,.076,.397,-side*.68);
  }
  const [bx,bz]=at(-2.70,-5.45),bench={x:bx,z:bz,yaw:yaw+Math.PI/2};
  kit.bench(bx,bz,2.19,bench.yaw);
  const [lx,lz]=at(1.85,-5.47);
  pathLamp(kit,lx,lz,'feicui');solid(lx,lz,.093,.093,3.48);
  const [sx,sz]=at(14.15,-3.06);
  boards(kit,sx,sz,yaw-Math.PI/2,'骑行与步行','环翠路口 · 过街请下车','丹霞西路');
  for(const v of [12.79,15.51])solid(...at(v,-3.06),.071,.071,1.82);
  for(const v of [-12.35,-11.12,-9.89]){
    const [X,Z]=at(v,-5.48);
    for(const d of [-.24,.24]){
      const [px,pz]=at(v,d-5.48);
      kit.cyl(px,.345,pz,.048,.60,.048,'#6e8276');
    }
    kit.box(X,.646,Z,.535,.048,.056,'#819481',yaw);
    solid(X,Z,.27,.042,.684,0,yaw);
  }
  kit.finish();
  const pose=[...at(17.45,-4.10),yaw+Math.PI];
  return {group,route,bench,lamp:[lx,lz],pose};
}

function pavilion(kit,x,z) {
  for(const u of [-2.35,2.35])for(const v of [-1.7,1.7]){
    kit.box(x+u,1.24,z+v,.14,2.48,.14,'#526c5c');
    kit.solid(x+u,z+v,.12,.12,2.5);
  }
  for(let i=0;i<16;i++)kit.box(x-2.82+i*.376,2.57,z,.319,.15,4.2,i%2?'#867c63':'#9a8e71');
  kit.bench(x,z-1.6,3.6);
}

// The game plaza slopes down to the lake. Keep its original 64-sided outline,
// but follow the bank inside it too. Inlays replace paving instead of hovering
// above a second triangulation. Stone colours and coursing are an art study.
export function eastPlazaPaving(ground){
  const x=-3071,z=1036,positions=[],colors=[],indices=[];
  const rim=r=>Array.from({length:64},(_,i)=>{
    const a=i*Math.PI/32,X=x+r*Math.cos(a),Z=z+r*Math.sin(a);
    return [X,ground(X,Z)+.107,Z];
  });
  const stone=[1,.995,.965],border=[.36,.414,.417],trim=[.82,.84,.812];
  let inner;
  for(const [radius,tint] of [[2.65,trim],[4.71,stone],[6.71,stone],[6.90,border],
    [7.1,trim],[9.04,stone],[11,stone],[12.76,stone],[12.95,border],[13.5,trim],[13.7,border]]){
    const outer=rim(radius),first=positions.length/3;
    for(const pt of inner?[...inner,...outer]:[[x,ground(x,z)+.107,z],...outer]){
      positions.push(...pt);colors.push(...tint);
    }
    for(let i=0;i<64;i++){
      const a=first+i,b=first+(i+1)%64;
      if(inner)indices.push(a,b+64,a+64,a,b,b+64);
      else indices.push(first,b+1,a+1);
    }
    inner=outer;
  }
  const outer=inner.map(([X,,Z])=>[X,Z]);outer.push(outer[0]);
  return {x,z,positions,colors,indices,outer};
}

function buildPlaza(T,root,kit,ground,material,mapFill) {
  const {x,z,positions:floor,colors,indices:tiles,outer}=eastPlazaPaving(ground);
  const plaza=new T.BufferGeometry();
  plaza.setAttribute('position',new T.Float32BufferAttribute(floor,3));
  plaza.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  plaza.setIndex(tiles);plaza.computeVertexNormals();
  const paving=shoreMaterial(T,'stone');paving.vertexColors=true;
  const mesh=new T.Mesh(plaza,paving);
  mesh.receiveShadow=true;mesh.name='翡翠湖 · 东岸临水圆形广场';root.add(mesh);mapFill('footway',outer,[]);
  kit.cyl(x,.27,z,2.51,.49,2.51,'#8a8579');
  const positions=[],indices=[],base=ground(x,z),segments=56,sides=9;
  for(let i=0;i<=segments;i++){
    const u=i/segments*Math.PI*2,sin=Math.sin(u),cos=Math.cos(u);
    for(let j=0;j<=sides;j++){
      const v=j/sides*Math.PI*2,r=.21+.045*Math.sin(u*3);
      positions.push(x+(3.1+r*Math.cos(v))*sin,base+2.93+(2.47+r*Math.cos(v))*cos,z+1.08*Math.sin(u*2)+r*Math.sin(v));
      if(i<segments&&j<sides){const a=i*(sides+1)+j,b=a+sides+1;indices.push(a,a+1,b,b,a+1,b+1);}
    }
  }
  const shape=new T.BufferGeometry();
  shape.setAttribute('position',new T.Float32BufferAttribute(positions,3));shape.setIndex(indices);shape.computeVertexNormals();
  const sculpture=new T.Mesh(shape,
    new T.MeshStandardMaterial({color:0xac3335,roughness:.42,metalness:.27}));
  sculpture.name='翡翠湖 · 红色临水雕塑';sculpture.castShadow=true;root.add(sculpture);
  kit.solid(x,z,2.1,1.62,4.7);
  for(const side of [-1,1]) {
    kit.bench(x+4.5,z+side*9.5,2.9);
    pathLamp(kit,x-1.5,z+side*11.1,'feicui');
    kit.planter(x+8,z+side*9.8,2.3,1.35,16+side);
    kit.planter(x-5.66,z+side*9.8,2.35,1.06,41+side);
  }
  for(let i=-6;i<=6;i++){
    const q=i*.124,X=x-12.75*Math.cos(q),Z=z+12.75*Math.sin(q);
    kit.finishBox(material,X,.315,Z,1.56,.56,.78,i%2?'#909c98':'#9ea49e',q+Math.PI/2);
    kit.finishBox(material,X,.64,Z,1.577,.09,.83,'#e5dfcd',q+Math.PI/2);
    if(i%3===0){kit.cyl(X,.75,Z,.19,.34,.19,'#899184');kit.solid(X,Z,.52,.73,.91);}
  }
  const access=line([[x+11,z],[-3051,1037],[-3023,1039],[-3000,1043],[-2984,1043]]);
  strip(T,root,'临水广场 · 东侧步道',access,1.84,(X,Z)=>ground(X,Z)+.09,material);
}

function playground(kit) {
  const x=-2772,z=301;
  kit.cyl(x,.11,z,8.8,.13,6.0,'#9e765d');
  kit.cyl(x+.60,.19,z+.7,5.15,.035,3.86,'#bb946a');
  for(const X of [x-1.35,x+.93])for(const Z of [z-.94,z+.95]){
    kit.cyl(X,1.13,Z,.115,2.21,.115,'#588085');kit.solid(X,Z,.13,.13,2.16);
  }
  kit.box(x-.21,1.61,z,2.48,.16,1.99,'#b48555');
  kit.box(x-.21,2.95,z,3.12,.14,2.42,'#b5714a',0,0,-.18);
  kit.box(x+1.65,.91,z+1.37,.81,.093,2.16,'#c6934d',0,.69);
  kit.box(x+1.25,.99,z+1.37,.087,.19,2.16,'#e1b96e',0,.69);
  kit.box(x+2.05,.99,z+1.37,.087,.19,2.16,'#e1b96e',0,.69);
  for(const d of [-1.9,1.9]) {
    kit.rod(x+5+d,0,z-1.8,x+5+d,2.47,z-3.09,.11,'#677d74');
    kit.rod(x+5+d,0,z-4.4,x+5+d,2.47,z-3.09,.11,'#677d74');
  }
  kit.rod(x+3.02,2.48,z-3.09,x+6.98,2.48,z-3.09,.13,'#677d74');
  for(const d of [-.79,.79]){
    for(const w of [-.32,.32])kit.rod(x+5+d+w,2.44,z-3.09,x+5+d+w,.61,z-3.09,.031,'#81867d');
    kit.box(x+5+d,.585,z-3.09,.79,.08,.31,'#b9a071');
  }
  kit.bench(x-4.7,z+4.4,2.6);
  boards(kit,x-3.7,z+8.25,0,'儿童活动区','滑梯 · 秋千 · 湖畔草地','翡翠公园');
}

function campusGate(kit,[x,z]){
  for(const side of [-1,1]){
    const Z=z+side*8.4;
    kit.box(x,1.41,Z,2.24,2.82,2.74,'#a79d8f');
    kit.box(x-.07,2.89,Z,2.57,.27,3.01,'#6c7068');
    kit.box(x-.09,.25,Z,2.51,.50,2.95,'#878477');
    kit.solid(x,Z,1.17,1.38,3.1);
    for(let j=0;j<6;j++)kit.box(x-1.14,.47+j*.385,Z,.02,.024,2.72,'#8f8779');
  }
  kit.box(x+.03,2.07,z+12.12,3.18,1.74,4.38,'#747974');
  kit.box(x-.026,3.02,z+12.12,3.67,.21,4.77,'#606966');
  kit.box(x-.02,.71,z+12.12,3.26,.96,4.40,'#9a9a8b');
  kit.solid(x,z+12.1,1.62,2.22,3.15);
  for(let i=0;i<13;i++)kit.box(x-.27,.64,z-6.73+i*.29,.052,1.19,.058,'#707d75');
  kit.box(x-.27,1.17,z-4.98,.062,.06,3.69,'#606f65');
  kit.face(x-1.133,1.87,z+8.4,2.2,1.09,
    printBoard({tag:'HEFEI UNIVERSITY OF TECHNOLOGY',title:'合肥工业大学',sub:'翡翠湖校区 · 西门',color:'#595d54',accent:'#dacead'}),-Math.PI/2,false,640);
}

function walkers(ctx,root,ground,routes) {
  const crowds=[];
  for(const [i,points] of routes.entries()){
    const path=line(points);
    for(let j=0;j<3;j++){
      const person=actor(ctx,root,(i*3+j)%4);
      person.group.visible=false;
      crowds.push({path,person,offset:(j+.21)*path.length/3,speed:j===2?2.05:.79+j*.16});
    }
  }
  return (x,z,t,over)=>{
    for(const {path,person,offset,speed} of crowds){
      const run=(offset+t*speed)%(path.length*2),back=run>path.length;
      const [X,Z,yaw]=path.at(back?2*path.length-run:run);
      person.group.visible=!over&&Math.hypot(X-x,Z-z)<90;
      if(person.group.visible)walk(person,t,X+.26*Math.cos(yaw),ground(X,Z)+.11,Z-.26*Math.sin(yaw),yaw+(back?Math.PI:0),speed===2.05?.78:.52);
    }
  };
}

function lakeBirds(T,root,m) {
  const birds=Array.from({length:7},(_,i)=>{
    const bird=new T.Group();root.add(bird);
    const body=new T.Mesh(m.ball,new T.MeshStandardMaterial({color:0xdfded0,roughness:.88}));
    body.scale.set(.25,.14,.45);bird.add(body);
    const wings=[-1,1].map(side=>{
      const joint=new T.Group(),wing=new T.Mesh(m.ball,body.material);
      wing.position.set(side*.27,0,-.05);wing.scale.set(.63,.049,.23);
      joint.add(wing);bird.add(joint);return joint;
    });
    return {bird,wings,i};
  });
  return (x,z,t,overview)=>{
    for(const {i,bird,wings} of birds){
      const a=t*.071+i*.21,X=-3256+176*Math.cos(a),Z=1162+135*Math.sin(a);
      bird.visible=!overview&&Math.hypot(X-x,Z-z)<215;
      if(!bird.visible)continue;
      bird.position.set(X,waterY+6.5+i*.45+1.7*Math.cos(a*3),Z);
      bird.rotation.y=angle(X,Z,X-176*Math.sin(a),Z+135*Math.cos(a));
      for(let side=0;side<2;side++)wings[side].rotation.z=(2*side-1)*.62*Math.sin(t*6.2+i*.51);
    }
  };
}

export function feicuiLake(ctx,scene,data,ground,{mapFill,solid}) {
  const {T,materials}=ctx,root=new T.Group();
  root.name='翡翠湖与环翠路';scene.add(root);
  const kit=landmarkKit(T,materials,root,ground,solid);
  const absolute=landmarkKit(T,materials,root,()=>0);
  const stone=shoreMaterial(T,'stone'),deck=shoreMaterial(T,'wood');
  const asphalt=new T.MeshStandardMaterial({color:0x6d706d,roughness:.97,side:T.DoubleSide});
  const updateWater=openWater(T,root,data,ringMesh,{level:waterY,name:'翡翠湖 · 岸线与湖心岛'});
  mapFill('lake-water',data.outer,data.islands);
  const paths=Object.values(data.trails).concat([eastBank,westBank,southBank,northLink]);
  for(const [i,points] of paths.entries()) {
    const path=line(points);
    strip(T,root,'翡翠湖 · 园路',path,i>=paths.length-4?1.84:1.43,(x,z)=>ground(x,z)+.093,stone);
  }
  // Historical public aerials support a lighter neutral finish on the long east bridge.
  // Only its existing rail parts change tint; other bridges keep their defaults.
  const foot=Object.entries(data.footbridges).map(([key,points])=>bridge(T,root,points,ground,absolute,deck,false,
    key==='330070947'?{railColor:'#c5cbc7'}:undefined));
  const decks=[...foot,bridge(T,root,data.roadBridge,ground,absolute,asphalt,true)];
  buildPlaza(T,root,kit,ground,stone,mapFill);
  const wayside=danxiaWayside(ctx,root,ground,solid);
  const trees=[];
  shorePlants(kit,data,trees);playground(kit);campusGate(kit,data.campusGate);
  // Park management confirms the name, not the material or exact bridge names.
  // https://www.ctdsb.net/c1716_202306/1796596.html
  boards(kit,-3002,1182,-Math.PI/2,'琴岛','步行连桥 · 环翠路');
  boards(kit,-3376,1352,-.48,'西岸步道','步行连桥 · 琴岛');
  boards(kit,-2795,325,-.82,'翡翠公园','儿童活动区 · 环湖漫步');
  boards(kit,-3212,1931,Math.PI,'环翠路','湖岸步行道 · 共享单车');
  pavilion(kit,-3240,1273);pavilion(kit,-3218,1914);
  const islandPath=line([[-3253,1286],[-3247,1280],[-3242.5,1274.6]]);
  strip(T,root,'湖心岛 · 休息亭侧径',islandPath,1.16,(x,z)=>ground(x,z)+.09,stone);
  kit.planter(-3246.5,1276.6,2.42,1.28,73);
  kit.planter(-3236.7,1275.7,2.42,1.28,85);
  const benches=[[-3038,906],[-3051,985],[-2981,1124],[-2970,1158],[-3465,1420],[-3245,1888],[-3148,1913],[-2745,335]];
  for(const [x,z] of benches){
    pathLamp(kit,x,z,'feicui');kit.bench(x+2.16,z+1.1,2.3);
  }
  kit.finish();
  const beforeBridgework=root.children.length;
  absolute.finish();
  const mirrorObjects=root.children.filter((mesh,index)=>index>=beforeBridgework||/跨水步行桥|北汊公路桥/.test(mesh.name));
  const lamps=benches.concat([[-3072.5,1024.9],[-3072.5,1047.1],wayside.lamp]);
  const [cx,cz]=data.campusGate;
  const campusWalk=[[cx-18,cz-22],[cx-14,cz-9],[cx-12,cz-3],[cx-6,cz],[cx+2,cz+.82],[cx+19,cz+1.3]];
  const sculptureWalk=[[-3069,1056],[-3066,1045],[-3060,1040],[-3064,1030],[-3071,1029],[-3079,1036]];
  const updateWalkers=walkers(ctx,root,ground,[eastBank,westBank,southBank,northLink,data.trails[835974846],campusWalk,sculptureWalk,wayside.route]);
  const updateBirds=lakeBirds(T,root,materials);
  const docks=[
    {key:'feicuiLakeRentNorth',name:'翡翠公园共享单车',x:-2756.5,z:277.5,yaw:1.18},
    {key:'feicuiLakeRentCampus',name:'工大西门共享单车',x:-2851.0,z:1021.7,yaw:Math.PI},
    {key:'feicuiLakeRentSouth',name:'环翠路南岸共享单车',x:-3215,z:1943.6,yaw:-.54},
  ];
  const views={
    feicuiLakeNorth:{label:'翡翠公园 · 儿童活动区',pose:[-2782,309.5,2.28]},
    feicuiLakePlaza:{label:'翡翠湖 · 东岸临水广场',pose:[-3056,1045,-2.00]},
    feicuiLakeBridge:{label:'翡翠湖 · 东岸步行桥',pose:[-3007,1178,-1.76]},
    feicuiLakeIsland:{label:'翡翠湖 · 琴岛（湖心岛步道）',pose:[-3252.3,1285.1,2.36]},
    feicuiLakeWest:{label:'翡翠湖 · 西岸步行桥',pose:[-3375,1349,1.75]},
    feicuiLakeSouth:{label:'翡翠湖 · 南岸休息亭',pose:[-3209,1924,2.94]},
    feicuiLakeCampus:{label:'合肥工业大学翡翠湖校区 · 西门外',pose:[-2856,1043.7,Math.PI/2]},
    feicuiDanxiaWayside:{label:'环翠路 × 丹霞西路 · 骑行休息点',pose:wayside.pose},
  };
  for(const d of docks)views[d.key]={label:d.name,pose:[d.x+1.7*Math.sin(d.yaw),d.z+1.7*Math.cos(d.yaw),d.yaw+Math.PI]};
  function deckAt(x,z) {
    if(x< -3380||x> -2870||z<350||z>1365)return null;
    for(const bridge of decks) {
      const at=bridge.path.locate(x,z,bridge.half-.09);
      if(at!==null)return {y:bridge.height(at),road:bridge.road};
    }
    return null;
  }
  return {views,docks,foot,road:decks[2],lightSites:lamps.map(([x,z])=>pathLampSite(x,z,ground,'feicui')),
    lightPaths:paths.map(points=>[points,3.3,28]),
    reflections:{water:updateWater,trees,mirrorObjects},
    deckLevel(x,z,level,reach){
      const deck=deckAt(x,z);
      if(!deck)return null;
      const rise=deck.y-ground(x,z);
      return Math.abs(rise-level)<=reach?rise:null;
    },
    blocked(x,z,level,vehicle){
      const deck=deckAt(x,z);
      if(deck&&Math.abs(ground(x,z)+level-deck.y)<.35) return Boolean(vehicle&&!deck.road);
      return feicuiShoreDistance(x,z)<.24;
    },
    rest(x,z){
      if(Math.hypot(x-wayside.bench.x,z-wayside.bench.z)<1.41)return wayside.bench;
      const bench=benches.find(([X,Z])=>Math.hypot(X+2.16-x,Z+1.6-z)<1.16);
      return bench&&{x:bench[0]+2.16,z:bench[1]+1.1,yaw:0};
    },
    update(x,z,t,night,wet,overview){
      root.visible=overview||x< -2240&&z> -430&&z<2320;
      if(!root.visible)return;
      wayside.group.visible=!overview&&Math.hypot(x-wayside.pose[0],z-wayside.pose[1])<160;
      updateWater(t,night,wet);updateWalkers(x,z,t,overview);updateBirds(x,z,t,overview);
    },
  };
}
