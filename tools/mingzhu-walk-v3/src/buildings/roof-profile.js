export {shellStyle,hipRoof,estateRelief,yardStreet,yardBed,frontage} from './estate-kit.js';
// North bank of Heping Road, Hefei Second People's Hospital. The survey fixes
// the footprint; horizontal glazing is a site-based interpretation, not a
// measured elevation. Match the complete ring, never a district or array ID.
const hepingWardRing=[[8555.5,-8647],[8562,-8661.5],[8609.5,-8643.5],[8602.5,-8628]];
export function hepingWardSouthFace(ring,height,family){
 if(height!==15||family!==4||(ring.length!==4&&ring.length!==5))return -1;
 for(let i=0;i<ring.length;i++){
  const [x,z]=hepingWardRing[i%4];
  if(ring[i][0]!==x||ring[i][1]!==z)return -1;
 }
 return 3;
}
// A complete partition of the original face, not overlapping window decals.
// Both renderers use the same visible heights; their existing skirts differ.
export function hepingWardBands(bottom,ground,emit){
 const bays=14,edge=.043,bar=.0025,step=(1-2*edge)/bays;
 let y=bottom;
 for(let floor=0;floor<5;floor++){
  const sill=ground+3*floor+.78,head=ground+3*floor+2.38;
  emit(0,1,y,sill,false);
  let start=0;
  for(let k=0;k<bays;k++){
   const u=edge+k*step+(k?bar/2:0),v=edge+(k+1)*step-(k<bays-1?bar/2:0);
   emit(start,u,sill,head,false);emit(u,v,sill,head,true);start=v;
  }
  emit(start,1,sill,head,false);y=head;
 }
 emit(0,1,y,ground+15,false);
}
// Shenzhen Road children's hospital: a bounded exterior interpretation of the
// existing georeferenced roof raster and published exterior photos. The three
// original survey rows remain the only interactive buildings at this site.
// Both arc shells share the west reference point and adjoining inner curve.
const hospitalRing=points=>Object.freeze([...points,points[0]].map(Object.freeze));
const highHospital=hospitalRing([[-4708,10955],[-4710,10932],[-4705,10917],[-4694,10907],[-4675,10900],[-4645,10896],[-4610,10894],[-4574,10894],[-4536,10896],[-4504,10900],[-4483,10909],[-4468,10922],[-4463,10936],[-4462,10958],[-4484,10958],[-4490,10943],[-4507,10934],[-4535,10926],[-4570,10923],[-4610,10923],[-4652,10928],[-4688,10939],[-4692,10955]]);
const lowHospital=hospitalRing([[-4708,10955],[-4692,10955],[-4688,10939],[-4652,10928],[-4610,10923],[-4570,10923],[-4535,10926],[-4507,10934],[-4490,10943],[-4484,10958],[-4462,10958],[-4458,10972],[-4465,10986],[-4480,10998],[-4510,11005],[-4550,11006],[-4600,11006],[-4645,11003],[-4682,10999],[-4707,10988],[-4712,10973]]);
const sameXY=(a,b)=>a[0]===b[0]&&a[1]===b[1];
function sharedEdges(a,b){
 const faces=[];
 for(let i=1;i<a.length;i++)for(let j=1;j<b.length;j++){
  if(sameXY(a[i-1],b[j])&&sameXY(a[i],b[j-1])){faces.push(i-1);break;}
 }
 return Object.freeze(faces);
}
export const childrensHospitalShells=Object.freeze([
 Object.freeze({kind:'high',height:46,ring:highHospital,joined:sharedEdges(highHospital,lowHospital),roof:0xe0e3e2}),
 Object.freeze({kind:'low',height:16.5,ring:lowHospital,joined:sharedEdges(lowHospital,highHospital),roof:0xd9dedb}),
]);
const hospitalAnchors=[
 [[-4736.5,10791.5],[-4661.5,10792],[-4661.5,10811.5],[-4737,10811]],
 [[-4735.5,10843],[-4660.5,10843.5],[-4660.5,10863],[-4736,10862.5]],
 [[-4778,10896],[-4754.5,10895.5],[-4754.5,10910],[-4778,10910]],
];
// Recognize the intact survey, open or closed, in either renderer. Do not
// attach the new volumes to an array position, append a door row or reseed a
// surveyed building. If the site data changes, keep the old city unchanged.
export function childrensHospitalAnchor(ring,height,family){
 if(height!==15||family!==4||(ring.length!==4&&ring.length!==5))return 0;
 for(let k=0;k<hospitalAnchors.length;k++){
  const points=hospitalAnchors[k];
  if(ring.every((p,i)=>sameXY(p,points[i%4])))return 1<<k;
 }
 return 0;
}
export function childrensHospitalPresent(houses){
 let mask=0;
 for(const [height,family,ring] of houses){
  const bit=childrensHospitalAnchor(ring,height,family);
  if(mask&bit)return false;
  mask|=bit;
 }
 return mask===7;
}
// Adjoining faces are internal below the podium roof, not coplanar exterior
// walls. Every emitted patch covers its own surface; folds recess inward and
// return to the collision outline at tier seams. No decals or external canopy.
// emit(material,A,B,C,D,tint) receives the original clockwise wall winding.
export function childrensHospitalFaces(part,bottom,base,emit){
 const {ring,height,kind,joined}=part,high=kind==='high',top=base+height;
 for(let i=1;i<ring.length;i++){
  const edge=i-1,internal=joined.includes(edge);
  if(!high&&internal)continue;
  const [x,z]=ring[edge],[X,Z]=ring[i],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
  const visible=internal?base+childrensHospitalShells[1].height:bottom;
  const at=(u,y,depth=0)=>[x+dx*u-dz*depth/len,y,z+dz*u+dx*depth/len];
  function panel(u,v,lo,hi,mat,tint){
   lo=Math.max(lo,visible);if(hi<=lo||v<=u)return;
   emit(mat,at(v,lo),at(u,lo),at(u,hi),at(v,hi),tint);
  }
  function glazing(lo,hi,bay,glass,mullion){
   const n=Math.max(1,Math.round(len/bay)),bar=Math.min(.065/n,.115/len);
   let start=0;
   for(let k=0;k<n;k++){
    const l=k/n+bar/2,r=(k+1)/n-bar/2;
    panel(start,l,lo,hi,'silver',mullion);
    panel(l,r,lo,hi,'glass',glass);start=r;
   }
   panel(start,1,lo,hi,'silver',mullion);
  }
  if(high){
   // Continuous blue glazing with thin light floor edges; thirteen simulated
   // visual bands, not accessible floors or a measured elevation.
   if(edge===0){panel(0,1,bottom,top,'silver',0xd1dadc);continue;}
   const first=base+1.0,last=top-1.2,step=(last-first)/13;
   let y=bottom;
   for(let k=0;k<13;k++){
    const sill=first+k*step+.24,head=first+(k+1)*step-.38;
    panel(0,1,y,sill,'silver',0xdbe1e3);
    glazing(sill,head,3.75,0x527c95,0x98aeb9);y=head;
   }
   panel(0,1,y,top,'silver',0xd7dfe1);
   continue;
  }
  panel(0,1,bottom,base+.35,'stone',0xaeb6b7);
  glazing(base+.35,base+3.5,3.75,0x344a56,0xb6c1c4);
  panel(0,1,base+3.5,base+3.8,'silver',0xdce2e2);
  const end=top-.55,rows=4,n=Math.max(1,Math.round(len/3.1));
  for(let j=0;j<rows;j++){
   const lo=base+3.8+(end-base-3.8)*j/rows,hi=base+3.8+(end-base-3.8)*(j+1)/rows;
   for(let k=0;k<n;k++){
    const u=k/n,v=(k+1)/n,m=u+(v-u)*.42,y=(lo+hi)/2;
    const A=at(u,lo),B=at(m,lo),C=at(v,lo),D=at(u,y),E=at(m,y,.27),F=at(v,y),G=at(u,hi),H=at(m,hi),I=at(v,hi);
    // Four shallow folded panels per visual bay, meeting the same corners.
    emit('silver',B,A,D,E,0xe2e5e4);emit('silver',C,B,E,F,0xc1cbd0);
    emit('silver',E,D,G,H,0xd7dddf);emit('silver',F,E,H,I,0xcbd4d7);
   }
  }
  panel(0,1,end,top,'silver',0xe0e4e3);
 }
}
// Shared by street infill and the flight streamer. Keep every setback inside
// the surveyed convex footprint, with the highest point at the recorded height.
export function roofProfile(ring,height,family){
  if(height<12 || family<0 || (ring.length!==4&&ring.length!==5))return;
  const [x,z]=ring[0];
  if(ring.length===5&&(ring[4][0]!==x||ring[4][1]!==z))return;
  const seed=Math.abs((Math.round(x*7)*73856093 ^ Math.round(z*7)*19349663)>>>0);
  if(height<30&&seed%3===0)return;
  let sign=0,cx=0,cz=0;
  for(let i=0;i<4;i++){
    const [a,b]=ring[i],[c,d]=ring[(i+1)%4],[e,f]=ring[(i+2)%4];
    const cross=(c-a)*(f-d)-(d-b)*(e-c);
    if(Math.abs(cross)<145||cross*sign<0||(c-a)**2+(d-b)**2<64)return;
    sign=cross;cx+=a*.25;cz+=b*.25;
  }
  const office=family===5,industrial=family===2;
  const fraction=office?.68:industrial?.48:.27+(seed%5)*.046;
  const shift=(seed>>>4)%4,offset=office?0:.19;
  cx+=(ring[shift][0]-cx)*offset;cz+=(ring[shift][1]-cz)*offset;
  const plan=ring.slice(0,4).map(([a,b])=>[cx+(a-cx)*fraction,cz+(b-cz)*fraction]);
  plan.push(plan[0]);
  return {plan,base:height-Math.min(height*.095,office?3.15:industrial?1.4:2.35),
    color:office?0x849aaa:industrial?0xa9bac0:[0xbbb5a5,0x9da5a4,0xc9bfab][(seed>>>7)%3]};
}
