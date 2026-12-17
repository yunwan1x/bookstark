import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {expandMesh,packMesh} from '../src/vehicles/mesh-packet.mjs'

for(const name of ['su7','golf','b17'])test('内置车模无损往返与长度校验 '+name,()=>{
  const raw=readFileSync(new URL('../mods/'+name+'.bin',import.meta.url))
  const data=packMesh(raw)
  assert.ok(data.length<.8*raw.length)
  assert.deepEqual(Buffer.from(expandMesh(data)),raw)
  assert.deepEqual(Buffer.from(expandMesh(raw)),raw)
  assert.throws(()=>expandMesh(data.subarray(0,-1)))
  assert.throws(()=>packMesh(raw.subarray(0,-1)))
})

test('跨越有符号 16 位边界和大顶点编号时还原原始字序',()=>{
  const data=new Uint16Array(4+32768*4+9)
  data[0]=32768;data[2]=3
  data.set([32767,32768,65535,0,65535,32767,65534,32768],4)
  data.set([32767,0,1,32767,32399,97,1,32399,32767],data.length-9)
  const packet=packMesh(new Uint8Array(data.buffer))
  assert.deepEqual(new Uint16Array(expandMesh(packet)),data)
  data[data.length-1]=32768
  assert.throws(()=>packMesh(new Uint8Array(data.buffer)))
})
