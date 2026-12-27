import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile,readdir} from 'node:fs/promises'
import {pack,unpack,webpURL} from '../asset-codec.mjs'

test('inline archives retain every byte, including incomplete groups and extreme values',async t=>{
  const files=(await readdir('assets')).filter(p=>p.endsWith('.bin'))
  const check=bytes=>{
    const text=pack(bytes)
    assert.doesNotMatch(text,/[<>&'"\\]/)
    assert.ok(bytes.equals(unpack(text,bytes.length)))
    return text.length
  }
  for(const n of [0,1,2,3,4,5,7,8,9])for(const byte of [0,127,255])check(Buffer.alloc(n,byte))
  for(const file of files){
    const data=await readFile('assets/'+file),length=check(data)
    t.diagnostic(file+' '+data.length+' bytes, saved '+(data.toString('base64').length-length)+' characters')
    assert.ok(length<data.toString('base64').length)
  }
})

test('offline WebP maps keep their MIME, exact encoded bytes and all three tail alignments',async()=>{
  const files=(await readdir('assets')).filter(p=>p.endsWith('.webp'))
  const check=bytes=>assert.equal(webpURL(pack(bytes),bytes.length),'data:image/webp;base64,'+bytes.toString('base64'))
  for(const n of [12287,12288,12289,49154])check(Buffer.alloc(n,251))
  for(const f of files)check(await readFile('assets/'+f))
})

import {deflateRawSync} from 'node:zlib'
import {mapArchive} from '../asset-codec.mjs'

test('standalone terrain archives inflate on first use, once per map, without changing a byte',async()=>{
  for(const name of ['hk','tokyo','chart-hk','chart-tokyo']){
    const bytes=await readFile('assets/'+name+'.bin')
    const archive=deflateRawSync(bytes,{level:9})
    const read=mapArchive(pack(archive),archive.length)
    assert.ok(bytes.length>archive.length)
    assert.equal(read(),read())
    assert.ok(bytes.equals(await read()))
  }
})

test('script-safe 13-bit words preserve WebP, people and map archives including partial tails',async()=>{
  const check=data=>{
    const text=pack(data,true)
    assert.doesNotMatch(text,/[<'"\\\r\n]/)
    assert.equal(text.length,Math.ceil(data.length*8/13)*2)
    assert.ok(data.equals(unpack(text,data.length,true)))
    return text
  }
  for(let n=0;n<41;n++)for(const value of [0,255,127])check(Buffer.alloc(n,value))
  for(const file of (await readdir('assets')).filter(n=>/\.(bin|webp)$/.test(n))){
    const bytes=await readFile('assets/'+file)
    const text=check(bytes)
    if(file.endsWith('.webp'))assert.equal(webpURL(text,bytes.length,true),'data:image/webp;base64,'+bytes.toString('base64'))
    else if(file!=='people.bin'){
      const z=deflateRawSync(bytes,{level:9})
      assert.ok(bytes.equals(await mapArchive(check(z),z.length,true)()))
    }
  }
})
