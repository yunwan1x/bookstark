import {actor,seatActor} from '../gameplay/daily-life.js';
import {pathLine,pathStrip} from './parks/feicui-lake.js';
import {interiorFinish,interiorLight} from '../buildings/interior-finishes.js';
import {landmarkKit} from './landmark-kit.js';
import {ringMesh,shoreMaterial} from './swan/swan-lake.js';
import {arrivingPeople,tactileStrip,transitBoard} from '../transit/transit-frontage.js';

const plaza={x:1207.8,z:37.0,rx:25.4,rz:17.8};
const sections=44,half=1.67;
const aluminum='#a8b5b4',roofWidths=[-1.72,-.88,0,.88,1.72];

function rim(angle,across=0){
  const c=Math.cos(angle),s=Math.sin(angle);
  const nx=c/plaza.rx,nz=s/plaza.rz,r=Math.hypot(nx,nz);
  return [plaza.x+plaza.rx*c+across*nx/r,plaza.z+plaza.rz*s+across*nz/r];
}
const angleAt=i=>i*2*Math.PI/sections;
const eave=across=>3.46-.36*(across/1.72)**2;
const north=[[1199.9,-13.5],[1199.9,-.4],[1199.9,13.5],rim(-1.89)];
// Round the existing stone bollards on the sidewalk side of the south apron.
const east=[rim(.45),[1237.1,45.9],[1245.5,49.2],[1250.35,54.1],[1250.35,218.8],
  [1246.2,224.05],[1183.0,224.05],[1181.2,224.9]];

function canopy(T,root,k,ground,lightSites,lamp){
  const material=new T.MeshStandardMaterial({color:'#d3dddd',side:T.DoubleSide,roughness:.52,transparent:true,opacity:.85});
  const vertices=[],indices=[],uv=[];
  function roofNode(i,across){const [x,z]=rim(angleAt(i),across);return [x,eave(across),z];}
  for(let i=0;i<=sections;i++){
    const a=angleAt(i);
    for(const w of roofWidths){
      const [x,y,z]=roofNode(i,w);
      vertices.push(x,ground(x,z)+y,z);uv.push(w,i*.48);
    }
    if(i===sections)continue;
    for(let j=0;j<roofWidths.length-1;j++){
      const p=i*roofWidths.length+j,q=p+roofWidths.length;
      indices.push(p,p+1,q,q,p+1,q+1);
      // Shallow box ribs follow the existing roof. Lap alternating widths at the bends;
      // thicken upward from the old rod's underside to keep the light lenses clear.
      const [x,y,z]=roofNode(i,roofWidths[j]),[X,Y,Z]=roofNode(i,roofWidths[j+1]);
      const lo=ground(x,z)+y,hi=ground(X,Z)+Y,cx=(x+X)/2,cz=(z+Z)/2;
      const span=Math.hypot(X-x,Z-z),pitch=Math.atan2(lo-hi,span);
      k.box(cx,(lo+hi)/2-ground(cx,cz)+.0365/Math.cos(pitch),cz,
        j%2 ? .102 : .098,.13,Math.hypot(span,hi-lo)+.052,aluminum,Math.atan2(X-x,Z-z),pitch);
    }
    for(const edge of [-1.72,1.72])k.rod(...roofNode(i,edge),...roofNode(i+1,edge),.073,aluminum);
    if(i%2)continue;
    for(const side of [-1,1]){
      const [x,z]=rim(a,side*half);
      k.cyl(x,.133,z,.28,.128,.28,'#92958d');
      k.cyl(x,1.69,z,.101,3.08,.101,aluminum);
      const [X,Z]=rim(a,side*.95);
      k.rod(x,2.74,z,X,3.27,Z,.055,aluminum);
      // Fit an inset web to the brace and outer roof chord; not a surveyed joint.
      const [u,v]=rim(a,side);
      k.box(u,3.273,v,.036,.078,.112,aluminum,Math.atan2(X-x,Z-z),-.307);
      k.solid(x,z,.068,.068,3.32);
    }
    if(i%6===0){
      const [x,z]=rim(a),[X,Z]=rim(angleAt(i+1));
      const yaw=Math.atan2(X-x,Z-z);
      k.box(x,3.393,z,.13,.078,.92,'#687978',yaw);
      k.finishBox(lamp,x,3.347,z,.109,.025,.86,'#ede2bd',yaw);
      lightSites.push({x,z,y:ground(x,z)+3.33,kind:'path',halo:false});
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geometry.setIndex(indices);geometry.computeVertexNormals();
  const roof=new T.Mesh(geometry,material);roof.name='北海路 · 环廊半透采光顶';roof.castShadow=true;root.add(roof);
}

function gardens(T,root,k,ground){
  const grass=shoreMaterial(T,'grass');
  for(const [index,[x,z,rx,rz,yaw]] of [[1197.2,31.5,4.7,2.68,.23],[1215.5,42.1,6.5,2.95,-.25],
    [1190.8,41.8,3.8,1.88,.74],[1210.6,11.6,3.9,1.80,.14]].entries()){
    const c=Math.cos(yaw),s=Math.sin(yaw);
    const sample=(a,r)=>{
      const u=rx*Math.cos(a)*r,v=rz*Math.sin(a)*r;
      return [x+c*u+s*v,z-s*u+c*v];
    };
    const edge=Array.from({length:28},(_,i)=>sample(i*Math.PI/14,1));
    const shape=ringMesh(T,[...edge,edge[0]],[],(x,z)=>ground(x,z)+.204);
    shape.setAttribute('uv',new T.Float32BufferAttribute(edge.flatMap(([x,z])=>[x*.32,z*.32]),2));
    const lawn=new T.Mesh(shape,grass);lawn.name='北海路 · 环廊庭院草地';lawn.receiveShadow=true;root.add(lawn);
    for(const [j,[px,pz]] of edge.entries()){
      const [X,Z]=edge[(j+1)%edge.length];
      k.box((px+X)*.5,.193,(pz+Z)*.5,.118,.149,Math.hypot(X-px,Z-pz)+.025,'#ada99a',Math.atan2(X-px,Z-pz));
    }
    for(let i=0;i<10;i++){
      const [px,pz]=sample(i*2.399+index,.24+i%4*.138);
      k.shrub(px,pz,.52+i%3*.27,.29+.091*(i%5),.58+i%2*.34,i%4?'osmanthus':'podocarpus',460+index*16+i,.22);
    }
  }
}

// Opening-day Hefei photo: a deep blue folded fascia with a white entrance label.
// Fit it to the existing *game* south recess; the photo does not establish a door ID.
function southEntryTrim(T,k,ground){
  const base=ground(1210.2,215.8-134.4/2);
  const coat=interiorFinish(T,'powderCoat'),steel=interiorFinish(T,'steel');
  const fit=(material,u,y,z,w,h,d,color)=>{
    const x=1180+u;
    k.finishBox(material,x,base+y-ground(x,z),z,w,h,d,color);
  };
  // Retain the 17 m canopy, its underside lights and the full clear height.
  fit(coat,0,4.43,220.30,17,.80,.069,'#0b2b49');
  for(const side of [-1,1]){
    for(let i=0;i<3;i++)
      fit(coat,side*(2.55+i*2.38),4.43,220.345,2.365,.776,.027,'#155393');
    fit(coat,side*8.49,4.43,218.08,.068,.795,4.51,'#144a7a');
  }
  fit(coat,0,4.86,220.29,17.06,.068,.192,'#376897');
  fit(coat,0,4.047,220.346,17.02,.044,.069,'#133d62');
  k.face(1180,base+4.43-ground(1180,220.361),220.361,2.69,.762,(g,w,h)=>{
    const blue=g.createLinearGradient(0,0,0,h);
    blue.addColorStop(0,'#175893');blue.addColorStop(1,'#0c427b');
    g.fillStyle=blue;g.fillRect(0,0,w,h);
    g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f4f8ff';
    g.shadowColor='#052a55';g.shadowOffsetY=3;g.shadowBlur=2;
    g.font='bold 81px sans-serif';g.fillText('入口',w*.275,h*.55,w*.335);
    g.font='bold 39px sans-serif';g.fillText('Entrance',w*.698,h*.56,w*.403);
  },0,true,384);
  // Satin covers follow the four existing glass leaves, behind the walk-in trigger.
  for(let i=-2;i<=2;i++){
    fit(steel,i*1.21,1.96,211.961,.027,3.488,.032,'#9ba8ad');
    if(i<2)fit(steel,(i+.5)*1.21,.315,211.932,1.15,.155,.038,'#aab4b6');
  }
  fit(steel,0,3.692,211.968,4.908,.063,.036,'#a6b0b2');
}


// Fit the receding lights seen in the Hefei opening photo to the game's canopy.
// Keep the original row at z=219.65 in a clear channel; no new light sources.
function southSoffit(T,materials,k,ground){
  const base=ground(1210.2,215.8-134.4/2),finish=interiorLight(T);
  const bands=[[216.35,217.64],[217.67,218.96],[218.99,219.54],[219.76,220.19]];
  for(let i=-4;i<=4;i++){
    const x=1180+i*1.82;
    // Dim blue reflected fill is baked into the panels, even in canopy shadow.
    const tile=(y,z,w,d,tint)=>k.part(materials.panel,finish,x,base+y-ground(x,z),z,w,d,1,tint,0,Math.PI/2);
    for(const [a,b] of bands)tile(4.014,(a+b)/2,1.79,b-a,i%2?'#13233b':'#15263e');
    for(const z of [216.995,218.315]){
      tile(4.009,z,.19,.19,'#60778b');
      tile(4.005,z,.162,.162,'#0b1624');
      k.part(materials.round,finish,x,base+4.005-ground(x,z),z,.111,.008,.111,'#e5eaed');
    }
  }
}

export function samsNorthPlaza(ctx,scene,ground,solid){
  const {T,materials}=ctx;
  const root=new T.Group();root.name='山姆 · 北海路环廊与绿地';scene.add(root);
  const k=landmarkKit(T,materials,root,ground,solid),lightSites=[],benches=[];
  const lamp=new T.MeshStandardMaterial({roughness:.46,emissive:'#f2d790',emissiveIntensity:0});
  const paved=interiorFinish(T,'outdoorPavers',0xc8c1b2),curb=interiorFinish(T,'concrete',0xafaba2);
  const outline=Array.from({length:sections+1},(_,i)=>rim(angleAt(i)));
  const loop=pathLine(outline),approach=pathLine(north),shopWalk=pathLine(east);
  for(const [name,path,width] of [['北海路入园步道',approach,1.46],['东侧步行至南门',shopWalk,1.05],['环廊步道',loop,1.62]]){
    pathStrip(T,root,name+' · 路缘',path,width+.14,(x,z)=>ground(x,z)+.186,curb);
    pathStrip(T,root,name,path,width,(x,z)=>ground(x,z)+.218,paved);
  }
  tactileStrip(k,north.slice(0,3).map(([x,z])=>[x-.94,z]),.234);
  southEntryTrim(T,k,ground);
  southSoffit(T,materials,k,ground);
  canopy(T,root,k,ground,lightSites,lamp);
  gardens(T,root,k,ground);

  // Young tree stakes are clear of the pedestrian line and support the same textured foliage as the nearby street.
  const trees=[[1193.8,6],[1204.2,8.2],[1212.2,10.8],[1220.9,12.8],[1231.8,12.5],[1180.2,39.4],
    [1184.4,55.2],[1193.5,31.4],[1202.6,41.5],[1216.8,32.3],[1221.1,39.2],[1235.1,52.7],[1239.2,59.4]];
  for(const [i,[x,z]] of trees.entries()){
    if(materials.treeCover.nearPlant(x,z,1.25))continue;
    const tree=['ginkgo','camphor','goldenrain','magnolia'][i%4];
    k.tree(x,z,4.7+i%3*.53,tree,810+i,.14,.71,'soil');
    k.cyl(x,.18,z,1.36,.045,1.36,'#79664c');
    k.cyl(x,.47,z,.143,.57,.143,'#6d8a70');
    k.solid(x,z,.11,.11,1.67);
    for(let j=0;j<3;j++){
      const a=i*.95+j*2.094,s=Math.sin(a),c=Math.cos(a);
      k.rod(x+s*.69,.19,z+c*.69,x+s*.090,1.52,z+c*.090,.052,'#908068');
      k.rod(x+s*.078,1.48,z+c*.078,x+s*.102,1.49,z+c*.102,.078,'#52675d');
    }
    k.shrub(x+.68,z+.46,.88,.36,.56,i%3?'podocarpus':'osmanthus',927+i,.17);
  }
  for(const [i,a] of [-2.7,-.62,.98,2.18].entries()){
    const [x,z]=rim(a,-2.13),[X,Z]=rim(a,-3.4),[u,v]=rim(a,0),yaw=Math.atan2(u-x,v-z);
    const [cx,cz]=rim(a,-1.05);
    k.finishBox(paved,x,.20,z,2.61,.12,1.80,'#ddd5c4',yaw);
    k.bench(x,z,2.24,yaw);
    k.finishBox(interiorFinish(T,'powderCoat'),X,.61,Z,.43,.84,.44,'#778582',yaw);
    k.box(X,1.03,Z,.46,.07,.46,'#94a199',yaw);
    k.box(X+Math.sin(yaw)*.222,.91,Z+Math.cos(yaw)*.222,.27,.107,.012,'#344946',yaw);
    k.solid(X,Z,.22,.22,.86);
    benches.push({x,z,yaw,stand:[cx,cz],occupied:i===0||i===3});
  }
  transitBoard(k,root,1197.15,4.3,Math.PI,{title:'山姆 · 北海路广场',rows:[['↑','开放式环廊'],['↖','经东侧步道至卖场南门']],width:2.24,height:1.17,level:1.49,vectorArrows:true,color:'#3f625a'});
  transitBoard(k,root,1235.6,43.75,-1.30,{title:'步行导览',rows:[['↑','卖场南门 / 天都路站'],['←','北海路 / 环廊']],width:1.87,height:.91,level:1.44,color:'#3d6169'});
  // Keep the entire sign beside the game's station walk, not across its centre.
  // Match the post depth to its width so the uprights stay behind the arrow and text.
  transitBoard(k,root,1190.1,238.6,.39,{title:'山姆经开店 · 游戏示意',rows:[['↑','步行至会员商店南门'],['P','右侧地库车行入口']],width:1.71,height:.86,level:1.37,postDepth:.11,color:'#315974'});
  k.finish();

  const people=arrivingPeople(ctx,root,ground,[
    {name:'北海路环廊 · 入园散步',points:north.concat([rim(-1.3),rim(-.94),rim(-.56)]),pace:1.05},
    {name:'北海路环廊 · 往卖场南门',points:[rim(-.96),rim(-.55),rim(-.16),rim(.17),...east.slice(0,4),[1250.35,79.1]],pace:1.11},
    {name:'北海路环廊 · 经过庭院',points:[rim(2.64),rim(2.31),rim(1.93),rim(1.59),rim(1.24),rim(.86)],pace:.88,offset:9},
    {name:'北海路环廊 · 等候同行',points:[rim(-2.96),rim(-2.72),rim(-2.36),rim(-2.04)],pace:.81,wait:7},
  ].map(route=>({...route,height:()=>.223})),5);
  const seated=benches.filter(b=>b.occupied).map((b,i)=>{
    const visitor=actor(ctx,root,i+5);visitor.group.name='北海路环廊 · 长椅休息';return {b,visitor};
  });
  return {label:'山姆 · 北海路环廊',pose:[1199.9,-10.9,0],lightSites,root,paths:{approach,loop,shopWalk},
    rest(x,z){return benches.find(b=>!b.occupied&&Math.hypot(x-b.x,z-b.z)<1.55);},
    update(x,z,time,overview,night){
      root.visible=!overview&&Math.hypot(x-plaza.x,z-plaza.z)<285;
      if(!root.visible)return;
      lamp.emissiveIntensity=night*1.13;
      people({x,z,overview},time);
      for(const {b,visitor} of seated){
        visitor.group.visible=Math.hypot(x-b.x,z-b.z)<61;
        if(visitor.group.visible)seatActor(visitor,time,b.x,b.z,b.yaw,ground(b.x,b.z)+.595-.878*(visitor.stride??1));
      }
    }
  };
}
