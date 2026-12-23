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
