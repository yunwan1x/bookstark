// A game-only four-car movement on one surveyed conventional line. This
// is not a new track, passenger stop, real timetable or eastern-line service.
const way='93582284',name='桃东线';
const westSurvey=[[9273.7,-15719.3],[9290.1,-15710.1],[9340.8,-15682.6],
 [9431.4,-15645.4],[9568.5,-15592.1],[9771.9,-15512.1]];
const low=192,high=465,from=306,to=438,cars=4,spacing=23.5;
const dwell=4,run=33,period=2*(dwell+run),railClear=5.9;
const wrap=(t,p)=>((t%p)+p)%p;
const quintic=u=>u*u*u*(10+u*(-15+6*u));
const smooth=u=>u<=.5?quintic(u):1-quintic(1-u);
function pointGap(a,b,c){
 const x=c[0]-b[0],z=c[1]-b[1],len=x*x+z*z;
 const u=len?Math.min(1,Math.max(0,((a[0]-b[0])*x+(a[1]-b[1])*z)/len)):0;
 return (a[0]-b[0]-u*x)**2+(a[1]-b[1]-u*z)**2;
}
const cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function segmentGap(a,b,c,d){
 if(cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0)return 0;
 return Math.min(pointGap(a,c,d),pointGap(b,c,d),pointGap(c,a,b),pointGap(d,a,b));
}

export function hefeiTaodongWestService(data,regional,linePose,ground){
 if(!Array.isArray(regional?.stations)||!regional.trackTypes)return null;
 const index=data.rail.findIndex(row=>row[0]===way),row=data.rail[index];
 if(row?.[1]!==name||row[2]!==0||regional.trackTypes[index]!=='p')return null;
 if(!Array.isArray(row[3]))return null;
 const raw=row[3].slice(0,westSurvey.length);
 if(raw.length!==westSurvey.length||!raw.every(([x,z,y],i)=>x===westSurvey[i][0]&&z===westSurvey[i][1]&&y===0))return null;
 const neighbours=['686210431','686210432'];
 if(!neighbours.every(id=>data.rail.some(r=>r[0]===id&&r[3]?.length>1)))return null;
 const absolute=raw.map(([x,z,y])=>[x,z,y+ground(x,z)]);
 if(absolute.some(p=>!Number.isFinite(p[2])))return null;
 const path=linePose(absolute);
 const section=[path.point(low)],trackTiles=[];
 let dist=0;
 for(let i=1;i<absolute.length;i++){
  const a=absolute[i-1],b=absolute[i],previous=dist;
  dist+=Math.hypot(b[0]-a[0],b[1]-a[1]);
  if(dist>low&&dist<high)section.push(b);
  if(dist>low&&previous<high)trackTiles.push([(a[0]+b[0])/2,(a[1]+b[1])/2]);
 }
 section.push(path.point(high));
 // The running deck is built with exactly this linear ground interpolation.
 // Fail closed if the near-level west block is no longer level enough to
 // guarantee the original contact wire / swept pantograph clearance.
 const heights=section.map(p=>p[2]);
 if(dist<high||trackTiles.length!==2||Math.max(...heights)-Math.min(...heights)>.012)return null;
 const xs=section.map(p=>p[0]),zs=section.map(p=>p[1]);
 const west=Math.min(...xs),east=Math.max(...xs),south=Math.min(...zs),north=Math.max(...zs);
 function conflicts(p,clear){
  for(let i=1;i<p.length;i++){
   const a=p[i-1],b=p[i];
   if(Math.max(a[0],b[0])<west-clear||Math.min(a[0],b[0])>east+clear||
      Math.max(a[1],b[1])<south-clear||Math.min(a[1],b[1])>north+clear)continue;
   for(let j=1;j<section.length;j++)if(segmentGap(a,b,section[j-1],section[j])<clear*clear)return true;
  }
  return false;
 }
 // Check the whole reserved block, not just the head at either end. Never
 // put this train on or against an old service, junction or road span.
 for(const [id,,,p] of data.rail)if(id!==way&&conflicts(p,railClear))return null;
 for(const [,p] of data.train)if(conflicts(p,railClear))return null;
 for(const station of regional.stations)for(const id of station.path??[]){
  const p=data.rail[Math.abs(id)-1]?.[3];
  if(!p||conflicts(p,railClear))return null;
 }
 for(const [,,,width,,p] of data.decks)if(conflicts(p,width/2+3.2))return null;

 // Put the actual two bogie pivots on the rail chord. The model's local
 // longitudinal zero is eight metres in front of its bogie midpoint.
 const bogie=(spacing-.56)/2-2.6;
 path.carAt=d=>{
  const a=path.point(d-8-bogie),b=path.point(d-8+bogie);
  const x=b[0]-a[0],y=b[2]-a[2],z=b[1]-a[1],l=Math.hypot(x,y,z);
  return {x:(a[0]+b[0])/2+x*8/l,z:(a[1]+b[1])/2+z*8/l,y:(a[2]+b[2])/2+y*8/l+.23,
   pitch:-Math.atan2(y,Math.hypot(x,z)),heading:Math.atan2(x,z)};
 };
 return {path,way,cars,trackTiles,section,period,stockId:'桃东线 / 西段试运',
  stateAt(time){
   const t=wrap(time,period),u=t<dwell?0:t<dwell+run?smooth((t-dwell)/run):
     t<2*dwell+run?1:1-smooth((t-2*dwell-run)/run);
   // Swap the marker lights during the stationary dwell, not with a turn
   // of the chassis. The lead pivot above has the same meaning both ways.
   return {d:from+(to-from)*u,reverse:t<dwell/2||t>=run+dwell*1.5};
  },
  nearby(x,z,range){
   const X=Math.max(0,west-x,x-east),Z=Math.max(0,south-z,z-north),r=range*range;
   return X*X+Z*Z<=r&&section.some((p,i)=>i>0&&pointGap([x,z],section[i-1],p)<=r);
  }
 };
}

export function prepareTaodongWestStock({T,materials},stock){
 const {root}=stock,[engine,...coaches]=root.children;
 if(coaches.length!==cars-1||stock.kind!=='express'||stock.spacing!==spacing||
    !engine.getObjectByName('双端司机室 · HX 3'))return null;
 const L=stock.spacing-.56,roof=[],lamps=[],pose=new T.Matrix4(),tint=new T.Color();
 const near=(a,b)=>Math.abs(a-b)<.001;
 for(const mesh of engine.children){
  if(!mesh.isInstancedMesh||mesh.material!==materials.shape)continue;
  const box=mesh.geometry===materials.unit;
  if(!box&&mesh.geometry!==materials.round)continue;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,pose);
   const m=pose.elements,x=m[12],y=m[13],z=m[14]+8,s=Math.sign(z);
   const shoe=box&&near(x,0)&&near(y,5.802)&&near(Math.abs(z),L*.286);
   const arm=!box&&near(Math.abs(x),.54)&&near(Math.abs(z),L*.286-.945)&&
     (near(y,4.705)||near(y,5.415));
   if(shoe||arm)roof.push({mesh,i,shoe,s});
   if(!box&&near(Math.abs(x),1.11)&&near(Math.abs(z),L/2+.106)&&(near(y,1.96)||near(y,2.25)))
    lamps.push({mesh,i,s,white:y>2});
  }
 }
 if(roof.length!==10||lamps.length!==8||[-1,1].some(s=>roof.filter(p=>p.s===s&&p.shoe).length!==1))return null;
 // Only this engine's arms and shoes are changed. Keep insulators, body
 // and wheel geometry in their stock coordinate system.
 const fixed=4.36,scale=(5.574-fixed)/(5.8415-fixed),fit=new T.Matrix4().makeScale(1,scale,1);
 fit.elements[13]=fixed*(1-scale);
 for(const {mesh,i} of roof){mesh.getMatrixAt(i,pose);mesh.setMatrixAt(i,pose.premultiply(fit));}
 for(const mesh of new Set(roof.map(p=>p.mesh))){
  mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingSphere();mesh.computeBoundingBox();
 }
 const tail=new T.InstancedMesh(materials.unit,materials.shape,4);
 tail.name='桃东西段 · 尾端标灯';
 for(let i=0;i<4;i++)tail.setMatrixAt(i,pose.makeScale(.228,.135,.059)
  .setPosition(i%2?1.095:-1.095,i<2?1.96:2.25,-8-L*.5-.075));
 tail.computeBoundingSphere();tail.computeBoundingBox();coaches.at(-1).add(tail);
 root.name='桃东线 · 西段普速客车';root.userData.railWay=way;
 const dark=0x34373a,warm=0xfff5c2,red=0xe4503e;
 let last;
 return reverse=>{
  if(last===reverse)return;last=reverse;
  for(const {mesh,i,s,white} of lamps)
   mesh.setColorAt(i,tint.setHex(s<0?dark:white?!reverse?warm:dark:reverse?red:dark));
  for(const mesh of new Set(lamps.map(p=>p.mesh)))mesh.instanceColor.needsUpdate=true;
  for(let i=0;i<4;i++)tail.setColorAt(i,tint.setHex(i<2?reverse?dark:red:reverse?warm:dark));
  tail.instanceColor.needsUpdate=true;
 };
}
