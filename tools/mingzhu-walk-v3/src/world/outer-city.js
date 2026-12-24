import {shellStyle,hipRoof,estateRelief,roofProfile,hepingWardSouthFace,hepingWardBands,childrensHospitalShells,childrensHospitalPresent,childrensHospitalFaces} from '../buildings/roof-profile.js';
import {hubFinish} from '../landmarks/hub-kit.js';
import {roadLanes,laneSplit} from '../roads/street-navigation.js';
// WGS84 survey coordinates have already been projected to the same local metre grid.
// Reuse the aerial rings, facade atlas and roof generator without a second scene download.
import {outerFootprints,cityFacadeCanvas} from './flight-city.js';
import {cityFinish,paneRelief} from '../rendering/city-surfaces.js';
import {atmosphere} from '../environment/atmosphere.js';

// Keep the outer tiles batched. A stable ID per wall prevents rooms changing
// occupancy when the player crosses a streaming boundary.
function outerGlass(material){
 material.defines={...material.defines,MZ_OUTER_WINDOW:1};
 material.onBeforeCompile=s=>{
  s.uniforms.streetDay=atmosphere.day;s.uniforms.streetLate=atmosphere.late;
  s.vertexShader='attribute vec3 bayData; flat varying vec3 bays,faceNormal;\n'+s.vertexShader.replace(
   '#include <begin_vertex>','#include <begin_vertex>\n bays=bayData;faceNormal=normal;');
  s.fragmentShader=estateRelief+'uniform float streetDay,streetLate; flat varying vec3 bays,faceNormal;\n'+paneRelief+'\n'+s.fragmentShader.replace(
   '#include <map_fragment>',`#include <map_fragment>
      vec3 delta=cameraPosition-districtSurfacePosition;
      float nearWindow=1.-smoothstep(33.,136.,length(delta));
      vec2 r=vMapUv*4.;
      vec2 px=max(fwidth(r),vec2(.001));
      float clarity=1.-smoothstep(.095,.37,max(px.x,px.y));
      vec2 windowUV=fract(r);
      vec2 aperture=smoothstep(vec2(.151,.258)-px,vec2(.151,.258)+px,windowUV)*
          (1.-smoothstep(vec2(.849,.846)-px,vec2(.849,.846)+px,windowUV));
      float pane=aperture.x*aperture.y;
      float room=fract(dot(floor(r),vec2(.87213,.35263))+bays.z);
      float lightTime=.60+.32*streetLate;
      float homeLight=smoothstep(lightTime-.028,lightTime+.028,room)*pane*(1.-streetDay)*clarity;
      if(nearWindow>.001){
       vec3 viewDir=normalize(delta);
       vec3 face=gl_FrontFacing?faceNormal:-faceNormal;
       vec3 ray=reflect(-viewDir,face);
       vec3 tint=mix(vec3(.065,.092,.111),vec3(.29,.395,.53),smoothstep(-.165,.39,ray.y));
       vec3 framed=paneInterior(tint,(windowUV-vec2(.151,.258))/vec2(.698,.588),viewDir,face,px,room);
       float post=1.-smoothstep(.007,.022+px.x,abs(windowUV.x-.468));
       diffuseColor.rgb=mix(diffuseColor.rgb,framed,pane*nearWindow*clarity*(1.-post)*.66);
       // Slim air-conditioning units below selected upper windows and
       // staggered washing behind the glass. All masks fade before subpixel.
       if(r.y>1.&&clarity>.02){
         vec2 q=(windowUV-vec2(.663,.127))/vec2(.26,.164);
         float detail=1.-smoothstep(.011,.058,max(px.x,px.y));
         float aa=.007+max(px.x,px.y)*3.;
         float cabinet=step(.39,fract(bays.z))*step(.33,room)*detail;
         float box=1.-smoothstep(.5-aa,.5+aa,max(abs(q.x),abs(q.y)));
         float fan=1.-smoothstep(.29-aa,.32+aa,length((q-vec2(.16,0.))*vec2(1.37,.84)));
         float grille=smoothstep(.2,.4,-q.x)*.08*(1.+sin(q.y*32.));
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.56,.552,.512)*(.9-.51*fan-grille+.17*q.y),box*cabinet);
         vec2 cloth=vec2((windowUV.x-.27)*5.,(windowUV.y-.46)*4.);
         float fold=fract(cloth.x);
         float laundry=step(room,.17)*step(.24,fract(bays.z))*detail*pane;
         vec2 h=abs(vec2(fold-.5,cloth.y-.28));
         laundry*=(1.-smoothstep(.31,.42,h.x))*(1.-smoothstep(.313,.384,h.y))*step(-.01,cloth.x)*step(cloth.x,1.99);
         diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.51,.39,.32),vec3(.37,.48,.66),step(1.,cloth.x)),laundry*.72);
       }
       float border=1.-smoothstep(.001,.037+px.x,min(r.x,bays.x-r.x));
       float upright=1.-smoothstep(.006,.022+px.x,abs(fract(r.x+.5)-.5));
       diffuseColor.rgb*=1.+nearWindow*clarity*(border*(r.x<bays.x*.5?.32:-.32)-upright*.156);
       diffuseColor.rgb*=1.-(1.-smoothstep(.31,1.25,r.y))*nearWindow*.48;
       diffuseColor.rgb=estateDetail(diffuseColor.rgb,r,px,floor(bays.z),clarity);
      }
    `).replace('#include <emissivemap_fragment>',`#include <emissivemap_fragment>
      totalEmissiveRadiance+=homeLight*mix(vec3(.62,.369,.156),vec3(.37,.495,.58),step(.914,room));
    `);
 };
 return material;
}
import {roadPaint} from '../core/render-budget.js';

function wardWindow(T){
 // Instance tints are enabled only for this one location. Three's clone()
 // does not copy the shared material's onBeforeCompile shader function.
 const source=hubFinish(T,'window'),local=source.clone();
 local.vertexColors=true;local.onBeforeCompile=source.onBeforeCompile;
 local.customProgramCacheKey=()=>source.customProgramCacheKey()+'/heping-ward-tint';
 return local;
}

export function outerDoor(i,building,outer,palette){
 const [height,family,ring]=building,[face,j,retail]=outer.entrance[i];
 if(face==null)return;
 const [a,b]=ring[face],[c,d]=ring[face+1],w=Math.hypot(d-b,c-a);
 const s=(d-b)/w,t=(a-c)/w,h=Math.atan2(s,t);
 const x=(a+c)/2+1.22*s,z=(b+d)/2+1.22*t;
 // The flight binary stores survey families (infill/compile.py), not the indoor kind.
 const road=outer.roads[j][2]||'街坊支路',kind=[0,0,4,1,3,2][family]??0;
 const area=palette.indexOf(kind===4?'industry':kind===2?'business':kind===0?'home':'mixed')+1;
 const levels=Math.max(1,Math.min(90,Math.round(height/(kind===4?5:3.15))));
 const row=[2**41+i,x,z,h,kind,levels,w<11?0:w<24?1:kind===0&&w>=34?3:2,Math.min(6,w-.1),'',road,null,true,height,area];
 if(retail){
  row[14]=[];
  for(const side of [-1,1])if(retail&(side===-1?1:2)){
   const shift=side*Math.min(5.9,w*.29);
   row[14].push([x-t*shift,z+s*shift,h,Math.min(5,w*.32)]);
  }
  row[7]=Math.min(row[7],w*.23);
 }
 return row;
}
const span=224,key=(i,j)=>i*4096+j,cell=x=>Math.floor(x/span);
const tones=[0xd8cbb9,0xbac6c5,0xc6bcae,0xe3d9ce,0xbab0a3,0xd2bca5];
export async function outerCity(T,world,ground,fill){
 const {outer}=fill,root=new T.Group(),tiles=new Map(),live=new Set(),doors=[];
 const houses=await outerFootprints();
 if(houses.length!==outer.entrance.length)throw Error('外围建筑与街道版本不一致');
 root.name='全域 · 外围街巷';world.add(root);
 function tile(x,z){
  const i=cell(x),j=cell(z),id=key(i,j);
  if(!tiles.has(id))tiles.set(id,{x:(i+.5)*span,z:(j+.5)*span,houses:[],roads:[]});
  return tiles.get(id);
 }
 const pause=()=>new Promise(resolve=>setTimeout(resolve,0));
 const supplemental=childrensHospitalPresent(houses)?childrensHospitalShells:[];
 for(let i=0;i<houses.length;i++){
  const [height,,ring]=houses[i];
  fill.addOuter(ring,height);
  tile(...ring[0]).houses.push(i);
  const row=outerDoor(i,houses[i],outer,fill.districts.palette);
  if(row)doors.push(row);
  if(i%8192===8191)await pause();
 }
 // New visual shells have no door rows and never enter the survey ID array.
 for(const part of supplemental){
  fill.addOuter(part.ring,part.height);
  const t=tile(...part.ring[0]);(t.supplemental??=[]).push(part);
 }
 for(const [i,[,id,,,level,path]] of outer.roads.entries()){
  if(level!==0)continue;
  for(let j=1;j<path.length;j++){
   const [x,z]=path[j-1],[X,Z]=path[j],dx=X-x,dz=Z-z;
   const count=Math.ceil(Math.hypot(dx,dz)/75);
   for(let k=0;k<count;k++){
    const a=x+dx*k/count,b=z+dz*k/count,du=dx/count,dv=dz/count;
    tile(a+du/2,b+dv/2).roads.push([a,b,du,dv,id]);
   }
  }
  if(i%3000===2999)await pause();
 }
 function finish(facade){
  const map=new T.CanvasTexture(cityFacadeCanvas(facade));
  map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;
  const mat=new T.MeshStandardMaterial({map,vertexColors:true,roughness:.9,side:T.DoubleSide});
  return facade?outerGlass(mat):mat;
 }
 const street=()=>new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.93,vertexColors:true});
 const mats=[finish(true),finish(false),cityFinish(street(),'asphalt'),roadPaint(cityFinish(street(),'roadPaint')),
   cityFinish(street(),'concrete'),cityFinish(street(),'pavers')];
 // One shared canvas per marking. Change the tidal arrow without replacing
 // geometry, reloading a tile or generating a separate texture for each road.
 const tidal=Object.values(outer.tags).find(t=>t.tidal);
 let lastPeriod;
 function stencil(n,period){
  let mat=mats[n];
  if(!mat){
   const canvas=document.createElement('canvas');canvas.width=128;canvas.height=512;
   const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
   mat=mats[n]=new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,side:T.DoubleSide});
   mat.forceSinglePass=true;
  }
  const canvas=mat.map.image,c=canvas.getContext('2d');
  c.clearRect(0,0,128,512);c.save();
  if(period<0){c.translate(128,512);c.rotate(Math.PI);}
  c.textAlign='center';c.textBaseline='middle';c.font='bold 94px sans-serif';
  c.fillStyle='#f5f2da';
  const letters=n===6?'公交优先':'潮汐车道';
  for(let i=0;i<4;i++)c.fillText(letters[i],64,n===6?70+124*i:153+97*i,118);
  if(n===7){
   c.strokeStyle=period?'#72ffd9':'#ff674e';c.lineWidth=17;c.lineCap='round';c.beginPath();
   if(period){c.moveTo(22,74);c.lineTo(64,25);c.lineTo(106,74);c.moveTo(64,33);c.lineTo(64,94);}
   else{c.moveTo(27,21);c.lineTo(101,93);c.moveTo(101,21);c.lineTo(27,93);}
   c.stroke();
  }
  c.restore();mat.map.needsUpdate=true;
 }
 const color=new T.Color(),names=['楼面','屋面','街道','车道线','混凝土','铺砖','公交优先','潮汐车道','和平路院区南窗','儿童医院蓝玻璃','儿童医院银白外壳'];
 function build(t){
  let look;
  const block=new T.Group(),parts=[],bayData=[];
  function batch(n){return parts[n]??={v:[],uv:[],tint:[],indices:[]};}
  function quad(n,A,B,C,D,tint,w=1,h=1){
   const {v,uv,indices,tint:rgb}=batch(n),i=v.length/3;
   v.push(...A,...B,...C,...D);uv.push(0,0,w,0,w,h,0,h);
   if(n===0){
    const seed=Math.abs(Math.sin(A[0]*.119+A[2]*.271)*211.43)%1;
    for(let j=0;j<4;j++)bayData.push(w*4,h*4,seed+(look?.mode??0));
   }
   color.set(tint);
   for(let j=0;j<4;j++)rgb.push(color.r,color.g,color.b);
   indices.push(i,i+1,i+2,i,i+2,i+3);
  }
  function shell(ring,bottom,top,tint,wardFace=-1){
   const roof=batch(1),start=roof.v.length/3,flat=[];
   color.set(0xb6b6ac);
   for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1];
    flat.push(x,z);roof.v.push(x,top,z);roof.uv.push(x/17,z/17);
    roof.tint.push(color.r,color.g,color.b);
   }
   for(const id of T.triangulate(flat))roof.indices.push(start+id);
   for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i];
    if(i-1===wardFace){
     mats[8]??=wardWindow(T);
     const pt=(u,y)=>[x+(X-x)*u,y,z+(Z-z)*u];
     hepingWardBands(bottom,top-15,(u,v,low,high,glass)=>{
      quad(glass?8:4,pt(v,low),pt(u,low),pt(u,high),pt(v,high),glass?0x344c60:0xe5e2d9);
     });
     continue;
    }
    quad(0,[X,bottom,Z],[x,bottom,z],[x,top,z],[X,top,Z],tint,
     Math.max(1,Math.round(Math.hypot(X-x,Z-z)/(look?.bay??3.6)))/4,Math.max(1,Math.round((top-bottom)/3.15))/4);
   }
  }
  for(const i of t.houses){
   const [height,fam,ring]=houses[i],base=ground(...ring[0]);
   look=shellStyle(ring,height,fam);
   const crown=hipRoof(ring,height,look)??roofProfile(ring,height,fam);
   const high=base+(crown?.base??height);
   shell(ring,base-1,high,look?.wall??tones[i%tones.length],!crown?hepingWardSouthFace(ring,height,fam):-1);
   look=null;
   if(crown?.slopes){
    const roof=batch(1);color.set(crown.color);
    for(const face of crown.slopes)for(const [x,y,z] of face){
     roof.indices.push(roof.v.length/3);
     roof.v.push(x,base+y,z);roof.uv.push(x/9,z/9);roof.tint.push(color.r,color.g,color.b);
    }
   }else if(crown)shell(crown.plan,high,base+height,crown.color);
  }
  for(const part of t.supplemental??[]){
   const {ring,height}=part,base=ground(...ring[0]);
   // Reuse the existing sky-reflecting local window batch and the city metal
   // surface system. No new texture or per-building scene/mat allocation.
   mats[9]??=mats[8]??=wardWindow(T);
   mats[10]??=cityFinish(new T.MeshStandardMaterial({side:T.DoubleSide,roughness:.54,metalness:.095,vertexColors:true}),'galvanized');
   const roof=batch(10),start=roof.v.length/3,flat=[];color.set(part.roof);
   for(const [x,z] of ring.slice(0,-1)){
    flat.push(x,z);roof.v.push(x,base+height,z);roof.uv.push(x/17,z/17);roof.tint.push(color.r,color.g,color.b);
   }
   for(const id of T.triangulate(flat))roof.indices.push(start+id);
   childrensHospitalFaces(part,base-1,base,(material,A,B,C,D,tint)=>quad(material==='glass'?9:material==='stone'?4:10,A,B,C,D,tint));
  }
  for(const [x,z,dx,dz,id] of t.roads){
   const tag=outer.tags[id],w=+tag.width,len=Math.hypot(dx,dz);
   if(len<.05)continue;
   const s=dx/len,c=dz/len;
   const mat=tag.surface==='concrete'?4:tag.surface==='paving_stones'?5:2;
   const lanes=roadLanes(tag,w),split=laneSplit(tag,lanes);
   const pt=(u,v,h)=>{
    const a=x+s*v+c*u,b=z+c*v-s*u;
    return [a,ground(a,b)+h,b];
   };
   function strip(m,u,v,d,length,h,tint){
    const l=u-d/2,r=u+d/2;
    quad(m,pt(l,v,h),pt(l,v+length,h),pt(r,v+length,h),pt(r,v,h),tint);
   }
   const margin=Math.min(w*.18,.75);
   const base=mat===2?0x636669:mat===4?0xaca99f:0xbca595;
   if(tag.priority&&lanes>=3){
    // Split the asphalt into adjoining strips. No coplanar red overlay.
    const d=tag.oneway==='-1'?1:-1,b=w/lanes;
    strip(mat,-d*b/2,-margin,w-b,len+2*margin,.055,base);
    strip(mat,d*(w-b)/2,-margin,b,len+2*margin,.055,0x96564a);
   }else strip(mat,0,-margin,w,len+2*margin,.055,base);
   if(lanes<2)continue;
   if((tag.priority||tag.tidal)&&len>25){
    const dir=tag.tidal||(tag.oneway==='-1'?-1:1),u=tag.tidal?0:-dir*w*(.5-.5/lanes);
    const n=tag.tidal?7:6,v=len*.5,a=.855*dir,d=3.18*dir;
    if(!mats[n])stencil(n,n===7?lastPeriod:0);
    quad(n,pt(u+a,v-d,.145),pt(u-a,v-d,.145),pt(u-a,v+d,.145),pt(u+a,v+d,.145),0xffffff);
   }
   for(const side of [-1,1])strip(3,side*(w/2-.24),0,.13,len,.084,0xecebe0);
   for(let lane=1;lane<lanes;lane++){
    const offset=w*(lane/lanes-.5);
    const reversible=tag.tidal&&Math.abs(lane-lanes/2)===.5;
    const bus=tag.priority&&lane===(tag.oneway==='-1'?lanes-1:1);
    if(reversible||bus){
     const repeat=Math.max(1,Math.round(len/6)),step=len/repeat;
     for(let j=0;j<repeat;j++){
      for(const delta of reversible?[-.14,.14]:[0])strip(3,offset+delta,(j+.12)*step,.15,step*.58,.087,0xf2c552);
     }
    }else if(lane===split){
     const offsets=lanes>=4?[-.155,.155]:[0];
     for(const delta of offsets)strip(3,offset+delta,0,.128,len,.085,0xe8c866);
    }
    else{
     const repeat=Math.max(1,Math.round(len/10)),step=len/repeat;
     for(let j=0;j<repeat;j++)strip(3,offset,(j+.2)*step,.145,step*.41,.085,0xedece1);
    }
   }
  }
  parts.forEach(({v,uv,tint,indices},i)=>{
   const g=new T.BufferGeometry();
   g.setAttribute('position',new T.Float32BufferAttribute(v,3));
   g.setAttribute('color',new T.Float32BufferAttribute(tint,3));
   g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
   if(!i)g.setAttribute('bayData',new T.Float32BufferAttribute(bayData,3));
   g.setIndex(indices);g.computeVertexNormals();g.computeBoundingSphere();
   const mesh=new T.Mesh(g,mats[i]);mesh.name='街区 · '+names[i];mesh.receiveShadow=true;
   if(i===3)mesh.renderOrder=2;
   if(i===6||i===7)mesh.renderOrder=3;
   block.add(mesh);
  });
  t.node=block;root.add(block);live.add(t);
 }
 let lastX=Infinity,lastZ=Infinity,queue=[];
 function update(x,z){
  const period=tidal?.activeFlow*tidal?.tidal||0;
  if(lastPeriod!==period){lastPeriod=period;if(mats[7])stencil(7,period);}
  if(Math.hypot(x-lastX,z-lastZ)>60){
   lastX=x;lastZ=z;queue=[];
   const distance=t=>Math.hypot(t.x-x,t.z-z);
   for(const t of live){
    const d=distance(t);
    if(d>1540){
     root.remove(t.node);for(const c of t.node.children)c.geometry.dispose();
     t.node=null;live.delete(t);
    }else t.node.visible=d<1260;
   }
   for(let i=cell(x)-6;i<=cell(x)+6;i++)for(let j=cell(z)-6;j<=cell(z)+6;j++){
    const t=tiles.get(key(i,j));
    if(t&&!t.node&&distance(t)<1260)queue.push(t);
   }
   queue.sort((a,b)=>distance(b)-distance(a));
  }
  // Keep the player's tile solid even just after a fast travel.
  const started=performance.now();
  while(queue.length&&(Math.hypot(queue.at(-1).x-x,queue.at(-1).z-z)<240||performance.now()-started<2.8))build(queue.pop());
 }
 return {update,doors,houses,supplemental,get stats(){return {tiles:tiles.size,live:live.size,loading:queue.length,buildings:houses.length,roads:outer.roads.length,doors:doors.length};}};
}
