import * as T from 'three'
import raw from '../../assets/people.bin'

// Per-person compressed geometry keeps the standalone build independent of
// glTF loader plugins. Only inflate meshes for actors in the current scene.
export async function person(id){
  const first=new DataView(raw.buffer,raw.byteOffset,4).getUint32(0,true)+4
  const entry=JSON.parse(new TextDecoder().decode(raw.subarray(4,first)))[id]
  const bytes=([offset,len])=>raw.subarray(first+offset,first+offset+len)
  const stream=new Blob([bytes(entry.body)]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
  const source=new DataView(await new Response(stream).arrayBuffer())
  const geometry=new T.BufferGeometry()
  let at=0
  for(const [key,width,scale,offset] of [['position',3,32767,1],['normal',3,127,0],['uv',2,65535,0],['index',1,1,0]]){
    const index=key==='index',count=index?entry.indices:entry.vertices
    const data=index?new Uint16Array(count):new Float32Array(count*width)
    for(let c=0;c<width;c++){
      let val=0
      for(let v=0;v<count;v++){
        if(key==='normal')val=(val+source.getUint8(at++))<<24>>24
        else {
          val=(val+source.getUint16(at,true))&65535
          at+=2
        }
        data[v*width+c]=val/scale-offset
      }
    }
    if(index)geometry.setIndex(new T.BufferAttribute(data,1))
    else geometry.setAttribute(key,new T.BufferAttribute(data,width))
  }
  geometry.computeBoundingBox()
  geometry.translate(0,-geometry.boundingBox.min.y,0)
  const [map,pbr,normalMap]=await Promise.all(entry.maps.map(async chunk=>{
    const url=URL.createObjectURL(new Blob([bytes(chunk)],{type:'image/webp'}))
    try{
      const texture=await new T.TextureLoader().loadAsync(url)
      texture.flipY=false
      texture.anisotropy=8
      return texture
    }finally{URL.revokeObjectURL(url)}
  }))
  map.colorSpace=T.SRGBColorSpace
  const mat=new T.MeshStandardMaterial({map,normalMap,normalScale:new T.Vector2(.79,-.79),
    roughnessMap:pbr,metalnessMap:pbr,metalness:.63,roughness:1,envMapIntensity:.64})
  const mesh=new T.SkinnedMesh(geometry,mat)
  mesh.name=entry.name
  return mesh
}
