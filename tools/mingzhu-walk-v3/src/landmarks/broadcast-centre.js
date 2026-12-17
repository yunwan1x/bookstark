import {actor,walk} from '../gameplay/daily-life.js';
import {printBoard} from './landmark-kit.js';
import {between,clamp01,inRect,timberFloor,venueMap,venueScene,venueWalker} from './venues/venue-walk.js';

const lobby=[-12,-2,12,28],studio=[-14,-28,14,-2],gallery=[-25,3,-12,23];
const stair=[7.2,5.6,10.6,23.7],control=[-10.8,-9.4,11.7,7.6],upper=4.8;
const exit={x:0,z:26.6},director={x:-5.77,z:-6.45},cameraKey={x:-1.9,z:-6.48},replayKey={x:3.65,z:-6.48};
const visitPanel={x:-11.0,z:-8.3},anchorMark={x:3.15,z:-17.25},total=18.5;
const takes=['全景','主播中景','侧机位'];
const topics=['天鹅湖｜黄金海岸与湖畔步道','翡翠路｜湖区接驳途中','市民广场｜周末街区现场'];
const exhibits=[
  {x:-21.15,z:17.60,name:'电子管收音机',hint:'旋钮调整调谐频率，木柜内的扬声器播放收听的节目。'},
  {x:-21.15,z:12.35,name:'显像管电视机',hint:'早期家用电视以电子束扫描荧光屏成像，屏幕与机身都比平板电视厚实。'},
  {x:-20.72,z:6.84,name:'肩扛摄像机',hint:'机身结合寻像器、麦克风与变焦镜头，摄像师可边走边拍。'},
];
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
let lastTake;

function arches(v,g){
  const materials=['#dfdfdc','#e5e2db','#d7dbd9'].map(color=>v.material({
    color,emissive:color,emissiveIntensity:.31,roughness:.54,side:v.T.DoubleSide,
  }));
  const light=v.material({color:0xffeed9,toneMapped:false},true);
  const fascia=v.material({color:'#dddcd5',emissive:'#bcbdba',emissiveIntensity:.22,roughness:.56,side:v.T.DoubleSide});
  const soffit=v.material({color:'#a64138',emissive:'#73352c',emissiveIntensity:.31,roughness:.60,side:v.T.DoubleSide});
  const trim=[];
  for(let index=0;index<7;index++){
    const positions=[],ids=[],strip=[],stripIds=[];
    for(let i=0;i<=32;i++){
      const t=i/32,z=-2+t*30,width=3.34*(1-.22*Math.sin(t*Math.PI)**2);
      const centre=.64*Math.sin(t*Math.PI*1.50),rib=(index-3)*width+centre;
      const y=10.0+.55*Math.sin((index-3)*.42+2.2*t)-.77*Math.sin(t*Math.PI);
      for(let n=0;n<=4;n++){
        const edge=n/4;
        positions.push(rib+(edge-.5)*(width-.055),y+.43*Math.sin(edge*Math.PI)+edge*.29,z);
        if(i&&n){
          const q=i*5+n;ids.push(q-6,q-1,q-5,q-5,q-1,q);
        }
      }
      const x=rib+width*.5-.013;
      strip.push(x-.027,y+.278,z,x+.050,y+.278,z);
      if(i){const j=i*2;stripIds.push(j-2,j,j+1,j-2,j+1,j-1);}
      if(index===0)trim.push([z,centre,width,y]);
    }
    v.mesh(g,v.geometry(positions,ids),materials[index%3],'白色流线顶棚');
    v.mesh(g,v.geometry(strip,stripIds),light,'顶棚灯带');
  }
  for(const side of [-1,1]){
    const front=[],under=[],indices=[];
    for(const [i,[z,x,width]] of trim.entries()){
      const y=8.32+.52*Math.cos(z*.155+side*.65),edge=x+side*width*3.44;
      front.push(edge,y+.51,z,edge,y,z);
      under.push(edge,y,z,side*12.02,y-.21,z);
      if(i){const j=i*2;indices.push(j-2,j,j+1,j-2,j+1,j-1);}
    }
    v.mesh(g,v.geometry(front,indices),fascia,'流线白色檐带');
    v.mesh(g,v.geometry(under,indices),soffit,'红色格栅底面');
  }
}

function lobbyArt(v,makePerson){
  const g=new v.T.Group();g.name='安徽广电 · 白色曲线中庭';v.root.add(g);
  const k=v.kit(g),dark='#29383c',gold='#a18767',silver='#8d9da0',white='#d8d9d2';
  timberFloor(v,g,0,13,24,30,.005,['#535854','#9b9d94','#6c746e','#a6a39a','#454e4d','#888f87'],true);
  arches(v,g);
  k.box(0,10.97,13,24.27,.27,30.37,'#d7d9d3');
  for(const x of [-11.97,11.97]){
    for(const [z,w] of x<0?[[4.1,12.22],[21.57,12.86]]:[[13,30.13]])
      k.box(x,3.72,z,.22,7.47,w,'#928675');
    k.box(x,8.99,13,.32,3.15,30.15,'#c8cbc6');
  }
  for(const x of [-11.78,11.78])for(let z=1.11;z<27;z+=.40){
    if(x<0&&between(z,10.25,15.15))continue;
    k.box(x,3.7,z,.24,7.40,.193,z%3?gold:'#b5a890');
  }
  for(const x of [-8.7,8.7])for(const z of [1.0,8.7,16.3,24.8]){
    k.cyl(x,4.82,z,.38,9.63,.38,silver);k.cyl(x,.100,z,.48,.19,.48,'#a5aaa8');
  }
  for(const side of [-1,1]){
    k.box(side*7.12,3.47,-2,9.89,6.94,.21,'#758c8a');k.box(side*7.1,4.03,28,9.54,8.06,.22,'#7d969f');
    for(let i=0;i<7;i++)k.box(side*(2.24+i*1.48),4.05,27.91,.087,8.1,.101,dark);
    k.box(side*7.12,7.9,-2,9.89,3.55,.22,white);
  }
  k.box(0,9.61,28,24.0,.74,.29,white);
  k.box(0,9.25,-2,24.0,1.19,.29,white);
  k.box(0,3.56,-2,4.48,.25,.27,'#516666');k.box(0,7.35,28,4.48,7.98,.24,white);
  v.board(k,0,3.96,27.74,2.78,.45,'走出展演中心','湖侧广场','EXIT','#325c51',Math.PI);
  v.board(k,0,3.98,-1.76,3.88,.53,'演播体验室','机位预览与试播','公共参观','#324f54');
  v.board(k,-11.74,3.59,12.6,3.2,.50,'广播电视展廊','设备与节目制作','参观导向','#496062',Math.PI/2);
  v.board(k,7.8,3.16,20.37,3.20,.55,'二楼观察廊','楼梯往上 · 导播席','参观导向','#655241');
  k.box(-4.75,.56,21.5,5.08,1.12,1.52,'#778989');k.box(-4.75,1.166,21.5,5.24,.145,1.60,'#ddd7c8');
  k.box(-4.75,.58,22.24,4.87,.46,.065,'#933a34');
  v.board(k,-4.77,1.49,22.20,3.74,.36,'安徽广电新中心','公共展演 · 模拟导播','参观接待','#445857');
  k.box(-3.17,1.36,21.38,.39,.33,.088,dark);k.box(-5.96,1.275,21.95,.43,.05,.30,'#e3dfd1');
  for(const [x,z] of [[-8.05,24.0],[-7.82,4.55],[8.98,26.4],[4.74,14.82]])k.planter(x,z,.91,.91,Math.round(z*3.1));
  for(const z of [5.3,14.4,24.1]){k.bench(-9.65,z,2.34);k.cyl(-8.08,.52,z,.43,.84,.43,'#89968a');}
  // Ribbon soffit and an exposed stair to the glazed observation floor.
  for(const [l,r,near,far] of [[-10.8,11.7,-1.55,5.6],[-10.8,7.18,5.6,7.64],[10.62,11.7,5.6,7.64]]){
    const width=r-l,depth=far-near,x=(r+l)/2,z=(near+far)/2;
    k.box(x,upper-.19,z,width,.35,depth,'#933f36');
    k.box(x,upper-.037,z,width,.075,depth,white);
  }
  for(const [l,r] of [[-10.8,7.15],[10.65,11.7]]){
    for(let x=l;x<=r;x+=.42)k.box(x,upper+.48,7.67,.073,.97,.065,silver);
    k.box((r+l)/2,upper+.98,7.67,r-l,.067,.073,'#6e7771');
  }
  for(let i=0;i<31;i++){
    const rise=upper*(i+1)/31,z=23.7-(i+.5)*(23.7-5.6)/31;
    k.box(8.90,rise/2,z,3.38,rise,(23.7-5.6)/31+.012,'#9fa39b');
    k.box(8.90,rise+.011,z+.257,3.35,.025,.044,'#e1d8c5');
  }
  for(const x of [7.18,10.62]){
    k.rod(x,1.0,23.72,x,upper+.99,5.61,.055,silver);
    for(let z=5.7;z<23.8;z+=1.65){const h=(23.7-z)/(23.7-5.6)*upper;k.cyl(x,h+.48,z,.059,.97,.059,silver);}
  }
  const clerk=actor({seated:makePerson},g,1);walk(clerk,0,-4.73,.020,20.43,0,0);clerk.group.name='展演中心接待员';
  return g;
}

function galleryArt(v){
  const g=new v.T.Group();v.root.add(g);g.name='广播电视设备展廊';
  const k=v.kit(g),dark='#404946',bronze='#9e805b';
  timberFloor(v,g,-18.5,13,13,20,.006,['#a6a191','#989384','#b2aa95','#a39481'],true);
  k.box(-25,2.65,13,.16,5.3,20,'#abb3a1');k.box(-18.5,2.65,3,13.15,5.3,.16,'#a1ab9a');k.box(-18.5,2.65,23,13.15,5.3,.16,'#abb3a1');
  k.box(-18.5,5.23,13,13.15,.16,20.15,'#adb4a7');
  for(const z of [5.0,8.9,12.8,16.7,20.6])k.box(-18.7,5.06,z,9.67,.059,.13,'#eed8b7');
  for(const [i,p] of exhibits.entries()){
    const {x,z,name}=p;
    k.box(x,.48,z,1.84,.96,1.34,bronze);k.box(x,.983,z,1.91,.075,1.41,'#d4c2a5');
    k.box(x,.75,z+.696,1.77,.25,.047,dark);v.board(k,x,.76,z+.728,1.58,.20,name,'按 F 查看','设备展陈','#485351');
    if(i===0){
      k.box(x,1.34,z,1.35,.67,.56,'#674636');k.box(x,1.42,z+.293,1.23,.39,.032,'#76684e');
      for(let j=-5;j<=5;j++)k.box(x+j*.092,1.48,z+.315,.014,.24,.013,'#c0a578');
      for(const s of [-1,1])k.cyl(x+s*.55,1.25,z+.33,.145,.062,.145,'#bfac87',0,Math.PI/2);
    }else if(i===1){
      k.box(x,1.43,z,1.39,.82,.71,'#5d5d55');k.box(x-.12,1.45,z+.358,.96,.60,.032,'#414c4d');
      k.ball(x-.12,1.45,z+.382,.87,.54,.113,'#9ba79e');
      for(let j=0;j<5;j++)k.box(x+.51,1.51-j*.066,z+.379,.139,.025,.020,'#a1a092');
      k.rod(x-.22,1.84,z+.08,x-.68,2.26,z+.04,.023,'#8c8c80');k.rod(x+.22,1.84,z+.08,x+.66,2.26,z+.04,.023,'#8c8c80');
    }else{
      k.box(x,1.47,z,.44,.41,.74,'#545f55');k.cyl(x,1.49,z+.48,.32,.31,.32,'#3c4850',0,Math.PI/2);
      k.cyl(x,1.49,z+.653,.237,.033,.237,'#759291',0,Math.PI/2);
      k.box(x-.28,1.64,z+.13,.20,.22,.42,'#5d6860');k.rod(x,1.80,z-.22,x,1.81,z+.29,.048,'#596c66');
      for(const s of [-1,1])k.rod(x,1.26,z,x+s*.46,.99,z+.32,.047,'#484f49');
    }
  }
  v.board(k,-22.87,2.68,20.84,2.85,.84,'从收听到直播','声音 · 画面 · 节目制作','设备展廊','#536361');
  v.board(k,-12.17,3.26,12.7,2.24,.45,'返回中庭','演播室在北侧','公共参观','#4b6261',-Math.PI/2);
  return g;
}

function feedArtwork(v){
  const canvas=document.createElement('canvas');canvas.width=768;canvas.height=256;
  const c=canvas.getContext('2d'),tex=v.texture(canvas);
  let last='';
  function render(topicIndex,playing,id,second){
    const text=topics[topicIndex],tag=[topicIndex,playing,id,second].join('/');if(tag===last)return;last=tag;
    const grd=c.createLinearGradient(0,5,700,260);grd.addColorStop(0,'#112833');grd.addColorStop(1,'#1d556c');
    c.fillStyle=grd;c.fillRect(0,0,768,256);
    c.strokeStyle='rgba(163,217,227,.18)';c.lineWidth=2;
    for(let i=0;i<10;i++){c.beginPath();c.moveTo(-20+i*79,245);c.quadraticCurveTo(115+i*68,77,205+i*53,38);c.stroke();}
    for(let i=0;i<29;i++){
      const x=13+i*27,h=24+(i*43%64),shade=i%3?'#2d6073':'#467587';
      c.fillStyle=shade;c.fillRect(x,203-h,20+(i%2)*4,h);
      c.fillStyle='#76a2a8';for(let row=6;row<h-4;row+=8)c.fillRect(x+3,203-h+row,12,1);
    }
    c.fillStyle='#ad423c';c.fillRect(40,33,8,26);c.fillStyle='#e7edf0';c.font='24px sans-serif';c.fillText('演播体验　/　HEFEI',60,55);
    c.fillStyle='#f0eee1';c.font='bold 65px sans-serif';c.fillText('明珠街讯',38,128);
    c.fillStyle='#173a4a';c.fillRect(0,196,768,60);
    c.fillStyle='#d9a66e';c.fillRect(33,215,12,24);
    c.fillStyle='#f2eee1';c.font='28px sans-serif';c.fillText(text,57,237,567);
    c.textAlign='right';c.font='18px monospace';c.fillStyle='#fee7b1';c.fillText((playing?'试播中　':'预览　')+String(second).padStart(2,'0')+'s',737,44);c.textAlign='left';
    tex.needsUpdate=true;
  }
  render(0,false,0,0);return {tex,render};
}

function buildStudio(v,makePerson){
  const g=new v.T.Group();g.name='演播体验室';v.root.add(g);
  const k=v.kit(g),ink='#182a33',frame='#3b575d',ivory='#c8d5d2',art=feedArtwork(v);
  timberFloor(v,g,0,-15,28,26,.003,['#465056','#434c51','#4b5559'],true);
  const strip=v.material({color:0x9cdeef,toneMapped:false},true);
  for(const x of [-13.9,13.9])k.box(x,4.52,-15,.20,9.03,25.9,ink);
  k.box(0,4.37,-28,28.13,8.76,.19,ink);k.box(0,8.61,-15.1,28.0,.23,26.0,ink);
  for(const x of [-8.2,8.2])k.box(x,3.3,-2,12.05,6.61,.26,'#33474d');
  k.box(0,6.70,-2,4.89,.28,.30,frame);
  k.box(0,.155,-21.1,22.35,.30,10.1,'#354b58');
  k.box(0,.19,-16.03,21.83,.15,.073,'#74a9b4');
  for(const x of [-10.45,10.45]){
    k.box(x,2.80,-23.6,.095,4.93,5.31,'#516a70',0,0,0);
    for(let j=0;j<6;j++)k.box(x,2.81,-25.96+j*.9,.135,4.96,.043,'#66888e');
  }
  const display=v.mesh(g,v.materials.panel,v.material({map:art.tex,toneMapped:false},true),'明珠街讯 · 节目墙');
  display.position.set(0,3.76,-26.35);display.scale.set(19.4,6.46,1);
  for(const s of [-1,1]){
    const beam=v.mesh(g,v.materials.unit,strip,'演播轮廓灯');beam.scale.set(.084,5.99,.054);beam.position.set(s*9.75,3.54,-26.24);
    k.box(s*10.29,.109,-20.36,.036,.017,6.28,'#acc2ac');
  }
  // Curved anchor desk made from overlapping lit fascia panels.
  for(let j=-8;j<=8;j++){
    const x=j*.428,z=-19.15+(x/3.6)**2*.72,yaw=-x*.126;
    k.box(x,.765,z,.447,.912,1.49,ivory,yaw);
    k.box(x,.499,z+.695,.444,.185,.064,'#456e85',yaw);
    k.box(x,1.233,z,.467,.074,1.54,'#d9d8cb',yaw);
  }
  k.box(0,.900,-18.378,3.85,.41,.071,'#203d4d');
  v.board(k,0,.91,-18.335,3.47,.35,'明珠街讯','试播节目','演播体验','#26465a');
  for(const x of [-1.50,1.38]){
    k.box(x,1.295,-19.10,.58,.032,.37,'#bbbab0');
    k.rod(x+.41,1.27,-19.62,x+.22,1.53,-19.68,.031,'#2c3b43');
    k.ball(x+.22,1.536,-19.68,.074,.050,.078,'#26323b');
    k.cyl(x,.57,-19.83,.165,.52,.165,'#98968c');
    k.box(x,.82,-19.81,.52,.10,.50,'#536972');
    k.box(x,1.05,-20.08,.49,.49,.085,'#536972');
  }
  for(const z of [-23.7,-18.7,-13.1,-7.5]){
    k.rod(-12.66,8.10,z,12.66,8.10,z,.096,'#637176');
    for(let j=-5;j<=5;j++){
      const x=j*1.98;k.rod(x,8.10,z,x,7.62,z,.034,'#9a9586');
      k.box(x,7.63,z,.24,.29,.37,'#2a353b',0,-.36);
      const m=v.mesh(g,v.materials.ball,strip);m.scale.set(.069,.050,.068);m.position.set(x,7.48,z+.077);
    }
  }
  for(const [x,z] of [[0,-14.45],[-6.65,-12.7],[7.16,-14.29]]){
    k.box(x,.047,z,1.03,.024,.091,'#c9ae75');k.box(x,.046,z,.086,.024,.69,'#d3b98a');
  }
  const lamps=[];
  const views=[[-.25,2.18,-10.60,0,1.79,-19.1,48],[3.55,2.07,-14.64,-1.46,1.58,-19.78,33],[-7.8,2.37,-13.8,-.31,1.73,-20.00,42]];
  const cameras=views.map(([x,y,z,X,Y,Z,fov],i)=>{
    const camera=new v.T.PerspectiveCamera(fov,400/224,.055,74);camera.position.set(x,y,z);camera.lookAt(X,Y,Z);
    const yaw=Math.atan2(X-x,Z-z),rig=new v.T.Group();rig.position.set(x,0,z);rig.rotation.y=yaw;rig.name='演播摄像机 '+(i+1);g.add(rig);
    const stand=v.kit(rig);
    stand.cyl(0,.24,0,.56,.33,.56,'#47545a');stand.cyl(0,.89,0,.177,1.20,.177,'#596969');
    for(const s of [-1,1])stand.cyl(s*.25,.083,.06,.153,.115,.153,'#333d41');
    stand.box(0,1.51,0,.48,.32,.69,'#333c41');stand.cyl(0,1.51,.434,.28,.259,.28,'#485863',0,Math.PI/2);
    stand.cyl(0,1.51,.568,.207,.028,.207,'#89a7a8',0,Math.PI/2);
    stand.box(-.12,1.84,.06,.49,.32,.079,'#4d5c60');stand.box(-.12,1.84,.014,.42,.241,.027,'#627b7d');
    const tally=v.mesh(rig,v.materials.unit,v.material({color:0x573b39,toneMapped:false},true));
    tally.position.set(.144,1.702,.293);tally.scale.set(.105,.046,.034);lamps.push(tally);
    return camera;
  });
  const anchor=actor({seated:makePerson},g,1);anchor.group.name='演播室主播';
  const guest=actor({seated:makePerson},g,3);guest.group.name='节目录制嘉宾';
  const operator=actor({seated:makePerson},g,2);operator.group.name='演播摄像员';
  walk(operator,0,-6.44,0,-11.48,Math.PI,0);
  const pilot=new v.T.PointLight(0xb0dce9,87,20,2);pilot.position.set(-5.22,5.85,-16.75);g.add(pilot);
  const fill=new v.T.PointLight(0xffefc8,39,15,2);fill.position.set(3.15,4.89,-20.5);g.add(fill);
  return {g,art,cameras,lamps,anchor,guest,operator};
}

function controlRoom(v){
  const g=new v.T.Group();v.root.add(g);g.name='二层导播观察廊';
  const k=v.kit(g),desk='#5e6564',metal='#697578';
  k.box(.45,upper-.172,-5.52,22.27,.36,7.99,'#a0a49d');
  k.box(.45,upper+.54,-9.46,22.1,1.04,.061,metal);
  const glass=v.mesh(g,v.materials.unit,v.material({color:0x9ec1c4,transparent:true,opacity:.15,depthWrite:false}));
  glass.position.set(.45,upper+1.56,-9.43);glass.scale.set(22.03,2.02,.041);
  for(let x=-10.64;x<=11.45;x+=2.34)k.box(x,upper+1.64,-9.42,.052,2.35,.045,metal);
  k.box(.45,upper+2.79,-9.43,22.03,.086,.068,metal);
  for(const [x,z,u] of [[-5.75,-7.58,3.61],[-1.73,-7.58,3.78],[3.45,-7.58,4.8]]){
    k.box(x,upper+.48,z,u,.96,1.12,'#777f75');k.box(x,upper+.965,z,u+.07,.10,1.15,desk);
    const labels=x<-3?'启动试播':x<1?'切换机位':'回看最近试播';
    v.board(k,x,upper+1.086,z+.592,u-.65,.19,labels,'按 F 操作','演播体验','#355357');
    for(let j=0;j<9;j++){
      const vx=x+(j-4)*.135;
      k.box(vx,upper+1.048,z+.16,.049,.028,.091,j%4===0?'#ba8260':'#8b9f94');
      k.box(vx,upper+1.048,z-.19,.035,.027,.187,'#3e5352');
      k.box(vx,upper+1.077,z-.125-(j%3)*.041,.069,.033,.070,'#b2b4a7');
    }
  }
  v.board(k,-8.8,upper+2.05,-7.58,2.28,.54,'导播观察廊','启动、切机、回看','展演体验','#395458');
  return {g,k};
}

export function broadcastCentre(T,materials,entry,makePerson,audio){
  const v=venueScene(T,materials,entry,'#5d7278');
  lobbyArt(v,makePerson);galleryArt(v);
  const production=buildStudio(v,makePerson),controlSet=controlRoom(v),g=controlSet.g,k=controlSet.k;
  const target=v.target(400,224),screenMat=v.material({map:target.texture,toneMapped:false},true);
  function screen(group,x,y,z,w,h,yaw=0){
    const border=k.box;if(group===g)border(x,y,z-.05,w+.13,h+.12,.082,'#3d4648');
    const pane=v.mesh(group,materials.panel,screenMat,'机位实况监看');pane.position.set(x,y,z);pane.rotation.y=yaw;pane.scale.set(w,h,1);return pane;
  }
  const screens=[screen(g,-1.69,upper+1.69,-8.08,2.62,1.46),screen(production.g,-9.62,1.75,-9.75,2.48,1.38)];
  const monitors=production.g;
  const table=v.kit(monitors);table.box(-9.65,.52,-9.91,3.08,1.04,1.13,'#536465');
  table.box(-9.65,1.07,-9.92,3.20,.10,1.22,'#849594');
  const statePainter=v.board(table,-9.62,2.65,-9.69,2.62,.41,'现场监看','按 F 切换机位','公共体验','#324f59');
  const consoleDisplay=v.board(k,-1.68,upper+2.58,-8.07,2.64,.31,'全景','切换机位','监看','#3b5660');
  const wallView=(x,z,y)=>{
    if(inRect(x,z,stair,.045))return clamp01((stair[3]-z)/(stair[3]-stair[1]))*upper;
    if(y>2.1){
      const gap=between(x,7.17,10.63)&&z>5.65,desk=between(x,-7.7,6.14)&&between(z,-8.23,-7.01);
      return inRect(x,z,control,.38)&&!gap&&!desk?upper:null;
    }
    if(between(z,-2.55,-1.65))return Math.abs(x)<1.96?0:null;
    if(between(x,-12.62,-11.60)&&between(z,9.95,15.30))return 0;
    if(inRect(x,z,gallery,.35))return exhibits.some(p=>Math.abs(p.x-x)<1.14&&Math.abs(p.z-z)<.90)?null:0;
    if(inRect(x,z,lobby,.33)){
      if(inRect(x,z,[-7.52,20.61,-2.09,22.39])||inRect(x,z,[6.69,6.08,10.89,23.65]))return null;
      return 0;
    }
    if(!inRect(x,z,studio,.33)||z< -22.93||inRect(x,z,[-11.21,-10.67,-7.87,-9.20]))return null;
    if(inRect(x,z,[-3.79,-20.00,3.81,-18.01]))return null;
    return z< -15.93?.30:0;
  };

  const walker=venueWalker(v,[0,24.82,Math.PI,0,.129],wallView),p=walker.p;
  let clock=0,sequence,source=0,lastRender=-100,screenKey='',feedUpdates=0;
  const mode=()=>p.y>2?'观察廊':p.x<-12?'设备展廊':p.z<-2.0?'演播体验室':'白色中庭';
  function clearRun(){sequence=undefined;}
  function start(toast){
    sequence={started:clock,cuts:[[0,source]],replay:false};audio.venueEvent?.('call');
    toast('试播 · 明珠街讯','三秒后开始。靠近导播席或监看台可切机，结束后可回看本场的切换过程。');
  }
  function action(){
    if(p.y<.4&&distance(p,exit)<2.01)return '走出广电新中心';
    if(p.y>2){
      if(distance(p,director)<1.60)return sequence?'播出进行中':'启动试播';
      if(distance(p,cameraKey)<1.53)return '切换到 '+((source+1)%3+1)+' 号机';
      if(distance(p,replayKey)<1.48)return lastTake?'回看最近试播':'查看回看台';
    }else{
      const exhibit=exhibits.find(e=>distance(p,e)<1.82);if(exhibit)return '查看 '+exhibit.name;
      if(distance(p,visitPanel)<1.44)return '切换到 '+((source+1)%3+1)+' 号机';
      if(distance(p,anchorMark)<1.50)return sequence?'播出进行中':'启动试播';
    }
    return '';
  }
  function use(toast){
    const key=action();if(key==='走出广电新中心')return false;
    if(key==='启动试播'){start(toast);return true;}
    if(key.startsWith('切换到')){
      if(sequence?.replay){toast('回看进行中','正在复现上一场的镜头切换。');return true;}
      source=(source+1)%3;
      if(sequence){const t=clock-sequence.started;sequence.cuts.push([Math.max(0,t),source]);}
      lastRender=-100;audio.venueEvent?.('switch');toast((source+1)+' 号机',takes[source]+' · 监视器已切换');return true;
    }
    if(key==='回看最近试播'){
      if(sequence){toast('当前节目进行中','节目结束后可以回看。');return true;}
      sequence={started:clock,cuts:lastTake.map(cut=>[...cut]),replay:true};audio.venueEvent?.('switch');
      toast('回看 · 上一场试播','依次复现上次选择的机位。');return true;
    }
    if(key==='查看回看台'){toast('导播回看','完成一场试播后可回看实际的镜头切换。');return true;}
    const exhibit=exhibits.find(e=>key==='查看 '+e.name);if(exhibit)toast(exhibit.name,exhibit.hint);
    return true;
  }
  function studioFrame(time){
    const age=sequence?time-sequence.started:-1;
    if(sequence&&age>=total){
      if(!sequence.replay)lastTake=sequence.cuts.map(cut=>[...cut]);
      const replaying=sequence.replay;clearRun();audio.venueEvent?.('switch');if(!replaying)audio.venueEvent?.('ticket');
    }
    if(sequence?.replay){const active=sequence.cuts.findLast(c=>c[0]<=age);source=active?.[1]??0;}
    const live=!!sequence&&age>=3,second=live?Math.min(15,Math.max(0,Math.floor(age-3))):0;
    const topic=live?Math.min(2,Math.floor(second/5)):0;
    production.art.render(topic,live,source,second);
    const key=[source,live,!!sequence?.replay].join('/');
    if(key!==screenKey){
      const title=(source+1)+' 号机 · '+takes[source],sub=sequence?.replay?'回看':live?'试播中':'画面预览';
      const draw=printBoard({tag:'演播监看',title,sub,color:live?'#75473c':'#3c6269'});
      statePainter(draw);consoleDisplay(draw);screenKey=key;
    }
    for(const [i,lamp] of production.lamps.entries())lamp.material.color.set(i===source?0xf17f5a:0x485353);
    const deskPresent=live||p.z< -2.2||p.y>2;
    for(const [i,person] of [production.anchor,production.guest].entries()){
      person.group.visible=deskPresent;if(!deskPresent)continue;
      walk(person,time,i?1.38:-1.48,-.033,-19.85,.0,0);
      const sway=live&&((second+i)%4<2)?.31*Math.sin(time*4.1+i):0;
      person.rig.armR.rotation.x=-.95+sway;person.rig.armL.rotation.x=-1.02-sway*.58;
      for(const side of ['L','R']){person.rig['thigh'+side].rotation.x=-1.45;person.rig['shin'+side].rotation.x=1.39;}
    }
  }
  function frame(renderer,aspect,keys,dt,time){
    clock=time;walker.step(keys,dt);studioFrame(time);
    const nearStudio=p.y>2||p.z<.05;
    v.sky.intensity=nearStudio?1.14:1.85;v.key.intensity=nearStudio?1.01:1.42;
    v.sky.color.set(nearStudio?'#d5e9ee':'#fff4e3');audio.venueLevel?.(nearStudio?.40:.17);
    if(nearStudio&&time-lastRender>.14){
      const previous=renderer.getRenderTarget();
      for(const screen of screens)screen.visible=false;
      try{renderer.setRenderTarget(target);renderer.render(v.scene,production.cameras[source]);feedUpdates++;}
      finally{renderer.setRenderTarget(previous);for(const screen of screens)screen.visible=true;}
      lastRender=time;
    }
    walker.look(renderer,aspect,dt);
  }
  v.finish();
  const zones=[[-12,-2,12,28,'#6b7774','中庭'],[-14,-28,14,-2,'#58677f','演播室'],[-25,3,-12,23,'#807456','展廊']];
  return {visit:entry,frame,use,orbit:walker.orbit,positionAt:walker.place,support:wallView,
    get mode(){return '安徽广电新中心 · '+mode();},get position(){return walker.position;},get prompt(){return action();},
    get detail(){return sequence?sequence.replay?'回看进行中':clock-sequence.started<3?'试播倒计时':'试播中 · '+takes[source]:p.y>2?'从导播席操作机位与回看':'沿导向参观设备展廊和演播体验室';},
    get status(){return {area:mode(),source,recording:!!sequence&&!sequence.replay,playing:!!sequence?.replay,hasTake:!!lastTake,feedUpdates,shots:lastTake?.length??0,elevation:p.y};},
    get layout(){return {control,stair,director,cameraKey,replayKey,visitPanel,anchorMark,exit,exhibits};},
    drawMap(g){venueMap(g,p,p.y>2?[[-10.8,-9.4,11.7,7.6,'#596b71','导播观察廊'],[7.2,5.6,10.6,23.7,'#7f8169','楼梯']]:zones,
      [-25,-28,14,28],p.y>2?'安徽广电新中心 · 2F':'安徽广电新中心 · 1F',p.y>2?[[-5.77,-6.45,'#d4bc83'],[-1.9,-6.48,'#a9cad1'],[3.65,-6.48,'#d4bc83']]:[[0,26.6,'#75c6ad'],[7.5,16,'#d4bc83']]);},
    dispose(){audio.venueLevel?.(0);v.dispose();},
  };
}
