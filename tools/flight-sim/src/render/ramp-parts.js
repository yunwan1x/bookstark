import * as T from 'three'
import {boxes} from './primitives.js'

// Endpoints in chassis coordinates, sizes are diameters.
export function cylinders(root,parts,mat=new T.MeshStandardMaterial({metalness:.42,roughness:.34})){
  const out=boxes(root,mat,parts.map(([, ,d,c])=>[0,0,0,d,1,d,c]),new T.CylinderGeometry(.5,.5,1,16))
  const pivot=new T.Object3D(),up=new T.Vector3(0,1,0)
  parts.forEach(([a,b,d],i)=>{
    const u=new T.Vector3(...a),v=new T.Vector3(...b)
    pivot.position.lerpVectors(u,v,.5)
    pivot.scale.set(d,u.distanceTo(v),d)
    pivot.quaternion.setFromUnitVectors(up,v.sub(u).normalize())
    pivot.updateMatrix()
    out.setMatrixAt(i,pivot.matrix)
  })
  out.castShadow=true
  return out
}
