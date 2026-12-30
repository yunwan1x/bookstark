import * as T from 'three'
import {retireBranch} from './primitives.js'

// Build away from the live scene. The departure crowd still belongs to the
// cabin while in flight and while the destination station is being loaded.
export async function airportVisit(scene,region,reserved,build){
  const mount=new T.Group()
  mount.name='Passenger facilities · '+region.id
  mount.userData.visit=true
  const targets=new Set()
  const own=resource=>{targets.add(resource);return resource}
  let closed=false
  function retire(){
    if(closed)return
    closed=true
    const {fields=[],shared=[]}=reserved
    const detached=fields.filter(field=>!field.parent)
    for(const target of targets)target.dispose()
    retireBranch(mount,[scene,...detached],shared)
    targets.clear()
  }
  try{
    const result=await build(mount,own)
    scene.add(mount)
    return {...result,region,retire}
  }catch(error){
    retire()
    throw error
  }
}
