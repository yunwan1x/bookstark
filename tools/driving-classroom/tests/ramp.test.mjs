import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildStage} from '../src/scene/stage.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {ramp} from '../src/courses/ramp.js'
import {local,inverse,tyres} from '../src/model/vehicle.js'
import {mirror,eyeAt,reflectedGoal,goalRay} from '../src/model/optics.js'
import {grazingSlope} from '../src/model/cowl.js'
import {viewOf} from '../src/scene/cameras.js'
const b=ramp(),car=b.car,road=b.outdoor.grade
const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
const stage=buildStage(scene,null,b)
const world=b.outdoor.build({group:stage.garage,stage,maps:{},uniforms:{}})
stage.root.updateMatrixWorld(true)
const caster=new T.Raycaster()
function firstHit(origin,target,objects){
  const q=target.clone().sub(origin)
  caster.set(origin,q.clone().normalize())
  caster.near=.0001;caster.far=q.length()+.001
  return caster.intersectObjects(objects,false)[0]
}
test('chassis, rolling and actual street mesh share four contact patches',()=>{
  const roadMesh=stage.garage.getObjectByName('Street_ascent')
  let error=0
  for(const f of b.frames){
    stage.setFrame(f)
    assert.equal(f.wheel,0)
    assert.equal(Math.abs(f.roll[0]-f.roll[1]),0)
    for(const [j,point] of tyres(f,car).entries()){
      const center=stage.wheels[j].root.getWorldPosition(new T.Vector3())
      const foot=new T.Vector3(...point)
      assert.ok(Math.abs(center.distanceTo(foot)-car.radius)<1e-11)
      assert.ok(Math.abs(foot.y-road.height(foot.z))<1e-10)
      const cam=viewOf(f,'driver')
      const e=inverse(f,cam.pos.toArray())
      assert.ok(eyeAt().distanceTo(new T.Vector3(...e))<1e-9)
      if(f.i%3===0){
        const hit=firstHit(center,foot,[roadMesh,stage.garage.getObjectByName('Street_asphalt')])
        assert.ok(hit,'missing road at '+f.i)
        error=Math.max(error,hit.point.distanceTo(foot))
      }
    }
  }
  console.log('maximum per-tyre tessellation error (mm)',error*1e3)
  assert.ok(error<.00028)
  const f=b.frames[b.study.pause.frame]
  assert.ok(f.contacts[0][2]<0&&f.contacts[2][2]>0)
  world.update(f)
})
test('mirror, occlusion and click agree on the wall sign across the director shot',()=>{
  const g=guardedGlass(stage,mirror(),true)
  const target=new T.Vector3(...b.goal.point)
  let maximum=0
  const meshes=[]
  stage.garage.traverse(o=>{if(o.isMesh&&o!==stage.gradeCut)meshes.push(o)})
  for(let i=b.study.lookRange[0];i<=b.study.lookRange[1];i++){
    const f=b.frames[i],hit=reflectedGoal(b,f,g)
    assert.ok(hit&&goalRay(b,f,hit.p,hit.ray),'reflection at '+i)
    const touch=firstHit(hit.world,target,meshes)
    assert.ok(touch,'empty ray '+i)
    maximum=Math.max(maximum,touch.point.distanceTo(target))
    assert.equal(reflectedGoal(b,f,mirror('left')),null)
  }
  console.log('wall plaque ray discrepancy (mm)',maximum*1e3)
  assert.ok(maximum<.00001)
})
test('computed white-line visibility agrees with actual cockpit and roadway triangles',()=>{
  const shapes=[]
  stage.hero.traverseVisible(o=>{
    if(!o.isMesh||o.material.transparent||o.name.startsWith('MirrorSurface'))return
    o.material.side=T.DoubleSide
    shapes.push(o)
  })
  shapes.push(stage.garage.getObjectByName('Street_ascent'))
  const thresholds=[]
  for(const eyeY of [-.06,0,.08]){
    const eye=eyeAt({eyeY}).toArray()
    const line=b.objects[0]
    const slope=grazingSlope(eye)
    const target=new T.Vector3(eye[0],.004,line.z)
    let first=null,last=null,prev=false
    const boundaries=[]
    for(const f of b.frames){
      const visible=road.ahead(f,eye,slope)(line.z,.004)
      if(visible!==prev)boundaries.push(f.i)
      prev=visible
      if(visible){first??=f.i;last=f.i}
      if(f.i%19&&![212,495,500,541].includes(f.i))continue
      stage.setFrame(f)
      const p=new T.Vector3(...local(f,eye[0],eye[2],eye[1]))
      const hit=firstHit(p,target,shapes)
      assert.equal(visible,!hit,'eye '+eyeY+' f '+f.i+' intercepted by '+hit?.object.name)
    }
    console.log({eyeY,slope,first,last,boundaries})
    thresholds.push([first,last])
  }
  for(const i of [188,212,260,312,479,500,540,740])assert.equal(road.ahead(b.frames[i],eyeAt().toArray(),grazingSlope(eyeAt().toArray()))(b.objects[0].z,.004),i>400&&i<600,'director visibility '+i)
  assert.equal(thresholds[0][1],null)
  assert.ok(thresholds[1][0]<thresholds[1][1]&&thresholds[1][1]<thresholds[2][1])
})
test('one brake offset changes the distance to both the threshold and the gate',()=>{
  for(const [variant,delay] of [0,-1.5,2.5].entries()){
    const c=ramp({variant})
    const after=c.frames.at(-1)
    assert.ok(!after.speed&&after.brake)
    assert.ok(!c.contact&&c.min.boom.d>.68)
    assert.ok(Math.abs(c.min.stopLine.d-(.91-delay*.64))<1e-7)
    assert.ok(Math.abs(c.min.boom.d-(2.29-delay*.64))<1e-7)
    assert.ok(c.frames.slice(0,610).every((f,i)=>f.z===b.frames[i].z))
  }
})
