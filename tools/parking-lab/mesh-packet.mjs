// Only for the three built-in PL mesh packets. The quantized words,
// material indices, triangle order and winding must survive bit-for-bit.
// Local MODs still take the GLB path.
const magic=0x314d4c50 // PLM1
const zig=d=>(d<<1)^(d>>31)
const unzig=q=>(q>>>1)^-(q&1)

export function packMesh(bytes){
  const src=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  const n=src.getUint32(0,true),count=src.getUint32(4,true)
  if(!n||n>32768||bytes.length!==8+8*n+count*6)throw Error('车模结构异常')
  const result=new Uint8Array(12+n*12+count*6)
  new DataView(result.buffer).setUint32(0,magic,true)
  result.set(bytes.subarray(0,8),4)
  let i=12
  for(let k=8;k<n*8+8;k+=2){
    const d=src.getInt16(k,true)-(k>=16?src.getInt16(k-8,true):0)
    let q=zig(d<<16>>16)
    while(q>=128){result[i++]=128|(q&127);q>>>=7}
    result[i++]=q
  }
  const first=n*8+8
  for(let k=first;k<bytes.length;k+=2){
    const v=src.getUint16(k,true)
    if(v>=n)throw Error('车模索引越界')
    const delta=zig(v-(k>first?src.getUint16(k-2,true):0))
    if(delta<64){result[i++]=delta;continue}
    let p=1
    while(p<=64&&k-2*p>=first&&src.getUint16(k-2*p,true)!==v)p++
    if(p<=64&&k-2*p>=first)result[i++]=63+p
    else{result[i++]=128|(v>>>8);result[i++]=v&255}
  }
  return result.slice(0,i)
}

export function expandMesh(bytes){
  const src=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength)
  if(bytes.length<4||src.getUint32(0,true)!==magic)
    return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength)
  const n=src.getUint32(4,true),m=src.getUint32(8,true)
  if(!n||n>32768||4*n+3*m>bytes.length-12)throw Error('内置车模不完整')
  const out=new Uint16Array(4+4*n+3*m)
  new Uint8Array(out.buffer,0,8).set(bytes.subarray(4,12))
  let i=12
  const start=4+4*n
  for(let k=4;k<start;k++){
    let q=bytes[i++]
    if(q>=128){
      q=(q&127)|(bytes[i++]<<7)
      if(q>=16384)q=(q&16383)|(bytes[i++]<<14)
    }
    out[k]=unzig(q)+(k<8?0:out[k-4])
  }
  for(let k=start;k<out.length;k++){
    const q=bytes[i++]
    const v=q<64?unzig(q)+(k===start?0:out[k-1]):q<128?
      (k+63-q<start?-1:out[k+63-q]):((q&127)<<8)|bytes[i++]
    if(v<0||v>=n)throw Error('内置车模索引越界')
    out[k]=v
  }
  if(i!==bytes.length)throw Error('内置车模长度异常')
  return out.buffer
}
