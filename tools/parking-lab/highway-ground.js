import * as T from 'three'

// Vegetation darkens the soil even outside the small moving sun-shadow map.
// The wrapping atlas spans exactly the same 12 slots as the road. Rebuild
// only when a section rolls over, so tree roots cast across section joints.
export function groundOcclusion(slots,span){
  const w=512,h=slots*span
  const data=new Uint8Array(w*h).fill(255)
  const map=new T.DataTexture(data,w,h,T.RedFormat)
  map.wrapT=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter;map.minFilter=T.LinearMipMapLinearFilter
  function stain(z,x,r,strength){
    x=w*.5+x*2
    const x0=Math.max(0,Math.floor(x-r*2)),x1=Math.min(w-1,Math.ceil(x+r*2))
    for(let j=Math.floor(z-r);j<=z+r;j++){
      const y=(j+.5-z)/r,row=(((j%h)+h)%h)*w
      for(let i=x0;i<=x1;i++){
        const dx=(i+.5-x)*.5/r,q=1.-y*y-dx*dx
        if(q>0)data[row+i]=Math.max(35,data[row+i]*(1.-strength*q*q))
      }
    }
  }
  return {map,update(groups){
    data.fill(255)
    for(const g of groups){
      for(const [s,d,height,width] of g.userData.plants){
        if(Math.abs(d)>119)continue
        stain(s,d,Math.max(.95,width*1.27),.69)
        // The centroid of the crown lies above the root, with the
        // occlusion footprint elongated away from the afternoon sun.
        stain(s-height*.29,d-height*.29,Math.max(1.1,width*1.54),.58)
      }
    }
    map.needsUpdate=true
  }}
}
