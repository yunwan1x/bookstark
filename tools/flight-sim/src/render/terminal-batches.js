import * as T from 'three'

// An entire taxi queue can be behind the viewer while its wide bounding
// sphere still hits the frustum. Test the actual box for each colour pass
// (including the oblique floor mirror). Never suppress its shadow pass.
export function roadBounds(objects){
  const frustum=new T.Frustum(),matrix=new T.Matrix4()
  for(const mesh of objects){
    const instanced=mesh.isInstancedMesh
    const bounds=instanced?mesh:mesh.geometry
    const range=instanced?mesh:mesh.geometry.drawRange
    const count=range.count
    let version=-1
    mesh.onBeforeRender=(renderer,scene,camera)=>{
      const revision=mesh.instanceMatrix?.version??0
      if(revision!==version){
        bounds.computeBoundingBox()
        // Allow for spinning wheels, loaded tyres and floating point error.
        bounds.boundingBox.expandByScalar(mesh.frustumCulled?.05:.75)
        version=revision
      }
      matrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse).multiply(mesh.matrixWorld)
      frustum.setFromProjectionMatrix(matrix)
      range.count=frustum.intersectsBox(bounds.boundingBox)?count:0
    }
    mesh.onAfterRender=()=>{range.count=count}
  }
}

// Cylinder caps have one copy of their centre per wedge. Reuse identical
// vertex records, preserving every triangle, seam, normal and UV bit for bit.
export function reuseVertices(geometry){
  const attrs=Object.values(geometry.attributes)
  const words=attrs.map(a=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.length))
  const seen=new Map(),indices=geometry.index.array
  for(let i=0;i<indices.length;i++){
    const v=indices[i]
    const key=words.map((a,j)=>a.subarray(v*attrs[j].itemSize,(v+1)*attrs[j].itemSize).join()).join('/')
    if(!seen.has(key))seen.set(key,v)
    indices[i]=seen.get(key)
  }
}
