import * as T from 'three'
import {cityBus} from './bus.js'
const basic=new T.MeshLambertMaterial({vertexColors:true})
export function kit(){
 let pos=[],rgb=[],norm=[],idx=[]
 function add(g,tint,x,y,z,yaw=0,pitch=0,roll=0){
  if(yaw)g.rotateY(yaw);if(pitch)g.rotateX(pitch);if(roll)g.rotateZ(roll)
  g.translate(x,y,z)
  const n=pos.length/3
  pos.push(...g.attributes.position.array);norm.push(...g.attributes.normal.array)
  const col=new T.Color(tint).toArray()
  for(let i=0;i<g.attributes.position.count;i++)rgb.push(...col)
  if(g.index)for(let i of g.index.array)idx.push(i+n)
  else for(let i=0;i<g.attributes.position.count;i++)idx.push(n+i)
  g.dispose()
 }
 const box=(x,y,z,w,h,l,color,yaw,pitch,roll)=>add(new T.BoxGeometry(w,h,l),color,x,y,z,yaw,pitch,roll)
 const egg=(x,y,z,w,h,l,color,yaw,pitch,roll)=>add(new T.SphereGeometry(1,10,8).scale(w,h,l),color,x,y,z,yaw,pitch,roll)
 const cyl=(x,y,z,r,t,h,color,yaw,pitch,roll)=>add(new T.CylinderGeometry(r,t,h,14),color,x,y,z,yaw,pitch,roll)
 function geometry(){
  const g=new T.BufferGeometry()
  for(let [k,t] of [['position',pos],['normal',norm],['color',rgb]])g.setAttribute(k,new T.Float32BufferAttribute(t,3))
  g.setIndex(idx)
  return g
 }
 function mesh(){
  const m=new T.Mesh(geometry(),basic);m.castShadow=true;m.receiveShadow=true;return m
 }
 return {add,box,egg,cyl,mesh,geometry}
}
export function bus(number,photo,id=0){return cityBus(kit,number,photo,id)}
