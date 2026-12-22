import {smoothFeicui as smooth} from './feicui-terrain.js';
import {insideRing} from './qingyuan-terrain.js';
import {groundFinish} from '../../rendering/ground-finishes.js';

const dashuMountain=[-7040,-3250,-8170,-5380];
const dashuApproach=[-3860,-1480,-6960,-2910];
const rectDistance=(x,z,[left,right,top,bottom])=>Math.min(x-left,right-x,z-top,bottom-z);
const margin=(x,z)=>Math.max(rectDistance(x,z,dashuMountain),rectDistance(x,z,dashuApproach));
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export const dashuBounds=(x,z,inset=0)=>margin(x,z)>inset;

let survey,park=[],forest=[],eastPark=[],zoo=[];
let dashuPonds=[];
export const inDashuForest=(x,z)=>x< -3690&&z< -5850&&z> -7970&&insideRing(forest,x,z);

function pond(y,ring){
  const xs=ring.map(([x])=>x),zs=ring.map(([,z])=>z);
  return {y,ring,left:Math.min(...xs),right:Math.max(...xs),top:Math.min(...zs),bottom:Math.max(...zs),
    edges:ring.slice(1).map(([x,z],i)=>{
      const [a,b]=ring[i],dx=x-a,dz=z-b;
      return [a,b,dx,dz,1/(dx*dx+dz*dz||1)];
    })};
}

export function configureDashuGround(map){
  const [x0,z0,step,width,depth,encoded]=map.heights;
  const bytes=atob(encoded),heights=new Float32Array(width*depth);
  for(let row=0,index=0;row<depth;row++){
    let height=0;
    for(let col=0;col<width;col++,index++){
      const delta=bytes.charCodeAt(index*2)|(bytes.charCodeAt(index*2+1)<<8);
      height+=delta>=32768?delta-65536:delta;
      heights[index]=height*.2;
    }
  }
  survey={x0,z0,step,width,depth,heights};
  park=map.park;forest=map.forest;eastPark=map.eastPark;zoo=map.zoo?.ring??[];
  dashuPonds=Object.values(map.ponds).map(([y,ring])=>pond(y,ring));
}

function shore(x,z,pad){
  for(const {ring,y,left,right,top,bottom,edges} of dashuPonds){
    if(x<left-pad||x>right+pad||z<top-pad||z>bottom+pad)continue;
    const flooded=insideRing(ring,x,z);
    if(!pad){
      if(flooded)return {y,d:-1};
      continue;
    }
    let d=pad*pad;
    for(const [a,b,dx,dz,inverse] of edges){
      const f=clamp(((x-a)*dx+(z-b)*dz)*inverse,0,1);
      d=Math.min(d,(x-a-f*dx)**2+(z-b-f*dz)**2);
    }
    if(d<pad*pad||flooded)return {y,d:Math.sqrt(d)*(flooded?-1:1)};
  }
  return null;
}

export const dashuPondAt=(x,z)=>!!shore(x,z,0);

export function dashuGround(x,z,base){
  if(!survey)return base;
  const distance=margin(x,z);
  if(distance<=-144)return base;
  const {x0,z0,step,width,depth,heights:h}=survey;
  if(x<x0||z<z0||x>x0+(width-1)*step||z>z0+(depth-1)*step)return base;
  const u=(x-x0)/step,v=(z-z0)/step,col=Math.min(width-2,Math.floor(u)),row=Math.min(depth-2,Math.floor(v));
  const s=u-col,t=v-row,i=row*width+col;
  const field=s+t<=1?h[i]*(1-s-t)+h[i+1]*s+h[i+width]*t:
    h[i+width+1]*(s+t-1)+h[i+width]*(1-s)+h[i+1]*(1-t);
  const fade=smooth(-144,23,distance)*(1-smooth(-2070,-1690,x)*smooth(-4930,-4700,z));
  const flat=base+(field-base)*fade;
  const pond=shore(x,z,32);
  if(!pond)return flat;
  const bank=pond.y-.30+clamp(pond.d,-20,32)*.075;
  return bank+(flat-bank)*smooth(5,32,pond.d);
}

export function dashuUnderlay(x,z,height){
  return height-12*smooth(-175,-24,margin(x,z))
    *(1-smooth(-1990,-1660,x)*smooth(-5020,-4670,z));
}

function tint(x,z,y){
  const vary=.019*Math.sin(x*.07+z*.09)+.024*Math.cos(z*.025-x*.029);
  const forest=inDashuForest(x,z);
  const green=forest||insideRing(park,x,z)||insideRing(eastPark,x,z)||insideRing(zoo,x,z);
  const leafLitter=Math.sin(x*.069)*Math.cos(z*.051)+Math.sin(x*.017+z*.038)*.56;
  const ground=forest?[.235+leafLitter*.037,.276-leafLitter*.023,.115]:
    green?[.241+leafLitter*.037,.340,.167]:[.348+leafLitter*.023,.368,.251];
  const rock=forest?smooth(155,265,y)*.025:0;
  return ground.map((c,i)=>c+vary*(i===2?.64:1)+rock);
}

function forestFloor(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const g=canvas.getContext('2d');let seed=82374;
  const sample=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  g.fillStyle='#d0c6a3';g.fillRect(0,0,256,256);
  for(let i=0;i<4200;i++){
    const x=sample()*256,z=sample()*256,r=sample();
    g.fillStyle=['#9f9974','#e4d5af','#b2ab82','#c7be96','#a59972'][i%5];
    g.globalAlpha=.19+sample()*.66;
    g.beginPath();g.ellipse(x,z,.38+r*3.1,.48+sample()*1.25,sample()*Math.PI,0,Math.PI*2);g.fill();
  }
  const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;
  map.wrapS=map.wrapT=1000;map.anisotropy=4;
  return groundFinish(new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.029,vertexColors:true,roughness:1}),'earth');
}

export function dashuSurvey(T,scene,ground){
  const material=forestFloor(T);
  const {x0,z0,step,width,depth}=survey;
  const pieces=8;
  const referenced=new T.Box3(),point=new T.Vector3(),worldBounds=new T.Sphere();
  for(let row=0;row<depth-1;row+=Math.ceil((depth-1)/pieces)){
    const nz=Math.min(depth-1-row,Math.ceil((depth-1)/pieces));
    const left=x0,top=z0+row*step;
    const mesh=new T.PlaneGeometry((width-1)*step,nz*step,width-1,nz).rotateX(-Math.PI/2)
      .translate(left+(width-1)*step/2,0,top+nz*step/2);
    const vertices=mesh.attributes.position,colors=new Float32Array(vertices.count*3),indices=[];
    const source=mesh.index.array;
    for(let i=0;i<source.length;i+=6){
      const a=source[i],x=vertices.getX(a),z=vertices.getZ(a);
      if(margin(x+step/2,z+step/2)>-113)indices.push(...source.subarray(i,i+6));
    }
    for(let i=0;i<vertices.count;i++){
      const x=vertices.getX(i),z=vertices.getZ(i),height=ground(x,z);
      vertices.setY(i,height-.18);colors.set(tint(x,z,height),i*3);
      mesh.attributes.uv.setXY(i,x/8.2,z/8.2);
    }
    mesh.setIndex(indices);mesh.setAttribute('color',new T.Float32BufferAttribute(colors,3));mesh.computeVertexNormals();
    const part=new T.Mesh(mesh,material);part.name='大蜀山 · 实测高程地形';part.receiveShadow=true;part.renderOrder=-30;
    // This opaque terrain has no vertex displacement. The strips retain unused survey
    // vertices, so use only indexed vertices for a conservative *additional* frustum test.
    // Leave geometry.boundingSphere to the renderer's original sort and mesh raycasts.
    if(indices.length){
      referenced.makeEmpty();
      for(const index of indices)referenced.expandByPoint(point.fromBufferAttribute(vertices,index));
      const indexedBounds=referenced.getBoundingSphere(new T.Sphere());
      indexedBounds.radius+=.02;
      part.intersectsFrustum=function(frustum){
        return frustum.intersectsSphere(worldBounds.copy(indexedBounds).applyMatrix4(this.matrixWorld))&&
          frustum.intersectsObject(this);
      };
    }
    scene.add(part);
  }
}
