import {equipmentSites} from './street-equipment-sites.js';
import {walk} from '../gameplay/daily-life.js';
import {benchSlats} from '../landmarks/landmark-kit.js';

const streetBenchSlats={
  seat:{count:4,y:.50,z:-.16,step:.105,h:.062,d:.092},
  back:{count:2,y:.70,z:-.18,step:.13,h:.09,d:.05}
};
const signs=[
  ['水岸步道','RIVERSIDE','#456c73','请勿翻越护栏','雨天留意路滑'],['运动补水点','SPORT','#97583b','自带水杯取水','离开时关好水阀'],
  ['校园公告','CAMPUS','#536a63','访客请在门岗登记','共享单车请停入划线区'],['设备检修','SERVICE','#646c70','有电危险','检修请联系物业'],
  ['候车信息','TRANSIT','#336472','在候车线内排队','车辆停稳后上下车'],['今日供应','MARKET','#875b45','新鲜时蔬 · 当日供应','请在摊位前依次选购'],
  ['社区公告','COMMUNITY','#546f5b','请保持消防通道畅通','遛犬请牵绳并清理便溺'],['游园导览','GARDEN','#5a7250','请沿铺装步道游览','爱护花草与公共设施'],
  ['分类投放','RECYCLE','#4e6864','可回收物   其他垃圾','请清空瓶罐再投放']
];
function signAtlas(T){
  const c=document.createElement('canvas');c.width=768;c.height=512;const g=c.getContext('2d');
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  signs.forEach(([title,en,color,first,second],i)=>{
    const x=i%3*256,y=Math.floor(i/3)*160;g.fillStyle=color;g.fillRect(x,y,256,160);
    g.fillStyle='#e6d1a2';g.font='bold 15px sans-serif';g.fillText(en,x+14,y+26);
    g.fillStyle='#f1ede1';g.font='bold 35px sans-serif';g.fillText(title,x+13,y+75,227);
    g.fillRect(x+15,y+88,226,2);g.fillStyle='#eee9d7';g.font='17px sans-serif';
    g.fillText(first,x+15,y+117,223);g.fillText(second,x+15,y+143,223);
  });const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;return tex;
}
function prototype(T,kind,shapes){
  const positions=[],normals=[],colors=[],uv=[],pose=new T.Object3D();
  function part(geometry,color,x,y,z,w,h,d,pitch=0,roll=0,printed=false){
    pose.position.set(x,y,z);pose.rotation.set(pitch,0,roll);pose.scale.set(w,h,d);pose.updateMatrix();
    const geo=geometry.clone().applyMatrix4(pose.matrix),a=geo.attributes,ix=geo.index,tint=new T.Color(color);
    for(let i=0;i<(ix?.count??a.position.count);i++){
      const j=ix?ix.getX(i):i;
      positions.push(a.position.getX(j),a.position.getY(j),a.position.getZ(j));normals.push(a.normal.getX(j),a.normal.getY(j),a.normal.getZ(j));colors.push(tint.r,tint.g,tint.b);
      if(printed)uv.push((kind%3*256+2+a.uv.getX(j)*252)/768,1-(Math.floor(kind/3)*160+2+(1-a.uv.getY(j))*156)/512);
      else uv.push(.995,.011);
    }
    geo.dispose();
  }
  const box=(...args)=>part(shapes.box,...args),cyl=(...args)=>part(shapes.cyl,...args);
  const sign=(x,y,z,w,h)=>part(shapes.panel,'#fff',x,y,z,w,h,1,0,0,true);
  const steel='#596660',oak='#ac8a62',stone='#a09d8e',dark='#3d4947';
  function seat(x,w=1.45){
    for(const dx of [-.35,.35]){
      box(steel,x+dx*w,.245,0,.095,.44,.38);box(steel,x+dx*w,.59,-.15,.061,.75,.062);
      box('#777d74',x+dx*w,.041,0,.17,.064,.39);box(steel,x+dx*w,.655,.13,.043,.27,.055);
      box(dark,x+dx*w,.77,-.013,.059,.046,.30);
    }
    benchSlats((x,y,z,w,h,d,paint)=>box(paint,x,y,z,w,h,d),
      x,0,w,streetBenchSlats,['#937252',oak],[oak]);
  }
  function board(x,w,h,y=1.23){
    box(steel,x,.74,-.10,.084,1.4,.08);box(stone,x,.052,-.10,.26,.102,.26);
    box('#76807a',x,y,-.10,w+.05,h+.05,.09);sign(x,y,-.049,w,h);
    for(const side of [-1,1])for(const rise of [-1,1])box('#c4c7bb',x+side*w*.47,y+rise*h*.447,-.042,.018,.018,.012);
  }
  if(kind===0||kind===7){
    seat(-.33);board(.75,kind===0?.54:.71,.47,1.05);
    if(kind===0){cyl('#727e75',.81,.55,.08,.11,.95,.11);part(shapes.ring,'#cf7a45',.81,1.13,.14,.56,.56,.56);}
    else{box(stone,.83,.18,.08,.70,.29,.47);for(let i=0;i<11;i++)part(shapes.ball,i%2?'#7c915e':'#657a50',.57+i%4*.13,.40+.04*(i%3),.02+Math.floor(i/4)*.12,.23,.26,.21);}
  }else if(kind===1){
    seat(-.34);box('#709088',.83,.65,0,.42,1.16,.38);box(steel,.83,1.26,0,.53,.10,.47);
    cyl('#c0c8bb',.84,1.36,.03,.04,.17,.04);sign(.83,.88,.197,.38,.27);
  }else if(kind===2||kind===6){
    for(const x of [-.76,.76])box(steel,x,.91,0,.09,1.76,.095);
    box(kind===2?'#66716b':'#86775e',0,1.23,0,1.72,.90,.12);sign(0,1.23,.064,1.62,.81);
    box(dark,0,1.72,0,1.91,.07,.36);box(stone,.9,.16,0,.26,.21,.28);
    for(const x of [-.76,.76]){
      box(stone,x,.05,0,.22,.10,.25);box('#b5b7a8',x,1.53,.076,.067,.14,.03);
    }
    box('#b5b7a8',.84,1.21,.07,.025,.16,.068);
  }else if(kind===3){
    box('#859386',0,.62,0,1.31,1.06,.63);box('#646e65',0,.12,0,1.42,.14,.69);
    for(let i=0;i<6;i++)box(dark,-.31,.43+i*.064,.321,.43,.021,.023);
    box(dark,.15,.68,.325,.016,.91,.016);sign(.39,.83,.327,.41,.27);
    box('#b6bfb1',-.34,.98,.333,.25,.145,.035);box('#334749',-.34,.98,.354,.195,.096,.014);
    for(let i=0;i<3;i++)box(i?'#9c8c61':'#b77e52',-.398+i*.058,.974,.363,.032,.029,.008);
    box(steel,.205,.69,.35,.068,.098,.034);
    for(const x of [-.99,.99]){cyl('#ae9854',x,.40,.02,.095,.66,.095);cyl('#515955',x,.54,.02,.102,.11,.102);}
  }else if(kind===4){
    seat(-.30,1.37);board(.72,.51,.79,1.63);box('#749080',.72,2.09,-.10,.62,.09,.18);
  }else if(kind===5){
    for(const x of [-.51,.51])for(const s of [-1,1])box(oak,x,.65,s*.14,.06,1.19,.06,s*.15);
    box('#775e43',0,.78,.15,1.10,.88,.05);sign(0,.78,.18,1.01,.80);
    for(let i=0;i<2;i++){
      box('#a07b57',.86,.21+i*.27,.01,.47,.23,.43);box('#745c47',.86,.22+i*.27,.23,.20,.042,.014);
      box('#c8ae7e',.86,.327+i*.27,.01,.46,.014,.043);
    }
    for(let i=0;i<6;i++)part(shapes.ball,i%2?'#7c8a58':'#b27858',.73+i%3*.118,.61,.075-Math.floor(i/3)*.16,.105,.092,.106);
  }else{
    for(const [i,x] of [[0,-.34],[1,.34]]){
      box(i?'#668477':'#67757a',x,.60,0,.53,.87,.44);box(dark,x,.95,.22,.36,.12,.016);
      box(i?'#79958a':'#87939b',x,1.011,.22,.40,.026,.037);box('#a3aaa1',x,.26,.241,.14,.035,.093);
      box('#a1afae',x,.72,.224,.20,.034,.010);
    }
    box(steel,0,1.12,0,1.31,.10,.64);box(stone,0,.14,0,1.31,.14,.55);sign(0,.57,.228,.68,.27);
  }
  const geo=new T.BufferGeometry();
  for(const [key,data,n] of [['position',positions,3],['normal',normals,3],['color',colors,3],['uv',uv,2]])geo.setAttribute(key,new T.Float32BufferAttribute(data,n));
  return geo;
}

// Reuse one atlas and one draw for the street names that are close enough to read.
function nearbyPlaques(T,scene,atlas){
  const canvas=document.createElement('canvas');canvas.width=1024;canvas.height=256;
  const ctx=canvas.getContext('2d'),texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
  const geo=new T.BufferGeometry(),pos=new T.Float32BufferAttribute(new Float32Array(16*18),3);
  const uv=new T.Float32BufferAttribute(new Float32Array(16*12),2);
  geo.setAttribute('position',pos);geo.setAttribute('uv',uv);
  const mesh=new T.Mesh(geo,new T.MeshBasicMaterial({map:texture,polygonOffset:true,polygonOffsetFactor:-1}));
  mesh.frustumCulled=false;mesh.visible=false;mesh.name='街道设施 · 附近地名';scene.add(mesh);
  const plates=[[.75,.87,-.043,.51,.095],[.83,.78,.203,.38,.085],[0,1.01,.072,1.58,.16],
    [.39,.73,.335,.40,.085],[.72,1.40,-.042,.50,.11],[0,.53,.188,.99,.15],[0,1.01,.072,1.58,.16],
    [.75,.89,-.043,.70,.12],[0,.46,.236,.67,.078]];
  let lastKey;
  return (items,x,z)=>{
    const near=items.filter(p=>Math.hypot(x-p.x,z-p.z)<36).sort((a,b)=>a.x-b.x||a.z-b.z).slice(0,16);
    const key=near.map(p=>p.x+','+p.z).join('/');if(key===lastKey)return;lastKey=key;
    mesh.visible=near.length>0;if(!near.length)return;
    near.forEach((p,i)=>{
      const [cx,cy,cz,w,h]=plates[p.kind],name=atlas.at(p.x,p.z,0).name.split(/[（(]/)[0];
      const left=(i%4)*256,top=Math.floor(i/4)*64;
      ctx.fillStyle='#e0dfd2';ctx.fillRect(left,top,256,64);ctx.fillStyle='#29413d';ctx.font='600 26px sans-serif';
      ctx.textAlign='center';ctx.fillText(name,left+128,top+42,246);
      const cs=Math.cos(p.yaw),sn=Math.sin(p.yaw);
      const corners=[[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]];
      corners.forEach(([a,b],j)=>{const x=cx+a*w/2;
        pos.setXYZ(i*6+j,p.x+cs*x+sn*cz,p.y+cy+b*h/2,p.z-sn*x+cs*cz);
        uv.setXY(i*6+j,(left+128+a*126)/1024,1-(top+32-b*30)/256);});
    });
    pos.needsUpdate=uv.needsUpdate=texture.needsUpdate=true;geo.setDrawRange(0,near.length*6);
  };
}

function frontageVisitors(scene,ground,person,clear){
  const locations=new WeakMap(),actors=[];
  const uses={2:'查看校园公告的行人',4:'看候车牌的旅客',5:'看街边小摊的行人',6:'查看社区公告的居民',7:'看步道导览的游客'};
  let active=[];
  function point(p,side,front){
    return {x:p.x+p.cos*side+p.sin*front,z:p.z-p.sin*side+p.cos*front};
  }
  function findRoute(site){
    if(locations.has(site))return locations.get(site);
    const p={...site,sin:Math.sin(site.yaw),cos:Math.cos(site.yaw),phase:Math.abs(site.x*.123+site.z*.733)%31};
    for(const front of [1.48,1.92,2.35]){
      if(![-2.7,-1.35,0,1.35,2.7].every(side=>{const q=point(p,side,front);return clear(q.x,q.z);}))continue;
      p.front=front;locations.set(site,p);return p;
    }
    locations.set(site,null);return null;
  }
  function select(rows,x,z,limit){
    const distance=p=>(p.x-x)**2+(p.z-z)**2;
    const candidates=rows.filter(p=>uses[p.kind]&&distance(p)<43**2).sort((a,b)=>distance(a)-distance(b));
    active=[];
    for(const site of candidates){
      if(active.length>=limit)break;
      if(active.some(other=>Math.hypot(other.x-site.x,other.z-site.z)<10))continue;
      const route=findRoute(site);if(route)active.push(route);
    }
  }
  function update(time){
    for(const [i,p] of active.entries()){
      if(!actors[i]){actors[i]=person(i%4);scene.add(actors[i].group);}
      const a=actors[i],cycle=8.6,t=time+p.phase,age=t%cycle,side=Math.floor(t/cycle)%2?-1:1;
      const reading=age>=2.7&&age<5.9;
      const offset=age<2.7?age-2.7:reading?0:age-5.9;
      const turn=reading?Math.min(1,(age-2.7)/.46,(5.9-age)/.46):0;
      const q=point(p,offset*side,p.front),heading=p.yaw+side*Math.PI*.5*(1+turn*turn*(3-2*turn));
      a.group.name=uses[p.kind];a.group.visible=true;
      walk(a,time,q.x,ground(q.x,q.z)+.081,q.z,heading,reading?0:.72);
      if(reading){a.rig.head.rotation.x=.13;a.rig.head.rotation.y=.21*Math.sin(time*.86+p.phase);}
    }
    for(let i=active.length;i<actors.length;i++)actors[i].group.visible=false;
  }
  return {select,update,actors};
}

export function streetEquipment(T,scene,ground,register,atlas,media,person,clear){
  media.streets(equipmentSites);
  const namePlates=nearbyPlaques(T,scene,atlas);
  const visitors=frontageVisitors(scene,ground,person,clear);
  const shapes={box:new T.BoxGeometry(1,1,1),cyl:new T.CylinderGeometry(.5,.5,1,8),panel:new T.PlaneGeometry(1,1),ball:new T.SphereGeometry(.5,8,5),ring:new T.TorusGeometry(.38,.076,6,18)};
  const mat=new T.MeshStandardMaterial({map:signAtlas(T),vertexColors:true,roughness:.82});
  const geometries=signs.map((_,i)=>prototype(T,i,shapes));Object.values(shapes).forEach(g=>g.dispose());
  const groups=new Map(),meshes=[],pose=new T.Object3D(),cell=100;
  for(const [x,z,yaw,kind] of equipmentSites){
    const housing=media.replacements.get(x+','+z);
    if(housing){register(x,z,...housing,0,yaw);continue;}
    const idx=Math.floor(x/cell)+','+Math.floor(z/cell);
    pose.position.set(x,ground(x,z)+.12,z);pose.rotation.y=yaw;pose.updateMatrix();
    const bucket=groups.get(idx)??[];bucket.push({x,z,kind,yaw,y:pose.position.y,matrix:pose.matrix.clone()});groups.set(idx,bucket);
    register(x,z,kind===5?1.13:kind===8?.66:1.19,.30,kind===4?2.13:1.72,0,yaw);
  }
  let lastX=Infinity,lastZ=Infinity,lastRadius=-1;
  return {sites:equipmentSites,meshes,visitors,update(x,z,overview,smooth,time){
    const radius=overview?0:smooth?84:139;
    if(radius===lastRadius&&Math.hypot(x-lastX,z-lastZ)<6){visitors.update(time);return;}
    lastX=x;lastZ=z;lastRadius=radius;const selected=signs.map(()=>[]),nearby=[];
    if(radius)for(let a=Math.floor((x-radius)/cell);a<=Math.floor((x+radius)/cell);a++)for(let b=Math.floor((z-radius)/cell);b<=Math.floor((z+radius)/cell);b++){
      for(const p of groups.get(a+','+b)??[])if(Math.hypot(p.x-x,p.z-z)<radius){selected[p.kind].push(p.matrix);nearby.push(p);}
    }
    namePlates(nearby,x,z);
    visitors.select(nearby,x,z,smooth?3:5);visitors.update(time);
    selected.forEach((list,i)=>{
      let mesh=meshes[i];if(!list.length){if(mesh)mesh.visible=false;return;}
      if(!mesh||mesh.instanceMatrix.count<list.length){
        if(mesh){scene.remove(mesh);mesh.dispose();}mesh=new T.InstancedMesh(geometries[i],mat,Math.max(12,list.length*2));meshes[i]=mesh;
        mesh.name='街旁设施 · '+signs[i][0];mesh.frustumCulled=false;mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
      }
      mesh.visible=true;mesh.count=list.length;list.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.instanceMatrix.needsUpdate=true;
    });
  }};
}
