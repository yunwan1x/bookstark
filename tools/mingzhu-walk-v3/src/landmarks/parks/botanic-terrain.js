import {smoothFeicui as smooth} from './feicui-terrain.js';
import {insideRing} from './qingyuan-terrain.js';
import {groundFinish} from '../../rendering/ground-finishes.js';

const district=[[-6280,100,-9260,-7795],[-5350,-1190,-11420,-8950],[-3260,-1305,-7940,-6670]];
const gardenRect=[-3030,-1740,-11340,-9030];
const boxDistance=(x,z,[l,r,n,s])=>Math.min(x-l,r-x,z-n,s-z);
const distance=(x,z)=>Math.max(...district.map(rect=>boxDistance(x,z,rect)));
export const botanicBounds=(x,z,inset=0)=>
  x>-6290+inset&&x<110-inset&&z>-11425+inset&&z<-6660-inset&&distance(x,z)>inset;
export const dongpuLevel=-15.96;

let survey,garden=[],lake,ponds=[],waterShapes=[],walkBridge;
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n));

function waterShape(ring,y){
  const cells=new Map(),edgeSize=32;
  let l=Infinity,r=-Infinity,n=Infinity,s=-Infinity;
  for(let i=1;i<ring.length;i++){
    const [x,z]=ring[i-1],[X,Z]=ring[i],dx=X-x,dz=Z-z;
    l=Math.min(l,x);r=Math.max(r,x);n=Math.min(n,z);s=Math.max(s,z);
    const edge=[x,z,dx,dz,1/(dx*dx+dz*dz||1)];
    for(let k=Math.floor((Math.min(z,Z)-24)/edgeSize);k<=Math.floor((Math.max(z,Z)+24)/edgeSize);k++){
      const cell=cells.get(k)??[];cell.push(edge);cells.set(k,cell);
    }
  }
  function at(x,z,pad=0){
    if(x<l-pad||x>r+pad||z<n-pad||z>s+pad)return Infinity;
    let inside=false,best=pad*pad;
    for(const [a,b,dx,dz,inverse] of cells.get(Math.floor(z/edgeSize))??[]){
      if((b>z)!==(b+dz>z)&&x<a+(z-b)*dx/dz)inside=!inside;
      if(!pad||x<Math.min(a,a+dx)-pad||x>Math.max(a,a+dx)+pad)continue;
      const f=clamp(((x-a)*dx+(z-b)*dz)*inverse,0,1);
      best=Math.min(best,(x-a-dx*f)**2+(z-b-dz*f)**2);
    }
    return inside?-(pad?Math.sqrt(best):1):best<pad*pad?Math.sqrt(best):Infinity;
  }
  return {at,y};
}
function gridHeight(x,z){
  const {x0,z0,step,width,depth,values:h}=survey;
  const u=(x-x0)/step,v=(z-z0)/step;
  if(u<0||u>=width-1||v<0||v>=depth-1)return undefined;
  const col=Math.floor(u),row=Math.floor(v),s=u-col,t=v-row,i=row*width+col;
  return s+t<=1?h[i]*(1-s-t)+h[i+1]*s+h[i+width]*t:
    h[i+width+1]*(s+t-1)+h[i+width]*(1-s)+h[i+1]*(1-t);
}
export function configureBotanicGround(map){
  const [x0,z0,step,width,depth,encoded]=map.heights;
  const bytes=atob(encoded),values=new Float32Array(width*depth);
  for(let row=0,i=0;row<depth;row++){
    let y=0;
    for(let col=0;col<width;col++,i++){
      const delta=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);
      y+=delta>=32768?delta-65536:delta;values[i]=y*.2;
    }
  }
  survey={x0,z0,step,width,depth,values};garden=map.garden;
  lake=waterShape(map.reservoir,dongpuLevel);
  ponds=Object.values(map.ponds).map(([y,ring])=>waterShape(ring,y));
  waterShapes=[lake,...ponds];
  const bridge=map.walks['835707271'];
  if(bridge){
    const [[x,z],[X,Z]]=bridge[2],dx=X-x,dz=Z-z,len=Math.hypot(dx,dz);
    walkBridge={x,z,dx:dx/len,dz:dz/len,len};
  }
}
export function botanicFootbridge(x,z){
  if(!walkBridge)return false;
  const {x:a,z:b,dx,dz,len}=walkBridge;
  const run=(x-a)*dx+(z-b)*dz,side=(x-a)*dz-(z-b)*dx;
  return run> -1.2&&run<len+1.2&&Math.abs(side)<2.2;
}
export function botanicGardenAt(x,z){
  return x> -2940&&x< -1795&&z> -11270&&z< -9120&&insideRing(garden,x,z);
}
export function botanicWaterAt(x,z){
  if(!lake||z> -8790||x> -1170||botanicFootbridge(x,z))return false;
  return lake.at(x,z)<0||ponds.some(p=>p.at(x,z)<0);
}
export function botanicGround(x,z,base){
  if(!survey||x< -6450||x>95||z> -6500||z< -11610)return base;
  const d=distance(x,z);
  if(d<=-140)return base;
  const field=gridHeight(x,z);
  if(field===undefined)return base;
  // Preserve the overlap with the existing mountain and Yulan Avenue grade.
  const overlap=(1-smooth(-3410,-3230,x))*smooth(-8220,-7840,z);
  const blend=smooth(-140,32,d)*(1-overlap);
  let y=base+(field-base)*blend;
  if(z> -8780||x> -1140)return y;
  if(botanicFootbridge(x,z))return y;
  for(const shape of waterShapes){
    const bank=shape.at(x,z,20);
    if(!Number.isFinite(bank))continue;
    const edge=shape.y-.27+clamp(bank,-16,20)*.083;
    y=edge+(y-edge)*smooth(2,20,bank);
  }
  return y;
}
export const botanicUnderlay=(x,z,y)=>x> -6620&&x<305&&z< -6850
  ?y-35*smooth(-188,14,distance(x,z)):y;

function soilMap(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=192;
  const g=canvas.getContext('2d');let seed=342821;
  const rand=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  g.fillStyle='#d5c8a3';g.fillRect(0,0,192,192);
  const colors=['#c4b280','#dcd1a9','#b1a278','#d9d4b8','#bdb48c'];
  for(let i=0;i<5220;i++){
    g.fillStyle=colors[i%5];g.globalAlpha=.28+rand()*.59;
    g.beginPath();g.ellipse(rand()*192,rand()*192,.48+rand()*2.2,.32+rand()*1.15,rand()*6.28,0,6.28);g.fill();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=1000;map.anisotropy=4;return map;
}

export function botanicSurvey(T,scene,ground){
  const map=soilMap(T);
  const material=groundFinish(new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.022,vertexColors:true,roughness:.99}),'earth');
  const meshes=[];
  function tile(left,right,top,bottom,step,detail){
    const mesh=new T.PlaneGeometry(right-left,bottom-top,Math.round((right-left)/step),Math.round((bottom-top)/step))
      .rotateX(-Math.PI/2).translate((left+right)/2,0,(top+bottom)/2);
    const pos=mesh.attributes.position,uv=mesh.attributes.uv,colors=new Float32Array(pos.count*3),index=[];
    const source=mesh.index.array;
    for(let i=0;i<source.length;i+=6){
      const v=source[i],x=pos.getX(v)+step/2,z=pos.getZ(v)+step/2;
      if(!detail&&(distance(x,z)<-117||boxDistance(x,z,gardenRect)>0))continue;
      index.push(...source.subarray(i,i+6));
    }
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),z=pos.getZ(i),y=ground(x,z);
      const green=botanicGardenAt(x,z);
      const grain=.026*Math.sin(x*.023+z*.041)+.018*Math.cos(z*.056-x*.042);
      const shore=lake.at(x,z,20);
      const sandy=Number.isFinite(shore)&&shore>-1?Math.max(0,1-Math.abs(shore/20))*.12:0;
      pos.setY(i,y-.337);uv.setXY(i,x/6.8,z/6.8);
      colors.set([green?.31+grain+sandy:.44+grain+sandy,green?.425+grain:.442+grain,green?.207+grain:.296+grain],i*3);
    }
    mesh.setIndex(index);mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    mesh.computeVertexNormals();
    const section=new T.Mesh(mesh,material);section.name='董铺水库南岸 · 实测地形';
    section.receiveShadow=true;section.renderOrder=-30;section.visible=false;scene.add(section);meshes.push(section);
  }
  const {x0,z0,step,width,depth}=survey;
  for(let row=0;row<depth-1;row+=22){
    const last=Math.min(row+22,depth-1);
    tile(x0,x0+(width-1)*step,z0+row*step,z0+last*step,step,false);
  }
  const [left,right,top,bottom]=gardenRect;
  for(let z=top;z<bottom;z+=420)tile(left,right,z,Math.min(z+420,bottom),10,true);
  return {show(active){for(const part of meshes)part.visible=active;}};
}
