import * as T from 'three'

export function mesh(parent,geo,mat,x=0,y=0,z=0) {
  const part=new T.Mesh(geo,mat)
  parent.add(part)
  part.position.set(x,y,z)
  return part
}
export function box(parent,mat,x,y,z,width,height,length) {
  return mesh(parent,new T.BoxGeometry(width,height,length),mat,x,y,z)
}
export function group(parent,x=0,y=0,z=0) {
  const obj=new T.Group()
  obj.position.set(x,y,z)
  parent.add(obj)
  return obj
}
export const paint=(color,roughness=.6,metalness=.05)=>new T.MeshStandardMaterial({color,metalness,roughness})
export const unlit=(color)=>new T.MeshBasicMaterial({color})
export function randomSequence(seed) {
  return ()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
}

export function boxes(parent,material,items,geometry=new T.BoxGeometry(1,1,1)) {
  const out=new T.InstancedMesh(geometry,material,items.length)
  const transform=new T.Object3D()
  items.forEach(([x,y,z,w,h,d,color,angle=0],i)=>{
    transform.position.set(x,y,z)
    transform.scale.set(w,h,d)
    transform.rotation.y=angle
    transform.updateMatrix()
    out.setMatrixAt(i,transform.matrix)
    if(color!==undefined)out.setColorAt(i,new T.Color(color))
  })
  parent.add(out)
  return out
}
export function dispose(root) {
  const resources=new Set()
  root.traverse(o=>{
    if(o.isInstancedMesh)resources.add(o)
    if(o.isSkinnedMesh)resources.add(o.skeleton)
    if(o.geometry)resources.add(o.geometry)
    if(o.material)for(const m of [o.material].flat()){
      resources.add(m)
      for(const tex of m.userData?.textures||[])resources.add(tex)
      for(const val of Object.values(m))if(val?.isTexture)resources.add(val)
    }
  })
  resources.forEach(r=>r.dispose())
  root.removeFromParent()
}
