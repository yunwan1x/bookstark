// Widths in metres. The two halves of an OSM divided road share a median.
// Promote a corridor only where its geometry permits. Sidewalks are drawn
// independently so narrow spots needn't close the opposite cycle track.
import {city,streetProfile,roadsideWidths} from '../core/city-kit.js';
import {groundFinish} from '../rendering/ground-finishes.js';
import {cityFinish} from '../rendering/city-surfaces.js';

import {zebra,zebraSpan} from './junction-surface.js';
import {zoneAt} from '../world/district-mods.js';
const tiers=new Set(['primary','secondary','tertiary']);
const themes=[
 {id:'sand',color:'#b8ab94',band:'#83786b',joint:'pavers'},
 {id:'slate',color:'#a2a8a5',band:'#687573',joint:'concrete'},
 {id:'brick',color:'#ba9987',band:'#885f51',joint:'pavers'},
];
const white='#f2efdc',step=48;
export function streetSections(T,world,ground,layout,plan,water,trees,access,bays,walks=[],clearLanding){
 const material=()=>new T.MeshStandardMaterial({vertexColors:true,roughness:.94,side:T.DoubleSide});
 const mats=[cityFinish(material(),'asphalt'),groundFinish(material(),'pavers'),groundFinish(material(),'concrete'),cityFinish(material(),'roadPaint')];
 const root=new T.Group();root.name='街道 · 骑行道与商铺前铺装';world.add(root);
 // Snap the baked crossing to the rendered road width, which can vary
 // with the lane count. Do not stretch paint onto a bridge or a driveway.
 const paths=new Map(),crossings=[];
 // This replaces one missing walking surface, not any part of either road.
 // Anchor to the existing crossing and the rendered west sidewalk below.
 let taodong;
 for(const [x,z,yaw] of walks){
  const seg=layout.around(x,z).find(s=>s.road&&Math.abs(s.dx*Math.sin(yaw)+s.dz*Math.cos(yaw))>.998&&
     layout.distance(s,x,z)<.14&&s.road.tags.bridge!=='yes'&&s.road.tags.tunnel!=='yes');
  if(!seg||water(x,z))continue;
  const w=seg.road.width,s=Math.sin(yaw),c=Math.cos(yaw);
  if(w<4.15||w>17||[-1,1].some(sign=>water(x+c*sign*w*.5,z-s*sign*w*.5)))continue;
  const key=Math.floor(x/step)*8192+Math.floor(z/step);
  if(!paths.has(key))paths.set(key,[]);
  const path={x,z,w,yaw,s,c,name:seg.road.name};
  paths.get(key).push(path);crossings.push(path);plan.reserveWalk(path);
  if(clearLanding&&seg.road.id==='rim-828421113-3123'&&x===9398.9&&z===-15551.46&&yaw===-1.97604&&w===7){
   const u=w/2+.71,X=x-c*u,Z=z+s*u;
   if(layout.free(X,Z,.57)&&!water(X,Z))taodong={x,z,seg};
  }
 }
 const live=new Map(),todo=[],tint=new T.Color();
 // Keep a small spatial lookup for the same curved strips we actually draw.
 const strips=new Map();
 const bin=(x,z)=>Math.floor(x/16)*8192+Math.floor(z/16);
 function surface(x,z){
  let type;
  for(const p of strips.get(bin(x,z))??[]){
   const dx=x-p.x,dz=z-p.z,t=dx*p.a+dz*p.b;
   if(Math.abs(t)>p.half||Math.abs(dx*p.b-dz*p.a-t*p.slope)>p.radius)continue;
   if(p.type==='cycle')return p.type;
   type=p.type;
  }
  return type;
 }
 let last,revision=0;
 // A route can cross tile seams but may not bridge a missing strip, a
 // parking diversion, a width change or an intersection. Chunk boundaries
 // use the original segment index so scrolling never moves a turnaround.
 function cycleRoutes(){
  const runs=new Map(),result=[];
  for(const mesh of live.values())if(mesh)for(const p of mesh.userData.bands){
   if(!p.track)continue;
   const {key,index}=p.track;
   if(!runs.has(key))runs.set(key,[]);
   runs.get(key).push(p);
  }
  for(const [key,strips] of runs){
   if(strips.length<4)continue;
   strips.sort((a,b)=>a.track.index-b.track.index);
   for(let i=0,j;i<strips.length;i=j){
    const p=strips[i];j=i+1;
    while(j<strips.length&&strips[j].track.index===strips[j-1].track.index+1)j++;
    const q=strips[j-1],half=(j-i)*p.half-2.35;
    if(half<7)continue;
    const x=(p.x+q.x)/2,z=(p.z+q.z)/2,yaw=Math.atan2(p.a,p.b);
    // Allow the outer front corner of the bicycle to swing past the
    // curb while turning. Narrow strips need a clear opening at each end.
    const swing=Math.sqrt(Math.max(0,(p.radius+.205)**2-1.04**2))-.40;
    const radius=Math.max(.44,Math.min(1.04,p.radius-.435,swing));
    const shift=p.track.side*Math.min(.12,p.radius-radius-.425);
    result.push({key:key+'/'+p.track.index,lap:[x+p.b*shift,z-p.a*shift,yaw,half,radius]});
   }
  }
  return result;
 }
 function build(i,j){
  const cx=i*step+24,cz=j*step+24,xyz=[],colors=[],faces=mats.map(()=>[]);
  const bands=[];
  for(const {x,z,w,s,c} of paths.get(i*8192+j)??[]){
   function paint(u,v,a,b,col,h=.209,batch=3){
    const k=xyz.length/3;tint.set(col);
    for(const [du,dv] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
      const X=x+c*(u+du*a/2)+s*(v+dv*b/2),Z=z-s*(u+du*a/2)+c*(v+dv*b/2);
      xyz.push(X,ground(X,Z)+h,Z);colors.push(tint.r,tint.g,tint.b);
    }
    faces[batch].push(k,k+2,k+1,k,k+3,k+2);
   }
   // Re-surface the paint zone so existing centre dashes end at the stripes.
   const seed=Math.abs(Math.floor(x+z));
   const span=zebraSpan(w);
   paint(0,0,w-.07,span+.36,'#454746',.194,0);
   zebra(w,seed,paint);
   for(const side of [-1,1]){
    const u=side*(w/2+.71);
    if(!layout.free(x+c*u,z-s*u,.57)||water(x+c*u,z-s*u))continue;
    paint(u,0,1.12,span,'#a9a79f',.149,1);
    paint(u,0,.48,span*.7,'#c7ab69',.165);
    for(let j=-6;j<=6;j++)paint(u,j*.138,.35,.037,'#f0d490',.174);
   }
  }
  const nearby=bays.filter(p=>Math.abs(p.x-cx)<70&&Math.abs(p.z-cz)<70);
  for(const s of layout.around(cx,cz)){
   const r=s.road;
   if(!r||(!tiers.has(r.type)&&!r.tags.frontage)||s.len<4)continue;
   // A short game landing on the east side of Huoshan Rd. Neither widen
   // the 3.25 m carriageway nor enable cycle lanes on other narrow roads.
   const campusWalk=r.id==='fill-305869156-620'&&s.x===3547.8&&s.z===-8857&&
    r.width===3.25&&r.tags.oneway==='yes'&&r.tags.bridge!=='yes'&&
    r.tags.tunnel!=='yes'&&r.tags.junction!=='roundabout';
   if(!campusWalk&&!plan.eligible(r))continue;
   const {cycle:preferred,verge,walk:fullWalk}=roadsideWidths(r),track=streetProfile(r).cycle,theme=city.pick(r.name||r.id,'sidewalk',themes);
   const a=s.dx,b=s.dz,point=(d,u)=>[s.x+a*d+b*u,s.z+b*d-a*u];
   const n=Math.ceil(s.len/5.5),len=s.len/n,at=(cx-s.x)*a+(cz-s.z)*b;
   // Project each cycle bay onto the street. Blend to its outer edge over
   // 12 metres, sampling the same offset at both sides of a tile seam.
   const stops=nearby.map(p=>{
    const X=p.x-s.x,Z=p.z-s.z,dot=Math.abs(p.cs*a-p.sn*b),cross=Math.abs(p.cs*b+p.sn*a);
    return {d:X*a+Z*b,u:X*b-Z*a,half:p.span*.5*dot+1.25*cross,w:p.span*.5*cross+1.25*dot};
   });
   let bend=()=>0,apron;
   function quad(points,paint,h,batch=3){
    const first=xyz.length/3;tint.set(paint);
    for(const [d,u,rise=0] of points){
     const [x,z]=point(d,u+bend(d));xyz.push(x,ground(x,z)+h+rise,z);colors.push(tint.r,tint.g,tint.b);
    }
    faces[batch].push(first,first+2,first+1,first,first+3,first+2);
   }
   // Outside the Oufeng N / Buxian bend. Join the two rendered shoulders
   // on their angle bisector; don't extend the route or the collision bands.
   let joint;
   if(r.id==='1209430387'){
    const p=r.segments,j=p.findIndex(v=>v.x===187.5&&v.z===-123.2);
    if(j>0&&(s===p[j-1]||s===p[j])){
     const l=p[j-1],h=p[j],t=(l.dx*h.dz-l.dz*h.dx)/(1+l.dx*h.dx+l.dz*h.dz);
     if(t>0&&t<.2)joint=s===l?{at:s.len,slope:t}:{at:0,slope:-t};
    }
   }
   function strip(d,u,w,l,paint,h,batch){
    const corners=[[d-l/2,u-w/2],[d-l/2,u+w/2],[d+l/2,u+w/2],[d+l/2,u-w/2]];
    if(joint&&u>0&&(!joint.at||Math.abs(d+l/2-joint.at)<1e-6)){
     // Clear both forecourts (.121/.125), below paint (.136) and crossings.
     h=Math.max(h,.130);
     for(const pt of corners)if(Math.abs(pt[0]-joint.at)<1e-6)pt[0]+=pt[1]*joint.slope;
    }
    quad(corners,paint,h,batch);
   }
   function joinTaodong(seam,v,batch){
    // Local d follows Xinbianhe Rd east; positive u faces the railway.
    const dx=taodong.x-s.x,dz=taodong.z-s.z,at=dx*a+dz*b,side=dx*b-dz*a;
    if(Math.abs(seam-at+3.871)>.025||Math.abs(v-8.79)>.02||Math.abs(side)>.02||
       !plan.reserved(...point(seam+len*.5,6.29)))return;
    const left=at+.365,right=left+1.30,pad=side+4.77,turn=side+8.50,lo=turn-.65,hi=turn+.65;
    const pieces=[[left,right,pad,hi],[seam,left,lo,hi]],grade=ground(taodong.x,taodong.z);
    if(!Number.isFinite(grade))return;
    for(const [d,D,u,U] of pieces){
     if(access.occupied(...point((d+D)/2,(u+U)/2),a,b,U-u,D-d))return;
     const n=Math.ceil((D-d)/.40),m=Math.ceil((U-u)/.40);
     for(let i=0;i<=n;i++)for(let j=0;j<=m;j++){
      const [x,z]=point(d+(D-d)*i/n,u+(U-u)*j/m);
      const y=ground(x,z);
      if(!layout.free(x,z,.12)||water(x,z)||trees.nearPlant(x,z,.16)||!clearLanding(x,z)||
         !Number.isFinite(y)||Math.abs(y-grade)>.12)return;
     }
    }
    // Same ground, paving batch and spatial index as the adjacent real strip.
    // The first half metre ramps down 2.6cm from the existing tactile pad.
    const ramp=pad+.50;
    quad([[left,pad,.026],[left,ramp],[right,ramp],[right,pad,.026]],theme.color,.123,batch);
    quad([[left,ramp],[left,hi],[right,hi],[right,ramp]],theme.color,.123,batch);
    quad([[seam,lo],[seam,hi],[left,hi],[left,lo]],theme.color,.123,batch);
    for(const [d,D,u,U] of pieces){
     const [x,z]=point((d+D)/2,(u+U)/2);
     // Do not seed a new cycle lane or new background actors.
     bands.push({x,z,a,b,half:(D-d)/2,radius:(U-u)/2,slope:0,type:'walk'});
    }
   }
   function cycle(d,u,side){
    // Bicycle stencil in local lane coordinates, aligned with traffic.
    const stroke=(x,z,X,Z,w=.066)=>{
     const l=Math.hypot(x-X,z-Z),du=(Z-z)/l*w/2,dv=(x-X)/l*w/2;
     quad([[x+du,z+dv],[X+du,Z+dv],[X-du,Z-dv],[x-du,z-dv]].map(([f,v])=>[d-side*f,u-side*v]),white,.154);
    };
    for(const x of [-.55,.55])for(let k=0;k<10;k++){
     const t=k*Math.PI/5;
     stroke(x+Math.cos(t)*.31,.2+Math.sin(t)*.31,x+Math.cos(t+.62832)*.31,.2+Math.sin(t+.62832)*.31);
    }
    for(const q of [[-.55,.2,-.24,-.27],[-.24,-.27,.02,.2],[.02,.2,-.55,.2],[.02,.2,.34,-.27],[-.24,-.27,.34,-.27],[.55,.2,.29,-.48],[.29,-.48,.51,-.48],[-.39,-.35,-.14,-.35]])stroke(...q);
    stroke(1.2,-.36,1.65,0,.1);stroke(1.65,0,1.2,.36,.1);
   }
   for(let k=Math.max(0,Math.floor((at-35)/len));k<Math.min(n,Math.ceil((at+35)/len));k++){
    const d=(k+.5)*len,[x,z]=point(d,0);
    if(campusWalk&&(z< -8882||z> -8865))continue;
    if(Math.floor(x/step)!==i||Math.floor(z/step)!==j)continue;
    const pair=plan.opposite(s,x,z),one=plan.directed(r);
    for(const sign of [-1,1]){
     if(pair?pair.sign===sign:one&&sign===one)continue;
     let bike=preferred,walk=fullWalk;
     const shoulder=Math.max(r.width/2,one?2.12:3.04);
     // Follow the verge when it moves out past an existing path.
     const shifted=plan.shifted(...point(d,sign*(shoulder+verge*.5+.32)),s,verge,len);
     const edge=shoulder+verge+.57+(shifted?2.32:0);
     const parking=stops.filter(p=>Math.abs(p.d-d)<p.half+18&&sign*p.u+p.w>edge&&sign*p.u-p.w<edge+bike);
     bend=f=>{
      let offset=0;
      for(const p of parking){
       const t=Math.max(0,Math.min(1,(p.half+16-Math.abs(f-p.d))/12));
       offset=Math.max(offset,Math.min(5,sign*p.u+p.w+.35-edge)*t);
      }
      return sign*offset;
     };
     const clear=(off,w)=>{
      if(access.occupied(...point(d,off+bend(d)),a,b,w,len))return false;
      for(const along of [d,d-len*.45,d+len*.45]){
       const [X,Z]=point(along,off+bend(along));
       if(!layout.free(X,Z,w*.5)||(!parking.length&&plan.reserved(X,Z))||water(X,Z))return false;
       for(const side of [-1,1]){
        const [U,V]=point(along,off+bend(along)+side*w*.46);
        if(!layout.free(U,V,.08)||water(U,V))return false;
       }
      }
      return true;
     };
     if(campusWalk){
      const v=sign*(r.width*.5+verge+.57+preferred+walk*.5);
      if(sign===-1&&clear(v,walk)){
       register('walk',v,walk);
       strip(d,v,walk,len,theme.color,.123,theme.joint==='pavers'?1:2);
      }
      continue;
     }
     let u=sign*(edge+bike*.5);
     const fits=()=>clear(u,bike)&&![-.38,0,.38].some(t=>trees.nearPlant(...point(d+t*len,u+bend(d+t*len)),bike*.54));
     if(!fits()){
      bike=1.85;u=sign*(edge+bike*.5);
      if(!fits())continue;
     }
     function register(type,offset,width){
      const l=bend(d-len/2),r=bend(d+len/2),[X,Z]=point(d,offset+(l+r)/2);
      bands.push({x:X,z:Z,a,b,half:len/2,radius:width/2,slope:(r-l)/len,type});
      if(type==='walk')bands.at(-1).walk={key:[s.road.id,s.x,s.z,sign].join('/'),
       index:k,roadId:s.road.id,name:s.road.name,side:sign};
     }
     register('cycle',u,bike);
     if(bike>=1.85&&!bend(d)&&!bend(d-len/2)&&!bend(d+len/2)){
      const group=Math.floor(k/20);
      bands.at(-1).track={key:[r.id,s.x,s.z,group,u,bike].join('/'),index:k,side:sign};
     }
     if(parking.length&&bend(d)){
      const lo=d-len/2,hi=d+len/2,inner=sign*edge;
      const threshold=f=>[f,inner-bend(f)];
      if([lo,d,hi].every(f=>layout.free(...point(f,inner),.15)&&!water(...point(f,inner))))
       quad([threshold(lo),[lo,inner],[hi,inner],threshold(hi)],theme.color,.109,1);
     }
     strip(d,u,bike,len,track.paint,.114,0);
     for(const side of [-1,1])strip(d,u+side*(bike*.5-.085),.084,len,track.edge,.137);
     if(track.band)strip(d,u+sign*(bike*.5-.245),.17,len,track.band,.136);
     if(k%track.period===3&&len>4)cycle(d,u,sign);
     let v=sign*(edge+bike+walk*.5);
     if(!clear(v,walk)){
      walk=1.85;v=sign*(edge+bike+walk*.5);
      if(!clear(v,walk))continue;
     }
     register('walk',v,walk);
     // Qingcui Rd north: taper the outer paving to the planned 3 m.
     // Keep the existing usable strip, cycle tracks and junctions.
     if(r.id==='325126407'&&s.x===700.2&&s.z===-759.9&&r.width===7&&n===32&&a<-.9999&&
        sign===-1&&k>=7&&k<=10&&!shifted&&!parking.length&&bike===2.2&&walk===2.8&&
        theme.id==='slate'&&(apron??=[7,8,9,10].every(i=>{
         const mid=(i+.5)*len;
         return !plan.shifted(...point(mid,-(shoulder+verge*.5+.32)),s,verge,len)&&
          !plan.shifted(...point(mid,v-1.5),s,.6,len)&&
          !access.occupied(...point(mid,v-.1),a,b,3,len)&&
          [-.5,-.25,0,.25,.5].every(t=>{
           const [X,Z]=point(mid+t*len,v-1.6);
           return layout.free(X,Z,.2)&&!plan.reserved(X,Z)&&!water(X,Z)&&!trees.nearPlant(X,Z,1.06)&&
            !trees.nearPlant(...point(mid+t*len,u),1.4);
          });
        }))){
      const lo=d-len/2,hi=d+len/2,L=v-(k===7?1.4:1.6),R=v-(k===10?1.4:1.6),inner=v+1.4;
      quad([[lo,L],[lo,inner],[hi,inner],[hi,R]],theme.color,.123,2);
      quad([[lo,L+.07],[lo,L+.25],[hi,R+.25],[hi,R+.07]],theme.band,.145);
      strip(d,inner-.16,.18,len,theme.band,.145);
     }else{
      strip(d,v,walk,len,theme.color,.123,theme.joint==='pavers'?1:2);
      for(const side of [-1,1])strip(d,v+side*(walk*.5-.16),.18,len,theme.band,.145);
     }
     if(taodong?.seg===s&&sign===1&&k===25&&walk===2.8&&!shifted&&!parking.length)
      joinTaodong((k+1)*len,v,theme.joint==='pavers'?1:2);
     if(theme.id==='brick')strip(d,v,walk,.15,theme.band,.146);
     const zone=zoneAt(x,z);
     if(zone){
      // Tactile ribbing and drain slots sit on the already-cleared verge.
      const rib=v+sign*.28;
      strip(d,rib,.38,len,zone==='old'?'#c6a16c':'#c5b179',.151);
      for(const t of [-.115,0,.115])strip(d,rib+t,.034,len,'#e3ce96',.155);
      if(k%5===1){
       const lip=v-sign*(walk*.5-.39);
       strip(d,lip,.38,.76,'#4f5558',.156);
       for(let j=-3;j<=3;j++)strip(d+j*.09,lip,.32,.029,'#979f9f',.16);
      }
     }
    }
   }
  }
  if(!xyz.length)return null;
  const geo=new T.BufferGeometry(),index=[];
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  faces.forEach((row,b)=>{if(row.length){geo.addGroup(index.length,row.length,b);for(const n of row)index.push(n);}});
  geo.setIndex(index);geo.computeVertexNormals();
  const mesh=new T.Mesh(geo,mats);mesh.receiveShadow=true;root.add(mesh);
  mesh.userData.bands=bands;
  for(const p of bands){
   p.cells=[];
   for(let i=Math.floor((p.x-6)/16);i<=Math.floor((p.x+6)/16);i++)
    for(let j=Math.floor((p.z-6)/16);j<=Math.floor((p.z+6)/16);j++){
     const k=i*8192+j;
     if(!strips.has(k))strips.set(k,new Set());
     strips.get(k).add(p);p.cells.push(k);
    }
  }
  return mesh;
 }
 function update(x,z,overview){
  root.visible=!overview;if(overview)return;
  const X=Math.floor(x/step),Z=Math.floor(z/step),stamp=X*8192+Z;
  if(stamp!==last){
   last=stamp;
   const keep=new Set();todo.length=0;
   for(let a=-4;a<=4;a++)for(let b=-4;b<=4;b++){
    const id=stamp+a*8192+b;keep.add(id);
    if(!live.has(id))todo.push([a*a+b*b,id,X+a,Z+b]);
   }
   todo.sort((a,b)=>b[0]-a[0]);
   for(const [key,mesh] of live)if(!keep.has(key)){
    if(mesh){
     for(const p of mesh.userData.bands)for(const k of p.cells){
      const items=strips.get(k);items.delete(p);if(!items.size)strips.delete(k);
     }
     root.remove(mesh);mesh.geometry.dispose();
    }
    live.delete(key);
   }
  }
  // Build the local junction first and fill distant tiles across frames.
  const pending=todo.length;
  for(let n=0;n<6&&todo.length;n++){
   const [,key,i,j]=todo.pop();live.set(key,build(i,j));
  }
  if(pending&&!todo.length)revision++;
 }
 // Expose only actual streamed paving to scenery controllers. A location query
 // spans a handful of cells; never scan the whole city or invent a shoulder.
 function walkBandsNear(x,z,radius){
  const result=new Set(),r=Math.max(0,Math.min(160,radius));
  for(let i=Math.floor((x-r-5)/16);i<=Math.floor((x+r+5)/16);i++)
   for(let j=Math.floor((z-r-5)/16);j<=Math.floor((z+r+5)/16);j++)
    for(const p of strips.get(i*8192+j)??[])if(p.walk&&
      (x-p.x)**2+(z-p.z)**2<=(r+p.half+2)**2)result.add(p);
  return [...result];
 }
 return {root,update,surface,crossings,cycleRoutes,walkBandsNear,get revision(){return revision},get ready(){return !todo.length}};
}
