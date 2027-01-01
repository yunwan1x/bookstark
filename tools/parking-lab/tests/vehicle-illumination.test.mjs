import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {floorY} from '../src/scenes/free/network.js'
import {cabinExposure} from '../src/scenes/free/valley.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=registerHooks({resolve(name,ctx,next){
  const r=next(name==='three'?vendor:name,ctx)
  if(name==='three'||ctx.parentURL===vendor)r.format='module'
  return r
}})
const T=await import('three')
const {parkingLight}=await import('../src/rendering/parking-light.js')
const {coverReflection}=await import('../src/rendering/cover-reflection.js')
const {skyVault}=await import('../src/rendering/sky-vault.js')
const {entrance}=await import('../src/scenes/free/entrance.js')
const {physicalTrim}=await import('../src/scenes/free/finishes.js')
const {worldLight}=await import('../src/rendering/world-light.js')
const {trackStreetSun,receiveStreetSun,streetSunReceiver}=await import('../src/rendering/street-sun.js')
const {trimMaterial}=await import('../src/cockpit/cabin-detail.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {streetLampLight}=await import('../src/scenes/free/traffic-view.js')
hook.deregister()
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' != '+b)
const tunnel={road:{id:'G3'},s:650}
const street={road:{id:'school'},s:50}
const kerb={x:3112,y:8,z:-4078,yaw:0}
const basement={x:5,y:floorY,z:1,yaw:0}

function rig(t,sun,environment){
  const scene=new T.Scene(),traffic=new T.Group(),roof=new T.Group(),garage=new T.Group()
  const car=driverCars[0],player=makeCar(),side=makeCar(),bay=makeCar(),fleet=new T.Group()
  traffic.add(bay,player,side)
  garage.add(roof)
  if(sun)garage.userData.freeSun=sun
  environment?.(garage)
  garage.visible=false
  scene.add(garage,traffic,fleet)
  fleet.userData.streetLampLight=streetLampLight([{furniture:[
    {lamp:true,side:1,p:{...kerb,x:kerb.x+2.72}}
  ]}])
  const q={day:1,dusk:0,weather:'clear',info:street},queries=[]
  const layout={freeDrive:true,outdoor:true,parked:[{}],start:kerb,session:q,
    net:{nearest(x,z,y){queries.push([x,z,y]);return x<0?tunnel:street}}}
  const draws=[],ceilings=[],allocated=[]
  let target
  const renderer={xr:{enabled:false},capabilities:{maxSamples:0},shadowMap:{},coordinateSystem:T.WebGLCoordinateSystem,
    initRenderTarget(rt){allocated.push(rt)},getRenderTarget:()=>target,getActiveCubeFace:()=>0,getActiveMipmapLevel:()=>0,
    setRenderTarget(rt){target=rt},render(_,eye){
      if(eye.isOrthographicCamera)ceilings.push({target,eye})
      else draws.push({x:eye.matrixWorld.elements[12],visible:garage.visible})
    }}
  const light=parkingLight(renderer,scene,layout,car,traffic,player,side,new T.Group(),roof,[],true)
  const cloud=worldLight.cloudCover.value
  t.after(()=>{light.dispose();worldLight.cloudCover.value=cloud})
  const paint=player.children[0].material,mirror=side.children[0].material
  return {q,queries,draws,ceilings,allocated,light,paint,mirror,garage,u:paint.uniforms,fixed:bay.children[0].material.uniforms}
}

function streetSun(){
  const sun=new T.DirectionalLight()
  sun.castShadow=true
  sun.shadow.mapSize.set(1024,1024)
  const c=sun.shadow.camera
  Object.assign(c,{left:-32,right:32,top:28,bottom:-28,near:2,far:128})
  c.updateProjectionMatrix()
  return sun
}

test('对齐正交太阳深度图后，同一建筑角点在连续路段和坡道上只移动整数纹素',()=>{
  const sun=streetSun(),dir=worldLight.sunDirW.value.clone(),follow=trackStreetSun(sun,dir)
  const point=new T.Vector3(-163,3,-931)
  let previous
  for(let i=-200;i<=200;i++){
    const x=point.x+i*.037,z=point.z-i*.109
    follow(x,Math.sin(i*.03)*1.4,z)
    sun.updateMatrixWorld()
    sun.target.updateMatrixWorld()
    sun.shadow.updateMatrices(sun)
    const shifted=point.clone().applyMatrix4(sun.shadow.matrix)
    assert.ok(Math.abs(x-sun.target.position.x)<2.05&&Math.abs(z-sun.target.position.z)<2.05)
    const ray=sun.position.clone().sub(sun.target.position)
    close(ray.length(),61)
    close(ray.normalize().distanceTo(dir),0)
    if(previous)for(const k of ['x','y']){
      const dt=(shifted[k]-previous[k])*sun.shadow.mapSize[k]
      close(dt,Math.round(dt))
    }
    previous=shifted
  }
})

test('主车、镜中车和座舱共用当前太阳深度附件，恢复上下文不留旧纹理，地库常驻车辆独立',t=>{
  const sun=streetSun()
  const {u,paint,mirror,fixed}=rig(t,sun)
  assert.equal(paint.defines.STREET_SUN,1)
  assert.equal(u.streetProjection.value,sun.shadow.matrix)
  assert.equal(u.streetDepth,mirror.uniforms.streetDepth)
  assert.equal(fixed.streetDepth,undefined)
  assert.equal(u.streetDepthScale.value,0)
  assert.equal(u.streetDepth.value,null)
  const depth=()=>{
    const d=new T.DepthTexture(1024,1024)
    d.compareFunction=T.LessEqualCompare
    t.after(()=>d.dispose())
    return d
  }
  const first=depth(),second=depth()
  sun.shadow.map={depthTexture:first}
  close(u.streetDepthScale.value,1/126)
  assert.equal(u.streetDepth.value,first)
  sun.shadow.map={depthTexture:second}
  assert.equal(mirror.uniforms.streetDepth.value,second)
  for(const m of [paint,mirror]){
    assert.match(m.fragmentShader,/passive&&coatLight.x>\.001/)
    assert.match(m.fragmentShader,/sunGlint\*sunlight\*solarVisibility/)
  }
  for(const extended of [false,true]){
    const material=trimMaterial(driverCars[0],extended?{interior:{}}:null,extended)
    const o=new T.Mesh(undefined,material)
    const receiver=streetSunReceiver(sun)
    receiveStreetSun(o,receiver)
    receiveStreetSun(o,receiver)
    assert.equal(material.uniforms.streetDepth.value,second)
    assert.equal(material.fragmentShader.match(/float streetSunAt\(/g).length,1)
    assert.match(material.fragmentShader,/streetSunAt\(streetPoint,1\.38\)/)
    assert.match(material.vertexShader,/streetPoint=\(modelMatrix/)
    o.geometry.dispose()
    material.dispose()
  }
  sun.castShadow=false
  assert.equal(u.streetDepthScale.value,0)
  sun.shadow.map=null
})

test('漆面和车轮按环境光、日照分开受光，灯具和号牌保留原材质',t=>{
  const {paint,mirror,light,q,u,fixed}=rig(t)
  const tick=p=>light.capture(p,{measure:true})
  tick(kerb)
  assert.deepEqual(u.coatLight.value.toArray(),[1,1])
  assert.equal(mirror.uniforms.coatLight,u.coatLight)
  assert.notEqual(fixed.coatLight,u.coatLight)
  assert.equal(fixed.sunlight.value,0)
  for(const m of [paint,mirror]){
    const s=m.fragmentShader
    assert.match(s,/if\(passive\)direct\*=coatLight.x/)
    assert.match(s,/paintBase\*=coatLight.y/)
    assert.match(s,/c\+=vec3\(1\.,\.715,\.426\)\*power/)
    // Indices 4–5 and 10–13 are optics, index 8 is the registration.
    assert.equal(s.match(/bool passive=([^;]+);/)[1],
      'kind<3.5||(kind>5.5&&kind<7.5)||(kind>8.5&&kind<9.5)||kind>13.5')
  }
  q.day=.12
  tick(kerb)
  assert.equal(u.sunlight.value,0)
  close(u.coatLight.value.y,.16)
  close(u.coatLamp.value.y,.60)
  tick({...kerb,x:kerb.x+16})
  assert.equal(u.coatLamp.value.length(),0)
  q.info=tunnel
  tick(kerb)
  assert.equal(u.coatLamp.value.length(),0)
  q.info=street
  q.day=1
  worldLight.cloudCover.value=1
  tick(kerb)
  close(u.sunlight.value,.14)
  assert.ok(u.coatLight.value.y>u.coatLight.value.x)
  q.info=tunnel
  tick(kerb)
  close(u.coatLight.value.y,.42)
  assert.equal(u.sunlight.value,0)
  q.info=street
  tick(basement)
  assert.deepEqual(u.coatLight.value,fixed.coatLight.value)
  assert.equal(u.vehicleCloud.value,0)
})

test('跨路高分帧交替两组投影中心，远处读档也保留 B2 的固定墙和地面',t=>{
  const {u,mirror,light,draws,fixed,garage}=rig(t)
  light.capture(kerb,{view:2},true)
  assert.equal(draws.length,12)
  assert.ok(draws.slice(0,6).every(d=>d.x===0&&d.visible))
  assert.ok(draws.slice(6).every(d=>d.x===kerb.x&&!d.visible))
  assert.equal(garage.visible,false)
  assert.deepEqual(fixed.lotFrame.value.toArray(),[0,floorY,0,1])
  assert.match(mirror.fragmentShader,/depthRay\(previousDepth,p-previousEye,beam,lookupRay\(p,beam,previousEye,previousFrame\)\)/)
  const first=u.lotFrame.value.clone()
  close(first.y,kerb.y)
  assert.equal(first.x,kerb.x)
  assert.equal(first.w,0)
  const next={...kerb,x:kerb.x+13,y:9.25}
  light.capture(next,{view:2},true)
  light.capture({...next,y:9.5},{view:2},true)
  assert.deepEqual(u.lotFrame.value,first)
  light.capture({...next,y:9.75},{view:2},true)
  assert.equal(draws.length,18)
  assert.deepEqual(u.previousFrame.value,first)
  close(u.lotFrame.value.y,next.y)
  light.capture(basement,{view:2},true)
  assert.deepEqual(u.lotFrame.value,fixed.lotFrame.value)
  assert.deepEqual(u.previousFrame.value,u.lotFrame.value)
})

test('车窗沿门廊实物投影，驶过檐口时天空、镜中车辆和环境采集保持同步',t=>{
  const {sky,map}=skyVault(null,.52,new T.Color())
  const skyLight=sky.material.uniforms
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  const {light,u,mirror,paint,draws,ceilings,allocated,fixed,garage,q}=rig(t,null,root=>{
    entrance(root,new Proxy({},{get:()=>material}))
    root.userData.reflectedSky=skyLight
    t.after(()=>{
      sky.material.dispose();sky.geometry.dispose();map.dispose()
      root.userData.canopy.parent.traverse(o=>o.geometry?.dispose())
      material.dispose()
    })
  })
  const canopy=garage.userData.canopy
  const [{min,max}]=canopy.userData.reflectionCovers
  // Check both the open sides and the timber underside. Don't include
  // the suspended signs, apartments or garden in the solid reflector.
  for(const z of [-3.06,3.06]){
    const start=new T.Vector3(91,1.23,z)
    const v=new T.Raycaster(start,new T.Vector3(0,1,0),0,12)
    assert.equal(v.intersectObject(canopy).length,0)
    v.ray.origin.x=102
    close(v.intersectObject(canopy)[0].point.y,min.y)
    v.ray.origin.set(91,4.68,z)
    v.ray.direction.set(1,0,0)
    assert.ok(Math.abs(v.intersectObject(canopy)[0].point.x-min.x)<.12)
  }
  assert.ok(max.x-min.x<8&&max.y-min.y<1.2&&max.z-min.z<16)
  const capture=(x,view=2)=>light.capture({x,y:0,z:1.8,yaw:Math.PI/2},{view},true)
  garage.visible=true
  capture(91)
  assert.equal(u.coverCentre.value.w,1)
  assert.equal(u.coverCentre.value.x,(min.x+max.x)/2)
  assert.equal(u.coverHalf.value.y,(max.y-min.y)/2)
  assert.equal(u.coverCentre,mirror.uniforms.coverCentre)
  assert.equal(u.sky,skyLight.sky)
  assert.equal(u.skyDrift,skyLight.skyDrift)
  assert.equal(fixed.coverCentre,undefined)
  for(const m of [paint,mirror]){
    assert.ok(m.fragmentShader.includes('const float lampFamily='+m.uniforms.lampFamily.value+'.;'))
    assert.ok(m.fragmentShader.includes('const float style='+m.uniforms.style.value+'.;'))
    assert.match(m.fragmentShader,/const float outdoorEnv=1\.;/)
    assert.match(m.fragmentShader,/const float room=0\.;/)
    assert.match(m.fragmentShader,/uniform vec2 signalState,indicatorState;/)
  }
  assert.match(paint.fragmentShader,/underCover\(lotImage,lookupRay/)
  assert.match(mirror.fragmentShader,/underCover\(previousLot,depthRay/)
  assert.equal(ceilings.length,1)
  const {eye,target}=ceilings[0]
  assert.equal(allocated.length,4)
  assert.equal(allocated[3],target)
  assert.equal(target.texture.type,T.HalfFloatType)
  assert.equal(u.soffit.value,target.texture)
  assert.equal(u.soffit,mirror.uniforms.soffit)
  assert.equal(fixed.soffit,undefined)
  assert.ok(target.texture.generateMipmaps)
  close(u.soffitScale.value,target.width/(max.x-min.x))
  eye.updateMatrixWorld()
  for(const point of [min,max]){
    const uv=point.clone().project(eye)
    close(uv.x,point===min?-1:1)
    close(uv.y,point===min?-1:1)
    assert.ok(Math.abs(uv.z)<1)
  }
  capture(102)
  assert.equal(draws.length,12)
  assert.equal(u.lotEye.value.x,91)
  for(const x of [104,104.2,104.4])capture(x)
  capture(111)
  assert.equal(draws.length,18)
  assert.equal(u.lotEye.value.x,104)
  assert.equal(u.previousEye.value.x,91)
  assert.equal(u.coverCentre.value.x,102)
  assert.equal(ceilings.length,1)
  q.day=.94
  capture(111)
  assert.equal(ceilings.length,1)
  q.day=.21
  capture(111)
  q.weather='rain'
  capture(111)
  assert.equal(ceilings.length,3)
  assert.ok(ceilings.every(c=>c.target===target))
  capture(kerb.x)
  assert.equal(u.coverCentre.value.w,0)
  assert.equal(u.soffitScale.value,0)
})

test('未载入的站点不留空白倒影，采集棚底不绘制车辆，失败后恢复相机、灯光和绘制目标',()=>{
  const scene=new T.Scene(),light=new T.DirectionalLight()
  const trim=physicalTrim({})
  const roof=new T.Group(),panel=new T.Mesh(new T.BufferGeometry(),trim),body=new T.Mesh()
  const hemisphere=new T.HemisphereLight(0xffffff,0xffcc88,1)
  scene.add(hemisphere)
  scene.environment=new T.Texture()
  let projection,fill,disposed=0
  const program={uniforms:{},vertexShader:'',fragmentShader:''}
  trim.onBeforeCompile(program)
  const shared=program.uniforms.grain.value
  panel.layers.enable(7)
  roof.add(panel)
  const station=new T.Group()
  station.add(roof)
  scene.add(station,body,light)
  const box=new T.Box3(new T.Vector3(-4,5,-9),new T.Vector3(4,6,9))
  const cover=coverReflection([{root:roof,box}],{},T.UnsignedByteType)
  const q={weather:'clear',day:1,dusk:0}
  const active={},fog=new T.Fog(0xcccccc,5,120)
  let target=active,level=3,face=2,failed=false,released=0
  roof.visible=false
  const renderer={autoClear:false,shadowMap:{needsUpdate:true},xr:{enabled:false},
    getRenderTarget:()=>target,getActiveMipmapLevel:()=>level,getActiveCubeFace:()=>face,
    setRenderTarget(t,f,m){target=t;face=f;level=m},
    render(s,eye){
      assert.ok(target.isWebGLRenderTarget)
      assert.equal(s.fog,fog)
      assert.equal(roof.visible,true)
      assert.equal(this.shadowMap.needsUpdate,false)
      assert.ok(panel.layers.test(eye.layers)&&light.layers.test(eye.layers))
      assert.equal(body.layers.test(eye.layers),false)
      assert.equal(panel.material.isShaderMaterial,true)
      assert.equal(panel.material.uniforms.grain.value,shared)
      if(!failed){
        projection=panel.material
        fill=projection.uniforms.fill.value.r
        assert.ok(fill>0)
        projection.addEventListener('dispose',()=>disposed++)
        target.addEventListener('dispose',()=>released++)
        failed=true
        throw new Error('interrupted')
      }
      assert.equal(panel.material,projection)
      assert.ok(projection.uniforms.fill.value.r<fill)
      assert.equal(projection.uniforms.gloss.value.r,0)
    }}
  cover.update({x:0,z:1})
  const take=()=>cover.capture(renderer,scene,q,fog)
  try{
    station.visible=false
    take()
    assert.equal(cover.uniforms.soffit.value,cover.target.texture)
    assert.equal(cover.target.texture.type,T.UnsignedByteType)
    assert.equal(failed,false)
    assert.equal(cover.uniforms.soffitScale.value,0)
    station.visible=true
    assert.throws(take,/interrupted/)
    assert.equal(cover.uniforms.soffitScale.value,0)
    hemisphere.intensity=.5
    scene.environmentIntensity=0
    for(let i=0;i<2;i++){
      assert.equal(renderer.autoClear,false)
      assert.equal(renderer.shadowMap.needsUpdate,true)
      assert.deepEqual([face,level,panel.layers.mask,light.layers.mask],[2,3,129,1])
      assert.equal(target,active)
      assert.equal(scene.fog,null)
      assert.equal(roof.visible,false)
      assert.equal(panel.material,trim)
      if(!i)take()
    }
    assert.ok(cover.uniforms.soffitScale.value>0)
  }finally{
    cover.dispose()
    for(const obj of [panel,body]){obj.geometry.dispose();obj.material.dispose()}
    scene.environment.dispose()
    hemisphere.dispose()
    light.dispose()
  }
  assert.equal(released,1)
  assert.equal(disposed,1)
})

test('移动灯条进入正交反射范围后仍然入镜，裸三角与实例使用各自的变换',t=>{
  const scene=new T.Scene(),root=new T.Group()
  scene.add(root)
  const g=new T.BoxGeometry(1,.05,.2).toNonIndexed(),mat=new T.MeshBasicMaterial()
  const fitting=new T.InstancedMesh(g,mat,2),panel=new T.Mesh(g,mat)
  root.add(fitting,panel)
  root.position.set(12,2,7)
  root.rotation.y=Math.PI/2
  const box=new T.Box3(new T.Vector3(10,6,4),new T.Vector3(14,7,10))
  const cover=coverReflection([{root,box}],{},T.UnsignedByteType)
  t.after(()=>{cover.dispose();g.dispose();mat.dispose();fitting.dispose()})
  const seen=[]
  const renderer={autoClear:true,shadowMap:{},xr:{enabled:false},
    getRenderTarget(){},getActiveCubeFace(){},getActiveMipmapLevel(){},setRenderTarget(){},
    render(s,eye){seen.push([panel,fitting].map(o=>o.layers.test(eye.layers)))}}
  cover.update({x:11,z:7})
  for(const [day,y,offset] of [[1,1,0],[.7,4,5],[.2,1,5]]){
    panel.position.set(0,4,offset)
    fitting.setMatrixAt(1,new T.Matrix4().makeTranslation(0,y,0))
    cover.capture(renderer,scene,{day,dusk:0,weather:'clear'})
  }
  assert.deepEqual(seen,[[true,false],[false,true],[false,false]])
})

test('重复接班按本次停车地点更新光照，公交在远处时不重拍自驾车倒影',t=>{
  const {q,queries,draws,light,u}=rig(t)
  const own={...kerb},bus={personal:{pose:own}}
  const elsewhere={x:700,z:500,y:0}
  light.capture(own,{})
  q.bus=bus;q.parkedBody={...own};q.info=tunnel
  light.capture(elsewhere,{})
  light.capture(elsewhere,{})
  assert.equal(u.sunlight.value,1)
  assert.equal(worldLight.cabinLight.value.x,0)
  assert.equal(queries.length,1)
  assert.equal(draws.length,12)
  q.bus=null
  own.x=-70
  light.capture(own,{})
  q.bus=bus;q.parkedBody={...own};q.info=street
  light.capture(elsewhere,{})
  assert.equal(queries.length,2)
  assert.equal(u.sunlight.value,0)
  close(u.coatLight.value.y,cabinExposure(new T.Vector3(),{day:1,info:tunnel},own.y).y)
  assert.equal(worldLight.cabinLight.value.x,1)
  assert.equal(u.lotEye.value.x,own.x)
})

test('左窗、雨珠、雾气对应同一辆自驾车的两个外壳，地库邻车不联动',t=>{
  const {q,u,mirror,light,fixed}=rig(t)
  q.air={opening:.35,beads:.62,condensation:.19,fan:0,drift:0}
  light.capture(kerb,{measure:true})
  assert.deepEqual(u.doorFilm.value.toArray(),[.35,.62,.19])
  assert.equal(mirror.uniforms.doorFilm,u.doorFilm)
  assert.equal(fixed.doorFilm,undefined)
  q.air.opening=1
  light.capture(kerb,{measure:true})
  assert.equal(u.doorFilm.value.x,1)
  assert.match(mirror.fragmentShader,/doorFacing>.64/)
})
