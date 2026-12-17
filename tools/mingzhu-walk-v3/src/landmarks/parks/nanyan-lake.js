import {chooseTree} from '../../environment/trees.js';
import {climate} from '../../world/district-mods.js';
import {openWater} from '../../environment/water-surface.js';
import {actor,visitAt,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {pathLine,pathStrip,walkingBridge} from './feicui-lake.js';
import {insideRing} from './qingyuan-terrain.js';
import {nanyanShore,nanyanWater} from './nanyan-terrain.js';
import {nanyanFootball} from './nanyan-football.js';
import {nanyanAccess} from './nanyan-access.js';
import {greenwayIds,nanyanGreenway} from './nanyan-greenway.js';

const schoolExits=[
  ['13986111650','B','李宁体育园 · 南艳湖公园',.52],
  ['13986111653','A','南艳瑞景 · 锦绣大道北侧',-1.13],
  ['13986111654','D1','中德合作创新园 · 合肥大学',Math.PI],
  ['13986111652','D2','合肥大学',2.78],
  ['13986111651','E','金屿海岸 · 清潭路西侧',.37],
];
const lakeExits=[
  ['13986126267','D','南艳湖公园',-.82],
  ['13986126268','A','锦绣大道北侧 · 银泰 inPARK',1.33],
  ['13986126269','B','锦绣大道南侧 · 产业基地',2.11],
  ['13986126270','C','习友路西侧 · 锦绣大道南侧',-2.4],
];
function station(name,prefix,points){
  const exits=points.map(([,label,destination])=>({key:prefix+label,label,destination,
    hint:'地面通道 · '+destination,detail:'已选 '+label+' 口，沿站厅出口标识前往地面。'}));
  return {name,surface:exits[0].key,keys:exits.map(p=>p.key),exits};
}
export const nanyanMetro=[station('合肥大学','nanyanUniversity',schoolExits),station('南艳湖南','nanyanSouth',lakeExits)];

const angle=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
const rand=n=>{const v=Math.sin(n*13.127+1.37)*43758.5453;return v-Math.floor(v);};
const greenways=new Set(greenwayIds);
const point=(path,s,dy)=>{const [x,z,az]=path.at(s);return [x+Math.cos(az)*dy,z-Math.sin(az)*dy];};

// 大皖新闻 2022-10-23: https://www.ctdsb.net/c1677_202210/1543445.html
// 合新闻 2026-03-10: https://k.sina.cn/article_1856446532_6ea7204402701ynay.html
// West bank beside 阳光大草坪, roughly five mu. This is a game fit to the
// dry pocket between paths 1524525782 / 1305654390 and the lake, not a survey.
export const nanyanFlowerBed={
  ring:[[3009,1425],[3022,1426],[3022,1441],[3043,1470],[3075,1485],[3077,1499],
    [3067,1514],[3056,1509],[3024,1519],[3014,1501],[3011,1465],[3005,1437],[3001,1430],[3009,1425]],
  pose:[3004.9,1487,1.84],
};

// A single small cutout shared by all the sprays. Staggered buds, four
// petals per floret and orange accents reproduce the mixed spring planting.
function fieldTexture(T){
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=192;
  const g=canvas.getContext('2d');
  function oval(x,y,w,h,a,fill){
    g.fillStyle=fill;g.beginPath();g.ellipse(x,y,w,h,a,0,Math.PI*2);g.fill();
  }
  for(let i=0;i<37;i++){
    const seed=i*73,x=9+rand(seed)*238,y=12+rand(seed+1)*54,lean=rand(seed+2)*23-11;
    const green=i%2?'#719237':'#4c7b41',bloom=i%7?'#ffdf45':'#ffac36';
    g.strokeStyle=green;g.lineWidth=1.9;g.beginPath();g.moveTo(x+lean,192);g.lineTo(x,y);g.stroke();
    for(let j=1;j<8;j++){
      const s=j%2?1:-1,v=25+j*16;
      oval(x+lean*v/(192-y)+s*7,y+v,12,4,s*-.61,green);
    }
    for(let j=0;j<10;j++){
      const u=x+(j%2?1:-1)*(2+rand(seed+j+3)*6),v=y+j*2.5;
      g.lineWidth=1;g.beginPath();g.moveTo(x,v+6);g.lineTo(u,v);g.stroke();
      for(let p=0;p<4;p++)oval(u+Math.cos(p*1.571)*1.8,v+Math.sin(p*1.571)*1.8,2.1,1.8,p*1.571,bloom);
      oval(u,v,1.2,1,0,'#e99a20');
    }
    for(let j=0;j<4;j++)oval(x+j*1.5-2,y-4+rand(seed+j)*3,1.04,2,.4,green);
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  return map;
}

export function flowerClumps(emit){
  for(let i=0;i<68;i++)for(let j=0;j<58;j++){
    const seed=(i*61+j)*5,x=3001+1.35*j+.6*rand(seed),z=1425+1.41*i+.6*rand(seed+1);
    if(!insideRing(nanyanFlowerBed.ring,x,z))continue;
    emit(x,z,1.12+.35*rand(seed+2),rand(seed+3)*Math.PI,rand(seed+4)<.65?'#fffbf0':'#ffdfa2');
  }
}

function springField({T,materials},parent,ground){
  let patch;
  return player=>{
    const near=!player.overview&&climate.index===0&&(player.x-3037)**2+(player.z-1479)**2<235**2;
    if(patch){patch.visible=near;return;}
    if(!near)return;
    patch=new T.Group();patch.name='南艳湖 · 西岸油菜花田（春季示意）';parent.add(patch);
    const k=landmarkKit(T,materials,patch,()=>0);
    const mat=new T.MeshStandardMaterial({map:fieldTexture(T),roughness:1,side:T.DoubleSide,alphaTest:.31});
    // Sample the underlying terrain once per clump. Both crossed cards use
    // the same base; there is no per-frame plant loop or new collision.
    flowerClumps((x,z,h,yaw,tint)=>{
      const y=ground(x,z)-.55+h*.5;
      for(const angle of [yaw,yaw+Math.PI/2])k.plant(mat,x,y,z,2.28,h,1,tint,angle);
    });
    k.finish();
  };
}

function lamppost(kit,x,z){
  kit.cyl(x,1.94,z,.092,3.86,.092,'#536962');
  kit.cyl(x,.13,z,.265,.26,.265,'#9ea496');
  kit.box(x,3.88,z,.207,.13,.42,'#68807a');
  kit.box(x,3.807,z,.176,.024,.33,'#e9dfa9');
}
function parkTree(kit,x,z,seed,blossom=false){
  const h=(blossom?3.40:4.90)+rand(seed)*3.0;
  kit.tree(x,z,h,blossom?'plum':chooseTree('shore',rand(seed+51)),seed);
  return h;
}
function watchDeck(k,absolute,root,T,ground,wood){
  const x=3849,z=1724,yaw=-.42,s=Math.sin(yaw),c=Math.cos(yaw);
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const line=pathLine([at(0,-2.9),at(0,2.9)]);
  pathStrip(T,root,'白鹭洲 · 临水观鸟台',line,5.25,(x,z)=>ground(x,z)+.115,wood);
  const link=pathLine([[3857.4,1718.2],at(0,-3.1)]);
  pathStrip(T,root,'观鸟台接引步道',link,1.36,(x,z)=>ground(x,z)+.105,wood);
  for(const face of [-1,1])for(const [u,v] of [[5.1*face,-2.7],[5.1*face,0],[5.1*face,2.72],[2.58*face,2.72],[0,2.72]]){
    const [a,b]=at(u,v);k.box(a,.66,b,.122,1.12,.122,'#62796b',yaw);
  }
  for(const [from,to] of [[at(-5.1,-2.7),at(-5.1,2.72)],[at(5.1,-2.7),at(5.1,2.72)],[at(-5.1,2.72),at(5.1,2.72)]])
    for(const h of [.41,.99])absolute.rod(from[0],ground(...from)+h,from[1],to[0],ground(...to)+h,to[1],.065,'#5b776d');
  const [a,b]=at(-2.7,1.85);
  k.cyl(a,.71,b,.095,1.36,.095,'#5f7471');
  k.box(a,1.39,b,.39,.19,.57,'#526769',yaw,-.09);
  for(const u of [-.092,.092]){
    const [p,q]=at(-2.7+u,1.57);k.ball(p,1.40,q,.107,.106,.079,'#344d56');
  }
}
function guide(kit,x,z,yaw,title,sub,tag='南艳湖公园'){
  kit.cyl(x,1.42,z,.096,2.84,.096,'#5a7166');
  kit.box(x,1.92,z,1.99,.90,.115,'#4e665c',yaw);
  kit.face(x+.067*Math.sin(yaw),1.92,z+.067*Math.cos(yaw),1.89,.81,printBoard({tag,title,sub,color:'#385b57'}),yaw,false,384);
}
function shell(T,root,kit,ring,ground,height,label,stone,roof,opening=-1){
  const end=ring.length-1,mean=ring.slice(0,end).reduce(([x,z],[a,b])=>[x+a/end,z+b/end],[0,0]);
  const base=ground(...mean);
  const roofFace=new T.Mesh(ringMesh(T,ring,[],()=>height+base),
    new T.MeshStandardMaterial({color:roof,roughness:.87,side:T.DoubleSide}));
  roofFace.name=label+' · 屋面';roofFace.receiveShadow=true;root.add(roofFace);
  for(let i=1;i<ring.length;i++){
    if(i===opening)continue;
    const [x,z]=ring[i-1],[X,Z]=ring[i],run=Math.hypot(X-x,Z-z);
    if(run<.24)continue;
    const yaw=angle(X,Z,x,z)+Math.PI/2,cx=(x+X)/2,cz=(z+Z)/2;
    kit.box(cx,height*.49,cz,run+.14,height,.42,stone,yaw);
    kit.box(cx,height-.17,cz,run+.18,.41,.74,'#cbcdc4',yaw);
    kit.box(cx,.41,cz,run+.17,.63,.55,'#87958e',yaw);
    kit.solid(cx,cz,run*.5,.25,height,yaw);
    const n=Math.round(run/3.75);
    for(let j=0;j<n;j++){
      const f=(j+.5)/n,a=x+(X-x)*f,b=z+(Z-z)*f;
      kit.box(a,2.32,b,run/n*.75,3.37,.51,'#647f82',yaw);
      kit.box(a,2.35,b,.098,3.38,.55,'#adb8ad',yaw);
      if(height>7)kit.box(a,height*.74,b,run/n*.70,1.03,.52,'#829b9a',yaw);
    }
  }
  return mean;
}

function readingFront(ctx,root,ground,solid,ring,roofBase){
  const {T,materials}=ctx,group=new T.Group();
  group.name='南艳湖悦书房 · 蓝色门廊';root.add(group);
  const [[ax,az],[bx,bz]]=ring.slice(1,3),width=Math.hypot(bx-ax,bz-az);
  const x=(ax+bx)/2,z=(az+bz)/2,yaw=-Math.atan2(bz-az,bx-ax),c=Math.cos(yaw),s=Math.sin(yaw);
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  group.position.set(x,roofBase,z);group.rotation.y=yaw;
  const k=landmarkKit(T,materials,group,()=>0,(u,v,w,d,h)=>solid(...at(u,v),w,d,h,roofBase-ground(...at(u,v)),yaw));
  const blue='#273e58',shadow='#203347',trim='#d6d5c8',steel='#586065';
  k.box(0,4.97,.10,width+.28,.62,.82,trim);
  k.box(0,4.30,1.23,width,.76,3.25,blue);
  k.box(0,3.87,1.42,26.2,.098,3.48,shadow);
  for(const [u,w] of [[-19.3,13.45],[19.3,13.45]]){
    k.box(u,2.19,0,w,4.42,.47,blue);
    k.solid(u,0,w/2,.24,4.41);
  }
  k.box(0,2.08,-1.99,26.19,4.16,.23,shadow);
  k.solid(0,-1.99,13.11,.16,4.12);
  k.box(0,.082,1.07,26.50,.164,4.70,'#b6b1a3');
  k.box(0,.049,3.45,26.50,.090,.19,'#888d86');
  for(const u of [-11.75,11.75]){
    k.box(u,1.99,2.83,.66,3.97,.72,'#364e69');k.solid(u,2.83,.34,.38,4.01);
    k.box(u,3.52,2.84,.60,.12,.66,'#53728c');
  }
  for(let i=0;i<6;i++){
    const u=-10.37+i*1.39;
    k.box(u,1.82,-1.78,1.29,2.74,.102,i===2||i===3?'#536968':'#405560');
    k.box(u,2.15,-1.719,1.29,.52,.026,'#71878c');
    k.box(u-.652,1.80,-1.701,.063,2.91,.105,'#353f47');
  }
  k.box(-6.89,3.18,-1.704,8.35,.101,.119,'#353f47');
  for(const u of [-7.80,-6.40])k.box(u+.30,1.36,-1.64,.036,.28,.088,'#bbc6be');
  for(let i=0;i<11;i++){
    const v=1.48-i*.30,h=i*.172;
    k.box(3.55,h/2+.111,v,2.72,Math.max(.071,h),.302,i%2?'#9da49c':'#aeb3a8');
    if(i%2===0)for(const side of [-1,1])k.rod(3.55+side*1.38,h+.10,v,3.55+side*1.38,h+.98,v,.039,steel);
  }
  for(const side of [-1,1])k.rod(3.55+1.38*side,1.04,1.54,3.55+1.38*side,2.82,-1.58,.049,steel);
  k.solid(3.55,-.02,1.36,1.53,1.97);
  k.box(6.81,1.90,-1.68,.22,3.82,2.51,'#d4d8ce');
  for(const [u,h] of [[-8.8,3.71],[0,3.67],[8.55,3.72]]){
    k.rod(u,h+.18,1.07,u,h,1.07,.025,steel);
    k.box(u,h-.051,1.07,.61,.11,.24,'#bcb7a0');
  }
  for(const u of [-12,-4.12,4.12,12]){
    k.rod(u,5.11,-.16,u,6.49,-.78,.071,'#4c5556');
    k.rod(u,5.28,.51,u,6.52,.23,.067,'#4b5557');
  }
  k.face(0,6.05,.56,29.3,1.98,(g,w,h)=>{
    g.font='bold '+Math.round(h*.73)+'px "Noto Serif CJK SC",serif';
    g.textAlign='center';g.textBaseline='middle';g.lineWidth=2.3;g.strokeStyle='#e5e7de';g.fillStyle='#445258';
    const title='南 艳 湖 悦·书房';g.strokeText(title,w/2,h*.51,w*.982);g.fillText(title,w/2,h*.51,w*.982);
  },0,false,768);
  k.face(-6.88,3.46,-1.66,5.10,.49,printBoard({tag:'南艳湖悦·书房',title:'阅览入口',sub:'文学馆 · 亲子共读 · 读者服务',color:'#395864'}),0,true,448);
  k.face(7.95,4.77,.55,3.81,.37,printBoard({tag:'城市阅读空间',title:'悦·书房',color:'#6c7f82'}),0,false,384);
  k.bench(15.3,4.01,2.33,Math.PI);
  k.finish();
  const doorway=at(-6.93,4.71),walkIn=at(-6.93,2.54);
  let patrons;
  const poses=[[0,-9.31,8.4],[4,-8.37,5.65],[8,-6.71,2.12],[12,-6.91,-1.02],
    [16,-6.91,-1.02],[22,-6.71,3.33],[29,-9.31,8.4]];
  return {pose:[...doorway,Math.atan2(walkIn[0]-doorway[0],walkIn[1]-doorway[1])],update(p,time){
    const near=(p.x-x)**2+(p.z-z)**2;
    group.visible=p.overview||near<266**2;
    if(near>48**2||p.overview){for(const person of patrons??[])person.group.visible=false;return;}
    patrons??=[actor(ctx,group,0),actor(ctx,group,3,true)];
    for(const [i,person] of patrons.entries()){
      const step=visitAt(poses,(time+19.8-i*.91)%29),u=step.x+i*.61,v=step.z+.14*i,[px,pz]=at(u,v);
      person.group.visible=true;
      walk(person,time,u,ground(px,pz)-roofBase+(v<3.45?.165:.04),v,step.yaw,step.moving?.53:0);
    }
  }};
}
function egrets(ctx,root,ground){
  const {T,materials}=ctx;
  const birds=Array.from({length:6},(_,i)=>{
    const bird=new T.Group();bird.name='南艳湖 · 白鹭';root.add(bird);
    const body=landmarkKit(T,materials,bird,()=>0);
    body.ball(0,0,0,.29,.24,.64,'#e6eade');
    body.rod(0,.04,.18,0,.21,.39,.069,'#ecede4');body.ball(0,.23,.43,.125,.131,.19,'#f4f0de');
    body.rod(0,.224,.48,0,.208,.68,.031,'#cdb474');
    for(const side of [-1,1])body.rod(side*.07,-.06,-.20,side*.11,-.11,-.56,.024,'#625f4e');
    body.finish();
    const wings=[-1,1].map(side=>{
      const wing=new T.Group();bird.add(wing);
      const part=landmarkKit(T,materials,wing,()=>0);
      part.ball(side*.28,0,-.022,.64,.084,.34,'#eeeee3',side*.14);
      part.ball(side*.71,0,-.12,.62,.067,.24,'#dce3d9',side*.32);
      part.finish();return wing;
    });
    return {bird,wings,i};
  });
  return (x,z,t)=>{
    for(const {bird,wings,i} of birds){
      const a=t*.061+i*.53,px=3710+Math.sin(a)*(103-i*5),pz=1862+Math.cos(a)*61+i*7;
      bird.visible=Math.hypot(x-px,z-pz)<265;
      if(!bird.visible)continue;
      bird.position.set(px,Math.max(nanyanWater+2.0,ground(px,pz)+1.17)+i*.18+Math.sin(a*2.8)*.54,pz);
      bird.rotation.y=angle(px,pz,3710+Math.sin(a+.04)*(103-i*5),1862+Math.cos(a+.04)*61+i*7);
      for(const [j,wing] of wings.entries())wing.rotation.z=(j?1:-1)*Math.sin(t*9.4+i*.82)*.39;
    }
  };
}
function parkWalkers(ctx,root,ground,paths){
  const people=paths.flatMap((path,i)=>Array.from({length:5},(_,j)=>({path,offset:(j+.38)*path.length/5,
    person:actor(ctx,root,(j+i)%4),speed:(j%3===1?2.28:1.16)+rand(i*4+j)*.32,side:j%2?-1:1})));
  return (x,z,t)=>{
    for(const {person,path,offset,speed,side} of people){
      const u=(t*speed+offset)%(2*path.length),back=u>path.length;
      const at=back?2*path.length-u:u,[px,pz,yaw]=path.at(at);
      const x1=px+Math.cos(yaw)*side*.69,z1=pz-Math.sin(yaw)*side*.69;
      person.group.visible=Math.hypot(x1-x,z1-z)<116&&nanyanShore(x1,z1,5)>.15;
      if(person.group.visible)walk(person,t,x1,ground(x1,z1)+.117,z1,yaw+(back?Math.PI:0),speed>2?.86:.54);
    }
  };
}

export function nanyanLake(ctx,scene,data,ground,services){
  const {T,materials}=ctx,{mapFill,solid,parkRoad}=services,root=new T.Group();
  root.name='南艳湖公园 · OpenStreetMap';scene.add(root);
  const kit=landmarkKit(T,materials,root,ground,solid),absolute=landmarkKit(T,materials,root,()=>0);
  const stone=shoreMaterial(T,'stone'),wood=shoreMaterial(T,'wood');
  const water=openWater(T,root,data,ringMesh,{palette:'wetland',level:nanyanWater,name:'南艳湖 · 岸线与湖心岛'});
  const trees=[];
  const plantTree=(x,z,seed,blossom)=>trees.push({x,z,h:parkTree(kit,x,z,seed,blossom)});
  const paths=new Map();
  for(const [id,[w,coords]] of Object.entries(data.trails)){
    const path=pathLine(coords);paths.set(id,path);
    if(!greenways.has(id))pathStrip(T,root,'南艳湖 · 公园步道',path,w*.5,(x,z)=>ground(x,z)+.104,stone);
  }
  const bridges=Object.values(data.bridges).map(points=>walkingBridge(T,root,points,ground,absolute,wood,false,
    {level:nanyanWater,half:2.31,lead:4.2,ramp:9,name:'中堤春晓 · 步行连桥'}));
  mapFill('lake-water',data.outer,data.islands);
  for(const pond of Object.values(data.ponds))mapFill('lake-water',pond,[]);
  watchDeck(kit,absolute,root,T,ground,wood);
  const approach=pathLine(parkRoad),walkway=pathLine(Array.from({length:Math.ceil(approach.length/7)},
    (_,i)=>point(approach,Math.min(i*7,approach.length),-6.22)));
  pathStrip(T,root,'清潭路 · 公园一侧人行道',walkway,1.64,(x,z)=>ground(x,z)+.134,stone);
  const seats=[],lights=[];
  for(let d=6;d<walkway.length-6;d+=8.2){
    const [x,z,yaw]=walkway.at(d),[X,Z]=point(walkway,d,1.63);
    kit.box(X,.112,Z,.136,.131,8.05,'#9aa39b',yaw);
    if(Math.round(d/8.2)%5===1){lamppost(kit,x,z);lights.push([x,z]);const [a,b]=point(walkway,d,-4.1);plantTree(a,b,Math.round(d));}
  }
  const shoreline=pathLine(data.outer);
  for(let d=6;d<shoreline.length-6;d+=12.7){
    if(rand(d)<.29)continue;
    for(const side of [-1,1]){
      const [x,z]=point(shoreline,d,side*(.95+1.35*rand(d)));
      if(nanyanShore(x,z,5)<.31)continue;
      for(let i=0;i<4;i++){
        const a=x+(rand(d+i)*2-1)*.65,b=z+(rand(d+2*i)*2-1)*.86;
        kit.leaves(a,.37+rand(d+i)*.28,b,.59,.89,rand(d+i)*5.2);
        kit.rod(a,.04,b,a+.16,.94,b+.13,.025,'#8d8353');
      }
    }
  }
  const causeway=paths.get('1305660090');
  for(let d=8;d<causeway.length-6;d+=11.2){
    const side=Math.floor(d/9)%2?-1:1,[x,z]=point(causeway,d,side*3.86);
    if(nanyanShore(x,z,12)>1.65)plantTree(x,z,Math.round(d),true);
  }
  const sportPad=new T.Mesh(ringMesh(T,data.sport,[],(x,z)=>ground(x,z)+.07),new T.MeshStandardMaterial({color:0xb9b5a5,roughness:.94,side:T.DoubleSide}));
  sportPad.name='李宁体育园 · 场馆广场';sportPad.receiveShadow=true;root.add(sportPad);
  const names=['游泳馆','篮球网球馆','综合服务馆','乒羽馆','健身馆'];
  for(const [i,ring] of Object.values(data.halls).entries()){
    const name=names[i],height=[11.6,14.4,12.3,13.5,10.2][i];
    shell(T,root,kit,ring,ground,height,'李宁体育园 · '+name,'#c1c4b7',i===2?0x829173:0xadb8b0);
  }
  const libraryBase=shell(T,root,kit,data.library,ground,5.1,'南艳湖悦书房','#747f7e',0x8c9692,2);
  const libraryFront=readingFront(ctx,root,ground,solid,data.library,ground(...libraryBase));
  const football=nanyanFootball(ctx,root,ground,data.pitch,services);
  const [fx,fz]=football.origin;
  const views={
    nanyanWetland:{label:'南艳湖 · 北岸湿地',pose:[2855.1,792.8,.8]},
    nanyanWestGate:{label:'南艳湖 · 西岸绿道',pose:[2719.6,1900.8,1.1]},
    nanyanSpringField:{label:'南艳湖 · 西岸花田（春季示意）',pose:nanyanFlowerBed.pose},
    nanyanCauseway:{label:'南艳湖 · 中堤春晓',pose:[3441.4,1760,2.62]},
    nanyanEgret:{label:'南艳湖 · 白鹭洲观鸟台',pose:[3849,1724,-.42]},
    nanyanLibrary:{label:'南艳湖悦书房 · 湖畔入口',pose:libraryFront.pose},
    nanyanSport:{label:'李宁体育园 · 全民健身中心',pose:[3166.4,2664.2,.78]},
    nanyanPool:{label:'李宁体育园 · 游泳馆',pose:[3421.9,2453.2,3.1]},
    nanyanFootball:{label:'李宁体育园 · 点球练习',pose:[fx,fz+2.05,football.heading]},
  };
  const docks=[
    {key:'nanyanWestCycle',name:'南艳湖西岸共享单车',x:2720.7,z:1906.6,yaw:1.12},
    {key:'nanyanNorthCycle',name:'南艳湖湿地共享单车',x:2836.4,z:778.5,yaw:-.31},
    {key:'nanyanSportCycle',name:'李宁体育园共享单车',x:3182.4,z:2658.3,yaw:.82},
  ];
  pathStrip(T,root,'北岸湿地 · 共享单车停放区',pathLine([[2837.12,776.2],[2835.63,780.9]]),
    3.48,(x,z)=>ground(x,z)+.117,stone);
  pathStrip(T,root,'北岸湿地 · 单车停放区接引',pathLine([[2835.63,780.9],[2834.89,783.13]]),
    1.34,(x,z)=>ground(x,z)+.117,stone);
  for(const d of docks)views[d.key]={label:d.name,pose:[d.x+1.80*Math.sin(d.yaw),d.z+1.80*Math.cos(d.yaw),d.yaw+Math.PI]};
  for(const [i,record] of [schoolExits,lakeExits].entries()){
    const station=nanyanMetro[i];
    for(const [j,[id,label,_name,yaw]] of record.entries()){
      const [x,z]=data.exits[id],entry=station.exits[j],sn=Math.sin(yaw),cs=Math.cos(yaw);
      views[entry.key]={label:station.name+'站 '+label+' 口',pose:[x+2.68*sn,z+2.68*cs,yaw+Math.PI]};
    }
  }
  let lakesideLamps=0;
  const circuit=[...greenways].map(id=>paths.get(id));
  for(const [i,id] of ['1305654353','1524525777','1305660132','1305660087'].entries()){
    const path=paths.get(id);
    for(let s=30;s<path.length-10;s+=i<2?46:57){
      const side=i%2?1:-1;
      const verge=[3.76,5.6,-5.6,7.1].map(d=>point(path,s,side*d)).find(([x,z])=>
        nanyanShore(x,z,8)>=1.8&&insideRing(data.boundary,x,z)&&circuit.every(route=>route.locate(x,z,3.55)===null));
      if(!verge)continue;
      const [x,z]=verge;
      if(lakesideLamps++%4===0){
        kit.bench(x,z,2.1);seats.push({x,z,yaw:0});
        kit.planter(x-1.95,z-.54,1.32,.61,seats.length);
      }
      lamppost(kit,x+.76,z-.81);lights.push([x+.76,z-.81]);
    }
    for(let s=19;s<path.length;s+=13){
      const side=rand(i*10+s)>.5?1:-1,[x,z]=point(path,s,side*(5.1+rand(s)*3.6));
      if(nanyanShore(x,z,16)<1.2||!insideRing(data.boundary,x,z)||insideRing(data.sport,x,z))continue;
      if(Math.hypot(x-3849,z-1724)>13)plantTree(x,z,Math.round(s+i*109));
    }
  }
  for(const [x,z,yaw,title,sub] of [
    [2851.0,789.7,2.96,'北岸湿地','环湖绿道 · 西岸'],
    [2713.6,1899.5,-1.30,'西岸绿道','李宁体育园 · 环湖步行'],
    [3443,1756,2.62,'中堤春晓','跨湖连桥 · 东岸'],
    [3859.8,1715.5,.31,'白鹭洲','临水观鸟台'],
    [3163.6,2667.4,-2.25,'李宁体育园','球场 · 游泳馆'],
    [3389.3,1311.2,0,'悦书房','文学馆 · 阅童馆'],
  ])guide(kit,x,z,yaw,title,sub);
  kit.finish();
  const beforeBridgework=root.children.length;
  absolute.finish();
  const mirrorObjects=root.children.filter((mesh,index)=>index>=beforeBridgework||/步行连桥|临水观鸟台|悦书房/.test(mesh.name));
  const parkRun=nanyanGreenway(ctx,root,data,ground,solid,trees),access=nanyanAccess(ctx,root,ground,solid);
  Object.assign(views,access.views,parkRun.view);
  const people=parkWalkers(ctx,root,ground,['1305660132','1305660087','1305660090'].map(id=>paths.get(id)));
  const birds=egrets(ctx,root,ground),blossoms=springField(ctx,root,ground);
  function deck(x,z){
    if(x<3380||x>3510||z<1650||z>1860)return null;
    for(const b of bridges){
      const s=b.path.locate(x,z,b.half-.16);
      if(s!==null)return b.height(s);
    }
    return null;
  }
  return {views,docks,bridges,football,access,parkRun,read:parkRun.read,yielding:access.yielding,
    lightSites:lights.map(([x,z])=>({x,z,y:ground(x,z)+3.807,kind:'path'})).concat(access.lightSites,parkRun.lightSites),
    reflections:{water,trees,mirrorObjects,skip:new Set(['1461526314'])},
    deckLevel(x,z,level,reach){const h=deck(x,z);if(h===null)return null;const rise=h-ground(x,z);return Math.abs(rise-level)<=reach?rise:null;},
    blocked(x,z,level,driving){
      if(x<2490||x>4045||z<500||z>2670)return false;
      const h=deck(x,z);
      if(h!==null&&Math.abs(ground(x,z)+level-h)<.32)return driving;
      return nanyanShore(x,z,3)<.22||driving&&insideRing(data.boundary,x,z);
    },
    rest(x,z){
      if(x<2100||x>4060||z<505||z>2500)return null;
      return parkRun.rest(x,z)??access.seats.find(s=>Math.hypot(x-s.stand[0],z-s.stand[1])<1.1)??
        seats.find(s=>Math.hypot(s.x-x,s.z+.49-z)<1.18);
    },
    update(p,t,dark,wet){
      root.visible=p.overview||p.x>1920&&p.z> -350&&p.z<3450;
      football.update(p);
      if(!root.visible)return;
      blossoms(p);
      water(t,dark,wet);
      access.update(p,t);parkRun.update(p,t);libraryFront.update(p,t);
      if(!p.overview){people(p.x,p.z,t);birds(p.x,p.z,t);}
      else{people(-8000,-8000,t);birds(-8000,-8000,t);}
    }
  };
}
