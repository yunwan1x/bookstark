import * as T from 'three'
import {rainExposure} from '../sim/rain.js'
import {randomSequence} from './primitives.js'
import {tyreVertex} from './tyre-contact.js'

const finishes=new WeakMap()

// Unbranded mould relief. Both axles use the same compound strip, so no
// model, size, service pressure or serial number is stamped into the art.
const letters={
  A:[[1,13,4.5,1,5.5,1,9,13],[2.5,9,7.5,9]],
  B:[[1,13,1,1,7,1,9,3,9,5,7,7,1,7],[7,7,9,9,9,11,7,13,1,13]],
  D:[[1,1,6,1,9,4,9,10,6,13,1,13,1,1]],
  E:[[9,1,1,1,1,13,9,13],[1,7,7,7]],
  I:[[3,1,7,1],[5,1,5,13],[3,13,7,13]],
  L:[[1,1,1,13,9,13]],
  R:[[1,13,1,1,7,1,9,3,9,5,7,7,1,7],[5,7,9,13]],
  S:[[9,3,7,1,3,1,1,3,1,5,3,7,7,7,9,9,9,11,7,13,3,13,1,11]],
  T:[[1,1,9,1],[5,1,5,13]],
  U:[[1,1,1,11,3,13,7,13,9,11,9,1]]
}

function emboss(letter,x,y){
  let d2=3
  for(const path of letters[letter])for(let i=2;i<path.length;i+=2){
    const u=path[i-2],v=path[i-1],dx=path[i]-u,dy=path[i+1]-v
    const t=T.MathUtils.clamp(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy),0,1)
    d2=Math.min(d2,(x-u-t*dx)**2+(y-v-t*dy)**2)
  }
  return 1-T.MathUtils.smoothstep(d2,.24,2.45)
}

function tread(){
  // R reflectance, G dry roughness, B relief, A water retention. The
  // meridian coordinates are the V stations in undercarriage.wheel().
  const w=1024,h=256,data=new Uint8ClampedArray(w*h*4)
  const grain=randomSequence(453),smooth=T.MathUtils.smoothstep
  for(let y=0;y<h;y++){
    const s=Math.abs((y+.5)/h-.5)
    const groove=s<.15?1-smooth(Math.abs(s%.075-.0375),.006,.0115):0
    const belt=1-smooth(s,.165,.238)
    const scuff=belt*(1-groove)
    const ring=Math.abs(s-.306)<.004||Math.abs(s-.418)<.004||Math.abs(s-.452)<.005
    const line=(grain()-.5)*(9+29*scuff)
    for(let x=0;x<w;x++){
      const i=4*(y*w+x),a=x/w*2*Math.PI
      const rub=8*Math.sin(a*4+24*s)+6*Math.sin(a*11+47*s)
      const texture=grain()-.5
      const rib=ring||s>.262&&s<.287&&((x+y)%16)<2
      data[i]=94+50*scuff-51*groove+line+rub*(.45+.55*scuff)+texture*32+(rib?18:0)
      data[i+1]=148+53*scuff+63*groove+texture*22+line*.42+(rib?20:0)
      data[i+2]=100+texture*(32+36*scuff)+line+(rib?89:0)
      data[i+3]=182-51*scuff+67*groove
    }
  }
  for(const [word,centre] of [['RADIAL',256],['TUBELESS',768]]){
    for(const [j,c] of [...word].entries())for(let y=0;y<14;y++)for(let x=0;x<10;x++){
      const relief=emboss(c,x+.5,y+.5)
      if(!relief)continue
      const u=centre+word.length*6-12*j-x,v=214+y
      for(const p of [v*w+u,(h-1-v)*w+w-1-u]){
        data[4*p]+=27*relief
        data[4*p+1]+=24*relief
        data[4*p+2]+=120*relief
      }
    }
  }
  const map=new T.DataTexture(new Uint8Array(data.buffer),w,h)
  map.wrapS=T.RepeatWrapping
  map.generateMipmaps=true
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=4
  map.needsUpdate=true
  return map
}

export function tyreFinish(rubber){
  if(finishes.has(rubber))return finishes.get(rubber)
  const rain={value:0}
  rubber.name='aircraft-tyre'
  rubber.color.setHex(0x4f4e50)
  rubber.metalness=0
  rubber.map=tread()
  rubber.customProgramCacheKey=()=> 'loaded-aircraft-tyre'
  rubber.onBeforeCompile=shader=>{
    tyreVertex(shader,true)
    shader.uniforms.tyreRain=rain
    shader.fragmentShader='uniform float tyreRain;\nvarying float tyreOcclusion;\n'+
      shader.fragmentShader.replace('#include <map_fragment>',`
        vec4 tyreSkin=texture2D(map,vMapUv);
        float tyreFilm=tyreRain*tyreSkin.a*(1.-.75*tyreOcclusion);
        diffuseColor.rgb*=tyreSkin.r*(1.-.24*tyreFilm);`)
        .replace('#include <roughnessmap_fragment>',`
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(tyreSkin.g-.36*tyreFilm,.28,.93);`)
        .replace('#include <normal_fragment_maps>',`
          #include <normal_fragment_maps>
          // Surface gradient of the filtered height, in metres. The
          // existing mip chain removes the grain at a distance.
          vec3 tx=-dFdx(vViewPosition),ty=-dFdy(vViewPosition);
          vec3 rx=cross(ty,normal),ry=cross(normal,tx);
          float area=dot(tx,rx);
          vec3 slope=rx*dFdx(tyreSkin.b)+ry*dFdy(tyreSkin.b);
          slope*=.0017*sign(area)/max(1.e-10,abs(area));
          normal=normalize(normal-slope/max(1.,4.*length(slope)));`)
        .replace('#include <opaque_fragment>',`
          outgoingLight*=1.-.43*tyreOcclusion;
          #include <opaque_fragment>`)
  }
  rubber.needsUpdate=true
  // Shadows use the same shared pair buffers and the same contact shape.
  // The scene disposer owns rubber and its map but not customDepthMaterial.
  const depth=new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking})
  depth.customProgramCacheKey=()=> 'loaded-aircraft-tyre-depth'
  depth.onBeforeCompile=shader=>tyreVertex(shader,false)
  rubber.addEventListener('dispose',()=>depth.dispose())
  const finish={depth,weather(a){rain.value=rainExposure(a)}}
  finishes.set(rubber,finish)
  return finish
}
