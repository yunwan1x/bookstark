// One copy of the new polygons drives street geometry, collision and flyover heights.
import {footprint,beyondWall} from '../roads/road-clearance.js';
import {addTerrain,roadPaint} from '../core/render-budget.js';
import {shellStyle,hipRoof,roofProfile} from '../buildings/roof-profile.js';
import {groundFinish} from '../rendering/ground-finishes.js';
import {city} from '../core/city-kit.js';
import {installDistricts,zoneAt,parkingRow} from './district-mods.js';
let extension=[],cityLimit;
export function withinMap(x,z,inset=0){
 if(!cityLimit)return false;
 const [l,t,r,b]=cityLimit;
 return x>l+inset&&x<r-inset&&z>t+inset&&z<b-inset;
}
export function infillBounds(x,z,inset,core=false){
 if(!core&&cityLimit)return withinMap(x,z,inset);
 return extension.some(([l,r,t,b])=>x>l+inset&&x<r-inset&&z>t+inset&&z<b-inset);
}
function clearance(x,z,ring,radius){
 let inside=false;
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[c,d]=ring[i];
  const dx=c-a,dz=d-b,u=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
  if((x-a-u*dx)**2+(z-b-u*dz)**2<radius*radius)return true;
  if((z>b)!==(z>d)&&x<a+dx*(z-b)/dz)inside=!inside;
 }
 return inside;
}
// Sweep the focus-to-camera line against wall panels in the existing footprint
// grid. Clip the vertical interval first so a roof below a bridge or a building
// over a tunnel cannot pull the camera through the road surface.
export function wallLimit(ring,x,z,dx,dz,radius,enter=0,leave=1){
 if(enter>leave)return leave;
 if(clearance(x+dx*enter,z+dz*enter,ring,radius))return enter;
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[c,d]=ring[i],ex=c-a,ez=d-b;
  const size=ex*ex+ez*ez;
  if(size<1e-10)continue;
  // Slabs along and normal to an edge, in units of edge length. The
  // extra length at both ends covers corners shared with the next wall.
  const pad=radius*Math.sqrt(size);
  const px=x-a,pz=z-b;
  let t=enter,u=leave;
  const across=px*ez-pz*ex,rate=dx*ez-dz*ex;
  if(Math.abs(rate)<1e-10){
   if(Math.abs(across)>pad)continue;
  }else{
   const l=(-pad-across)/rate,r=(pad-across)/rate;
   t=Math.max(t,Math.min(l,r));u=Math.min(u,Math.max(l,r));
   if(t>u)continue;
  }
  const along=px*ex+pz*ez,forward=dx*ex+dz*ez;
  if(Math.abs(forward)<1e-10){
   if(along< -pad||along>size+pad)continue;
  }else{
   const l=(-pad-along)/forward,r=(size+pad-along)/forward;
   t=Math.max(t,Math.min(l,r));u=Math.min(u,Math.max(l,r));
  }
  if(t<=u)leave=t;
 }
 return leave;
}
// The supplemental Wendiange footprint has no ID. Its surveyed west corners,
// length, height/family and opposite-side anchors uniquely distinguish it from
// neighbouring houses, independent of packing order. If ambiguous, keep stock.
const wendiangeWestPoints=[[-4210,1375.1],[-4223.1,1375.1],[-4233.4,1364.8],
 [-4233.4,1351.7],[-4223.2,1341.2],[-4210,1341.2],[-4199.5,1352.2]];
const wendiangePlainWalls=Object.freeze([0,1,2,3,4,5,54]);
export function wendiangeWestSurvey(houses){
 let house=null;
 for(const row of houses){
  const [height,family,ring]=row;
  if(height!==18.9||family!==1||ring.length!==56)continue;
  const point=(i,x,z)=>ring[i][0]===x&&ring[i][1]===z;
  if(!wendiangeWestPoints.every(([x,z],i)=>point(i,x,z))||
     !point(30,-4154.7,1356.6)||!point(35,-4136.5,1395.9)||!point(48,-4237.1,1396.1)||
     !point(54,-4199.5,1363.9)||!point(55,...wendiangeWestPoints[0]))continue;
  if(house)return null;
  house=row;
 }
 if(!house)return null;
 const [height,,ring]=house;
 return {house,plainWalls:wendiangePlainWalls,lower:{height,corners:[54,6,5,4,3,2,1,0,54].map(i=>ring[i])}};
}

export function installInfill(T,world,data,ground,draw,survey,joinWendiange){
 extension=data.extensions;cityLimit=data.outer?.bounds;
 installDistricts(data.districts);
 // Surveyed outlines in one batch. Draw number stencils and short strokes
 // only within their reading distance, using the very same paint material.
 const v=[],bayInk=[],nearPaint=[],paints=[new T.Color(0xe5e4d7),new T.Color(0x42cca2)];
 const digits=[63,6,91,79,102,109,125,7,127,111];
 const strokes=[[0,-.24],[.135,-.12],[.135,.12],[0,.24],[-.135,.12],[-.135,-.12],[0,0]];
 for(const [x,z,yaw,n] of (data.districts?.bays??[]).concat(data.outer?.bays??[])){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  const {count,pitch,shape,angle,ev,fixed,band}=parkingRow(x,z,yaw,n);
  const ca=Math.cos(angle),sa=Math.sin(angle);
  const detail=[],inks=[];
  let fine=false;
  function mark(a,b,w,d,origin=0,paint=0){
   for(const i of [0,1,2,2,3,0]){
    const u=a+(i<2?-w:w)/2,l=b+(i===1||i===2?-d:d)/2;
    const U=origin+ca*u+sa*l,V=ca*l-sa*u,X=x+c*U+s*V,Z=z-s*U+c*V;
    (fine?detail:v).push(X,ground(X,Z)+.13,Z);(fine?inks:bayInk).push(paint,paint,paint);
   }
  }
  if(!shape){
   for(let i=0;i<=count;i++)mark((i-count/2)*2.6,0,.10,5.2);
   mark(0,-2.56,count*2.6,.1);
  }
  const stripe=band?paints.push(new T.Color(band))-1:0;
  if(!fixed)for(let j=0;j<count;j++){
   const u=(j+.5-count/2)*pitch;
   if(shape){
    for(const side of [-1,1])mark(side*1.155,0,.081,4.62,u);
    mark(0,-2.274,2.31,.085,u);
   }
   fine=true;
   // Numerals and parking symbol use the same transform as the assigned
   // space. Inset from the wheel stop and from both edge lines.
   const code=String(j+1).padStart(2,'0');
   for(let i=0;i<code.length;i++)for(let bit=0;bit<7;bit++){
    if(!(digits[code[i]]&(1<<bit)))continue;
    const [a,b]=strokes[bit];
    mark(a+(i-(code.length-1)*.5)*.421,1.584+b,a?.053:.255,a?.197:.052,u);
   }
   for(const side of [-1,1])mark(side*.849,1.59,.128,.55,u,j===ev?1:stripe);
   if(j!==ev){
    mark(0,-1.906,1.92,.125,u,stripe);
    mark(-.263,0,.103,1.06,u);
    mark(.256,-.261,.099,.498,u);
    for(const h of [-.472,0])mark(0,h,.504,.103,u);
   }
   fine=false;
   if(j===ev){
    mark(0,-1.906,2,.24,u,1);
    for(const dx of [-.23,.23])mark(dx,-.29,.101,.66,u,1);
    mark(0,.073,.565,.12,u,1);mark(0,.27,.12,.34,u,1);
   }
  }
  if(detail.length)nearPaint.push({x,z,range:66+n*1.3,detail,inks});
 }
 const paintMaterial=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide});
 roadPaint(paintMaterial);
 function paintMesh(vertices,colors,name){
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  for(let j=0;j<colors.length;j+=3)paints[colors[j]].toArray(colors,j);
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  const mesh=new T.Mesh(geo,paintMaterial);
  mesh.name=name;mesh.renderOrder=1;world.add(mesh);return mesh;
 }
 if(v.length)paintMesh(v,bayInk,'地面停车位');
 let lastX=Infinity,lastZ=Infinity,hidden;
 function updateParking(x,z,hide){
  if(hide===hidden&&(hide||(x-lastX)**2+(z-lastZ)**2<36))return;
  lastX=x;lastZ=z;hidden=hide;
  for(const row of nearPaint){
   const show=!hide&&(row.x-x)**2+(row.z-z)**2<row.range**2;
   if(show&&!row.mesh){
    row.mesh=paintMesh(row.detail,row.inks,'车位编号');
    row.detail=row.inks=null;
   }
   if(row.mesh)row.mesh.visible=show;
  }
 }
 const index=new Map(),cell=x=>Math.floor(x/64),key=(x,z)=>x*2048+z;
 function add(ring,height,arcade=false){
  let l=Infinity,r=-Infinity,t=Infinity,b=-Infinity;
  for(const [x,z] of ring){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,z);b=Math.max(b,z);}
  const row={l,r,t,b,ring,height,arcade};
  for(let i=cell(l-2);i<=cell(r+2);i++)for(let j=cell(t-2);j<=cell(b+2);j++){
   const id=key(i,j);let bucket=index.get(id);
   if(!bucket)index.set(id,bucket=[]);
   bucket.push(row);
  }
 }
 for(const [l,r,t,b] of extension){
  const geo=new T.PlaneGeometry(r-l,b-t,Math.ceil((r-l)/24),Math.ceil((b-t)/24)).rotateX(-Math.PI/2);
  geo.translate((l+r)/2,0,(b+t)/2);
  const p=geo.attributes.position;
  for(let i=0;i<p.count;i++)p.setY(i,ground(p.getX(i),p.getZ(i))-.52);
  geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,groundFinish(new T.MeshStandardMaterial({color:0xbbb6a4,side:T.DoubleSide,roughness:.96}),'earth'));
  mesh.name='合肥 · 街区衔接地表';mesh.renderOrder=-30;mesh.receiveShadow=true;
  addTerrain(T,world,mesh);
 }
 const colors=[12431268,13879733,12698557,13678501];
 const wendiange=wendiangeWestSurvey(data.houses);
 for(const house of data.houses){
  const [height,family,ring]=house;
  const [x,z]=ring[0],tile=Math.floor(x/360)+','+Math.floor(z/360);
  // Follow the same batching, metre-based window spacing and facade atlas as OSM buildings.
  const zone=zoneAt(x,z),look=shellStyle(ring,height,family);
  const paint=look?.wall??(zone?parseInt(city.building({zone,x,z,seed:x+'/'+z,kind:family}).tint.slice(1),16):colors[Math.abs(Math.round(x*10+z))%4]);
  const crown=hipRoof(ring,height,look)??roofProfile(ring,height,family);
  // Keep the original walls and collision. Only these seven visual faces
  // lose the generic window atlas so the campus ribs read at their true depth.
  const finish=house===wendiange?.house?{...look,plainWalls:wendiange.plainWalls,plainWallColor:0x989589,
    wendiangeJoin:joinWendiange?.(wendiange.lower)}:look;
  const args=[ring,crown?.base??height,0,paint,tile,[],0,false,false,
   family,Math.max(1,Math.round(height/3.15)),undefined,undefined,undefined,family,height>=45,finish];
  if(!survey.defer(ring,args,0,true))draw(...args);
  if(crown){
   const cap=[crown.plan??ring,height,crown.base,crown.color,tile,[],0,false,false,
    -1,1,undefined,undefined,undefined,-1,height>=45,crown.slopes?crown:null];
   if(!survey.defer(ring,cap,0,true))draw(...cap);
  }
  add(ring,height);
 }
 // Low shop rows share the district's ground batches, not one render
 // object per shop. Each shell uses the same footprint for walls and collision.
 const materials=[0xb0a08b,0xc4bbac,0x98928a,0xae9a80,0xbdb8a1];
 let arcadeBodies=0;
 for(const [seed,,,depth,doors] of data.districts?.arcades??[]){
  for(let i=0;i<doors.length;){
   const [x,z,h,w]=doors[i],s=Math.sin(h),c=Math.cos(h);
   let k=i+1;
   while(k<doors.length&&Math.hypot(doors[k][0]-doors[k-1][0],doors[k][1]-doors[k-1][1])<w+.14)k++;
   const end=doors[k-1],length=Math.hypot(end[0]-x,end[1]-z)+w+.037;
   const left=Math.min(0,(end[0]-x)*c-(end[1]-z)*s)-(w+.037)/2,right=length+left;
   const p=(u,v)=>[x+c*u+s*(v-1.22),z-s*u+c*(v-1.22)];
   const ring=[p(left,0),p(right,0),p(right,-depth),p(left,-depth),p(left,0)];
   const tile=Math.floor(x/360)+','+Math.floor(z/360);
   const height=3.63+seed%3*.11;
   const shell=[ring,height,0,materials[seed%materials.length],tile,[],0,false,false,-1,1,undefined,undefined,undefined,-1,false];
   if(!survey.defer(ring,shell,0,true))draw(...shell);
   add(ring,height,true);arcadeBodies++;i=k;
  }
 }
 for(const ring of data.water){draw(ring,.025,.025,0x547e8a,'eco-water',[],0,true);add(ring,.45);}
 function cameraLimit(x,y,z,X,Y,Z,radius,limit){
  const dx=X-x,dy=Y-y,dz=Z-z;
  const left=Math.min(x,X)-radius,right=Math.max(x,X)+radius;
  const top=Math.min(z,Z)-radius,bottom=Math.max(z,Z)+radius;
  for(let i=cell(left);i<=cell(right);i++)for(let j=cell(top);j<=cell(bottom);j++){
   const rows=index.get(key(i,j));if(!rows)continue;
   for(const row of rows){
    if(row.height<1||row.l>right||row.r<left||row.t>bottom||row.b<top)continue;
    const base=ground(...row.ring[0]),lo=base-1-radius,hi=base+row.height+radius;
    if(Math.min(y,Y)>hi||Math.max(y,Y)<lo)continue;
    const start=dy>0?(lo-y)/dy:dy<0?(hi-y)/dy:0;
    const end=dy>0?(hi-y)/dy:dy<0?(lo-y)/dy:1;
    const from=Math.max(0,start),to=Math.min(limit,end);
    if(from>to)continue;
    const hit=wallLimit(row.ring,x,z,dx,dz,radius,from,to);
    if(hit<to)limit=hit;
   }
  }
  return limit;
 }
 function bodyBlocked(x,z,level,body,heading,prev){
  const p=footprint(x,z,heading,body);
  let old;
  // A long vehicle can occupy a neighbouring grid cell even if its centre
  // is outside the two-metre padding used for point and map queries.
  for(let i=cell(x-p.X);i<=cell(x+p.X);i++)for(let j=cell(z-p.Z);j<=cell(z+p.Z);j++){
   const rows=index.get(key(i,j));if(!rows)continue;
   for(const row of rows){
    if(level>=row.height||row.arcade&&level<=-.68||row.l>x+p.X||row.r<x-p.X||row.t>z+p.Z||row.b<z-p.Z)continue;
    if(prev&&!old)old=footprint(prev.x,prev.z,prev.heading,body);
    if(beyondWall(p,row.ring,old))return true;
   }
  }
  return false;
 }
 function blocked(x,z,level,vehicle,body,heading,prev){
  if(body)return bodyBlocked(x,z,level,body,heading,prev);
  const rows=index.get(key(cell(x),cell(z)));
  if(!rows)return false;
  const r=vehicle?1.14:.40;
  return rows.some(o=>(!o.arcade||level>-.68)&&level<o.height&&x>=o.l-r&&x<=o.r+r&&z>=o.t-r&&z<=o.b+r&&clearance(x,z,o.ring,r));
 }
 // The building survey reads this separate query to detect an occupied
 // footprint before installing a new row. It does not bypass movement physics.
 function shopWall(x,z,r=.01){
  return (index.get(key(cell(x),cell(z)))??[]).some(o=>o.arcade&&clearance(x,z,o.ring,r));
 }
 function nearbyWalls(x,z,r,collect){
   for(let i=cell(x-r);i<=cell(x+r);i++)for(let j=cell(z-r);j<=cell(z+r);j++){
     for(const row of index.get(key(i,j))??[]){
       if(row.height>1&&row.l<=x+r&&row.r>=x-r&&row.t<=z+r&&row.b>=z-r)collect(row.ring,row.height);
     }
   }
 }
 return {blocked,updateParking,cameraLimit,shopWall,arcadeBodies,addOuter:add,nearbyWalls,...data,wendiangeWest:wendiange?.lower};
}

// Connect T junctions on a navigation-only copy. Old road shapes and markings stay untouched.
export function joinStreets(features,joins){
 return features.map(row=>{
  const cuts=joins[row[1]];
  if(row[0]!=='road'||!cuts?.length)return row;
  const pts=row[5],splits=new Map();
  for(const point of cuts){
   let min=.15,index=-1,along=0;
   for(let i=1;i<pts.length;i++){
    const [x,z]=pts[i-1],dx=pts[i][0]-x,dz=pts[i][1]-z;
    const t=((point[0]-x)*dx+(point[1]-z)*dz)/(dx*dx+dz*dz||1);
    if(t<=0||t>=1)continue;
    const gap=Math.hypot(point[0]-x-dx*t,point[1]-z-dz*t);
    if(gap<min){min=gap;along=t;index=i;}
   }
   if(index<0)continue;
   if(!splits.has(index))splits.set(index,[]);
   splits.get(index).push([along,point]);
  }
  const out=[];
  pts.forEach((p,i)=>{
   if(splits.has(i))for(const [,cut] of splits.get(i).sort((a,b)=>a[0]-b[0]))out.push(cut);
   out.push(p);
  });
  return [...row.slice(0,5),out,...row.slice(6)];
 });
}
