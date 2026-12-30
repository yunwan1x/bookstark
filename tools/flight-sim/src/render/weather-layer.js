import * as T from 'three'
import {randomSequence} from './primitives.js'

// Seamless multi-octave density, horizontal gradients and fine turbulence.
// The same density field shades the ground and the cloud deck overhead.
function buildSheet(){
  const n=512,count=n*n,rng=randomSequence(67011)
  const values=new Float32Array(count),pixels=new Uint8Array(count*4)
  const smooth=t=>t*t*(3-2*t)
  for(let freq=4;freq<=n;freq*=2){
    const seeds=Float32Array.from({length:freq*freq},rng)
    const weight=.395*Math.pow(4/freq,.675),mask=freq-1
    for(let j=0;j<n;j++){
      const y=j*freq/n,k=Math.floor(y),f=smooth(y-k)
      for(let i=0;i<n;i++){
        const x=i*freq/n,l=Math.floor(x),t=smooth(x-l)
        const at=q=>seeds[q*freq+l]*(1-t)+seeds[q*freq+((l+1)&mask)]*t
        values[j*n+i]+=weight*(at(k)*(1-f)+at((k+1)&mask)*f)
      }
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const k=y*n+x
    const at=(i,j)=>values[((y+j)&511)*n+((x+i)&511)]
    pixels[4*k]=Math.round(255*values[k])
    pixels[4*k+1]=Math.max(0,Math.min(255,128+820*(at(2,1)-at(-2,-1))))
    pixels[4*k+2]=Math.max(0,Math.min(255,128+560*(values[k]-at(-9,-6))))
    pixels[4*k+3]=rng()*255
  }
  return pixels
}

// Only cache the fixed-seed bytes, never a renderer resource. A scene
// owns its copy and can modify the map or discard its WebGL context.
// Both resolutions and the sheet together retain at most 1.5625 MiB.
let sheet
const volumes=new Map()
export function weatherNoise(){
  sheet??=buildSheet()
  const tex=new T.DataTexture(sheet.slice(),512,512,T.RGBAFormat)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipMapLinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}

// Red is multi-octave turbulence. Green measures distance to the nearest
// billow centre. Both channels wrap on every axis, including height.
function buildErosion(size){
  const count=size**3,rng=randomSequence(30417)
  const field=new Float32Array(count)
  for(let n=4;n<=size;n*=2){
    const grid=Float32Array.from({length:n**3},rng)
    const weight=.51*4/n
    const lo=[],hi=[],fade=[]
    for(let i=0;i<size;i++){
      const x=i*n/size,k=Math.floor(x),t=x-k
      lo.push(k)
      hi.push((k+1)%n)
      fade.push(t*t*(3-2*t))
    }
    for(let z=0,q=0;z<size;z++)for(let y=0;y<size;y++){
      const a=n*(lo[y]+n*lo[z]),b=n*(hi[y]+n*lo[z])
      const c=n*(lo[y]+n*hi[z]),d=n*(hi[y]+n*hi[z])
      for(let x=0;x<size;x++){
        const l=lo[x],r=hi[x],f=fade[x]
        const v0=(grid[a+l]*(1-f)+grid[a+r]*f)*(1-fade[y])+(grid[b+l]*(1-f)+grid[b+r]*f)*fade[y]
        const v1=(grid[c+l]*(1-f)+grid[c+r]*f)*(1-fade[y])+(grid[d+l]*(1-f)+grid[d+r]*f)*fade[y]
        field[q++]+=weight*(v0*(1-fade[z])+v1*fade[z])
      }
    }
  }
  const pixels=new Uint8Array(count*2),n=8
  const centres=Float32Array.from({length:3*n**3},rng)
  for(let z=0,q=0;z<size;z++)for(let y=0;y<size;y++)for(let x=0;x<size;x++,q++){
    const px=x*n/size,py=y*n/size,pz=z*n/size
    const a=Math.floor(px),b=Math.floor(py),c=Math.floor(pz)
    let d=1
    for(let k=c-1;k<=c+1;k++)for(let j=b-1;j<=b+1;j++)for(let i=a-1;i<=a+1;i++){
      const index=3*((i&7)+n*((j&7)+n*(k&7)))
      const dx=i+centres[index]-px,dy=j+centres[index+1]-py,dz=k+centres[index+2]-pz
      d=Math.min(d,dx*dx+dy*dy+dz*dz)
    }
    pixels[2*q]=Math.round(field[q]*255)
    pixels[2*q+1]=Math.round((1-Math.sqrt(d))*255)
  }
  return pixels
}

export function cloudErosion(size=64){
  let pixels=volumes.get(size)
  if(!pixels){
    pixels=buildErosion(size)
    if(size===32||size===64)volumes.set(size,pixels)
  }
  const tex=new T.Data3DTexture(pixels.slice(),size,size,size)
  tex.format=T.RGFormat
  tex.wrapS=tex.wrapT=tex.wrapR=T.RepeatWrapping
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter=T.LinearFilter
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
