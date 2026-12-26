import * as T from 'three'
import {cityBus} from './bus.js'
const basic=new T.MeshLambertMaterial({vertexColors:true})
// Each ring is [height, half width, half depth, centre z, shade]. A power
// below one gives the rounded rectangular sections used in a saddle or boot.
export function profile(rings,n=10,round=1){
 const vs=[],idx=[],tones=[]
 const shape=v=>Math.sign(v)*Math.abs(v)**round
 for(const [i,[y,x,z,origin=0,tone=1]] of rings.entries())for(let j=0;j<n;j++){
   const a=2*Math.PI*j/n
   vs.push(x*shape(Math.sin(a)),y,origin+z*shape(Math.cos(a)))
   tones.push(tone,tone,tone)
   if(i){
     const k=i*n+j,l=i*n+(j+1)%n
     idx.push(k-n,l-n,k,l-n,l,k)
   }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
 g.setAttribute('color',new T.Float32BufferAttribute(tones,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
export function kit(finish){
 let pos=[],rgb=[],norm=[],idx=[]
 const uv=[],coats=[]
 function add(g,tint,x,y,z,yaw=0,pitch=0,roll=0){
  if(yaw)g.rotateY(yaw);if(pitch)g.rotateX(pitch);if(roll)g.rotateZ(roll)
  g.translate(x,y,z)
  const n=pos.length/3
  pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array)
  const col=new T.Color(tint).toArray(),tone=g.attributes.color
  if(finish){
    const coat=finish(tint),print=g.userData.print&&g.attributes.uv
    for(let i=0;i<g.attributes.position.count;i++){
      coats.push(coat)
      if(print)uv.push(print.getX(i),print.getY(i))
      else uv.push(-1,-1)
    }
  }
  for(let i=0;i<g.attributes.position.count;i++){
    if(tone)rgb.push(col[0]*tone.getX(i),col[1]*tone.getY(i),col[2]*tone.getZ(i))
    else rgb.push(...col)
  }
  if(g.index)for(let i of g.index.array)idx.push(i+n)
  else for(let i=0;i<g.attributes.position.count;i++)idx.push(n+i)
  g.dispose()
 }
 const box=(x,y,z,w,h,l,color,yaw,pitch,roll)=>add(new T.BoxGeometry(w,h,l),color,x,y,z,yaw,pitch,roll)
 function egg(x,y,z,w,h,l,color,yaw,pitch,roll){
  const r=Math.max(w,h,l),n=r<.036?6:r<.095?8:10
  add(new T.SphereGeometry(1,n,n-2).scale(w,h,l),color,x,y,z,yaw,pitch,roll)
 }
 const cyl=(x,y,z,r,t,h,color,yaw,pitch,roll)=>add(new T.CylinderGeometry(r,t,h,14),color,x,y,z,yaw,pitch,roll)
 function tube(a,b,r,color,n=6,end=r){
   const from=new T.Vector3(...a),span=new T.Vector3(...b).sub(from)
   const mid=from.addScaledVector(span,.5)
   const g=new T.CylinderGeometry(end,r,span.length(),n,1,true)
   g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),span.normalize()))
   add(g,color,mid.x,mid.y,mid.z)
 }
 function geometry(){
  const g=new T.BufferGeometry()
  for(let [k,t] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(k,new T.Float32BufferAttribute(t,3))
  if(finish){
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setAttribute('coat',new T.Float32BufferAttribute(coats,1))
  }
  g.setIndex(idx)
  return g
 }
 function mesh(){
  const m=new T.Mesh(geometry(),basic);m.castShadow=true;m.receiveShadow=true;return m
 }
 return {add,box,egg,cyl,tube,mesh,geometry,profile}
}
export function bus(number,photo,id=0,upholstery,polymer){return cityBus(kit,number,photo,id,upholstery,polymer)}
