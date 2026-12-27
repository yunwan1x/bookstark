import * as T from 'three'
import atlasUrl from '../../assets/interior-finishes.webp'
import {randomSequence} from './primitives.js'

// The two scenes have independent GPU lifetimes. Only share the decoded
// source, never texture objects belonging to a scene that can be disposed.
let source
export async function loadFinishes(){
  source??=new T.ImageLoader().loadAsync(atlasUrl)
  return finishLibrary(await source)
}

// Swatch, diffuse level, contrast, relief, roughness, metalness.
// Fabric and leather are neutralised so dye can vary per instance.
const palette={
  wool:   [0,207,.94,1.5,.91,0],
  leather:[1,201,1.52,2.1,.55,0],
  carpet: [2,0,1.25,1.8,.96,0],
  walnut: [3,0,1.07,.72,.37,0],
  polymer:[-1,244,1,.95,.64,.02],
  alloy:  [-2,247,1,.76,.36,.64],
  rubber: [-1,224,1,1.36,.8,.01],
  // Independent second atlas. Contact shading is applied in the terminal shader.
  oak:      [0,0,1.055,.61,.48,.015],
  terrazzo: [1,0,1.08,.14,.39,.025],
  linen:    [2,224,.91,1.18,.87,.002],
  brushed:  [3,237,1.21,.92,.328,.70]
}

function field(bytes,n,color=false){
  const tex=new T.DataTexture(bytes,n,n)
  if(color)tex.colorSpace=T.SRGBColorSpace
  tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
  tex.magFilter=T.LinearFilter
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.anisotropy=4
  tex.generateMipmaps=true
  tex.needsUpdate=true
  return tex
}
const byte=x=>Math.min(255,Math.max(0,Math.round(x)))
function scan(source,name){
  const [tile,base,gain,strength]=palette[name]
  const n=tile<0?192:512,size=n*n
  const color=new Uint8Array(size*4),normals=new Uint8Array(size*4),orm=new Uint8Array(size*4)
  const heights=new Float32Array(size)
  const random=randomSequence(591+tile),metal=tile===-2
  let pixels,mean=0
  if(tile>=0){
    const c=document.createElement('canvas')
    c.width=c.height=n
    const ctx=c.getContext('2d'),w=source.width/2,h=source.height/2
    ctx.drawImage(source,(tile%2)*w+7,(tile>>1)*h+7,w-14,h-14,0,0,n,n)
    pixels=ctx.getImageData(0,0,n,n).data
    for(let i=0;i<size;i++)mean+=pixels[i*4+1]/size
  }
  for(let y=0;y<n;y++){
    const brush=metal?(random()-.5)*15:0
    for(let x=0;x<n;x++){
      const i=y*n+x,k=i*4
      const relief=pixels?(pixels[k+1]-mean)*gain:brush+(random()-.5)*(metal?4:13)
      heights[i]=relief
      for(let j=0;j<3;j++){
        const value=base?base+relief:pixels[k+j]*gain
        color[k+j]=byte(name==='carpet'?value*1.24+9:value)
      }
      color[k+3]=255
      orm[k]=byte(253+Math.min(0,relief)*1.15)
      orm[k+1]=byte((metal?207:227)-relief*1.13)
      orm[k+3]=255
    }
  }
  // Finite differences on the reflected boundary. The colour map is sRGB,
  // the occlusion/roughness and tangent normal maps stay in linear space.
  for(let i=0;i<size;i++){
    const x=i%n,k=i*4
    const dx=(heights[x===0?i:i-1]-heights[x===n-1?i:i+1])*strength/142
    const dy=(heights[i<n?i:i-n]-heights[i>=size-n?i:i+n])*strength/142
    const s=127/Math.sqrt(1+dx*dx+dy*dy)
    normals[k]=byte(128+s*dx)
    normals[k+1]=byte(128+s*dy)
    normals[k+2]=byte(128+s)
    normals[k+3]=255
  }
  const packed=field(orm,n)
  return {map:field(color,n,true),normalMap:field(normals,n),roughnessMap:packed,aoMap:packed}
}
export function finishLibrary(source){
  const maps=new Map()
  return (name,options={})=>{
    if(!maps.has(name))maps.set(name,scan(source,name))
    const [,,,,roughness,metalness]=palette[name]
    return new T.MeshStandardMaterial({roughness,metalness,...maps.get(name),...options})
  }
}

// Keep the lettering/lining atlas in its own UV channel. Match texture
// frequency on long and short panels without scaling the existing artwork.
export function panelDetail(material,multiplier=3){
  const key=material.customProgramCacheKey()
  material.customProgramCacheKey=()=>key+'-grain'+multiplier
  const before=material.onBeforeCompile
  material.onBeforeCompile=shader=>{
    before.call(material,shader)
    shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',`
      #include <uv_vertex>
      vNormalMapUv*=${multiplier.toFixed(2)};
      vAoMapUv=vRoughnessMapUv=vNormalMapUv;`)
  }
  return material
}

export function rounded(w,h,d,r,steps=3){
  const geo=new T.BoxGeometry(w,h,d,steps,steps,steps)
  const p=geo.attributes.position,n=geo.attributes.normal,uv=geo.attributes.uv
  const half=new T.Vector3(w,h,d).multiplyScalar(.5)
  const radius=Math.min(r,half.x*.97,half.y*.97,half.z*.97)
  const hi=half.clone().addScalar(-radius),lo=hi.clone().negate()
  const a=new T.Vector3(),core=new T.Vector3()
  for(let i=0;i<p.count;i++){
    a.fromBufferAttribute(p,i)
    for(const axis of ['x','y','z']){
      const t=a[axis]/half[axis]
      if(Math.abs(t)<.999)a[axis]=Math.sign(t)*hi[axis]*Math.abs(t)*steps/(steps-2)
    }
    core.copy(a).clamp(lo,hi)
    a.sub(core).normalize()
    n.setXYZ(i,a.x,a.y,a.z)
    a.multiplyScalar(radius).add(core)
    p.setXYZ(i,a.x,a.y,a.z)
    const plane=Math.floor(i/((steps+1)**2*2))
    uv.setXY(i,(plane===0?a.z/d:a.x/w)+.5,(plane===1?a.z/d:a.y/h)+.5)
  }
  return geo
}
