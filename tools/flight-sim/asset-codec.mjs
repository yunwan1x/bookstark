// For general embeddings four binary bytes occupy five printable
// characters. Exclude HTML delimiters, quotes and backslash from the alphabet.
const digits='!#%()*+,-.0123456789:;=?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[]^_abcdefghijklmnopqrstuvwxyz{|}~'

// Script data is raw text in HTML. It may contain spaces, & and >, but
// never <, either quote or a backslash. 91² fits every 13-bit word.
// Keep the stricter alphabet above for other embeddings.
const inlineDigits=digits+' $/&>`'
export function pack(bytes,script=false){
  if(script){
    const encoded=Buffer.alloc(Math.ceil(bytes.length*8/13)*2)
    let n=0,bits=0,j=0
    const pair=()=>{
      const word=n&8191
      encoded[j++]=inlineDigits.charCodeAt(word%91)
      encoded[j++]=inlineDigits.charCodeAt(Math.floor(word/91))
      n>>>=13
      bits-=13
    }
    for(const byte of bytes){
      n|=byte<<bits
      bits+=8
      if(bits>=13)pair()
    }
    if(bits)pair()
    return encoded.toString('ascii')
  }
  const encoded=Buffer.alloc(Math.ceil(bytes.length/4)*5)
  for(let i=0,j=0;i<bytes.length;i+=4,j+=5){
    let n=((bytes[i]<<24)|(bytes[i+1]<<16)|(bytes[i+2]<<8)|bytes[i+3])>>>0
    for(let k=4;k>=0;k--){
      encoded[j+k]=digits.charCodeAt(n%85)
      n=Math.floor(n/85)
    }
  }
  return encoded.toString('ascii')
}

export function unpack(data,length,script=false){
  const lookup=new Uint8Array(128)
  if(script){
    for(let i=0;i<91;i++)lookup[inlineDigits.charCodeAt(i)]=i
    const bytes=new Uint8Array(length)
    let n=0,bits=0,k=0
    for(let i=0;i<data.length;i+=2){
      const word=lookup[data.charCodeAt(i)]+91*lookup[data.charCodeAt(i+1)]
      n|=word<<bits
      bits+=13
      while(bits>=8&&k<length){
        bytes[k++]=n&255
        n>>>=8
        bits-=8
      }
    }
    return bytes
  }
  for(let i=0;i<85;i++)lookup[digits.charCodeAt(i)]=i
  const bytes=new Uint8Array(length)
  for(let i=0,k=0;i<data.length;){
    let n=0
    for(let j=0;j<5;j++)n=n*85+lookup[data.charCodeAt(i++)]
    for(let shift=24;shift>=0&&k<length;shift-=8)bytes[k++]=n>>>shift
  }
  return bytes
}

// Keep the public loader contract compatible with both file: pages and
// embedded previews. Do not require network, blob: URLs, or an image server.
export function webpURL(data,length,script=false){
  const bytes=unpack(data,length,script)
  if(typeof bytes.toBase64==='function')return 'data:image/webp;base64,'+bytes.toBase64()
  let url='data:image/webp;base64,'
  // Every non-final chunk must span a whole number of base64 triples.
  for(let i=0;i<length;i+=12288)url+=btoa(String.fromCharCode(...bytes.subarray(i,i+12288)))
  return url
}

// Only the selected airport's orthophoto and chart are needed. Cache
// the decoder promise so switching views need not inflate a second time.
export function mapArchive(encoded,length,script=false){
  let tiles
  return ()=>tiles??=new Response(new Blob([unpack(encoded,length,script)]).stream()
    .pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer().then(data=>new Uint8Array(data))
}
