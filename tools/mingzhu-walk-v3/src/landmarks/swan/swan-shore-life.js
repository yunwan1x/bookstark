import {actor,seatActor,walk} from '../../gameplay/daily-life.js';
import {interiorContact,interiorFinish,interiorLight} from '../../buildings/interior-finishes.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';

const mix=(a,b,t)=>a+(b-a)*t;
const routeYaw=(a,b)=>Math.atan2(b[0]-a[0],b[1]-a[1]);
const rainBlue='#41666a',sandRed='#b64733',ink='#385552';

const shoreBridgeBounds={
  // Only these two existing pedestrian structures. A source ID reused for a
  // reshaped or relocated way must not silently create a water exception.
  '1539328526':[-343,-299,-3826,-3795],
  '497885468':[-958,-947,-3673,-3611],
};
const sq=v=>v*v;
const distance=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
const point=(x,z,dx,dz)=>[x+dx,z+dz];

export function swanDeckFooting(features,spanFor,ground,waterY){
  const bridges=[];
  for(const row of features){
    const [kind,id,,type,layer,line]=row,bounds=shoreBridgeBounds[id];
    if(!bounds||kind!=='road'||type!=='footway'||layer!==1||!Array.isArray(line)||line.length<2||
       line.some(([x,z])=>x<bounds[0]||x>bounds[1]||z<bounds[2]||z>bounds[3]))continue;
    const source=spanFor(row);
    if(!source?.length)continue;
    const spans=source.map(({a,b,width})=>{
      const dx=b.x-a.x,dz=b.z-a.z,L2=sq(dx)+sq(dz);
      // Retain the real renderer's square span ends and stay inside the
      // guardrails. This never inserts a new movement surface.
      return {a,b,dx,dz,L2,half:width*.5-.13};
    });
    if(spans.some(({a,b,L2,half})=>!(L2>.0001&&half>.4&&half<1.5)||a.rise<0||b.rise<0||
      !Number.isFinite(a.rise+b.rise)))continue;
    bridges.push({id,bounds,spans});
  }
  return (x,z,level)=>{
    if(!Number.isFinite(level))return null;
    for(const {id,bounds:[west,east,north,south],spans} of bridges){
      if(x<west-1.5||x>east+1.5||z<north-1.5||z>south+1.5)continue;
      for(const {a,b,dx,dz,L2,half} of spans){
        const lx=x-a.x,lz=z-a.z,t=(lx*dx+lz*dz)/L2;
        if(t< -1e-8||t>1+1e-8||sq(lx-t*dx)+sq(lz-t*dz)>sq(half))continue;
        // In the original pedestrian slab the visible top is rise + .03.
        if(Math.abs(level-(a.rise+(b.rise-a.rise)*t))<=.035&&ground(x,z)+level+.03>=waterY+.007)return id;
      }
    }
    return null;
  };
}

export function swanWaterGuard(wet,level,vehicle,footing){
  // Off the existing bridge footprints, ordinary water and unrelated
  // higher roads keep the previous rule. Bikes use the vehicle guard.
  return wet&&(footing!=null?!!vehicle:level<.55);
}

const shelterWays=[
  ['1461774154','footway',true],
  ['1461774152','steps',true],
  ['1461774153','footway',false],
  ['1461774151','footway',true],
];
const shelterBounds=[-861,-818,-3557,-3503];
const same=(a,b)=>distance(a,b)<.02;

export function swanShelterDetour(features,tags){
  const route=[];
  for(const [id,type,reverse] of shelterWays){
    const row=features.find(r=>r[0]==='road'&&r[1]===id&&r[3]===type&&r[4]===0);
    if(!row||tags[id]?.access==='private'||tags[id]?.foot==='no'||row[5].length<2)return null;
    const points=reverse?[...row[5]].reverse():row[5];
    if(points.some(([x,z])=>x<shelterBounds[0]||x>shelterBounds[1]||z<shelterBounds[2]||z>shelterBounds[3])||
      route.length&&!same(route.at(-1),points[0]))return null;
    route.push(...points.slice(route.length?1:0));
  }
  if(!same(route[0],[-859.1,-3535.9])||!same(route.at(-1),[-835.8,-3504.7]))return null;
  const length=route.slice(1).reduce((sum,b,i)=>sum+distance(route[i],b),0);
  if(length<90||length>105)return null;
  return {
    route,length,
    poses:{
      swanShelterStepsWest:{label:'天鹅湖南岸 · 绕行西端（游戏引导）',pose:[...route[0],routeYaw(route[0],route[1])],pitch:.016},
      swanShelterStepsEast:{label:'天鹅湖南岸 · 绕行东端（游戏引导）',pose:[...route.at(-1),routeYaw(route.at(-1),route.at(-2))],pitch:.016},
    },
  };
}

function segmentDistanceSquared(p,a,b){
  const dx=b[0]-a[0],dz=b[1]-a[1],L2=sq(dx)+sq(dz),x=p[0]-a[0],z=p[1]-a[1];
  const t=Math.max(0,Math.min(1,(x*dx+z*dz)/(L2||1)));
  return sq(x-dx*t)+sq(z-dz*t);
}

export function swanShelterSignSites(detour,fixtureClear){
  if(!detour)return [];
  const {route}=detour,signs=[];
  const outsideWalk=p=>route.slice(1).every((q,i)=>segmentDistanceSquared(p,route[i],q)>sq(2.16));
  for(const [side,a,b] of [['西端',route[0],route[1]],['东端',route.at(-1),route.at(-2)]]){
    const yaw=routeYaw(a,b),sin=Math.sin(yaw),cos=Math.cos(yaw);
    let found;
    for(const along of [2.8,3.65,4.55]){
      for(const normal of [2.82,-2.82,3.47,-3.47]){
        const p=point(...a,sin*along+cos*normal,cos*along-sin*normal);
        // Candidate frame, legs, and a walker-sized margin must remain
        // outside the original path and clear of the water and roads.
        if([p,point(...p,.63,0),point(...p,-.63,0),point(...p,0,.63),point(...p,0,-.63)]
          .every(q=>outsideWalk(q)&&fixtureClear(...q))){found=p;break;}
      }
      if(found)break;
    }
    if(found)signs.push({side,found,face:routeYaw(found,a)});
  }
  return signs;
}

function drawSwanShelterSigns(ctx,root,ground,solid,detour,fixtureClear){
  const signs=swanShelterSignSites(detour,fixtureClear);
  if(!signs.length)return;
  const {T,materials}=ctx,kit=landmarkKit(T,materials,root,ground,solid);
  for(const {side,found,face} of signs){
    const [x,z]=found,cs=Math.cos(face),sn=Math.sin(face);
    kit.box(x,1.12,z,.98,.51,.12,ink,face);
    kit.face(x+sn*.066,1.12,z+cs*.066,.91,.45,printBoard({
      tag:'天鹅湖南岸 · '+side,title:'顺原步道绕行',sub:'游戏引导 · 沿现有铺装步道',color:'#385954',
    }),face,true,352);
    for(const u of [-.36,.36]){
      const X=x+cs*u,Z=z-sn*u;
      kit.box(X,.49,Z,.079,.98,.08,'#5a6b65',face);
      kit.solid(X,Z,.045,.045,.99,0,face);
    }
  }
  kit.finish();
}

// Planning the location does not touch physics or create a collider. The
// caller supplies the live world's clearance query and registration once.
export function swanShelterSignInstaller(ctx,root,ground,detour,dry){
  let installed=false;
  return (registerFixture,clear)=>{
    if(installed||!detour)return;
    installed=true;
    drawSwanShelterSigns(ctx,root,ground,registerFixture,detour,(x,z)=>dry(x,z)&&clear(x,z));
  };
}

function wetSand(T,root,ground,points,base){
  const position=[],colors=[],uv=[],index=[];
  const widths=[.06,.77,2.09,4.27,6.70],tones=[.62,.70,.81,.94,1];
  for(const [i,[x,z]] of points.entries()){
    for(const [j,offset] of widths.entries()){
      const Z=z+offset*(1+.13*Math.sin(i*1.93));
      position.push(x,ground(x,Z)+.083,Z);uv.push(x/2.8,Z/2.8);
      colors.push(tones[j],tones[j],tones[j]);
      if(i&&j){const b=i*widths.length+j,a=b-widths.length;index.push(a-1,b-1,a,a,b-1,b);}
    }
  }
  const mesh=new T.BufferGeometry();
  mesh.setAttribute('position',new T.Float32BufferAttribute(position,3));
  mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2));mesh.setIndex(index);mesh.computeVertexNormals();
  const material=base.clone();material.vertexColors=true;material.roughness=.78;
  const shore=new T.Mesh(mesh,material);shore.receiveShadow=true;shore.name='黄金海岸 · 深浅湿沙过渡带';root.add(shore);
}

function tvPlaza(ctx,root,ground,solid,paintShore,{x,z,yaw,width},benches,lights){
  const {T,materials}=ctx;
  const group=new T.Group();group.name='广电新中心 · 湖侧公共入口';
  group.position.set(x,ground(x,z),z);group.rotation.y=yaw;root.add(group);
  const cs=Math.cos(yaw),sn=Math.sin(yaw),at=(u,v)=>[x+cs*u+sn*v,z-sn*u+cs*v];
  const plaza=[[-35,.11],[24,.11],[29,11.9],[20,32.8],[-28,34.7],[-39,19.1],[-35,.11]].map(([u,v])=>at(u,v));
  paintShore(T,root,ground,'stone',[plaza],.113).name='广电新中心 · 湖侧花岗岩前场';
  const canopy=landmarkKit(T,materials,group,()=>0);
  const glass=new T.MeshPhysicalMaterial({color:0x739292,roughness:.18,metalness:.17,transmission:0,
    transparent:true,opacity:.38,depthWrite:false,side:T.DoubleSide});
  const steel=interiorFinish(T,'steel'),granite=interiorFinish(T,'outdoorPavers'),light=interiorLight(T);
  const surround='#5c7473',bronze='#9d8971';
  canopy.finishBox(granite,0,.105,3.92,width+2.3,.21,8.63,'#b9b6a6');
  for(const side of [-1,1])canopy.finishBox(steel,side*(width/2+.75),4.12,4.02,.26,.20,8.47,'#637773');
  canopy.part(materials.unit,glass,0,4.235,3.82,width+1.15,.09,7.72,'#bbd8dc');
  for(const u of [-4.5,-2.24,0,2.24,4.5]){
    canopy.box(u,4.058,3.94,.094,.10,8.08,surround);
    if(Math.abs(u)>4){
      for(const v of [1.14,7.85])canopy.finishBox(steel,u,2.08,v,.22,4.16,.21,'#b0bfbb');
    }
  }
  for(const v of [1.39,3.28,5.17,7.05]){
    canopy.box(0,4.045,v,width+1.10,.075,.054,surround);
    canopy.finishBox(light,0,4.004,v,width+.78,.013,.031,'#fff7e5');
  }
  canopy.finishBox(steel,0,3.92,8.21,width+1.76,.508,.16,'#4b6362');
  canopy.face(0,3.919,8.30,width+1.51,.474,(g,w,h)=>{
    g.fillStyle='#2f4849';g.fillRect(0,0,w,h);g.textBaseline='middle';g.fillStyle='#f8eed7';
    const scale=w*.474/(h*(width+1.51));g.save();g.scale(scale,1);
    g.font=`700 ${Math.round(h*.67)}px sans-serif`;g.fillText('安徽广电中心',w*.09/scale,h*.50,w*.52/scale);
    g.font=`600 ${Math.round(h*.37)}px sans-serif`;g.fillText('ANHUI TV CENTER',w*.57/scale,h*.52,w*.35/scale);g.restore();
  },0,true,1440);
  for(const u of [-4.43,-2.83,-1.38,1.38,2.83,4.43])canopy.box(u,1.96,-.008,.066,3.92,.088,'#748b87');
  for(const u of [-3.62,-2.06,2.06,3.62]){
    canopy.part(materials.unit,glass,u,1.96,-.022,1.49,3.81,.051,'#b9d0d0');
    for(const v of [-.021,.011])canopy.box(u,.94,v,1.46,.062,.019,'#d7d7c5');
  }
  canopy.box(0,3.99,.02,9.15,.11,.14,'#607b7a');
  canopy.box(0,.04,.018,2.74,.043,.22,bronze);
  canopy.box(0,.029,-.82,2.76,.06,1.69,'#405754');
  canopy.finishBox(granite,0,1.46,-1.74,2.79,2.92,.24,'#75817d');
  canopy.finishBox(light,0,3.54,-1.66,2.68,.019,.081,'#ffedd2');
  canopy.finish();

  const furnishing=landmarkKit(T,materials,root,ground,solid),rubber=interiorContact(T);
  for(const u of [-14.3,13.0]){
    const [a,b]=at(u,12.6),[bx,bz]=at(u,17.0);
    furnishing.finishBox(granite,a,.31,b,6.3,.59,2.82,'#b7b6a6',yaw);
    furnishing.box(a,.611,b,6.03,.062,2.54,'#655e49',yaw);
    furnishing.solid(a,b,3.13,1.44,.62);
    for(let i=0;i<7;i++){
      const [px,pz]=at(u-2.49+i*.79,12.6+.65*Math.sin(i*1.5));
      furnishing.leaves(px,.89,pz,.74,.69,i*1.22);
      furnishing.ball(px,.86,pz,.73,.48,.72,i%3?'#74825a':'#69784f');
    }
    const [tx,tz]=at(u,12.58);furnishing.tree(tx,tz,6.6,'camphor',u*.9,.65,.92,'pit');
    furnishing.bench(bx,bz,2.55,yaw);benches.push({key:'swanTV',x:bx+sn*.59,z:bz+cs*.59,yaw});
    const [lx,lz]=at(u,24.3);
    furnishing.cyl(lx,2.49,lz,.109,4.92,.109,'#5b6b66');
    furnishing.finishBox(light,lx,4.88,lz,.40,.07,.33,'#f3e3c4',yaw);
    lights.push({x:lx,z:lz,y:ground(lx,lz)+4.83,kind:'path'});
  }
  for(const u of [-3.4,-1.72,1.72,3.4]){
    const [p,q]=at(u,10.26);furnishing.cyl(p,.384,q,.14,.75,.14,'#848d84');
    furnishing.cyl(p,.623,q,.148,.067,.148,'#d7c49a');furnishing.solid(p,q,.11,.11,.78);
  }
  const [px,pz]=at(-8.82,16.1);
  furnishing.plant(rubber,px,.121,pz,1.76,1.22,1,'#ffffff',yaw,-Math.PI/2);
  furnishing.box(px,1.20,pz,1.56,2.37,.198,'#445b50',yaw);
  furnishing.face(px+sn*.104,1.73,pz+cs*.104,1.45,1.07,printBoard({tag:'安徽广电新中心',title:'模拟展厅',sub:'游戏场景 · 非实地导览',color:'#355b57'}),yaw,true,288);
  furnishing.solid(px,pz,.83,.18,2.38);furnishing.finish();
  const promenade=[at(-18,22.8),at(-4.5,22.3),at(0,14.2),at(0,8.9)];
  return {at,promenade};
}

function beachStop(k,x,z,main){
  const angle=Math.PI;
  for(const dx of [-.59,.59]){
    k.box(x+dx,.93,z,.069,1.86,.068,'#758671');
    k.box(x+dx,.082,z,.225,.13,.224,'#969784');
  }
  k.box(x,1.48,z,1.42,.746,.10,'#315b58');
  k.face(x,1.482,z+.054,1.35,.682,printBoard({tag:'天鹅湖公园',title:main?'岸边救生点':'岸边安全',
    sub:'深水勿近 · 留意现场提示',color:main?'#98543c':'#435e57'}),0,true,288);
  k.face(x,1.482,z-.054,1.35,.682,printBoard({tag:'黄金海岸',title:'深水勿近',sub:'南岸沙滩',color:'#875346'}),angle,true,288);
  k.solid(x,z,.77,.18,1.86);
}

export function swanShoreLife(ctx,parent,ground,solid,{water,beach,entrance,paintShore,sandBase}){
  const {T,materials}=ctx,root=new T.Group();root.name='天鹅湖 · 岸边设施与活动';parent.add(root);
  const beachRoot=new T.Group();beachRoot.name='黄金海岸 · 救生与亲子活动';root.add(beachRoot);
  const west=new T.Group();west.name='天鹅湖 · 西岸退台和座凳';root.add(west);
  const lights=[],benches=[],scenes=[];
  const tv=tvPlaza(ctx,root,ground,solid,paintShore,entrance,benches,lights);
  wetSand(T,beachRoot,ground,beach,sandBase);
  const beachKit=landmarkKit(T,materials,beachRoot,ground,solid),westKit=landmarkKit(T,materials,west,ground,solid);
  const stone=interiorFinish(T,'outdoorPavers'),wood=interiorFinish(T,'wood');
  const ringGeo=new T.TorusGeometry(.223,.048,8,28);
  const canopyGeo=new T.CylinderGeometry(.024,1.29,.38,12);
  for(const [i,x] of [-216,-117,54,150,263].entries()){
    const j=beach.findIndex(([X])=>X>=x);
    const [a,b]=[beach[j-1],beach[j]],bz=mix(a[1],b[1],(x-a[0])/(b[0]-a[0]));
    const main=i===1||i===3,z=bz+7.13;
    beachStop(beachKit,x,z,main);
    if(main){
      beachKit.cyl(x-.98,.87,z-.01,.091,1.72,.091,sandRed);
      beachKit.part(ringGeo,materials.shape,x-.98,1.18,z+.084,1,1,1,'#f07a4c');
      for(const a of [0,Math.PI*.5,Math.PI,Math.PI*1.5])beachKit.box(x-.98+.224*Math.cos(a),1.18+.224*Math.sin(a),z+.13,.074,.093,.033,'#f6e7c5',0,0,a);
      beachKit.rod(x-.75,.16,z-.28,x-.75,1.63,z-.28,.034,'#e9b294');
      beachKit.solid(x-.98,z,.13,.16,1.73);
      const a=x-2.60,b=z+.11;
      beachKit.finishBox(wood,a,.62,b,.92,.90,.87,'#a18d72');
      beachKit.box(a,1.11,b,1.13,.112,.98,'#f0dbc1');
      for(const [u,v] of [[-.43,-.38],[-.43,.38],[.43,-.38],[.43,.38]])beachKit.box(a+u,.226,b+v,.072,.417,.071,'#6e7771');
      for(const v of [-.40,.40])beachKit.box(a,.73,b+v,.95,.052,.06,'#6e7871');
      beachKit.cyl(a,1.78,b,.066,3.55,.066,'#737973');
      beachKit.cyl(a,3.57,b,.18,.09,.18,sandRed);
      beachKit.part(canopyGeo,materials.shape,a,3.356,b,1,1,1,'#b86850');
      beachKit.cyl(a,3.171,b,2.54,.035,2.54,'#dec0a0');
      beachKit.solid(a,b,.51,.49,3.60);
    }
  }
  for(const [x,z] of [[-100.2,-3341.58],[-102.39,-3341.62],[95.3,-3338.73]]){
    beachKit.cyl(x,.10,z,.236,.188,.193,'#abc6a5');
    beachKit.cyl(x,.204,z,.251,.031,.216,'#789e86');
    beachKit.rod(x+.24,.021,z+.31,x+.56,.078,z+.38,.050,'#d89a53');
    for(let n=0;n<3;n++)beachKit.cyl(x-.25+n*.134,.068+n*.019,z+.36-n*.071,.093,.13+n*.039,.102,'#c6ab80');
  }
  beachKit.finish();

  const westPlaza=[[-1102,-3804],[-1089,-3783],[-1076,-3774],[-1047,-3772],[-1029,-3777],
    [-1024,-3794],[-1040,-3811],[-1072,-3817],[-1102,-3804]];
  paintShore(T,west,ground,'stone',[westPlaza],.098).name='西岸观景台 · 台地广场铺装';
  const terraces=[-3787.17,-3784.02,-3780.87].map((z,i)=>({x:-1054.3,z,level:.31+i*.286,width:22+i*2.6,depth:3.22}));
  for(const {z,level:height,width:span,depth} of terraces){
    westKit.finishBox(stone,-1054.3,height/2,z,span,height,depth,'#b5b7a7');
    westKit.finishBox(wood,-1054.3,height+.041,z+.31,span-.43,.075,1.46,'#8b765e');
    for(const s of [-1,1])westKit.box(-1054.3+s*(span*.5-.05),height*.57,z,.065,height*.98,3.21,'#a9ad9f');
  }
  function terraceRise(x,z){
    const tier=terraces.findLast(row=>Math.abs(x-row.x)<=row.width/2&&Math.abs(z-row.z)<=row.depth/2);
    if(!tier)return null;
    const onSlats=Math.abs(x-tier.x)<(tier.width-.43)/2&&Math.abs(z-tier.z-.31)<.73;
    return tier.level+(onSlats?.079:0);
  }
  for(const x of [-1081.5,-1029.3]){
    const z=-3793.9;westKit.bench(x,z,2.20);benches.push({key:'swanWest',x,z:z+.59,yaw:0});
    westKit.cyl(x,2.34,z-2.3,.103,4.67,.100,'#516963');
    westKit.box(x,4.60,z-2.3,.459,.112,.239,'#f1e4c4');
    lights.push({x,z:z-2.3,y:ground(x,z-2.3)+4.535,kind:'path'});
  }
  westKit.box(-1075,1.08,-3801.5,1.48,2.15,.124,'#42625a');
  westKit.face(-1075,1.56,-3801.43,1.37,.81,printBoard({tag:'天鹅湖公园',title:'西岸观景台',sub:'沿湖步道　·　观景座席',color:'#375f57'}),0,true,320);
  westKit.solid(-1075,-3801.5,.77,.12,2.17);
  westKit.finish();

  const north=landmarkKit(T,materials,root,ground,solid);
  north.bench(-61.65,-4014.35,2.22);benches.push({key:'swanNorth',x:-61.65,z:-4013.76,yaw:0});
  north.bench(-46.70,-4018.1,2.20);benches.push({key:'swanNorth',x:-46.70,z:-4017.51,yaw:0});
  north.box(-57.4,1.12,-4017.83,1.95,2.21,.164,ink);
  north.face(-57.4,1.47,-4017.74,1.86,.84,printBoard({tag:'天鹅湖 · 北岸',title:'对岸是广电新中心',sub:'← 大剧院　　市民广场 ↑',color:'#39655b'}),0,true,352);
  north.solid(-57.4,-4017.83,1.02,.13,2.23);north.finish();

  function groupAt(center,rows){
    const group=new T.Group();group.name='湖边活动';root.add(group);
    const visitors=rows.map((row,i)=>{
      const {kind,child=false}=row,person=actor(ctx,group,i,child);
      person.group.name=row.name;
      if(child)person.group.scale.setScalar(.66);
      if(kind==='photo'){
        const phone=new T.Mesh(materials.unit,new T.MeshStandardMaterial({color:0x303f3d,roughness:.38}));
        phone.scale.set(.081,.135,.020);phone.position.fromArray(person.rig.palms[1]);phone.rotation.x=-.37;person.rig.forearmR.add(phone);
      }
      if(kind==='patrol'){
        const vest=landmarkKit(T,materials,person.rig.torso,()=>0);
        for(const x of [-.089,.089])vest.box(x,.30,.142,.048,.37,.025,'#e79a52');
        vest.box(0,.208,.15,.228,.052,.026,'#e8c68c');vest.finish();
      }
      return {...row,person};
    });
    scenes.push({center,group,visitors});
  }
  groupAt([-106,-3339],[
    {name:'黄金海岸 · 玩沙的孩子',point:[-101.3,-3342.41],yaw:-1.61,kind:'sand',child:true},
    {name:'黄金海岸 · 陪孩子的家长',point:[-102.7,-3342.11],yaw:1.71,kind:'watch'},
    {name:'黄金海岸 · 巡护员',point:[-116.04,-3341.01],toward:[-110.6,-3341.86],kind:'patrol',pace:.81},
    {name:'黄金海岸 · 亲子散步',point:[-123,-3329.6],toward:[-89.5,-3329.4],kind:'walk',pace:.89},
    {name:'黄金海岸 · 亲子散步的孩子',point:[-123.42,-3328.97],toward:[-89.92,-3328.77],kind:'walk',child:true,pace:.89},
  ]);
  groupAt([-1063,-3790],[
    {name:'西岸观景台 · 坐着看湖',point:[-1057.2,-3780.43],yaw:0,kind:'sit',seat:terraceRise(-1057.2,-3780.43)},
    {name:'西岸观景台 · 举起手机拍照',point:[-1073.84,-3785.06],yaw:1.04,kind:'photo'},
    {name:'西岸观景台 · 环湖散步',point:[-1085.9,-3793],toward:[-1034.6,-3798.7],kind:'walk',pace:.94},
  ]);
  groupAt([-55,-4014],[
    {name:'北岸 · 留影游客',point:[-50.01,-4013.47],yaw:3.08,kind:'photo'},
    {name:'北岸 · 步道访客',point:[-70.6,-4019.1],toward:[-34.9,-4022.3],kind:'walk',pace:.86},
  ]);
  groupAt(tv.at(0,12),[
    {name:'广电入口 · 前往接待区',point:tv.promenade[0],toward:tv.promenade[1],kind:'walk',pace:1.08},
    {name:'广电入口 · 来访观众',point:tv.promenade[2],toward:tv.promenade[3],kind:'walk',pace:.88},
    {name:'广电入口 · 读导览的访客',point:tv.at(-8.8,17.36),yaw:entrance.yaw+Math.PI,kind:'watch'},
    {name:'广电入口 · 前场休息',point:tv.at(13,17.46),yaw:entrance.yaw,kind:'sit',seat:.623},
  ]);

  function update(x,z,time,dark,overview){
    for(const [i,{center,group,visitors}] of scenes.entries()){
      group.visible=!overview&&Math.hypot(x-center[0],z-center[1])<71;
      if(!group.visible)continue;
      for(const [j,{person,kind,point,toward,yaw,pace=.9,seat=.62}] of visitors.entries()){
        let [px,pz]=point,heading=yaw,active=0;
        if(toward){
          const length=Math.hypot(toward[0]-px,toward[1]-pz),progress=((time*pace+4.1+i*2.2+(kind==='patrol'?0:Math.floor(j/2)*2.70))/length)%2;
          const reverse=progress>=1,f=reverse?2-progress:progress;
          heading=routeYaw(point,toward)+(reverse?Math.PI:0);px=mix(px,toward[0],f);pz=mix(pz,toward[1],f);active=.69;
        }
        person.group.visible=!water(px,pz)&&(i!==0||kind==='patrol'||dark<.87);
        if(!person.group.visible)continue;
        const level=ground(px,pz)+.115;
        if(kind==='sit')seatActor(person,time,px,pz,heading,ground(px,pz)+seat-.054-.878*person.stride);
        else if(kind==='sand'){
          seatActor(person,time,px,pz,heading,level-.420,.76);
          person.rig.head.rotation.x=.29;person.rig.torso.rotation.x=.27;
          person.rig.armR.rotation.x=-.48+.23*Math.sin(time*2.7);person.rig.forearmR.rotation.x=-.68;
        }else{
          walk(person,time,px,level,pz,heading,active);
          if(kind==='photo'){
            person.rig.armR.rotation.x=-.80;
            person.rig.forearmR.rotation.x=-1.02+.06*Math.sin(time*1.4);
            person.rig.head.rotation.x=.08;
          }else if(kind==='watch')person.rig.head.rotation.x=.21;
        }
      }
    }
  }
  return {root,lights,benches,update,terraceRise};
}
