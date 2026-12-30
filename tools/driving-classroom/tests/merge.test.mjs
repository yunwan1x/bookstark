import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {merge} from '../src/courses/merge.js'
import {interval,laneWidth} from '../src/model/entry.js'
import {bicycle} from '../src/model/highway.js'
import {align} from '../src/model/drive.js'
import {mirror,reflectedGoal,goalRay} from '../src/model/optics.js'
import {guardedGlass} from '../src/scene/glass-clearance.js'
import {buildStage} from '../src/scene/stage.js'
import {viewOf} from '../src/scene/cameras.js'
import {outline} from '../src/model/vehicle.js'

const b=merge(),early=merge({variant:1}),close=merge({variant:2})
test('an overtaking car, a rear car, and three choices from the same inputs',()=>{
  assert.equal(early.contact?.id,'lead')
  assert.equal(early.contact.i,260)
  assert.equal(b.contact,null)
  assert.equal(close.contact,null)
  for(const c of [early,b,close]){
    const turn=c.frames[c.eventIndex.turn]
    assert.equal(turn.signal,-1)
    assert.equal(c.frames[c.eventIndex.turn-90].signal,-1)
    for(let j=0;j<turn.i;j++){
      const f=c.frames[j]
      assert.equal(f.x,laneWidth)
      assert.ok(Math.abs(f.wheel)<.0001)
      assert.equal(f.speed,b.frames[j].speed)
      assert.deepEqual(f.traffic,b.frames[j].traffic)
    }
    if(c===early)continue
    const final=c.frames.at(-1)
    assert.ok(Math.abs(final.x)<.000002)
    assert.ok(Math.abs(final.yaw)<1e-8)
    assert.equal(final.signal,0)
    const frame=c.frames[c.eventIndex.enter]
    assert.equal(interval(frame,c.car).zone,2)
    assert.equal(interval(c.frames[frame.i-1],c.car).zone,1)
    assert.ok(frame.z> -219)
    const d=interval(frame,c.car)
    console.log('fully across',c.variant,frame.i,d)
    assert.ok(d.rear>70&&d.rear<95)
    if(c===b){
      assert.ok(d.front>80&&d.front<85)
      assert.ok(d.headway>4&&d.headway<4.1)
      for(const f of c.frames){
        const g=interval(f,c.car)
        if(g.zone>0)assert.ok(g.front>50&&g.rear>50)
      }
    }else{
      assert.ok(d.front>30&&d.front<31)
      assert.ok(d.headway>1.4&&d.headway<1.5)
    }
  }
  assert.deepEqual(early.frames.at(-1).traffic,early.frames[260].traffic)
  assert.ok(early.min.lead.d<1e-6)
})
test('no crop or misleading alignment when the early branch has already made contact',()=>{
  for(const mode of ['event','distance','time']){
    let last=[0,0,0]
    for(const f of b.frames){
      const states=[b,early,close].map((c,k)=>{
        const i=align(b,c,f.i,mode)
        assert.ok(i>=last[k],mode+' '+k+' '+f.i+' '+i+' '+last[k])
        last[k]=i
        if(mode==='event'&&f.i===b.eventIndex.enter)assert.equal(i,c.eventIndex.enter)
        return [c,c.frames[i]]
      })
      for(const id of ['lead','trailing']){
        const {centers,extentZ}=b.study.viewport(states,f,id,true)
        for(const [k,[c,p]] of states.entries()){
          const z=p.traffic.find(o=>o.id===id).z
          for(const value of [z-2.31,z+2.31,...outline(p,c.car).map(a=>a[2])]){
            assert.ok(Math.abs(value-centers[k])<extentZ*.5)
          }
        }
      }
    }
  }
})
test('the dynamics reduce to straight line travel with no steering and converge after an impulse',()=>{
  const model=bicycle(b.car,{x:0,z:0,yaw:0},t=>({u:20,wheel:t>4&&t<4.2?4:0}))
  const p={roll:[0,0,0,0]}
  for(let i=1;i<=270;i++){
    model.frame(p,i)
    if(i===120){
      assert.ok(Math.abs(p.z+80)<1e-7)
      assert.equal(p.x,0);assert.equal(p.yaw,0)
      assert.ok(p.roll.every(a=>Math.abs(a*b.car.radius+80)<1e-7))
    }
    if(i===125)assert.ok(p.yawRate>.01)
  }
  assert.ok(Math.abs(p.yawRate)<1e-9&&Math.abs(p.lateral)<1e-9)
  assert.ok(p.x>0&&p.yaw>0)
})
test('approaching white headlight really is the first surface of the moving passenger car',async()=>{
  const bytes=readFileSync(new URL('../assets/vehicles.glb',import.meta.url))
  const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene
  const s=buildStage(scene,null,b,b.glass)
  s.root.updateMatrixWorld(true)
  const white=s.localObjects.get('lead'),g=guardedGlass(s,mirror('left',b.glass),true)
  const ray=new T.Raycaster()
  let largest=0
  for(let i=b.study.lookRange[0];i<=b.study.lookRange[1];i++){
    const f=b.frames[i]
    const m=reflectedGoal(b,f,g)
    assert.ok(m,'missing light at '+i)
    assert.ok(goalRay(b,f,m.p,m.ray))
    s.setFrame(f)
    const dest=new T.Vector3(...b.goal.point(f))
    ray.set(m.world,dest.clone().sub(m.world).normalize())
    ray.near=.012
    const hit=ray.intersectObject(white,true)[0]
    assert.equal(hit.object.name,'Golf_Lens')
    largest=Math.max(largest,hit.point.distanceTo(dest))
    const top=viewOf(f,'top')
    assert.ok(Math.abs(dest.z-top.at.z)<top.orthographic*.5)
  }
  console.log('ray to glass lens maximum mm',largest*1000)
  assert.ok(largest<.0001)
  assert.ok(!reflectedGoal(b,b.frames[260],g))
})

import {wheelAt} from '../src/ui/readout.js'
test('a change in the sign of steering angle is distinct from finishing the manoeuvre',()=>{
  for(let i=641;i<=655;i++){
    const w=wheelAt(b.frames,i)
    assert.equal(w.center,false)
    assert.match(w.action,/向右/)
  }
  assert.match(wheelAt(b.frames,648).position,/经过正中/)
  assert.equal(wheelAt(b.frames,746).center,true)
})

// The shared animation time can advance beyond a first contact. Physical
// state, including traffic and lamps, must be frozen for just that panel.
test('contact fixes the complete pose without changing the comparison clock',()=>{
  const pose=early.frames[early.contact.i]
  for(let i=pose.i;i<=early.last;i++){
    const j=align(b,early,i,'time')
    const {i:clock,t,...rest}=early.frames[j]
    assert.equal(clock,i)
    assert.equal(t,i/30)
    assert.equal(rest.contact,pose.contact)
    assert.deepEqual({...rest,i:pose.i,t:pose.t},pose)
  }
  assert.notEqual(b.frames[481].z,b.frames[482].z)
  assert.notEqual(close.frames[481].z,close.frames[482].z)
})

test('seated view keeps the same eye and the side check continues across both cuts',()=>{
  let previous=b.frames[0].shoulder,maxStep=0
  let consecutive=0
  for(const f of b.frames){
    const film=viewOf(f,'film'),side=viewOf(f,'shoulder'),front=viewOf(f,'driver')
    assert.ok(side.pos.equals(front.pos))
    if(['left','center','shoulder'].includes(film.key)){
      assert.ok(film.pos.equals(side.pos))
    }
    consecutive=film.key==='left'?consecutive+1:0
    assert.ok(consecutive<=60,'overlong left mirror take at '+f.i)
    maxStep=Math.max(maxStep,Math.abs(previous-f.shoulder))
    previous=f.shoulder
  }
  assert.ok(maxStep<.025,'per-frame pan '+maxStep)
  const keys=ns=>ns.map(i=>viewOf(b.frames[i],'film').key)
  assert.deepEqual(keys([0,58,133,177,211,244,245,265,292]),
    ['intro','wheel','left','driver','left','left','shoulder','shoulder','top'])
  assert.deepEqual(keys([418,467,493,521,561,610,648,677,753]),
    ['left','center','driver','shoulder','driver','wheel','driver','driver','driver'])
  for(const i of [248,260,275]){
    const g=interval(b.frames[i],b.car)
    assert.ok(g.front<0&&g.behind<0)
  }
})
test('left indicator and the return chapter change on the same source sample',()=>{
  for(const c of [b,close]){
    const n=c.eventIndex.straight
    assert.equal(c.frames[n-1].signal,-1)
    assert.equal(c.frames[n].signal,0)
    assert.equal(c.frames[n].flash,0)
    assert.ok(Math.abs(c.frames[n].wheel)<1e-6)
    assert.equal(c.frames[c.eventIndex.signal].signal,-1)
  }
  assert.equal(b.eventIndex.straight,753)
})

test('at the last second the side panel still reports the gap each car had on entry',()=>{
  const seconds=c=>interval(c.frames[c.eventIndex.enter],c.car)
  assert.equal(early.study.entryDistances,null)
  for(const c of [b,close]){
    const {lead,trailing,short}=c.study.entryDistances
    assert.equal(lead,seconds(c).front)
    assert.equal(trailing,seconds(c).rear)
    assert.equal(short,c===close)
    assert.notEqual(lead.toFixed(1),interval(c.frames.at(-1),c.car).front.toFixed(1))
  }
  assert.equal(b.study.entryDistances.lead.toFixed(1),'83.8')
  assert.equal(close.study.entryDistances.lead.toFixed(1),'30.8')
  assert.equal(interval(b.frames.at(-1),b.car).front.toFixed(1),interval(close.frames.at(-1),close.car).front.toFixed(1))
})

test('event match has three local clocks, one frozen at the envelope contact',()=>{
  const group=[b,early,close]
  const at=(i,mode)=>group.map(run=>b.study.sceneTime(run,align(b,run,i,mode)))
  assert.deepEqual(at(677,'event'),['22.57 秒入道','8.67 秒触及白车','14.27 秒入道'])
  assert.deepEqual(at(677,'time'),['22.57 秒入道','8.67 秒触及白车','22.57 秒已入道'])
  for(const run of [b,close]){
    const i=run.min.lead.i
    assert.ok(interval(run.frames[i],run.car).zone===0)
    assert.equal(b.study.minContext(run,'lead',i),'相邻车道并排')
    assert.equal(b.study.minContext(run,'trailing',run.min.trailing.i),'片尾')
  }
})

test('the seated replay separates straight-through from the end of a lane change',()=>{
  const {correctionPass:p,alongside:check}=b.study
  assert.equal(p.start,b.eventIndex.turn)
  assert.deepEqual([p.rate,p.hold],[.5,735])
  assert.ok(b.frames[604].wheel<-7)
  assert.ok(Math.abs(b.frames[b.eventIndex.counter].wheel)<.0001)
  assert.ok(Math.abs(b.frames[b.eventIndex.counter].yaw)>.01)
  assert.ok(b.frames[704].wheel>6)
  assert.match(p.caption(704,true),/逐渐/)
  assert.match(p.caption(704,false),/逐渐/)
  assert.ok(Math.abs(b.frames[p.hold].wheel)<.0001)
  const at=interval(b.frames[check.frame],b.car)
  assert.ok(at.front<0&&at.behind<0)
  assert.equal(at.zone,0)
})
