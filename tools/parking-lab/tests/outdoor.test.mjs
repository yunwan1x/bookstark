import test from 'node:test'
import assert from 'node:assert/strict'
import * as nodeModule from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {scenes,makeLayout} from '../src/scenes/garage/layout.js'
import {outdoorScenes,carMetrics} from '../src/scenes/outdoor/outdoor-layout.js'
import {paintedBays} from '../src/scenes/garage/bay-paint.js'
import {demoFrames} from '../src/physics/motor.js'
import {initialOrbit} from '../src/vehicles/exterior.js'
import {alleyLines} from '../src/scenes/garage/alley-lines.js'
import {milestones} from '../src/training/lesson.js'
import {sceneMenu,siteInfo} from '../src/ui/scene-picker.js'
import {advance,assess,curvature} from '../src/physics/physics.js'

const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next){
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const T=await import('three')
const {makePhysicsXray}=await import('../src/physics/physics-xray.js')
const {makeCornerMirror,cornerDrop}=await import('../src/mirrors/corner-mirror.js')
const {driverCamera}=await import('../src/mirrors/optics.js')
hook?.deregister()

test('地库 14 组起点与停稳帧的自动机位都在外围墙以内',()=>{
  for(const car of driverCars)for(let i=0;i<14;i++){
    const layout=makeLayout(i,car)
    const route=demoFrames(layout,car,{keyframesOnly:true})
    for(const {pose} of [route[0],route.at(-1)])for(const aspect of [16/9,916/468,390/600]){
      const heading=pose.yaw+initialOrbit(pose,car,layout,aspect)
      const x=pose.x-7.9*Math.sin(heading),z=pose.z+7.9*Math.cos(heading)
      assert.ok(Math.abs(x)<23&&Math.abs(z)<9.1,car.id+' / '+i+' / '+aspect)
    }
  }
})

test('从胡同示范停稳后的机位观察，架空线不横过车身',()=>{
  for(const car of driverCars)for(const i of [17,18,19,21]){
    const layout=makeLayout(i,car)
    const {pose}=demoFrames(layout,car,{keyframesOnly:true}).at(-1)
    const heading=pose.yaw+initialOrbit(pose,car,layout)
    const ex=pose.x-Math.sin(heading)*6.8,ez=pose.z+Math.cos(heading)*6.8
    if(i===21)assert.ok(Math.abs(ez)<2,car.id+' 会车终点应从巷道上方看向墙边豁口')
    const c=Math.cos(pose.yaw),s=Math.sin(pose.yaw)
    // Independently sample the spans in screen projection at sill height.
    for(const {points} of alleyLines)for(let j=1;j<points.length;j++){
      const a=points[j-1],b=points[j]
      for(let n=0;n<16;n++){
        const u=n/16,h=a[1]+u*(b[1]-a[1])
        const scale=(8.2-.42*car.h)/(8.2-h)
        const dx=ex-pose.x+(a[0]+u*(b[0]-a[0])-ex)*scale
        const dz=ez-pose.z+(a[2]+u*(b[2]-a[2])-ez)*scale
        assert.ok(Math.abs(c*dx+s*dz)>car.w/2||Math.abs(c*dz-s*dx)>car.l/2,car.id+' / '+i)
      }
    }
  }
})

test('地库入库后能通过车色辨认紧邻的同款车，车型和车位不变',()=>{
  for(const car of driverCars)for(const i of [0,1,3,4,7,8,9,10,11,12,13]){
    const {parked,target}=makeLayout(i,car)
    for(const p of parked){
      if(p.id===car.id&&Math.hypot(p.x-target.x,p.z-target.z)<3.2)
        assert.notEqual(p.color,car.color,car.id+' / '+i)
    }
  }
  const su7=driverCars.find(c=>c.id==='su7')
  const adjacent=makeLayout(3,su7).parked.find(p=>p.x===2.75&&p.z===-6.15)
  assert.equal(adjacent.id,'su7')
  assert.notEqual(adjacent.color,su7.color)
})

test('街边与露天车位共用一条分隔线，练习目标与原邻车位置不变',()=>{
  for(const car of driverCars)for(const i of [14,15,16,20]){
    const layout=makeLayout(i,car),original=structuredClone(layout.bays)
    const lines=paintedBays(layout),parallel=i<=15
    assert.deepEqual(layout.bays,original)
    assert.ok(lines.includes(layout.slot))
    for(const s of [1,-1]){
      const row=lines.filter(b=>s*b.z>0).sort((a,b)=>a.x-b.x)
      for(const [j,b] of row.entries()){
        assert.ok(b.w>1.95&&b.l>4.65)
        const a=row[j-1]
        if(!a)continue
        assert.ok(Math.abs(a.z-b.z)<1e-8)
        assert.ok(Math.abs(parallel?a.w-b.w:a.l-b.l)<1e-8)
        assert.ok(Math.abs(a.x+(parallel?a.l+b.l:a.w+b.w)/2-b.x)<1e-8)
      }
    }
  }
})

test('老街对侧车身留在白线内，露天车位后方的店铺和盲道互不穿插',()=>{
  for(const car of driverCars)for(const index of [14,15,20]){
    const layout=makeLayout(index,car),spec=layout.outdoorSpec
    const front=Math.max(...spec.buildings.filter(b=>b.z<0).map(b=>b.z+b.l/2+.186))
    const opposite=paintedBays(layout).filter(b=>b.z<0)
    for(const v of layout.parked.filter(v=>v.z<0)){
      const bay=opposite.find(b=>Math.abs(v.x-b.x)<.1)
      const back=v.z-(index===20?v.l:v.w)/2
      assert.ok(back>bay.z-(index===20?bay.l:bay.w)/2+.0475)
      assert.ok(back>front)
    }
    if(index===20){
      const apron=spec.sidewalks.find(b=>b.z<0)
      assert.ok(apron.l>1.5&&apron.z+apron.l<spec.roads[0].z-.0475)
      assert.ok(Math.abs(front+9.1)<.0001)
    }else{
      const kerb=layout.walls.find(b=>b.z<0)
      assert.ok(Math.abs(kerb.z+kerb.l/2-spec.roads[0].z)<.0001)
      assert.ok(kerb.z-kerb.l/2-.27-.156>front)
      assert.ok(layout.obstacles.includes(kerb))
    }
  }
})

test('顶部按钮仅在与凸面镜投影相交时下移，离开镜面即恢复',()=>{
  const car=driverCars[0],layout=makeLayout(17,car)
  const {rimPoints}=makeCornerMirror(layout.outdoorSpec.convexMirror)
  function project(w,h,fov,ds,look=0,headPitch=0){
    const cfg={neck:true,seat:0,height:0,side:0,fov,look,headPitch}
    const pose={...layout.start,z:layout.start.z-ds}
    const cam=driverCamera(new T.PerspectiveCamera(),pose,car,cfg,w/h)
    return rimPoints.map(v=>{
      const p=v.clone().project(cam)
      return {x:w*(1+p.x)/2,y:h*(1-p.y)/2}
    })
  }
  const seat=[{left:1397,right:1500,top:24,bottom:76}]
  assert.equal(cornerDrop(project(1800,1024,75,0),seat),0)
  assert.ok(cornerDrop(project(1800,1024,75,4.2),seat)>65)
  assert.equal(cornerDrop(project(1800,1024,75,4.2,.42,.31),seat),0)
  const view=[{left:540,right:626,top:8,bottom:38}]
  assert.ok(cornerDrop(project(844,390,104,5.2),view)>45)
  assert.equal(cornerDrop(project(844,390,104,0),view),0)
  const diamond=[{x:0,y:-3},{x:3,y:0},{x:0,y:3},{x:-3,y:0}]
  assert.equal(cornerDrop(diamond,[{top:2,bottom:4,left:2,right:4}]),0)
})

test('胡同反光镜中心显示出口，反射按车辆占用的面更新，换场景释放纹理',()=>{
  const car=driverCars[0],layout=makeLayout(17,car)
  const cm=layout.outdoorSpec.convexMirror
  const {head,captureCorner}=makeCornerMirror(cm)
  const glass=head.getObjectByName('Corner glass')
  head.updateMatrixWorld()
  const centre=glass.localToWorld(new T.Vector3(0,glass.geometry.parameters.radius,0))
  const eye=new T.Vector3(cm.aimX,1.18,cm.aimZ)
  const n=new T.Vector3(0,1,0).transformDirection(glass.matrixWorld)
  const reflected=centre.clone().sub(eye).normalize().reflect(n)
  const exit=new T.Vector3(cm.exitX,.96,cm.exitZ)
  assert.ok(centre.distanceTo(new T.Vector3(cm.x,2.18,cm.z))<1e-8)
  assert.ok(reflected.angleTo(exit.sub(centre))<1e-7)
  assert.ok(reflected.x>.98&&reflected.y<0)
  const target={visible:true},player={},calls=[]
  let closed=0
  function paint(lens,cube,body,traces,overlay,side,face){
    assert.ok(!head.visible&&!target.visible&&body&&!traces&&!overlay&&!side)
    assert.equal(cube.texture,glass.material.uniforms.street.value)
    if(!calls.length)cube.addEventListener('dispose',()=>closed++)
    calls.push(face)
  }
  const capture=(pose,prop)=>captureCorner(paint,pose,prop,target,player,car)
  capture(layout.start)
  assert.deepEqual(calls,[0,1,2,3,4,5])
  assert.ok(head.visible&&target.visible)
  capture(layout.start)
  assert.equal(calls.length,6)
  capture({...layout.start,z:layout.start.z-.16})
  assert.deepEqual(calls.slice(6),[4])
  capture({x:5,z:-2.2,yaw:Math.PI/2})
  assert.deepEqual(calls.slice(7),[0,4])
  capture(layout.start,{x:0,z:-2,h:.8})
  assert.equal(calls.length,15)
  glass.material.dispose()
  assert.equal(closed,1)
})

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
  assert.ok(Math.abs(su7.innerDiff-1.202)<0.0001,'SU7 innerDiff '+su7.innerDiff)
  assert.ok(Math.abs(golf.innerDiff-0.948)<0.0001,'Golf innerDiff '+golf.innerDiff)
  assert.ok(su7.innerDiff-golf.innerDiff>0.22)
  assert.ok(su7.sweptWidth>3.3 && golf.sweptWidth>2.9)
})

test('内轮差带从当前拖后轮心延伸到同一次转动后的领前轮心，浅转向不超出 8 米预览',()=>{
  const xray=makePhysicsXray(new T.Scene())
  const hub=(p,x,z)=>[p.x+Math.cos(p.yaw)*x-Math.sin(p.yaw)*z,p.z+Math.sin(p.yaw)*x+Math.cos(p.yaw)*z]
  for(const car of driverCars)for(const side of [-1,1])for(const dir of [-1,1])for(const wheel of [side*car.lock,side*9]){
    const pose={x:13,z:-18,yaw:side*2.9}
    xray.update(true,{pose,wheel,gear:dir<0?'R':'D'},car)
    const ribbon=xray.group.children[2].geometry.attributes.position
    const ds=dir*Math.min(.85/Math.abs(curvature(car,wheel)),8)
    const end=advance(pose,car,wheel,ds)
    const at=(p,front)=>hub(p,side*(front?car.track:car.rearTrack)/2,car.l/2-car.rear-(front?car.wb:0))
    for(const [i,[x,z]] of [[dir<0?1:0,at(pose,dir<0)],[ribbon.count-(dir<0?2:1),at(end,dir>0)]]){
      assert.ok(Math.hypot(ribbon.getX(i)-x,ribbon.getZ(i)-z)<3e-6)
    }
    for(const mesh of xray.group.children.slice(1))assert.equal(mesh.frustumCulled,false)
  }
})

test('内轮差及透视带与左右打满时前后轮各自轮心到瞬心的距离一致',()=>{
  const xray=makePhysicsXray(new T.Scene())
  for(const car of [...driverCars,{...driverCars[1],rearTrack:1.3}]){
    for(const side of [-1,1]){
      const pose={x:0,z:car.rear-car.l/2,yaw:0}
      xray.update(true,{pose,wheel:side*car.lock,gear:'R'},car)
      const centre=xray.group.children[0].position
      const rear=Math.abs(centre.x-side*car.rearTrack/2)
      const front=Math.hypot(centre.x-side*car.track/2,car.wb)
      assert.ok(Math.abs(front-rear-carMetrics(car).innerDiff)<1e-9)
      const ribbon=xray.group.children[2].geometry.attributes.position
      for(let i=0;i<ribbon.count;i++){
        const radius=Math.hypot(ribbon.getX(i)-centre.x,ribbon.getZ(i)-centre.z)
        assert.ok(Math.abs(radius-(i%2?front:rear))<1e-6)
      }
    }
  }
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
