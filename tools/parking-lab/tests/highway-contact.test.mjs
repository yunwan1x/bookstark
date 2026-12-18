import test from 'node:test'
import assert from 'node:assert/strict'
import {highwayContacts,highwayMass,railFaces} from '../src/scenes/highway/highway-contact.js'
import {createHighway,roadPose} from '../src/scenes/highway/highway-sim.js'
import {fleet} from '../src/vehicles/fleet.js'

const dm=fleet.find(o=>o.id==='sealdmi')
function close(a,b,e=1e-7){assert.ok(Math.abs(a-b)<e,a+' vs '+b+' (tol '+e+')')}
// Force-free, flat-road fixture uses the same continuous solver as highwayTrip.
// Unlike createHighway tests below it has no external ACC/tyre/driver forces,
// so linear/angular momentum and kinetic-energy balances can be isolated.
function body(id,s,offset,vx,vy=0,massKg=1800,a=0,omega=0){
  return {id,s,offset,v:Math.hypot(vx,vy),yaw:a,l:4.8,w:1.9,massKg,opposite:false,travel:0,
    roadMotion:{angle:a,vx,vy,omega,last:-10}}
}
function rig(...cars){
  const sim={time:0,contactCount:0,lastContact:null},contacts=highwayContacts(sim,()=>0)
  return {sim,tick(dt){
    for(const o of cars)contacts.begin(o)
    for(const o of cars){
      const m=o.roadMotion;o.s+=m.vx*dt;o.offset+=m.vy*dt
      m.angle+=m.omega*dt;o.yaw=m.angle;o.travel+=Math.hypot(m.vx,m.vy)*dt
    }
    contacts.finish(dt);sim.time+=dt
  }}
}
function quantities(cars){
  let energy=0,s=0,y=0,angular=0
  for(const {massKg:m,l,w,s:x,offset,roadMotion:v} of cars){
    const inertia=m*(l*l+w*w)/12
    energy+=(m*(v.vx*v.vx+v.vy*v.vy)+inertia*v.omega*v.omega)/2
    s+=m*v.vx;y+=m*v.vy
    angular+=m*(x*v.vy-offset*v.vx)+inertia*v.omega
  }
  return {energy,s,y,angular}
}
function railGap(e){
  const a=e.yaw-roadPose(e.s).yaw,b=Math.abs(Math.cos(a))*e.w/2+Math.abs(Math.sin(a))*e.l/2
  return Math.min(e.offset-b-railFaces.median,railFaces.shoulder-e.offset-b)
}

test('高速惯性优先采用明确质量或自定义两轴荷，无实车数据才做估计',()=>{
  assert.equal(highwayMass({massKg:1942,tireLoad:{frontKg:1,rearKg:2}}),1942)
  assert.equal(highwayMass({...dm,tireLoad:{frontKg:1030,rearKg:895}}),1925)
  assert.ok(highwayMass(dm)>1500&&highwayMass(dm)<2400)
  assert.ok(highwayMass(dm,true)>highwayMass(dm)*4)
})
test('居中追尾：给双方沿同一接触点等反冲量，保留共同前进速度',()=>{
  const a=body(0,0,0,30,0,1800),b=body(1,5.1,0,15,0,6000),r=rig(a,b)
  const before=quantities([a,b]);r.tick(.1);const after=quantities([a,b])
  const impulse=(1+.05)*15/(1/1800+1/6000)
  close(r.sim.lastContact.normalImpulseNs,impulse,1e-6)
  close(a.roadMotion.vx,30-impulse/1800);close(b.roadMotion.vx,15+impulse/6000)
  close(a.roadMotion.omega,0);close(b.roadMotion.omega,0)
  close(after.s,before.s);close(after.y,before.y);assert.ok(after.energy<before.energy)
  assert.equal(r.sim.contactCount,1)
})
test('同速跟车与分离中的接触不凭空产生制动或二次冲量',()=>{
  for(const dv of [0,3]){
    const a=body(0,0,0,25),b=body(1,4.8,0,25+dv),r=rig(a,b)
    for(let i=0;i<20;i++)r.tick(1/30)
    assert.equal(r.sim.contactCount,0);close(a.roadMotion.vx,25);close(b.roadMotion.vx,25+dv)
    assert.ok(b.s-a.s>=4.8-1e-5)
  }
})
test('偏置角碰：左右对称转向；无外力时线动量/角动量守恒且动能不增',()=>{
  const results=[]
  for(const d of [-1,1]){
    const a=body(0,0,d*.82,31,0,1940),b=body(2,5,0,13,0,2110),r=rig(a,b)
    const before=quantities([a,b]);r.tick(.06);const after=quantities([a,b])
    assert.equal(r.sim.contactCount,1)
    close(before.s,after.s);close(before.y,after.y);
    // Instantaneous impulses conserve angular momentum exactly; translating
    // the centres apart by a few microns of CCD slop perturbs orbital L.
    close(before.angular,after.angular,2e-6*Math.abs(before.angular))
    assert.ok(after.energy<before.energy)
    assert.ok(Math.abs(a.roadMotion.omega)>.15&&Math.abs(b.roadMotion.omega)>.15)
    assert.ok(Math.abs(r.sim.lastContact.tangentImpulseNs)<=.30*r.sim.lastContact.normalImpulseNs+1e-5)
    results.push([a.roadMotion.omega,a.roadMotion.vx])
  }
  close(results[0][0],-results[1][0]);close(results[0][1],results[1][1])
})
test('0.5 秒长步内不从前车穿出，第一辆受力车可继续撞到下一辆',()=>{
  const a=body(0,0,0,35),b=body(1,10,0,6),c=body(2,16.3,0,5)
  const r=rig(a,b,c),before=quantities([a,b,c]);r.tick(.5)
  const after=quantities([a,b,c])
  assert.ok(r.sim.contactCount>=2)
  assert.ok(b.s-a.s>=4.8-.001&&c.s-b.s>=4.8-.001)
  assert.ok(c.roadMotion.vx>5&&a.roadMotion.vx>0&&b.roadMotion.vx>6)
  close(after.s,before.s,1e-6);assert.ok(after.energy<=before.energy)
})
test('产品入口高速追尾：被撞货车加速，主车未归零；粗细步时序一致',()=>{
  const values=[]
  for(const dt of [1/120,.25]){
    const s=createHighway(dm),e=s.ego,t=s.traffic.find(o=>o.id===4)
    const u=e.v,w=13.0;t.s=(e.l+t.l)/2+.35;t.v=w
    for(let i=0;i<Math.round(.25/dt);i++)s.tick(dt)
    assert.equal(s.contactCount,1);assert.equal(s.lastContact.kind,'vehicle')
    assert.ok(e.v>10&&e.v<u&&t.v>w)
    assert.ok(t.s-e.s>=(t.l+e.l)/2-.002)
    assert.ok(Math.abs(e.roadMotion.omega)<.01&&Math.abs(t.roadMotion.omega)<.01)
    values.push([e.v,t.v,s.lastContact.time])
  }
  for(let i=0;i<3;i++)close(values[0][i],values[1][i],i===2?.003:.12)
})
test('产品入口护栏浅擦：左右不穿透、继续沿路前进、不会瞬间吸回车道',()=>{
  for(const side of ['median','shoulder']){
    const s=createHighway(dm),e=s.ego,sign=side==='median'?-1:1
    // Initially clear: heading and lane-centering velocity agree.
    e.offset=e.plannedOffset=railFaces[side]-sign*1.28;e.correctionRate=sign*2.6
    e.yaw+=Math.asin(e.correctionRate/e.v);e.pathYaw=e.yaw
    let lastY=e.offset,first=0,minGap=Infinity,maxJump=0
    for(let i=0;i<1200;i++){
      s.tick(1/120)
      minGap=Math.min(minGap,railGap(e));maxJump=Math.max(maxJump,Math.abs(e.offset-lastY));lastY=e.offset
      if(!first&&s.lastContact){first=e.v;assert.equal(s.lastContact.side,side)}
    }
    assert.ok(first>25);assert.ok(minGap>=-.00012,'signed rail gap '+minGap)
    assert.ok(maxJump<.035,'one step lateral movement '+maxJump)
    assert.equal(s.contactCount,1);assert.ok(!e.roadMotion,'cruise resumes after finite recovery')
    assert.ok(Math.abs(e.offset-3.75*sign)<.15)
  }
})
test('产品入口侧擦：低相对侧速作用于车辆接触点，两车保留高速前进',()=>{
  const s=createHighway(dm),e=s.ego,t=s.traffic.find(o=>o.id===7)
  t.s=-1.4;t.v=27;e.offset=e.plannedOffset=1.24;e.correctionRate=2.6
  e.yaw+=Math.asin(e.correctionRate/e.v);e.pathYaw=e.yaw
  for(let i=0;i<120&&!s.contactCount;i++)s.tick(1/120)
  assert.equal(s.lastContact.kind,'vehicle');assert.ok(s.lastContact.ids.includes(t.id))
  assert.ok(s.lastContact.closingMps>0&&s.lastContact.closingMps<3)
  assert.ok(e.v>26&&t.v>26)
  assert.ok(e.roadMotion.omega<-.1&&t.roadMotion.vy>.01)
})
test('默认高速保持避碰，既有 70 秒巡航路线和车距不变',()=>{
  const s=createHighway(dm)
  for(let i=0;i<70;i++)s.tick(1)
  assert.equal(s.contactCount,0);assert.equal(s.lastContact,null)
  assert.ok(s.ego.v>20);assert.ok(!s.ego.roadMotion)
  // Existing SU7 calibration anchor is also unchanged (original unit test).
  const u=createHighway(fleet[0]);for(let i=0;i<70;i++)u.tick(1)
  close(u.ego.s,2024.695398620707,.001);close(u.gap,301.96453090061965,.001)
  assert.equal(u.contactCount,0)
})
