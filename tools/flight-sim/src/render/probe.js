import * as T from 'three'
import {canvas} from './terrain.js'
import {skyCoordinates,eveningShade} from './sky-sampling.js'

// Three prefilters equirectangular radiance, not a cropped sky photo.
// Remap only this small per-scene buffer. The direct light supplies the
// narrow solar lobe, so the broad probe omits the photographed disk.
export function projectProbe(source,target,sunset) {
  const {width:w,height:h,data}=source,pixels=target.data
  const row=new Int32Array(w),diskX=new Float32Array(w)
  const joins=[],filter=new Float32Array(w*3)
  for(let x=0;x<w;x++){
    const [u]=skyCoordinates((x+.5)/w,0,sunset)
    const t=u-2*Math.floor(u/2)
    const pos=sunset?t%1:1-Math.abs(t-1)
    row[x]=Math.min(w-1,Math.floor(pos*w))*4
    diskX[x]=(pos-.296)*3
    if(sunset){
      const shade=eveningShade(u)
      filter[3*x]=.90*Math.sqrt(1-.4*shade)
      filter[3*x+1]=.963*Math.sqrt(1-.45*shade)
      filter[3*x+2]=1.094*Math.sqrt(1-.06*shade)
    }
    const edge=pos-Math.round(pos)
    if(sunset&&Math.abs(edge)<.085){
      joins.push({x,left:4*Math.floor((.934+.38*edge)*w),right:4*Math.floor((.066+.38*edge)*w),
        side:T.MathUtils.smoothstep(edge,-.055,.055),fade:T.MathUtils.smoothstep(Math.abs(edge),.017,.085)})
    }
  }
  for(let y=0;y<h;y++){
    const [,v]=skyCoordinates(0,.5-(y+.5)/h,sunset)
    const offset=Math.max(0,Math.min(h-1,Math.floor((1-v)*h)))*w*4
    let j=0
    for(let x=0;x<w;x++){
      const p=offset+row[x],k=4*(y*w+x)
      let r=data[p],g=data[p+1],b=data[p+2]
      if(sunset){
        // Reuse the panorama seam weights along a column. A sharp seam in
        // the probe would produce a moving dark line on the inlet lip.
        if(joins[j]?.x===x){
          const {left,right,side,fade}=joins[j++]
          const a=offset+left,bx=offset+right,mix=T.MathUtils.lerp
          r=mix(mix(data[a],data[bx],side),r,fade)
          g=mix(mix(data[a+1],data[bx+1],side),g,fade)
          b=mix(mix(data[a+2],data[bx+2],side),b,fade)
        }
        const d2=diskX[x]*diskX[x]+(v-.394)*(v-.394)
        if(d2<.209*.209){
          const adjacent=p+4*Math.round(w*.132)
          const f=T.MathUtils.smoothstep(Math.sqrt(d2),.032,.209)
          r=T.MathUtils.lerp(data[adjacent],r,f)
          g=T.MathUtils.lerp(data[adjacent+1],g,f)
          b=T.MathUtils.lerp(data[adjacent+2],b,f)
        }
        // Approximate skyTone in the sRGB image before PMREM filtering.
        r*=filter[3*x];g*=filter[3*x+1];b*=filter[3*x+2]
      }else{
        const gray=.16*(.21*r+.72*g+.07*b)
        r=.84*r+gray;g=.84*g+gray;b=.84*b+gray
      }
      pixels[k]=r;pixels[k+1]=g;pixels[k+2]=b;pixels[k+3]=255
    }
  }
}

// Static broad lobe for the whole flight. Average the two altitude ranges
// in linear light; the clear coat and the direct sun remain view dependent.
export function mixHorizon(target,dome){
  const {width:w,height:h,data}=target
  const color=new T.Color()
  const linear=Float32Array.from({length:256},(_,i)=>T.ColorManagement.colorSpaceToWorking(
    color.setRGB(i/255,0,0),T.SRGBColorSpace).r)
  const encoded=Float32Array.from({length:2049},(_,i)=>T.ColorManagement.workingToColorSpace(
    color.setRGB(i/2048,0,0),T.SRGBColorSpace).r*255)
  const near=new Float32Array(w)
  for(let x=0;x<w;x++){
    const forward=.5+.5*Math.cos(2*Math.PI*((x+.5)/w-.213433))
    near[x]=.33+.67*forward**2
  }
  const toe=[.06,.054,.035],cool=[.86,.94,1.06],warm=[1.55,.76,.44]
  for(let y=0;y<h/2;y++){
    const band=Math.exp(-8*(.5-(y+.5)/h))
    for(let x=0;x<w;x++){
      const offset=4*(y*w+x),t=near[x]*band
      for(let i=0;i<3;i++){
        const k=offset+i,a=linear[dome.data[k]]
        const sky=Math.max(0,a-toe[i])*cool[i]*(1-t)+t*a*warm[i]
        const total=.65*sky+.35*linear[data[k]]
        data[k]=encoded[Math.min(2048,Math.round(2048*total))]
      }
    }
  }
}

// A separate low resolution probe bounds the cost of prefiltering the full sky.
export function probe(sky,hangar,software,materials,floor,sunset=false,dome=null) {
  const w=hangar?(software?768:1536):software?256:768
  const c=canvas(w,w/2),g=c.getContext('2d')
  g.drawImage(sky.image,0,0,w,w/2)
  if(hangar){
    // The same windows, overhead strips and floor drive the polished metal.
    const {servicewall,roof}=materials
    g.drawImage(floor.image,0,w*.24,w,w*.26)
    for(let i=0;i<4;i++)g.drawImage(roof.image,i*w/4,0,w/4,w*.194)
    for(let i=0;i<8;i++)g.drawImage(servicewall.image,i*w/8,w*.189,w/8,w*.083)
    g.drawImage(sky.image,w*.145,w*.198,w*.156,w*.067)
    const falloff=g.createLinearGradient(0,w*.27,0,w*.5)
    falloff.addColorStop(0,'#24293623')
    falloff.addColorStop(1,'#1e283a6e')
    g.fillStyle=falloff
    g.fillRect(0,w*.27,w,w*.23)
  }else{
    const target=g.createImageData(w,w/2)
    projectProbe(g.getImageData(0,0,w,w/2),target,sunset)
    if(dome){
      g.drawImage(dome.image,0,0,w,w/4)
      mixHorizon(target,g.getImageData(0,0,w,w/4))
    }
    g.putImageData(target,0,0)
    const gr=g.createLinearGradient(0,w*.237,0,w*.39)
    gr.addColorStop(0,'#403e3a00');gr.addColorStop(.34,'#3e4140bb');gr.addColorStop(1,'#29292ae6')
    g.fillStyle=gr;g.fillRect(0,w*.237,w,w*.28)
  }
  const texture=new T.CanvasTexture(c)
  texture.colorSpace=T.SRGBColorSpace
  texture.mapping=T.EquirectangularReflectionMapping
  return texture
}
