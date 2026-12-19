// The generated stock shell is shaded and fitted per triangle corner. Only
// index *after* those operations. No position tolerance or normal smoothing:
// each index must expand to the complete original bit pattern, in order.
import {BufferAttribute} from 'three'
import {fleet} from './fleet.js'

const stock=fleet.find(c=>c.id==='sealdmi')
export const stockDmiShell=car=>car.id===stock.id&&!car.custom&&
  car.w===stock.w&&car.l===stock.l&&car.h===stock.h&&car.wb===stock.wb&&car.rear===stock.rear&&
  car.front===stock.front&&car.track===stock.track&&car.rearTrack===stock.rearTrack&&car.tireRadius===stock.tireRadius&&
  !!car.suv===stock.suv

export function indexStockShell(geometry){
  const attrs=geometry.attributes,{position,normal,surface,uv}=attrs
  // Fail closed if the generator introduces another corner attribute/format.
  if(geometry.index||Object.keys(attrs).length!==4||Object.keys(geometry.morphAttributes).length||
    Object.values(attrs).some(a=>a.isInterleavedBufferAttribute||a.isInstancedBufferAttribute)||
    !(position?.array instanceof Float32Array)||!(normal?.array instanceof Float32Array)||
    !(surface?.array instanceof Float32Array)||!(uv?.array instanceof Uint16Array)||
    position.itemSize!==3||normal.itemSize!==3||surface.itemSize!==1||uv.itemSize!==2||
    !uv.normalized||uv.array.byteOffset%4)return geometry
  const count=position.count
  if(!count||normal.count!==count||surface.count!==count||uv.count!==count)return geometry
  const words=a=>new Uint32Array(a.array.buffer,a.array.byteOffset,a.array.byteLength/4)
  const p=words(position),n=words(normal),s=words(surface),u=words(uv)
  let capacity=1,unique=0
  while(capacity<count*1.4)capacity*=2
  const table=new Uint32Array(capacity),mask=capacity-1,first=new Uint32Array(count),index=new Uint32Array(count)
  const mix=(h,x)=>Math.imul(h^x,16777619)
  for(let i=0;i<count;i++){
    const j=i*3
    let h=mix(mix(mix(2166136261,p[j]),p[j+1]),p[j+2])
    h=mix(mix(mix(mix(mix(h,n[j]),n[j+1]),n[j+2]),s[i]),u[i])
    let slot=(h^(h>>>16))&mask
    while(table[slot]){
      const id=table[slot]-1,k=first[id],q=k*3
      if(p[j]===p[q]&&p[j+1]===p[q+1]&&p[j+2]===p[q+2]&&
         n[j]===n[q]&&n[j+1]===n[q+1]&&n[j+2]===n[q+2]&&s[i]===s[k]&&u[i]===u[k])break
      slot=(slot+1)&mask
    }
    if(!table[slot]){first[unique]=i;table[slot]=++unique}
    index[i]=table[slot]-1
  }
  for(const a of [position,normal,surface,uv]){
    const src=words(a),width=src.length/count,dst=new Uint32Array(unique*width)
    for(let i=0;i<unique;i++)for(let k=0;k<width;k++)dst[i*width+k]=src[first[i]*width+k]
    a.array=new a.array.constructor(dst.buffer);a.count=unique
  }
  // 65535 is reserved for primitive restart in a WebGL2 unsigned-short draw.
  geometry.setIndex(new BufferAttribute(unique<=65535?new Uint16Array(index):index,1))
  return geometry
}
