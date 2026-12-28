// Shared, normalized low-poly meshes. Furniture is built into the same
// instanced batches as the room shell, including meshes used on the street.
import {textureImage,citySurfaceImage,watchTextureImage} from '../rendering/texture-image.js';
const models=new Map(),surfaces=new Map();
// These are the seven original cross-owner material keys. Other names and
// repeat scales keep the old independent Image/Texture path.
const sharedSurfaceScales=new Map([
 ['concrete_wall_004',new Set([2,5,10])],['marble_01',new Set([5,6])],['floor_tiles_06',new Set([5,6])],['wood_floor_deck',new Set([5,6])]
]);
const surfaceClaims=new WeakSet(),surfaceSources=new WeakMap();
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
  const shared=sharedSurfaceScales.get(name)?.has(scale),url=new URL('./assets/'+name+'.webp',import.meta.url).href;
  const paint=(image,share,sourceKey=image)=>{
   const tex=new T.CanvasTexture(image);tex.colorSpace=T.SRGBColorSpace;
   tex.wrapS=tex.wrapT=T.RepeatWrapping;tex.repeat.set(scale,scale);tex.anisotropy=4;
   if(share){
    // Three r185 caches uploads by Source identity + sampler settings, not
    // repeat/UV transform. Each CanvasTexture still owns its transform and
    // dispose event. Do not clone/mark an existing Source dirty on a new scale.
    let sources=surfaceSources.get(sourceKey);
    if(!sources)surfaceSources.set(sourceKey,sources=new WeakMap());
    const source=sources.get(T);
    if(source)tex.source=source;else sources.set(T,tex.source);
   }
   mat.map=tex;mat.needsUpdate=true;
  };
  const ownImage=()=>{
   const image=textureImage();
   image.onload=()=>name==='wood_floor_deck'&&shared?paint(image,true,sharedSurfaceScales.get(name)):paint(image,false);
   image.src=url;
  };
  if(!shared||name==='wood_floor_deck')ownImage();
  else{
   const image=citySurfaceImage(name),owner=!surfaceClaims.has(image),hot=image.complete;
   surfaceClaims.add(image);
   watchTextureImage(image,()=>{
    // A hot image keeps the initial returned fallback material synchronous,
    // as the old fresh Image's load callback would run later.
    if(hot)queueMicrotask(()=>paint(image,true));else paint(image,true);
   },()=>{
    // A failing owner keeps its original untextured cached material. A
    // coalesced follower has not made its own original one-shot request;
    // let it make that request once. Neither material retries its own error.
    if(!owner)ownImage();
   });
  }
 }
 return surfaces.get(key);
}
