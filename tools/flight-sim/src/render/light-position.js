// Sources are sampled *before* the scene pass for halos, volume lighting
// and wet surfaces. Airframe meshes keep their local matrices frozen.
// Three's upward world update does not propagate a moved parent's dirty
// flag back through frozen descendants. Refresh just the emitter path,
// leaving siblings and local transforms untouched.
export function lightPosition(source,out){
  for(let node=source;node;node=node.parent){
    if(!node.matrixAutoUpdate)node.matrixWorldNeedsUpdate=true
  }
  return source.getWorldPosition(out)
}
