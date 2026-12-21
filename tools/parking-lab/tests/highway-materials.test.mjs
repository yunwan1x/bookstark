import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import sharp from 'sharp'

// Compare the wrapped pixel step with the ordinary steps one texel inside
// the same edge. Matching edge colours exactly would duplicate a texel.
function seamRatio(data,n,channels,rowStride,pixelStride){
  let wrap=0,inside=0
  for(let i=0;i<n;i++)for(let c=0;c<channels;c++){
    const a=i*rowStride+c,b=a+(n-1)*pixelStride
    wrap+=Math.abs(data[a]-data[b])
    inside+=Math.abs(data[a]-data[a+pixelStride])+Math.abs(data[b]-data[b-pixelStride])
  }
  return 2*wrap/inside
}

for(const name of ['lane','cut','pier','verge','zinc']){
  test('expressway '+name+' decoded maps wrap without an edge discontinuity',async()=>{
    const size=['lane','cut'].includes(name)?2048:1024
    for(const suffix of ['','-surface']){
      const path=new URL('../assets/textures/expressway-'+name+suffix+'.webp',import.meta.url)
      const {data,info}=await sharp(fileURLToPath(path)).raw().toBuffer({resolveWithObject:true})
      const {width:n,height,channels:c}=info
      assert.equal(n,suffix?size/2:size)
      assert.equal(height,n)
      assert.equal(c,suffix?4:3)
      for(const ratio of [seamRatio(data,n,c,n*c,c),seamRatio(data,n,c,c,n*c)]){
        assert.ok(ratio>.5&&ratio<1.6,name+suffix+' wrap ratio '+ratio)
      }
    }
  })
}
