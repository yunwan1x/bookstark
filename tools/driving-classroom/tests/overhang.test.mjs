import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {readFileSync} from 'node:fs'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {openCourse} from '../src/courses/catalog.js'
import {buildStage} from '../src/scene/stage.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {mirror,reflectedGoal,goalRay} from '../src/model/optics.js'
import {viewOf} from '../src/scene/cameras.js'
import {tailGap,axleMark,wall,post} from '../src/model/tail.js'
import {local,steering} from '../src/model/vehicle.js'
import {align} from '../src/model/drive.js'
import {centimeters} from '../src/ui/readout.js'

const {record:b,cache}=openCourse('overhang')
const long=cache.read({variant:1}),short=cache.read({variant:2})
const runs=[b,long,short]
const close=(a,c,tol=.000002)=>assert.ok(Math.abs(a-c)<tol,a+' differs from '+c)
const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
const library=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
test('same rear-axle path with different front wheel angles and a distinct stopping point',()=>{
  assert.equal(b.contact,null)
  assert.equal(short.contact,null)
  assert.equal(long.contact.id,'backWall')
  assert.equal(long.contact.i,785)
  for(const c of runs){
    const at=c.eventIndex.measure
    assert.equal(at,744)
    assert.ok(c.events.every((e,j,a)=>!j||e.t>a[j-1].t))
    for(const mode of ['time','distance','event'])assert.equal(align(b,c,744,mode),744)
    for(let i=0;i<=at;i++){
      const ref=b.frames[i],p=c.frames[i]
      for(const k of ['x','z','yaw','s'])close(p[k],ref[k],1e-9)
      close(steering(c.car,p.wheel).k,steering(b.car,ref.wheel).k,1e-9)
    }
    close(c.frames[at].z,axleMark)
    close(c.frames[at].yaw,0)
    const d=tailGap(c.frames[at],c.car).gap
    close(d,c===short?.739:.505)
    assert.equal(centimeters(d,'backWall'),c===short?'73.9 cm':'50.5 cm')
    for(const p of c.frames)close(tailGap(p,c.car).gap,p.gaps.find(g=>g.id==='backWall').d)
  }
  const turn=b.eventIndex.turn+46
  assert.ok(b.frames[turn].wheel>short.frames[turn].wheel+4)
  close(short.frames.at(-1).z-b.frames.at(-1).z,.45)
  close(short.min.backWall.d,.139)
  close(b.min.backWall.d,.355)
  close(long.min.backWall.d,0,1e-7)
  assert.ok(long.frames[784].gaps[0].d>.006)
  assert.deepEqual(long.frames[785].gaps,long.frames.at(-1).gaps)
  assert.ok(Math.abs(b.car.rear-short.car.rear-.234)<1e-6)
})
test('calibrated glass sees the actual yellow triangles in the same direction',()=>{
  const s=buildStage(library,null,b,b.glass)
  const roof=b.outdoor.build({group:s.garage,stage:s,maps:{},uniforms:{}})
  s.root.updateMatrixWorld(true)
  const g=guardedGlass(s,mirror('right',b.glass),true),caster=new T.Raycaster()
  const target=new T.Vector3(...b.goal.point)
  let mm=0
  const objects=[]
  s.root.traverseVisible(o=>{
    if(o.isMesh&&o.material.name!=='Glazing'&&!o.material.name.startsWith('Mirror_'))objects.push(o)
  })
  for(let i=b.study.lookRange[0];i<=b.study.lookRange[1];i++){
    const p=b.frames[i],hit=reflectedGoal(b,p,g)
    assert.ok(hit)
    assert.ok(goalRay(b,p,hit.p,hit.ray))
    s.setFrame(p)
    const d=target.clone().sub(hit.world)
    caster.set(hit.world,d.clone().normalize())
    caster.near=.015;caster.far=d.length()+.001
    const face=caster.intersectObjects(objects,false)[0]
    assert.equal(face?.object.name,'Street_basic','obstruction in frame '+i+': '+face?.object.name)
    const rgb=face.object.geometry.getAttribute('rgb')
    assert.ok(rgb.getX(face.face.a)>.98&&rgb.getZ(face.face.a)<.16)
    mm=Math.max(mm,face.point.distanceTo(target)*1000)
    const dark=reflectedGoal(b,p,g,{object:post.id,point:[post.x,post.band-.21,post.z-post.l/2]})
    if(dark)assert.ok(!goalRay(b,p,dark.p,dark.ray))
  }
  console.log('worst ray / band mismatch (mm)',mm)
  assert.ok(mm<.01)
  roof.dispose()
})
test('alternate exterior uses the physical wheel centres, panel and wheel bounds',()=>{
  const stage=buildStage(library,null,b,b.glass)
  stage.root.updateMatrixWorld(true)
  for(const c of [b,short,long,short,b]){
    const hatch=c===short
    const f=c.frames[744]
    stage.setFrame(f)
    assert.equal(stage.alternate.visible,hatch)
    assert.equal(stage.hero.getObjectByName('Body').visible,!hatch)
    const shell=hatch?stage.alternate:stage.hero.getObjectByName('Body')
    const box=new T.Box3().setFromObject(shell,true)
    console.log(c.car.id,'rear error (mm)',(box.max.z-f.z-c.car.rear)*1000)
    assert.ok(Math.abs(box.max.z-f.z-c.car.rear)<.02)
    const wheel=(hatch?stage.alternate:stage.hero).getObjectByName('Upright2')
    const w=wheel.getWorldPosition(new T.Vector3())
    close(w.z,f.z);close(w.y,c.car.radius)
    close(w.x,f.x-c.car.tr/2)
  }
})
test('orthographic image spans equal actual longitudinal distances through the turn',()=>{
  for(const c of runs)for(const f of c.frames.filter((p,i)=>i%16===0)){
    const {pos,at,axleSide}=viewOf(f,'side')
    assert.equal(axleSide,true)
    const right=at.clone().sub(pos).cross(new T.Vector3(0,1,0)).normalize()
    const hub=new T.Vector3(...local(f,-c.car.tr/2,0,c.car.radius))
    const back=new T.Vector3(...local(f,-c.car.width/2,c.car.rear,.53))
    close(right.dot(back.clone().sub(hub)),c.car.rear,1e-9)
    if(f.i>=c.eventIndex.straight+1){
      const far=new T.Vector3(-c.car.width/2,.94,wall.z-wall.l/2)
      close(right.dot(far.sub(back)),tailGap(f,c.car).gap)
    }
  }
})


test('quiz compares moving axles and identical stops for both bodies',()=>{
  const hatch=cache.read({variant:b.study.quizVariant})
  assert.equal(hatch.car.id,'golf')
  assert.equal(hatch.contact,null)
  assert.equal(hatch.eventIndex.stop,b.eventIndex.stop)
  for(const [i,f] of b.frames.entries()){
    const q=hatch.frames[i]
    for(const key of ['x','z','yaw','s','brake'])close(q[key],f[key],1e-8)
    if(i>=b.eventIndex.straight)close(tailGap(q,hatch.car).gap-tailGap(f,b.car).gap,.234)
  }
})
test('captions follow motion, the wheel remains in shot, speed readout is stable',async()=>{
  const {voice}=await import('../src/courses/overhang-voice.js')
  const {speedKmh}=await import('../src/ui/readout.js')
  const {wheelAt}=await import('../src/ui/readout.js')
  for(const course of [...runs,cache.read({variant:b.study.quizVariant})]){
    for(const [key,label] of [['unwind','向左回正'],['counter','向左转动'],['recentre','向右回正']]){
      const i=course.eventIndex[key]
      assert.equal(wheelAt(course.frames,i).action,label)
      assert.notEqual(wheelAt(course.frames,i-1).action,label)
    }
  }
  const {turn,straight}=b.eventIndex
  for(let i=turn;i<=straight;i++){
    const f=b.frames[i],d=f.wheel-b.frames[i-1].wheel
    const sentence=voice.find(([x,y])=>f.t>=x&&f.t<y)?.[2]||''
    assert.equal(viewOf(f,'film').key,'wheel')
    if(sentence.includes('向右转'))assert.ok(d>0)
    if(sentence.includes('向左反打'))assert.ok(d<0)
    assert.equal(speedKmh(f.speed),'1.4')
  }
  assert.equal(speedKmh(b.frames[0].speed),'0.0')
  assert.equal(speedKmh(1.349/3.6),'1.3')
  assert.equal(speedKmh(1.351/3.6),'1.4')
})
