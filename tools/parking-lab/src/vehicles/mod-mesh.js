import * as T from 'three'
import {expandMesh} from './mesh-packet.mjs'
import {credits} from './fleet.js'
const packed={}
export const localCars=new Map()
export function registerMesh(id,buffer){
  packed[id]=buffer
}
export function unpack(car){
  if(!credits[car.id])return
  let buffer=packed[car.id]
  if(!buffer){
    // Node geometry checks consume the very same packet as the offline
    // HTML. The browser build strips the filesystem branch at bundle time.
    if(import.meta.url&&typeof process!=='undefined'&&process.versions?.node){
      const bytes=process.getBuiltinModule('node:fs').readFileSync(new URL('../../mods/'+car.id+'.bin',import.meta.url))
      buffer=Uint8Array.from(bytes).buffer
    }else{
      const raw=atob(document.getElementById(car.id+'Body').textContent.trim())
      buffer=expandMesh(Uint8Array.from(raw,x=>x.charCodeAt(0)))
    }
    packed[car.id]=buffer
  }
  const {l,w,h,noHousing}=car
  const [n,count]=new Uint32Array(buffer,0,2)
  const pos=new Float32Array(n*3),k=new Float32Array(n)
  const v=new Int16Array(buffer,8,n*4),f=new Uint16Array(buffer,8+n*8,count*3)
  let mirrorX=0,roof=0
  for(let i=0;i<n;i++){mirrorX=Math.max(mirrorX,Math.abs(v[i*4])/30000);roof=Math.max(roof,v[i*4+1])}
  for(let i=0;i<n;i++){
    const x=v[4*i]/3e4,y=v[4*i+1]/3e4,z=v[4*i+2]/3e4
    // Only the actual wing mirrors project beyond the specified body
    // width. Decimation can push door vertices a few mm outside the side
    // panel, which must not be interpreted as part of a mirror housing.
    const housing=y>.56&&y<.86&&z<-.088&&z>-.24
    const extension=housing?.1355*(Math.abs(x)-.5)/(mirrorX-.5):0
    pos[3*i]=Math.abs(x)>.5?Math.sign(x)*(w/2+extension):x*w
    pos[3*i+1]=y*h*30000/roof;pos[3*i+2]=z*l-Math.sign(z)*.016*Math.max(0,(Math.abs(z)-.464)/.036);k[i]=v[4*i+3]
    if(car.id==='su7'&&k[i]===3&&z<-.37&&Math.abs(x)>.2)k[i]=11
  }
  const mesh=new T.BufferGeometry()
  mesh.setAttribute('position',new T.BufferAttribute(pos,3))
  mesh.setAttribute('surface',new T.BufferAttribute(k,1))
  if(noHousing){
    const idx=[]
    for(let i=0;i<f.length;i+=3){
      const a=f[i],b=f[i+1],c=f[i+2]
      if(Math.abs((pos[a*3]+pos[b*3]+pos[c*3])/3)>w*.493&&pos[a*3+1]>.55*h&&pos[a*3+1]<.85*h)continue
      idx.push(a,b,c)
    }
    mesh.setIndex(idx)
  }else mesh.setIndex(new T.BufferAttribute(f,1))
  mesh.computeVertexNormals()
  return mesh
}
