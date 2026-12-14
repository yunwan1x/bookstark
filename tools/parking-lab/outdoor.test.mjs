import test from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {driverCars} from './drivers.js'
import {scenes,makeLayout} from './layout.js'
import {outdoorScenes,carMetrics} from './outdoor-layout.js'
import {demoFrames} from './motor.js'
import {milestones} from './lesson.js'
import {sceneMenu,siteInfo} from './scene-picker.js'
import {assess,curvature} from './physics.js'

const vendor = new URL('../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next){
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const T=await import('three')
const {makePhysicsXray}=await import('./physics-xray.js')
hook?.deregister()

test('室外极限工况：8 关索引紧接地下车库 14 关，场景菜单自动切换标签页',()=>{
  assert.equal(outdoorScenes.length,8)
  assert.equal(scenes.length,22)
  for(let i=0;i<14;i++)assert.ok(!scenes[i].outdoor)
  for(let i=14;i<22;i++)assert.ok(scenes[i].outdoor)

  const indoorHtml=sceneMenu(0,scenes.map(()=>''))
  assert.match(indoorHtml,/data-env="indoor" aria-selected="true"/)
  assert.match(indoorHtml,/data-env-panel="outdoor" hidden/)

  const outdoorHtml=sceneMenu(17,scenes.map(()=>''))
  assert.match(outdoorHtml,/data-env="outdoor" aria-selected="true"/)
  assert.match(outdoorHtml,/data-env-panel="indoor" hidden/)
})

test('车型结构物理指标：长轴距车型满舵内轮差显著大于短轴距两厢车',()=>{
  const su7=carMetrics(driverCars.find(c=>c.id==='su7'))
  const golf=carMetrics(driverCars.find(c=>c.id==='golf'))
  assert.ok(Math.abs(su7.innerDiff-1.199)<0.01,'SU7 innerDiff '+su7.innerDiff)
  assert.ok(Math.abs(golf.innerDiff-0.960)<0.01,'Golf innerDiff '+golf.innerDiff)
  assert.ok(su7.innerDiff-golf.innerDiff>0.22)
  assert.ok(su7.sweptWidth>3.3 && golf.sweptWidth>2.9)
})

for(const car of driverCars){
  test(car.name+' · 8 大室外极限工况完整示范、分段口诀与里程碑单调校验',()=>{
    for(let i=14;i<scenes.length;i++){
      const layout=makeLayout(i,car)
      layout.includeMirrors=true
      assert.ok(layout.outdoor&&layout.phases.length>=3)
      assert.ok(siteInfo(layout).length>8&&!/undefined|NaN/.test(siteInfo(layout)))
      const frames=demoFrames(layout,car)
      assert.ok(frames.every(f=>!f.hit&&f.gap>=0.09),scenes[i].name+' min gap too low')
      const end=assess(frames.at(-1).pose,car,layout.target)
      assert.ok(end.inside&&Math.abs(end.angle)<1e-6&&frames.at(-1).gear==='P')
      const marks=milestones(i,frames,layout)
      assert.ok(marks.length>=3)
      for(let k=1;k<marks.length;k++)assert.ok(marks[k][0]>marks[k-1][0])
      for(const [,label,tip] of marks){
        assert.ok(label.length>0&&tip.includes('「')&&tip.includes('」'))
      }
    }
  })
}

test('物理透视层：唯一 ICR 标记严格落在后轴延长线上，距后轴中点恰好为 1/|k|',()=>{
  const scene=new T.Scene()
  const xray=makePhysicsXray(scene)
  const car=driverCars[0]
  xray.update(false,{pose:{x:0,z:0,yaw:0},wheel:car.lock,gear:'D'},car)
  assert.equal(xray.group.visible,false)
  xray.update(true,{pose:{x:1.5,z:-2.0,yaw:0},wheel:car.lock,gear:'D'},car)
  assert.equal(xray.group.visible,true)
  const icr=xray.group.children[0].position
  const R=1/curvature(car,car.lock)
  const rearZ=car.l/2-car.rear
  assert.ok(Math.abs(icr.x-(1.5+R))<1e-6)
  assert.ok(Math.abs(icr.z-(-2.0+rearZ))<1e-6)
  xray.update(true,{pose:{x:0,z:0,yaw:0},wheel:0,gear:'D'},car)
  assert.equal(xray.group.visible,false)
})
