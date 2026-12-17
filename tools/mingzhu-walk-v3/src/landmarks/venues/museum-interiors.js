import {inRect,between,timberFloor,clamp01} from './venue-walk.js';
import {crystals,dinosaur,ichthyosaur,tripod} from './museum-models.js';

const pale='#d8d0bd',stone='#827e71',dark='#384347',gold='#a18e66';
const slate=['#828680','#a8a99d','#93968d','#999a8a'];
const parquet=['#a57b52','#ac8459','#966f4b','#957252'];
const half=27.5,near=-25.5,far=28.5,opening=[-9,-11,9,10];
export const historyBounds=[-half,near,half,far];
export const liftPoint={x:18.4,face:-18.1,back:-22.03,half:1.76};
export const historyFloors=[{id:1,y:0,label:'参观大厅'},{id:2,y:5.1,label:'安徽文明史'},
  {id:4,y:15.3,label:'徽州古建筑'},{id:5,y:20.4,label:'安徽文房四宝'}];
const historyExit={x:0,z:26.4};
const geoExit={x:0,z:24.4},geoBounds=[-29.4,-25.6,22.5,26.5];
const geoStair=[14.3,4.3,18.3,22.5],balcony=4.95;
const geoElev=z=>balcony*clamp01((geoStair[3]-z)/(geoStair[3]-geoStair[1]));

function boxMesh(v,g,x,y,z,w,h,d,material,name){
  const mesh=v.mesh(g,v.materials.unit,material,name);mesh.position.set(x,y,z);mesh.scale.set(w,h,d);return mesh;
}
function label(v,k,x,y,z,w,title,sub='',rotation=0,color='#4a5d57'){
  return v.board(k,x,y,z,w,w>4?.75:.50,title,sub,'展厅导向',color,rotation);
}
function glassCase(v,g,k,x,z,w,d,h=1.08){
  k.box(x,h*.49,z,w,h*.98,d,'#666052');
  k.box(x,h-.035,z,w+.074,.080,d+.071,'#b3a48f');
  const glass=v.material({color:'#c0d8d6',transparent:true,opacity:.135,roughness:.28,depthWrite:false});
  const shine=v.material({color:'#bdc8bc',roughness:.38,metalness:.44});
  const top=h+.95,mid=h+.45;
  for(const s of [-1,1]){
    boxMesh(v,g,x,mid,z+s*d*.49,w+.022,.94,.019,glass,'展柜玻璃');
    boxMesh(v,g,x+s*w*.49,mid,z,.019,.94,d,glass,'展柜玻璃');
    k.box(x,top,z+s*d*.49,w+.025,.032,.026,'#a2a598');
    for(const t of [-1,1])boxMesh(v,g,x+s*w*.49,mid,z+t*d*.49,.031,.92,.031,shine);
  }
  boxMesh(v,g,x,top,z,w,.018,d,glass,'展柜顶部');
}
function exhibitLabel(v,k,x,z,width,title,note,color='#56594e'){
  k.box(x,.75,z,width,.48,.11,color,0,-.37);
  v.board(k,x,.79,z+.057,width-.07,.28,title,note,'查看展品',color);
}
function wallPlaque(v,k,x,z,y,w,title,note){
  k.box(x,y,z,w,.82,.10,'#5b665f');
  v.board(k,x,y,z+.058,w-.08,.75,title,note,'参观导向','#4e605c',0);
}
function atriumBands(v,g,k,storey){
  const N=-11,S=10,L=-9,R=9;
  const pieces=[[-half,near,L,far],[R,near,half,far],[L,near,R,N],[L,S,R,far]];
  if(storey===1)timberFloor(v,g,0,(near+far)*.5,half*2,far-near,.004,slate,true);
  else for(const [x,z,X,Z] of pieces){
    k.box((x+X)/2,-.17,(z+Z)/2,X-x,.34,Z-z,'#a6a293');
    timberFloor(v,g,(x+X)/2,(z+Z)/2,X-x,Z-z,.006,storey===4?parquet:slate,storey!==4);
  }
  for(const [x,z] of [[-26.7,-18],[26.7,-18],[-26.7,17],[26.7,17]]){
    k.box(x,2.50,z,.70,5,1.27,'#a2a197');
    k.box(x,4.68,z,.84,.37,1.45,'#b6b0a1');
  }
  if(storey===1)return;
  const glass=v.material({color:'#b2c4c3',opacity:.25,transparent:true,depthWrite:false});
  for(const x of [L,R]){
    boxMesh(v,g,x,.55,-.5,.019,.94,21.0,glass,'天井楼座玻璃');
    k.box(x,1.087,-.5,.07,.050,21.03,'#736c5b');
    for(let z=-10.75;z<10;z+=2.16)k.box(x,.55,z,.042,1.08,.047,'#7b796b');
  }
  for(const z of [N,S]){
    boxMesh(v,g,0,.55,z,18.0,.94,.028,glass,'天井楼座玻璃');
    k.box(0,1.10,z,18.08,.050,.062,'#736c5b');
    for(let x=-8.8;x<9;x+=2.20)k.box(x,.55,z,.045,1.08,.042,'#7b796b');
  }
}
function historyLobby(v,g,k,blocks){
  const x=-13.8,z=14;
  k.box(x,.61,z,5.15,1.22,1.42,'#75665d');k.box(x,1.19,z,5.33,.116,1.54,'#beb5a1');
  k.box(x-1.34,1.44,z-.11,.45,.38,.17,dark);
  v.board(k,x,1.35,z+.74,3.53,.32,'参观服务台','参观路线和馆藏印章','蜀山馆','#5a5d53');
  label(v,k,x,3.20,z+.09,4.70,'安博参观','2F 安徽文明史　4F 徽州古建筑　5F 文房四宝');
  blocks.push([x-2.70,z-.89,x+2.70,z+.88]);
  for(const a of [-9.6,9.6])for(const b of [-11.5,10.6]){
    k.box(a,1.83,b,.43,3.63,.43,'#786f66');
    k.box(a,.26,b,.59,.47,.53,'#b1a899');
  }
  for(const z of [-17.4,19])for(const a of [-18,12.34]){k.bench(a,z,3.21);blocks.push([a-1.66,z-.36,a+1.66,z+.35]);}
  k.box(-.24,.24,-1.0,10.55,.48,4.92,'#605f55');
  k.box(-.24,.52,-1.0,10.44,.084,4.84,'#af9f82');
  for(const [i,x] of [-4,-2,0,2,4].entries()){
    k.box(x,.815,-1.08,1.32,.50,.82,'#857d69');
    for(let j=-3;j<=3;j++)k.box(x+j*.18,1.112,-1.08,.128,.11,.94,i%2?'#6f675a':'#5a645a');
  }
  blocks.push([-5.60,-3.57,5.18,1.56]);
  label(v,k,0,2.39,-1.02,4.32,'四水归堂','四向连廊围合的参观中庭');
  label(v,k,0,3.52,28.27,4.0,'出口','返回文博园连桥',Math.PI);
  label(v,k,14.8,3.28,24.1,3.4,'展厅电梯','沿右侧廊道向前');
}
function bronzeGallery(v,g,k,blocks,spots){
  label(v,k,-18.2,3.50,16.5,5.97,'安徽文明史','青铜器　｜　楚国历史',0,'#645348');
  const x=-18.2,z=-1.9;
  k.box(x,.47,z,2.69,.94,2.26,'#514b40');k.box(x,.948,z,2.75,.11,2.33,'#9b8a6e');
  const highlight=new v.T.PointLight(0xffdfb1,37,9,2);
  highlight.position.set(x+.77,3.62,z+1.43);g.add(highlight);
  tripod(v,g,k,x,1.014,z);
  exhibitLabel(v,k,x,z+1.24,1.92,'铸客大鼎','战国 · 楚');
  blocks.push([x-1.49,z-1.25,x+1.49,z+1.37]);
  spots.push({id:'bronze-ding',x,z:z+2.35,range:1.43});
  const wall=-26.94;
  for(const [i,z] of [-13.5,-8.6,-2.3,3.5,9.6].entries()){
    k.box(wall+.32,2.15,z,.13,3.60,4.68,i%2?'#706054':'#78685b');
    const front=wall+.43; k.box(front,2.20,z,.10,2.31,4.02,'#9d8a6b');
    k.box(front+.20,3.49,z,.31,.11,3.88,'#65594b');
    k.box(front+.25,3.42,z,.18,.037,3.79,'#e0c99e');
    v.board(k,front+.057,2.2,z,3.79,1.83,
      ['江淮青铜','器以藏礼','楚国工匠','铭文与工艺','淮河流域'][i],
      ['古代江淮','鼎与簋','青铜合范','器形观察','展陈线索'][i],'安徽文明史','#61574a',Math.PI/2,true,384);
  }
  for(const [i,z] of [-12.0,7.8,14.0].entries()){
    glassCase(v,g,k,-11.60,z,1.55,1.94);
    const y=1.20,cx=-11.60;
    k.cyl(cx,y,z,.49,.26,.49,'#767962');
    k.ball(cx,y+.195,z,.60,.40,.60,i%2?'#80765d':'#697661');
    k.cyl(cx,y+.39,z,.31,.23,.31,'#89917b');
    for(const s of [-1,1])k.rod(cx+s*.23,y+.21,z,cx+s*.338,y+.38,z,.042,'#69715a');
    blocks.push([-12.46,z-1.05,-10.72,z+1.05]);
  }
}
function huizhouGallery(v,g,k,blocks,spots){
  const x=-18.8,z=-3.15,front=2.45,back=-8.75,L=x-4.25,R=x+4.25;
  const trim='#7b6655',wood='#765440',chalk='#d7d4c7',tile='#424749';
  for(const s of [-1,1]){
    k.box(x+s*2.75,1.60,front,3.05,3.17,.23,chalk);
    k.box(x+s*4.14,1.63,z,.28,3.23,11.40,chalk);
    for(let j=0;j<3;j++){
      const step=z-3.4+j*2.95,top=3.52+(j%2?1.0:.32);
      k.box(x+s*4.18,top-.22,step,.37,.70,3.02,chalk);
      k.box(x+s*4.18,top+.16,step,.62,.16,3.09,tile);
    }
    k.box(x+s*1.26,1.40,front-.075,.185,2.79,.32,wood);
    for(let j=0;j<7;j++)k.cyl(x+s*(1.66+j*.35),3.44,front,.11,.075,.13,'#5a5954',0,Math.PI/2);
    for(const d of [front-1.13,z-2.1,back+.20]){
      k.box(x+s*3.12,1.58,d,.153,3.15,.16,wood);
      k.box(x+s*3.12,.15,d,.30,.19,.30,stone);
    }
    k.box(x+s*2.49,2.84,z,2.86,.13,10.17,trim);
    for(let j=0;j<28;j++){
      const pz=front-.55-j*.348,a=x+s*1.12,b=x+s*4.01;
      k.rod(a,3.25,pz,b,4.22,pz,.122,tile);
    }
  }
  for(const side of [-1,1]){
    const xa=x+side*2.94,width=2.55;
    k.box(xa,1.83,back,width,3.64,.24,chalk);
    k.box(xa,1.92,back+.16,1.63,1.25,.072,'#57483b');
    for(let i=-4;i<=4;i++)k.box(xa+i*.15,1.92,back+.21,.041,1.12,.064,'#8f7259');
  }
  k.box(x,3.17,front,3.03,.83,.27,trim);
  for(const sign of [-1,1]){
    for(let i=0;i<4;i++){
      const x0=x+sign*(1.37+i*.145);
      k.box(x0,2.68,front+.16,.075,.767,.064,'#695342');
      k.box(x0,2.11,front+.098,.079,.210,.063,'#967357');
    }
  }
  v.board(k,x,3.09,front+.157,2.61,.44,'徽州古宅','参观天井','徽州古建筑','#584b41',0,true,384);
  k.box(x,3.61,front-.07,3.34,.19,1.45,tile);
  for(let j=-13;j<=13;j++)k.rod(x+j*.116,3.68,front+.67,x+j*.116,4.02,front-.21,.113,tile);
  k.box(x,1.64,back,.39,3.25,.31,wood);
  timberFloor(v,g,x,z,8.16,10.98,.026,['#7a7e76','#98988b','#898e83','#a7a397'],true);
  k.box(x,.105,z,2.67,.19,3.69,'#676b64');
  k.box(x,.206,z,2.24,.022,3.27,'#9a9d8e');
  for(let j=0;j<7;j++)k.box(x,2.53-j*.048,back+.29+j*.063,2.05,.038,.073,'#9c775b');
  k.bench(x-.04,back+.95,2.15);
  blocks.push([L-.13,back-.07,L+.20,front+.10],[R-.20,back-.07,R+.15,front+.11],
    [L,front-.18,x-1.18,front+.17],[x+1.18,front-.18,R,front+.17],
    [L,back-.20,R,back+.24],[x-1.38,z-1.91,x+1.38,z+1.91]);
  label(v,k,x,3.58,7.62,5.0,'徽州古建筑','穿过门楼，进入院内天井');
  spots.push({id:'huizhou-house',x,z:.19,range:1.42});
}
function stationeryGallery(v,g,k,blocks,spots){
  const x=-17.2,z=2.65;
  label(v,k,x,3.43,13.44,5.41,'安徽文房四宝','宣笔　徽墨　宣纸　歙砚');
  glassCase(v,g,k,x,z,6.42,2.21,1.08);
  k.box(x,1.106,z,5.97,.022,1.87,'#dfcba3');
  for(let j=0;j<5;j++){
    const zz=z-.45+j*.207,xx=x-2.30+j*.089;
    k.rod(xx,1.187,zz,xx-1.02,1.17,zz-.15,.053,'#a18358');
    k.rod(xx-1.02,1.17,zz-.15,xx-1.24,1.16,zz-.18,.070,'#544333');
  }
  for(let j=0;j<4;j++)k.box(x-1.05+j*.283,1.166,z-.31,.27,.096,.39,'#393b34',-.11*j);
  for(let j=0;j<5;j++)k.box(x+.46,1.139+j*.009,z,.95,.009,.68,'#dfd8c2',j*.05);
  k.cyl(x+2.14,1.169,z,1.09,.126,.73,'#454d4d');
  k.cyl(x+2.18,1.232,z+.054,.88,.014,.52,'#393f42');
  for(const [i,title] of ['宣笔','徽墨','宣纸','歙砚'].entries())
    v.board(k,x-2.44+i*1.61,.94,z+1.139,1.30,.21,title,'','安徽文房','#6a5c4a',0,true,224);
  blocks.push([x-3.29,z-1.18,x+3.29,z+1.26]);
  spots.push({id:'writing-tools',x,z:z+2.09,range:1.35});
  for(let i=0;i<5;i++){
    const z=-10.8+i*3.86;k.box(-26.97,2.31,z,.092,2.93,2.03,'#837060');
    v.board(k,-26.90,2.32,z,1.8,2.74,['磨墨','润笔','造纸','雕砚','案头'][i],
      '安徽文房四宝','书斋','#7b6853',Math.PI/2,true,224);
  }
}

export function historyInterior(v,liftLanding){
  const bounds=historyBounds,x=liftPoint.x,doors=[],levels=[];
  const outer=v.kit(),cream='#bfbbb0';
  const glass=v.material({color:'#afc3c2',emissive:'#7c969c',emissiveIntensity:.11,side:v.T.DoubleSide,roughness:.32,metalness:.41});
  const sky=v.material({color:'#ceddd8',emissive:'#c4d7da',emissiveIntensity:.43,side:v.T.DoubleSide});
  for(const x of [-half,half]){
    outer.box(x,12.6,1.5,.28,25.20,54.25,cream);
    for(let i=0;i<4;i++){
      const z=-20.5+i*13.4;
      boxMesh(v,v.root,x-Math.sign(x)*.16,12.4,z,.05,24.8,7.20,glass,'中庭外窗');
      for(let j=-2;j<=2;j++)outer.box(x-Math.sign(x)*.21,12.5,z+j*1.4,.07,24.60,.04,'#858e85');
    }
  }
  outer.box(0,12.6,near,55,25.2,.24,'#a6a198');
  outer.box(0,12.6,far,55,25.2,.24,'#c0baad');
  outer.box(-19.45,25.35,1.44,16.12,.172,54,'#d3c8b7');outer.box(19.45,25.35,1.44,16.12,.172,54,'#d3c8b7');
  boxMesh(v,v.root,0,25.4,1.45,23.35,.15,54,sky,'中庭玻璃天窗');
  for(let z=-24;z<28;z+=3.1){
    outer.rod(-11.60,25.16,z,11.60,25.16,z,.103,'#8f978f');
    outer.rod(-11.60,25.07,z,0,24.71,z+1.51,.076,'#9a9e92');
    outer.rod(11.60,25.07,z,0,24.71,z+1.51,.076,'#9a9e92');
  }
  for(const floor of historyFloors){
    const g=new v.T.Group();g.position.y=floor.y;g.name=floor.id+'F · '+floor.label;v.root.add(g);
    const k=v.kit(g),blocks=[],spots=[];
    atriumBands(v,g,k,floor.id);
    if(floor.id===1)historyLobby(v,g,k,blocks);
    if(floor.id===2)bronzeGallery(v,g,k,blocks,spots);
    if(floor.id===4)huizhouGallery(v,g,k,blocks,spots);
    if(floor.id===5)stationeryGallery(v,g,k,blocks,spots);
    const y=3.20,z=liftPoint.face+.26;
    label(v,k,x,y,z,3.54,floor.id+'F · '+floor.label,'电梯通往参观楼层');
    doors.push(liftLanding(g,k,floor));
    levels.push({...floor,g,blocks,spots});
  }
  function support(x,z,y,level){
    if(!inRect(x,z,bounds,.35))return null;
    if(level.id!==1&&inRect(x,z,opening,-.20))return null;
    if(level.blocks.some(block=>inRect(x,z,block,-.14)))return null;
    return level.y;
  }
  return {support,levels,doors,exit:historyExit,bounds,desk:{x:-13.8,z:15.76}};
}

function stoneIsland(k,x,z,width,depth,id){
  k.ball(x,.22,z,width,.45,depth,'#74665b');
  for(let i=0;i<11;i++){
    const a=i*2.399,r=.22+.069*i,w=.83+(i*3%5)*.27;
    k.ball(x+Math.cos(a)*width*r*.46,.535+(i%4)*.16,z+Math.sin(a)*depth*r*.50,w,.62+(i%2)*.23,w*.8,
      ['#7f6f63','#928271','#665f55'][i%3],a);
  }
  k.box(x,.31,z,width*.72,.57,depth*.70,id?'#8a7969':'#796a5e',id?.124:-.106);
}
function geologyLobby(v,g,k){
  timberFloor(v,g,-3.45,.45,51.8,51.95,.008,['#737d7a','#747f7e','#788784','#81918e'],true);
  k.box(-3.45,7.29,near,51.97,14.57,.27,'#535d61');
  k.box(-3.45,4.26,26.5,51.92,8.54,.22,'#819491');
  for(const x of [-29.35,22.46])k.box(x,7.27,0,.22,14.5,52.1,'#a6ad9e');
  const rib=v.material({color:'#a7bec2',emissive:'#adc6cd',emissiveIntensity:.32});
  boxMesh(v,g,1,14.35,-1.1,46.4,.203,49.0,rib,'恐龙厅 · 玻璃穹顶');
  for(let z=-23.4;z<24;z+=2.52){
    k.rod(-20.1,14.11,z,22.31,14.11,z,.115,'#606f71');
    k.rod(-20.1,14.22,z,1.81,13.05,z+.74,.082,'#738080');
    k.rod(22.31,14.22,z,1.81,13.05,z+.74,.088,'#738080');
  }
  const glass=v.material({color:'#b6c8c8',metalness:.30,roughness:.28,emissive:'#849b9d',emissiveIntensity:.21});
  for(const x of [-19.76,22.28])for(let z=-19;z<19.3;z+=3.38){
    boxMesh(v,g,x,9.24,z,.087,6.20,3.24,glass,'恐龙厅 · 长窗');
    k.box(x,10.12,z-1.59,.13,6.75,.047,'#6c7f7e');
    k.box(x,8.19,z,.13,.052,3.22,'#8a9b98');
  }
  const cool=v.material({color:'#91d5ea',toneMapped:false},true);
  const thick=.29;
  const rings=[[-19.78,-25.25,-13.05,26.08],[13.05,-25.25,22.12,4.39],[-13.05,-25.25,13.05,-18.70],
    [-13.05,18.16,13.05,26.05],[13.05,4.29,14.21,26.03],[18.39,4.29,22.12,26.03],[14.22,22.58,18.39,26.03]];
  for(const [x,z,X,Z] of rings)
    k.box((x+X)/2,balcony-thick*.5,(z+Z)/2,X-x,thick,Z-z,'#a69c86');
  const glassRail=v.material({color:'#a6c5c6',transparent:true,opacity:.24,depthWrite:false});
  for(const x of [-13.04,13.04]){
    k.box(x,balcony-.48,-.29,.27,.94,36.85,'#a88c6b');
    boxMesh(v,g,x*.999,balcony-.46,-.29,.039,.135,36.79,cool,'恐龙厅 · 冷色灯带');
    boxMesh(v,g,x,balcony+.54,-.29,.025,.88,36.75,glassRail);
    k.box(x,balcony+1.022,-.29,.064,.067,36.77,'#798a83');
    for(let z=-18.55;z<18.6;z+=2.32)k.box(x,balcony+.52,z,.066,1.04,.048,'#838f86');
  }
  for(const z of [-18.69,18.14]){
    boxMesh(v,g,0,balcony+.54,z,26.05,.89,.023,glassRail);
    k.box(0,balcony+1.02,z,26.12,.060,.051,'#7d8a81');
    for(let x=-12.9;x<13;x+=2.61)k.box(x,balcony+.53,z,.059,1.06,.048,'#83928b');
  }
  const [x,n,X,S]=geoStair,depth=(S-n)/32;
  for(let i=0;i<32;i++){
    const z=S-(i+.5)*depth,y=(i+1)*balcony/32;
    k.box((x+X)/2,y*.5,z,X-x,y,depth+.015,'#94968c');
    k.box((x+X)/2,y+.013,z+depth*.425,X-x,.032,.036,'#d3d1b6');
  }
  for(const x of [14.23,18.37]){
    k.rod(x,1.14,S,x,balcony+1.14,n,.055,'#7c8a80');
    for(let z=n+.034;z<S;z+=1.12)k.cyl(x,geoElev(z)+.55,z,.050,1.08,.050,'#8b978b');
  }
  label(v,k,0,3.34,26.23,4.08,'出口','返回文博园恐龙雕塑广场',Math.PI);
  label(v,k,0,3.17,22.47,5.30,'恐龙厅','右侧楼梯通往观景层');
  return rings;
}

export function geologyInterior(v){
  const g=new v.T.Group();g.name='地质博物馆 · 连通展厅';v.root.add(g);
  const k=v.kit(g),rings=geologyLobby(v,g,k);
  const blocks=[[-19.6,20.5,-13.68,22.41],[-7.39,-6.5,7.1,1.37],[2.5,6.24,11.52,11.82],[-6.47,-23.2,6.50,-19.0]];
  const spots=[{id:'sauropod',x:0,z:2.87,range:1.80},{id:'chaohu-fossil',x:0,z:-17.01,range:1.66},
    {id:'mineral-cluster',x:-25.10,z:9.27,range:1.33}];
  stoneIsland(k,-.29,-2.75,14.21,8.7,0);stoneIsland(k,6.75,9.13,9.12,5.57,1);
  dinosaur(k,{x:-.59,y:.63,z:-2.73,yaw:.164,scale:1.05});
  dinosaur(k,{x:6.96,y:.613,z:9.26,yaw:Math.PI-.23,scale:.73,small:true});
  exhibitLabel(v,k,0,1.49,2.11,'蜥脚类复原骨架','可从二楼看颈椎与背部','#536162');
  for(const [x,z] of [[-8,-1],[8,-5],[-7,1.46],[-5,-8]]){
    k.cyl(x,.49,z,.067,.93,.067,'#687a76');k.cyl(x,.067,z,.28,.06,.28,'#5f6c64');
  }
  label(v,k,0,3.98,-21.87,7.76,'生命演化厅','巢湖龙与早三叠世浅海',0,'#405e69');
  k.box(0,1.88,-21.39,11.4,2.22,.46,'#57534b');
  k.box(0,1.88,-21.13,9.91,1.98,.11,'#6c6355');
  k.box(0,.34,-21.17,12.1,.68,2.06,'#836e5d');
  ichthyosaur(k,0,1.98,-21.02);
  exhibitLabel(v,k,0,-18.89,2.26,'巢湖龙化石','早三叠世 · 安徽巢湖','#425c60');
  k.box(-19.78,2.56,(-25+8.8)*.5,.25,5.12,33.8,'#a0a697');
  k.box(-19.78,2.56,(13.6+26)*.5,.25,5.12,12.4,'#a0a697');
  label(v,k,-19.57,3.49,11.15,4.22,'矿物岩石厅','晶体与岩石观察',Math.PI/2,'#485f69');
  k.box(-24.56,5.11,5.95,9.44,.27,40.26,'#a9a99a');
  for(const z of [-14.5,-8.1,-1.7,4.7,23.8]){
    glassCase(v,g,k,-27.3,z,2.80,2.06,.97);
    for(let j=0;j<3;j++)k.ball(-27.9+j*.52,1.16,z+.04,.44,.40,.46,['#b4a089','#9a827b','#93a4a0'][j]);
    blocks.push([-28.77,z-1.15,-25.84,z+1.16]);
  }
  glassCase(v,g,k,-25.1,7.10,2.11,1.94,.97);
  const sample=crystals(v,g,-25.1,1.015,7.10);
  k.cyl(-25.10,1.005,7.10,1.21,.062,1.21,'#4e5659');
  blocks.push([-26.25,6.00,-23.98,8.23]);
  exhibitLabel(v,k,-25.10,8.16,1.84,'紫水晶晶簇','可旋转晶簇','#495961');
  k.box(-17.39,.59,21.66,5.15,1.17,1.44,'#6a6b60');
  k.box(-17.39,1.18,21.66,5.26,.12,1.54,'#b0aa99');
  label(v,k,-17.39,3.04,21.98,4.5,'地质研学','在三处展品收集印章');
  for(const [x,z] of [[-14.7,15.8],[-14.5,-12.8],[19.7,-13.4],[-21.7,18.6]])k.bench(x,z,2.45);
  const light=new v.T.PointLight(0xf2d8b1,54,18,2);
  light.position.set(.50,9.0,-7.0);g.add(light);
  const sideLight=new v.T.PointLight(0xc6e5ee,46,17,2);
  sideLight.position.set(-6.83,7.05,6.07);g.add(sideLight);
  const section=(x,z,y)=>y>1.4?'二层观景廊':x<-19.8?'矿物岩石厅':z<-15.6?'生命演化厅':'恐龙厅';
  function support(x,z,y){
    if(!inRect(x,z,geoBounds,.31))return null;
    if(inRect(x,z,[geoStair[0]+.035,geoStair[1]-.09,geoStair[2]-.035,geoStair[3]+.09]))return geoElev(z);
    if(y>1.4)return rings.some(a=>inRect(x,z,a))?balcony:null;
    if(Math.abs(x+19.78)<.31&&!between(z,9.05,13.35))return null;
    if(inRect(x,z,[14.09,4.11,18.53,22.49])||blocks.some(r=>inRect(x,z,r,-.13)))return null;
    return 0;
  }
  return {exit:geoExit,spots,support,section,stair:geoStair,balcony,bounds:geoBounds,sample};
}
