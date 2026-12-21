import {pointRailDistanceSq,railSegmentsDistanceSq} from './hefei-feidong-yunhewan-freight.js';

// One simulated passenger consist on the surveyed, separate Ningxi chord.
// The site's playable train still belongs to its fourteen original ways.
const way='1581144344',far='1581144341',adjacent='1581144343';
const line='宁西线',stationKey='railHub7199441367';
const surveyed=[[-9115.6,-869.5,0],[-9836.5,-834.9,0],[-9991.8,-827.5,0]];
const adjacentSurvey=[[-9115.8,-873.9,0],[-10120,-826.3,0]];
const start=100,end=480,first=169,last=411,cars=4,spacing=23.5,centerOffset=8+1.5*spacing;
const dwell=4,run=48,period=2*(dwell+run);
const stockId='长安集站 · 宁西普客',title='宁西线 · 长安集站前普客';
const same=(a,b)=>a?.length===b.length&&b.every((v,i)=>a[i]===v);
const sameLine=(a,b)=>a?.length===b.length&&b.every((p,i)=>same(a[i],p));
const quintic=u=>u*u*u*(10+u*(-15+6*u));
const smooth=u=>u<=.5?quintic(u):1-quintic(1-u);

function firstStockOutside(path,ground){
 const a=path.point(start),b=path.point(end),X=(b[0]-a[0])/(end-start),Z=(b[1]-a[1])/(end-start);
 // In the straight, measured stock frame the four cars, couplers and
 // lamps reach -46.825 / +47.286 m at most. Pad the whole current train
 // out to +/-48 m, +/-3 m sideways, and ground -1 through ground +7.
 // This proves only absence from the actual first frame, never residency.
 const lo=ground-1,hi=ground+7;
 return (camera,phase)=>{
  const mid=phase?.d-centerOffset;
  if(!(mid>=first-1e-7&&mid<=last+1e-7)||camera?.isPerspectiveCamera!==true||
     camera.isArrayCamera||camera.reversedDepth)return false;
  const p=camera.projectionMatrix?.elements,m=camera.matrixWorldInverse?.elements;
  if(p?.length!==16||m?.length!==16||!p.every(Number.isFinite)||!m.every(Number.isFinite)||
     !(p[0]>0)||p[3]!==0||p[4]!==0||p[7]!==0||p[11]!==-1||p[12]!==0||p[15]!==0||
     m[3]!==0||m[7]!==0||m[11]!==0||m[15]!==1)return false;
  const [u,v]=path.point(mid);
  function excludes(a,b,c,d){
   const scale=Math.hypot(a,b,c);
   // Minimum signed plane clearance over the solid box, including a
   // further 2 m guard. Do not divide by W near/behind the eye.
   return scale>0&&Number.isFinite(scale)&&a*u+c*v+d+b*(b>=0?lo:hi)-
    48*Math.abs(a*X+c*Z)-3*Math.abs(a*Z-c*X)-2*scale>0;
  }
  const h=p[0],l=p[8]-1,r=p[8]+1;
  return excludes(m[2],m[6],m[10],m[14])||
    excludes(-h*m[0]-l*m[2],-h*m[4]-l*m[6],-h*m[8]-l*m[10],-h*m[12]-l*m[14])||
    excludes( h*m[0]+r*m[2], h*m[4]+r*m[6], h*m[8]+r*m[10], h*m[12]+r*m[14]);
 };
}

export function hefeiChanganjiPassenger(data,regional,linePose,ground){
 const {rail,train,decks,piers}=data,types=regional?.trackTypes,stations=regional?.stations;
 if(!types||!Array.isArray(stations))return null;
 const i=rail.findIndex(r=>r[0]===way),j=rail.findIndex(r=>r[0]===adjacent);
 const row=rail[i],neighbor=rail[j],site=stations.find(s=>s.key===stationKey);
 if(row?.[1]!==line||row[2]!==0||types[i]!=='p'||!sameLine(row[3],surveyed)||
    neighbor?.[1]!=='沪蓉线'||neighbor[2]!==0||types[j]!=='e'||!sameLine(neighbor[3],adjacentSurvey))return null;
 if(site?.kind!=='express'||site.line!==line||site.major||site.path?.length!==14||
    !site.path.some(ref=>rail[Math.abs(ref)-1]?.[0]===far)||
    !same(site.center,[-9255,-877.7,1.61816])||!same(site.door,[-41,0])||
    !same(site.edges,[-17,17])||!sameLine(site.platforms,[[6,0,7,216]]))return null;
 // Identical to the original rail tile: linear interpolation between the
 // real source chord's endpoint heights, not terrain below a moving coach.
 const p=surveyed[0],q=surveyed[1],measuredGround=2;
 const flat=([x,z])=>ground(x,z)===measuredGround;
 if(![p,q,...adjacentSurvey,site.center].every(flat))return null;
 const path=linePose([p,q].map(([x,z])=>[x,z,measuredGround]));
 if(path.length<=end||![start,first,250,last,end].every(s=>flat(path.point(s))))return null;
 const a=path.point(start),b=path.point(end),x0=Math.min(a[0],b[0]),z0=Math.min(a[1],b[1]),
  x1=Math.max(a[0],b[0]),z1=Math.max(a[1],b[1]);
 function conflicts(points,r){
  for(let m=1;m<points.length;m++){
   const u=points[m-1],v=points[m];
   if(Math.max(u[0],v[0])<x0-r||Math.min(u[0],v[0])>x1+r||Math.max(u[1],v[1])<z0-r||Math.min(u[1],v[1])>z1+r)continue;
   if(railSegmentsDistanceSq(a,b,u,v)<r*r)return true;
  }
  return false;
 }
 // Only the exact nearby high-speed chord has a surveyed separate bound:
 // real coach half-width <=1.72, offset mast 2.21, any angle of its
 // .21 x .22 footprint, plus .36 m physical separation. Every other
 // adjacent track keeps the usual 4.60 m guard; all live routes keep 7 m.
 const clearAdjacent=1.72+2.21+Math.hypot(.105,.110)+.36;
 if(rail.some(([id,,,pts])=>id!==way&&conflicts(pts,id===adjacent?clearAdjacent:4.6))||
    train.some(([,pts])=>conflicts(pts,7))||decks.some(([,,,w,,pts])=>conflicts(pts,w/2+3.2))||
    piers.some(pts=>pointRailDistanceSq(pts,a,b)<3.4**2))return null;
 for(const s of stations)for(const ref of s.path??[]){
  const pts=rail[Math.abs(ref)-1]?.[3];if(!pts||conflicts(pts,7))return null;
 }
 // The stock wheel bottoms are -.02 in model space, the rail heads +.21.
 path.carAt=d=>{const pose=path.at(d,8);pose.y+=.23;return pose;};
 return {path,cars,stockId,period,way,railTile:[(p[0]+q[0])/2,(p[1]+q[1])/2],
  outside:firstStockOutside(path,measuredGround),
  nearby(x,z,r){return x>=x0-r&&x<=x1+r&&z>=z0-r&&z<=z1+r&&pointRailDistanceSq([x,z],a,b)<=r*r;},
  stateAt(time){
   const t=((time%period)+period)%period;
   const f=t<dwell?0:t<dwell+run?smooth((t-dwell)/run):t<2*dwell+run?1:1-smooth((t-2*dwell-run)/run);
   return {d:first+(last-first)*f+centerOffset,reverse:t<dwell/2||t>=run+1.5*dwell};
  }
 };
}

export function prepareChanganjiPassengerStock({T,materials},stock){
 const {root}=stock,[engine,...coaches]=root.children;
 if(stock.kind!=='express'||stock.spacing!==spacing||coaches.length!==cars-1||
    !engine.getObjectByName('双端司机室 · HX 3'))return null;
 const L=spacing-.56,roof=[],lamps=[],m=new T.Matrix4(),tint=new T.Color();
 const near=(a,b)=>Math.abs(a-b)<.001;
 for(const mesh of engine.children){
  if(!mesh.isInstancedMesh||mesh.material!==materials.shape)continue;
  const box=mesh.geometry===materials.unit;
  if(!box&&mesh.geometry!==materials.round)continue;
  for(let i=0;i<mesh.count;i++){
   mesh.getMatrixAt(i,m);
   const e=m.elements,x=Math.abs(e[12]),y=e[13],z=e[14]+8,d=Math.abs(z);
   const shoe=box&&near(x,0)&&near(y,5.802)&&near(d,L*.286);
   const arm=!box&&near(x,.54)&&near(d,L*.286-.945)&&(near(y,4.705)||near(y,5.415));
   const main=!box&&near(x,1.11)&&near(d,L/2+.106)&&(near(y,1.96)||near(y,2.25));
   const upper=!box&&near(x,.213)&&near(d,L/2-1.58)&&near(y,3.962);
   if(shoe||arm)roof.push({mesh,i,shoe,z});
   if(main||upper)lamps.push({mesh,i,front:z>0,white:y>2});
  }
 }
 if(roof.length!==10||lamps.length!==12||[-1,1].some(s=>roof.filter(r=>r.shoe&&s*r.z>0).length!==1))return null;
 // Only the new engine's two shoes and eight rods fit beneath the original
 // contact wire and dropper. Leave all shells, frames and wheelsets intact.
 const pivot=4.36,ratio=(5.574-pivot)/(5.8415-pivot),fit=new T.Matrix4().makeScale(1,ratio,1);
 fit.elements[13]=pivot*(1-ratio);
 for(const {mesh,i} of roof){mesh.getMatrixAt(i,m);mesh.setMatrixAt(i,m.premultiply(fit));}
 for(const mesh of new Set(roof.map(r=>r.mesh))){mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();}
 const tail=new T.InstancedMesh(materials.unit,materials.shape,4);
 tail.name='长安集普客 · 尾端标灯';
 for(let i=0;i<4;i++)tail.setMatrixAt(i,m.makeScale(.228,.135,.059).setPosition(i%2?1.095:-1.095,i<2?1.96:2.25,-8-L*.5-.075));
 tail.computeBoundingBox();tail.computeBoundingSphere();coaches.at(-1).add(tail);
 root.name=title;root.userData.railWay=way;stock.door(0);
 const dark=0x34373a,warm=0xfff5c2,red=0xe4503e,batches=new Set(lamps.map(r=>r.mesh));
 let previous;
 return reverse=>{
  if(reverse===previous)return;previous=reverse;
  for(const {mesh,i,front,white} of lamps)mesh.setColorAt(i,tint.setHex(front&&white!==reverse?(white?warm:red):dark));
  for(const mesh of batches)mesh.instanceColor.needsUpdate=true;
  for(let i=0;i<4;i++)tail.setColorAt(i,tint.setHex(i<2?(reverse?dark:red):(reverse?warm:dark)));
  tail.instanceColor.needsUpdate=true;
 };
}
