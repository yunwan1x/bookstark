// Audit both halves of the ray reaching the eye on the actual moving
// glass. This independent path uses GLB triangles including lip, backing,
// arm and A pillar. The cone of possible rays bounds the work per sample.
import * as T from 'three'
import fs from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production} from '../scripts/dirs.mjs'
import {buildStage,adjustGlass} from '../src/scene/stage.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {bay} from '../src/courses/bay.js'
const lod=process.env.LOD||'mobile'
const get=async key=>{
  const a=fs.readFileSync(production+'/'+(key==='garage'&&lod.startsWith('mobile-')?'mobile':lod)+'/'+key+'.glb')
  return (await new GLTFLoader().parseAsync(a.buffer.slice(a.byteOffset,a.byteOffset+a.byteLength),'')).scene
}
const b=bay()
const stage=buildStage(await get('vehicles'),await get('garage'),b)
const vec=(...v)=>new T.Vector3(...v)
stage.hero.position.set(0,0,0);stage.hero.rotation.set(0,0,0)
stage.root.updateMatrixWorld(true)
const check=[]
for(const parent of stage.hero.children){
  if(!['Mount_right','Cabin','Arm_right','Controls','Body'].includes(parent.name))continue
  parent.traverse(o=>{
    if(!o.isMesh||o.material.transparent||o.name.startsWith('MirrorSurface'))return
    if(o.name.startsWith('Casing_right_')||['Carrier_right_Grille','Carrier_right_Black'].includes(o.name)||parent.name==='Arm_right'||parent.name==='Mount_right')
      check.push(o)
    else if(process.env.DEEP){
      // Remove triangles too far from the eye <-> right mirror cone.
      const geo=o.geometry,p=geo.attributes.position,idx=geo.index?.array||Array.from({length:p.count},(_,i)=>i)
      const keep=[]
      for(let i=0;i<idx.length;i+=3){
        const t=[idx[i],idx[i+1],idx[i+2]].map(j=>vec().fromBufferAttribute(p,j).applyMatrix4(o.matrixWorld))
        const outside=fn=>t.every(fn)
        if(outside(a=>a.y<.982)||outside(a=>a.y>1.29)||outside(a=>a.x<-.46)||outside(a=>a.z>-.85)||
          outside(a=>a.x*.52+a.z>-.953)||outside(a=>a.x*.52+a.z< -1.74))continue
        for(const a of t)keep.push(a.x,a.y,a.z)
      }
      if(!keep.length)return
      const clipped=new T.BufferGeometry()
      clipped.setAttribute('position',new T.Float32BufferAttribute(keep,3))
      const m=new T.Mesh(clipped,o.material)
      m.name=o.name
      check.push(m)
    }
  })
}
const caster=new T.Raycaster()
function blocker(start,dir,distance){
  caster.set(start,dir);caster.near=.00018;caster.far=distance-.00018
  return caster.intersectObjects(check,false)[0]?.object.name
}
const scenarios=[{}]
for(const mirrorYaw of [-6,0,6])for(const mirrorPitch of [-5,0,5]){
  for(const changes of [{},{eyeY:-.06,eyeX:.07,eyeZ:-.07},{eyeY:.08,eyeX:-.07,eyeZ:.08}]){
    if(!mirrorYaw&&!mirrorPitch&&!changes.eyeY)continue
    scenarios.push({mirrorYaw,mirrorPitch,...changes})
  }
}
let seen=0,bad=0
const all=[]
for(const opts of scenarios){
  const g=mirror('right',opts)
  adjustGlass(stage.mounts.right,'right',g.orientation)
  if(!process.env.IDEAL)guardedGlass(stage,g)
  const errors={},valid=[]
  for(let j=143;j<=783;j+=Number(process.env.STRIDE||3)){
    const point=reflectedGoal(b,b.frames[j],g)
    if(!point)continue
    const incoming=point.p.clone().sub(g.eye)
    const obstruction=blocker(g.eye,incoming.clone().normalize(),incoming.length())||blocker(point.p,point.ray,.24)
    if(obstruction){
      const group=errors[obstruction]??=[]
      group.push({j,u:point.u,v:point.v,reason:obstruction})
      bad++
    }else valid.push(j)
    seen++
  }
  all.push({opts,count:valid.length,first:valid[0],last:valid.at(-1),errors})
}
console.log(JSON.stringify({lod,seen,bad,all},null,2))
console.error(lod,seen,bad,Object.fromEntries([...new Set(all.flatMap(a=>Object.keys(a.errors)))].map(k=>[k,all.reduce((n,a)=>n+(a.errors[k]?.length||0),0)])))
