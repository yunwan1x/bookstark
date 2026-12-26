import {shuttleLanding} from '../../airport/terminal-shuttle.js';
import {chooseTree} from '../../environment/trees.js';
import {airportApron,airportEntrance,airportHangar,airportRunway} from './luogang-airport.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../../transit/transit-frontage.js';
import {openWater} from '../../environment/water-surface.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from '../parks/feicui-lake.js';
import {extendedRunway} from '../../airport/airport-flight.js';
import {airportWorld,eastHall} from '../../airport/airfield.js';
import {landmarkKit,printBoard,printMarquee} from '../landmark-kit.js';
import {shuttleTrails,inLuogangPark,luogangShore,luogangWater} from './luogang-terrain.js';
import {ringMesh} from '../swan/swan-lake.js';

const angle=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
const sample=n=>{const rand=Math.sin(n*17.129+4.86)*42639.222;return rand-Math.floor(rand);};
const dist=(x,z,X,Z)=>Math.hypot(x-X,z-Z);
const near=(player,x,z,r)=>dist(player.x,player.z,x,z)<r;
const apron={x:7617.4,z:-33.0,yaw:.087};
const launch={x:7473.6,z:201.5,yaw:.82};
const landscape=[
  [6451,-963,.78,'梦想大草坪','沿跑道向东南　航站楼 · 信标台'],
  [6820,-896,-2.6,'环翠湖','园博展园 · 湖畔步道'],
  [7619,-25,-3.05,'旧航站楼','城市建设馆 · 航空科普馆'],
  [7459,513,-1.59,'全向信标台','沿步道通往草坪与南入口'],
  [7855,-279,1.15,'海棠湾','园博小镇 · 临水步道'],
  [8367,1090,-2.34,'南入口','沿中轴向西北　信标台 · 航站楼'],
];

function parkApproach(ctx,scene,ground,roads,details,solid){
  const {T,materials}=ctx,stone=new T.MeshStandardMaterial({color:0xbbbaac,roughness:.94,side:T.DoubleSide});
  const lightSites=[];
  const rows=roads.map(([,id,name,,,coords])=>{
    const path=pathLine(coords),side=id==='1256891255'?-1:1;
    const width=Number(details[id]?.width)||7.3;
    const root=new T.Group();root.name=name+' · 人行道与公园指路牌';scene.add(root);
    const at=(d,offset)=>{
      const [x,z,yaw]=path.at(d);
      return [x+Math.cos(yaw)*offset*side,z-Math.sin(yaw)*offset*side,yaw];
    };
    const curb=width*.5+1.62;
    const verge=pathLine(path.breaks.map(d=>at(d,curb).slice(0,2)));
    pathStrip(T,root,root.name,verge,1.47,(x,z)=>ground(x,z)+.137,stone);
    const k=landmarkKit(T,materials,root,ground);
    for(let d=13;d<path.length-14;d+=23){
      const [x,z]=at(d,curb+2.4),h=4.1+sample(d)*2.1;
      k.tree(x,z,h,chooseTree('street',sample(d+51)),d,-.43,1,'street');
      if(Math.round(d/23)%2===0){
        const [lx,lz,yaw]=at(d+9,curb-1.04);
        k.cyl(lx,2.41,lz,.106,4.82,.106,'#586b67');
        k.box(lx,4.81,lz,.26,.148,.54,'#87948a',yaw+Math.PI/2);
        k.box(lx,4.725,lz,.196,.027,.43,'#eee4bc',yaw+Math.PI/2);
        lightSites.push({x:lx,z:lz,y:ground(lx,lz)+4.725,kind:'path'});
      }
    }
    const [px,pz,az]=at(path.length*(id==='luogang-road-1256891254-0'?.77:.68),curb+.64);
    k.cyl(px,1.31,pz,.116,2.61,.116,'#617470');
    k.box(px,2.33,pz,2.29,.73,.11,'#487795',az);
    k.face(px+.068*Math.sin(az),2.33,pz+.068*Math.cos(az),2.20,.66,
      printBoard({tag:name,title:'骆岗公园  ↑',sub:'经花园大道',color:'#3b6386'}),az,true,384);
    k.finish();
    const [x,z]=path.at(path.length*.5);
    return {x,z,root,radius:path.length*.5+420};
  });
  return {lightSites,update(p){for(const {root,x,z,radius} of rows)root.visible=!p.overview&&near(p,x,z,radius);}};
}

function places(ctx,scene,ground,map,solid){
  const {T,materials}=ctx,benches=[],lightSites=[];
  const rootAt=(name,x,z,yaw)=>{
    const group=new T.Group();group.name=name;group.position.set(x,ground(x,z),z);group.rotation.y=yaw;
    scene.add(group);return group;
  };
  const tower=rootAt('全向信标台',...map.beacon,0);
  const k=landmarkKit(T,materials,tower,()=>0);
  k.cyl(0,.20,0,34,.40,34,'#8d9385');k.cyl(0,.42,0,29,.16,29,'#b3b4a7');
  k.cyl(0,22.5,0,5.9,44.7,5.9,'#d0d4c9');
  for(let arm=0;arm<5;arm++){
    const direction=arm*2*Math.PI/5;
    let prev=null;
    for(let i=0;i<=16;i++){
      const t=i/16,a=direction+1.18*t,r=3.1+Math.pow(t,2.6)*12.6;
      const p=[Math.sin(a)*r,.4+t*53.3,Math.cos(a)*r];
      if(prev){k.rod(...prev,...p,2.68+t*.76,'#e8e9e0');k.ball(...p,2.68+t*.7,2.55,2.68+t*.7,'#e8e9e0');}
      prev=p;
    }
  }
  k.cyl(0,53.7,0,37.0,2.44,37.0,'#e1e3da');k.cyl(0,56.08,0,35.2,3.10,35.2,'#627d82');
  k.cyl(0,58.0,0,37.1,.94,37.1,'#e2e6de');k.cyl(0,58.57,0,32.2,.36,32.2,'#f2eee3');
  for(let i=0;i<36;i++){
    const a=i*Math.PI/18;
    k.box(Math.sin(a)*17.50,56.07,Math.cos(a)*17.50,.17,3.16,.35,'#d3d6d0',a);
    if(i%3===0)k.ball(Math.sin(a)*17.85,54.78,Math.cos(a)*17.85,.49,.16,.49,'#f3dfa2');
  }
  k.finish();solid(...map.beacon,4.72,4.72,8,0,0);

  const yaw=apron.yaw,cs=Math.cos(yaw),sn=Math.sin(yaw);
  const toWorld=(x,z)=>[apron.x+cs*x+sn*z,apron.z-sn*x+cs*z];
  const terminal=new T.Group();terminal.name='原骆岗机场 · 航站楼';scene.add(terminal);
  const shell=landmarkKit(T,materials,terminal,ground),height=11.6;
  const masonry=cityFinish(materials.shape.clone(),'concrete');
  const roof=new T.Mesh(ringMesh(T,map.terminal,[],(x,z)=>ground(x,z)+height),
    new T.MeshStandardMaterial({color:0xc2c5bb,roughness:.78,side:T.DoubleSide}));
  roof.receiveShadow=true;terminal.add(roof);
  for(let i=1;i<map.terminal.length;i++){
    const [x,z]=map.terminal[i-1],[X,Z]=map.terminal[i],length=dist(x,z,X,Z),rot=angle(x,z,X,Z)-Math.PI/2;
    const midX=(x+X)*.5,midZ=(z+Z)*.5;
    shell.finishBox(masonry,midX,height/2,midZ,length+.14,height,.63,'#d7d2be',rot);
    shell.box(midX,10.32,midZ,length+.18,.68,1.25,'#a7a89f',rot);
    shell.box(midX,.46,midZ,length+.18,.79,.82,'#919287',rot);
    const bays=Math.round(length/3.63);
    for(let row=0;row<2;row++)for(let j=0;j<bays;j++){
      const f=(j+.5)/bays,wx=x+(X-x)*f,wz=z+(Z-z)*f,y=2.84+row*4.74;
      shell.box(wx,y,wz,length/bays*.89,3.01,.738,row?'#71878a':'#628185',rot);
      shell.box(wx,y,wz,.087,3.04,.77,'#b6c2b7',rot);
    }
    solid(midX,midZ,length*.50,.34,height,0,rot);
  }
  shell.finish();
  const plaza=rootAt('航站楼 · 门廊与停机坪',apron.x,apron.z,yaw);
  const entrance=landmarkKit(T,materials,plaza,()=>0);
  entrance.finishBox(masonry,0,.075,-4.25,193,.15,59.8,'#b2afa0');
  for(let i=-12;i<=12;i++)entrance.box(i*7.7,.154,-4.25,.025,.010,59.8,'#9b9c90');
  for(let i=0;i<7;i++)entrance.box(0,.156,-27.7+i*7.7,193,.009,.033,'#98998f');
  const recessed=-26.5;
  entrance.box(0,4.5,recessed,33,.70,12.4,'#b7bdb4');
  entrance.box(0,4.86,recessed,34,.15,12.6,'#e1e1d1');
  for(const x of [-15.1,-7.6,7.6,15.1]){
    entrance.cyl(x,2.27,-21.9,.54,4.45,.54,'#afbeb8');
    const [px,pz]=toWorld(x,-21.9);solid(px,pz,.24,.24,4.45);
  }
  entrance.box(0,10.87,-28.5,17.8,.24,2.62,'#b6b6a6');
  entrance.box(0,12.01,-27.67,15.34,2.25,.26,'#d3d0bd');
  entrance.face(0,12.01,-27.525,15.2,2.18,(g,w,h)=>{
    // Public park-era lettering, retaining the game's original opaque backing.
    // The fixed 384×128 canvas is wider on the actual sign than in the texture.
    // Draw in sign-proportional coordinates so neither script is stretched.
    g.fillStyle='#d3d0bd';g.fillRect(0,0,w,h);
    const aspect=(w/h)/(15.2/2.18),side=w*.29/aspect;
    g.save();g.translate(w/2,h*.51);g.scale(aspect,1);
    g.fillStyle='#52605f';g.textAlign='center';g.textBaseline='middle';
    g.font=`700 ${Math.round(h*.80)}px "Noto Sans CJK SC",sans-serif`;
    g.fillText('合',-side,0);g.fillText('肥',side,0);
    g.font=`600 ${Math.round(h*.60)}px Georgia,"Times New Roman",serif`;
    g.fillText('HEFEI',0,0);g.restore();
  },0,false,384);
  entrance.face(0,4.53,-20.27,14,.79,printMarquee({tag:'骆岗公园',title:'合肥城市建设馆',sub:'旧航站楼',color:'#355857'},14/.79),0,true,512);
  for(const x of [-10,-6.6,-3.3,0,3.3,6.6,10])entrance.box(x,4.14,-23,.54,.022,.14,'#eedcaf');
  for(let i=-11;i<=11;i++)if(Math.abs(i)>1)entrance.cyl(i*3.35,.51,-12.2,.18,.91,.18,'#737e79');
  for(const x of [-38,46]){entrance.bench(x,-12.5,3.73);entrance.planter(x,-16,8.4,2.3,x);}
  // Museum doors beneath the portico, aligned to the walk-through trigger.
  entrance.box(0,2.01,-25.1,13.6,4,.34,'#354959');
  for(let i=-3;i<=3;i++){
    entrance.box(i*1.86,1.61,-24.91,1.79,3.08,.08,i?'#627e8a':'#1b3344');
    entrance.box(i*1.86,1.21,-24.858,1.79,.096,.016,'#b4d9dc');
  }
  entrance.face(0,3.55,-24.88,6.8,.74,printMarquee({tag:'展陈',title:'航空科普馆',sub:'模拟候机',color:'#184862'},6.8/.74),0,true,512);
  for(let i=0;i<9;i++)for(const d of [-1,1])entrance.box(d*.19,.184,-6.5-1.94*i,.12,.022,.53,'#f7df92',-d*.78);
  eastHall(T,entrance);entrance.finish();

  const waitingRoot=new T.Group();waitingRoot.name='旧航站楼 · 入馆等候与导览';plaza.add(waitingRoot);
  const addBarrier=(x,z,w,d,h,level=0,rot=0)=>solid(...toWorld(x,z),w,d,h,level,yaw+rot);
  const waiting=landmarkKit(T,materials,waitingRoot,()=>0,addBarrier);
  const stone=cityFinish(materials.shape.clone(),'pavers');
  waiting.finishBox(stone,7.0,.158,-12.89,20.5,.025,10.7,'#b7b5a5');
  tactileStrip(waiting,[[.34,-7.86],[.34,-11.7],[4.22,-13.93],[5.64,-15.34]],.189);
  transitBoard(waiting,waitingRoot,8.62,-13.95,0,{title:'合肥城市建设馆',rows:[['↑','旧航站楼入口'],['←','航空展陈']],color:'#3d5d5b',width:2.12,height:1.43,level:1.68});
  transitBoard(waiting,waitingRoot,-9.92,-14.12,0,{title:'旧停机坪 · 参观导向',rows:[['←','客机展区'],['↑','城市建设馆']],color:'#49615a',width:2.17,height:1.37,level:1.66});
  for(const x of [12.75,18.12]){
    waiting.bench(x,-16.92,2.37);
    const [bx,bz]=toWorld(x,-16.38);benches.push({x:bx,z:bz,yaw});
    waiting.box(x+1.77,.64,-16.68,.43,.88,.48,'#5d736d');
    waiting.box(x+1.77,.91,-16.424,.25,.083,.025,'#3e4d48');
  }
  for(const x of [-4.60,-2.46,2.43,4.56]){
    waiting.cyl(x,.50,-16.82,.091,.79,.091,'#849188');
    waiting.cyl(x,.152,-16.82,.28,.09,.28,'#666d66');
    waiting.cyl(x,.915,-16.82,.12,.08,.12,'#92a197');
  }
  for(const x of [-3.53,3.49])waiting.box(x,.804,-16.82,2.11,.064,.025,'#c89f65');
  waiting.box(16.32,.64,-14.25,1.58,.99,1.07,'#a2a593');
  waiting.box(16.32,1.149,-14.25,1.61,.052,1.10,'#83955d');
  for(let i=0;i<5;i++){
    waiting.shrub(15.71+i*.31,-14.26,.49,.42+sample(i+2)*.19,.92,i%3?'osmanthus':'camphor',70+i,1.16);
  }
  addBarrier(16.32,-14.25,.81,.54,1.17);
  waiting.finish();
  const arrivals=arrivingPeople(ctx,scene,ground,[
    {name:'旧航站楼 · 入馆参观者',waitingName:'旧航站楼 · 看入口导览的游客',points:[[-5.3,-6.3],[-2.9,-10.9],[-.94,-14.03]].map(p=>toWorld(...p)),facing:yaw+Math.PI,wait:4.2,height:()=>.196},
    {name:'旧航站楼 · 入馆参观者',waitingName:'旧航站楼 · 看入口导览的游客',points:[[11.8,-6.3],[10.9,-9.40],[8.61,-12.27]].map(p=>toWorld(...p)),facing:yaw+Math.PI,wait:5.4,height:()=>.196,offset:6.3},
    {name:'旧航站楼 · 等同伴的游客',points:[[16.7,-9.3],[14.07,-12.3],[13.20,-15.18]].map(p=>toWorld(...p)),facing:yaw+.41,wait:7.4,height:()=>.196,offset:3.6},
    {name:'旧航站楼 · 前往航空展区的游客',points:[[1.27,-14.93],[-2.12,-11.50],[-8.82,-11.51]].map(p=>toWorld(...p)),facing:yaw+Math.PI,wait:5.2,height:()=>.196,offset:9.7},
  ],5);

  const control=landmarkKit(T,materials,terminal,ground),tx=7601.1,tz=-128.3;
  control.cyl(tx,14.5,tz,5.5,28,5.5,'#d7d8cb');
  control.cyl(tx,28.3,tz,7.7,3.3,7.7,'#b2b9b3');
  control.cyl(tx,30.7,tz,8.7,2.61,8.7,'#547079');
  control.cyl(tx,32.24,tz,9.28,.62,9.28,'#d8dcd2');
  for(let i=0;i<8;i++){
    const a=i*Math.PI/4;control.box(tx+4.35*Math.sin(a),30.7,tz+4.35*Math.cos(a),.16,2.62,.24,'#bec2be',a);
  }
  control.finish();

  const pockets=landscape.map(([x,z,az,title,sub],i)=>{
    const group=rootAt(title,x,z,az),kit=landmarkKit(T,materials,group,()=>0);
    kit.box(0,.045,0,7.42,.09,5.26,'#b6b8a6');
    kit.bench(1.62,-.85,2.67);kit.planter(1.41,-1.93,3.69,.86,i);
    kit.cyl(-2.10,1.28,-.86,.104,2.44,.104,'#536963');
    kit.box(-2.10,1.67,-.86,1.61,.98,.105,'#536860');
    kit.face(-2.10,1.69,-.798,1.55,.92,printBoard({tag:'骆岗公园',title,sub,color:'#355c56'}),0,false,384);
    kit.box(-2.88,.55,.87,.36,.88,.37,'#657d71');
    const c=Math.cos(az),s=Math.sin(az);
    for(const side of [-1,1]){
      const u=3.59*side;
      kit.cyl(u,1.62,-1.97,.082,3.25,.082,'#5d716b');
      kit.box(u,3.22,-1.80,.23,.10,.43,'#789088');
      kit.box(u,3.166,-1.80,.18,.016,.33,'#e9d89d');
      lightSites.push({x:x+c*u-s*1.80,z:z-s*u-c*1.80,y:group.position.y+3.166,kind:'path'});
    }
    const bx=x+c*1.62-s*.85,bz=z-s*1.62-c*.85;
    benches.push({x:bx,z:bz,yaw:az});solid(bx,bz,1.33,.27,.94,0,az);kit.finish();
    return {group,x,z};
  });
  return {benches,tower,terminal,lightSites,update(x,z,overview,time){
    const range=overview?4200:1920;
    tower.visible=dist(x,z,...map.beacon)<range;
    plaza.visible=terminal.visible=dist(x,z,apron.x,apron.z)<(overview?5500:950);
    waitingRoot.visible=!overview&&dist(x,z,apron.x,apron.z)<205;
    arrivals({x,z,overview:overview||!waitingRoot.visible},time);
    for(const p of pockets)p.group.visible=!overview&&dist(x,z,p.x,p.z)<225;
  }};
}

function kites(ctx,scene,ground,toast){
  const {T,materials}=ctx;
  let flying=false,heading=launch.yaw;
  const stand=new T.Group();stand.name='大草坪 · 风筝架';stand.position.set(launch.x,ground(launch.x,launch.z),launch.z);
  stand.rotation.y=launch.yaw;scene.add(stand);
  const rack=landmarkKit(T,materials,stand,()=>0);
  for(const x of [-.68,.68])rack.box(x,.7,-1.03,.087,1.40,.08,'#796b55');
  rack.box(0,1.24,-1.03,1.53,.072,.24,'#8f7859');
  rack.face(0,.97,-.858,1.46,.43,printBoard({tag:'梦想大草坪',title:'风筝体验',sub:'草坪内放飞',color:'#505f55'}),0,true,256);
  rack.finish();
  const picnic=[[7464,218,2.24],[7436,185,2.57]].map(([x,z,dir],i)=>{
    const family=new T.Group();family.name='草坪上的游客';scene.add(family);
    const mat=landmarkKit(T,materials,family,ground),cloth=i?'#819585':'#d5b182';
    mat.box(x-1.74,.025,z-1.10,2.9,.035,2.66,cloth,.17);
    for(let j=0;j<7;j++)mat.box(x-2.93+j*.39,.046,z-1.10,.015,.007,2.58,'#e0d4b2',.17);
    for(let j=0;j<3;j++){
      mat.cyl(x-1.9+.25*j,.128,z-1.53,.11,.19,.10,'#cdd4b4');
      mat.box(x-1.84+.27*j,.065,z-1.15,.16,.068,.13,'#cf936c');
    }
    mat.box(x-2.36,.194,z-2.29,.48,.37,.36,'#617e71');mat.finish();
    const kiteOwner=actor(ctx,family,i+1),guest=actor(ctx,family,3-i);
    return {x,z,dir,family,kiteOwner,guest};
  });
  const handPosition=new T.Vector3();
  const objects=['#f3ba67','#dc8f7a','#7fabbd'].map((paint,i)=>{
    const root=new T.Group();root.name=i?'游客的风筝':'玩家的风筝';scene.add(root);
    const fabric=new T.BufferGeometry(),triangle=[0,.77,0,-.74,.08,.03,0,-.92,0,.74,.08,.03,0,.06,.17];
    fabric.setAttribute('position',new T.Float32BufferAttribute(triangle,3));fabric.setIndex([0,1,4,1,2,4,2,3,4,3,0,4]);fabric.computeVertexNormals();
    const sail=new T.Mesh(fabric,new T.MeshStandardMaterial({color:paint,side:T.DoubleSide,roughness:.68}));root.add(sail);
    const details=landmarkKit(T,materials,root,()=>0);
    details.rod(0,.77,0,0,-.92,0,.024,'#e9dec2');details.rod(-.74,.08,.029,.74,.08,.029,.024,'#ddd2b1');details.finish();
    const thread=new T.Mesh(materials.unit,new T.MeshBasicMaterial({color:0xbebca6}));scene.add(thread);
    const tails=Array.from({length:12},(_,j)=>{
      const bit=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:j%4===0?0xf1dcb5:paint}));root.add(bit);return bit;
    });
    return {root,thread,tails};
  });
  function updateKite(o,x,z,t,i,visible,direction,hand,lineAnchor){
    const {root,thread,tails}=o;root.visible=thread.visible=visible;
    if(!visible)return;
    const wave=t*1.16+i*1.21,reach=16.6+2.18*Math.cos(wave*.41),side=2.9*Math.sin(wave*.64),dy=7.2+i*.83+1.1*Math.sin(wave);
    const sine=Math.sin(direction),cos=Math.cos(direction),dx=sine*reach+cos*side,dz=cos*reach-sine*side;
    if(hand){x=hand.x;z=hand.z;}
    const y=hand?.y??ground(x,z)+1.27,len=Math.hypot(dx,dz,dy);
    root.position.set(x+dx,y+dy,z+dz);
    root.rotation.set(-.32+.11*Math.cos(wave),direction+Math.PI+.19*Math.sin(wave*.41),.26*Math.cos(wave*.59));
    if(lineAnchor){
      const dx=root.position.x-lineAnchor.x,dy=root.position.y-lineAnchor.y,dz=root.position.z-lineAnchor.z,len=Math.hypot(dx,dz,dy);
      thread.position.set(lineAnchor.x+dx*.5,lineAnchor.y+dy*.5,lineAnchor.z+dz*.5);thread.rotation.set(Math.acos(dy/len),Math.atan2(dx,dz),0,'YXZ');thread.scale.set(.013,len,.013);
    }else{
      thread.position.set(x+dx*.5,y+dy*.5,z+dz*.5);thread.rotation.set(Math.acos(dy/len),Math.atan2(dx,dz),0,'YXZ');thread.scale.set(.013,len,.013);
    }
    tails.forEach((bit,j)=>{
      bit.position.set(Math.sin(wave-j*.44)*j*.046,-.95-j*.245,-.09-j*.085);
      bit.rotation.set(.34,0,.37*Math.cos(wave-j*.44));bit.scale.set(.105,.25,.022);
    });
  }
  function prompt(p){
    if(!p.outside||p.overview||p.driving||p.cycling)return '';
    if(flying)return '收回风筝';
    return near(p,launch.x,launch.z,2.50)?'放飞风筝':'';
  }
  function raise(rig){rig.armR.rotation.x=-1.39;rig.forearmR.rotation.x=-.44;rig.armR.rotation.z=.18;}
  return {prompt,get active(){return flying;},use(p){
    if(!prompt(p))return false;
    flying=!flying;
    if(flying)heading=p.cameraYaw;
    toast(flying?'风筝放飞了':'风筝已收回',flying?'可以在草坪上慢慢走，再按互动收线。':'');return true;
  },reset(){flying=false;},update(p,t,rig){
    if(flying&&(!p.outside||p.overview||p.driving||p.cycling||!near(p,launch.x,launch.z,45)))flying=false;
    stand.visible=!p.overview&&near(p,launch.x,launch.z,225);
    if(flying&&rig){raise(rig);rig.forearmR.localToWorld(handPosition.set(0,-.27,.018));}
    updateKite(objects[0],p.x,p.z,t,0,flying,heading,rig?handPosition:null);
    for(const [i,item] of picnic.entries()){
      const {x,z,dir,family,kiteOwner,guest}=item,visible=!p.overview&&near(p,x,z,165);
      family.visible=visible;
      if(visible){
        walk(kiteOwner,t,x,ground(x,z),z,dir,0);raise(kiteOwner.rig);
        walk(guest,t,x-1.45,ground(x-1.45,z-1.3)+.026,z-1.3,dir+.42,0);
        kiteOwner.rig.forearmR.localToWorld(handPosition.set(0,-.27,.018));
      }
      updateKite(objects[i+1],x,z,t,i+1,!p.overview&&near(p,x,z,230),dir,undefined,visible?handPosition:undefined);
    }
  }};
}

function bayLookout(ctx,root,shore,trail,ground,solid){
  const {T,materials}=ctx,group=new T.Group();
  group.name='海棠湾 · 临水观景台与湿地';root.add(group);
  const [wx,wz]=shore.reduce(([x,z],[X,Z])=>[x+X/shore.length,z+Z/shore.length],[0,0]);
  const [entryX,entryZ]=trail.at(trail.locate(7877.6,-294.9,4)??trail.length*.5);
  const yaw=angle(entryX,entryZ,wx,wz),s=Math.sin(yaw),c=Math.cos(yaw);
  const x=entryX+s*6.2,z=entryZ+c*6.2;
  const at=(u,v)=>[x+c*u+s*v,z-s*u+c*v];
  const deck=new T.MeshStandardMaterial({color:0xa99575,roughness:.89,side:T.DoubleSide});
  const paving=new T.MeshStandardMaterial({color:0xa8ab95,roughness:.95,side:T.DoubleSide});
  pathStrip(T,group,'海棠湾 · 观景台接引小径',pathLine([[entryX,entryZ],at(0,-2.2)]),1.26,(X,Z)=>ground(X,Z)+.102,paving);
  pathStrip(T,group,'海棠湾 · 临水木平台',pathLine([at(0,-2.3),at(0,2.7)]),3.85,(X,Z)=>ground(X,Z)+.105,deck);
  const kit=landmarkKit(T,materials,group,ground,solid),rails=landmarkKit(T,materials,group,()=>0);
  for(let i=0;i<=7;i++){
    const [X,Z]=at(i*1.08-3.78,2.61),y=ground(X,Z);
    kit.box(X,.66,Z,.108,1.16,.108,'#64736a',yaw);
    if(i){
      const [A,B]=at(i*1.08-4.86,2.61),Y=ground(A,B);
      for(const h of [.56,1.18])rails.rod(X,y+h,Z,A,Y+h,B,.068,'#68796f');
    }
  }
  const [rx,rz]=at(0,2.62);
  solid(rx,rz,3.83,.092,1.19,0,yaw);
  for(let i=0;i<23;i++){
    const [X,Z]=at(0,i*.22-2.25);
    kit.box(X,.114,Z,7.57,.013,.021,'#7e7059',yaw);
  }
  const [bx,bz]=at(-1.71,-.74);
  kit.bench(bx,bz,2.21,yaw);
  const [lx,lz]=at(3.14,-1.50);
  kit.cyl(lx,1.63,lz,.081,3.26,.098,'#56665e');
  kit.box(lx,3.24,lz,.39,.09,.34,'#ead7a1');
  kit.planter(...at(2.82,1.51),.76,.74,48);
  const contour=pathLine(shore);
  for(let d=4;d<contour.length-4;d+=3.9+sample(d)*2){
    const [X,Z,a]=contour.at(d),offset=.48+sample(d+8)*1.04;
    const u=Math.cos(a)*offset,v=-Math.sin(a)*offset;
    const side=luogangShore(X+u,Z+v,3)>0?1:-1;
    for(let i=0;i<5;i++){
      const p=d*.7+i*11.8,px=X+u*side+(sample(p)-.5)*1.30,pz=Z+v*side+(sample(p+2)-.5)*1.15;
      if(luogangShore(px,pz,3)<.10)continue;
      const h=.52+sample(p+4)*.84,shade=i%2?'#7d8960':'#627b5a';
      kit.leaves(px,h*.42,pz,h*.69,h*.82,a+i*.81);
      if(i%2===0){
        kit.rod(px,.045,pz,px+.12,h,pz+.072,.027,shade);
        kit.ball(px+.12,h,pz+.072,.062,.23,.069,'#a09b72');
      }
    }
  }
  kit.finish();rails.finish();
  const [seatX,seatZ]=at(-1.71,-.17);
  return {group,x,z,yaw,pose:[x,z,yaw],seat:{x:seatX,z:seatZ,yaw},
    lightSite:{x:lx,z:lz,y:ground(lx,lz)+3.19,kind:'path'}};
}

// Independent game kiosk on the same pavement, not an additional metro entry.
function transferLift({T,materials},root,ground,solid,metro){
  const lift=shuttleLanding(metro),{x,z}=lift.door;
  const site=new T.Group();site.name=lift.door.name;root.add(site);
  const k=landmarkKit(T,materials,site,ground);
  const teal='#087779',steel='#a6b7bc',ink='#173544';
  k.box(x-4.38,1.94,z,3.36,4.5,4.76,ink);
  solid(x-4.38,z,1.68,2.38,4.19);
  k.box(x-4.02,4.22,z,4.32,.26,5.15,teal);
  for(const side of [-1,1]){
    k.box(x-2.65,1.38,z+side*.7,.09,2.73,1.36,steel);
    k.box(x-2.61,1.35,z+side*1.71,.17,2.75,.2,teal);
  }
  k.box(x-2.62,1.48,z+1.98,.15,.51,.26,steel);
  k.box(x-2.52,1.45,z+1.98,.05,.14,.14,'#ffbf52');
  k.face(x-2.62,3.42,z,4.56,1.18,printBoard({tag:'游戏专线  ·  非地铁',title:'↓  骆岗 T2 短驳',
    sub:'青海路站外  ·  步行往 1 号线骆岗站 →',color:teal}),Math.PI/2,true,448);
  k.face(x-4.38,2.39,z-2.39,3.16,1.34,printBoard({tag:'站外换乘  ·  游戏专线',title:'T2 短驳',
    sub:'绕至临街一侧乘电梯',color:teal}),Math.PI,true,320);
  k.box(x+2.06,.024,z,9.23,.18,3.67,'#bfbfbb');
  k.box(x+2.06,.125,z,9.23,.021,.22,'#d2af6b');
  k.finish();
  return {...lift,update(p){site.visible=!p.overview&&near(p,x,z,285);}};
}

export function luogangPark(ctx,scene,map,ground,{mapFill,solid,toast,approachRoads,roadDetails,airportLink,metro}){
  const {T,materials}=ctx;
  const surfaces=new Map(),paths=new Map();
  const root=new T.Group();root.name='骆岗公园 · 步道与湿地';scene.add(root);
  const mat=(color)=>new T.MeshStandardMaterial({color,roughness:.91,side:T.DoubleSide});
  const stone=mat(0xb8b4a6),gravel=mat(0xa99b7c),paving=mat(0x777d72),cycle=mat(0x9e6d59);
  for(const [id,[width,type,coordinates]] of Object.entries(shuttleTrails(map))){
    const path=pathLine(coordinates);
    if(path.length<1)continue;
    paths.set(id,path);
    const [x,z]=path.at(path.length/2),key=Math.floor(x/200)+','+Math.floor(z/200);
    if(!surfaces.has(key)){
      const group=new T.Group();root.add(group);surfaces.set(key,{group,x,z,reach:0});
    }
    const cell=surfaces.get(key),skin=type==='service'?paving:type==='cycleway'?cycle:type==='path'?gravel:stone;
    cell.reach=Math.max(cell.reach,dist(cell.x,cell.z,x,z)+path.length/2);
    pathStrip(T,cell.group,'骆岗公园 · '+(type==='service'?'接驳道':type==='cycleway'?'骑行道':'园路'),
      path,width*.5,(a,b)=>ground(a,b)+.104,skin);
  }
  const [first,...ponds]=Object.values(map.water);
  const updateWater=openWater(T,root,{outer:first,islands:[],ponds},ringMesh,{level:luogangWater,name:'骆岗公园 · 环翠湖与海棠湾'});
  const bay=bayLookout(ctx,root,map.water['海棠湾'],paths.get('1466927318'),ground,solid);
  for(const ring of Object.values(map.water))mapFill('lake-water',ring,[]);
  for(const ring of map.park)mapFill('park',ring,[]);
  for(const ring of map.lawn)mapFill('grass',ring,[]);
  map={...map,originalRunway:map.runway,runway:extendedRunway(map.runway)};
  const oldWay=pathLine(map.runway),runwayViews=airportRunway(ctx,root,ground,oldWay);
  const entrance=airportEntrance(ctx,scene,ground,map,airportLink,solid);
  const apronShow=airportApron(ctx,scene,ground,solid),airfield=airportWorld(ctx,scene,ground,map,solid);
  const hangar=airportHangar(ctx,scene,ground,map.hangar,solid);

  const trees=[];
  const gardens=landscape.map(([x,z,_a,title],i)=>{
    const group=new T.Group();group.name=title+' · 行道树与花境';root.add(group);
    const planter=landmarkKit(T,materials,group,ground),trails=[...paths.values()];
    for(let j=0;j<40;j++){
      const n=i*50+j,r=8+64*sample(n*3+4),a=sample(n*3+3)*Math.PI*2;
      const X=x+Math.sin(a)*r,Z=z+Math.cos(a)*r;
      if(!inLuogangPark(X,Z)||luogangShore(X,Z,4)<2.4||dist(bay.x,bay.z,X,Z)<9.2||
         trails.some(path=>path.locate(X,Z,5.3)!==null)||
         (i===2&&Z<22&&Z> -185)||oldWay.locate(X,Z,23.2)!==null)continue;
      const h=4.2+sample(n)*3.8;
      trees.push({x:X,z:Z,h});
      const variant=sample(n+133);
      const kind=i===4&&variant>.76?'plum':chooseTree(i===3||i===4?'shore':'garden',variant);
      planter.tree(X,Z,h,kind,n);
    }
    planter.finish();return {group,x,z};
  });

  const walkers=['372448186','1256872485','1256879727','1256881646','1256879710'].flatMap((id,i)=>{
    const path=paths.get(id);if(!path)return[];
    return Array.from({length:i===0?19:8},(_,j)=>({path,offset:(j+.23)/(i===0?19:8)*path.length,
      speed:.86+sample(i*7+j)*.82,lane:j%2?.68:-.72,person:actor(ctx,root,(i+j)%4)}));
  });
  for(let j=0;j<12;j++){
    const x=7538+j*13.5,z=-29+sample(j*7)*23;
    const path=pathLine([[x,z],[x+13,z+12],[x+21,z+8]]);
    walkers.push({path,offset:sample(j*5)*38,speed:1.06,lane:0,person:actor(ctx,root,j%4)});
  }
  const scenery=places(ctx,scene,ground,map,solid);
  const kite=kites(ctx,scene,ground,toast);
  const approach=parkApproach(ctx,scene,ground,approachRoads,roadDetails,solid);
  const docks=[
    {key:'luogangNorthCycle',name:'梦想大草坪北端共享单车',x:6447.0,z:-970.2,yaw:.82},
    {key:'luogangTerminalCycle',name:'航站楼停机坪共享单车',x:7577.1,z:-15.8,yaw:-1.70},
    {key:'luogangSouthCycle',name:'骆岗公园南入口共享单车',x:8371.5,z:1069.2,yaw:-2.35},
    ...entrance.docks,
  ];
  const stationLift=transferLift(ctx,root,ground,solid,metro);
  const views={
    [stationLift.door.key]:{label:stationLift.door.name,pose:stationLift.pose},
    ...airfield.views,...entrance.views,...runwayViews,
    luogangApron:apronShow.views.luogangApronCZ,...apronShow.views,luogangHangar:hangar.view,
    luogangLawn:{label:'梦想大草坪 · 老跑道北端',pose:[6443,-949,.80]},
    luogangTerminal:{label:'骆岗公园 · 旧航站楼门廊',pose:[7616.49,-43.46,.087+Math.PI]},
    luogangBeacon:{label:'全向信标台 · 塔前广场',pose:[7528,568,-2.09]},
    luogangKites:{label:'梦想大草坪 · 放风筝',pose:[launch.x-1.05,launch.z,2.32]},
    luogangBegonia:{label:'海棠湾 · 湖边步道',pose:bay.pose},
    luogangSouth:{label:'骆岗公园 · 南入口',pose:[8367,1090,-2.34]},
  };
  for(const dock of docks)views[dock.key]={label:dock.name,pose:[dock.x+.92*Math.cos(dock.yaw),dock.z-.92*Math.sin(dock.yaw),dock.yaw]};
  return {views,docks,kite,walkers,map,stationLift,airfield,hangar,airportLink,lightSites:scenery.lightSites.concat(approach.lightSites,bay.lightSite,entrance.lightSites),entrance:[7615.77,-51.7,.087+Math.PI],
    reflections:{water:updateWater,trees},
    blocked:(x,z,vehicle)=>luogangShore(x,z,2)<-.7||airfield.blocked(x,z,vehicle),
    rest:(x,z)=>dist(x,z,bay.seat.x,bay.seat.z)<1.7?bay.seat:scenery.benches.find(b=>dist(x,z,b.x,b.z)<2),
    update(p,t,dark,wet,rig){
      scenery.update(p.x,p.z,p.overview,t);kite.update(p,t,rig);approach.update(p);
      entrance.update(p);apronShow.update(p,t);airfield.update(p,t,dark);hangar.update(p,t,dark);
      root.visible=p.x>5420&&p.x<9510;
      if(!root.visible)return;
      stationLift.update(p);
      bay.group.visible=!p.overview&&near(p,bay.x,bay.z,360);
      for(const cell of surfaces.values())cell.group.visible=near(p,cell.x,cell.z,(p.overview?3000:320)+cell.reach);
      for(const garden of gardens)garden.group.visible=near(p,garden.x,garden.z,p.overview?1950:325);
      updateWater(t,dark,wet);
      for(const row of walkers){
        const {path,offset,speed,lane,person}=row,d=(t*speed+offset)%(2*path.length),reverse=d>path.length;
        const [x,z,yaw]=path.at(reverse?path.length*2-d:d),X=x+Math.cos(yaw)*lane,Z=z-Math.sin(yaw)*lane;
        person.group.visible=!p.overview&&near(p,X,Z,119)&&luogangShore(X,Z,3)>.25;
        if(person.group.visible)walk(person,t,X,ground(X,Z)+.115,Z,yaw+(reverse?Math.PI:0),.50+speed*.085);
      }
    },
  };
}
