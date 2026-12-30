import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildStage} from '../src/scene/stage.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {encounter,traffic} from '../src/courses/encounter.js'
import {mirror,reflectedGoal,goalRay} from '../src/model/optics.js'
import {lensProjection,lensPick} from '../src/scene/lens-pick.js'
import {cars,local} from '../src/model/vehicle.js'
import {align} from '../src/model/drive.js'
const b=encounter()
const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
const stage=buildStage(scene,null,b)
b.outdoor.build({group:stage.garage,stage,maps:{},uniforms:{}})
stage.root.updateMatrixWorld(true)
const actor=stage.localObjects.get('incoming')
const meshes=[]
actor.traverse(o=>{if(o.isMesh&&!o.material.transparent)meshes.push(o)})
test('rendered traffic and its four rolling wheels follow the same road station in reverse seeks',()=>{
  const c=cars.golf
  for(const i of [1231,287,182,808,498,65,11,25,399,508,0]){
    const f=b.frames[i],p=f.traffic[0]
    stage.setFrame(f)
    assert.ok(Math.abs(p.z-(-12.56+i/30*1.56))<1e-7)
    const center=actor.getWorldPosition(new T.Vector3())
    assert.ok(center.distanceTo(new T.Vector3(p.x,0,p.z))<1e-9)
    for(let j=0;j<4;j++){
      const w=actor.getObjectByName('Upright'+j)
      const roll=actor.getObjectByName('Spin'+j)
      const position=w.getWorldPosition(new T.Vector3())
      const offset=local(p,(j%2-.5)*(j<2?c.tf:c.tr),(c.wb+c.front-c.rear)*.5-(j<2?c.wb:0),c.radius)
      assert.ok(position.distanceTo(new T.Vector3(...offset))<1e-8)
      assert.ok(Math.abs(roll.rotation.x*c.radius-p.travel*(j%2?-1:1))<1e-9)
    }
  }
})
test('point, mirror reflection and first physical surface hit correspond to one rear lamp',()=>{
  let error=0,seen=[]
  const side=b.study.view
  const g=guardedGlass(stage,mirror(side,b.glass),true)
  const optics=lensProjection(side,b.glass,g)
  for(const f of b.frames){
    const hit=reflectedGoal(b,f,g)
    if(!hit)continue
    seen.push(f.i)
    if(f.i<b.study.lookRange[0]||f.i>b.study.lookRange[1])continue
    stage.setFrame(f)
    const dest=new T.Vector3(...b.goal.point(f))
    assert.equal(reflectedGoal(b,f,mirror('right',b.glass)),null)
    assert.ok(goalRay(b,f,hit.p,hit.ray))
    const {mark,canPick}=lensPick(b,f,g,optics)
    assert.ok(mark.visible&&canPick(mark.x,mark.y))
    const caster=new T.Raycaster(hit.world,dest.clone().sub(hit.world).normalize(),0,30)
    const pick=caster.intersectObjects(meshes,false)[0]
    assert.ok(pick,'missing mesh '+f.i)
    assert.match(pick.object.name,/Tail/,'actual surface at '+f.i+' is '+pick.object.name)
    error=Math.max(error,pick.point.distanceTo(dest))
  }
  console.log('visible range',seen[0],seen.at(-1),'frames',seen.length,'max. physical aim offset in mm',error*1000)
  assert.ok(error<.006)
  assert.ok(seen.includes(b.study.preferred))
})
test('the waiting time changes clearance with oncoming traffic, rather than the steering law',()=>{
  const early=encounter({variant:1}),short=encounter({variant:2})
  assert.ok(!b.contact&&!short.contact)
  assert.equal(early.contact.id,'incoming')
  assert.equal(early.contact.i,365)
  assert.ok(b.min.incoming.d>.77&&short.min.incoming.d<.57)
  assert.ok(b.min.parked.d>.58&&b.min.edge.d>.28)
  assert.ok(early.min.incoming.d<1e-6)
  const i=early.contact.i,f=early.frames[i]
  assert.ok(f.traffic[0].z<=traffic(i/30)[0].z&&f.traffic[0].z>traffic((i-1)/30)[0].z)
  assert.ok(early.frames.slice(i).every(a=>a.x===f.x&&a.traffic[0].z===f.traffic[0].z&&a.speed===0))
  assert.equal(align(b,early,i,'time'),i)
  for(const v of [early,short]){
    for(const [name,j] of Object.entries(b.eventIndex))assert.equal(align(b,v,j,'event'),v.eventIndex[name])
    for(const b0 of b.frames){
      const other=v.frames[align(b,v,b0.i,'distance')]
      if(other.contact)continue
      assert.ok(Math.hypot(other.x-b0.x,other.z-b0.z)<.02)
    }
  }
  for(const [v,j] of [[b,0],[early,1],[short,2]]){
    assert.equal(v.variant,j)
    const last=v.frames[v.eventIndex.wait]
    for(const p of v.frames.slice(v.eventIndex.wait,v.eventIndex.turn)){
      assert.equal(p.x,last.x);assert.equal(p.z,last.z)
      assert.equal(p.wheel,0)
    }
  }
})


test('mirrors use a constant trim, flashers lead steering and finish before parking',()=>{
  const arrows=stage.hero.getObjectByName('Indicators')
  const g=guardedGlass(stage,mirror('left',b.glass),true)
  for(let i=486;i<579;i++)assert.ok(reflectedGoal(b,b.frames[i],g),'rear lamp was clipped at '+i)
  let count=0
  for(const f of b.frames){
    if(f.t>b.events.find(e=>e.id==='stop').t)assert.equal(f.signal,0)
    if(f.flash){
      assert.equal(f.signal,f.flash)
      count++
    }
    if(!(f.i%13)){
      stage.setFrame(f)
      assert.equal(arrows.children[0].visible,f.flash===-1)
      assert.equal(arrows.children[1].visible,f.flash===1)
    }
  }
  assert.ok(count>280)
  assert.equal(b.frames[b.eventIndex.turn-90].signal,-1)
  assert.equal(b.frames[b.eventIndex.merge-90].signal,1)
  const {i}=b.min.parked
  assert.ok(i<=b.eventIndex.merge)
  const car=b.objects[0],s=b.frames[b.eventIndex.merge]
  assert.ok(s.z+b.car.rear<car.z-(cars.b17.wb+cars.b17.front+cars.b17.rear)/2-.8)
})
