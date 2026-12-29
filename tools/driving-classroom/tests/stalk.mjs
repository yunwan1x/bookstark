// Confirm actual triangle contact at both ends of each outboard stalk.
// Boxes only reject disjoint pairs. A positive result needs an edge
// segment passing through a nontransparent panel or the mirror cap.
import {Vector3 as V, Box3, Ray} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {buildStage} from '../src/scene/stage.js'
import {vehiclePack,production} from '../scripts/dirs.mjs'
import {bay} from '../src/courses/bay.js'

async function model(file){
  const b=readFileSync(production+file)
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const stage=buildStage(await model('/'+vehiclePack+'/vehicles.glb'),await model('/mobile/garage.glb'),bay())
function faces(root,bounds){
  const list=[]
  root.traverse(n=>{
    if(!n.isMesh||n.material.transparent)return
    const {index,attributes:{position}}=n.geometry
    const p=i=>new V().fromBufferAttribute(position,index?index.getX(i):i).applyMatrix4(n.matrixWorld)
    for(let j=0;j<(index?.count??position.count);j+=3){
      const tri=[p(j),p(j+1),p(j+2)],box=new Box3().setFromPoints(tri)
      if(!bounds||bounds.intersectsBox(box))list.push({tri,box,id:n.name})
    }
  })
  return list
}
function intersections(left,right){
  const byMesh={},ray=new Ray(),span=new Box3(),p=new V()
  function inside(t,u,id){
    for(let j=0;j<3;j++){
      ray.origin.copy(t[j])
      const length=ray.direction.subVectors(t[(j+1)%3],t[j]).length()
      if(length<1e-6)continue
      ray.direction.normalize()
      if(!ray.intersectTriangle(...u,false,p))continue
      const d=p.distanceTo(ray.origin)
      if(d<1e-7||d>length-1e-7)continue
      byMesh[id]=(byMesh[id]||0)+1;span.expandByPoint(p)
    }
  }
  for(const a of left)for(const b of right){
    if(!a.box.intersectsBox(b.box))continue
    inside(a.tri,b.tri,b.id);inside(b.tri,a.tri,b.id)
  }
  return {byMesh,mm:span.getSize(new V()).toArray().map(v=>Math.round(1000*v))}
}
stage.hero.position.set(0,0,0);stage.hero.rotation.set(0,0,0);stage.hero.updateMatrixWorld(true)
for(const id of ['left','right']){
  const arm=stage.hero.getObjectByName('Arm_'+id)
  if(process.env.ORIGINAL)arm.position.set(0,0,0)
  arm.updateMatrixWorld(true)
  const bounds=new Box3().setFromObject(arm,true)
  const edges=faces(arm)
  for(const label of ['Body','Casing_'+id]){
    const j=intersections(edges,faces(stage.hero.getObjectByName(label),bounds))
    console.log(id,label,JSON.stringify(j))
    assert.ok(Math.max(...j.mm)>5,'No secure joint found at '+label)
  }
}
