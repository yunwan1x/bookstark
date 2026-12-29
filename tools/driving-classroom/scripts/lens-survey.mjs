// Reproject the WebGL closeup back into metres before touching its materials.
// The clip-space test is separate from the physical outgoing rays.
import * as T from 'three'
import fs from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {production,reviews,write} from './dirs.mjs'
import {buildStage} from '../src/scene/stage.js'
import {viewOf} from '../src/scene/cameras.js'
import {bay} from '../src/courses/bay.js'
import {mirror,lensPoint,aperture} from '../src/model/optics.js'
const folder=process.env.ROUND||'12/before',level=process.env.LOD||'mobile'
const load=async n=>{
  const b=fs.readFileSync(production+'/'+(n==='vehicles'?level:'mobile')+'/'+n+'.glb')
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const c=bay(),stage=buildStage(await load('vehicles'),await load('garage'),c)
stage.root.updateMatrixWorld(true)
const points=[],surface=new Set(),ray=new T.Raycaster(),records=[]
const round=p=>p.toArray().map(n=>+n.toFixed(5))
const chain=o=>o?(chain(o.parent)+'/'+o.name):''
const panels=stage.far.getObjectByName('Parked_rear2')
panels.traverse(o=>{if(o.isMesh)console.log(o.name,o.geometry.index?.count/3)})
const f=c.frames[424]
stage.setFrame(f)
const shot=viewOf(f,'right')
const camera=new T.PerspectiveCamera(shot.fov,1009/568,.095,65)
camera.position.copy(shot.pos);camera.lookAt(shot.at);camera.updateMatrixWorld()
for(const [x,y] of [[950,595],[880,553],[916,435],[975,298],[302,472],[843,504],[851,498],[872,504],[877,548],[924,537],[936,403],[936,401],[924,434],...[831,878,922,960,992].flatMap(x=>Array.from({length:16},(_,j)=>[x,131+j*25]))]){
  ray.setFromCamera(new T.Vector2(2*x/1009-1,1-2*y/568),camera)
  const hit=ray.intersectObjects(stage.root.children).find(h=>!h.object.material.transparent)
  if(!hit)continue
  const o=hit.object
  points.push({x,y,name:chain(o),d:+hit.distance.toFixed(4),local:round(o.worldToLocal(hit.point)),normal:round(hit.normal||hit.face.normal),face:hit.faceIndex})
  surface.add(chain(o))
}
console.log(points.slice(0,4),surface)
stage.setFrame({...f,x:0,y:0,z:0,yaw:0})
for(const side of ['right','left']){
  const arm=stage.hero.getObjectByName('Arm_'+side)
  for(const mirrorPitch of [-5,0,5])for(const mirrorYaw of [-6,0,6]){
    const g=mirror(side,{mirrorYaw,mirrorPitch})
    let count=0,outbound=0,inbound=0
    const ex=[]
    for(let i=0;i<=60;i++)for(let j=0;j<=36;j++){
      if(!aperture(g,i/60,j/36))continue
      const {p,ray:d}=lensPoint(g,i/60,j/36)
      count++
      ray.set(p,d)
      if(ray.intersectObject(arm,true).length){outbound++;if(ex.length<3)ex.push([i/60,j/36])}
      ray.set(p,g.eye.clone().sub(p).normalize())
      if(ray.intersectObject(arm,true).length)inbound++
    }
    records.push({side,mirrorPitch,mirrorYaw,count,outbound,inbound,ex})
  }
}
console.log('real arm occlusion',records.filter(r=>r.inbound||r.outbound))
write(reviews+'/'+folder+'/survey-'+level+'.json',JSON.stringify({points,records},null,2))
