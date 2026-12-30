import {BufferAttribute} from 'three'

// Both stock packets have a flat inner wall running through the swept
// volume of the steered tyre. Identify that wall in packet coordinates,
// independently of mirror cutouts. Leave its outboard paint seam intact.
export function fitFrontLiners(body,car){
  const su=car.id==='su7'
  if(!su&&car.id!=='golf')return
  const {position:p,surface:k}=body.attributes
  const centre=car.l/2-car.rear-car.wb
  const wall=car.w*(su?.3255:.313),lining=su?7:15
  // The extremal inboard corners at maximum steering are 515 and
  // 477 mm off the centreline. Leave room for roll and sidewall flex.
  const inset=car.w*(su?.254:.258)
  for(let i=0;i<p.count;i++){
    // The SU7 floor shares this edge but has a separate material.
    if(k.getX(i)!==lining&&!(su&&k.getX(i)===6))continue
    const x=p.getX(i),y=p.getY(i),dz=p.getZ(i)-centre
    if(Math.abs(Math.abs(x)-wall)>.003||Math.abs(dz)>.47||y>.82)continue
    p.setX(i,Math.sign(x)*inset)
    if(su)p.setY(i,y+.077*Math.max(0,1-(dz/.37)**2)*Math.max(0,(y-.43)/.31))
  }
}

// The B17 packet includes a rear wheel tub but leaves the front pair open.
// Extend this freshly unpacked shell once, before it enters the body cache.
// Keep the original packet, paint normals and wheel pivots untouched.
export function addFrontLiners(body,car,r){
  const {position,normal,surface}=body.attributes
  const panels=12,extra=8*(panels+1)+16
  function extend(attribute,items){
    const a=new attribute.array.constructor(attribute.array.length+items*attribute.itemSize)
    a.set(attribute.array)
    return new BufferAttribute(a,attribute.itemSize)
  }
  const pos=extend(position,extra),n=extend(normal,extra),kind=extend(surface,extra)
  const index=extend(body.index,panels*24+24)
  const z=car.l/2-car.rear-car.wb+.024,arch=r+.077
  let i=position.count,j=body.index.count
  function vertex(x,y,z,nx,ny,nz){
    pos.setXYZ(i,x,y,z);n.setXYZ(i,nx,ny,nz);kind.setX(i++,7)
  }
  for(const side of [-1,1]){
    const x=side*car.w*.25,lip=side*car.w*.43
    function quad(a,b,c,d){
      index.array.set(side>0?[a,b,c,c,d,a]:[a,d,c,c,b,a],j)
      j+=6
    }
    for(let k=0;k<=panels;k++){
      const angle=Math.PI*k/panels,s=Math.sin(angle),c=Math.cos(angle)
      const d=z-arch*c,h=r+arch*s
      // Split the normal at the fold between the back and the curved
      // ceiling. The returns block oblique sight lines past the tyre.
      vertex(x,h,d,side,0,0);vertex(x,.155,d,side,0,0)
      vertex(x,h,d,0,-s,c);vertex(lip,h,d,0,-s,c)
      if(k){
        quad(i-8,i-4,i-3,i-7)
        quad(i-6,i-5,i-1,i-2)
      }
    }
    for(const sign of [-1,1]){
      const d=z+sign*arch
      vertex(x,.155,d,0,0,-sign);vertex(lip,.155,d,0,0,-sign)
      vertex(lip,r,d,0,0,-sign);vertex(x,r,d,0,0,-sign)
      if(sign<0)quad(i-4,i-3,i-2,i-1)
      else quad(i-4,i-1,i-2,i-3)
    }
  }
  body.setAttribute('position',pos)
  body.setAttribute('normal',n)
  body.setAttribute('surface',kind)
  body.setIndex(index)
}
