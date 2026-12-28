import { walkDisplay } from '../traffic/walk-signal.js';
import { atmosphere } from '../environment/atmosphere.js';
import {benchSlats,binBodyAndLid} from '../landmarks/landmark-kit.js';
import {benchFrame} from '../landmarks/landmark-kit.js';
import {landmarkMatrixStaging,stageLandmarkMatrix,finishLandmarkMatrix} from '../landmarks/landmark-kit.js';

const communityBinProfile={body:{y:.62,w:.46,h:.78,d:.47},lid:{y:.994,w:.52,h:.08,d:.52}};
const communityBenchSlats={
  seat:{count:5,y:.688,z:-.24,step:.121,h:.063,d:.10},
  back:{count:3,y:.84,z:-.33,stepZ:-.034,step:.14,h:.109,d:.061,angles:[0,0,.14]}
};

const tau=Math.PI*2;
function randomFor(seed){
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function foliageTexture(T, grass) {
  const rnd=randomFor(grass?351:247),c=document.createElement('canvas');c.width=c.height=128;
  const g=c.getContext('2d');
  if(grass){
    for(let i=0;i<86;i++){
      const x=63+(rnd()-.5)*38,top=5+rnd()*70,end=6+rnd()*116;
      g.fillStyle=['#9dbb6f','#c1c990','#8aa460','#688b54'][i%4];
      g.beginPath();g.moveTo(x-3,126);g.quadraticCurveTo((end+x)/2,top,end,top);
      g.quadraticCurveTo((end+x)/2+7,top+21,x+3,126);g.fill();
    }
  }else{
    for(let j=0;j<15;j++){
      const x=15+rnd()*99,y=8+rnd()*85;
      g.strokeStyle='#676a4b';g.lineWidth=.9+rnd();
      g.beginPath();g.moveTo(62,122);g.quadraticCurveTo(66,72,x,y);g.stroke();
      for(let i=0;i<22;i++){
        const t=.20+rnd()*.85,dx=(rnd()-.5)*28*t,dy=(rnd()-.5)*18*t;
        const px=62+(x-62)*t+dx,py=122+(y-122)*t+dy;
        const light=41+Math.round((127-py)*.24+rnd()*18);
        g.fillStyle='hsl('+Math.round(81+rnd()*22)+' 31% '+light+'%)';
        g.beginPath();g.ellipse(px,py,2+rnd()*2.4,4+rnd()*3.3,rnd()*tau,0,tau);g.fill();
      }
    }
  }
  const texture=new T.CanvasTexture(c);texture.colorSpace=T.SRGBColorSpace;return texture;
}
export function streetMaterials(T,contact) {
  function markingTexture(kind){
    const c=document.createElement('canvas');c.width=c.height=128;const g=c.getContext('2d');
    if(kind==='sign'){
      g.fillStyle='#265779';g.fillRect(0,0,128,128);g.strokeStyle='#e6ece2';g.lineWidth=4;g.strokeRect(4,4,120,120);
      g.fillStyle='#f3f1de';g.beginPath();g.moveTo(64,15);g.lineTo(116,107);g.lineTo(12,107);g.closePath();g.fill();
      g.strokeStyle=g.fillStyle='#26363c';g.lineWidth=6;g.lineCap='round';
      g.beginPath();g.arc(66,44,6,0,tau);g.fill();g.beginPath();g.moveTo(64,55);g.lineTo(58,69);g.lineTo(46,87);g.moveTo(58,69);g.lineTo(72,76);g.lineTo(76,87);g.moveTo(63,56);g.lineTo(76,66);g.moveTo(62,56);g.lineTo(49,64);g.stroke();
      for(let i=0;i<5;i++)g.fillRect(34+i*13,93,9,4);
    }else{
      const rand=randomFor(4537);g.fillStyle='#e8e6da';g.fillRect(0,0,128,128);
      for(let i=0;i<920;i++){g.fillStyle=i%4?'#cccbc1':'#a9a89d';g.fillRect(rand()*128,rand()*128,rand()*2+.4,rand()+.6);}
      for(let i=0;i<105;i++)g.clearRect(i%3?rand()*128:rand()*3,rand()*128,rand()*2+1,1+rand()*1.8);
    }
    const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
  }
  function leaves(grass) {
    const m=new T.MeshStandardMaterial({map:foliageTexture(T,grass),alphaTest:.40,roughness:.91,side:T.DoubleSide});
    m.onBeforeCompile=s=>{
      s.uniforms.breeze=atmosphere.time;
      s.vertexShader='uniform float breeze;\n'+s.vertexShader.replace('#include <begin_vertex>',
        '#include <begin_vertex>\n transformed.x+=sin(breeze*1.25+instanceMatrix[3].x*.56+instanceMatrix[3].z*.39)*.038*uv.y*uv.y;');
    };
    return m;
  }
  return {shape:new T.MeshStandardMaterial({roughness:.71,metalness:.09}),paint:new T.MeshStandardMaterial({roughness:.91}),
    sign:new T.MeshStandardMaterial({map:markingTexture('sign'),roughness:.68}),
    stripe:new T.MeshStandardMaterial({map:markingTexture('stripe'),alphaTest:.45,roughness:.94}),
    shadow:new T.MeshBasicMaterial({map:contact,transparent:true,depthWrite:false,opacity:.54,polygonOffset:true,polygonOffsetFactor:-2}),
    plant:leaves(false),grass:leaves(true),unit:new T.BoxGeometry(1,1,1),round:new T.CylinderGeometry(.5,.5,1,12),
    ball:new T.SphereGeometry(.5,10,6),panel:new T.PlaneGeometry(1,1),flat:new T.PlaneGeometry(1,1).rotateX(-Math.PI/2)};
}
const wood=['#926b4b','#b1835a','#9d7353','#a97d58'],iron='#404b48',brass='#b6a57a';
const colorSets=[['#70854d','#b9c563','#c0a38f'],['#427450','#8ca36a','#d0b6c5'],['#486f5e','#809761','#ecd78e']];
function signTexture(T,s){
  const c=document.createElement('canvas');c.width=512;c.height=256;
  const g=c.getContext('2d');g.fillStyle=['#345347','#785b42','#385965'][s.index%3];g.fillRect(0,0,512,256);
  g.fillStyle='#ceb68b';g.fillRect(18,18,476,3);g.fillRect(18,234,476,2);
  g.fillStyle='#f6efdd';g.font='600 61px "Noto Sans CJK SC",sans-serif';g.fillText(s.name,28,110,451);
  g.font='500 28px sans-serif';g.fillText(['邻里花园　·　步行优先','共享庭院　·　慢行区','林荫步道　·　居民休憩区'][s.index%3],30,168);
  g.fillStyle='#cec3a9';g.font='500 17px sans-serif';g.fillText('HEFEI    /    COMMUNITY GARDEN',31,211);
  const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;return tex;
}

export function furnishStreet(T,s,m,loadModel){
  const group=new T.Group();group.name=s.name+' · 院路与花园';
  const y0=s.ground(0,0);group.position.set(s.x,y0,s.z);group.rotation.y=s.yaw;
  const rnd=randomFor(814+s.index*738), pools=new Map(),pose=new T.Object3D();
  const tone=new T.Color(),edge=s.width/2,plantColors=colorSets[s.index%3];
  const staged=landmarkMatrixStaging(T,pose);
  function item(geometry,mat,x,y,z,w,h,d,color,yaw=0,pitch=0,roll=0) {
    const id=geometry.id+'-'+mat.id;
    if(!pools.has(id))pools.set(id,staged
      ? {geometry,mat,matrices:null,colors:[],legacy:null,capacityBlocked:false}
      : {geometry,mat,items:[]});
    pose.position.set(x,s.ground(x,z)-y0+y,z);pose.scale.set(w,h,d);
    pose.rotation.set(pitch,yaw,roll,'YXZ');pose.updateMatrix();
    const batch=pools.get(id);
    if(staged)stageLandmarkMatrix(batch,pose.matrix,color);
    else batch.items.push([pose.matrix.clone(),color]);
  }
  const box=(...v)=>item(m.unit,m.shape,...v),tube=(...v)=>item(m.round,m.shape,...v);
  const mark=(x,z,w,d,color,y=.208)=>item(m.flat,m.paint,x,y,z,w,1,d,color);
  const shadow=(x,z,w,d)=>item(m.flat,m.shadow,x,.212,z,w,1,d,'#332f25');
  const local=(x,h,z)=>[x,s.ground(x,z)-y0+h,z];
  function planting(x,z,width,length){
    box(x,.21,z,width,.14,length,'#827e6b');
    box(x,.295,z,width-.17,.055,length-.17,'#574c38');
    for(let k=0;k<Math.round(length*5);k++){
      const px=x+(rnd()-.5)*(width-.26),pz=z+(rnd()-.5)*(length-.3),h=.3+rnd()*.46;
      for(let j=0;j<3;j++)item(m.panel,k%4?m.plant:m.grass,px,.32+h*.5,pz,h*1.32,h,1,plantColors[k%2],j*1.047+rnd()*.34);
      if(k%4===0)for(let j=0;j<4;j++)item(m.ball,m.shape,px+(rnd()-.5)*.26,.36+h*(.69+rnd()*.27),pz+(rnd()-.5)*.26,.077,.069,.07,plantColors[2]);
    }
  }
  // A flush dropped curb joins each zebra crossing. The long edges are split to follow ground height.
  for(const side of [-1,1]){
    for(const z of [-9,-3,3,9]){
      box(side*(edge+1.95),.137,z,3.9,.12,5.98,s.index%3?'#b3a89a':'#b4afa0');
      for(let j=0;j<6;j++)mark(side*(edge+1.95),z-2.5+j,3.85,.016,'#958e82',.201);
    }
    for(const z of [-7.1,7.1]){
      if(side!==1||z>0)box(side*(edge+.063),.20,z,.13,.13,9.58,'#bdb9a7');
    }
    box(side*(edge+.37),.193,0,.66,.075,2.88,'#c7b78d');
    for(let j=0;j<11;j++)for(let k=0;k<3;k++)tube(side*(edge+.18+k*.16),.24,-1.18+j*.23,.065,.013,.065,'#a8935c');
  }
  const bands=Math.max(5,Math.round(s.width/.82)),gap=(s.width-.26)/bands;
  for(let j=0;j<bands;j++)item(m.flat,m.stripe,-edge+.13+gap*(j+.5),.233,0,gap*.55,1,3.02,j%3?'#fffdf6':'#f4f2e9',j%2*Math.PI);
  for(const side of [-1,1])mark(side*s.width*.25,side*3.03,s.width*.44,.24,'#e8e3d2',.231);
  // A curbside bay and a second, narrower through path behind it.
  const carX=edge+1.30;
  mark(carX,-7.5,2.42,5.77,'#888a81',.214);
  for(const side of [-1,1]){
    mark(carX+side*1.19,-7.5,.076,5.72,'#dfdaca',.222);mark(carX,-7.5+side*2.82,2.42,.08,'#dfdaca',.222);
  }
  for(const dx of [-.73,.73])box(carX+dx,.276,-10.0,.52,.14,.18,'#57564c');
  shadow(carX,-7.48,2.75,5.60);
  const seatX=-(edge+3.32),seatZ=s.index%2?5.45:6.25;
  // Slatted timber, a reclined back, continuous steel runners and arms.
  // This bench runs along local z; swap width/depth and axes without
  // rotating or approximating the authored panel coordinates and roll.
  benchSlats((v,y,u,w,h,d,paint,...angles)=>box(u,y,v,d,h,w,paint,...angles),
    seatZ,seatX,2.12,communityBenchSlats,wood,[wood[1],wood[2],wood[3]]);
  benchFrame((u,y,v,w,h,d,paint)=>box(v===0?seatX:seatX+v,y,seatZ+u,d,h,w,paint),
    'communityAfter',2.12,iron);
  shadow(seatX,seatZ,1.56,2.68);
  const bx=seatX,bz=seatZ+1.76;
  binBodyAndLid(box,bx,bz,communityBinProfile,iron,'#74786b');
  for(let i=0;i<6;i++)box(bx+.234,.64,bz-.20+i*.08,.023,.58,.048,wood[i%4]);
  box(bx+.241,.88,bz,.03,.12,.27,'#222b29');
  for(const bed of s.treeBeds)planting(...bed);
  if(s.index%3!==1)planting(-edge-3.65,10.5,.85,2.27);
  const signX=-edge-3.75,signZ=-8.7;
  for(const dx of [-.76,.76])box(signX+dx,1.13,signZ,.082,1.86,.081,iron);
  box(signX,1.66,signZ,1.83,.96,.09,'#b2a488');
  const sign=new T.Mesh(m.panel,new T.MeshStandardMaterial({map:signTexture(T,s),roughness:.83,side:T.DoubleSide}));
  sign.position.set(signX,s.ground(signX,signZ)-y0+1.66,signZ-.055);sign.rotation.y=Math.PI;sign.scale.set(1.76,.89,1);group.add(sign);
  const variant=s.index%4,leisureX=edge+3.26,leisureZ=9.85;
  if(variant===0 || variant===1){
    for(const dz of [-1.05,0,1.05]){
      for(const dx of [-.35,.35])tube(leisureX+dx,.52,leisureZ+dz,.061,.63,.061,'#899998');
      box(leisureX,.82,leisureZ+dz,.75,.064,.061,'#899998');
    }
    loadModel('street-props').then(asset=>{
      const template=asset.getObjectByName('prop_bike');if(!template)return;
      for(const dz of [-.65,.53]){
        const holder=new T.Group();holder.add(template.clone(true));holder.rotation.set(-.06,Math.PI/2,0);
        holder.position.set(...local(leisureX,.205,leisureZ+dz));group.add(holder);
      }
    }).catch(console.warn);
  }else if(variant===2){
    for(const z of [-.60,.6])for(const x of [-.64,.64])
      tube(leisureX+x,.71,leisureZ+z,.084,1.0,.084,'#568a79');
    for(const x of [-.64,.64])box(leisureX+x,1.23,leisureZ,.069,.069,1.30,'#deb871');
    for(const x of [-.52,0,.52])box(leisureX+x,.24,leisureZ,.36,.05,1.42,'#7e8c78');
  }else{
    const tx=seatX+.04,tz=seatZ-3.05;
    box(tx,.57,tz,.50,.69,.50,'#9e9989');box(tx,.947,tz,.97,.094,1.04,'#cab693');
    for(let n=0;n<10;n++)box(tx,1.000,tz+(n-4.5)*.089,.72,.009,.008,'#755b43');
    for(let n=0;n<9;n++)for(const side of [-1,1])box(tx+(n-4)*.089,1.001,tz+side*.223,.008,.008,.36,'#755b43');
    for(let n=0;n<17;n++){
      const xx=tx+((n*7)%9-4)*.089,zz=tz+((n*3)%10-4.5)*.089;
      tube(xx,1.023,zz,.071,.037,.071,'#e3c68e');tube(xx,1.045,zz,.036,.008,.036,n%2?'#8b4132':'#48473c');
    }
    for(const side of [-1,1]){tube(tx,.45,tz+side*.88,.41,.47,.41,'#938574');tube(tx,.699,tz+side*.88,.50,.06,.50,wood[1]);}
  }
  const lx=-edge-2.92,lz=9.0;
  tube(lx,2.02,lz,.11,3.68,.11,iron);tube(lx,.43,lz,.21,.44,.21,'#6a7168');
  box(lx+.34,3.84,lz,.81,.083,.105,iron);box(lx+.66,3.78,lz,.51,.079,.27,iron);
  const lamp=new T.Mesh(m.unit,new T.MeshBasicMaterial({color:0xe4dfc4,toneMapped:false}));
  lamp.position.set(...local(lx+.66,3.724,lz));lamp.scale.set(.44,.024,.21);group.add(lamp);
  const glow=new T.Mesh(m.flat,new T.MeshBasicMaterial({map:m.shadow.map,color:0xffca87,transparent:true,
    opacity:.27,blending:T.AdditiveBlending,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-3}));
  glow.position.set(...local(lx+.50,.236,lz));glow.scale.set(5.8,1,6.7);group.add(glow);
  for(const side of [-1,1]){
    const px=side*(edge+.59),pz=side*2.2;
    tube(px,1.60,pz,.095,2.85,.095,'#71847e');
    tube(px,.46,pz,.12,.52,.12,'#535e59');
    if(!s.signal){
      box(px,2.62,pz,.65,.65,.067,'#859091');
      for(const face of [-1,1])item(m.panel,m.sign,px,2.62,pz+face*.035,.64,.64,1,'#ffffff',face>0?0:Math.PI);
    }
  }
  const lamps=[],readouts=[];
  if(s.signal)for(const side of [-1,1]){
    const x=side*(edge+.59),z=side*2.20,angle=side===1?Math.PI:0,facing=Math.cos(angle);
    box(x,2.83,z,.41,1.06,.23,'#27312f');
    for(let i=0;i<4;i++)box(x,2.50+i*.19,z-facing*.12,.31,.032,.026,'#59605a');
    const shades=[];
    for(let k=0;k<3;k++){
      const yy=3.15-k*.318;
      box(x,yy+.14,z+facing*.13,.35,.055,.30,'#38413b');
      const material=new T.MeshBasicMaterial({color:0x283a32,toneMapped:false});
      const lamp=new T.Mesh(m.ball,material);
      lamp.position.set(x,s.ground(x,z)-y0+yy,z+facing*.13);lamp.scale.set(.226,.226,.075);group.add(lamp);shades.push(material);
    }
    lamps.push(shades);
    readouts.push(walkDisplay(T,group,x,s.ground(x,z)-y0+2.08,z,-side*Math.PI/2,.46,true));
  }
  for(const {geometry,mat,items,matrices,colors,legacy} of pools.values()){
    const mesh=new T.InstancedMesh(geometry,mat,staged?colors.length:items.length);
    if(staged)finishLandmarkMatrix(mesh,matrices,colors,legacy,color=>tone.set(color));
    else items.forEach(([matrix,color],i)=>{mesh.setMatrixAt(i,matrix);mesh.setColorAt(i,tone.set(color));});
    mesh.castShadow=mat===m.shape;mesh.receiveShadow=true;
    if(mat===m.shadow)mesh.renderOrder=3;
    group.add(mesh);
  }
  const colors=[0xff5845,0xffbe49,0x63ff99],off=[0x442822,0x42371e,0x234433];
  let last='';
  return {group,seatX,seatZ,carX,lamp:[...s.world(lx+.66,lz),s.ground(lx,lz)+3.72],lights(phase,night){
    glow.visible=night;lamp.material.color.setHex(night?0xffe5ae:0xcfcbb7);
    const key=phase.vehicle+phase.remaining;if(key===last)return;last=key;
    const active=['red','amber','green'].indexOf(phase.vehicle);
    for(const shades of lamps)shades.forEach((m,k)=>m.color.setHex(k===active?colors[k]:off[k]));
    for(const draw of readouts)draw(phase.walk,phase.remaining);
  }};
}
