import {smoothFeicui as smooth} from './feicui-terrain.js';
import {insideRing} from './qingyuan-terrain.js';

export const nanyanRect=[2050,4520,-590,3020];
export const nanyanWater=-3.45;
export const nanyanBounds=(x,z,inset=0)=>x>2100+inset&&x<4420-inset&&z> -500+inset&&z<2940-inset;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
let lake,park,ponds=[];

function shoreline(rings){
  const span=[Infinity,Infinity,-Infinity,-Infinity];
  const segments=rings.flatMap(ring=>ring.slice(1).map(([bx,bz],i)=>{
    const [ax,az]=ring[i],dx=bx-ax,dz=bz-az;
    span[0]=Math.min(span[0],ax);span[1]=Math.min(span[1],az);
    span[2]=Math.max(span[2],ax);span[3]=Math.max(span[3],az);
    return [ax,az,bx,bz,dx,dz,1/Math.max(.0001,dx*dx+dz*dz)];
  }));
  return {span,segments};
}
export function configureNanyanGround(data){
  lake=shoreline([data.outer,...data.islands]);
  park=data.boundary;
  ponds=Object.values(data.ponds).map(ring=>shoreline([ring]));
}
function distance({span,segments},x,z,margin){
  if(x<span[0]-margin||z<span[1]-margin||x>span[2]+margin||z>span[3]+margin)return Infinity;
  let wet=false,nearest=Infinity;
  for(let i=0;i<segments.length;i++){
    const s=segments[i],ax=s[0],az=s[1],bx=s[2],bz=s[3],dx=s[4],dz=s[5];
    if((az>z)!==(bz>z)&&x<ax+(z-az)*dx/dz)wet=!wet;
    const ex=Math.max(Math.min(ax,bx)-x,0,x-Math.max(ax,bx));
    const ez=Math.max(Math.min(az,bz)-z,0,z-Math.max(az,bz));
    if(ex*ex+ez*ez>=nearest)continue;
    const t=clamp(((x-ax)*dx+(z-az)*dz)*s[6],0,1);
    nearest=Math.min(nearest,(x-ax-dx*t)**2+(z-az-dz*t)**2);
  }
  return Math.sqrt(nearest)*(wet?-1:1);
}
export function nanyanShore(x,z,margin=110){
  if(!lake||x<2410||x>4200||z<480||z>2570)return Infinity;
  let offset=distance(lake,x,z,margin);
  for(const pond of ponds)offset=Math.min(offset,distance(pond,x,z,margin));
  return offset;
}
export function nanyanGround(x,z,base){
  if(!lake||x<2130||z< -600||z>3030)return base;
  const edge=smooth(2710,3490,Math.hypot(x,z))*smooth(2140,2690,x);
  const ground=base*(1-edge)+(1.45+.62*Math.sin(z*.0021+x*.00127)+.38*Math.sin(x*.0039-z*.0025))*edge;
  const dist=nanyanShore(x,z);
  if(dist>=100)return ground;
  const bank=nanyanWater+.47+clamp(dist,-26,55)*(dist<0?.25:.051);
  const rise=smooth(5,100,dist);
  return bank*(1-rise)+ground*rise;
}
// Subdivide the eastern edge more finely than the legacy terrain beneath it.
export function nanyanUnderlay(x,z,y){
  return y-24*smooth(2050,2375,x)*smooth(-585,-390,z)*(1-smooth(2880,3015,z));
}
export function nanyanTint(x,z){
  const garden=insideRing(park,x,z),d=nanyanShore(x,z,65);
  const gravel=garden?(1-smooth(.5,9,d))*.16:0;
  const flecks=Math.sin(x*.048+Math.cos(z*.03)*1.7)*.034+Math.cos(z*.083-x*.033)*.026;
  const green=garden?1:smooth(2160,2750,x)*.41;
  return [.54-.245*green+gravel+flecks,.52-.123*green+gravel*.40+flecks,.355-.205*green+gravel*.69+flecks*.58];
}
