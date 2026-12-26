import * as T from 'three'

export function batch(parent,geometry,material,limit,name){
  const mesh=new T.InstancedMesh(geometry,material,limit)
  mesh.name=name
  mesh.visible=false
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  parent.add(mesh)
  return mesh
}
export function upload(m){
  m.visible=!!m.count
  if(!m.visible)return
  for(const a of [m.instanceMatrix,m.instanceColor])if(a){
    a.clearUpdateRanges()
    a.addUpdateRange(0,m.count*a.itemSize)
    a.needsUpdate=true
  }
  if(m.morphTexture)m.morphTexture.needsUpdate=true
  m.computeBoundingSphere()
}
