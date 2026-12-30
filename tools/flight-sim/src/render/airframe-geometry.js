import * as T from 'three'
import { mesh } from './primitives.js'

export const tau=2*Math.PI
export const mix=(a,b,t)=>a+(b-a)*t

// A regular patch. The sampler returns [x,y,z] and optionally texture coordinates.
export function patch(n,m,sample,reverse=false) {
  const xyz=[],uv=[],faces=[]
  for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){
    const [x,y,z,u=i/n,v=j/m]=sample(i/n,j/m,i,j)
    xyz.push(x,y,z)
    uv.push(u,v)
    if(i&&j) {
      const a=j*(n+1)+i, b=a-n-1
      if(reverse)faces.push(b-1,a,b,b-1,a-1,a)
      else faces.push(b-1,b,a,b-1,a,a-1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(xyz,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  geo.setIndex(faces)
  geo.computeVertexNormals()
  return geo
}

// Revolve an ordered profile [axial coordinate, radius, optional texture V] about Z.
export function lathe(profile,n=64,reverse=false) {
  const geo=patch(n,profile.length-1,(u,v,i,j)=>{
    const [z,r,t=v]=profile[j]
    return [r*Math.cos(tau*u),r*Math.sin(tau*u),z,u,t]
  },reverse)
  // The UV seam duplicates two vertices. Match the normals for grazing reflections.
  const normals=geo.attributes.normal
  for(let a=0;a<normals.count;a+=n+1){
    const b=a+n, p=new T.Vector3().fromBufferAttribute(normals,a)
    p.add(new T.Vector3().fromBufferAttribute(normals,b)).normalize()
    normals.setXYZ(a,p.x,p.y,p.z)
    normals.setXYZ(b,p.x,p.y,p.z)
  }
  return geo
}

export function glow(parent,material,size,x=0,y=0,z=0,role) {
  const sprite=new T.Sprite(material)
  if(role)sprite.userData.airLight=role
  sprite.scale.set(size,size,1)
  sprite.position.set(x,y,z)
  parent.add(sprite)
  return sprite
}

export function strut(parent,material,a,b,r,tip=r,n=10) {
  const axis=new T.Vector3(...b).sub(new T.Vector3(...a))
  const part=mesh(parent,new T.CylinderGeometry(tip,r,axis.length(),n),material)
  part.position.set(...a).addScaledVector(axis,.5)
  part.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize())
  return part
}

// Bake fixed parts of one assembly into a single indexed draw per material.
// Movable child groups (engines, trucks and control surfaces) stay independent.
export function weld(parent) {
  const groups=new Map()
  for(const part of parent.children)if(part.isMesh){
    if(!groups.has(part.material))groups.set(part.material,[])
    groups.get(part.material).push(part)
  }
  for(const [material,parts] of groups){
    if(parts.length<2)continue
    const xyz=[],uv=[],normals=[],faces=[]
    const point=new T.Vector3(), normal=new T.Vector3(), normalMatrix=new T.Matrix3()
    for(const part of parts){
      part.updateMatrix()
      normalMatrix.getNormalMatrix(part.matrix)
      const {attributes,index}=part.geometry
      const first=xyz.length/3
      for(let i=0;i<attributes.position.count;i++){
        point.fromBufferAttribute(attributes.position,i).applyMatrix4(part.matrix)
        normal.fromBufferAttribute(attributes.normal,i).applyNormalMatrix(normalMatrix)
        xyz.push(point.x,point.y,point.z)
        normals.push(normal.x,normal.y,normal.z)
        uv.push(attributes.uv.getX(i),attributes.uv.getY(i))
      }
      const length=index?.count??attributes.position.count
      for(let i=0;i<length;i++)faces.push(first+(index?index.getX(i):i))
      parent.remove(part)
    }
    const geo=new T.BufferGeometry()
    for(const [name,data,n] of [['position',xyz,3],['normal',normals,3],['uv',uv,2]])
      geo.setAttribute(name,new T.Float32BufferAttribute(data,n))
    geo.setIndex(faces)
    mesh(parent,geo,material)
  }
  return parent
}
