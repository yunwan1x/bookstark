// Optional, offline asset rebuild. Usage: node people.mjs <directory of CC0 GLBs>
// Source files are named for the Mint slugs in NOTICE.md. The simulator ships
// the result and needs neither ffmpeg nor a connection at runtime.
import {readFileSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {deflateRawSync} from 'node:zlib'

const sources=['airline-pilot-character','chinese-woman-in-casual-clothes','realistic-young-asian-man',
  'realistic-bearded-man','realistic-middle-aged-woman','chinese-man-in-casual-clothes',
  'woman-in-casual-clothes','man-in-business-suit','realistic-woman']
const chunks=[]
let end=0
function push(bytes){
  const start=end
  end+=bytes.length
  chunks.push(bytes)
  return [start,bytes.length]
}
const models=sources.map((name,id)=>{
  const data=readFileSync(id?join(process.argv[2],name+'.glb'):'assets/captain.glb')
  const len=data.readUInt32LE(12),doc=JSON.parse(data.subarray(20,20+len))
  const view=i=>{
    const v=doc.bufferViews[i],start=28+len+(v.byteOffset||0)
    return data.subarray(start,start+v.byteLength)
  }
  const [p,n,uv,ix]=doc.accessors,vertices=p.count,indices=ix.count
  if(vertices>65535||ix.componentType!==5125||doc.images.length!==3||
    [p,n,uv].some(a=>a.componentType!==5126||a.count!==vertices||a.byteOffset))throw Error(name)
  // Component-wise differential coding preserves UV seams, vertex order,
  // attributes and every triangle. Positions are accurate to 0.016 mm.
  const bytes=Buffer.alloc(vertices*13+indices*2)
  let at=0
  for(const [attr,width,scale,offset] of [[p,3,32767,1],[n,3,127,0],[uv,2,65535,0],[ix,1,1,0]]){
    const data=view(attr.bufferView)
    for(let channel=0;channel<width;channel++){
      let prev=0
      for(let v=0;v<attr.count;v++){
        const i=(v*width+channel)*4
        const val=attr===ix?data.readUInt32LE(i):Math.round((data.readFloatLE(i)+offset)*scale)
        if(attr===n)bytes[at++]=val-prev
        else {
          if(val<0||val>65535)throw Error(name+' out of range '+val)
          bytes.writeUInt16LE((val-prev)&65535,at)
          at+=2
        }
        prev=val
      }
    }
  }
  const body=push(deflateRawSync(bytes,{level:9}))
  const maps=doc.images.map(({bufferView},channel)=>{
    const size=channel?384:[1,2].includes(id)?1536:[3,6,7].includes(id)?1024:1280
    return push(execFileSync('ffmpeg',['-v','error','-threads','1','-i','pipe:0','-filter_threads','1',
      '-vf','scale='+size+':'+size+':flags=lanczos','-c:v','libwebp','-compression_level','5',
      '-quality',channel?'65':'83','-f','webp','pipe:1'],{input:view(bufferView)}))
  })
  console.log(name,indices/3,body[1],maps.map(m=>m[1]),end)
  return {name,body,maps,vertices,indices}
})
const manifest=Buffer.from(JSON.stringify(models)),header=Buffer.alloc(4)
header.writeUInt32LE(manifest.length)
writeFileSync('assets/people.bin',Buffer.concat([header,manifest,...chunks]))
