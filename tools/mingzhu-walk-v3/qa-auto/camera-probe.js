// Independent wall check. Sample the same poses and headings against both zips.
// Cameras are evaluated after settling. This runs in the local QA server only.
window.cameraSurvey=()=>{
 const rings={core:[],district:[],outer:[],shop:[]},grid=new Map(),cell=x=>Math.floor(x/32),key=(i,j)=>i*4096+j;
 function add(layer,ring,h){
  if(!ring||ring.length<4||h<2.5)return;
  let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity,area=0;
  for(let k=0;k<ring.length;k++){
   const [x,z]=ring[k],[u,v]=ring[(k+1)%ring.length];
   area+=x*v-z*u;
   l=Math.min(l,x);r=Math.max(r,x);b=Math.min(b,z);t=Math.max(t,z);
  }
  const item={l,r,b,t,h,ring,layer,sign:Math.sign(area)};
  rings[layer].push(item);
  for(let i=cell(l);i<=cell(r);i++)for(let j=cell(b);j<=cell(t);j++){
   const id=key(i,j);
   if(!grid.has(id))grid.set(id,[]);
   grid.get(id).push(item);
  }
 }
 for(const row of __mzFlyover.zones)if(row[0]==='building'&&J7.has(row[5])&&!(Y7.get(row[5])>.5))add('core',row[5],J7.get(row[5]));
 for(const [height,,ring] of __mzFill.houses)add('district',ring,height);
 for(const [height,,ring] of __mzFill.stream.houses)add('outer',ring,height);
 for(const [seed,,,depth,doors] of __mzFill.districts.arcades)for(const [x,z,h,w] of doors){
  const point=(u,v)=>[x+Math.cos(h)*u+Math.sin(h)*(v-1.22),z-Math.sin(h)*u+Math.cos(h)*(v-1.22)];
  add('shop',[point(-w/2,0),point(w/2,0),point(w/2,-depth),point(-w/2,-depth),point(-w/2,0)],3.63+seed%3*.11);
 }
 function inside(o,x,z){
  if(x<o.l||x>o.r||z<o.b||z>o.t)return false;
  let value=false;
  for(let i=0,j=o.ring.length-1;i<o.ring.length;j=i++){
   const [a,b]=o.ring[i],[c,d]=o.ring[j];
   if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)value=!value;
  }
  return value;
 }
 function near(x,z){
  const out=new Set();
  for(let i=cell(x-12);i<=cell(x+12);i++)for(let j=cell(z-12);j<=cell(z+12);j++)
   for(const row of grid.get(key(i,j))??[])if(x>=row.l-12&&x<=row.r+12&&z>=row.b-12&&z<=row.t+12)out.add(row);
  return [...out];
 }
 const samples={},scenes={},remaining=[],timing={count:0,ms:0},rot={x:0,y:0,z:0,w:1},ball=new H9.Ball(1.15);
 function stats(id){return samples[id]??={sites:0,affected:0,angles:0,inside:0,across:0,shortened:0};}
 function trial(x,z,base,car,id,angles){
  const rows=near(x,z);
  if(rows.some(r=>inside(r,x,z))||!__mzSafeStreetPose([x,z,base,0])||car&&(__mzSiteBlocked(x,z,0,true)||B9.intersectionWithShape({x,y:1,z},rot,ball)))return false;
  const statsRow=stats(id);
  statsRow.sites++;
  let affected=false;
  for(const offset of angles){
   const h=base+offset,s=Math.sin(h),c=Math.cos(h),d=car?6.7:4.38,side=car?0:-.42;
   const dx=-s*d+c*side,dz=-c*d-s*side,y0=K(x,z)+(car?1.27:1.32),y1=K(x,z)+(car?2.86:2.45);
   const before=performance.now();
   const safe=__mzClampCam(x,y0,z,x+dx,y1,z+dz,d);
   timing.ms+=performance.now()-before;timing.count++;
   if(!(safe>=0&&safe<=d))throw Error('invalid camera distance '+safe);
   const f=safe/d,X=x+dx*f,Z=z+dz*f;
   statsRow.angles++;if(safe<d-.01)statsRow.shortened++;
   const occupied=t=>{
    const px=x+dx*t,pz=z+dz*t;
    return rows.find(row=>inside(row,px,pz)&&y0+(y1-y0)*t<K(...row.ring[0])+row.h);
   };
   const hit=occupied(f);
   let cross=hit;
   for(let k=1,n=Math.ceil(safe/.08);!cross&&k<n&&rows.length;k++)cross=occupied(f*k/n);
   if(cross){statsRow.across++;affected=true;}
   if(hit){
    statsRow.inside++;
    if(hit.layer==='core'&&remaining.length<16)remaining.push({id,x,z,h,X,Z,safe,height:hit.h,first:hit.ring.slice(0,4),length:hit.ring.length,
     collision:!!B9.intersectionWithShape({x:X,y:y0-K(X,Z)+(y1-y0)*f,z:Z},rot,new H9.Ball(.12)),
     drawn:__mzFlyover.streets().solids.includes(hit.ring),site:__mzFlyover.zones.find(e=>e[5]===hit.ring)?.slice(1,5)});
    if(hit.layer===id.split('-')[0]&&safe>=d-.01&&offset===0&&!scenes[id])
     scenes[id]={x,z,h,car,id,X,Z};
   }
  }
  if(affected)statsRow.affected++;
  return true;
 }
 const angles=Array.from({length:12},(_,i)=>i*Math.PI/6);
 let state=3724840;
 const rand=()=>((state=Math.imul(state,1664525)+1013904223>>>0)/4294967296);
 function shuffle(rows){for(let i=rows.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]];}return rows;}
 for(const [layer,rows] of Object.entries(rings)){
  shuffle(rows);
  for(const car of [false,true]){
   const id=layer+(car?'-car':'-walk'),d=car?3.25:1.22;
   for(const {ring,sign} of rows){
    for(let i=1;i<ring.length;i++){
     const [x,z]=ring[i-1],[u,v]=ring[i],len=Math.hypot(u-x,v-z);
     if(len<3.2)continue;
     const a=sign*(v-z)/len,b=sign*(x-u)/len;
     if(trial((x+u)/2+d*a,(z+v)/2+d*b,Math.atan2(a,b),car,id,angles))break;
    }
    if(samples[id]?.sites>=128)break;
   }
  }
 }
 const {nodes,segments}=__mzNavigation;
 for(const row of shuffle(segments.slice())){
  const A=nodes[row.forward?row.a:row.b],B=nodes[row.forward?row.b:row.a];
  if(row.len<8||A.elevation||B.elevation||row.way.startsWith('deck-'))continue;
  const x=(A.x+B.x)/2,z=(A.z+B.z)/2,h=Math.atan2(B.x-A.x,B.z-A.z);
  if(!trial(x,z,h,true,'road-forward',[0]))continue;
  trial(x,z,h,true,'road-side',[-Math.PI/2,Math.PI/2]);
  if(samples['road-forward'].sites>=2048)break;
 }
 return {counts:Object.fromEntries(Object.entries(rings).map(([k,v])=>[k,v.length])),samples,scenes,remaining,timing};
};

window.wallCamera={
 read(){
  const {x,y,z}=_7.position;
  return {x,y,z,px:o9,pz:s9,dist:Math.hypot(x-o9,z-s9),car:d9,first:d9?__mzCabinOn:__mzStreetFirst(),
    label:H('camMode').textContent,nearWall:__mzFill.blocked(x,z,y-K(x,z),false),
    actorBlocked:__mzFill.blocked(o9,s9,0,d9)};
 },
 place({x,z,h,car},advance=0,settle=true){
  __mzStopAuto();m9.clear();day.select(1);f9=false;
  this.parking??=F9.position.clone();
  if(!car)F9.position.copy(this.parking);
  d9=car;V9=new H9.Ball(car?1.15:.42);
  __mzFirstPerson=__mzFootChoice=__mzCabinOn=g9=false;
  o9=x+advance*Math.sin(h);s9=z+advance*Math.cos(h);a9=u9=0;
  __mzSurvey.arrive(o9,s9);__mzFill.stream?.update(o9,s9);
  Q=-.03;__mzResetView(h,Q);__mzSyncCamBtn();window.qa.tick(settle?32:2,settle);
  return this.read();
 },
 turn(h){
  if(d9){l9=h-c9;__mzDragTimer=1;}
  __mzCamYaw=__mzWalkYaw=h;
  window.qa.tick(1,false);return this.read();
 }
};
// An independent check for body penetration. Drive toward a known facade
// at low speed and project visible body vertices onto its outward normal.
window.carWallTest={
 start(s){
  const pose={...s,h:s.h+Math.PI};
  this.anchor={x:s.x-3.25*Math.sin(s.h),z:s.z-3.25*Math.cos(s.h),h:s.h};
  return wallCamera.place(pose,-1);
 },
 report(){
  const {x,z,h}=this.anchor;
  const project=(X,Z)=>(X-x)*Math.sin(h)+(Z-z)*Math.cos(h);
  const pos=project(o9,s9);
  const point=new __mzTHREE.Vector3();
  F9.updateMatrixWorld(true);
  let min=Infinity;
  F9.traverseVisible(mesh=>{
   const p=mesh.geometry?.attributes?.position;
   if(!p||!mesh.isMesh||mesh.material?.transparent||mesh.isInstancedMesh)return;
   for(let i=0;i<p.count;i++){
    point.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld);
    if(point.y-F9.position.y<.12||point.y-F9.position.y>1.8)continue;
    min=Math.min(min,project(point.x,point.z));
   }
  });
  return {center:pos,clearance:min,halfLength:Cy.halfLength,x:o9,z:s9,
   speed:u9,centerInside:__mzFill.blocked(o9,s9,a9,false)};
 }
};
