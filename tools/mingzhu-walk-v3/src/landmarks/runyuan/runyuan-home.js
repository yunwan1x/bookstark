import {roomClear} from "../../roads/road-clearance.js";
// Rooms use the entry door as the orientation reference. Inside, left is -Z.
import {homeDetails} from '../../buildings/home-details.js';
import {northRooms} from '../../buildings/home-north.js';
import {furnish201} from '../../buildings/home-furniture.js';
import {landmarkKit} from '../landmark-kit.js';

// North is at the top. The dimension chains in the brochure are 2.60 / 3.50 / 3.30 m
// across the bays. The advertised 96 m² is the gross area, not the walkable floor.
export const quarters=[
 ['小卧室',0,0,2.60,3.60],['玄关',0,3.60,2.60,4.94],
 ['储藏间',1.35,4.94,2.60,5.75],['厨房',2.60,0,6.10,1.56],
 ['餐厅',2.60,1.56,6.10,3.60],['客厅',2.60,3.60,6.10,9.30],
 ['南阳台',2.60,9.30,6.10,10.90],['次卧',6.10,0,9.40,3.60],
 ['过道',6.10,3.60,7.18,5.50],['卫生间',7.18,3.60,9.40,5.50],
 ['主卧',6.10,5.50,9.40,9.30],
];
export const homeEntry={x:0,z:4.46};
const screenX=6.64,screenZ=3.60;
const oak='#ab805a',edge='#715644',wall='#f0eee8',linen='#c4b9a4';
export function homeName(x,z){return quarters.find(([,l,t,r,b])=>x>=l&&x<=r&&z>=t&&z<=b)?.[0]??'';}

// Solid runs and their gaps describe both the 3D partitions and the maps.
const walls=[
 [0,0,2.60,0,'bedroom'],[0,0,0,3.60],[0,3.60,1.35,3.60],[2.29,3.60,2.60,3.60],
 [2.60,0,2.60,3.60],[0,3.60,0,4.94],[0,4.94,1.35,4.94],[1.35,4.94,1.35,5.75],[1.35,5.75,2.60,5.75],
 [1.35,4.94,1.50,4.94],[2.44,4.94,2.60,4.94],[2.60,4.94,2.60,9.30],
 [2.60,0,6.10,0,'kitchen'],[2.60,1.56,3.62,1.56],[4.69,1.56,5.69,1.56,'glass'],[5.69,1.56,6.10,1.56],
 [6.10,0,6.10,3.60],[6.10,0,6.82,0],[6.82,0,8.96,0,'studyWindow'],[8.96,0,9.40,0],[9.40,0,9.40,3.60],
 [7.18,3.60,9.40,3.60],[9.40,3.60,9.40,5.50],
 [7.18,3.60,7.18,3.99],[7.18,5.20,7.18,5.50],[7.18,5.50,9.40,5.50],
 [6.10,5.50,6.10,9.30],[9.40,5.50,9.40,9.30],[6.10,9.30,9.40,9.30,'window'],
 [2.60,9.30,2.82,9.30],[5.88,9.30,6.10,9.30],
 [2.60,9.30,2.60,10.90],[6.10,9.30,6.10,10.90],[2.60,10.90,6.10,10.90,'laundryWindow']
];
export function drawHomePlan(g,ox,oz,scale){
 const colors={'小卧室':'#a7b196','南阳台':'#a7b196','储藏间':'#b49a76','卫生间':'#9eb8af','厨房':'#c3bb9d','次卧':'#bac09a'};
 g.save();g.translate(ox,oz);g.scale(scale,scale);
 for(const [name,l,t,r,b] of quarters){g.fillStyle=colors[name]??'#d4c6ab';g.fillRect(l,t,r-l,b-t);}
 g.lineWidth=.105;
 for(const [x,z,X,Z,kind] of walls){g.strokeStyle=kind?'#798a78':'#635948';g.beginPath();g.moveTo(x,z);g.lineTo(X,Z);g.stroke();}
 g.fillStyle='#a68263';g.fillRect(.055,3.65,1.24,.34);
 g.fillStyle='#bb6b38';g.fillRect(homeEntry.x-.08,homeEntry.z-.47,.17,.94);g.restore();
}

// Project static furniture onto one local light map when the room is built.
// Only parts that meet the floor cast a tight shadow. Elevated elements get
// a larger penumbra, without baking doors or the moving occupant into the map.
function apartmentShade(T,root,materials){
 const c=document.createElement('canvas');c.width=c.height=384;
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,384,384);
 const matrix=new T.Matrix4();
 root.updateMatrixWorld(true);
 root.traverse(obj=>{
  if(!obj.isInstancedMesh||!materials.includes(obj.material))return;
  const a=matrix.elements;
  for(let i=0;i<obj.count;i++){
   obj.getMatrixAt(i,matrix);matrix.premultiply(obj.matrixWorld);
   const y=a[13],height=Math.abs(a[1])+Math.abs(a[5])+Math.abs(a[9]),base=y-height*.5;
   if(y<.048||y>1.55||base>.79||height<.012||a[12]<0||a[14]<0)continue;
   const w=Math.hypot(a[0],a[2]),d=Math.hypot(a[8],a[10]);
   if(w*d>5||Math.min(w,d)<.012)continue;
   // Offset the solid brush off canvas. Only its soft shadow lands on the map.
   g.save();g.translate(a[12]*32-512,a[14]*32);g.rotate(Math.atan2(a[2],a[0]));
   g.shadowOffsetX=512;g.shadowColor=base<.1?'rgba(0,0,0,.74)':'rgba(0,0,0,.24)';
   g.shadowBlur=base<.1?Math.min(9,1.6+height*3.2):10+base*12;
   g.fillRect(-w*16-1,-d*16-1,w*32+2,d*32+2);g.restore();
  }
 });
 const map=new T.CanvasTexture(c);map.flipY=false;map.name='地面遮蔽 · 201';
 const daylight={value:1};
 for(const mat of materials){
  mat.defines.MZ_APARTMENT_LIGHT=1;
  if(mat!==materials[2])mat.defines.MZ_BEVELED=1;
  mat.onBeforeCompile=s=>{
   s.uniforms.floorLight={value:map};s.uniforms.skyGain=daylight;
   s.fragmentShader='uniform sampler2D floorLight; uniform float skyGain;\n'+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     vec3 p201=districtSurfacePosition;
     if(p201.x>=0.&&p201.x<9.48&&p201.z>=0.&&p201.z<11.){
       float groundShade=texture2D(floorLight,p201.xz/12.).r;
       float contact=mix(.23+.77*groundShade,1.,smoothstep(.03,.52,p201.y));
       float north=1.-smoothstep(.15,3.85,p201.z);
       float south=smoothstep(6.0,10.4,p201.z);
       float nearWindow=max(north,south)*skyGain;
       float lamp=max(0.,1.-length((p201.xz-vec2(3.59,2.68))*vec2(.53,.79)));
       float pooling=lamp*lamp*smoothstep(.08,.87,p201.y);
       float floorBounce=1.-smoothstep(.04,1.17,p201.y);
       float ceiling=1.-.13*smoothstep(2.23,2.73,p201.y);
       vec3 ambient=vec3(.75,.737,.716)+nearWindow*vec3(.23,.29,.37)+pooling*vec3(.67,.48,.26);
       diffuseColor.rgb*=ambient*ceiling*contact*mix(vec3(1.),vec3(.99,.925,.86),floorBounce);
     }`);
  };
 }
 return {map,daylight};
}

export function buildHome(T,m,root){
 const painted=new T.MeshStandardMaterial({roughness:.87});painted.defines={MZ_INTERIOR_FINISH:1};
 m={...m,shape:painted};const k=landmarkKit(T,m,root,()=>0),blocks=[];
 const owned=[painted],floorLayers=[];
 function texture(size,draw){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=size;draw(canvas.getContext('2d'),size);
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map;
 }
 let seed=311201;const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const grain=texture(192,(g,n)=>{
  g.fillStyle='#faf6eb';g.fillRect(0,0,n,n);
  for(let i=0;i<350;i++){const x=random()*n,wind=2+random()*5,a=random()*6;
   g.strokeStyle='rgba(84,58,33,'+(.009+random()*.047)+')';g.lineWidth=.32+random()*.85;g.beginPath();
   for(let j=0;j<=24;j++){const y=j*n/24;g.lineTo(x+wind*Math.sin(j*.19+a)+1.7*Math.sin(j*.44+x),y);}g.stroke();}
 });
 const weave=texture(128,(g,n)=>{g.fillStyle='#f1ede4';g.fillRect(0,0,n,n);for(let i=0;i<n;i+=2){
  g.fillStyle=i%4?'#d9d5cb':'#e3dfd2';g.fillRect(i,0,1,n);g.fillStyle='rgba(122,110,94,.21)';g.fillRect(0,i,n,1);}});
 const woodMat=new T.MeshStandardMaterial({map:grain,roughness:.68}),clothMat=new T.MeshStandardMaterial({map:weave,roughness:.98});
 woodMat.defines={MZ_INTERIOR_FINISH:1};clothMat.defines={MZ_INTERIOR_FINISH:1};
 const rounded=new T.BoxGeometry(1,1,1,8,8,8),pos=rounded.attributes.position,norm=rounded.attributes.normal,r=.115;
 for(let i=0;i<pos.count;i++){
  const v=[pos.getX(i),pos.getY(i),pos.getZ(i)],c=v.map(a=>Math.max(r-.5,Math.min(.5-r,a))),d=v.map((a,j)=>a-c[j]),len=Math.hypot(...d)||1;
  pos.setXYZ(i,...c.map((a,j)=>a+r*d[j]/len));norm.setXYZ(i,...d.map(a=>a/len));
 }
 const wk=landmarkKit(T,{...m,shape:woodMat},root,()=>0),ck=landmarkKit(T,{...m,unit:rounded,shape:clothMat},root,()=>0);
 const woods=new Set(['#d2b28b','#dabc97','#d5b68f','#cfb18f',oak,edge,'#c3a480','#c8aa86','#c9ab87','#c1a17d','#a78968','#9d7652','#916e50','#d5b48c','#947e66']);
 const fabrics=new Set([linen,'#d6cbb8','#c6baa4','#9da89c','#a4acb7','#ede4d4','#74827b','#c4b69a','#e1d9c8','#a18a6b','#71847c']);
 const b=(...args)=>(woods.has(args[6])?wk:fabrics.has(args[6])?ck:k).box(...args);
 owned.push(woodMat,clothMat);
 const solid=(x,z,w,d)=>blocks.push([x,z,w/2,d/2]);
 function panel(x,z,w,d){b(x,1.37,z,w,2.74,d,wall);b(x,.078,z,w+.012,.15,d+.012,edge);solid(x,z,w,d);}
 const across=(x1,x2,z)=>panel((x1+x2)/2,z,x2-x1,.095);
 const along=(x,z1,z2)=>panel(x,(z1+z2)/2,.095,z2-z1);
 function floor(x1,z1,x2,z2,tone){b((x1+x2)/2,-.045,(z1+z2)/2,x2-x1,.09,z2-z1,tone);}
 // Boards run along the length of the living area, with staggered end joints.
 for(const [name,x1,z1,x2,z2] of quarters){
  floor(x1,z1,x2,z2,'#846e55');
  b((x1+x2)/2,2.8,(z1+z2)/2,x2-x1,.10,z2-z1,'#f3ecdf');
  if(name==='卫生间')continue;
  for(let x=x1,i=0;x<x2-.01;x+=.177,i++){
   const w=Math.min(.177,x2-x);let z=z1,j=0;
   while(z<z2-.008){const d=Math.min(z2-z,j===0?.55+(i*7%13)*.10:1.34+((i+j)%4)*.14);
    b(x+w/2,.002,z+d/2,w-.002,.012,d-.005,['#d2b28b','#dabc97','#d5b68f','#cfb18f'][(i*7+j*3)%4]);z+=d;j++;}
  }
 }
 function tiles(l,t,r,v,step,tone){
  floor(l,t,r,v,'#9a978a');for(let x=l;x<r-.005;x+=step)for(let z=t;z<v-.005;z+=step){
   let w=Math.min(step,r-x),d=Math.min(step,v-z);b(x+w/2,.016,z+d/2,w-.009,.022,d-.009,tone);}
 }
 tiles(2.60,0,6.10,1.56,.44,'#b9b3a3');

 // Frame the open glazing so the garden is visible from both the south and east.
 function windowWall(x,z,w,yaw=0,low=.76,high=2.44){
  const dx=Math.cos(yaw),dz=-Math.sin(yaw);
  const beam=(s,y,a,h,d,col)=>b(x+s*dx,y,z+s*dz,a,h,d,col,yaw);
  beam(0,low/2,w,low,.12,wall);beam(0,(2.75+high)/2,w,2.75-high,.12,wall);
  for(const y of [low,high])beam(0,y,w,.052,.16,edge);
  for(const a of [-.5,0,.5])beam(w*a,(low+high)/2,.045,high-low,.075,'#625f54');
  solid(x,z,Math.abs(dx)*w+.06,Math.abs(dz)*w+.06);
 }
 for(const [x,z,X,Z,kind] of walls){
  const acrossWall=z===Z,w=Math.hypot(X-x,Z-z),cx=(x+X)/2,cz=(z+Z)/2;
  if(!kind){if(acrossWall)across(x,X,z);else along(x,z,Z);continue;}
  if(kind==='laundryWindow')continue;
  if(kind==='studyWindow'){windowWall(cx,cz,w,0,.57,2.52);continue;}
  if(kind==='glass'){solid(cx,cz,w,.06);continue;}
  const low=kind==='bedroom'?.19:kind==='kitchen'?1.04:.73;
  windowWall(cx,cz,w,acrossWall?0:Math.PI/2,low);
 }
 function furnishing(x,z,w,d,y,h,tone){b(x,y+h/2,z,w,h,d,tone);solid(x,z,w,d);}
 function cupboard(x,z,w,d,h,tone=oak){
  furnishing(x,z,w,d,.06,h,tone);b(x,.055,z,w-.10,.10,d-.08,edge);
  for(let i=0;i<Math.ceil(w/.51);i++){const cell=w/Math.ceil(w/.51);b(x-w/2+(i+.5)*cell,h*.52+.06,z+d/2+.006,cell-.014,h-.045,.017,tone);}
  b(x,h+.08,z,w+.02,.04,d+.024,'#d5b48c');
 }
 function plant(x,z,size=1){
  k.cyl(x,.20*size,z,.34*size,.40*size,.34*size,'#a58b70');k.cyl(x,.40*size,z,.31*size,.02,.31*size,'#594c3b');
  for(let j=0;j<5;j++){const a=j*2.4,X=x+Math.sin(a)*.16*size,Z=z+Math.cos(a)*.16*size,Y=(.64+j*.071)*size;
   k.rod(x,.35*size,z,X,Y,Z,.016*size,'#685f47');k.leaves(X,Y,Z,.35*size,.32*size,a);}
 }
 function cushion(x,y,z,w,d,col,yaw=0){b(x,y,z,w,.125,d,col,yaw);b(x,y+.065,z,w-.044,.009,d-.042,col,yaw);}
 // Shallow shelves leave the centre of the store accessible from the genkan.
 for(const y of [.22,.84,1.51,2.16])b(1.98,y,5.60,1.10,.045,.21,oak);
 solid(1.98,5.60,1.10,.21);
 for(let j=0;j<3;j++){const x=1.62+j*.35;b(x,1.04,5.59,.27,.33,.18,'#b19a76');b(x,1.08,5.486,.105,.06,.009,'#e6dcc5');}
 b(1.80,.37,5.60,.45,.23,.18,'#8b9988');k.cyl(2.29,1.67,5.60,.20,.26,.20,'#d3c7a3');

 // Kitchen behind the dining room. The open leaf of the glazed partition sits over the fixed panel.
 cupboard(4.40,.38,2.90,.62,.81,'#a78968');b(4.40,.91,.38,2.96,.07,.67,'#dbd9ca');
 b(3.72,.95,.38,.59,.015,.39,'#647a77');b(3.72,.96,.38,.49,.012,.29,'#91a39d');
 k.rod(3.72,.96,.16,3.72,1.18,.16,.024,edge);k.rod(3.72,1.18,.16,3.72,1.18,.34,.026,edge);
 b(5.30,.951,.39,.68,.014,.43,'#444a43');for(const x of [5.14,5.46])k.cyl(x,.965,.39,.21,.019,.21,'#657168');
 northRooms({T,m,root,k,b,solid,owned,rounded});
 furnish201({T,m,root,k,b,solid,owned,rounded,random});
 b(6.035,1.09,5.63,.032,.18,.14,'#d0cec5');b(6.011,1.09,5.63,.016,.102,.09,'#ebe9e1');
 homeDetails({T,m,root,k,b,solid,owned,rounded,texture,entry:homeEntry});
 // Recessed timber door slides against the hall wall; it starts open.
 const sliding=new T.Group();root.add(sliding);const sk=landmarkKit(T,m,sliding,()=>0);
 sk.box(0,1.113,0,1.08,2.206,.053,'#d5b48c');
 for(const sign of [-1,1]){
   sk.box(-.414,1.018,sign*.03,.052,.19,.009,'#4b453f');
   sk.box(0,1.30,sign*.031,.86,1.42,.013,'#dfc8a5');
   sk.box(0,.353,sign*.031,.86,.294,.013,'#dfc8a5');
 }
 b(6.64,2.49,3.60,1.08,.54,.10,wall);
 for(const x of [6.116,7.164])b(x,1.115,3.60,.06,2.23,.143,oak);
 b(6.64,2.23,3.60,1.15,.065,.135,oak);
 sk.finish();sliding.position.set(screenX+1.05,0,screenZ-.086);
 function bed(x,z,w,d,color){
  furnishing(x,z,w,d,.08,.19,'#916e50');b(x,.37,z,w-.09,.23,d-.10,'#e1d9c8');
  b(x,.52,z+.29,w-.08,.14,d-.65,color);b(x,.596,z-.18,w-.08,.012,.13,'#c5baa1');
  for(const a of [-.22,.22])cushion(x+a*w,.54,z-d*.30,w*.40,.35,'#ede4d4');b(x,.57,z-d*.5,w+.05,.79,.095,oak);
 }
 bed(8.28,7.83,1.56,2.02,'#9da89c');plant(6.52,8.94,.87);
 // A garden shared by both window exposures. Rooms look onto tree crowns at this height.
 b(0,-3.98,0,164,.15,164,'#889a79');
 for(let i=0;i<8;i++){
  const east=i>=4,x=east?29+(i%2)*5:-27+i*14,z=east?-20+(i-4)*16:31+i%2*5,h=12+i%3*3.1;
  b(x,h/2-4,z,9,h,7,i%2?'#c9bcab':'#c8c4b0');
  for(let j=0;j<Math.floor(h/2.5);j++)for(let n=0;n<4;n++){
   const y=-2.7+j*2.50;if(east){b(x-4.53,y,z-2.46+n*1.59,.05,1.26,1.11,'#85999c');b(x-4.69,y-.67,z-2.46+n*1.59,.38,.10,1.30,'#c1b8a7');}
   else{b(x-3.3+n*2.16,y,z-3.52,1.22,1.26,.05,'#839799');b(x-3.3+n*2.16,y-.67,z-3.67,1.38,.10,.39,'#c1b8a7');}
  }
 }
 for(let i=0;i<31;i++){const east=i>=18,x=east?13+random()*9:-14+random()*35,z=east?-7+random()*19:i<7?-8-random()*6:14+random()*9;
  const base=.65+random()*1.9;k.cyl(x,-1.9,z,.20,4.2,.20,'#77674f');
  for(let n=0;n<10;n++){const a=n*2.4+i,rad=.38+random()*1.72,X=x+Math.sin(a)*rad,Z=z+Math.cos(a)*rad,Y=base+random()*1.40;
   k.rod(x,-.14,z,X,Y-.54,Z,.075,'#77694f');k.leaves(X,Y,Z,2.0+random(),1.7+random(),a);}
 }
 for(let j=0;j<6;j++){
  const x=-3+j*2.75,z=-9-(j%2)*2;
  k.cyl(x,-1.55,z,.23,5.1,.23,'#816850');
  for(let a=0;a<5;a++)k.leaves(x+1.08*Math.sin(a*4),.716+.526*a,z+.37*Math.cos(a*2),3.57,3.39,a);
 }
 // At second-floor height a nearby crown fills part of the central balcony window.
 for(const [x,z] of [[4.2,18.9],[8.3,17.4]]){
   k.rod(x,-3.7,z,x-.22,1.0,z,.24,'#756952');
   for(let j=0;j<12;j++){const a=j*2.4+.45,r=1.02+random()*1.68,X=x+Math.cos(a)*r,Z=z+Math.sin(a)*r,Y=.9+random()*2.25;
     k.rod(x-.22,.10,z,X,Y-.30,Z,.07,'#776d55');
     k.leaves(X,Y,Z,1.73+random()*.65,1.48+random()*.9,a);
   }
 }
 // Weathered paper, wicker and cloth share repeatable materials across the entire flat.
 const penumbra=texture(256,(g,n)=>{
  const fade=g.createLinearGradient(0,0,0,n);fade.addColorStop(0,'rgba(255,234,179,0)');fade.addColorStop(.21,'rgba(255,231,173,.30)');fade.addColorStop(1,'rgba(255,237,191,.45)');g.fillStyle=fade;
  for(let i=0;i<4;i++){g.beginPath();g.moveTo(-83+i*79,0);g.lineTo(-11+i*79,0);g.lineTo(92+i*79,n);g.lineTo(18+i*79,n);g.fill();}
  g.globalCompositeOperation='destination-out';for(let i=0;i<340;i++){const x=random()*n,y=random()*n*.70,r=1+random()*6;g.fillStyle='rgba(0,0,0,.27)';g.beginPath();g.ellipse(x,y,r,r*.56,random()*3,0,7);g.fill();}
 });
 const shade=texture(128,(g,n)=>{const grad=g.createRadialGradient(n/2,n/2,0,n/2,n/2,n/2);grad.addColorStop(0,'rgba(50,40,30,.36)');grad.addColorStop(.63,'rgba(59,47,34,.21)');grad.addColorStop(1,'rgba(59,47,34,0)');g.fillStyle=grad;g.fillRect(0,0,n,n);});
 function layer(tex,x,y,z,w,d){const mat=new T.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
  const mesh=new T.Mesh(m.flat,mat);mesh.position.set(x,y,z);mesh.scale.set(w,1,d);root.add(mesh);owned.push(mat);return mesh;}
 for(const [x,z,w,d] of [[.75,4.03,1.95,.69],[8.06,.86,2.73,1.83],[8.26,2.01,1.58,1.32],[8.15,3.01,2.57,1.27],[7.62,3.99,.76,.95],[9.02,4.97,1.04,1.43],[8.49,5.12,.76,.49],[3.12,7.76,1.05,2.8],[5.74,7.1,.80,3.16],[3.55,2.77,2.23,2.02],[1.27,.96,2.47,1.87],[5.82,2.73,.97,2.48],[8.28,7.83,2.20,2.75]])layer(shade,x,.049,z,w,d);
 floorLayers.push(layer(penumbra,4.42,.051,8.57,2.94,2.08),layer(penumbra,7.36,.021,1.53,1.98,2.07));
 k.finish();wk.finish();ck.finish();
 const ambient=apartmentShade(T,root,[painted,woodMat,clothMat]);
 function clear(x,z,radius=.30){
  const inside=quarters.some(([,x1,z1,x2,z2])=>x>=x1&&x<=x2&&z>=z1&&z<=z2);
  if(!inside||!roomClear(blocks,x,z,radius))return false;
  return roomClear([[sliding.position.x,sliding.position.z,.54,.041]],x,z,radius);
 }
 return {clear,dispose(){ambient.map.dispose();rounded.dispose();const maps=new Set();for(const mat of owned){if(mat.map)maps.add(mat.map);mat.dispose();}for(const t of maps)t.dispose();},
  update(open,daylight){ambient.daylight.value=daylight?1:0;sliding.position.x=screenX+open*1.05;for(const layer of floorLayers)layer.visible=daylight;},nearScreen:(x,z)=>Math.abs(x-screenX)<.53&&Math.abs(z-screenZ)<1.13,
  onScreenTrack:(x,z)=>Math.abs(z-sliding.position.z)<.35&&x>screenX-.85&&x<screenX+1.90};
}
