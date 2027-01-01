import test from 'node:test'
import assert from 'node:assert/strict'
import {driverCars} from '../src/controls/drivers.js'
import {createState,step} from '../src/physics/motor.js'
import {maxDents,parkingDamage,highwayDamage} from '../src/physics/body-damage.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'
import {damageCamera} from '../src/vehicles/exterior.js'
import {bindDamage} from '../src/vehicles/paint-damage.js'

const seal=driverCars.find(c=>c.id==='sealdmi')
const pose={x:0,z:0,yaw:0}
const cmd={physicalContact:true,gas:true,held:true,realistic:true}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-5,a+' vs '+b)

test('实际倒车撞右后角，伤痕跟随车身而不改变碰撞响应',()=>{
  const layout=makeLayout(1,seal)
  layout.includeMirrors=true
  const s=createState(layout,seal)
  s.wheel=180
  const control=structuredClone(s)
  for(let i=0;i<195;i++){
    step(s,layout,seal,{...cmd,onImpact:(...args)=>parkingDamage(s,seal,...args)},1/60)
    step(control,layout,seal,cmd,1/60)
  }
  const {damage,...motion}=s
  assert.deepEqual(motion,control)
  assert.equal(damage.length,1)
  const m=damage[0]
  assert.ok(m.x>.6&&m.z>2&&m.nx>0&&m.nz>0)
  assert.ok(m.dent>.02&&m.dent<.06&&m.drag<-.1)
  assert.equal(m.paint,layout.parked.find(o=>o.id==='et5').color)
})

test('正面撞墙无横向拖漆，停住后持续踩油门不会重复凹陷',()=>{
  const wall={x:0,z:-seal.l/2-.5,w:12,l:.2}
  const room={start:pose,obstacles:[wall],walls:[wall]}
  const s={...createState(room,seal),gear:'D'}
  const drive={...cmd,onImpact:(...args)=>parkingDamage(s,seal,...args)}
  step(s,room,seal,drive,2)
  const old=s.damage
  assert.ok(old[0].dent>0&&old[0].nz<-.99)
  near(old[0].drag,0)
  step(s,room,seal,drive,1)
  assert.equal(s.damage,old)
  assert.equal(createState(room,seal).damage,undefined)
})

test('三辆车同样向右打半圈倒车，斜擦更长而正向撞击更深',()=>{
  function reverse(id){
    const car=driverCars.find(c=>c.id===id)
    const layout=makeLayout(1,car)
    layout.includeMirrors=true
    const s=createState(layout,car)
    s.wheel=180
    const drive={...cmd,creep:true,onImpact:(...args)=>parkingDamage(s,car,...args)}
    for(let i=0;i<300&&!s.damage;i++)step(s,layout,car,drive,1/60)
    assert.equal(s.damage?.[0].part,'右后角')
    return s.damage[0]
  }
  const glancing=reverse('su7'),middle=reverse('golf'),direct=reverse('sealdmi')
  assert.ok(Math.abs(glancing.drag)>Math.abs(middle.drag)&&Math.abs(middle.drag)>Math.abs(direct.drag))
  assert.ok(glancing.dent<middle.dent&&middle.dent<direct.dent)
})

test('低速擦过、轮胎、限位器、低于保险杠的接触和镜壳分开处理',()=>{
  const s={},frame={x:seal.w/2,z:0,n:{x:-1,z:0}}
  const touch=(part,o,closing,slide=0)=>parkingDamage(s,seal,o,closing,{pose,part,a:{y:1.06}},frame,slide)
  touch('右前轮',{},2)
  touch('车尾',{kind:'wheelStop'},1.4)
  touch('车尾',{h:.08},2.1)
  touch('右侧',{},.06)
  assert.equal(s.damage,undefined)
  touch('右侧',{},.08,-1.7)
  assert.ok(s.damage[0].drag<-.5)
  assert.equal(s.damage[0].dent,0)
  touch('右后视镜',{},1.75)
  assert.equal(s.damage[0].y,1.06)
  assert.equal(s.damage[0].dent,0)
  assert.equal(s.damage[0].mirror,true)
})

test('旋转车身上的同一次刮擦只更新当前帧，旧回放、其他车和修复后材质独立',()=>{
  const s={},hit={pose:{x:7,z:10,yaw:Math.PI/2},part:'右侧'}
  const scratch=(z,speed)=>parkingDamage(s,seal,{color:0x1c3261},speed,hit,
    {x:7-z,z:10+seal.w/2,n:{x:0,z:-1}},.5)
  scratch(0,.45)
  const old={...s}
  near(old.damage[0].x,seal.w/2);near(old.damage[0].z,0)
  scratch(.016,2.1)
  assert.equal(s.damage.length,1)
  assert.ok(old.damage[0].dent<s.damage[0].dent)
  for(let j=1;j<=maxDents+1;j++)scratch(.26*j,1)
  assert.equal(s.damage.length,maxDents)
  assert.equal(old.damage.length,1)
  const u={},v={},sync=bindDamage({uniforms:u,defines:{}})
  bindDamage({uniforms:v,defines:{}})
  sync(s.damage)
  assert.equal(u.hitCount.value,maxDents)
  assert.equal(v.hitCount.value,0)
  assert.notEqual(u.hitSite.value,v.hitSite.value)
  sync(old.damage)
  near(u.hitSite.value[0],seal.w/2)
  near(u.hitAxis.value[3],old.damage[0].dent)
  sync(undefined)
  assert.equal(u.hitCount.value,0)
})

test('高速实际追尾在本车前部留下有上限的车损',()=>{
  const sim=createHighway(seal),lead=sim.traffic.find(o=>o.id===4),s={}
  lead.s=(sim.ego.l+lead.l)/2+.35
  lead.v=13
  sim.onPlayerContact=e=>{
    assert.ok(Number.isFinite(e.slideMps))
    highwayDamage(s,seal,e)
  }
  sim.tick(.2)
  const mark=s.damage[0]
  assert.ok(mark.z< -2&&mark.nz<-.9)
  assert.ok(mark.wear<=1&&mark.dent<=.106&&mark.dent>.08)
})

test('查看车损以真实伤痕为中心，贴墙时不穿墙取景',()=>{
  const mark={x:0,y:.48,z:seal.l/2,nx:0,nz:1}
  const clear=damageCamera({...pose,yaw:Math.PI/2},mark,[])
  near(clear.aim.x,-seal.l/2)
  near(clear.aim.z,0)
  assert.ok(clear.eye.x<clear.aim.x-1)
  assert.equal(damageCamera(pose,mark,[{x:0,z:seal.l/2+.18,w:7,l:.3}]),null)
})
