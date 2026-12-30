import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {Box3,Vector3,Raycaster,DoubleSide} from 'three'
import {readFileSync} from 'node:fs'
import {exitBay} from '../src/courses/exit.js'
import {lensProjection} from '../src/scene/lens-pick.js'
import {mirror,reflectedGoal} from '../src/model/optics.js'
import {buildStage} from '../src/scene/stage.js'
import {local,inverse} from '../src/model/vehicle.js'
async function model(file){
  const b=readFileSync('assets/'+file+'.glb')
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const c=exitBay()
const stage=buildStage(await model('vehicles'),await model('garage'),c)
stage.root.updateMatrixWorld(true)
const east=stage.localObjects.get('east'),o=c.objects.find(q=>q.id==='east')
const g=mirror('right'),projection=lensProjection('right',{},g)
const fmt=ar=>ar.map(v=>v.toFixed(4)).join(',')
east.traverse(m=>{
  if(!m.isMesh||m.name==='ParkedTire')return
  const b=new Box3().setFromObject(m)
  console.log(m.name,fmt(b.min.toArray()),fmt(b.max.toArray()))
  m.material.side=DoubleSide
})
const at=c.frames[c.study.preferred]
const ray=new Raycaster()
for(const y of [.59,.62,.65,.68,.71,.74]){
 const pts=[]
 for(const x of [-.77,-.72,-.67,-.62,-.57,-.52,-.47,-.42,-.37]){
  const start=local(o,x,-4,y)
  const v=new Vector3(...local(o,x,-2,y)).sub(new Vector3(...start)).normalize()
  ray.set(new Vector3(...start),v)
  const hits=ray.intersectObject(east,true)
  const first=hits[0]
  if(!first)continue
  const p=first.point.toArray()
  const point=reflectedGoal(c,at,g,{point:p,object:'east'})
  const uv=point&&projection.project(point.p)
  pts.push([x,(first.distance-4).toFixed(3),first.object.name.split('_').at(-1),uv?fmt([uv.x,uv.y]):'x'].join('/'))
 }
 console.log(y,pts.join('  '))
}
if(c.goal.id==='exit.lamp'){
 const from=c.frames[c.study.preferred],mark=reflectedGoal(c,from,g)
 let errors=[],ids={}
 for(let i=390;i<=465;i++){
   const f=c.frames[i],label=reflectedGoal(c,f,g)
   if(!label)continue
   const start=label.world,point=new Vector3(...c.goal.point)
   ray.set(start,point.clone().sub(start).normalize())
   const first=ray.intersectObject(east,true)[0]
   if(!first)throw Error('missed '+i)
   ids[first.object.name]=(ids[first.object.name]||0)+1
   errors.push(point.distanceTo(first.point)*1000)
 }
 console.log('rays',ids,fmt([mark.u,mark.v]),'max offset mm',Math.max(...errors))
}
