import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {buildStage} from '../src/scene/stage.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {viewOf} from '../src/scene/cameras.js'
import {mirror,glassOptions,reflectedGoal,goalRay,lensPoint,aperture} from '../src/model/optics.js'
import {fieldCheck} from '../src/model/field.js'
import {blind} from '../src/courses/blind.js'
import {local,outline} from '../src/model/vehicle.js'
import {align} from '../src/model/drive.js'

const b=blind()
const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
const s=buildStage(scene,null,b,b.glass)
s.root.updateMatrixWorld(true)
const actor=s.localObjects.get('along'),g=guardedGlass(s,mirror('left',b.glass),true)
const cast=new T.Raycaster(),surfaces=[]
for(const part of [s.hero,actor])part.traverseVisible(o=>{
  if(o.isMesh&&!o.material.transparent&&!o.name.startsWith('MirrorSurface'))surfaces.push(o)
})

test('first surface of the moving hot spot is the headlight with current drive trim',()=>{
  let maximum=0,seen=[]
  for(let i=156;i<=b.study.lookRange[1];i++){
    const f=b.frames[i]
    const hit=reflectedGoal(b,f,g)
    assert.ok(hit,'missing lamp at '+i)
    seen.push(i)
    assert.ok(goalRay(b,f,hit.p,hit.ray))
    assert.equal(fieldCheck(b,f,g),2)
    if(i%4&&i!==b.study.preferred)continue
    s.setFrame(f)
    const dest=new T.Vector3(...b.goal.point(f))
    cast.set(hit.world,dest.clone().sub(hit.world).normalize())
    cast.near=.012;cast.far=24
    const closest=cast.intersectObject(actor,true)[0]
    assert.ok(closest,'missing car at '+i)
    maximum=Math.max(maximum,closest.point.distanceTo(dest))
    assert.equal(closest.object.name,'Golf_Lens')
  }
  console.log('visible target',seen[0],seen.at(-1),'maximum headlight miss in mm',maximum*1000)
  assert.ok(maximum<.002)
})

test('a missing headlamp differs from a missing body. Turning the head preserves the same eye point',()=>{
  assert.equal(fieldCheck(b,b.frames[370],g),1)
  const f=b.frames[b.study.pause.frame]
  assert.equal(fieldCheck(b,f,g),0)
  s.setFrame(f)
  const bounds=new T.Box3().setFromObject(actor)
  const driver=viewOf(f,'driver'),shoulder=viewOf(f,'shoulder')
  assert.deepEqual(shoulder.pos,driver.pos)
  const ray=new T.Ray()
  const cover=[]
  for(const side of ['left','right','center']){
    const lens=mirror(side,b.glass)
    let touches=0
    for(let x=0;x<=96;x++)for(let y=0;y<=56;y++){
      const u=x/96,v=y/56
      if(!aperture(lens,u,v))continue
      const {p,ray:d}=lensPoint(lens,u,v)
      ray.origin.fromArray(local(f,p.x,p.z,p.y))
      ray.direction.copy(d)
      if(ray.intersectsBox(bounds))touches++
    }
    console.log('conservative mirror hits on actual mesh bounds',side,touches)
    cover.push(touches)
  }
  const scores=[]
  for(const shot of [driver,shoulder]){
    const camera=new T.PerspectiveCamera(shot.fov,16/9,.095,180)
    camera.position.copy(shot.pos);camera.lookAt(shot.at);camera.updateMatrixWorld(true)
    let hits=0,total=0
    for(let i=0;i<19;i++)for(let j=0;j<8;j++){
      cast.setFromCamera(new T.Vector2(i/9-1,.14-j*.10),camera)
      cast.near=.095;cast.far=7
      const first=cast.intersectObjects(surfaces,false)[0]
      if(!first)continue
      total++
      if(actor.getObjectById(first.object.id))hits++
    }
    console.log('first opaque surface from '+shot.key+': '+hits+' red vehicle hits in '+total+' non-empty rays')
    scores.push(hits)
  }
  assert.equal(scores[0],0)
  assert.ok(scores[1]>=30)
  assert.ok(cover.every(n=>n===0))
})
test('when and where the neighbour crosses the fixed mirror border varies with its trim and eye height',()=>{
  const out=[]
  for(const config of [{},{mirrorYaw:6},{mirrorYaw:-6},{eyeX:.07},{eyeY:-.06}]){
    const lens=guardedGlass(s,mirror('left',glassOptions(b,config)),true)
    const visible=b.frames.slice(0,580).filter(f=>reflectedGoal(b,f,lens))
    out.push(visible.at(-1)?.i)
  }
  console.log('last headlamp frame by setting',out)
  assert.ok(new Set(out).size>=3)
})
test('earlier steering actually closes the space. The reference finishes centred in the left lane',()=>{
  const early=blind({variant:1}),later=blind({variant:2})
  assert.ok(!b.contact&&!later.contact)
  assert.equal(early.contact?.id,'along')
  assert.ok(early.min.along.d<.000001)
  assert.ok(later.min.along.d>1&&later.min.along.d<1.4)
  assert.ok(b.min.along.d>1.7)
  const overlap=i=>{
    const f=b.frames[i]
    return f.traffic[0].z+2.148-Math.min(...outline(f,b.car).map(p=>p[2]))
  }
  assert.ok(Math.abs(overlap(later.eventIndex.turn)-.6435)<.000001)
  assert.ok(overlap(560)>0&&overlap(561)<0)
  assert.ok(Math.abs(b.frames.at(-1).x+b.start.x)<1e-5)
  assert.ok(Math.abs(b.frames.at(-1).yaw)<1e-7)
  for(const course of [b,early,later]){
    const events=Object.values(course.eventIndex)
    assert.ok(events.every((v,i)=>!i||v>events[i-1]))
    for(const [key,j] of Object.entries(b.eventIndex))assert.equal(align(b,course,j,'event'),course.eventIndex[key])
    const f=course.frames[course.eventIndex.turn]
    assert.equal(f.wheel,0)
    assert.ok(Math.abs(f.speed-3.42)<1e-8)
    assert.equal(f.signal,-1)
    assert.equal(course.frames[f.i-90].signal,-1)
    if(course===b){
      const rear=f.traffic[0].z+2.148
      const lead=Math.min(...outline(f,course.car).map(p=>p[2]))
      assert.ok(lead-rear>6)
    }
  }
})
