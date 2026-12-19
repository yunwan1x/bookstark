// The generated stock shell is shaded and fitted per triangle corner. Only
// index *after* those operations. No position tolerance or normal smoothing:
// each index must expand to the complete original bit pattern, in order.
import {Box3,BufferAttribute,BufferGeometry,Sphere,Vector3} from 'three'
import {fleet} from './fleet.js'

const stock=fleet.find(c=>c.id==='sealdmi')
export const stockDmiShell=car=>car.id===stock.id&&!car.custom&&
  car.w===stock.w&&car.l===stock.l&&car.h===stock.h&&car.wb===stock.wb&&car.rear===stock.rear&&
  car.front===stock.front&&car.track===stock.track&&car.rearTrack===stock.rearTrack&&car.tireRadius===stock.tireRadius&&
  !!car.suv===stock.suv

export function indexStockShell(geometry,withOptics=true){
  const attrs=geometry.attributes,{position,normal,surface,uv}=attrs
  // Fail closed if the generator introduces another corner attribute/format.
  if(geometry.index||Object.keys(attrs).length!==(withOptics?4:3)||Object.keys(geometry.morphAttributes).length||
    Object.values(attrs).some(a=>a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute)||
    !(position?.array instanceof Float32Array)||!(normal?.array instanceof Float32Array)||
    !(surface?.array instanceof Float32Array)||
    position.itemSize!==3||normal.itemSize!==3||surface.itemSize!==1)return geometry
  const count=position.count
  if(!count||normal.count!==count||surface.count!==count)return geometry
  if(withOptics&&(!(uv?.array instanceof Uint16Array)||uv.itemSize!==2||
    !uv.normalized||uv.array.byteOffset%4||uv.count!==count))return geometry
  const words=a=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.byteLength/4)
  const p=words(position),n=words(normal),s=words(surface),u=uv&&words(uv)
  let capacity=1,unique=0
  while(capacity<count*1.4)capacity*=2
  const table=new Uint32Array(capacity),mask=capacity-1,first=new Uint32Array(count),index=new Uint32Array(count)
  const mix=(h,x)=>Math.imul(h^x,16777619)
  for(let i=0;i<count;i++){
    const j=i*3
    let h=mix(mix(mix(2166136261,p[j]),p[j+1]),p[j+2])
    h=mix(mix(mix(mix(h,n[j]),n[j+1]),n[j+2]),s[i])
    if(u)h=mix(h,u[i])
    let slot=(h^(h>>>16))&mask
    while(table[slot]){
      const id=table[slot]-1,k=first[id],q=k*3
      if(p[j]===p[q]&&p[j+1]===p[q+1]&&p[j+2]===p[q+2]&&
         n[j]===n[q]&&n[j+1]===n[q+1]&&n[j+2]===n[q+2]&&s[i]===s[k]&&(!u||u[i]===u[k]))break
      slot=(slot+1)&mask
    }
    if(!table[slot]){first[unique]=i;table[slot]=++unique}
    index[i]=table[slot]-1
  }
  for(const a of Object.values(attrs)){
    const src=words(a),width=src.length/count,dst=new Uint32Array(unique*width)
    for(let i=0;i<unique;i++)for(let k=0;k<width;k++)dst[i*width+k]=src[first[i]*width+k]
    a.array=new a.array.constructor(dst.buffer);a.count=unique
  }
  // 65535 is reserved for primitive restart in a WebGL2 unsigned-short draw.
  geometry.setIndex(new BufferAttribute(unique<=65535?new Uint16Array(index):index,1))
  return geometry
}

// Re-visit only the housing corners, using the builder's same material
// bucket and final coordinates. A joint with retained corners makes the
// complete shell's normal unsafe for a filtered shell.
export function mixesDmiHousingNormals(spans,joints,keyAt){
  const checked=new Set()
  const inHousing=i=>spans.some(([a,b])=>i>=a&&i<b)
  for(const [a,b] of spans)for(let i=a;i<b;i++){
    const key=keyAt(i)
    if(key===null||checked.has(key))continue
    checked.add(key)
    if(joints.get(key)?.some(p=>!inHousing(p.i)))return true
  }
  return false
}

function indexBounds(geometry,box){
  box.makeEmpty()
  const p=geometry.attributes.position,v=new Vector3()
  for(const i of geometry.index.array)box.expandByPoint(v.fromBufferAttribute(p,i))
  return box
}

// This cutaway's shared position attribute also contains the mirror
// housings. The indexed faces, not those unused vertices, own its bounds.
class StockDmiCutaway extends BufferGeometry {
  computeBoundingBox(){
    indexBounds(this,this.boundingBox??=new Box3())
  }
  computeBoundingSphere(){
    const sphere=this.boundingSphere??=new Sphere()
    indexBounds(this,new Box3()).getCenter(sphere.center)
    const p=this.attributes.position,v=new Vector3()
    let far=0
    for(const i of this.index.array)
      far=Math.max(far,sphere.center.distanceToSquared(v.fromBufferAttribute(p,i)))
    sphere.radius=Math.sqrt(far)
  }
}

export function shareStockDmiShell(full,spans){
  const count=full.attributes.position.count
  if(spans.length!==2||full.groups.length||full.drawRange.start||full.drawRange.count!==Infinity)return null
  let end=0,size=count
  for(const [a,b] of spans){
    if(!Number.isInteger(a)||!Number.isInteger(b)||a%3||b%3||a<end||b<=a||b>count)return null
    end=b
    size-=b-a
  }
  indexStockShell(full)
  const indices=full.index?.array
  if(!indices||indices.length!==count||!(size>0))return null
  // Preserve the complete and cutaway triangle order. Only the latter's
  // index numbers change to address the unmodified, shared attributes.
  const retained=new indices.constructor(size)
  let from=0,to=0
  for(const [a,b] of spans){
    retained.set(indices.subarray(from,a),to)
    to+=a-from
    from=b
  }
  retained.set(indices.subarray(from),to)
  const cutaway=new StockDmiCutaway()
  for(const [key,attr] of Object.entries(full.attributes))cutaway.setAttribute(key,attr)
  cutaway.setIndex(new BufferAttribute(retained,1))
  return {full,cutaway}
}
