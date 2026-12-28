import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {readFileSync} from 'node:fs'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {credits} from '../src/vehicles/fleet.js'
import {createHighway,roadPose,rise,elevation,roadAttitude} from '../src/scenes/highway/highway-sim.js'
import {cabinPose} from '../src/scenes/highway/highway-chassis.js'
import {highwayFov} from '../src/scenes/highway/highway-ui.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {addExpress} from '../src/scenes/free/express.js'
import {coachSpec} from '../src/scenes/free/bus-duty.js'
import {tunnels} from '../src/scenes/free/valley.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,ctx,next){
  const result=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)result.format='module'
  return result
}})
const T=await import('three')
const {canopyAtlas}=await import('../src/scenes/highway/highway-texture.js')
const {groundOcclusion}=await import('../src/scenes/highway/highway-ground.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
const {makeHighwayTraffic}=await import('../src/scenes/highway/highway-traffic.js')
const {makeCar,alignContact,suspendBody}=await import('../src/vehicles/cars.js')
const {driverCamera,mirrorGeometry,roadOrbit,trainingOrbit}=await import('../src/mirrors/optics.js')
const {vehicleReflections}=await import('../src/scenes/highway/highway-glass.js')
const {reflectionCamera}=await import('../src/scenes/highway/highway-radiance.js')
const {drivingCamera}=await import('../src/scenes/highway/highway-camera.js')
const {makeCabin}=await import('../src/cockpit/cabin3d.js')
hooks.deregister()
for(const id of Object.keys(credits))
  registerMesh(id,Uint8Array.from(readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))).buffer)
const close=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} expected ${b} +/- ${tol}`)
const asVec=p=>new T.Vector3(p.x,p.y,p.z)

test('三维中线保持弧长和切线，纵坡连续，坡顶竖向加速度有限',t=>{
  let lo=1,hi=-1,peak=0
  const ds=.02
  for(let s=-1050;s<55000;s+=4.257){
    const p=roadPose(s),a=roadPose(s-ds),b=roadPose(s+ds),k=rise(s)
    close((b.y-a.y)/(2*ds),k,1e-8)
    close(asVec(a).distanceTo(asVec(b)),2*ds,1e-6)
    close(Math.sin(p.gradeAngle),k)
    close(elevation(s)-elevation(0),p.y)
    const r=roadPose(s,3.75),v=asVec(r).sub(asVec(p))
    close(Math.hypot(v.x,v.z),3.75)
    close(v.y,p.crossSlope*3.75)
    const normal=new T.Vector3(0,1,0).applyEuler(new T.Euler(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ'))
    close(v.dot(normal),0)
    close(normal.dot(asVec(b).sub(asVec(a))),0,2e-6)
    lo=Math.min(lo,k);hi=Math.max(hi,k)
    peak=Math.max(peak,Math.abs(rise(s+ds)-rise(s-ds))/(2*ds)*(120/3.6)**2)
  }
  assert.ok(lo<-.025&&hi>.025&&Math.max(-lo,hi)<.035&&peak<.25)
  t.diagnostic(JSON.stringify({lo,hi,peak}))
})

test('坡道旋转应用于相机、视轴、眼点和三面镜片，切回水平坐姿无残留',()=>{
  const camera=new T.PerspectiveCamera()
  for(const car of driverCars)for(const look of [0,-.54,.99]){
    const cfg={...defaultEye(),look,headPitch:.057,highway:true}
    const p=roadPose(715,3.75,278)
    const q=new T.Quaternion().setFromEuler(new T.Euler(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ'))
    const point=a=>a.clone().applyQuaternion(q).add(asVec(p))
    const flat={x:0,z:0,yaw:0}
    driverCamera(camera,flat,car,cfg,16/9)
    const before=camera.clone()
    driverCamera(camera,p,car,cfg,16/9)
    close(camera.position.distanceTo(point(before.position)),0)
    close(1-Math.abs(camera.quaternion.dot(before.quaternion.clone().premultiply(q))),0)
    for(let i=0;i<3;i++){
      const m=mirrorGeometry(p,car,cfg,i),b=mirrorGeometry(flat,car,cfg,i)
      for(const key of ['eye','virtual','center'])close(m[key].distanceTo(point(b[key])),0)
      for(const key of ['n','right','up'])close(m[key].distanceTo(b[key].applyQuaternion(q)),0)
    }
    driverCamera(camera,flat,car,cfg,16/9)
    close(camera.up.distanceTo(new T.Vector3(0,1,0)),0)
  }
})

test('每辆车的轮胎分别压向本车路面，低于自车地平面的对向车保持完整',t=>{
  const sim=createHighway(driverCars[0]),flow=makeHighwayTraffic()
  t.after(()=>flow.userData.dispose())
  let wheels=0,low=0,last=0
  function inspect(body,pose){
    body.updateMatrixWorld(true)
    const plane=body.userData.contactPlane,normal=new T.Vector3(plane.x,plane.y,plane.z)
    close(normal.length(),1)
    close(normal.dot(asVec(pose))+plane.w,0)
    close(normal.distanceTo(new T.Vector3(0,1,0).applyQuaternion(body.quaternion)),0)
    for(const k of ['left','right','rearLeft','rearRight']){
      const wheel=body.userData[k],a=wheel.geometry.attributes
      assert.equal(wheel.material.uniforms.contactPlane.value,plane)
      const vertex=new T.Vector3()
      let count=0,clipped=0,min=1
      for(let j=0;j<a.position.count;j++){
        if(a.surface.getX(j)!==6)continue
        vertex.fromBufferAttribute(a.position,j).applyMatrix4(wheel.matrixWorld)
        const y=normal.dot(vertex)+plane.w
        min=Math.min(min,y)
        if(y<0)clipped++
        count++
      }
      assert.ok(min<.005&&min>-.06&&clipped/count<.3,`rubber ${min} ${clipped}/${count}`)
      if(pose.y<-.48)low++
      wheels++
    }
  }
  const ego=makeCar(driverCars[0])
  for(const time of [0,11.76,38.5,65.3]){
    sim.tick(time-last);last=time
    const v=sim.ego
    ego.position.copy(asVec(v));ego.rotation.set(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')
    alignContact(ego,v)
    inspect(ego,v)
    flow.userData.update(sim)
    for(const a of sim.traffic){
      const body=flow.getObjectByName('Highway car '+a.id)
      if(body)inspect(body,a)
    }
  }
  assert.ok(low>=4)
  t.diagnostic(JSON.stringify({wheels,low}))
})

test('过弯、对向和变道的车轮共用路面法线，悬架俯仰侧倾只传给车身与驾驶位',()=>{
  const rotation=p=>new T.Quaternion().setFromEuler(new T.Euler(p.gradeAngle,-p.yaw,p.bankAngle,'YXZ'))
  const normal=p=>new T.Vector3(0,1,0).applyQuaternion(rotation(p))
  for(const s of [100,315,402,787,1453,3157,5319,8783,11994]){
    const lane=roadPose(s,-10.5,s),up=normal(lane)
    for(const a of [-.054,0,.06,Math.PI]){
      const state={yaw:lane.yaw+a}
      roadAttitude(state,lane)
      close(normal(state).distanceTo(up),0)
    }
  }
  for(const car of driverCars){
    const model=makeCar(car),sim=createHighway(car)
    assert.ok(model.userData.sprung.length)
    for(let j=0;j<40;j++){
      sim.tick(.5)
      const v=sim.ego,pose=cabinPose(v)
      model.position.copy(asVec(v));model.quaternion.copy(rotation(v))
      alignContact(model,v)
      suspendBody(model,pose)
      model.updateMatrixWorld(true)
      const world=m=>m.getWorldQuaternion(new T.Quaternion())
      for(const shell of model.userData.sprung)close(1-Math.abs(world(shell).dot(rotation(pose))),0)
      for(const key of ['left','right','rearLeft','rearRight']){
        close(1-Math.abs(world(model.userData[key]).dot(rotation(v))),0)
      }
      close(new T.Vector3().copy(model.userData.contactPlane).distanceTo(normal(v)),0)
    }
  }
})

test('植被裁切按每幅 WebP 的实际像素缩放，树冠不会串入相邻的图块',t=>{
  const old=globalThis.document,draw=[]
  t.after(()=>{if(old===undefined)delete globalThis.document;else globalThis.document=old})
  globalThis.document={createElement:()=>({getContext:()=>({drawImage(...args){draw.push(args)}})})}
  const forest={naturalWidth:1254,naturalHeight:1254}
  const thicket={width:642,height:642}
  const copse={naturalWidth:1170,naturalHeight:1170}
  const sprays={naturalWidth:1192,naturalHeight:1192}
  const result=canopyAtlas({forest,thicket,copse,sprays})
  assert.equal(draw.length,16)
  for(const [i,[img,x,y,w,h,u,v,a,b]] of draw.entries()){
    assert.equal(img,[forest,thicket,copse,sprays][Math.floor(i/4)])
    assert.ok(x>=0&&y>=0&&x+w<=(img.naturalWidth??img.width)+1e-6&&y+h<=(img.naturalHeight??img.height)+1e-6)
    assert.deepEqual([u,v,a,b],[(i%4)*512+6,Math.floor(i/4)*512+6,500,500])
  }
  close(draw[8][3],626*1170/1254)
  assert.ok(draw[8][1]+draw[8][3]<draw[9][1])
  assert.equal(result.image.height,2048)
  result.dispose()
})

test('树根阴影跨图集首尾，路段循环后旧阴影被清除',()=>{
  const shade=groundOcclusion(12,180),data=shade.map.image.data
  const row=shade.map.image.width,mid=row/2+10
  shade.update([{userData:{plants:[[0,5,8,4]]}}])
  assert.ok(data[mid]<150&&data[data.length-row+mid]<150)
  const copy=data.slice()
  shade.update([{userData:{plants:[[2160,5,8,4]]}}])
  assert.deepEqual(data,copy)
  shade.update([])
  assert.ok(data.every(k=>k===255))
  shade.map.dispose()
})

test('自动看镜时扩大镜片在屏幕上的占比，手动视角设定不变',()=>{
  const cot=f=>1/Math.tan(f*Math.PI/360)
  for(const a of [9/16,4/3,16/9,2.24]){
    const cfg=defaultEye(),before=highwayFov(cfg,a)
    const after=highwayFov(cfg,a,1.32)
    close(cot(after)/cot(before),2.32)
    assert.equal(highwayFov({...cfg,fov:91,autoFov:false},a,1.32),91)
    assert.ok(before<=106&&after>24)
  }
})

test('座舱材质按场景独立，玻璃不会截获点镜射线，共享内饰的贴图只释放一次',()=>{
  const car=driverCars[0],textures={interior:{width:1152,height:1152},leather:{width:1024,height:1024}}
  const cabin=makeCabin(car,textures,true),parking=makeCabin(car,textures)
  const trim=cabin.children[0].material
  assert.equal(trim.uniforms.leatherMap.value.image,textures.interior)
  assert.equal(parking.children[0].material.uniforms.leatherMap.value.image,textures.interior)
  assert.notEqual(trim,parking.children[0].material)
  const road=new T.Group(),boards=new T.Mesh()
  boards.name='boards';road.add(boards)
  vehicleReflections(cabin,new T.Group(),new T.Group(),road,car,new T.Texture(),.5)
  for(const name of ['Laminated front glass','Tapered side glass']){
    const sheet=cabin.getObjectByName(name)
    assert.ok(sheet.material.transparent&&!sheet.material.depthWrite)
    assert.notEqual(sheet.raycast,T.Mesh.prototype.raycast)
  }
  let disposed=0
  trim.uniforms.leatherMap.value.addEventListener('dispose',()=>disposed++)
  cabin.traverse(m=>m.material?.dispose())
  assert.equal(disposed,1)
})

test('机盖反射相机按分辨率重设深度图，放大后视镜时不绘制，卸载释放',()=>{
  const car=driverCars[0],state={highway:createHighway(car)},probe=reflectionCamera(car,true)
  const cfg={look:0,view:0,expand:-1}
  let calls=0,last
  function paint(lens,target,body){
    calls++;last=target
    assert.equal(body,false)
    assert.equal(target.width,2*target.height)
    assert.equal(lens.aspect,2)
    assert.equal(probe.uniforms.captureOn.value,0)
  }
  for(const width of [1920,892,514]){
    probe.draw(paint,state,cfg,width)
    assert.equal(probe.uniforms.captureZ.value,last.depthTexture)
    assert.equal(probe.uniforms.captureOn.value,1)
    assert.ok(probe.uniforms.probeMatrix.value.elements.every(Number.isFinite))
  }
  probe.draw(paint,state,{...cfg,expand:1},1920)
  assert.equal(calls,3)
  let disposed=false
  last.addEventListener('dispose',()=>disposed=true)
  probe.dispose()
  assert.ok(disposed)
})

test('短曝光只在行驶时启用，重新分配视口后保持颜色、深度与主画布一致',()=>{
  const car=driverCars[0],sim=createHighway(car)
  const cam=new T.PerspectiveCamera(65,1.6,.045,1700),scene=new T.Scene(),frames=[]
  let flushes=0
  const renderer={capabilities:{maxSamples:4},domElement:{width:1280,height:720},
    getContext:()=>({flush(){flushes++}}),
    setRenderTarget(rt){this.target=rt},clear(){},render(obj,eye){eye.updateMatrixWorld(true);frames.push([obj,this.target])}}
  const lens=drivingCamera(renderer,car,true)
  for(const [stop,compact] of [[false,false],[false,true],[true,false]]){
    frames.length=flushes=0
    lens.render(scene,cam,sim,stop,0,compact)
    assert.equal(flushes,compact?1:0)
    assert.equal(frames.length,3)
    const target=frames[0][1],uniforms=frames[2][0].material.uniforms
    assert.equal(target.samples,compact?0:4)
    assert.equal(target.width,renderer.domElement.width)
    assert.equal(target.height,renderer.domElement.height)
    assert.equal(uniforms.depthImage.value,target.depthTexture)
    assert.equal(uniforms.duration.value,stop?0:1/800)
    assert.equal(frames[2][0].material.defines.PARKING_LENS,undefined)
    assert.equal(frames[2][1],null)
    Object.assign(renderer.domElement,{width:412,height:915})
  }
  lens.dispose()
})

test('停车相机只在分帧驾驶时提前提交场景，保留色彩、深度、接触阴影和泛光',()=>{
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(65,16/9,.045,80),events=[]
  const context={flush:()=>events.push('flush')}
  const renderer={capabilities:{maxSamples:4},domElement:{width:1280,height:720},getContext:()=>context,
    setRenderTarget(rt){this.target=rt},clear(){},render(obj){events.push({obj,rt:this.target})}}
  const lens=drivingCamera(renderer,driverCars[0],true,true)
  for(const mode of [1,2])for(const compact of [false,true,false]){
    events.length=0
    lens.render(scene,eye,null,true,mode,compact)
    assert.equal(events.length,compact?4:3)
    if(compact)assert.equal(events[1],'flush')
    const {rt}=events[0],glare=events.at(-2).rt,mat=events.at(-1).obj.material
    assert.equal(rt.samples,compact?0:4)
    assert.equal(mat.defines.PARKING_LENS,1)
    assert.equal(mat.uniforms.duration.value,0)
    assert.equal(mat.uniforms.practice.value,mode)
    assert.equal(mat.uniforms.image.value,rt.texture)
    assert.equal(mat.uniforms.depthImage.value,rt.depthTexture)
    assert.equal(mat.uniforms.scatterImage.value,glare.texture)
  }
  lens.dispose()
})


test('环视相机围绕汽车自己的上轴旋转，在下坡、侧视、车头方向同高',()=>{
  const car=driverCars[0]
  for(const s of [0,179,273,850,1386,1967,18230]){
    const pose=roadPose(s,3.75,s+42),centre=asVec(pose)
    const a=roadOrbit(pose,0,car)
    for(let i=-7;i<8;i++){
      const {eye,aim,up}=roadOrbit(pose,i*Math.PI/6,car)
      close(eye.distanceTo(centre),Math.hypot(car.l/2+5.85,2.58))
      close(eye.sub(centre).dot(up),2.58)
      close(aim.sub(centre).dot(up),1.07)
      close(up.distanceTo(a.up),0)
    }
  }
})

test('公交环绕保留高低机位和窄屏距离，坡上始终对准车身前部',()=>{
  const pose=roadPose(273,3.75,315),centre=asVec(pose)
  for(const low of [false,true])for(const aspect of [.72,1.8]){
    const height=low?2.82:5.7,reach=Math.max(12,9.4/aspect)
    const front=roadOrbit(pose,0,coachSpec,[],null,aspect,low)
    for(const angle of [0,Math.PI/2,Math.PI]){
      const {eye,aim,up}=roadOrbit(pose,angle,coachSpec,[],null,aspect,low)
      close(eye.distanceTo(centre),Math.hypot(reach,height))
      close(eye.sub(centre).dot(up),height)
      close(aim.distanceTo(front.aim),0)
      close(aim.sub(centre).dot(up),1.56)
    }
  }
})

test('里程表和滚动距离使用轮胎实际行程，对向车与各条弯道也保持正向滚动',()=>{
  const sim=createHighway(driverCars[0]),dt=1/60
  let curved=0
  for(let i=0;i<600;i++){
    const before=new Map([sim.ego,...sim.traffic].map(v=>[v.id,[v.v,v.travel,v.s]]))
    sim.tick(dt)
    for(const c of [sim.ego,...sim.traffic]){
      if(!before.has(c.id))continue
      const [speed,metres,s]=before.get(c.id)
      close(c.travel-metres,dt*.5*(c.v+speed))
      assert.ok(c.travel>metres)
      if(Math.abs(Math.abs(c.s-s)-(c.travel-metres))>.00085)curved++
    }
  }
  assert.ok(curved>50)
})

test('双向隧道内环绕镜头不进侧墙，跟车时也留在拱顶和灯槽下方',()=>{
  const net=makeNetwork(addExpress)
  for(const [id,start,end] of tunnels){
    const road=net.get(id)
    for(const car of [...driverCars,coachSpec])for(const s of [start,(start+end)/2,end]){
      for(const x of [-7.65,-2.32,2.32,7.65]){
        const p=road.pose(s,x),info=net.nearest(p.x,p.z,p.y)
        if(x<0)p.yaw+=Math.PI
        const truck={...road.pose(s-Math.sign(x)*(6.7+car.l/2),x),kind:'traffic',w:2.5,l:11.8,h:3.85}
        for(let i=0;i<24;i++){
          const {eye,aim}=roadOrbit(p,i*Math.PI/12,car,[truck],info)
          const q=net.nearest(eye.x,eye.z,eye.y)
          assert.ok(q.offset*Math.sign(x)>.55&&q.dist<9.2)
          assert.ok(eye.y-q.y<5.2&&eye.distanceTo(aim)>1)
        }
      }
    }
    const p=road.pose(start-35,6.15),info=net.nearest(p.x,p.z,p.y)
    assert.deepEqual(roadOrbit(p,1,driverCars[0],[],info),roadOrbit(p,1,driverCars[0]))
  }
})

test('自由行驶跟车镜头避开近处公交车，邻道、前方、桥下和离开后的车辆不影响原机位',()=>{
  const p={x:130,y:0,z:-951,yaw:0,gradeAngle:0},car=driverCars[0]
  const bus={kind:'traffic',x:p.x,y:0,z:p.z+9,yaw:0,w:2.53,l:11,h:3.29}
  const base=roadOrbit(p,0,car)
  const near=roadOrbit(p,0,car,[bus])
  assert.ok(near.eye.y>bus.h+.5)
  assert.ok(near.eye.z<base.eye.z)
  const ray=near.eye.clone().lerp(near.aim,(near.eye.z-bus.z+5.5)/(near.eye.z-near.aim.z))
  assert.ok(ray.y>bus.h)
  const partial=roadOrbit(p,0,car,[{...bus,z:p.z+16}])
  assert.ok(partial.eye.y>base.eye.y&&partial.eye.y<near.eye.y)
  for(const delta of [{x:p.x+3.5},{z:p.z-9},{y:-6},{h:1.8},{z:p.z+22}])
    assert.deepEqual(roadOrbit(p,0,car,[{...bus,...delta}]),base)
  assert.deepEqual(roadOrbit(p,0,car,[]),base)
  assert.deepEqual(roadOrbit(p,Math.PI/2,car,[bus]),roadOrbit(p,Math.PI/2,car))
  const side=roadOrbit(p,Math.PI/2,car,[{...bus,x:p.x-9,z:p.z,yaw:Math.PI/2}])
  close(near.eye.y,side.eye.y)
})

test('独立城市与高速训练的车外机位躲避并行和跟行高车，桥上和淡出车辆不改变取景',()=>{
  const car=driverCars.find(c=>c.id==='sealdmi'),sim=createHighway(car,{interchanges:true})
  const truck=sim.traffic.find(v=>v.type==='truck')
  const pose={x:6.7,y:-.1,z:14.6,yaw:.71,gradeAngle:.04,bankAngle:-.02}
  for(const city of [false,true])for(const aspect of [9/16,16/9,2.3]){
    for(const angle of [-Math.PI/2,0,Math.PI/2]){
      const d=angle===0?truck.l/2+car.l/2+.7:3.75
      const v=Object.freeze({...truck,...pose,type:city?'bus':'truck',
        x:pose.x-Math.sin(angle+pose.yaw)*d,z:pose.z+Math.cos(angle+pose.yaw)*d})
      const orbit=traffic=>trainingOrbit(pose,angle,car,traffic,aspect,city)
      const base=orbit([])
      assert.deepEqual(base.eye,roadOrbit(pose,angle,car).eye)
      for(const change of [{visibility:0},{y:pose.y+7.865},{y:pose.y-4},{x:pose.x+84}]){
        assert.deepEqual(orbit([{...v,...change}]),base)
      }
      const corrected=orbit(Object.freeze([v]))
      assert.ok(corrected.eye.y>base.eye.y)
      assert.ok(corrected.eye.distanceTo(asVec(pose))>.5)
      const inverse=new T.Quaternion().setFromEuler(new T.Euler(v.gradeAngle,-v.yaw,v.bankAngle,'YXZ')).invert()
      function intersects(view){
        for(let t=0;t<=1;t+=.01){
          const a=view.eye.clone().lerp(view.aim,t).sub(asVec(v)).applyQuaternion(inverse)
          if(Math.abs(a.x)<v.w/2+.05&&Math.abs(a.z)<v.l/2+.05&&a.y<v.h+.05)return true
        }
        return false
      }
      assert.ok(intersects(base))
      assert.ok(!intersects(corrected))
      const fov=Math.max(corrected.fov,city?Math.min(92,Math.max(60,aspect*49)):Math.min(87,Math.max(57,aspect*46)))
      const camera=new T.PerspectiveCamera(360/Math.PI*Math.atan(Math.tan(fov*Math.PI/360)/aspect),aspect,.045,100)
      camera.position.copy(corrected.eye)
      camera.up.copy(corrected.up)
      camera.lookAt(corrected.aim)
      camera.updateMatrixWorld()
      for(const x of [-car.w/2,car.w/2])for(const z of [-car.l/2,car.l/2])for(const y of [0,car.h]){
        const q=new T.Vector3(x,y,z).applyEuler(new T.Euler(pose.gradeAngle,-pose.yaw,pose.bankAngle,'YXZ'))
          .add(asVec(pose)).project(camera)
        assert.ok(Math.max(Math.abs(q.x),Math.abs(q.y),Math.abs(q.z))<1)
      }
    }
  }
})

test('高速实车流从右侧经过镜头时提前抬高并平滑还原',()=>{
  const car=driverCars.find(c=>c.id==='sealdmi')
  const sim=createHighway(car,{interchanges:true})
  let peak=0,previous
  for(let i=0;i<390;i++){
    sim.tick(1/30)
    const v=trainingOrbit(sim.ego,-Math.PI/2,car,sim.traffic,16/9,false)
    const relative=v.eye.sub(sim.ego)
    if(previous)assert.ok(relative.distanceTo(previous)<.45)
    peak=Math.max(peak,relative.y)
    previous=relative
  }
  assert.ok(peak>4.5&&previous.y<3)
})
