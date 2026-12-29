import {BackSide,DoubleSide,Vector3,Ray,Box3} from 'three'
import {aperture,lensPoint} from '../model/optics.js'

// Keep rays close to the glass. The reflective patch isn't in the hit
// list, so only roundoff needs to be excluded. A larger near distance
// misses the inner face of the rubber gasket at grazing incidence.
export const surfaceEpsilon=1e-6 // metres

// Fixed mount, movable glass carrier. Build a small triangle tree in car
// coordinates once per optical adjustment. Both reflected and incident
// segments can hit a lip. The same query serves picking and the edge map.
export function blockTest(parts){
  const rows=[]
  for(const object of parts){
    const g=object.geometry,attr=g.getAttribute('position'),indices=g.index
    const points=Array.from({length:attr.count},(_,i)=>
      new Vector3().fromBufferAttribute(attr,i).applyMatrix4(object.matrixWorld))
    const point=i=>points[indices?indices.getX(i):i]
    const {side}=object.material
    for(let i=0;i<(indices?.count??attr.count);i+=3){
      let a=point(i),b=point(i+1),c=point(i+2)
      if(side===BackSide){const d=c;c=a;a=d}
      const mid=a.clone().add(b).add(c).multiplyScalar(1/3)
      rows.push({a,b,c,mid,cull:side!==DoubleSide})
    }
  }
  function partition(start,end){
    const box=new Box3()
    for(let i=start;i<end;i++){
      const {a,b,c}=rows[i]
      box.expandByPoint(a).expandByPoint(b).expandByPoint(c)
    }
    if(end-start<=12)return {box,start,end}
    const span=box.getSize(new Vector3())
    const key=span.x>=span.y&&span.x>=span.z?'x':span.y>=span.z?'y':'z'
    const ordered=rows.slice(start,end).sort((a,b)=>a.mid[key]-b.mid[key])
    for(let i=0;i<ordered.length;i++)rows[start+i]=ordered[i]
    const middle=(start+end)>>1
    return {box,low:partition(start,middle),high:partition(middle,end)}
  }
  const root=partition(0,rows.length)
  const ray=new Ray(),hit=new Vector3(),eyeRay=new Vector3(),near2=surfaceEpsilon**2
  function intersects(node,far2){
    if(!ray.intersectsBox(node.box))return false
    if(node.low)return intersects(node.low,far2)||intersects(node.high,far2)
    for(let i=node.start;i<node.end;i++){
      const {a,b,c,cull}=rows[i]
      if(!ray.intersectTriangle(a,b,c,cull,hit))continue
      const d2=hit.distanceToSquared(ray.origin)
      if(d2>=near2&&d2<=far2)return true
    }
    return false
  }
  return (eye,p,d)=>{
    const far=eyeRay.subVectors(p,eye).length()-surfaceEpsilon
    ray.set(eye,eyeRay.normalize())
    if(intersects(root,far*far))return false
    ray.set(p,d)
    return !intersects(root,.24*.24)
  }
}

export const angles=256
// The rounded frame projects to a star-shaped opening in lens UV. Store
// the radius of its boundary, never a screenshot or the painted line.
// The angle and UV convention below matches the patch in vehicle.mjs.
export function opening(g,bytes=new Uint8Array(angles*2)){
  for(let i=0;i<angles;i++){
    const a=2*Math.PI*i/angles,dx=Math.cos(a),dy=-Math.sin(a)
    let lo=0,hi=.71
    for(let j=0;j<13;j++){
      const r=(lo+hi)/2,u=.5+r*dx,v=.5+r*dy
      if(!aperture(g,u,v)){hi=r;continue}
      const {p,ray}=lensPoint(g,u,v)
      if(g.clear(p,ray))lo=r
      else hi=r
    }
    const packed=Math.round(lo*65535)
    bytes[2*i]=packed>>8
    bytes[2*i+1]=packed&255
  }
  return bytes
}
