import {PerspectiveCamera,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production,write} from './dirs.mjs'
import fs from 'node:fs'
import {bay} from '../src/courses/bay.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {buildStage} from '../src/scene/stage.js'
import {viewOf,shotFor,fixedShots} from '../src/scene/cameras.js'
import {mirror,mirrors,reflectedGoal} from '../src/model/optics.js'
import {FPS} from '../src/model/vehicle.js'
import {save} from './scene/kit.mjs'
const c=bay()
const base=production+'/master'
const slug=process.argv[2]||c.id
if(!/^[a-z][a-z0-9-]{0,47}$/.test(slug))throw Error('Supply one take name without a path')
const dir=production+'/'+slug
const load=async n=>{
 const b=fs.readFileSync(base+'/'+n+'.glb')
 return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
if(process.env.FRESH_TAKE==='1'&&fs.existsSync(dir+'/shot.glb'))throw Error('This take already has a scene')
const stage=buildStage(await load('vehicles'),await load('garage'),c)
await save(stage.root,dir+'/shot.glb')
const source=[]
const camera=new PerspectiveCamera(60,16/9,.01,92)
const projection=(d,p)=>{
  camera.position.fromArray(d.pos);camera.fov=d.fov
  camera.lookAt(new Vector3(...d.at))
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  const q=p.clone().project(camera)
  return [(q.x+1)/2,(1-q.y)/2]
}
const surfaces=Object.fromEntries(mirrors.map(k=>[k,guardedGlass(stage,mirror(k))]))
const glass=Object.fromEntries(mirrors.map(key=>{
  const {center,n,right,up,w,h,r,eye}=mirror(key)
  return [key,{center:center.toArray(),normal:n.toArray(),tangent:right.toArray(),up:up.toArray(),w,h,r,eye:eye.toArray()}]
}))
for(const f of c.frames){
  stage.setFrame(f)
  const transforms={}
  for(const n of stage.animated)transforms[n.name]=[n.position.toArray(),n.quaternion.toArray(),n.scale.toArray()]
  const cameras={}
  for(const key of [...fixedShots,'left','center','intro','backup','end','quarter']){
    const v=viewOf(f,key)
    cameras[key]={...v,pos:v.pos.toArray(),at:v.at.toArray()}
  }
  const vis={}
  for(const k of mirrors){
    const hit=reflectedGoal(c,f,surfaces[k])
    vis[k]=hit?{uv:[hit.u,hit.v],p:hit.world.toArray(),crop:projection(cameras[k],hit.world),
      driver:projection(cameras.driver,hit.world)}:null
  }
  source.push({...f,transforms,vis,shot:shotFor(f),event:c.events.findLast(e=>c.eventIndex[e.id]<=f.i).id,cameras})
}
write(dir+'/frames.json',JSON.stringify({fps:FPS,course:c.id,car:c.car,events:c.events,goal:c.goal,glass,frames:source},
  (k,v)=>typeof v==='number'?Math.round(v*1e7)/1e7:v))
console.log(source.length+' frames',stage.animated.length+' tracks')
