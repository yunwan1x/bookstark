import {chooseTree} from '../../environment/trees.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {landmarkKit,printBoard,printMarquee} from '../landmark-kit.js';
import {insideRing} from './qingyuan-terrain.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {openWater} from '../../environment/water-surface.js';
import {zooAnimal} from './zoo-animals.js';
import {wildlife,wildlifeBit,wildlifeFull,wildlifeReward} from './zoo-observations.js';
import {zooEntry} from './zoo-entry.js';
import {interiorFinish} from '../../buildings/interior-finishes.js';
import {cityFinish} from '../../rendering/city-surfaces.js';
import {zooParking} from './zoo-parking.js';
import {transitBoard} from '../../transit/transit-frontage.js';

// Enclosures are fitted into the spaces between the surveyed public paths.
const plots=[
  ['356901738',162,1,48,34,3],
  ['1505631981',42,1,31,23,4],
  ['1505631975',252,1,27,22,2],
  ['1505631978',129,1,40,30,6],
  ['1505631986',54,-1,42,30,4],
];
const sin=Math.sin,cos=Math.cos,PI=Math.PI;
const front=6.2;
const metres=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const angle=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const limit=n=>Math.max(0,Math.min(1,n));
const ease=n=>{const f=limit(n);return f*f*(3-2*f);};
const mix=(a,b,t)=>a+(b-a)*t;
const rnd=n=>{const x=sin(n*42.927+.762)*43758.5453;return x-Math.floor(x);};

function space(x,z,yaw){
  const c=cos(yaw),s=sin(yaw);
  return {x,z,yaw,at:(u,v)=>[x+c*u+s*v,z-s*u+c*v],
    offsets:(X,Z)=>[(X-x)*c-(Z-z)*s,(X-x)*s+(Z-z)*c]};
}

function fromPath(path,run,side){
  const [x,z,tangent]=path.at(run);
  return space(x,z,tangent+side*PI/2);
}

function tile(k,basis){
  return (u,y,v,w,h,d,tint,roll=0)=>{
    const [x,z]=basis.at(u,v);
    k.box(x,y,z,w,h,d,tint,basis.yaw,roll);
  };
}

function sign(k,[x,z],yaw,title,sub,tag='合肥野生动物园',width=2.25){
  const frame=space(x,z,yaw),box=tile(k,frame),[X,Z]=frame.at(0,.079);
  for(const u of [-.34,.34])box(u*width,.62,0,.112,1.27,.11,'#514e3d');
  box(0,1.31,0,width+.10,.86,.14,'#425847');
  k.face(X,1.31,Z,width,.80,printBoard({tag,title,sub,color:'#345d4c',accent:'#dbc695'}),yaw,false,384);
}

function grove(k,x,z,height,seed,shoreside=false){
  k.tree(x,z,height,chooseTree(shoreside?'shore':'forest',rnd(seed+37)),seed);
}

function rails(k,fixed,basis,ground,width,depth,id){
  const side=width/2,back=front+depth;
  const height=id==='giraffe'?2.08:id==='panda'?1.56:1.27;
  const bars=id==='giraffe'?[.42,.87,1.30,1.76]:[.38,.70,height-.10];
  const runs=[[-side,front,side,front],[side,front,side,back],[side,back,-side,back],[-side,back,-side,front]];
  for(const [u,v,U,V] of runs){
    const count=Math.ceil(Math.hypot(U-u,V-v)/2.65);
    let previous;
    for(let i=0;i<=count;i++){
      const f=i/count,[x,z]=basis.at(mix(u,U,f),mix(v,V,f)),y=ground(x,z);
      k.box(x,.10,z,.34,.22,.34,'#a2a08c',basis.yaw);
      k.box(x,height*.47,z,.132,height,.15,'#5f6655',basis.yaw);
      k.box(x,height-.004,z,.155,.058,.15,'#848573',basis.yaw);
      if(id==='panda'&&i%2===0)k.box(x,.21,z,.15,.41,.15,'#505448',basis.yaw);
      if(previous)for(const b of bars)fixed.rod(x,y+b,z,previous[0],previous[1]+b,previous[2],b===bars.at(-1)?.082:.042,'#64715b');
      previous=[x,y,z];
    }
  }
}

function shallowPool(T,root,k,ground,site,type){
  const capy=type==='capybara',middle=front+(capy?10.6:13.5),across=capy?6.5:11.5,long=capy?5.1:7.1;
  const rim=Array.from({length:33},(_,i)=>{
    const a=i*PI/16,r=1+.048*cos(a*3);
    return site.at(cos(a)*across*r,middle+sin(a)*long*r);
  });
  const y=Math.max(ground(...site.at(0,middle)),...rim.map(p=>ground(...p)))+.062;
  for(const [i,[x,z]] of rim.slice(0,-1).entries()){
    const height=y-ground(x,z);
    k.ball(x,height*.51-.12,z,1.16+rnd(i+16)*.76,height+.61,.88+rnd(i*3+22)*.60,
      ['#98947e','#aea88e','#8d927f'][i%3],rnd(i+12)*6.28);
    if(i%3===0&&i>5&&i<28)k.leaves(x,height+.35,z,.89,1.38,rnd(i)*3.14);
  }
  const surface=openWater(T,root,{outer:rim},ringMesh,{level:y,name:capy?'水豚 · 浸水池':'火烈鸟 · 浅滩',palette:'wetland'});
  return {surface,y,middle,across,long};
}

function habitat(ctx,root,ground,materials,ways,spec,data){
  const {T}=ctx,[id,run,side,width,depth,count]=spec;
  const frame=fromPath(ways.get(id),run,side),{at,yaw}=frame;
  const group=new T.Group();group.name=data.zone;root.add(group);
  const k=landmarkKit(T,ctx.materials,group,ground),fixed=landmarkKit(T,ctx.materials,group,()=>0),box=tile(k,frame);
  const path=pathLine([at(0,front-.025),at(0,front+depth)]);
  pathStrip(T,group,'展区种植地',path,width/2,(x,z)=>ground(x,z)+.025,materials.turf);
  const deck=pathLine([at(0,.67),at(0,front-.23)]);
  pathStrip(T,group,'观察平台',deck,3.50,(x,z)=>ground(x,z)+.064,materials.pavers);
  rails(k,fixed,frame,ground,width,depth,data.id);
  const middle=front+depth*.52;
  const pond=['capybara','flamingo'].includes(data.id)?shallowPool(T,group,k,ground,frame,data.id):null;
  if(data.id==='giraffe'){
    for(const u of [-2.12,2.12])box(u,2.25,13.6,.24,4.50,.26,'#73654f');
    box(0,4.26,13.58,4.69,.21,.39,'#74664c');
    box(0,3.79,13.58,2.69,.16,.87,'#877355');
    for(let i=0;i<9;i++){
      box((i-4)*.276,3.91,13.70,.08,.37,.94,'#77734d');
      const [x,z]=at((i-4)*.285,13.67);
      k.leaves(x,4.04+.23*rnd(i+58),z,1.02,.86,i*2.373);
    }
  }
  let log;
  if(data.id==='panda'){
    const [a,b]=at(-6.65,14.8),[A,B]=at(4.46,16.02),low=ground(a,b)+.28,high=ground(A,B)+2.30;
    fixed.rod(a,low,b,A,high,B,.63,'#84654d');
    fixed.box(A,high+.011,B,3.10,.22,2.37,'#aa8f66',yaw);
    box(4.46,1.19,16.87,.53,2.38,.62,'#786153');
    box(5.04,2.72,17.02,2.25,.68,1.98,'#806f50');
    log={a,b,A,B,low:low+.30,high:high+.36};
  }
  const shelter=front+depth-3.29;
  box(0,1.55,shelter-1.49,Math.min(10.2,width*.42),3.19,.28,'#a59b81');
  for(const u of [-3.80,3.80])box(u,1.66,shelter,.23,3.34,3.79,'#80745b');
  box(0,3.37,shelter,8.46,.24,4.21,'#776c54',.095);
  if(['zebra','giraffe'].includes(data.id)){
    for(let i=0;i<11;i++){
      box(10.6+sin(i)*1.89,.18,front+depth-6.07+cos(i*.8)*1.24,.38,.37,.49,
        ['#ad9a74','#baa77f','#9c8c6d'][i%3]);
    }
  }
  if(data.id==='panda'){
    for(const u of [-width*.39,width*.39]){
      grove(k,...at(u,23.4),7.4,Math.round(u*23));
      const side=Math.sign(u);
      for(let i=0;i<3;i++){
        const [x,z]=at(u+side*(i%2)*1.43,13.2+i*3.03);
        k.tree(x,z,4.2+1.6*rnd(i+side*295),'bamboo',i+side*51,.019);
      }
    }
  }else{
    for(const u of [-width*.39,width*.39])grove(k,...at(u,front+depth*.74),5.9,Math.round(u*depth),Boolean(pond));
  }
  for(let i=0;i<45;i++){
    const u=(rnd(i*9+353)-.50)*width*.91,v=front+1.1+rnd(i*7+712)*(depth-2.2);
    if(Math.abs(u)<5.5||pond&&Math.abs(u)<pond.across+1.1&&Math.abs(v-pond.middle)<pond.long+1.4)continue;
    const [x,z]=at(u,v);k.leaves(x,.32,z,.96+.41*rnd(i+24),.63,i*1.8);
  }
  sign(k,at(2.67,3.98),yaw+PI,data.zone,data.fact);
  const [bx,bz]=at(-4.92,3.22);k.bench(bx,bz,2.10,yaw);
  const [lx,lz]=at(-3.72,5.65);k.cyl(lx,1.69,lz,.108,3.38,.108,'#555c4f');
  k.box(lx,3.38,lz,.39,.197,.40,'#cdc9a3',yaw);
  k.finish();fixed.finish();
  const animals=Array.from({length:count},(_,i)=>zooAnimal(ctx,group,data.id,i));
  const watchers=[actor(ctx,group,1),actor(ctx,group,3,true)];
  watchers[1].group.scale.setScalar(.68);
  return {...data,...frame,group,width,depth,pond,log,animals,watchers,middle,
    pose:[...at(0,1.06),yaw],light:{x:lx,z:lz,y:ground(lx,lz)+3.38,kind:'path'},bench:{x:bx,z:bz,yaw}};
}

function animation(s,time,index,ground){
  const t=((time+index*5.82+s.order*3.71)%26+26)%26/26;
  const f=ease(t/.33)-ease((t-.70)/.29),active=ease((t-.37)/.075)*(1-ease((t-.63)/.07));
  const moving=t>.025&&t<.34||t>.69&&t<.985;
  if(s.log&&index===0){
    const {a,b,A,B,low,high}=s.log,path=Math.atan2(A-a,B-b)+(t>.69?PI:0);
    return {x:mix(a,A,f),z:mix(b,B,f),y:mix(low,high,f),yaw:path,
      moving,doing:f>.42&&t<.56,gesture:.53};
  }
  const wet=s.id==='capybara'||s.id==='flamingo',depth=wet?s.pond.middle:s.id==='giraffe'?16.21:s.middle;
  const drift=index?(index%2?-1:1)*(wet?1.5+index*.66:3.9+index*2.16):0;
  const end=wet?depth+sin(time*.30+index)*.9*active:depth;
  const begin=wet?depth-s.pond.long-1.4:depth+5.8;
  const u=s.id==='giraffe'?mix(-4.8,0,f):mix(3.52,-1.32,f),v=mix(begin,end,f);
  const [X,Z]=s.at(u+drift+sin(time*.55+index)*active*.30,v);
  const y=ground(X,Z),splash=wet?ease((f-.28)*1.72):0;
  const height=wet?mix(y,s.pond.y-(s.id==='capybara'?.33:.159),splash):y;
  const heading=s.yaw+(s.id==='giraffe'?PI:s.id==='zebra'?-.90:s.id==='capybara'?0:1.08)+((t>.7&&!wet)?PI:0);
  return {x:X,z:Z,y:height+.05,yaw:heading,moving:moving||s.id==='capybara'&&active>.25,doing:active>.59,gesture:active};
}

function guide(map,sites,current){
  return (g,w,h)=>{
    g.fillStyle='#e2e1c4';g.fillRect(0,0,w,h);
    const left=Math.min(...map.ring.map(p=>p[0])),right=Math.max(...map.ring.map(p=>p[0]));
    const north=Math.min(...map.ring.map(p=>p[1])),south=Math.max(...map.ring.map(p=>p[1]));
    const scale=Math.min(w*.65/(right-left),h*.78/(south-north));
    const at=([x,z])=>[w*.061+(x-left)*scale,h*.157+(z-north)*scale];
    function draw(points){g.beginPath();g.moveTo(...at(points[0]));for(const pt of points.slice(1))g.lineTo(...at(pt));}
    draw(map.ring);g.closePath();g.fillStyle='#728769';g.fill();
    g.strokeStyle='#657c5a';g.lineWidth=Math.max(1,w*.003);g.stroke();
    g.strokeStyle='#eadcc0';g.lineWidth=Math.max(1,w*.006);g.lineCap='round';
    for(const [,points] of Object.values(map.walks)){draw(points);g.stroke();}
    g.fillStyle='#334b39';g.font='700 '+Math.round(h*.090)+'px sans-serif';g.fillText('合肥野生动物园',w*.071,h*.121);
    const label=Math.round(h*.055);g.font='600 '+label+'px sans-serif';
    for(const [i,s] of sites.entries()){
      const [x,z]=at(s.pose);g.beginPath();g.arc(x,z,w*.013,0,6.283);g.fillStyle='#3e5b49';g.fill();
      g.fillStyle='#fff2d2';g.fillText(String(i+1),x-w*.006,z+h*.023);
      g.fillStyle='#374d3d';g.fillText((i+1)+'  '+s.zone,w*.70,h*(.27+i*.112),w*.28);
    }
    const [X,Z]=at(map.gates[current].gate);g.fillStyle='#ad7752';g.beginPath();g.arc(X,Z,w*.015,0,6.283);g.fill();
    g.fillStyle='#775b43';g.fillText('当前位置',w*.70,h*.858);
  };
}

function gateScene(ctx,root,ground,def,key,pavers,solid,paintGuide,audio){
  const {T,materials}=ctx,g=new T.Group(),yaw=angle(def.gate,def.toward),area=space(...def.gate,yaw);
  g.name=key==='east'?'合肥野生动物园东门':'合肥野生动物园南门';root.add(g);
  const k=landmarkKit(T,materials,g,ground,solid),box=tile(k,area),label=key==='east'?'东门':'南门';
  const stone=interiorFinish(T,'concrete'),oak=interiorFinish(T,'wood');
  for(const u of [-5.20,5.20]){
    const [x,z]=area.at(u,0);
    k.finishBox(stone,x,1.84,z,1.12,3.65,1.13,u<0?'#a99b7d':'#988b70',yaw);
    box(u,3.74,0,1.36,.24,1.27,'#726e59');
    solid(...area.at(u,0),.54,.56,3.79,0,yaw);
  }
  k.finishBox(oak,area.x,3.80,area.z,11.6,.72,1.12,'#526b57',yaw);
  box(0,4.27,.04,11.96,.19,2.21,'#695f4c');
  const [x,z]=area.at(0,-.571);
  k.face(x,3.82,z,9.85,.56,printMarquee({tag:label,title:'合肥野生动物园',sub:'游园入口',color:'#3d5c4b'},9.85/.56),yaw+PI,false,1024);
  box(5.68,1.51,6.21,3.64,3.01,3.66,'#b5aa91');
  box(5.68,3.08,6.19,4.10,.28,4.38,'#62705c');
  box(5.68,1.77,4.353,2.38,1.13,.095,'#567475');
  solid(...area.at(5.68,6.21),1.81,1.83,3.13,0,yaw);
  const gateWalk=pathLine([area.at(0,-8.7),area.at(0,10.8)]);
  pathStrip(T,g,'动物园入口广场',gateWalk,4.65,(X,Z)=>ground(X,Z)+.068,pavers);
  const base=area.at(-5.82,16.5),desk=space(...base,yaw);
  const deskBox=tile(k,desk);
  for(const u of [-2.27,2.27])for(const v of [-1.41,1.41]){
    deskBox(u,1.28,v,.113,2.56,.13,'#69654d');
    solid(...desk.at(u,v),.065,.07,2.55,0,yaw);
  }
  deskBox(0,2.55,0,5.21,.16,3.57,'#847352',.065);
  deskBox(0,.50,0,3.91,1.0,1.13,'#94896f');
  deskBox(0,.994,0,4.02,.113,1.23,'#aca08c');
  solid(...desk.at(0,0),1.96,.53,1.07,0,yaw);
  const [fx,fz]=desk.at(0,-.563);
  k.face(fx,.68,fz,3.84,.46,printMarquee({tag:'园区',title:'观察服务台',sub:'游客咨询',color:'#42634f'},3.84/.46),yaw+PI,true,512);
  const staff=actor(ctx,g,2);const [sx,sz]=desk.at(.62,.95);
  const [tx,tz]=desk.at(0,-1.61);
  walk(staff,0,sx,ground(sx,sz)+.09,sz,yaw+PI,0);
  sign(k,area.at(-5.07,8.76),yaw+PI,'园路观察','服务台领观察手记 · 可从两个入口进入');
  const [bx,bz]=area.at(6.18,12.1);k.bench(bx,bz,2.56,yaw+PI);
  k.planter(...area.at(4.31,11.61),1.28,1.1,key==='east'?51:63);
  const near=space(...area.at(4.20,18.35),yaw+PI+.15);
  const guideBox=tile(k,near),[gx,gz]=near.at(0,.078);
  guideBox(0,1.36,0,3.44,1.98,.141,'#52664f');
  for(const u of [-1.47,1.47])guideBox(u,.69,0,.111,1.38,.124,'#656b57');
  k.face(gx,1.36,gz,3.33,1.88,paintGuide,near.yaw,false,648);
  k.finish();
  const entry=zooEntry(ctx,g,area,ground,solid,audio,label);
  return {label,area,entry,pose:[...area.at(0,-6.54),yaw],staff,desk:[tx,tz],deskPose:[tx,tz,yaw],bench:{x:bx,z:bz,yaw:yaw+PI}};
}

export function wildlifePark(ctx,scene,map,ground,{mapFill,solid,dispatch,toast,audio,ringRoad,load,glow,makePlate}){
  const {T,materials}=ctx,root=new T.Group();root.name='合肥野生动物园';root.userData.dashuVisibility=true;root.visible=false;scene.add(root);
  const paths=new Map();
  const pavers=shoreMaterial(T,'stone'),turf=shoreMaterial(T,'grass');
  cityFinish(pavers,'pavers');
  pavers.color.setHex(0xc2beb0);turf.color.setHex(0xa8b98e);
  for(const [id,[width,points]] of Object.entries(map.walks)){
    const line=pathLine(points);
    pathStrip(T,root,'合肥野生动物园 · 游览步道',line,width/2,(x,z)=>ground(x,z)+.053,pavers);
    paths.set(id,line);
  }
  const sites=plots.map((s,i)=>habitat(ctx,root,ground,{pavers,turf},paths,s,{...wildlife[i],order:i}));
  const eastern=gateScene(ctx,root,ground,map.gates.east,'east',pavers,solid,guide(map,sites,'east'),audio);
  const southern=gateScene(ctx,root,ground,map.gates.south,'south',pavers,solid,guide(map,sites,'south'),audio);
  const perimeterRoad=pathLine(ringRoad);
  const approaches=[
    {gate:eastern.area,path:pathLine(map.gates.east.apron)},
    {gate:southern.area,path:pathLine(map.gates.south.apron)},
  ];
  const parking=zooParking(ctx,root,ground,solid,mapFill,{load,glow,makePlate});
  for(const [i,{path}] of approaches.entries()){
    const approach=new T.Group(),label=i===0?'东门':'南门';
    approach.name=label+' · 步行到园';
    root.add(approach);
    const signs=landmarkKit(T,materials,approach,ground,solid);
    for(const run of [10.2,path.length*.61]){
      const roadside=fromPath(path,run,1),[x,z]=roadside.at(0,3.9);
      transitBoard(signs,approach,x,z,roadside.yaw+PI/2,{title:label+'步行入口',
        rows:[['↑','检票与游客服务'],['↑','沿园路约 '+Math.round(path.length-run)+' 米']],
        width:1.78,height:1.16,level:1.58,color:'#405d51'});
    }
    signs.finish();
  }
  const views={
    zooEast:{label:'合肥野生动物园 · 东门',pose:eastern.pose},
    zooSouth:{label:'合肥野生动物园 · 南门',pose:southern.pose},
    zooDesk:{label:'动物园 · 动物观察服务台',pose:eastern.deskPose},
    ...parking.views,
  };
  for(const s of sites)views['zoo-'+s.id]={label:'动物园 · '+s.zone,pose:s.pose};
  mapFill('park',map.ring,[]);
  const rest=[eastern.bench,southern.bench,...sites.map(s=>s.bench)],visitors=[];
  for(const [i,id] of ['356901736','356901737','356901738','1505631975','1505631983','1505631986'].entries()){
    const path=paths.get(id);if(!path)continue;
    for(let j=0;j<5;j++){
      const child=(j+i)%7===2,person=actor(ctx,root,(i+j)%4,child);person.group.name='动物园 · 游客';
      if(child)person.group.scale.setScalar(.69);
      visitors.push({person,path,phase:i*11.7+j*46.2,side:j%2?.66:-.66,pace:.84+j*.13});
    }
  }
  const vegetation=landmarkKit(T,materials,root,ground);
  for(let ix=-31;ix<=-25;ix++)for(let iz=-35;iz<=-30;iz++){
    const x0=ix*200,z0=iz*200;
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      const seed=ix*76165+iz*353+31*i+103*j,x=x0+(i+.30+.51*rnd(seed))*20,z=z0+(j+.23+.53*rnd(seed+29))*20;
      if(!insideRing(map.ring,x,z)||parking.contains(x,z)||[map.gates.east,map.gates.south].some(gate=>metres([x,z],gate.gate)<37))continue;
      if([...paths.values()].some(line=>line.locate(x,z,5.75)!==null))continue;
      if(perimeterRoad.locate(x,z,7)!==null)continue;
      if(sites.some(s=>{const [u,v]=s.offsets(x,z);return Math.abs(u)<s.width*.53+5&&v>-2&&v<front+s.depth+7;}))continue;
      grove(vegetation,x,z,4.8+rnd(seed+15)*5.6,seed);
    }
  }
  const countMarks=bits=>wildlife.filter(s=>bits&wildlifeBit(s.id)).length;
  const eligible=p=>p.outside&&!p.overview&&!p.driving&&!p.cycling;
  function nearby(p){
    if(!eligible(p))return null;
    const here=[p.x,p.z],desk=[eastern,southern].find(row=>metres(here,row.desk)<3.15);
    if(desk)return {desk};
    const site=sites.find(s=>metres(here,s.pose)<4.25);
    if(!site)return null;
    const focus=animation(site,p.t,0,ground);
    const aligned=cos(angle(here,[focus.x,focus.z])-p.cameraYaw)>.70;
    return {site,doing:aligned&&focus.doing,aligned};
  }
  function prompt(p){
    const target=nearby(p);if(!target)return null;
    const {zooPass,zooMarks,zooAward}=dispatch().state;
    if(target.desk)return {...target,text:!zooPass?'领取动物观察手记':zooAward?'查看动物观察记录':zooMarks===wildlifeFull?'交回观察手记':'查看观察手记 '+countMarks(zooMarks)+'/5'};
    const {site,doing}=target;
    return {...target,text:zooPass&&!(zooMarks&wildlifeBit(site.id))?doing?'记录'+site.name+' · '+site.action:'观察'+site.name:'查看'+site.name+'展签'};
  }
  function use(target){
    const account=dispatch(),{zooPass,zooMarks,zooAward}=account.state;
    if(target.desk){
      if(!zooPass){
        if(account.wildlife('start')){audio().playDoorChime();toast('领取动物观察手记','在五处观察点看见指定行为，按 F 记录。');}
      }else if(!zooAward&&zooMarks===wildlifeFull){
        if(account.wildlife('submit')){audio().playMissionComplete();toast('动物观察手记已交回','获得 ¥'+wildlifeReward+' · 五种动物的观察记录已保存');}
      }else if(zooAward)toast('动物观察手记已完成','长颈鹿、水豚、小熊猫、火烈鸟、斑马均已收录。');
      else toast('观察手记 · '+countMarks(zooMarks)+'/5',wildlife.filter(s=>!(zooMarks&wildlifeBit(s.id))).map(s=>s.name).join('、'));
      return true;
    }
    const {site,doing,aligned}=target;
    if(zooPass&&!(zooMarks&wildlifeBit(site.id))){
      if(doing&&account.wildlife('observe',site.id)){
        const now=account.state.zooMarks;audio().playCheckpoint();
        toast('已记录 · '+site.name+site.action,now===wildlifeFull?'返回任一入口服务台交回手记':site.fact+' '+countMarks(now)+'/5');
      }else toast(site.zone,(!aligned?'请面向展区。':'等待'+site.name+site.action+'。')+' '+site.fact);
    }else toast(site.zone,site.fact+(zooPass?' · 已收录':'  ·  可在入口服务台领取手记'));
    return true;
  }
  return {views,sites,visitors,paths,mapTrails:Object.values(map.walks).map(([,line])=>line),
    lightSites:sites.map(s=>s.light).concat(eastern.entry.lights,southern.entry.lights),prompt,use,
    rest(x,z){return rest.find(b=>metres([x,z],[b.x,b.z])<1.53);},
    blocked(x,z,level,vehicle){
      if(Math.abs(level)>.63||x< -6050||x> -4875||z< -6870||z> -5842)return false;
      if(vehicle&&insideRing(map.ring,x,z)&&!parking.contains(x,z)&&perimeterRoad.locate(x,z,4.7)===null&&
        !approaches.some(({gate,path})=>gate.offsets(x,z)[1]<-.6&&path.locate(x,z,3.45)!==null))return true;
      return sites.some(s=>{const [u,v]=s.offsets(x,z);return Math.abs(u)<s.width/2+.26&&v>front-.23&&v<front+s.depth+.28;});
    },
    update(p,time,dark,wet,smooth){
      const close=p.x> -6620&&p.x< -4350&&p.z> -7530&&p.z< -5270;
      root.visible=close||p.overview;if(!root.visible)return;
      parking.update(p,time,dark);
      eastern.entry.update(p,time);southern.entry.update(p,time);
      const pos=[p.x,p.z];
      for(const s of sites){
        const d=metres(pos,s.pose),visible=!p.overview&&d<(smooth?116:174);
        s.group.visible=p.overview||d<420;
        if(s.pond&&s.group.visible)s.pond.surface(time,dark,wet);
        for(const [i,animal] of s.animals.entries()){
          animal.root.visible=visible;if(!visible)continue;
          const a=animation(s,time,i,ground);animal.root.position.set(a.x,a.y,a.z);animal.root.rotation.y=a.yaw;
          animal.pose(time+i*.32,a.moving?1:0,a.gesture);
        }
        for(const [i,visitor] of s.watchers.entries()){
          visitor.group.visible=visible&&d<83;if(!visitor.group.visible)continue;
          const [x,z]=s.at(i?-2.18:1.55,4.61+.24*sin(time*.8+i));
          walk(visitor,time,x,ground(x,z)+.09,z,s.yaw+.14*sin(time*.49+i),0);
        }
      }
      for(const {person,path,phase,side,pace} of visitors){
        const span=path.length-8,d=(time*pace+phase)%(span*2),forward=d<span;
        const [x,z,yaw]=path.at(4+(forward?d:span*2-d)),X=x+cos(yaw)*side,Z=z-sin(yaw)*side;
        person.group.visible=!p.overview&&metres(pos,[X,Z])<(smooth?76:112);
        if(person.group.visible)walk(person,time,X,ground(X,Z)+.087,Z,yaw+(forward?0:PI),.74);
      }
    },
  };
}
