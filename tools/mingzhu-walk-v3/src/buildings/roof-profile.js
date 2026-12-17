export {shellStyle,hipRoof,estateRelief,yardStreet,yardBed,frontage} from './estate-kit.js';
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
