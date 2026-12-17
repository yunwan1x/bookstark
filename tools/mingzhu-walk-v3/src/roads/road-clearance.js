// Horizontal oriented rectangles. Keep a small grid both for the reserved
// paths (created once) and for the actually rendered roadside furniture.
function rect(x,z,s,c,w,l){
 return {x,z,s,c,w,l,X:Math.abs(c)*w+Math.abs(s)*l,Z:Math.abs(s)*w+Math.abs(c)*l};
}
function overlap(a,x,z,s,c,w,l){
 const dx=x-a.x,dz=z-a.z;
 if(Math.abs(dx)>a.X+l+w||Math.abs(dz)>a.Z+l+w)return -1;
 const cos=Math.abs(a.c*c+a.s*s),sin=Math.abs(a.c*s-a.s*c);
 return Math.min(a.w+w*cos+l*sin-Math.abs(dx*a.c-dz*a.s),
  a.l+l*cos+w*sin-Math.abs(dx*a.s+dz*a.c),
  w+a.w*cos+a.l*sin-Math.abs(dx*c-dz*s),
  l+a.l*cos+a.w*sin-Math.abs(dx*s+dz*c));
}
const cell=x=>Math.floor(x/16);
const key=(x,z)=>x*65536+z;
function index(){
 const bins=new Map();
 function add(a,extra){
  const dx=a.X+extra,dz=a.Z+extra;
  for(let i=cell(a.x-dx);i<=cell(a.x+dx);i++)for(let j=cell(a.z-dz);j<=cell(a.z+dz);j++){
   const id=key(i,j);
   if(!bins.has(id))bins.set(id,[]);
   bins.get(id).push(a);
  }
 }
 return {add,near:(x,z)=>bins.get(key(cell(x),cell(z))),clear:()=>bins.clear()};
}

export function laneReservations(){
 const grid=index();
 function line(x,z,X,Z,width){
  const len=Math.hypot(X-x,Z-z);
  if(!Number.isFinite(len)||len<.01)return;
  const s=(X-x)/len,c=(Z-z)/len,n=Math.ceil(len/22);
  for(let i=0;i<n;i++){
   const d=len*(i+.5)/n;
   grid.add(rect(x+s*d,z+c*d,s,c,width,len/(2*n)+width),4);
  }
 }
 function path(points,width){
  let last;
  for(const p of points){
   const x=p.x??p[0],z=p.z??p[1];
   if(last&&!p.bridge)line(last.x,last.z,x,z,width);
   last={x,z};
  }
 }
 function course(track,width){
  if(!track)return;
  if(track.points?.length)return path(track.points,width);
  const n=Math.ceil(track.total/2);
  let a=track.at(0);
  for(let i=1;i<=n;i++){
   const b=track.at(track.total*i/n);
   if(!b.bridge&&Math.hypot(b.x-a.x,b.z-a.z)<5)line(a.x,a.z,b.x,b.z,width);
   a=b;
  }
 }
 function occupied(x,z,s,c,width,length){
  const rows=grid.near(x,z);
  if(rows)for(const a of rows)if(overlap(a,x,z,s,c,width/2,length/2)>0)return true;
  return false;
 }
 return {line,path,course,occupied};
}

export function gardenBarriers(){
 const grid=index();
 function add(p){
  const r=rect(p.x,p.z,Math.sin(p.heading),Math.cos(p.heading),
    p.kind==='rail'?.066:p.width/2,p.length/2);
  r.bed=p.kind==='verge'||p.kind==='median';
  grid.add(r,6);
 }
 // A walker can turn in place. Use the same round footprint for contact
 // with an obstruction and for slowing down in a planted bed.
 function circle(a,q,radius){
  const x=q.x-a.x,z=q.z-a.z;
  return radius-Math.hypot(Math.max(0,Math.abs(x*a.c-z*a.s)-a.w),Math.max(0,Math.abs(x*a.s+z*a.c)-a.l));
 }
 function blocks(p,level,prev,throughBeds=false){
  if(Math.abs(level)>.78)return false;
  const rows=grid.near(p.x,p.z);
  if(!rows)return false;
  const w=p.halfWidth,l=p.halfLength,s=Math.sin(p.heading),c=Math.cos(p.heading);
  for(const a of rows){
   if(throughBeds&&a.bed)continue;
   const depth=p.walkRadius?circle(a,p,p.walkRadius):overlap(a,p.x,p.z,s,c,w,l);
   if(depth<=0)continue;
   // An old save or a tight turn can already overlap. Always let it back out.
   if(prev&&depth<=(p.walkRadius?circle(a,prev,p.walkRadius):overlap(a,prev.x,prev.z,Math.sin(prev.heading),Math.cos(prev.heading),w,l))+.00001)continue;
   return true;
  }
  return false;
 }
 function planted(p,level){
  if(Math.abs(level)>.78)return false;
  const s=Math.sin(p.heading),c=Math.cos(p.heading);
  return grid.near(p.x,p.z)?.some(a=>a.bed&&(p.walkRadius?circle(a,p,p.walkRadius):overlap(a,p.x,p.z,s,c,p.halfWidth,p.halfLength))>0)??false;
 }
 return {add,blocks,planted,clear:grid.clear};
}

// Horizontal footprints in metres. Heading zero faces +Z. A walker turns
// within a disc, whereas wheels, bumpers and bus corners rotate with the body.
export const walkingBody=Object.freeze({walkRadius:.42,halfWidth:.42,halfLength:.42});
// Rounded corners allow shoulders through doorways without allowing
// the actor centre to reach the face of a wardrobe or a wall.
export function roomClear(blocks,x,z,radius=.30){
 return !blocks.some(([a,b,w,l])=>{
  const X=Math.max(0,Math.abs(x-a)-w),Z=Math.max(0,Math.abs(z-b)-l);
  return X*X+Z*Z<radius*radius;
 });
}
export const cycleBody=Object.freeze({halfWidth:.40,halfLength:1.04,height:2.16});
export const defaultCarBody=Object.freeze({halfWidth:1.14,halfLength:2.34,height:1.72});

export function footprint(x,z,h,body){
 const s=Math.sin(h),c=Math.cos(h),w=body.halfWidth,l=body.halfLength,r=body.walkRadius;
 return {x,z,s,c,w,l,r,X:r||Math.abs(c)*w+Math.abs(s)*l,Z:r||Math.abs(s)*w+Math.abs(c)*l};
}

// Signed overlap against an axis-aligned rectangle, including the two axes
// of the moving rectangle. Used for pillars and parked cars as well as walls.
export function boxDepth(p,x,z,w,l){
 const dx=x-p.x,dz=z-p.z;
 if(p.r){
  const X=Math.abs(dx)-w,Z=Math.abs(dz)-l;
  return p.r-Math.hypot(Math.max(0,X),Math.max(0,Z))-Math.min(0,Math.max(X,Z));
 }
 const s=Math.abs(p.s),c=Math.abs(p.c);
 return Math.min(p.X+w-Math.abs(dx),p.Z+l-Math.abs(dz),
   p.w+c*w+s*l-Math.abs(dx*p.c-dz*p.s),p.l+s*w+c*l-Math.abs(dx*p.s+dz*p.c));
}

// Test each wall in local body space. Testing all edges plus containment
// preserves recessed entries and catches narrow piers between the wheels.
export function wallDepth(p,ring){
 let inside=false,depth=-Infinity,nearest=Infinity;
 for(let i=1;i<ring.length;i++){
  const [a,b]=ring[i-1],[u,v]=ring[i],dx=u-a,dz=v-b;
  const x=a-p.x,z=b-p.z,len2=dx*dx+dz*dz;
  if(len2<1e-12)continue;
  if((b>p.z)!==(v>p.z)&&x>z*dx/dz)inside=!inside;
  const t=Math.min(1,Math.max(0,-(x*dx+z*dz)/len2));
  nearest=Math.min(nearest,(x+t*dx)**2+(z+t*dz)**2);
  if(p.r)continue;
  const ex=dx*p.c-dz*p.s,ez=dx*p.s+dz*p.c;
  const ax=p.w+Math.abs(ex)*.5-Math.abs(x*p.c-z*p.s+ex*.5);
  const az=p.l+Math.abs(ez)*.5-Math.abs(x*p.s+z*p.c+ez*.5);
  if(ax<=0||az<=0)continue;
  const normal=(p.w*Math.abs(ez)+p.l*Math.abs(ex)-Math.abs(x*dz-z*dx))/Math.sqrt(len2);
  depth=Math.max(depth,Math.min(ax,az,normal));
 }
 if(inside)return (p.r||Math.hypot(p.w,p.l))+Math.sqrt(nearest);
 return p.r?p.r-Math.sqrt(nearest):depth;
}

// A restored pose may overlap geometry that used to be ignored. Permit
// retreat only for that very obstacle, never use one overlap to ignore another.
export function beyondWall(p,ring,old){
 const d=wallDepth(p,ring);
 return d>0&&(!old||d>=wallDepth(old,ring)-1e-6);
}

export function shapeReach(shape){
 const b=shape.halfExtents;
 return b?Math.hypot(b.x,b.y,b.z)+(shape.borderRadius||0):shape.radius+(shape.halfHeight||0);
}
export function retreating(collider,shape,pos,rotation,previous){
 if(!previous||!collider.intersectsShape(shape,previous.pos,previous.rotation))return false;
 const a=collider.contactShape(shape,previous.pos,previous.rotation,0);
 const b=collider.contactShape(shape,pos,rotation,0);
 return a&&b&&b.distance>a.distance+1e-6;
}

// Two successive poses must overlap, even in a fast turn with almost
// no centre translation. Include the travel of the outermost corner.
export function motionSteps(distance,angle,body){
 const turn=body.walkRadius?0:Math.abs(angle)*Math.hypot(body.halfWidth,body.halfLength);
 return Math.max(1,Math.ceil((distance+turn)/.35));
}
