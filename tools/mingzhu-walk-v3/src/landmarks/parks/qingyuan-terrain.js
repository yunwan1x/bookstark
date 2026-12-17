import {smoothFeicui as smooth} from './feicui-terrain.js';

export const qingyuanTerrainRect=[-4940,-3060,-90,2750];
export const trackCentre=[-4019.9,675.7];

export function qingyuanBounds(x,z,inset=0){
  return x> -4810+inset&&x< -3110-inset&&z>90+inset&&z<2580-inset;
}

export function insideRing(ring,x,z){
  let inside=false;
  for(let i=1;i<ring.length;i++){
    const a=ring[i-1][0],b=ring[i-1][1],c=ring[i][0],d=ring[i][1];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)inside=!inside;
  }
  return inside;
}

const pondPads=new Map();
let pads=[];
const centre=ring=>ring.slice(0,-1).reduce(([x,z],[a,b],_,p)=>[x+a/p.length,z+b/p.length],[0,0]);

export function configureQingyuanGround(data,ground){
  pondPads.clear();
  for(const [id,ring] of Object.entries(data.ponds)){
    const [x,z]=centre(ring),w=Math.max(...ring.map(p=>Math.abs(p[0]-x))),d=Math.max(...ring.map(p=>Math.abs(p[1]-z)));
    pondPads.set(id,{x,z,w,d,ring,y:ground(x,z)-.19});
  }
  pads=[
    [...trackCentre,124,149,.68],
    [-4293,1357,196,93,.66],
  ].map(([x,z,w,d,inner])=>({x,z,w,d,inner,y:ground(x,z)}));
}

export function qingyuanPondLevel(id){return pondPads.get(id).y;}

export function qingyuanWater(x,z){
  for(const p of pondPads.values()){
    if(Math.abs(x-p.x)<=p.w&&Math.abs(z-p.z)<=p.d&&insideRing(p.ring,x,z))return true;
  }
  return false;
}

export function qingyuanGround(x,z,original){
  if(x> -3220||x< -4640||z<495||z>2040)return original;
  let y=original;
  for(const p of pads){
    if(Math.abs(x-p.x)>p.w||Math.abs(z-p.z)>p.d)continue;
    const weight=1-smooth(p.inner,1,Math.max(Math.abs(x-p.x)/p.w,Math.abs(z-p.z)/p.d));
    y+=(p.y-y)*weight;
  }
  for(const p of pondPads.values()){
    if(Math.abs(x-p.x)>p.w+18||Math.abs(z-p.z)>p.d+18)continue;
    let distance=Infinity;
    for(let i=1;i<p.ring.length;i++){
      const [a,b]=p.ring[i-1],[c,d]=p.ring[i],dx=c-a,dz=d-b;
      const f=Math.max(0,Math.min(1,((x-a)*dx+(z-b)*dz)/(dx*dx+dz*dz||1)));
      distance=Math.min(distance,(x-a-dx*f)**2+(z-b-dz*f)**2);
    }
    const edge=Math.sqrt(distance),wet=insideRing(p.ring,x,z);
    const near=wet?p.y-.47-Math.min(1.2,edge*.085):p.y+.42+.032*edge;
    const weight=wet?1:1-smooth(4,18,edge);
    y+=(near-y)*weight;
  }
  return y;
}

export function qingyuanTerrainUnderlay(x,z,height){
  const west=1-smooth(-3430,-2990,x);
  return height-24*west*smooth(-20,170,z)*(1-smooth(2530,2745,z));
}

export function campusTint(x,z){
  const detail=.52+.22*Math.sin(x*.043+Math.sin(z*.022)*1.7)+.19*Math.cos(z*.06-x*.017)+.07*Math.sin(z*.71+x*.37);
  return [.22+detail*.136,.27+detail*.153,.136+detail*.083];
}
