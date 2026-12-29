// Measure the real dashboard in car coordinates and at the two teaching
// focal lengths. Store millimetres and material IDs for visual comparison.
import * as T from 'three'
import fs from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production,reviews,write} from './dirs.mjs'
import {buildStage} from '../src/scene/stage.js'
import {viewOf} from '../src/scene/cameras.js'
import {bay} from '../src/courses/bay.js'
const folder=process.env.ROUND||'10/before'
const load=async n=>{
  const b=fs.readFileSync(production+'/'+(process.env.LOD||'mobile')+'/'+n+'.glb')
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const c=bay(),stage=buildStage(await load('vehicles'),await load('garage'),c)
const f={...c.frames[475],x:0,y:0,z:0,yaw:0}
stage.setFrame(f)
const parts=[]
stage.hero.traverse(o=>{
  if(!o.isMesh||o.material.transparent)return
  const g=o.geometry.clone().applyMatrix4(o.matrixWorld)
  if(!g.boundingSphere)g.computeBoundingSphere()
  const p=g.attributes.position,idx=g.index?.array||Array.from({length:p.count},(_,i)=>i),keep=[]
  for(let i=0;i<idx.length;i+=3){
    const v=[idx[i],idx[i+1],idx[i+2]]
    if(v.every(j=>p.getZ(j)>-.91)||v.every(j=>p.getY(j)<.658)||v.every(j=>p.getZ(j)<-2.57))continue
    keep.push(...v)
  }
  if(keep.length){
    g.setIndex(keep)
    const obj=new T.Mesh(g,o.material)
    obj.name=o.name
    parts.push(obj)
  }
})
const caster=new T.Raycaster()
caster.far=1.62
const mm=p=>p?.toArray().map(e=>Math.round(e*1000))
const hit=()=>{
  const hits=caster.intersectObjects(parts,false)
  const h=hits[0]
  if(!h)return []
  return [h.object.name,...mm(h.point),mm(h.normal)]
}
const range=(a,b,k)=>Array.from({length:1+Math.trunc((b-a)/k)},(_,j)=>a+j*k)
const output={}
for(const key of ['wheel','driver','handle']){
  const shot=viewOf(f,key==='handle'?'wheel':key)
  const cam=new T.PerspectiveCamera(shot.fov,16/9,.015,55)
  cam.position.copy(shot.pos);cam.lookAt(shot.at)
  cam.updateMatrixWorld()
  const grid={}
  const xx=key==='handle'?range(20,110,5):key==='wheel'?range(70,350,20):range(118,430,24)
  const yy=key==='handle'?range(346,450,5):key==='wheel'?range(30,272,18):range(224,451,15)
  for(const y of yy){
    const row=grid[y]={}
    for(const x of xx){
      caster.setFromCamera(new T.Vector2(x/504-1,1-y/283.5),cam)
      row[x]=hit()
    }
  }
  output[key]=grid
}
const sections={}
for(const x of [...range(-765,-465,15),...range(-100,220,20)]){
  const r=sections[x]={}
  for(const z of range(-2250,-1750,20)){
    caster.set(new T.Vector3(x*.001,1.089,z*.001),new T.Vector3(0,-1,0))
    r[z]=hit()
  }
}
output.sections=sections
const faces={}
for(const x of [...range(-690,-510,10),...range(-120,190,10)]){
  const r=faces[x]={}
  for(const y of range(810,1010,10)){
    caster.set(new T.Vector3(x*.001,y*.001,-1.737),new T.Vector3(0,0,-1))
    r[y]=hit()
  }
}
output.faces=faces
const door={}
for(const z of range(-1800,-1000,25)){
  const row=door[z]={}
  for(const y of range(610,1110,10)){
    caster.set(new T.Vector3(.45,y*.001,z*.001),new T.Vector3(1,0,0))
    row[y]=hit()
  }
}
output.door=door
write(reviews+'/'+folder+'/samples.json',JSON.stringify(output))
console.log(folder,parts.length,'intersected material groups')
