import test from 'node:test'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import assert from 'node:assert/strict'
import {changes,courseProblem,landmark,targets,reference} from '../src/training/landmark.js'
import {createState,nearest} from '../src/physics/motor.js'
import {fleet} from '../src/vehicles/fleet.js'
import {makeLayout} from '../src/scenes/garage/layout.js'
import {markHeading,markPosition,markProblem} from '../src/ui/marks.js'
import {registerHooks} from 'node:module'

function setup(index=0,modsOnly=false) {
  const car={...fleet[0]},layout=makeLayout(index,car,modsOnly)
  layout.includeMirrors=true
  return {car,index,layout,s:createState(layout,car),localCars:new Map(),
    config:{height:0,seat:0,side:0,fov:96,convex:true,radius:120,
      mirror:[[0,0],[0,0],[0,0]],look:0,camera:true,cut:.3,modsOnly}}
}
const mark=a=>JSON.parse(JSON.stringify(landmark(a,{x:.935,y:.41},{i:2,u:.5,v:.5},targets(a)[0])))

test('邻车、镜壳、立柱、车位和转向标定有变化时禁止重练，原布局仍可用',()=>{
  const a=setup(),m=mark(a)
  assert.match(courseProblem(m,setup(0,true)),/场地/)
  assert.equal(courseProblem(m,setup()),'')
  assert.match(courseProblem({...m,layoutKey:null},a),/旧版/)
  assert.ok(courseProblem(m,setup(1)))
  for(const change of [
    a=>{a.layout.parked[0].w+=.01},
    a=>{a.layout.parked[0].yaw+=.01},
    a=>{a.layout.pillars[1].z+=.05},
    a=>{a.layout.target.l+=.5},
    a=>{a.layout.includeMirrors=false},
    a=>{a.car.steeringMap=[[0,0],[120,.1]]},
    a=>{a.car.rearTrack+=.002}
  ]){
    const b=setup()
    change(b)
    assert.ok(courseProblem(m,b))
  }
  Object.assign(a.layout.parked[0],m.s.pose)
  assert.equal(nearest(m.s.pose,a.layout,a.car,null,m.s.wheel),0)
  assert.ok(courseProblem(m,a))
})

test('导入与移除车模，按文件与朝向认出相同的本地模型',()=>{
  const a=setup(),m=mark(a)
  const id=a.layout.parked[0].id
  const model=key=>({userData:{markId:key}})
  a.localCars.set(id,model('-Z:file1'))
  assert.ok(courseProblem(m,a))
  const local=mark(a)
  a.localCars.set(id,model('+Z:file1'))
  assert.ok(courseProblem(local,a))
  a.localCars.set(id,model('-Z:file2'))
  assert.ok(courseProblem(local,a))
  a.localCars.set(id,model('-Z:file1'))
  assert.equal(courseProblem(local,a),'')
  a.localCars.delete(id)
  assert.ok(courseProblem(local,a))
  assert.equal(courseProblem(m,a),'')
})

test('临时障碍、眼点、镜面、后摄和观察高度独立保存并参与标记校验',()=>{
  const a=setup(),clear=mark(a)
  const prop={name:'矮桩',x:2,z:1,yaw:.1,w:.25,l:.25,h:.3}
  a.s.prop=prop
  a.layout.props=[prop]
  a.layout.obstacles.push(prop)
  assert.equal(courseProblem(clear,a),'')
  assert.deepEqual(changes(clear,a),['障碍'])
  const m=mark(a)
  assert.deepEqual(changes(m,a),[])
  assert.equal(m.reference.id,'prop')
  assert.ok(Number.isFinite(m.reference.gap))
  prop.x+=1
  assert.deepEqual(changes(m,a),['障碍'])
  assert.equal(m.s.prop.x,2)
  a.s.prop={...m.s.prop,name:'人形模型',h:1.7}
  assert.deepEqual(changes(m,a),['障碍'])
  a.s.prop=null
  Object.assign(a.config,{cut:1.7,camera:false,height:8,look:.12,fov:90})
  a.config.mirror[2][1]=5
  assert.deepEqual(changes(m,a),['障碍','坐姿','转头角度','视场','镜面','观察高度','后摄'])
  assert.equal(m.driver.mirror[2][1],0)
  assert.equal(m.driver.cut,.3)
  assert.equal(m.driver.camera,true)
})

test('车外目标有独立编号，按驾驶员朝向显示横纵距离并重算间距',()=>{
  for(let i=0;i<5;i++){
    const a=setup(i)
    a.s.gap=12345
    const m=mark(a),t=targets(a)
    assert.equal(new Set(t.map(o=>o.id)).size,t.length)
    assert.equal(m.reference.id,'bay:'+a.layout.target.id)
    assert.equal(m.s.gap,nearest(a.s.pose,a.layout,a.car,null,a.s.wheel))
    a.s.pose={x:3,z:4,yaw:Math.PI/2}
    const result=reference(a,t[0])
    assert.ok(Math.abs(result.right-(a.layout.target.z-4))<1e-10)
    assert.ok(Math.abs(result.forward-(a.layout.target.x-3))<1e-10)
  }
})

test('旧版外镜坐标可沿用，旧版内镜需重取，转动视线仍保留镜面上的相对位置',()=>{
  const a=setup(),m=mark(a)
  a.lookAtMirror=i=>({look:i-.5,headPitch:.03})
  a.sight={project:f=>({x:f.u,y:f.v})}
  assert.equal(markProblem(m,a),'')
  assert.deepEqual(markHeading(m,a),a.lookAtMirror(2))
  const inner={...m,frame:{...m.frame,i:1}}
  assert.match(markProblem(inner,a),/内后视镜/)
  assert.equal(markPosition(inner,a),null)
  assert.equal(markProblem({...inner,inCabin:true},a),'')
  assert.match(markProblem({...m,frame:{i:3,u:.5,v:.5}},a),/无效/)
  assert.match(markProblem({...m,frame:{i:0,u:NaN,v:.5}},a),/无效/)
  const current={...m,inCabin:true,driver:{...m.driver,look:.8,headPitch:.1}}
  assert.deepEqual(markHeading(current,a),{look:.8,headPitch:.1})
  assert.deepEqual(markPosition(current,a),{x:.5,y:.5})
  assert.equal(markPosition({...current,frame:{i:-1,u:.5,v:0}},a),null)
  a.config.height+=1
  assert.equal(markPosition(current,a),null)
})

test('三维座舱取点与显示共用实际镜片，裁切、座椅和横竖画幅改变后不漂移',async t=>{
  const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
  const hook=registerHooks({resolve(name,context,next){
    const r=next(name==='three'?vendor:name,context)
    if(name==='three'||context.parentURL===vendor)r.format='module'
    return r
  }})
  const T=await import('three')
  const {makeSight}=await import('../src/camera/sight.js')
  const {makeMirrors}=await import('../src/mirrors/mirror-mesh.js')
  const {makeCabin}=await import('../src/cockpit/cabin3d.js')
  const {driverCamera,lookAtMirror,kerbMirror}=await import('../src/mirrors/optics.js')
  hook.deregister()
  const a=setup(),c=a.config
  const cabin=makeCabin(a.car),mirrors=makeMirrors(a.car,[0,1,2].map(()=>({texture:new T.Texture()})))
  cabin.add(mirrors.group)
  const panels={monitor:[0,1].map(()=>new T.Mesh(new T.PlaneGeometry(.2,.1))),rim:new T.Group()}
  const prior=globalThis.document
  globalThis.document={getElementById:()=>null,querySelectorAll:()=>[]}
  try{
    const eye=makeSight(cabin,mirrors,panels)
    a.sight=eye
    function sync(ratio){
      const cam=driverCamera(new T.PerspectiveCamera(),{x:0,z:0,yaw:0},a.car,c,ratio)
      mirrors.update(c)
      cabin.updateMatrixWorld(true)
      eye.sync(cam,c)
    }
    let count=0
    for(const i of [0,1,2])for(const convex of [true,false])for(const seat of [-8,0,8]){
      Object.assign(c,{seat,height:seat/2,convex})
      Object.assign(c,lookAtMirror(a.car,c,i))
      for(const [u,v] of [[.5,.5],[.76,.32],[.25,.67]]){
        const m={...mark(a),inCabin:true,frame:{i,u,v}}
        for(const ratio of [2.5,1.6,.9]){
          sync(ratio)
          const p=markPosition(m,a)
          assert.ok(p,JSON.stringify({i,convex,seat,ratio,u,v}))
          const f=eye.pick(p.x,p.y)
          assert.equal(f.i,i)
          assert.ok(Math.hypot(f.u-u,f.v-v)<1e-6)
          assert.equal(eye.project({i,u:0,v:0}),null)
          count++
        }
      }
    }
    t.diagnostic(count+' 组实际镜片与屏幕坐标双向校验')
    Object.assign(c,{seat:0,height:0,look:0,headPitch:0})
    sync(1.6)
    const direct=eye.pick(.5,.4)
    assert.equal(direct.i,-1)
    assert.equal(eye.project({i:2,u:.5,v:.5}),null)
    sync(1)
    assert.ok(Math.abs(eye.project(direct).y-.4375)<1e-9)
    const mirror={...mark(a),inCabin:true,frame:{i:2,u:.5,v:.5}}
    c.look=47*Math.PI/180
    sync(1235/1008)
    const q=markPosition(mirror,a)
    assert.ok(Math.hypot(q.x*1235-869,q.y*1008-496)<1)

    // Run the same synchronous pick as the application. This call used
    // to replace the dipped glass with the driver's stored calibration.
    const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
    const methods=source.slice(source.indexOf('function applyMirrorView('),source.indexOf('function notify('))
    const noop=()=>{}
    let actual
    const renderer={sight:eye,draw(st,settings){
      actual=settings
      const cam=driverCamera(new T.PerspectiveCamera(),{x:0,z:0,yaw:0},a.car,settings,1.6)
      mirrors.update(settings)
      cabin.updateMatrixWorld(true)
      eye.sync(cam,settings)
    }}
    const runtime=runInNewContext(methods+';({markApi,applyMirrorView})',{...a,renderer,cfg:c,state:()=>a.s,
      film:null,panel:'',quiz:null,measure:{active:false},kerbLook:false,kerbMirror,assisted:noop,
      close:noop,notify:noop,refresh:noop,$:noop})
    Object.assign(c,{autoDip:true,convex:true,view:0,expand:-1})
    Object.assign(c,lookAtMirror(a.car,c,2))
    a.s.gear='R'
    const calibrated=structuredClone(c.mirror)
    const active=runtime.applyMirrorView({...c},a.s)
    renderer.draw(a.s,active)
    const centre=eye.project({i:2,u:.5,v:.5})
    assert.ok(centre&&active.mirror[2][1]<-1)
    const api=runtime.markApi(active)
    api.capture()
    assert.deepEqual(c.mirror,calibrated)
    assert.deepEqual(actual.mirror,active.mirror)
    const picked=eye.pick(centre.x,centre.y)
    assert.ok(picked.i===2&&Math.hypot(picked.u-.5,picked.v-.5)<1e-6)
    const saved={...landmark(api,centre,picked,targets(api)[0]),inCabin:true}
    assert.deepEqual(saved.driver.mirror,calibrated)
    assert.equal(saved.driver.autoDip,true)
    assert.ok(markPosition(saved,api))
    assert.equal(markPosition(saved,runtime.markApi({kerb:false})),null)
    a.s.gear='D'
    assert.deepEqual(changes(saved,a),['镜面'])
    a.s.gear='R';c.autoDip=false
    assert.deepEqual(changes(saved,a),['镜面'])
    const legacy=structuredClone(saved)
    delete legacy.driver.autoDip
    assert.deepEqual(changes(legacy,a),[])
    Object.assign(c,structuredClone(saved.driver))
    runtime.markApi().capture()
    assert.deepEqual(actual.mirror,active.mirror)
    assert.deepEqual(changes(legacy,a),['镜面'])
    assert.deepEqual(changes({...legacy,frame:{...picked,i:0}},a),[])
  }finally{
    if(prior===undefined)delete globalThis.document
    else globalThis.document=prior
  }
})

test('左右柱角和墙角均可记点，方向以车位朝向为准，净距按整个障碍物计算',()=>{
  for(const i of [4,7,8,9,10,11,12,13]){
    const api=setup(i),{layout,s,car}=api
    const list=targets(api),gate=list.filter(t=>/[墙柱]角$/.test(t.name))
    assert.equal(new Set(list.map(t=>t.id)).size,list.length)
    assert.equal(gate.length,layout.kind==='double'?2:1)
    s.pose={...layout.target}
    for(const item of gate){
      const v=reference(api,item),o=item.object
      assert.ok(Math.abs(v.z-layout.side*(Math.abs(o.z)-o.l/2))<1e-8)
      assert.ok(Math.abs(Math.abs(v.x-o.x)-o.w/2)<1e-8)
      assert.equal(v.right>0,item.name.includes('右侧'))
      assert.equal(v.gap,nearest(s.pose,{...layout,obstacles:[o]},car,null,s.wheel))
      assert.equal(item.name.endsWith('墙角'),layout.kind==='wall')
    }
    if(layout.kind==='wall'){
      const old=mark(api)
      layout.walls[0].x+=.01
      assert.match(courseProblem(old,api),/场地/)
    }
  }
})

test('旧版直视标记按原视线重投影，镜面坐标和新标记无需校正',()=>{
  const a=setup()
  a.sight={project:f=>({x:f.u,y:f.v})}
  for(const fov of [75,96,104,112])for(const look of [-.8,0,.25,1.8]){
    Object.assign(a.config,{look,fov})
    const frame={i:-1,u:.78,v:.17}
    const m={...mark(a),inCabin:true,frame}
    assert.deepEqual(markPosition(m,a),{x:frame.u,y:frame.v})
    const legacy={...m}
    delete legacy.axisFov
    assert.deepEqual(markPosition({...legacy,frame:{i:0,u:.2,v:.45}},a),{x:.2,y:.45})
    const p=markPosition(legacy,a)
    const ray=(u,v,ref)=>{
      const t=Math.tan(fov*Math.PI/360)
      const slope=.084*Math.tan(ref*Math.PI/360)
      const pitch=Math.atan(slope)*Math.max(0,Math.cos(look))**4
      const x=(2*u-1)*t,y=-v*2*t,z=-1
      const len=Math.hypot(x,y,z)
      return [x/len,(y*Math.cos(pitch)+z*Math.sin(pitch))/len,(z*Math.cos(pitch)-y*Math.sin(pitch))/len]
    }
    const before=ray(frame.u,frame.v,fov),after=ray(p.x,p.y,96)
    for(let i=0;i<3;i++)assert.ok(Math.abs(before[i]-after[i])<1e-11)
    legacy.driver.look=2
    legacy.driver.neck=true
    assert.match(markProblem(legacy,a),/躯干/)
  }
})
