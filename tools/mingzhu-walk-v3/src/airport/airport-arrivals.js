import {suitcase,trolleys} from './airport-boarding.js';
import {actor,walk} from '../gameplay/daily-life.js';
import {pathLine} from '../landmarks/parks/feicui-lake.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';

export const arrivalsBounds=[-39.4,-17.78,-20.20,-2.56];
export const arrivalsPassage=[-20.8,-10.61,-19.76,-6.15];
const center=[-30.15,-10.36],half=3.10,radius=1.66,deck=.79;
const [cx,cz]=center;
const pickup=[-29.79,-7.59],service=[-34.34,-14.41];
const conveyorSpeed=1.22,loadingSeconds=2.2;
const ink='#365762',aluminum='#b1bbb7';

function carouselLoop(){
  const points=[[cx-half,cz+radius]];
  for(const side of [1,-1]){
    for(let i=0;i<=24;i++){
      const a=Math.PI*.5-(i/24+(side<0?1:0))*Math.PI;
      points.push([cx+side*half+radius*Math.cos(a),cz+radius*Math.sin(a)]);
    }
  }
  points[points.length-1]=points[0];
  return pathLine(points);
}

function beltSurfaces(v,k,root,loop){
  function ribbon(name,material,a,b){
    const pos=[],uv=[],tri=[],steps=Math.ceil(loop.length/.20);
    for(let i=0;i<=steps;i++){
      const s=loop.length*i/steps,[x,z]=loop.at(s);
      const [px,pz]=loop.at((s+loop.length-.054)%loop.length),[nx,nz]=loop.at((s+.054)%loop.length);
      const yaw=Math.atan2(nx-px,nz-pz),c=Math.cos(yaw),sn=Math.sin(yaw);
      for(const [j,[u,h]] of [a,b].entries()){
        pos.push(x+c*u,h,z-sn*u);uv.push(j,s*.45);
      }
      if(i){const j=i*2;tri.push(j-2,j,j-1,j,j+1,j-1);}
    }
    const mesh=v.mesh(root,v.geometry(pos,tri,uv),material,name);
    mesh.receiveShadow=true;
  }
  const steel=interiorFinish(v.T,'steel',0xabb4af),belt=interiorFinish(v.T,'conveyorRubber',0xa9b1b0);
  ribbon('行李转盘 · 深色金属裙板',steel,[-.76,.06],[-.74,deck-.099]);
  ribbon('行李转盘 · 外挡边',steel,[-.74,deck-.099],[-.63,deck+.065]);
  ribbon('行李转盘 · 磨砂橡胶环带',belt,[-.64,deck],[.64,deck+.13]);
  ribbon('行李转盘 · 内缘护栏',steel,[.60,deck+.13],[.71,deck+.19]);
  ribbon('行李转盘 · 中心嵌板',steel,[.71,deck+.19],[radius+.016,deck+.17]);
  const throat=cx-half-radius;
  k.box(throat+.02,1.14,cz,.78,.77,2.03,'#4b5f65');
  k.finishBox(steel,throat+.04,1.55,cz,.94,.14,2.14,'#adbbb6');
  for(const side of [-1,1])k.finishBox(steel,throat+.12,.89,cz+side*.97,.78,.93,.15,aluminum);
  v.board(k,throat+.51,1.37,cz,1.63,.30,'行李出口','BAGGAGE FEED','转盘 01',ink,Math.PI/2);
  const slats=new v.T.InstancedMesh(v.materials.unit,steel,Math.floor(loop.length/.29));
  slats.name='行李转盘 · 运动搭接带';slats.receiveShadow=true;root.add(slats);
  const pose=new v.T.Object3D(),spacing=loop.length/slats.count;
  return time=>{
    const phase=(time*conveyorSpeed)%spacing;
    for(let i=0;i<slats.count;i++){
      const [x,z,yaw]=loop.at(i*spacing+phase);
      pose.position.set(x,deck+.069,z);pose.rotation.set(0,yaw,0);pose.scale.set(1.21,.018,.017);pose.updateMatrix();
      slats.setMatrixAt(i,pose.matrix);
    }
    slats.instanceMatrix.needsUpdate=true;
  };
}

function terminalHall(v,k,root){
  const terrazzo=interiorFinish(v.T,'terminalTerrazzo'),laminate=interiorFinish(v.T,'laminate');
  const steel=interiorFinish(v.T,'steel'),ceramic=interiorFinish(v.T,'enamel'),lamp=interiorLight(v.T),window=v.glass(0xa5c2c9);
  k.finishBox(terrazzo,-29.73,-.079,-10.16,19.55,.193,15.84,'#c9c8b8');
  k.finishBox(interiorFinish(v.T,'acoustic'),-29.73,4.73,-10.14,19.55,.19,15.90,'#e3e1d2');
  for(const z of [-17.87,-2.43]){
    k.finishBox(ceramic,-29.75,1.504,z,19.7,3.01,.22,'#dadcd1');
    k.finishBox(ceramic,-29.75,4.45,z,19.7,.43,.22,'#dadcd1');
    k.finishBox(steel,-29.75,.096,z,19.75,.19,.37,'#969d91');
    k.finishBox(steel,-29.75,3.045,z,19.72,.098,.43,'#aeb9b3');
    for(let i=0;i<=5;i++)k.box(-39.46+i*3.88,3.64,z,.125,1.28,.35,'#a2afa9');
    for(let i=0;i<5;i++){
      const pane=v.mesh(root,v.materials.panel,window,'到达厅 · 高窗');
      pane.position.set(-37.52+i*3.88,3.64,z);pane.rotation.y=z< -10?0:Math.PI;pane.scale.set(3.80,1.20,1);
    }
  }
  k.finishBox(ceramic,-39.51,2.32,-10.21,.23,4.65,15.59,'#d5d6cb');
  for(const z of [-14.48,-10.2,-5.91]){
    k.finishBox(steel,-29.68,4.52,z,19.1,.16,.22,'#a8b6af');
    for(const x of [-36.75,-30.30,-23.71])k.finishBox(lamp,x,4.39,z,4.55,.04,.14,'#fff2d7');
  }
  k.finishBox(laminate,-34.83,.55,-16.39,4.45,1.09,1.26,'#839990');
  k.finishBox(steel,-34.83,1.09,-16.39,4.59,.104,1.35,'#c7cdc2');
  k.box(-35.40,1.23,-16.59,.51,.27,.094,ink);
  v.board(k,-34.83,2.29,-16.47,4.76,.61,'行李查询','BAGGAGE SERVICES','模拟到达',ink);
  k.bench(-24.29,-3.86,2.83,Math.PI);
  trolleys(k,-22.18,-16.35);
  v.board(k,-22.14,2.07,-16.45,1.84,.49,'行李推车','TROLLEYS','到达服务',ink);
  v.board(k,-21.05,3.44,-8.36,3.9,.45,'返回出发大厅','DEPARTURES','模拟体验',ink,-Math.PI/2);
  k.box(pickup[0],.026,pickup[1]+.24,4.43,.011,.055,'#ba9b61');
  for(let i=-3;i<=3;i++)k.box(pickup[0]+i*.56,.027,pickup[1]+.26,.10,.012,.27,'#bd9e5f');
}

export function airportArrivals(v,obstacles,makePerson){
  const {T}=v,root=new T.Group();root.name='航空模拟 · 行李提取厅';v.root.add(root);
  const k=v.kit(root),loop=carouselLoop();
  terminalHall(v,k,root);
  obstacles.push([cx-half-radius-.72,cz-radius-.72,cx+half+radius+.72,cz+radius+.72],
    [-37.06,-17.05,-32.60,-15.72],[-25.75,-4.15,-22.85,-3.56],[-22.48,-16.68,-21.87,-14.45]);
  const belt=beltSurfaces(v,k,root,loop);
  k.box(pickup[0],3.34,-17.52,5.26,1.44,.146,'#52656a');
  const screen=k.face(pickup[0],3.34,-17.434,5.12,1.35,arrivalBoard('行李提取演示','请在黄线外等候'),0,true,640);
  const cases=['#687d80','#ac7159','#53606d','#7e9681','#886e71','#416872'].map((color,i)=>{
    const group=new T.Group();group.name=i===5?'贴有凭证的托运行李':'转盘 · 旅客行李';root.add(group);
    const shell=new T.Group();group.add(shell);
    const pieces=v.kit(shell);
    suitcase(pieces,0,0,0,color);
    for(const x of [-.117,-.056,.056,.117])pieces.box(x,.274,.109,.010,.39,.013,i%2?'#b07f6f':'#7b9294');
    pieces.box(0,.270,-.102,.294,.381,.020,'#4d5960');
    if(i===0||i===2||i===5){shell.rotation.x=-Math.PI/2;shell.position.y=.116;}
    if(i===5){
      pieces.box(.05,.35,.116,.21,.084,.019,'#e0c17d');
      for(let j=0;j<6;j++)pieces.box(.006+j*.018,.35,.127,.008,.053,.005,'#5f604d');
    }
    group.scale.setScalar(i%3===0?1.31:1.18);return group;
  });
  const put=(bag,distance)=>{
    const [x,z,yaw]=loop.at(distance);
    bag.position.set(x,deck+.072,z);bag.rotation.set(0,yaw+Math.PI/2,.087);
  };
  const ctx={seated:makePerson},clerk=actor(ctx,root,3);
  clerk.group.name='到达行李服务员';
  const travelers=[
    [[-21,-8.26],[-24.34,-7.26],[-27.07,-7.60]],
    [[-21.35,-9.41],[-23.11,-13.36],[-27.28,-13.08],[-31.79,-13.23]],
    [[-22.11,-7.42],[-24.09,-6.15],[-33.67,-6.18],[-34.42,-7.87]],
  ].map((points,i)=>({i,person:actor(ctx,root,i+1),path:pathLine(points)}));
  let current,atPickup=false,last='';
  function update(player,time,bag){
    current=bag;
    root.visible=player.x<-13.8;
    if(!root.visible){atPickup=false;return;}
    const elapsed=bag?.arrivedAt==null?-1:time-bag.arrivedAt-loadingSeconds;
    const d=elapsed<0?0:((elapsed*conveyorSpeed+4.9)%loop.length);
    const [x,z]=loop.at(d);
    const code=bag?.gate.airline.gate??'',tag=bag?.tag??'';
    cases[5].visible=!!bag&&!bag.claimed&&elapsed>=0;
    atPickup=cases[5].visible&&Math.hypot(x-pickup[0],z-pickup[1])<1.60;
    const state=bag?.claimed?'已提取':atPickup?'可以提取':elapsed>=0?'转盘运输中':bag?.arrivedAt!=null?'装入转盘':'等待模拟到达';
    const key=tag+state;
    if(key!==last){screen(arrivalBoard(tag?`${code}　行李牌 ${tag}`:'行李提取演示',tag?state:'请在黄线外等候'));last=key;}
    if(cases[5].visible)put(cases[5],d);
    belt(time);
    for(let i=0;i<5;i++)put(cases[i],(time*conveyorSpeed+i*4.2)%loop.length);
    walk(clerk,time,-34.92,0,-17.20,0,0);
    for(const {i,person,path} of travelers){
      const travel=path.length/1.18,hold=5.7+i*1.8,phase=(time+11*i)%(travel*2+hold);
      const s=Math.max(0,Math.min(travel,phase<travel+hold?phase:2*travel+hold-phase));
      const [x,z,yaw]=path.at(s*1.18),waiting=phase>=travel&&phase<travel+hold;
      const direction=waiting?(i===1?0:Math.PI):yaw+(phase>=travel+hold?Math.PI:0);
      walk(person,time,x,0,z,direction,waiting?0:.65);
      person.group.name=waiting?'转盘旁等候的旅客':'到达厅步行旅客';
      if(waiting){person.rig.head.rotation.x=-.12;person.rig.head.rotation.y=Math.sin(time+i)*.25;}
    }
  }
  return {update,
    nearby(x,z){
      if(Math.hypot(x-pickup[0],z-pickup[1])<1.26)return 'carousel';
      return Math.hypot(x-service[0],z-service[1])<1.26?'help':null;
    },
    prompt(where){return where==='help'?'咨询行李服务':atPickup?'领取行李 '+current.tag:'查看行李转盘';},
    use(where,toast){
      if(where==='carousel'&&atPickup){current.claimed=true;atPickup=false;return toast('已领取行李 '+current.tag,'核对行李牌后，可以返回航站楼大厅。');}
      if(!current)return toast('模拟到达 · 01 转盘','在出发大厅领取登机牌并交运行李，完成起飞体验后返回这里。');
      if(current.claimed)return toast('行李已提取',current.tag+' 已完成。');
      toast('行李牌 '+current.tag,current.arrivedAt==null?'在同一登机口登机，体验起飞后返回到达厅。':'在黄线处等行李经过，提示出现时按 F 提取。');
    },
    get status(){return {atPickup,tag:current?.tag??null,checked:!!current,claimed:!!current?.claimed,
      arrived:current?.arrivedAt!=null,casePosition:root.visible&&cases[5].visible?cases[5].position.toArray():null};},
  };
}

function arrivalBoard(title,status){
  return (g,w,h)=>{
    g.fillStyle='#243b48';g.fillRect(0,0,w,h);g.fillStyle='#e0cc8c';g.fillRect(0,h*.34,w,2);
    g.font=`bold ${Math.round(h*.18)}px sans-serif`;g.fillStyle='#f2ead9';g.fillText('01　行李提取 / BAGGAGE CLAIM',w*.035,h*.24,w*.93);
    g.fillStyle='#e5d89f';g.font=`bold ${Math.round(h*.20)}px sans-serif`;g.fillText(title,w*.036,h*.61,w*.93);
    g.fillStyle='#b9d2cc';g.font=`${Math.round(h*.145)}px sans-serif`;g.fillText(status,w*.037,h*.87,w*.92);
  };
}
