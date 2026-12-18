// Controls on the batched cabin skin share the same parametric map as their
// actual printed keys. Test the FIRST rendered surface, not a rectangle in
// screen space: a pillar, steering rim or raised selector can hide a key.
import {Vector3} from 'three'
const v=p=>new Vector3(...p)
export function controlZone(id,map,x,y,w,h,d,depth=.004,contains=()=>true){
  const center=v(map(x,y,d))
  const u=v(map(x+w/2,y,d)).sub(center),b=v(map(x,y+h/2,d)).sub(center)
  const normal=u.clone().cross(b).normalize(),uu=u.dot(u),bb=b.dot(b),ub=u.dot(b)
  const det=uu*bb-ub*ub
  return function(local){
    const p=local.clone().sub(center),a=p.dot(u),c=p.dot(b)
    const s=(a*bb-c*ub)/det,t=(c*uu-a*ub)/det
    if(det>1e-15&&Math.abs(s)<=1&&Math.abs(t)<=1&&Math.abs(p.dot(normal))<=depth&&contains(x+s*w/2,y+t*h/2))return {id,u:s,v:t}
    return null
  }
}
export function hitControl(hit){
  if(!hit)return null
  const object=hit.object
  for(let node=object;node;node=node.parent){
    if(node.userData.cockpitControl)return {id:node.userData.cockpitControl}
    if(node.userData.controlAt){
      const p=node.worldToLocal(hit.point.clone())
      const result=node.userData.controlAt(p,hit)
      if(result)return result
    }
  }
  return null
}
