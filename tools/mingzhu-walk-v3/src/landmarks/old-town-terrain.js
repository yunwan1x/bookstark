import {insideRing} from './parks/qingyuan-terrain.js';
import {smoothFeicui as smooth} from './parks/feicui-terrain.js';
import {groundFinish} from '../rendering/ground-finishes.js';

const windows=[[5500,7610,-8480,-4690],[5450,7580,-10485,-8375]];
const margin=(x,z,[left,right,top,bottom])=>Math.min(x-left,right-x,z-top,bottom-z);
const clearance=(x,z)=>Math.max(margin(x,z,windows[0]),margin(x,z,windows[1]));
const onSurvey=(x,z)=>x>=5450&&x<=7610&&z>=-10485&&z<=-4690;
export const oldTownBounds=(x,z,inset=0)=>onSurvey(x,z)&&clearance(x,z)>inset;
let raster,bodies=[],parks=[];

export function configureOldTown(map){
  const [left,top,step,width,depth,encoded]=map.height;
  const bytes=atob(encoded),height=new Float32Array(width*depth);
  for(let row=0,i=0;row<depth;row++){
    let elevation=0;
    for(let col=0;col<width;col++,i++){
      const delta=bytes.charCodeAt(i*2)|(bytes.charCodeAt(i*2+1)<<8);
      elevation+=delta<32768?delta:delta-65536;
      height[i]=elevation*.20;
    }
  }
  raster={left,top,step,width,depth,height};
  parks=[map.park,map.bao];
  bodies=map.water.map(([name,mode,level,outer,holes])=>{
    const x=outer.map(p=>p[0]),z=outer.map(p=>p[1]);
    return {name,mode,level,outer,holes,box:[Math.min(...x),Math.max(...x),Math.min(...z),Math.max(...z)]};
  });
}

export function oldTownWater(x,z){
  return bodies.find(({outer,holes,box})=>margin(x,z,box)>=0&&insideRing(outer,x,z)&&
    !holes.some(ring=>insideRing(ring,x,z)));
}

function shoreDistance(body,x,z){
  let squared=400;
  for(const ring of [body.outer,...body.holes]){
    for(let i=1;i<ring.length;i++){
      const [a,b]=ring[i-1],[c,d]=ring[i],u=c-a,v=d-b;
      const f=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));
      squared=Math.min(squared,(x-a-f*u)**2+(z-b-f*v)**2);
    }
  }
  return Math.sqrt(squared);
}

function survey(x,z){
  const {left,top,step,width,depth,height}=raster;
  const U=Math.max(0,Math.min(width-1.001,(x-left)/step)),V=Math.max(0,Math.min(depth-1.001,(z-top)/step));
  const u=Math.floor(U),v=Math.floor(V),a=U-u,b=V-v,i=v*width+u;
  return (height[i]*(1-a)+height[i+1]*a)*(1-b)+(height[i+width]*(1-a)+height[i+width+1]*a)*b;
}

export function oldTownGround(x,z,base){
  if(!raster||!onSurvey(x,z)||clearance(x,z)<=0)return base;
  const h=survey(x,z),water=oldTownWater(x,z);
  const floor=water?h+smooth(0,14,shoreDistance(water,x,z))*(Math.min(h,water.level-1.20)-h):h;
  const blend=1-smooth(-5010,-4690,z);
  return base+(floor-base)*blend;
}

export function oldTownUnderlay(x,z,base){
  return clearance(x,z)>-110?base-24:base;
}

export function oldTownTerrain(T,scene,ground,base){
  const material=groundFinish(base.clone(),'earth');material.color.setHex(0xffffff);material.vertexColors=true;
  const meshes=[];
  for(const [left,right,top,bottom] of [windows[1],[5500,7610,-8375,-4690]]){
    const geometry=new T.PlaneGeometry(right-left,bottom-top,Math.ceil((right-left)/19),Math.ceil((bottom-top)/19))
      .rotateX(-Math.PI*.5).translate((left+right)*.5,0,(top+bottom)*.5);
    const position=geometry.attributes.position,color=new Float32Array(position.count*3);
    for(let i=0;i<position.count;i++){
      const x=position.getX(i),z=position.getZ(i),river=oldTownWater(x,z);
      const noise=.034*Math.sin(x*.007+z*.005)+.014*Math.sin(x*.096-z*.049);
      const green=z<-8200&&x>5600&&x<7160&&parks.some(ring=>insideRing(ring,x,z));
      position.setY(i,ground(x,z)-(river?1.13:.42));
      color.set(green?[.39+noise,.49+noise,.30+noise*.72]:[.518+noise,.541+noise,.407+noise*.81],i*3);
    }
    geometry.setAttribute('color',new T.Float32BufferAttribute(color,3));
    geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);mesh.name='老城 · 地形';mesh.receiveShadow=true;mesh.renderOrder=-30;
    scene.add(mesh);meshes.push(mesh);
  }
  return meshes;
}
