// Shared, normalized low-poly meshes. Furniture is built into the same
// instanced batches as the room shell, including meshes used on the street.
import {textureImage} from '../rendering/texture-image.js';
const models=new Map(),surfaces=new Map();
let pending,paint;
export function loadProps(T){
 if(!pending)pending=fetch(new URL('./assets/city-props.bin',import.meta.url)).then(async r=>{
  if(!r.ok)throw Error('模型资源 '+r.status);
  const bytes=await r.arrayBuffer(),v=new DataView(bytes),decode=new TextDecoder(),color=new T.Color();
  paint=new T.MeshStandardMaterial({vertexColors:true,roughness:.72,side:T.DoubleSide});
  let at=0;
  const byte=()=>v.getUint8(at++),word=()=>{const n=v.getUint16(at,true);at+=2;return n;};
  while(at<bytes.byteLength){
   const length=byte(),name=decode.decode(new Uint8Array(bytes,at,length));at+=length;
   const count=word(),n=word(),vertices=[],colors=[],indices=[];
   for(let i=0;i<count;i++){
    vertices.push(word()/65535-.5,word()/65535,word()/65535-.5);
    color.setHex((byte()<<16)+(byte()<<8)+byte());
    colors.push(color.r+.026,color.g+.026,color.b+.026);
   }
   for(let i=0;i<n;i++)indices.push(word());
   const geo=new T.BufferGeometry();
   geo.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
   geo.setAttribute('color',new T.Float32BufferAttribute(colors,3));geo.setIndex(indices);geo.computeVertexNormals();
   models.set(name,geo);
  }
 }).catch(e=>{console.warn('建筑陈设使用简化模型',e);pending=null;});
 return pending;
}
export function prop(k,name,x,y,z,w,h,d,angle=0,color='#ffffff'){
 const geo=models.get(name);
 if(geo)k.part(geo,paint,x,y,z,w,h,d,color,angle);
 else k.box(x,y+h/2,z,w,h,d,'#967965',angle);
}
export function surface(T,name,scale=1){
 const key=name+'-'+scale;
 if(!surfaces.has(key)){
  const mat=new T.MeshStandardMaterial({roughness:name==='marble_01'?.32:.78});
  surfaces.set(key,mat);
  const image=textureImage();
  image.onload=()=>{
   const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(scale,scale);tex.anisotropy=4;
   mat.map=tex;mat.needsUpdate=true;
  };
  image.src=new URL('./assets/'+name+'.webp',import.meta.url).href;
 }
 return surfaces.get(key);
}
