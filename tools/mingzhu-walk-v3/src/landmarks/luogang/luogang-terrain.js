import {smoothFeicui as smooth} from '../parks/feicui-terrain.js';
import {insideRing} from '../parks/qingyuan-terrain.js';

// A short fictional connector between existing service roads 1256879710
// and 1466713593 keeps the shuttle outside the parked B02 aircraft.
// Only the shuttle graph and the park paving consume this extra segment.
export function shuttleTrails(map){
  return {...map.trails,parkCut:[4.6,'service',[[7158.6,451.2],[7148,441.5],
    [7116,423.5],[7085,403],[7064.6,397.2]]]};
}

export const luogangRect=[4170,9070,-1750,2980];
export const luogangWater=.10;
export const luogangBounds=(x,z,inset=0)=>
  x>5980+inset&&x<8930-inset&&z> -1590+inset&&z<2760-inset||
  x>4240+inset&&x<6130-inset&&z> -575+inset&&z<2870-inset;

let park=[],lawn=[],ponds=[];
export const inLuogangPark=(x,z)=>park.some(ring=>insideRing(ring,x,z));
const clamp=(t,lo,hi)=>Math.max(lo,Math.min(hi,t));

export function configureLuogangGround(map){
  park=map.park;lawn=map.lawn;
  ponds=Object.values(map.water).map(ring=>({ring,
    left:Math.min(...ring.map(p=>p[0])),right:Math.max(...ring.map(p=>p[0])),
    near:Math.min(...ring.map(p=>p[1])),far:Math.max(...ring.map(p=>p[1])),
    edges:ring.slice(1).map(([x,z],i)=>{
      const [a,b]=ring[i],dx=x-a,dz=z-b;
      return [a,b,dx,dz,1/Math.max(dx*dx+dz*dz,.001)];
    }),
  }));
}

export function luogangShore(x,z,margin=28){
  let nearest=Infinity;
  for(const pond of ponds){
    if(x<pond.left-margin||x>pond.right+margin||z<pond.near-margin||z>pond.far+margin)continue;
    let range=Infinity;
    for(const [a,b,dx,dz,scale] of pond.edges){
      const f=clamp(((x-a)*dx+(z-b)*dz)*scale,0,1);
      range=Math.min(range,(x-a-f*dx)**2+(z-b-f*dz)**2);
    }
    nearest=Math.min(nearest,Math.sqrt(range)*(insideRing(pond.ring,x,z)?-1:1));
  }
  return nearest;
}

export function luogangGround(x,z,base){
  if(x<4170||z< -1760||z>2980)return base;
  const blend=smooth(4180,4620,x);
  const terrain=2.42+.78*Math.sin((x-4170)*.0017+z*.00133)+.38*Math.cos(x*.0038-z*.0027);
  const h=base+(terrain-base)*blend,d=luogangShore(x,z);
  if(d>=27)return h;
  const bank=luogangWater+.48+clamp(d,-22,27)*(d<0?.20:.047);
  return bank+(h-bank)*smooth(1,27,d);
}

export function luogangUnderlay(x,z,y){
  return y-26*smooth(4170,4490,x)*smooth(-1750,-1510,z)*(1-smooth(2740,2980,z));
}

export function luogangTint(x,z){
  const green=inLuogangPark(x,z),grass=lawn.some(ring=>insideRing(ring,x,z));
  const texture=.021*Math.sin(x*.11+z*.037)+.024*Math.cos(z*.049-x*.029);
  const stripes=grass?Math.cos((x-z)*.072)*.038:0;
  return green?[.29+texture+stripes,.405+texture+stripes,.216+texture*.62]:
    [.482+texture,.483+texture,.345+texture*.66];
}
