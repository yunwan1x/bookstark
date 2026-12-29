import * as T from 'three'

// Removing the ceiling for inspection exposes the walls from above.
// Keep the cut face on the structure, outside the teaching volume. It
// never appears in the driver's reflections or an authored movie shot.
export function garageSection(stage){
  const xyz=[],faces=[]
  const x=27.607,lo=-11.391,hi=5.776
  for(const [x0,x1,z0,z1] of [[-110,110,-110,lo],[-110,110,hi,110],[-110,-x,lo,hi],[x,110,lo,hi]]){
    const k=xyz.length/3
    xyz.push(x0,3.53,z0,x0,3.53,z1,x1,3.53,z1,x1,3.53,z0)
    faces.push(k,k+1,k+2,k+2,k+3,k)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  const obj=new T.Mesh(geo,new T.MeshStandardMaterial({name:'GarageSection',color:0x5c6366,roughness:.955}))
  obj.name='SectionPlane'
  stage.garage.add(obj)
  obj.visible=false
  return obj
}

// While looking almost horizontally through the cut, the top of the
// image must meet the solid section. The camera itself stays on its
// collision-checked boom and still frames the chosen point on axis.
export function inspectionFov(shot){
  const d=shot.pos.distanceTo(shot.at)
  if(shot.pos.y<=3.50||d<.01)return shot.fov
  const tilt=Math.asin((shot.pos.y-shot.at.y)/d)
  const topRay=Math.atan((shot.pos.y-3.50)/55)
  return Math.min(shot.fov,Math.max(12,360/Math.PI*(tilt-topRay)))
}
