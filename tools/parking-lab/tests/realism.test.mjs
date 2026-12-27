import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars,defaultEye} from '../src/controls/drivers.js'
import {fleet} from '../src/vehicles/fleet.js'
import {eyePoint} from '../src/camera/eye-pose.js'
import {advance,clearance,corners} from '../src/physics/physics.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {sweep,nearest} from '../src/physics/motor.js'
import {clearance as measure} from '../src/training/measure-math.js'
import {section} from '../src/physics/vehicle-outline.js'
import {rearTires} from '../src/physics/footprint.js'
import {shopFront,streetExtension,backgroundParking} from '../src/scenes/outdoor/street-extension.js'
import {dashboardSurface,pillarProfile,windscreenDepth,glazingSections,sideWidth,pillarDepth} from '../src/vehicles/front-shell.js'
import {landmarkFrame,horizonLift} from '../src/cockpit/display.js'
const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,context,next){
  const r=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)r.format='module'
  return r
}})
const {PerspectiveCamera,Vector3,Ray,Group,DataUtils,WebGLCoordinateSystem}=await import('three')
const {doorGradient}=await import('../src/cockpit/door-finish.js')
const {unpack}=await import('../src/vehicles/mod-mesh.js')
const {streetGarden}=await import('../src/scenes/outdoor/street-garden.js')
const {makeVision}=await import('../src/mirrors/visibility.js')
const {cabinOcclusion}=await import('../src/cockpit/cabin-occlusion.js')
const {mirrorGeometry,kerbMirror,lookAtMirror}=await import('../src/mirrors/optics.js')
const {reflectedFloor}=await import('../src/scenes/garage/garage-light.js')
const {releaseProbe,parkingLight}=await import('../src/rendering/parking-light.js')
const {cnBody}=await import('../src/vehicles/cn-shell.js')
hook.deregister()
const origin={x:0,z:0,yaw:0}
const close=(a,b,e=1e-6)=>assert.ok(Math.abs(a-b)<e,a+' != '+b)

test('rolling lot probe captures from a single eye, swaps complete colour/depth pairs and restores GL targets',()=>{
  const base={},scene=new Group(),cabin=new Group(),roof=new Group(),traffic=new Group()
  const player=new Group(),side=new Group(),uniforms={paint:{}}
  side.material={uniforms,fragmentShader:'vec3 probe(){}'}
  const draws=[],initialized=[]
  let target=base,face=2,mip=1,interrupt=false
  const renderer={
    xr:{enabled:false},autoClear:false,capabilities:{maxSamples:0},coordinateSystem:WebGLCoordinateSystem,
    initRenderTarget(rt){assert.ok(rt.texture.generateMipmaps);initialized.push(rt)},
    getRenderTarget:()=>target,getActiveCubeFace:()=>face,getActiveMipmapLevel:()=>mip,
    setRenderTarget(t,f=0,m=0){target=t;face=f;mip=m},
    render(_,eye){
      assert.ok(!player.visible&&!side.visible&&this.autoClear)
      if(interrupt)throw Error('lost frame')
      draws.push({target,face,x:eye.matrixWorld.elements[12],mips:target.texture.generateMipmaps})
    }
  }
  const light=parkingLight(renderer,scene,{parked:[]},driverCars[0],traffic,player,side,cabin,roof,[],true)
  const tick=(x,compact=true)=>{
    draws.length=0
    light.capture({...origin,x},{},compact)
    assert.equal(target,base)
    assert.deepEqual([face,mip,renderer.autoClear,player.visible,side.visible],[2,1,false,true,true])
    return draws.map(d=>d.face)
  }
  assert.equal(tick(0).length,12)
  assert.equal(new Set(initialized).size,3)
  const prior=draws.at(-1).target
  assert.deepEqual(tick(.89),[])
  assert.deepEqual(tick(.92),[0,2])
  const next=draws[0].target
  assert.notEqual(prior,next)
  assert.equal(uniforms.lotImage.value,prior.texture)
  assert.ok(draws.every(d=>!d.mips))
  interrupt=true
  assert.throws(()=>tick(.93),/lost frame/)
  interrupt=false
  assert.equal(target,base)
  assert.equal(next.texture.generateMipmaps,true)
  assert.deepEqual(tick(.94),[1,3])
  assert.equal(uniforms.lotDepth.value,prior.depthTexture)
  assert.deepEqual(tick(.96),[4,5])
  assert.ok(draws.every(d=>d.x===.92&&d.target===next))
  assert.deepEqual(draws.map(d=>d.mips),[false,true])
  assert.equal(uniforms.lotImage.value,next.texture)
  assert.equal(uniforms.lotDepth.value,next.depthTexture)
  assert.equal(uniforms.previousDepth.value,prior.depthTexture)
  assert.deepEqual(tick(1.85),[0,2])
  assert.equal(uniforms.previousLot.value,next.texture)
  assert.equal(uniforms.previousDepth.value,next.depthTexture)
  assert.equal(tick(1.88,false).length,6)
  assert.equal(uniforms.lotEye.value.x,1.88)
  assert.equal(tick(8).length,6)
  assert.equal(uniforms.progress.value,1)
  assert.deepEqual(tick(9),[0,2])
  assert.equal(initialized.length,3)
  light.dispose()
})

test('SU7 车门高光曲面贴合两侧外板，保留门把手、轮拱和接缝的实车网格',()=>{
  const car=driverCars.find(c=>c.id==='su7')
  const {position:p,surface:k}=unpack(car).attributes
  const map=doorGradient(),{data,width,height}=map.image
  assert.equal(doorGradient(),map)
  for(const value of data)assert.ok(Number.isFinite(DataUtils.fromHalfFloat(value)))
  const points=[0,0]
  for(let i=0;i<k.count;i++){
    const x=p.getX(i)*1000,y=p.getY(i)*1000,z=p.getZ(i)*1000
    if(k.getX(i)!==1||Math.abs(x)<865||z< -670||z>1100||y<395||y>848)continue
    if(z>909&&y<712||Math.abs(z-207)<18||y>746&&(Math.abs(z-22)<123||Math.abs(z-1019)<123))continue
    const u=(z+880)*width/2240-.5,v=(y-300)*height/640-.5
    const a=Math.floor(u),b=Math.floor(v)
    const skin=(dx,dy)=>900+DataUtils.fromHalfFloat(data[((b+dy)*width+a+dx)*4+2])
    const row=j=>skin(0,j)+(u-a)*(skin(1,j)-skin(0,j))
    const surface=row(0)+(v-b)*(row(1)-row(0))
    close(surface,Math.abs(x),1)
    points[+(x>0)]++
  }
  assert.ok(points.every(n=>n>=35))
})

test('街口行道树在练习边界外，树冠与店面、雨棚和路口留有间隙',()=>{
  assert.deepEqual(streetExtension('hutong'),[])
  const strips=streetExtension('street')
  assert.equal(strips.length,4)
  for(const strip of strips){
    const {x,z,w,l,side}=strip
    assert.ok(Math.abs(x)-w*.5>23.1)
    close(z+side*l/2,shopFront(side))
    for(const tree of strip.trees){
      const root=new Group(),ceiling=new Group()
      const g=streetGarden(root,ceiling,{},null)
      g.avenue(tree)
      g.finish()
      const crown=ceiling.getObjectByName('Street tree canopy').geometry.attributes.position
      assert.ok(crown.count>=36)
      assert.ok(Math.abs(tree.z-z)<l/2-.52)
      for(let i=0;i<crown.count;i++){
        const u=crown.getX(i),v=crown.getZ(i)
        assert.ok(Math.abs(u-x)<w/2)
        assert.ok((shopFront(side)-v)*side>.51+.12)
        assert.ok(Math.hypot((u-tree.x)/tree.rx,(v-tree.z)/tree.rz)<1.00001)
        assert.ok(crown.getY(i)>2)
      }
    }
  }
})

test('远处街区的停放车辆含镜壳均在练习区外，与人行道和交叉口分开',()=>{
  for(const theme of [undefined,'hutong'])assert.deepEqual(backgroundParking(theme),[])
  for(const theme of ['street','lot']){
    const parking=backgroundParking(theme)
    assert.ok(parking.length)
    for(const vehicle of parking){
      const side=Math.sign(vehicle.z)
      const b=streetExtension(theme).find(b=>b.side===side&&b.x*vehicle.x>0)
      const curb=b.z-side*b.l*.5
      for(const v of corners({...vehicle,w:vehicle.w+.32})){
        assert.ok(Math.abs(v.x)>23.2&&Math.abs(v.x-b.x)<b.w/2)
        assert.ok((curb-v.z)*side>.05)
      }
    }
  }
})

for(const [id,level] of Object.entries({sealdmi:.311,et5:.396,m03:.201})){
  test(id+' 尾门、车牌和灯罩在整车长高内，后牌照平整、光导有厚度',()=>{
    const c=fleet.find(c=>c.id===id)
    const body=cnBody(c,c.tireRadius)
    const {position:p,normal:n,surface}=body.attributes
    const height=[],label=[]
    for(let i=0;i<p.count;i++){
      const y=p.getY(i),z=p.getZ(i)
      assert.ok(Math.abs(z)<=c.l/2+1e-6&&y>0&&y<=c.h+1e-6)
      close(n.getX(i)**2+n.getY(i)**2+n.getZ(i)**2,1,1e-5)
      if(z<.36*c.l)continue
      const k=surface.getX(i)
      if(k===8){height.push(y);label.push(z)}
    }
    close(Math.max(...height)-Math.min(...height),id==='sealdmi'?.140:.139)
    close((Math.max(...height)+Math.min(...height))*.5,c.h*level)
    close(Math.max(...label)-Math.min(...label),.007)
    // Compare at the SAME point on the curved reflector. A global depth
    // comparison pairs the centre of the lens with its outboard tip.
    const a=new Vector3(),b=a.clone(),d=a.clone(),hit=a.clone()
    const samples=id==='sealdmi'?[0,.12,.25,.34,.46,.48,.57,.64,.76,.8,.84,.88,.9,.92,.94]:[.48,.57,.64,.76,.80,.88]
    for(const side of [-1,1])for(const x of samples){
      const y={et5:.554,l6:.576,m03:.528+Math.max(0,x-.49)*.073,
        sealdmi:.654+Math.max(0,x-.34)*.009-Math.max(0,x-.76)*.027-Math.max(0,x-.92)*.71,
        seal:.539+Math.max(0,x-.36)*.039+Math.max(0,x-.805)*.127}[id]
      const ray=new Ray(new Vector3(side*x*c.w/2,y*c.h,c.l),new Vector3(0,0,-1))
      const depths={}
      for(let j=0;j<p.count;j+=3){
        if(p.getZ(j)<.35*c.l)continue
        if(ray.intersectTriangle(a.fromBufferAttribute(p,j),b.fromBufferAttribute(p,j+1),
          d.fromBufferAttribute(p,j+2),false,hit)){
          const k=surface.getX(j)
          depths[k]=Math.max(hit.z,depths[k]||0)
        }
      }
      assert.ok(depths[5]>depths[10]+.0004&&depths[10]>depths[1])
      assert.equal(Math.max(...Object.values(depths)),depths[5])
    }
    body.dispose()
  })
}

test('回收反射探针时释放未被缓存接管的立方深度附件，每张只释放一次',()=>{
  const live=new Set(),props=new WeakMap()
  let deletes=0
  const gl={isTexture:t=>live.has(t),deleteTexture(t){assert.ok(live.delete(t));deletes++}}
  const renderer={properties:props,getContext(){return gl}}
  for(const cached of [false,true])for(let i=0;i<18;i++){
    const depthTexture={isCubeDepthTexture:true},handle={}
    props.set(depthTexture,{__webglTexture:handle})
    live.add(handle)
    releaseProbe(renderer,{depthTexture,dispose(){
      if(cached)gl.deleteTexture(handle)
      props.delete(depthTexture)
    }})
    assert.equal(live.size,0)
  }
  releaseProbe(renderer,{depthTexture:null,dispose(){}})
  assert.equal(deletes,36)
})

test('两侧门板内衬在把手、A 柱下方和前后门交界处闭合',()=>{
  for(const car of driverCars)for(const side of [-1,1]){
    const cfg={...defaultEye(),look:side*Math.PI/2,headPitch:0}
    const eye=new Vector3().copy(eyePoint(car,cfg))
    const test=cabinOcclusion(car,cfg,eye)
    const start=pillarDepth(car,.61*car.h)
    // An eye-level ray must still pass through the side glass.
    assert.equal(test.all(side*car.w*.5,car.h*.73,-.15),false,[car.id,side].join(' '))
    for(const front of [true,false]){
      const y0=(front?.62:.65)*car.h
      const x=side*(sideWidth(car,y0)+.009)
      const a=front?start:.046*car.l,b=front?.046*car.l:.29*car.l
      for(let j=0;j<=76;j++)for(let k=0;k<15;k++){
        const z=a+(b-a)*j/76,y=y0-.011-.027*k
        // Continue the ray past the outer skin, below the sill.
        const p=new Vector3(x,y,z).lerp(eye,-.07)
        assert.ok(test.all(p.x,p.y,p.z),[car.id,side,x,y,z].join(' '))
      }
    }
  }
})

test('SU7 左出风口上缘起伏并回收，副驾驶侧与前挡边界不受影响',()=>{
  const c=fleet.find(c=>c.id==='su7'),{deck}=dashboardSurface(c)
  const lip=(u,d=.021)=>deck(c.w*u,.293,d)
  const saddle=lip(-.302),cheek=lip(-.345)
  assert.ok(cheek[1]-saddle[1]>.014&&lip(-.21)[1]-saddle[1]>.01)
  assert.ok(cheek[2]-lip(-.345,.05)[2]>.015)
  close(lip(.345)[2],lip(.345,.05)[2])
  let last
  for(let i=255;i<414;i++){
    const u=-i*.001,x=c.w*u
    close(deck(x,0,0)[2],windscreenDepth(c,x,.61*c.h))
    const p=lip(u)
    if(last)assert.ok(Math.abs(p[1]-last[1])<.002)
    last=p
  }
})

test('前挡两侧回弯，每条水平截面的边缘与 A 柱贴合，柱脚平滑加宽',()=>{
  for(const c of driverCars){
    const sections=glazingSections(c)
    for(const [i,[x,z,depth]] of sections.entries()){
      const t=i/(sections.length-1),p=pillarProfile(c,t)
      close(p.z,z)
      assert.ok(depth>.016&&depth<.3)
      close(windscreenDepth(c,0,p.y),z-depth)
      for(const sign of [-1,1]){
        close(windscreenDepth(c,sign*x,p.y),z)
        let last=z-depth
        for(let j=1;j<=40;j++){
          const surface=windscreenDepth(c,sign*j*x/40,p.y)
          assert.ok(surface>last&&surface-last<.017)
          last=surface
        }
      }
    }
    const [foot,lower,post]=[0,.052,.16].map(t=>pillarProfile(c,t))
    assert.ok(foot.boot>lower.boot&&lower.boot>post.boot)
    assert.ok(foot.boot>.045&&post.boot===0)
  }
})

test('前向参照点补偿只作用于旧记录一次，侧窗与镜中点保持原坐标',()=>{
  const driver={...defaultEye(),levelPitch:true,look:0,fov:104}
  const frame={i:-1,u:.37,v:.048}
  const m={frame,driver,axisFov:96}
  assert.ok(landmarkFrame(m).v>frame.v)
  assert.equal(landmarkFrame({...m,lift:horizonLift(driver)}),frame)
  const glass={...frame,i:2}
  assert.equal(landmarkFrame({...m,frame:glass}),glass)
  close(landmarkFrame({...m,driver:{...driver,look:Math.PI/2}}).v,frame.v)
})

test('向右探头时，内镜边缘不能透过后窗遮罩看到车外目标',()=>{
  const car=driverCars.find(c=>c.id==='su7')
  const cfg={...defaultEye(),look:0,headPitch:0,currentGaze:true,expand:1,displayAspect:16/9,side:10}
  Object.assign(cfg,lookAtMirror(car,cfg,1))
  const view=makeVision({},car,origin,cfg)
  for(const [x,y,z] of [[-2,.91,3.79],[-2.762,.792,5.498]])assert.equal(view.reflection(1,x,z,y),null)
  assert.ok(view.reflection(1,0,5,1.16))
})

test('看路沿按眼点和后轮落点确定临时俯角，不改动原后视镜标定',()=>{
  for(const car of driverCars){
    const cfg={...defaultEye(),look:0,headPitch:0,mirror:[[1,1],[.1,-.2],[1,1]]}
    const prior=structuredClone(cfg)
    const mirror=kerbMirror(car,cfg)
    assert.deepEqual(cfg,prior)
    assert.deepEqual(mirror.slice(0,2),cfg.mirror.slice(0,2))
    assert.notEqual(mirror[2],cfg.mirror[2])
    assert.ok(mirror[2][1]<1&&mirror[2].every(v=>Math.abs(v)<=12))
    const {n,eye,center}=mirrorGeometry(origin,car,{...cfg,mirror},2)
    const reflected=center.clone().sub(eye).normalize().reflect(n)
    const aim=new Vector3(car.w/2+.36,.16,car.l/2-car.rear).sub(center).normalize()
    assert.ok(reflected.angleTo(aim)<.06)
  }
})

test('贴近邻车和墙时用外壳支撑轮廓求首次接触，测量与实际停车点一致',()=>{
  for(const car of driverCars)for(const id of [0,1,14,20]){
    const layout=makeLayout(id,car)
    layout.includeMirrors=true
    const pose=id===0?{x:18.8,z:1.5,yaw:Math.PI/4}:layout.start
    const wheel=id===1||id===14?-car.lock:0
    const dir=id===0?1:-1
    const hit=sweep(pose,layout,car,wheel,dir*7)
    const state={pose:hit.pose,wheel}
    assert.ok(hit.obstacle&&hit.distance>.5)
    close(nearest(hit.pose,layout,car,null,wheel),0)
    close(measure(layout,car,state,hit.obstacle).distance,0)
    const before=advance(pose,car,wheel,dir*(hit.distance-.01))
    assert.ok(nearest(before,layout,car,null,wheel)>.001)
    if(id===0){
      assert.equal(hit.obstacle.kind,'perimeter')
      close(clearance(section(car,hit.pose),hit.obstacle),0)
      if(car.id==='su7')assert.ok(hit.distance>2.90&&hit.distance<2.95)
    }
    if(id===1&&car.id==='su7')assert.ok(hit.distance>3.05&&hit.distance<3.10)
    if(id===14&&car.id==='golf')assert.ok(hit.distance>1.22&&hit.distance<1.29)
    if(id===20){
      const curb=hit.obstacle
      assert.equal(curb.kind,'curb')
      const chassis=clearance(section(car,hit.pose,Math.round(curb.h*1000)),curb)
      const tyres=rearTires(hit.pose,car,curb.h)
      const tyre=Math.min(...tyres.map(t=>clearance(t,curb)))
      close(Math.min(chassis,tyre),0)
      // Different leading features reach the same height kerb first.
      if(car.id==='su7'){close(hit.distance,1.638,.002);close(chassis,0);assert.ok(tyre>.02)}
      if(car.id==='golf'){close(hit.distance,1.797,.002);close(tyre,0);assert.ok(chassis>.5)}
    }
  }
})

test('高尔夫右后胎在 8° 斜墙的接触点，标尺和碰撞检测一致',()=>{
  const car=driverCars.find(c=>c.id==='golf')
  const yaw=8*Math.PI/180
  const wall={x:1.1335*Math.cos(yaw),z:1.1335*Math.sin(yaw),w:.1,l:7,h:3.6,yaw,name:'wall'}
  const layout={obstacles:[wall],includeMirrors:true,walls:[wall],pillars:[],parked:[]}
  for(const wheel of [-car.lock,0,car.lock]){
    close(nearest(origin,layout,car,null,wheel),0)
    close(measure(layout,car,{pose:origin,wheel},wall).distance,0)
    const away={...origin,x:-.024}
    assert.ok(nearest(away,layout,car,null,wheel)>.005)
  }
})

test('左看 45° 时，邻车镜壳遮住后方目标，镜壳前的目标仍然可见',()=>{
  const car=driverCars.find(c=>c.id==='su7'),layout=makeLayout(0,car)
  const neighbor=layout.parked.find(c=>c.id==='et5'&&c.x===5.5&&c.z<0)
  const see=makeVision(layout,car,layout.start,{...defaultEye(),displayAspect:16/9,
    look:-Math.PI/4,headPitch:0,currentGaze:true,expand:-1,camera:false})
  assert.equal(see.direct(6.676,-6.208,1.00),false)
  assert.equal(see.direct(6.676,-6.208,1.00,neighbor),true)
  assert.equal(see.direct(6.49,-5.29,1.16),true)
})

test('地坪反射沿地面翻转眼点，即使渲染失败也还原可见性和渲染目标',()=>{
  const floor=reflectedFloor(true),eye=new PerspectiveCamera(66,16/9,.03,80)
  eye.position.set(.73,1.23,-4.7)
  eye.lookAt(1.9,1.01,-18)
  const normal=eye.getWorldDirection(new Vector3())
  const scene={},objects=[{visible:true},{visible:false}]
  const original={id:'prior'}
  let target=original,face=2,broken=false,rendered=0
  const gpu={getRenderTarget:()=>target,getActiveCubeFace:()=>face,
    setRenderTarget:(t,i=0)=>{target=t;face=i},clear(){},
    render(s,camera){
      assert.equal(s,scene)
      assert.notEqual(target,original)
      assert.ok(objects.every(o=>!o.visible))
      close(camera.position.y,-eye.position.y)
      const step=camera.getWorldDirection(new Vector3())
      close(step.x,normal.x)
      close(step.y,-normal.y)
      close(step.z,normal.z)
      rendered++
      if(broken)throw Error('interrupted')
    }}
  const draw=()=>floor.draw(gpu,scene,eye,objects)
  draw()
  assert.equal(floor.uniforms.planar.value,1)
  floor.end()
  assert.equal(floor.uniforms.planar.value,0)
  broken=true
  assert.throws(draw,/interrupted/)
  assert.equal(target,original)
  assert.equal(face,2)
  assert.deepEqual(objects,[{visible:true},{visible:false}])
  eye.position.y=5
  draw()
  assert.equal(rendered,2)
  floor.dispose()
})

test('自由行驶的车身倒影沿用街景雾效，离开反射绘制后还原原视图',()=>{
  const fog={},scene=new Group(),originFog=scene.fog={}
  const layout={freeDrive:true,outdoor:true,parked:[],start:origin,session:{day:1}}
  let current,draws=0
  const renderer={
    xr:{enabled:false},shadowMap:{},capabilities:{maxSamples:0},coordinateSystem:WebGLCoordinateSystem,
    initRenderTarget(){},getRenderTarget:()=>current,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(rt){current=rt},
    render(view){assert.equal(view.fog,fog);draws++}
  }
  const light=parkingLight(renderer,scene,layout,driverCars[0],new Group(),new Group(),new Group(),new Group(),new Group(),[],true,fog)
  light.capture(origin,{},true)
  assert.equal(scene.fog,originFog)
  const first=draws
  assert.equal(first,12)
  light.capture({...origin,x:35},{},true)
  assert.equal(draws-first,2)
  assert.equal(scene.fog,originFog)
  light.dispose()
})
