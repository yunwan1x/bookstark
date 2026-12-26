import {chooseTree} from '../../environment/trees.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {pathLine,pathStrip} from './feicui-lake.js';
import {landmarkKit,printBoard,printMarquee} from '../landmark-kit.js';
import {ringMesh,shoreMaterial} from '../swan/swan-lake.js';
import {insideRing} from './qingyuan-terrain.js';
import {openWater} from '../../environment/water-surface.js';
import {botanicBounds,botanicGardenAt,botanicWaterAt,dongpuLevel} from './botanic-terrain.js';

const bearing=(x,z,X,Z)=>Math.atan2(X-x,Z-z);
const sample=n=>{const f=Math.sin(n*36.78+.531)*43758.5453;return f-Math.floor(f);};
const fieldKey='mingzhu.botanic.observations.v1';
const themed=[
  ['magnolia','木兰花径','玉兰','花朵通常先于叶片展开。','266506988',72,1],
  ['plum','梅花小径','梅花','五片花瓣沿着短枝疏密分布。','1510203771',842,-1],
  ['lotus','水景园','荷花','荷叶出水挺立，叶面能托住滚动的水珠。','1510203772',162,1],
  ['bonsai','盆景园','罗汉松','通过修剪引枝形成层层展开的枝片。','1510203775',524,-1],
  ['shore','董铺水库 · 湖滨观察点','湖岸水杉','水杉枝叶轻薄，入秋后变成铜红色。','1510203770',390,1],
];

function memory(){
  try{
    const raw=localStorage.getItem(fieldKey);
    const marks=raw?JSON.parse(raw):[];
    return new Set(Array.isArray(marks)?marks.filter(id=>themed.some(row=>row[0]===id)):[]);
  }catch{return new Set();}
}

function groveTree(k,x,z,h,kind,seed){
  const accent={plum:'plum',magnolia:'magnolia',shore:'redwood'};
  const tree=accent[kind]??chooseTree('garden',sample(seed+103));
  k.tree(x,z,tree==='bamboo'?h*.94:h,tree,seed,-.337);
}

function angleAt(path,along,side){
  const [x,z,a]=path.at(along);
  return [x+Math.cos(a)*side,z-Math.sin(a)*side,a];
}

function gardenPlots(paths){
  return themed.map(([id,label,plant,description,way,run,side])=>{
    const path=paths.get(way).path,at=Math.min(path.length-5,run),[x,z]=path.at(at);
    const positions=[];
    for(const length of [6.4,5.45,4.6,7.25,3.8])for(const sign of [side,-side]){
      const p=angleAt(path,at,length*sign);
      if(botanicGardenAt(p[0],p[1])&&!botanicWaterAt(p[0],p[1]))positions.push(p);
    }
    const [X,Z]=positions[0]??angleAt(path,at,3.2);
    return {id,label,plant,description,way,run:at,x,z,target:[X,Z],yaw:bearing(x,z,X,Z)};
  });
}

function gardenSigns(k,x,z,yaw,title,sub,tag='合肥植物园',width=2.44){
  const c=Math.cos(yaw),s=Math.sin(yaw);
  k.box(x,1.39,z,width+.10,.88,.15,'#4f6858',yaw);
  for(const d of [-.39,.39])k.box(x+c*d*width,.68,z-s*d*width,.11,1.36,.12,'#656c5d',yaw);
  k.face(x+s*.081,1.39,z+c*.081,width,.80,printBoard({tag,title,sub,color:'#375d4a'}),yaw,false,416);
}

function flowerPatch(k,area,x,z,id){
  for(let i=0;i<157;i++){
    const a=sample(i*91)*6.283,r=Math.sqrt(sample(i*997))*area;
    const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r*.62;
    if(botanicWaterAt(X,Z))continue;
    if(i%3===0)k.leaves(X,.36,Z,.75,.66,a);
    if(id!=='plum'||i%4!==0)continue;
    const colors=id==='plum'?['#dc9bac','#eac1bd','#bf879c']:['#d8ccae','#f3dfc5','#e8c4ac'];
    k.ball(X,.24+sample(i+55)*.33,Z,.081,.057,.072,colors[i%3],a);
  }
}

function plantExhibit(k,site){
  const [x,z]=site.target;
  const direction=site.yaw;
  if(site.id==='bonsai'){
    k.box(x,.29,z,6.0,.47,3.2,'#a4a18e',direction);
    for(let i=-2;i<=2;i++){
      const X=x+Math.cos(direction)*i*.97,Z=z-Math.sin(direction)*i*.97;
      k.cyl(X,.58,Z,.69,.27,.60,i%2?'#55706d':'#826856');
      const h=1.00+sample(i*7+32)*.58;
      k.tree(X,Z,h,'podocarpus',i*83+478,.76,1.13,'pit');
    }
    return;
  }
  if(site.id==='lotus'){
    const [A,B]=[Math.sin(direction),Math.cos(direction)];
    k.cyl(x,.43,z,2.55,.82,2.55,'#9b9d8b');
    k.cyl(x,.847,z,2.38,.09,2.38,'#507878');
    for(let i=0;i<37;i++){
      const a=i*2.399,r=.95*Math.sqrt(sample(131+i));
      const X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r,h=.96+.39*sample(i+23);
      k.rod(X,.80,Z,X+A*.11,h,Z+B*.11,.027,'#6a8c54');
      k.cyl(X+A*.11,h,Z+B*.11,.30+.15*sample(i),.035,.32,'#5d8354',a,.27);
      if(i%3===0)for(let j=0;j<5;j++)k.ball(X+Math.sin(j*1.26)*.11,h+.18,Z+Math.cos(j*1.26)*.11,.10,.24,.12,
        i%2?'#e1a4ae':'#f1d4cb',a+j*1.26);
    }
    return;
  }
  if(site.id==='shore'){
    const c=Math.cos(direction),s=Math.sin(direction);
    k.tree(x-c*1.87,z+s*1.87,7.2,'redwood',310,-.337);
    for(const sign of [-1,1])for(let i=0;i<4;i++){
      const offset=(2.3+i*.86)*sign,px=x+offset*c+s*.85,pz=z-offset*s+c*.85;
      k.leaves(px,.51,pz,1.04,1.08,direction+i*.62);
    }
    return;
  }
  groveTree(k,x,z,site.id==='magnolia'?6.35:4.9,site.id,216);
  for(let i=0;i<4;i++){
    const a=direction+(i-1.5)*.64;
    const X=x+Math.sin(a)*6.5,Z=z+Math.cos(a)*6.5;
    if(!botanicGardenAt(X,Z)||botanicWaterAt(X,Z))continue;
    groveTree(k,X,Z,4.1+sample(i+62)*2.0,site.id,216+i*33);
  }
  flowerPatch(k,4.05,x,z,site.id);
  for(let i=0;i<7;i++){
    const u=(i-3)*1.03,X=x+Math.cos(direction)*u,Z=z-Math.sin(direction)*u;
    k.ball(X,.082,Z,.72,.27,.51,i%2?'#aaa184':'#96907d');
  }
}

function gateway(k,origin,yaw,name,waypoint,plateColor='#365849'){
  const [x,z]=origin,s=Math.sin(yaw),c=Math.cos(yaw);
  const at=(a,b)=>[x+c*a+s*b,z-s*a+c*b];
  const post=(u,y,v,w,h,d,tint)=>{const [X,Z]=at(u,v);k.box(X,y,Z,w,h,d,tint,yaw);};
  for(const a of [-4.0,4.0]){
    post(a,1.43,0,.52,2.84,.76,'#6e756a');
    post(a,.20,0,.81,.42,1.03,'#a6a294');
  }
  post(0,3.09,0,9.1,.56,1.63,'#454f48');
  post(0,3.56,-.55,9.36,.19,3.1,'#6b7469');
  const [sx,sz]=at(0,.856);
  k.face(sx,3.08,sz,7.25,.78,printMarquee({tag:'合肥园林',title:name,
    sub:waypoint,color:plateColor},7.25/.78),yaw,false,768);
  const [px,pz]=at(5.9,2.65);
  k.box(px,.30,pz,2.32,.52,1.38,'#a2a095',yaw);
  k.bench(...at(-5.7,4.8),2.25,yaw);
  for(const a of [-3.3,3.3]){
    const [X,Z]=at(a,8.1);
    k.planter(X,Z,1.53,1.08,Math.round(X));
  }
  return [x+s*9.5,z+c*9.5,yaw+Math.PI];
}

// Summer planting in the mapped water-garden pond beside the original east footbridge.
// Keep the walking strip, the educational pot and the water surface independent.
function eastPondLotus(k,map,ground){
  const pond=map.ponds?.['95475353'],bridge=map.walks?.['835707271']?.[2];
  if(!pond||bridge?.length!==2)return;
  const [level,ring]=pond,[[x,z],[X,Z]]=bridge[0][0]<bridge[1][0]?bridge:bridge.slice().reverse();
  const span=Math.hypot(X-x,Z-z),cx=(x+X)/2,cz=(z+Z)/2;
  if(span<12||span>22||!insideRing(ring,cx,cz))return;
  const dx=(X-x)/span,dz=(Z-z)/span;
  const floor=(px,pz)=>level-ground(px,pz);
  const wet=(px,pz)=>botanicWaterAt(px,pz)&&floor(px,pz)>.07&&
    [-.62,.62].every(a=>[-.62,.62].every(b=>insideRing(ring,px+a,pz+b)));
  const beds=[[-2.2,9.25,4.10,2.25,21],[1.1,15.8,4.25,3.25,19]];
  for(const [b,[along,south,w,d,count]] of beds.entries())for(let i=0;i<count;i++){
    const a=i*2.399+b*.83,r=Math.sqrt((i+.42)/count),seed=b*81+i;
    const u=along+Math.cos(a)*r*w,v=south+Math.sin(a)*r*d;
    const px=cx+dx*u-dz*v,pz=cz+dz*u+dx*v;
    if(!wet(px,pz))continue;
    const h=.17+sample(seed+112)*.33,leaf=.43+sample(seed+201)*.26,y=floor(px,pz);
    k.cyl(px,y+h*.50,pz,.025,h,.025,'#617859');
    k.cyl(px,y+h,pz,leaf,.027,leaf*.86,['#476c47','#627e4e','#76915e','#527b54'][i%4],a,Math.sin(a)*.105);
    if(i%5!==(b?0:2))continue;
    const fx=px+Math.cos(a)*.46,fz=pz+Math.sin(a)*.46;
    if(!wet(fx,fz))continue;
    const height=.58+sample(seed+94)*.30,top=floor(fx,fz)+height;
    k.cyl(fx,top-height*.50,fz,.025,height,.025,'#70804b');
    const pale=(i+b)%3===0;
    const petals=pale?['#fff3dd','#e9d8cb']:['#efb4ca','#d982a4'];
    for(let j=0;j<5;j++){
      const t=j*2*Math.PI/5+a;
      const A=fx+Math.sin(t)*.105,B=fz+Math.cos(t)*.105;
      k.ball(A,top+.034+(j%2)*.021,B,.091,.135,.245,petals[j%2],t,-.43);
    }
    k.cyl(fx,top+.072,fz,.098,.039,.098,pale?'#d9ad4a':'#e1ae51');
  }
}

// One walk-tested connection, on the same centre lines used to draw the paving.
// The east bridge and the unverified climbs elsewhere do not enter this route.
function southMagnoliaTrail(paths,views,magnolia,ground){
  const forecourt=paths.get('305870540'),grove=paths.get('266506988');
  if(!forecourt||!grove||magnolia?.way!=='266506988'||Math.min(forecourt.width,grove.width)<2.6)return null;
  const gate=views.botanicSouth.pose,[x,z]=forecourt.path.at(forecourt.path.length),[X,Z]=grove.path.at(0);
  const start=forecourt.path.locate(gate[0],gate[1],.08);
  if(start===null||Math.hypot(x-X,z-Z)>.01)return null;
  const spans=[[forecourt.path,start,forecourt.path.length],[grove.path,0,magnolia.run]],points=[];
  for(const [path,a,b] of spans){
    const breaks=path.breaks.filter(run=>run>a+.01&&run<b-.01);
    for(const run of [a,...breaks,b]){
      const [x,z]=path.at(run),last=points.at(-1);
      if(!last||Math.hypot(x-last[0],z-last[1])>.01)points.push([x,z]);
    }
  }
  for(let i=1;i<points.length;i++){
    const [x,z]=points[i-1],dx=points[i][0]-x,dz=points[i][1]-z;
    const length=Math.hypot(dx,dz),steps=Math.ceil(length/.35);
    let y=ground(x,z);
    for(let j=0;j<=steps;j++){
      const f=j/steps,X=x+f*dx,Z=z+f*dz,Y=ground(X,Z);
      if(!Number.isFinite(Y)||Math.abs(Y-y)>.20*length/steps||
        [-.90,0,.90].some(side=>botanicWaterAt(X+side*dz/length,Z-side*dx/length)))return null;
      y=Y;
    }
  }
  return pathLine(points);
}

export function botanicGarden(ctx,scene,map,ground,{mapFill,solid,toast,audio,survey}){
  const {T,materials}=ctx;
  const root=new T.Group();root.name='合肥植物园 · 步道与水面';root.userData.botanicVisibility=true;root.visible=false;scene.add(root);
  const turf=new T.Group();turf.name='合肥植物园 · 展区绿化与设施';turf.userData.botanicVisibility=true;turf.visible=false;scene.add(turf);
  const k=landmarkKit(T,materials,turf,ground,solid);
  const paths=new Map(),wood=shoreMaterial(T,'wood'),stone=shoreMaterial(T,'stone');
  stone.color.setHex(0xbbbaa7);
  for(const [id,[kind,width,pts]] of Object.entries(map.walks)){
    const path=pathLine(pts),bridge=id==='835707271';
    pathStrip(T,root,bridge?'植物园东门人行桥':'植物园步道',path,width*.5, (x,z)=>ground(x,z)+.074,bridge?wood:stone);
    paths.set(id,{path,width,ring:pts,mesh:root.children.at(-1)});
  }
  const south=paths.get('305870540').path,east=paths.get('835707270').path;
  const [sx,sz]=map.gates.south,[ex,ez]=map.gates.east;
  const southYaw=bearing(sx,sz,...south.at(south.length-13));
  const eastYaw=bearing(ex,ez,...east.at(east.length-1));
  const views={
    botanicSouth:{label:'合肥植物园 · 南门与游览服务',pose:gateway(k,[sx,sz],southYaw,'合肥植物园','南门  ·  社岗路方向')},
    botanicEast:{label:'合肥植物园 · 环湖东路入口',pose:gateway(k,[ex,ez],eastYaw,'合肥植物园','东侧入口  ·  湖滨步道','#5b5447')},
  };
  const book=memory(),sites=gardenPlots(paths),rest=[],lightSites=[];
  for(const site of sites){
    const {id,label,x,z,yaw,plant}=site,spot=[x,z,yaw];
    views['botanic-'+id]={label,pose:spot};
    const [X,Z]=site.target,dx=Math.sin(yaw),dz=Math.cos(yaw);
    const bx=x+(X-x)*.55+Math.cos(yaw)*2.12,bz=z+(Z-z)*.55-Math.sin(yaw)*2.12;
    gardenSigns(k,bx,bz,yaw+Math.PI,plant,'植物观察手记  ·  '+label, '合肥植物园',1.52);
    k.bench(X+Math.cos(yaw)*2.52,Z-Math.sin(yaw)*2.52,1.86,yaw+Math.PI);
    rest.push({x:X+Math.cos(yaw)*2.52,z:Z-Math.sin(yaw)*2.52,yaw:yaw+Math.PI});
    plantExhibit(k,site);
    if(id==='shore'){
      const overlook=pathLine([[x,z],[x+dx*4.9,z+dz*4.9]]);
      pathStrip(T,root,'董铺水库 · 木铺观景处',overlook,2.27,(X,Z)=>ground(X,Z)+.125,wood);
      const rail=landmarkKit(T,materials,turf,()=>0);
      const at=u=>[x+dx*4.96+dz*u,z+dz*4.96-dx*u];
      for(let i=-2;i<=2;i++){
        const [a,b]=at(i*1.12);
        k.box(a,.56,b,.144,1.14,.143,'#606952',yaw);
        if(i===2)continue;
        const [A,B]=at((i+1)*1.12),y=ground(a,b),Y=ground(A,B);
        for(const h of [.55,1.02])rail.rod(a,y+h,b,A,Y+h,B,.082,'#667052');
      }
      solid(...at(0),2.27,.125,1.16,0,yaw);
      rail.finish();
    }
    const px=x+dx*2.9-Math.cos(yaw)*1.48,pz=z+dz*2.9+Math.sin(yaw)*1.48;
    k.cyl(px,.59,pz,.61,1.14,.61,'#9b9a8b');
    k.leaves(px,1.09,pz,.88,.71,yaw);
  }
  const [fx,fz]=angleAt(south,south.length-9,-3.75);
  const frameYaw=southYaw;
  gardenSigns(k,fx,fz,frameYaw,'植物观察手记','沿步道收录五种植物', '合肥植物园',2.54);
  const board={x:fx,z:fz};
  const connector=paths.get('835707271').path,rail=landmarkKit(T,materials,turf,()=>0);
  for(const side of [-1,1])for(let s=0;s<=connector.length;s+=1.85){
    const [x,z,yaw]=angleAt(connector,s,side*1.38);
    k.box(x,.46,z,.10,1.07,.10,'#5d655f',yaw);
    if(s+1.85>connector.length+.06)continue;
    const [X,Z]=angleAt(connector,s+1.85,side*1.38);
    const y=ground(x,z),Y=ground(X,Z);
    for(const lift of [.25,.53,.98])rail.rod(x,y+lift,z,X,Y+lift,Z,.055,'#68746b');
  }
  rail.finish();
  for(const [path,count] of [[south,3],[paths.get('266506988').path,8],[paths.get('1510203772').path,6],[paths.get('1510203775').path,8]]){
    for(let i=0;i<count;i++){
      const [x,z,yaw]=angleAt(path,11+(path.length-35)*(i+.5)/count,i%2?3.10:-3.10);
      if(botanicWaterAt(x,z))continue;
      k.box(x,.28,z,.23,.55,.25,'#626d61',yaw);
      k.box(x,2.17,z,.103,4.33,.105,'#5b635a',yaw);
      k.box(x,.086+4.23,z,.47,.24,.36,'#c7b99a',yaw);
      lightSites.push({x,z,y:ground(x,z)+4.32,kind:'path'});
    }
  }
  const reflectionTrees=[];
  for(let ix=-15;ix<=-9;ix++)for(let iz=-57;iz<=-46;iz++){
    const x0=ix*200,z0=iz*200,chunk=new T.Group();chunk.name='植物园 · 苗木与园林地被';
    chunk.userData.botanicVisibility=true;turf.add(chunk);
    const veg=landmarkKit(T,materials,chunk,ground),occupants=[];
    for(let a=0;a<12;a++)for(let b=0;b<12;b++){
      const seed=(ix+16)*10279+(iz+58)*8371+a*89+b*11;
      const x=x0+200*(a+.16+.74*sample(seed))/12,z=z0+200*(b+.17+.69*sample(seed+7))/12;
      if(!botanicGardenAt(x,z)||botanicWaterAt(x,z)||sites.some(s=>Math.hypot(x-s.target[0],z-s.target[1])<11)||
        [...paths.values()].some(r=>r.path.locate(x,z,r.width/2+3.35)!==null))continue;
      const h=3.9+sample(seed+23)*6.4;
      const kind=sample(seed+5)<.32?'shore':'grove';
      groveTree(veg,x,z,h,kind,seed);
      occupants.push([x,z]);
      if(seed%3===0&&reflectionTrees.length<190)reflectionTrees.push({x,z,h});
      for(let i=0;i<4;i++){
        const X=x+(sample(seed+i*13)-.5)*6.5,Z=z+(sample(seed+i*13+13)-.5)*6.5;
        if(botanicWaterAt(X,Z))continue;
        const h=.36+sample(seed+i+13)*.71;
        veg.plant(materials.grass,X,h*.36,Z,1.4*h,h,1,'#a6b17a',i*1.83);
      }
    }
    if(occupants.length){
      veg.finish();chunk.userData.zone=[x0+100,z0+100];
    }else turf.remove(chunk);
  }
  eastPondLotus(k,map,ground);
  k.finish();
  const bankX=map.garden.map(p=>p[0]),bankZ=map.garden.map(p=>p[1]);
  const shoreDetail={bounds:[Math.min(...bankX)-190,Math.min(...bankZ)-220,
    Math.max(...bankX)+220,Math.max(...bankZ)+185],resolution:628};
  const water=openWater(T,root,{outer:map.reservoir},ringMesh,
    {level:dongpuLevel,name:'董铺水库 · 东南岸',palette:'park',shoreDetail});
  const ponds=Object.values(map.ponds).map(([y,ring])=>
    openWater(T,root,{outer:ring},ringMesh,{level:y,name:'合肥植物园 · 池塘',palette:'wetland'}));
  for(const ring of map.greens)mapFill('grass',ring,[]);
  mapFill('park',map.garden,[]);mapFill('lake-water',map.reservoir,[]);
  for(const [,ring] of Object.values(map.ponds))mapFill('lake-water',ring,[]);
  const visitors=[];
  for(const [id,count] of [['305870540',7],['266506988',11],['1510203772',9],['1510203770',5],['1510203775',6]]){
    const {path,width}=paths.get(id);
    for(let i=0;i<count;i++)visitors.push({path,width,i,count,person:actor(ctx,root,i%4)});
  }
  let visible=false,walkTrail;
  function walkingRoute(p,item,clear){
    const forward=item.key==='botanic-magnolia';
    if((!forward&&item.key!=='botanicSouth')||!p.outside||p.overview||p.driving||p.cycling||p.photo||
      Math.abs(p.level??0)>.10||Math.abs(item.coords[3]??0)>.10)return null;
    const end=views[item.key].pose;
    if(Math.hypot(item.coords[0]-end[0],item.coords[1]-end[1])>.08||!botanicBounds(p.x,p.z))return null;
    if(walkTrail===undefined)walkTrail=southMagnoliaTrail(paths,views,sites.find(s=>s.id==='magnolia'),ground);
    if(!walkTrail)return null;
    const run=walkTrail.locate(p.x,p.z,.42);
    if(run===null)return null;
    const stop=forward?walkTrail.length:0,breaks=walkTrail.breaks.filter(s=>forward?s>run+.01&&s<stop-.01:s<run-.01&&s>stop+.01);
    const points=[{x:p.x,z:p.z}];
    for(const distance of [run,...(forward?breaks:breaks.reverse()),stop]){
      const [x,z]=walkTrail.at(distance),last=points.at(-1);
      if(Math.hypot(x-last.x,z-last.z)>.02)points.push({x,z,local:true});
    }
    if(points.length<2||!clear(p,points[1]))return null;
    return points;
  }
  function nearby(p){
    if(!p.outside||p.overview||p.driving||p.cycling)return null;
    return sites.find(s=>Math.hypot(s.x-p.x,s.z-p.z)<4.6);
  }
  function aimed(s,p){
    return Math.cos(bearing(p.x,p.z,...s.target)-p.cameraYaw)>.81;
  }
  function progress(){
    return {count:book.size,total:sites.length,observations:[...book]};
  }
  return {views,sites,progress,walkingRoute,lightSites,reflections:{water,trees:reflectionTrees},
    mapTrails:[...paths.values()].map(({ring})=>ring),
    blocked(x,z,level,vehicle){
      return Math.abs(level)<.58&&botanicBounds(x,z)&&(botanicWaterAt(x,z)||vehicle&&botanicGardenAt(x,z));
    },
    rest(x,z){return rest.find(p=>Math.hypot(x-p.x,z-p.z)<1.6);},
    prompt(p){
      const s=nearby(p);
      if(s)return {text:!book.has(s.id)&&aimed(s,p)?'拍摄'+s.plant:'查看'+s.plant+'展签',site:s};
      if(p.outside&&!p.overview&&Math.hypot(board.x-p.x,board.z-p.z)<4.3)return {text:'查看植物观察手记'};
      return null;
    },
    use(p,shot){
      const s=nearby(p);
      if(s){
        if(!book.has(s.id)&&aimed(s,p)){shot();return true;}
        toast(s.plant,s.description+(book.has(s.id)?' · 已收录':' · 面向展区拍照收录'));
        return true;
      }
      const next=sites.find(site=>!book.has(site.id));
      toast('植物观察手记 · '+book.size+'/'+sites.length,
        next?'查找地点搜「'+next.label+'」，到展签前面向'+next.plant+'拍照':'五种植物已全部收录');
      return true;
    },
    photograph(p){
      const s=nearby(p);
      if(!s||book.has(s.id)||!aimed(s,p))return false;
      try{localStorage.setItem(fieldKey,JSON.stringify([...book,s.id]));}
      catch(error){
        toast('植物观察手记未收录',error?.name==='QuotaExceededError'
          ?'照片已保存，但本机存储空间不足；腾出空间后可重新拍摄收录。'
          :'照片已保存，但观察记录未能保存；请重新拍摄收录。');
        return false;
      }
      book.add(s.id);
      if(book.size===sites.length){audio().playMissionComplete();toast('植物观察手记完成','五种植物已收录');}
      else{audio().playCheckpoint();toast('已收录 '+s.plant,'植物观察手记 · '+book.size+'/'+sites.length);}
      return true;
    },
    update(p,time,dark,wet,smooth){
      const near=botanicBounds(p.x,p.z,-900)||p.overview;
      if(near!==visible){
        visible=near;root.visible=turf.visible=near;survey.show(near);
      }
      if(!near)return;
      water(time,dark,wet);
      for(const pond of ponds){
        const body=pond.surfaces[0],[l,n,r,s]=body.bounds;
        body.water.visible=p.overview||Math.hypot(p.x-(l+r)/2,p.z-(n+s)/2)<620;
        if(body.water.visible)pond(time,dark,wet);
      }
      for(const {path,mesh} of paths.values()){
        const [x,z]=path.at(path.length/2);
        mesh.visible=p.overview||Math.hypot(p.x-x,p.z-z)<path.length/2+560;
      }
      for(const mesh of turf.children){
        if(!mesh.userData.zone)continue;
        const [x,z]=mesh.userData.zone;
        mesh.visible=p.overview||Math.hypot(x-p.x,z-p.z)<(smooth?420:650);
      }
      for(const {path,width,i,count,person} of visitors){
        const span=Math.min(path.length-6,310),f=(time*(.71+i%4*.092)+i*2*span/count)%(2*span);
        const forward=f<span,[x,z,yaw]=angleAt(path,3+(forward?f:2*span-f),width*.24*(i%2?1:-1));
        person.group.visible=!p.overview&&Math.hypot(p.x-x,p.z-z)<(smooth?94:144);
        if(person.group.visible)walk(person,time,x,ground(x,z)+.095,z,yaw+(forward?0:Math.PI),.81);
      }
    },
  };
}
