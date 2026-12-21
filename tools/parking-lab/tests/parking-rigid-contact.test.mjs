import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {corners} from '../src/physics/physics.js'
import {createState,shiftGear,step} from '../src/physics/motor.js'
import {contactFrame,impulse,grounded,staysOutside} from '../src/physics/contact-response.js'
import {section} from '../src/physics/vehicle-outline.js'
import {makeLayout} from '../src/scenes/garage/layout.js'

const seal=driverCars.find(c=>c.id==='sealdmi')
const near=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b} ± ${tol}`)
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const input={physicalContact:true,creep:false,gas:true}
const kinetic=(v,car)=>(v.vx**2+v.vz**2+(car.w**2+car.l**2)/12*v.omega**2)/2

test('a settled bumper still rechecks the obstacle on every input, even with no change to the pedals',()=>{
  const wall={x:0,z:-seal.l/2-.3,w:12,l:.2,name:'挡墙'}
  const room={start:{x:0,z:0,yaw:0},walls:[wall],obstacles:[wall]}
  const s={...createState(room,seal),gear:'D'}
  const pedal={...input,realistic:true}
  step(s,room,seal,pedal,3)
  assert.ok(s.hit&&s.rigid.still)
  const stopped=structuredClone(s),pose=s.pose
  step(s,room,seal,pedal,.25)
  for(let i=0;i<30;i++)step(stopped,room,seal,pedal,1/120)
  assert.deepEqual(s,stopped)
  assert.equal(s.pose,pose)
  room.obstacles.length=0
  step(s,room,seal,pedal,.08)
  assert.ok(!s.hit&&s.v>0&&s.pose.z<pose.z)
})

test('narrow alley: sustained pressure on the ET5 settles without creeping sideways or locking out reverse',()=>{
  const layout=makeLayout(21,seal)
  layout.includeMirrors=true
  for(const fps of [20,30,59,120])for(const gas of [false,true]){
    const s=createState(layout,seal)
    s.gear='D'
    const cmd={physicalContact:true,realistic:true,creep:true,gas}
    step(s,layout,seal,{...cmd,gas:.25},.5)
    for(let i=0;i<2*fps;i++)step(s,layout,seal,cmd,1/fps)
    assert.match(s.contact.name,/ET5/)
    assert.ok(s.rigid.still&&s.hit&&!s.hold&&s.gap>=0)
    const {pose,roll}=s
    for(let i=0;i<10;i++){
      step(s,layout,seal,{...cmd,onImpact:()=>assert.fail('repeated bump')},1/fps)
      assert.equal(s.v,0)
      assert.deepEqual(s.pose,pose)
      assert.deepEqual(s.roll,roll)
    }
    assert.equal(shiftGear(s,'R',false,true),undefined)
    step(s,layout,seal,{...cmd,gas:true},.6)
    assert.ok(s.v<0&&s.gap>.1&&!s.hit)
  }
})

test('inelastic single-contact impulse removes only closing speed, changes yaw at a corner and cannot add kinetic energy',()=>{
  const a={x:0,z:0,w:2,l:4,yaw:0},body={...a,rear:.8},wall={x:0,z:-2.1,w:12,l:.2}
  let frame=contactFrame(a,wall,a)
  near(frame.n.x,0);near(frame.n.z,1);near(frame.x,0)
  const straight={vx:0,vz:-2,omega:0}
  near(kinetic(impulse(straight,frame,a,body),body),0)
  const pass={vx:1.8,vz:0,omega:0};assert.deepEqual(impulse(pass,frame,a,body),pass)
  const post={...wall,x:.8,w:.2}
  frame=contactFrame(a,post,a)
  const out=impulse(straight,frame,a,body)
  assert.ok(Math.abs(out.omega)>.15)
  for(const yaw of [-.42,0,.09,.6])for(const x of [-2,-.05,0,1.7])for(const z of [-2,-.5,.9]){
    const v={vx:x,vz:z,omega:yaw},w=impulse(v,frame,a,body)
    const {x:nx,z:nz}=frame.n,arm=(frame.x-a.x)*nz-(frame.z-a.z)*nx
    assert.ok(w.vx*nx+w.vz*nz+w.omega*arm>=-1e-9)
    assert.ok(kinetic(w,body)<=kinetic(v,body)+1e-10)
    assert.ok(kinetic(grounded(v,a,body,.24,0,3.4,.01),body)<=kinetic(v,body)+1e-10)
  }
})

test('a touching parallel/away sweep is safe; a spinning or inward corner is not',()=>{
  const a={x:0,z:0,w:2,l:4,yaw:0},b={x:0,z:-2.1,w:20,l:.2},n={x:0,z:1}
  for(const [vx,vz,omega,ok] of [[2,0,0,true],[2,.7,0,true],[2,-.1,0,false],[1,0,.3,false],[1,0,-.3,false]]){
    assert.equal(staysOutside(a,b,a,{vx,vz,omega},n,1/120),ok)
  }
})

for(const car of driverCars)test(car.id+' · forward wall at 7 km/h, sustained throttle does not bank momentum; reverse clears it',()=>{
  const wall={x:0,z:-4,w:30,l:.10},layout={start:{x:0,z:0,yaw:0},walls:[wall],obstacles:[wall],includeMirrors:true}
  const s=createState(layout,car);s.gear='D'
  const t=step(s,layout,car,input,3)
  assert.ok(t>0&&t<3&&s.hit)
  const p={...s.pose}
  step(s,layout,car,input,.7)
  near(s.v,0);assert.equal(s.hold,false);assert.equal(s.gear,'D')
  near(distance(s.pose,p),0,1e-6)
  const body=section(car,s.pose)?.outline||corners({...car,...s.pose})
  assert.ok(Math.min(...body.map(p=>p.z))>=wall.z+wall.l/2-1e-8)
  assert.match(shiftGear(s,'R',true),/松开油门/)
  assert.equal(shiftGear(s,'R',false),undefined)
  step(s,layout,car,input,.5)
  assert.ok(s.v<0&&s.gap>.15&&!s.hit)
})

test('reverse centre impulse against a thin post and a fixed parked neighbour does not teleport, move the neighbour or select Park',()=>{
  for(const target of [{x:0,z:3,w:.25,l:.06,h:2,name:'立柱'}, {...seal,x:0,z:6,yaw:0,name:'邻车'}]){
    const l={start:{x:0,z:0,yaw:0},obstacles:[target],pillars:[],parked:[],includeMirrors:true}
    l[target.wb?'parked':'pillars']=[target]
    const original=structuredClone(target),s=createState(l,seal)
    const touch=step(s,l,seal,input,3.5)
    assert.ok(touch>0&&touch<3.5&&s.hit);assert.equal(s.gear,'R')
    assert.ok(s.pose.z<2&&Math.abs(s.v)<1e-6&&!s.hold)
    assert.equal(s.contact.name,target.name);assert.deepEqual(target,original)
    const p=s.pose;shiftGear(s,'D',false);step(s,l,seal,input,.45)
    assert.ok(s.pose.z<p.z-.1&&!s.hit)
  }
})

test('actual lesson 21: reverse at +180° and graze the courtyard wall without a false zero-time lock or phantom speed',()=>{
  const layout=makeLayout(21,seal);layout.includeMirrors=true
  const s=createState(layout,seal);s.wheel=180
  let t,pose,frame,seen=0
  const pedal={...input,target:180,held:true}
  for(let i=0;i<240;i++){
    const previous=s.pose,when=step(s,layout,seal,pedal,1/60)
    if(s.hit&&!pose){t=i/60+when;pose=s.pose;frame=i;seen++;assert.match(s.contact.name,/院墙/)}
    if(pose){
      assert.ok(s.gap>=0&&s.gear==='R'&&!s.hold)
      const pts=section(seal,s.pose)?.outline||corners({...seal,...s.pose})
      const wall=layout.walls.find(o=>o.name==='右侧前段院墙')
      if(Math.min(...pts.map(p=>p.x))>wall.x-wall.w/2)
        assert.ok(Math.max(...pts.map(p=>p.z))<=wall.z-wall.l/2+2e-7)
      if(i===frame+24){
        near(t,2.064894,2e-5)
        assert.ok(distance(s.pose,pose)>.64&&Math.abs(s.v)>1.5)
        near(60*distance(s.pose,previous),Math.abs(s.v),.04)
        seen++
      }
    }
  }
  assert.equal(seen,2)
})

test('fixed high-dt glancing sweep retains tangential travel but does not penetrate a second, thin barrier',()=>{
  const wall={x:0,z:-4,w:60,l:.08,name:'墙面'},post={x:4.40,z:0,w:.08,l:30,name:'薄挡板'}
  const room={start:{x:0,z:-2.72,yaw:Math.PI*.46},walls:[wall,post],obstacles:[wall,post],includeMirrors:true}
  function run(hz){
    const s=createState(room,seal);s.gear='D'
    for(let i=0;i<hz*3;i++){
      step(s,room,seal,input,1/hz)
      const body=section(seal,s.pose)?.outline||corners({...s.pose,...seal})
      assert.ok(Math.max(...body.map(p=>p.x))<=post.x-post.w/2+2e-7)
      assert.ok(Math.min(...body.map(p=>p.z))>=wall.z+wall.l/2-2e-7)
    }
    return s
  }
  const a=run(1),b=run(60)
  near(distance(a.pose,b.pose),0,2e-5);near(a.pose.yaw,b.pose.yaw,2e-5)
  const pose=b.pose;step(b,room,seal,input,.5)
  assert.ok(distance(b.pose,pose)<.2)
})

test('without contact all three cars retain exact original free-space trajectory, pedals, steering and wheel roll both forward and reverse',()=>{
  for(const car of driverCars)for(const gear of ['D','R']){
    const l={start:{x:0,z:0,yaw:.32},obstacles:[]},a=createState(l,car),b=createState(l,car)
    a.gear=b.gear=gear
    for(const [dt,cmd] of [[.9,{gas:.48,steering:1}],[.37,{gas:true,target:-44}],[.5,{brake:.7}],[.4,{target:0}]]){
      step(a,l,car,cmd,dt);step(b,l,car,{...cmd,physicalContact:true},dt)
      assert.deepEqual(b,a)
    }
  }
})
