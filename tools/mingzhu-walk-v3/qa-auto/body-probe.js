// The vertex samples are taken from the rendered character (including its
// animated skeleton) and the visible vehicle, independently of the collider.
window.bodyQA={
 extent(h=c9){
  const actor=d9?F9:P9;
  actor.updateMatrixWorld(true);
  let f=-Infinity,r=-Infinity,l=-Infinity,w=-Infinity,height=0,lo=Infinity,n=0;
  const v=new __mzTHREE.Vector3(),sn=Math.sin(h),cs=Math.cos(h);
  actor.traverseVisible(m=>{
   if(!m.isMesh||m.isInstancedMesh||!d9&&!m.isSkinnedMesh||d9&&m.material?.transparent)return;
   const count=m.geometry.attributes.position.count;
   for(let i=0;i<count;i++){
    if(m.isSkinnedMesh)m.getVertexPosition(i,v);else v.fromBufferAttribute(m.geometry.attributes.position,i);
    v.applyMatrix4(m.matrixWorld);
    const x=v.x-o9,z=v.z-s9,y=v.y-actor.position.y;
    if(d9&&(y<.12||y>2.3))continue;
    const forward=x*sn+z*cs,side=x*cs-z*sn;
    f=Math.max(f,forward);r=Math.max(r,-forward);l=Math.max(l,-side);w=Math.max(w,side);
    height=Math.max(height,y);lo=Math.min(lo,y);n++;
   }
  });
  if(!n)throw new Error('missing geometry '+actor.name);
  return {front:f,rear:r,left:l,right:w,height,lo,n};
 },
 start(s,gap,angle=0){
  const {x,z,h,car}=s,d=car?3.25:1.22;
  const sn=Math.sin(h),cs=Math.cos(h);
  this.wall={x:x-d*sn,z:z-d*cs,h};
  wallCamera.place({x:x+(gap-d)*sn,z:z+(gap-d)*cs,h:h+Math.PI+angle,car},0,false);
  return this.sample();
 },
 // Thin obstacles below and above the old waist probe. Add them only
 // in this isolated test session, at a location verified empty first.
 obstacle(s,lo,hi,vehicle){
  this.start({...s,car:vehicle},vehicle?3.9:2.4);
  const X=o9,Z=s9,Y=a9;
  const probe=(x,z)=>__mzCanMove(x,z,c9,null,true)!==null;
  const before=probe(X,Z);
  let enable;
  const dx=vehicle?1.8:0;
  B9.createCollider(H9.ColliderDesc.cuboid(.06,(hi-lo)/2,1.4).setTranslation(X+dx,Y+(hi+lo)/2,Z),
    [X+dx-.06,Y+lo,Z-1.4,X+dx+.06,Y+hi,Z+1.4],fn=>enable=fn);
  const blocked=!probe(X,Z);
  enable(false);
  return {before,blocked,after:probe(X,Z)};
 },
 parked(s){
  this.start(s,2.9);
  const x=o9+Math.sin(c9)*1.95,z=s9+Math.cos(c9)*1.95;
  F9.position.set(x,K(x,z)+.10,z);F9.rotation.set(0,c9+Math.PI/2,0);F9.visible=true;
  return {x,z};
 },
 speed(v){u9=v;},
 sample(){
  const {x,z,h}=this.wall,center=(o9-x)*Math.sin(h)+(s9-z)*Math.cos(h);
  const {rear}=this.extent(h);
  return {center,clearance:center-rear,x:o9,z:s9,speed:u9,heading:c9};
 }
};
window.wallBulkQA=()=>{
 const groups={core:[],district:[],outer:[],shop:[]};
 function wall(group,ring){
  let area=0,len=0,edge;
  for(let i=1;i<ring.length;i++){
   const [a,b]=ring[i-1],[x,z]=ring[i],d=Math.hypot(x-a,z-b);
   area+=a*z-x*b;
   if(d>len){edge=[(x+a)/2,(z+b)/2,z-b,a-x];len=d;}
  }
  if(len<5.2||Math.abs(area)<.1)return;
  const [x,z,s,c]=edge;
  group.push([x,z,Math.atan2(s*Math.sign(area),c*Math.sign(area))]);
 }
 for(const row of __mzFlyover.zones)if(row[0]==='building'&&J7.get(row[5])>2.5&&!(Y7.get(row[5])>.05))wall(groups.core,row[5]);
 for(const [h,,r] of __mzFill.houses)if(h>2.5)wall(groups.district,r);
 for(const [h,,r] of __mzFill.stream.houses)if(h>2.5)wall(groups.outer,r);
 for(const [,,,,list] of __mzFill.districts.arcades){
  const [x,z,h]=list[Math.floor(list.length/2)];
  groups.shop.push([x-1.22*Math.sin(h),z-1.22*Math.cos(h),h]);
 }
 const counts={},miss=[],orig={d9,V9};
 // Place a body close enough to overlap a known facade. Stay on the ground
 // and use the real game check without adding any hypothetical obstacles.
 const cases=[[0,.32,'walk'],[Math.PI,2.1,'front'],[0,2.1,'rear'],[Math.PI/2,.95,'side'],[Math.PI+.59,1.94,'turn']];
 try{
  for(const [name,rows] of Object.entries(groups)){
   const r=counts[name]={cases:0,misses:0,byType:{}};
   for(let i=0;i<256;i++){
    const [x,z,h]=rows[Math.floor((i+.5)*rows.length/256)];
    for(const [turn,d,mode] of cases){
     d9=mode!=='walk';V9=new H9.Ball(d9?1.15:.42);
     const X=x+Math.sin(h)*d,Z=z+Math.cos(h)*d;
     r.cases++;
     if(__mzCanMove(X,Z,h+turn,null,true)!==null){
      r.misses++;r.byType[mode]=(r.byType[mode]??0)+1;
      if(miss.length<8)miss.push({name,i,mode,x,z,h});
     }
    }
   }
  }
 }finally{d9=orig.d9;V9=orig.V9;}
 return {counts,miss};
};
window.bodyFleet={
 next(){__mzGame.cycleCar();},
 ready(){return F9.children.some(c=>c.visible&&c.name.startsWith('座驾 · '))},
 read(){return {id:__mzGame.preset.id,model:bodyQA.extent(),shape:F9.userData.collisionBody}},
};
// Start in the overlap that an older save could contain. Check movement
// into and out of the very same wall. The second wall is a temporary QA
// collider and must not suppress other obstacles in the same cell.
window.bodyRecovery=(s)=>{
 const result={};
 const test=(name,offset)=>{
  const x=o9+offset,z=s9,y=K(o9,s9)+a9;
  const prev={x:o9,z:s9,y,heading:c9,...Cy};
  result[name]=__mzCanMove(x,z,c9,prev,true)!==null;
 };
 bodyQA.start(s,1.48);
 test('retreat',-.10);test('deeper',.10);
 bodyQA.start(s,4.25);
 let enable;
 const x=o9+2,z=s9;
 B9.createCollider(H9.ColliderDesc.cuboid(.12,.85,1.3).setTranslation(x,.95,z),
    [x-.12,.1,z-1.3,x+.12,1.8,z+1.3],fn=>enable=fn);
 test('solidRetreat',-.10);test('solidDeeper',.10);
 enable(false);
 test('removed',.10);
 // A narrow barrier on the driver's side should force a safe exit on
 // the other side, with open space in the doorway for the player.
 B9.createCollider(H9.ColliderDesc.cuboid(1.4,1.3,.06).setTranslation(o9,1.3,z+1.5),
    [o9-1.4,0,z+1.44,o9+1.4,2.6,z+1.56],fn=>enable=fn);
 result.base={x:o9,z:s9};
 result.landing=__mzExitCarPoint();
 window.bodyQA.gate=enable;
 return result;
};
