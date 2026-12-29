import test from 'node:test'
import assert from 'node:assert/strict'
import {steering,cars,move,rectangle,local,inverse,distance,tyres,gaps,rad} from '../src/model/vehicle.js'
import {motion,arc,align} from '../src/model/drive.js'
import {blocks} from '../src/model/bay-layout.js'
import {bay} from '../src/courses/bay.js'
import {frameAt} from '../src/ui/media.js'

const car=cars.b17
const close=(value,want,tol=1e-9)=>assert.ok(Math.abs(value-want)<tol,value+' vs '+want+' tolerance '+tol)
const zero=()=>({x:0,z:0,yaw:0,roll:[0,0,0,0]})
test('translations, rotations, parking holds, and forward/reverse tyre revolutions',()=>{
  const p=zero()
  move(p,car,0,10)
  close(p.x,0);close(p.z,-10);close(p.yaw,0)
  for(const n of p.roll)close(n,-10/.313)
  const q=structuredClone(p);move(p,car,450,0)
  assert.deepEqual(p,q)
  move(p,car,0,-10)
  for(const n of p.roll)close(n,0)
  p.yaw=Math.PI/2;move(p,car,0,2)
  close(p.x,2);close(p.z,0)
  const v=inverse(p,local(p,.3,1.4,.2))
  close(v[0],.3);close(v[1],.2);close(v[2],1.4)
})
test('circular paths match the analytic centre, Ackermann angles and four rolling lengths',()=>{
  for(const c of Object.values(cars))for(const sign of [-1,1])for(const dir of [-1,1]){
    const R=6.45,d=dir*R*Math.PI/2,angle=sign*Math.atan(c.wb/R)*c.ratio/rad
    const f=zero()
    const angles=steering(c,angle).front
    for(let j=0;j<600;j++)move(f,c,angle,d/600)
    close(f.x,sign*R);close(f.z,-dir*R);close(f.yaw,dir*sign*Math.PI/2)
    for(const [j,s] of [-1,1].entries()){
      const r=R-s*sign*c.tf/2
      close(angles[j],sign*Math.atan(c.wb/r))
      close(-f.roll[j]*c.radius,dir*Math.hypot(r,c.wb)*Math.PI/2)
      close(-f.roll[j+2]*c.radius,dir*(R-s*sign*c.tr/2)*Math.PI/2)
    }
    move(f,c,angle,-d)
    for(const value of [f.x,f.z,f.yaw,...f.roll])close(value,0)
  }
})
test('steering limits and equal opposite countersteer',()=>{
  for(const c of Object.values(cars)){
    close(steering(c,900).k,steering(c,c.lock).k)
    const f=zero()
    move(f,c,320,2);move(f,c,-320,2)
    close(f.yaw,0)
    assert.ok(f.x>0&&f.z<0&&f.z>-4)
    const w=tyres(f,c)
    close(Math.hypot(w[0][0]-w[2][0],w[0][2]-w[2][2]),Math.hypot(c.wb,(c.tf-c.tr)/2))
    close(f.roll[0],f.roll[1]);close(f.roll[2],f.roll[3])
  }
})
test('oriented rectangles handle containment, grazing, diagonal, and crossed sides',()=>{
  const square=rectangle(0,0,2,2)
  close(distance(square,rectangle(0,0,1,1)).d,-1.5)
  close(distance(square,rectangle(2,0,2,2)).d,0)
  close(distance(square,rectangle(3,3,2,2)).d,Math.SQRT2)
  close(distance(square,rectangle(4,0,2,2,Math.PI/4)).d,3-Math.SQRT2)
  close(distance(rectangle(0,0,6,.5),rectangle(0,0,.5,6)).d,-3.25)
})
test('smooth acceleration is invertible and the quarter turn produces the requested angle',()=>{
  const path=motion(12.43,2,28)
  for(let j=0;j<=256;j++)close(path.time(path.at(2+j/256*26)),2+j/256*26)
  const q=arc(car,Math.PI/2,4.02,1.12)
  close(q.displacement.yaw,Math.PI/2,1e-6)
  close(q.rack(.25),q.rack(q.length-.25))
  assert.throws(()=>arc(car,.8,.3,.1))
})
test('video clock guards a first RAF timestamp earlier than the click',()=>{
  for(const speed of [.1,.25,.5,1,2]){
    assert.equal(frameAt(0,-6,speed,1140),0)
    assert.equal(frameAt(0,1000,speed,1140),Math.floor(30*speed))
    assert.equal(frameAt(1000,1e6,speed,1140),1140)
  }
})
test('low obstacles test the radiused tread and stop at a common elevation',()=>{
  const p={...zero(),z:4.1}
  const target=blocks(0)
  const gap=gaps(p,car,target)
  for(const g of gap){
    assert.ok(g.wheel===2||g.wheel===3)
    assert.ok(g.d>.153&&g.d<.156)
    close(g.from[1],g.to[1])
    close(Math.hypot(g.from[0]-g.to[0],g.from[2]-g.to[2]),g.d,1e-9)
  }
  assert.ok(gaps({...p,z:4.3},car,target)[0].d<0)
  assert.ok(gaps({...p,z:4.3,x:.5},car,target)[0].d>0)
})
test('sample, ±30 cm and adjusted start keep the same policy and arrest at contact',()=>{
  const a=bay(),b=bay({shift:-.3}),c=bay({shift:.3}),d=bay({shift:-.6,startZ:.2,startX:-.1})
  for(const r of [b,c]){
    assert.deepEqual(r.start,a.start)
    assert.equal(r.drive(32).at,a.drive(32).at)
    assert.equal(align(a,r,a.eventIndex.turn,'event'),r.eventIndex.turn)
    assert.equal(align(a,r,390,'distance'),390)
  }
  close(a.frames.at(-1).x,0,1e-5);close(a.frames.at(-1).z,4.1,1e-5)
  close(a.frames.at(-1).yaw,0,1e-5)
  assert.equal(a.contact,null);assert.equal(c.contact,null)
  assert.equal(b.contact?.kind,'stop')
  assert.equal(d.contact?.id,'mirror.east')
  for(const r of [b,d]){
    const end=r.frames.at(-1),f=r.frames[r.contact.i]
    assert.ok(end.gaps[0].d>=0)
    close(end.gaps[0].d,0,2e-7)
    assert.equal(f.speed,0);assert.equal(end.speed,0)
    for(const key of ['x','z','wheel','yaw','roll','s'])assert.deepEqual(end[key],f[key])
    assert.ok(r.frames[r.contact.i-1].s<end.s)
    assert.equal(align(a,r,a.last),r.contact.i)
  }
  console.log('sample clearances',JSON.stringify([a,b,c,d].map(r=>({x:r.frames.at(-1).x,z:r.frames.at(-1).z,contact:r.contact,
    east:r.min.east.d,west:r.min.west.d,opposite:r.min.opposite.d,wall:r.min.wall.d}))))
})

import {centimeters,steeringReadout} from '../src/ui/readout.js'
test('a few millimetres before contact and one frame after centering are unambiguous',()=>{
  assert.equal(centimeters(.002638),'＜1 cm')
  assert.equal(centimeters(1.2e-8),'0 cm')
  for(const [n,p] of [[0,.5],[.03,.18],[-.03,-.18],[0,-.011]]){
    const s=steeringReadout(n,p)
    assert.equal(s.position,'已回正');assert.equal(s.action,'保持')
  }
  assert.equal(steeringReadout(124,125).action,'向左回正')
  assert.equal(steeringReadout(-124,-125).action,'向右回正')
  assert.equal(steeringReadout(108,107).action,'向右转动')
})
import {endCondition,clearance} from '../src/model/measures.js'
test('symmetric wheel contacts and sub-centimetre thresholds do not flip from rounding',()=>{
  for(const q of [14,15,16,30,39,40,41,42,43,44,52,53,60]){
    const c=bay({shift:-q/100}),summary=endCondition(c,centimeters)
    if([16,30].includes(q)){
      assert.equal(c.contact.bothRear,true)
      assert.deepEqual(c.contact.touches.map(v=>v.wheel).sort(),[2,3])
      assert.ok(summary.includes('同时'))
      assert.ok(c.frames.at(-1).gaps.filter(g=>g.d<=.001).length===2)
    }else if(q===39){
      assert.equal(c.contact.bothRear,false)
      assert.equal(c.contact.wheel,3)
      assert.match(summary,/右后轮触及右挡轮器/)
    }else if(q>=42){
      assert.equal(c.contact.id,'mirror.east')
      assert.match(summary,/右外镜触及右邻车左外镜/)
      assert.ok(c.min.wall.d>.35)
      assert.ok(c.min.east.d>0)
      assert.ok(clearance(c,'mirrors').d<1e-6)
      assert.ok(c.frames[c.contact.i-1].gaps[0].d>0)
    }else{
      assert.ok(!c.contact)
      if(q===15||q===40)assert.match(summary,/不足 1 cm/)
      if(q===14)assert.ok(clearance(c,'blocks').d>.01)
      if(q===41)assert.ok(clearance(c,'mirrors').d<.004)
      assert.ok(clearance(c,'blocks').d>0)
    }
    if(q===39){
      assert.match(summary,/紧贴右侧白线/)
      assert.match(endCondition(bay({shift:.39}),centimeters),/紧贴左侧白线/)
    }
    console.log(q,summary)
  }
})
test('a whole turn stays visible after the mark has crossed upright',()=>{
  const b=bay(),i=b.eventIndex.turn
  const read=j=>steeringReadout(b.frames[j].wheel,b.frames[j-1].wheel,b.frames[j+1].wheel)
  assert.match(read(i).action,/开始向右/)
  assert.match(read(476).position,/右偏 1 圈 \+ 148°/)
  assert.equal(read(745).action,'向左回正')
  assert.equal(read(795).position,'已回正')
  assert.equal(steeringReadout(-389,-370).position,'左偏 1 圈 + 29°')
})
test('do not infer a straight parking offset from the rear axle of an oblique car',()=>{
  for(const sign of [1,-1]){
    const c=bay({shift:-sign*.60,startX:sign*.25,startZ:.20})
    const p=c.frames.at(-1)
    assert.equal(c.contact.id,sign>0?'east':'west')
    assert.ok(Math.abs(p.yaw)>.3)
    const note=endCondition(c,centimeters)
    assert.match(note,/倾斜，尚未入位/)
    assert.doesNotMatch(note,/cm|压线/)
  }
})
