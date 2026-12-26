import * as T from 'three'
import {canvas} from './terrain.js'
import {mesh} from './primitives.js'
import {rounded} from './interior-materials.js'
export const rect=(x,y,w=.482,h=.482)=>[x,y,x+w,y,x+w,y+h,x,y+h]
export const screen=rect(.509,.509)
export const galley=rect(.509,.009),air=rect(.509,.509),glass=rect(.009,.009),wood=rect(.509,.009)

export function placard(root,text,x,y,z,w,h,angle=0,bg='#132535',fg='#f6f9f8'){
  const c=canvas(768,Math.max(56,Math.round(768*h/w))),ctx=c.getContext('2d')
  ctx.fillStyle=bg;ctx.fillRect(0,0,c.width,c.height)
  ctx.textAlign='center';ctx.textBaseline='middle'
  ctx.fillStyle=fg;ctx.font='bold '+Math.floor(c.height*.62)+'px sans-serif'
  ctx.fillText(text,384,c.height*.52,705)
  const map=new T.CanvasTexture(c)
  map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  const plate=mesh(root,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map}),x,y,z)
  plate.rotation.y=angle
  return plate
}

export function textile(texture,glow=.21){
  return new T.MeshStandardMaterial({map:texture,side:T.DoubleSide,vertexColors:true,roughness:.73,
    emissiveMap:texture,emissive:0xfff5e4,emissiveIntensity:glow})
}

// The terminal seats use the top left swatch in the existing fittings atlas.
export function cushions(root,items,texture){
  const geo=rounded(1,1,1,.125)
  const uv=geo.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,.009+uv.getX(i)*.482,.509+uv.getY(i)*.482)
  const fabric=new T.MeshStandardMaterial({map:texture,roughness:.85,emissiveMap:texture,
    emissive:0x8291a3,emissiveIntensity:.49})
  const batch=new T.InstancedMesh(geo,fabric,items.length)
  const obj=new T.Object3D()
  items.forEach(([x,y,z,w,h,d,pitch,col,yaw=0,roll=0],i)=>{
    obj.position.set(x,y,z)
    obj.rotation.set(pitch,yaw,roll,'YXZ')
    obj.scale.set(w,h,d)
    obj.updateMatrix()
    batch.setMatrixAt(i,obj.matrix)
    batch.setColorAt(i,new T.Color(col))
  })
  batch.receiveShadow=true
  root.add(batch)
}
