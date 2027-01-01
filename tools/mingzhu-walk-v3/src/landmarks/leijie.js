import {chooseTree} from '../environment/trees.js';
import {actor,day,model,seatActor,visitAt,walk} from '../gameplay/daily-life.js';
import {landmarkKit,printBoard} from './landmark-kit.js';
import {cityFinish} from '../rendering/city-surfaces.js';
import {characterReach} from '../characters/characters.js';
import {interiorFinish} from '../buildings/interior-finishes.js';
import {mealTray} from '../commerce/meal-service.js';
import {pathLine,pathStrip} from './parks/feicui-lake.js';
import {insideRing} from './parks/qingyuan-terrain.js';
import {ringMesh} from './swan/swan-lake.js';
import {laneLoop} from './swan/swan-mobility.js';
import {districtShopThemes as local,SHOP_THEMES} from '../commerce/shop-layout.js';

const grain=n=>{const x=Math.sin(n*37.916+1.71)*43758.5453;return x-Math.floor(x);};
const metres=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const yawTo=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const point=(x,z,yaw,u,v)=>[x+Math.cos(yaw)*u+Math.sin(yaw)*v,z-Math.sin(yaw)*u+Math.cos(yaw)*v];
const leasedRows={
  lantern:{x:6305.9,z:-4484.5,yaw:-.98,width:6.9,depth:8.0,
    themes:[local.leiClaypot,local.leiTea,local.leiDeli]},
  workshop:{x:6279.5,z:-4565,yaw:.56,width:7.25,depth:7.4,
    themes:[local.leiRice,local.leiPottery]},
  south:{x:6087,z:-4357,yaw:-1.45,width:8.0,depth:10.8,red:true,
    themes:[local.leiSupper,local.leiGrill,local.leiTable,local.leiCoffee]},
};

export function registerLeijieShops(retail,ground){
  for(const {x,z,yaw,width,depth,themes} of Object.values(leasedRows)){
    const y=ground(x,z);
    for(const [i,theme] of themes.entries()){
      const u=(i+.5-themes.length*.5)*width;
      retail.registerAdditional(point(x,z,yaw,u,depth*.5),yaw,y,width-.30,'infill',i,2.8,false,theme,'leijie');
    }
  }
}

const entrance=[6326.8,-4422.0,.616];
const bronze=[6202.4,-4733.2];
const walkway=[[6326.8,-4422.0],[6309.8,-4445.5],[6237.5,-4547.7],[6196.1,-4604.9],[6190.5,-4727.5]];
const southCourt=[[6045,-4376],[6049,-4356],[6033,-4327],[6069,-4303],[6096,-4334],[6079,-4364],[6045,-4376]];
const parkLoop=[[6210,-4157],[6247,-4166],[6294,-4167],[6327,-4153],[6337,-4122],[6314,-4091],
  [6262,-4074],[6225,-4086],[6207,-4111],[6210,-4157]];
const eastPromenade=[[6424,-4170],[6487,-4195],[6551,-4218],[6614,-4237],[6653,-4241]];
const alleys=[pathLine(walkway),pathLine([[6388,-4429],[6297.1,-4584.4],[6215.3,-4729.5]])];
const greenways=[pathLine(parkLoop),pathLine(eastPromenade)];
const alleyCart=(run,side,kind)=>{
  const [x,z,yaw]=alleys[0].at(run);
  const [X,Z]=point(x,z,yaw,side*4.1,0);
  return [X,Z,yaw-side*Math.PI/2,kind];
};
export const leijieStalls=[
  alleyCart(18,1,8),alleyCart(30,-1,6),alleyCart(41,1,3),
  alleyCart(64,1,9),alleyCart(111,-1,5),alleyCart(136,1,6),
  [6053.5,-4357.5,1.42,9],[6052.5,-4364.2,1.42,6],[6051.4,-4370.9,1.42,3],
  [6088.9,-4341.2,-1.83,8],[6086.6,-4334.3,-1.83,4],
];
const stallView=([x,z,yaw],label)=>({label,pose:[...point(x,z,yaw,0,1.93),yaw+Math.PI]});
const leijieDocks=[
  {key:'leijieParkBike',name:'罍街公园 · 共享单车',x:6204,z:-4165,yaw:1.51,label:'公园绿道'},
  {key:'leijieMarketBike',name:'罍街南区 · 共享单车',x:6139,z:-4365,yaw:2.93,label:'夜市南区'},
];

function tile(T,brick=false){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=128;
  const ctx=canvas.getContext('2d'),width=brick?64:128,height=brick?16:32;
  ctx.fillStyle=brick?'#71675c':'#77776f';ctx.fillRect(0,0,256,128);
  for(let row=0;row<128/height;row++)for(let col=-1;col<256/width;col++){
    const x=col*width+(row%2)*width/2,y=row*height,v=(brick?140:169)+Math.floor(grain(row*7+col+5)*37);
    ctx.fillStyle=`rgb(${v},${v-3},${v-7})`;ctx.fillRect(x+1,y+1,width-1,height-1);
    ctx.fillStyle='#ffffff37';ctx.fillRect(x+1,y+1,width-1,1);
  }
  for(let i=0;i<2800;i++){
    ctx.fillStyle=i%2?'#27292120':'#ffffe11d';ctx.fillRect(grain(i+110)*256,grain(i-260)*128,1+grain(i)*2,1);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;return texture;
}
function lawn(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d');g.fillStyle='#979382';g.fillRect(0,0,128,128);
  for(let i=0;i<3900;i++){
    g.fillStyle=i%3?'#d5d6b02e':'#353b262c';
    g.fillRect(grain(i*3)*128,grain(i*3+1)*128,.8+grain(i*3+2)*2.1,1.22);
  }
  const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;return texture;
}
function surface(T,parent,ring,ground,mat,name,offset=.062){
  const geometry=ringMesh(T,ring,[],(x,z)=>ground(x,z)+offset);
  geometry.setAttribute('uv',new T.Float32BufferAttribute(ring.slice(0,-1).flatMap(([x,z])=>[x/5,z/2.5]),2));
  const mesh=new T.Mesh(geometry,mat);mesh.name=name;mesh.receiveShadow=true;parent.add(mesh);
}
function skin(T,parent,mat,x,y,z,w,h,yaw){
  const geometry=new T.PlaneGeometry(w,h);
  const uv=geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*w/.96,uv.getY(i)*h/.48);
  const wall=new T.Mesh(geometry,mat);wall.position.set(x,y,z);wall.rotation.y=yaw;
  wall.receiveShadow=true;parent.add(wall);
}
function sign(title,sub,color='#543029',tag='合 肥　罍 街'){
  return printBoard({tag,title,sub,color,accent:'#f5c27c'});
}
function litParts(T,materials,parent,name,rows,material){
  const mesh=new T.InstancedMesh(materials.ball,material,rows.length),transform=new T.Object3D();
  rows.forEach(([x,y,z,w,h,d],i)=>{
    transform.position.set(x,y,z);transform.scale.set(w,h,d);transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
  });
  mesh.name=name;mesh.computeBoundingSphere();parent.add(mesh);
}
function lantern(k,bulbs,x,y,z,size=1){
  k.cyl(x,y+.25*size,z,.19*size,.104*size,.19*size,'#774c35');
  k.cyl(x,y-.25*size,z,.19*size,.087*size,.19*size,'#9e713e');
  k.rod(x,y-.24*size,z,x,y-.48*size,z,.028*size,'#be7738');
  bulbs.push([x,y,z,.55*size,.49*size,.55*size]);
}
function roof(k,w,d,top,neo=false){
  const angle=.34;
  for(const side of [-1,1]){
    const z=side*(d*.25+.34);
    k.box(0,top,z,w+.98,.19,d*.56+.62,neo?'#373c40':'#373b3a',0,side*angle);
    for(let x=-w*.5-.41;x<w*.5+.5;x+=.34){
      k.box(x,top+.103,z,.085,.078,d*.56+.62,'#555a56',0,side*angle);
      k.cyl(x,top-.093,side*(d*.51+.61),.18,.24,.19,'#434847',0,Math.PI/2);
    }
    k.box(0,top-.24,side*(d*.51+.48),w+1.12,.18,.20,'#725743');
  }
  k.box(0,top+Math.sin(angle)*(d*.28+.32),0,w+1.08,.29,.34,'#4d5049');
}
// Artist's pierced crown: retain the original lathe object and the first twenty
// profile rows (including their original normals). Only this sculpture uses it.
function bronzeVesselCrown(geometry,profile){
  const points=profile.slice(0,20).concat([[1.10,4.20],[1.38,4.48],[1.10,4.65],[1.03,4.48],[1.025,4.20],[1.12,4.07]]);
  const {position,normal,uv}=geometry.attributes,vertex=(i,j)=>j===25?1625+i:25*i+j;
  const positions=new Float32Array(1850*3),normals=new Float32Array(1850*3),uvs=new Float32Array(1850*2),indices=[];
  positions.set(position.array);normals.set(normal.array);uvs.set(uv.array);
  // Local lathe profile normals, with the old attachment row left untouched.
  for(let i=0;i<=64;i++){
    const theta=i*(1/64)*Math.PI*2,s=Math.sin(theta),c=Math.cos(theta);
    for(let j=20;j<=25;j++){
      const k=vertex(i,j),p=points[j],prev=points[j-1],next=points[j+1];
      const nx=(next?next[1]-p[1]:0)+(p[1]-prev[1]),ny=(next?p[0]-next[0]:0)+(prev[0]-p[0]),length=Math.hypot(nx,ny);
      positions.set([p[0]*s,p[1],p[0]*c],3*k);
      normals.set([(nx/length)*s,ny/length,(nx/length)*c],3*k);
      uvs.set([i/64,(19+(j-19)*5/6)/24],2*k);
    }
  }
  // Preserve the original lower triangle order and indices. Cut only the two
  // facing wall bands in two sectors of each of the eight artistic apertures.
  for(let i=0;i<64;i++)for(let j=0;j<25;j++){
    if((i%8===2||i%8===3)&&(j===20||j===23))continue;
    const a=vertex(i,j),b=vertex(i+1,j),c=vertex(i,j+1),d=vertex(i+1,j+1);
    indices.push(a,b,c,d,c,b);
  }
  // The four walls of each aperture have hard local normals. The bridges are
  // present only within the cut sectors; no extra sheet along the solid ribs.
  let cursor=1690;
  function wallVertex(i,j,n,u,v){
    const from=vertex(i,j),to=cursor++;
    positions.set(positions.subarray(3*from,3*from+3),3*to);
    normals.set(n,3*to);uvs.set([u,v],2*to);return to;
  }
  for(let k=0;k<8;k++){
    const start=2+8*k;
    for(const [upper,outer,inner,n] of [[true,21,23,[0,-1,0]],[false,20,24,[0,1,0]]]){
      const rings=[];
      for(let m=0;m<3;m++)rings.push([wallVertex(start+m,outer,n,m/2,0),wallVertex(start+m,inner,n,m/2,1)]);
      for(let m=0;m<2;m++){
        const [a,b]=rings[m],[c,d]=rings[m+1];
        if(upper)indices.push(a,d,c,a,b,d);else indices.push(a,c,d,a,d,b);
      }
    }
    for(const [i,first] of [[start,true],[start+2,false]]){
      const theta=i*Math.PI*2/64,sign=first?1:-1,n=[Math.cos(theta)*sign,0,-Math.sin(theta)*sign];
      const a=wallVertex(i,20,n,0,0),b=wallVertex(i,21,n,0,1),c=wallVertex(i,23,n,1,1),d=wallVertex(i,24,n,1,0);
      if(first)indices.push(a,c,b,a,d,c);else indices.push(a,b,c,a,c,d);
    }
  }
  // The geometry has not been uploaded yet. Keep its attribute objects, original
  // UUID and lazy bounds; only the arrays/counts of this one private lathe change.
  for(const [attribute,array] of [[position,positions],[normal,normals],[uv,uvs],[geometry.index,new Uint16Array(indices)]]){
    attribute.array=array;attribute.count=array.length/attribute.itemSize;
  }
  return geometry;
}

function bronzeVessel(ctx,parent,k,ground,brow){
  const {T}=ctx,[x,z]=bronze;
  const foundation=ground(x,z);
  k.cyl(x,.07,z,10.1,.14,10.1,'#474d49');
  k.cyl(x,.24,z,9.67,.21,9.67,'#969387');
  k.cyl(x,.34,z,8.95,.069,8.95,'#6f7470');
  k.cyl(x,.39,z,7.27,.08,7.27,'#536965');
  k.cyl(x,.54,z,3.40,.28,3.40,'#655e50');
  k.cyl(x,.81,z,2.78,.25,2.78,'#4c4940');
  const profile=[[1.14,0],[1.20,.14],[1.01,.25],[.98,.57],[1.17,.83],[1.48,1.15],
    [1.74,1.58],[1.90,2.00],[1.96,2.36],[1.91,2.66],[1.81,2.88],[1.65,3.07],
    [1.28,3.31],[1.14,3.49],[1.04,3.62],[1.07,3.90],[1.23,3.96],[1.25,4.14],
    [1.15,4.16],[1.12,4.07],[.82,4.14],[.58,4.35],[.23,4.49],[.21,4.63],[0,4.65]];
  const jar=new T.Mesh(bronzeVesselCrown(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),64),profile),brow);
  jar.position.set(x,foundation+.93,z);jar.name='龙耳罍 · 青铜地标';jar.castShadow=true;parent.add(jar);
  for(const [r,y] of [[1.14,.23],[1.38,1.12],[1.93,2.13],[1.96,2.43],[1.81,2.91],[1.27,3.40],[1.16,4.14]]){
    const loop=new T.Mesh(new T.TorusGeometry(r,.038,6,56),brow);
    loop.rotation.x=-Math.PI/2;loop.position.set(x,foundation+.95+y,z);parent.add(loop);
  }
  for(let i=0;i<40;i++){
    const angle=i*Math.PI/20,rx=Math.cos(angle),rz=Math.sin(angle),y=2.75;
    k.box(x+rx*1.966,y,z+rz*1.966,.09,.30,.038,'#a29466',Math.PI/2-angle);
    k.ball(x+rx*1.96,y+.27,z+rz*1.96,.08,.08,.08,'#7b8061');
  }
  for(const [i,s] of [-1,1].entries()){
    const arc=[[s*1.62,4.02],[s*2.13,4.38],[s*2.61,4.11],[s*2.61,3.51],[s*2.24,3.10],[s*1.84,3.18]];
    const curve=new T.CatmullRomCurve3(arc.map(([u,y])=>new T.Vector3(x+u,foundation+y,z)));
    const grip=new T.Mesh(new T.TubeGeometry(curve,24,.135,8,false),brow);
    grip.name='龙耳罍 · 龙形提梁';parent.add(grip);
    k.ball(x+s*2.15,4.31,z,.42,.29,.34,'#8e865e');
    k.ball(x+s*2.26,4.36,z+.14,.067,.054,.056,i?'#a59c7e':'#a5a988');
  }
  k.solid(x,z,3.78,3.78,.33);
}
function fountainSpray(T,materials,parent,ground){
  const [x,z]=bronze,base=ground(x,z)+.42,count=54;
  const drops=new T.InstancedMesh(materials.ball,new T.MeshBasicMaterial({color:'#d2e8dd',transparent:true,opacity:.59,depthWrite:false}),count);
  drops.name='龙耳罍 · 喷泉水珠';drops.frustumCulled=false;parent.add(drops);
  const transform=new T.Object3D();
  return (px,pz,t,overview)=>{
    drops.visible=!overview&&Math.hypot(x-px,z-pz)<75;
    if(!drops.visible)return;
    for(let i=0;i<count;i++){
      const angle=(i%9)*Math.PI*2/9,s=(t*.85+grain(i+31))%1,r=3.32-1.46*s;
      transform.position.set(x+Math.sin(angle)*r,base+2.12*s*(1-s),z+Math.cos(angle)*r);
      transform.scale.set(.034,.062+.056*Math.abs(s-.5),.035);transform.updateMatrix();drops.setMatrixAt(i,transform.matrix);
    }
    drops.instanceMatrix.needsUpdate=true;
  };
}

// The detailed commercial shells use the mapped building outlines. Additional shop bays
// and the courtyards are dressed for the game inside the mapped shopping blocks.
function mappedBuilding(ctx,parent,ground,register,ring,wall,lit,title,sub,storey){
  const {T,materials}=ctx,k=landmarkKit(T,materials,parent,ground,register);
  const mid=ring.slice(0,-1).reduce(([x,z],[X,Z],_,r)=>[x+X/r.length,z+Z/r.length],[0,0]);
  const height=storey===1?6.4:10.8;
  const roofMat=new T.MeshStandardMaterial({color:0x45484a,roughness:.88,side:T.DoubleSide});
  surface(T,parent,ring,ground,roofMat,title+' · OSM 建筑轮廓',height);
  const sides=ring.slice(1).map((b,i)=>[ring[i],b,metres(ring[i],b)]),longest=Math.max(...sides.map(s=>s[2]));
  sides.forEach(([a,b,w],i)=>{
    if(w<.8)return;
    const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2;
    let yaw=Math.atan2(a[1]-b[1],b[0]-a[0]);
    if((mid[0]-x)*Math.sin(yaw)+(mid[1]-z)*Math.cos(yaw)>0)yaw+=Math.PI;
    const at=(u,v=0)=>point(x,z,yaw,u,v),box=(u,y,v,W,H,D,color)=>k.box(at(u,v)[0],y,at(u,v)[1],W,H,D,color,yaw);
    skin(T,parent,wall,x,ground(x,z)+height/2,z,w+.035,height,yaw);
    box(0,.30,.02,w,.61,.10,'#92938b');box(0,4.34,.06,w,.20,.23,'#655e54');
    box(0,height-.12,.15,w+.31,.25,.34,'#77746a');
    const n=Math.max(1,Math.floor(w/3.4));
    for(let j=0;j<n;j++){
      const u=(j+.5-n/2)*w/n,[wx,wz]=at(u,.064),sway=w/n;
      box(u,2.07,.032,sway*.65,3.0,.15,'#343833');
      skin(T,parent,lit,wx+Math.sin(yaw)*.11,ground(wx,wz)+2.16,wz+Math.cos(yaw)*.11,sway*.59,2.73,yaw);
      box(u,2.16,.20,.041,2.74,.087,'#58554d');
      if(storey>1){box(u,6.61,.11,sway*.63,2.58,.13,'#4e5c5c');box(u,5.29,.18,sway*.80,.16,.25,'#aaa296');}
    }
    if(w===longest||i===0&&w>8){
      const [X,Z]=at(0,.27);
      k.face(X,4.32,Z,Math.min(w*.82,9.4),1.1,sign(title,sub,'#393335'),yaw,true,768);
    }
    k.solid(x,z,w/2,.25,height,0,yaw);
  });
  k.finish();
}

function nightMarketTables(ctx,root,k,ground,solid){
  const {T}=ctx, wood=interiorFinish(T,'wood'),reach=characterReach(T),target=new T.Vector3();
  function smooth(x){
    const f=Math.min(1,Math.max(0,x));
    return f*f*(3-2*f);
  }
  const diners=[];
  for(const [index,[x,z,yaw]] of [[6061,-4355,.28],[6068,-4348,-1.28],[6072,-4359,.80]].entries()){
    k.finishBox(wood,x,.79,z,.92,.09,2.71,'#b29b76',yaw);
    k.box(x,.37,z,.20,.73,1.72,'#54534d',yaw);
    solid(x,z,.49,1.36,.84,0,yaw);
    for(const side of [-1,1]){
      const [X,Z]=point(x,z,yaw,side*.83,0);
      k.finishBox(wood,X,.45,Z,.38,.07,2.62,'#b8a07c',yaw);
      k.box(X,.22,Z,.15,.44,1.63,'#504e49',yaw);
      solid(X,Z,.19,1.31,.49,0,yaw);
      const seat=point(x,z,yaw,side*.86,side*.63);
      const turn=yaw-side*Math.PI/2;
      const phase=8+index*3+side, period=54+index*4;
      const approach=point(x,z,yaw,side*1.59,side*3.22), aisle=point(x,z,yaw,side*1.42,side*.63);
      const edge=point(x,z,yaw,side*1.6,side*-1.48);
      const route=[
        [0,...approach],[4,...aisle,turn],[5.0,...seat,turn,'用餐'],
        [28,...seat,turn],[29.2,...aisle],[34,...edge],
        [45,...approach,yaw],[period,...approach],
      ];
      const person=actor(ctx,root,(index*2+(side+1)/2)%4);
      person.group.name='罍宝广场 · 用餐客 '+(diners.length+1);
      const meal=model(ctx,root,'罍宝广场 · 餐盘 '+(diners.length+1),tray=>{
        mealTray(tray,['soup','rice','bread'][(index+(side+1)/2)%3]);
        tray.cyl(-.29,.073,.119,.098,.132,.098,'#d6cbb4');
        tray.cyl(-.29,.14,.119,.081,.008,.081,'#8f724d');
        tray.box(.283,.011,.125,.114,.021,.114,'#d4c8aa',.27);
      });
      const [mx,mz]=point(x,z,yaw,side*.11,side*.63);
      const place=new T.Vector3(mx,ground(mx,mz)+.839,mz);
      diners.push({person,meal,route,phase,period,turn,seat,place});
    }
    k.cyl(x,.896,z,.132,.121,.132,'#645046');
    for(let i=0;i<6;i++)k.rod(x+.04*Math.sin(i),.893,z+.045*Math.cos(i),
      x+.042*Math.sin(i+.4),1.11+i%3*.018,z+.047*Math.cos(i+.28),.010,'#d1b68b');
  }
  const [binX,binZ]=[6076.65,-4354.8];
  k.finishBox(wood,binX,.496,binZ,1.22,.96,.49,'#9d896c',.86);
  k.box(binX,.992,binZ,1.28,.082,.55,'#6d6960',.86);
  for(const dx of [-.31,.31]){
    const [x,z]=point(binX,binZ,.86,dx,.250);
    k.box(x,.78,z,.47,.19,.021,'#383c37',.86);
  }
  const [labelX,labelZ]=point(binX,binZ,.86,0,.255);
  k.face(labelX,.49,labelZ,1.08,.36,sign('餐盘归还','公共用餐区','#44594c','罍宝广场'),.86,false,384);
  solid(binX,binZ,.63,.25,1.05,0,.86);

  return (p,t,visible)=>{
    for(const [i,{person,meal,route,phase,period,turn,seat,place}] of diners.entries()){
      const present=visible&&Math.hypot(p.x-seat[0],p.z-seat[1])<47&&i<(day.stage===0?1:day.stage===1?4:6);
      person.group.visible=present;
      meal.visible=false;
      if(!present)continue;
      const s=(t+phase)%period;
      const pose=visitAt(route,s);
      const eating=pose.activity==='用餐';
      const sit=smooth((s-4.45)/.55)*smooth((29-s)/1);
      const y=ground(pose.x,pose.z)+.085;
      const diningYaw=sit>0?turn:pose.yaw;
      if(sit>0)seatActor(person,t,pose.x,pose.z,diningYaw,y-.406*sit,sit);
      else walk(person,t,pose.x,y,pose.z,diningYaw,pose.moving?.62:0);
      const carrying=!eating&&s<38.5;
      person.group.userData.activity=eating?'用餐':carrying?'端盘':'往来';
      meal.visible=eating||carrying;
      if(eating){
        meal.position.copy(place);
        meal.rotation.y=turn;
        const lift=.5+.5*Math.sin(t*1.9+i*.9);
        person.rig.armR.rotation.x=-.60-.27*lift;
        person.rig.forearmR.rotation.x=-.51-.61*lift;
        person.rig.head.rotation.x=.17+.15*lift;
      }else if(carrying){
        meal.position.set(pose.x+.36*Math.sin(diningYaw),y+1.014-.22*sit,pose.z+.36*Math.cos(diningYaw));
        meal.position.lerp(place,sit);
        meal.rotation.y=diningYaw;
        for(const [side,x] of [['L',-.22],['R',.22]]){
          meal.localToWorld(target.set(x,.031,0));
          reach(person.rig,side,target);
        }
      }
    }
  };
}

export function leijie(ctx,scene,map,ground,{solid,mapFill}){
  const {T,materials}=ctx,root=new T.Group();root.name='罍街与望湖 · OpenStreetMap';scene.add(root);
  const sectors=[],lights=[],benches=[],readings=[],walks=[];
  const lanternMat=new T.MeshStandardMaterial({color:0xb54129,emissive:0xef3e15,emissiveIntensity:.08,roughness:.70});
  const bronzeMat=new T.MeshStandardMaterial({color:0x65694e,roughness:.46,metalness:.63});
  const windows=new T.MeshStandardMaterial({color:0x7a6b58,emissive:0xffae5c,emissiveIntensity:.025,roughness:.52});
  const stone=cityFinish(new T.MeshStandardMaterial({map:tile(T),color:0xaaa79d,roughness:.94,side:T.DoubleSide}),'pavers');
  const park=new T.MeshStandardMaterial({map:lawn(T),color:0x91a36f,roughness:.96,side:T.DoubleSide});
  const lane=cityFinish(new T.MeshStandardMaterial({map:stone.map,color:0xaca48f,roughness:.91,side:T.DoubleSide}),'granite');
  const brick=tile(T,true);
  const ash=cityFinish(new T.MeshStandardMaterial({map:brick,color:0xa3a7a4,roughness:.94}),'brick');
  const terracotta=cityFinish(new T.MeshStandardMaterial({map:brick,color:0xb98066,roughness:.91}),'brick');
  const signpost=(k,x,z,yaw,title,sub,hint)=>{
    k.cyl(x,.83,z,.085,1.66,.085,'#454f48');k.box(x,1.38,z,.87,.57,.089,'#524339',yaw);
    const [X,Z]=point(x,z,yaw,0,.053);
    k.face(X,1.38,Z,.81,.51,sign(title,sub),yaw,false,384);
    readings.push({x,z,title,sub:hint});
  };
  function group(name,x,z,range=360){
    const section=new T.Group();section.name=name;root.add(section);
    sectors.push({section,x,z,range});return section;
  }
  function lamp(x,z,h,kind='stall',active){
    lights.push({x,y:ground(x,z)+h,z,kind,active});
  }
  function sit(k,x,z,yaw){
    k.bench(x,z,1.84,yaw);
    const [X,Z]=point(x,z,yaw,0,.49);benches.push({x:X,z:Z,yaw});
  }
  surface(T,root,map.park,ground,park,'罍街绿廊 · OSM 公园轮廓',-.032);
  mapFill('grass',map.park,[]);
  for(const [name,ring] of Object.entries(map.districts)){
    surface(T,root,ring,ground,stone,'罍街商业地块 · '+name,.014);
    mapFill('paved-area',ring,[]);
  }
  for(const [key,[width,points]] of Object.entries(map.walks)){
    if(key==='802404846')continue;
    pathStrip(T,root,'罍街 · OSM 步行通道',pathLine(points),width*.5,(x,z)=>ground(x,z)+.097,lane);
  }
  const circle=map.walks['802404846'][1];
  surface(T,root,circle,ground,stone,'罍街 · 环形步行广场',.078);
  const monument=group('罍街 · 龙耳罍广场',...bronze);
  const monumentKit=landmarkKit(T,materials,monument,ground,solid),rings=[];
  bronzeVessel(ctx,monument,monumentKit,ground,bronzeMat);
  for(let i=0;i<10;i++){
    const angle=i*Math.PI/5,x=bronze[0]+Math.cos(angle)*5.8,z=bronze[1]+Math.sin(angle)*5.8;
    monumentKit.box(x,.105,z,.43,.080,.43,'#7f7b6c',angle);
    rings.push([x,ground(x,z)+.15,z,.25,.075,.25]);
    if(i%2===0)lamp(x,z,1.30,'path');
  }
  for(const [u,v,a] of [[-7.9,-4.5,-.52],[4.9,-7.1,1.94],[8,4.7,2.63]])sit(monumentKit,bronze[0]+u,bronze[1]+v,a);
  for(const [u,v] of [[-8.2,-8.2],[0,-12.4],[8.1,-7.7]])monumentKit.planter(bronze[0]+u,bronze[1]+v,5.2,1.32,u);
  signpost(monumentKit,6209.8,-4728.7,.91,'龙耳罍','合肥 · 罍文化','罍是古代盛酒器和礼器。游戏中的地标取材自罍街的青铜龙耳罍。');
  monumentKit.finish();
  litParts(T,materials,monument,'广场地灯',rings,windows);
  const updateSpray=fountainSpray(T,materials,monument,ground);
  walks.push({node:monument,path:pathLine(circle),count:5,pace:.69});

  const [gateX,gateZ,gateYaw]=entrance;
  const gate=group('罍街 · 青砖瓦檐与灯笼入口',gateX,gateZ),gateBulbs=[];
  const portal=new T.Group();portal.position.set(gateX,ground(gateX,gateZ),gateZ);portal.rotation.y=gateYaw;gate.add(portal);
  const g=landmarkKit(T,materials,portal,()=>0);
  for(const side of [-1,1]){
    const x=side*4.24;
    g.box(x,.39,0,1.12,.78,.99,'#77776c');
    g.box(x,2.39,0,.61,4.39,.64,'#623b2b');
    g.box(x,4.45,0,.92,.28,1.13,'#9b643a');
    g.box(x,4.69,0,1.18,.19,1.29,'#68442f');
    solid(...point(...entrance,x,0),.63,.53,4.15,0,entrance[2]);
    for(const u of [side*3.15,side*2.25])g.rod(u,4.57,.80,u,4.05,.80,.033,'#634d3f');
  }
  g.box(0,4.72,0,9.64,.34,.83,'#68432b');
  g.box(0,5.26,0,5.37,1.07,.94,'#3d2b25');
  g.face(0,5.26,.486,5.06,.99,sign('罍  街','LEI STREET　·　宁国南路 / 水阳江路','#502824'),0,true,768);
  g.face(0,5.26,-.486,5.06,.99,sign('罍街','青砖灰瓦　·　合肥老街','#502824'),Math.PI,false,768);
  roof(g,9.42,2.55,5.52);
  for(let i=0;i<8;i++){
    const u=(i-3.5)*1.02;lantern(g,gateBulbs,u,3.98,.70,1.22);
    if(i%2===0)lamp(...point(...entrance,u,.77),3.87);
  }
  g.finish();litParts(T,materials,portal,'门楼红灯笼',gateBulbs,lanternMat);

  function shopRow(parent,x,z,yaw,names,{red=false,open=false,leased=false,width=6.8,depth=7.5}={}){
    const row=new T.Group(),y=ground(x,z);
    row.position.set(x,y,z);row.rotation.y=yaw;parent.add(row);
    const k=landmarkKit(T,materials,row,()=>0),face=depth*.5,span=names.length*width;
    const wall=red?terracotta:ash,trim=red?'#635044':'#7c6253',covers=[];
    skin(T,row,wall,0,2.43,-face,span,4.86,Math.PI);
    k.box(0,2.43,-face+.035,span,4.86,.10,trim);
    solid(...point(x,z,yaw,0,-face),span*.5,.26,4.9,0,yaw);
    for(const side of [-1,1]){
      skin(T,row,wall,side*span*.5,2.43,0,depth,4.86,side*Math.PI/2);
      solid(...point(x,z,yaw,side*span*.5,0),.24,face,4.9,0,yaw);
    }
    k.box(0,.06,0,span,.12,depth+.52,'#9e998d');
    for(const [i,[name,sub,color]] of names.entries()){
      const u=(i+.5)*width-span*.5,lit=.73*width;
      k.box(u,4.45,face,width,.88,.49,trim);
      k.box(u,3.72,face+.66,width+.08,.13,1.85,'#454545',0,.09);
      if(!leased){
        k.box(u,3.88,face+.31,width*.83,.84,.15,'#393133');
        k.face(u,3.88,face+.40,width*.80,.74,sign(name,sub,color),0,true,576);
      }
      k.box(u-width*.5+.15,2.16,face-.01,.35,4.32,.45,trim);
      for(const side of [-1,1]){
        const p=u+side*(width*.5-.94);
        k.cyl(p,3.445,face+1.45,.064,.31,.064,'#574336');
        lantern(k,covers,p,3.08,face+1.45,.74);
      }
      if(open){
        k.box(u,.66,-face+.58,width-.47,1.25,.76,'#745647');
        k.box(u,1.34,-face+.52,width-.32,.12,1.01,'#b8996c');
        for(let j=0;j<5;j++)k.cyl(u+(j-2)*.66,1.50,-face+.46,.22,.21,.22,j%2?'#ac5632':'#e0c290');
        k.box(u,.47,-.27,width*.48,.07,1.24,'#82705c');
        for(let j=0;j<3;j++){
          const X=u+(j-1)*.88;
          k.box(X,.73,-.26,.77,.09,.72,'#b89769');k.cyl(X,.37,-.26,.068,.72,.068,'#5c584e');
          k.cyl(X+.045,.80,-.32,.23,.04,.23,'#c7bba3');
          k.cyl(X,.30,.62,.37,.057,.37,'#886c50');
          k.cyl(X,.145,.62,.064,.29,.064,'#594c42');
          solid(...point(x,z,yaw,X,-.26),.40,.36,.72,0,yaw);
        }
        solid(...point(x,z,yaw,u,-face+.59),width*.48,.39,1.45,0,yaw);
      }else{
        k.box(u,1.85,face-.06,width,3.70,.32,'#4b4238');
        if(!leased){
          skin(T,row,windows,u,1.95,face+.113,lit,2.71,0);
          for(const s of [-1,0,1])k.box(u+s*lit*.5,1.95,face+.15,.086,2.82,.11,'#4c3e33');
          k.box(u,1.03,face+.17,lit,.088,.11,'#4c3e33');
          k.box(u,.44,face+.148,width-.34,.67,.16,'#777064');
        }
        solid(...point(x,z,yaw,u,face),width*.50,.25,4.35,0,yaw);
      }
      lamp(...point(x,z,yaw,u,face+1.35),3.24,'stall');
    }
    k.box(span*.50-.15,2.19,face-.01,.35,4.38,.45,trim);
    roof(k,span,depth,4.89,red);k.finish();litParts(T,materials,row,'店檐灯笼',covers,lanternMat);
  }
  function occupiedRow(parent,layout){
    const {x,z,yaw,themes}=layout;
    const signs=themes.map(id=>{
      const {name,caption,board}=SHOP_THEMES[id];
      return [name,caption,board];
    });
    shopRow(parent,x,z,yaw,signs,{...layout,leased:true});
  }

  const alley=group('罍街 · 青砖巷与小食摊',6265,-4515);
  shopRow(alley,...point(...entrance,16.1,-22),gateYaw-Math.PI/2,[
    ['宁国南路小馆','暖锅 / 小龙虾','#6b3f37'],['街角手作','徽式糕饼 · 茶座','#53604f'],
  ],{red:true,width:8.25,depth:9.8});
  shopRow(alley,...point(...entrance,-15.2,-15),gateYaw+Math.PI/2,[
    ['灯影小食','砂锅 / 糯米丸子','#724a34'],['罍街茶摊','桂花热茶 · 长桌','#4f5c51'],
  ],{open:true,width:8.45,depth:8.2});
  occupiedRow(alley,leasedRows.lantern);
  shopRow(alley,6248.8,-4504.3,2.15,[
    ['庐州糖画','糖人 / 糖葫芦','#974437'],['青砖小食','烤串 / 冰粉','#753c30'],
    ['巷里茶座','露天歇脚','#4c5b4b'],
  ],{open:true,width:6.25,depth:6.75});
  occupiedRow(alley,leasedRows.workshop);
  shopRow(alley,6215.0,-4620.5,-1.57,[
    ['庐州书局','地方故事 / 老照片','#4c5750'],['一巷咖啡','夜间咖啡座','#6c4940'],
  ],{red:true,width:7.2,depth:6.5});
  const string=landmarkKit(T,materials,alley,ground,solid),strung=[];
  for(const [u,v,w,d] of [[8.2,-9,1.9,1.5],[-8.9,-11,2.1,1.55],[10.3,-32,1.8,1.35],[-10.4,-31,2.4,1.5]]){
    const [x,z]=point(...entrance,u,v);string.planter(x,z,w,d,Math.abs(u));
  }
  for(const run of [23,43,74,106,140,166,200,229,264]){
    const [x,z,yaw]=alleys[0].at(run),a=point(x,z,yaw,-5.4,0),b=point(x,z,yaw,5.4,0);
    for(const [X,Z] of [a,b])string.rod(X,.1,Z,X,4.78,Z,.086,'#5d564b');
    for(let i=0;i<7;i++){
      const t=(i+.5)/7,px=a[0]+(b[0]-a[0])*t,pz=a[1]+(b[1]-a[1])*t;
      const h=4.61-.60*Math.sin(Math.PI*t);
      lantern(string,strung,px,h,pz,i%2?.72:.94);
      const prev=point(x,z,yaw,-5.4+i*10.8/7,0);
      string.rod(...[prev[0],4.67-.60*Math.sin(Math.PI*i/7),prev[1]],px,h+.25,pz,.019,'#4e4233');
    }
    lamp(x,z,4.25);
  }
  signpost(string,6321.5,-4413.0,1.10,'罍街东区','老街与夜市','直行经过灯笼巷可到龙耳罍广场。往南过水阳江路可到罍街南区。');
  string.finish();litParts(T,materials,alley,'巷道串灯笼',strung,lanternMat);
  walks.push({node:alley,path:alleys[0],count:12,pace:1.07},{node:alley,path:alleys[1],count:6,pace:.91});

  const cinema=group('罍街大观与原创音乐基地',6340,-4560);
  mappedBuilding(ctx,cinema,ground,solid,map.landmarks.daguan,terracotta,windows,'罍街大观','街坊相聚 · 罍街东区',1);
  mappedBuilding(ctx,cinema,ground,solid,map.landmarks.music,ash,windows,'原创音乐基地','现场音乐 · 街区舞台',2);
  mappedBuilding(ctx,cinema,ground,solid,map.landmarks.tea,terracotta,windows,'街角茶饮','冷泡茶 · 合肥风味',1);
  const musicKit=landmarkKit(T,materials,cinema,ground,solid);
  signpost(musicKit,6327.5,-4547.0,-1.04,'原创音乐','夜游 · 现场舞台','沿罍街步行巷可以在夜里看到店招亮起。这里的店铺活动按游戏时间运行。');
  musicKit.finish();

  const court=group('罍街南区 · 红砖食集',6070,-4341);
  occupiedRow(court,leasedRows.south);
  shopRow(court,6038,-4364,1.73,[
    ['庐州大排档','小吃 / 日常热炒','#753b2d'],['罍宝食堂','室内外连通 · 长凳','#6a4a35'],
    ['傍晚茶间','茶饮 / 烧饼','#4a5d50'],
  ],{red:true,open:true,width:8.3,depth:8.9});
  shopRow(court,6056,-4319,-.38,[
    ['夜市杂货','明信片 / 手制纪念品','#514e54'],['夜市演出','罍宝广场 · 周末','#6b4040'],
  ],{red:true,width:8.1,depth:8.2});
  const c=landmarkKit(T,materials,court,ground,solid),courtBulbs=[];
  const p=pathLine(southCourt);
  pathStrip(T,court,'罍街南区 · 广场步行环线',p,3.0,(x,z)=>ground(x,z)+.095,lane);
  const serveTables=nightMarketTables(ctx,court,c,ground,solid);
  for(const s of [-1,1]){
    c.rod(6062+s*7,0,-4370,6062+s*7,4.78,-4370,.12,'#414847');
    c.rod(6062+s*7,0,-4333,6062+s*7,4.78,-4333,.12,'#414847');
  }
  for(let i=0;i<12;i++){
    const f=i/11,x=6055+14*f,y=4.68-.48*Math.sin(Math.PI*f),z=-4370+37*f;
    if(i)c.rod(x-14/11,lastY(f-1/11),z-37/11,x,y,z,.02,'#4e453a');
    lantern(c,courtBulbs,x,y-.19,z,.69+grain(i)*.51);
    if(i%3===1)lamp(x,z,4.25);
  }
  function lastY(f){return 4.68-.48*Math.sin(Math.PI*f);}
  signpost(c,6122.4,-4372.2,1.30,'罍街南区','夜食集市 · 罍宝广场','游戏里的小龙虾、烤串和糖画摊可用游戏币消费。');
  sit(c,6097,-4366,2.82);c.finish();litParts(T,materials,court,'罍宝广场串灯',courtBulbs,lanternMat);
  walks.push({node:court,path:p,count:7,pace:.87});

  const garden=group('罍街公园 · 绿廊、球场和跑步道',6270,-4126,465);
  const k=landmarkKit(T,materials,garden,ground,solid);
  const sport=new T.MeshStandardMaterial({color:0x688a86,roughness:.93,side:T.DoubleSide});
  const courtMark='#e5e1c5',courtX=6285,courtZ=-4125;
  const rect=(x,z,w,d)=>[[x-w/2,z-d/2],[x+w/2,z-d/2],[x+w/2,z+d/2],[x-w/2,z+d/2],[x-w/2,z-d/2]];
  surface(T,garden,rect(courtX,courtZ,31,18),ground,sport,'绿廊 · 邻里球场',.122);
  for(const s of [-1,1]){
    k.box(courtX+s*14,.139,courtZ,.073,.016,15.2,courtMark);
    k.box(courtX,.139,courtZ+s*7.60,28,.016,.074,courtMark);
    const X=courtX+s*14.94;xBasket(X,s);
    for(const side of [-1,1])k.box(courtX+s*11.08,.139,courtZ+side*2.43,5.84,.016,.064,courtMark);
    k.box(courtX+s*8.17,.139,courtZ,.073,.016,4.9,courtMark);
    cArc(courtX+s*12.1,courtZ,4.78,s>0?1.08:-2.06,s>0?5.20:2.06);
  }
  function cArc(x,z,r,from,to){
    for(let i=0;i<25;i++){
      const a=from+(to-from)*i/25,b=from+(to-from)*(i+1)/25;
      k.rod(x+Math.cos(a)*r,.146,z+Math.sin(a)*r,x+Math.cos(b)*r,.146,z+Math.sin(b)*r,.073,courtMark);
    }
  }
  function xBasket(x,s){
    k.rod(x,.10,courtZ,x,3.72,courtZ,.11,'#596461');
    k.rod(x,3.65,courtZ,x-s*1.29,3.65,courtZ,.076,'#596461');
    k.box(x-s*1.30,3.35,courtZ,.088,.94,1.74,'#d6d0bc');
    k.box(x-s*1.355,3.32,courtZ,.02,.39,.59,'#e5e0d1');
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8,b=a+Math.PI/8,X=x-s*1.62;
      k.rod(X+.23*Math.cos(a),3.075,courtZ+.23*Math.sin(a),X+.23*Math.cos(b),3.075,courtZ+.23*Math.sin(b),.038,'#a65b3c');
      k.rod(X+.23*Math.cos(a),3.07,courtZ+.23*Math.sin(a),X+.125*Math.cos(b),2.76,courtZ+.125*Math.sin(b),.012,'#dbd6be');
    }
  }
  k.box(courtX,.139,courtZ,.073,.016,15.2,courtMark);cArc(courtX,courtZ,1.81,0,Math.PI*2);
  signpost(k,6213.3,-4152.2,-.46,'罍街公园','绿廊 · 步道 · 球场','顺步道可绕球场一周。路边能借共享单车，也可在长椅坐下。');
  for(const [x,z,yaw] of [[6243,-4159,0],[6325,-4125,-1.59],[6265,-4084,Math.PI],[6485,-4200,.26],[6562,-4226,.29]])sit(k,x,z,yaw);
  for(const [i,path] of greenways.entries()){
    pathStrip(T,garden,i?'罍街公园 · 东段步道':'罍街公园 · 健身环路',path,1.95,(x,z)=>ground(x,z)+.094,lane);
    walks.push({node:garden,path,count:i?4:6,pace:i?.80:1.37});
  }
  for(const [index,[x,z,w,d]] of [[6229,-4152,8.3,2.35],[6255,-4154,10.7,3.4],[6251,-4142,4.1,2.75],
    [6218,-4121,2.4,9.5],[6308,-4155,8.4,2.7],[6326,-4109,2.8,6.6],[6238,-4099,8.2,3.1],
    [6476,-4180,8.4,2.8],[6555,-4227,6.2,2.0]].entries()){
    k.cyl(x,.19,z,w,.35,d,'#828575');k.cyl(x,.375,z,w-.15,.052,d-.15,'#5d5644');
    solid(x,z,w*.46,d*.44,.39,0,0);
    for(let i=0;i<Math.ceil(w*d*2.4);i++){
      const angle=grain(i+index*117)*Math.PI*2,r=Math.sqrt(grain(i+index*82+3))*.44;
      const X=x+w*r*Math.cos(angle),Z=z+d*r*Math.sin(angle),h=.24+grain(i*7+index)*.42;
      k.leaves(X,.37+.49*h,Z,.32+h,h,angle);
      if(i%3===0)for(let j=0;j<3;j++)k.ball(X+j*.063,.41+h+j*.026,Z-j*.032,.11,.084,.11,
        ['#c08794','#d2b069','#e2ded0','#8a85b2'][(index+i)%4]);
    }
  }
  const treeSites=[];
  for(let i=0;i<328;i++){
    const x=5800+grain(i*3+501)*1270,z=-4384+grain(i*3+503)*403;
    if(!insideRing(map.park,x,z)||Math.abs(x-6285)<19&&Math.abs(z+4125)<13||
      x<6123&&Math.abs(x-(6095-.64*(z+4153)))<24||Math.abs(x-(6370-.30*(z+4188)))<10||
      Math.abs(x-(6654+.25*(z+4280)))<12||greenways.some(path=>path.locate(x,z,4.5)!==null)||
      treeSites.some(p=>metres(p,[x,z])<7.8))continue;
    treeSites.push([x,z]);
    const h=3.3+grain(i+28)*4.1;
    k.tree(x,z,h,chooseTree('park',grain(i+483)),i,-.404,.91+grain(i+839)*.27);
  }
  k.finish();
  const lightPaths=greenways.map(path=>[path.breaks.map(s=>path.at(s).slice(0,2)),3.9,24]);

  const views={
    leijieGate:{label:'罍街 · 东区灯笼入口',pose:[...point(...entrance,0,8.8),entrance[2]+Math.PI]},
    leijieNightMarket:{label:'罍街 · 灯笼巷和小食摊',pose:[6320,-4427,-2.54]},
    leijieBronze:{label:'罍街 · 龙耳罍广场',pose:[6207,-4723,yawTo([6207,-4723],bronze)]},
    leijieMusic:{label:'罍街 · 大观和原创音乐基地',pose:[6312.3,-4558.9,.92]},
    leijieSouth:{label:'罍街南区 · 罍宝广场',pose:[6058,-4375,.27]},
    leijiePark:{label:'罍街公园 · 绿廊与健身道',pose:[6212,-4157.4,1.22]},
    leijieSugar:stallView(leijieStalls[0],'罍街东区 · 庐州糖画摊'),
    leijieCrayfish:stallView(leijieStalls[6],'罍街南区 · 小龙虾摊'),
  };
  for(const dock of leijieDocks)views[dock.key]={label:dock.name,pose:[...point(dock.x,dock.z,dock.yaw,.99,0),dock.yaw]};
  const range=(x,z)=>x>4970&&x<7700&&z< -3100&&z> -5030;
  const nearbyActors=[];
  return {views,docks:leijieDocks,lightSites:lights,lightPaths,
    rest:(x,z)=>benches.find(b=>Math.hypot(x-b.x,z-b.z)<1.62),
    read:(x,z)=>readings.find(p=>Math.hypot(x-p.x,z-p.z)<2.25),
    update(p,t,dark){
      root.visible=range(p.x,p.z);
      if(!root.visible)return;
      lanternMat.emissiveIntensity=.08+dark*.84;windows.emissiveIntensity=.035+dark*.41;
      updateSpray(p.x,p.z,t,p.overview);
      for(const {section,x,z,range} of sectors)section.visible=p.overview||Math.hypot(x-p.x,z-p.z)<range;
      serveTables(p,t,court.visible&&!p.overview);
      let active=0;
      if(!p.overview)for(const {node,path,count,pace} of walks){
        if(!node.visible)continue;
        for(let i=0;i<count;i++){
          const cycle=2*path.length;
          const step=(t*pace+(i+.33)*cycle/count)%cycle,back=step>path.length;
          const [x,z,yaw]=path.at(back?2*path.length-step:step);
          const u=(i%2?.88:-.88),side=yaw+(back?Math.PI:0);
          const [X,Z]=point(x,z,side,u,0);
          if(Math.hypot(p.x-X,p.z-Z)>70)continue;
          if(active===nearbyActors.length){
            const person=actor(ctx,root,active%4);person.group.name='罍街 · 游人';nearbyActors.push(person);
          }
          const person=nearbyActors[active++];
          person.group.visible=true;walk(person,t+i*.42,X,ground(X,Z)+.10,Z,side,pace>.95?.78:.52);
        }
      }
      for(let i=active;i<nearbyActors.length;i++)nearbyActors[i].group.visible=false;
    },
  };
}

export const leijieJunctions=[[
  [6184.6,-4385.8,-.096,8.4,8.4,4.8,0,'宁国南路',3],
  [6175.2,-4417.4,3.10,8.4,8.4,4.8,0,'宁国南路',3],
  [6156.0,-4402.6,-1.74,8.5,8.5,4.75,1,'水阳江路',3],
  [6204.0,-4403.1,1.40,8.5,8.5,4.75,1,'水阳江路',3],
]];
export function leijieTraffic(nav,details,bridges){
  const anchors=[[6157,-4403,'92356541'],[6590,-4390,'554572832'],[6427,-4204,'802404854'],[6172,-4312,'422751292']];
  const course=laneLoop(nav,anchors.map(([x,z,way])=>({x,z,way})),details,false,bridges);
  return course?[{name:'宁国南路 · 罍街夜市',course,spacing:105,pace:7.6}]:[];
}
