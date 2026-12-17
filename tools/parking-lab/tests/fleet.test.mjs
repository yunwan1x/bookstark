import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as nodeModule from 'node:module'
import {fleet} from '../src/vehicles/fleet.js'
import {mirrorShell} from '../src/physics/footprint.js'
import {scenes,makeLayout} from '../src/scenes/garage/layout.js'
import {createState,step,nearest,demoFrames,forecast} from '../src/physics/motor.js'
import {clearance,angles,assess} from '../src/physics/physics.js'
const vendor = new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hook=nodeModule.registerHooks?.({
  resolve(specifier,context,next){
    const out=next(specifier==='three'?vendor:specifier,context)
    if(specifier==='three'||context.parentURL===vendor)out.format='module'
    return out
  }
})
const {challenge,predict,fits,setObstacle,kinds}=await import('../src/training/risk.js')
const {registerMesh}=await import('../src/vehicles/mod-mesh.js')
const {makeCar}=await import('../src/vehicles/cars.js')
const {Box3}=await import('three')
hook?.deregister()
const cfg={height:0,side:0,seat:0,look:0,fov:96,convex:true,radius:120,camera:true,mirror:[[0,0],[0,0],[0,0]]}

// Static records in mm: L/W/H, wheelbase, front/rear tracks, front/rear overhangs.
// Keep the independent source values here so tests never need network access.
const dimensions=['l','w','h','wb','track','rearTrack','front','rear']
const reference={
  // https://cn.auto-che.com/v/dfl/dfl7168val1-270-dongfeng-nissan.html
  b17:[4610,1760,1495,2700,1540,1540,895,1015],
  // https://www.17vin.com/gonggao/138615/FV7144MBDCG.html
  golf:[4296,1788,1471,2631,1535,1510,884,781],
  // https://www.17vin.com/gonggao/434466/XMA7000MBEVA1.html
  su7:[4997,1963,1440,3000,1693,1699,975,1022],
  // See the three model references in cn-research.md.
  seal:[4800,1875,1460,2920,1620,1625,885,995],
  // https://www.17vin.com/gonggao/40300/BYD7151YT6HEV.html
  sealdmi:[4980,1890,1495,2900,1640,1650,970,1110],
  et5:[4790,1960,1499,2888,1685,1685,897,1005],
  l6:[4925,1960,1735,2920,1696,1704,960,1045],
  // https://www.17vin.com/gonggao/431809/NHQ7000BEVLA.html
  m03:[4780,1896,1445,2815,1628,1628,916,1049]
}
const imported=new Set(['b17','golf','su7'])
const metrics={demos:0,minGapM:Infinity,maxParkErrorM:0,maxArcErrorM:0,maxRadiusErrorM:0,
  maxEndErrorM:0,maxMirrorWidthErrorM:0,stops:0,maxCenterErrorM:0,maxTravelErrorM:0,maxYawErrorRad:0,
  kinds:Object.fromEntries(kinds.map(name=>[name,0]))}
function close(actual,expected,tolerance=1e-9){
  assert.ok(Math.abs(actual-expected)<tolerance,actual+' differs from '+expected+' by '+Math.abs(actual-expected))
}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
function point(p,right,front){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  return {x:p.x+right*c+front*s,z:p.z+right*s-front*c}
}

test('eight distinct models and twenty-two scenes, every neighbouring vehicle matches a fleet entry',()=>{
  const models=new Map(fleet.map(car=>[car.id,car]))
  assert.equal(fleet.length,8)
  assert.deepEqual([...models.keys()].sort(),['b17','et5','golf','l6','m03','seal','sealdmi','su7'])
  assert.equal(scenes.length,22)
  for(const index of scenes.keys()){
    const layout=makeLayout(index)
    assert.ok(layout.parked.length>0)
    for(const vehicle of layout.parked){
      const model=models.get(vehicle.id)
      assert.ok(model&&layout.obstacles.includes(vehicle))
      for(const key of [...dimensions,'name','trim','tyre','tireRadius'])assert.equal(vehicle[key],model[key])
    }
  }
})

for(const car of fleet){
  test(car.name+' · body and 3D wheel geometry',()=>{
    const {id,w,l,h,wb,front,rear,track,rearTrack,tyre,tireRadius}=car
    assert.deepEqual(dimensions.map(k=>car[k]),reference[id].map(mm=>mm/1000))
    close(front+wb+rear,l)
    const [width,profile,rim]=tyre.match(/\d+/g).map(Number)
    close(tireRadius,(rim*25.4/2+width*profile/100)/1000)
    assert.ok(car.eye>0&&car.eye<h&&tireRadius<Math.min(front,rear,h/2))
    for(const span of [track,rearTrack])assert.ok(span>0&&span+width/1000<=w)
    if(imported.has(id)){
      const bytes=readFileSync(new URL('../mods/'+id+'.bin',import.meta.url))
      registerMesh(id,Uint8Array.from(bytes).buffer)
    }
    const group=makeCar(car),bounds=new Box3()
    // Include plates, tyres and mirror shells. Skip the ground shadow plane.
    for(const child of group.children)if(child.geometry?.attributes.surface)bounds.expandByObject(child)
    const {min,max}=bounds
    const endError=Math.max(Math.abs(min.z+l/2),Math.abs(max.z-l/2))
    const widthError=Math.abs(max.x-min.x-w-.271)
    metrics.maxEndErrorM=Math.max(metrics.maxEndErrorM,endError)
    metrics.maxMirrorWidthErrorM=Math.max(metrics.maxMirrorWidthErrorM,widthError)
    assert.ok(endError<.0011&&widthError<.001)
    close(max.y,h,1e-6)
    close(min.y,0,1e-6)
    for(const sign of [-1,1]){
      const wheel=sign<0?group.userData.left:group.userData.right
      const {position:p}=wheel
      const tire=new Box3().setFromObject(wheel)
      close(tire.max.x-tire.min.x,width/1000,1e-6)
      const box=mirrorShell(car,sign)
      const g=group.children[0].geometry, vertices=g.attributes.position
      let count=0
      for(let j=0;j<(g.index?.count??vertices.count);j++){
        const i=g.index?g.index.getX(j):j
        const x=vertices.getX(i),y=vertices.getY(i),z=vertices.getZ(i)
        if(x*sign<=w/2+.005 || y<.58*h)continue
        assert.ok(Math.abs(z-box.z)<=box.l/2+1e-6 && Math.abs(y-box.y)<=box.h/2+1e-6,
          id+' vertex '+i+' outside mirror housing '+[x,y,z])
        count++
      }
      assert.ok(count>=50)
      close(p.x,sign*track/2)
      close(p.y,tireRadius)
      close(p.z+l/2,front)
      close(l/2-rear-p.z,wb)
      // Imported models have independent rear wheels. Generated ones share the body mesh.
      if(imported.has(id)){
        const q=group.children.find(o=>o.position.z>0&&Math.sign(o.position.x)===sign).position
        close(q.x,sign*rearTrack/2)
        close(q.y,tireRadius)
        close(q.z-p.z,wb)
      }
    }
  })

  test(car.name+' · left and right steering, wheel limits and outer wheel arc',()=>{
    const {id,lock,ratio,wb,track,front,l}=car
    assert.ok(lock>0&&ratio>0&&lock/ratio<60)
    if(id==='su7'){close(lock,432);close(car.radius,5.7)}
    if(id==='golf')close(car.radius,5.35)
    // https://www.xiaopeng.com/news/company_news/5357.html?forcePlat=pc
    if(id==='m03'){close(lock/360,1.35);close(ratio,14.2);close(car.radius,5.3)}
    const start={x:-1.4,z:2.8,yaw:.67},space={start,obstacles:[]}
    for(const sign of [-1,1]){
      const state=createState(space,car)
      step(state,space,car,{target:sign*900},3)
      close(state.wheel,sign*lock)
      assert.deepEqual(angles(car,sign*900),angles(car,state.wheel))
      for(const input of new Set([180,360,540,lock,900])){
        const wheel=sign*input
        const R=wb/Math.tan(Math.min(lock,input)*Math.PI/(180*ratio))
        const radius=Math.hypot(R+track/2,wb)
        if(input===lock){
          if(id==='m03'){
            // The manufacturer's fixed ratio and lock imply a different radius.
            metrics.m03PublishedDeltaM=radius-car.radius
            close(radius,5.696365268779076)
          }else close(radius,car.radius)
        }
        const {left,right}=angles(car,wheel)
        const outer=sign===1?left:right,inner=sign===1?right:left
        assert.ok(sign*inner>sign*outer&&sign*outer>0)
        close(wb/Math.sin(sign*outer),radius)
        close(wb/Math.tan(sign*inner)+track/2,R)
        // Rotate the original outer front wheel around the rear axle's
        // instantaneous centre. The independent oracle never calls advance().
        const icr=point(start,sign*R,car.rear-l/2)
        const outerPoint=p=>point(p,-sign*track/2,l/2-front)
        const a=outerPoint(start),x=a.x-icr.x,z=a.z-icr.z
        for(const gear of ['D','R']){
          const path=forecast({pose:start,wheel,gear},space,car)
          assert.equal(path.length,101)
          for(const [i,pose] of path.entries()){
            const yaw=(gear==='R'?-1:1)*i*.08*sign/R
            const s=Math.sin(yaw),c=Math.cos(yaw),actual=outerPoint(pose)
            const error=dist(actual,{x:icr.x+c*x-s*z,z:icr.z+s*x+c*z})
            const radiusError=Math.abs(dist(actual,icr)-radius)
            metrics.maxArcErrorM=Math.max(metrics.maxArcErrorM,error)
            metrics.maxRadiusErrorM=Math.max(metrics.maxRadiusErrorM,radiusError)
            close(error,0)
            close(radiusError,0)
            close(pose.yaw,start.yaw+yaw)
          }
        }
      }
    }
  })
}

for(const car of fleet)for(const [i,scene] of scenes.entries()){
  const label=car.name+' · '+scene.name
  test(label+' · complete demo clears body and mirrors',()=>{
    const layout=makeLayout(i,car)
    layout.includeMirrors=true
    const frames=demoFrames(layout,car)
    let previous=frames[0]
    for(const f of frames){
      assert.ok(f.gap>0&&!f.hit)
      if(!layout.narrowLane&&!layout.outdoor)assert.ok(f.v<=0)
      if(f.v!==0)assert.equal(f.gear,f.v>0?'D':'R')
      close(f.gap,nearest(f.pose,layout,car,null,f.wheel))
      metrics.minGapM=Math.min(metrics.minGapM,f.gap)
      // Each moving interval is a constant steering arc. Bound the distance
      // swept by every point from centre travel plus the rotation of the body.
      const turn=Math.abs(f.pose.yaw-previous.pose.yaw)
      const arc=dist(f.pose,previous.pose)*(turn?turn/(2*Math.sin(turn/2)):1)
      const angle = f=>angles(car,f.wheel)
      const delta=Math.max(...['left','right'].map(k=>Math.abs(angle(f)[k]-angle(previous)[k])))
      const wheelRadius=Math.hypot(car.tireRadius,parseFloat(car.tyre)/2000)
      const bound=arc+turn*Math.hypot(car.w/2+wheelRadius,car.l/2)+delta*wheelRadius
      assert.ok(f.gap+previous.gap>bound,'possible contact between frames')
      previous=f
    }
    const end=frames.at(-1),result=assess(end.pose,car,layout.target)
    assert.ok(result.inside&&end.hold&&end.gear==='P'&&end.wheel===0&&end.v===0)
    const error=dist(end.pose,layout.target)
    close(error,0)
    close(result.angle,0)
    metrics.maxParkErrorM=Math.max(metrics.maxParkErrorM,error)
    metrics.demos++
  })

  for(const mode of ['swing','tail'])test(label+' · '+mode+' · placement, forecast and stop',()=>{
    const layout=makeLayout(i,car)
    layout.includeMirrors=true
    const placement=challenge(layout,car,mode)
    assert.ok(placement)
    const {prop,wheel}=placement
    assert.ok(fits(layout,car,{pose:layout.start},prop))
    assert.equal(prop.h,mode==='tail'?.3:.8)
    assert.equal(wheel,mode==='tail'?0:(layout.side??1)*car.lock)
    setObstacle(layout,prop)
    const state=createState(layout,car)
    assert.equal(placement.gear,'R')
    state.gear=placement.gear
    state.wheel=wheel
    assert.ok(state.gap>.01)
    const {report:r,path}=predict(state,layout,car,cfg)
    assert.ok(r&&r.obstacle===prop)
    assert.equal(clearance(r.a,r.b),0)
    assert.ok((path.length-1)*.08<r.distance&&r.distance<=path.length*.08)
    assert.ok(kinds[r.kind])
    metrics.kinds[kinds[r.kind]]++
    if(r.kind!==0)console.log(label,mode,kinds[r.kind])
    for(let n=0;n<300&&!state.hit;n++)step(state,layout,car,{gas:true},1/60)
    assert.ok(state.hit&&state.hold&&state.v===0)
    const pair={}
    const gap=nearest(state.pose,layout,car,pair,state.wheel)
    assert.ok(gap>0&&gap<1e-6)
    assert.equal(pair.obstacle,prop)
    const k=Math.tan(wheel/car.ratio*Math.PI/180)/car.wb
    const travel=k?Math.abs((state.pose.yaw-layout.start.yaw)/k):dist(state.pose,layout.start)
    const centerError=dist(r.pose,state.pose),travelError=Math.abs(travel-r.distance)
    const yawError=Math.abs(r.pose.yaw-state.pose.yaw)
    // Motion stops slightly short of the solved contact to allow reversing away.
    assert.ok(travelError<.000021&&centerError<.00003&&yawError<.000006)
    metrics.maxCenterErrorM=Math.max(metrics.maxCenterErrorM,centerError)
    metrics.maxTravelErrorM=Math.max(metrics.maxTravelErrorM,travelError)
    metrics.maxYawErrorRad=Math.max(metrics.maxYawErrorRad,yawError)
    metrics.stops++
  })
}
after(()=>console.log('Fleet validation',JSON.stringify(metrics)))
