// Upgrade existing optimised mobile vehicle derivatives. Validate entire
// connected triangles first so no adjoining chrome or fascia moves with
// the brackets. Newly exported vehicle libraries already have the new fit.
import {readFileSync,existsSync} from 'node:fs'
import {join} from 'node:path'
import {strict as assert} from 'node:assert'
import {production,vehiclePack,write} from './dirs.mjs'
import {fixtures,mountOffset} from '../src/scene/plates.js'
const src=join(production,'mobile-chassis-l/vehicles.glb')
const buf=readFileSync(src)
const end=20+buf.readUInt32LE(12)
const gl=JSON.parse(buf.toString('utf8',20,end))
assert.equal(buf.toString('ascii',0,4),'glTF')
assert.equal(end+8+gl.buffers[0].byteLength,buf.length)
const bytes=buf.subarray(end+8)
const original={b17:[[.392,-3.577],[.717,.934]],golf:[[.47,-3.497],[.714,.705]]}
function attribute(num){
  const a=gl.accessors[num],b=gl.bufferViews[a.bufferView]
  const array=({5126:Float32Array,5123:Uint16Array,5125:Uint32Array})[a.componentType]
  const count=a.type==='VEC3'?3:1
  assert.ok(array&&(!b.byteStride||b.byteStride===count*array.BYTES_PER_ELEMENT))
  return new array(bytes.buffer,bytes.byteOffset+(a.byteOffset||0)+(b.byteOffset||0),a.count*count)
}
const done=new Set(),chromeParts=new Set()
for(const o of gl.nodes){
  const part=o.name?.match(/^(Body|Sedan|Golf|HatchFinish)_(Plate|Ink|Black|Chrome)$/)
  if(!part||done.has(o.mesh))continue
  const [name,model,material]=part,key=model==='Golf'||model==='HatchFinish'?'golf':'b17'
  const {attributes,indices}=gl.meshes[o.mesh].primitives[0]
  done.add(o.mesh)
  const pos=attribute(attributes.POSITION),norm=attribute(attributes.NORMAL),ix=attribute(indices)
  const hit=new Int8Array(pos.length/3)
  const counts=[0,0]
  for(let j=0;j<pos.length;j+=3){
    const x=pos[j],y=pos[j+1],z=pos[j+2]
    const rear=z>0?1:0
    const [y0,z0]=original[key][rear],dy=y-y0,dz=z-z0
    const [y1,z1,angle=0]=fixtures[key][rear]
    if(material==='Chrome'){
      if(Math.abs(Math.abs(x)-.173)>.0051||Math.abs(Math.abs(dy)-.053)>.0051||
         Math.abs(dz-(rear?.016:-.016))>.0017)continue
      pos[j]+=Math.sign(x)*(mountOffset-.173)
    }else{
      if(!rear||key==='golf')continue
      // The moulding on the trunk itself starts 14.7 mm inboard.
      if(Math.abs(x)>.2356||Math.abs(dy)>.0786)continue
      if(material==='Black'?Math.abs(dz)>.00965:dz<.0098||dz>.0161)continue
    }
    counts[rear]++
    hit[j/3]=1
    const c=Math.cos(angle),s=Math.sin(angle)
    pos[j+1]=y1+c*dy-s*dz;pos[j+2]=z1+s*dy+c*dz
    const a=norm[j+1],b=norm[j+2]
    norm[j+1]=a*c-b*s;norm[j+2]=s*a+b*c
  }
  let split=0
  for(let j=0;j<ix.length;j+=3){
    const count=hit[ix[j]]+hit[ix[j+1]]+hit[ix[j+2]]
    if(count&&count!==3)split++
  }
  console.log(name,counts,'split triangles',split)
  assert.equal(split,0,name)
  if(material==='Chrome'){
    chromeParts.add(model)
    assert.ok(counts.every(n=>n>0),'Missing mounting screws on '+name)
    if(model==='HatchFinish'||model==='Body')assert.deepEqual(counts,[208,208])
  }
  if(!counts[1])continue
  for(const i of [attributes.POSITION,attributes.NORMAL]){
    const a=gl.accessors[i],data=attribute(i)
    if(!a.min&&!a.max)continue
    a.min=[Infinity,Infinity,Infinity];a.max=a.min.map(()=>-Infinity)
    for(let j=0;j<data.length;j++){
      a.min[j%3]=Math.min(a.min[j%3],data[j])
      a.max[j%3]=Math.max(a.max[j%3],data[j])
    }
  }
}
assert.deepEqual(chromeParts,new Set(['Body','Sedan','Golf','HatchFinish']))
assert.ok(done.size>=10)
const meta=Buffer.from(JSON.stringify(gl))
const header=Buffer.alloc(20+Math.ceil(meta.length/4)*4,32)
buf.copy(header,0,0,20)
header.writeUInt32LE(header.length+8+bytes.length,8)
header.writeUInt32LE(header.length-20,12)
meta.copy(header,20)
const product=Buffer.concat([header,buf.subarray(end)])
const dst=join(production,vehiclePack,'vehicles.glb')
if(existsSync(dst))assert.ok(readFileSync(dst).equals(product))
else write(dst,product)
