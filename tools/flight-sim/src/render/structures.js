import * as T from 'three'
// Combine the non-rectangular surfaces by finish, so a whole row of gates or
// parked aircraft can share one draw call. Coordinates are in metres.
export function surfaceBatch() {
  const vertices=[],tints=[],uv=[],indices=[],customNormals=[]
  function quad(a,b,c,d,color=0xffffff,coords=[0,0,1,0,1,1,0,1],normals) {
    const base=vertices.length/3, tint=new T.Color(color)
    if(normals)customNormals.push([base,normals])
    vertices.push(...a,...b,...c,...d)
    for(let i=0;i<4;i++)tints.push(tint.r,tint.g,tint.b)
    uv.push(...coords)
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  function geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
    g.setAttribute('color',new T.Float32BufferAttribute(tints,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices)
    g.computeVertexNormals()
    for(const [base,ns] of customNormals)ns.forEach((v,j)=>g.attributes.normal.setXYZ(base+j,...v))
    return g
  }
  return {quad,geometry}
}

export function structural(obj) {
  obj.castShadow=obj.receiveShadow=true
  return obj
}

export function tubing(root,material,parts) {
  const transform=new T.Object3D(), vertical=new T.Vector3(0,1,0)
  const batch=new T.InstancedMesh(new T.BoxGeometry(),material,parts.length)
  parts.forEach(([a,b,thickness,color],i)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b)
    transform.position.lerpVectors(start,end,.5)
    transform.scale.set(thickness,start.distanceTo(end)+.05,thickness)
    transform.quaternion.setFromUnitVectors(vertical,end.sub(start).normalize())
    transform.updateMatrix()
    batch.setMatrixAt(i,transform.matrix)
    batch.setColorAt(i,new T.Color(color))
  })
  root.add(structural(batch))
}
