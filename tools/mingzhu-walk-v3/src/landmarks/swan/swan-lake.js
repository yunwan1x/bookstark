import {textureImage,paintTexture} from '../../rendering/texture-image.js';
import {chooseTree} from '../../environment/trees.js';
import {openWater} from '../../environment/water-surface.js';
import {actor,walk} from '../../gameplay/daily-life.js';
import {landmarkKit,printBoard} from '../landmark-kit.js';
import {adUV,campaigns} from '../../rendering/ad-art.js';
import {feicuiBounds} from '../parks/feicui-terrain.js';
import {qingyuanBounds} from '../parks/qingyuan-terrain.js';
import {nanyanBounds} from '../parks/nanyan-terrain.js';
import {luogangBounds} from '../luogang/luogang-terrain.js';
import {southBounds,southMetroStops} from '../south/south-terrain.js';
import {dashuBounds} from '../parks/dashu-terrain.js';
import {botanicBounds} from '../parks/botanic-terrain.js';
import {oldTownBounds} from '../old-town-terrain.js';
import {applyFinish} from '../../buildings/interior-finishes.js';
import {groundFinish} from '../../rendering/ground-finishes.js';
import {swanDeckFooting,swanShelterDetour,swanShelterSignInstaller,swanShoreLife,swanWaterGuard} from './swan-shore-life.js';
import {theatreEntrance,theatrePlaza} from './swan-theatre-plaza.js';
import {line4Colors} from '../../metro/metro-ride.js';

import {infillBounds} from '../../world/infill.js';
export const cityMapScale=.00635;
export const cityMapCentreX=997.37;
export const cityMapCentreZ=-3837.09;
export const swanMetroStops=[
  {name:'图书馆',surface:'swanLibrary',keys:['swanLibrary']},
  {name:'天鹅湖',surface:'swanA',keys:['swanA','swanB','swanC']},
  {name:'天鹅湖东',surface:'swanEastMetro',keys:['swanEastMetro']},
  ...southMetroStops,
];
export function cityBounds(x,z,inset=0,core=false){
  return infillBounds(x,z,inset,core)||Math.hypot(x,z)<3000-inset||
    x>-1870+inset&&x<1455-inset&&z>-4740+inset&&z<-2500-inset||
    feicuiBounds(x,z,inset)||qingyuanBounds(x,z,inset)||nanyanBounds(x,z,inset)||luogangBounds(x,z,inset)||southBounds(x,z,inset)||dashuBounds(x,z,inset)||botanicBounds(x,z,inset)||oldTownBounds(x,z,inset);
}
export function lakeDistrictGround(x,z,original){
  if(z>=-3000)return original;
  const f=Math.min(1,(-z-3000)/338),blend=f*f*(3-2*f);
  return original*(1-blend)+.18*blend;
}

const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const average=points=>points.reduce(([x,z],[X,Z])=>[x+X/points.length,z+Z/points.length],[0,0]);
const yawTo=(x,z,tx,tz)=>Math.atan2(tx-x,tz-z);
const boxFor=points=>points.reduce(([left,right,top,bottom],[x,z])=>
  [Math.min(x,left),Math.max(x,right),Math.min(z,top),Math.max(z,bottom)],[Infinity,-Infinity,Infinity,-Infinity]);
function inside(points,x,z){
  let hit=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [a,b]=points[i],[c,d]=points[j];
    if((b>z)!==(d>z)&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit;
  }
  return hit;
}
export function ringMesh(T,ring,holes,height){
  const rings=[ring,...holes].map(points=>points.slice(0,-1)),flat=rings.flat();
  const offsets=[];
  let count=rings[0].length;
  for(const hole of rings.slice(1)){offsets.push(count);count+=hole.length;}
  const buffer=new T.BufferGeometry();
  buffer.setAttribute('position',new T.Float32BufferAttribute(flat.flatMap(([x,z])=>[x,height(x,z),z]),3));
  buffer.setIndex(T.triangulate(flat.flat(),offsets));buffer.computeVertexNormals();
  return buffer;
}
function plankRing(points,sideOffset){
  const border=points.map(([x,z],i)=>[x,z+sideOffset(i)]);
  return [...points,...border.reverse(),points[0]];
}
// These three seeded bitmaps are completed once, never repainted. Keep each
// shore/park material and texture separate (local tint/UV/disposal), but let
// Three share the immutable finished Source when the sampler key matches.
const shoreSources=new WeakMap();
function shoreBitmap(kind){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const g=canvas.getContext('2d'),image=g.createImageData(128,128);
  const base={sand:[205,184,140],wood:[157,133,102],grass:[120,141,95]}[kind];
  let seed=4931;
  for(let y=0;y<128;y++)for(let x=0;x<128;x++){
    seed=(seed*16807)%2147483647;
    const noise=(seed/2147483647-.5)*(kind==='grass'?48:26);
    const slow=Math.sin(x*.049+y*.098)*4+Math.sin(x*.153-y*.099)*3;
    const joint=kind==='wood'? (x%16===0||y===((x>>4)%2)*64?-35:Math.sin(x*1.88)*6):0;
    const i=(y*128+x)*4;
    for(let channel=0;channel<3;channel++)image.data[i+channel]=base[channel]+noise+slow+joint;
    image.data[i+3]=255;
  }
  g.putImageData(image,0,0);
  return canvas;
}
export function shoreMaterial(T,kind){
  if(kind==='stone')return applyFinish(T,new T.MeshStandardMaterial({color:0xcdccc1,side:T.DoubleSide,envMapIntensity:.42}),'outdoorPavers');
  let sources=shoreSources.get(T);
  const source=sources?.get(kind);
  const texture=new T.CanvasTexture(source?.data??shoreBitmap(kind));texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;
  if(source)texture.source=source; // do not clone or bump an existing Source's version
  const material=new T.MeshStandardMaterial({map:texture,roughness:.93,side:T.DoubleSide});
  if(!source){
    if(!sources)shoreSources.set(T,sources=new Map());
    sources.set(kind,texture.source); // only publish after a successful build
  }
  return material;
}
function paintShore(T,parent,ground,kind,rings,offset,material=shoreMaterial(T,kind)){
  const geometry=ringMesh(T,rings[0],rings.slice(1),(x,z)=>ground(x,z)+offset);
  const positions=geometry.attributes.position,uv=[];
  for(let i=0;i<positions.count;i++)uv.push(positions.getX(i)/2.8,positions.getZ(i)/(kind==='wood'?4.8:2.8));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  const surface=new T.Mesh(geometry,material);surface.name='天鹅湖 · '+kind;surface.receiveShadow=true;parent.add(surface);
  return surface;
}
// North civic lawn, seen in LA Design's paired views of the square. Fit just
// the dry paving between ways 776469726 and 991382697, not the lower decks.
// Keep the original shore batch; the dark radial courses replace stone, not decals.
function civicApron(T,surface,ground){
  const {geometry,material}=surface;
  const xyz=[...geometry.attributes.position.array],uv=[...geometry.attributes.uv.array];
  const tones=Array(xyz.length).fill(1),indices=[...geometry.index.array];
  let last=[-33.28,-4043.75,-33.15,-4040.35];
  function panel(next,tint=1){
    const n=xyz.length/3;
    for(const [x,z,u,v] of [last,next])for(const [a,b] of [[x,z],[u,v]]){
      xyz.push(a,ground(a,b)+.091,b);uv.push(a/2.8,b/2.8);tones.push(tint,tint,tint);
    }
    indices.push(n,n+1,n+2,n+1,n+3,n+2);
    last=next;
  }
  panel([-26.99,-4043.99,-26.85,-4040.60]);
  panel([-20.34,-4042.84,-21.41,-4039.62]);
  panel([-15.73,-4039.79,-17.79,-4037.08]);
  const spoke=a=>[16.6,20.1].flatMap(r=>[3.18+r*Math.sin(a),-4042.97+r*Math.cos(a)]);
  panel(spoke(-1.08));
  for(let i=-3;i<=2;i++){
    const a=.065+i*.275;
    panel(spoke(a-.1375));
    panel(spoke(a-.006));
    panel(spoke(a+.006),.37);
  }
  panel(spoke(.78));
  panel([21.51,-4033.45,22.14,-4030.11]);
  panel([25.83,-4033.10,25.24,-4030.06]);
  panel([30.78,-4031.63,30.09,-4029.13]);
  geometry.setAttribute('position',new T.Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setAttribute('color',new T.Float32BufferAttribute(tones,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();material.vertexColors=true;
}

function glassTexture(T){
  const size=256,canvas=document.createElement('canvas');canvas.width=canvas.height=size;
  const g=canvas.getContext('2d');let seed=18;
  const rand=()=>{seed=(seed*16807)%2147483647;return seed/2147483647;};
  for(let row=0;row<8;row++)for(let col=0;col<10;col++){
    const x=col*25.6,y=row*32,bias=Math.round(rand()*17)+Math.round(Math.sin(col*.88)*4);
    const shade=g.createLinearGradient(x,y,x+25.6,y+32);
    shade.addColorStop(0,`rgb(${42+bias},${78+bias},${93+bias})`);
    shade.addColorStop(1,`rgb(${38+bias},${68+bias},${84+bias})`);
    g.fillStyle=shade;g.fillRect(x,y,26.4,32);
    g.fillStyle='rgba(121,151,156,.42)';g.fillRect(x,y,1.3,32);g.fillRect(x,y,26.4,.86);
    if(rand()>.86){g.fillStyle='rgba(179,182,158,.38)';g.fillRect(x+3,y+25,18,1.7);}
  }
  const texture=new T.CanvasTexture(canvas);
  texture.name='广电新中心 · 分格玻璃';texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;
  return texture;
}
function sealScreen(T){
  const canvas=document.createElement('canvas');canvas.width=canvas.height=2;
  const paint=canvas.getContext('2d');paint.fillStyle='#d1d5d6';paint.fillRect(0,0,2,2);
  const texture=new T.CanvasTexture(canvas),image=textureImage();
  texture.name='广电新中心 · 小篆镂空铝板';texture.colorSpace=T.SRGBColorSpace;texture.wrapS=texture.wrapT=1000;texture.anisotropy=4;
  image.onload=()=>paintTexture(texture,image);
  image.src=new URL('./assets/tv-seal-screen.webp',import.meta.url).href;
  return texture;
}
function shell(T,scene,name,ring,bottom,top,wall,cap,scaleU=21,scaleV=24,entry,brow){
  const points=ring.slice(0,-1),verts=[],uvs=[],lip=[];
  let along=0;
  for(let i=0;i<points.length;i++){
    const a=points[i],b=points[(i+1)%points.length],next=along+distance(a,b);
    const strip=brow?.edges.includes(i);
    const pushWall=(left,right,lower=bottom,upper=top,metal=false)=>{
      const at=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      const p=at(left),q=at(right),u=along+(next-along)*left,v=along+(next-along)*right;
      const corners=[[p,lower(...p),u],[q,lower(...q),v],[q,upper(...q),v],[p,upper(...p),u]];
      for(const j of [0,1,2,0,2,3]){
        const [[x,z],y,w]=corners[j];
        if(metal)lip.push([x,y,z]);
        else{verts.push(x,y,z);uvs.push(w/scaleU,y/scaleV);}
      }
    };
    if(entry?.segment===i){
      pushWall(0,entry.start);pushWall(entry.end,1);pushWall(entry.start,entry.end,entry.lintel);
    }else{
      pushWall(0,1,bottom,strip?brow.cut:top);
    }
    if(strip){
      if(brow.cut)pushWall(0,1,brow.cut,brow.line,true);
      else pushWall(0,1,brow.line,brow.top);
    }
    along=next;
  }
  const walls=verts.length/3;
  for(const [x,y,z] of lip){verts.push(x,y,z);uvs.push(x/25,z/25);}
  for(const i of cap?T.triangulate(points.flat()):[]){
    const [x,z]=points[i];verts.push(x,top(x,z),z);uvs.push(x/25,z/25);
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uvs,2));
  if(cap){geo.addGroup(0,walls,0);geo.addGroup(walls,verts.length/3-walls,1);}geo.computeVertexNormals();
  const object=new T.Mesh(geo,cap?[wall,cap]:wall);object.name=name;object.receiveShadow=true;scene.add(object);
  return object;
}
function theatre(T,scene,ground,rock,glass,footprint,entry){
  const ring=footprint.slice(0,-1),[cx,cz]=average(ring),base=ground(cx,cz);
  shell(T,scene,'合肥大剧院 · 玻璃基座',footprint,()=>base,()=>base+6.3,glass,rock,21,24,
    {...entry.opening,lintel:(x,z)=>ground(x,z)+entry.landing+3.19});
  const [,,north,south]=boxFor(ring),columns=64;
  const edges=[.002,.314,.552,.789,.998],leading=[40.9,33.9,26.0,7.15],trailing=[6.4,28.0,21.6,13.35];
  const roofCanvas=document.createElement('canvas');roofCanvas.width=128;roofCanvas.height=64;
  const paint=roofCanvas.getContext('2d');
  // Run the stronger ribs along the shell, crossing the finer panel joints.
  paint.fillStyle='#dce1e4';paint.fillRect(0,0,128,64);
  paint.fillStyle='#a3acb2';paint.fillRect(0,0,128,2);
  for(let x=0;x<128;x+=32){
    paint.fillStyle='#64717b';paint.fillRect(x,0,1,64);
    paint.fillStyle='#f5f8fa';paint.fillRect(x+1,0,1,64);
  }
  const skin=new T.CanvasTexture(roofCanvas);skin.colorSpace=T.SRGBColorSpace;
  skin.wrapS=skin.wrapT=1000;skin.anisotropy=4;
  const roof=new T.MeshStandardMaterial({map:skin,vertexColors:true,metalness:.41,roughness:.43,side:T.DoubleSide});
  roof.emissive.set(0xffe4bd);roof.emissiveMap=skin;
  const trim=glass.clone();trim.color.set('#6c858e');trim.roughness=.34;trim.metalness=.49;
  trim.emissive.set(0xc4e2ff);
  const edgeLight=new T.MeshBasicMaterial({color:0xffdcab,side:T.DoubleSide,transparent:true,opacity:0,depthWrite:false});
  function footprintSpan(z){
    const crossings=[];
    for(let j=0;j<ring.length;j++){
      const [x,a]=ring[j],[X,b]=ring[(j+1)%ring.length];
      if((a<=z&&z<b)||(b<=z&&z<a))crossings.push(x+(X-x)*(z-a)/(b-a));
    }
    return [Math.min(...crossings),Math.max(...crossings)];
  }
  function profile(band,t,u){
    const s=edges[band]+(edges[band+1]-edges[band])*t;
    const arch=Math.max(0,1-u*u)**.72;
    const z=north+(south-north)*s+7.1*Math.sin(s*Math.PI)*arch;
    const [l,r]=footprintSpan(z),x=l+(r-l)*(u+1)/2;
    const rise=trailing[band]+(leading[band]-trailing[band])*(.5-.5*Math.cos(Math.PI*t));
    const curl=band===3?8.6*Math.sin(Math.PI*t):2.45*Math.sin(Math.PI*t);
    return [x,base+6.3+arch*(rise+curl-6.3)+(x-cx)*.004*arch,z];
  }
  function panel(rows,sample,material,name){
    const points=[],uv=[],colors=[],indices=[],tint=new T.Color();
    for(let j=0;j<=rows;j++)for(let i=0;i<=columns;i++){
      const u=2*i/columns-1,t=j/rows,[x,y,z]=sample(t,u);points.push(x,y,z);
      uv.push(material===roof?t*4:x/12,material===roof?u*48:y/10);
      tint.set(i%9===0?'#edf0ef':'#ffffff');colors.push(tint.r,tint.g,tint.b);
      if(j&&i){
        const c=j*(columns+1)+i,a=c-columns-2,b=a+1,d=c-1;indices.push(a,d,b,d,c,b);
      }
    }
    const geometry=new T.BufferGeometry();
    geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
    geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
    geometry.setIndex(indices);geometry.computeVertexNormals();
    const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.receiveShadow=true;scene.add(mesh);
  }
  for(let i=0;i<edges.length-1;i++){
    panel(16,(t,u)=>profile(i,t,u),roof,'合肥大剧院 · 珍珠白拱壳 '+(i+1));
    panel(1,(t,u)=>{
      const [x,y,z]=profile(i,0,u);
      return [x,y+.027+t*.13,z-.13];
    },edgeLight,'合肥大剧院 · 拱壳沿线灯 '+(i+1));
    if(i){
      panel(2,(t,u)=>{
        const [x,top,z]=profile(i-1,1,u),[,low]=profile(i,0,u);
        return [x,low+(top-low)*t,z+.025];
      },trim,'合肥大剧院 · 拱壳玻璃采光带 '+i);
    }
  }
  return power=>{
    roof.emissiveIntensity=power*.24;
    trim.emissiveIntensity=power*.094;
    edgeLight.opacity=power*.82;
  };
}

function theatreApproach(T,root,map,ground,props){
  const access=map.features.find(f=>f[0]==='road'&&f[1]==='290169192')?.[5];
  if(!access?.length)return;
  const [a,b]=access,[x,z]=a,len=distance(a,b),dx=(b[0]-x)/len,dz=(b[1]-z)/len;
  const at=(along,side)=>[x+dx*along+dz*side,z+dz*along-dx*side];
  const pavement=shoreMaterial(T,'stone'),yaw=Math.atan2(dx,dz);
  const plaza=[[-291.4,-4011],[-267,-4012.3],[-261,-3996],[-267,-3989],
    [-291,-3993],[-293,-4001],[-291.4,-4011]];
  const pits=[],soil=groundFinish(new T.MeshStandardMaterial({color:0x625947,roughness:.98,side:T.DoubleSide}),'earth');
  for(const dir of [-1,1]){
    const kerb=at(0,dir*3.35),path=[kerb,at(len-8,dir*3.35),at(len-8,dir*7.50),at(0,dir*7.50),kerb];
    paintShore(T,root,ground,'stone',[path],.079,pavement);
    for(let t=7;t<len-12;t+=19){
      const [X,Z]=at(t,dir*7.32);
      props.cyl(X,2.61,Z,.105,5.23,.105,'#596362');
      props.box(X,5.18,Z,.23,.10,.63,'#e1d6b8',yaw);
      props.box(X,5.25,Z,.24,.05,.66,'#6e7875',yaw);
      props.solid(X,Z,.10,.10,5.28);
      const [tx,tz]=at(t+6.2,dir*10.5);
      const kind=dir>0?'camphor':'plane';
      const paved=inside(plaza,tx,tz);
      if(paved){
        const half=.65,ring=[[-half,-half],[half,-half],[half,half],[-half,half]]
          .map(([u,v])=>[tx+u,tz+v]);
        if(ring.every(([u,v])=>inside(plaza,u,v))){
          ring.push(ring[0]);pits.push(ring);
          paintShore(T,root,ground,'soil',[ring],.069,soil).name='合肥大剧院 · 树池泥土';
          for(const sign of [-1,1]){
            props.box(tx+half*sign,.094,tz,.075,.067,1.38,'#aaa397');
            props.box(tx,.094,tz+half*sign,1.24,.067,.075,'#aaa397');
          }
        }
      }
      props.tree(tx,tz,5.72+(t%7)*.14,kind,tx*29+tz*31,paved?.153:-.36,.91,paved?'pit':'street');
    }
  }
  paintShore(T,root,ground,'stone',[plaza,...pits],.085,pavement).name='合肥大剧院 · 广场铺装';
}

// Midpoint and inward normal of the north edge of OSM 776715368.
// An outdoor game viewpoint, not a surveyed entrance or an indoor link.
const in77Yaw=Math.atan2(28.7,198.2);
const in77Front=d=>[305.7-Math.sin(in77Yaw)*d,-3238.05-Math.cos(in77Yaw)*d];

// A local rhythm from the Xindi exterior, not a surveyed doorway. Keep the
// existing wayfinding face in front; glass uses the lake district day/night map.
function in77Cladding(k,materials,glass,ground){
  const [x,z]=in77Front(.07),y=ground(...in77Front(.22)),c=Math.cos(in77Yaw),s=Math.sin(in77Yaw);
  k.part(materials.panel,glass,x,y-ground(x,z)+9,z,40,18.6,1,'#f2f6f5',in77Yaw+Math.PI);
  const rail=(u,lift,d,w,height,depth,color)=>{
    const [a,b]=in77Front(d),X=a+c*u,Z=b-s*u;
    k.box(X,y-ground(X,Z)+lift,Z,w,height,depth,color,in77Yaw);
  };
  const trim='#c6c7c1',ink='#303941';
  rail(0,.1,.1,40,.52,.13,ink);
  rail(0,3.33,.10,40,.29,.13,ink);
  rail(0,3.5,.115,40,.05,.12,trim);
  rail(0,6.3,.10,14.86,5.56,.09,'#171f27');
  rail(0,18.19,.11,40,.22,.12,trim);
  for(const side of [-1,1]){
    rail(side*19.66,9.22,.10,.64,17.72,.12,'#697178');
    for(let i=0;i<10;i++){
      rail(side*(i*2+1),1.77,.1,.085,2.82,.1,'#92958e');
      rail(side*(7.93+i*1.14),10.8,.11,i%3 ? .32 : .48,14.54,.13,i%3 ? trim : '#989fa1');
    }
  }
  // Xindi's lake-facing panorama: pale prow, inclined shop glazing and two
  // runs of fins. Fit the east end of the north wall only, not Qianshan Rd.
  const pale='#f3f2ec',metal='#aeb8bc';
  // h,d specify the outer face; return thickness towards the existing wall.
  function bay(u,w,h,d,H,D,color,t=0){
    const pitch=Math.atan2(D-d,H-h),len=Math.hypot(D-d,H-h);
    const [a,b]=in77Front((d+D-t*Math.cos(pitch))/2),X=a+c*u,Z=b-s*u;
    k.part(t?materials.unit:materials.panel,t?materials.shape:glass,
      X,y-ground(X,Z)+(h+H+t*Math.sin(pitch))/2,Z,w,len,t||1,color,in77Yaw+Math.PI,pitch);
  }
  for(let i=0;i<4;i++)bay(30+i*20,20,.16,.1,9.83,.1,'#e2ebed');
  rail(60,0,.105,80,.46,.14,ink);
  rail(60,3.78,.13,80,.33,.16,metal);
  rail(24,13.4,.135,8,11.64,.12,pale);
  bay(64,72,3.9,.125,9.72,.945,ink,.9);
  for(let i=0;i<3;i++)bay(40+i*24,24,3.9,.17,9.72,.99,'#e9f0f2');
  bay(64,72,9.69,.98,12.44,2.18,'#293541',1.12);
  rail(64,9.74,.985,72,.16,.14,ink);
  rail(64,15.8,1.09,72,6.84,2.18,pale);
  rail(64,12.43,2.18,72,.18,.16,metal);
  rail(64,19.14,2.18,72,.2,.16,metal);
  bay(60,20,14.05,2.23,18.02,2.23,'#e2ebed');
  for(const h of [14.04,18.03])rail(60,h,2.24,20,.14,.14,metal);
  for(let u=22;u<100;u+=2){
    rail(u,1.92,.14,.085,3.43,.09,metal);
    if(u<28)continue;
    const fin=(u>=50&&u<=68)||(u>=84&&u<=94);
    bay(u,fin ? .18 : .065,3.9,fin ? .32 : .21,9.73,fin ? 1.14 : 1.03,fin ? '#c8b697' : ink,fin ? .19 : .069);
    if(u>=50&&u<=70)rail(u,16.04,2.245,.084,3.88,.08,metal);
    if(fin)bay(u,.18,9.70,1.175,12.42,2.31,'#c8b697',.2);
  }
}

// The four original public display faces may borrow the existing city media
// atlas. The inset is only the illustrated half of a stock fictional poster;
// the neighboring lettering, all original glass and the atlas itself stay put.
function in77FoldedMedia(T,mediaArt,points,uv,foldStart){
  try{
    const material=mediaArt?.material,texture=mediaArt?.texture,image=texture?.image,ad=campaigns[59];
    if(material?.constructor!==T.MeshBasicMaterial||texture?.constructor!==T.CanvasTexture||
       material.map!==texture||material.toneMapped!==false||material.side!==0||
       !texture.isCanvasTexture||texture.colorSpace!==T.SRGBColorSpace||texture.flipY!==true||
       texture.generateMipmaps!==true||texture.anisotropy!==4||
       image?.width!==3072||image.height!==1760||typeof image.getContext!=='function'||
       !Object.hasOwn(material,'onBeforeCompile')||typeof material.onBeforeCompile!=='function'||!Object.hasOwn(material,'customProgramCacheKey')||
       material.customProgramCacheKey()!=='city-advertising-v1'||
       ad?.topic!=='garden'||ad.style!==1||ad.photo!==21||
       foldStart!==18||points.length!==45||uv.length!==90)return null;
    const [l,b,r,t]=adUV(59,false);
    const left=l+29.5/image.width,right=l+110.5/image.width,
      bottom=t-77.5/image.height,top=t-27.5/image.height;
    if(![left,right,bottom,top].every(Number.isFinite)||!(l<left&&left<right&&right<r&&b<bottom&&bottom<top&&top<t))return null;
    const front=points.slice(foldStart,foldStart+12);
    if(!front.every(p=>Array.isArray(p)&&p.length===3&&p.every(Number.isFinite)))return null;
    for(let i=0;i<12;i+=3){
      const [a,b,c]=front.slice(i,i+3);
      if(!((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0])>0))return null;
    }
    const xs=front.map(p=>p[0]),ys=front.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),
      width=Math.max(...xs)-x,height=Math.max(...ys)-y;
    if(!(width>0&&height>0))return null;
    const mapped=front.flatMap(([u,v])=>[left+(right-left)*(u-x)/width,bottom+(top-bottom)*(v-y)/height]);
    if(!mapped.every(Number.isFinite))return null;
    const cycle=Array(points.length*4).fill(0);
    for(let i=foldStart;i<foldStart+12;i++)cycle[i*4+2]=1;
    return {material,mapped,cycle};
  }catch{return null;}
}

// North frontage, west of the existing guide. Approximate public silhouette
// and transom proportions only; no ad, entrance, tenant or walkable floor.
function in77West(T,root,materials,glass,ground,mediaArt){
  const wing=new T.Group(),k=landmarkKit(T,materials,wing,()=>0);
  // Local +x west; +z lakeward. x=-72..8 is u=-20..-100 on the original wall.
  const x=305.7-92*Math.cos(in77Yaw),z=-3238.05+92*Math.sin(in77Yaw);
  wing.position.set(x,ground(x,z),z);wing.rotation.y=in77Yaw+Math.PI;
  wing.name='新地中心 · 祁门路西翼';wing.updateMatrix();wing.matrixAutoUpdate=false;
  const metal='#aeb8bc',joint='#707c83',pale='#f3f2ec',ink='#36444c';
  const slab=(l,r,b,t,d,color,thickness=.04)=>
    k.box((l+r)/2,(b+t)/2,d-thickness/2,r-l,t-b,thickness,color);
  const points=[],uv=[];
  const ribbon=(l,r,b,t,d,row)=>{
    for(const [u,y] of [[l,b],[r,b],[r,t],[l,b],[r,t],[l,t]]){
      points.push([u,y,d]);uv.push((u+72)/20,(row+(y-b)/(t-b))/8);
    }
  };
  // Shaded shopfront, pale transom and the long stone-coloured upper skin.
  ribbon(-72,8,.16,3.59,.11,5);
  slab(-72,8,-.22,.21,.175,ink,.1);
  slab(-72,8,3.54,4.02,.16,joint);
  slab(-72,8,3.83,3.99,.23,metal,.12);
  slab(-72,8,4,7.61,.105,'#c7d4d5');
  for(let i=0;i<=40;i++){
    const u=-72+i*2,w=i%5?.047:.123;
    if(i<40&&u< -6&&i%3!==1)slab(u,u+2,4.02,7.59,.132,i%3?'#cdd9d8':'#bcccd0',.018);
    slab(Math.max(-72,u-w),Math.min(8,u+w),.21,3.54,.175,i%5?metal:pale,.065);
    if(u< -6)slab(u,u+.056,4,7.6,.171,joint,.065);
  }
  slab(-72,8,7.6,19.22,.095,pale);
  slab(-72,-5.48,7.49,7.66,.216,metal,.14);
  slab(-72,8,19.05,19.24,.185,metal,.12);
  slab(-50,-8,11.13,11.17,.124,'#c9cbc9');
  slab(-46,8,14.53,14.57,.124,'#c9cbc9');
  for(let i=-44;i<8;i+=8)slab(i,i+.032,7.66,19.05,.13,'#c9cbc9');
  for(const [end,lo,hi,row] of [[-46,14.55,17.96,2],[-50,11.15,13.42,6]]){
    ribbon(-72,end,lo,hi,.144,row);
    for(const h of [lo,hi])slab(-72,end,h-.067,h+.067,.205,metal,.102);
    for(let i=-70;i<=end;i+=2)slab(i-.035,i+.035,lo,hi,.195,joint,.07);
  }
  // Four creased faces and five shallow returns under a folded perimeter.
  const a=[-7.4,4,.26],b=[7.4,4,.26],c=[7.4,12.2,.26],d=[1.6,12.2,2];
  const e=[-4.9,8.4,.39],f=[.4,4,.58],l=[e[0],8.32,.26],p=[d[0],11.1,.26];
  const foldStart=points.length;
  for(const v of [a,f,e, f,c,e, f,b,c, e,c,d, a,e,l, e,d,p, e,p,l, d,c,p, a,b,f]){
    const [u,y,h]=v;
    points.push(v);uv.push((u+.08*h)/10,(y+.9*h)/10);
  }
  const edge=([u,v,w],[X,Y,Z],width,color)=>{
    const len=Math.hypot(X-u,Y-v,Z-w);
    k.box((u+X)/2,(v+Y)/2,(w+Z)/2,width,len,width,color,Math.atan2(X-u,Z-w),Math.acos((Y-v)/len));
  };
  for(const ends of [[a,e],[e,d],[d,c],[c,b],[b,f],[f,a]])edge(...ends,.135,metal);
  edge(e,c,.083,ink);edge(c,f,.065,ink);
  k.finish();
  for(const part of wing.children)part.castShadow=false;
  const display=in77FoldedMedia(T,mediaArt,points,uv,foldStart);
  if(display)for(let i=0;i<24;i++)uv[foldStart*2+i]=display.mapped[i];
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(points.flat(),3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  if(display){
    geo.setAttribute('adCycle',new T.Float32BufferAttribute(display.cycle,4));
    geo.addGroup(0,18,0);geo.addGroup(18,12,1);geo.addGroup(30,15,0);
  }
  const panel=new T.Mesh(geo,display?[glass,display.material]:glass);panel.receiveShadow=true;wing.add(panel);
  root.add(wing);
  return wing;
}

// Park-side lookout on the existing wooden strip, not a visitor entrance.
// Keep its furniture off both carriageways of Qimen Rd and out of the sand.
export const tvLookout={
  sight:['swanTVView','安徽广电新中心 · 南岸远眺',-232,-3327.5,-175,-3082,.385],
  sign:[2.5,2.15],lamp:[4.6,2.15],
};
const sights=[
  ['swanBeach','黄金海岸 · 南岸沙滩',-106,-3338,-275,-4060,-.062],
  ['swanNorth','天鹅湖 · 北岸对望广电中心',-54,-4010.6,-173,-3081,.041],
  ['swanWest','天鹅湖 · 西岸观景台',-1073.5,-3797.8,-1058,-3781,-.037],
  ['swanFish','天鹅湖 · 东北岸鱼水情',398,-3831,397,-3841,.14],
  ['swanTV','安徽广电新中心 · 湖侧前场',-252.6,-3201.8,-251.5,-3192.2,.075],
  ['swanCivic','市民广场 · 湖畔中轴',1,-4285,0,-3990,-.044],
  tvLookout.sight,
];

function southScreen(T,tower,fromNorth,base,screen){
  // 776678659, west to east on the south convex arc only. Reuse the game's
  // seal motifs, not a transcription. Keep the lakeside reflection glass.
  const arc=fromNorth.slice(11,20).reverse(),panel=[],uv=[],faces=[];
  const normals=arc.slice(1).map(([x,z],i)=>{
    const [X,Z]=arc[i],span=Math.hypot(x-X,z-Z);
    return [(Z-z)/span,(x-X)/span];
  });
  let run=0;
  for(const [i,[x,z]] of arc.entries()){
    const [a,b]=normals[i-1]??normals[0],[c,d]=normals[i]??normals[i-1];
    const offset=.8/(1+a*c+b*d),u=x+offset*(a+c),v=z+offset*(b+d),j=2*i;
    if(i){
      run+=Math.hypot(u-panel.at(-3),v-panel.at(-1));
      faces.push(j-2,j,j+1,j-2,j+1,j-1);
    }
    panel.push(u,base+17.7,v,u,base+208.8,v);
    uv.push(run,0,run,17/4);
  }
  for(let i=0;i<uv.length;i+=2)uv[i]/=run;
  const skin=new T.BufferGeometry();
  skin.setAttribute('position',new T.Float32BufferAttribute(panel,3));
  skin.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  skin.setIndex(faces);skin.computeVertexNormals();
  const relief=new T.Mesh(skin,screen);
  relief.name='安徽广电新中心 · 南弧篆纹屏';relief.receiveShadow=true;tower.add(relief);
}

export function swanLake(ctx,scene,map,ground,{mapFill,solid,serviceStops=new Set(),bridgeSpans=()=>null,roadDetails={},mediaArt}){
  const {T,materials}=ctx,root=new T.Group();root.name='天鹅湖及政务区';scene.add(root);
  const shoreBounds=boxFor(map.outer),[west,east,north,south]=shoreBounds;
  const water=(x,z)=>x>west&&x<east&&z>north&&z<south&&inside(map.outer,x,z)&&!map.islands.some(ring=>inside(ring,x,z));
  const buildings=Object.values(map.parts).map(part=>({ring:part.points,bounds:boxFor(part.points)}));
  const lakeY=.24,footing=swanDeckFooting(map.features,bridgeSpans,ground,lakeY);
  const shelterDetour=swanShelterDetour(map.features,roadDetails),shelterPoses=shelterDetour?.poses??{};
  let shoreLife,theatreCampus;
  function blocked(x,z,height,vehicle){
    if(z>-2950)return false;
    if(height<.55){
      if(water(x,z)&&swanWaterGuard(true,height,vehicle,footing(x,z,height)))return true;
    }else if(vehicle&&footing(x,z,height)!==null&&water(x,z))return true;
    if(theatreCampus?.blocked(x,z,height,vehicle))return true;
    const deck=shoreLife?.terraceRise(x,z);
    if(deck!=null&&(vehicle||Math.abs(deck-height)>.21))return true;
    return buildings.some(({ring,bounds:[w,e,n,s]})=>x>w&&x<e&&z>n&&z<s&&inside(ring,x,z));
  }
  mapFill('lake-water',map.outer,map.islands);
  const updateWater=openWater(T,root,map,ringMesh,{level:lakeY,name:'天鹅湖 · OSM 岸线与湖中岛',palette:'city'});
  const meadow=shoreMaterial(T,'grass');
  for(const ring of map.shoreParks)paintShore(T,root,ground,'grass',[ring],.019,meadow);
  for(const island of map.islands)paintShore(T,root,ground,'grass',[island],.085,meadow);
  const beach=map.outer.slice(103,119);
  const sand=plankRing(beach,i=>15.5+2.3*Math.sin(i*.64));
  const dryEdge=beach.map(([x,z],i)=>[x,z+15.5+2.3*Math.sin(i*.64)]);
  const boardwalk=plankRing(dryEdge,()=>5.4);
  const sandSurface=paintShore(T,root,ground,'sand',[sand],.075);
  paintShore(T,root,ground,'wood',[boardwalk],.088);
  paintShore(T,root,ground,'grass',[plankRing(dryEdge.map(([x,z])=>[x,z+5.4]),()=>18)],.028,meadow);
  mapFill('footway',boardwalk,[]);
  const northBank=map.outer.slice(234,270).map(([x,z])=>[x,z-1.65]);
  const promenadePaving=plankRing(northBank,()=>-4.8);
  civicApron(T,paintShore(T,root,ground,'stone',[promenadePaving],.091),ground);
  paintShore(T,root,ground,'grass',[plankRing(northBank,()=>-24)],.034,meadow);
  mapFill('footway',promenadePaving,[]);
  const sandSteps=[[-213,-3326],[-116,-3324],[38,-3330],[160,-3324],[260,-3321]];

  const glass=new T.MeshStandardMaterial({map:glassTexture(T),color:0xc4dce3,roughness:.25,metalness:.37,side:T.DoubleSide,emissive:0x26343a,emissiveIntensity:.04});
  const towerGlass=glass.clone();
  towerGlass.emissiveMap=towerGlass.map;towerGlass.emissive.set(0x9dc6f5);towerGlass.emissiveIntensity=0;
  const steel=new T.MeshStandardMaterial({color:0x9aaeb0,roughness:.41,metalness:.33,side:T.DoubleSide});
  const screen=new T.MeshStandardMaterial({map:sealScreen(T),alphaTest:.43,metalness:.22,roughness:.51,side:T.DoubleSide});
  screen.emissiveMap=screen.map;screen.emissive.set(0xffbe76);screen.emissiveIntensity=0;
  const backing=glass.clone();backing.emissive.set(0xf1ae68);backing.emissiveIntensity=0;
  const plinth=applyFinish(T,new T.MeshStandardMaterial({color:0x8e9b9a,roughness:.62,side:T.DoubleSide}),'outdoorPavers');
  const fromNorth=map.parts['776678659'].points,centre=average(fromNorth.slice(0,-1)),base=ground(...centre);
  const crown=(x,z)=>base+229.4+(x-centre[0])*.055+(z-centre[1])*.069;
  const tower=shell(T,root,'安徽广电新中心 · 弧形玻璃主塔',fromNorth,(x,z)=>ground(x,z)-.28,crown,towerGlass,steel);
  southScreen(T,tower,fromNorth,base,screen);
  const mast=landmarkKit(T,materials,root,ground);
  const [tx,tz]=[centre[0]+6,centre[1]-3];
  mast.box(tx,232.2,tz,12.3,6.8,10.8,'#8b9da1');
  mast.cyl(tx,236,tz,5.1,3.5,6.9,'#afc0c0');
  for(let i=0;i<8;i++){
    const y=237.5+i*6.3,reach=3.8-i*.405,next=Math.max(.21,reach-.41);
    for(const x of [-1,1])for(const z of [-1,1]){
      mast.rod(tx+x*reach,y,tz+z*reach,tx+x*next,y+6.3,tz+z*next,.29,'#bac8c7');
      mast.rod(tx+x*reach,y,tz+z*reach,tx-x*next,y+6.3,tz+z*next,.11,'#7d9395');
    }
  }
  mast.rod(tx,288,tz,tx,301.7,tz,.40,'#b8c6c6');
  mast.ball(tx,301.4,tz,.53,.58,.53,'#994730');
  mast.finish();
  const rising=(x,z)=>base+25+74*Math.pow(Math.max(0,Math.min(1,(x+313+(z+3155)*.43)/174)),2.16);
  // NDA's lake-facing views: a glazed brow above the seal screen. Fit
  // only the outer arc, sharing the existing glass and roof-metal batches.
  const arcEdges={776678663:[1,2,3],776678664:[4,5],776678665:[3,4],776678666:[3,4],
    776678667:[2,3],776678668:[2,3],776678669:[3,4,5],776678670:[3,4,5],776678671:[3,4,5],776678672:[3,4]};
  const line=(x,z)=>base+.862*(rising(x,z)-base);
  const cut=(x,z)=>line(x,z)-Math.min(.68,.01*(rising(x,z)-base));
  const doorPart=map.parts['776678664'].points,doorEdge=5,[doorA,doorB]=doorPart.slice(doorEdge,doorEdge+2);
  const doorT=.68,doorWidth=9.10,doorHalf=doorWidth/2/distance(doorA,doorB);
  const doorX=doorA[0]+doorT*(doorB[0]-doorA[0]),doorZ=doorA[1]+doorT*(doorB[1]-doorA[1]);
  const doorYaw=Math.atan2(doorA[1]-doorB[1],doorB[0]-doorA[0]);
  const entrance={x:doorX,z:doorZ,yaw:doorYaw,width:doorWidth};
  const opening={segment:doorEdge,start:doorT-doorHalf,end:doorT+doorHalf,lintel:()=>ground(doorX,doorZ)+4.22};
  for(const [id,part] of Object.entries(map.parts)){
    if(!id.startsWith('776678')||id==='776678659')continue;
    const outer=part.points,lower=id==='776678675'||id==='776678673';
    const entry=id==='776678664'?opening:undefined,top=lower?()=>base+27.4:rising,edges=arcEdges[id];
    const mid=average(outer.slice(0,-1));
    const inset=outer.map(([x,z])=>{
      const span=Math.max(.72,Math.hypot(x-mid[0],z-mid[1]));
      return [x+(mid[0]-x)*.72/span,z+(mid[1]-z)*.72/span];
    });
    shell(T,root,'安徽广电新中心 · 花岗岩台基',outer,(x,z)=>ground(x,z)-.31,(x,z)=>ground(x,z)+.24,
      plinth,null,14,14,entry&&{...entry,lintel:(x,z)=>ground(x,z)+.24});
    shell(T,root,'安徽广电新中心 · '+(lower?'演播与连廊':'上扬书卷幕墙'),outer,(x,z)=>ground(x,z)+.24,()=>base+9.5,glass,steel,21,24,entry,edges&&{edges,line,top});
    shell(T,root,'安徽广电新中心 · 幕墙内层玻璃',inset,()=>base+9.48,(x,z)=>top(x,z)-.19,backing,null);
    shell(T,root,'安徽广电新中心 · 镂空篆书幕墙',outer,()=>base+9.5,top,screen,steel,18,12,null,edges&&{edges,line,cut});
  }
  const theatreFootprint=map.parts['88785654'].points,theatreDoor=theatreEntrance(theatreFootprint);
  const theatreLight=theatre(T,root,ground,steel,glass,theatreFootprint,theatreDoor);
  theatreCampus=theatrePlaza(ctx,root,map,ground,solid,theatreDoor,{inside,ringMesh,shoreMaterial,mapFill});
  const localStation=map.parts['308690228'].points;
  const studioGround=ground(...average(localStation));
  shell(T,root,'合肥广电中心 · 北岸市级广播电视楼',localStation,()=>studioGround,()=>studioGround+20.5,glass,steel);

  const props=landmarkKit(T,materials,root,ground,solid);
  const streets=new T.Group();streets.name='政务区 · OSM 过街与公交站';root.add(streets);
  const streetKit=landmarkKit(T,materials,streets,ground,solid);
  for(const [x,z,yaw,width] of map.street.crossings){
    const count=Math.max(3,Math.round(width/.81)),spacing=(width-.28)/count;
    for(let i=0;i<count;i++){
      const offset=(i-(count-1)/2)*spacing;
      streetKit.box(x+Math.cos(yaw)*offset,.104,z-Math.sin(yaw)*offset,spacing*.48,.016,2.61,'#deddd1',yaw);
    }
  }
  for(const [x,z,yaw,label,id] of map.street.busStops){
    if(serviceStops.has(id))continue;
    const sn=Math.sin(yaw),cs=Math.cos(yaw);
    streetKit.cyl(x,1.64,z,.081,3.2,.081,'#68817c');
    streetKit.box(x,2.68,z,.79,.88,.10,'#3d6664',yaw);
    streetKit.face(x+sn*.055,2.68,z+cs*.055,.72,.80,printBoard({tag:'合肥公交',title:label,sub:'公交停靠站',color:'#316c69'}),yaw,true,224);
    streetKit.solid(x,z,.14,.14,3.15);
  }
  streetKit.finish();
  const fish=[397,-3841];
  props.cyl(fish[0],.31,fish[1],7.1,.57,7.1,'#b5b8ad');
  for(const [i,tint] of ['#a6b2b6','#c19a77'].entries()){
    const direction=i?1:-1;
    for(let j=0;j<15;j++){
      const a=(j-7)*.126;
      props.ball(fish[0]+direction*(.43+1.68*Math.cos(a*1.21)),1.17+(j/14)*3.37,fish[1]+direction*1.33*Math.sin(a),.47+.23*Math.sin(j/14*Math.PI),.57,.69,tint);
    }
    props.ball(fish[0]+direction*1.48,4.61,fish[1]+direction*1.13,.71,.94,.76,tint);
    for(const s of [-1,1])props.rod(fish[0]+direction*1.44,.99,fish[1]-direction*.99,
      fish[0]+direction*(1.53+s*.58),.62,fish[1]-direction*1.86,.22,tint);
  }
  theatreApproach(T,root,map,ground,props);
  const stationPoses={};
  const stationDoors=[
    ['swanA','天鹅湖站 · A 口','4 号线　黄金海岸',0],
    ['swanB','天鹅湖站 · B 口','4 号线　绿轴公园 · 万象城',0],
    ['swanC','天鹅湖站 · C 口','4 号线　3 号口 · 绿轴公园',Math.PI],
    ['swanLibrary','图书馆站 · 湖西入口','3 / 4 号线',-Math.PI/2],
    ['swanEastMetro','天鹅湖东站 · C 口','4 号线',Math.PI],
    ['swanTheatreMetro','合肥大剧院站 · A 口','3 号线　合肥大剧院',Math.PI],
  ];
  for(const [key,label,sub,yaw] of stationDoors){
    const [x,z]=map.stations[key],s=Math.sin(yaw),c=Math.cos(yaw);
    stationPoses[key]={label,pose:[x+s*3.28,z+c*3.28,yaw+Math.PI]};
  }
  const nearbyRoads=map.features.filter(f=>f[0]==='road'&&!['path','footway','steps','cycleway'].includes(f[3]))
    .map(f=>f[5]);
  const inRoad=(x,z)=>nearbyRoads.some(line=>line.some(w=>Math.abs(w[0]-x)<9&&Math.abs(w[1]-z)<9));
  const trees=[],lightSites=[],benches=[];
  let planted=0,run=0;
  for(let i=1;i<map.outer.length;i++){
    const a=map.outer[i-1],[x,z]=a,[X,Z]=map.outer[i],len=distance(a,[X,Z]);
    if(len<.05)continue;
    for(;run<len;run+=23){
      const f=run/len,dx=(X-x)/len,dz=(Z-z)/len;
      const px=x+f*(X-x),pz=z+f*(Z-z),offset=px>-285&&px<308&&pz>-3385?25:8+3*Math.sin(i);
      const direction=water(px-dz*2,pz+dx*2)?-1:1;
      const xx=px-dz*direction*offset,zz=pz+dx*direction*offset;
      // Moving this lookout must not reseed the trees and lights around the lake.
      if(water(xx,zz)||inRoad(xx,zz)||blocked(xx,zz,0)||sights.some(([key,,sx,sz])=>key!=='swanTVView'&&Math.hypot(sx-xx,sz-zz)<14))continue;
      const kind=chooseTree('shore',.5+.49*Math.sin(i*3.31+(planted+1)*1.83));
      const size=1+.27*Math.sin(planted++*1.43);
      const h=(kind==='redwood'?11.4:kind==='wingnut'?9.1:7.65)*size;
      trees.push({x:xx,z:zz,h,kind});
      props.tree(xx,zz,h,kind,planted);
      if(planted%3===0){
        const bx=xx-dz*direction*5,bz=zz+dx*direction*5;
        if(!water(bx,bz)&&!inRoad(bx,bz)){
          props.cyl(bx,2.33,bz,.104,4.65,.104,'#495d59');
          props.box(bx,4.56,bz,.49,.17,.25,'#cfceaa');
          lightSites.push({x:bx,z:bz,y:ground(bx,bz)+4.475,kind:'path'});
        }
      }
    }
    run-=len;
  }
  for(const [x,z] of sandSteps){
    for(let i=0;i<4;i++)props.box(x,.13-i*.029,z-i*.48,3.2,.16,.55,'#baa38a');
    props.rod(x-1.55,.15,z-1.8,x-1.55,.96,z,.045,'#646c64');
  }
  const shades=[[-111,-3342.8],[-63,-3337],[102,-3335],[182,-3328]];
  const canopy=new T.InstancedMesh(new T.CylinderGeometry(.045,1.29,.48,12),new T.MeshStandardMaterial({roughness:.93}),shades.length);
  const canopyPose=new T.Object3D();canopy.name='黄金海岸 · 遮阳伞';canopy.castShadow=true;root.add(canopy);
  for(const [i,[x,z]] of shades.entries()){
    props.cyl(x,1.17,z,.069,2.32,.055,'#857266');
    canopyPose.position.set(x,ground(x,z)+2.33,z);canopyPose.updateMatrix();
    canopy.setMatrixAt(i,canopyPose.matrix);canopy.setColorAt(i,new T.Color(i%2?'#d3c3a8':'#d7b98e'));
    props.bench(x+1.2,z+.88,1.6);
  }
  canopy.computeBoundingSphere();
  for(const [x,z] of [[-70,-4005],[-62,-4007],[-38,-4014],[-21,-4009],[-148,-3324],[-62,-3326],[39,-3325]]){
    for(let j=0;j<8;j++){
      const sx=x+Math.sin(j*2.4)*.83,sz=z+Math.cos(j*2.4)*.63;
      if(water(sx,sz))continue;
      props.leaves(sx,.28,sz,.46+.20*Math.sin(j),.62,j*.83);
    }
  }
  for(const [key,label,x,z,tx,tz] of sights){
    const yaw=yawTo(x,z,tx,tz),sn=Math.sin(yaw),cs=Math.cos(yaw);
    if(key==='swanTVView'){
      const [u,v]=tvLookout.sign,angle=Math.atan2(-u,-v);
      props.box(x+u,.92,z+v,.094,1.77,.11,'#576761',angle);
      props.face(x+u+.07*Math.sin(angle),1.53,z+v+.07*Math.cos(angle),1.84,.69,
        printBoard({tag:'天鹅湖 · 南岸栈道',title:'安徽广电新中心',sub:'隔祁门路向南眺望',color:'#375852'}),angle,true,384);
    }else{
      props.box(x+2.5,.92,z,.094,1.77,.11,'#576761');
      props.face(x+2.5,1.53,z,1.84,.63,printBoard({tag:'天鹅湖公园',title:label.split(' · ').at(-1),sub:'环湖步道',color:'#375852'}),yaw,true,384);
    }
    const bx=x-cs*3.7-sn*.80,bz=z+sn*3.7-cs*.80;
    if(!water(bx+sn*.62,bz+cs*.62)&&!inRoad(bx,bz)&&!blocked(bx,bz,0)){
      props.bench(bx,bz,2.18,yaw);
      benches.push({key,x:bx+sn*.58,z:bz+cs*.58,yaw});
    }
    const [lx,lz]=key==='swanTVView'?[x+tvLookout.lamp[0],z+tvLookout.lamp[1]]:[x+cs*3.65-sn*2.55,z-sn*3.65-cs*2.55];
    if(!blocked(lx,lz,0)&&!inRoad(lx,lz)){
      props.cyl(lx,2.16,lz,.094,4.32,.104,'#56635e');
      props.box(lx,4.26,lz,.37,.13,.30,'#d3caac');
      lightSites.push({x:lx,z:lz,y:ground(lx,lz)+4.197,kind:'path'});
    }
  }
  // One original, procedural wayfinding plaque; don't add shoreline actors,
  // benches, a fake metro passage or new collision boxes to the mall frontage.
  in77Cladding(props,materials,glass,ground);
  const westWing=in77West(T,root,materials,glass,ground,mediaArt);
  const [shopX,shopZ]=in77Front(.22);
  props.face(shopX,6.3,shopZ,14.4,5.4,printBoard({
    tag:'新地中心',title:'合肥银泰in77',sub:'祁门路 333 号',color:'#202328',accent:'#e5cba0'
  }),in77Yaw+Math.PI,true,512);
  props.finish();
  shoreLife=swanShoreLife(ctx,root,ground,solid,{water,beach,entrance,paintShore,sandBase:sandSurface.material});
  lightSites.push(...shoreLife.lights,...theatreCampus.emitters);benches.push(...shoreLife.benches);
  const installShelterSigns=swanShelterSignInstaller(ctx,root,ground,shelterDetour,
    (x,z)=>!water(x,z)&&!blocked(x,z,0,false));

  const promenade=map.features.filter(f=>f[0]==='road'&&['pedestrian','footway','path'].includes(f[3])&&f[5].length>=3)
    .map(f=>f[5].filter(([x,z])=>!water(x,z)));
  const walkers=sights.flatMap(([key,label,x,z],i)=>{
    const path=promenade.filter(row=>row.length>2).sort((a,b)=>Math.min(...a.map(p=>distance(p,[x,z])))-Math.min(...b.map(p=>distance(p,[x,z]))))[0];
    if(!path)return [];
    const segments=path.slice(1).map(([px,pz],j)=>({from:path[j],to:[px,pz],length:distance(path[j],[px,pz])})).filter(s=>s.length>1);
    const length=segments.reduce((sum,segment)=>sum+segment.length,0);
    return Array.from({length:3},(_,j)=>{
      const walker=actor(ctx,root,(i+j)%4);walker.group.name='天鹅湖 · 湖边行人';
      return {path:segments,length,walker,x,z,offset:i*12+j*27,speed:j===2?2.12:.81+j*.17};
    });
  });
  const poses={...Object.fromEntries(sights.map(([key,label,x,z,tx,tz,pitch])=>[key,{label,pose:[x,z,yawTo(x,z,tx,tz)],pitch}])),...stationPoses,...shelterPoses,
    swanIn77:{label:'合肥银泰in77 · 祁门路侧外观',pose:[...in77Front(20),in77Yaw],pitch:.22},
    swanTheatre:{label:'合肥大剧院 · 观众入口',pose:theatreCampus.entryPose,pitch:.105},...theatreCampus.poses};
  function update(x,z,t,dark,wet,overview){
    root.visible=z< -2130||overview;
    if(!root.visible)return;
    westWing.visible=(x-westWing.position.x)**2+(z-westWing.position.z)**2<450**2;
    updateWater(t,dark,wet);
    glass.emissiveIntensity=.06+dark*.26;
    const power=Math.min(1,Math.max(0,(dark-.20)/.80));
    screen.emissiveIntensity=power*.23;
    backing.emissiveIntensity=power*1.08;
    towerGlass.emissiveIntensity=power*.32;
    theatreLight(power);
    theatreCampus.update(x,z,t,dark,wet,overview);
    shoreLife.update(x,z,t,dark,overview);
    for(const {path,length,walker,x:wx,z:wz,offset,speed} of walkers){
      const visible=length>0&&!overview&&Math.hypot(x-wx,z-wz)<127;
      walker.group.visible=visible;if(!visible)continue;
      const along=(t*speed+offset)%(length*2),out=along>length;
      let remain=out?2*length-along:along,part=path[0];
      for(const segment of path){part=segment;if(remain<=segment.length)break;remain-=segment.length;}
      const f=Math.min(1,remain/part.length),[px,pz]=part.from,[tx,tz]=part.to;
      const ax=px+(tx-px)*f,az=pz+(tz-pz)*f;
      if(water(ax,az)){walker.group.visible=false;continue;}
      walk(walker,t,ax,ground(ax,az)+.09,az,yawTo(px,pz,tx,tz)+(out?Math.PI:0),speed*.68);
    }
  }
  const mirrorObjects=root.children.filter(o=>o.isMesh&&/^(安徽广电新中心|合肥大剧院 ·)/.test(o.name));
  return {poses,blocked,water,update,street:map.street,lightSites,benches,shoreLife,theatreCampus,installShelterSigns,
    footDestination:key=>key==='swanIn77'||key==='swanTheatre'||Object.hasOwn(theatreCampus.poses,key)||Object.hasOwn(shelterPoses,key)||sights.some(([id])=>id===key),
    deckLevel(x,z,level,reach){
      const deck=theatreCampus.level(x,z)??shoreLife.terraceRise(x,z);
      return deck!=null&&Math.abs(deck-level)<reach?deck:null;
    },
    rest(x,z){return benches.find(p=>Math.hypot(x-p.x,z-p.z)<1.35);},
    reflections:{water:updateWater,trees,mirrorObjects,skip:new Set(Object.keys(map.parts))}};
}
