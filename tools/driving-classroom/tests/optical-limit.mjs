// Inspect the actual triangles at the mechanical limits of the adjustable
// right mirror. Rays and contact names are independently collected with
// Three's mesh raycaster, in the vehicle frame.
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {bay} from '../src/courses/bay.js'
import {buildStage,adjustGlass} from '../src/scene/stage.js'
import {mirror,lensPoint} from '../src/model/optics.js'
import {viewOf} from '../src/scene/cameras.js'
import {opening,angles} from '../src/scene/mirror-opening.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {vehiclePack,production,reviews} from '../scripts/dirs.mjs'

async function model(file){
  const b=readFileSync(production+file)
  return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene
}
const stage=buildStage(await model('/'+vehiclePack+'/vehicles.glb'),await model('/mobile/garage.glb'),bay())
const cfg={mirrorYaw:-6}
const side='right'
const g=guardedGlass(stage,mirror(side,cfg),true),table=opening(g)
const mount=stage.mounts[side].clone(),arm=stage.hero.getObjectByName('Arm_'+side).clone()
adjustGlass(mount,side,g.orientation)
const shell=[]
for(const o of [mount,arm]){
  o.updateMatrixWorld(true)
  o.traverse(n=>{if(n.isMesh&&!n.material.transparent&&!n.name.startsWith('MirrorSurface_'))shell.push(n)})
}
const surface=mount.getObjectByName('MirrorSurface_right')
const d=viewOf({x:0,y:0,z:0,yaw:0},side,cfg)
const cam=new PerspectiveCamera(d.fov,16/9,.095,65)
cam.position.copy(d.pos);cam.lookAt(d.at);cam.updateMatrixWorld(true)
const caster=new Raycaster()
const at=i=>(256*table[(i%angles)*2]+table[(i%angles)*2+1])/65535
function trace(x,y){
  const u=(x+.5-34.546875)/1009.203125,v=(y+.5-74)/567.671875
  caster.near=.095;caster.far=65
  caster.setFromCamera(new Vector2(2*u-1,1-2*v),cam)
  const exact=caster.intersectObject(surface,false)[0]
  if(!exact)return {first:'outside'}
  const xy=exact.uv
  const {p,ray}=lensPoint(g,xy.x,1-xy.y)
  const angle=(Math.atan2(xy.y-.5,xy.x-.5)/(2*Math.PI)+1)*angles,k=Math.floor(angle)
  const limit=at(k)+(angle-k)*(at(k+1)-at(k))
  const clipped=Math.hypot(xy.x-.5,xy.y-.5)>limit
  const name=hit=>hit.object.parent.name+'/'+hit.object.name+'/'+hit.object.material.name
  caster.near=1e-6
  caster.far=g.eye.distanceTo(p)-1e-6
  caster.set(g.eye,p.clone().sub(g.eye).normalize())
  const direct=caster.intersectObjects(shell,false)[0]
  caster.far=.24;caster.set(p,ray)
  const outgoing=caster.intersectObjects(shell,false)[0]
  const block=direct||outgoing
  return {first:direct?'direct '+name(direct):outgoing?'reflected '+name(outgoing):'clear',
    clipped,agrees:g.clear(p,ray)===!block,delta:Math.round((Math.hypot(xy.x-.5,xy.y-.5)-limit)*1e4)/1e4,
    uv:[xy.x,xy.y],mm:block?Math.round(block.distance*1000):null}
}
const rows=[]
for(const [x,y] of [[276,505],[271,528],[286,534],[300,537],[792,296],[802,333],[806,364]]){
  console.log(x,y,trace(x,y).first)
}
for(const y of [270,285,297,310,325,340,365,380,395,420,450,480,492,514,530,542]){
 const out={y,hits:[]}
 let name=''
 for(const x of [...Array.from({length:85},(_,i)=>i+240),...Array.from({length:73},(_,i)=>i+770)]){
   const h=trace(x,y)
   const text=h.first+(h.clipped?' -':' +')
   if(text!==name){out.hits.push({x,h});name=text}
 }
 rows.push(out)
}
const dir=reviews+'/'+(process.env.ROUND||'17/before')
mkdirSync(dir,{recursive:true})
writeFileSync(dir+'/rays.json',JSON.stringify(rows,null,2))
const armHits=rows.flatMap(r=>r.hits).filter(s=>s.h.first.includes('Arm_')).length
const pinholes=rows.filter(r=>r.hits.some(s=>s.x>770&&s.h.first==='clear')).map(r=>r.y)
console.log('Limit',JSON.stringify({armHits,pinholes}))
assert.equal(armHits,0)
assert.deepEqual(pinholes,[])
for(const {hits} of rows)for(const {h} of hits)if(h.first!=='outside')assert.ok(h.agrees)
