import * as T from 'three'
import {blockTest,surfaceEpsilon} from './mirror-opening.js'
import {adjustGlass} from './stage.js'

// Test both segments of the optical path. The glass sits behind a lip;
// the ideal surface alone overestimates the usable aperture. Isolate
// the local transforms so one comparison branch can't move another.
export function guardedGlass(stage,g,accelerated=false){
  const mount=stage.mounts[g.side].clone()
  adjustGlass(mount,g.side,g.orientation)
  const parts=[]
  const add=o=>{
    if(!o)return
    o.updateMatrixWorld(true)
    o.traverse(n=>{
      if(n.isMesh&&!n.name.startsWith('MirrorSurface_')&&!n.material.transparent)parts.push(n)
    })
  }
  add(mount)
  add(stage.hero.getObjectByName('Arm_'+g.side)?.clone())
  if(accelerated){
    const test=blockTest(parts)
    g.clear=(p,d)=>test(g.eye,p,d)
    return g
  }
  const ray=new T.Raycaster(),hits=[]
  ray.near=surfaceEpsilon
  function clear(p,d){
    hits.length=0
    // Start at the reflective surface and leave out its own triangles.
    // Towards the eye, run the cast forward from the actual eye to handle
    // the outward-facing triangles of the carrier.
    const eyeToLens=p.clone().sub(g.eye)
    ray.far=eyeToLens.length()-surfaceEpsilon
    ray.set(g.eye,eyeToLens.normalize())
    ray.intersectObjects(parts,false,hits)
    if(hits.length)return false
    ray.far=.24
    ray.set(p,d)
    ray.intersectObjects(parts,false,hits)
    return !hits.length
  }
  g.clear=clear
  return g
}
