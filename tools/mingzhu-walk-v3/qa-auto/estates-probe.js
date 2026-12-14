window.estateQA={
 examples:new Map(),styles:new Map(),
 trackArt(){
  const original=CanvasRenderingContext2D.prototype.drawImage;
  const inputs=new WeakSet(),art=this.art=[];
  CanvasRenderingContext2D.prototype.drawImage=function(img,...args){
   const result=original.call(this,img,...args);
   if(img instanceof ImageBitmap&&Math.max(img.width,img.height)===640)inputs.add(this.canvas);
   if(inputs.has(img))art.push([this.canvas.width,this.canvas.height]);
   return result;
  };
 },
 tilt(dy){S9.orbit(0,dy,!dy);},
 metrics(){return {gl:v7.getContext().getError(),calls:v7.info.render.calls,tri:v7.info.render.triangles,memory:v7.info.memory};},
 async survey(expected){
  const plans=await import('./building-plan.js');
  this.plans=plans;
  const core=await fetch(new URL('./assets/blocks.json',import.meta.url)).then(r=>r.json());
  const out={};
  for(const [part,rows] of [['core',core],['outer',__mzFill.stream.doors]]){
   const groups=new Set(),samples=new Set(),finishes=new Set();
   const stat=out[part]={all:rows.length,styled:0,residential:0,special:0,sourceSpecial:rows.filter(r=>r[10]).length,rooms:0,flats:0};
   for(const [seed,x,z] of rows){
    const d=__mzBuildings.nearby(x,z).find(e=>!e.bay&&e.seed===seed);
    if(!d)throw Error('Missing front '+seed);
    if(d.spec){stat.special++;if(d.estate)throw Error('Themed venue changed '+seed);}
    if(!d.estate)continue;
    stat.styled++;groups.add(d.estate.id);
    const cap=plans.buildingCapacity(d);
    stat.rooms+=cap.total;
    if(d.kind)continue;
    stat.residential++;stat.flats+=cap.total;
    if(samples.size===18&&finishes.size===expected)continue;
    for(const suite of plans.corridorPlan(d,1,1).doors){
     const key=part+'/'+suite.plan.id;
     finishes.add(suite.decor.id);
     if(!this.styles.has(suite.decor.id))this.styles.set(suite.decor.id,{d,suite,plan:plans.suitePlan(d,suite)});
     if(this.examples.has(key))continue;
     samples.add(suite.plan.id);
     this.examples.set(key,{d,suite,plan:plans.suitePlan(d,suite)});
    }
   }
   Object.assign(stat,{groups:groups.size,layouts:samples.size,finishes:finishes.size});
  }
  return out;
 },
 lighting(n){
  if(n===null)day.offset=this.offset;
  else {this.offset??=day.offset;day.select(n);}
  window.qa.tick(2,true);return day.stage;
 },
 school(){
  const [[x,z],[a,b]]=__mzCampusRoads.streets.find(r=>r[1]==='yard-365')[5];
  const h=Math.atan2(a-x,b-z),s=Math.sin(h),c=Math.cos(h),hits=[];
  const body=F9.userData.collisionBody??defaultCarBody;
  for(let t=-6;t<Math.hypot(x-a,z-b);t+=.25){
   const X=x+t*s,Z=z+t*c;
   if(__mzBodyHit(X,Z,Il(X,Z,0),h,body,null))hits.push(t);
  }
  return {x,z,a,b,body,hits};
 },
 async facade(part){
  qbt();
  const {shellStyle,hipRoof}=await import('./roof-profile.js');
  const footprints=part==='outer'?__mzFill.stream.houses:__mzFill.houses;
  for(const [height,family,ring] of footprints){
   if(family!==1||height<11||height>20)continue;
   const look=shellStyle(ring,height,family);
   if(!look||!hipRoof(ring,height,look))continue;
   for(let j=0;j<4;j++){
    const [x,z]=ring[j],[u,v]=ring[j+1],length=Math.hypot(u-x,v-z);
    if(length<14||length>38)continue;
    const a=(v-z)/length,b=(x-u)/length;
    const px=(x+u)/2+1.22*a,pz=(z+v)/2+1.22*b;
    const d=__mzBuildings.nearby(px,pz).find(e=>e.estate&&!e.bay&&!e.kind&&e.width>4&&Math.hypot(e.x-px,e.z-pz)<.1);
    if(!d||![3,6,9,12].every(t=>__mzStreetBounds(px+t*a,pz+t*b,.6)))continue;
    __mzBusExit(px,pz,d.exitYaw+Math.PI);
    __mzSurvey.arrive(px,pz);window.qa.tick(27,true);
    const y=K(px,pz);
    _7.position.set(px+13*a-3*b,y+height+5,pz+13*b+3*a);
    _7.lookAt(px,y+height*.67,pz);v7.render(U,_7);
    return {name:d.name,style:look.group.name,height,door:d.key};
   }
  }
 },
 exit(){qbt();},
 verify(){
  let n=0;
  for(const {d,suite} of this.examples.values()){
   const room=buildingRoom(__mzTHREE,__mzNeighborhoods.materials,d,__mzPerson,__mzDispatch,suite);
   if(!room.mode.includes(suite.name)||!room.position.every(Number.isFinite))throw Error('bad interior '+suite.id);
   room.dispose();n++;
  }
  return n;
 },
 visit(key){
  const {d,suite,plan}=this.examples.get(key)??this.styles.get(key);qbt();
  __mzUseStreet({door:d,ready:true});window.qa.tick(2);
  const {side,z}=suite;
  window.flats.walk(0,z,Math.PI);
  const at=window.flats.walk(side*1.97,z,side*Math.PI/2);
  const lounge=plan.zones.find(a=>a.type==='lounge');
  return {at,lounge,W:plan.W,D:plan.D,number:suite.number,title:suite.name,decor:suite.decor.name,back:suite.decor.backdrop,id:suite.id};
 }
};
