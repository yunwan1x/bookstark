// Replace only the B17 body and liner primitives that contain the wheel wells.
// Re-exporting the entire film can silently rename objects with identical
// names or change a rig pivot. Rebuild aligned buffer views instead.
import fs from 'node:fs'
import path from 'node:path'
import assert from 'node:assert/strict'
import {production,write} from './dirs.mjs'
import {vehicles} from './scene/vehicle.mjs'
import {group} from './scene/kit.mjs'
const align=n=>4*Math.ceil(n/4)
function split(buf){
  const n=buf.readUInt32LE(12)
  assert.equal(buf.toString('ascii',0,4),'glTF')
  assert.equal(buf.readUInt32LE(8),buf.length)
  const json=JSON.parse(buf.toString('utf8',20,20+n))
  assert.equal(json.buffers.length,1)
  assert.equal(buf.readUInt32LE(20+n),buf.length-28-n)
  return {data:buf.subarray(28+n),json}
}
function amend(buf,library){
  const {data,json}=split(buf)
  const replace=new Map()
  for(const part of ['Body_Black','Sedan_Black','Body_Liner','Sedan_Liner']){
    const meshIDs=new Set(json.nodes.filter(n=>n.name===part).map(n=>n.mesh))
    assert.equal(meshIDs.size,1)
    const g=library.getObjectByName(part).geometry
    const src=json.meshes[[...meshIDs][0]].primitives[0]
    assert.equal(json.materials[src.material].name,part.split('_')[1])
    for(const [i,a] of [[src.attributes.POSITION,g.attributes.position],[src.attributes.NORMAL,g.attributes.normal],[src.indices,g.index]]){
      const acc=json.accessors[i]
      assert.equal(json.accessors.filter(row=>row.bufferView===acc.bufferView).length,1)
      assert.equal(acc.byteOffset||0,0)
      const values=a.array
      const vector=a.itemSize===3
      if(vector)assert.equal(acc.componentType,5126)
      else acc.componentType=values instanceof Uint16Array?5123:5125
      const min=Array(a.itemSize).fill(Infinity),max=min.map(()=>-Infinity)
      for(let j=0;j<values.length;j++){
        const k=j%a.itemSize,v=values[j]
        if(!Number.isFinite(v))throw Error('Invalid coordinate')
        min[k]=Math.min(min[k],v);max[k]=Math.max(max[k],v)
      }
      Object.assign(acc,{count:a.count,min,max})
      if(a===g.attributes.position){
        console.log(part,'vertices',a.count,'min height',min[1])
        // The donor model has a fastener at x=0.04, y=0.09977 under the
        // front pan. Measure the shields at x=±0.431 separately.
        let backing=Infinity
        for(let j=0;j<values.length;j+=3){
          const x=Math.abs(values[j]),z=values[j+2]
          if(Math.abs(x-.431)<.021&&Math.min(Math.abs(z+2.7),Math.abs(z))<.4)
            backing=Math.min(backing,values[j+1])
        }
        console.log('Lowest body around backing',backing)
        if(part.endsWith('Black'))assert.ok(min[1]>.09&&min[1]<.15&&backing>.12&&backing<.20)
        else assert.ok(min[1]>.14&&min[1]<.19)
      }
      replace.set(acc.bufferView,Buffer.from(values.buffer,values.byteOffset,values.byteLength))
    }
  }
  const chunks=[]
  let size=0
  for(const [i,v] of json.bufferViews.entries()){
    const a=v.byteOffset||0,b=a+v.byteLength
    const bytes=replace.get(i)||data.subarray(a,b)
    v.byteOffset=size
    v.byteLength=bytes.byteLength
    chunks.push(bytes,Buffer.alloc(align(bytes.byteLength)-bytes.byteLength))
    size+=align(bytes.byteLength)
  }
  json.buffers[0].byteLength=size
  const metadata=Buffer.from(JSON.stringify(json))
  const header=Buffer.alloc(20+align(metadata.length)+8,32)
  buf.copy(header,0,0,20)
  header.writeUInt32LE(header.length+size,8)
  header.writeUInt32LE(align(metadata.length),12)
  metadata.copy(header,20)
  header.writeUInt32LE(size,header.length-8)
  header.writeUInt32LE(0x004e4942,header.length-4)
  const updated=Buffer.concat([header,...chunks])
  const verify=split(updated)
  const input=split(buf)
  assert.deepEqual(verify.json.nodes,input.json.nodes)
  assert.deepEqual(verify.json.materials,input.json.materials)
  const slice=(pack,k)=>{
    const v=pack.json.bufferViews[k],i=v.byteOffset||0
    return pack.data.subarray(i,i+v.byteLength)
  }
  for(let i=0;i<json.bufferViews.length;i++)if(!replace.has(i))
    assert.ok(slice(verify,i).equals(slice(input,i)),'Unaffected view changed '+i)
  console.log('Verified',json.bufferViews.length-replace.size,'unchanged buffers;',json.nodes.length,'nodes')
  return updated
}
const edition=process.argv[2]||'l'
assert.match(edition,/^[a-z][a-z0-9]{0,7}$/)
const take='bay-chassis-'+edition
for(const low of [true,false]){
  const root=group(null,'Library')
  await vehicles(root,low)
  for(const [src,output] of low?
    [['mobile-display/vehicles.glb','mobile-chassis-'+edition+'/vehicles.glb']]:
    [['bay-cabin-f/shot.glb',take+'/shot.glb'],['master/vehicles.glb','master-chassis-'+edition+'/vehicles.glb']]){
    const data=amend(fs.readFileSync(path.join(production,src)),root)
    const dest=path.join(production,output)
    if(fs.existsSync(dest))assert.ok(fs.readFileSync(dest).equals(data),'A different take already exists '+dest)
    else write(dest,data)
  }
}
const frames=fs.readFileSync(path.join(production,'bay-cabin-f/frames.json'))
assert.equal(JSON.parse(frames).frames.length,1141)
const dest=path.join(production,take,'frames.json')
if(fs.existsSync(dest))assert.ok(fs.readFileSync(dest).equals(frames))
else write(dest,frames)
console.log('Preserved film rig and frame record',take)
