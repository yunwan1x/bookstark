import * as T from 'three'
import {canvas} from './terrain.js'

// A separate low resolution probe bounds the cost of prefiltering the full sky.
export function probe(sky,hangar,software,materials,floor) {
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
    const gr=g.createLinearGradient(0,w*.237,0,w*.39)
    gr.addColorStop(0,'#403e3a00');gr.addColorStop(.34,'#3e4140bb');gr.addColorStop(1,'#29292ae6')
    g.fillStyle=gr;g.fillRect(0,w*.237,w,w*.28)
  }
  const texture=new T.CanvasTexture(c)
  texture.colorSpace=T.SRGBColorSpace
  texture.mapping=T.EquirectangularReflectionMapping
  return texture
}
