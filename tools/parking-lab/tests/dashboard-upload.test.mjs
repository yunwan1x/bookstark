import {test} from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
import {driverCars} from '../src/controls/drivers.js'
import {createHighway} from '../src/scenes/highway/highway-sim.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(name,context,next){
  const result=next(name==='three'?vendor:name,context)
  if(name==='three'||context.parentURL===vendor)result.format='module'
  return result
}})
const {Texture,Group,Matrix4}=await import('three')
const {makeDashboard}=await import('../src/cockpit/dashboard.js')
hooks.deregister()
const car=driverCars.find(c=>c.id==='sealdmi')

function setup(t,model=car){
  const prior=globalThis.document
  globalThis.document={
    createElement(){
      const words=new Map(),grad={addColorStop(){}}
      const ctx=new Proxy({fillText:(text,x,y)=>words.set(x+','+y,text),
        createLinearGradient:()=>grad,createRadialGradient:()=>grad,
        measureText:()=>({width:20}),getImageData:()=>({data:new Uint8ClampedArray(4)})
      },{get:(o,k)=>o[k]??(()=>{})})
      return {words,getContext:()=>ctx}
    }, getElementById:()=>({naturalWidth:1,naturalHeight:1})
  }
  t.after(()=>{if(prior===undefined)delete globalThis.document;else globalThis.document=prior})
  const feeds=Array.from({length:5},()=>({texture:new Texture()}))
  return (highway=false)=>{
    const dash=makeDashboard(model,feeds,highway)
    let standby,cluster,upper,lower
    dash.group.traverse(m=>{
      if(m.material?.uniforms?.digits)standby=m
      const tex=m.material?.map,img=tex?.image
      if(img?.width===900)cluster=tex
      if(img?.width===864&&img.height===105){if(m.position.y>0)upper=tex;else lower=tex}
    })
    return {dash,feeds,standby,cluster,upper,lower,digits:standby.material.uniforms.digits.value,
      lane:()=>standby.material.uniforms.laneMap.value}
  }
}

test('方向和灯光变化不重传待机数字，同为 40 cm 的警戒色仍及时更新',t=>{
  const {dash,digits,cluster,lower}=setup(t)()
  const s={gear:'D',v:0,hold:true,gap:.401,wheel:0},cfg={coach:true,camera:false}
  dash.update(s,cfg)
  const start=digits.version,init=cluster.version,band=lower.version
  for(const key of [{wheel:144},{indicatorBits:2},{headlampMode:'low'}]){
    Object.assign(s,key);dash.update(s,cfg)
  }
  assert.equal(cluster.version,init+3)
  assert.ok(lower.version>band)
  s.gap=.399;dash.update(s,cfg)
  assert.equal(cluster.version,init+4)
  assert.equal(digits.version,start)
  s.braking=true;dash.update(s,cfg)
  assert.equal(digits.version,start+1)
  s.v=.6;dash.update(s,cfg)
  assert.equal(digits.version,start+2)
})

test('DM-i 分开更新上下沿；倒车时不上传被相机替代的待机数字，重现首帧是最新状态',t=>{
  const {dash,upper,lower,digits,cluster,standby}=setup(t)()
  const s={gear:'R',v:-1,wheel:0},cfg={camera:true}
  dash.update(s,cfg)
  const top0=upper.version,bot0=lower.version,dig0=digits.version,cl0=cluster.version
  assert.equal(standby.visible,false)
  for(let i=1;i<=8;i++){s.wheel=i*15;s.v-=.3;dash.update(s,cfg)}
  assert.deepEqual([upper.version-top0,lower.version-bot0,digits.version-dig0,cluster.version-cl0],[0,8,0,8])
  cfg.camera=false
  dash.update(s,cfg)
  assert.equal(standby.visible,true)
  assert.equal(digits.version,dig0+1)
  assert.equal(digits.image.words.get('144,202'),(Math.abs(s.v)*3.6).toFixed(1))
  assert.equal(upper.image.words.get('450,68'),'驾驶状态')
  assert.equal(upper.version,top0+1)
  s.hold=true;dash.update(s,cfg)
  assert.equal(upper.image.words.get('742,67'),'AUTO HOLD')
  cfg.camera=true;cfg.cockpitMedia={phase:'ready'};s.gear='P';s.v=0
  dash.update(s,cfg)
  const previous=digits.version
  s.gear='D';s.hold=false;s.v=1.73;dash.update(s,cfg)
  assert.equal(digits.version,previous)
  cfg.camera=false;dash.update(s,cfg)
  // A media overlay isn't proof that the underlying standby mesh is hidden.
  assert.equal(digits.version,previous+1)
  assert.equal(digits.image.words.get('144,202'),'6.2')
  cfg.cockpitMedia=null;dash.update(s,cfg)
  assert.equal(standby.visible,true)
  assert.equal(digits.image.words.get('180,272'),'低速行驶')
})

test('高速路况图保持原有刷新条件；同一12Hz时段的灯、估算功率及时生效，稳定读数不重复上传',t=>{
  const {dash,cluster,digits,lane,standby}=setup(t)(true)
  const sim=createHighway(car),s={gear:'D',v:25,highway:sim,blink:true},cfg={}
  sim.ego.driveAcceleration=0
  dash.update(s,cfg)
  assert.equal(standby.material.uniforms.cruising.value,true)
  const counts=()=>[digits.version,cluster.version,lane().version]
  let before=counts()
  const step=(change,expected)=>{
    change();dash.update(s,cfg)
    const after=counts()
    assert.deepEqual(after.map((v,i)=>v-before[i]),expected)
    before=after
  }
  step(()=>{sim.time+=.1},[0,0,1])
  step(()=>{s.indicatorLever=1},[0,1,1])
  step(()=>{s.headlampMode='low'},[0,1,1])
  step(()=>{s.rearFog=true},[0,1,1])
  step(()=>{sim.ego.driveAcceleration=.6},[0,1,1])
  step(()=>{s.wheel=27},[0,0,1]) // legacy map invalidation includes steering even while cruising
  step(()=>{sim.time+=.002},[0,0,0]) // same bucket and controls
  step(()=>{sim.target=87},[1,1,1])
  assert.equal(digits.image.words.get('180,272'),'巡航设定  87')
  assert.equal(cluster.image.words.get('165,317'),'巡航 87 km/h')
  step(()=>{s.v=26},[1,1,1])
  assert.equal(digits.image.words.get('144,202'),'94')
  step(()=>{cfg.cockpitMedia={phase:'ready'};sim.time+=.1},[0,0,1])
  step(()=>{cfg.cockpitMedia=null;sim.time+=.1},[0,0,1])
})

test('只有停车待机使用 480×270 车照；高速不申请、不拍照、不处置共用视频；返回停车重新捕获',t=>{
  const make=setup(t)
  for(const highway of [false,true,false]){
    const {dash,standby,feeds,lane}=make(highway),p=standby.material.uniforms.portrait
    const target0={},player=new Group(),calls=[]
    let target=target0,alpha=1,allocated
    const renderer={getRenderTarget:()=>target,setRenderTarget:r=>{target=r;calls.push('target')},
      getClearAlpha:()=>alpha,setClearAlpha:a=>{alpha=a},clear:()=>calls.push('clear'),
      render:()=>{allocated=target;calls.push('render')}}
    dash.captureCar(renderer,player)
    const videoDisposals=[]
    for(const f of feeds)f.texture.addEventListener('dispose',()=>videoDisposals.push(true))
    if(highway){
      assert.equal(p.value,null);assert.deepEqual(calls,[])
      dash.update({v:24,gear:'D',highway:createHighway(car)},{})
      assert.equal(standby.material.uniforms.cruising.value,true)
      assert.ok(lane()?.isCanvasTexture)
    }else{
      assert.equal(allocated.width,480);assert.equal(allocated.height,270)
      assert.equal(allocated.samples,2)
      assert.equal(allocated.texture,p.value)
      assert.deepEqual(calls,['target','clear','render','target'])
      assert.equal(target,target0);assert.equal(alpha,1)
      assert.equal(player.parent,null)
      let released=false
      allocated.addEventListener('dispose',()=>{released=true})
      t.after(()=>assert.equal(released,true))
    }
    for(const m of dash.monitor){
      assert.ok(feeds.some(f=>m.material.uniforms.picture.value===f.texture))
    }
    standby.material.dispose()
    assert.deepEqual(videoDisposals,[])
  }
})

test('远端匝道仍保留中控屏、边框与盖板间的亚毫米深度差',t=>{
  const {dash,standby}=setup(t)()
  const mount=standby.parent
  const cover=mount.children.find(m=>m.material?.uniforms?.coat)
  for(const mesh of [standby,cover]){
    const vertex=mesh.material.vertexShader
    assert.match(vertex,/modelViewMatrix\s*\*\s*vec4\(position/)
    assert.doesNotMatch(vertex,/modelMatrix\s*\*\s*vec4\(position/)
    assert.equal(mesh.material.depthTest,true)
  }
  // Face the panel squarely. Emulate the float translation sent to the GPU.
  const body=new Group()
  body.add(dash.group)
  for(const [x,z,yaw] of [[0,0,0],[5100,-8400,1.23],[-6700,9600,-.74]]){
    body.position.set(x,3,z)
    body.rotation.y=yaw
    body.updateMatrixWorld(true)
    const eye=mount.matrixWorld.clone().multiply(new Matrix4().makeTranslation(0,0,.65)).invert()
    const depth=mesh=>Math.fround(eye.clone().multiply(mesh.matrixWorld).elements[14])
    const gap=depth(standby)-depth(mount)
    assert.ok(gap>.00039&&gap<.00041, String(gap))
    assert.ok(depth(cover)>depth(standby))
  }
})

test('自由驾驶预编译两种中控画面，不改页面状态，失败也还原渲染目标',t=>{
  const {dash,standby,feeds}=setup(t)()
  const eye={},cabin=new Group(),previous={},log=[]
  const shown=()=>[standby.visible,...dash.monitor.map(m=>m.visible)]
  const before=shown()
  let active=previous
  const renderer={
    getRenderTarget:()=>active,getActiveCubeFace:()=>3,getActiveMipmapLevel:()=>2,
    setRenderTarget(target,face,mip){
      if(target===previous)assert.deepEqual([face,mip],[3,2])
      active=target
    },
    compile(mesh,camera,world){
      assert.equal(active,feeds[0])
      assert.equal(camera,eye)
      assert.equal(world,cabin)
      log.push(mesh)
    }
  }
  dash.prepareScreens(renderer,cabin,eye,feeds[0])
  assert.deepEqual(log,[standby,dash.monitor[0]])
  assert.equal(active,previous)
  renderer.compile=()=>{throw new Error('link failed')}
  assert.throws(()=>dash.prepareScreens(renderer,cabin,eye,feeds[0]),/link failed/)
  assert.equal(active,previous)
  assert.deepEqual(shown(),before)
})

test('自由驾驶退出泊车影像后 DM-i 和 SU7 不在 90 km/h 标示低速，降速恢复',t=>{
  const cfg={camera:false,freeDrive:true}
  const dmi=setup(t)(),su=setup(t,driverCars.find(c=>c.id==='su7'))()
  const s={gear:'D',wheel:0,hold:false}
  let previous
  for(const [speed,text] of [[6.2,'低速行驶'],[12,'行驶中'],[90,'行驶中'],[119.5,'行驶中'],[8,'低速行驶']]){
    s.v=speed/3.6
    dmi.dash.update(s,cfg);su.dash.update(s,cfg)
    assert.equal(dmi.digits.image.words.get('180,272'),text)
    assert.equal(su.upper.image.words.get('821,65'),text)
    if(speed>=90)assert.equal(su.upper.version,previous)
    previous=su.upper.version
  }
})

test('高尔夫自由驾驶远近光切换更新仪表，显示泊车影像时仍保留灯号',t=>{
  const {dash,cluster,upper}=setup(t,driverCars.find(c=>c.id==='golf'))()
  assert.equal(upper,undefined)
  const ctx=cluster.image.getContext('2d'),inks=[]
  ctx.stroke=()=>{if(['#60a6ff','#65ed9a'].includes(ctx.strokeStyle))inks.push(ctx.strokeStyle)}
  const s={gear:'D',v:0,hold:true,gap:.41,wheel:0},cfg={coach:true,camera:true,freeDrive:true}
  for(const mode of ['off','low','low','high','off']){
    s.headlampMode=mode
    dash.update(s,cfg)
  }
  assert.deepEqual(inks,['#65ed9a','#65ed9a','#60a6ff','#60a6ff'])
})
