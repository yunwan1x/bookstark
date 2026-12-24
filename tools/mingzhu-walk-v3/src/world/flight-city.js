// The flight camera and street camera share the same metre-based world.
// Only deferred survey faces and the satellite underlay are flight-owned.
import {seasonUniform} from './district-mods.js';
import {textureImage} from '../rendering/texture-image.js';
import {roadPaint,projectionHeight} from '../core/render-budget.js';
import {shellStyle,hipRoof,roofProfile,hepingWardSouthFace,hepingWardBands,childrensHospitalShells,childrensHospitalAnchor,childrensHospitalFaces} from '../buildings/roof-profile.js';
// UTM 50N, city origin (521002.63, 3516162.91) matches district.json.
const west=-14002.63,north=-18837.09,span=30000;
let aerial,binary,loading;
function loadVectors(){
 if(binary||loading)return;
 loading=fetch(new URL('./assets/hefei-air.bin',import.meta.url))
  .then(r=>{if(!r.ok)throw Error('flight vectors '+r.status);return r.arrayBuffer();})
  .then(buf=>{
   const view=new DataView(buf);
   if(view.getUint32(0)!==0x4d5a3033)throw Error('flight data mismatch');
   binary=view;
  }).catch(e=>console.warn('外围地图暂时不可用',e)).finally(()=>{loading=null;});
}
function vectors(view,road,house){
 const roads=view.getUint32(4,true),houses=view.getUint32(8,true);
 let cursor=12;
 const u16=()=>{const x=view.getUint16(cursor,true);cursor+=2;return x;};
 function path(n){
  const pts=[];
  for(let i=0;i<n;i++)pts.push([u16()*.5-14003,u16()*.5-18838]);
  return pts;
 }
 for(let i=0;i<roads;i++)road(view.getUint8(cursor++)/5,path(u16()));
 for(let i=0;i<houses;i++){
  const height=u16()*.5,family=view.getUint8(cursor++);
  house(path(view.getUint8(cursor++)),height,true,family);
 }
 return {roads,houses};
}
// The same cached byte buffer is used for the street-level physics index.
export async function outerFootprints(){
 loadVectors();
 await loading;
 if(!binary){loadVectors();await loading;}
 if(!binary)throw Error('外围建筑轮廓加载失败，请刷新重试');
 const rows=[];
 vectors(binary,()=>{},(ring,h,_,kind)=>{ring.push(ring[0]);rows.push([h,kind,ring]);});
 return rows;
}
export function cityFacadeCanvas(facade){
  const image=document.createElement('canvas');image.width=image.height=256;
  const ctx=image.getContext('2d');
  ctx.fillStyle='#f1efea';ctx.fillRect(0,0,256,256);
  if(facade){
   for(let j=0;j<4;j++)for(let i=0;i<4;i++){
    const x=i*64+10,y=j*64+10;
    ctx.fillStyle='#c8c6be';ctx.fillRect(x-10,y+48,64,3);
    ctx.fillStyle='#44525a';ctx.fillRect(x-2,y-2,48,41);
    const glass=ctx.createLinearGradient(x,y,x+7,y+36);
    glass.addColorStop(0,'#9eafb9');glass.addColorStop(1,['#606d73','#455b66','#72828a','#526774'][(i+3*j)%4]);
    ctx.fillStyle=glass;ctx.fillRect(x,y,44,37);
    ctx.fillStyle='#c8ccd0';ctx.fillRect(x+19,y,2,37);
    if((i+2*j)%5===1){ctx.fillStyle='#bdb9ad';ctx.fillRect(x,y,19,29);}
    ctx.fillStyle='#a29e94';ctx.fillRect(x-4,y+40,52,4);
    ctx.fillStyle='#fffdf2';ctx.fillRect(x-4,y+38,52,3);
   }
  }else{
   for(let i=0;i<256;i+=32){
    ctx.fillStyle='#d4d3ce';ctx.fillRect(i,0,2,256);ctx.fillRect(0,i,256,2);
   }
   for(const [x,y,w,h] of [[72,68,56,39],[167,164,31,30]]){
    ctx.fillStyle='#acb0ad';ctx.fillRect(x+4,y-5,w,h);
    ctx.fillStyle='#ccd0ce';ctx.fillRect(x,y,w,h);
    ctx.fillStyle='#899698';for(let n=5;n<h-3;n+=5)ctx.fillRect(x+4,y+n,w-8,2);
   }
  }
  return image;
}
export function prepareAerial(){
 loadVectors();
 if(aerial)return aerial;
 aerial=textureImage();
 aerial.src=new URL('./assets/hefei-sentinel.webp',import.meta.url).href;
 return aerial;
}
const size=3072,scale=size/span;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const green=/grass|park|wood|garden|forest|pitch|recreation|orchard|green/;
const busy=/residential|commercial|retail|industrial|school|university/;
function background(g,random){
 g.fillStyle='#8d9d73';g.fillRect(0,0,size,size);
 // Field boundaries and tree cover in the gaps between surveyed districts.
 for(let i=0;i<16500;i++){
  const x=random()*size,z=random()*size;
  g.save();g.translate(x,z);g.rotate(.38*Math.sin(z*.006)+.15*Math.cos(x*.009));
  g.fillStyle=['#acaa7e','#a3aa7a','#748d63','#718766','#859766','#adac83','#879469'][i%7];
  g.fillRect(0,0,10+random()*38,5+random()*24);g.restore();
 }
}
function mapCanvas(city,map,random){
 const canvas=document.createElement('canvas');canvas.width=canvas.height=size;
 const g=canvas.getContext('2d',{alpha:false});
 background(g,random);
 g.setTransform(scale,0,0,scale,-west*scale,-north*scale);
 function trace(ring){
  g.beginPath();for(const [x,z] of ring)g.lineTo(x,z);
 }
 function fill(ring,tone){trace(ring);g.fillStyle=tone;g.fill();}
 for(const [kind,,,type,,ring] of city.zones)if(kind==='land')fill(ring,green.test(type)?'#759160':busy.test(type)?'#b3b1a4':'#a9ac8c');
 for(const [kind,,,type,,ring] of city.zones)if(kind==='park')fill(ring,type==='forest'?'#476e4d':'#729261');
 for(const lawn of map.lawn)fill(lawn,'#90a96f');
 for(const [kind,,,,,ring] of city.zones)if(kind==='water')fill(ring,'#4f8188');
 const roads=city.zones.filter(f=>f[0]==='road'&&f[4]>=0);
 g.lineJoin='round';g.lineCap='round';
 for(const layer of [0,1,2]){
  for(const row of roads){
   const w=Math.max(4,city.width(row)||6);
   if(layer===2&&w<11)continue;
   trace(row[5]);g.lineWidth=layer===2?1.75:w+(layer===0?4.5:0);
   g.strokeStyle=['#d0cbbb','#727777','#d9cc9c'][layer];g.stroke();
  }
 }
 for(const [,,path] of Object.values(map.trails)){
  trace(path);g.strokeStyle='#b6ae94';g.lineWidth=4;g.stroke();
 }
 trace(map.runway);g.strokeStyle='#979a93';g.lineWidth=60;g.stroke();
 g.setTransform(1,0,0,1,0,0);
 for(let i=0;i<118000;i++){
  g.fillStyle=i%2?'#223a2526':'#fffce516';g.fillRect(random()*size,random()*size,1+random()*3,1+random()*2);
 }
 return canvas;
}
export function flightCity(v,map,runway,gate){
 const {T,scene}=v,city=map.city;
 let seed=28635;
 const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const image=prepareAerial(),canvas=mapCanvas(city,map,random);
 const street=city.streets();

 // The simulator reads zero on the runway. Match its slightly uneven
 // surveyed surface and taper back to the city datum outside the airfield.
 function datum(x,z){
  const [along,side]=runway.locate(x,z);
  const d=Math.max(Math.abs(side)-40,-along,along-runway.length);
  return d>=260?0:city.ground(x,z)*(1-clamp(d/260,0,1));
 }
 const ground=new T.PlaneGeometry(span,span,72,72).rotateX(-Math.PI/2);
 ground.translate(west+span/2,0,north+span/2);
 const vertices=ground.attributes.position;
 for(let i=0;i<vertices.count;i++){
  const x=vertices.getX(i),z=vertices.getZ(i);
  // Keep the georeferenced underlay below the actual survey, including
  // lake shores. The detailed terrain meshes carry the mountain relief.
  vertices.setY(i,Math.min(0,city.ground(x,z)||0)-1.8);
 }
 const roofs=[],walls=[],roofUV=[],wallUV=[],roofIndex=[],wallIndex=[],roofColors=[],wallColors=[];
 const grid=new Map(),key=(x,z)=>Math.floor(x/128)+','+Math.floor(z/128);
 const rgb=new T.Color(),g=canvas.getContext('2d');
 g.setTransform(scale,0,0,scale,-west*scale,-north*scale);
 // Match the key light of the flight scene. Paint the extrusion *after*
 // the satellite image so the base of each shadow touches its building.
 function shadow(ring,height){
  if(height<6)return;
  const h=Math.min(175,height),dx=-h*v.key.position.x/v.key.position.y,dz=-h*v.key.position.z/v.key.position.y;
  g.beginPath();
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){
   const [x,z]=ring[j],[a,b]=ring[i];
   if((a-x)*dz-(b-z)*dx<0)continue;
   g.moveTo(x,z);g.lineTo(a,b);g.lineTo(a+dx,b+dz);g.lineTo(x+dx,z+dz);g.closePath();
  }
  g.fillStyle=height>25?'#18293946':'#2132422c';g.fill();
 }
 const blocks=new Map(),active=new Set();
 function parcel(x,z){
  const a=Math.floor(x/1200),b=Math.floor(z/1200),id=a*256+b;
  if(!blocks.has(id))blocks.set(id,{x:a*1200+600,z:b*1200+600,buildings:[],roads:[]});
  return blocks.get(id);
 }
 function building(ring,height,draw=false,family=-1,hospital=null){
  if(!ring||ring.length<3||!Number.isFinite(height)||height<1.5)return;
  let count=ring.length;
  if(ring[0][0]===ring.at(-1)[0]&&ring[0][1]===ring.at(-1)[1])count--;
  if(count<3)return;
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity,area=0;
  for(let i=0;i<count;i++){
   const [x,z]=ring[i],[X,Z]=ring[(i+1)%count];
   l=Math.min(x,l);r=Math.max(x,r);t=Math.min(z,t);b=Math.max(z,b);area+=x*Z-z*X;
  }
  if(Math.abs(area)<2)return;
  const x=(l+r)/2,z=(t+b)/2,[d,side]=runway.locate(x,z);
  if(Math.abs(side)<85&&d> -350&&d<runway.length+350)return;
  // Outer streets level each footprint at its first surveyed point.
  // Open rings come from the binary air tiles, closed ones from the core.
  const outer=family>=0&&ring.length===count;
  const y=outer?city.ground(...ring[0]):city.ground(x,z),top=height+y;
  if(draw!=='mesh'){
  const block={l,r,t,b,ring,top};
  for(let X=Math.floor(l/128);X<=Math.floor(r/128);X++)for(let Z=Math.floor(t/128);Z<=Math.floor(b/128);Z++){
   const id=X+','+Z;let bucket=grid.get(id);if(!bucket){bucket=[];grid.set(id,bucket);}bucket.push(block);
  }
  shadow(ring,height);
  if(draw)parcel(x,z).buildings.push(hospital?[ring,height,family,hospital]:[ring,height,family]);
  return;
  }
  if(hospital){
   const start=roofs.length/3,flat=[];rgb.set(hospital.roof);
   for(let i=0;i<count;i++){
    const [a,b]=ring[i];flat.push(a,b);roofs.push(a,top,b);roofUV.push(5/256,1-5/256);roofColors.push(rgb.r,rgb.g,rgb.b);
   }
   for(const id of T.triangulate(flat))roofIndex.push(start+id);
   childrensHospitalFaces(hospital,y-4,y,(material,A,B,C,D,tint)=>{
    const j=walls.length/3,U=(material==='glass'?42:3)/256,V=1-(material==='glass'?34:5)/256;
    // Same recesses and band partitions as the street shells, baked into the
    // existing facade atlas batch rather than a new aerial material.
    walls.push(...B,...A,...D,...C);wallIndex.push(j,j+1,j+2,j+2,j+3,j);
    wallUV.push(U,V,U,V,U,V,U,V);rgb.set(tint);
    const a=A[0]-B[0],b=A[2]-B[2],len=Math.hypot(a,b)||1;
    const sun=.71+.17*(b*.55+a*.83)/len*Math.sign(area);
    for(const p of [B,A,D,C]){
     const k=sun*(.66+.34*(p[1]-y+4)/(height+4));wallColors.push(rgb.r*k,rgb.g*k,rgb.b*k);
    }
   });
   return;
  }
  const look=shellStyle(ring,height,family);
  const seed=Math.abs(Math.round(x*31+z*47)),crown=hipRoof(ring,height,look)??roofProfile(ring,height,family);
  const tone=family===2?['#99aeb5','#9eafbb','#bec2ba'][seed%3]:
    ['#bbb9ab','#c5c1b9','#d5cbb9','#bdbbb0','#96a6a8','#c6957d'][seed%6];
  const glass=family===5||height>65,wide=family===2||family===3;
  const level=(a,b,h)=>!outer&&crown?.slopes?city.ground(a,b)+h-y:h;
  const tint=glass?'#aec9d5':wide?'#dadede':['#eee3d2','#e7e3d8','#efd6c5','#d5d8d5'][seed%4];
  const wardFace=!crown?hepingWardSouthFace(ring,height,family):-1;
  function shell(points,n,low,high,color,cap){
   const start=roofs.length/3,flat=[];
   for(let i=0;i<n;i++){
   const [a,c]=points[i],[A,C]=points[(i+1)%n],len=Math.hypot(A-a,C-c);
   const eave=level(a,c,high);
   roofs.push(a,eave,c);roofUV.push(a/22,c/22);flat.push(a,c);
   rgb.set(color);roofColors.push(rgb.r,rgb.g,rgb.b);
   if(len<.03)continue;
   if(!cap&&i===wardFace){
    const sun=.71+.17*((C-c)*.55+(A-a)*.83)/len*Math.sign(area);
    hepingWardBands(low,y,(u,v,lo,hi,pane)=>{
     const j=walls.length/3,ua=a+(A-a)*u,uc=c+(C-c)*u,va=a+(A-a)*v,vc=c+(C-c)*v;
     walls.push(ua,lo,uc,va,lo,vc,va,hi,vc,ua,hi,uc);
     wallIndex.push(j,j+1,j+2,j+2,j+3,j);
     // Sample a solid interior texel, avoiding atlas frames and their UV seams.
     const U=(pane?42:3)/256,V=1-(pane?34:5)/256;
     wallUV.push(U,V,U,V,U,V,U,V);
     rgb.set(pane?0x596b76:0xe5e2d9);
     for(const h of [lo,lo,hi,hi]){
      const shade=sun*(.66+.34*(h-low)/(high-low));
      wallColors.push(rgb.r*shade,rgb.g*shade,rgb.b*shade);
     }
    });
    continue;
   }
   const j=walls.length/3;
   walls.push(a,low,c,A,low,C,A,level(A,C,high),C,a,eave,c);
   wallIndex.push(j,j+1,j+2,j+2,j+3,j);
   // Align whole bays with each corner. Keep the service floor opaque.
   const u=(seed%4)/4,w=Math.max(1,Math.round(len/(look?.bay??(glass?1.68:wide?4.25:2.75))))/4;
   const floors=Math.max(1,Math.round((high-y)/(wide?4.9:3.15)))/4;
   if(cap)wallUV.push(0,0,0,0,0,0,0,0);
   else wallUV.push(u,-.31,u+w,-.31,u+w,floors,u,floors);
   const sun=.71+.17*((C-c)*.55+(A-a)*.83)/len*Math.sign(area);
   rgb.set(cap?color:look?.wall??tint);
   for(let n=0;n<4;n++){
    const s=sun*(n<2?.66:1);wallColors.push(rgb.r*s,rgb.g*s,rgb.b*s);
   }
   }
   for(const id of T.triangulate(flat))roofIndex.push(id+start);
  }
  const ledge=crown?y+crown.base:top;
  shell(ring,count,y-4,ledge,tone,false);
  if(crown?.slopes){
   rgb.set(crown.color);
   for(const face of crown.slopes)for(const [a,h,b] of face){
    roofIndex.push(roofs.length/3);
    roofs.push(a,level(a,b,y+h),b);roofUV.push(a/9,b/9);roofColors.push(rgb.r,rgb.g,rgb.b);
   }
  }else if(crown)shell(crown.plan,4,ledge,top,crown.color,true);
 }
 // No random building heights. Draw only roofs the street streamer has
 // not yet built. The same registered solids are used when testing clearance.
 const pending=new Map(),tiles=new Map(),paintMeshes=[];
 for(const args of street.pending){
  const [ring,top,base,color,type]=args;
  if(base===0&&top>1.5)pending.set(ring,top);
  if(top!==base||!['pavement','junction-pavement','lane-markings'].includes(type))continue;
  const paint=type==='lane-markings';
  const [x,z]=ring[0],key=Math.floor(x/1400)+','+Math.floor(z/1400)+'/'+paint;
  if(!tiles.has(key))tiles.set(key,{pos:[],indices:[],colors:[],paint});
  const {pos,indices,colors}=tiles.get(key),start=pos.length/3;
  const flat=[];
  rgb.set(color);
  for(let i=0;i<ring.length-1;i++){
   const [a,b]=ring[i];
   flat.push(a,b);pos.push(a,(args[11]??city.ground(a,b))+top,b);
   colors.push(rgb.r,rgb.g,rgb.b);
  }
  for(const i of T.triangulate(flat))indices.push(start+i);
 }
 const asphalt=v.material({side:T.DoubleSide,vertexColors:true},true);
 const stripe=roadPaint(v.material({side:T.DoubleSide,vertexColors:true},true));
 for(const {pos,indices,colors,paint} of tiles.values()){
  if(!indices.length)continue;
  const geo=v.geometry(pos,indices);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=v.mesh(scene,geo,paint?stripe:asphalt,paint?'合肥 · 标线':'合肥 · 路面');
  if(paint){mesh.userData.roadPaint=true;mesh.renderOrder=1;paintMeshes.push(mesh);}
 }
 const ready=!!image.naturalWidth;
 if(ready)applyAerial();
 for(const ring of new Set(street.solids)){
  building(ring,street.heights.get(ring)??pending.get(ring),pending.has(ring));
  pending.delete(ring);
 }
 for(const [h,family,ring] of street.extra){
  building(ring,h,pending.has(ring),family);pending.delete(ring);
 }
 for(const [ring,h] of pending)building(ring,h,true);
 building(map.terminal,11.6);building(map.hangar,17.8);
 g.setTransform(1,0,0,1,0,0);
 function surface(x,z){
  let h=Math.max(0,city.ground(x,z));
  for(const block of grid.get(key(x,z))??[]){
   const {l,r,t,b,ring,top}=block;
   if(x<l||x>r||z<t||z>b||top<h)continue;
   let inside=false;
   for(let i=0,j=ring.length-1;i<ring.length;j=i++){
    const [a,c]=ring[i],[A,C]=ring[j];
    if((z>c)!==(z>C)&&x<a+(A-a)*(z-c)/(C-c))inside=!inside;
   }
   if(inside)h=top;
  }
  h=Math.max(h,city.airfield?.heightAt(x,z)??-Infinity);
  return Math.max(0,h-datum(x,z));
 }
 function facadeMap(facade){
  const image=cityFacadeCanvas(facade);
  const tex=v.texture(image);tex.wrapS=tex.wrapT=T.RepeatWrapping;
  return v.material({map:tex,side:T.DoubleSide,vertexColors:true},true);
 }
 const roofMaterial=facadeMap(false),wallMaterial=facadeMap(true);
 const streetColor=v.material({color:0x737775,side:T.DoubleSide},true);
 // Fade peripheral meshes into the same georeferenced texels as the
 // underlay. Leave a half-diagonal plus a movement margin for prefetching.
 const visibleRadius={value:3650};
 function distant(material){
  material.onBeforeCompile=shader=>{
   flightSeason(shader);
   shader.uniforms.flightAtlas={value:texture};
   shader.uniforms.visibleRadius=visibleRadius;
   const uv='varying vec2 flightXZ;\n';
   shader.vertexShader=uv+shader.vertexShader.replace('#include <begin_vertex>',
    '#include <begin_vertex>\n flightXZ=position.xz;');
   shader.fragmentShader=uv+'uniform sampler2D flightAtlas; uniform float visibleRadius;\n'+
    shader.fragmentShader.replace('#include <opaque_fragment>',`
     vec2 region=(flightXZ-vec2(${west},${north}))/${span}.0;
     region.y=1.-region.y;
     float dist=distance(cameraPosition.xz,flightXZ);
     float lod=smoothstep(visibleRadius-1500.,visibleRadius,dist);
     // Resolve distant roof / wall contrast gradually once a typical
     // storefront is narrower than a screen pixel. Keep full outlines.
     float footprint=max(length(dFdx(flightXZ)),length(dFdy(flightXZ)));
     vec3 base=seasonLand(texture2D(flightAtlas,region).rgb);
     float detail=.21*smoothstep(1.8,9.,footprint)*smoothstep(350.,2400.,cameraPosition.y);
     outgoingLight=mix(outgoingLight,base,mix(detail,1.,lod));
     #include <opaque_fragment>`);
  };
 }
 for(const material of [roofMaterial,wallMaterial,streetColor])distant(material);
 function batch(parent,name,pos,indices,uv,colors,material){
  if(!indices.length)return;
  const geo=v.geometry(pos,indices,uv);geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  v.mesh(parent,geo,material,name);
  pos.length=indices.length=uv.length=colors.length=0;
 }
 function makeBlock(tile){
  const root=new T.Group();
  for(const [ring,height,family,hospital] of tile.buildings)building(ring,height,'mesh',family,hospital);
  batch(root,'合肥 · 屋顶',roofs,roofIndex,roofUV,roofColors,roofMaterial);
  batch(root,'合肥 · 楼宇',walls,wallIndex,wallUV,wallColors,wallMaterial);
  const pos=[],indices=[];
  for(const [w,x,z,X,Z] of tile.roads){
   const k=w*.5/(Math.hypot(X-x,Z-z)||1),a=k*(Z-z),b=k*(x-X);
   const y=city.ground(x,z)+.04,Y=city.ground(X,Z)+.04,i=pos.length/3;
   pos.push(x-a,y,z-b,x+a,y,z+b,X+a,Y,Z+b,X-a,Y,Z-b);
   indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  if(indices.length)v.mesh(root,v.geometry(pos,indices),streetColor,'合肥 · 外围道路');
  tile.root=root;scene.add(root);active.add(tile);
 }
 function retire(tile){
  for(const mesh of tile.root.children)v.releaseGeometry(mesh.geometry);
  scene.remove(tile.root);active.delete(tile);tile.root=null;
 }
 function paintPath(points,width,color){
  g.strokeStyle=color;g.lineWidth=width;g.beginPath();
  for(const [x,z] of points)g.lineTo(x,z);
  g.stroke();
 }
 function addRoad(width,points){
  paintPath(points,Math.max(width,3),'#666c7088');
  for(let i=1;i<points.length;i++){
   const [x,z]=points[i-1],[X,Z]=points[i];
   parcel((x+X)/2,(z+Z)/2).roads.push([width,x,z,X,Z]);
  }
 }
 let counts,queue=[],lastX=Infinity,lastZ=Infinity,reach=0;
 function stream(p){
  if(!counts&&binary){
   for(const t of active)retire(t);
   g.save();g.setTransform(scale,0,0,scale,-west*scale,-north*scale);
   let mask=0,duplicate=false;
   counts=vectors(binary,addRoad,(ring,height,draw,family)=>{
    const bit=childrensHospitalAnchor(ring,height,family);
    if(mask&bit)duplicate=true;mask|=bit;
    building(ring,height,draw,family);
   });
   if(mask===7&&!duplicate)for(const hospital of childrensHospitalShells)
    building(hospital.ring.slice(0,-1),hospital.height,true,4,hospital);
   for(const [,w,path] of city.transport.rivers)paintPath(path,w,'#4d808ca6');
   for(const [,,,path] of city.transport.rail)paintPath(path,4,'#494440ad');
   for(const [,,,w,,path] of city.transport.decks)paintPath(path,w,'#767776cc');
   g.restore();texture.needsUpdate=true;reach=0;
  }
  visibleRadius.value=Math.min(9400,3650+Math.max(0,p.altitude)*1.2);
  const range=Math.ceil(visibleRadius.value/300)*300+1150;
  if(range!==reach||Math.hypot(lastX-p.x,lastZ-p.z)>230){
   reach=range;lastX=p.x;lastZ=p.z;queue=[];
   for(const t of blocks.values()){
    t.distance=Math.hypot(t.x-p.x,t.z-p.z);
    if(!t.root&&t.distance<range)queue.push(t);
    if(t.root&&t.distance>range+850)retire(t);
   }
   queue.sort((a,b)=>b.distance-a.distance);
  }
  const start=performance.now();
  while(queue.length){
   makeBlock(queue.pop());
   if(performance.now()-start>4)break;
  }
  p.airHouses=counts?.houses??0;p.airRoads=counts?.roads??0;p.airTiles=active.size;
 }
 ground.computeVertexNormals();
 const texture=v.texture(canvas);
 const tileLayer=streetLayer(v,street,texture,paintMeshes);
 function applyAerial(){
  if(!image.naturalWidth)return;
  g.save();g.setTransform(1,0,0,1,0,0);
  g.globalAlpha=.85;g.imageSmoothingQuality='high';
  g.drawImage(image,0,0,size,size);g.restore();
 }
 let closed=false;
 function fallbackCover(){city.cover.ready.then(tintCover);}
 function tintCover(){
  if(closed)return;
  city.cover.paint(g,size);
  texture.needsUpdate=true;
 }
 function loadAerial(){
  if(closed)return;
  if(!ready&&image.naturalWidth){
   applyAerial();
   // Late image decode. Use just the owning cell for each footprint.
   g.save();g.setTransform(scale,0,0,scale,-west*scale,-north*scale);
   for(const [id,rows] of grid)for(const b of rows){
    if(key(b.l,b.t)===id)shadow(b.ring,b.top-city.ground((b.l+b.r)/2,(b.t+b.b)/2));
   }
   g.restore();texture.needsUpdate=true;
  }
  city.cover.ready.then(tintCover);
 }
 if(image.complete)loadAerial();
 else{
  image.addEventListener('load',loadAerial,{once:true});
  image.addEventListener('error',fallbackCover,{once:true});
 }
 const underlay=v.material({map:texture,roughness:1});
 underlay.onBeforeCompile=shader=>{
  flightSeason(shader);
  shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',
   '#include <map_fragment>\n diffuseColor.rgb=seasonLand(diffuseColor.rgb);');
 };
 v.mesh(scene,ground,underlay,'合肥 · 地形路网');
 const horizon=new T.PlaneGeometry(110000,110000).rotateX(-Math.PI/2);
 const floor=v.mesh(scene,horizon,v.material({color:0x86976f}),'远郊');
 floor.position.y=-160;
 scene.fog=new T.Fog(0xcddce3,1350,12400);
 function mini(g,p){
  const range=clamp(2320+p.altitude*3.8,2320,9900),s=196/range;
  g.fillStyle='#687c66';g.fillRect(0,0,196,196);
  g.drawImage(canvas,98+(west-p.x)*s,98+(north-p.z)*s,span*s,span*s);
  g.fillStyle='#17293144';g.fillRect(0,0,196,196);
  return s;
 }
 return {surface,datum,mini,render:tileLayer.render,update(p,time=p.seconds){
   stream(p);city.regional?.update(p.x,p.z,time,true);city.airfield?.update(p,time,0,true,gate);city.cover.update(p.x,p.z,p.altitude,true);city.transit.update(p.x,p.z,p.altitude,p.seconds,true);
   p.margin=Math.min(p.x-west,west+span-p.x,p.z-north,north+span-p.z);
   p.satellite=!!image.naturalWidth;
   floor.position.x=p.x;floor.position.z=p.z;},
  dispose(){closed=true;tileLayer.dispose();image.removeEventListener('load',loadAerial);image.removeEventListener('error',fallbackCover);ground.dispose();horizon.dispose();}};
}

// Render the original batches in a single depth pass with the aircraft.
// Keep street ownership, culling state, materials and GPU buffers intact.
// Project the same georeferenced imagery onto distant terrain and land
// parcels. Distance is per fragment, so tile boundaries never control the fade.
// Apply the same broad shifts to the three aerial LODs. Grey roads, water
// and roof pixels have no green excess and keep their surveyed colours.
function flightSeason(shader){
 shader.uniforms.mzSeason=seasonUniform;
 shader.fragmentShader=`uniform float mzSeason;
 vec3 seasonLand(vec3 c){
  float plants=smoothstep(.007,.058,min(c.g-c.r,c.g-c.b));
  vec3 tint=mzSeason<.5?vec3(1.07,1.10,.9):mzSeason<1.5?vec3(.94,1.02,1.):mzSeason<2.5?vec3(1.46,.968,.705):vec3(1.16,.825,.78);
  return c*mix(vec3(1.),tint,plants);
 }
 `+shader.fragmentShader;
}
function projectedGround(v,source,texture){
 const m=v.material({map:texture,color:source.color,vertexColors:source.vertexColors,
   side:v.T.DoubleSide,roughness:1});
 m.onBeforeCompile=shader=>{
  flightSeason(shader);
  const varying='varying vec3 flightMetres;\n';
  shader.vertexShader=varying+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\n flightMetres=(modelMatrix*vec4(position,1.)).xyz;');
  shader.fragmentShader=varying+shader.fragmentShader.replace('#include <map_fragment>','')
   .replace('#include <color_fragment>',`#include <color_fragment>
    vec2 aerialUV=(flightMetres.xz-vec2(${west},${north}))/${span}.0;
    aerialUV.y=1.0-aerialUV.y;
    float height=max(0.,cameraPosition.y-flightMetres.y);
    float range=distance(flightMetres.xz,cameraPosition.xz);
    float fade=max(smoothstep(480.,3670.,range),
      .64*smoothstep(120.,740.,height)+.36*smoothstep(650.,3650.,height));
    vec3 aerialTone=texture2D(map,aerialUV).rgb;
    // At lower altitudes retain the sharp polygon boundaries of small
    // parks and courtyards while borrowing the tone of their district.
    vec3 variation=clamp(.58+1.13*aerialTone,vec3(.72),vec3(1.15));
    diffuseColor.rgb=seasonLand(mix(diffuseColor.rgb*mix(vec3(1.),variation,smoothstep(105.,550.,height)),aerialTone,fade));`);
 };
 return m;
}

function streetLayer(v,{world,details,batches,trees},texture,paintMeshes){
 const {T,scene}=v,projected=new Map();
 const merged=new Set(batches.map(item=>item.mesh));
 const replaced=new Set(batches.flatMap(item=>item.parts.map(part=>part.mesh)));
 const fixed=[],near=[],treeGroups=[],selected=[];
 const landmark=/骆岗公园 · 步道|原骆岗机场|骆岗机场 · 停机坪|大机库演艺中心|高架桥|体育场|奥体中心|合肥南站|大剧院|博物馆|大蜀山 · 山顶/;
 for(const obj of world.children){
  if(replaced.has(obj))continue;
  const data=obj.userData;
  if(data.infillTransit||data.landCover){fixed.push(obj);continue;}
  if(data.treeVisibility){treeGroups.push(obj);continue;}
  if(obj.isMesh&&(data.surveyMesh||merged.has(obj)||obj.renderOrder===-30&&obj.name)){
   const order=obj.renderOrder;
   const parcel=order===-20||order===-19.98||order===-18.98||order===-19||order===-18.5;
   if((order===-30||parcel)&&obj.material.color){
    const source=obj.material;
    if(!projected.has(source))projected.set(source,projectedGround(v,source,texture));
    const proxy=new T.Mesh(obj.geometry,projected.get(source));
    proxy.name=obj.name;proxy.renderOrder=order;
    obj.updateMatrix();proxy.matrixAutoUpdate=false;proxy.matrix.copy(obj.matrix);
    if(parcel){
     const b=obj.geometry.boundingSphere;
     near.push({obj:proxy,x:b.center.x,z:b.center.z,reach:4050+b.radius});
    }else fixed.push(proxy);
   }else fixed.push(obj);
   continue;
  }
  const placement=details.get(obj);
  if(placement&&!data.wheels){
   near.push({obj,x:placement[0],z:placement[1],reach:data.facadeDetail?440:1150});
   continue;
  }
  if(obj.isGroup&&landmark.test(obj.name)){
   // Groups such as the runway are culled independently in the walking
   // game. Keep the original world matrices for their individual batches.
   obj.updateMatrixWorld(true);
   obj.traverse(child=>{
    if(!child.isMesh||child.isSkinnedMesh||child.isInstancedMesh||!child.geometry.attributes.position)return;
    const geo=child.geometry;
    if(!geo.boundingSphere)geo.computeBoundingSphere();
    const b=geo.boundingSphere.clone().applyMatrix4(child.matrixWorld);
    if(b.radius<1.5)return;
    const mesh=new T.Mesh(geo,child.material);
    mesh.name=child.name||obj.name;mesh.matrixAutoUpdate=false;
    mesh.matrix.copy(child.matrixWorld);mesh.renderOrder=child.renderOrder;
    near.push({obj:mesh,x:b.center.x,z:b.center.z,reach:b.radius+(b.radius>14?7500:720)});
   });
  }
 }
 const saved=[];
 let x=Infinity,z=Infinity,y=Infinity;
 function render(renderer,camera){
  const p=camera.position;
  if((p.x-x)**2+(p.z-z)**2+(p.y-y)**2>24**2){
   x=p.x;z=p.z;y=p.y;selected.length=0;
   for(const tile of near){
    if((tile.x-x)**2+(tile.z-z)**2+y*y<tile.reach**2)selected.push(tile.obj);
   }
   if(y<2100)trees.update(x,z,y>95,true,false);
  }
  const first=scene.children.length;
  const focal=.5*projectionHeight.value*camera.projectionMatrix.elements[5];
  const markings=p.y<230+1.5*focal;
  for(const mesh of paintMeshes)mesh.visible=markings;
  function borrow(obj){
   if(!markings&&obj.userData.roadPaint)return;
   // Only skip isolated meshes whose entire sphere projects to less
   // than a pixel. Never use the unit sphere of an instanced batch.
   if(p.y>800&&obj.isMesh&&!obj.isInstancedMesh&&obj.renderOrder>=0){
    const sphere=obj.geometry.boundingSphere;
    if(sphere&&sphere.radius*obj.matrix.getMaxScaleOnAxis()*2*focal<(p.y-500)*.7)return;
   }
   saved.push(obj.visible);obj.visible=true;scene.children.push(obj);
  }
  try{
   for(const obj of fixed)borrow(obj);
   for(const obj of selected)borrow(obj);
   if(y<2100)for(const obj of treeGroups)borrow(obj);
   renderer.render(scene,camera);
  }finally{
   for(let i=0;i<saved.length;i++)scene.children[first+i].visible=saved[i];
   scene.children.length=first;saved.length=0;
  }
 }
 return {render,dispose(){selected.length=0;fixed.length=0;near.length=0;}};
}
