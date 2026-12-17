import * as T from 'three'
import {photo} from '../highway/highway-texture.js'

// Split a source material atlas once at scene creation, so every tile
// gets its own wrapping and mip chain (including in a curved mirror).
export function tile(image,i,inset=3,trim=1,aniso=8){
  if(!image?.width)return photo(null)
  const w=image.width/2,h=image.height/2
  const canvas=document.createElement('canvas')
  canvas.width=Math.floor(w-2*inset)
  canvas.height=Math.floor(h*trim-2*inset)
  canvas.getContext('2d').drawImage(image,(i%2)*w+inset,Math.floor(i/2)*h+inset,
    canvas.width,canvas.height,0,0,canvas.width,canvas.height)
  return photo(canvas,aniso)
}

export function rough(map,colour=0xffffff,bump=.0,roughness=.86,metalness=.015){
  const m=new T.MeshStandardMaterial({map,color:colour,roughness,metalness})
  if(bump){m.bumpMap=map;m.bumpScale=bump}
  return m
}

// BoxGeometry maps each side to a unit rectangle by default. Measured UVs
// keep the same texel density on a long kerb and its two tiny end caps.
export function block(w,h,l,periodX=1,periodY=periodX,fit=false){
  const geometry=new T.BoxGeometry(w,h,l)
  const {position:p,normal:n,uv}=geometry.attributes
  for(let i=0;i<p.count;i++){
    const width=n.getX(i)?l:w,height=n.getY(i)?l:h
    const rx=width/periodX,ry=height/periodY
    uv.setXY(i,uv.getX(i)*(fit?Math.max(1,Math.round(rx)):rx),uv.getY(i)*(fit?Math.max(1,Math.round(ry)):ry))
  }
  return geometry
}

// Decoration only. All collision-bearing meshes keep their individual
// labels and dimensions for the ultrasonic / distance measurement tools.
export function streetBatch(parent){
  const materials=new Map(),box=new T.BoxGeometry()
  const transform=new T.Object3D()
  const add=(material,x,y,z,w,h,l,angle=0,cast=true,pitch=0)=>{
    if(!materials.has(material))materials.set(material,[[],[]])
    transform.position.set(x,y,z)
    transform.rotation.set(pitch,angle,0,'YXZ')
    transform.scale.set(w,h,l)
    transform.updateMatrix()
    materials.get(material)[+cast].push(transform.matrix.clone())
  }
  const finish=()=>{
    for(const [material,batches] of materials)for(const [i,instances] of batches.entries()){
      if(!instances.length)continue
      const mesh=new T.InstancedMesh(box,material,instances.length)
      instances.forEach((m,i)=>mesh.setMatrixAt(i,m))
      mesh.receiveShadow=true
      mesh.castShadow=!!i
      mesh.name='Street detail'
      parent.add(mesh)
    }
    materials.clear()
  }
  return {add,finish}
}

export function cover(parent,geometry,material,x,y,z,label,cast=true){
  const mesh=new T.Mesh(geometry,material)
  mesh.position.set(x,y,z)
  mesh.castShadow=cast
  mesh.receiveShadow=true
  if(label)mesh.userData.sensorLabel=label
  parent.add(mesh)
  return mesh
}
