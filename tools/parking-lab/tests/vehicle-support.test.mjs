import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {registerHooks} from 'node:module'
import {runInNewContext} from 'node:vm'
import {fleet,drivable} from '../src/vehicles/fleet.js'
import {makeNetwork} from '../src/scenes/free/network.js'
import {gateHumps,hump} from '../src/scenes/free/road-features.js'
import {coachSpec} from '../src/scenes/free/bus-duty.js'
import {createState,step} from '../src/physics/motor.js'
import {parkingBodyPose} from '../src/physics/parking-drive.js'
import {angles} from '../src/physics/physics.js'
import {tireWidth} from '../src/physics/footprint.js'
import {roadUnder,settleRoad} from '../src/physics/road-contact.js'

const vendor=new URL('../../../static/vendor/three/0.185.1/three.module.min.js',import.meta.url).href
const hooks=registerHooks({resolve(id,ctx,next){
  const out=next(id==='three'?vendor:id,ctx)
  if(id==='three'||ctx.parentURL===vendor)out.format='module'
  return out
}})
const {Raycaster}=await import('three')
const {makeCar,suspendBody}=await import('../src/vehicles/cars.js')
hooks.deregister()
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b)

test('轮拱侧面有内衬，整车与后视镜版共用各自的车身缓存',()=>{
  const ray=new Raycaster()
  for(const spec of fleet){
    const model=makeCar(spec),shell=model.children[0]
    const count=shell.geometry.attributes.position.count
    assert.equal(makeCar(spec).children[0].geometry,shell.geometry)
    assert.equal(shell.geometry.attributes.position.count,count)
    for(const key of ['left','right','rearLeft','rearRight']){
      const {x,y,z}=model.userData[key].position,side=Math.sign(x)
      // Reject a hit on the far side of the car. The tyre is deliberately
      // absent from this projection to keep the test independent of spin.
      for(const slope of spec.id==='b17'&&z<0?[-.53,0,.53]:[0]){
        ray.ray.direction.set(-side,0,slope).normalize()
        ray.far=.34+Math.abs(x/ray.ray.direction.x)
        for(let degrees=-90;degrees<=90;degrees+=10){
          const a=degrees*Math.PI/180,r=spec.tireRadius+.01
          ray.ray.origin.set(x,y+r*Math.cos(a),z+r*Math.sin(a)).addScaledVector(ray.ray.direction,-.34)
          assert.ok(ray.intersectObject(shell,false).length,spec.id+' '+key+' '+degrees)
        }
      }
    }
    if(spec.id==='b17'){
      const cut={...spec,noHousing:true}
      const body=makeCar(cut).children[0].geometry
      assert.notEqual(body,shell.geometry)
      assert.equal(makeCar(cut).children[0].geometry,body)
      assert.equal(body.attributes.position.count,count)
    }
  }
})

test('满舵时两侧内轮胎肩有转向空间，单侧压缩后胎冠仍低于前轮罩',()=>{
  const ray=new Raycaster()
  for(const car of fleet.filter(drivable)){
    const model=makeCar(car),shell=model.children[0]
    const radius=car.tireRadius,width=tireWidth(car)
    for(const side of [-1,1]){
      const key=side<0?'left':'right',hub=model.userData[key].position
      const tag=car.id+' '+key
      // Follow the inboard tread rib during a full-lock turn. Probe the
      // tub at the actual steering angle, clear of the lower control arm.
      for(const lock of [.5,.75,1]){
        const a=Math.abs(angles(car,side*lock*car.lock)[key])
        const dz=Math.sqrt(radius**2-.04**2),inboard=.35*width
        const reach=dz*Math.sin(a)+inboard*Math.cos(a)
        const z=hub.z+dz*Math.cos(a)-inboard*Math.sin(a)
        ray.ray.origin.set(hub.x,hub.y+.04,z)
        ray.ray.direction.set(-side,0,0)
        ray.far=Math.abs(hub.x)
        const hit=ray.intersectObject(shell,false)[0]
        assert.ok(hit&&hit.distance>reach+.006,tag+' '+lock+' '+hit?.distance+' / '+reach)
      }
      // The middle tread is at full rolling radius in these sections.
      for(const dx of [-.34,0,.34]){
        ray.ray.origin.set(hub.x+dx*width,hub.y+.18,hub.z)
        ray.ray.direction.set(0,1,0)
        ray.far=radius
        const hit=ray.intersectObject(shell,false)[0]
        assert.ok(hit&&hit.point.y>hub.y+radius+.031,tag+' roof '+hit?.point.y)
      }
    }
  }
})

test('原厂轮胎的排水沟位于胎冠下方，保留原有轴高、接地半径和胎宽',()=>{
  for(const spec of fleet){
    const model=makeCar(spec),tire=model.userData.left
    const geometry=tire.geometry,{position:p}=geometry.attributes
    assert.equal(model.userData.rearRight.geometry,geometry)
    const r=spec.tireRadius,width=parseInt(spec.tyre)/1000
    close(tire.position.y,r)
    geometry.computeBoundingBox()
    const {min,max}=geometry.boundingBox
    close(max.x-min.x,width);close(min.y,-r);close(max.y,r)
    const section=[]
    for(let i=0;i<p.count;i++){
      const x=p.getX(i)/width,d=r-p.getY(i)
      if(Math.abs(p.getZ(i))<1e-6&&Math.abs(x)<.36&&d<.012)section.push({x,d})
    }
    section.sort((a,b)=>a.x-b.x)
    const valleys=section.filter(({d})=>d>.004)
    const grooves=valleys.filter(({x},i)=>!i||x-valleys[i-1].x>.08)
    assert.equal(grooves.length,width<.21?3:4,spec.id)
    assert.ok(valleys.every(({d})=>d<.008))
    assert.ok(section.some(({x,d})=>x<-.18&&d<1e-6))
    assert.ok(section.some(({x,d})=>x>.18&&d<1e-6))
    // A rolling polygon must also meet the road between its ring vertices.
    for(let i=0;i<=20;i++){
      const angle=i*Math.PI/360,s=Math.sin(angle),c=Math.cos(angle)
      let bottom=r
      for(let j=0;j<p.count;j++)bottom=Math.min(bottom,r+c*p.getY(j)-s*p.getZ(j))
      assert.ok(bottom>-.000001&&bottom<.0011,spec.id+' '+bottom)
    }
    if(spec.id!=='sealdmi')assert.ok(geometry.index.count/3<4300)
  }
})

// Exercise the same pause used on blur, loading a save and stepping out.
const source=readFileSync(new URL('../src/main.js',import.meta.url),'utf8')
const halt=source.slice(source.indexOf('function halt('),source.indexOf('const pedalFrame='))
function stop(s,layout,car){
  runInNewContext(halt+'\nhalt()',{
    s,layout,car,coachSpec,roadUnder,settleRoad,parkAlerts:{quiet(){}},controls:{},
    cockpit:null,cancelTouches:null,quick:null,freeLook:null,driving:null,film:null,
    recordPedalEdge(){},refresh(){},assisted(){},record(){},history:[]
  })
}
test('停车和下车保留静态支承，正在回弹时按原车轴距重新落座',()=>{
  const net=makeNetwork(),r=net.get('ramp'),{s:at,x}=gateHumps[0]
  for(const car of fleet.filter(drivable)){
    const start=r.pose(at-car.wb-car.rear+car.l/2,x)
    const layout={net,start,freeDrive:true,obstacles:[],session:{weather:'clear'}}
    const s=createState(layout,car),q=s.roadRide
    assert.equal(q.active,false)
    stop(s,layout,car)
    assert.equal(s.roadRide,q)
    const model=makeCar(car)
    // takeCoach switches the session before the outgoing car is parked.
    layout.session.bus={personal:s};layout.session.car=coachSpec
    s.roadRide={...q,active:true,heave:.01}
    stop(s,layout,car)
    assert.deepEqual(s.roadRide,q)
    step(s,layout,car,{brake:true},.5)
    suspendBody(model,parkingBodyPose(s,{view:2}))
    close(model.userData.left.position.y,car.tireRadius+hump.height)
    close(model.userData.right.position.y,car.tireRadius+hump.height)
    close(model.userData.rearLeft.position.y,car.tireRadius)
    close(model.userData.sprung[0].position.y,q.heave)
    assert.equal(s.roadHit,undefined)
    s.roadRide={...q,active:true}
    s.pose=r.pose(at+4,x)
    stop(s,layout,car)
    assert.equal(s.roadRide,undefined)
  }
})
